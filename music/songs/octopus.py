"""Eight Hands Mambo: one barber, eight arms, all of them busy. Mambo in half time numbers (100 = 200), clave 2-3.
A  marimba hook, a plunger trombone says 'wah-wah' in the hole   B  the trumpet tells a story, marimba rolls under it
C  the band slides under water and the bubbles play the tune, everybody pops up again, and then eight arms get one hit each
"""
from kit import *

KEY = 'G harmonic_minor'
A = 'Gm6 Eb9 | D7b9 Gm6 | Gm6 Eb9 | D7b9 Gm6'
B = 'Cm9 F13 | Bbmaj9 G7b9 | Cm9 Am7b5 | D7b9 D7b9'
C = 'Gm6 Eb9 | D7b9 Gm6 | Gm6 Eb9 | Eb9 D7#9'

HOOK = '''G4/.5! Bb4/.25* D5/.5 D5/.5 Eb5/.5! Db5/.5 Bb4/.75 A4/.5* | C5/.5! A4/.25* C5/.5 Eb5/.5 D5/.5! Bb4/.5 G4/.25!* r/1 |
          G4/.5! Bb4/.25* D5/.5 D5/.5 G5/.5! F5/.5 Db5/.75 C5/.5* | Eb5/.5! C5/.25* A4/.5 F#4/.5 G4/.5! r/.25 G5/.25!* r/.25 G4/.25!* r/.75'''
STORY = '''G5/1.5! ~Eb5/.25 ~D5/.25 C5/.5 r/.25 D5/.25 ~Eb5/.5 F5/.5* | D5/1.5! r/.25 F5/.25 ~Ab5/.75! ~G5/.25 ~F5/.25* r/.25 D5/.25 ~B4/.25 |
           C5/.5 ~Eb5/.5 ~G5/.5 ~Bb5/.5! ~A5/1! ~G5/.25 ~Eb5/.25 C5/.5* | D5/.5! r/.25 D5/.25* F#5/.25* A5/.25* C6/.5!^ r/2'''


@inst
def bubble(f, dur, vel, rng, up=.32, ln=.14):
    """A round bubble that lands on its note: starts a good third lower and pops up."""
    n = ns(ln + .10)
    t = tt(n)
    p = f * (1 - up * np.exp(-t / .016))
    x = sine(p) * np.sin(np.clip(t / .012, 0, 1) * np.pi / 2) ** 2 * np.exp(-np.maximum(t - ln * .6, 0) / .035)
    x += .3 * sine(p * 2.01) * np.exp(-t / .05)
    m = ns(.006)
    k = ns(.03)
    x[k:k + m] += noise(m, rng, 2500, 7000) * np.linspace(1, 0, m) * .10
    return shape_sat(x * (.3 + .7 * vel), 1.6, .15) * gate(n, ln + .05, .04)


@phrase_inst
def plunger(ph, rng, a=.018, r=.07, vib=16, spread=1):
    """Trombone behind a rubber plunger: every note opens from 'oo' to 'ah' and closes again."""
    f, A_, l = curves(ph, rng, glide=.05, a=a, r=r, dip=.45, vib=vib, vib_rate=5.6, vib_delay=.2, scoop=1.6, scoop_t=.05, accent=.2)
    n = len(f)
    x = osc('saw', f, cut=np.clip(f * (3 + 13 * A_), 100, 9500), res=.9, poles=4) * A_ * (1 + .1 * l)
    w = np.zeros(n)
    for t0, d, m, v in ph:
        i = ns(t0) if t0 > 0 else 0
        w[i:] = np.sin(np.pi * np.clip(tt(n - i) / max(d, .12), 0, 1) ** .75) ** .9
    lo = body(x, ((420, 9, 2.2), (900, 3, 2)), hpf=180, lpf=1500)
    hi = body(x, ((750, 6, 1.6), (1500, 12, 2.0), (2900, 9, 2.0)), hpf=280, lpf=6500)
    return shape_sat(lo * .55 * (1 - w) + hi * w, 1.4, .1)


@sound
def timbale(vel, rng, f=310, length=.28):
    """Metal-shell drum: bright skin, short ring."""
    n = ns(length)
    t = tt(n)
    x = _shell(f, n) + noise(n, rng, 1800, 7000) * np.exp(-t / .006) * .6 * vel
    return shape_sat(x * (.35 + .65 * vel), 1.7, .1) * gate(n, length - .05, .05)


def _shell(f, n):
    return modal([f, f * 1.6, f * 2.24, f * 2.9, f * 4.1], [1, .7, .5, .35, .25], [.22, .18, .15, .12, .08], n)


