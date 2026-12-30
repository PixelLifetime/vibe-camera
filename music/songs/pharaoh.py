"""Cobra on Duty: a reed flute sways round one note, and the bass is the snake: it sways back.
A  ney calls, 808 answers with the same wiggle   A2  oud picks the tune, ney answers from above   B  the procession: low brass, very dignified, and a camel who is not
E with a low second and a high third; the darbuka runs in double time over half-time drums. The tune is ours.
"""
from kit import *
from kit import _membrane

KEY = 'E phrygian_dominant'
A = 'E | F | E | Dm E'
B = 'F | E | Dm | F E'

HOOK = '''B5/.75! ~C6/.25 ~B5/.25 ~A5/.25 ~B5/.75 ~G#5/.5 r/.25 F5/.25 ~G#5/.25 ~A5/.5 | C6/.75! ~D6/.25 ~C6/.25 ~A5/.25 C6/.5!* r/2 |
          B5/.5! ~C6/.25 ~D6/.25 ~E6/1.5! ~D6/.25 ~C6/.25 ~D6/.25 ~C6/.25 ~B5/.25 ~A5/.25 | A5/.5! ~B5/.25 ~A5/.25 ~G#5/.25 ~A5/.25 ~F5/.5 E5/.5!* r/1.5'''
PICK = '''B4/.25! B4 B4 C5 B4! A4 B4 B4 B4! G#4 G#4 r F4! G#4 A4 A4 | C5/.25! C5 C5 D5 C5! A4 C5/.5!* r/2 |
          B4/.25! B4 C5 D5 E5! E5 E5 E5 E5! E5 D5 C5 D5! C5 B4 A4 | A4/.25! A4 B4 A4 G#4! A4 F4 F4 E4/.5!* r/1.5'''
MARCH = '''C4/1.5! ~D4/.25 ~C4/.25 A3/1! F3/1 | B3/1.5! ~C4/.25 ~B3/.25 G#3/1! E3/1 |
           A3/1.5! ~B3/.25 ~A3/.25 F3/1! D3/1 | C4/1! ~D4/.5 ~C4/.5 B3/.5!* G#3/.5* E3/.5!* r/.5'''


@phrase_inst
def ney(ph, rng, vib=30, breath=.20, a=.045, r=.09, dip=.25, glide=.075, scoop=.9):
    """End-blown reed: half tone, half desert. Slides between notes, slow wide vibrato, air that follows the pitch."""
    f, A_, l = curves(ph, rng, glide=glide, a=a, r=r, dip=dip, dipw=.02, vib=vib, vib_rate=4.7, vib_delay=.16, vib_in=.3, scoop=scoop, scoop_t=.035, drift_c=8)
    n = len(f)
    x = osc((1, .62, .30, .16, .07, .05, .03), f, cut=np.minimum(f * (2 + 7 * A_), 13000), res=.75, poles=2) * A_ * (1 + .14 * l)
    fm = float(np.median(f))
    nz = noise(n, rng, fm * .85, min(fm * 1.25, 9000)) * .8 + noise(n, rng, min(fm * 1.8, 6000), min(fm * 5, 12000)) * .8
    nz *= A_ * breath * (1 + .35 * drift(n, rng, 9)) * (1 + 1.8 * np.exp(-tt(n) / .04))
    return x + nz


@inst
def oud(f, dur, vel, rng, **p):
    """Fretless, short-necked, double gut courses, struck with a feather."""
    a = dict(beta=.12, t60=1.0, t60hi=.17, bright=3400, det=(-3, 3), peaks=((135, 5, 3), (270, 5, 3), (540, 5, 2.5), (1150, 3, 2), (2300, 5, 1.4)),
             hpf=85, lpf=6500, thump=.15, thumpf=140, nz=.20, nzf=(1500, 5500), rel=.07)
    a.update(p)
    return string(f, dur, vel, rng, **a)


