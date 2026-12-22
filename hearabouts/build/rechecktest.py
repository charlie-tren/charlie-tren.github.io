"""recheck.py's rules on a made-up city, no network."""
from recheck import swap

S = lambda n: [n, 'https://x/' + n, '', 1]
P = lambda: [dict(id='1', city='A', on=[S('a'), S('b'), S('c'), S('d')]), dict(id='2', city='B', on=[S('e'), S('f'), S('g')])]
SP = lambda: dict(local=['https://x/' + c for c in 'abeh'], keep=[], more={'1': [S('h')], '2': []})
dead = lambda *D, unsure=(): lambda u: None if u[-1] in unsure else u[-1] not in D
names = lambda p: ''.join(o[0] for o in p['on'])

new, m, _ = swap(P(), SP(), {}, dead('a'))
assert names(new[0]) == 'abcd' and m == {'https://x/a': 1}, 'one miss changes nothing'
new, m, _ = swap(P(), SP(), {'https://x/a': 1}, dead('a'))
assert names(new[0]) == 'bhcd' and not m, 'two misses: replaced, local ones first'
new, m, _ = swap(P(), SP(), {'https://x/a': 1}, dead())
assert names(new[0]) == 'abcd' and not m, 'a good week clears the miss'
new, m, _ = swap(P(), SP(), {'https://x/f': 1}, dead('f'))
assert [p['city'] for p in new] == ['A'], 'under three stations: the city goes'
new, m, _ = swap(P(), SP(), {'https://x/a': 1}, dead(unsure='a'))
assert names(new[0]) == 'abcd' and not m, 'a refusal to a server is not a miss'
new, m, _ = swap(P()[:1], dict(SP(), local=['https://x/a'], more={}), {'https://x/a': 1}, dead('a'))
assert not new, 'no local station left: the city goes'
new, m, _ = swap(P()[:1], dict(SP(), local=['https://x/a'], more={}, keep=['1']), {'https://x/a': 1}, dead('a'))
assert names(new[0]) == 'bcd', 'unless it is one Charlie keeps'
new, m, _ = swap(P(), SP(), {}, dead(), ['x/a'])
assert names(new[0]) == 'bhcd', 'a banned station goes at once, however well it plays'
sp = SP()
new, m, _ = swap(P(), sp, {'https://x/a': 1}, dead('a'), ['x/h'])
assert names(new[0]) == 'bcd' and not sp['more']['1'], 'and never comes in as a spare'
print('ALL PASS')
