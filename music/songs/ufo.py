"""Abducted: drum and bass from a saucer with a loose wheel. The cow does not mind.
A  the siren leaps a sixth and wobbles down over breakbeat and reese bass   B  the bass talks, a cow bell plays the ride, very seriously
C  the beam: drums gone, bells, a moo that is lifted an octave   D  the engine catches again, run home
"""
from kit import *

KEY = 'F harmonic_minor'
BPM = 172
A = 'Fm | C7/E | Db | C7 | Fm | Bbm | Db | C7'
B = 'Fm | Fm | Db | C7 | Fm | Fm | Bbm | C7'
C = 'Dbmaj7 | Bbm6 | Fm | C7'
D = 'Fm | Ab | Bbm | C7'

HOOK = '''C5/1.5! ~Ab5/2! ~G5/.5 | ~E5/2.5_ r/.5 F5/.5!* G5/.5* | Ab5/1.5! ~F5/1.5! ~Db5/1 | ~C5/2.5_ r/1.5 |
          C5/1.5! ~Ab5/1.5! ~C6/1 | ~Bb5/1.5 ~Db6/1! r/.5 C6/.5!* Bb5/.5* | Ab5/1.5! ~F5/1.5! ~Ab5/1 | ~G5/1.5! r/2.5'''
ANSWER = '''r/4 | r/4 | F5/.5!* F5/.5* Ab5/1! ~Db6/1.5 r/.5 | C6/.5!* Bb5/.5* G5/1! ~E5/1.5 r/.5 |
            r/4 | r/4 | F5/.5!* Bb5/.5* Db6/1! ~F6/1.5 r/.5 | E6/.5!* C6/.5* Bb5/.5!* G5/.5* E5/1! r/1'''
TALK = '''F2/.75! r/.25 F2/.25* r/.25 Ab2/.5! ~F2/.5 r/.5 Eb2/.5* E2/.5* | F2/.75! r/.25 F2/.25* r/.25 B2/.5! ~Bb2/.5 r/.5 Ab2/.5* G2/.5* |
          Db2/1.5!_ r/.5 Db2/.5* Db3/.5!* r/.5 Db2/.5 | C2/1.5!_ r/.5 C2/.5* C3/.5!* r/.5 E2/.5 |
          F2/.75! r/.25 F2/.25* r/.25 Ab2/.5! ~F2/.5 r/.5 Eb2/.5* E2/.5* | F2/.75! r/.25 F2/.25* r/.25 C3/.5! ~B2/.5 r/.5 Bb2/.5* Ab2/.5* |
          Bb1/1.5!_ r/.5 Bb1/.5* Bb2/.5!* r/.5 Bb1/.5 | C2/1.5!_ r/.5 C2/.25 E2/.25 G2/.25 Bb2/.25 C3/.5!* r/.5'''


@phrase_inst
def saucer(ph, rng, vib=55, rate=BPM / 60 * 2, glide=.13, wob=.35):
    """Theremin's cousin with a motor: wide wobble locked to the beat, a hollow second voice a fifth of a tone off."""
    f, A, l = curves(ph, rng, glide=glide, a=.025, r=.10, dip=.10, vib=vib, vib_rate=rate, vib_delay=.10, vib_in=.18, scoop=1.6, scoop_t=.05, drift_c=2)
    c = np.minimum(f * (3.5 + 5 * A), 9000)
    x = osc((1, .45, .28, .14, .10, .05, .03), f, cut=c, poles=2)
    y = osc('tri', f * 1.006, cut=c, poles=2, phase=.3)
    e = A * (1 + wob * l)
    return np.stack([(x + .45 * y) * e, (x - .45 * y) * e], 1)