@phrase_inst
def cobra(ph, rng, a=.003, r=.06, glide=.10, t60=1.8, grit=3.0):
    """Tuned low drum that slides like a snake; the grit is what a phone can hear."""
    f, A_, _ = curves(ph, rng, glide=glide, a=a, r=r, dip=0, vib=0, drift_c=0, sag=0)
    n = len(f)
    e, k_ = np.zeros(n), np.zeros(n)
    for i, (t0, d, m, v) in enumerate(ph):
        k = ns(t0) if t0 > 0 else 0
        e[k:] = np.maximum(e[k:], (1 if i == 0 else .85) * np.exp(-6.908 * tt(n - k) / t60))
        if i == 0:
            k_[k:] = 1.8 * np.exp(-tt(n - k) / .012)
    x = np.sin(TWO_PI * np.cumsum(f * (1 + k_)) / SR) * e * A_
    z = body(shape_sat(x * 3, 6.0, .8), ((480, 8, 1.2), (950, 9, 1.3), (1700, 5, 1.5)), hpf=280, lpf=3000)
    return body(shape_sat(x, grit, .25) + .62 * z * (.5 + .5 * np.exp(-tt(n) / .3)), ((170, 3, 1.2),), hpf=34, lpf=3600)


@sound
def dum(vel, rng, f=98):
    """Darbuka, middle of the skin."""
    n = ns(.40)
    t = tt(n)
    x = _membrane(f, n, .55, .018, .095, (1, 1.6, 2.35, 3.3), (1, .55, .35, .2)) + noise(n, rng, 300, 2400) * np.exp(-t / .007) * .7 * vel
    return shape_sat(x * (.35 + .65 * vel), 2.0, .1) * gate(n, .3, .08)


@sound
def tek(vel, rng, f=610, ring=.055):
    """Darbuka, the rim: glassy and proud. Lower vel and ring for the left hand's 'ka'."""
    n = ns(.16)
    t = tt(n)
    x = modal(np.array([1, 1.72, 2.63, 3.9]) * f * (1 + rng.normal(0, .008)), [1, .85, .6, .35], np.array([1, .8, .6, .4]) * ring * 2, n)
    return shape_sat((x + noise(n, rng, 2000, 8500) * np.exp(-t / .006) * 1.1) * vel, 1.7) * np.clip(t / .0006, 0, 1)


@sound
def zill(vel, rng, f=2480, t60=.42):
    """Two small brass cymbals on two fingers."""
    n = ns(.5)
    R = np.array([1, 1.004, 1.53, 1.536, 2.18, 2.77, 3.4])
    x = modal(f * R, [1, .8, .8, .6, .5, .35, .2], t60 * np.array([1, 1, .8, .8, .5, .35, .25]), n, rng.uniform(0, 1, 7))
    return x * vel * np.clip(tt(n) / .0007, 0, 1) * gate(n, .42, .06)


@sound
def hiss(vel, rng, length=.55, rattle=1.0):
    """Hood open: a long 's' that leans forward, and the tail end's opinion."""
    n = ns(length + .06)
    t = tt(n)
    u = np.clip(t / length, 0, 1)
    e = np.sin(np.pi * u ** .55) ** .8
    s_ = noise(n, rng, 3600, 9500, 2) * e * (1 + .25 * drift(n, rng, 30))
    x = np.stack([s_, np.roll(s_, 40)], 1)
    if rattle:
        t0 = .04
        while t0 < length:
            k, m = ns(t0), ns(.018)
            y = noise(m, rng, 2200, 6500) * np.exp(-tt(m) / .0035)
            if k + m < n:
                x[k:k + m] += pan2(y, .45 * math.sin(t0 * 40)) * rattle * 1.6 * math.sin(math.pi * min(1, t0 / length)) ** .5
            t0 += 1 / (26 + 22 * t0 / length)
    return x * vel * gate(n, length, .05)[:, None]


