"""Weekly, on GitHub: plays every station for 8 seconds. Two misses in a row, or a line in banned.txt, and it comes out.  Usage: python recheck.py [--dry]"""
import collections, json, sys, time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from probe import probe

B = Path(__file__).parent
STATIONS, MISSES = B.parent / 'data' / 'stations.json', B / 'misses.json'
BANNED = [l.split('#')[0].strip() for l in (B / 'banned.txt').read_text(encoding='utf-8').splitlines() if l.split('#')[0].strip()]
ALLOWED = [l.split('#')[0].strip() for l in (B / 'allowed.txt').read_text(encoding='utf-8').splitlines() if l.split('#')[0].strip()]
MOST = .25  # more than this failing at once is our own connection, not the stations
KEEP = {'GB'}  # stays without a station in the local language


def prune(lands, misses, ok, banned=(), allowed=()):
    """ok: url -> True, False or None when the station will not answer a server but may answer a player."""
    out, log = [], []
    misses = {o[1]: misses.get(o[1], 0) + 1 for p in lands for o in p['on'] if ok(o[1]) is False}
    for p in lands:
        gone = [o for o in p['on'] if misses.get(o[1], 0) >= 2 or any(b in o[1] for b in banned) and not any(a in o[1] for a in allowed)]
        on = [o for o in p['on'] if o not in gone]
        log += [f"{p['name']}: lost {o[0]}" for o in gone]
        if len(on) < 3 or (p['cc'] not in KEEP and not any(o[4] for o in on)):
            log.append(f"{p['name']}: out, {len(on)} stations left")
            continue
        out.append(dict(p, on=on))
    return out, {u: n for u, n in misses.items() if n < 2}, log


if __name__ == '__main__':
    lands = json.load(open(STATIONS, encoding='utf-8'))
    misses = json.load(open(MISSES)) if MISSES.exists() else {}
    on = [o[1] for p in lands for o in p['on']]
    cors, got = {o[1] for p in lands for o in p['on'] if o[3]}, {}

    def ask(L):
        with ThreadPoolExecutor(40) as ex:
            got.update((u, 'lost cors' if r['why'] == 'ok' and u in cors and not r['cors'] else r['why']) for u, r in zip(L, ex.map(lambda u: probe(dict(id=u, url=u)), L)))

    ask(on)
    time.sleep(60)
    ask([u for u in on if got[u] != 'ok'])
    answer = {u: True if w == 'ok' else None if w in ('http 401', 'http 403', 'http 451') else False for u, w in got.items()}
    share = sum(answer[u] is False for u in on) / len(on)
    print(len(on), 'stations', dict(collections.Counter(got[u] for u in on).most_common()), f'{share:.0%} failing')
    if share > MOST:
        sys.exit('::error::too many failing at once, nothing changed')
    new, misses, log = prune(lands, misses, answer.get, BANNED, ALLOWED)
    print('\n'.join(log) or 'nothing to take out')
    print(len(lands), '->', len(new), 'countries;', len(misses), 'missed once')
    if '--dry' not in sys.argv:
        for f, d in ((STATIONS, new), (MISSES, misses)):
            json.dump(d, open(f, 'w', encoding='utf-8', newline='\n'), ensure_ascii=False, separators=(',', ':'))
