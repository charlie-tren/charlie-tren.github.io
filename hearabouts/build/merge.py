"""The US rounds on new stations -> heard.json, checked.json and new lines for banned.txt.  Usage: merge.py <folder of downloaded ads-*.json> [--write]
The rounds: build.py --unchecked writes unchecked.json; push it as new.json with adcheck.py and ad-check.yml (as .github/workflows/) to a throwaway hearabouts-ad-check branch, then gh run download."""
import collections, glob, json, re, sys
from pathlib import Path
from urllib.parse import urlparse
B = Path(__file__).resolve().parent.as_posix() + '/'
R = [r for f in glob.glob(sys.argv[1] + '/**/ads-*.json', recursive=True) for r in json.load(open(f, encoding='utf-8'))]
AD = re.compile(r"cash ?back|capital one|discover (card|cash)|geico|progressive|state farm|medicare|promo code|spectrum|t-mobile|verizon|walmart|mcdonald'?s|menards|minards|xfinity|home depot|liberty mutual|no longer be available|\b1-?8\d\d-", re.I)
S = collections.defaultdict(list)
for r in R:
    S[r['url']].append(r)


def split(r):
    v = r.get('match') or []
    if len(v) < 5:
        return None
    b = ''.join('1' if x is not None and x < .55 else '0' for x in v)
    return max([len(m) for m in re.findall('1+', b)] or [0]) >= 2


ids = {s['url']: s for s in json.load(open(B + 'candidates.json', encoding='utf-8'))}
heard = json.load(open(B + 'heard.json'))
clean, bad, blank, once = set(json.load(open(B + 'checked.json'))), [], [], 0
for u, L in [(u, L) for u, L in S.items() if u in ids]:
    n = [split(r) for r in L]
    hit, tot = sum(x is True for x in n), sum(x is not None for x in n)
    ads = [t for r in L for t in (r.get('text_a') or '', r.get('text_b') or '') if AD.search(t)]
    s = ids[u]
    heard[s['id']] = heard.get(s['id'], []) + [r['heard'] for r in L if r.get('heard')]
    if ads or hit >= 2:
        bad.append((s, hit, tot, ads))
    elif tot >= 2:
        clean.add(u)
        once += hit
    else:
        blank.append((s['cc'], s['name'][:25], tot))
print(len(R), 'recordings,', len(S), 'stations;', len(bad), 'with ads,', len(blank), 'not playable enough in the US,', once, 'split once')
for s, hit, tot, ads in sorted(bad, key=lambda b: urlparse(b[0]['url']).hostname):
    print(' ', s['cc'], '|', s['name'][:30], '|', urlparse(s['url']).hostname, f'| {hit}/{tot} |', AD.search(ads[0]).group(0) + ': ' + ads[0][:90] if ads else '')
print('hosts with ads', collections.Counter(urlparse(b[0]['url']).hostname for b in bad).most_common(12))
print('not playable', collections.Counter(b[0] for b in blank).most_common(30))
if '--write' in sys.argv:
    json.dump(heard, open(B + 'heard.json', 'w'))
    json.dump(sorted(clean), open(B + 'checked.json', 'w'))
    t = open(B + 'banned.txt', encoding='utf-8').read()
    new = sorted({f"{s['url'].split('//')[1].split('?')[0]}  # {s['name'][:40].strip()}, {s['cc']}" for s, *_ in bad})
    new = [l for l in new if l.split('  #')[0] not in t]
    a = '# not from the country they were listed in, in English, or not playable there'
    assert t.count(a) == 1
    open(B + 'banned.txt', 'w', encoding='utf-8', newline='\n').write(t.replace(a, '\n'.join(new) + '\n\n' + a))
    print('banned', len(new), 'more;', len(clean), 'clean')
