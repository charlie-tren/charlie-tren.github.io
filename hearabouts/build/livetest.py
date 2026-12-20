"""Plays a full game on the published page, muted and headless. Usage: python livetest.py <screenshot dir>"""
import sys
from playwright.sync_api import sync_playwright

HOOK = '''window.__a = []; const A = window.Audio; window.Audio = function (...x) { const a = new A(...x); __a.push(a); return a; };'''
with sync_playwright() as pw:
    b = pw.chromium.launch(channel='chrome', headless=True, args=['--autoplay-policy=no-user-gesture-required', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'])
    p, errs, bad = b.new_page(viewport=dict(width=1440, height=900)), [], []
    p.add_init_script(HOOK)
    p.on('pageerror', lambda e: errs.append(str(e)))
    p.on('response', lambda r: bad.append((r.status, r.url)) if 'charlietrenorden' in r.url and r.status >= 400 else None)
    p.goto('https://charlietrenorden.com/hearabouts/')
    p.wait_for_selector('#daily:not([disabled])', timeout=60000)
    p.click('#daily')
    for r in range(5):
        ok = 0
        for _ in range(60):
            ok = p.evaluate('__a.filter(a => !a.muted && !a.paused && a.currentTime > .3).length')
            if ok:
                break
            p.wait_for_timeout(200)
        n = p.locator('#presets button').count()
        p.mouse.click(720, 400)
        p.wait_for_timeout(700)
        if r == 0:
            p.screenshot(path=sys.argv[1] + '/live-play.png')
        p.click('#guess')
        p.wait_for_timeout(1800)
        print('round', r + 1, 'sound' if ok else 'SILENT', n, 'stations', p.inner_text('.pts'))
        p.click('#next')
    p.wait_for_timeout(1500)
    print(p.inner_text('#final h2'), '| errors', errs, '| missing', bad)
    b.close()
