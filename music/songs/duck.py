"""Bath Time: a tuba, a kazoo and a rubber duck who always gets the last word.
A  kazoo waddles, duck answers   A2  whistle and xylophone take it, ukulele scrubs   B  floating: whistle sings, bubbles rise   C  the tuba has a go, everyone waits politely   D  all in the tub
"""
from kit import *

KEY = 'F major'
A = 'F | C7/G | F | C7 F'
A2 = 'F | C7/G | F F7 | Bb C7'
B = 'Bb | F/A | Gm7 | C7'
C = 'F | C7/G | F | Bb C7'
D = 'F | C7/G | F F7 | C7'

HOOK = '''F5/.5! E5/.25 F5/.25 A5/.5* C5/.5* r/2 | G5/.5! F#5/.25 G5/.25 Bb5/.5* C5/.5* r/2 |
          A5/.5! G#5/.25 A5/.25 C6/.5* A5/.5* F5/.5! E5/.25 F5/.25 D5/.5* C5/.5* | G5/.5* E5/.5* D5/.5* E5/.5* F5/.5! C5/.5* F5/.5!* r/.5'''
HOOK2 = '''F5/.5! E5/.25 F5/.25 A5/.5* C5/.5* r/2 | G5/.5! F#5/.25 G5/.25 Bb5/.5* C5/.5* r/2 |
           A5/.5! G#5/.25 A5/.25 C6/.5* A5/.5* F5/.5! E5/.25 F5/.25 Eb5/.5* C5/.5* | D5/.5! C#5/.25 D5/.25 F5/.5* Bb5/.5* G5/.5! E5/.5* C5/.5* r/.5'''
HOOKD = '''F5/.5! E5/.25 F5/.25 A5/.5* C5/.5* r/2 | G5/.5! F#5/.25 G5/.25 Bb5/.5* C5/.5* r/2 |
           A5/.5! G#5/.25 A5/.25 C6/.5* A5/.5* F5/.5! E5/.25 F5/.25 Eb5/.5* C5/.5* | Bb5/.5* G5/.5* E5/.5* D5/.5* C5/.5! r/1.5'''
FLOAT = '''D5/1.5! ~F5/.5 ~Bb5/1 ~A5/1 | ~F5/1 ~C5/2 r/1 | Bb4/1.5! ~D5/.5 ~G5/1 ~F5/1 | ~E5/1 ~G5/2! r/1'''


@sound
def quack(vel, rng, f=880, length=.13, bend=.55):
    """The duck: rubber squeak in, cheeky wheeze out. f is the pitch at the top of the squeeze."""
    n = ns(length * 2.1)
    t = tt(n)
    u = np.clip(t / length, 0, 1)
    f1 = f * (1 - bend * .55 * (1 - np.sin(np.pi * np.clip(u, 0, 1) ** .8) ** .7))
    v = np.clip((t - length * 1.12) / (length * .75), 0, 1)
    f1 = np.where(t > length * 1.05, f * .84 * (1 - .22 * v), f1) * (1 + .012 * drift(n, rng, 70))
    e = np.sin(np.pi * u) ** .45 * (t < length) + .42 * np.sin(np.pi * v) ** .6
    x = osc('reed', f1, cut=7500, poles=2) * e + noise(n, rng, 2500, 9000) * (e * .05 + .20 * np.exp(-((t - length * 1.05) / .008) ** 2))
    return body(x, ((1250, 9, 2.2), (2500, 8, 3), (3900, 4, 3)), hpf=450, lpf=7000) * vel


@sound
def splash_water(vel, rng, length=.9):
    """Something round falls into the bath."""
    n = ns(length)
    t = tt(n)
    x = np.stack([noise(n, rng, 500, 6500), noise(n, rng, 500, 6500)], 1) * (np.exp(-t / .05) + .35 * np.exp(-((t - .10) / .07) ** 2) + .10 * np.exp(-t / .3))[:, None]
    k = ns(.05)
    p = np.sin(TWO_PI * np.cumsum(170 + 420 * np.clip(tt(n - k) / .12, 0, 1) ** 1.6) / SR) * np.sin(np.pi * np.clip(tt(n - k) / .13, 0, 1)) ** .8
    x[k:] += pan2(p, 0) * 1.1
    for _ in range(12):
        i = ns(.12 + abs(rng.normal(0, .25)))
        m = ns(rng.uniform(.02, .05))
        if i + m < n:
            f = rng.uniform(700, 2200) * (1 + .8 * np.linspace(0, 1, m) ** 2)
            x[i:i + m] += pan2(np.sin(TWO_PI * np.cumsum(f) / SR) * np.sin(np.linspace(0, np.pi, m)), rng.uniform(-.8, .8)) * rng.uniform(.08, .35)
    return x * vel * gate(n, length - .1, .1)[:, None]


