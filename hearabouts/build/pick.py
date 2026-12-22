"""raw.json (Radio Browser) -> candidates.json: local-sounding stations for each country."""
import collections, json, math, re, unicodedata
from urllib.parse import urlparse
from shapely.geometry import shape, Point
from shapely.prepared import prep

raw = json.load(open('raw.json', encoding='utf-8'))
topo = json.load(open('countries-50m.json'))
info = {}
BANNED = [l.split('#')[0].strip() for l in open('banned.txt', encoding='utf-8') if l.split('#')[0].strip()]
ALLOWED = [l.split('#')[0].strip() for l in open('allowed.txt', encoding='utf-8') if l.split('#')[0].strip()]
ON = {p['cc']: len(p['on']) for p in json.load(open('../data/stations.json', encoding='utf-8'))}
RENAMED = {'Democratic Republic of the Congo': 'DR Congo', 'Republic of the Congo': 'Congo', 'Curacao': 'Curaçao', 'The Netherlands': 'Netherlands', 'Timor Leste': 'Timor-Leste', 'Sao Tome and Principe': 'São Tomé and Príncipe'}
for l in open('countryInfo.txt', encoding='utf-8'):
    if l.startswith('#'):
        continue
    f = l.rstrip('\n').split('\t')
    info[f[0]] = dict(num=f[2].zfill(3), name=RENAMED.get(f[4], f[4]), cont=f[8], people=int(f[7] or 0), en=f[15].startswith('en') and f[0] not in ('IN', 'PR'))

sx, sy = topo['transform']['scale']
tx, ty = topo['transform']['translate']
arcs = []
for a in topo['arcs']:
    x = y = 0
    pts = []
    for dx, dy in a:
        x += dx
        y += dy
        pts.append((x * sx + tx, y * sy + ty))
    arcs.append(pts)


def ring(ids):
    out = []
    for i in ids:
        p = arcs[i] if i >= 0 else arcs[~i][::-1]
        out += p if not out else p[1:]
    return out


poly = {}
for g in topo['objects']['countries']['geometries']:
    if 'id' not in g:
        continue
    ps = [g['arcs']] if g['type'] == 'Polygon' else g['arcs']
    s = shape({'type': 'MultiPolygon', 'coordinates': [[ring(r) for r in p] for p in ps]}).buffer(0)
    poly[g['id']] = prep(s.buffer(.35))

RENAME = {'Petaẖ Tiqva': 'Petah Tikva', 'Köln': 'Cologne', 'Gent': 'Ghent', 'Sevilla': 'Seville', 'Luzern': 'Lucerne', 'Århus': 'Aarhus', 'Zürich': 'Zurich', 'Montréal': 'Montreal', 'Québec': 'Quebec City', 'Hannover': 'Hanover',
          'Lárisa': 'Larissa', 'Karpenísi': 'Karpenisi', 'Thessaloníki': 'Thessaloniki', 'Gasteiz / Vitoria': 'Vitoria-Gasteiz', 'Donostia / San Sebastián': 'San Sebastián', 'Santiago de Querétaro': 'Querétaro',
          'León de los Aldama': 'León', 'Victoria de Durango': 'Durango', 'Acapulco de Juárez': 'Acapulco', 'Halle (Saale)': 'Halle', 'Makkah': 'Mecca', 'Madinah': 'Medina', 'Nizhniy Novgorod': 'Nizhny Novgorod',
          'New York City': 'New York', 'İzmir': 'Izmir', 'Ludwigshafen am Rhein': 'Ludwigshafen', 'Al Fallujah': 'Fallujah', 'Xi’an': "Xi'an"}


def tidy(n, cc=''):
    """One English spelling, without the transliteration marks nobody writes (Ghāziābād, Al Fallūjah)."""
    if cc not in ('LV', 'LT') and re.search('[āīūēōĀĪŪĒŌḩḨḑḐţŢşŞṟ‘’ʻʼ]', n) and cc not in ('RO', 'MD', 'TR', 'AZ', 'TM'):
        n = ''.join(c for c in unicodedata.normalize('NFKD', n.replace('’', "'").replace('‘', '').replace('ʻ', '').replace('ʼ', "'")) if not unicodedata.combining(c))
    return RENAME.get(n, n.split(',')[0])


cities = collections.defaultdict(list)
for l in open('cities5000.txt', encoding='utf-8'):
    f = l.split('\t')
    if f[7] in ('PPLX', 'PPLH', 'PPLQ', 'PPLW'):
        continue
    cities[f[8]].append((tidy(f[1], f[8]), float(f[4]), float(f[5]), int(f[14]), f[0]))


