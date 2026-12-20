"""Plays each candidate for 8 seconds. 'ok' means a browser on an https page can hear it."""
import collections, json, re, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
import imageio_ffmpeg
import requests

FF = imageio_ffmpeg.get_ffmpeg_exe()
UA = {'User-Agent': 'Mozilla/5.0 Chrome/140', 'Origin': 'https://example.com'}


def probe(s):
    r = dict(id=s['id'])
    try:
        with requests.get(s['url'], headers=UA, stream=True, timeout=8) as q:
            r['type'] = q.headers.get('content-type', '')
            r['cors'] = q.headers.get('access-control-allow-origin') in ('*', UA['Origin'])
            if q.status_code != 200:
                r['why'] = f'http {q.status_code}'
                return r
            if not q.url.startswith('https') or any(h.url.startswith('http:') for h in q.history):
                r['why'] = 'redirects to http'
                return r
            if 'audio' not in r['type'] and 'ogg' not in r['type']:
                r['why'] = 'not audio'
                return r
    except Exception as e:
        r['why'] = type(e).__name__
        return r
    try:
        e = subprocess.run([FF, '-hide_banner', '-nostdin', '-user_agent', UA['User-Agent'], '-rw_timeout', '9000000',
                            '-t', '8', '-i', s['url'], '-af', 'volumedetect', '-vn', '-f', 'null', '-'],
                           capture_output=True, timeout=30).stderr.decode('utf-8', 'replace')
    except subprocess.TimeoutExpired:
        r['why'] = 'stalls'
        return r
    m = re.search(r'mean_volume: (-inf|-?[\d.]+)', e)
    if not m:
        r['why'] = 'no decode'
        return r
    r['db'] = float(m[1])
    r['why'] = 'ok' if r['db'] > -38 else 'silent'
    return r


if __name__ == '__main__':
    C, out = json.load(open('candidates.json', encoding='utf-8')), json.load(open('probe.json')) if '--new' in sys.argv else []
    have = {r['id'] for r in out}
    C = [s for s in C if s['id'] not in have]
    with ThreadPoolExecutor(40) as ex:
        for i, r in enumerate(ex.map(probe, C)):
            out.append(r)
            if i % 250 == 0:
                print(i, len(C), dict(collections.Counter(x['why'] for x in out).most_common(6)), flush=True)
    json.dump(out, open('probe.json', 'w'))
    print('DONE', collections.Counter(x['why'] for x in out))
    print('cors among ok', sum(x['cors'] for x in out if x['why'] == 'ok'))
