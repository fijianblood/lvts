"""The LvTS app icons (Install button, home screen, Start menu), drawn in icon.html and saved as PNGs.

Run from the repo root (needs Python Playwright + Pillow, and the site's heading font, Syne):
    npm i --no-save @fontsource/syne
    python3 tools/app-icon/render.py public
Writes pwa-192.png, pwa-512.png (rounded, for computers), pwa-maskable-192/512.png (full-bleed, Android
crops them to its own shape) and apple-touch-icon.png (iPhone). The maskable artwork is checked to sit
inside the 80% safe circle. Delete the big-*.png working files it leaves in the output folder.
"""
import sys
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright

here = Path(__file__).parent
out = Path(sys.argv[1])
out.mkdir(parents=True, exist_ok=True)

with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page(viewport={'width': 512, 'height': 512}, device_scale_factor=2)
    for mode in ('any', 'full'):
        page.goto(f'file://{here / "icon.html"}?mode={mode}')
        page.wait_for_selector('body[data-ready="1"]')
        page.wait_for_timeout(200)
        page.locator('#icon').screenshot(path=str(out / f'big-{mode}.png'), omit_background=True)
    # check the safe zone: the wordmark + plug box must sit inside the 80% circle of a maskable icon
    page.goto(f'file://{here / "icon.html"}?mode=full')
    page.wait_for_selector('body[data-ready="1"]')
    box = [float(v) for v in page.get_attribute('body', 'data-box').split(',')]
    import math
    x, y, w, h = box
    far = max(math.hypot(px - 256, py - 256) for px in (x, x + w) for py in (y, y + h))
    print('farthest corner from centre:', round(far, 1), '(safe radius 204.8)')
    print('mark box (full):', [round(v, 1) for v in box])
    browser.close()

big_any = Image.open(out / 'big-any.png').convert('RGBA')
big_full = Image.open(out / 'big-full.png').convert('RGB')
def save(img, size, name):
    img.resize((size, size), Image.LANCZOS).save(out / name)
save(big_any, 192, 'pwa-192.png')
save(big_any, 512, 'pwa-512.png')
save(big_full, 192, 'pwa-maskable-192.png')
save(big_full, 512, 'pwa-maskable-512.png')
save(big_full, 180, 'apple-touch-icon.png')
print('done')
