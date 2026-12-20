"""Times each station that passed probe.py in real Chrome, click to first sound -> speed.json {id: ms, or -1}"""
import json, sys
from playwright.sync_api import sync_playwright

C = {s['id']: s for s in json.load(open('candidates.json', encoding='utf-8'))}
todo = [[r['id'], C[r['id']]['url'], r['cors']] for r in json.load(open('probe.json')) if r['why'] == 'ok' and r['id'] in C]
res = json.load(open('speed.json')) if '--new' in sys.argv else {}
todo = [t for t in todo if t[0] not in res]
JS = '''async list => {
  const out = {}; let k = 0;
  const one = ([id, url, cors]) => new Promise(done => {
    const a = new Audio(), t0 = performance.now(); let over = false;
    const end = ms => { if (over) return; over = true; out[id] = Math.round(ms); a.pause(); a.removeAttribute('src'); a.load(); done(); };
    if (cors) a.crossOrigin = 'anonymous'; a.muted = true; a.src = url;
    a.onplaying = () => end(performance.now() - t0); a.onerror = () => end(-1); setTimeout(() => end(-1), 9000);
    a.play().catch(() => {});
  });
  await Promise.all(Array.from({ length: 20 }, async () => { while (k < list.length) await one(list[k++]); }));
  return out;
}'''
with sync_playwright() as pw:
    b = pw.chromium.launch(channel='chrome', headless=True, args=['--autoplay-policy=no-user-gesture-required', '--mute-audio'])
    p = b.new_page()
    p.goto('http://localhost:8792/style.css')
    for i in range(0, len(todo), 200):
        res.update(p.evaluate(JS, todo[i:i + 200]))
        print(i, flush=True)
    b.close()
json.dump(res, open('speed.json', 'w'))
v = sorted(x for x in res.values() if x >= 0)
print(len(res), 'timed;', sum(x < 0 for x in res.values()), 'never start; median', v[len(v) // 2], 'ms; 90th', v[int(len(v) * .9)], 'ms; over 3 s', sum(x > 3000 for x in v))
