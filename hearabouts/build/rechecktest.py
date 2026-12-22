"""recheck.py's rules on made-up countries, no network."""
from recheck import prune

S = lambda n, local=0: [n, 'https://x/' + n, '', 1, local]
P = lambda: [dict(cc='AA', name='A', on=[S('a', 1), S('b', 1), S('c'), S('d')]), dict(cc='BB', name='B', on=[S('e', 1), S('f'), S('g')])]
dead = lambda *D, unsure=(): lambda u: None if u[-1] in unsure else u[-1] not in D
names = lambda p: ''.join(o[0] for o in p['on'])
M = lambda *u: {'https://x/' + c: 1 for c in u}

new, m, _ = prune(P(), {}, dead('a'))
assert names(new[0]) == 'abcd' and m == M('a'), 'one miss changes nothing'
new, m, _ = prune(P(), M('a'), dead('a'))
assert names(new[0]) == 'bcd' and not m, 'two misses: out'
new, m, _ = prune(P(), M('a'), dead())
assert names(new[0]) == 'abcd' and not m, 'a good week clears the miss'
new, m, _ = prune(P(), M('f'), dead('f'))
assert [p['name'] for p in new] == ['A'], 'under three stations: the country goes'
new, m, _ = prune(P(), M('a'), dead(unsure='a'))
assert names(new[0]) == 'abcd' and not m, 'a refusal to a server is not a miss'
one = [dict(cc='AA', name='A', on=[S('a', 1), S('b'), S('c'), S('d')])]
new, m, _ = prune(one, M('a'), dead('a'))
assert not new, 'no local station left: the country goes'
new, m, _ = prune([dict(one[0], cc='GB')], M('a'), dead('a'))
assert names(new[0]) == 'bcd', 'unless it is one Charlie keeps'
new, m, _ = prune(P(), {}, dead(), ['x/a'])
assert names(new[0]) == 'bcd', 'a banned station goes at once, however well it plays'
new, m, _ = prune(P(), {}, dead(), ['x/a', 'x/b'], ['x/a'])
assert names(new[0]) == 'acd', 'unless it is on the allowed list'
print('ALL PASS')