@phrase_inst
def reese(ph, rng, spread=17, lo=330, hi=1500, wob=2.0, glide=.05, sub=.4, drive=2.4):
    """Three saws that disagree, behind a filter that opens `wob` times a beat."""
    f, A, _ = curves(ph, rng, glide=glide, a=.004, r=.035, dip=.10, vib=0, drift_c=2, sag=.05, accent=.15)
    n = len(f)
    t = tt(n)
    m = .5 - .5 * np.cos(TWO_PI * (wob * BPM / 60 * t + .22))
    c = lo * (hi / lo) ** (m * .85 + .15)
    x = sum(osc('saw', f * 2 ** (k * spread / 1200), cut=c, res=1.5, phase=rng.uniform()) for k in (-1, .13, 1)) / 1.7
    x = shape_sat(x, 1.8)
    side = hp(osc('saw', f * 2 ** (spread * 1.7 / 1200), cut=c, phase=.6) - osc('saw', f * 2 ** (-spread * 1.7 / 1200), cut=c, phase=.1), 250, 1) * .28
    mid = shape_sat((x + sub * 1.4 * sine(f)) * A, drive, .1)
    return np.stack([mid + side * A, mid - side * A], 1)


@inst
def moo(f, dur, vel, rng, rise=0.0):
    """A calm cow: lips closed, 'oo', a crack, down again. rise: octaves gained on the way (tractor beam)."""
    n = ns(dur + .06)
    t = tt(n)
    u = np.clip(t / dur, 0, 1)
    p = f * (.90 + .16 * np.sin(np.pi * np.clip(u * 1.15, 0, 1)) ** .8 - .16 * np.clip((u - .6) / .4, 0, 1) ** 1.5) * 2 ** (rise * u ** 1.3)
    p = p * (1 + .012 * drift(n, rng, 9) + .008 * np.sin(TWO_PI * 5.2 * t))
    ph = np.cumsum(p) / SR
    x = osc('glottal', p, cut=6500, poles=2) * (1 + .22 * np.sin(TWO_PI * ph * .5)) + noise(n, rng, 500, 3000) * .05
    F = lambda *q: body(x, q, hpf=130, lpf=5000)
    m_, u_, o_ = F((260, 12, 3), (1000, -8, 1), (2200, 4, 4)) * .6, F((340, 14, 4), (760, 12, 5), (2300, 6, 6)), F((520, 15, 4), (930, 14, 5), (2450, 9, 6))
    w = np.clip((u - .10) / .14, 0, 1)
    v = np.sin(np.pi * np.clip((u - .15) / .75, 0, 1)) ** .8
    y = m_ * (1 - w) + (u_ * (1 - v) + o_ * v) * w
    return shape_sat(y * np.sin(np.clip(u / .10, 0, 1) * np.pi / 2) * gate(n, dur - .05, .09), 1.6) * vel


@sound
def klonk(vel, rng, f=520):
    """A real cow's real bell: folded sheet iron, a wooden clapper."""
    n = ns(.55)
    fr = f * np.array([1, 1.52, 2.31, 3.17, 4.23, 5.6]) * rng.uniform(.995, 1.005, 6)
    x = modal(fr, [1, .85, .7, .45, .3, .16], np.array([.34, .30, .22, .15, .10, .06]) * (.7 + .5 * vel), n, rng.uniform(0, .5, 6))
    k = ns(.012)
    x[:k] += noise(k, rng, 900, 4500) * np.exp(-tt(k) / .002) * 1.1
    return shape_sat(x * vel, 1.5) * gate(n, .47, .06)


@sound
def bleep(vel, rng, f=1400, f1=None, length=.06):
    n = ns(length + .01)
    u = np.clip(tt(n) / length, 0, 1)
    p = f * ((f1 or f) / f) ** u
    return osc((1, 0, .25, 0, .08), p, cut=9000, poles=2) * np.sin(np.pi * u) ** .35 * vel


