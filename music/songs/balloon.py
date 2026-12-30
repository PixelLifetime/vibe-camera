"""One More Breath: ragtime for a piano, a tuba, a small drummer and a balloon that is not sure about any of this.
A  every breath lifts the tune one step: G, A, B, C, and then pfffff   B  the balloon dog wags: clarinet trio in A flat, piano barks   C  the same again, but in half the
time and by semitones; everybody holds their ears, and it says 'pip'
"""
from kit import *

KEY = 'Eb major'
A = 'Eb | Eb | F7 | F7 | G7 | Cm | Ab Adim7 | Bb7'
B = 'Ab | Eb/G | F7 | Bb7'
C = 'Eb | E | F Gb | Bb7'


def rag(p):
    """One breath's worth of tune: the first bar of the hook, starting on p (written once, for G over Eb)."""
    t = round(note(p) - note('G5'))
    return re.sub(r'([A-G][#b]?\d)', lambda m: name(note(m[1]) + t), 'G5/.25! F#5/.25 G5/.25 Bb5/.5! G5/.25 Eb5/.5*')


HOOK = '''G5/.25! F#5/.25 G5/.25 Bb5/.5! G5/.25 Eb5/.5* F5/.25 G5/.5! Eb5/.25 C5/.5* r/.5 | Bb4/.25! C5/.25 Eb5/.25 F5/.5! Eb5/.25 G5/.5!* r/2 |
          A5/.25! G#5/.25 A5/.25 C6/.5! A5/.25 F5/.5* G5/.25 A5/.5! F5/.25 D5/.5* r/.5 | C5/.25! D5/.25 F5/.25 G5/.5! F5/.25 A5/.5!* r/2 |
          B5/.25! A#5/.25 B5/.25 D6/.5! B5/.25 G5/.5* A5/.25 B5/.5! G5/.25 F5/.5* r/.5 | Eb5/.25! F5/.25 G5/.25 Ab5/.5! G5/.25 C6/.5!* r/2 |
          C6/.25! B5/.25 C6/.25 Eb6/.5! C6/.25 Ab5/.5* C6/.25! Eb6/.25 C6/.25 Eb6/.25 Gb6/.25! Eb6/.25 Gb6/.25 A6/.25 | Bb6/.5!* r/3.5'''
TRIO = '''C5/1! ~Eb5/.5 ~C6/1.5! ~Bb5/.5 ~Ab5/.5 | G5/1! ~Bb5/.5 ~Eb6/1! r/1.5 | A4/1! ~C5/.5 ~A5/1.5! ~G5/.5 ~F5/.5 | D5/1! ~F5/.5 ~Bb5/1! r/1.5'''


@inst
def upright(f, dur, vel, rng, **p):
    """Bar-room piano: three strings that stopped talking to each other, tacks on the hammers."""
    a = dict(beta=.115, t60=3.6, t60hi=.65, bright=6200, B=3.5e-4 * (f / 260) ** 1.2, tilt=.85, det=(-7, 0, 6),
             peaks=((150, 3, 2), (430, 3, 2), (1250, 3, 1.4), (2600, 4.5, 1.2)), hpf=60, lpf=9000, thump=.14, thumpf=130, nz=.10, nzf=(1500, 6000), rel=.09, attack=.0015)
    a.update(p)
    return string(f, dur, vel, rng, **a)


@phrase_inst
def licorice(ph, rng, a=.026, r=.07, vib=16, glide=.055, scoop=.5, dip=.28):
    """Clarinet with a straw hat."""
    f, A_, l = curves(ph, rng, glide=glide, a=a, r=r, dip=dip, vib=vib, vib_rate=5.4, vib_delay=.2, scoop=scoop, scoop_t=.03, drift_c=4, accent=.12)
    n = len(f)
    x = osc((1, .06, .60, .09, .42, .14, .28, .13, .17, .11, .10, .07, .05), f, cut=np.clip(f * (2.5 + 9 * A_), 200, 10000), res=.75, poles=2) * A_ * (1 + .10 * l)
    x += noise(n, rng, 1200, 5000) * A_ * (.018 + .10 * np.exp(-tt(n) / .015))
    return body(x, ((420, 2, 1.5), (1500, 5, 1.5), (2900, 4, 2)), hpf=110, lpf=6500)


