"""Builds the itch.io uploads: release/BundleFinder-<v>-windows.zip (offline,
fetches with PowerShell) and release/BundleFinder-<v>-html5.zip (runs in the
browser on the daily bundles.json).  python tools/package.py 1.0.2"""
import os, sys, zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
v = sys.argv[1]
os.makedirs(os.path.join(ROOT, 'release'), exist_ok=True)
sets = {
    'windows': (['README.txt', 'Update bundles.cmd', 'fetch.ps1', 'index.html', 'parse.js', 'extra-bundles.txt', ('LICENSE', 'LICENSE.txt')], 'BundleFinder/'),
    'html5': (['index.html', 'parse.js'], ''),   # itch wants index.html at the top
}
for name, (files, prefix) in sets.items():
    out = os.path.join(ROOT, 'release', f'BundleFinder-{v}-{name}.zip')
    with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
        for f in files:
            src, dst = f if isinstance(f, tuple) else (f, f)
            z.write(os.path.join(ROOT, src), prefix + dst)
    print(out, zipfile.ZipFile(out).namelist())
