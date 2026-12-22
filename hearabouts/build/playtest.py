"""Plays the game end to end in real Chrome. Usage: python playtest.py <screenshot dir>"""
import collections
import json, re, struct, sys, time
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright

URL, OUT = 'http://localhost:8792/', Path(sys.argv[1])
OUT.mkdir(parents=True, exist_ok=True)
fails = []
REJECTED = ["Guess where the radio's from", 'Pin the globe', 'See the result', 'Hear the radio', 'Take it on', 'points to play for', 'Five cities, live on air', 'Same Five', "Today's Five", ' out of 50,000']  # lines Charlie has turned down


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
  return m.queryRenderedFeatures({ layers: ['l0', 'l1', 'l2'] }).filter(f => !(f.state.off > .5)).filter(f => { const p = m.project(f.geometry.coordinates); return Math.hypot(Math.abs(p.x - c.x) + Math.min(30, f.properties.n.length * 3), p.y - c.y) > r + 4; }).map(f => f.properties.n); }'''

src = ''.join((Path(__file__).parent.parent / f).read_text(encoding='utf-8') for f in ('game.js', 'index.html'))
check('no line he has turned down', not [w for w in REJECTED if w.lower() in src.lower()], [w for w in REJECTED if w.lower() in src.lower()])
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
        check(f'{size} start line fits on one line', len(line.split()) <= 7 and p.evaluate("(e => e.offsetHeight < 1.7 * parseFloat(getComputedStyle(e).fontSize))(document.getElementById('startline'))"), line)
        check(f'{size} start line is not a pair of slogans', line.count('.') < 2, line)
        check(f'{size} start fits', not overflow(p), overflow(p))
        p.click('#daily')
        sound = 0
        for r in range(5):
            sound += wait_on(p)
            if r == 2:
                p.wait_for_timeout(2500)
                for i in (1, 2):
                    p.click(f'#presets button:nth-child({i + 1})', force=True)
                    p.wait_for_timeout(800)
                    wait_on(p)
                heard = p.evaluate('__game.radio.heard.size')
                p.screenshot(path=OUT / f'{size}-2b-all-three.png')
            at = p.evaluate('(() => { const c = __game.G.cities[__game.G.r].at; return c; })()')
            off = [0, 6, 15, 40, 0][r]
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
                check(f'{size} all three stations heard, full points kept', heard == 3 and abs(full - q['pts']) <= 3 and '-' not in p.inner_text('#result .split'), [heard, full, q['pts']])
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
        check(f'{size} a flag and a guess for every round', p.locator('.mast').count() == 5 and p.locator('.pinwrap.still').count() == 5)
        check(f'{size} out of 50,000', '/ 50,000' in p.inner_text('#final h2'), p.inner_text('#final h2'))
        H = p.evaluate("JSON.parse(localStorage.getItem('radio.history'))")
        if not any(r.get('city') for r in H[0]['rounds']):
            check(f'{size} right country is full points, wrong is under 8,001', all(r['pts'] == 10000 if r['ok'] else r['pts'] <= 8000 for r in H[0]['rounds']) and H[0]['rounds'][0]['ok'], [(r['cc'], r['ok'], r['km'], r['pts']) for r in H[0]['rounds']])
        check(f'{size} saved once', len(H) == 1 and H[0]['total'] == sum(r['pts'] for r in H[0]['rounds']), [r['pts'] for r in H[0]['rounds']])
        if size == 'desktop':
            p.click('#share')
            p.wait_for_timeout(400)
            text = p.evaluate('navigator.clipboard.readText()')
            print(text)
            link = text.split('\n')[-1]
            check('no score a phone turns into a phone number', not re.search(r'\d[ ./()\u200b\u2060-]+\d', text.replace(link, '')), text)  # WhatsApp on Android linked the middle of "21,918 / 50,000"
            check('shared score reads as it does in the game', p.inner_text('#final h2').strip() in text.replace('\u200c', ''), text)
            check('share link is short', len(link.split('#')[1]) <= 10, link)
            check('share names no place', not any(p.evaluate('cc => new Intl.DisplayNames(["en"], { type: "region" }).of(cc)', r['cc']) in text or (r.get('city') or '?') in text for r in H[0]['rounds']))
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
        rows, right = p.locator('.conts li').all_inner_texts(), {r['cc'] for r in H[0]['rounds'] if r['ok']}
        tally = [list(map(int, re.findall(r'\d+', r))) for r in rows]
        check(f'{size} continents add up', len(rows) >= 5 and [sum(c) for c in zip(*tally)] == list(map(int, re.findall(r'\d+', p.inner_text('.found')))) and sum(c[0] for c in tally) == len(right), rows)
        worst = max(blue(f) for f in OUT.glob(f'{size}-*.png') if 'start' not in f.name)  # the ball on the start screen is blue on purpose
        check(f'{size} no blue tiles', worst < .005, worst)
        check(f'{size} history fits', not overflow(p), overflow(p))
        hang = p.evaluate(EDGE)
        check(f'{size} no name hangs off the globe', not hang, hang)
        p.click('[data-h="0"]')
        check(f'{size} old game reopens', p.evaluate('document.body.dataset.view') == 'final')
        p.reload()
        p.wait_for_selector('#daily:not([disabled])')
        check(f'{size} daily is once a day', 'See Your Guesses' in p.inner_text('#daily'))
        check(f'{size} no script errors', not errs, errs)
        cx.close()

    # scores and links from when a game was out of 25,000
    cx = b.new_context(viewport=dict(width=1200, height=760))
    p = cx.new_page()
    p.goto(URL)
    p.wait_for_selector('#daily:not([disabled])')
    ids = p.evaluate("__game.five('x').map(c => c.id)")
    p.evaluate("""ids => { localStorage.removeItem('radio.scale'); localStorage.setItem('radio.history', JSON.stringify([{ day: '2026-12-20', kind: 'free', total: 12000, rounds: ids.map(id => ({ id, city: 'X', cc: 'FR', at: [2, 48], me: [3, 48], km: 1, pts: 2400, ok: true })) }])); location.hash = `#p=${ids.join('.')}&s=12000`; location.reload(); }""", ids)
    p.wait_for_timeout(1500)
    p.wait_for_selector('#daily:not([disabled])')
    p.reload()
    p.wait_for_selector('#daily:not([disabled])')
    old = p.evaluate("JSON.parse(localStorage.getItem('radio.history'))[0]")
    check('old scores are doubled once', old['total'] == 24000 and old['rounds'][0]['pts'] == 4800, old['total'])
    check('an old link is doubled', '24,000' in p.inner_text('#startline'), p.inner_text('#startline'))
    p.evaluate("ids => { location.hash = `#p=${ids.join('.')}&t=12000`; }", ids)
    p.wait_for_timeout(1500)
    check('a new link is not', '12,000' in p.inner_text('#startline'), p.inner_text('#startline'))
    for h, seed in (('#kzrtm-4321', "'kzrtm'"), ('#kzrt-4321', "'kzrt'"), ('#1221-4321', "'2026-12-21'"), ('#0101-4321', "new Date().getFullYear() + '-01-01'")):
        p.evaluate('h => { location.hash = h; }', h)
        p.wait_for_timeout(1500)
        p.click('#daily')
        check(f'{h} opens its own five', p.evaluate(f"__game.G.beat === 4321 && __game.G.cities.map(c => c.id).join() === __game.five({seed}).map(c => c.id).join()"))
        p.click('#home')
    # free games stay out of History
    p.evaluate("() => { const H = JSON.parse(localStorage.getItem('radio.history')); H.push({ ...H[0], kind: 'daily', day: '2026-12-19' }); localStorage.setItem('radio.history', JSON.stringify(H)); }")
    p.click('#histbtn')
    check('history is daily games only', p.locator('#history [data-h]').count() == 1 and p.locator('#history [data-h="1"]').count() == 1 and p.inner_text('.tiles b >> nth=0') == '1')
    p.click('#home')
    p.click('#daily')
    p.evaluate("__game.map.jumpTo({ center: [2.17, 41.42], zoom: 9 })")
    p.wait_for_timeout(5000)
    p.screenshot(path=OUT / 'near.png')
    im = Image.open(OUT / 'near.png').convert('L').crop((100, 80, 1100, 560))
    px = im.load()
    flat = sum(px[x, y] == px[x + 1, y] for x in range(0, 500) for y in range(0, 480, 4)) / 60000
    check('close up is a sharp photo', p.evaluate("__game.map.isSourceLoaded('near')") and flat < .5, round(flat, 2))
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
    check('silent station skipped', p.evaluate('u => __game.radio.on[__game.radio.i][1] !== u', urls['u'][1]), p.evaluate('[__game.radio.i, __game.radio.state]'))
    cx.close()

    cx = b.new_context(viewport=dict(width=1440, height=900))
    p = cx.new_page()
    p.goto(URL)
    p.wait_for_selector('#daily:not([disabled])')
    P = json.load(open(Path(__file__).resolve().parent.parent / 'data/places.json', encoding='utf-8'))
    days = p.evaluate("Array.from({ length: 365 }, (_, i) => __game.five('d' + i).map(c => [c.name, c.cc, c.cont, c.on.slice(0, 3).map(o => o[1]), c.on[0][4]]))")
    flat = [c for d in days for c in d]
    check('five different countries every day', all(len({c[1] for c in d}) == 5 for d in days))
    print('a year of dailies uses', len({c[1] for c in flat}), 'countries and', len({u for c in flat for u in c[3]}), 'stations')
    towns = {q['cc']: len({o[5] or o[1] for o in q['on']}) for q in json.load(open(Path(__file__).resolve().parent.parent / 'data/stations.json', encoding='utf-8'))}
    dials = p.evaluate("Array.from({ length: 200 }, (_, i) => __game.five('d' + i)).flat().map(c => [c.cc, c.on.slice(0, 3).map(o => o[5] || o[1])])")
    twice = [d for d in dials if towns[d[0]] >= 3 and len(set(d[1])) < 3]
    check('no two stations from one city when there are others', not twice, twice[:3])
    check('two continents or more every day', all(len({c[2] for c in d}) >= 2 for d in days), collections.Counter(len({c[2] for c in d}) for d in days))
    check('first station is in the local language', all(c[4] or c[1] == 'GB' for c in flat))
    dates = p.evaluate("""Array.from({ length: 364 }, (_, i) => { const d = new Date(2026, 11, 28 + i, 12), k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; return __game.five(k).map(c => c.cc); })""")
    check('every date has five countries', all(len(d) == 5 for d in dates))
    often = collections.Counter(c for d in dates for c in d)
    check('no country comes up over 2.5 times as often as the average', often.most_common(1)[0][1] < 2.5 * 1820 / len(often), (often.most_common(3), round(1820 / len(often))))
    check('no country twice in a week of dailies', all(len({c for d in dates[i:i + 7] for c in d}) == 35 for i in range(0, 364, 7)))
    was, here = {'2026-12-20': 'Montreal,Montevideo,Trbovlje,Minsk,Río Blanco', '2026-12-21': 'Rome,Bratislava,Buenos Aires,Phnom Penh,Panama City', '2026-12-22': 'Zurich,Moscow,Arequipa,Mérida,Bogotá'}, {q['city'] for q in P}
    p.evaluate("location.hash = '#1221-4321'")  # an old link is what fetches the cities
    p.wait_for_timeout(1500)
    now = {d: p.evaluate('d => __game.five(d).map(c => c.city)', d) for d in was}
    left = {d: [c for c in was[d].split(',') if c in here] for d in was}  # a city whose stations went is replaced, the rest stay
    check('days already played keep their cities', all(now[d][:len(left[d])] == left[d] for d in was), now)
    p.click('#daily')
    p.evaluate("__game.place([10, 45])")
    p.click('#guess')
    check('an old link is still scored to the city', 'km away' in p.inner_text('#result .split') and p.inner_text('#result .place').startswith('Rome'), p.inner_text('#result .split'))
    p.evaluate("location.hash = ''")
    p.wait_for_timeout(500)
    old = [c['cc'] for d in ('a', 'b', 'c') for c in p.evaluate(f"__game.five('{d}').map(c => ({{ cc: c.cc }}))")]
    p.evaluate("cc => localStorage.setItem('radio.history', JSON.stringify([0, 1, 2].map(i => ({ day: '2026-01-0' + (i + 1), kind: 'free', total: 0, rounds: cc.slice(i * 5, i * 5 + 5).map(c => ({ cc: c, ok: false, pts: 0, me: [0, 0], at: [0, 0] })) }))))", old)
    seen = []
    for _ in range(6):
        p.reload()
        p.wait_for_selector('#daily:not([disabled])')
        p.click('#free')
        seen += p.evaluate('__game.G.cities.map(c => c.cc)')
    check('free play leaves out the last three games', len(seen) == 30 and not set(seen) & set(old), sorted(set(seen) & set(old)))
    print('sample', [[c[0] for c in d] for d in days[:3]])
    b.close()
print('FAILED' if fails else 'ALL PASS', fails)