@sound
def breath(vel, rng, f0=392, f1=440, length=.42):
    """One lungful into rubber: air, and the skin creaking up to its new size."""
    n = ns(length + .04)
    t = tt(n)
    u = np.clip(t / length, 0, 1)
    air = noise(n, rng, 700, 3800) * np.sin(np.pi * u ** .7) ** .8 * .55
    p = 2 * (f0 * (f1 / f0) ** (u ** 1.5)) * (1 + .012 * drift(n, rng, 50))
    ph = np.cumsum(p) / SR
    grip = .5 + .5 * np.sin(TWO_PI * np.cumsum(38 + 30 * u) / SR)
    rub = (np.sin(TWO_PI * ph) + .5 * np.sin(2 * TWO_PI * ph) + .3 * np.sin(3 * TWO_PI * ph)) * grip * np.sin(np.pi * u ** 1.4) ** .7
    return (air + body(rub, ((1400, 5, 2), (2600, 5, 2)), hpf=300) * .55) * vel


@sound
def pfff(vel, rng, f0=1865, f1=233, length=1.1, flutter=34, loops=0.0):
    """The way out: a wet flutter, a falling squeal, no dignity. loops: turns it makes round the lamp."""
    n = ns(length + .05)
    t = tt(n)
    u = np.clip(t / length, 0, 1)
    p = f0 * (f1 / f0) ** (u ** 1.15) * (1 + .16 * loops * np.sin(TWO_PI * (2 + 1.5 * u) * u * 1.6) * np.sin(np.pi * u)) * (1 + .02 * drift(n, rng, 40))
    fl = np.cumsum(flutter * (1.5 - .8 * u)) / SR
    lips = np.clip(np.sin(TWO_PI * fl), 0, 1) ** .5
    x = osc('pulse13', p, cut=8000, poles=2) * (.35 + .65 * lips) + noise(n, rng, 900, 6500) * (.25 + .5 * lips) * .8
    x = body(x, ((900, 6, 2), (1900, 7, 2), (3300, 5, 2)), hpf=260, lpf=8000) * np.clip(t / .008, 0, 1) * np.clip((1 - u) / .18, 0, 1) ** .7
    a = np.sin(TWO_PI * (loops * 1.5 * u + .1)) * .75 if loops else np.full(n, .0)
    return np.stack([x * np.sqrt((1 - a) / 2), x * np.sqrt((1 + a) / 2)], 1) * 1.4 * vel


@sound
def eek(vel, rng, f=1865, length=.5, rate=17):
    """Rubber under far too much pressure."""
    n = ns(length + .03)
    t = tt(n)
    u = np.clip(t / length, 0, 1)
    p = f * (1 + .05 * u + .035 * np.sin(TWO_PI * np.cumsum(rate * (1 + .6 * u)) / SR)) * (1 + .008 * drift(n, rng, 60))
    ph = np.cumsum(p) / SR
    x = np.sin(TWO_PI * ph) + .4 * np.sin(2 * TWO_PI * ph) + .15 * np.sin(3 * TWO_PI * ph)
    return x * (.55 + .45 * np.sin(TWO_PI * np.cumsum(rate * (1 + .6 * u)) / SR)) * (.45 + .55 * u) * np.clip(t / .02, 0, 1) * gate(n, length, .02) * vel


@sound
def pip(vel, rng, f=1245):
    n = ns(.10)
    t = tt(n)
    return np.sin(TWO_PI * np.cumsum(f * (1 + .5 * t / .1)) / SR) * np.sin(np.pi * np.clip(t / .08, 0, 1)) ** .7 * vel


