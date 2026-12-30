"""Personal Cloud: a tango for one person and one very small storm.
A  bandoneon stamps its foot   A2  violin takes offence an octave higher   B  D major: the rain stops, birds, the violin sings and everyone is nice for eight seconds
C  it is back; the last chord of every tango goes 'chan, chan', and here the thunder has the second one
"""
from kit import *

KEY = 'D harmonic_minor'
A = 'Dm | Gm6 | A7 | Dm A7'
A2 = 'Dm | Gm6 | Bb A7 | Dm A7'
B = 'D | B7 | Em | A7'
C = 'Dm | Gm6 | Bb A7 | Dm A7'

HOOK = '''D5/.75!* D5/.75* F5/.5* E5/.5! ~D5/.25 ~C#5/.25 D5/.5* r/.5 | Bb4/.75!* Bb4/.75* D5/.5* G5/.5! ~F5/.25 ~E5/.25 D5/.5* r/.5 |
          E5/.75!* E5/.75* G5/.5* Bb5/1! ~A5/.5 G5/.5* | F5/.5* E5/.5* D5/.5!* r/.5 C#5/.75! ~E5/.25 A4/.5* r/.5'''
HIGH = '''D6/.75!* D6/.75* F6/.5* E6/.5! ~D6/.25 ~C#6/.25 D6/.5* r/.5 | Bb5/.75!* Bb5/.75* D6/.5* G6/.5! ~F6/.25 ~E6/.25 D6/.5* r/.5 |
          D6/1.5! ~C6/.25 ~Bb5/.25 A5/.5!* G5/.5* E5/.5* C#5/.5* | F5/.5* E5/.5* D5/.5!* r/.5 C#5/.25! ~D5/.25 ~E5/.25 ~G5/.25 A5/.5!* r/.5'''
SUN = '''F#5/1.5! ~E5/.5 ~F#5/.5 ~D6/1.5! | ~C#6/.5 ~B5/1! ~A5/.5 ~F#5/1.5 r/.5 | G5/1.5! ~F#5/.5 ~G5/.5 ~E6/1.5! | ~D6/.5 ~C#6/1! ~B5/.5 ~A5/1_ r/1'''
SUN2 = '''D5/1.5! ~C#5/.5 ~D5/.5 ~F#5/1.5 | ~F#5/1.5! ~F#5/.5 ~D#5/1.5 r/.5 | E5/1.5! ~D#5/.5 ~E5/.5 ~G5/1.5 | ~G5/1.5! ~G5/.5 ~E5/1_ r/1'''
BACK = '''D5/.75!* D5/.75* F5/.5* E5/.5! ~D5/.25 ~C#5/.25 D5/.5* r/.5 | Bb4/.75!* Bb4/.75* D5/.5* G5/.5! ~F5/.25 ~E5/.25 D5/.5* r/.5 |
          F5/.25!* G5/.25* A5/.25* Bb5/.25* D6/.5!* Bb5/.5* A5/.25!* G5/.25* E5/.25* C#5/.25* G5/.5!* E5/.5* | F5/.5* E5/.5* D5/.5!* r/.5 C#5/.75!* r/1.25'''


@phrase_inst
def bandoneon(ph, rng, a=.010, r=.045, dip=.5, vib=5, bite=1.0, swell=.10, high=.55):
    """Square box, two reeds an octave apart and no tremolo; every note starts with a knee under the bellows."""
    f, A_, l = curves(ph, rng, glide=.004, a=a, r=r, dip=dip, dipw=.010, vib=vib, vib_rate=5.6, vib_delay=.3, drift_c=2, sag=-swell, accent=.45 * bite)
    n = len(f)
    c = 6000 * (.35 + .65 * np.clip(A_, 0, 1.2))
    x = osc('reed', f, cut=c, res=.8, poles=2, phase=rng.uniform()) + high * osc('pulse22', f * 2.0008, cut=c * 1.3, res=.8, poles=2, phase=rng.uniform())
    k = noise(n, rng, 500, 2600) * np.exp(-tt(n) / .008) * .7 * bite          # buttons and bellows
    y = body(x * A_, ((520, 5, 1.8), (1150, 6, 1.8), (2450, 7, 1.7), (4200, 3, 2)), hpf=150, lpf=7000)
    return y * .55 + k * ph[0][3]


@sound
def knock(vel, rng, f=190, ring=.06):
    """Knuckles on the back of a double bass."""
    n = ns(.26)
    t = tt(n)
    x = modal(np.array([1, 1.62, 2.47, 3.6, 5.1]) * f, [1, .9, .6, .45, .25], np.array([1.6, 1.2, .9, .6, .4]) * ring * 2, n)
    x += noise(n, rng, 500, 3200) * np.exp(-t / .004) * .9
    return shape_sat(x * vel, 1.6, .1) * np.clip(t / .0006, 0, 1) * gate(n, .2, .05)