@sound
def splosh(vel, rng, length=.55):
    """Something with eight arms goes in (or comes out)."""
    n = ns(length)
    u = tt(n) / length
    x = noise(n, rng, 300, 1600) * np.exp(-u * 7) + noise(n, rng, 1500, 8000) * np.exp(-((u - .12) / .10) ** 2) * .8 + noise(n, rng, 2500, 9000) * np.exp(-u * 4) * .25
    out = pan2(shape_sat(x * vel, 1.6), 0)
    for i in range(8):
        m = ns(rng.uniform(.03, .06))
        k = ns(length * rng.uniform(.25, .75))
        y = sine(rng.uniform(500, 1500) * (1 + tt(m) * 14)) * np.sin(np.linspace(0, np.pi, m)) * .35 * vel
        out[k:k + m] += pan2(y, rng.uniform(-.7, .7))[:n - k]
    return out


def dive(b0, b1, fc=620, makeup=2.5):
    """Everything on this track is under water between bars b0 and b1."""
    def fn(x, t0, s):
        t = (np.arange(len(x)) + t0) / SR / (60 / s.bpm * s.beats)
        g = (np.clip((t - b0) / .06, 0, 1) * np.clip((b1 - t) / .03, 0, 1))[:, None]
        return x * (1 - g) + lp(lp(x, fc, 2), fc * 1.4, 2) * g * db(makeup)
    return Fx(fn, .2)


def sea_light(n, rng):
    """A slow swell and small bubbles far away."""
    a = noise(n, rng, 180, 700) * (.6 + .4 * drift(n, rng, .5))
    x = np.stack([a, np.roll(a, 900)], 1) * .5
    for _ in range(int(3.2 * n / SR)):
        m = ns(rng.uniform(.04, .08))
        i = int(rng.integers(0, n - m))
        x[i:i + m] += pan2(sine(rng.uniform(380, 1100) * (1 + tt(m) * 9)) * np.sin(np.linspace(0, np.pi, m)) * rng.uniform(.3, 1.2), rng.uniform(-.9, .9))
    return x


