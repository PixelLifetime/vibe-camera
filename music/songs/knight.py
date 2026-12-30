"""Rusty Knight: a tavern dance for recorder, lute, hurdy-gurdy and forty pounds of armour that nobody oiled.
A  recorder hook, the hinge squeaks in every hole it leaves   A2  second recorder joins, the wheel fiddle digs in   B  hurdy-gurdy stomp, visor falls shut
C  the tune goes on inside the helmet, until somebody finds the oil can; then everyone
"""
from kit import *

KEY = 'A mixolydian'
A = 'A | G | A | G A'
A2 = 'A | G | A | Em A'
B = 'D | A/C# | G | Em G'

HOOK = '''A5/.5! E5/.25 F#5/.25 G5/.5 E5/.5 A5/.5! E5/.5* C#5/.5* r/.5 | B5/.5! G5/.25 A5/.25 B5/.5 D6/.5 B5/.5! G5/.5* D5/.5* r/.5 |
          C#6/.5! B5/.25 A5/.25 G5/.5 B5/.5 A5/.25! G5/.25 F#5/.25 G5/.25 E5/.5* C#5/.5* | D5/.5! E5/.25 F#5/.25 G5/.5 B4/.5 A4/1! r/1'''
SECOND = '''C#5/.5! C#5/.25 D5/.25 E5/.5 C#5/.5 E5/.5! C#5/.5* A4/.5* r/.5 | G5/.5! D5/.25 F#5/.25 G5/.5 B5/.5 G5/.5! D5/.5* B4/.5* r/.5 |
            A5/.5! G5/.25 F#5/.25 E5/.5 G5/.5 F#5/.25! E5/.25 D5/.25 E5/.25 C#5/.5* A4/.5* | B4/.5! C#5/.25 D5/.25 E5/.5 G4/.5 E4/1! r/1'''
STOMP = '''D5/.75! F#5/.25 F#5/.5 D5/.5 A5/1! F#5/.5* D5/.5* | C#5/.75! E5/.25 E5/.5 C#5/.5 A5/1! E5/.5* C#5/.5* |
           B4/.75! D5/.25 D5/.5 B4/.5 G5/1! D5/.5* B4/.5* | E5/.5! F#5/.25 G5/.25 B5/.5 G5/.5 D5/.5!* B4/.5!* r/1'''
LAST = '''C#6/.5! B5/.25 A5/.25 G5/.5 B5/.5 A5/.25! G5/.25 F#5/.25 G5/.25 E5/.5* C#5/.5* | D5/.5! E5/.25 F#5/.25 G5/.5 B5/.5 A5/.5!* A5/.5!* E5/.25 F#5/.25 G5/.25 G#5/.25'''


@phrase_inst
def recorder(ph, rng, vib=9, breath=.06, a=.012, r=.04, dip=.55, glide=.010, chiff=.20):
    """Wooden recorder: a short 't' on every tongued note, plain and cheerful."""
    f, A_, l = curves(ph, rng, glide=glide, a=a, r=r, dip=dip, dipw=.014, vib=vib, vib_rate=5.4, vib_delay=.2, scoop=.35, scoop_t=.02)
    n = len(f)
    x = osc((1, .16, .34, .05, .12, .03, .04), f, cut=np.minimum(f * (3 + 7 * A_), 14000), res=.7, poles=2) * A_ * (1 + .10 * l)
    fm = float(np.median(f))
    nz = noise(n, rng, min(fm * 1.5, 6000), min(fm * 5, 12000)) * A_ * breath
    for t0, d, m, v in ph:
        i = ns(t0) if t0 > 0 else 0
        k = min(ns(.05), n - i)
        if k > 0:
            nz[i:i + k] += np.exp(-tt(k) / .011) * np.clip(tt(k) / .002, 0, 1) * v * chiff * (noise(k, rng, 1800, 7000) * .6 + .5 * np.sin(TWO_PI * hz(m) * 2.98 * tt(k)))
    return x + nz


@inst
def lute(f, dur, vel, rng, **p):
    """Gut strings in pairs over a round back."""
    a = dict(beta=.17, t60=1.5, t60hi=.20, bright=4000, det=(-2, 3), peaks=((160, 4, 4), (330, 5, 3.5), (640, 3, 3), (2300, 4, 1.4)),
             hpf=95, lpf=7000, thump=.09, thumpf=165, nz=.10, nzf=(1200, 5000), rel=.08)
    a.update(p)
    return string(f, dur, vel, rng, **a)


