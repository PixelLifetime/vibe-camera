"""Ears for people who cannot listen.
  python3 check.py count            measure the exported files, the harmony, and the stems saved by build.py
  python3 check.py --kit [names]    tuning, attack, brightness and cost of every instrument and drum
  python3 check.py --harmony count  harmony and piano-roll only (fast, no rendering needed)
Pictures go to /home/user/vibe-test/music/<id>.png"""
import importlib, json, os, re, subprocess, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from scipy import signal
from PIL import Image, ImageDraw
import kit
from kit import SR, OUT, ns

PNG = '/home/user/vibe-test/music'
TYPICAL = [6, 6, 4, 2, 0, -3, -7, -12, -19]
BANDS = [('sub <60', 20, 60), ('bass 60-120', 60, 120), ('low 120-250', 120, 250), ('lowmid 250-500', 250, 500), ('mid 500-1k', 500, 1000),
         ('mid 1-2k', 1000, 2000), ('presence 2-5k', 2000, 5000), ('high 5-10k', 5000, 10000), ('air 10k+', 10000, 20000)]


def load(id):
    return importlib.import_module('songs.' + id)


def decode(path):
    r = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'], capture_output=True, check=True)
    return np.frombuffer(r.stdout, np.float32).reshape(-1, 2).astype(float)


def ebur(path, start=None, end=None):
    """Integrated LUFS and true peak as ffmpeg measures them."""
    f = 'ebur128=peak=true'
    if start is not None:
        f = f'atrim={start}:{end},asetpts=PTS-STARTPTS,' + f
    r = subprocess.run(['ffmpeg', '-nostats', '-i', path, '-af', f, '-f', 'null', '-'], capture_output=True, text=True).stderr
    r = r[r.rindex('Summary:'):]
    lra = re.search(r'LRA:\s+(-?[\d.]+)', r)
    return float(re.search(r'I:\s+(-?[\d.]+)', r)[1]), float(re.search(r'Peak:\s+(-?[\d.inf]+)', r)[1]), float(lra[1]) if lra else 0


def bands(x):
    f, p = signal.welch(x.mean(1) if x.ndim == 2 else x, SR, nperseg=8192)
    tot = p.sum()
    return [(nm, 100 * p[(f >= a) & (f < b)].sum() / tot) for nm, a, b in BANDS]


def seam(x):
    """x: one loop. Is there a click where the end meets the start?"""
    n = len(x)
    j = np.concatenate([x[-ns(.2):], x[:ns(.2)]]).mean(1)
    m = len(j) // 2
    d = np.abs(np.diff(j))
    h = np.abs(signal.sosfiltfilt(signal.butter(4, 6000, 'high', fs=SR, output='sos'), j))
    k = ns(.002)
    local = np.array([h[i:i + k].max() for i in range(0, len(h) - k, k)])
    at = h[m - k:m + k].max()
    # compare with the attack at every beat-like place: the 97th percentile of the neighbourhood
    return dict(jump=float(d[m - 1]), jump_ref=float(np.percentile(d, 99)), hf=float(at), hf_ref=float(np.percentile(local, 97)),
                ok=bool(d[m - 1] <= np.percentile(d, 99.7) * 1.6 + 1e-3))


# ---------------------------------------------------------------- harmony

def notes_of(song):
    out = []
    for t in song.tracks:
        if isinstance(t, (kit.Drums, kit.Bed)):
            continue
        for e in t.ev:
            for p in e['p']:
                out.append((e['t'], e['d'], p, e['v'], t.name, t.role))
    return sorted(out)


