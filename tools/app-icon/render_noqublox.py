#!/usr/bin/env python3
"""Render the Noqublox app's icons (public/noqublox-*.png) from noqublox.html. Needs Playwright with Chrome, and Pillow.

    python3 tools/app-icon/render_noqublox.py
"""
from io import BytesIO
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
OUT = HERE.parents[1] / 'public'
with sync_playwright() as p:
    b = p.chromium.launch(channel='chrome', args=['--no-sandbox'])
    pg = b.new_page(viewport={'width': 512, 'height': 512})
    pg.goto((HERE / 'noqublox.html').as_uri())
    pg.evaluate('document.fonts.ready')
    im = Image.open(BytesIO(pg.locator('#i').screenshot())).convert('RGB')
    b.close()
for size in (512, 192, 180):
    im.resize((size, size), Image.LANCZOS).save(OUT / f'noqublox-{size}.png')
