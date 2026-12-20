"""Play pressed on the opening screen: the globe's size and centre on every frame, against the ball's.  Usage: python handover.py [url]"""
import sys
from playwright.sync_api import sync_playwright
URL = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:8792/'
LOG = '''() => { const m = __game.map, out = window.__log = [], t0 = performance.now();
  (function f() { const d = 1.5 * innerHeight, c = m.getCenter(), r = 512 * 2 ** m.getZoom() / (2 * Math.PI * Math.cos(c.lat * Math.PI / 180)), p = m.project(c), b = __game.ball.place();
    out.push({ t: Math.round(performance.now() - t0), r: d * r / Math.sqrt(d * d + 2 * r * d), x: p.x, y: p.y, lat: c.lat, lon: c.lng, br: b.r, bx: b.x, by: b.y, blon: __game.ball.lon, o: +getComputedStyle(document.getElementById('ball')).opacity });
    if (performance.now() - t0 < 2500) requestAnimationFrame(f); })(); }'''
bad = []
with sync_playwright() as pw:
    b = pw.chromium.launch(channel='chrome', headless=True, args=['--autoplay-policy=no-user-gesture-required', '--mute-audio', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'])
    for w, h in ((1440, 900), (1920, 1080), (1280, 640), (390, 844), (360, 640)):
        for wait in (0, 2500):
            p = b.new_page(viewport=dict(width=w, height=h))
            p.goto(URL)
            p.wait_for_selector('#daily:not([disabled])', timeout=60000)
            p.wait_for_timeout(wait)
            p.evaluate(LOG)
            p.click('#free')
            p.wait_for_timeout(2700)
            L = [f for f in p.evaluate('__log') if f['o'] < 1]
            e = L[-1]
            seen = [f for f in L if f['o'] < .97]
            swing = max(f['r'] for f in seen) / min(f['r'] for f in seen) - 1
            over = max(max(f['r'] for f in seen) / max(seen[0]['r'], e['r']), min(seen[0]['r'], e['r']) / min(f['r'] for f in seen)) - 1
            apart = max((abs(f['r'] - f['br']) + abs(f['x'] - f['bx']) + abs(f['y'] - f['by']) for f in seen if f['o'] > .1), default=0)
            ok = swing < .03 and apart < 8
            print('PASS' if ok else 'FAIL', f'{w}x{h} after {wait} ms: size changes {swing:.1%}, overshoot {over:.1%}, ball and globe up to {apart:.0f} px apart, {len(L)} frames')
            if not ok:
                bad.append((w, h, wait))
                for f in L[::max(1, len(L) // 9)]:
                    print('    ', f['t'], 'ms  globe', round(f['r']), (round(f['x']), round(f['y'])), ' ball', round(f['br']), (round(f['bx']), round(f['by'])), ' lon', round(f['lon'], 1), round(f['blon'], 1), ' opacity', round(f['o'], 2))
            p.close()
    b.close()
print('ALL PASS' if not bad else f'FAILED {bad}')
sys.exit(bool(bad))