@sound
def scrub(vel, rng, length=.10):
    """Sponge on a back."""
    n = ns(length)
    u = tt(n) / length
    return noise(n, rng, 1400, 5200, 2) * np.sin(np.pi * u) ** .8 * (1 + .5 * np.sin(TWO_PI * 95 * tt(n))) * vel


@sound
def blop(vel, rng, f=523, length=.07):
    n = ns(length + .02)
    u = np.clip(tt(n) / length, 0, 1)
    return np.sin(TWO_PI * np.cumsum(f * (1 + .95 * u ** 1.8)) / SR) * np.sin(np.pi * u) ** .7 * vel


def loop():
    s = Song('duck', bpm=116, beats=4, bars=20, key=KEY, title='Bath Time', swing=.60, swing_unit=.25)
    s.space(main='studio', room='room', tiles='plate')
    s.master(thr=-17, ratio=1.9, drive=1.15, eq=((330, -1.5, .9), (3000, 2, .7), (7500, 3, .7)))
    for b, n_ in ((0, 'A'), (4, 'A2'), (8, 'B'), (12, 'C'), (16, 'D')):
        s.section(b, n_)
    ha, ha2, hb, hc, hd = (s.harmony(x, i * 4) for i, x in enumerate((A, A2, B, C, D)))
    full = ha + ha2 + hb + hc + hd

    kz = s.track('kazoo', 'kazoo', level=0, pan=-.10, rev=.14, role='lead', fx=[eq((1700, -2.5, 1.2), (3000, -2.5, 1.5), lpf=6000)])
    wh = s.track('whistle', 'whistle', level=-1, pan=.12, rev=.26, space='tiles', role='lead', glide=.05, a=.025)
    xy = s.track('xylophone', 'xylophone', level=-4, pan=.28, rev=.16)
    uke = s.track('ukulele', 'ukulele', level=-5, pan=-.38, rev=.12, space='room')
    piz = s.track('pizzicato', 'pizzicato', level=-6, pan=.35, rev=.18, fx=[widen(13, .5)])
    tb = s.track('tuba', 'tuba', level=-1, rev=.06, space='room', role='bass', fx=[drive(1.7, .5)])
    solo = s.track('tuba_solo', 'tuba', level=0, rev=.12, role='lead', fx=[drive(2.2, .7), eq((700, 4, 1), (1500, 4, 1))])
    acc = s.track('accordion', 'accordion', level=-10, pan=.1, rev=.14, musette=11)
    d = s.drums(level=-4, rev=.10, space='room')
    d.voice('k', 'kick', gain=-1, f0=60, decay=.09).voice('s', 'brush_hit', gain=0, pan=.05).voice('w', 'woodblock', gain=1, pan=-.35, f=784).voice('v', 'woodblock', gain=1, pan=.35, f=1046)
    d.voice('u', 'scrub', gain=-3, pan=.3).voice('m', gain=0, pan=-.3).voice('x', 'claps_crowd', gain=-2.5)
    dk = s.drums('duck', level=-4, rev=.14, role='lead', human=(3, .04))
    dk.voice('q', 'quack', gain=0, pan=.30)
    fx_ = s.drums('fx', level=-9, rev=.2, role='fx')

    # the waddle
    kz.seq(0, HOOK, .85)
    wh.seq(4, HOOK2, .85)
    xy.seq(4, HOOK2, .8, tr=12)
    kz.seq(16, HOOKD, .95)
    wh.seq(16, HOOKD, .55, tr=12)
    xy.seq(16, HOOKD, .75, tr=12)
    # the duck
    C6, A5, F5, D6 = 1046.5, 880, 698.5, 1174.7
    for b in (0, 4, 16):
        dk.hit(b, 2, 'q', .9, f=A5).hit(b, 3, 'q', 1.0, f=C6).hit(b + 1, 2, 'q', .9, f=932.3).hit(b + 1, 2.5, 'q', .7, f=932.3).hit(b + 1, 3, 'q', 1.0, f=C6)
    dk.hit(3, 3.5, 'q', 1.0, f=F5, length=.17).hit(7, 3.5, 'q', .9, f=C6)
    # B: floating
    wh.seq(8, FLOAT, .66)
    acc.seq(8, 'D4+F4/4 | C4+F4 | D4+F4 | Bb3+E4', .5)
    piz.seq(8, 'Bb3/.5 D4 F4 Bb4 D5 Bb4 F4 D4 | A3/.5 C4 F4 A4 C5 A4 F4 C4 | G3/.5 Bb3 D4 G4 Bb4 G4 D4 Bb3 | G3/.5 C4 E4 Bb4 C5 Bb4 G4 E4', .62)
    xy.seq(9, 'r/2 r/.5 A5/.25 C6/.25 F6/.5* r/.5 | r/4 | r/2.5 C6/.25 D6/.25 E6/.25 F6/.25 G6/.25 Bb6/.25', .65)
    for i, (b, q, f) in enumerate(((8, 3, 466), (8, 3.5, 587), (9, 1.5, 349), (9, 2, 440), (10, .5, 392), (10, 3, 587), (10, 3.5, 784), (11, 1, 523), (11, 1.5, 659), (11, 2, 784))):
        fx_.hit(b, q, 'blop', .8, f=f, pan=.7 * math.sin(i * 1.9), gain=0)
    dk.hit(9, 3, 'q', .55, f=A5, length=.2).hit(11, 3.25, 'q', .6, f=C6)
    # C: the tuba's turn
    solo.seq(12, '''F3/.5! E3/.25 F3/.25 A3/.5* C3/.5* r/2 | G3/.5! F#3/.25 G3/.25 Bb3/.5* C3/.5* r/2 |
                    A3/.5! G#3/.25 A3/.25 C4/.5* A3/.5* F3/.5! E3/.25 F3/.25 D3/.5* C3/.5* | D3/.5! C#3/.25 D3/.25 F3/.5* Bb3/.5* C4/1.5!^ r/.5''', .95)
    dk.hit(12, 2, 'q', .8, f=A5).hit(12, 3, 'q', .8, f=A5).hit(13, 2, 'q', .8, f=932.3).hit(13, 2.33, 'q', .7, f=932.3).hit(13, 2.67, 'q', .8, f=932.3).hit(13, 3.25, 'q', 1.0, f=C6, length=.22)
    xy.seq(14, 'r/4 | r/2 C6/.25 D6/.25 E6/.25 F6/.25 G6/.25 A6/.25 Bb6/.25 B6/.25', .7, dyn=(.7, 1.2))

    # tuba and the off-beats
    prev = None
    for i, (bar_, beat, c, dur) in enumerate(full):
        b = bassnote(c, 'C2')
        root = bassnote(c.split('/')[0], 'C2')
        prev = chord(c, 'A4', prev, 3)
        pv = chord(c, 'E4', None, 3)
        if not 12 <= bar_ < 16:
            fifth = root + 7 if root + 7 <= 43 else root - 5
            alt = root if b != root else fifth
            if dur == 4:
                tb.note(bar_, 0, b, .55, .95).note(bar_, 2, alt if alt != b else fifth, .55, .85)
            else:
                tb.note(bar_, beat, b, .55, .95)
        if 8 <= bar_ < 12:
            for q, v, up in ((0, .7, False), (1, .5, False), (1.5, .45, True), (2.5, .5, True), (3, .55, False), (3.5, .45, True)):
                uke.strum(bar_, q, prev, .6, v, spread=.012, up=up)
            continue
        off = [q for q in (1, 3) if beat <= q < beat + dur]
        for q in off:
            piz.note(bar_, q, pv, .3, .8)
        if 12 <= bar_ < 16:
            if bar_ != 15:
                uke.strum(bar_, 1, prev, .2, .6, spread=.008).strum(bar_, 3, prev, .2, .55, spread=.008)
            continue
        for q, v, up in ((1, .85, False), (1.5, .45, True), (1.75, .4, False), (3, .8, False), (3.5, .5, True), (3.75, .42, False)) + (((.5, .4, True), (2.5, .4, True)) if bar_ >= 4 else ()):
            if beat <= q < beat + dur:
                uke.strum(bar_, q, prev, .16 if q % 1 else .28, v, spread=.008, up=up)
    # walks between the rooms
    tb.seq(3, 'r/2.5 A2/.25* r/.25 F2/.5* C2/.5*', .8)
    tb.seq(7, 'r/3 C3/.5* A2/.5*', .8)
    tb.seq(11, 'r/2.5 C3/.5* D3/.5* E3/.5*', .85)
    tb.seq(19, 'r/2.5 D3/.5* E3/.5* C3/.5*', .85)

    # drums
    d.pat(0, 4, k='x.......x.......', s='....x.......x...', w='x.xx........x...', v='......x...x...x.')
    d.pat(3, 1, s='............x.X.', v='..............x.')
    d.pat(4, 4, k='x.......x.......', s='....x..g....x..g', u='x.oxx.oxx.oxx.ox', m='..o...o...o...o.', w='x.xx....x.xx....')
    d.pat(7, 1, s='..........ooxxX.')
    d.pat(8, 4, k='x.......o.......', s='....o.......o...', u='x...o...x...o...')
    d.pat(11, 1, s='............x.x.', w='............x.x.', v='.............x.x')
    d.pat(12, 3, w='x.xx........x...', v='......x.......x.', s='....g.......g...')
    d.pat(15, 1, s='x.x.....ooxxxxXX', k='x...x...........')
    d.pat(16, 4, k='x.......x.......', s='....X..g....X..g', x='....x.......x...', u='x.oxx.oxx.oxx.ox', m='x.o.x.o.x.o.x.o.', w='x.xx....x.xx....', v='......x.......x.')
    d.pat(19, 1, s='..........xxX.X.')
    d.hit(0, 0, 'splash', .6, pan=.3).hit(4, 0, 'splash', .5, pan=-.3).hit(16, 0, 'splash', .8, pan=.3)
    fx_.hit(16, 0, 'splash_water', 1.0, gain=2).hit(8, 0, 'splash_water', .6, gain=-3, pan=-.3).hit(0, 0, 'bubbles', .7, end=True, length=.7, lo=350, hi=1100)
    return s


