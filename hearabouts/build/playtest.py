"""Plays the game end to end in real Chrome. Usage: python playtest.py <screenshot dir>"""
import json, struct, sys, time
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright

URL, OUT = 'http://localhost:8792/', Path(sys.argv[1])
OUT.mkdir(parents=True, exist_ok=True)
fails = []


def check(name, ok, extra=''):
    print('PASS' if ok else 'FAIL', name, extra)
    if not ok:
        fails.append(name)


def silence(seconds=30, rate=8000):
    n = rate * seconds
    return b'RIFF' + struct.pack('<I', 36 + n * 2) + b'WAVEfmt ' + struct.pack('<IHHIIHH', 16, 1, 1, rate, rate * 2, 2, 16) + b'data' + struct.pack('<I', n * 2) + bytes(n * 2)


def wait_on(p, s=14):
    for _ in range(s * 2):
        if p.evaluate('__game.radio.state') == 'on':
            return True
        p.wait_for_timeout(500)
    return False


def blue(path):
    im = Image.open(path).convert('RGB').resize((200, 200))
    return sum(b > 130 and r < 90 and g < 70 for r, g, b in im.getdata()) / 40000


def overflow(p):
    return p.evaluate('''() => [...document.querySelectorAll('header *, .card *, #radio *')].filter(e => e.offsetParent && !e.closest('canvas')).filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.left < -1); }).map(e => e.tagName + '#' + e.id + '.' + e.className).slice(0, 8)''')


EDGE = '''() => { const m = __game.map, c = m.project(m.getCenter()), r = 512 * 2 ** m.getZoom() / (2 * Math.PI * Math.cos(m.getCenter().lat * Math.PI / 180));
  return m.queryRenderedFeatures({ layers: ['l0', 'l1', 'l2'] }).filter(f => !f.state.off).filter(f => { const p = m.project(f.geometry.coordinates); return Math.hypot(Math.abs(p.x - c.x) + Math.min(30, f.properties.n.length * 3), p.y - c.y) > r + 4; }).map(f => f.properties.n); }'''

