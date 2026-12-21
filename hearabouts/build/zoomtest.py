"""Zooming in on a city where it is night, and one where it is day: no jump in brightness, and night stays night.  Usage: python zoomtest.py <screenshot folder>  (local only: the live page hides __game)"""
import io, math, sys, time
from pathlib import Path
from PIL import Image, ImageStat
from playwright.sync_api import sync_playwright
OUT = Path(sys.argv[1])
URL = 'http://localhost:8792/'
bad = []


def check(name, ok, extra=''):
    print('PASS' if ok else 'FAIL', name, extra)
    if not ok:
        bad.append(name)


def look(p):
    return Image.open(io.BytesIO(p.screenshot())).convert('RGB').crop((100, 80, 1100, 560))


light = lambda im: ImageStat.Stat(im.convert('L')).mean[0]
typical = lambda im: ImageStat.Stat(im.convert('L')).median[0]  # a big lit city lifts the mean, not this

with sync_playwright() as pw:
    b = pw.chromium.launch(channel='chrome', headless=True, args=['--mute-audio', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'])
    p = b.new_page(viewport=dict(width=1200, height=760))
    errs = []
    p.on('pageerror', lambda e: errs.append(str(e)))
    if '--break' in sys.argv:  # the bug this guards: night gone close up
        p.route('**/game.js*', lambda r: r.fulfill(content_type='text/javascript', body=(Path(__file__).parent.parent / 'game.js').read_text(encoding='utf-8').replace('const a = alpha[k] / 255', 'const a = 0')))
    p.goto(URL)
    p.wait_for_selector('#daily:not([disabled])', timeout=60000)
    P = p.evaluate('fetch("data/places.json").then(r => r.json())')
    p.click('#daily')
    p.wait_for_timeout(1500)
    noon = -15 * (time.time() % 86400 / 3600 - 12)
    high = lambda c: math.cos(math.radians(c['at'][0] - noon)) * math.cos(math.radians(c['at'][1]))
    big = [c for c in P if c['pop'] > 1e6]
    for name, city in (('night', min((c for c in big if c['at'][1] > 0), key=high)), ('day', max(big, key=high))):
        at, row = city['at'], []
        for z in (5, 6, 6.5, 7, 7.5, 8, 9, 10):  # settled at each zoom
            p.evaluate('([c, z]) => { __game.map.jumpTo({ center: c, zoom: z }); }', [at, z])
            try:
                p.wait_for_function('__game.map.areTilesLoaded()', timeout=12000)
            except Exception:
                print('  slow tiles at', z)
            p.wait_for_timeout(2500 if z == 5 else 500)
            row.append(look(p))
        L = [light(i) for i in row]
        step = max(abs(x - y) for x, y in zip(L, L[1:]))
        print(' ', city['city'], [round(x) for x in L])
        if name == 'night':
            T = [typical(i) for i in row]
            check('night stays dark', max(T[2:]) < 1.8 * T[1] + 12, T)
        check(f'{name}: no jump between zooms', step < 28, round(step))
        W = Image.new('RGB', (4 * 500, 2 * 240))
        for i, im in enumerate(row):
            W.paste(im.resize((500, 240)), (i % 4 * 500, i // 4 * 240))
        W.save(OUT / f'zoom-{name}.png')
        # the way a person does it: one run in with nothing loaded ahead
        p.evaluate('c => { __game.map.jumpTo({ center: [c[0] + .1, c[1]], zoom: 4.5 }); }', at)
        p.wait_for_timeout(2500)
        p.evaluate('() => { __game.map.zoomTo(9.5, { duration: 3000, essential: true }); }')
        run = []
        for _ in range(16):
            run.append(look(p))
            p.wait_for_timeout(180)
        W = Image.new('RGB', (4 * 500, 4 * 240))
        for i, im in enumerate(run):
            W.paste(im.resize((500, 240)), (i % 4 * 500, i // 4 * 240))
        W.save(OUT / f'zoomrun-{name}.png')
        R = [light(i) for i in run]
        step = max(abs(x - y) for x, y in zip(R, R[1:]))
        print('  on the move', [round(x) for x in R])
        check(f'{name}: no flash while zooming', step < 30, round(step))
    check('no script errors', not errs, errs[:2])
    b.close()
print('ALL PASS' if not bad else 'FAILED', bad)
