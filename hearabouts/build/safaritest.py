"""A full game in Safari's engine at iPhone size, tapping like a finger. Silent: volume is held at 0 and there is no Web Audio; WebKit has no --mute-audio.  Usage: python safaritest.py <screenshot dir> [url]"""
import sys
from playwright.sync_api import sync_playwright

URL = sys.argv[2] if len(sys.argv) > 2 else 'http://localhost:8792/'
HOOK = '''delete window.AudioContext; delete window.webkitAudioContext; window.AudioContext = window.webkitAudioContext = undefined; window.__a = []; window.__plays = []; const A = window.Audio; window.Audio = function (...x) { const a = new A(...x); __a.push(a);
  a.volume = 0; Object.defineProperty(a, 'volume', { set() {}, get: () => 0 }); const play = a.play.bind(a); a.play = () => { __plays.push([a.src, navigator.userActivation ? navigator.userActivation.isActive : null]); return play(); }; return a; };'''
bad = []


def check(name, ok, extra=''):
    print('PASS' if ok else 'FAIL', name, extra)
    if not ok:
        bad.append(name)


with sync_playwright() as pw:
    b = pw.webkit.launch(headless=True)
    cx = b.new_context(**pw.devices['iPhone 15'])
    cx.add_init_script(HOOK)
    p, errs = cx.new_page(), []
    p.on('pageerror', lambda e: errs.append(str(e)))
    p.goto(URL)
    p.wait_for_selector('#daily:not([disabled])', timeout=60000)
    p.wait_for_timeout(1500)
    p.screenshot(path=sys.argv[1] + '/safari-1-start.png')
    p.tap('#daily')
    real = "Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'volume').get"
    if p.evaluate(f"__a.some(a => {real}.call(a) > 0) || !!window.AudioContext"):
        sys.exit('NOT SILENT, stopped')
    for r in range(5):
        for _ in range(30):
            live = p.is_visible('#live')
            if live:
                break
            p.wait_for_timeout(200)
        if r == 0:
            print('codecs', p.evaluate("['audio/mpeg', 'audio/aac', 'audio/ogg'].map(t => new Audio().canPlayType(t))"), 'sound', live, p.evaluate("__a.map(a => [a.readyState, a.paused, a.muted, a.error && a.error.code])"), repr(p.inner_text('#msg')))
            p.tap('#presets button:nth-child(3)')
            p.wait_for_timeout(1200)
            check('tapping 3 selects 3', p.get_attribute('#presets button:nth-child(3)', 'aria-pressed') == 'true' or not live)
            p.screenshot(path=sys.argv[1] + '/safari-2-play.png')
        p.touchscreen.tap(190, 290)
        p.wait_for_timeout(500)
        check(f'round {r + 1} pin by finger', p.locator('.pin').count() == 1 and p.is_enabled('#guess'), p.inner_text('#guess'))
        p.tap('#guess')
        p.wait_for_timeout(1800)
        if r == 0:
            p.screenshot(path=sys.argv[1] + '/safari-3-result.png')
        p.tap('#next')
        p.wait_for_timeout(400)
    p.wait_for_timeout(3000)
    p.screenshot(path=sys.argv[1] + '/safari-4-final.png')
    check('share button in view', p.evaluate("document.getElementById('share').getBoundingClientRect().bottom <= document.getElementById('final').getBoundingClientRect().bottom"))
    check('final score', '/ 50,000' in p.inner_text('#final h2'), p.inner_text('#final h2'))
    check('nothing runs off the side', not p.evaluate("[...document.querySelectorAll('header *, .card *, #radio *')].filter(e => e.offsetParent && (e.getBoundingClientRect().right > innerWidth + 1 || e.getBoundingClientRect().left < -1)).length"))
    check('no script errors', not errs, errs)
    b.close()
print('ALL PASS' if not bad else f'FAILED {bad}')
