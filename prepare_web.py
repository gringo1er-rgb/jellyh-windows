import json
from pathlib import Path
import shutil
import sys
from zipfile import ZipFile
from re import subn

# Prépare le bundle desktop (assets/) depuis le WGT JellyH TV ou un arbre de
# sources TV avec www/ compilé — même recette que jellyh-macos/prepare_web.py.
source = Path(sys.argv[1]).resolve()
root = Path(__file__).resolve().parent

def cargo_version():
    import re
    m = re.search(r'^version = "([^"]+)"', (root / 'Cargo.toml').read_text(), re.M)
    return m.group(1) if m else '0.0.0'

assets = root / 'assets'
www = assets / 'www'
assets.mkdir(exist_ok=True)
if www.exists():
    shutil.rmtree(www)
if source.is_file():
    with ZipFile(source) as wgt:
        for name in wgt.namelist():
            if name.startswith('www/') or name in ('branding.css', 'icon.png', 'LICENSE', 'LICENSE-jellyfin-web'):
                wgt.extract(name, assets)
else:
    shutil.copytree(source / 'www', www)
    for name in ('branding.css', 'icon.png', 'LICENSE'):
        shutil.copyfile(source / name, assets / name)
    shutil.copyfile(source / 'web-source/LICENSE', assets / 'LICENSE-jellyfin-web')
p = www / 'index.html'
html = p.read_text()
for pattern, replacement in (
    (r'<meta[^>]+http-equiv="Content-Security-Policy"[^>]*>', ''),
    (r'<script src="\$WEBAPIS/webapis/webapis\.js"></script>', ''),
    (r'<script>window\.appMode=.*?</script>', ''),
    (r'<script src="\.\./tizen\.js"(?:\s+defer(?:="")?)?></script>', '<script src="../desktop.js"></script><script defer src="../refresh.js"></script><link rel="stylesheet" href="../refresh.css">'),
):
    html, count = subn(pattern, replacement, html, count=1)
    if count != 1:
        raise SystemExit(f'Shell marker missing: {pattern}')
html = html.replace('JellyH TV', 'JellyH')
p.write_text(html)
(assets / 'desktop.js').write_text("'use strict';\nwindow.JellyHTvPreview = true;\nwindow.JELLYH_VERSION = '%s';\nlocalStorage.setItem('layout', 'desktop-legacy');\n" % cargo_version())
for name in ('refresh.js', 'refresh.css'):
    src = root / 'desktop' / name
    if src.exists():
        shutil.copyfile(src, assets / name)
p = www / 'config.json'
config = json.loads(p.read_text())
config['multiserver'] = True
# The desktop build does not load the external Cast sender script.
config['plugins'] = [pl for pl in config['plugins'] if pl != 'chromecastPlayer/plugin']
assert not config['servers'], 'Never bundle a private server address'
p.write_text(json.dumps(config, indent=2) + '\n')
print(f'JellyH desktop: {sum(x.is_file() for x in www.rglob("*"))} web assets, inline TV setup removed')
