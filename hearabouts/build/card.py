"""Share card, homepage thumbnail and hub wordmark font. Usage: python card.py <site repo>  (the local server must be up)"""
import io, re, sys
from pathlib import Path
import requests
from fontTools import subset
from fontTools.ttLib import TTFont
from PIL import Image
from playwright.sync_api import sync_playwright

HERE, SITE = Path(__file__).resolve().parent.parent, Path(sys.argv[1])
mark = (HERE / 'favicon.svg').read_text(encoding='utf-8')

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
        if extra:  # the globe turned so the night side shows, with the name over it
            p.add_style_tag(content='header,.card,.maplibregl-control-container{display:none!important}.og{position:fixed;inset:0;z-index:9;display:flex;flex-direction:column;align-items:center;justify-content:center;background:radial-gradient(closest-side,#05070dcc,#05070d00)}.og b{font:400 112px/1 "Titan One";display:flex;gap:26px;align-items:center;text-shadow:0 4px 30px #000}.og svg{width:112px}.og span{font:800 40px/1.2 Figtree;margin-top:26px;text-shadow:0 2px 16px #000}')
            p.evaluate("m => { document.body.dataset.view = 'card'; const d = document.createElement('div'); d.className = 'og'; d.innerHTML = `<b>${m}Hearabouts</b><span>Hear the radio. Guess the city.</span>`; document.body.append(d); }", mark)
            p.wait_for_timeout(900)
            p.evaluate("__game.map.setMaxZoom(9), __game.map.jumpTo({ center: [-60, 18], zoom: 2.15, padding: { top: 0, bottom: 0, left: 0, right: 0 } })")
            p.evaluate("['l0','l1','l2','l3'].forEach(l => __game.map.setLayoutProperty(l, 'visibility', 'none'))")
        p.wait_for_timeout(6000)
        im = Image.open(io.BytesIO(p.screenshot())).convert('RGB')
        if extra:
            im.save(HERE / 'og-card.png', optimize=True)
        else:
            im.resize((1400, 875), Image.LANCZOS).save(SITE / 'assets/hearabouts.webp', quality=86)
        p.close()
    b.close()
