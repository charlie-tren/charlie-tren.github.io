"""Weekly, on GitHub: plays every station for 8 seconds. Two misses in a row, or a line in banned.txt, and it is replaced from spare.json.  Usage: python recheck.py [--dry]"""
import collections, json, sys, time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from probe import probe

B = Path(__file__).parent
PLACES, SPARE, MISSES = B.parent / 'data' / 'places.json', B / 'spare.json', B / 'misses.json'
BANNED = [l.split('#')[0].strip() for l in (B / 'banned.txt').read_text(encoding='utf-8').splitlines() if l.split('#')[0].strip()]
MOST = .25  # more than this failing at once is our own connection, not the stations


def swap(places, spare, misses, ok, banned=()):
    """ok: url -> True, False or None when the station will not answer a server but may answer a player."""
    local, keep, out, log = set(spare['local']), set(spare['keep']), [], []
    misses = {o[1]: misses.get(o[1], 0) + 1 for p in places for o in p['on'] if ok(o[1]) is False}
    bad = lambda o: any(b in o[1] for b in banned)
    spare['more'] = {i: [o for o in L if not bad(o)] for i, L in spare['more'].items()}
    for p in places:
        gone = [o for o in p['on'] if misses.get(o[1], 0) >= 2 or bad(o)]
        on = [o for o in p['on'] if o not in gone]
        for o in spare['more'].get(p['id'], []):
            if gone and len(on) < 5 and o not in on and o not in gone and ok(o[1]):
                on.append(o)
        spare['more'][p['id']] = [o for o in spare['more'].get(p['id'], []) if o not in on and o not in gone]
        if gone:
            log += [f"{p['city']}: lost {o[0]}" for o in gone]
            on.sort(key=lambda o: (misses.get(o[1], 0) > 0, o[1] not in local))
            if len(on) < 3 or (p['id'] not in keep and on[0][1] not in local):
                log.append(f"{p['city']}: out, {len(on)} stations left")
                continue
        out.append(dict(p, on=on))
    return out, {u: n for u, n in misses.items() if n < 2}, log


if __name__ == '__main__':
    places, spare = (json.load(open(f, encoding='utf-8')) for f in (PLACES, SPARE))
    misses = json.load(open(MISSES)) if MISSES.exists() else {}
    urls = list({o[1] for p in places for o in p['on']} | {o[1] for L in spare['more'].values() for o in L})
    cors, got = {o[1] for L in [p['on'] for p in places] + list(spare['more'].values()) for o in L if o[3]}, {}

    def ask(L):
        with ThreadPoolExecutor(40) as ex:
            got.update((u, 'lost cors' if r['why'] == 'ok' and u in cors and not r['cors'] else r['why']) for u, r in zip(L, ex.map(lambda u: probe(dict(id=u, url=u)), L)))

    ask(urls)
    time.sleep(60)
    ask([u for u in urls if got[u] != 'ok'])
    answer = {u: True if w == 'ok' else None if w in ('http 401', 'http 403', 'http 451') else False for u, w in got.items()}
    on = [o[1] for p in places for o in p['on']]
    share = sum(answer[u] is False for u in on) / len(on)
    print(len(on), 'stations', dict(collections.Counter(got[u] for u in on).most_common()), f'{share:.0%} failing')
    if share > MOST:
        sys.exit('::error::too many failing at once, nothing changed')
    new, misses, log = swap(places, spare, misses, answer.get, BANNED)
    print('\n'.join(log) or 'nothing to replace')
    print(len(places), '->', len(new), 'cities;', len(misses), 'missed once')
    if '--dry' not in sys.argv:
        for f, d in ((PLACES, new), (SPARE, spare), (MISSES, misses)):
            json.dump(d, open(f, 'w', encoding='utf-8', newline='\n'), ensure_ascii=False, separators=(',', ':'))