@phrase_inst
def gurdy(ph, rng, a=.03, r=.05, vib=9, glide=.012, buzz=0.0, dip=.35, cut=5200):
    """Hurdy-gurdy: a rosined wheel that never stops. buzz>0: the loose bridge rattles at the start of each note (the 'dog')."""
    f, A_, l = curves(ph, rng, glide=glide, a=a, r=r, dip=dip, dipw=.012, vib=vib, vib_rate=5.5, vib_delay=.25, drift_c=5, sag=0)
    n = len(f)
    t = tt(n)
    wheel = 1 + .09 * np.sin(TWO_PI * 5.3 * t + rng.uniform(0, 6)) + .06 * drift(n, rng, 18)
    x = .6 * osc('saw', f, cut=cut, res=.8, poles=2) + .5 * osc('saw', f * 1.0035, cut=cut, res=.8, poles=2, phase=.3)
    x = x * A_ * wheel + noise(n, rng, 1500, 6000) * A_ * .035
    if buzz:
        e = np.zeros(n)
        for t0, d, m, v in ph:
            i = ns(t0) if t0 > 0 else 0
            e[i:] += np.exp(-tt(n - i) / .075) * np.clip(tt(n - i) / .008, 0, 1) * v
        x = x + shape_sat(osc('pulse7', f, cut=9000, poles=2) * 1.5 + .25 * noise(n, rng, 1500, 6000), 2.0) * e * buzz * A_
    return body(x, ((420, 5, 2.5), (900, 7, 2.2), (1700, 9, 2.0), (3100, 7, 2.5)), hpf=150, lpf=7000)


@sound
def clank(vel, rng, f=560, t60=.17, loose=.5):
    """Plate on plate, with a second plate that arrives late."""
    n = ns(.42)
    R = np.array([1, 1.41, 1.93, 2.71, 3.46, 4.37, 5.9])
    out = np.zeros((n, 2))
    for t0, g, q, p in ((0, 1, 1, -.25), (.021, loose, 1.13, .35), (.055, loose * .5, 1.31, 0)):
        k = ns(t0)
        m = n - k
        y = modal(f * q * R * (1 + rng.normal(0, .006, 7)), np.array([1, .8, .95, .7, .55, .4, .25]), t60 * np.array([1, .9, .85, .6, .5, .4, .3]), m, rng.uniform(0, 1, 7))
        y += noise(m, rng, 1500, 8000) * np.exp(-tt(m) / .004) * .9
        out[k:] += pan2(shape_sat(y * .5, 1.8), p) * g
    return out * vel * gate(n, .36, .05)[:, None]


@sound
def hinge(vel, rng, f=1318, length=.20, up=1.34):
    """The visor's opinion: a thin rusty squeal that bends up and lets go."""
    n = ns(length + .03)
    t = tt(n)
    u = np.clip(t / length, 0, 1)
    p = f * (1 + (up - 1) * np.sin(np.pi * u ** 1.3 * .62) ** 1.4) * (1 + .010 * drift(n, rng, 55))
    ph = np.cumsum(p) / SR
    grip = .62 + .38 * np.sin(TWO_PI * np.cumsum(52 + 60 * u) / SR)
    x = (np.sin(TWO_PI * ph) + .45 * np.sin(2 * TWO_PI * ph + .6 * np.sin(TWO_PI * ph * .5)) + .30 * np.sin(3 * TWO_PI * ph)) * grip
    x += noise(n, rng, 2500, 7000) * .10
    return shape_sat(x, 1.5) * np.sin(np.pi * u ** .75) ** .6 * vel