@sound
def camel(vel, rng, f=118, length=.42):
    """'Hrrrnnk.' Dignity is relative."""
    n = ns(length + .04)
    t = tt(n)
    u = np.clip(t / length, 0, 1)
    p = f * (1 + .55 * np.sin(np.pi * u ** .8) - .25 * u) * (1 + .03 * drift(n, rng, 40))
    flap = .5 + .5 * np.sin(TWO_PI * np.cumsum(24 + 10 * u) / SR)
    x = osc('pulse14', p, cut=6500, poles=2) * (.4 + .6 * flap) + noise(n, rng, 500, 3000) * .18 * flap
    lo, hi = body(x, ((430, 14, 3), (980, 12, 4), (2300, 9, 4)), hpf=170, lpf=4200), body(x, ((720, 14, 3), (1500, 13, 4), (2600, 9, 4)), hpf=170, lpf=4800)
    w = np.sin(np.pi * u) ** 1.2
    return (lo * (1 - w) + hi * w) * np.sin(np.pi * u ** .6) ** .6 * vel



def loop():
    s = Song('pharaoh', bpm=92, beats=4, bars=12, key=KEY, title='Cobra on Duty')
    s.space(main='plate', room='room', far='hall')
    s.delay(time=.75, fb=.32, lpf=3800)
    s.master(thr=-17, ratio=2.0, drive=1.25, eq=((320, -1.5, .9), (2600, 2, .8), (7500, 1, .7)))
    for b, n_ in ((0, 'A'), (4, 'A2'), (8, 'B')):
        s.section(b, n_)
    ha, ha2, hb = (s.harmony(x, i * 4) for i, x in enumerate((A, A, B)))

    fl = s.track('ney', 'ney', level=0, pan=-.08, rev=.30, dly=.14, role='lead', early=.020)
    ou = s.track('oud', 'oud', level=.5, pan=.22, rev=.14, space='room', role='lead')
    lowb = s.track('brass', 'low_brass', level=.5, rev=.20, space='far', role='lead', voices=5, hard=1.1)
    br2 = s.track('brass_hi', 'brass', level=-6, pan=.1, rev=.22, space='far', voices=4, hard=.8)
    bass = s.track('bass', 'cobra', level=-.5, rev=0, role='bass')
    drone = s.track('drone', 'strings', level=-14, rev=.25, voices=5, a=.3, r=.4, cut=2200)
    d = s.drums(level=-1.5, rev=.08, space='room', human=(2, .06))
    d.voice('k', 'kick_808', gain=-1, decay=.13).voice('s', 'snare_trap', gain=-1).voice('x', 'clap', gain=-2).voice('h', gain=-1, pan=.22, decay=.032).voice('o', gain=-1, pan=.22, decay=.12)
    d.voice('D', 'dum', gain=-1, pan=-.12).voice('T', 'tek', gain=1, pan=.12).voice('a', 'tek', gain=-2, pan=-.3, f=520, ring=.03)
    d.voice('z', 'zill', gain=1, pan=.45).voice('y', 'zill', gain=0, pan=-.45, f=2790)
    fx_ = s.drums('fx', level=-3, rev=.18, role='fx')

    ou.auto([(0, 0), (3.6, 0), (4, 1.5), (7.9, 1.5), (8, -1), (12, 0)])
    # A: the call, and the snake below that answers with the same sway
    fl.seq(0, HOOK, .85)
    ou.seq(0, 'E3+B3/.5!* r/1 E3/.25 F3/.25 G#3/.5* r/1.5 | F3+C4/.5!* r/3.5 | E3+B3/.5!* r/1 E3/.25 F3/.25 G#3/.5* r/1.5 | D3+A3/.5!* r/1.5 E3/.5!* E4/.25! F4/.25 G#4/.25 A4/.25', .7)
    # A2: the oud has it; the ney looks down from the balcony
    ou.seq(4, PICK, .9)
    fl.seq(4, '''r/4 | r/2 C6/.5! ~D6/.25 ~C6/.25 ~B5/.25 ~C6/.25 ~A5/.5 | r/4 | r/2.5 E5/.25 ~F5/.25 ~G#5/.25 ~A5/.25 ~B5/.25 ~C6/.25''', .8)
    # B: the procession
    lowb.seq(8, MARCH, .9)
    lowb.seq(8, MARCH, .75, tr=-12)
    br2.seq(11, 'r/2 E4+G#4+B4/.5!* E4+G#4/.5* E4+G#4+B4/.5!* r/.5', .9)
    fl.seq(8, '''r/2 F6/.25! ~E6/.25 ~D6/.25 ~C6/.25 ~A5/.75 r/.25 | r/2 E6/.25! ~D6/.25 ~C6/.25 ~B5/.25 ~G#5/.75 r/.25 |
                 r/2 D6/.25! ~C6/.25 ~B5/.25 ~A5/.25 ~F5/.25 ~A5/.25 ~B5/.25 ~C6/.25 | r/4''', .72)
    ou.seq(8, """C5/.25! C5 C5 C5 C5 C5 D5 C5 A4! A4 A4 A4 F4! F4 F4 F4 | B4/.25! B4 B4 B4 B4 B4 C5 B4 G#4! G#4 G#4 G#4 E4! E4 E4 E4 |
                 A4/.25! A4 A4 A4 A4 A4 B4 A4 F4! F4 F4 F4 D4! D4 D4 D4 | C5/.25! C5 C5 C5 D5 D5 C5 C5 B4/.5!* G#4/.5* E4/.5!* r/.5""", .62)
    for b, p in ((0, ['E4', 'B4']), (4, ['E4', 'B4']), (6, ['E4', 'B4'])):
        drone.note(b, 0, p, 3.9, .6)

    # the snake
    bass.seq(0, '''E2/1.5! r/.25 E2/.5 r/.25 E2/.5 ~B2/.5 ~E2/.5 | F2/1.25! r/.75 F3/.5! ~G#3/.25 ~F3/.25 ~E3/.25 ~F3/.25 ~C3/.5 |
                   E2/1.5! r/.25 E2/.5 r/.25 E2/.5 ~G#2/.5 ~E2/.5 | D2/1.5! r/.5 E2/.5!* E2/.5 ~E3/1''', .92)
    bass.seq(4, '''E2/1.25! r/.25 E2/.5 r/.25 E2/.25 E2/.75 ~F2/.25 ~E2/.5 | F2/1.25! r/.25 F2/.5 F2/.75! ~A2/.25 ~F2/.25 ~E2/.25 ~F2/.5 |
                   E2/1.25! r/.25 E2/.5 r/.25 E2/.25 E2/.75 ~F2/.25 ~G#2/.5 | D2/1.25! r/.25 A2/.5 E2/.5!* r/.5 E3/.5! ~B2/.5''', .92)
    bass.seq(8, '''F2/1.25! r/.25 F2/.5 F2/1! ~A2/.5 ~C3/.5 | E2/1.25! r/.25 E2/.5 E2/1! ~G#2/.5 ~B2/.5 |
                   D2/1.25! r/.25 D2/.5 D2/1! ~F2/.5 ~A2/.5 | F2/1.25! r/.25 A2/.5 E2/.5!* E2/.5* E2/.5!* r/.5''', .95)

    # drums: half time below, village above
    d.pat(0, 1, D='x...x...x...x...', T='.x.x..x..x.x..x.', a='..o..o.oo...oo.o', k='x.......x.....x.', s='........x.......', h='x.x.x.x.x.x.x.x.', z='x...........x...')
    d.pat(1, 1, D='x...x...x...x...', T='.x.x..x..x.x..xx', a='..o..o.oo...oo..', k='x.....x.........', s='........x.......', h='x.x.x.x.x.x.x.x.', y='......x.........')
    d.pat(2, 1, D='x...x...x...x...', T='.x.x..x..x.x..x.', a='..o..o.oo...oo.o', k='x.......x.....x.', s='........x.......', h='x.x.x.x.x.x.x.x.', z='x...........x...')
    d.pat(3, 1, D='x...x...X.......', T='.x.x..x....x.xXX', a='..o..o.o..xxx.x.', k='x.......x.......', s='........x.......', h='x.x.x.x.x.......')
    d.pat(4, 3, D='x...x...x...x...', T='.x.x..x..x.x..x.', a='..o..o.oo...oo.o', k='x..x..x...x...x.', s='........X.......', x='........x.......', z='x..x..x..x..x.x.')
    d.pat(4, 3, h='xoxoxoxoxoxoxoxoxoxoxoxoxoxxxxxx', y='......x.......x.')
    d.pat(7, 1, D='x...x...X.......', T='.x.x..x....xxxXX', a='..o..o.o..xx....', k='x..x..x.x.......', s='........X.......', x='........x.......', h='xoxoxoxoxoxoxoxox...............')
    d.pat(8, 3, D='x...x...x...x...', T='.x.x..x..x.x..xx', k='X..x..x...x...x.', s='........X.......', x='........x.......', o='..x...x...x...x.', z='x..x..x.x..x..x.', y='x.......x.......')
    d.pat(8, 3, h='xoxoxoxoxoxoxoxoxoxoxoxoxxxxxxxx')
    d.pat(11, 1, D='x...x...X.x.X...', T='.x.x..x.X.X.X...', k='X..x....X.x.X...', s='........X.x.X...', x='........X.x.X...', h='xoxoxoxoxoxxxxxxx...............')
    d.hit(0, 0, 'c', .5, pan=.35, gain=-2).hit(8, 0, 'c', .8, pan=-.3)
    fx_.hit(8, 0, 'reverse_cymbal', .8, end=True, length=1.0, gain=-3).hit(11, 3.42, 'camel', 1.0, gain=5, pan=.25).hit(3, 3, 'hiss', .5, length=.5, gain=-7, pan=-.3)
    fx_.hit(7, 2.5, 'hiss', .5, length=.4, gain=-8, pan=.3)
    return s