def sting():
    """Two waddles, a squeak, and in we go."""
    s = Song('duck', bpm=116, beats=4, seconds=1.75, key=KEY, lufs=-12.5)
    s.space(main='studio')
    k = s.track('kazoo', 'kazoo', level=0, rev=.15, fx=[eq((1700, -3, 1.2), (3000, -3, 1.5), lpf=5200)])
    k.seq(0, 'C5/.25! D5/.25 E5/.25 G5/.25 F5/.9!', .95)
    t = s.track('tuba', 'tuba', level=-1, rev=.1, fx=[drive(1.7, .5)])
    t.seq(0, 'C3/.45! r/.05 C3/.45 r/.05 F2/.9!', 1.0, leg=1)
    p = s.track('pizz', 'pizzicato', level=-3, rev=.2)
    p.note(0, 1, ['F3', 'A3', 'C4', 'F4', 'A4'], .6, 1.0)
    u = s.track('uke', 'ukulele', level=-5, pan=-.3, rev=.15)
    u.strum(0, 1, ['F4', 'A4', 'C5', 'F5'], .9, .95, spread=.014)
    d = s.drums(level=-2, rev=.18)
    d.hit(0, 0, 'woodblock', .8).hit(0, .5, 'woodblock', .8, f=1046).hit(0, 1, 'splash', .7).hit(0, 1, 'k', .9)
    d.hit(0, 2, 'quack', .9, f=880, gain=3).hit(0, 2.5, 'quack', 1.0, f=1046.5, gain=4)
    return s


def react():
    """Squeak, squeak, splash."""
    s = Song('duck', bpm=116, beats=4, seconds=1.4, key=KEY, lufs=-14)
    s.space(main='studio')
    d = s.drums(level=0, rev=.15, human=(0, .03))
    d.hit(0, 0, 'quack', .9, f=880, gain=2).hit(0, .6, 'quack', 1.0, f=1108, gain=2, length=.15).hit(0, 1.3, 'splash_water', 1.0, gain=4)
    return s
