"""The dial: it stays put when the window is hidden, any station opens at any time, and dead stations are swapped in place. Muted, headless."""
import sys
from playwright.sync_api import sync_playwright

URL = 'http://localhost:8792/'
fails = []


def check(name, ok, extra=''):
    print('PASS' if ok else 'FAIL', name, extra)
    if not ok:
        fails.append(name)


def on(p, s=14):
    for _ in range(s * 5):
        if p.evaluate('__game.radio.state') == 'on':
            return True
        p.wait_for_timeout(200)
    return False


with sync_playwright() as pw:
    b = pw.chromium.launch(channel='chrome', headless=True, args=['--autoplay-policy=no-user-gesture-required', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'])

    def start():
        p = b.new_page(viewport=dict(width=1440, height=900))
        p.goto(URL)
        p.wait_for_selector('#daily:not([disabled])', timeout=60000)
        return p

    p = start()
    P = p.evaluate("fetch('data/stations.json').then(r => r.json())")
    few = [c['name'] for c in P if len(c['on']) < 3]
    check('three stations in every country', not few, f'{len(few)} short')
    full = [c for c in P if len(c['on']) > 2 and all(o[3] for o in c['on'][:3])]
    p.evaluate("id => { location.hash = `#p=${Array(5).fill(id).join('.')}&s=1` }", full[0]['id'])
    p.wait_for_timeout(500)
    p.click('#daily')
    on(p)
    check('a round opens on 1', p.evaluate('__game.radio.i') == 0, p.evaluate('__game.radio.i'))
    first = p.evaluate('__game.radio.on[0][1]')
    p.wait_for_timeout(700)
    check('the live light is on with sound', p.is_visible('#live'))
    p.locator('#presets button').nth(2).click(force=True)
    p.wait_for_timeout(400)
    on(p)
    check('3 opens straight from 1', p.evaluate('__game.radio.i') == 2, p.evaluate('__game.radio.i'))
    p.keyboard.press('1')
    p.wait_for_timeout(400)
    on(p)
    check('1 is still the same station', p.evaluate('__game.radio.on[__game.radio.i][1]') == first and p.evaluate('__game.radio.i') == 0)
    p.click('#play')
    p.wait_for_timeout(500)
    check('the live light is off when paused', not p.is_visible('#live'))
    p.click('#play')
    on(p)
    p.locator('#presets button').nth(1).click(force=True)
    p.wait_for_timeout(800)
    on(p)
    p.evaluate('window.requestAnimationFrame = () => 0')  # what Chrome does to a covered or hidden window
    p.wait_for_timeout(14000)
    check('stays on 2 with the window hidden', p.evaluate('__game.radio.i') == 1, p.evaluate('[__game.radio.i, __game.radio.state, __game.radio.dead.size]'))
    p.locator('#presets button').nth(2).click(force=True)
    p.wait_for_timeout(800)
    on(p)
    check('3 opens with the window hidden', p.evaluate('__game.radio.i') == 2, p.evaluate('__game.radio.i'))
    p.close()

    if 'before' not in sys.argv:
        spare = next(c for c in full if len(c['on']) > 3)
        p = start()
        p.evaluate("id => { location.hash = `#p=${Array(5).fill(id).join('.')}&s=1` }", spare['id'])
        p.wait_for_timeout(500)
        p.click('#daily')
        on(p)
        p.keyboard.press('2')
        p.wait_for_timeout(800)
        on(p)
        was = p.evaluate('__game.radio.on[1][1]')
        p.route(lambda u: u == was, lambda r: r.abort())
        p.evaluate("u => __game.lines.get(u).a.dispatchEvent(new Event('error'))", was)
        p.wait_for_timeout(1500)
        on(p)
        check('a dying station is replaced in place', p.evaluate('__game.radio.i') == 1 and p.evaluate('__game.radio.on[1][1]') != was,
              p.evaluate('[__game.radio.i, __game.radio.state]'))
        check('still three on the dial', p.locator('#presets button').count() == 3 and p.locator('#presets button.dead').count() == 0)
        p.close()
    b.close()
print('FAILED' if fails else 'ALL PASS', fails)