@sound
def rasp(vel, rng, length=.13, f=740):
    """The violinist scratches behind the bridge: 'the cicada'."""
    n = ns(length + .03)
    t = tt(n)
    u = np.clip(t / length, 0, 1)
    p = np.cumsum(115 * (1 + .25 * u)) / SR
    x = np.diff(np.floor(p), prepend=0) * 6 + noise(n, rng, 1500, 7000) * .5
    return body(x, ((f, 16, 6), (f * 2.3, 16, 6), (f * 4.1, 14, 6)), hpf=400, lpf=8000) * np.sin(np.pi * u ** .6) ** .8 * vel


@sound
def storm(vel, rng, length=1.7, crack=1.0, roll=1.0):
    """A very small cloud's biggest thunder: rip, boom, roll; enough middle for a phone."""
    n = ns(length)
    t = tt(n)
    x = noise(n, rng, 1200, 8500) * (np.exp(-t / .010) + .6 * np.exp(-((t - .045) / .012) ** 2) + .45 * np.exp(-((t - .10) / .02) ** 2)) * 1.4 * crack
    x += noise(n, rng, 220, 1500) * np.exp(-t / .13) * 1.5
    r_ = noise(n, rng, 70, 620) * (.25 + .75 * np.abs(drift(n, rng, 9))) * np.clip(t / .05, 0, 1) * np.exp(-t / (length * .33)) * 2.2 * roll
    x += r_
    y = np.stack([x + .5 * np.roll(r_, 1500), x + .5 * np.roll(r_, 2600)], 1)
    return shape_sat(y * vel, 1.8, .1) * gate(n, length - .25, .22)[:, None]


@sound
def chirp(vel, rng, f=2794, notes=((0, 1.0, 1.22, .06), (.09, 1.26, 1.0, .05), (.16, 1.12, 1.45, .08))):
    """Somebody is happy about the weather."""
    n = ns(max(q[0] + q[3] for q in notes) + .04)
    out = np.zeros(n)
    for t0, a, b, ln in notes:
        m = ns(ln)
        u = tt(m) / ln
        p = np.cumsum(f * (a + (b - a) * u ** .8) * (1 + .025 * np.sin(TWO_PI * 40 * tt(m)))) / SR
        k = ns(t0)
        out[k:k + m] += (np.sin(TWO_PI * p) + .15 * np.sin(2 * TWO_PI * p)) * np.sin(np.pi * u ** .7) ** .8
    return out * vel