def harmony(song, show=14):
    """Semitone rubs between tracks on beats, and long melody notes outside the written chord."""
    N = notes_of(song)
    B = song.beats
    total = song.bars * B
    clashes, outside, strong, inside = [], [], 0, 0
    for b in np.arange(0, total, 1.0):
        on = [q for q in N if q[0] <= b + .06 and q[0] + q[1] > b + .3]
        c = song.chord_at(b)
        cp = set()
        if c:
            r, iv, bs = kit.parse_chord(c)
            cp = {(r + i) % 12 for i in iv} | {bs}
        for i in range(len(on)):
            for j in range(i + 1, len(on)):
                lo, hi = sorted((on[i], on[j]), key=lambda q: q[2])
                iv = int(round(hi[2] - lo[2]))
                if iv % 12 in (1, 11) and iv < 26:
                    if {int(lo[2]) % 12, int(hi[2]) % 12} <= cp:
                        continue
                    clashes.append((b, f'{kit.name(lo[2])}({lo[4]}) vs {kit.name(hi[2])}({hi[4]})', c))
        for q in N:
            if abs(q[0] - b) < .06 and q[5] in ('lead', 'bass') and q[1] > .45 and cp:
                strong += 1
                if int(round(q[2])) % 12 in cp:
                    inside += 1
                elif q[1] >= .9:
                    outside.append((b, f'{kit.name(q[2])} ({q[4]}, {q[1]:.2g} beats)', c))
    if strong:
        print(f'  on-beat lead/bass notes inside the chord: {100 * inside / strong:.0f}% of {strong} (60-90% is lively, 100% is bland)')
    seen = set()
    print(f'  semitone rubs on beats: {len(clashes)}; long lead/bass notes outside the chord: {len(outside)}')
    for lab, L in (('rub', clashes), ('outside', outside)):
        k = 0
        for b, w, c in L:
            if (w, c) in seen or k >= show:
                continue
            seen.add((w, c))
            k += 1
            print(f'    {lab}: bar {int(b // B)} beat {b % B:g}  {w}  over {c}')
    for t in song.tracks:
        if isinstance(t, (kit.Drums, kit.Bed)) or not t.ev:
            continue
        ps = [p for e in t.ev for p in e['p']]
        vs = [e['v'] for e in t.ev]
        print(f'  {t.name:12s} {t.inst:14s} {len(t.ev):4d} ev  {kit.name(min(ps)):>4s}..{kit.name(max(ps)):<4s} vel {min(vs):.2f}..{max(vs):.2f} (sd {np.std(vs):.2f})')


# ---------------------------------------------------------------- stems

def third_oct(x, nfft=4096, hop=2400):
    f, t, S = signal.stft(x.mean(1), SR, nperseg=nfft, noverlap=nfft - hop, boundary=None)
    P = np.abs(S) ** 2 * kit.resp(f, ((3000, 4, .7),), hpf=250, lpf=12000, order=1)[:, None] ** 2     # roughly how a phone + ear weigh it
    e = np.geomspace(100, 12800, 22)
    return np.stack([P[(f >= a) & (f < b)].sum(0) for a, b in zip(e[:-1], e[1:])]) + 1e-14


def stem_stats(keep):
    """How loud and how audible each stem is. heard = share of the stem's own energy that is not masked by the rest."""
    T = {k: third_oct(x) for k, (t, x) in keep.items()}
    tot = sum(T.values())
    out = {}
    for k, (t, x) in keep.items():
        e = T[k]
        act = e.sum(0) > e.sum(0).max() * 10 ** -3.5
        smr = e / (tot - e + 1e-14)
        w = np.clip((10 * np.log10(smr) + 9) / 9, 0, 1)            # 0 at -9 dB under the rest, 1 when equal or louder
        heard = float((e * w)[:, act].sum() / e[:, act].sum())
        out[k] = dict(role=t.role or '', inst=t.inst or '', lufs=round(kit.lufs(x, True), 1), active=round(float(act.mean()), 2), heard=round(heard, 2))
    return out


def print_stems(st):
    print(f'  {"stem":12s} {"instrument":15s} {"role":6s} {"LUFS":>6s} {"active":>6s} {"heard":>6s}')
    for k, v in sorted(st.items(), key=lambda q: -q[1]['lufs']):
        flag = '  <- lead is masked' if v['role'] == 'lead' and v['heard'] < .55 else '  <- buried' if v['heard'] < .15 else ''
        print(f'  {k:12s} {v["inst"]:15s} {v["role"]:6s} {v["lufs"]:6.1f} {v["active"]:6.2f} {v["heard"]:6.2f}{flag}')


# ---------------------------------------------------------------- picture

_CM = np.array([[0, 0, 0], [30, 12, 70], [100, 20, 110], [190, 50, 80], [245, 130, 40], [255, 225, 120], [255, 255, 240]], float)
_COL = [(255, 209, 102), (6, 214, 160), (86, 156, 255), (239, 71, 111), (190, 140, 255), (255, 150, 90), (140, 220, 255), (200, 220, 120), (255, 160, 220), (160, 160, 160)]


