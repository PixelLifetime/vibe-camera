"""Vibe Camera music kit: compose in Python, synthesise with numpy/scipy, ship seamless loops.

Read README.md for how to write a song. Layout of this file:
  1 basics and theory   2 dsp building blocks   3 pitched instruments   4 drums and fx sounds
  5 effects             6 Song / Track / Drums  7 mastering and export
Everything is synthesised here. Bars and beats are 0-based floats, levels are dB, pans are -1..1.
"""
import os
for _v in ('OPENBLAS_NUM_THREADS', 'OMP_NUM_THREADS', 'MKL_NUM_THREADS'):
    os.environ.setdefault(_v, '1')          # the machine is shared: one thread per render process
import functools, hashlib, json, math, re, subprocess, tempfile, fcntl
from fractions import Fraction
import numpy as np
from scipy import signal
from scipy.ndimage import minimum_filter1d, maximum_filter1d

SR = 48000
PAD = 12000                                 # 0.25 s of periodic padding on each side of a loop file
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(os.path.dirname(HERE), 'public', 'music')
TWO_PI = 2 * np.pi

# ---------------------------------------------------------------- 1 basics and theory

_PC = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B']
SCALES = {
    'major': [0, 2, 4, 5, 7, 9, 11], 'minor': [0, 2, 3, 5, 7, 8, 10],
    'harmonic_minor': [0, 2, 3, 5, 7, 8, 11], 'melodic_minor': [0, 2, 3, 5, 7, 9, 11],
    'dorian': [0, 2, 3, 5, 7, 9, 10], 'phrygian': [0, 1, 3, 5, 7, 8, 10],
    'phrygian_dominant': [0, 1, 4, 5, 7, 8, 10], 'lydian': [0, 2, 4, 6, 7, 9, 11],
    'mixolydian': [0, 2, 4, 5, 7, 9, 10], 'ukrainian_dorian': [0, 2, 3, 6, 7, 9, 10],
    'penta_minor': [0, 3, 5, 7, 10], 'penta_major': [0, 2, 4, 7, 9], 'blues': [0, 3, 5, 6, 7, 10],
    'chromatic': list(range(12)),
}
CHORDS = {
    '': [0, 4, 7], 'm': [0, 3, 7], '5': [0, 7], '7': [0, 4, 7, 10], 'maj7': [0, 4, 7, 11],
    'm7': [0, 3, 7, 10], 'm9': [0, 3, 7, 10, 14], '9': [0, 4, 7, 10, 14], 'maj9': [0, 4, 7, 11, 14],
    '6': [0, 4, 7, 9], 'm6': [0, 3, 7, 9], '69': [0, 4, 7, 9, 14], 'add9': [0, 4, 7, 14],
    'madd9': [0, 3, 7, 14], 'dim': [0, 3, 6], 'dim7': [0, 3, 6, 9], 'm7b5': [0, 3, 6, 10],
    'aug': [0, 4, 8], 'sus4': [0, 5, 7], 'sus2': [0, 2, 7], '7sus4': [0, 5, 7, 10],
    '9sus4': [0, 5, 7, 10, 14], '7b9': [0, 4, 7, 10, 13], '7#9': [0, 4, 7, 10, 15],
    '13': [0, 4, 7, 10, 14, 21], 'm11': [0, 3, 7, 10, 14, 17], 'mmaj7': [0, 3, 7, 11],
    'maj7#11': [0, 4, 7, 11, 18],
}


def note(p):
    """'C#5' / 'Bb3' / 61 -> midi number (float allowed for microtones)."""
    if isinstance(p, (int, float, np.integer, np.floating)):
        return float(p)
    m = re.fullmatch(r'([A-Ga-g])([#b]*)(-?\d+)', p.strip())
    if not m:
        raise ValueError(f'bad note name {p!r} (write e.g. F#4)')
    return _PC[m[1].upper()] + m[2].count('#') - m[2].count('b') + 12 * (int(m[3]) + 1)


def pc(name):
    return int(note(name + '4')) % 12


def hz(p):
    return 440.0 * 2 ** ((note(p) - 69) / 12)


def name(m):
    m = int(round(m))
    return f'{NAMES[m % 12]}{m // 12 - 1}'


def scale(key, lo='C2', hi='C7'):
    """'A ukrainian_dorian' -> sorted midi numbers of the scale between lo and hi."""
    r, mode = key.split()
    s = {(pc(r) + i) % 12 for i in SCALES[mode]}
    return [m for m in range(int(note(lo)), int(note(hi)) + 1) if m % 12 in s]


def step(p, n, key):
    """Move note p by n scale steps in key: step('A4', 2, 'A minor') -> C5."""
    sc = scale(key, 0, 127)
    i = min(range(len(sc)), key=lambda j: abs(sc[j] - note(p)))
    return sc[i + n]


def parse_chord(sym):
    """'F#m7/C#' -> (root pc, [intervals], bass pc)."""
    m = re.fullmatch(r'([A-G][#b]?)([^/]*)(?:/([A-G][#b]?))?', sym)
    if not m or m[2] not in CHORDS:
        raise ValueError(f'unknown chord {sym!r}; qualities: {sorted(CHORDS)}')
    r = pc(m[1])
    return r, CHORDS[m[2]], pc(m[3]) if m[3] else r


def chord(sym, near='C4', prev=None, n=None):
    """Voicing as midi list. near: centre of the voicing. prev: previous voicing for voice leading."""
    r, iv, _ = parse_chord(sym)
    pcs = [(r + i) % 12 for i in iv]
    if n and len(pcs) > n:                   # drop the 5th first, then the root
        for drop in ((r + 7) % 12, r):
            if len(pcs) > n and drop in pcs:
                pcs.remove(drop)
        pcs = pcs[-n:]
    c = np.mean(prev) if prev is not None else note(near)
    c = 0.65 * c + 0.35 * note(near)
    best = None
    for rot in range(len(pcs)):
        o = pcs[rot:] + pcs[:rot]
        for base in range(24, 97, 12):
            v = [base + o[0]]
            for p in o[1:]:
                v.append(v[-1] + ((p - v[-1]) % 12 or 12))
            cost = abs(np.mean(v) - c) * 1.0
            if prev is not None and len(prev) == len(v):
                cost += 0.5 * sum(abs(a - b) for a, b in zip(sorted(prev), v))
            if best is None or cost < best[0]:
                best = (cost, v)
    return best[1]


def bassnote(sym, near='E2'):
    """Bass note of the chord symbol nearest to `near`."""
    b = parse_chord(sym)[2]
    n = note(near)
    return min((b + 12 * o for o in range(1, 9)), key=lambda m: abs(m - n))


def db(x):
    return 10 ** (x / 20)


def todb(x):
    return 20 * np.log10(np.maximum(x, 1e-9))


def _seed(*a):
    return int.from_bytes(hashlib.blake2b(repr(a).encode(), digest_size=8).digest(), 'little')


# ---------------------------------------------------------------- 2 dsp building blocks

def tt(n):
    return np.arange(n) / SR


def ns(sec):
    return max(1, int(round(sec * SR)))


