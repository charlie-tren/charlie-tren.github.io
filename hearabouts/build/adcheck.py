"""From wherever this runs: join every station twice, 12 s apart. Sound only one listener gets is an inserted ad. Also writes down the first 30 s.
Usage: adcheck.py <places.json> <part> <parts>"""
import json, subprocess, sys, threading, time
from concurrent.futures import ThreadPoolExecutor
import imageio_ffmpeg
import numpy as np
import requests

FF, END, GAP = imageio_ffmpeg.get_ffmpeg_exe(), 62, 12
H = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36', 'Range': 'bytes=0-', 'Accept': '*/*',
     'Referer': 'https://charlietrenorden.com/', 'Sec-Fetch-Dest': 'audio', 'Sec-Fetch-Mode': 'no-cors', 'Accept-Encoding': 'identity;q=1, *;q=0'}


def pull(url, stop, out):
    try:
        with requests.get(url, stream=True, timeout=10, headers=H) as r:
            out['status'], out['url'] = r.status_code, r.url
            buf = bytearray()
            for c in r.iter_content(4096):
                buf += c
                if time.time() > stop:
                    break
            out['buf'] = bytes(buf)
    except Exception as e:
        out['err'] = type(e).__name__


def pcm(b, rate):
    r = subprocess.run([FF, '-loglevel', 'quiet', '-i', 'pipe:0', '-ac', '1', '-ar', str(rate), '-f', 's16le', 'pipe:1'], input=b, capture_output=True)
    return np.frombuffer(r.stdout, np.int16)


def find(piece, whole):
    if len(whole) < len(piece) or piece.std() < 20:
        return None
    n = len(whole) + len(piece)
    c = np.fft.irfft(np.fft.rfft(whole, n) * np.conj(np.fft.rfft(piece, n)), n)[:len(whole) - len(piece)]
    cs = np.concatenate([[0], np.cumsum(whole.astype(np.float64) ** 2)])
    e = np.sqrt(np.maximum(cs[len(piece):] - cs[:-len(piece)], 1))[:len(c)]
    return round(float((c / e / np.linalg.norm(piece)).max()), 2)


def test(s):
    a, b, t = {}, {}, time.time()
    ta = threading.Thread(target=pull, args=(s['url'], t + END, a))
    ta.start()
    time.sleep(GAP)
    tb = threading.Thread(target=pull, args=(s['url'], t + END - 2, b))
    tb.start()
    ta.join(END + 20)
    tb.join(END + 20)
    A, B = a.get('buf', b''), b.get('buf', b'')
    r = dict(s, final=b.get('url', '')[:220], err=a.get('err') or b.get('err'), status=b.get('status'))
    if A and B:
        x, y = pcm(A, 4000).astype(np.float32), pcm(B, 4000).astype(np.float32)
        r['match'] = [find(y[j:j + 12000], x) for j in range(0, max(0, len(y) - 12000), 12000)]
        r['secs'] = [len(x) // 4000, len(y) // 4000]
        r['a'], r['b'] = pcm(A, 16000)[:30 * 16000], pcm(B, 16000)[:30 * 16000]
    return r


if __name__ == '__main__':
    P, k, n = json.load(open(sys.argv[1], encoding='utf-8')), int(sys.argv[2]), int(sys.argv[3])
    S = [dict(cc=p['cc'], city=p['city'], name=o[0], url=o[1]) for p in P for o in p['on']][k::n]
    print(requests.get('https://ipinfo.io/json', timeout=10).json().get('country'), len(S), flush=True)
    with ThreadPoolExecutor(50) as ex:
        R = list(ex.map(test, S))
    from faster_whisper import WhisperModel
    w, ear = WhisperModel('base', compute_type='int8', cpu_threads=4), WhisperModel('small', compute_type='int8', cpu_threads=4)
    for r in R:
        if len(r.get('b', [])) >= 8 * 16000:  # the same model as listen.py, for heard.json
            lang, p, _ = ear.detect_language(r['b'].astype(np.float32) / 32768)
            r['heard'] = [lang, round(float(p), 2)]
        for side in ('a', 'b'):
            x = r.pop(side, None)
            bad = [v for v in r.get('match', [])[:10] if v is not None and v < .5]
            if x is None or len(x) < 16000 or (side == 'a' and not bad):
                continue
            seg, i = w.transcribe(x.astype(np.float32) / 32768, beam_size=1, vad_filter=True, condition_on_previous_text=False)
            r['text_' + side], r['lang_' + side] = ' '.join(q.text.strip() for q in seg)[:600], [i.language, round(i.language_probability, 2)]
    json.dump(R, open(f'ads-{k}.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print(len(R), 'done', sum('match' in r for r in R), 'compared')
