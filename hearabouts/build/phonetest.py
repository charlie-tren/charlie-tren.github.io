"""Every screen on a range of phones, upright and sideways: nothing off the screen, cut off, covered or too small to tap.  Usage: python phonetest.py android|iphone <screenshot folder> [half 0 or 1]
Run the four halves at once.
Silent: Chrome is muted, and in Safari's engine the volume is held at 0 with no Web Audio."""
import re, sys
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright
from safarihook import HOOK
SIDE, OUT = sys.argv[1], Path(sys.argv[2])
URL = 'http://localhost:8792/'
DEVICES = dict(
    android=['Galaxy S9+', 'Galaxy S24', 'Galaxy A55', 'Pixel 7', 'Galaxy S24 landscape', 'Pixel 7 landscape'],
    iphone=['iPhone SE', 'iPhone SE (3rd gen)', 'iPhone 13 Mini', 'iPhone 15', 'iPhone 15 Pro Max', 'iPhone 15 landscape', 'iPhone SE landscape', 'iPad Mini', 'iPad Mini landscape'])[SIDE]
if len(sys.argv) > 3 and sys.argv[3] not in '01':
    DEVICES = [sys.argv[3]]
elif len(sys.argv) > 3:
    DEVICES = DEVICES[int(sys.argv[3])::2]
SWEEP = '''() => {
  const W = innerWidth, H = innerHeight, bad = [], see = e => { const r = e.getBoundingClientRect(), c = getComputedStyle(e); return r.width && r.height && c.visibility !== 'hidden' && c.display !== 'none' && +c.opacity > .05 && e.checkVisibility({ opacityProperty: true, visibilityProperty: true }); };
  const name = e => (e.id ? '#' + e.id : e.tagName.toLowerCase() + '.' + e.className) + ' "' + e.textContent.trim().slice(0, 18) + '"';
  const all = [...document.querySelectorAll('header *, .card, .card *, #radio *')].filter(see);
  const box = e => e.getBoundingClientRect(), inside = e => { for (let p = e.parentElement; p; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowY)) return p.scrollHeight > p.clientHeight + 1 ? p : null; return null; };
  if (document.documentElement.scrollWidth > W) bad.push('page scrolls sideways ' + document.documentElement.scrollWidth);
  for (const e of all) { const r = box(e), s = inside(e);
    if (r.right > W + 1 || r.left < -1) bad.push('off the side: ' + name(e));
    if (!s && (r.bottom > H + 1 || r.top < -1)) bad.push('off the top or bottom: ' + name(e));
    if (!e.children.length && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow === 'hidden' && e.textContent.trim()) bad.push('text cut off: ' + name(e));
    if ([...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && parseFloat(getComputedStyle(e).fontSize) < 11.5) bad.push('small text ' + getComputedStyle(e).fontSize + ': ' + name(e)); }
  for (const e of all.filter(e => e.matches('button, a, input'))) { const r = box(e), s = inside(e), a = getComputedStyle(e, '::after'), pad = a.content !== 'none' && a.position === 'absolute' ? Math.max(0, -parseFloat(a.top) || 0) : 0;
    if (!e.closest('.names, .stations, p') && Math.min(r.width, r.height + 2 * pad) < 30) bad.push('hard to tap ' + Math.round(r.width) + 'x' + Math.round(r.height + 2 * pad) + ': ' + name(e));
    const v = s ? box(s) : { top: 0, bottom: H }, q = e.getClientRects()[0], y = q.top + q.height / 2, x = q.left + q.width / 2;
    if (y > v.top && y < v.bottom && !e.disabled) { const t = document.elementFromPoint(x, y); if (t && t !== e && !e.contains(t) && !t.contains(e)) bad.push('covered by ' + name(t) + ': ' + name(e)); }
    if (s && e.matches('.btns button') && (r.bottom > v.bottom + 1)) bad.push('button needs a scroll: ' + name(e)); }
  for (const e of all.filter(e => e.matches('button, .pill, .tiles div, #track li'))) { const g = document.createRange(); g.selectNodeContents(e); const t = g.getBoundingClientRect(), r = box(e); if (t.width && (t.left < r.left - .5 || t.right > r.right + .5)) bad.push('text spills out: ' + name(e)); }
  const hit = (a, b) => { const p = document.querySelector(a), q = document.querySelector(b); if (!p || !q || !see(p) || !see(q)) return; const r = box(p), s = box(q); if (r.left < s.right - 1 && s.left < r.right - 1 && r.top < s.bottom - 1 && s.top < r.bottom - 1) bad.push(a + ' overlaps ' + b); };
  for (const c of ['.maplibregl-ctrl-attrib', '#final', '#history', '#start', '#radio .set', '#result']) { hit('#track', c); hit('#home', c); hit('#histbtn', c); if (c[1] !== 'm') hit('.maplibregl-ctrl-attrib', c); }
  hit('#track', '#home'); hit('#track', '#histbtn'); hit('#home', '#histbtn');
  if (document.body.dataset.view === 'play' || document.body.dataset.view === 'result') { const c = document.querySelector(document.body.dataset.view === 'play' ? '#radio' : '#result'), r = box(c), t = document.querySelector('#track'), top = t && see(t) ? box(t).bottom : 0, room = r.left > W * .4 ? r.left / W : (r.top - top) / H; if (room < .33) bad.push('little map left: ' + Math.round(room * 100) + '%'); }
  return [...new Set(bad)]; }'''