def loop():
    s = Song('knight', bpm=116, beats=4, bars=16, key=KEY, title='Rusty Knight', swing=.53, swing_unit=.25)
    s.space(main='studio', room='room', helmet='booth')
    s.master(thr=-17, ratio=1.9, drive=1.15, eq=((330, -1.5, .9), (3000, 2.5, .8), (7500, 4, .7)))
    for b, n_ in ((0, 'A'), (4, 'A2'), (8, 'B'), (12, 'C')):
        s.section(b, n_)
    ha, ha2, hb, hc = (s.harmony(x, i * 4) for i, x in enumerate((A, A2, B, A)))
    full = ha + ha2 + hb + hc

    rec = s.track('recorder', 'recorder', level=0, pan=-.12, rev=.18, role='lead', early=.006)
    rec2 = s.track('recorder2', 'recorder', level=-5, pan=.32, rev=.18, early=.006)
    hel = s.track('in_helmet', 'recorder', level=-1, rev=.5, space='helmet', role='lead', early=.006, vib=14,
                  fx=[eq((500, 11, 3), (1080, 12, 5), (1650, 8, 6), hpf=300, lpf=1500), drive(2.0, .5)])
    lt = s.track('lute', 'lute', level=-4, pan=.34, rev=.12, space='room')
    gd = s.track('gurdy', 'gurdy', level=.5, pan=.10, rev=.14, role='lead', buzz=.8)
    dr = s.track('drone', 'gurdy', level=-11, pan=-.30, rev=.10, space='room', buzz=1.1, vib=0, a=.05, dip=.10, cut=3800)
    bass = s.track('bass', 'upright_bass', level=-2, rev=.05, space='room', role='bass', fx=[drive(1.8, .5)])
    d = s.drums(level=-1.5, rev=.10, space='room')
    d.voice('k', 'stomp', gain=0).voice('b', 'bubon', gain=0, f=122, jingle=0, pan=-.12).voice('g', 'bubon', gain=-1, f=215, jingle=0, pan=.14)
    d.voice('m', gain=4, pan=.35).voice('x', 'claps_crowd', gain=0).voice('l', 'clank', gain=0, pan=.05)
    arm = s.drums('armour', level=-2.5, rev=.12, role='fx', human=(2, .04))
    arm.voice('q', 'hinge', gain=-1, pan=.42).voice('l', 'clank', gain=2, pan=-.2)

    # the tune
    rec.seq(0, HOOK, .85)
    rec.seq(4, HOOK, .9)
    rec2.seq(4, SECOND, .75)
    gd.seq(4, 'r/4 | r/4 | r/4 | r/2 A4+E5/.5!* A4+E5/.5!* E4+A4/1!', .85)
    gd.seq(8, STOMP, .85)
    rec.seq(8, 'r/2 A5/.25 B5/.25 A5/.25 F#5/.25 D6/1!% | r/2 A5/.25 B5/.25 A5/.25 G5/.25 C#6/1!% | r/2 G5/.25 A5/.25 G5/.25 D5/.25 B5/1!% | r/4', .62)
    # shut: bars 12 and 13 happen inside the helmet
    hel.seq(12, HOOK.split('|')[0] + '|' + HOOK.split('|')[1], .9)
    rec.seq(14, LAST, .95)
    rec2.seq(14, SECOND.split('|')[2] + '| B4/.5! C#5/.25 D5/.25 E5/.5 G5/.5 E5/.5!* E5/.5!* r/1', .8)
    gd.seq(14, 'C#5/.5! B4/.25 A4/.25 G4/.5 B4/.5 A4/.25! G4/.25 F#4/.25 G4/.25 E4/.5* C#4/.5* | D4/.5! E4/.25 F#4/.25 G4/.5 B4/.5 A4/.5!* A4/.5!* r/1', .85)

    # lute: thumb and two fingers, busier the second time
    prev = None
    for bar_, beat, c, dur in full:
        prev = chord(c, 'D4', prev, 3)
        v = prev + [prev[0] + 12]
        if 12 <= bar_ < 14 or (bar_ == 11 and beat >= 2):
            continue
        if 8 <= bar_ < 12:
            for q in np.arange(0, dur, 1):
                lt.strum(bar_, beat + q, v, .35, .72, spread=.010).strum(bar_, beat + q + .5, v[1:], .2, .55, spread=.007, up=True)
            continue
        pt = [(0, 0, .8), (.5, 2, .55), (.75, 1, .5), (1, 3, .7), (1.5, 2, .55), (2, 0, .75), (2.5, 2, .55), (2.75, 3, .5), (3, 3, .7), (3.5, 1, .55)]
        for q, i, vel in pt:
            if q < dur and not (bar_ in (3, 7, 15) and beat + q >= 2.5):
                lt.note(bar_, beat + q, v[i], .4, vel)
                if bar_ >= 4 and q % 1 == 0:
                    lt.note(bar_, beat + q, v[(i + 2) % 4], .4, vel * .8)
    for b in (3, 7, 15):                    # two stamps to end the sentence
        lt.strum(b, 2, ['A3', 'E4', 'A4', 'C#5'], .35, .95, spread=.008)
        if b == 15:
            lt.strum(b, 2.5, ['A3', 'E4', 'A4', 'C#5'], .35, .9, spread=.008)

    # wheel: drone with the dog barking a rhythm
    for b in list(range(0, 11)) + [14, 15]:
        for q, dd, v in ((0, .74, .95), (.75, .24, .6), (1, .49, .7), (1.5, .49, .6), (2, .74, .85), (2.75, .24, .6), (3, .49, .75), (3.5, .49, .6)):
            dr.note(b, q, ['A3', 'E4'], dd, v)

    # bass: feet
    bass.seq(0, 'A2/.75! A2/.25 E2/.5* r/.5 A2/.5!* A2/.5* E2/.5* r/.5 | G2/.75! G2/.25 D2/.5* r/.5 G2/.5!* G2/.5* D2/.5* r/.5 | A2/.75! A2/.25 E2/.5* r/.5 A2/.5!* C#3/.5* E3/.5* C#3/.5* | G2/.75! G2/.25 D3/.5* B2/.5* A2/1! r/1', .9)
    bass.seq(4, 'A2/.75! A2/.25 E2/.5* A2/.5* A2/.5!* C#3/.5* E3/.5* E2/.5* | G2/.75! G2/.25 D2/.5* G2/.5* G2/.5!* B2/.5* D3/.5* D2/.5* | A2/.75! A2/.25 E2/.5* A2/.5* A2/.5!* C#3/.5* E3/.5* C#3/.5* | E2/.75! E2/.25 G2/.5* B2/.5* A2/.5!* A2/.5!* A2/.75! r/.25', .9)
    bass.seq(8, 'D2/.75! D2/.25 A2/.5* D3/.5* D2/.5!* A2/.5* D3/.5* A2/.5* | C#3/.75! C#3/.25 A2/.5* E2/.5* C#3/.5!* A2/.5* E2/.5* A2/.5* | G2/.75! G2/.25 D3/.5* B2/.5* G2/.5!* D3/.5* B2/.5* D3/.5* | E2/.5!* E2/.5* B2/.5* E2/.5* G2/.5!* G2/.5!* r/1', .92)
    bass.seq(14, 'A2/.75! A2/.25 E2/.5* A2/.5* A2/.5!* C#3/.5* E3/.5* C#3/.5* | G2/.75! G2/.25 D3/.5* B2/.5* A2/.5!* A2/.5!* E2/.5!* E2/.5*', .95)

    # tabor, feet, plates
    d.pat(0, 3, k='x.......x.......', b='x..xx.x.x..xx.x.', g='..o..o.x..o..o.x', m='..o...x...o...x.', l='....o.......o...')
    d.pat(3, 1, k='x.......x.......', b='x..xx.x.X.......', g='..o..o.x........', l='....o...........')
    d.pat(4, 3, k='x...o...x...o...', b='x..xx.x.x..xx.x.', g='..o..oxx..o..oxx', m='x.o.x.o.x.o.x.o.', l='....x.......x...', x='....x.......x...')
    d.pat(7, 1, k='x...o...x...x...', b='x..xx.x.X.X.X...', g='..o..oxx........', x='....x...x.x.x...')
    d.pat(8, 3, k='X...x...X...x...', b='X..xx...X..xx.xx', g='..o..xo...o..x..', m='x.oxx.oxx.oxx.ox', x='....X.......X...', l='x.......x.......')
    d.pat(11, 1, k='X...x...X.X.....', b='X.xxX.xxX.X.....', m='x.oxx.oxx.x.....', x='....X...X.X.....')
    d.pat(14, 1, k='X...x...X...x...', b='X..xx.x.X..xx.xx', g='..o..oxx..o..oxx', m='x.oxx.oxx.oxx.ox', x='....x.......x...', l='....x.......x...')
    d.pat(15, 1, k='X...x...X.X.....', b='X..xx.x.X.X.xxxX', g='..o..oxx....xx.x', m='x.oxx.oxx.x.xxxx', x='....x...x.x.....')
    d.hit(0, 0, 'splash', .5, pan=.3).hit(8, 0, 'splash', .6, pan=-.3).hit(14, 0, 'c', .7, pan=.3)
    # the hinge has the last word of every line
    arm.hit(0, 3.5, 'q', .9).hit(1, 3.5, 'q', .9, f=1175).hit(3, 3, 'l', .9).hit(3, 3.5, 'l', .8, f=640)
    arm.hit(4, 3.5, 'q', .9).hit(5, 3.5, 'q', .9, f=1175).hit(7, 3.25, 'q', 1.0, f=1318, length=.30, up=1.6)
    arm.hit(11, 3, 'q', .9, f=1760, length=.24, up=.62).hit(11, 3.5, 'l', 1.0, gain=8, f=430, t60=.45, loose=.9)
    for b in (12, 13):                      # what the neighbours hear
        for q, v in ((0, .9), (1, .6), (2, .9), (3, .6)):
            arm.hit(b, q, 'stomp', v, gain=-3, pan=0)
        arm.hit(b, 1, 'l', .35, f=430, gain=-5).hit(b, 3, 'l', .35, f=430, gain=-5)
    arm.hit(12, 3.5, 'l', .5, f=700, gain=-3)
    arm.hit(13, 3.0, 'blip_oil', .8, gain=0, pan=.3).hit(13, 3.25, 'blip_oil', .8, gain=0, pan=.3).hit(13, 3.5, 'q', 1.0, gain=3, f=1047, length=.27, up=1.9)
    return s


