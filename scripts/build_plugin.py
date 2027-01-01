"""Build the local ChatGPT plugin and a portable copy of its marketplace."""
import base64
import json
import shutil
from zipfile import ZIP_DEFLATED, ZipFile

from build_pages import ROOT, SOURCE, build_wasm

PLUGIN = ROOT / 'plugins/deal'
ARCHIVE = ROOT / 'target/Deal-local.zip'
FILES = (
    'plugin.json', 'mcp.json', 'server.mjs', 'tools.mjs', 'solve.mjs',
    'deal.wasm', 'assets/mark.svg', 'engine.mjs', 'worksheet.html',
    'skills/fair-decisions/SKILL.md', 'skills/fair-decisions/agents/openai.yaml',
)


def worksheet():
    ui = PLUGIN / 'ui'

    def read(path):
        return path.read_text(encoding='utf-8')

    shell = read(ui / 'index.html').replace('<!-- MARK -->', read(SOURCE / 'mark.svg'))
    shell = shell.replace('/* STYLE */', read(ui / 'widget.css'))
    shell = shell.replace('/* SHARED */', read(SOURCE / 'solver-answer.js'))
    shared = ['form.js', 'result.js', 'handoff.js']
    shell = shell.replace('/* UI */', '\n'.join(read(ui / file) for file in shared))
    version = json.loads(read(PLUGIN / 'plugin.json'))['version']
    bridge = read(ui / 'bridge.js').replace('__VERSION__', version)
    html = shell.replace('/* TRANSPORT */', bridge)
    (PLUGIN / 'worksheet.html').write_text(html, encoding='utf-8')

    # The browser microphone stays out of the plugin. ChatGPT handles its own voice input.
    wasm = base64.b64encode((PLUGIN / 'deal.wasm').read_bytes()).decode()
    sources = [PLUGIN / 'engine.mjs', SOURCE / 'voice.js', SOURCE / 'open.js',
               ui / 'spoken.mjs', ui / 'turns.js', ui / 'offline.js']
    offline = '\n'.join(read(file) for file in sources).replace('__WASM__', wasm)
    shell = shell.replace('</style>', read(ui / 'turns.css') + '</style>')
    preview = ROOT / 'target/Deal-worksheet.html'
    preview.write_text(shell.replace('/* TRANSPORT */', offline), encoding='utf-8')
    return preview


def build():
    shutil.copyfile(build_wasm(), PLUGIN / 'deal.wasm')
    (PLUGIN / 'assets').mkdir(exist_ok=True)
    shutil.copyfile(SOURCE / 'mark.svg', PLUGIN / 'assets/mark.svg')
    preview = worksheet()

    # Ship an explicit allowlist. Keep databases, local settings and build files out.
    catalog = '.agents/plugins/marketplace.json'
    with ZipFile(ARCHIVE, 'w', compression=ZIP_DEFLATED) as package:
        package.write(ROOT / 'docs/chatgpt.md', 'README.md')
        package.write(preview, preview.name)
        package.write(ROOT / catalog, catalog)
        for name in FILES:
            package.write(PLUGIN / name, f'plugins/deal/{name}')
    print(f'Built {PLUGIN} and {ARCHIVE}')


if __name__ == '__main__':
    build()