def loop():
    s = Song('octopus', bpm=100, beats=4, bars=12, key=KEY, title='Eight Hands Mambo')
    s.space(main='studio', room='room', far='plate')
    s.delay(time=.75, fb=.3, lpf=3000)
    s.master(thr=-17, ratio=1.9, drive=1.2, eq=((330, -2, .9), (2800, 3.5, .7), (7500, 3.5, .7)))
    for b, n_ in ((0, 'A'), (4, 'B'), (8, 'C')):
        s.section(b, n_)
    ha, hb, hc = s.harmony(A, 0), s.harmony(B, 4), s.harmony(C, 8)
    full = ha + hb + hc
    W = lambda **k: dive(8, 10, **k)

    mar = s.track('marimba', 'marimba', level=0, pan=.1, rev=.12, role='lead', hard=2.0, fx=[drive(1.8, .45), W(fc=900)])
    trp = s.track('trumpet', 'trumpet', level=-.5, pan=-.08, rev=.18, dly=.06, role='lead', fx=[eq((3000, -2, 1))])
    bub = s.track('bubble', 'bubble', level=0, pan=0, rev=.16, dly=.12, role='lead')
    wah_ = s.track('plunger', 'plunger', level=-3, pan=.38, rev=.14, dly=.05)
    pno = s.track('piano', 'piano', level=-7, pan=-.5, rev=.10, space='room', bright=6000, fx=[eq((2500, 3, .9), hpf=220), W()])
    br = s.track('brass', 'brass', level=-3.5, pan=.22, rev=.14, hard=1.15, voices=4)
    bass = s.track('bass', 'upright_bass', level=-1.5, rev=.02, space='room', role='bass', fx=[drive(2.0, .55), W(fc=1000, makeup=0)])
    d = s.drums(level=-1, rev=.09, space='room', fx=[W(fc=800, makeup=1.5)])
    d.voice('k', 'kick', gain=-3, f0=60, decay=.09).voice('l', 'woodblock', gain=3, pan=-.3, f=1175).voice('u', 'cowbell', gain=0, pan=.5, f=587).voice('v', 'cowbell', gain=-3, pan=.5, f=392)
    d.voice('q', 'conga', gain=1, pan=-.45, f=294).voice('w', 'conga', gain=1, pan=-.3, f=196).voice('p', 'rim', gain=-1, pan=-.38).voice('h', 'shaker', gain=5, pan=.6)
    d.voice('t', 'timbale', gain=1, pan=.3).voice('y', 'timbale', gain=1, pan=.5, f=410)
    arm = s.drums('arms', level=-1, rev=.12, role='fx', human=(0, .02))
    fx_ = s.drums('fx', level=-9, rev=.2, space='far', role='fx')
    s.bed('sea', sea_light, level=-27)

    # A: the hook; the plunger has an opinion
    mar.seq(0, HOOK, .88)
    mar.seq(0, HOOK, .72, tr=12)
    wah_.seq(1, 'r/3 G3+Bb3/.25! ~G3+Bb3/.5! r/.25 | r/4 | r/3.25 Bb3+D4/.6!^ r/.15', .9)
    # B: trumpet story, rolled marimba
    trp.seq(4, STORY, .88)

    def roll(b, q, ps, dur, v=.5):
        k = int(round(dur / .125))
        for i in range(k):
            mar.note(b, q + i * .125, ps[i % len(ps)], .12, v * (.8 + .45 * np.sin(np.pi * (i + 1) / (k + 1))))
    roll(4, 2, ['Eb4', 'A4'], 1.5)
    roll(5, 0, ['D4', 'A4'], 1.5)
    roll(5, 2, ['F4', 'B4'], 1.0)
    roll(6, 0, ['Eb4', 'G4'], 1.5)
    roll(6, 2, ['Eb4', 'C5'], 1.5)
    mar.seq(7, 'r/2 A4/.25 C5/.25 Eb5/.25 F#5/.25 A5/.25!* r/.25 F#5/.25!* r/.25', .85)
    br.seq(4, 'r/3.5 F4+A4+D5/.25!* r/.25 | r/3.5 F4+Ab4+B4/.25!* r/.25 | r/4 | F#4+A4+C5+Eb5/.25!* r/1.25 F#4+C5+Eb5+A5/.35!^ r/2.15', .85)
    # C: under water the bubbles know the tune
    bub.seq(8, HOOK[:HOOK.index('|', HOOK.index('|') + 1)], .95)
    bub.seq(8, 'r/4 | r/3 D5/.25 G5/.25 Bb5/.25 D6/.25', .9)
    mar.seq(8, 'G4/.5! Bb4/.25* D5/.5 D5/.5 Eb5/.5! Db5/.5 Bb4/.75 A4/.5* | C5/.5! A4/.25* C5/.5 Eb5/.5 D5/.5! Bb4/.5 G4/.25!* r/1', .7)
    # up again: trumpets have the third line, one octave of pure relief
    trp.seq(10, 'G4/.5! Bb4/.25* D5/.5 D5/.5 G5/.5! F5/.5 Db5/.75 Bb4/.5*', .95)
    mar.seq(10, 'G4/.5! Bb4/.25* D5/.5 D5/.5 G5/.5! F5/.5 Db5/.75 Bb4/.5*', .75, tr=12)
    br.seq(10, 'r/.75 G4+Bb4+E5/.25!* r/.75 G4+Bb4+Db5/.25!* r/1 G4+Db5+F5/.25!* r/.75', .85)

    # one arm, one hit, eight times
    for i, (snd, kw, p) in enumerate((('cowbell', {}, -.8), ('woodblock', dict(f=760), -.55), ('conga', dict(f=294), -.3), ('timbale', dict(f=330), -.1))):
        arm.hit(11, i * .5, snd, 1.0, pan=p, gain=(6, 7, 5, 3)[i], **kw)
    arm.hit(11, 2, 'k', .8).hit(11, 3, 'k', 1.0).hit(11, 3.5, 'splosh', 1.0, gain=2, pan=.3)
    pno.note(11, 2, ['D3', 'C4', 'F#4', 'F5'], .3, 1.0)
    mar.note(11, 2.5, ['C5', 'F5', 'A5'], .3, 1.0)
    br.note(11, 3, ['F#4', 'C5', 'F5', 'A5'], .3, 1.1)
    bass.note(11, 2, 'D2', .3, .9).note(11, 3, 'D3', .3, 1.0)
    bub.note(11, 3.5, 'D6', .3, 1.0)

    # montuno: chord, octave, chord, octave ... always a 16th ahead of the harmony
    prev = None
    for b in range(11):
        if b == 7:
            pno.seq(7, 'F#3+C4+Eb4+A4/.25!* r/1.25 F#3+C4+Eb4+A4/.35! r/2.15', .9)
            continue
        for i, q in enumerate((0, .5, .75, 1.25, 1.75, 2.25, 2.75, 3.25, 3.75)):
            c = s.chord_at((b * 4 + q + .25) % 48)
            v = chord(c, 'D4', prev, 3)
            prev = v
            if i % 2 == 0:
                pno.note(b, q, v, .28 if q != 1.75 else .4, .85 if q in (0, 1.75) else .68)
            else:
                pno.note(b, q, [v[0] - 12 if v[0] > 58 else v[0], v[0] + 12 if v[0] <= 58 else v[0]], .25, .72)

    # tumbao: never on the one
    half = [(b * 4 + q, c) for b, q, c, _ in full]
    bass.note(0, 0, 'G2', .6, .9)
    for i, (t, c) in enumerate(half):
        if t >= 44 or 28 <= t < 32:
            continue
        r = bassnote(c, 'E2')
        five = r + 7 if r + 7 <= 46 else r - 5
        if 'b5' in c:
            five = r + 6
        nx = bassnote(half[(i + 1) % len(half)][1], 'E2')
        bass.note(0, t + .75, five, .6, .78)
        bass.note(0, t + 1.5, nx, 1.1 if t + 2 < 44 else .4, .92)
    bass.seq(7, 'r/.0625 r/1.4375 D2/.35! r/2.15', .95)

    # drums
    clave = '..x.x...x..x..x.'
    d.pat(0, 4, k='x.....x.x.....x.', l=clave, u='X.o.x.oxX.o.x.ox', h='xgogxgogxgogxgog', q='g.xgg...g.xgg...', w='......xx......xx', p='....o.......o...')
    d.pat(3, 1, t='...........x.x..', y='............x.xx', vel=.75)
    d.pat(4, 3, k='x.....x.x.....x.', l=clave, h='xgoxxgoxxgoxxgox', q='g.xgg.x.g.xgg.x.', w='...o..xx......xx', v='x...x...x...x...', t='............x...', vel=.78)
    d.pat(7, 1, k='X.....X.........', u='X.....X.........', t='X.....X...xxx...', y='.............xXX', q='........xxx.....', w='...........xx...')
    d.pat(8, 2, k='X.......X.......', l=clave, h='xgogxgogxgogxgog', q='..x...x...x...x.', w='...x..xx...x..xx')
    d.pat(10, 1, k='X.....x.x.....x.', l=clave, u='XxoxXxoxXxoxXxox', h='xgoxxgoxxgoxxgox', q='g.xgg.x.g.xgg.x.', w='......xx......xx', p='....X.......X...', t='..............xX')
    d.hit(0, 0, 'splash', .8, pan=.3).hit(4, 0, 'splash', .7, pan=-.3).hit(10, 0, 'c', .8, pan=.3)
    fx_.hit(8, 0, 'splosh', 1.0, gain=4).hit(10, 0, 'splosh', 1.0, gain=4).hit(8, .1, 'bubbles', .9, count=12, length=1.6, gain=1).hit(9, 2, 'bubbles', .9, count=16, length=1.1, lo=300, hi=900, gain=1).hit(3, 2.9, 'bubbles', .6, count=5, length=.5, pan=-.3)
    return s


