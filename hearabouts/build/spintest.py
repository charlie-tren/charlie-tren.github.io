"""The final screen while the globe turns: does each flag glide with its city, does the globe hold its size and height, do names blink.  Usage: python spintest.py [url]"""
import sys
from playwright.sync_api import sync_playwright
URL = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:8792/'
LOG = '''() => new Promise(done => { const m = __game.map, out = [], t0 = performance.now();
  (function f() { const c = m.getCenter(), p = m.project(c);
    const marks = [...document.querySelectorAll('.maplibregl-marker')].map(e => { const b = e.getBoundingClientRect(); return [b.left + b.width / 2, b.top]; });
    out.push({ t: performance.now() - t0, lng: c.lng, lat: c.lat, z: m.getZoom(), x: p.x, y: p.y, marks, names: new Set(m.queryRenderedFeatures({ layers: ['l0', 'l1', 'l2'] }).filter(f => !(f.state.off > .5)).map(f => f.properties.n)).size });
    performance.now() - t0 < 4000 ? requestAnimationFrame(f) : done(out); })(); })'''
bad = []


def check(name, ok, extra=''):
    print('PASS' if ok else 'FAIL', name, extra)
    if not ok:
        bad.append(name)


with sync_playwright() as pw:
    b = pw.chromium.launch(channel='chrome', headless=True, args=['--mute-audio', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'])
    for w, h in ((1440, 900), (390, 844)):
        p = b.new_page(viewport=dict(width=w, height=h))
        p.goto(URL)
        p.wait_for_selector('#daily:not([disabled])', timeout=60000)
        cities = p.evaluate('''fetch("data/stations.json").then(r => r.json()).then(P => ["MX", "BR", "PL", "ID", "GR"].map(cc => P.find(x => x.cc === cc)).map(c => ({ id: c.id, city: c.city, cc: c.cc, at: c.at, me: [c.at[0] + 8, c.at[1] + 3], km: 900, pts: 3000, ok: true })))''')
        p.evaluate('R => localStorage.setItem("radio.history", JSON.stringify([{ day: "2026-12-01", kind: "daily", rounds: R, total: 15000 }]))', cities)
        p.reload()
        p.wait_for_selector('#daily:not([disabled])')
        p.click('#histbtn')
        p.click('[data-h="0"]')
        p.wait_for_timeout(5000)
        F = p.evaluate(LOG)
        step = [(b_['lng'] - a['lng'] + 540) % 360 - 180 for a, b_ in zip(F, F[1:])]
        check(f'{w} turns', sum(step) > 5, f'{sum(step):.1f} degrees, {len(F)} frames')
        check(f'{w} holds size and height', max(f['z'] for f in F) - min(f['z'] for f in F) < .002 and max(f['lat'] for f in F) - min(f['lat'] for f in F) < .01, [round(max(f[k] for f in F) - min(f[k] for f in F), 4) for k in ('z', 'lat', 'x', 'y')])
        # a gliding flag's path is smooth: how far each frame sits off the line between its neighbours
        jit = [max(abs(F[i]['marks'][k][a] - (F[i - 1]['marks'][k][a] + F[i + 1]['marks'][k][a]) / 2) for a in (0, 1)) for i in range(1, len(F) - 1) for k in range(len(F[0]['marks'])) if len(F[i + 1]['marks']) == len(F[i - 1]['marks']) == len(F[0]['marks'])]
        jit.sort()
        check(f'{w} flags glide', jit and jit[int(len(jit) * .95)] < .12, f"95% of frames within {jit[int(len(jit) * .95)]:.2f} px, worst {jit[-1]:.2f}" if jit else 'no flags')
        n = [f['names'] for f in F]
        print('     names shown:', min(n), 'to', max(n), '; changes', sum(a != b_ for a, b_ in zip(n, n[1:])))
        p.close()
    b.close()
print('ALL PASS' if not bad else f'FAILED {bad}')
sys.exit(bool(bad))