def loop():
    s = Song('balloon', bpm=104, beats=4, bars=16, key=KEY, title='One More Breath', swing=.54, swing_unit=.25)
    s.space(main='studio', room='room')
    s.master(thr=-17, ratio=2.0, drive=1.2, eq=((330, -2, .9), (3000, -1.5, .8), (7500, .5, .7)))
    for b, n_ in ((0, 'A'), (4, 'A2'), (8, 'B'), (12, 'C')):
        s.section(b, n_)
    ha, hb, hc = s.harmony(A, 0), s.harmony(B, 8), s.harmony(C, 12)

    rh = s.track('right_hand', 'upright', level=0, pan=.06, rev=.10, space='room', role='lead')
    lh = s.track('left_hand', 'upright', level=-7.5, pan=-.22, rev=.08, space='room', bright=4200)
    clr = s.track('clarinet', 'licorice', level=-1.5, pan=.18, rev=.18, role='lead', early=.010)
    xyl = s.track('xylophone', 'xylophone', level=-5, pan=.35, rev=.14)
    tb = s.track('tuba', 'tuba', level=-2, rev=.06, space='room', role='bass', fx=[drive(1.7, .5)])
    bjo = s.track('strum', 'ukulele', level=-9, pan=-.42, rev=.08, space='room')
    d = s.drums(level=-5, rev=.08, space='room')
    d.voice('k', 'kick', gain=-1, f0=62, decay=.08).voice('s', 'brush_hit', gain=1, pan=.08).voice('w', 'woodblock', gain=2, pan=-.38, f=988).voice('v', 'woodblock', gain=2, pan=.30, f=740)
    d.voice('r', 'snare', gain=-3, f=215, decay=.10, pan=.08).voice('h', gain=1, pan=.25).voice('p', 'splash', gain=0, pan=.3)
    air = s.drums('balloon', level=-.5, rev=.10, role='lead', human=(1, .03))

    # one breath, one step up
    for k, (a_, b_) in enumerate(((0, 2), (2, 4), (4, 6), (6, 8))):
        bars = HOOK.split('|')[a_:b_]
        rh.seq(a_, '|'.join(bars), .82 + .05 * k)
        rh.seq(a_, '|'.join(bars), .42 + .03 * k, tr=-12)
        if k >= 2:
            xyl.seq(a_, '|'.join(bars), .8, tr=0 if k == 3 else 12)
    G4, A4, B4, C5, Bb5 = 392, 440, 494, 523, 932
    air.hit(1, 2, 'breath', .8, f0=G4 * .8, f1=G4).hit(1, 3, 'breath', .9, f0=G4, f1=A4)
    air.hit(3, 2, 'breath', .9, f0=A4 * .85, f1=A4).hit(3, 3, 'breath', 1.0, f0=A4, f1=B4)
    air.hit(5, 2, 'breath', 1.0, f0=B4 * .9, f1=B4, length=.24).hit(5, 2.5, 'breath', 1.0, f0=B4, f1=C5, length=.24).hit(5, 3, 'eek', .8, f=1568, length=.48, gain=-4)
    air.hit(7, .5, 'eek', .9, f=1865, length=.42, gain=-3).hit(7, 1.5, 'pfff', 1.0, f0=1865, f1=175, length=1.05, gain=2)
    # B: he wags
    clr.seq(8, TRIO, .82)
    rh.seq(8, '''r/4 | r/2.5 Bb5/.25!* G5/.25* Bb5/.25!* G5/.25* Bb5/.5!* | r/4 | r/2.5 F5/.25!* D5/.25* F5/.25!* D5/.25* Ab5/.5!*''', .8)
    xyl.seq(8, 'r/1.5 Ab5/.25 C6/.25 Eb6/.5* r/1.5 | r/4 | r/1.5 F5/.25 A5/.25 C6/.5* r/1.5 | r/4', .65)
    # C: too fast, too high
    rh.seq(12, rag('G5') + ' r/2 |' + rag('G#5') + ' r/2 |' + rag('A5') + ' ' + rag('A#5') + '| Bb5/.5!* r/2.5 D5/.25 Eb5/.25 E5/.25 F5/.25', .95)
    rh.seq(12, rag('G5') + ' r/2 |' + rag('G#5') + ' r/2 |' + rag('A5') + ' ' + rag('A#5') + '| Bb5/.5!* r/3.5', .62, tr=-12)
    xyl.seq(12, rag('G5') + ' r/2 |' + rag('G#5') + ' r/2 |' + rag('A5') + ' ' + rag('A#5') + '| Bb5/.5!* r/2.5 D5/.25 Eb5/.25 E5/.25 F5/.25', .85, tr=12)
    air.hit(12, 2, 'breath', 1.0, f0=G4, f1=415, length=.24).hit(12, 2.5, 'breath', 1.0, f0=G4, f1=415, length=.24).hit(12, 3, 'breath', 1.0, f0=415, f1=440, length=.36)
    air.hit(13, 2, 'breath', 1.0, f0=415, f1=440, length=.20).hit(13, 2.5, 'breath', 1.0, f0=440, f1=466, length=.20).hit(13, 3, 'eek', .9, f=1760, length=.50, gain=-3)
    air.hit(15, .5, 'eek', .9, f=1865, length=.62, rate=23, gain=-3).hit(15, 1.75, 'pip', .9, gain=-1).hit(15, 2, 'pfff', .9, f0=1480, f1=330, length=.56, loops=1.0, flutter=44, gain=1)

    # left hand and tuba: two to the bar, and two more
    prev = None
    nx = {}
    seq_ = ha + hb + hc
    for i, (bar_, beat, c, dur) in enumerate(seq_):
        b = bassnote(c, 'Eb2')
        r_ = bassnote(c.split('/')[0], 'Eb2')
        five = r_ + 7 if r_ + 7 <= 48 else r_ - 5
        if 'dim' in c:
            five = r_ + 6
        prev = chord(c, 'Eb4', prev, 3)
        if bar_ in (7, 15):
            tb.note(bar_, 0, b, .45, 1.0)
            lh.note(bar_, 0, [b, b + 12] + prev, .4, .95)
            continue
        hold = (bar_ in (1, 3, 5, 12, 13))      # leave the second half to the lungs
        for q in range(int(dur)):
            p = (b if q % 2 == 0 else five)
            if hold and q >= 2:
                continue
            tb.note(bar_, beat + q, p, .42, .95 if q % 2 == 0 else .8)
            lh.note(bar_, beat + q, [p, p + 12], .3, .8 if q % 2 == 0 else .66)
            lh.note(bar_, beat + q + .5, prev, .22, .7)
            if 8 <= bar_ < 12:
                bjo.strum(bar_, beat + q + .5, [x + 12 for x in prev], .16, .7, spread=.006).strum(bar_, beat + q + .75, [x + 12 for x in prev], .12, .45, spread=.005, up=True)
        if hold:                                # just the tuba, waiting politely
            tb.note(bar_, 2, b, .3, .7).note(bar_, 3, b, .3, .7)
    tb.seq(7, 'r/3.5 Bb1/.5!*', 1.0)
    tb.seq(15, 'r/3 Bb2/.25!* r/.25 Bb1/.5!*', 1.0)
    lh.seq(15, 'r/3 Bb3+D4+Ab4/.25* r/.25 Bb3+D4+Ab4/.25* r/.25', .8)

    # the small drummer, braver with every round
    kk, ss = 'x...x...x...x...', '..x...x...x...x.'
    d.pat(0, 1, k=kk, s=ss, w='x..x..x.....x.x.')
    d.pat(1, 1, k='x...x...o...o...', s='..x...X.........', w='x..x..x.........')
    d.pat(2, 1, k=kk, s=ss, w='x..x..x.....x.x.', h='..x...x...x...x.')
    d.pat(3, 1, k='x...x...o...o...', s='..x...X.........', w='x..x..x.........', h='..x...x.........')
    d.pat(4, 1, k=kk, s=ss, w='x..x..x..x..x.x.', v='.o..o..o....o..o', h='x.x.x.x.x.x.x.x.')
    d.pat(5, 1, k='x...x...o...o...', s='..x...X.........', w='x..x..x.........', v='.o..o......x.x.x', h='x.x.x.x.........')
    d.pat(6, 1, k=kk, s='..x...x.xoxoxxxX', w='x..x..x.xxxxxxxx', v='.o..o..o........', r='........ooooxxxx')
    d.pat(7, 1, k='X.............x.', r='X.............x.')
    d.pat(8, 4, k='x.......x.......', s='..x...x...x...x.', h='x.oxx.oxx.oxx.ox', v='......x.......x.')
    d.pat(11, 1, r='..........ooxxxX')
    d.pat(12, 1, k='x...x...o...o...', s='..x...X.........', w='x..x..x.........', h='x.x.x.x.........', r='..o...x.........')
    d.pat(13, 1, k='x...x...o...o...', s='..x...X.........', w='x..x..x.........', h='x.x.x.x.........', r='..o...x.........')
    d.pat(14, 1, k=kk, s=ss, w='x..x..x.x..x..x.', h='xoxoxoxoxoxoxoxo', r='..o...x...o.xxxX')
    d.pat(15, 1, k='X...........x.x.', r='X...........xxxX')
    d.hit(0, 0, 'p', .6).hit(7, 0, 'p', .8).hit(7, 3.5, 'p', .7).hit(8, 0, 'p', .5, pan=-.3).hit(15, 0, 'p', .9)
    return s


