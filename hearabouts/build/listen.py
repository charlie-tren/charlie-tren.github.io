"""Records 20 seconds of every working station and names the language heard -> heard.json {id: [[lang, confidence], ...]}
A station not yet heard in its country's own language gets up to three goes, minutes apart: one English song proves nothing."""
import collections, json, os, subprocess, time
from concurrent.futures import ThreadPoolExecutor
import imageio_ffmpeg
import numpy as np

FF = imageio_ffmpeg.get_ffmpeg_exe()
SPEAKS = {}  # country -> its own languages, English left out
for line in open('countryInfo.txt', encoding='utf-8'):
    if line[0] != '#':
        f = line.split('\t')
        SPEAKS[f[0]] = {x.split('-')[0].strip() for x in f[15].split(',') if x.strip()} - {'en'}


SAME = {'hr': 'sh', 'sr': 'sh', 'bs': 'sh'}  # the ear cannot tell these apart


def share(clips, cc):
    """How much of what was heard was in one of the country's own languages."""
    own = {SAME.get(x, x) for x in SPEAKS[cc]}
    return sum(SAME.get(l, l) in own and p > .5 for l, p in clips) / len(clips) if clips else 0


def load():
    h = json.load(open('heard.json')) if os.path.exists('heard.json') else {}
    return {k: v if v and isinstance(v[0], list) else [v] for k, v in h.items()}


def clip(s):
    try:
        raw = subprocess.run([FF, '-hide_banner', '-loglevel', 'error', '-nostdin', '-user_agent', 'Mozilla/5.0 Chrome/140', '-rw_timeout', '9000000', '-t', '20', '-i', s['url'],
                              '-vn', '-ac', '1', '-ar', '16000', '-f', 's16le', '-'], capture_output=True, timeout=45).stdout
        return s, np.frombuffer(raw, np.int16).astype(np.float32) / 32768
    except subprocess.TimeoutExpired:
        return s, np.zeros(0, np.float32)


def main():
    from faster_whisper import WhisperModel
    C = {s['id']: s for s in json.load(open('candidates.json', encoding='utf-8'))}
    speed, out = json.load(open('speed.json')), load()
    ok = [C[r['id']] for r in json.load(open('probe.json')) if r['why'] == 'ok' and r['id'] in C and 0 <= speed.get(r['id'], -1) <= 7500]
    n = collections.Counter(s['gid'] for s in ok)
    ok = [s for s in ok if n[s['gid']] >= 3]
    model, t0 = WhisperModel('small', device='cpu', compute_type='int8', cpu_threads=10, local_files_only=True), time.time()
    for go in (1, 2, 3):
        todo = [s for s in ok if len(out.get(s['id'], [])) < go and not share(out.get(s['id'], []), s['cc'])]
        print('go', go, len(todo), 'to hear', flush=True)
        with ThreadPoolExecutor(32) as ex:
            for lo in range(0, len(todo), 96):
                for s, a in ex.map(clip, todo[lo:lo + 96]):
                    if len(a) >= 16000 * 8:
                        lang, p, _ = model.detect_language(a)
                        out.setdefault(s['id'], []).append([lang, round(float(p), 2)])
                json.dump(out, open('heard.json', 'w'))
                print(lo + 96, round(time.time() - t0), 's', flush=True)
        print('   in the local language:', sum(share(out.get(s['id'], []), s['cc']) > 0 for s in ok), 'of', len(ok), flush=True)
    print('DONE')


if __name__ == '__main__':
    main()
