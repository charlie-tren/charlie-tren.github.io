"""candidates.json + probe.json -> ../data/{stations,countries,labels}.json and ../flags/
--unchecked writes the stations adcheck.py still has to hear to unchecked.json instead."""
import collections, json, sys
from pathlib import Path
import requests
from shapely.geometry import mapping, shape
from shapely.strtree import STRtree
import pick  # re-reads the topology, city list and country names
from listen import load, share

OUT = Path('../data')
info, topo = pick.info, pick.topo
num2cc = {v['num']: k for k, v in info.items()}


def dump(name, obj):
    json.dump(obj, open(OUT / name, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))


C = {s['id']: s for s in json.load(open('candidates.json', encoding='utf-8'))}
speed = json.load(open('speed.json'))  # ms from play to sound in Chrome, timed 20 at once, about double the real wait
heard, clean = load(), set(json.load(open('checked.json')))  # checked: played from the US without an American ad
KEEP, MOST = {'GB'}, 40  # Charlie keeps London, local language or not
KNOWN = {l.split('  #')[0] for l in open('known.txt', encoding='utf-8') if l[0] != '#'}
local = lambda s: 1 if s['url'].split('//')[1] in KNOWN else share(heard.get(s['id'], []), s['cc'])
by = collections.defaultdict(list)
for r in json.load(open('probe.json')):
    s = C.get(r['id'])
    if s and r['why'] == 'ok' and 0 <= speed.get(r['id'], -1) <= 7500:
        by[s['cc']].append((s, r))


def choose(cc, L):
    L = [x for x in L if x[0].get('placed', True) or local(x[0]) > .3 or cc in KEEP]
    L = sorted(L, key=lambda x: -x[0]['sc'] - .5 * x[1]['cors'] - 4 * local(x[0]))
    real = [x for x in L if local(x[0])]  # ones never heard in the local language only fill a short list
    L = (real + [x for x in L if not local(x[0])][:max(0, 8 - len(real))])[:MOST]
    return L if len(L) >= 3 and (cc in KEEP or any(local(s) >= .5 for s, _ in L)) else []


if '--unchecked' in sys.argv:
    todo = [dict(cc=cc, city=s['city'], on=[[s['name'], s['url']]]) for cc, L in by.items() if len(L) >= 3 for s, _ in L if s['url'] not in clean and (s['id'] not in heard or s in [x for x, _ in choose(cc, L)])]  # ones never heard go too: that run also names the language
    json.dump(todo, open('unchecked.json', 'w', encoding='utf-8'), ensure_ascii=False)
    sys.exit(f'{len(todo)} to check in {len({s["cc"] for s in todo})} countries')

feats, geoms = [], []
for g in topo['objects']['countries']['geometries']:
    ps = [g['arcs']] if g['type'] == 'Polygon' else g['arcs']
    cc = num2cc.get(g.get('id', ''), '')
    polys = [[pick.ring(r) for r in p] for p in ps]
    if cc != 'AQ':  # a ring that crosses the date line runs past 180 instead of back across the map
        polys = [[[(x + 360 if x < 0 else x, y) for x, y in r] for r in p] if max(x for x, _ in p[0]) - min(x for x, _ in p[0]) > 300 else p for p in polys]
    geoms.append(shape({'type': 'MultiPolygon', 'coordinates': polys}).buffer(0))
    feats.append(dict(cc=cc, name=info[cc]['name'] if cc else g['properties']['name']))
tree, colour = STRtree(geoms), {}
for i in sorted(range(len(geoms)), key=lambda i: -geoms[i].area):
    near = {colour[j] for j in tree.query(geoms[i].buffer(.3)) if j in colour and geoms[i].distance(geoms[j]) < .3}
    use = collections.Counter(colour.values())
    colour[i] = min((c for c in range(6) if c not in near), key=lambda c: use[c], default=0)


def rnd(c):
    return [rnd(x) for x in c] if isinstance(c[0], (list, tuple)) else [round(c[0], 2), round(c[1], 2)]


fc = []
for i, s in enumerate(geoms):
    m = mapping(s.simplify(.03))
    fc.append(dict(type='Feature', properties=dict(feats[i], c=colour[i]),
                   geometry=dict(type=m['type'], coordinates=rnd(m['coordinates']))))
dump('countries.json', dict(type='FeatureCollection', features=fc))

labels, seen = [], set()  # name, lon, lat, tier, order: 0-2 countries by size, 3-5 cities by people
for i in sorted(range(len(geoms)), key=lambda i: -geoms[i].area):
    s, cc = geoms[i], feats[i]['cc']
    if not cc or cc in seen or info[cc]['people'] < 50000:
        continue
    seen.add(cc)
    big = max(s.geoms, key=lambda g: g.area) if s.geom_type == 'MultiPolygon' else s
    c = big.centroid if big.contains(big.centroid) else big.representative_point()
    size = s.area * info[cc]['people'] ** .5
    labels.append([feats[i]['name'], round(c.x, 2), round(c.y, 2), 0 if size > 60000 else 1 if size > 5000 else 2, -round(size)])
for L in pick.cities.values():
    big = [c for c in L if c[3] >= 150000]
    for n, la, lo, pop, _ in big:
        if not any(p >= 3 * pop and pick.km(la, lo, a, o) < 25 for _, a, o, p, _ in big):  # a suburb or district, not a place of its own
            labels.append([n, round(lo, 2), round(la, 2), 3 if pop >= 3e6 else 4 if pop >= 8e5 else 5, -pop])
dump('labels.json', labels)

places = []
for cc, L in by.items():
    L = choose(cc, [x for x in L if x[0]['url'] in clean])
    i = next((i for i, f in enumerate(feats) if f['cc'] == cc), None)
    if not L or i is None:
        continue
    big = max(geoms[i].geoms, key=lambda g: g.area) if geoms[i].geom_type == 'MultiPolygon' else geoms[i]
    c = big.centroid if big.contains(big.centroid) else big.representative_point()
    wide = 2 * max(pick.km(c.y, c.x, y, x) for x, y in big.exterior.coords) / 111.2  # the mainland, in degrees of the globe
    if wide < .3:  # Monaco: nobody could put a pin in it
        continue
    places.append(dict(id=cc, cc=cc, name=info[cc]['name'], cont=info[cc]['cont'], people=info[cc]['people'], at=[round(c.x, 2), round(c.y, 2)], wide=round(wide, 1),
                       on=[[s['name'][:60], s['url'], s['home'] if (s['home'] or '').startswith('http') else '', int(r['cors']), int(local(s) >= .5), s['city'], s['at'] or None] for s, r in L]))
places.sort(key=lambda p: p['cc'])
dump('stations.json', places)

flags, missing = OUT.parent / 'flags', []
flags.mkdir(exist_ok=True)
for cc in sorted({p['cc'] for p in places}):
    f = flags / f'{cc.lower()}.svg'
    if f.exists():
        continue
    q = requests.get(f'https://cdn.jsdelivr.net/npm/flag-icons@7.2.3/flags/4x3/{cc.lower()}.svg', timeout=20)
    if q.ok:
        f.write_bytes(q.content)
    else:
        missing.append(cc)

print(len(places), 'countries', sum(len(p['on']) for p in places), 'stations; five or fewer:', [p['cc'] for p in places if len(p['on']) <= 5], '; no flag:', missing)
print(collections.Counter(p['cont'] for p in places))
print({f.name: f.stat().st_size // 1024 for f in OUT.iterdir()}, 'KB')