def sting():
    """Curtain of sand, one curl of the flute, the hood opens."""
    s = Song('pharaoh', bpm=92, beats=4, seconds=1.5, key=KEY, lufs=-12.5)
    s.space(main='plate', room='room')
    f = s.track('ney', 'ney', level=0, rev=.25, early=.02)
    f.seq(0, 'E5/.125! ~F5/.125 ~G#5/.125 ~A5/.125 ~B5/.25 ~C6/.125 ~B5/1.2!', .95, leg=1)
    b = s.track('brass', 'low_brass', level=-1, rev=.2, hard=1.2)
    b.note(0, .75, ['E3', 'B3', 'E4', 'G#4'], 1.1, 1.0)
    o = s.track('oud', 'oud', level=-3, pan=.25, rev=.15)
    o.strum(0, .75, ['E3', 'B3', 'E4', 'G#4', 'B4'], 1.0, 1.0, spread=.014)
    c = s.track('bass', 'cobra', level=-1, rev=0)
    c.seq(0, 'r/.75 E3/.12! ~E2/1.1', 1.0)
    d = s.drums(level=-3, rev=.12)
    for q, k, v in ((0, 'dum', .9), (.125, 'tek', .6), (.25, 'tek', .8), (.5, 'dum', .8), (.625, 'tek', .8), (.75, 'dum', 1), (.75, 'zill', 1), (.75, 'snare_trap', .8), (1.25, 'zill', .8)):
        d.hit(0, q, k, v)
    d.hit(0, .75, 'c', .7)
    return s


def react():
    """Hsssss, rattle, and the floor drops."""
    s = Song('pharaoh', bpm=92, beats=4, seconds=.9, key=KEY, lufs=-14)
    s.space(main='studio')
    d = s.drums(level=0, rev=.12, human=(0, .03))
    d.hit(0, 0, 'hiss', 1.0, length=.52, gain=4)
    c = s.track('bass', 'cobra', level=-2, rev=0, glide=.30, t60=1.2)
    c.seq(0, 'r/.55 E4/.25! ~E2/.55', 1.0)
    d.hit(0, .55, 'zill', .8, gain=1).hit(0, .55, 'dum', .9)
    return s
