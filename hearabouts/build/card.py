"""Share card, homepage thumbnail and hub wordmark font. Usage: python card.py <site repo>  (the local server must be up)"""
import io, re, sys
from pathlib import Path
import requests
from fontTools import subset
from fontTools.ttLib import TTFont
from PIL import Image
from playwright.sync_api import sync_playwright

HERE, SITE = Path(__file__).resolve().parent.parent, Path(sys.argv[1])

css = requests.get('https://fonts.googleapis.com/css2?family=Titan+One', headers={'User-Agent': 'curl'}, timeout=30).text
f = TTFont(io.BytesIO(requests.get(re.search(r'url\((\S+?\.ttf)\)', css)[1], timeout=30).content))
s = subset.Subsetter()
s.populate(text='Hearabouts')
s.subset(f)
f.flavor = 'woff'
f.save(SITE / 'assets/fonts/titanone-hb.woff')

with sync_playwright() as pw:
    b = pw.chromium.launch(channel='chrome', headless=True, args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'])
    for name, w, h, extra in [('card', 1200, 630, True), ('thumb', 1120, 700, False)]:
        p = b.new_page(viewport=dict(width=w, height=h), device_scale_factor=2)
        p.goto('http://localhost:8792/')
        p.wait_for_selector('#daily:not([disabled])', timeout=60000)
        p.wait_for_timeout(1500)
        if extra:  # the ball alone, with the name across it, narrow enough for the square crop WhatsApp shows while typing; WhatsApp prints the title and line underneath itself
            p.add_style_tag(content='header,.card,.maplibregl-control-container{display:none!important}.og{position:fixed;left:0;right:0;bottom:38px;z-index:9;text-align:center;font:400 95px/1 "Titan One";color:#fff;-webkit-text-stroke:18px #05070d;paint-order:stroke fill}')
            p.evaluate("() => { const d = document.createElement('div'); d.className = 'og'; d.textContent = 'Hearabouts'; document.body.append(d); __game.ball.place = () => ({ x: 600, y: 300, r: 268 }); }")
        p.evaluate('__game.ball.lon = 20')
        p.wait_for_timeout(1200)
        im = Image.open(io.BytesIO(p.screenshot())).convert('RGB')
        if extra:
            im.save(HERE / 'og-card-2.jpg', quality=82, progressive=True, optimize=True)
            assert (HERE / 'og-card-2.jpg').stat().st_size < 300_000, 'WhatsApp drops heavy pictures'
            old = im.resize((1200, 630), Image.LANCZOS)  # Facebook still asks for the first names
            old.save(HERE / 'og-card.jpg', quality=85, progressive=True, optimize=True)
            old.quantize(128).save(HERE / 'og-card.png', optimize=True)
        else:
            im.resize((1400, 875), Image.LANCZOS).save(SITE / 'assets/hearabouts.webp', quality=86)
        p.close()
    b.close()