def picture(id, x, song, path):
    W, H1, H2, H3 = 1600, 130, 420, 380
    n = len(x)
    im = Image.new('RGB', (W + 60, H1 + H2 + H3 + 30), (14, 14, 18))
    d = ImageDraw.Draw(im)
    X = lambda sec: 50 + sec * SR / n * W
    ed = np.linspace(0, n, W + 1).astype(int)
    for i in range(W):
        s = x[ed[i]:ed[i + 1]]
        r = np.sqrt((s ** 2).mean())
        c = H1 // 2
        d.line([(50 + i, c - s.max() * c), (50 + i, c - s.min() * c)], fill=(70, 110, 160))
        d.line([(50 + i, c - r * c), (50 + i, c + r * c)], fill=(150, 200, 255))
    f, t, S = signal.stft(np.concatenate([x, x[:4096]]).mean(1), SR, nperseg=4096, noverlap=4096 - max(256, n // W), boundary=None)
    P = 20 * np.log10(np.abs(S) + 1e-7) + 3 * np.log2(np.maximum(f, 30) / 1000)[:, None]
    fy = np.geomspace(16000, 40, H2)
    P = P[np.clip((fy / (SR / 4096)).round().astype(int), 0, len(f) - 1)]
    P = P[:, np.linspace(0, P.shape[1] - 1, W).astype(int)]
    u = np.clip((P - P.max() + 62) / 62, 0, .999) * (len(_CM) - 1)
    i0 = u.astype(int)
    img = _CM[i0] * (1 - (u - i0))[..., None] + _CM[np.minimum(i0 + 1, len(_CM) - 1)] * (u - i0)[..., None]
    im.paste(Image.fromarray(img.astype(np.uint8)), (50, H1 + 10))
    for q in (50, 100, 200, 500, 1000, 2000, 5000, 10000):
        y = H1 + 10 + np.argmin(np.abs(fy - q))
        d.text((4, y - 5), f'{q}', fill=(170, 170, 170))
        d.line([(46, y), (50, y)], fill=(170, 170, 170))
    N = notes_of(song)
    y0 = H1 + H2 + 20
    spb = 60 / song.bpm
    if N:
        lo, hi = min(q[2] for q in N) - 2, max(q[2] for q in N) + 2
        names = [t.name for t in song.tracks if any(q[4] == t.name for q in N)]
        for b in range(int(song.bars) + 1):
            xx = X(b * song.beats * spb)
            d.line([(xx, y0), (xx, y0 + H3)], fill=(75, 75, 85) if b % 4 == 0 else (38, 38, 46))
            if b % 4 == 0:
                d.text((xx + 2, H1 + 11), str(b), fill=(255, 255, 255))
        for m in range(int(lo), int(hi) + 1):
            if m % 12 == 0:
                y = y0 + H3 - (m - lo) / (hi - lo) * H3
                d.text((14, y - 5), kit.name(m), fill=(170, 170, 170))
                d.line([(50, y), (50 + W, y)], fill=(38, 38, 46))
        for tt_, dd, p, v, nm, role in N:
            c = _COL[names.index(nm) % len(_COL)]
            c = tuple(int(q * (.45 + .55 * min(1, v))) for q in c)
            y = y0 + H3 - (p - lo) / (hi - lo) * H3
            d.rectangle([X(tt_ * spb), y - (3 if role == 'lead' else 2), max(X((tt_ + dd) * spb) - 1, X(tt_ * spb) + 1), y + (2 if role == 'lead' else 1)], fill=c)
        for i, nm in enumerate(names):
            d.text((56 + 110 * (i % 14), y0 + 2 + 12 * (i // 14)), nm, fill=_COL[i % len(_COL)])
    os.makedirs(os.path.dirname(path), exist_ok=True)
    im.save(path)


# ---------------------------------------------------------------- report

def check(id):
    info = json.load(open(os.path.join(OUT, 'songs.json')))[id]
    song = load(id).loop()
    ls, le = info['loopStart'], info['loopEnd']
    print(f'== {id}: {info["title"]}  {info["bpm"]} bpm, {info["beatsPerBar"]}/4, {info["bars"]} bars, {info["key"]}, loop {le - ls:.3f} s')
    warn = []
    for ext in ('ogg', 'm4a'):
        p = os.path.join(OUT, info[ext])
        I, tp, lra = ebur(p, ls, le)
        x = decode(p)
        a, b = int(round(ls * SR)), int(round(le * SR))
        y = x[a:b]
        s = seam(y)
        pad = x[b:b + 12000 - 2400]
        ref = y[:len(pad)]
        err = 10 * np.log10(((pad - ref[:len(pad)]) ** 2).mean() / (ref ** 2).mean() + 1e-12) if len(pad) else 0
        print(f'  {ext}: {os.path.getsize(p) / 1024:.0f} kB  {I:.1f} LUFS  true peak {tp:.1f} dB  LRA {lra:.1f}  file {len(x) / SR:.3f} s  '
              f'seam {"ok" if s["ok"] else "CLICK?"} (step {s["jump"]:.4f}, typical max {s["jump_ref"]:.4f}; >6k {s["hf"]:.4f} vs {s["hf_ref"]:.4f}; padding differs {err:.0f} dB)')
        if abs(I + 14) > .7:
            warn.append(f'{ext} loudness {I}')
        if tp > -1:
            warn.append(f'{ext} true peak {tp}')
        if not s['ok']:
            warn.append(f'{ext} seam')
        if ext == 'ogg':
            y0 = y
    x = y0
    print('  energy: ' + '  '.join(f'{n_} {p:.0f}%' for n_, p in bands(x)))
    o = [63, 125, 250, 500, 1000, 2000, 4000, 8000, 14000]
    f, p = signal.welch(x.mean(1), SR, nperseg=8192)
    v = np.array([10 * np.log10(p[(f >= q / 1.41) & (f < q * 1.41)].sum()) for q in o])
    v -= v[4]
    print('  octaves re 1 kHz: ' + '  '.join(f'{q if q < 1000 else str(q // 1000) + "k"} {a:+.0f}({t:+d})' for q, a, t in zip(o, v, TYPICAL)) + '   in brackets: a usual pop master, a guide only')
    ph = signal.sosfilt(signal.butter(3, 320, 'high', fs=SR, output='sos'), x, axis=0)
    drop = kit.lufs(x) - kit.lufs(ph)
    mono = kit.lufs(x) - kit.lufs(np.repeat(x.mean(1, keepdims=True), 2, 1))
    corr = float(np.corrcoef(x.T)[0, 1])
    e = -.691 + 10 * np.log10(np.maximum(kit._blocks(x, loop=True), 1e-9))
    first = -.691 + 10 * np.log10(kit._blocks(x[:ns(.5)], .4, .1).max())
    cen = signal.welch(x.mean(1), SR, nperseg=4096)
    cen = (cen[0] * cen[1]).sum() / cen[1].sum()
    print(f'  phone speaker (nothing under 320 Hz): {drop:.1f} LU quieter   mono fold-down: {mono:.1f} LU quieter   stereo correlation {corr:.2f}   centroid {cen:.0f} Hz')
    print(f'  first half second {first:.1f} LUFS   quietest 0.4 s {e.min():.1f}   loudest {e.max():.1f}')
    nb = 4 if info['bars'] >= 12 else 2
    B = info['beatsPerBar'] * 60 / info['bpm'] * SR
    print('  loudness by ' + str(nb) + ' bars: ' + '  '.join(f'{kit.lufs(x[int(k * B):int((k + nb) * B)]):.1f}' for k in range(0, int(info['bars']) - nb + 1, nb)))
    q = np.abs(x).max(1)
    sil = kit.lufs_max(x, .4) - 30
    if (e < sil).any():
        warn.append(f'near silence for {(e < sil).sum() * .1:.1f} s')
    if drop > 4.5:
        warn.append('loses a lot on a phone speaker')
    if first < -20:
        warn.append('starts too softly')
    if mono > 3:
        warn.append('loses a lot in mono')
    for kind in ('sting', 'react'):
        if kind in info:
            p = os.path.join(OUT, info[kind]['ogg'])
            y = decode(p)
            on = np.nonzero(np.abs(y).max(1) > .1 * np.abs(y).max())[0][0] / SR
            print(f'  {kind}: {info[kind]["duration"]:.2f} s  {os.path.getsize(p) / 1024:.0f} kB  loudest 0.4 s {kit.lufs_max(y):.1f} LUFS  true peak {kit.true_peak(y):.1f} dB  '
                  f'starts after {on * 1000:.0f} ms  end level {kit.todb(np.abs(y[-960:]).max()):.0f} dB')
            y2 = decode(os.path.join(OUT, info[kind]['m4a']))
            if max(kit.true_peak(y), kit.true_peak(y2)) > -.9:
                warn.append(f'{kind} true peak')
            lim = (.8, 1.8) if kind == 'sting' else (.2, 1.8)
            if not lim[0] - .01 <= info[kind]['duration'] <= lim[1] + .01:
                warn.append(f'{kind} length')
    harmony(song)
    st = os.path.join(PNG, id + '.stems.json')
    if os.path.exists(st):
        print_stems(json.load(open(st)))
    picture(id, x, song, os.path.join(PNG, id + '.png'))
    print('  picture:', os.path.join(PNG, id + '.png'))
    print('  WARNINGS: ' + ('; '.join(warn) if warn else 'none'))
    return not warn


# ---------------------------------------------------------------- instruments

def tuning(x, f):
    """Cents off: best harmonic comb near f."""
    a = x[ns(.12):ns(.12) + 32768]
    if len(a) < 6000:
        a = x[ns(.02):ns(.02) + 32768]
    w = a * np.hanning(len(a))
    N = 1 << 19
    S = np.abs(np.fft.rfft(w, N))
    c = np.arange(-70, 71)
    best = []
    for q in c:
        g = f * 2 ** (q / 1200)
        best.append(sum(S[int(round(g * k * N / SR))] / k ** .5 for k in (1, 2, 3) if g * k < 15000))
    return int(c[int(np.argmax(best))])


LOW = {'upright_bass': 'E2', 'electric_bass': 'E2', 'slap_bass': 'E2', 'synth_bass': 'E2', 'tuba': 'E2', 'low_brass': 'E3', 'cello': 'G3', 'timpani': 'A2',
       'dist_guitar': 'E3', 'glockenspiel': 'C6', 'music_box': 'C6', 'celesta': 'C6', 'xylophone': 'C6', 'sopilka': 'A5', 'whistle': 'A5', 'glass': 'C6'}


def kit_test(only=()):
    rng = np.random.default_rng(1)
    print(f'{"instrument":15s} {"note":>4s} {"cents":>5s} {"LUFSmax":>7s} {"peak":>6s} {"soft":>6s} {"attack":>7s} {"-20dB at":>8s} {"centroid p/f":>13s} {"ms":>5s}')
    for nm, fn in kit.INSTRUMENTS.items():
        if only and nm not in only:
            continue
        p = LOW.get(nm, 'A4')
        def one(v, d=.6):
            r = np.random.default_rng(5)
            return fn([(0, d, kit.note(p), v)], r) if nm in kit.PHRASE else fn(kit.hz(p), d, v, r)
        t0 = time.time()
        x = one(.8)
        ms = 1000 * (time.time() - t0)
        assert np.isfinite(x).all(), nm
        y = one(.35)
        m = x.mean(1) if x.ndim == 2 else x
        c = tuning(one(.8, 1.0).mean(1) if x.ndim == 2 else one(.8, 1.0), kit.hz(p))
        e = np.sqrt(signal.lfilter(np.ones(240) / 240, [1], m ** 2))
        i = int(np.argmax(e))
        dec = np.nonzero(e > e[i] * .1)[0][-1] / SR
        cen = lambda z: (lambda f, q: (f * q).sum() / q.sum())(*signal.welch(z.mean(1) if z.ndim == 2 else z, SR, nperseg=4096))
        s2 = lambda z: z if z.ndim == 2 else kit.pan2(z, 0)
        print(f'{nm:15s} {p:>4s} {c:5d} {kit.lufs_max(s2(x), .125):7.1f} {kit.todb(np.abs(x).max()):6.1f} {kit.lufs_max(s2(y), .125) - kit.lufs_max(s2(x), .125):6.1f} '
              f'{1000 * np.nonzero(e > e[i] * .7)[0][0] / SR:5.0f}ms {dec:7.2f}s {cen(y):6.0f}/{cen(x):<6.0f} {ms:5.0f}')
    print(f'\n{"sound":15s} {"len":>5s} {"peak":>6s} {"LUFSmax":>7s} {"-20dB":>6s} {"centroid":>8s} {"phone loss":>10s} {"ms":>5s}')
    for nm, fn in kit.SOUNDS.items():
        if only and nm not in only:
            continue
        t0 = time.time()
        x = fn(.8, np.random.default_rng(5))
        ms = 1000 * (time.time() - t0)
        assert np.isfinite(x).all(), nm
        if x.ndim == 1:
            x = kit.pan2(x, 0)
        m = x.mean(1)
        e = np.sqrt(signal.lfilter(np.ones(240) / 240, [1], m ** 2))
        f, q = signal.welch(np.concatenate([m, np.zeros(4096)]), SR, nperseg=4096)
        ph = signal.sosfilt(signal.butter(3, 320, 'high', fs=SR, output='sos'), x, axis=0)
        print(f'{nm:15s} {len(x) / SR:5.2f} {kit.todb(np.abs(x).max()):6.1f} {kit.lufs_max(x, .1):7.1f} {np.nonzero(e > e.max() * .1)[0][-1] / SR:6.2f} {(f * q).sum() / q.sum():8.0f} '
              f'{kit.lufs_max(x, .1) - kit.lufs_max(ph, .1):10.1f} {ms:5.0f}')


if __name__ == '__main__':
    a = sys.argv[1:]
    if a and a[0] == '--kit':
        kit_test(a[1:])
    elif a and a[0] == '--harmony':
        for i in a[1:]:
            print('==', i)
            harmony(load(i).loop(), 40)
    elif a:
        sys.exit(0 if all([check(i) for i in a]) else 1)
    else:
        print(__doc__)
