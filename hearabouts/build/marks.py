"""Draws the wordmark and favicon options on one sheet -> marks.png (and marks/<n>.svg)"""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

OUT = Path(sys.argv[1])
O, G, D, W = '#ff5a36', '#46e0a0', '#11151f', '#ffffff'
S = lambda body: f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">{body}</svg>'
tile = lambda c: f'<rect width="64" height="64" rx="15" fill="{c}"/>'
pin = lambda c, x=32, y=0, k=1: f'<path transform="translate({x - 32 * k} {y}) scale({k})" d="M32 55S14 38 14 25a18 18 0 0 1 36 0c0 13-18 30-18 30z" fill="{c}"/>'
arc = lambda c, w=5: f'<g fill="none" stroke="{c}" stroke-width="{w}" stroke-linecap="round">'
MARKS = {
    'Pin on air': S(tile(O) + arc(W, 5.5) + '<path d="M15 12a19 19 0 0 0 0 26M49 12a19 19 0 0 1 0 26"/></g><path d="M32 56S20.500 41 20.500 29.500a11.500 11.500 0 0 1 23 0C43.500 41 32 56 32 56z" fill="#fff"/><circle cx="32" cy="29.500" r="4.500" fill="' + O + '"/>'),
    'Globe in headphones': S(tile(O) + '<circle cx="32" cy="36" r="16" fill="#fff"/><g fill="none" stroke="' + O + '" stroke-width="3"><ellipse cx="32" cy="36" rx="7" ry="16"/><path d="M16 36h32"/></g>' + arc(D, 6) + '<path d="M12 36v-3a20 20 0 0 1 40 0v3"/></g><rect x="7" y="32" width="11" height="17" rx="5" fill="' + D + '"/><rect x="46" y="32" width="11" height="17" rx="5" fill="' + D + '"/>'),
    'Radio': S(tile(O) + arc(W, 5) + '<path d="M20 22 44 9"/></g><rect x="9" y="21" width="46" height="33" rx="8" fill="#fff"/><circle cx="23" cy="38" r="9" fill="' + O + '"/><path d="M37 32h12M37 39h12M37 46h7" stroke="' + O + '" stroke-width="4" stroke-linecap="round"/>'),
    'Pin with sound bars': S(tile(D) + pin(O, 32, 1, 1.08) + '<path d="M24 24v7M32 18v19M40 24v7" stroke="#fff" stroke-width="5" stroke-linecap="round"/>'),
    'Ear': S(tile(O) + arc(W, 6.5) + '<path d="M19 27a14 14 0 0 1 28 0c0 10-9 11-9 19a7.500 7.500 0 0 1-14 3"/><path d="M27 28a6 6 0 0 1 12 0c0 4-4 5-5 9" stroke-width="5.500"/></g>'),
    'Radio mast': S(tile(D) + arc(G, 5) + '<path d="M19 10a17 17 0 0 0 0 24M45 10a17 17 0 0 1 0 24"/></g><path d="M32 24 21 55M32 24l11 31M25 44h14" stroke="#fff" stroke-width="5" stroke-linecap="round" fill="none"/><circle cx="32" cy="22" r="6" fill="' + O + '"/>'),
}
FONTS = ['Unbounded', 'Righteous', 'Chango', 'Bagel Fat One', 'Titan One', 'Shrikhand', 'Rammetto One', 'Bungee', 'Gasoek One', 'Lilita One', 'Modak', 'Dela Gothic One', 'Knewave', 'Sigmar One', 'Rubik Bubbles', 'Boogaloo']
(OUT / 'marks').mkdir(parents=True, exist_ok=True)
for i, (n, s) in enumerate(MARKS.items(), 1):
    (OUT / 'marks' / f'{i}.svg').write_text(s, encoding='utf-8')
wrap = lambda s, px: f'<span style="display:inline-block;width:{px}px;height:{px}px">{s}</span>'
page = '''<style>@import url("https://fonts.googleapis.com/css2?%s&display=block");
body{margin:0;background:#05070d;color:#f5f3ee;font:500 15px Figtree,system-ui;width:1500px;padding:30px;box-sizing:border-box}svg{width:100%%;height:100%%;display:block}
.f{display:grid;grid-template-columns:repeat(4,1fr);gap:14px}.f div{border:1px solid #2a3142;border-radius:14px;padding:14px 16px;background:#11151f}.f b{display:block;font-size:37px;font-weight:400;line-height:1.3;white-space:nowrap}.f i{font-style:normal;font-size:27px}small{color:#a9b0bf}
.m{display:grid;grid-template-columns:repeat(6,1fr);gap:14px;margin-top:20px}.m div{border:1px solid #2a3142;border-radius:14px;padding:14px;background:#11151f}.t{display:flex;align-items:center;gap:7px;padding:6px 10px;border-radius:8px 8px 0 0;font-size:12px;margin-top:8px}</style>
<div class=f>%s</div><div class=m>%s</div>''' % (
    '&'.join('family=' + f.replace(' ', '+') + (':wght@800' if f == 'Unbounded' else '') for f in FONTS),
    ''.join(f'<div><small>{i}. {f}</small><b style="font-family:\'{f}\'">Hearabouts</b><i style="font-family:\'{f}\'">21,685</i></div>' for i, f in enumerate(FONTS, 1)),
    ''.join(f'<div><small>{chr(64 + i)}. {n}</small><br><br>{wrap(s, 96)} {wrap(s, 32)}<span class=t style="background:#2b2d31;color:#eee">{wrap(s, 16)}Hearabouts</span><span class=t style="background:#f1f3f4;color:#222">{wrap(s, 16)}Hearabouts</span></div>' for i, (n, s) in enumerate(MARKS.items(), 1)))
with sync_playwright() as pw:
    b = pw.chromium.launch()
    p = b.new_page(viewport=dict(width=1500, height=1000), device_scale_factor=1.3)
    p.set_content(page)
    p.wait_for_timeout(2500)
    p.evaluate('document.fonts.ready')
    p.screenshot(path=OUT / 'marks.png', full_page=True)
    b.close()
