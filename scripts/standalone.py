"""Pack the built GitHub Pages site into one file that can run over file://."""
import base64
from functools import lru_cache
from pathlib import Path
import re


TARGET = Path(__file__).resolve().parents[1] / "target"
SITE = TARGET / "pages"
POLICY = (
    "default-src 'none'; script-src data: 'wasm-unsafe-eval'; "
    "style-src data:; img-src data:; base-uri 'none'; form-action 'none'"
)


def encode(data):
    return base64.b64encode(data).decode("ascii")


@lru_cache(maxsize=None)
def module_url(name):
    # The site uses static named imports between sibling modules. Resolve
    # them recursively because a data URL has no directory for relative paths.
    source = (SITE / name).read_text(encoding="utf-8")
    source = re.sub(
        r"""(?m)^(import\s+\{[^}]+\}\s+from\s+)(['"])\./([\w-]+\.js)\2""",
        lambda match: f"{match[1]}'{module_url(match[3])}'",
        source,
    )
    return "data:text/javascript;charset=utf-8;base64," + encode(source.encode("utf-8"))


def build():
    html = (SITE / "index.html").read_text(encoding="utf-8")
    # Replace the hosting policy before adding any embedded resources.
    html = re.sub(r'<meta http-equiv="Content-Security-Policy"[^>]*>', "", html, flags=re.I)
    html = html.replace(
        '<meta charset="UTF-8">',
        f'<meta charset="UTF-8">\n<meta http-equiv="Content-Security-Policy" content="{POLICY}">',
    )
    if POLICY not in html or "data-pages" not in html or "./app.js" not in html:
        raise ValueError("Expected the generated Pages index.html")
    for name, mime in (("mark.svg", "image/svg+xml"), ("app.css", "text/css"),
                       ("voice.css", "text/css"), ("pages.css", "text/css")):
        if f"./{name}" in html:
            url = f"data:{mime};base64," + encode((SITE / name).read_bytes())
            html = html.replace(f"./{name}", url)
    html = html.replace("./app.js", module_url("app.js"))
    wasm = encode((SITE / "deal.wasm").read_bytes())
    picnic = encode((SITE / "picnic.webp").read_bytes())
    # These inert data blocks are available before the deferred entry module runs.
    html = html.replace(
        "</body>",
        f'<script type="application/wasm" id="offline-wasm">{wasm}</script>\n'
        f'<script type="image/webp" id="offline-picnic">data:image/webp;base64,{picnic}</script>\n'
        "</body>",
    )
    output = TARGET / "Deal.html"
    output.write_text(html, encoding="utf-8")
    print(f"Created {output} ({output.stat().st_size:,} bytes)")


if __name__ == "__main__":
    build()