@sound
def blip_oil(vel, rng, f=500):
    """Tick-tock of a small oil can."""
    n = ns(.07)
    t = tt(n)
    x = modal([f * 2.1, f * 3.4, f * 5.2], [1, .7, .4], [.03, .02, .015], n) + np.sin(TWO_PI * np.cumsum(f * (1 + 1.2 * t / .07)) / SR) * np.exp(-t / .02)
    return x * vel * np.clip(t / .0006, 0, 1)


def sting():
    """Up goes the visor: a flourish, two stamps, one squeak."""
    s = Song('knight', bpm=116, beats=4, seconds=1.5, key=KEY, lufs=-12.5)
    s.space(main='studio')
    r = s.track('recorder', 'recorder', level=0, rev=.2)
    r.seq(0, 'E5/.25 F#5/.25 G5/.25 B5/.25 A5/.5!* A5/1.1!', .92, leg=1)
    q = s.track('recorder2', 'recorder', level=-5, pan=.3, rev=.2)
    q.seq(0, 'C#5/.25 D5/.25 E5/.25 G5/.25 E5/.5!* E5/1.1!', .85, leg=1)
    u = s.track('lute', 'lute', level=-2, pan=.2, rev=.15)
    for t0 in (1, 1.5):
        u.strum(0, t0, ['A3', 'E4', 'A4', 'C#5', 'E5'], .5 if t0 == 1 else 1.2, 1.0, spread=.008)
    g = s.track('gurdy', 'gurdy', level=-4, rev=.15, buzz=1.0)
    g.seq(0, 'A3+E4/1 A3+E4+A4/.5! A3+E4+A4/1.1!', .85, leg=1)
    d = s.drums(level=-1, rev=.12)
    for t0, v in ((1, .85), (1.5, 1.0)):
        d.hit(0, t0, 'stomp', v).hit(0, t0, 'clank', v, gain=1).hit(0, t0, 'm', v)
    d.hit(0, 2.05, 'hinge', 1.0, gain=2, pan=.3, f=1318, length=.24, up=1.5)
    return s


def react():
    """CLANG. Squeak?"""
    s = Song('knight', bpm=116, beats=4, seconds=.88, key=KEY, lufs=-14.7)
    s.space(main='booth')
    d = s.drums(level=0, rev=.35, human=(0, .03))
    d.hit(0, 0, 'clank', 1.0, gain=4, f=440, t60=.32, loose=.8).hit(0, 0, 'stomp', .9)
    d.hit(0, .72, 'hinge', 1.0, gain=2, f=988, length=.36, up=1.7)
    return s