@sound
def beam(vel, rng, length=2.2, f0=180, f1=1500, r0=5, r1=22, down=False):
    """Beam me up: a hollow tone that climbs while its wobble spins faster."""
    n = ns(length)
    u = tt(n) / length
    if down:
        u = 1 - u
    f = f0 * (f1 / f0) ** (u ** 1.2)
    ph = np.cumsum(r0 * (r1 / r0) ** u) / SR
    w = np.sin(TWO_PI * ph)
    out = np.zeros((n, 2))
    for r, g, p in ((1, 1, 0), (1.5, .5, -.6), (2.01, .45, .6)):
        out += pan2(osc((1, .3, .3, .1, .12), f * r * (1 + .05 * w), cut=9000, poles=2) * g * (1 + .5 * w), p)
    out += np.stack([noise(n, rng, 2500, 9000), noise(n, rng, 2500, 9000)], 1) * (.12 * u)[:, None]
    e = np.clip(tt(n) / .02, 0, 1) * (.4 + .6 * u) * gate(n, length - .02, .02)
    return out * e[:, None] * vel


def loop():
    s = Song('ufo', bpm=BPM, beats=4, bars=24, key=KEY, title='Abducted')
    s.space(main='plate', room='room', far='space')
    s.delay(time=.75, fb=.36, lpf=4200, hpf=500)
    s.master(thr=-16, ratio=2.0, drive=1.2, eq=((50, -2, .9), (300, -2, .9), (1500, 1, .8), (7000, 1, .7)))
    for b, n_ in ((0, 'A'), (8, 'B'), (16, 'C'), (20, 'D')):
        s.section(b, n_)
    ha, hb, hc, hd = s.harmony(A, 0), s.harmony(B, 8), s.harmony(C, 16), s.harmony(D, 20)
    full = ha + hb + hc + hd

    ship = s.track('saucer', 'saucer', level=0, rev=.22, dly=.18, role='lead', fx=[drive(1.8, .5)])
    ship2 = s.track('saucer2', 'saucer', level=-9, pan=.35, rev=.3, dly=.1)
    bass = s.track('reese', 'reese', level=-1.5, rev=0, role='bass', duck=.25)
    pad_ = s.track('pad', 'pad', level=-10, rev=.3, space='far', duck=.3, cut=1300, env=1.4, a=.08, r=.4, voices=5, spread=16, fx=[eq(hpf=260)])
    cow = s.track('cow', 'moo', level=-1, pan=.12, rev=.22, dly=.12, role='lead')
    d = s.drums(level=.5, rev=.08, space='room')
    d.voice('k', 'kick', gain=0, f0=56, decay=.10, click=.5).voice('s', 'snare', gain=0, f=210, crack=1.3, decay=.10).voice('g', 'snare', gain=-3, f=245, wires=.8, decay=.06, length=.2, pan=.12)
    d.voice('h', gain=1, pan=.25, decay=.03).voice('o', gain=0, pan=.25, decay=.09).voice('r', gain=1, pan=-.3).voice('i', 'shaker', gain=1, pan=-.3)
    d.voice('q', 'tom', gain=-1, pan=-.35, f=200).voice('w', 'tom', gain=-1, pan=.35, f=140)
    bell = s.drums('cowbell', level=-6, rev=.14, role='perc')
    bell.voice('n', 'klonk', gain=0, pan=-.25, f=523).voice('u', 'klonk', gain=-1, pan=.25, f=415)
    fx_ = s.drums('space', level=-10, rev=.3, dly=.3, role='fx')

    ship.seq(0, HOOK, .85)
    ship2.seq(4, 'r/4 | r/4 | F5/1.5! ~Db5/1.5 ~F5/1 | ~E5/1.5! r/2.5', .7)
    ship.seq(8, ANSWER, .85)
    ship.seq(16, 'Ab5/3! ~F5/1 | ~G5/3! ~Db5/1 | ~C5/2 ~F5/2 | ~E5/3! r/1', .75, vib=80, glide=.3)
    ship.seq(20, '''C5/.5!* C5/.5* F5/.5! r/.5 C5/.5!* C5/.5* F5/.5! r/.5 | Eb5/.5!* Eb5/.5* Ab5/.5! r/.5 Eb5/.5!* Eb5/.5* Ab5/.5! r/.5 |
                    F5/.5!* F5/.5* Bb5/.5! r/.5 Bb5/.5!* Bb5/.5* Db6/.5! r/.5 | C6/.5! Bb5/.5 G5/.5 E5/.5 C5/.5!* r/1.5''', .85)

    # bass: long and grumbling under the tune, then it has the word
    n_ = len(full)
    for i, (bar_, beat, c, dur) in enumerate(full):
        b, nx = bassnote(c, 'A1'), bassnote(full[(i + 1) % n_][2], 'A1')
        if bar_ < 8:
            if bar_ == 7:
                bass.note(7, 0, b, 1.4, 1)
                continue
            bass.note(bar_, 0, b, 1.4, 1, wob=1.0).note(bar_, 1.5, b, .4, .75).note(bar_, 2.5, b + (12 if bar_ % 2 else 0), .9, .9, wob=2.0)
            bass.note(bar_, 3.5, step(nx, 1 if nx < b else -1, KEY), .45, .8)
        elif 16 <= bar_ < 20:
            bass.note(bar_, 0, b, 3.6 if bar_ < 19 else 2.8, .7, wob=.5, hi=700)
        elif bar_ >= 20:
            if bar_ < 23:
                for q in np.arange(0, 4, .5):
                    bass.note(bar_, q, b + (12 if q % 2 == 1.5 else 0), .38, .95 if q % 1 == 0 else .7, wob=2.0, lo=250 * 1.35 ** (bar_ - 20))
            else:
                bass.note(23, 0, b, 1.9, 1, wob=4.0).note(23, 2, b, .3, 1)
    bass.seq(8, TALK, .92, wob=1.5, hi=2300)

    prev = None
    for bar_, beat, c, dur in full:
        prev = chord(c, 'C4', prev, 3 if bar_ < 16 else 4)
        if bar_ < 8 or 16 <= bar_ < 20:
            if bar_ != 7:
                pad_.note(bar_, 0, prev, 3.8, .6 if bar_ < 16 else .95)
        elif bar_ >= 20 and bar_ < 23:
            for q in (0, 1.5, 3):
                pad_.note(bar_, q, prev, .6, .8)

    # drums
    P = [dict(k='x.........x.....', s='....X.......X...', g='.......x.x.....x'), dict(k='x.x.......x..x..', s='....X.......X...', g='.......x.......o'),
         dict(k='x.........x.....', s='....X.......X...', g='..o....x.x....xo'), dict(k='x.x....x..x.....', s='....X.....X..X..', g='...o........x..x')]
    for b in list(range(0, 7)) + list(range(8, 15)):
        d.pat(b, 1, **P[b % 4])
        d.pat(b, 1, h='x.x.x.x.x.x.x.x.' if b < 4 else 'xox.xox.xox.xoxo', o='......x.........' if b % 2 else '................')
        if 4 <= b < 8 or b >= 12:
            d.pat(b, 1, r='x...x...x...x...')
    d.pat(7, 1, k='x...............', s='....X...........', g='..x.............')
    d.pat(15, 1, k='x.x.......x.....', s='....X...X.XxXxXX', g='.......x........', h='x.x.x.x.........')
    d.pat(16, 3, i='x.ox.ox.x.ox.ox.')
    d.hit(16, 0, 'k', .9).hit(18, 0, 'k', .8)
    d.pat(20, 2, k='x...x...x...x...', s='..o...o...o...o.', h='x.x.x.x.x.x.x.x.')
    d.pat(22, 1, k='x...x...x...x...', s='o.o.o.o.x.x.x.x.', h='x.x.x.x.x.x.x.x.')
    d.pat(23, 1, k='x.......x.......', s='xxxxxxXXX.......', q='.............x..', w='..............X.')
    d.hit(0, 0, 'c', .8, pan=.35).hit(8, 0, 'c', .8, pan=-.35).hit(4, 0, 'splash', .5, pan=-.3).hit(16, 0, 'c', .6, pan=.3).hit(12, 0, 'splash', .5, pan=.3)

    # the bell: one lonely answer at the end of A, then a steady job
    bell.hit(7, 2, 'n', .9, f=520).hit(7, 3, 'n', .7, f=466)
    bell.hit(3, 2.5, 'n', .8, f=520).hit(3, 3.25, 'n', .5, f=520)
    for b in range(8, 16):
        if b < 15:
            bell.pat(b, 1, n='X..x......x.....' if b % 2 == 0 else 'X..x....x.......', u='......x.....x.x.' if b % 2 == 0 else '......x....x..x.', vel=.62)
    bell.hit(15, 0, 'n', .7).hit(15, .75, 'n', .5)
    for b, q, v in ((16, 1, .5), (16, 2.5, .6), (17, 0, .5), (18, .5, .5), (18, 1.25, .4), (19, 2, .5), (23, 3, .9)):
        bell.hit(b, q, 'n', v, f=520 if b < 19 else 780)
    cow.note(17, .5, 'F3', 2.6, .9).note(18, 2.5, 'E3', 4.4, 1.0, rise=1.0)

    # out there
    for b, q, f, f1 in ((0, 3.5, 1397, None), (1, 1, 1047, None), (2, 3.5, 1661, None), (3, 1, 1319, 2637), (4, 3, 2093, None), (4, 3.25, 1397, None), (5, 2.75, 1865, 932),
                        (10, 3.5, 1397, None), (10, 3.75, 2093, None), (14, 3.5, 1865, None), (14, 3.75, 2794, None), (20, 1.5, 1397, None), (20, 3.5, 2093, None), (21, 1.5, 1661, None), (21, 3.5, 2489, None), (22, 1.5, 1865, None), (22, 3.5, 2794, None)):
        fx_.hit(b, q, 'bleep', .7, f=f, f1=f1, length=.06 if not f1 else .16, pan=math.sin(b * 1.7 + q) * .7)
    fx_.hit(20, 0, 'beam', .8, end=True, length=4.4).hit(0, 0, 'riser', .7, end=True, length=.9).hit(8, 0, 'reverse_cymbal', .7, end=True, length=.7)
    fx_.hit(16, 0, 'beam', .8, length=1.0, f1=1700, f0=300, down=True)
    return s