def loop():
    s = Song('cloud', bpm=120, beats=4, bars=16, key=KEY, title='Personal Cloud')
    s.space(main='studio', room='room', far='hall')
    s.master(thr=-17, ratio=2.0, drive=1.2, eq=((320, -1.5, .9), (3200, -1.5, .8), (8000, 4, .7)))
    for b, n_ in ((0, 'A'), (4, 'A2'), (8, 'B'), (12, 'C')):
        s.section(b, n_)
    ha, ha2, hb, hc = (s.harmony(x, i * 4) for i, x in enumerate((A, A2, B, C)))

    ban = s.track('bandoneon', 'bandoneon', level=0, pan=-.14, rev=.14, role='lead', early=.005)
    ban2 = s.track('bellows', 'bandoneon', level=-7, pan=-.34, rev=.12, space='room', bite=.8, high=.3, early=.005)
    vln = s.track('violin', 'violin', level=0, pan=.22, rev=.20, role='lead', a=.030, r=.07, glide=.07, vib=28, dip=.4, early=.014)
    vl2 = s.track('violin2', 'violin', level=-7, pan=.42, rev=.25, space='far', a=.05, vib=22)
    pno = s.track('piano', 'piano', level=-6, pan=.10, rev=.10, space='room', bright=5200)
    bass = s.track('bass', 'upright_bass', level=-1.5, rev=.05, space='room', role='bass', fx=[drive(1.9, .55)])
    r_ = s.bed('rain', rain, level=-16)
    r_.auto([(0, 1), (3.5, 1), (7, 0), (8, -9), (8.6, -34), (11, -34), (12, -2), (13, 1), (16, 1)])
    w = s.drums('wood', level=-3.5, rev=.10, space='room')
    w.voice('K', 'knock', gain=2, f=150, ring=.09).voice('n', 'knock', gain=0, f=265, pan=.2).voice('t', 'knock', gain=-2, f=420, ring=.035, pan=-.3).voice('z', 'rasp', gain=1, pan=.42)
    fx_ = s.drums('sky', level=.5, rev=.12, role='fx', human=(1, .03))
    bird = s.drums('birds', level=-14, rev=.25, role='fx')

    # the grudge
    ban.auto([(0, 1.5), (3.95, 1.5), (4, 0), (16, 0)])
    ban.seq(0, HOOK, .9)
    ban.seq(0, HOOK, .5, tr=-12)
    vln.seq(4, HIGH, .85)
    vln.seq(3, 'r/3 A5/.25 ~B5/.25 ~C#6/.5', .7)
    ban.seq(4, '''A4+D5+F5/.5!* r/1 A4+D5+F5/.5!* r/.5 A4+D5+F5/.5* r/1 | Bb4+D5+E5/.5!* r/1 Bb4+D5+E5/.5!* r/.5 Bb4+D5+E5/.5* r/1 |
                  F4/.5 ~Bb4/.5 ~D5/1! G4/.5* E4/.5* C#4/.5* E4/.5* | A4+D5+F5/.5* G4+C#5+E5/.5* F4+A4+D5/.5!* r/.5 E4+G4+C#5/1!^ r/1''', .72)
    ban.seq(12, BACK, .95)
    ban.seq(12, BACK, .6, tr=-12)
    vln.seq(12, BACK, .9, tr=12)
    # the sun
    vln.seq(8, SUN, .85, a=.055, vib=32, dip=.2)
    vl2.seq(8, SUN2, .6)
    ban2.seq(8, '''r/.5 F#4+A4+D5/1 F#4+A4+D5/.5* r/.5 F#4+A4+D5/1 F#4+A4+D5/.5* | r/.5 F#4+A4+D#5/1 F#4+A4+D#5/.5* r/.5 F#4+A4+D#5/1 F#4+A4+D#5/.5* |
                   r/.5 G4+B4+E5/1 G4+B4+E5/.5* r/.5 G4+B4+E5/1 G4+B4+E5/.5* | r/.5 G4+A4+C#5/1 G4+A4+C#5/.5* r/2''', .6)
    ban.seq(11, 'r/3 C#4+E4/.25!* D4+F4/.25!* E4+G4/.25!* G4+Bb4/.25!*', .8)      # look who is here

    # piano: marcato, then a softer left foot
    prev = None
    for bar_, beat, c, dur in ha + ha2 + hc:
        b = bassnote(c, 'D2')
        prev = chord(c, 'D4', prev, 3)
        if bar_ in (15,):
            continue
        for q in range(int(dur)):
            k = beat + q
            pno.note(bar_, k, [b, b + 12] if k in (0, 2) else [b + 12], .30, .9 if k in (0, 2) else .6)
            pno.note(bar_, k, prev, .24, .85 if k in (0, 2) else .62)
        if bar_ >= 12:
            pno.note(bar_, beat + dur - .5, [prev[-1], prev[-1] + 12], .2, .6)
    for bar_, beat, c, dur in hb:
        v = chord(c, 'A4', None, 3)
        for i, j in enumerate((0, 1, 2, 3, 2, 1, 2, 3)):
            if bar_ == 11 and i >= 5:
                break
            pno.note(bar_, i * .5, (v + [v[0] + 12])[j], .5, .62 if i % 4 == 0 else .45)
    # bass: two heavy feet, each dragged in from below
    for bar_, beat, c, dur in ha + ha2 + hc[:-2]:
        b = bassnote(c, 'D2')
        five = b - 5 if b - 5 >= 28 else b + 7
        if dur == 4:
            bass.note(bar_, 0, b, .8, .95).note(bar_, 1, b, .35, .6).note(bar_, 2, five, .8, .85).note(bar_, 3, five, .3, .55)
        else:
            bass.note(bar_, beat, b, .8, .92).note(bar_, beat + 1, b, .35, .65)
        for i in range(3):                  # arrastre
            bass.note(bar_, beat - .27 + i * .09, b - 3 + i, .09, .4 + .1 * i, _raw=True)
    bass.seq(8, 'D2/1.5! A2/.5 D3/1! A2/1 | B2/1.5! F#2/.5 B2/1! F#2/1 | E2/1.5! B2/.5 E3/1! B2/1 | A2/1.5! E2/.5 A2/1! r/1', .85)
    # chan ... and the rest is weather
    bass.seq(15, 'D2/.5* C#2/.5* D2/.5!* r/.5 A2/.6!* r/1.4', 1.0)
    pno.note(15, 0, ['D3', 'A3', 'D4', 'F4'], .2, .8).note(15, .5, ['C#3', 'A3', 'C#4', 'E4'], .2, .75).note(15, 1, ['D3', 'A3', 'D4', 'F4'], .3, .95)
    pno.note(15, 2, ['A1', 'A2', 'G3', 'C#4', 'E4', 'A4'], .4, 1.05)
    ban2.seq(0, 'A3+D4+F4/.4!* r/1.6 A3+D4+F4/.4!* r/1.6 | Bb3+D4+E4/.4!* r/1.6 Bb3+D4+E4/.4!* r/1.6 | G3+C#4+E4/.4!* r/1.6 G3+C#4+E4/.4!* r/1.6 | r/4', .7)

    # knuckles
    w.pat(0, 3, K='x.......x.......', n='......x.......x.', t='..xo..xo..xo..xo')
    w.pat(3, 1, K='x...x...x.......', n='..x...x.....x.xx', t='..xo..x.........')
    w.pat(4, 3, K='x.......x.......', n='......x.......x.', t='x.xox.xox.xox.xo', z='....x.......x...')
    w.pat(7, 1, K='x...x...x.......', n='..x...x.....x.xx', t='x.xox.x.........', z='....x...........')
    w.pat(8, 3, K='x.....x.x.......', t='..o...o...o...o.', n='............o...')
    w.pat(11, 1, K='x.....x.....x...', n='............xxxX', t='..o...o.........')
    w.pat(12, 3, K='x.....x.x.....x.', n='......x.....x.x.', t='xoxoxoxoxoxoxoxo', z='....x..x....x..x')
    w.pat(15, 1, K='x...x...X.......', n='x.x.x...X.......', t='..o...x.........')
    fx_.hit(15, 3, 'storm', 1.0, length=1.5, gain=0).hit(8, 0, 'storm', .3, length=1.2, crack=.0, gain=-12, pan=-.5)
    for b, q, f, p in ((8, 1.5, 2794, .5), (8, 3.5, 3136, -.5), (9, 2.5, 2794, .6), (9, 3.25, 2349, -.6), (10, 1.5, 3136, -.4), (10, 3, 2794, .5), (11, 1.5, 3136, .5)):
        bird.hit(b, q, 'chirp', .8, f=f, pan=p)
    return s