with sync_playwright() as pw:
    b = pw.chromium.launch(channel='chrome', headless=True, args=['--autoplay-policy=no-user-gesture-required', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'])
    for size, (w, h) in dict(desktop=(1440, 900), phone=(390, 844)).items():
        cx = b.new_context(viewport=dict(width=w, height=h), has_touch=size == 'phone', permissions=['clipboard-read', 'clipboard-write'])
        p, errs = cx.new_page(), []
        p.on('pageerror', lambda e: errs.append(str(e)))
        p.goto(URL)
        p.wait_for_selector('#daily:not([disabled])', timeout=60000)
        p.wait_for_timeout(2500)
        p.screenshot(path=OUT / f'{size}-1-start.png')
        line = p.inner_text('#startline')
        check(f'{size} start line is six words or fewer', len(line.split()) <= 6, line)
        check(f'{size} start fits', not overflow(p), overflow(p))
        p.click('#daily')
        sound = 0
        for r in range(5):
            sound += wait_on(p)
            if r == 2:
                p.wait_for_timeout(2500)
                free = p.evaluate('[__game.radio.paid.size, __game.radio.i]')
                p.evaluate('__game.tune(1)')
                p.wait_for_timeout(1500)
                p.evaluate('i => __game.tune(i)', free[1])
                p.wait_for_timeout(700)
                paid = p.evaluate('__game.radio.paid.size')
                check(f'{size} first station free, second costs once', free[0] == 0 and paid == 1, [free[0], paid])
                p.screenshot(path=OUT / f'{size}-2b-paid.png')
            at = p.evaluate('(() => { const c = __game.G.cities[__game.G.r].at; return c; })()')
            off = [0.2, 6, 15, 40, 0.1][r]
            p.evaluate('([x, y]) => __game.place([x, y])', [at[0] + off, at[1]])
            if r == 0:
                p.wait_for_timeout(2000)
                p.screenshot(path=OUT / f'{size}-2-play.png')
                check(f'{size} play fits', not overflow(p), overflow(p))
            p.click('#guess')
            p.wait_for_timeout(2600)
            if r == 2:
                q = p.evaluate('__game.G.rounds[2]')
                full = p.evaluate('([d, r]) => { const s = __game.score(d, r); return s.dist + s.land; }', [q['km'], q['ok']])
                check(f'{size} extra station takes 500', abs(full - 500 - q['pts']) <= 2, [full, q['pts']])
            if r == 2:
                p.screenshot(path=OUT / f'{size}-3-result.png')
                check(f'{size} result fits', not overflow(p), overflow(p))
            p.click('#next')
        check(f'{size} sound in every round', sound == 5, sound)
        took = p.evaluate('__game.radio.took')
        check(f'{size} tunes within 1.5 s', sorted(took)[len(took) // 2] < 700 and max(took) < 1500, took)
        check(f'{size} every line closed at the end', p.evaluate('__game.lines.size') == 0)
        p.wait_for_timeout(3000)
        p.screenshot(path=OUT / f'{size}-4-final.png')
        H = p.evaluate("JSON.parse(localStorage.getItem('radio.history'))")
        check(f'{size} saved once', len(H) == 1 and H[0]['total'] == sum(r['pts'] for r in H[0]['rounds']), [r['pts'] for r in H[0]['rounds']])
        if size == 'desktop':
            p.click('#share')
            p.wait_for_timeout(400)
            text = p.evaluate('navigator.clipboard.readText()')
            print(text)
            link = text.split('\n')[-1]
            check('share names no city', not any(r['city'] in text for r in H[0]['rounds']))
            p2 = b.new_context(viewport=dict(width=1440, height=900)).new_page()
            p2.goto(link)
            p2.wait_for_selector('#daily:not([disabled])')
            check('friend sees the score to beat', f"{H[0]['total']:,}" in p2.inner_text('#startline'), p2.inner_text('#startline'))
            p2.click('#daily')
            check('friend gets the same five', p2.evaluate('__game.G.cities.map(c => c.id)') == [r['id'] for r in H[0]['rounds']])
            p2.close()
        p.click('#histbtn')
        p.wait_for_timeout(900)
        p.screenshot(path=OUT / f'{size}-5-history.png')
        check(f'{size} countries counted', f"{len({r['cc'] for r in H[0]['rounds'] if r['ok']})} of" in p.inner_text('.found'), p.inner_text('.found'))
        worst = max(blue(f) for f in OUT.glob(f'{size}-*.png') if 'start' not in f.name)  # the ball on the start screen is blue on purpose
        check(f'{size} no blue tiles', worst < .005, worst)
        check(f'{size} history fits', not overflow(p), overflow(p))
        hang = p.evaluate(EDGE)
        check(f'{size} no name hangs off the globe', not hang, hang)
        p.click('[data-h="0"]')
        check(f'{size} old game reopens', p.evaluate('document.body.dataset.view') == 'final')
        p.reload()
        p.wait_for_selector('#daily:not([disabled])')
        check(f'{size} daily is once a day', 'See the result' in p.inner_text('#daily'))
        check(f'{size} no script errors', not errs, errs)
        cx.close()

    cx = b.new_context(viewport=dict(width=1440, height=900))
    p = cx.new_page()
    p.goto(URL)
    p.wait_for_selector('#daily:not([disabled])')
    p.click('#free')
    wait_on(p)
    p.click('#presets button:nth-child(2)', force=True)
    p.wait_for_timeout(1000)
    wait_on(p)
    check('free play: stations cost nothing', p.evaluate('[__game.radio.i, __game.radio.paid.size]') == [1, 0] and '500' not in p.inner_text('#presets'), p.inner_text('#presets'))
    cx.close()

    # a dead station, then a silent one, then nothing at all
    cx = b.new_context(viewport=dict(width=1440, height=900))
    p = cx.new_page()
    p.goto(URL)
    p.wait_for_selector('#daily:not([disabled])')
    urls = p.evaluate("fetch('data/places.json').then(r => r.json()).then(P => P.filter(p => p.on.length > 3 && p.on[1][3]).slice(0, 1).map(p => ({ id: p.id, u: p.on.map(o => o[1]) }))[0])")
    wav = silence()
    p.route(lambda u: u == urls['u'][0], lambda r: r.abort())
    p.route(lambda u: u == urls['u'][1], lambda r: r.fulfill(body=wav, headers={'content-type': 'audio/wav', 'access-control-allow-origin': '*'}))
    p.evaluate("id => { location.hash = `#p=${Array(5).fill(id).join('.')}&s=1` }", urls['id'])
    p.wait_for_timeout(500)
    p.click('#daily')
    p.wait_for_timeout(2500)
    check('dead station skipped', p.evaluate('u => __game.radio.on[__game.radio.i][1] !== u', urls['u'][0]) and p.evaluate('__game.radio.i') == 0, p.evaluate('__game.radio.i'))
    p.wait_for_timeout(16000)
    check('skipping a dead station is free', p.evaluate('__game.radio.paid.size') == 0)
    check('silent station skipped', p.evaluate('u => __game.radio.on[__game.radio.i][1] !== u', urls['u'][1]), p.evaluate('[__game.radio.i, __game.radio.state]'))
    cx.close()

    cx = b.new_context(viewport=dict(width=1440, height=900))
    p = cx.new_page()
    p.goto(URL)
    p.wait_for_selector('#daily:not([disabled])')
    P = json.load(open('../data/places.json', encoding='utf-8'))
    days = p.evaluate("Array.from({ length: 365 }, (_, i) => __game.five('d' + i).map(c => [c.city, c.cc, c.cont, c.pop]))")
    flat = [c for d in days for c in d]
    check('five different countries every day', all(len({c[1] for c in d}) == 5 for d in days))
    print('a year of dailies uses', len({c[0] for c in flat}), 'cities in', len({c[1] for c in flat}), 'countries; median population', sorted(c[3] for c in flat)[len(flat) // 2])
    print('sample', [[f'{c[0]}, {c[1]}' for c in d] for d in days[:3]])
    b.close()
print('FAILED' if fails else 'ALL PASS', fails)