def sting():
    """Arms up: a gliss, a brass chord, a pop."""
    s = Song('octopus', bpm=100, beats=4, seconds=1.4, key=KEY, lufs=-12.5)
    s.space(main='studio', room='room')
    m = s.track('marimba', 'marimba', level=0, rev=.15, hard=2.0, fx=[drive(1.8, .45)])
    m.seq(0, 'G4/.125 Bb4/.125 D5/.125 Eb5/.125 G5/.125 Bb5/.125 G4+D5+G5/.25!* r/.25 G4+E5+G5/.25!', .85)
    b = s.track('brass', 'brass', level=-1, rev=.18, hard=1.2)
    b.note(0, .75, ['G3', 'D4', 'Bb4', 'E5', 'G5'], .22, .95).note(0, 1.25, ['G3', 'Bb3', 'D4', 'E5', 'G5'], .75, 1.05)
    a = s.track('bass', 'upright_bass', level=-3, rev=0, fx=[drive(2.0, .5)])
    a.note(0, .75, 'G2', .3, .9).note(0, 1.25, 'G2', .8, 1)
    d = s.drums(level=-3, rev=.14)
    d.hit(0, .75, 'k', .9).hit(0, 1.25, 'k', 1).hit(0, 1.25, 'c', .8).hit(0, .75, 'timbale', .8).hit(0, 1, 'timbale', .6, f=410).hit(0, 1.25, 'timbale', 1)
    u = s.track('bubble', 'bubble', level=-2, rev=.2)
    u.note(0, 1.85, 'D6', .2, .9).note(0, 2.05, 'G6', .2, .8)
    return s


def react():
    """'Wah!' and a cloud of bubbles."""
    s = Song('octopus', bpm=100, beats=4, seconds=.9, key=KEY, lufs=-14)
    s.space(main='room')
    p = s.track('plunger', 'plunger', level=0, rev=.12)
    p.seq(0, 'G3+Bb3+E4/.2! ~Bb3+Db4+G4/.6!', 1.0, leg=1)
    d = s.drums(level=-4, rev=.15)
    d.hit(0, .45, 'bubbles', 1.0, count=16, length=.55, lo=350, hi=1500)
    return s
