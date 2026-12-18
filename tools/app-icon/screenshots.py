"""Screenshots of the site for the install dialog (manifest "screenshots" in vite.config.ts).

Run from the repo root after `npm run build`, with `npx vite preview --port 4173` running:
    python3 tools/app-icon/screenshots.py http://localhost:4173/lvts/
Writes public/app/screen-*.webp (phone 1080x1920, computer 1920x1080).
"""
import sys
from io import BytesIO
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright

base = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:4173/lvts/'
out = Path('public/app')
out.mkdir(parents=True, exist_ok=True)

SHOTS = [
    # (file, page path, CSS width, CSS height, device scale)
    ('screen-home-phone', '', 540, 960, 2),
    ('screen-services-phone', 'services/', 540, 960, 2),
    ('screen-loma-phone', 'loma/', 540, 960, 2),
    ('screen-home-wide', '', 1280, 720, 1.5),
    ('screen-services-wide', 'services/', 1280, 720, 1.5),
]

with sync_playwright() as p:
    browser = p.chromium.launch()
    for name, path, w, h, dpr in SHOTS:
        phone = w < 800
        ctx = browser.new_context(viewport={'width': w, 'height': h}, device_scale_factor=dpr,
                                  is_mobile=phone, has_touch=phone, service_workers='block')
        page = ctx.new_page()
        page.goto(base + path, wait_until='networkidle')
        page.wait_for_timeout(2500)
        png = page.screenshot()
        img = Image.open(BytesIO(png)).convert('RGB')
        assert img.size == (int(w * dpr), int(h * dpr)), img.size
        img.save(out / f'{name}.webp', 'WEBP', quality=78, method=6)
        print(name, img.size, (out / f'{name}.webp').stat().st_size // 1024, 'KB')
        ctx.close()
    browser.close()