def sting():
    """Saucer drops in, wobbles, lands on the chord. Klonk."""
    s = Song('ufo', bpm=BPM, beats=4, seconds=1.5, key=KEY, lufs=-12.5)
    s.space(main='plate')
    v = s.track('saucer', 'saucer', level=0, rev=.25, vib=60)
    v.seq(0, 'C5/.5! ~Ab5/.5 ~G5/.5 ~Ab5/.5 ~C6/1.6!', .95)
    p = s.track('pad', 'pad', level=-4, rev=.25, cut=3200, a=.01, r=.2)
    p.note(0, 2, ['F3', 'C4', 'F4', 'Ab4', 'C5'], 1.6, 1)
    b = s.track('reese', 'reese', level=-2, rev=0)
    b.note(0, 2, 'F1', 1.7, 1, wob=2.0)
    d = s.drums(level=-2, rev=.12)
    d.hit(0, 1.25, 'snare', .5).hit(0, 1.5, 'snare', .7).hit(0, 1.75, 'snare', .8).hit(0, 2, 'k', 1).hit(0, 2, 'snare', 1).hit(0, 2, 'c', .7)
    d.hit(0, 3, 'klonk', .8, gain=4)
    return s


def react():
    """Beam up, 'moo'."""
    s = Song('ufo', bpm=BPM, beats=4, seconds=.9, key=KEY, lufs=-14)
    s.space(main='studio')
    d = s.drums(level=-5, rev=.15)
    d.hit(0, 0, 'beam', 1, length=.42, f0=300, f1=1900, r0=9, r1=26)
    c = s.track('cow', 'moo', level=0, rev=.15)
    c.note(0, .85, 'A3', 1.55, 1)
    return s
