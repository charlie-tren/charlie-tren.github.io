"""candidates.json + probe.json -> ../data/{places,countries,labels}.json and ../flags/"""
import collections, json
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
by = collections.defaultdict(list)
speed = json.load(open('speed.json'))  # ms from play to sound in Chrome
heard = load()
KEEP = {('CH', 'Zürich'), ('CH', 'Zurich'), ('GB', 'London')}  # Charlie's picks, local language or not
local = lambda s: share(heard.get(s['id'], []), s['cc'])  # English pop on a Spanish station reads as English, so this ranks and never drops
for r in json.load(open('probe.json')):
    s = C.get(r['id'])
    if s and r['why'] == 'ok' and 0 <= speed.get(r['id'], -1) <= 7500:  # timed 20 at once, about double the real wait
        by[C[r['id']]['gid']].append((C[r['id']], r))

places, spare = [], dict(local=[], keep=[], more={})  # spare is what recheck.py replaces a dead station with
for gid, L in by.items():
    if len(L) < 3:  # three on the dial in every city, up to two more as spares
        continue
    if (L[0][0]['cc'], L[0][0]['city']) not in KEEP and not any(local(x[0]) >= .5 for x in L):  # nothing on air in the local language
        continue
    L.sort(key=lambda x: -x[0]['sc'] - .5 * x[1]['cors'] - 4 * local(x[0]))
    rest = L[5:]
    L = sorted(L[:3], key=lambda x: (local(x[0]) < .5, speed[x[0]['id']])) + L[3:5]  # local first, then the quickest to start
    s = L[0][0]
    row = lambda x, r: [x['name'][:60], x['url'], x['home'] if (x['home'] or '').startswith('http') else '', int(r['cors'])]
    spare['local'] += [x['url'] for x, _ in L + rest if local(x) >= .5]
    spare['keep'] += [gid] if (s['cc'], s['city']) in KEEP else []
    if rest:
        spare['more'][gid] = [row(*x) for x in rest]
    places.append(dict(id=gid, city=pick.tidy(s['city'], s['cc']), cc=s['cc'], at=[round(s['lon'], 3), round(s['lat'], 3)],
                       cont=info[s['cc']]['cont'], pop=s['pop'],
                       on=[row(*x) for x in L]))
places.sort(key=lambda p: (p['cc'], p['id']))
dump('places.json', places)
json.dump(spare, open('spare.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))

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

print(len(places), 'cities', len({p['cc'] for p in places}), 'countries', sum(len(p['on']) for p in places), 'stations;',
      'three-station cities', sum(len(p['on']) == 3 for p in places), '; no flag:', missing)
print(collections.Counter(p['cont'] for p in places))
print({f.name: f.stat().st_size // 1024 for f in OUT.iterdir()}, 'KB')