def sting():
    """Up, up, up, tied with a knot. Ta-daa."""
    s = Song('balloon', bpm=104, beats=4, seconds=1.45, key=KEY, lufs=-12.5)
    s.space(main='studio', room='room')
    h = s.track('piano', 'upright', level=0, rev=.12)
    h.seq(0, 'G5/.125! Ab5/.125 A5/.125 Bb5/.25 C6/.125 D6/.25* Eb5+G5+Bb5+Eb6/1.4!', .95, leg=1)
    h.seq(0, 'r/.75 Bb2+Bb3+D4+Ab4/.25* Eb2+Eb3+G3+Bb3+Eb4/1.4!', .95)
    t = s.track('tuba', 'tuba', level=-2, rev=.08, fx=[drive(1.7, .5)])
    t.seq(0, 'r/.75 Bb1/.25* Eb2/1.2!', 1.0)
    c = s.track('clarinet', 'licorice', level=-4, pan=.2, rev=.18, early=.01)
    c.seq(0, 'Bb4/.25 ~Eb5/.25 ~G5/.25 ~Bb5/.25 ~G6/1.3!', .85, leg=1)
    d = s.drums(level=-3, rev=.12)
    for i in range(4):
        d.hit(0, .25 * i, 'snare', .4 + .12 * i, gain=-3)
    d.hit(0, 1, 'k', 1).hit(0, 1, 'splash', .9).hit(0, 1, 'snare', .9, gain=-3).hit(0, 1.75, 'pip', .9, gain=3, f=1245).hit(0, .75, 'woodblock', .8).hit(0, .5, 'woodblock', .7)
    return s


def react():
    """Let go of the end."""
    s = Song('balloon', bpm=104, beats=4, seconds=.9, key=KEY, lufs=-14)
    s.space(main='studio')
    d = s.drums(level=0, rev=.10, human=(0, .02))
    d.hit(0, 0, 'pfff', 1.0, f0=1760, f1=392, length=.78, loops=1.6, flutter=46, gain=3).hit(0, 1.38, 'pip', .9, gain=0, f=830)
    return s
