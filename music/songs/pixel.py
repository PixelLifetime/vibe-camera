"""Player One: two pulses, a triangle and a bucket of noise. Every new part is a level up: the key jumps a minor third
(C, Eb, Gb, A) until it has gone all the way round and is home again.
A  hook in C, its echo done by hand   A2  second pulse in thirds   B  level 2: long tune in Eb   B2  level 3: Gb, higher, more notes
C  level 4: the hook in A, everything on   D  bonus room: run, PAUSE (somebody pressed it), a small foot taps, unpause, run home
"""
from kit import *

KEY = 'C major'
BPM = 160
A = 'C | F | Dm | G7'
A2 = 'C | F | Am | Bb7'
B = 'Eb | Cm | Ab | Bb7'
B2 = 'Gb | Ebm | B | E7'
CC = 'A | D | Bm | E7'
D = 'F | Fm | G7 | G7'

HOOK = '''A5/.5! G5/.5 E5/.5* G5/.5* r/.5 C5/.5! D5/.5 E5/.5* | r/.5 F5/.5! E5/.5* F5/.5* A5/1! r/1 |
          B5/.5! A5/.5 F5/.5* A5/.5* r/.5 D5/.5! E5/.5 F5/.5* | r/.5 G5/.5! F#5/.5* G5/.5* D6/1! r/1'''
HOOK2 = '''A5/.5! G5/.5 E5/.5* G5/.5* r/.5 C5/.5! D5/.5 E5/.5* | r/.5 F5/.5! E5/.5* F5/.5* A5/1! C6/.5* A5/.5* |
           C6/.5! B5/.5 A5/.5* E5/.5* r/.5 A5/.5! B5/.5 C6/.5* | D6/1! Bb5/.5* D6/.5* F6/1! r/1'''
THIRD2 = '''F5/.5! E5/.5 C5/.5* E5/.5* r/.5 G4/.5! B4/.5 C5/.5* | r/.5 A4/.5! G4/.5* A4/.5* F5/1! A5/.5* F5/.5* |
            A5/.5! G5/.5 E5/.5* C5/.5* r/.5 E5/.5! G5/.5 A5/.5* | Bb5/1! F5/.5* Bb5/.5* D6/1! r/1'''
LONG = '''G5/1.5! ~Bb5/.5 ~Eb6/1.5 r/.5 | D6/1! C6/.5* G5/.5* r/.5 Eb5/.5 G5/1 | Ab5/1.5! ~C6/.5 ~Eb6/1.5 r/.5 | F6/1! D6/.5* Bb5/.5* Ab5/.5! F5/.5 D5/.5* r/.5'''
LONG2 = '''Bb5/1.5! ~Db6/.5 ~Gb6/1.5 r/.5 | F6/1! Eb6/.5* Bb5/.5* r/.5 Gb5/.5 Bb5/1 | B5/1! ~D#6/.5 F#6/1! ~D#6/.5 B5/.5* r/.5 | D6/.5! B5/.5 G#5/.5* E5/.5* E6/1! r/1'''

_STAIR = np.abs(np.fft.rfft(np.round(signal.sawtooth(np.linspace(0, TWO_PI, 4096, endpoint=False), .5) * 7.5) / 7.5))[1:80] / 2048
TRI = tuple(float(q) for q in np.round(_STAIR / _STAIR[0], 5))        # a triangle drawn with 16 steps: its corners are the buzz
FR = 800                                # one 'frame', 1/60 s: nothing in here changes faster than that


