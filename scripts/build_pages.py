"""Build a GitHub Pages project site. Only explicitly listed public files are shipped."""
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import shutil

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'static'
OUTPUT = ROOT / 'target/pages'
TARGET = 'wasm32-unknown-unknown'
ASSETS = ('app.js', 'app.css', 'pages.css', 'guided.js', 'guided-result.js',
          'methods.js', 'header.js', 'quick.js', 'conversation.js', 'open.js', 'answer.js', 'solver-answer.js', 'bounds.js', 'voice.js', 'voice.css',
          'picker.js', 'everyday.js', 'small-tools.js', 'guarantees.js', 'median.js', 'accept.js',
          'icons.js', 'route.js', 'local.js', 'picnic.webp', 'mark.svg')


def build_wasm():
    flags = f'--remap-path-prefix={Path.home()}=/home/build -C strip=symbols'
    subprocess.run(['cargo', 'build', '--locked', '--release', '--lib', '--target', TARGET],
                   cwd=ROOT, env={**os.environ, 'RUSTFLAGS': flags}, check=True)
    return ROOT / 'target' / TARGET / 'release/deal.wasm'


def build():
    wasm = build_wasm()
    files = {name: (SOURCE / name).read_bytes() for name in ASSETS}
    files['pages.css'] += b'\n' + (SOURCE / 'small-tools.css').read_bytes()
    files['deal.wasm'] = wasm.read_bytes()
    shell = (SOURCE / 'index.html').read_text(encoding='utf-8')
    shell = shell.replace('<html lang="en">', '<html lang="zh-Hans" data-pages>')
    shell = shell.replace('<head>', """<head>
<meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; base-uri 'none'; object-src 'none'; form-action 'none'">""")
    shell = shell.replace('Settle everyday group decisions with private preferences and checkable fairness guarantees.',
                          '一起商量时间、家务和分租。无需安装，计算和讨论记录都留在你的浏览器里。')
    shell = shell.replace('<title>', '<link rel="stylesheet" href="./pages.css">\n<title>')
    for name in ('mark.svg', 'app.css', 'voice.css', 'app.js'):
        shell = shell.replace(f'"/{name}"', f'"./{name}"')
    files['index.html'] = shell.encode('utf-8')

    worker = (SOURCE / 'sw.js').read_text(encoding='utf-8')
    digest = hashlib.sha256(worker.encode())
    for name, content in files.items():
        digest.update(name.encode())
        digest.update(content)
    settings = (f'const INSTALL_FILES={json.dumps(list(files))}\n'
                f'const BUILD_ID="{digest.hexdigest()[:20]}"\n')
    files['sw.js'] = (settings + worker).encode('utf-8')

    OUTPUT.mkdir(parents=True, exist_ok=True)
    unexpected = {f.name for f in OUTPUT.iterdir()} - files.keys() - {'Deal.html'}
    if unexpected:
        raise RuntimeError(f'Unexpected files in Pages output: {unexpected}')
    for name, content in files.items():
        (OUTPUT / name).write_bytes(content)
    subprocess.run([sys.executable, str(ROOT / 'scripts/standalone.py')], check=True)
    shutil.copyfile(ROOT / 'target/Deal.html', OUTPUT / 'Deal.html')
    print(f'{len(files) + 1} public files built in {OUTPUT}')


if __name__ == '__main__':
    build()
