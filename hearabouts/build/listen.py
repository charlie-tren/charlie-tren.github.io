"""Records 20 seconds of each working station and names the language heard -> heard.json {id: [lang, confidence]}"""
import collections, json, os, subprocess, sys, time
from concurrent.futures import ThreadPoolExecutor
import imageio_ffmpeg
import numpy as np
from faster_whisper import WhisperModel

FF = imageio_ffmpeg.get_ffmpeg_exe()
C = {s['id']: s for s in json.load(open('candidates.json', encoding='utf-8'))}
speed = json.load(open('speed.json'))
out = json.load(open('heard.json')) if os.path.exists('heard.json') and '--new' in sys.argv else {}
todo = [C[r['id']] for r in json.load(open('probe.json')) if r['why'] == 'ok' and r['id'] in C and 0 <= speed.get(r['id'], -1) <= 6000]
n = collections.Counter(s['gid'] for s in todo)
todo = [s for s in todo if n[s['gid']] > 3]  # three or fewer all go on the dial, so there is nothing to choose
if '--try' in sys.argv:
    todo = todo[::len(todo) // 24]


def clip(s):
    try:
        raw = subprocess.run([FF, '-hide_banner', '-loglevel', 'error', '-nostdin', '-user_agent', 'Mozilla/5.0 Chrome/140', '-rw_timeout', '9000000', '-t', '20', '-i', s['url'],
                              '-vn', '-ac', '1', '-ar', '16000', '-f', 's16le', '-'], capture_output=True, timeout=45).stdout
        return s, np.frombuffer(raw, np.int16).astype(np.float32) / 32768
    except subprocess.TimeoutExpired:
        return s, np.zeros(0, np.float32)


model = WhisperModel('small', device='cpu', compute_type='int8', cpu_threads=12, local_files_only=True)
todo = [s for s in todo if s['id'] not in out]
t0 = time.time()
with ThreadPoolExecutor(48) as ex:
    for lo in range(0, len(todo), 144):
        for s, a in ex.map(clip, todo[lo:lo + 144]):
            if len(a) < 16000 * 8:
                continue
            lang, p, _ = model.detect_language(a)
            out[s['id']] = [lang, round(float(p), 2)]
            if '--try' in sys.argv:
                print(s['cc'], s['lang'] or '-', '|', s['name'][:40], '->', lang, round(p, 2))
        if '--try' not in sys.argv:
            json.dump(out, open('heard.json', 'w'))
        print(lo + 144, len(todo), round(time.time() - t0), 's', flush=True)
en = sum(v[0] == 'en' and v[1] > .6 for v in out.values())
print('DONE', len(out), 'heard;', en, 'in English')