def km(a, b, c, d):
    p = math.radians
    h = math.sin(p(c - a) / 2) ** 2 + math.cos(p(a)) * math.cos(p(c)) * math.sin(p(d - b) / 2) ** 2
    return 12742 * math.asin(math.sqrt(h))


LOCAL = re.compile(r'\b(news|talk|information|noticias|nachrichten|community|comunitaria|university|universitaria|public|local|regional|traditional|folk|folklore|culture|cultura|sports?|national|popular)\b')
GENERIC = re.compile(r'\b(lounge|chillout|chill|trance|techno|house|edm|electronic|[06789]0s|metal|jazz|smooth|christmas|workout|ambient|lofi|oldies|hits|dance|rock|classical|webradio|internet)\b')
FREQ = re.compile(r'\b\d{2,3}[.,]\d\b|\b(fm|am)\b', re.I)

MIDDLE = json.load(open('centroids.json'))  # the directory puts a station with no address on this point, one per country
was = {r['id']: r['why'] for r in json.load(open('probe.json'))}
seen, groups, drop = set(), collections.defaultdict(list), collections.Counter()
for s in raw:
    cc, u = s['countrycode'], s['url_resolved'] or ''
    if s['hls'] or not u.startswith('https'):
        drop['hls/http'] += 1
        continue
    ok = any(a in u for a in ALLOWED)
    if not ok and (cc == 'GB' or any(b in u for b in BANNED)):
        drop['banned'] += 1
        continue
    if cc not in info or info[cc]['num'] not in poly:
        drop['country'] += 1
        continue
    if not re.match(r'MP3|AAC|OGG', s['codec'] or ''):
        drop['codec'] += 1
        continue
    key = u.split('?')[0].lower()
    if key in seen:
        drop['dupe'] += 1
        continue
    seen.add(key)
    la, lo = s['geo_lat'], s['geo_long']
    placed = la is not None
    if not placed and not ok and s['stationuuid'] not in was and (ON.get(cc, 0) > 8 or not s['homepage']):  # these only fill short countries, and build.py wants the local language heard on them
        drop['no place, not needed'] += 1
        continue
    if placed and not poly[info[cc]['num']].contains(Point(lo, la)):
        drop['outside its country'] += 1
        continue
    best, mid = None, MIDDLE.get(cc, [99, 999])
    for n, a, b, pop, gid in [] if not placed or abs(la - mid[0]) + abs(lo - mid[1]) < .02 else cities[cc]:
        if abs(a - la) > .5:
            continue
        d = km(la, lo, a, b)
        if d <= 30:
            w = (pop + 1000) / (d + 6) ** 2
            if not best or w > best[0]:
                best = (w, n, a, b, pop, gid)
    # no English: nothing listed as English, nothing unlisted from a country that speaks it first, no US at all
    lang = (s['language'] or '').lower()
    if not ok and ('english' in lang or cc == 'US' or (info[cc]['en'] and not lang)):
        drop['English'] += 1
        continue
    tags, name = (s['tags'] or '').lower(), s['name'].strip()
    sc = (math.log10(max(s['votes'], 0) + 1) + .5 * bool(lang) + 1.2 * bool(LOCAL.search(tags)) + 1.0 * bool(FREQ.search(name))
          - 1.6 * bool(GENERIC.search(tags + ' ' + name.lower())))
    groups[cc].append(dict(id=s['stationuuid'], name=name, url=u, home=s['homepage'], lang=s['language'], sc=sc, cc=cc, placed=placed,
                           city=best[1] if best else '', at=[round(best[3], 2), round(best[2], 2)] if best else []))
print(drop)

out = []
for cc, L in groups.items():
    L.sort(key=lambda s: -s['sc'])
    dom, room = set(), 24 - sum(was.get(s['id']) == 'ok' for s in L)  # try new ones until a country has about 24
    for s in L:
        h = '.'.join(urlparse(s['home']).netloc.split('.')[-2:]) if s['home'] else s['url']
        if s['id'] in was or (h not in dom and room > 0):  # one new one from each broadcaster
            room -= s['id'] not in was
            dom.add(h)
            out.append(s)
json.dump(out, open('candidates.json', 'w', encoding='utf-8'), ensure_ascii=False)
print(len(out), 'stations', len(groups), 'countries;', sum(s['id'] not in was for s in out), 'new')