def frames(n):
    return np.arange(-(-n // FR)) / 60


def hold(c, n, smooth=True):
    y = np.repeat(c, FR)[:n]
    return signal.lfilter(np.ones(40) / 40, [1], y) if smooth else y


@phrase_inst
def pulse(ph, rng, duty='pulse25', decay=.0, vib=22, swell=0, slide=0.0):
    """One square-ish channel: 16 loudness steps, 60 changes a second, vibrato that arrives late, no glide."""
    end = max(t + d for t, d, _, _ in ph)
    n = ns(end + .012)
    t = frames(n)
    P, V = np.full(len(t), float(ph[0][2])), np.zeros(len(t))
    for i, (t0, d, m, v) in enumerate(ph):
        k = t >= t0 - .001
        u = np.maximum(t - t0, 0)
        P[k] = m + (vib / 100 * np.sin(TWO_PI * 7.5 * u) * np.clip((u - .16) / .1, 0, 1) if d > .22 else 0)[k] if d > .22 else m
        if slide and i == 0:
            P[k] = P[k] - slide * np.exp(-u[k] / .02)
        lv = v * (1 - decay * np.clip(u / .5, 0, 1)) * np.where(u < .017, 1.15, 1)
        V[k] = lv[k]
    V = np.round(np.clip(V, 0, 1.2) * 15) / 15
    V[t >= end] = 0
    return osc(duty, hold(440 * 2 ** ((P - 69) / 12), n, False), cut=15000, poles=2) * hold(V, n)


@inst
def arp(f, dur, vel, rng, iv=(0, 4, 7), duty='pulse12.5', rate=1, decay=.6):
    """Chord for people with one finger: the notes take turns, 60 / rate a second."""
    n = ns(dur + .012)
    t = frames(n)
    k = np.array(iv)[(np.arange(len(t)) // rate) % len(iv)]
    V = np.round(vel * (1 - decay * np.clip(t / max(dur, .05), 0, 1)) * 15) / 15 * (t < dur)
    return osc(duty, hold(f * 2 ** (k / 12), n, False), cut=13000, poles=2) * hold(V, n)


@phrase_inst
def stair(ph, rng):
    """Triangle channel: on or off, no volume."""
    end = max(t + d for t, d, _, _ in ph)
    n = ns(end + .008)
    t = frames(n)
    P = np.full(len(t), float(ph[0][2]))
    for t0, d, m, v in ph:
        P[t >= t0 - .001] = m
    x = osc(TRI, hold(440 * 2 ** ((P - 69) / 12), n, False), cut=12000, poles=2)
    return shape_sat(x * gate(n, end, .01) * np.clip(tt(n) / .001, 0, 1), 1.6)


def _sh(n, rng, rate, metal=False):
    """Noise channel: random bits, held; metal = the short pattern that rings."""
    k = int(n * rate / SR) + 2
    b = rng.choice([-1.0, 1.0], 93)[np.arange(k) % 93] if metal else rng.choice([-1.0, 1.0], k)
    return b[(np.arange(n) * rate / SR).astype(int)]


def _env(n, length, power=1.0):
    t = frames(n)
    return hold(np.round(np.clip(1 - t / length, 0, 1) ** power * 15) / 15, n)


@sound
def nkick(vel, rng):
    n = ns(.17)
    t = frames(n)
    x = osc(TRI, hold(np.maximum(420 * .60 ** (t * 60), 52), n, False), cut=9000, poles=2) * 1.2
    m = ns(.017)
    x[:m] += _sh(m, rng, 9000) * .5
    return shape_sat(x * _env(n, .16, .7) * vel, 2.0)


@sound
def nsnare(vel, rng):
    n = ns(.17)
    t = frames(n)
    return lp((_sh(n, rng, 11000) * _env(n, .15, 1.5) + osc(TRI, hold(np.maximum(330 * .8 ** (t * 60), 160), n, False), cut=9000, poles=2) * _env(n, .07) * .9) * vel, 9000, 1)


@sound
def nhat(vel, rng, length=.035):
    n = ns(length + .017)
    return hp(lp(_sh(n, rng, 23000), 10500, 1), 4500) * _env(n, length, 1.2) * vel


@sound
def nmetal(vel, rng, rate=30000, length=.10):
    n = ns(length + .017)
    return lp(_sh(n, rng, rate, True), 9000, 1) * _env(n, length, 1.3) * vel


@sound
def nboom(vel, rng, length=.7):
    n = ns(length)
    t = frames(n)
    k = np.repeat(np.geomspace(9000, 700, len(t)), FR)[:n]
    i = np.cumsum(k / SR).astype(int)
    return lp(rng.choice([-1.0, 1.0], i[-1] + 2)[i], 6000, 1) * _env(n, length, 1.4) * vel


@sound
def pling2(vel, rng, a='B5', b='F#6', first=.05, length=.42):
    """Our coin: two notes a fifth apart, the second rings on."""
    n = ns(length)
    t = frames(n)
    f = np.where(t < first, hz(a), hz(b))
    e = np.where(t < first, .8, np.round(np.clip(1 - (t - first) / (length - first - .03), 0, 1) ** 1.3 * 15) / 15)
    return osc('pulse50', hold(f, n, False), cut=9000, poles=2) * hold(e, n) * vel


@sound
def tap(vel, rng):
    """Four square feet waiting."""
    n = ns(.05)
    return (osc(TRI, 310, n, 7000) * .9 + _sh(n, rng, 5000) * .25) * _env(n, .04) * vel


def by_hand(track, bar, text, delay, vel, **kw):
    """The oldest echo there is: play it again, later and softer."""
    n0 = len(track.ev)
    track.seq(bar, text, vel, **kw)
    for e in track.ev[n0:]:
        e['t'] = (e['t'] + delay) % (track.song.bars * track.song.beats)


IV = {'': (0, 4, 7, 12), 'm': (0, 3, 7, 12), '7': (0, 4, 7, 10)}


def loop():
    s = Song('pixel', bpm=BPM, beats=4, bars=24, key=KEY, title='Player One')
    s.space(main='booth', room='booth')
    s.master(thr=-14, ratio=1.6, drive=1.05, eq=((350, -1.5, .9), (4500, -1, .7), (9000, -1.5, .7)), lpf=12500)
    for b, n_ in ((0, 'A'), (4, 'A2'), (8, 'B'), (12, 'B2'), (16, 'C'), (20, 'D')):
        s.section(b, n_)
    H = [s.harmony(q, i * 4) for i, q in enumerate((A, A2, B, B2, CC, D))]
    full = sum(H, [])

    p1 = s.track('pulse1', 'pulse', level=0, pan=-.08, rev=.03, role='lead', human=(0, .01), duty='pulse25', decay=.35)
    p2 = s.track('pulse2', 'pulse', level=-7, pan=.45, rev=.03, human=(0, .01), duty='pulse12.5', decay=.5)
    ar = s.track('arps', 'arp', level=-7.5, pan=.35, rev=.03, human=(0, .01))
    tri = s.track('triangle', 'stair', level=-1.5, rev=0, role='bass', human=(0, 0))
    d = s.drums(level=-2, rev=.02, human=(0, .01))
    d.voice('k', 'nkick', gain=0).voice('s', 'nsnare', gain=-1).voice('h', 'nhat', gain=-12, pan=.15).voice('o', 'nhat', gain=-11, length=.11, pan=.15).voice('z', 'nmetal', gain=-9, pan=-.2)
    fx_ = s.drums('bonus', level=-8, rev=.04, role='fx', human=(0, 0))

    # pulse 1 has the tune, pulse 2 follows it, sings along, or is the band
    p1.seq(0, HOOK, .85)
    by_hand(p2, 0, HOOK, .75, .6)
    p1.seq(4, HOOK2, .88)
    p2.seq(4, THIRD2, .85)
    p1.seq(8, LONG, .88, decay=.2, duty='pulse50')
    p1.seq(12, LONG2, .92, decay=.2, duty='pulse50')
    p1.seq(16, HOOK, .95, tr=-3)
    p2.seq(16, HOOK, .9, tr=-15, duty='pulse25')
    p1.seq(20, '''C6/.25! A5 F5 C5 A5/.25! F5 C5 A4 F5/.25! C5 A4 F4 C5/.5!* C6/.5!* | C6/.25! Ab5 F5 C5 Ab5/.25! F5 C5 Ab4 F5/.25! C5 Ab4 F4 C5/.5!* C6/.5!* |
                  B5/.5!* r/3.5 | r/.5 G4/.25! A4 B4 C5 D5 E5 F5/.25! F#5 G5 A5 B5/.25! D6 F6 G6''', .9)
    by_hand(p2, 20, '''C6/.25! A5 F5 C5 A5/.25! F5 C5 A4 F5/.25! C5 A4 F4 C5/.5!* C6/.5!* | C6/.25! Ab5 F5 C5 Ab5/.25! F5 C5 Ab4 F5/.25! C5 Ab4 F4 C5/.5!* r/.5''', .5, .5)
    p2.seq(23, 'r/.5 B3/.25! C4 D4 E4 F4 G4 A4/.25! A4 B4 C5 D5/.25! F5 G5 B5', .8)

    for bar_, beat, c, dur in H[2] + H[3] + H[4]:     # one-finger chords
        r, iv, _ = parse_chord(c)
        q0 = note('C4') + (r - 0) % 12
        q0 = q0 if q0 < note('G4') else q0 - 12
        v = IV[c[len(re.match('[A-G][#b]?', c)[0]):]]
        if bar_ < 12:
            for q, dd, a in ((0, .9, .8), (1.5, .4, .6), (2, .9, .75), (3.5, .4, .7)):
                ar.note(bar_, q, q0 + 12, dd, a, iv=v, rate=2)
        elif bar_ < 16:
            for i in range(8):
                ar.note(bar_, i * .5, q0 + (12 if i % 2 == 0 or i > 5 else 0), .4, .85 if i % 2 == 0 else .6, iv=v, rate=1)
        else:
            for i in range(8):
                ar.note(bar_, i * .5, q0 + 12, .3, .5 if i % 2 == 0 else .85, iv=v, rate=1)
    for b, q0, v in ((1, 'F4', (0, 4, 7, 12)), (3, 'G4', (0, 4, 7, 10))):
        ar.note(b, 3, q0, .9, .7, iv=v, rate=1)
    ar.note(7, 3, 'Bb4', .9, .9, iv=(0, 4, 7, 10, 12), rate=1).note(22, 0, 'G4', .4, .9, iv=(0, 4, 7, 10), rate=1)

    # triangle: hops under the hook, gallops under the long tune
    n_ = len(full)
    for i, (bar_, beat, c, dur) in enumerate(full):
        b, nx = bassnote(c, 'E3'), bassnote(full[(i + 1) % n_][2], 'E3')
        N = lambda q, p, dd=.3: tri.note(bar_, q, p, dd, .8)
        if bar_ < 8:
            N(0, b, .45); N(1, b + 7 if b < 55 else b - 5); N(1.5, b + 12, .2); N(2, b, .45); N(3, b + 7 if b < 55 else b - 5); N(3.5, b + (nx - b) // 2 if abs(nx - b) > 2 else b + 12, .3)
        elif bar_ < 16:
            for q, o in ((0, 0), (.5, 0), (.75, 0), (1, 12), (1.5, 0), (1.75, 0), (2, 0), (2.5, 0), (2.75, 0), (3, 12), (3.5, 7)):
                N(q, b + o, .2)
        elif bar_ < 20:
            for j in range(8):
                N(j * .5, b + (12 if j % 2 else 0), .36)
        elif bar_ < 22:
            for j in range(6):
                N(j * .5, b + (12 if j % 2 else 0), .3)
            N(3, b - 5 if b > 52 else b + 7, .3); N(3.5, b, .3)
    tri.seq(22, 'G3/.4 r/3.6 | r/.5 G3/.5* G3/.5* G3/.5* B3/.5* B3/.5* D4/.5* F4/.4', .8)

    # noise
    d.pat(0, 3, k='x.......x.x.....', s='....x.......x...', h='x.o.x.o.x.o.x.oo')
    d.pat(3, 1, k='x.......x.x.....', s='....x.......x.xx', h='x.o.x.o.x.o.....')
    d.pat(4, 3, k='x.....x.x.x.....', s='....x.......x..g', h='x.o.x.o.x.o.x.o.', o='..............x.')
    d.pat(7, 1, k='x.....x.x.......', s='....x.....xxXxXX', h='x.o.x.o.........')
    d.pat(8, 3, k='x..x..x.x..x....', s='....x.......x...', h='xoxoxoxoxoxoxoxo')
    d.pat(11, 1, k='x..x..x.x..x....', s='....x.......xoxx', h='xoxoxoxoxoxo....')
    d.pat(12, 3, k='x..x..x.x..x..x.', s='....x.......x...', h='xoxoxoxoxoxoxoxo', z='..x...x...x...x.')
    d.pat(15, 1, k='x..x..x.x.......', s='....x...xxxxXXXX', h='xoxoxoxo........')
    d.pat(16, 3, k='x...x...x...x...', s='....x.......x.g.', o='..x...x...x...x.', h='xo.oxo.oxo.oxo.o')
    d.pat(19, 1, k='x...x...x.x.....', s='....x.......XxXx', o='..x...x...x.....', h='xo.oxo.oxo......')
    d.pat(20, 2, k='x.......x.......', s='............x.x.', h='xoooxoooxooo....', z='....x.......x...')
    d.hit(22, 0, 'k', 1).hit(22, 0, 's', .9)
    d.pat(23, 1, k='..x...x...x...x.', s='....x...x.x.xXXX', h='..xoxoxoxoxo....')
    # level ups and coins
    for b in (8, 12, 16):
        fx_.hit(b, 0, 'nboom', .8, gain=2, length=.5)
    for b, q in ((1, 2.5), (5, 2)):
        fx_.hit(b, q, 'pling2', .7, a='C6', b='G6', pan=.5)
    fx_.hit(17, 2.5, 'pling2', .7, a='A5', b='E6', pan=.5).hit(19, 2.5, 'pling2', .7, a='B5', b='F#6', pan=-.5).hit(3, 2.5, 'pling2', .7, a='G5', b='D6', pan=-.5)
    # PAUSE
    fx_.hit(22, .75, 'pling2', 1.0, a='G5', b='D5', first=.07, length=.22, gain=4)
    for q, v in ((1.75, .7), (2, .7), (2.5, .8), (2.75, .8), (3, .8)):
        fx_.hit(22, q, 'tap', v, gain=5, pan=.25)
    fx_.hit(23, 0, 'pling2', 1.0, a='D5', b='G5', first=.07, length=.22, gain=4)
    return s


def sting():
    """Press start: coin, run, chord."""
    s = Song('pixel', bpm=BPM, beats=4, seconds=1.4, key=KEY, lufs=-12.5)
    s.space(main='booth')
    p = s.track('pulse1', 'pulse', level=0, pan=-.1, rev=.03, human=(0, 0), decay=.3)
    p.seq(0, 'C5/.125! E5 G5 C6 E5 G5 C6 E6 G6/.5!* E6/.25!* G6/1.4!', .9)
    q = s.track('pulse2', 'pulse', level=-4, pan=.3, rev=.03, human=(0, 0), decay=.3)
    q.seq(0, 'r/1 C6/.5!* G5/.25!* C6/1.4!', .9)
    a = s.track('arps', 'arp', level=-5, rev=.03, human=(0, 0))
    a.note(0, 1.75, 'C5', 1.5, .9, iv=(0, 4, 7, 12))
    b = s.track('triangle', 'stair', level=-3, rev=0, human=(0, 0))
    b.seq(0, 'r/1 C3/.5* C3/.25* C3/1.2', .9)
    d = s.drums(level=-3, rev=.02)
    d.hit(0, 1, 'nkick', 1).hit(0, 1, 'nsnare', .7).hit(0, 1.5, 'nkick', .8).hit(0, 1.75, 'nkick', 1).hit(0, 1.75, 'nsnare', 1).hit(0, 1.75, 'nboom', .6, length=.6)
    return s


def react():
    """Level up, and a coin for the trouble."""
    s = Song('pixel', bpm=BPM, beats=4, seconds=.85, key=KEY, lufs=-14)
    s.space(main='booth')
    p = s.track('pulse1', 'pulse', level=0, rev=.02, human=(0, 0), decay=.2, duty='pulse25')
    p.seq(0, 'G4/.11! C5 E5 G5/.11! Ab4 C#5 F5 Ab5/.11! Bb4 D5 F5 Bb5/.11!', .85)
    d = s.drums(level=-1, rev=.03)
    d.hit(0, 1.35, 'pling2', 1, a='C6', b='G6', length=.34).hit(0, 0, 'nkick', .5)
    return s