total = 0
with sync_playwright() as pw:
    D = {**pw.devices, 'Galaxy A55': dict(pw.devices['Pixel 7'], viewport=dict(width=384, height=700), device_scale_factor=2.8)}
    b = pw.chromium.launch(channel='chrome', headless=True, args=['--mute-audio', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist']) if SIDE == 'android' else pw.webkit.launch(headless=True)
    for dev in [d for d in DEVICES if d in D or print('no such device', d)]:
        o = {k: v for k, v in D[dev].items() if k != 'default_browser_type'}
        cx = b.new_context(**o)
        if SIDE == 'iphone':
            cx.add_init_script(HOOK)
        p, errs, shots = cx.new_page(), [], []
        p.on('pageerror', lambda e: errs.append(str(e)))
        p.goto(URL)
        p.wait_for_selector('#daily:not([disabled])', timeout=60000)

        def look(name):
            global total
            shots.append(Image.open(__import__('io').BytesIO(p.screenshot())).convert('RGB'))
            bad = p.evaluate(SWEEP)
            total += len(bad)
            for x in bad:
                print(f'  {dev} | {name} | {x}')

        p.wait_for_timeout(1200)
        look('start')
        p.tap('#daily')
        if SIDE == 'iphone' and p.evaluate("__a.some(a => Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'volume').get.call(a) > 0) || !!window.AudioContext"):
            sys.exit('NOT SILENT, stopped')
        p.wait_for_timeout(1500)
        look('play')
        w, h = o['viewport']['width'], o['viewport']['height']
        for r in range(5):
            y = p.evaluate("(document.querySelector('#track').getBoundingClientRect().bottom + document.querySelector('#radio .set').getBoundingClientRect().top) / 2")
            x = p.evaluate("(() => { const l = document.querySelector('#radio').getBoundingClientRect().left; return l > innerWidth * .4 ? l / 2 : innerWidth / 2; })()")
            p.touchscreen.tap(x, y if x == w / 2 else h * .55)
            p.wait_for_timeout(300)
            if p.is_disabled('#guess'):
                print(f'  {dev} | a tap on the map did not place a pin')
                total += 1
                p.evaluate('__game.place([10, 45])')
            if r == 0:
                look('pin down')
            p.tap('#guess')
            if r == 0:
                p.wait_for_timeout(2000)
                look('result')
            p.tap('#next')
            p.wait_for_timeout(250)
        p.wait_for_timeout(2500)
        look('final')
        p.evaluate("() => { const H = JSON.parse(localStorage.getItem('radio.history')); for (let i = 1; i < 12; i++) H.unshift({ ...H[0], day: '2026-12-' + String(21 - i).padStart(2, '0'), total: 3000 * i + 1234 }); localStorage.setItem('radio.history', JSON.stringify(H)); }")
        p.tap('#histbtn')
        p.wait_for_timeout(1200)
        look('history')
        p.tap('#home')
        p.wait_for_timeout(900)
        look('start, played')
        if errs:
            total += 1
            print(f'  {dev} | script errors', errs[:2])
        H = 620
        S = [s.resize((round(s.width * H / s.height), H)) for s in shots]
        sheet = Image.new('RGB', (sum(s.width + 8 for s in S), H), '#777')
        x = 0
        for s in S:
            sheet.paste(s, (x, 0))
            x += s.width + 8
        sheet.save(OUT / f"{SIDE}-{re.sub(r'[^a-z0-9]+', '-', dev.lower())}.png")
        print('done', dev, o['viewport'])
        cx.close()
    b.close()
print('ALL PASS' if not total else f'FAILED {total}')