def sting():
    """Lightning first, then the band pretends it was on purpose."""
    s = Song('cloud', bpm=120, beats=4, seconds=1.5, key=KEY, lufs=-12.5)
    s.space(main='studio', room='room')
    b = s.track('bandoneon', 'bandoneon', level=0, rev=.16, early=.005)
    b.seq(0, 'A4/.25!* C#5/.25* E5/.25* G5/.25* A4+C#5+G5/.5!* r/.25 A4+D5+F5+A5/1.1!', .95, leg=1)
    v = s.track('violin', 'violin', level=-2, pan=.25, rev=.2, a=.02, early=.014)
    v.seq(0, 'A5/.25! ~C#6/.25 ~E6/.25 ~G6/.25 A6/.5!* r/.25 D6/1.1!', .9, leg=1)
    p = s.track('piano', 'piano', level=-2, rev=.12)
    p.note(0, 1, ['A1', 'A2', 'G3', 'C#4', 'E4'], .4, 1.0).note(0, 1.75, ['D2', 'D3', 'A3', 'D4', 'F4'], 1.0, 1.05)
    u = s.track('bass', 'upright_bass', level=-3, rev=0, fx=[drive(1.9, .5)])
    u.note(0, 1, 'A2', .4, 1).note(0, 1.75, 'D2', 1, 1)
    d = s.drums(level=-3, rev=.12)
    d.hit(0, 0, 'storm', .7, length=.9, roll=.5, gain=-2).hit(0, 1, 'knock', 1, gain=2, f=150).hit(0, 1.75, 'knock', 1, gain=4, f=150)
    return s


def react():
    """Crack. Chan!"""
    s = Song('cloud', bpm=120, beats=4, seconds=.9, key=KEY, lufs=-14)
    s.space(main='studio')
    d = s.drums(level=0, rev=.12, human=(0, .02))
    d.hit(0, 0, 'storm', 1.0, length=.88, gain=3)
    b = s.track('bandoneon', 'bandoneon', level=0, rev=.12, early=.005)
    b.seq(0, 'r/.7 A3+D4+G#4+B4+F5/.75!*', 1.0)
    p = s.track('piano', 'piano', level=-3, rev=.1)
    p.note(0, .7, ['D2', 'D3', 'A3'], .5, 1.0)
    return s