def modal(freqs, amps, t60, n, phase=0.0):
    """Sum of decaying sinusoids, computed with one matrix product (hundreds of partials are cheap).
    amps may be (P,) or (P,2) for stereo; t60 in seconds (np.inf for steady)."""
    freqs = np.atleast_1d(np.asarray(freqs, float))
    amps = np.asarray(amps, float)
    if amps.ndim == 1:
        amps = np.broadcast_to(amps, freqs.shape)
    t60 = np.broadcast_to(np.asarray(t60, float), freqs.shape)
    phase = np.broadcast_to(np.asarray(phase, float), freqs.shape)
    k = (freqs < SR * 0.45) & (freqs > 12)
    freqs, amps, t60, phase = freqs[k], amps[k], t60[k], phase[k]
    if not len(freqs):
        return np.zeros(n if amps.ndim == 1 else (n, 2))
    z = -6.908 / (t60 * SR) + 1j * TWO_PI * freqs / SR
    B = 512
    M = -(-n // B)
    rows = np.exp(np.outer(np.arange(M) * B, z) + 1j * phase)
    cols = np.exp(np.outer(z, np.arange(B)))

    def mix(a):
        r = rows * a
        return (r.real @ cols.imag + r.imag @ cols.real).ravel()[:n]
    if amps.ndim == 1:
        return mix(amps)
    return np.stack([mix(amps[:, 0]), mix(amps[:, 1])], 1)


def adsr(n, dur, a=.005, d=.2, s=.7, r=.1):
    """Smooth attack, exponential decay to s, exponential release from dur. Seconds."""
    t = tt(n)
    e = np.sin(np.clip(t / max(a, 1e-4), 0, 1) * np.pi / 2) ** 2
    if s < 1:
        e *= s + (1 - s) * np.exp(-np.maximum(t - a, 0) / max(d / 3, 1e-4))
    return e * gate(n, dur, r)


def gate(n, dur, r=.05):
    t = tt(n)
    g = np.exp(-np.maximum(t - dur, 0) / max(r / 5, 1e-4))
    k = min(n, 240)
    g[-k:] *= np.linspace(1, 0, k)
    return g


def _sos(kind, f, order=2):
    nyq = SR * .49
    f = np.clip(f, 10, nyq)
    return signal.butter(order, f, kind, fs=SR, output='sos')


def lp(x, f, order=2):
    return signal.sosfilt(_sos('low', f, order), x, axis=0)


def hp(x, f, order=2):
    return signal.sosfilt(_sos('high', f, order), x, axis=0)


def bp(x, lo, hi, order=1):
    return signal.sosfilt(_sos('band', (lo, hi), order), x, axis=0)


def noise(n, rng, lo=None, hi=None, order=1):
    x = rng.standard_normal(n)
    if lo and hi:
        return bp(x, lo, hi, order)
    return hp(x, lo, 2) if lo else lp(x, hi, 2) if hi else x


def drift(n, rng, rate=3.0):
    """Slow smooth random curve, about -1..1."""
    k = int(n / SR * rate) + 4
    p = rng.uniform(-1, 1, k)
    x = np.arange(n) * rate / SR
    i = x.astype(int)
    f = x - i
    f = f * f * (3 - 2 * f)
    return p[i] * (1 - f) + p[i + 1] * f


def resp(f, peaks=(), hpf=None, lpf=None, tilt=0.0, order=2):
    """Magnitude response (linear) at freqs f of a chain of resonances: peaks = [(freq, gain_dB, Q)]."""
    f = np.maximum(np.asarray(f, float), 1.0)
    g = np.zeros_like(f)
    for fc, gdb, q in peaks:
        g += gdb / (1 + (q * (f / fc - fc / f)) ** 2)
    g += tilt * np.log2(f / 1000.0)
    m = 10 ** (g / 20)
    if hpf:
        m = m / np.sqrt(1 + (hpf / f) ** (2 * order))
    if lpf:
        m = m / np.sqrt(1 + (f / lpf) ** (2 * order))
    return m


@functools.lru_cache(maxsize=64)
def _ir(peaks, hpf, lpf, tilt, order, n):
    """Minimum-phase impulse response with the magnitude of resp()."""
    N = 8192
    m = resp(np.fft.rfftfreq(N, 1 / SR), peaks, hpf, lpf, tilt, order)
    c = np.fft.irfft(np.log(np.maximum(m, 1e-5)))
    c[1:N // 2] *= 2
    c[N // 2 + 1:] = 0
    h = np.fft.irfft(np.exp(np.fft.rfft(c)))[:n]
    h[-n // 4:] *= np.linspace(1, 0, len(h[-n // 4:]))
    return h


def body(x, peaks=(), hpf=None, lpf=None, tilt=0.0, order=2, n=1536):
    """Filter x with a minimum-phase body / cabinet / formant response."""
    h = _ir(tuple(map(tuple, peaks)), hpf, lpf, tilt, order, n)
    if x.ndim == 2:
        h = h[:, None]
    return signal.oaconvolve(x, h, axes=0)[:len(x)]


# Filter-morphing wavetables: table j holds the wave low-passed at cutoff j, so a filter sweep is a
# cross-fade. No per-sample recursion, no aliasing, and the resonance is part of the spectrum.
_WT_N, _WT_J, _WT_LO, _WT_HI = 4096, 34, 60.0, 18000.0


@functools.lru_cache(maxsize=160)
def _tables(shape, f0q, fmaxq, res, poles):
    f0, fmax = 2 ** (f0q / 6), 2 ** (fmaxq / 6)
    K = int(max(1, min(SR * .42 / fmax, 700)))
    k = np.arange(1, K + 1)
    if isinstance(shape, tuple):
        a = np.zeros(K)
        a[:min(K, len(shape))] = shape[:K]
    elif shape == 'saw':
        a = .6 / k
    elif shape == 'square':
        a = np.where(k % 2, 1.0 / k, 0) * .8
    elif shape.startswith('pulse'):
        a = np.sin(np.pi * k * float(shape[5:]) / 100) / k
    elif shape == 'tri':
        a = np.where(k % 2, 1.0 / k ** 2, 0)
    elif shape == 'glottal':
        a = 1.0 / k ** 1.2
    elif shape == 'reed':
        a = (1.0 / k ** .75) * np.where(k % 2, 1, .62)
    else:
        raise ValueError(shape)
    cut = np.geomspace(_WT_LO, _WT_HI, _WT_J)
    x = k * f0 / cut[:, None]
    H = 1 / np.sqrt((1 - x ** 2) ** 2 + (x / res) ** 2)
    if poles == 4:
        H = H / np.sqrt((1 - x ** 2) ** 2 + (x / .62) ** 2)
    S = np.zeros((_WT_J, _WT_N // 2 + 1), complex)
    S[:, 1:K + 1] = -1j * a * H * _WT_N / 2
    w = np.fft.irfft(S, axis=1)
    return np.concatenate([w, w[:, :1]], 1).astype(np.float32).ravel()


def osc(shape, f, n=None, cut=None, res=.75, poles=4, phase=0.0):
    """Band-limited oscillator. shape: 'saw' 'square' 'pulse25' 'tri' 'reed' 'glottal' or a tuple of
    harmonic amplitudes. f: Hz, scalar or curve. cut: low-pass cutoff in Hz, scalar or curve."""
    if np.isscalar(f):
        ph = phase + np.arange(n) * (f / SR)
        f0 = fm = f
    else:
        n = len(f)
        ph = phase + np.cumsum(f) / SR
        f0, fm = float(np.median(f)), float(np.max(f))
    q = lambda v: int(round(6 * math.log2(max(v, 16))))
    T = _tables(shape, q(f0), q(fm), round(res, 2), poles)
    ph = (ph - np.floor(ph)) * _WT_N
    i = ph.astype(np.int64)
    fr = (ph - i).astype(np.float32)
    W = _WT_N + 1
    if cut is None:
        cut = _WT_HI
    c = np.log(np.clip(cut, _WT_LO, _WT_HI * .999) / _WT_LO) * ((_WT_J - 1) / math.log(_WT_HI / _WT_LO))
    if np.isscalar(cut):
        j = int(c)
        g = c - j
        a = T[j * W:(j + 1) * W] * (1 - g) + T[(j + 1) * W:(j + 2) * W] * g
        return a[i] * (1 - fr) + a[i + 1] * fr
    j = c.astype(np.int64)
    g = (c - j).astype(np.float32)
    i0 = j * W + i
    i1 = i0 + W
    return (T[i0] * (1 - fr) + T[i0 + 1] * fr) * (1 - g) + (T[i1] * (1 - fr) + T[i1 + 1] * fr) * g


def sine(f, n=None, phase=0.0):
    if np.isscalar(f):
        return np.sin(TWO_PI * (phase + np.arange(n) * f / SR))
    return np.sin(TWO_PI * (phase + np.cumsum(f) / SR))


def pan2(x, p):
    """Constant-power pan of mono, balance of stereo."""
    a = (np.clip(p, -1, 1) + 1) * np.pi / 4
    l, r = math.cos(a), math.sin(a)
    if x.ndim == 1:
        return np.stack([x * l * 1.0, x * r * 1.0], 1) * 1.189
    return x * np.array([min(1, l * 1.414), min(1, r * 1.414)])


def fit(x, n):
    if len(x) >= n:
        return x[:n]
    return np.concatenate([x, np.zeros((n - len(x),) + x.shape[1:])])


def shape_sat(x, drive=2.0, asym=0.0):
    return (np.tanh(x * drive + asym) - math.tanh(asym)) / math.tanh(max(drive, .3))


# ---------------------------------------------------------------- 3 pitched instruments
# Note instruments:   fn(f, dur, vel, rng, **p) -> (n,) or (n,2), tail included.
# Phrase instruments: fn(ph, rng, **p) with ph a list of (t, dur, midi, vel) slurred together.

INSTRUMENTS, PHRASE = {}, set()


def inst(fn):
    INSTRUMENTS[fn.__name__] = fn
    return fn


def phrase_inst(fn):
    INSTRUMENTS[fn.__name__] = fn
    PHRASE.add(fn.__name__)
    return fn


def _tail(dur, r):
    return ns(dur + r)


# --- strings that are plucked, struck or strummed ---

def string(f, dur, vel, rng, beta=.18, pickup=None, t60=3.5, t60hi=.5, B=6e-5, bright=5000, tilt=1.0,
           det=(0.0,), peaks=(), hpf=None, lpf=9000, thump=0.0, thumpf=110, nz=.06, nzf=(1500, 6000),
           rel=.07, ring=False, attack=.0012, pitch_env=0.0):
    """Plucked string as damped modes: pluck position, stiffness, two polarisations, body response."""
    n = ns(min(dur + rel * 1.5, t60 * 1.1) if not ring else min(max(dur, t60 * .75), t60) + .05)
    f = f * 2 ** (rng.normal(0, 1.0) / 1200)
    K = int(min(90, SR * .4 / f, max(4, 11000 / f)))
    k = np.arange(1, K + 1)
    fk = f * k * np.sqrt(1 + B * k * k)
    bt = beta * (1 + rng.uniform(-.05, .05))
    fc = bright * (.35 + .9 * vel ** 1.3)
    a = np.sin(np.pi * k * bt) / k ** tilt * np.exp(-(fk / fc) ** 1.0)
    if pickup:
        a = a * np.sin(np.pi * k * pickup)
    a = np.abs(a) * resp(fk, peaks, hpf, lpf)
    a *= rng.uniform(.88, 1.12, K)
    T = t60 * min(1.6, (220 / f) ** .45)
    tk = 1 / (1 / T + (1 / t60hi) * (fk / 5000) ** 1.4)
    F, A, D = [], [], []
    for c in det:
        r = 2 ** (c / 1200)
        F += [fk * r, fk * r * (1 + 2.5e-4)]
        A += [a * .72, a * .33]
        D += [tk * .8, tk * 1.7]
    P = rng.uniform(-.35, .35, K * 2 * len(det)) + (np.pi / 2) * .55
    x = modal(np.concatenate(F), np.concatenate(A) / len(det) ** .5, np.concatenate(D), n, P)
    m = ns(attack)
    x[:m] *= np.sin(np.linspace(0, np.pi / 2, m)) ** 2
    pk = np.abs(x[:ns(.05)]).max() + 1e-9
    x = x / pk
    if nz:
        m = min(n, ns(.03))
        x[:m] += noise(m, rng, *nzf) * np.exp(-tt(m) / .006) * nz * (.4 + vel)
    if thump:
        m = min(n, ns(.25))
        x[:m] += modal([thumpf, thumpf * 1.93, thumpf * 2.7], [thump, thump * .5, thump * .3], [.16, .1, .07], m)
    if not ring:
        x *= gate(n, dur, rel)
    else:
        x *= gate(n, n / SR - .06, .06)
    return x * (.25 + .75 * vel) * vel ** .35


@inst
def guitar_nylon(f, dur, vel, rng, **p):
    a = dict(beta=.2, t60=2.6, t60hi=.22, bright=3600, peaks=((105, 5, 5), (210, 5, 5), (420, 2, 4), (2600, 3, 1.5)),
             hpf=80, lpf=6500, thump=.10, thumpf=105, nz=.07, nzf=(900, 4000))
    a.update(p)
    return string(f, dur, vel, rng, **a)


@inst
def guitar_steel(f, dur, vel, rng, **p):
    a = dict(beta=.14, t60=3.6, t60hi=.5, bright=6500, B=9e-5, peaks=((110, 5, 5), (220, 4, 5), (3300, 4, 1.2)),
             hpf=90, lpf=9500, thump=.07, nz=.10, nzf=(2500, 8000))
    a.update(p)
    return string(f, dur, vel, rng, **a)


@inst
def guitar_clean(f, dur, vel, rng, **p):
    """Electric, neck+bridge pickups: funk chops (short dur) and arpeggios."""
    a = dict(beta=.12, pickup=.21, t60=3.8, t60hi=.45, bright=6500, B=7e-5, peaks=((2400, 5, 1.2), (900, -3, 1)),
             hpf=140, lpf=6500, nz=.08, nzf=(1800, 6000), rel=.035)
    a.update(p)
    return string(f, dur, vel, rng, **a)


@inst
def guitar_twang(f, dur, vel, rng, scoop=0.0, **p):
    """Bridge-pickup spaghetti-western twang; put tremolo() and a spring reverb on the track."""
    a = dict(beta=.07, pickup=.09, t60=4.5, t60hi=.7, bright=8500, B=1.1e-4, peaks=((1900, 5, 1.1), (3200, 4, 1.6), (240, 3, 1.5)),
             hpf=90, lpf=7000, nz=.10, nzf=(2000, 7000), rel=.12)
    a.update(p)
    return shape_sat(string(f, dur, vel, rng, **a), 1.3)


@inst
def bandura(f, dur, vel, rng, **p):
    """Harp-lute with ringing steel strings and a wooden bowl body."""
    a = dict(beta=.11, t60=2.6, t60hi=.55, bright=7500, B=5e-5, det=(0, 2.2),
             peaks=((190, 4, 4), (380, 5, 3.5), (760, 3, 3), (2700, 5, 1.3), (4500, 3, 1.5)), hpf=110, lpf=9500,
             thump=.08, thumpf=190, nz=.12, nzf=(2500, 8000), ring=True)
    a.update(p)
    return string(f, dur, vel, rng, **a)


@inst
def harp(f, dur, vel, rng, **p):
    a = dict(beta=.33, t60=3.5, t60hi=.35, bright=3200, peaks=((180, 4, 3), (500, 3, 2)), hpf=60, lpf=6000,
             thump=.05, nz=.03, ring=True)
    a.update(p)
    return string(f, dur, vel, rng, **a)


@inst
def ukulele(f, dur, vel, rng, **p):
    a = dict(beta=.24, t60=1.1, t60hi=.18, bright=3800, peaks=((330, 6, 3), (680, 5, 3), (1500, 3, 2), (3000, 2, 2)),
             hpf=190, lpf=6500, thump=.10, thumpf=330, nz=.10, nzf=(1200, 5000))
    a.update(p)
    return string(f, dur, vel, rng, **a)


@inst
def pizzicato(f, dur, vel, rng, **p):
    a = dict(beta=.22, t60=.55, t60hi=.10, bright=2800, det=(-4, 0, 5), peaks=((280, 5, 4), (460, 5, 4), (1100, 3, 2), (2600, 3, 2)),
             hpf=70, lpf=5500, thump=.14, thumpf=210, nz=.05, nzf=(700, 3000), rel=.12)
    a.update(p)
    return string(f, dur, vel, rng, **a)


@inst
def harpsichord(f, dur, vel, rng, stop4=.45, **p):
    """Two 8' choirs plus a 4' stop, quill noise, jack fall on release."""
    a = dict(beta=.09, t60=2.8, t60hi=.7, bright=11000, tilt=.72, B=4e-5, det=(0, 1.8), t60_=0,
             peaks=((260, 3, 3), (1300, 3, 1.2), (3600, 4, 1.0)), hpf=120, lpf=8500, nz=.10, nzf=(2500, 8000), rel=.045)
    a.pop('t60_')
    a.update(p)
    v = .55 + .45 * vel
    x = string(f, dur, v, rng, **a)
    if stop4 and f * 2 < 2600:
        x = x + stop4 * fit(string(f * 2.0012, dur, v, rng, **a), len(x))
    m = ns(.02)
    at = min(ns(dur + .01), len(x) - 1)
    c = noise(m, rng, 1200, 5000) * np.exp(-tt(m) / .004) * .035
    x[at:at + m] += c[:len(x) - at]
    return x


@inst
def upright_bass(f, dur, vel, rng, **p):
    a = dict(beta=.27, t60=1.7, t60hi=.09, bright=1700, B=1.2e-4, peaks=((95, 1, 3), (190, 5, 2.5), (420, 8, 1.6), (900, 9, 1.3)), tilt=.85,
             hpf=45, lpf=3600, thump=.18, thumpf=98, nz=.05, nzf=(500, 2200), rel=.09, attack=.004)
    a.update(p)
    return shape_sat(string(f, dur, vel, rng, **a), 1.9, .2)


@inst
def electric_bass(f, dur, vel, rng, tone=1.0, **p):
    """Fingered bass with audible mids so that it survives a phone speaker. tone>1 brighter."""
    a = dict(beta=.16, pickup=.17, t60=2.6, t60hi=.22, bright=2600 * tone, B=1e-4, peaks=((90, 2, 2), (380, 5, 1.5), (950, 7, 1.2), (2000, 4, 1.5)),
             hpf=42, lpf=3800, nz=.05, nzf=(700, 2600), rel=.05, attack=.002)
    a.update(p)
    return shape_sat(string(f, dur, vel, rng, **a), 1.8, .2)


@inst
def slap_bass(f, dur, vel, rng, **p):
    a = dict(beta=.10, pickup=.13, t60=2.2, t60hi=.45, bright=6500, B=1.5e-4, peaks=((85, 3, 2), (480, -2, 1), (1200, 4, 1.5), (2800, 6, 1.4)),
             hpf=42, lpf=6500, nz=.28, nzf=(1500, 6000), rel=.04, attack=.0008)
    a.update(p)
    return shape_sat(string(f, dur, vel, rng, **a), 2.2, .1)


@inst
def clav(f, dur, vel, rng, **p):
    a = dict(beta=.11, pickup=.31, t60=1.8, t60hi=.5, bright=7500, tilt=.8, peaks=((1100, 4, 1.2), (2600, 5, 1.3)),
             hpf=170, lpf=6500, nz=.12, nzf=(1500, 5000), rel=.02)
    a.update(p)
    return shape_sat(string(f, dur, vel, rng, **a), 1.8)


@inst
def dist_guitar(f, dur, vel, rng, **p):
    """Raw string for an electric guitar: give the track fx=[amp()] and play power chords or leads."""
    a = dict(beta=.10, pickup=.12, t60=6.0, t60hi=1.0, bright=6500, B=6e-5, hpf=80, lpf=7000, nz=.10,
             nzf=(1500, 5000), rel=.03, attack=.0015)
    a.update(p)
    return string(f, dur, vel, rng, **a)


@inst
def piano(f, dur, vel, rng, **p):
    """Upright-piano character: three detuned strings, hammer thump."""
    a = dict(beta=.125, t60=5.5, t60hi=.7, bright=4200, B=3.5e-4 * (f / 260) ** 1.2, tilt=.95, det=(-1.2, 0, 1.5),
             peaks=((130, 3, 2), (420, 2, 2), (2200, 5, 1.2)), hpf=45, lpf=8000, thump=.12, thumpf=120,
             nz=.05, nzf=(600, 3000), rel=.12, attack=.002)
    a.update(p)
    return string(f, dur, vel, rng, **a)


# --- keys, bars, bells ---

@inst
def epiano(f, dur, vel, rng, bark=1.0, trem=.18, rate=4.6, r=.25):
    """FM electric piano: soft tine tone that barks when played hard. Stereo tremolo."""
    n = _tail(dur, r)
    t = tt(n)
    f = f * 2 ** (rng.normal(0, 1.2) / 1200)
    T = 1.9 * min(1.6, (260 / f) ** .5)
    I = bark * (.35 + 1.7 * vel ** 2) * (np.exp(-t / (.18 * T)) * .7 + .3 * np.exp(-t / (.8 * T))) * min(1.3, (330 / f) ** .35)
    x = np.sin(TWO_PI * f * t + I * np.sin(TWO_PI * f * t * 1.0005))
    x += .5 * np.sin(TWO_PI * f * 1.0016 * t + .5 * I * np.sin(TWO_PI * f * 2 * t))
    tine = np.sin(TWO_PI * min(f * 14, 9000) * t) * np.exp(-t / .035) * .10 * vel
    e = (.55 * np.exp(-t / (.28 * T)) + .45 * np.exp(-t / (1.3 * T))) * np.clip(t / .002, 0, 1)
    x = (x * e + tine) * gate(n, dur, r) * (.3 + .7 * vel)
    if not trem:
        return x
    lfo = trem * np.sin(TWO_PI * rate * t + rng.uniform(0, 6.28))
    return np.stack([x * (1 + lfo), x * (1 - lfo)], 1)


_BARS = {  # (ratio, amp, t60 at C5)
    'music_box': [(1, 1, 1.9), (2.0, .16, 1.2), (3.02, .10, .8), (6.27, .22, .35), (11.4, .06, .15), (17.5, .02, .06)],
    'celesta': [(1, 1, 1.6), (2.0, .10, .9), (4.0, .22, .55), (8.1, .05, .2), (11.2, .02, .1)],
    'glockenspiel': [(1, 1, 2.4), (2.76, .42, 1.1), (5.40, .20, .5), (8.93, .07, .22)],
    'vibraphone': [(1, 1, 4.5), (4.0, .20, 1.2), (10.0, .05, .25)],
    'marimba': [(1, 1, .55), (3.93, .22, .16), (9.2, .08, .06)],
    'xylophone': [(1, 1, .38), (3.0, .40, .18), (6.1, .18, .09), (10.2, .06, .05)],
    'kalimba': [(1, 1, 1.1), (2.02, .14, .5), (5.4, .16, .12), (8.2, .06, .07)],
    'glass': [(1, 1, 3.2), (2.32, .25, 2.0), (4.25, .18, 1.2), (6.63, .10, .7), (9.38, .05, .4)],
    'tubular_bell': [(.5, .25, 5), (1, .8, 5.5), (1.19, .22, 3.2), (1.5, .35, 3.0), (2.0, .75, 4.0), (2.51, .38, 2.2), (2.66, .22, 1.8),
                     (3.01, .30, 1.6), (4.17, .22, 1.1), (5.43, .14, .7), (6.8, .08, .4)],
    'church_bell': [(.5, .55, 7), (1, .75, 5), (1.2, .60, 4.2), (1.5, .30, 3), (2.0, .85, 3.4), (2.51, .3, 2), (3.0, .32, 1.6),
                    (4.02, .24, 1.1), (5.2, .15, .7), (6.6, .09, .45), (8.2, .05, .3)],
}


def bar(kind, f, dur, vel, rng, ring=True, strike=.05, det=1.5, hard=1.0):
    P = np.array(_BARS[kind])
    k = min(1.8, (523 / f) ** .5)
    R, A, T = P[:, 0], P[:, 1].copy(), P[:, 2] * k
    A = A * np.where(R > 1.01, (.35 + .85 * vel) * hard, 1.0)
    n = ns(min(T.max() * .8, 4.5)) if ring else _tail(min(dur, T.max()), .15)
    fr = f * R * 2 ** (rng.normal(0, .8, len(R)) / 1200)
    x = modal(np.r_[fr, fr * 2 ** (det / 1200)], np.r_[A * .65, A * .4], np.r_[T, T * .9], n,
              rng.uniform(0, .6, 2 * len(R)))
    x *= np.clip(tt(n) / .0009, 0, 1)
    if strike:
        m = min(n, ns(.02))
        x[:m] += noise(m, rng, 1500, 6000) * np.exp(-tt(m) / .003) * strike * vel
    x *= gate(n, n / SR - .15, .15) if ring else gate(n, dur, .15)
    return x * (.2 + .8 * vel)


@inst
def music_box(f, dur, vel, rng, **p):
    return bar('music_box', f, dur, vel, rng, strike=p.pop('strike', .09), **p)


@inst
def celesta(f, dur, vel, rng, **p):
    return bar('celesta', f, dur, vel, rng, **p)


@inst
def glockenspiel(f, dur, vel, rng, **p):
    return bar('glockenspiel', f, dur, vel, rng, **p)


@inst
def vibraphone(f, dur, vel, rng, rate=5.2, depth=.32, **p):
    x = bar('vibraphone', f, dur, vel, rng, ring=p.pop('ring', False), strike=.03, **p)
    return x * (1 - depth * .5 * (1 - np.cos(TWO_PI * rate * tt(len(x)))))


@inst
def marimba(f, dur, vel, rng, **p):
    return bar('marimba', f, dur, vel, rng, strike=.08, **p)


@inst
def xylophone(f, dur, vel, rng, **p):
    return bar('xylophone', f, dur, vel, rng, strike=.14, **p)


@inst
def kalimba(f, dur, vel, rng, **p):
    return bar('kalimba', f, dur, vel, rng, strike=.12, **p)


@inst
def glass(f, dur, vel, rng, **p):
    return bar('glass', f, dur, vel, rng, strike=.03, **p)


@inst
def tubular_bell(f, dur, vel, rng, **p):
    return bar('tubular_bell', f, dur, vel, rng, strike=.06, **p)


@inst
def church_bell(f, dur, vel, rng, **p):
    return bar('church_bell', f, dur, vel, rng, strike=.05, det=3, **p)


@inst
def pipe_organ(f, dur, vel, rng, stops='principal', trem=.0, r=.10):
    """stops: 'flute' soft, 'principal' normal, 'full' with mixture, 'reed' snarling chorus."""
    ranks = {  # (footage ratio, gain, brightness exponent, odd boost)
        'flute': [(1, 1, 2.6), (2, .35, 2.8)],
        'principal': [(1, 1, 1.35), (2, .55, 1.5), (3, .18, 1.7), (.5, .30, 2.4)],
        'full': [(1, 1, 1.2), (2, .65, 1.35), (3, .34, 1.5), (4, .36, 1.5), (6, .16, 1.7), (8, .12, 1.8), (.5, .45, 2.0)],
        'reed': [(1, 1, .75), (2, .4, 1.1), (.5, .4, 1.2)],
    }[stops]
    n = _tail(dur, r)
    F, A = [], []
    for ratio, g, ex in ranks:
        f0 = f * ratio * 2 ** (rng.normal(0, 2.2) / 1200)
        k = np.arange(1, int(max(1, min(24, 9000 / f0))) + 1)
        F.append(f0 * k)
        A.append(g * k ** -ex * (1 + .3 * (k % 2)) * resp(f0 * k, hpf=60, lpf=6500))
    F, A = np.concatenate(F), np.concatenate(A)
    pn = rng.uniform(-.7, .7, len(F))
    x = modal(F, np.stack([A * np.sqrt((1 - pn) / 2), A * np.sqrt((1 + pn) / 2)], 1), np.inf, n, rng.uniform(0, 6.28, len(F)))
    t = tt(n)
    e = np.sin(np.clip(t / .035, 0, 1) * np.pi / 2) ** 1.5 * gate(n, dur, r) * (1 + .12 * np.exp(-t / .08))
    m = min(n, ns(.09))
    chiff = noise(m, rng, min(f * 1.5, 5000), min(f * 5, 9000)) * np.sin(np.linspace(0, np.pi, m)) * .10
    x[:m] += chiff[:, None]
    if trem:
        e = e * (1 + trem * np.sin(TWO_PI * 6.1 * t))
    return x * e[:, None] * (.45 + .55 * vel)


# --- synths ---

def unison(shape, f, n, cut, rng, voices=7, spread=16, width=.9, res=.75, poles=4, vib=None):
    """Detuned stereo stack; spread in cents. vib: optional pitch-ratio curve."""
    out = np.zeros((n, 2))
    for v in range(voices):
        u = 0 if voices == 1 else 2 * v / (voices - 1) - 1
        c = spread * (u * abs(u) ** .4) + rng.normal(0, .6)
        ff = f * 2 ** (c / 1200)
        y = osc(shape, ff if vib is None else ff * vib, n, cut, res, poles, rng.uniform())
        out += pan2(y, width * (u if v % 2 else -u))
    return out / voices ** .5


@inst
def pad(f, dur, vel, rng, shape='saw', cut=1400, env=1.2, a=.35, r=.6, res=.75, voices=6, spread=14, air=.0):
    """Warm analog pad; cut Hz at rest, env octaves of slow opening."""
    n = _tail(dur, r)
    t = tt(n)
    c = cut * (.6 + .6 * vel) * 2 ** (env * np.sin(np.clip(t / max(dur, .2), 0, 1) * np.pi / 2) - env * .5 + .12 * drift(n, rng, 1.0))
    x = unison(shape, f, n, c, rng, voices, spread, .95, res)
    if air:
        x += np.stack([noise(n, rng, 3000, 9000), noise(n, rng, 3000, 9000)], 1) * air * .1
    return x * adsr(n, dur, a, 1.5, .85, r)[:, None] * (.35 + .65 * vel)


@inst
def supersaw(f, dur, vel, rng, cut=7000, a=.006, d=.4, s=.7, r=.18, voices=7, spread=22, hpf=180, env=0.0):
    n = _tail(dur, r)
    c = cut * (.45 + .75 * vel) * 2 ** (env * np.exp(-tt(n) / .12))
    x = hp(unison('saw', f, n, np.minimum(c, 16000), rng, voices, spread, 1.0), hpf, 1)
    return x * adsr(n, dur, a, d, s, r)[:, None] * (.3 + .7 * vel)


@inst
def pluck_synth(f, dur, vel, rng, shape='saw', cut=900, env=3.2, decay=.16, res=1.3, r=.12, voices=3, spread=9, s=.15):
    """Filter-snap pluck for arpeggios."""
    n = _tail(dur, r)
    t = tt(n)
    c = cut * 2 ** (env * vel * np.exp(-t / (decay * .6)))
    x = unison(shape, f, n, np.minimum(c, 14000), rng, voices, spread, .7, res)
    return x * adsr(n, dur, .002, decay * 3, s, r)[:, None] * (.25 + .75 * vel)


@inst
def synth_bass(f, dur, vel, rng, shape='saw', cut=560, env=2.6, decay=.18, res=1.2, sub=.4, r=.05, drive=2.2, s=.6):
    """Mono analog bass with harmonics that a phone can play. shape 'saw' 'square' 'pulse30'."""
    n = _tail(dur, r)
    t = tt(n)
    c = cut * (.7 + .6 * vel) * 2 ** (env * vel * np.exp(-t / decay))
    x = osc(shape, f * 1.003, n, c, res, 4, 0.0) + osc(shape, f * .997, n, c, res, 4, .37)
    x = .6 * x + sub * np.sin(TWO_PI * f * t)
    return shape_sat(x * adsr(n, dur, .003, .35, s, r) * (.4 + .6 * vel), drive, .12)


@phrase_inst
def lead_synth(ph, rng, shape='saw', cut=2600, env=1.0, res=1.1, glide=.045, vib=14, voices=3, spread=9, a=.008, r=.14, bright=1.0):
    """Mono synth lead with portamento and delayed vibrato."""
    f, amp, _ = curves(ph, rng, glide=glide, a=a, r=r, dip=.12, vib=vib, vib_rate=5.6, vib_delay=.22, drift_c=2)
    n = len(f)
    on = np.zeros(n)
    for t0, d, m, v in ph:
        i = ns(t0)
        on[i:] = np.exp(-tt(n - i) / .15) * v
    c = np.minimum(cut * bright * 2 ** (env * on) * (.6 + .5 * amp), 15000)
    return unison(shape, 1.0, n, c, rng, voices, spread, .5, res, vib=f) * amp[:, None]


# --- sustained instruments: whole phrases with slurs, glides, vibrato ---

def curves(ph, rng, glide=.03, a=.03, r=.08, dip=.35, dipw=.03, vib=18, vib_rate=5.4, vib_delay=.18, vib_in=.25,
           scoop=0.0, scoop_t=.06, drift_c=4, sag=.12, accent=.0):
    """Pitch (Hz), amplitude and note-onset curves for a slurred phrase."""
    end = max(t + d for t, d, _, _ in ph)
    n = _tail(end, r)
    t = tt(n)
    P = np.full(n, float(ph[0][2]))
    V = np.full(n, float(ph[0][3]))
    D = np.ones(n)
    vd = np.zeros(n)
    ac = np.zeros(n)
    for i, (t0, d, m, v) in enumerate(ph):
        i0 = min(ns(t0) if t0 > 0 else 0, n - 1)
        seg = t[i0:] - t0
        if i:
            g = min(glide, d * .5)
            u = np.clip((t[max(0, i0 - ns(g / 2)):] - (t0 - g / 2)) / max(g, 1e-3), 0, 1)
            u = u * u * (3 - 2 * u)
            j = max(0, i0 - ns(g / 2))
            P[j:] = P[j:] * (1 - u) + m * u
            w = np.clip(seg / .04, 0, 1)
            V[i0:] = V[i0:] * (1 - w) + v * w
            D *= 1 - dip * np.exp(-((t - t0) / dipw) ** 2)
        k = np.clip((seg - vib_delay) / vib_in, 0, 1) if d > vib_delay + .06 else np.zeros(len(seg))
        vd[i0:] = k
        ac[i0:] = np.exp(-seg / .06) * v
        if i == len(ph) - 1:
            D[i0:] *= 1 - sag * np.clip(seg / max(d, .3), 0, 1)
    rate = vib_rate * (1 + .06 * drift(n, rng, 2))
    lfo = np.sin(TWO_PI * np.cumsum(rate) / SR + rng.uniform(0, 1))
    P = P + (vib * vd * lfo + drift_c * drift(n, rng, 4)) / 100
    if scoop:
        P = P - scoop * np.exp(-t / scoop_t)
    A = np.sin(np.clip(t / a, 0, 1) * np.pi / 2) ** 1.4 * V * D * gate(n, end, r) * (1 + accent * ac)
    return 440 * 2 ** ((P - 69) / 12), A, vd * lfo


def _spread(rng, voices, cents):
    """Section detune: evenly spread and centred, so that a section is in tune as a whole."""
    return rng.permutation(np.linspace(-1, 1, voices)) * cents if voices > 1 else np.zeros(1)


_VIOLIN = ((285, 5, 6), (470, 4, 5), (620, -2, 4), (880, 3, 4), (1350, 3, 3), (2700, 9, 1.3), (4200, 3, 2))
_CELLO = ((110, 5, 5), (190, 5, 5), (330, 3, 4), (700, 3, 3), (1800, 5, 1.4))


@phrase_inst
def fiddle(ph, rng, a=.022, dip=.55, vib=11, rosin=1.0, r=.05, cut=6500, glide=.022, scoop=.35):
    """Folk violin: quick bow, light vibrato, rosin noise. Slur with ~, separate strokes otherwise."""
    f, A, l = curves(ph, rng, glide=glide, a=a, r=r, dip=dip, dipw=.014, vib=vib, vib_rate=5.9, vib_delay=.16, scoop=scoop, scoop_t=.018, accent=.25)
    n = len(f)
    x = osc('saw', f, cut=np.minimum(cut * (.35 + .75 * A), 9000), res=.7, poles=2, phase=rng.uniform())
    x = x * A * (1 + .10 * l)
    nz = noise(n, rng, 2200, 7000) * A * (.045 + .25 * np.exp(-tt(n) / .02)) * rosin * .8
    return body(x + nz, _VIOLIN, hpf=180, lpf=7500)


@phrase_inst
def violin(ph, rng, a=.06, dip=.25, vib=24, r=.12, cut=5200, glide=.05):
    """Solo violin, singing."""
    f, A, l = curves(ph, rng, glide=glide, a=a, r=r, dip=dip, vib=vib, vib_rate=5.6, vib_delay=.14)
    n = len(f)
    x = osc('saw', f, cut=np.minimum(cut * (.4 + .7 * A), 9000), res=.7, poles=2, phase=rng.uniform()) * A * (1 + .16 * l)
    return body(x + noise(n, rng, 2000, 6500) * A * .035, _VIOLIN, hpf=180, lpf=7000)


@phrase_inst
def cello(ph, rng, a=.07, dip=.3, vib=20, r=.15, cut=2600, glide=.06):
    f, A, l = curves(ph, rng, glide=glide, a=a, r=r, dip=dip, vib=vib, vib_rate=5.1, vib_delay=.18)
    x = osc('saw', f, cut=np.minimum(cut * (.4 + .8 * A), 9000), res=.7, poles=2, phase=rng.uniform()) * A * (1 + .12 * l)
    return body(x + noise(len(f), rng, 1200, 5000) * A * .03, _CELLO, hpf=60, lpf=5000)


@phrase_inst
def strings(ph, rng, voices=7, a=.12, r=.3, cut=4200, vib=14, dip=.2, spread=9, width=.9, short=False, glide=.05, scoop=0.0):
    """String section, stereo. short=True for bouncy spiccato stabs."""
    if short:
        a, r = .012, .10
    out, det = 0, _spread(rng, voices, spread)
    for v in range(voices):
        p = [(t0, d, m + det[v] / 100, vv) for t0, d, m, vv in ph]
        f, A, l = curves(p, rng, glide=glide, a=a * rng.uniform(.7, 1.3), r=r, dip=dip, vib=vib, vib_rate=rng.uniform(4.9, 6.1), vib_delay=.1, drift_c=5, scoop=scoop)
        y = osc('saw', f, cut=np.minimum(cut * (.45 + .65 * A), 9000), res=.7, poles=2, phase=rng.uniform()) * A
        out = out + pan2(y, width * (2 * v / max(1, voices - 1) - 1))
    out = out + np.stack([noise(len(f), rng, 2500, 8000), noise(len(f), rng, 2500, 8000)], 1) * A[:, None] * .05
    pk = _VIOLIN if np.mean([q[2] for q in ph]) > 55 else _CELLO
    return body(out / voices ** .5, tuple((a_, b_ * .6, c_ * .7) for a_, b_, c_ in pk), hpf=70, lpf=7000)


def _pipe(ph, rng, harm, breath, a, r, dip, vib, vib_rate, chiff, glide, scoop, breath_band=(1.0, 4.0), am=.12, vib_delay=.2):
    f, A, l = curves(ph, rng, glide=glide, a=a, r=r, dip=dip, dipw=.016, vib=vib, vib_rate=vib_rate, vib_delay=vib_delay, scoop=scoop, scoop_t=.03)
    n = len(f)
    x = osc(harm, f, cut=np.minimum(f * (2.5 + 7 * A), 14000), res=.7, poles=2) * A * (1 + am * l)
    fm = float(np.median(f))
    nz = noise(n, rng, min(fm * breath_band[0], 6000), min(fm * breath_band[1], 12000)) * A * breath * (1 + .3 * l)
    if chiff:
        for t0, d, m, v in ph:
            i, k = ns(t0) if t0 > 0 else 0, ns(.05)
            k = min(k, n - i)
            if k > 0:
                w = np.exp(-tt(k) / .013) * np.clip(tt(k) / .002, 0, 1) * v * chiff
                nz[i:i + k] += w * (noise(k, rng, 1800, 7000) * .6 + .5 * np.sin(TWO_PI * hz(m) * 2.98 * tt(k)))
    return x + nz


@phrase_inst
def flute(ph, rng, vib=16, breath=.05, a=.05, r=.09, dip=.3, glide=.03):
    return _pipe(ph, rng, (1, .42, .20, .07, .03, .015), breath, a, r, dip, vib, 5.2, .10, glide, .3)


@phrase_inst
def sopilka(ph, rng, vib=9, breath=.07, a=.014, r=.045, dip=.5, glide=.014, chiff=.22):
    """Ukrainian duct flute: chiffy, bright, agile. Loves grace notes and trills."""
    return _pipe(ph, rng, (1, .30, .42, .12, .14, .05, .04, .02), breath, a, r, dip, vib, 5.8, chiff, glide, .5, (1.5, 5), .10, .16)


@phrase_inst
def pan_flute(ph, rng, vib=10, breath=.16, a=.03, r=.09, dip=.4, glide=.03):
    return _pipe(ph, rng, (1, .10, .28, .03, .06), breath, a, r, dip, vib, 5.0, .3, glide, .4)


@phrase_inst
def whistle(ph, rng, vib=26, breath=.03, a=.04, r=.10, dip=.18, glide=.07, scoop=.6):
    """Human whistle (lonesome, western): almost pure, wide vibrato, slides."""
    return _pipe(ph, rng, (1, .035, .02), breath, a, r, dip, vib, 5.7, .0, glide, scoop, (.8, 1.6), .15, .22)


@phrase_inst
def theremin(ph, rng, vib=42, glide=.13, a=.08, r=.16, rate=6.0):
    f, A, l = curves(ph, rng, glide=glide, a=a, r=r, dip=.08, vib=vib, vib_rate=rate, vib_delay=.08, vib_in=.3, scoop=.8, scoop_t=.09)
    return osc((1, .30, .12, .06, .02), f, cut=np.minimum(f * 6, 9000)) * A * (1 + .10 * l)


@phrase_inst
def kazoo(ph, rng, vib=20, a=.02, r=.05, dip=.45, buzz=1.0, glide=.05, scoop=1.2):
    f, A, l = curves(ph, rng, glide=glide, a=a, r=r, dip=dip, dipw=.02, vib=vib, vib_rate=6.2, vib_delay=.15, scoop=scoop, scoop_t=.04, drift_c=9)
    n = len(f)
    x = osc('pulse11', f, cut=6500, res=.8, poles=2)
    x = shape_sat(x * (.7 + 1.6 * A) + .12 * buzz * noise(n, rng, 900, 5000) * (.5 + .5 * np.sign(x)), 2.2, .3) * A
    return body(x, ((820, 7, 2), (1700, 13, 1.6), (3000, 13, 1.6)), hpf=420, lpf=5600)


@phrase_inst
def accordion(ph, rng, musette=13, a=.018, r=.05, dip=.4, cut=5200, bass=False, swell=.15):
    """Three reeds, the outer two detuned by `musette` cents (0 = dry). bass=True adds an octave below."""
    f, A, _ = curves(ph, rng, glide=.004, a=a, r=r, dip=dip, dipw=.012, vib=0, drift_c=1.5, sag=-swell, accent=.18)
    n = len(f)
    out = 0
    for c, g, p in ((-musette, .8, -.5), (0, 1, 0), (musette * 1.12, .8, .5)):
        out = out + pan2(osc('reed', f * 2 ** (c / 1200), cut=cut * (.5 + .5 * np.clip(A, 0, 1)), poles=2, phase=rng.uniform()) * g, p)
    if bass:
        out = out + pan2(osc('reed', f * .5, cut=cut * .6, poles=2), 0) * .8
    x = (out * .4 + noise(n, rng, 1500, 5000)[:, None] * .012) * A[:, None]
    return body(x, ((480, 3, 1.5), (1250, 4, 1.8), (2600, 4, 1.6)), hpf=140, lpf=6500)


def _brass(ph, rng, voices, spread, a, r, lo, hi, vib, peaks, lpf, dip, width, glide, scoop, growl=0):
    out, det = 0, _spread(rng, voices, spread)
    for v in range(voices):
        p = [(t0, d, m + det[v] / 100, vv) for t0, d, m, vv in ph]
        f, A, l = curves(p, rng, glide=glide, a=a * rng.uniform(.8, 1.25), r=r, dip=dip, vib=vib, vib_rate=5.3, vib_delay=.28, scoop=scoop,
                         scoop_t=.022, drift_c=4, accent=.22)
        e = A * (1 + (growl * np.sin(TWO_PI * 27 * tt(len(A))) if growl else 0))
        y = osc('saw', f, cut=np.clip(f * (lo + hi * np.clip(e, 0, 1.3) ** 1.6), 80, 12000), res=.95, poles=4, phase=rng.uniform()) * A
        out = out + (pan2(y, width * (2 * v / (voices - 1) - 1)) if voices > 1 else y)
    return body(out / voices ** .5, peaks, hpf=60, lpf=lpf)


@phrase_inst
def brass(ph, rng, voices=5, a=.022, r=.09, vib=8, hard=1.0, dip=.35, width=.7, glide=.02, scoop=.7):
    """Trumpet/trombone section. Short high-velocity notes give stabs, long ones swell with velocity."""
    return _brass(ph, rng, voices, 7, a, r, 1.8, 15 * hard, vib, ((650, 3, 1.5), (1400, 6, 1.3), (2700, 6, 1.5)), 8500, dip, width, glide, scoop)


@phrase_inst
def trumpet(ph, rng, a=.02, r=.07, vib=16, dip=.35, glide=.02, scoop=.5):
    return _brass(ph, rng, 1, 0, a, r, 1.9, 15, vib, ((1250, 6, 1.4), (2700, 6, 1.6)), 8500, dip, 0, glide, scoop)


@phrase_inst
def muted_trumpet(ph, rng, a=.025, r=.08, vib=18, dip=.3, glide=.05, scoop=.9, growl=0.0):
    """Harmon-mute horn for smoky late-night lines."""
    return _brass(ph, rng, 1, 0, a, r, 3.5, 9, vib, ((500, -9, 1), (1650, 11, 2.6), (3300, 6, 2.5)), 6000, dip, 0, glide, scoop, growl)


@phrase_inst
def low_brass(ph, rng, voices=4, a=.035, r=.12, hard=1.0, dip=.3, growl=0.0):
    """Trombones + horns in unison: cinematic, dragon-sized."""
    return _brass(ph, rng, voices, 8, a, r, 2.0, 18 * hard, 4, ((180, 2, 1.5), (480, 5, 1.4), (1200, 7, 1.3)), 6000, dip, .8, .03, .6, growl)


@phrase_inst
def tuba(ph, rng, a=.022, r=.07, dip=.4):
    """Round but with enough 200-800 Hz to be heard on a phone."""
    x = _brass(ph, rng, 1, 0, a, r, 2.6, 7, 0, ((120, 3, 2), (330, 6, 1.4), (700, 5, 1.6)), 2600, dip, 0, .02, .9)
    return shape_sat(x, 1.4, .1)


_VOWEL = {'a': ((730, 13, 5), (1090, 11, 6), (2440, 10, 7), (3400, 8, 6)), 'o': ((450, 13, 5), (800, 10, 6), (2500, 7, 7), (3300, 6, 6)),
          'u': ((330, 13, 4), (700, 6, 5), (2300, 4, 7), (3200, 3, 6)), 'e': ((480, 12, 5), (1750, 10, 7), (2500, 10, 7), (3400, 8, 6)),
          'i': ((300, 11, 4), (2200, 11, 8), (2950, 11, 8), (3500, 8, 6))}


@phrase_inst
def choir(ph, rng, vowel='a', voices=7, a=.12, r=.35, vib=22, width=.95, breath=.05, dip=.15, glide=.07, male=False):
    """'ah' 'oh' 'oo' choir, stereo. Vowels a o u e i. male=True lowers the formants."""
    out, det = 0, _spread(rng, voices, 11)
    for v in range(voices):
        p = [(t0, d, m + det[v] / 100, vv) for t0, d, m, vv in ph]
        f, A, l = curves(p, rng, glide=glide, a=a * rng.uniform(.7, 1.4), r=r, dip=dip, vib=vib * rng.uniform(.6, 1.2), vib_rate=rng.uniform(4.9, 6.2),
                         vib_delay=.12, scoop=.3, scoop_t=.05, drift_c=8)
        y = osc('glottal', f, cut=np.minimum(5000 + 5000 * A, 9000), poles=2, phase=rng.uniform()) * A
        out = out + pan2(y, width * (2 * v / (voices - 1) - 1))
    n = len(out)
    out = out / voices ** .5 + np.stack([noise(n, rng, 800, 6000), noise(n, rng, 800, 6000)], 1) * A[:, None] * breath
    k = .86 if male else 1.0
    return body(out, tuple((f_ * k, g_, q_) for f_, g_, q_ in _VOWEL[vowel]), hpf=120, lpf=6000, tilt=-1.0)


@phrase_inst
def vox_lead(ph, rng, vowel='a', vib=20, a=.03, r=.08, glide=.06, scoop=.6):
    """One bright synthetic voice (vocaloid-ish 'ah')."""
    f, A, l = curves(ph, rng, glide=glide, a=a, r=r, dip=.25, vib=vib, vib_rate=5.8, vib_delay=.18, scoop=scoop, drift_c=6)
    x = osc('glottal', f, cut=8000, poles=2) * A * (1 + .1 * l) + noise(len(f), rng, 1500, 7000) * A * .05
    return body(x, tuple((f_ * 1.12, g_, q_) for f_, g_, q_ in _VOWEL[vowel]), hpf=200, lpf=7500, tilt=1.0)


@inst
def timpani(f, dur, vel, rng, t60=1.5):
    n = ns(t60 * 1.1)
    R = np.array([.6, 1, 1.5, 1.98, 2.44, 2.9, 3.4])
    A = np.array([.10, 1, .75, .45, .30, .22, .12]) * np.r_[1, 1, np.full(5, .4 + .8 * vel)]
    T = t60 * np.array([.12, 1, .75, .55, .4, .3, .2])
    x = modal(f * R, A, T, n, rng.uniform(0, .8, 7)) * np.clip(tt(n) / .002, 0, 1)
    m = ns(.05)
    x[:m] += noise(m, rng, 200, 1800) * np.exp(-tt(m) / .010) * .5 * vel
    return shape_sat(x * (.25 + .75 * vel), 1.5, .1) * gate(n, n / SR - .1, .1)


# ---------------------------------------------------------------- 4 drums and fx sounds
# fn(vel, rng, **p) -> (n,) or (n,2). Levels are equalised afterwards, see _VOICE_DB.

SOUNDS = {}


def sound(fn):
    SOUNDS[fn.__name__] = fn
    return fn


def _membrane(f0, n, drop, dt, decay, ratios=(1,), amps=(1,), rng=None):
    t = tt(n)
    fc = f0 * (1 + drop * np.exp(-t / dt))
    ph = np.cumsum(fc) / SR
    x = 0
    for i, (r, a) in enumerate(zip(ratios, amps)):
        x = x + a * np.sin(TWO_PI * ph * r + .3 * i) * np.exp(-t / (decay / (1 + .55 * i)))
    return x


def _cym(rng, n, count, lo, hi, t60, tilt=0.0, hpf=None):
    f = np.exp(rng.uniform(np.log(lo), np.log(hi), count))
    a = rng.uniform(.3, 1, count) * (f / lo) ** tilt
    d = t60 * rng.uniform(.5, 1.2, count) * (lo / f) ** .35
    p = rng.uniform(-.6, .6, count)
    x = modal(f, np.stack([a * np.sqrt((1 - p) / 2), a * np.sqrt((1 + p) / 2)], 1), d, n, rng.uniform(0, 6.28, count)) / count ** .5
    return hp(x, hpf, 2) if hpf else x


@sound
def kick(vel, rng, f0=54, drop=3.0, decay=.13, click=.35, sat=2.2, length=.4):
    """Acoustic-ish kick; the saturation puts harmonics where a phone can play them."""
    n = ns(length)
    t = tt(n)
    x = _membrane(f0, n, drop, .011, decay) + .55 * _membrane(f0 * 3.7, n, .9, .018, .040, (1, 1.9), (1, .5))
    m = ns(.02)
    x[:m] += noise(m, rng, 1200, 5000) * np.exp(-tt(m) / .0045) * click * 1.7 * (.3 + vel)
    return shape_sat(x * (.5 + .5 * vel), sat, .15) * gate(n, length - .05, .05)


@sound
def kick_house(vel, rng, f0=50, decay=.17, click=.3, sat=2.8):
    return kick(vel, rng, f0, 4.2, decay, click, sat, .42)


@sound
def kick_808(vel, rng, f0=44, decay=.42, sat=2.6):
    return kick(vel, rng, f0, 2.4, decay, .22, sat, 1.1)


@sound
def snare(vel, rng, f=188, decay=.13, wires=1.0, crack=1.0, length=.35, tone=1.0):
    n = ns(length)
    t = tt(n)
    x = _membrane(f, n, .35, .012, .055, (1, 1.62, 2.4), (1, .6, .3)) * .8 * tone
    x += noise(n, rng, 1600, 8500) * np.exp(-t / decay * 1.6) * .55 * wires * (.4 + .6 * vel)
    x += noise(n, rng, 2500, 5500) * np.exp(-t / .012) * .8 * crack * vel
    x += noise(n, rng, 350, 1500) * np.exp(-t / .05) * .35
    return shape_sat(x * (.35 + .65 * vel), 1.6) * gate(n, length - .04, .04)


@sound
def snare_80s(vel, rng, f=165, length=.42):
    """Big gated-reverb backbeat."""
    n = ns(length)
    t = tt(n)
    x = snare(vel, rng, f, .22, 1.2, 1.0, length, 1.2)
    room = np.stack([noise(n, rng, 500, 6500), noise(n, rng, 500, 6500)], 1)
    g = np.clip(t / .004, 0, 1) * np.where(t < .20, .85 - 1.5 * t, .55 * np.exp(-(t - .20) / .022))
    return pan2(x, 0) * .8 + room * g[:, None] * .42 * vel


@sound
def snare_trap(vel, rng):
    return snare(vel, rng, 235, .09, 1.3, 1.3, .24, .8)


@sound
def rim(vel, rng):
    n = ns(.09)
    x = modal([1730, 1050, 480], [1, .7, .5], [.045, .05, .06], n)
    return shape_sat((x + noise(n, rng, 1500, 6000) * np.exp(-tt(n) / .003) * .5) * vel, 1.5)


@sound
def hat(vel, rng, decay=.045, lo=5200, bright=1.0):
    """Closed hat. Velocity opens it a little, so vary velocities."""
    d = decay * (.6 + .8 * vel)
    n = ns(d * 5 + .02)
    x = _cym(rng, n, 46, lo, 12500, d * 6, -.3) * .9
    e = np.exp(-tt(n) / d)
    nz = np.stack([noise(n, rng, 6000, 13000), noise(n, rng, 6000, 13000)], 1)
    x = (x + nz * .5) * e[:, None] * np.clip(tt(n) / .0006, 0, 1)[:, None]
    return lp(x, 11500 * bright, 1) * (.2 + .8 * vel)


@sound
def hat_open(vel, rng, decay=.18):
    return hat(vel, rng, decay, 4800)


@sound
def ride(vel, rng, bell=.25):
    n = ns(1.3)
    x = _cym(rng, n, 70, 2600, 10500, 1.6, -.2)
    x *= (.35 * np.exp(-tt(n) / .5) + .65 * np.exp(-tt(n) / .06))[:, None]
    p = modal([3150, 4420, 5930], [bell, bell * .7, bell * .5], [.5, .4, .3], n)
    return (x + p[:, None]) * (.2 + .8 * vel)


@sound
def crash(vel, rng, t60=2.2):
    n = ns(t60 * .85)
    x = _cym(rng, n, 160, 700, 12000, t60, .1)
    nz = np.stack([noise(n, rng, 3000, 11000), noise(n, rng, 3000, 11000)], 1)
    x = x + nz * .35 * np.exp(-tt(n) / (t60 * .14))[:, None]
    return lp(x, 10500, 1) * gate(n, n / SR - .3, .3)[:, None] * np.clip(tt(n) / .002, 0, 1)[:, None] * vel


@sound
def splash(vel, rng):
    return crash(vel, rng, .8)


@sound
def tom(vel, rng, f=130, decay=.16):
    n = ns(.5)
    x = _membrane(f, n, .55, .03, decay, (1, 1.52, 2.1), (1, .45, .22))
    m = ns(.02)
    x[:m] += noise(m, rng, 800, 4000) * np.exp(-tt(m) / .004) * .5 * vel
    return shape_sat(x * (.35 + .65 * vel), 1.7, .1) * gate(n, .4, .1)


@sound
def tom_80s(vel, rng, f=120):
    n = ns(.55)
    x = tom(vel, rng, f, .22)
    g = np.where(tt(n) < .26, .5, .5 * np.exp(-(tt(n) - .26) / .03))
    return pan2(fit(x, n), 0) + np.stack([noise(n, rng, 300, 3500), noise(n, rng, 300, 3500)], 1) * g[:, None] * .22 * vel


@sound
def conga(vel, rng, f=240):
    n = ns(.35)
    x = _membrane(f, n, .12, .02, .10, (1, 1.55, 2.3), (1, .35, .2))
    m = ns(.012)
    x[:m] += noise(m, rng, 900, 4500) * np.exp(-tt(m) / .003) * .7 * vel
    return shape_sat(x * (.3 + .7 * vel), 1.4) * gate(n, .28, .06)


@sound
def clap(vel, rng, spread=.011, tail=.11, bright=1.0):
    n = ns(.32)
    t = tt(n)
    e = np.zeros(n)
    for i, d in enumerate((0, spread, spread * 2.1)):
        e += np.where(t >= d, np.exp(-np.maximum(t - d, 0) / .0045), 0) * (.7 + .1 * i)
    d = spread * 2.9
    e += np.where(t >= d, np.exp(-np.maximum(t - d, 0) / (tail * .45)), 0) * .8
    y = np.stack([noise(n, rng, 900 * bright, 3200 * bright, 1), noise(n, rng, 900 * bright, 3200 * bright, 1)], 1)
    m = noise(n, rng, 900 * bright, 3200 * bright, 1)[:, None]
    return shape_sat((m + .5 * y) * e[:, None] * vel, 1.8) * gate(n, .27, .04)[:, None]


@sound
def claps_crowd(vel, rng, people=9):
    """A handful of people clapping, wide."""
    n = ns(.3)
    out = np.zeros((n, 2))
    for _ in range(people):
        f = rng.uniform(850, 2100)
        y = noise(n, rng, f * .7, f * 1.6)
        i = ns(max(0, rng.normal(.012, .008)))
        y = np.exp(-tt(n) / rng.uniform(.010, .03)) * y
        out[i:] += pan2(y, rng.uniform(-.9, .9))[:n - i] * rng.uniform(.5, 1)
    return out * vel / people ** .5 * gate(n, .25, .04)[:, None]


@sound
def snap(vel, rng):
    n = ns(.16)
    x = noise(n, rng, 1700, 3600, 2) * (np.exp(-tt(n) / .004) + .25 * np.exp(-tt(n) / .03))
    return (x + modal([2150], [.5], [.05], n)) * vel


@sound
def stomp(vel, rng):
    n = ns(.35)
    x = _membrane(78, n, .8, .02, .09, (1, 1.7, 2.6), (1, .6, .4)) + noise(n, rng, 120, 900) * np.exp(-tt(n) / .035) * .8
    return shape_sat(x * vel, 1.8, .1) * gate(n, .28, .06)


@sound
def taiko(vel, rng, f=72, decay=.36):
    n = ns(1.2)
    x = _membrane(f, n, .5, .03, decay, (1, 1.59, 2.14, 2.65, 3.5), (1, .7, .5, .35, .2))
    m = ns(.06)
    x[:m] += noise(m, rng, 400, 3000) * np.exp(-tt(m) / .009) * (.3 + 1.1 * vel)
    return shape_sat(x * (.3 + .7 * vel), 2.4, .15) * gate(n, 1.05, .15)


@sound
def taiko_rim(vel, rng):
    n = ns(.12)
    x = modal([640, 1120, 1870, 2900], [1, .8, .6, .3], [.07, .06, .05, .03], n) + noise(n, rng, 1500, 6000) * np.exp(-tt(n) / .003)
    return shape_sat(x * vel, 1.6)


def _jingles(vel, rng, n, count, lo, hi, spread, t60):
    out = np.zeros((n, 2))
    for _ in range(count):
        i = ns(abs(rng.normal(0, spread)))
        if i >= n - 200:
            continue
        f = rng.uniform(lo, hi) * np.array([1, 1.34, 1.72, 2.1])
        y = modal(f, rng.uniform(.4, 1, 4), t60 * rng.uniform(.5, 1.2), n - i, rng.uniform(0, 6, 4))
        out[i:] += pan2(y * rng.uniform(.4, 1), rng.uniform(-.6, .6))
    return lp(out / count ** .5, 11000, 1) * vel * np.clip(tt(n) / .0008, 0, 1)[:, None]


@sound
def tambourine(vel, rng, t60=.13):
    n = ns(.28)
    return (_jingles(vel, rng, n, 12, 4200, 6800, .009, t60) + pan2(noise(n, rng, 1500, 5000) * np.exp(-tt(n) / .006) * .3 * vel, 0)) * gate(n, .22, .05)[:, None]


@sound
def bubon(vel, rng, f=150, jingle=.8):
    """Ukrainian frame drum: skin thump plus loose jingles."""
    n = ns(.42)
    f = f * (.97 + .07 * vel) * 2 ** (rng.normal(0, .25) / 12)
    x = _membrane(f, n, .45, .02, .055, (1, 1.59, 2.3, 2.9), (1, .8, .55, .35))
    x += noise(n, rng, 700, 3500) * np.exp(-tt(n) / .008) * .9 * vel
    return pan2(shape_sat(x * (.3 + .7 * vel), 1.7), 0) + fit(_jingles(vel, rng, n, 10, 3800, 6200, .014, .14), n) * jingle * 1.3


@sound
def shaker(vel, rng, length=.07):
    n = ns(length * 2)
    t = tt(n)
    e = np.clip(t / (length * .45), 0, 1) ** 1.5 * np.exp(-np.maximum(t - length * .45, 0) / (length * .28))
    return noise(n, rng, 4200, 10000, 1) * e * (.2 + .8 * vel)


@sound
def sleigh(vel, rng):
    n = ns(.36)
    return _jingles(vel, rng, n, 16, 2500, 5200, .022, .24) * gate(n, .28, .07)[:, None]


@sound
def cowbell(vel, rng, f=562):
    n = ns(.32)
    x = osc('square', f, n, 4500, .8, 2) + .8 * osc('square', f * 1.506, n, 4500, .8, 2)
    return bp(x, 500, 3800, 1) * (np.exp(-tt(n) / .012) * .6 + .5 * np.exp(-tt(n) / .06)) * vel


@sound
def triangle(vel, rng, open=True):
    n = ns(1.0 if open else .12)
    x = modal([1320, 3110, 4960, 6730, 8900], [.15, 1, .8, .5, .25], np.array([1.2, 1.3, 1, .7, .5]) * (1 if open else .12), n, rng.uniform(0, 6, 5))
    return x * vel * gate(n, n / SR - .08, .08)


@sound
def woodblock(vel, rng, f=880):
    n = ns(.12)
    return modal([f, f * 1.47, f * 2.6], [1, .6, .25], [.07, .05, .03], n) * vel * np.clip(tt(n) / .0008, 0, 1)


@sound
def brush_hit(vel, rng):
    n = ns(.28)
    x = noise(n, rng, 1200, 7000) * (np.exp(-tt(n) / .05) + .3 * np.exp(-tt(n) / .12)) * np.clip(tt(n) / .005, 0, 1)
    return (x + _membrane(180, n, .1, .02, .05) * .5) * vel


@sound
def brush_swirl(vel, rng, length=.6):
    n = ns(length + .1)
    t = tt(n)
    e = np.sin(np.clip(t / length, 0, 1) * np.pi) ** 1.3 * (.7 + .3 * np.sin(TWO_PI * t / length))
    p = -.5 * np.cos(np.pi * np.clip(t / length, 0, 1))
    x = noise(n, rng, 1800, 7500) * e * vel
    return np.stack([x * (1 - p) * .7, x * (1 + p) * .7], 1)


# -- one-shot effects --

@sound
def riser(vel, rng, length=1.5, lo=400, hi=9000):
    """Noise + tone rise that ends at its own end: place with .hit(..., end=True)."""
    n = ns(length)
    u = tt(n) / length
    x = np.zeros(n)
    nz = rng.standard_normal(n)
    bands = np.geomspace(lo, hi, 9)
    for i, f in enumerate(bands):
        w = np.exp(-((u * 8 - i) / 1.1) ** 2)
        x += bp(nz, f * .75, f * 1.35) * w
    s = osc('saw', 110 * 2 ** (u * 3), cut=300 * 2 ** (u * 4.5)) * .3
    return (x + s) * u ** 1.6 * vel * gate(n, length - .012, .01)


@sound
def whoosh(vel, rng, length=.5, f=1800):
    n = ns(length)
    u = tt(n) / length
    e = np.sin(np.pi * u ** .8) ** 2
    a, b, c = (bp(rng.standard_normal(n), f * k * .7, f * k * 1.4) for k in (.5, 1, 2))
    x = (a * (1 - u) + b * np.sin(np.pi * u) + c * u) * e * vel
    p = 2 * u - 1
    return np.stack([x * np.sqrt((1 - p) / 2), x * np.sqrt((1 + p) / 2)], 1) * 1.4


@sound
def reverse_cymbal(vel, rng, length=1.2):
    x = crash(vel, rng, 2.4)[:ns(length)]
    n = len(x)
    return (x * np.linspace(1, 1, n)[:, None])[::-1] * np.linspace(0, 1, n)[:, None] ** 1.5 * gate(n, n / SR - .015, .01)[:, None]


@sound
def impact(vel, rng):
    n = ns(1.4)
    x = _membrane(46, n, 1.6, .05, .4, (1, 1.5, 2.3, 3.3), (1, .6, .4, .3))
    x += noise(n, rng, 150, 2500) * np.exp(-tt(n) / .06)
    return shape_sat(x * vel, 2.4, .15) * gate(n, 1.2, .2)


@sound
def wings(vel, rng, flaps=7, rate=17, f=900):
    """Leathery bat flutter: soft flaps that slow down and move across the stereo field."""
    times = np.cumsum(np.r_[0, (1 / rate) * np.linspace(1, 1.35, flaps - 1)])
    n = ns(times[-1] + .12)
    out = np.zeros((n, 2))
    for i, t0 in enumerate(times):
        m = ns(.085)
        t = tt(m)
        y = noise(m, rng, f * .45, f * (2.4 if i % 2 else 1.5)) * np.sin(np.clip(t / .06, 0, 1) * np.pi) ** 1.5 * (1 if i % 2 else .7)
        y += _membrane(150, m, .4, .02, .018) * .5
        k = ns(t0)
        out[k:k + m] += pan2(y, -.7 + 1.4 * i / max(1, flaps - 1))[:n - k]
    return out * vel


@sound
def creak(vel, rng, length=.55, f0=85, f1=240):
    """Rusty hinge / coffin lid: a stick-slip pulse train through wooden resonances."""
    n = ns(length)
    u = tt(n) / length
    rate = f0 * (f1 / f0) ** (np.sin(np.pi * u * .9) ** 1.2) * (1 + .10 * drift(n, rng, 26))
    ph = np.cumsum(rate) / SR
    p = np.diff(np.floor(ph), prepend=0) * rng.uniform(.5, 1, n)
    x = body(p, ((620, 22, 9), (1130, 24, 11), (1890, 22, 12), (2750, 18, 10)), hpf=300, lpf=5000)
    return x * np.sin(np.pi * u ** .7) ** .6 * vel * gate(n, length - .03, .03)


@sound
def thunder(vel, rng, length=2.2):
    n = ns(length)
    t = tt(n)
    x = noise(n, rng, 60, 700, 1) * (np.exp(-t / .5) + .6 * np.exp(-((t - .35) / .18) ** 2)) * (1 + .6 * drift(n, rng, 14))
    x += noise(n, rng, 800, 4000) * np.exp(-t / .05) * .6
    return shape_sat(x * vel, 1.8) * gate(n, length - .4, .4)


@sound
def laser(vel, rng, f0=2600, f1=180, length=.28, shape='saw'):
    n = ns(length + .05)
    f = f1 + (f0 - f1) * np.exp(-tt(n) / (length * .3))
    return osc(shape, f, cut=6000) * gate(n, length, .05) * vel * np.clip(tt(n) / .002, 0, 1)


@sound
def sparkle(vel, rng, pitches=('D6', 'F6', 'A6', 'D7', 'F7', 'A7'), gap=.045, kind='glockenspiel'):
    """Quick bell run upwards; pass pitches from the song's key."""
    n = ns(gap * len(pitches) + 1.4)
    out = np.zeros((n, 2))
    for i, p in enumerate(pitches):
        y = bar(kind, hz(p), .5, .5 + .4 * i / len(pitches), rng)
        k = ns(i * gap * rng.uniform(.9, 1.1))
        y = y[:n - k]
        out[k:k + len(y)] += pan2(y, .7 * math.sin(i * 1.9))
    return out * vel * gate(n, n / SR - .3, .3)[:, None]


@sound
def bubbles(vel, rng, count=7, length=.6, lo=350, hi=1400):
    n = ns(length + .15)
    out = np.zeros((n, 2))
    for i in range(count):
        m = ns(rng.uniform(.04, .10))
        f = rng.uniform(lo, hi) * (1 + 1.1 * (tt(m) / (m / SR)) ** 1.6)
        y = sine(f) * np.sin(np.linspace(0, np.pi, m)) ** 1.2 * rng.uniform(.4, 1)
        k = ns(length * (i + rng.uniform(0, .8)) / count)
        out[k:k + m] += pan2(y, rng.uniform(-.7, .7))[:n - k]
    return out * vel


@sound
def fire_breath(vel, rng, length=.9):
    n = ns(length)
    u = tt(n) / length
    x = noise(n, rng, 180, 1400) * (1 + .5 * drift(n, rng, 32)) + noise(n, rng, 1500, 6000) * .5 * (1 + .8 * drift(n, rng, 50))
    return shape_sat(x * np.clip(u / .12, 0, 1) * (1 - u) ** .8 * vel, 1.6)


@sound
def squeak(vel, rng, f=900, length=.16):
    """Rubber toy squeak: in and out."""
    n = ns(length * 2)
    t = tt(n)
    f1 = f * (1 + .55 * np.sin(np.clip(t / length, 0, 1) * np.pi)) * (1 + .02 * drift(n, rng, 60))
    f1 = np.where(t > length * 1.05, f * 1.25 * (1 - .25 * (t - length) / length), f1)
    e = np.sin(np.clip(t / length, 0, 1) * np.pi) ** .5 + .6 * np.sin(np.clip((t - length * 1.15) / (length * .7), 0, 1) * np.pi) ** .6
    return body(osc('reed', f1, cut=6000) * e, ((1500, 8, 2), (3000, 6, 3)), hpf=400) * vel


@sound
def vinyl_scratch(vel, rng, length=.3):
    n = ns(length)
    u = tt(n) / length
    f = 500 * (1 + 2.2 * np.abs(np.sin(TWO_PI * 1.5 * u)))
    return body(osc('saw', f, cut=5000) * .5 + noise(n, rng, 600, 5000), ((1100, 9, 2), (2400, 6, 2))) * np.abs(np.sin(TWO_PI * 1.5 * u)) ** .5 * vel * gate(n, length - .03, .03)


# Loudness of each drum voice relative to the kick after equalising (dB). Others default to -6.
_VOICE_DB = dict(kick=0, kick_house=0, kick_808=0, snare=-1, snare_80s=-1, snare_trap=-1.5, rim=-6, hat=-12, hat_open=-11, ride=-12,
                 crash=-7, splash=-9, tom=-2, tom_80s=-1.5, conga=-5, clap=-4, claps_crowd=-4, snap=-6, stomp=-1, taiko=0, taiko_rim=-6,
                 tambourine=-11, bubon=-1, shaker=-13, sleigh=-9, cowbell=-8, triangle=-13, woodblock=-9, brush_hit=-7, brush_swirl=-12,
                 riser=-6, whoosh=-7, reverse_cymbal=-8, impact=0, wings=-5, creak=-7, thunder=-2, laser=-8, sparkle=-6)
# Short names for pattern strings
VOICES = dict(k='kick', s='snare', h='hat', o='hat_open', r='ride', c='crash', x='clap', t='tom', m='tambourine', b='bubon', w='woodblock')

# ---------------------------------------------------------------- 5 effects
# An effect is Fx(fn(x, t0, song), pre): for loops it is run with `pre` seconds of the loop's own end in
# front, which is then cut off, so filters, echoes and compressors are already "warm" at the loop start.


class Fx:
    def __init__(self, fn, pre=.5):
        self.fn, self.pre = fn, pre

    def __call__(self, x, song):
        if not song.loop:
            return self.fn(x, 0, song)
        P = min(ns(self.pre), len(x))
        return self.fn(np.concatenate([x[-P:], x]), -P, song)[P:]


def lfo(rate, n, t0, song, phase=0.0):
    """Sine LFO; in a loop the rate is nudged to a whole number of cycles."""
    if song.loop:
        rate = max(1, round(rate * song.n / SR)) * SR / song.n
    return np.sin(TWO_PI * (rate * (np.arange(n) + t0) / SR + phase))


def eq(*peaks, hpf=None, lpf=None, tilt=0.0):
    """eq((freq, dB, Q), ..., hpf=120, lpf=8000, tilt=dB per octave)"""
    return Fx(lambda x, t0, s: body(x, peaks, hpf, lpf, tilt), .1)


def drive(amount=2.0, mix=1.0, asym=.1):
    """Soft saturation that keeps the level: adds harmonics so small speakers hear the part."""
    def fn(x, t0, s):
        r = np.sqrt(np.mean(x ** 2)) * 4 + 1e-9
        y = signal.resample_poly(shape_sat(signal.resample_poly(x / r, 2, 1, axis=0), amount, asym), 1, 2, axis=0)[:len(x)]
        return x * (1 - mix) + hp(y, 25, 1) * r * mix
    return Fx(fn, .1)


def amp(gain=14, tone=0.0, mids=0.0):
    """Guitar amp: tight low cut, two tube-ish stages, speaker cabinet. For dist_guitar."""
    def fn(x, t0, s):
        r = np.percentile(np.abs(x), 99) + 1e-9
        y = signal.resample_poly(hp(x / r, 130, 1), 2, 1, axis=0)
        y = np.tanh(y * gain * .5 + .15)
        y = signal.lfilter([.985, -.985], [1, -.97], y, axis=0)
        y = signal.resample_poly(np.tanh(y * 1.8 - .1), 1, 2, axis=0)[:len(x)]
        return body(y, ((115, 5, 2), (420, -4, 1.2), (900, mids, 1), (2500, 6, 1.4), (3800, 3, 2)), hpf=75, lpf=4700, tilt=tone, order=3)
    return Fx(fn, .2)


def chorus(rate=.7, depth=.0022, base=.011, mix=.5):
    def fn(x, t0, s):
        n = len(x)
        out = np.empty_like(x)
        for c, ph in ((0, 0.0), (1, .25)):
            d = (base + depth * lfo(rate, n, t0, s, ph)) * SR
            p = np.arange(n) - d
            i = np.floor(p).astype(np.int64)
            f = p - i
            y = x[:, c]
            out[:, c] = x[:, c] * (1 - mix * .5) + mix * (y[np.maximum(i, 0)] * (1 - f) + y[np.maximum(i + 1, 0)] * f)
        return out
    return Fx(fn, .1)


def tremolo(rate=5.0, depth=.5, stereo=False):
    def fn(x, t0, s):
        l = lfo(rate, len(x), t0, s)
        g = np.stack([1 - depth * (.5 + .5 * l), 1 - depth * (.5 + (-.5 if stereo else .5) * l)], 1)
        return x * g
    return Fx(fn, 0.01)


def wah(rate=None, lo=450, hi=2200, sens=1.0):
    """Auto-wah driven by the playing (rate=None) or an LFO at `rate` Hz: cross-faded band-passes."""
    def fn(x, t0, s):
        if rate:
            e = .5 + .5 * lfo(rate, len(x), t0, s)
        else:
            e = signal.lfilter([1 - np.exp(-1 / (SR * .03))], [1, -np.exp(-1 / (SR * .03))], np.abs(x).max(1))
            e = np.clip(e / (np.percentile(e, 97) + 1e-9) * sens, 0, 1)
        fs = np.geomspace(lo, hi, 7)
        out = x * .25
        for i, f in enumerate(fs):
            w = np.maximum(0, 1 - np.abs(e * 6 - i))
            out = out + bp(x, f * .8, f * 1.25) * w[:, None] * 1.6
        return out
    return Fx(fn, .3)


def _follow(level_db, atk, rel, step, twice):
    """Attack/release smoothing of a control signal at block rate."""
    ca, cr = math.exp(-step / (SR * atk)), math.exp(-step / (SR * rel))
    out = [0.0] * len(level_db)
    y = 0.0
    lv = level_db.tolist()
    for _ in range(2 if twice else 1):
        for i, v in enumerate(lv):
            c = ca if v > y else cr
            y = v + (y - v) * c
            out[i] = y
    return np.array(out)


def compress(x, thr=-18, ratio=2.5, atk=.012, rel=.16, knee=6, loop=True, makeup=0.0):
    st = 64
    n = len(x)
    m = -(-n // st)
    p = np.concatenate([x, np.zeros((m * st - n, x.shape[1]))]).reshape(m, st, -1)
    lev = 10 * np.log10(np.maximum((p ** 2).mean(1).max(1), 1e-10))
    o = lev - thr
    red = np.where(o < -knee / 2, 0, np.where(o > knee / 2, o, (o + knee / 2) ** 2 / (2 * knee))) * (1 - 1 / ratio)
    g = -_follow(red, atk, rel, st, loop) + makeup
    g = np.interp(np.arange(n), np.arange(m) * st + st / 2, g, period=n if loop else None)
    return x * (10 ** (g / 20))[:, None]


def comp(thr=-18, ratio=3, atk=.01, rel=.12, makeup=0.0):
    """Track compressor. thr is relative to the track's own RMS + 12 dB (so about -18..-6)."""
    def fn(x, t0, s):
        r = np.sqrt(np.mean(x ** 2)) * 4 + 1e-9
        return compress(x / r, thr, ratio, atk, rel, loop=False, makeup=makeup) * r
    return Fx(fn, .6)


def widen(ms=11, amount=.5):
    """Haas-style widening for a mono part; keeps the centre."""
    def fn(x, t0, s):
        d = ns(ms / 1000)
        m = hp(x.mean(1), 250, 1)
        y = np.concatenate([np.zeros(d), m[:-d]]) * amount
        return x + np.stack([y, -y], 1)
    return Fx(fn, .1)


SPACES = {  # t60 low/mid/high, predelay, width of the build-up, early reflection level
    'booth': (.18, .22, .16, .002, .004, .9), 'room': (.40, .50, .32, .006, .010, .8), 'studio': (.7, .9, .55, .012, .014, .6),
    'plate': (1.2, 1.7, 1.1, .010, .006, .1), 'spring': (1.0, 1.9, .5, .018, .010, .3), 'hall': (2.0, 2.0, 1.0, .024, .035, .45),
    'cathedral': (4.0, 3.8, 1.5, .034, .060, .35), 'space': (3.0, 4.5, 3.0, .045, .120, .1),
}


@functools.lru_cache(maxsize=16)
def reverb_ir(space, seed=3):
    lo, mid, hi, pre, build, early = SPACES[space]
    rng = np.random.default_rng(seed)
    n = ns(max(lo, mid, hi) * .95)
    t = tt(n)
    out = np.zeros((n, 2))
    common = rng.standard_normal(n)
    for c in range(2):
        w = rng.standard_normal(n) * .88 + common * .47
        for f0, f1, T in ((90, 380, lo), (380, 1500, mid), (1500, 4200, (mid * hi) ** .5), (4200, 9500, hi)):
            out[:, c] += bp(w, f0, f1) * np.exp(-6.908 * t / T) * (.8 if f0 > 4000 else 1)
    out *= (1 - np.exp(-t / max(build, .001)))[:, None]
    if space == 'spring':
        for k in range(1, 9):
            i = ns(.043 * k)
            for c in range(2):
                m = ns(.03)
                out[i:i + m, c] += sine(3200 * np.exp(-tt(m) / .012) + 300) * .5 * .72 ** k * np.sin(np.linspace(0, np.pi, m)) * (-1) ** k * 4
    e = np.sqrt((out ** 2).sum() / 2)
    out /= e
    er = np.zeros((n, 2))
    for k in range(14):
        d = ns(.004 + rng.uniform(.3, 1) * .045 * (1 + pre * 20) * (k + 1) / 14)
        if d < n:
            er[d, k % 2] += rng.choice([-1, 1]) * .75 ** (k / 2)
            er[d, 1 - k % 2] += .35 * rng.choice([-1, 1]) * .75 ** (k / 2)
    er = body(er, (), 150, 5500)
    out += er / np.sqrt((er ** 2).sum() / 2) * early
    out = np.concatenate([np.zeros((ns(pre), 2)), out])
    return out / np.sqrt((out ** 2).sum() / 2)


def convolve(x, ir, loop):
    y = signal.oaconvolve(x, ir, axes=0)
    n = len(x)
    if not loop:
        return y[:n]
    out = y[:n].copy()
    tail = y[n:]
    while len(tail):
        k = min(n, len(tail))
        out[:k] += tail[:k]
        tail = tail[k:]
    return out


def shift(x, d, loop):
    if loop:
        return np.roll(x, d, axis=0)
    y = np.zeros_like(x)
    if d < len(x):
        y[d:] = x[:len(x) - d]
    return y


def master_limit(x, ceiling_db=-2.3, loop=True):
    """Look-ahead limiter on the 4x oversampled peak."""
    c = db(ceiling_db)
    pad = 512
    xp = np.concatenate([x[-pad:], x, x[:pad]]) if loop else np.concatenate([np.zeros((pad, 2)), x, np.zeros((pad, 2))])
    up = np.abs(signal.resample_poly(xp, 4, 1, axis=0)).max(1).reshape(-1, 4).max(1)[pad:-pad]
    up = np.maximum(up, np.abs(x).max(1))
    req = np.minimum(1, c / np.maximum(up, 1e-9))
    if req.min() >= 1:
        return x, 0.0
    st, n = 32, len(x)
    m = -(-n // st)
    rb = np.concatenate([req, np.ones(m * st - n)]).reshape(m, st).min(1)
    k = math.exp(-st / (SR * .09))
    g, y = [1.0] * m, 1.0
    rl = rb.tolist()
    for _ in range(2 if loop else 1):
        for i, v in enumerate(rl):
            y = min(v, 1 - (1 - y) * k)
            g[i] = y
    gs = np.minimum(np.repeat(np.array(g), st)[:n], req)
    W = 97
    mode = 'wrap' if loop else 'nearest'
    gm = minimum_filter1d(gs, 2 * W + 1, mode=mode)
    h = np.hanning(2 * W + 1)
    h /= h.sum()
    ge = np.concatenate([gm[-W:], gm, gm[:W]]) if loop else np.concatenate([np.full(W, gm[0]), gm, np.full(W, gm[-1])])
    gg = signal.oaconvolve(ge, h, mode='valid')
    return x * gg[:, None], float(todb(gg.min()))


# loudness (ITU-R BS.1770)

_K = np.array([[1.53512485958697, -2.69169618940638, 1.19839281085285, 1, -1.69065929318241, .73248077421585],
               [1.0, -2.0, 1.0, 1, -1.99004745483398, .99007225036621]])


def _blocks(x, win=.4, hop=.1, loop=False):
    if x.ndim == 1:
        x = np.stack([x, x], 1) * .7071
    w, h = ns(win), ns(hop)
    if loop:
        x = np.concatenate([x[-w:], x])
    y = signal.sosfilt(_K, x, axis=0)
    c = np.concatenate([[0], np.cumsum((y ** 2).sum(1))])
    if len(x) < w:
        return np.array([c[-1] / w])
    i = np.arange(0, len(x) - w + 1, h)
    return (c[i + w] - c[i]) / w


def lufs(x, loop=False):
    """Integrated, gated loudness."""
    e = np.maximum(_blocks(x, loop=loop), 1e-12)
    l = -.691 + 10 * np.log10(e)
    if not (l > -70).any():
        return -99.0
    g = -.691 + 10 * np.log10(e[l > -70].mean()) - 10
    k = (l > -70) & (l > g)
    return float(-.691 + 10 * np.log10(e[k].mean()))


def lufs_max(x, win=.4):
    return float(-.691 + 10 * np.log10(max(1e-12, _blocks(x, win, .02).max())))


def true_peak(x):
    return float(todb(np.abs(signal.resample_poly(x, 4, 1, axis=0)).max()))


# ---------------------------------------------------------------- 6 Song, Track, Drums

_EARLY = dict(violin=.022, cello=.028, strings=.045, choir=.06, pad=.05, flute=.018, pan_flute=.014, brass=.012, low_brass=.018, tuba=.010,
              accordion=.008, pipe_organ=.014, whistle=.018, theremin=.03, kazoo=.010, muted_trumpet=.012, trumpet=.010, fiddle=.010,
              sopilka=.005, vox_lead=.014, lead_synth=.002)

_TOK = re.compile(r'(?P<slur>~)?(?:\((?P<grace>[^)]*)\))?(?P<p>[^/!,*_%^]+)(?:/(?P<d>[\d./]+))?(?P<art>[!,*_%^]*)$')


class Track:
    def __init__(self, song, name, inst, level=-6, pan=0.0, rev=.15, dly=0.0, fx=(), human=(5, .05), role=None, duck=0.0,
                 space='main', double=False, early=None, swing=True, **params):
        self.song, self.name, self.inst = song, name, inst
        self.level, self.pan, self.rev, self.dly, self.fx = level, pan, rev, dly, list(fx)
        self.human, self.role, self.duck, self.space, self.double = human, role, duck, space, double
        self.early = _EARLY.get(inst, 0) if early is None else early
        self.swing, self.params, self.ev, self.autom = swing, params, [], None

    # -- writing --
    def note(self, bar, beat, pitch, dur, vel=.75, slur=False, **kw):
        """pitch: name, midi number or list. dur in beats."""
        ps = [note(p) for p in (pitch if isinstance(pitch, (list, tuple, np.ndarray)) else [pitch])]
        self.ev.append(dict(t=bar * self.song.beats + beat, d=dur, p=ps, v=float(np.clip(vel, .05, 1.1)), slur=slur, kw=kw))
        return self

    def seq(self, bar, text, vel=.75, tr=0, dyn=None, leg=.92, **kw):
        """Write a line in text notation from `bar`, returns the bar where it ends.
        'D5/1 F5/.5 ~E5 r (C#5)D5/1! D4+F4+A4/2, | ...'  dur in beats, kept until changed. ~ slur from the previous note,
        (x y) grace notes, + chord, r rest; after the duration: ! accent, , soft, * staccato, _ full length, % trill, ^ fall-off.
        | checks the bar line. tr transposes in semitones. dyn=(v0, v1) scales velocity along the line."""
        B = self.song.beats
        pos, d, out = 0.0, 1.0, []
        for tok in re.sub(r'\(([^)]*)\)', lambda m: '(' + m[1].strip().replace(' ', ';') + ')', text.replace('|', ' | ')).split():
            if tok == '|':
                if abs(pos / B - round(pos / B)) > 1e-3:
                    raise ValueError(f'{self.name}: bar line at beat {pos:.3f} of {text!r} (from bar {bar}); bar {int(pos // B)} has the wrong length')
                continue
            m = _TOK.match(tok)
            if not m:
                raise ValueError(f'{self.name}: cannot read {tok!r}')
            if m['d']:
                d = float(Fraction(m['d'])) if '/' in m['d'] else float(m['d'])
            if m['p'] not in ('r', '.'):
                out.append((pos, d, m))
            pos += d
        L = max(pos, 1e-6)
        for q, dd, m in out:
            art = m['art']
            v = vel * (1 if dyn is None else dyn[0] + (dyn[1] - dyn[0]) * q / L)
            v *= 1.22 ** art.count('!') * .74 ** art.count(',')
            ln = dd * (.42 if '*' in art else 1.0 if '_' in art else leg)
            ps = [note(p) + tr for p in m['p'].split('+')]
            t, sl = q, bool(m['slur'])
            if m['grace']:
                g = m['grace'].split(';')
                gl = min(.055 * self.song.bpm / 60, dd * .3)
                for i, gp in enumerate(g):
                    self.note(bar, q - gl * (len(g) - i) * .85 + .0, note(gp) + tr, gl, v * .72, sl or i > 0, _raw=True, **kw)
                sl = True
            k2 = dict(kw)
            if '^' in art:
                k2['_fall'] = 1
            if '%' in art:                  # trill with the upper scale note
                up = step(ps[0], 1, self.song.key) - ps[0]
                w = .062 * self.song.bpm / 60
                c = max(3, int(ln / w)) | 1
                for i in range(c):
                    self.note(bar, t + ln * i / c, ps[0] + (up if i % 2 else 0), ln / c, v * (1 if i == 0 else .82), sl or i > 0, **k2)
            else:
                self.note(bar, t, ps, ln, v, sl, **k2)
        return bar + pos / B

    def strum(self, bar, beat, chord_, dur, vel=.7, spread=.018, up=False, **kw):
        """Chord with the notes spread in time (seconds between strings)."""
        ps = sorted(note(p) for p in chord_)
        if up:
            ps = ps[::-1]
        for i, p in enumerate(ps):
            self.note(bar, beat + i * spread * self.song.bpm / 60, p, dur, vel * (1 - .04 * i), _raw=True, **kw)
        return self

    def auto(self, points):
        """Level automation in dB: [(bar, dB), ...], linear between points."""
        self.autom = points
        return self

    # -- rendering --
    def _time(self, e, rng):
        """Start in seconds, with swing, humanising and attack compensation."""
        s = self.song
        b = e['t'] if (e['kw'].get('_raw') or not self.swing) else s.warp(e['t'])
        return b * 60 / s.bpm + rng.normal(0, self.human[0] / 1000) - self.early

    def _render_events(self, buf, take):
        s = self.song
        rng = np.random.default_rng(_seed(s.id, self.name, take, 'h'))
        fn = INSTRUMENTS[self.inst]
        spb = 60 / s.bpm
        if self.inst in PHRASE:
            groups = []
            for e in sorted(self.ev, key=lambda e: e['t']):
                if e['slur'] and groups and len(groups[-1][-1]['p']) == len(e['p']) and e['t'] - groups[-1][-1]['t'] - groups[-1][-1]['d'] < .5:
                    groups[-1].append(e)
                else:
                    groups.append([e])
            for gi, g in enumerate(groups):
                t0 = self._time(g[0], rng)
                kw = {k: v for k, v in g[0]['kw'].items() if k[0] != '_'}
                hv = 1 + rng.normal(0, self.human[1])
                for vi in range(len(g[0]['p'])):
                    ph = []
                    for i, e in enumerate(g):
                        t = 0.0 if i == 0 else max(ph[-1][0] + .02, (s.warp(e['t']) if self.swing and not e['kw'].get('_raw') else e['t']) * spb - self.early - t0 + rng.normal(0, self.human[0] / 2500))
                        ph.append((t, max(.03, e['d'] * spb), e['p'][vi], float(np.clip(e['v'] * hv, .05, 1.1))))
                    ph = [(t, (ph[i + 1][0] - t) if i + 1 < len(ph) else d, m, v) for i, (t, d, m, v) in enumerate(ph)]
                    if g[-1]['kw'].get('_fall'):
                        t, d, m, v = ph[-1]
                        ph[-1] = (t, d * .55, m, v)
                        ph += [(t + d * .55, d * .2, m - 2, v * .7), (t + d * .75, d * .25, m - 5, v * .35)]
                    r2 = np.random.default_rng(_seed(s.id, self.name, gi, vi, take))
                    self._add(buf, fn(ph, r2, **{**self.params, **kw}), t0)
            return
        cache, count = {}, {}
        for e in self.ev:
            t0 = self._time(e, rng)
            v = round(float(np.clip(e['v'] * (1 + rng.normal(0, self.human[1])), .05, 1.1)) * 25) / 25
            kw = {k: q for k, q in e['kw'].items() if k[0] != '_'}
            for p in e['p']:
                d = round(max(.02, e['d'] * spb), 2)
                k0 = (p, d, v, tuple(sorted(kw.items())))
                count[p] = count.get(p, 0) + 1
                k = (k0, count[p] % 3)
                if k not in cache:
                    cache[k] = fn(hz(p), d, v, np.random.default_rng(_seed(self.name, k, take)), **{**self.params, **kw})
                self._add(buf, cache[k], t0)

    def _add(self, buf, x, t0, gain=1.0, pan=0.0):
        if x.ndim == 1:
            x = pan2(x, pan)
        elif pan:
            x = pan2(x, pan)
        i, n = int(round(t0 * SR)), len(buf)
        if self.song.loop:
            i %= n
            while len(x):
                k = min(len(x), n - i)
                buf[i:i + k] += x[:k] * gain
                x, i = x[k:], 0
        else:
            if i < 0:
                x, i = x[-i:], 0
            k = min(len(x), n - i)
            if k > 0:
                buf[i:i + k] += x[:k] * gain

    def render(self):
        s = self.song
        takes = []
        for take in range(2 if self.double else 1):
            b = np.zeros((s.n, 2))
            self._render_events(b, take)
            for f in self.fx:
                b = f(b, s)
            if self.double:
                b = pan2(b.mean(1), -.85 if take == 0 else .85)
            takes.append(b)
        x = sum(takes)
        l = lufs(x, s.loop) if s.loop else lufs_max(x)
        x = x * db(np.clip(-20 + self.level - l, -90, 90))
        if self.pan:
            x = pan2(x, self.pan)
        if self.duck:
            x = x * s.duck_curve(self.duck)[:, None]
        if self.autom:
            pts = sorted(self.autom)
            g = np.interp(np.arange(s.n), [p[0] * s.beats * 60 / s.bpm * SR for p in pts], [p[1] for p in pts])
            if s.loop:                      # avoid a jump at the wrap
                k = ns(.03)
                g[-k:] = g[-k:] + (g[0] - g[-1]) * np.linspace(0, 1, k)
            x = x * (10 ** (g / 20))[:, None]
        return x


class Drums(Track):
    """Hits of SOUNDS. Voice settings: .voice('s', gain=-2, pan=.1, snd='snare_80s', **params)."""

    def __init__(self, song, name, level=0, rev=.08, human=(3, .06), role='drums', **k):
        super().__init__(song, name, None, level=level, rev=rev, human=human, role=role, **k)
        self.v = {}

    def voice(self, key, snd=None, gain=0.0, pan=0.0, **p):
        self.v[key] = (snd or VOICES.get(key, key), gain, pan, p)
        return self

    def pat(self, bar, times=1, vel=.8, **lines):
        """pat(0, times=4, k='x...x...', s='..x...X.', h='xoxo'): a string is one bar (or several, split by |).
        X accent, x normal, o soft, g ghost, . nothing. Steps per bar = string length."""
        amp_ = {'X': 1.25, 'x': 1.0, 'o': .62, 'g': .34}
        B = self.song.beats
        for key, line in lines.items():
            bars = line.replace(' ', '').split('|')
            for r in range(times):
                for bi, b in enumerate(bars):
                    for i, c in enumerate(b):
                        if c in amp_:
                            self.hit(bar + r * len(bars) + bi, i * B / len(b), key, vel * amp_[c])
                        elif c not in '.-':
                            raise ValueError(f'pattern char {c!r}')
        return self

    def hit(self, bar, beat, key, vel=.8, pan=None, gain=0.0, end=False, **p):
        """One hit. end=True places the END of the sound there (risers, reverse cymbals)."""
        self.ev.append(dict(t=bar * self.song.beats + beat, k=key, v=float(np.clip(vel, .03, 1.1)), pan=pan, g=gain, end=end, kw=p))
        return self

    def times(self, keys=('k',)):
        return [self.song.warp(e['t']) * 60 / self.song.bpm for e in self.ev if e['k'] in keys]

    def _render_events(self, buf, take):
        s = self.song
        rng = np.random.default_rng(_seed(s.id, self.name, take, 'd'))
        cache, count = {}, {}
        for e in self.ev:
            snd, g, pan, prm = self.v.get(e['k'], (VOICES.get(e['k'], e['k']), 0.0, 0.0, {}))
            t0 = (s.warp(e['t']) if self.swing else e['t']) * 60 / s.bpm + rng.normal(0, self.human[0] / 1000) * (.3 if snd.startswith('kick') else 1)
            v = round(float(np.clip(e['v'] * (1 + rng.normal(0, self.human[1])), .03, 1.1)) * 25) / 25
            v = max(v, .04)
            prm = {**prm, **e['kw']}
            count[snd] = count.get(snd, 0) + 1
            k = (snd, v, tuple(sorted(prm.items())), count[snd] % 4)
            if k not in cache:
                cache[k] = SOUNDS[snd](v, np.random.default_rng(_seed(self.name, k)), **prm)
            x = cache[k]
            if e['end']:
                t0 -= len(x) / SR
            self._add(buf, x, t0, db(g + e['g'] + _VOICE_DB.get(snd, -6)) * _cal(snd, tuple(sorted(prm.items()))), pan if e['pan'] is None else e['pan'])


@functools.lru_cache(maxsize=256)
def _cal(snd, prm):
    x = SOUNDS[snd](.8, np.random.default_rng(1), **dict(prm))
    return db(-14 - lufs_max(x if x.ndim == 2 else pan2(x, 0), .10))


class Bed(Track):
    """Continuous texture (vinyl, rain, wind, crowd): fn(n, rng) -> audio, cross-faded into a loop."""

    def __init__(self, song, name, fn, level=-24, rev=0.0, **k):
        super().__init__(song, name, None, level=level, rev=rev, role='bed', **k)
        self.make = fn

    def _render_events(self, buf, take):
        n, f = len(buf), ns(.5)
        x = self.make(n + f, np.random.default_rng(_seed(self.song.id, self.name)))
        if x.ndim == 1:
            x = pan2(x, 0)
        if self.song.loop:
            w = np.linspace(0, 1, f)[:, None]
            x[:f] = x[:f] * np.sqrt(w) + x[n:n + f] * np.sqrt(1 - w)
        buf += x[:n]


def vinyl(n, rng):
    """Crackle, pops and a little rumble."""
    out = np.stack([noise(n, rng, 500, 5000), noise(n, rng, 500, 5000)], 1) * .03
    for c, (rate, a) in enumerate(((9, .5), (2.0, 1.2))):
        for i in rng.integers(0, n - 400, int(rate * n / SR)):
            m = 300
            out[i:i + m] += pan2(noise(m, rng, 1200, 6000) * np.exp(-tt(m) / .0012) * a * rng.uniform(.2, 1), rng.uniform(-.7, .7))
    return out


def rain(n, rng):
    x = np.stack([noise(n, rng, 1200, 7000), noise(n, rng, 1200, 7000)], 1) * (.7 + .2 * drift(n, rng, .7))[:, None]
    for i in rng.integers(0, n - 1500, int(14 * n / SR)):
        m = 1200
        x[i:i + m] += pan2(sine(rng.uniform(900, 2600), m) * np.exp(-tt(m) / .006) * rng.uniform(.3, 1.5), rng.uniform(-.9, .9))
    return x


def wind(n, rng):
    a, b, c = noise(n, rng, 180, 420), noise(n, rng, 420, 900), noise(n, rng, 900, 1900)
    d = drift(n, rng, .5)
    x = a * (1 - d) + b * (1 + d) + c * np.maximum(0, d) * 1.2
    return np.stack([x, np.roll(x, 900)], 1)


class Song:
    """s = Song('count', bpm=138, beats=3, bars=32, key='D harmonic_minor'); for one-shots give seconds= instead of bars."""

    def __init__(self, id, bpm, beats=4, bars=16, key='C major', title=None, swing=.5, swing_unit=.5, seconds=None, lufs=-14.0):
        self.id, self.bpm, self.beats, self.key, self.title = id, bpm, beats, key, title or id
        self.loop = seconds is None
        self.bars = bars if self.loop else seconds * bpm / 60 / beats
        self.n = int(round(self.bars * beats * 60 / bpm * SR)) if self.loop else ns(seconds)
        self.swing, self.swing_unit = swing, swing_unit
        self.tracks, self.harm, self.sections = [], [], []
        self.target = lufs
        self.spaces = {'main': 'studio', 'room': 'room'}
        self.dl = dict(time=.75, fb=.35, lpf=3800, hpf=300, ping=True, rev=.2)
        self.mst = dict(thr=-16, ratio=1.8, drive=1.15, eq=(), tilt=0.0, hpf=32, lpf=15500)

    def track(self, name, inst, **k):
        if inst not in INSTRUMENTS:
            raise ValueError(f'no instrument {inst!r}; have {sorted(INSTRUMENTS)}')
        t = Track(self, name, inst, **k)
        self.tracks.append(t)
        return t

    def drums(self, name='drums', **k):
        t = Drums(self, name, **k)
        self.tracks.append(t)
        return t

    def bed(self, name, fn, **k):
        t = Bed(self, name, fn, **k)
        self.tracks.append(t)
        return t

    def space(self, **k):
        """space(main='hall', small='room'): name the reverbs that tracks send to."""
        self.spaces.update(k)

    def delay(self, **k):
        """delay(time=beats, fb=.35, lpf=3800, ping=True)"""
        self.dl.update(k)

    def master(self, **k):
        """master(thr=-16, ratio=1.8, drive=1.15, eq=((f, dB, Q),), tilt=dB/oct)"""
        self.mst.update(k)

    def section(self, bar, name_):
        self.sections.append((bar, name_))

    def harmony(self, text, start=0):
        """'Dm | Gm A7 | ...' one bar per cell, chords share the bar evenly; % repeats. Returns [(bar, beat, symbol, beats)]."""
        out, last = [], None
        for i, cell in enumerate(text.split('|')):
            cs = cell.split()
            for j, c in enumerate(cs):
                c = last if c == '%' else c
                parse_chord(c)
                out.append((start + i, j * self.beats / len(cs), c, self.beats / len(cs)))
                last = c
        self.harm += out
        return out

    def chord_at(self, t):
        best = None
        for b, q, c, d in self.harm:
            if b * self.beats + q <= t + 1e-6 < b * self.beats + q + d:
                best = c
        return best

    def warp(self, b):
        """Swing: swing=.5 straight, .58 light, .667 triplet, on pairs of swing_unit beats."""
        if self.swing == .5:
            return b
        u = 2 * self.swing_unit
        k = math.floor(b / u + 1e-9)
        x = b / u - k
        return u * (k + (x * 2 * self.swing if x < .5 else self.swing + (x - .5) * 2 * (1 - self.swing)))

    def duck_curve(self, depth, rel=None):
        """Side-chain pump from every 'k' hit of the drum tracks. depth 0..1."""
        rel = rel or min(.32, 60 / self.bpm * .8)
        g = np.ones(self.n)
        m = ns(rel)
        u = np.arange(m) / m
        c = 1 - depth * (1 - u) ** 1.7 * np.clip(np.arange(m) / 90, 0, 1)
        for d in self.tracks:
            if isinstance(d, Drums) and d.role == 'drums':
                for t in d.times():
                    i = (int(t * SR) + np.arange(m))
                    i = i % self.n if self.loop else i[i < self.n]
                    g[i] = np.minimum(g[i], c[:len(i)])
        return g

    def stems(self):
        return {t.name: (t, t.render()) for t in self.tracks if t.ev or isinstance(t, Bed)}

    def render(self, keep=None):
        """Mix, master and return (n,2) audio at the target loudness. keep: dict that receives the stems."""
        mix = np.zeros((self.n, 2))
        sends = {k: np.zeros((self.n, 2)) for k in self.spaces}
        dsend = np.zeros((self.n, 2))
        for nm, (t, x) in self.stems().items():
            if keep is not None:
                keep[nm] = (t, x)
            mix += x
            if t.rev:
                sends[t.space] += x * t.rev
            if t.dly:
                dsend += x * t.dly
        if np.abs(dsend).max() > 0:
            d, wet = int(round(self.dl['time'] * 60 / self.bpm * SR)), np.zeros((self.n, 2))
            y = hp(dsend, self.dl['hpf'], 1)
            g = 1.0
            for k in range(1, 9):
                y = lp(shift(y, d, self.loop), self.dl['lpf'], 1)
                p = (-.75 if k % 2 else .75) if self.dl['ping'] else 0
                wet += pan2(y.mean(1), p) * g * .9
                g *= self.dl['fb']
                if g < .02:
                    break
            mix += wet
            sends['main'] += wet * self.dl['rev']
        for k, x in sends.items():
            if np.abs(x).max() > 0:
                mix += convolve(body(x, (), 170, 7500), reverb_ir(self.spaces[k]), self.loop)
        return self.finish(mix)

    def finish(self, mix):
        m = self.mst
        r = lufs(mix, self.loop) if self.loop else lufs_max(mix)
        x = mix * db(-17 - r)
        x = Fx(lambda y, t0, s: body(y, m['eq'], m['hpf'], m['lpf'], m['tilt']), .2)(x, self)
        x = compress(x, m['thr'], m['ratio'], .018, .18, loop=self.loop)
        x = Fx(lambda y, t0, s: hp(shape_sat(y, m['drive'] * .8, .04), 22, 1), .3)(x, self)
        if not self.loop:
            t = np.arange(self.n)[::-1] / SR
            x = x * np.clip(t / .12, 0, 1)[:, None] ** .7
        self.gr = 0.0
        x0, pre = x, 0.0
        for _ in range(4):                  # loudness and limiter settle together
            l = lufs(x, self.loop) if self.loop else lufs_max(x)
            if _ and abs(self.target - l) < .1:
                break
            pre += self.target - l
            x, self.gr = master_limit(x0 * db(pre), loop=self.loop)
        return x


# ---------------------------------------------------------------- 7 export

def _encode(x, base):
    fd, wav = tempfile.mkstemp('.wav')
    os.close(fd)
    import soundfile as sf
    sf.write(wav, x, SR, subtype='PCM_24')
    try:
        for args, ext in ((['-c:a', 'libopus', '-b:a', '112k', '-vbr', 'on', '-application', 'audio'], '.ogg'),
                          (['-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart'], '.m4a')):
            tmp = base + '.tmp' + ext
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', wav, '-map_metadata', '-1', '-ar', str(SR), *args, tmp], check=True)
            os.replace(tmp, base + ext)
    finally:
        os.unlink(wav)


def render_loop(song, keep=None):
    """Seamless loop: every note, echo and reverb tail that passes the end is added to the start."""
    assert song.loop
    return song.render(keep)


def save_loop(song, out=OUT, keep=None):
    x = render_loop(song, keep)
    os.makedirs(out, exist_ok=True)
    _encode(np.concatenate([x[-PAD:], x, x[:PAD]]), os.path.join(out, song.id))
    return x, dict(title=song.title, bpm=song.bpm, beatsPerBar=song.beats, bars=song.bars, key=song.key.replace('_', ' '),
                   ogg=f'{song.id}.ogg', m4a=f'{song.id}.m4a', loopStart=PAD / SR, loopEnd=round((PAD + song.n) / SR, 6),
                   sections=[dict(bar=b, name=n_) for b, n_ in song.sections])


def save_shot(song, kind, out=OUT):
    """kind: 'sting' or 'react'. One-shots are levelled on their loudest 0.4 s."""
    x = song.render()
    k = np.nonzero(np.abs(x).max(1) > db(-52))[0]
    x = x[:min(len(x), k[-1] + ns(.03))] if len(k) else x
    _encode(x, os.path.join(out, f'{song.id}.{kind}'))
    return x, dict(ogg=f'{song.id}.{kind}.ogg', m4a=f'{song.id}.{kind}.m4a', duration=round(len(x) / SR, 3))


def update_json(id, info, out=OUT):
    """Merge one song into songs.json: locked, atomic."""
    path = os.path.join(out, 'songs.json')
    with open(os.path.join(tempfile.gettempdir(), 'vibe-songs.lock'), 'w') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        data = json.load(open(path)) if os.path.exists(path) else {}
        data[id] = info
        tmp = path + '.tmp'
        with open(tmp, 'w') as f:
            json.dump(dict(sorted(data.items())), f, indent=1)
            f.write('\n')
        os.replace(tmp, path)
