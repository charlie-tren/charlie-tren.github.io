"""The disco ball Earth: ../data/ball.json (one colour per mirror) and the favicon.  Usage: python ball.py [sheet.png]"""
import colorsys, io, json, math, sys
from pathlib import Path
import requests
from PIL import Image
from shapely.geometry import Point, shape
from shapely.strtree import STRtree

SHAPES = json.load(open('../data/countries.json', encoding='utf-8'))['features']
G = [shape(f['geometry']).buffer(0) for f in SHAPES]
T = STRtree(G)
earth = Path('earth.jpg')
if not earth.exists():
    earth.write_bytes(requests.get('https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.3.0&LAYERS=BlueMarble_ShadedRelief_Bathymetry'
                                   '&CRS=EPSG:4326&BBOX=-90,-180,90,180&WIDTH=1440&HEIGHT=720&FORMAT=image/jpeg', timeout=60).content)
E = Image.open(earth).convert('RGB')


def at(lon, lat):
    p = Point(lon, lat)
    for i in T.query(p):
        if G[i].contains(p):
            return SHAPES[i]['properties']['cc'] or '-'
    return ''


def mirror(lon, lat, w, h):
    """Majority country over the mirror, then NASA's colour there, pushed brighter and stronger."""
    hits = [at((lon + w * a + 540) % 360 - 180, max(-89.9, min(89.9, lat + h * b))) for a in (-.35, -.12, .12, .35) for b in (-.35, 0, .35)]
    land = [c for c in hits if c]
    if len(land) < 6:
        return '', None
    cc = max(set(land), key=land.count)
    x, y, rx, ry = (lon + 180) * 4 % 1440, (90 - lat) * 4, max(1, w * 1.4), max(1, h * 1.4)
    px = list(E.crop((int(max(0, x - rx)), int(max(0, y - ry)), int(x + rx) + 1, int(y + ry) + 1)).resize((1, 1), Image.BOX).getdata())[0]
    H, S, V = colorsys.rgb_to_hsv(*[v / 255 for v in px])
    if S < .22 and V > .5 or abs(lat) > 72:
        return cc, 'eef4fb'
    H = H + (.36 - H) * .5 if H > .17 else H  # forest towards a clear green, desert left sandy
    r, g, b = colorsys.hsv_to_rgb(H, min(1, S * 1.25 + .12), min(1, V * .9 + .42))
    return cc, '%02x%02x%02x' % tuple(round(v * 255) for v in (r, g, b))


ROWS = 26
out = []
for i in range(ROWS):
    h = 180 / ROWS
    lat = 90 - h * (i + .5)
    n = max(4, round(360 * math.cos(math.radians(lat)) / h))
    out.append([[cc, c] if c else 0 for cc, c in (mirror(-180 + 360 / n * (k + .5), lat, 360 / n, h) for k in range(n))])
json.dump(out, open('../data/ball.json', 'w'), separators=(',', ':'))
print(sum(map(len, out)), 'mirrors', sum(1 for r in out for c in r if c), 'on land', Path('../data/ball.json').stat().st_size // 1024, 'KB')


def svg(rows, lon0, tilt, r=30, cy=33, cx=32, gap=.9, star=True, sea=('#1769e0', '#2f8cf5', '#57a9ff'), land=('#2fbf5b', '#4fd873', '#8bea8f'), hang=False, tile=None):
    """Flat drawing of the same ball; light comes from the upper left."""
    s, t = '', math.radians(tilt)

    def put(lon, lat):
        a, b = math.radians(lon - lon0), math.radians(lat)
        x, y, z = math.cos(b) * math.sin(a), math.sin(b), math.cos(b) * math.cos(a)
        return x, y * math.cos(t) - z * math.sin(t), y * math.sin(t) + z * math.cos(t)
    for i in range(rows):
        h = 180 / rows
        lat = 90 - h * (i + .5)
        n = max(3, round(360 * math.cos(math.radians(lat)) / h))
        for k in range(n):
            w = 360 / n
            lon = lon0 - 180 + w * (k + .5)
            c = put(lon, lat)
            if c[2] < .12:
                continue
            P = [put(lon + dx * w / 2 * gap, lat + dy * h / 2 * gap) for dx, dy in ((-1, 1), (1, 1), (1, -1), (-1, -1))]
            L = -.55 * c[0] + .6 * c[1] + .58 * c[2]
            ll = (lon + 540) % 360 - 180
            hits = sum(bool(at((ll + w * a + 540) % 360 - 180, max(-89.9, min(89.9, lat + h * b)))) for a in (-.3, 0, .3) for b in (-.3, 0, .3))
            pal = land if hits >= 5 else sea
            col = pal[0 if L < .45 else 1 if L < .86 else 2]
            s += f'<path d="M{"L".join(f"{cx + x * r:.1f} {cy - y * r:.1f}" for x, y, _ in P)}z" fill="{col}"/>'
    body = f'<circle cx="{cx}" cy="{cy}" r="{r + .6:.1f}" fill="#0b2a63"/>' + s
    if hang:
        body = f'<path d="M32 0V{cy - r:.0f}" stroke="#c9d3e6" stroke-width="3"/>' + body
    if star:
        x, y, q = 46, 19, 12
        body += f'<path d="M{x} {y - q}Q{x + 1.6} {y - 1.6} {x + q} {y}Q{x + 1.6} {y + 1.6} {x} {y + q}Q{x - 1.6} {y + 1.6} {x - q} {y}Q{x - 1.6} {y - 1.6} {x} {y - q}z" fill="#fff"/>'
    if tile:
        body = f'<rect width="64" height="64" rx="15" fill="{tile}"/>' + body
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">{body}</svg>'


OPTIONS = [
    svg(11, 10, 8, r=31, cy=32),
    svg(9, 10, 8, r=31, cy=32, star=False),
    svg(9, -70, 8, r=31, cy=32),
    svg(11, 10, 8, r=31, cy=32),
    svg(7, 15, 8, r=31, cy=32),
    svg(9, 10, 8, r=25, cy=38, hang=True),
    svg(9, 10, 8, r=24, cy=36, hang=True, tile='#ff5a36'),
    svg(9, 10, 8, r=24, cy=36, hang=True, tile='#1b1240'),
]
Path('../favicon.svg').write_text(OPTIONS[0], encoding='utf-8')
if len(sys.argv) > 1:
    from playwright.sync_api import sync_playwright
    cell = lambda i, s: f'<div><small>{i}</small><br>' + ''.join(f'<span style="display:inline-block;margin:6px;width:{w}px;height:{w}px">{s}</span>' for w in (128, 48, 32, 16)) + f'<p style="background:#f1f3f4;color:#222;padding:6px"><span style="display:inline-block;width:16px;height:16px;vertical-align:middle">{s}</span> Hearabouts</p></div>'
    with sync_playwright() as pw:
        b = pw.chromium.launch()
        p = b.new_page(viewport=dict(width=1240, height=560), device_scale_factor=1.5)
        p.set_content('<style>body{background:#2b2d31;color:#eee;font:14px system-ui;display:grid;grid-template-columns:repeat(4,1fr);gap:10px}svg{width:100%;height:100%;display:block}</style>' + ''.join(cell(i, s) for i, s in enumerate(OPTIONS, 1)))
        p.screenshot(path=sys.argv[1])
        b.close()
