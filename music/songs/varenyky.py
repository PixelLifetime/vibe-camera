"""Varenyky: a village wedding trio (fiddle, dulcimer, frame drum) with a bowed bass, all on the off-beat, and they have to stop every time a
dumpling jumps into the sour cream. C major, hopak energy, all tunes are ours.
A  hook, one dive   A2  second fiddle in thirds, two dives   B  dulcimer in A minor, spoons on the bowl   C  the bass sings, everyone waits for the big one   D  fast fingers, all in
"""
from kit import *
from kit import _membrane

KEY = 'C major'
A = 'C | G7 | C F | G7 C C C'
B = 'Am C | Dm E7 | Am D7 | G G7'
C = 'F | C | D7 | G7'
D = 'C | G7 | C F | G7 C G7 G7'

HOOK = '''C5/.25! D5/.25 E5/.5* C6/.5!* G5/.25 C6/.25 A5/.25! G5/.25 A5/.25 B5/.25 G5/.5* E5/.5* |
          D5/.25! E5/.25 F5/.5* B5/.5!* F5/.25 B5/.25 G5/.25! F#5/.25 G5/.25 A5/.25 F5/.5* D5/.5* |
          C5/.25! D5/.25 E5/.25 F5/.25 G5/.5* C6/.5* A5/.25! C6/.25 B5/.25 A5/.25 F5/.5* A5/.5* | G5/.25! F5/.25 E5/.25 D5/.25 C5/.5!* r/2.5'''
HOOK2 = '''(B4)C5/.25! D5/.25 E5/.25 E5/.25 (B5)C6/.5!* G5/.25 C6/.25 A5/.25! G5/.25 A5/.25 B5/.25 (A5)G5/.25 F5/.25 E5/.5* |
           (C#5)D5/.25! E5/.25 F5/.25 F5/.25 (A5)B5/.5!* F5/.25 B5/.25 G5/.25! F#5/.25 G5/.25 A5/.25 (G5)F5/.25 E5/.25 D5/.5* |
           C5/.25! D5/.25 E5/.25 F5/.25 G5/.25 E5/.25 C6/.5* A5/.25! C6/.25 B5/.25 A5/.25 (G5)F5/.25 G5/.25 A5/.5* | G5/.25! F5/.25 E5/.25 D5/.25 C5/.5!* r/2.5'''
THIRDS = '''E4/.25! F4/.25 G4/.5* E5/.5!* C5/.25 E5/.25 F5/.25! E5/.25 F5/.25 G5/.25 E5/.5* C5/.5* | B4/.25! C5/.25 D5/.5* G5/.5!* D5/.25 G5/.25 E5/.25! D#5/.25 E5/.25 F5/.25 D5/.5* B4/.5* |
            E4/.25! F4/.25 G4/.25 A4/.25 E5/.5* E5/.5* F5/.25! A5/.25 G5/.25 F5/.25 A4/.5* F5/.5* | E5/.25! D5/.25 C5/.25 B4/.25 E4/.5!* r/2.5'''
WIRES = '''A5/.25! A5/.25, E5/.25 E5/.25, C5/.25 E5/.25 A5/.5! G5/.25! G5/.25, E5/.25 E5/.25, C5/.25 E5/.25 G5/.5 |
           F5/.25! F5/.25, D5/.25 D5/.25, A4/.25 D5/.25 F5/.5! E5/.25! E5/.25, B4/.25 B4/.25, G#4/.25 B4/.25 E5/.5 |
           A5/.25! B5/.25 C6/.25 B5/.25 A5/.5 E5/.5 F#5/.25! G5/.25 A5/.25 G5/.25 F#5/.5 D5/.5 | G5/.25! F#5/.25 G5/.25 A5/.25 B5/.25 A5/.25 G5/.25 F5/.25 D5/.5! B4/.25 D5/.25 G4/.5! r/.5'''
BELLY = '''F3/.5! F3/.25 G3/.25 A3/.5* C4/.5* A3/1! F3/.5* A3/.5* | G3/.5! G3/.25 C4/.25 G3/.5* E3/.5* C3/1! E3/.5* G3/.5* |
           F#3/.5! F#3/.25 G3/.25 A3/.5* D4/.5* C4/1! A3/.5* F#3/.5* | G3/1!_ r/3'''
FAST = '''C5/.25! D5/.25 E5/.25 G5/.25 C6/.25! B5/.25 C6/.25 G5/.25 A5/.25! G5/.25 A5/.25 B5/.25 G5/.25! F5/.25 E5/.25 G5/.25 |
          D5/.25! E5/.25 F5/.25 G5/.25 B5/.25! A5/.25 B5/.25 F5/.25 G5/.25! F#5/.25 G5/.25 A5/.25 F5/.25! E5/.25 D5/.25 F5/.25 |
          C5/.25! D5/.25 E5/.25 F5/.25 G5/.25! A5/.25 B5/.25 C6/.25 D6/.25! C6/.25 B5/.25 G5/.25 A5/.25! G5/.25 F5/.25 A5/.25 |
          G5/.25! F5/.25 E5/.25 D5/.25 C5/.5!* r/.5 G4/.25 A4/.25 B4/.25 C5/.25 D5/.25! E5/.25 F5/.25 B4/.25'''


@inst
def cymbalom(f, dur, vel, rng, **p):
    """The trio's little dulcimer: harder hammers than the mountain one, short and woody."""
    a = dict(beta=.13, t60=1.8, t60hi=.50, bright=8000, B=4e-5, det=(-1.6, 0, 1.8), tilt=.95, peaks=((290, 5, 3), (640, 4, 3), (1700, 4, 1.5), (3400, 5, 1.3)),
             hpf=120, lpf=9500, thump=.14, thumpf=290, nz=.28, nzf=(1800, 7000), ring=False, rel=.25, attack=.0006)
    a.update(p)
    return string(f, dur, vel, rng, **a)


@phrase_inst
def basolia(ph, rng, a=.016, r=.05, dip=.5, cut=3200, rosin=1.0, vib=5):
    """Home-made bowed bass, three gut strings, a lot of rosin."""
    f, A_, l = curves(ph, rng, glide=.03, a=a, r=r, dip=dip, dipw=.016, vib=vib, vib_rate=5, vib_delay=.2, scoop=.6, scoop_t=.02, accent=.35, drift_c=7)
    n = len(f)
    x = osc('saw', f, cut=np.minimum(cut * (.4 + .9 * A_), 7000), res=.85, poles=2, phase=rng.uniform()) * A_
    x += noise(n, rng, 700, 4500) * A_ * (.05 + .5 * np.exp(-tt(n) / .016)) * rosin * .7
    return shape_sat(body(x, ((105, 4, 3), (210, 5, 3), (430, 6, 2.2), (950, 7, 1.5), (2000, 5, 1.4)), hpf=55, lpf=5000), 1.4, .08)


@sound
def dive(vel, rng, f0=1900, f1=330, length=.55, up=0.0):
    """Slide whistle: up is the part of the time that it first climbs."""
    n = ns(length + .04)
    t = tt(n)
    u = np.clip(t / length, 0, 1)
    w = np.where(u < up, np.sin(np.clip(u / max(up, 1e-3), 0, 1) * np.pi / 2), 1 - np.clip((u - up) / (1 - up), 0, 1) ** 1.25)
    f = f1 * (f0 / f1) ** w * (1 + .012 * np.sin(TWO_PI * 7 * t))
    e = np.clip(t / .02, 0, 1) * gate(n, length - .02, .04) * (.75 + .25 * w)
    return (sine(f) + .16 * sine(2 * f) + .07 * sine(3 * f) + noise(n, rng, 1200, 6000) * .06) * e * vel


@sound
def plop(vel, rng, f=250, size=1.0):
    """Into the sour cream: a soft smack, a bubble that closes behind it."""
    n = ns(.34)
    t = tt(n)
    x = _membrane(105 / size, n, .9, .02, .06, (1, 1.8), (1, .5)) * .9 + noise(n, rng, 300, 2600) * np.exp(-t / .012) * .7
    k = ns(.035)
    m = ns(.12 * size)
    u = np.linspace(0, 1, m)
    x[k:k + m] += np.sin(TWO_PI * np.cumsum(f * (1 + 2.3 * u ** 1.7)) / SR) * np.sin(np.pi * u) ** .7 * 1.3
    k2, m2 = ns(.19), ns(.05)
    v = np.linspace(0, 1, m2)
    x[k2:k2 + m2] += np.sin(TWO_PI * np.cumsum(f * 2.4 * (1 + 1.2 * v ** 1.5)) / SR) * np.sin(np.pi * v) * .45
    return x * vel


@sound
def mm(vel, rng, f=196, length=.30, rise=.22):
    """'Mm!': mouth full, eyebrows up."""
    n = ns(length + .05)
    t = tt(n)
    u = np.clip(t / length, 0, 1)
    p = f * (1 - .06 * np.exp(-t / .03) + rise * np.sin(np.pi * u ** 1.3) ** 1.2 - .05 * u) * (1 + .008 * drift(n, rng, 25))
    x = osc('glottal', p, cut=5500, poles=2) * np.sin(np.clip(t / .035, 0, 1) * np.pi / 2) * gate(n, length - .03, .07)
    return body(x, ((270, 11, 3), (1050, 8, 5), (2150, 11, 5), (3000, 6, 5)), hpf=150, lpf=4200, tilt=1.0) * vel


@sound
def spoons(vel, rng, f=1850):
    """Two wooden spoons, back to back."""
    n = ns(.07)
    x = modal([f, f * 1.37, f * 2.2, f * .52], [1, .8, .4, .35], [.030, .026, .016, .035], n)
    return shape_sat((x + noise(n, rng, 2000, 8000) * np.exp(-tt(n) / .0016) * .8) * vel, 1.4)


@sound
def bowl(vel, rng, f=610):
    """A knuckle on a big clay bowl."""
    n = ns(.22)
    x = modal([f, f * 1.83, f * 2.74, f * 4.1], [1, .55, .3, .12], [.15, .09, .06, .03], n)
    return (x + noise(n, rng, 600, 3000) * np.exp(-tt(n) / .003) * .6) * vel


def loop():
    s = Song('varenyky', bpm=152, beats=4, bars=20, key=KEY, title='Flying Varenyky', swing=.52, swing_unit=.25)
    s.space(main='studio', room='room')
    s.master(thr=-16.5, ratio=2.1, drive=1.2, eq=((320, -1, .9), (3200, -1, .9)))
    for b, n_ in ((0, 'A'), (4, 'A2'), (8, 'B'), (12, 'C'), (16, 'D')):
        s.section(b, n_)
    full = []
    for i, x in enumerate((A, A, B, C, D)):
        full += s.harmony(x, i * 4)

    fid = s.track('fiddle', 'fiddle', level=0, pan=-.12, rev=.16, role='lead')
    fid2 = s.track('fiddle2', 'fiddle', level=-5, pan=.38, rev=.14)
    cy = s.track('cymbalom', 'cymbalom', level=0, pan=.15, rev=.18, role='lead', ring=True)
    ac = s.track('cymbalom_ac', 'cymbalom', level=-7, pan=.42, rev=.10, space='room', rel=.12)
    bs = s.track('basolia', 'basolia', level=-1.5, pan=0, rev=.06, space='room', role='bass', fx=[drive(1.5, .4)])
    sing = s.track('bass_solo', 'basolia', level=0, pan=-.08, rev=.14, role='lead', fx=[eq((750, 3, 1), (1700, 4, 1))])
    d = s.drums(level=-1.5, rev=.10, space='room')
    d.voice('b', 'bubon', gain=0, f=104, jingle=.4, pan=-.06).voice('g', 'bubon', gain=-1.5, f=245, jingle=1.1, pan=.14).voice('m', 'tambourine', gain=1, pan=.36).voice('q', 'spoons', gain=-2.5, pan=-.38).voice('r', 'spoons', gain=-2.5, pan=-.30, f=1480)
    d.voice('w', 'bowl', gain=0, pan=-.25).voice('z', 'stomp', gain=0).voice('x', 'claps_crowd', gain=-1)
    v = s.drums('dumpling', level=-1, rev=.16, role='lead', human=(0, .03))
    v.voice('v', 'dive', gain=-1, pan=.05).voice('p', 'plop', gain=3, pan=.05).voice('m', 'mm', gain=1, pan=-.2)

    fid.seq(0, HOOK, .88)
    fid.seq(4, HOOK2, .9)
    fid2.seq(4, THIRDS, .75)
    cy.seq(8, WIRES, .85)
    fid.seq(8, 'r/4 | r/4 | r/4 | r/3 G5/.125 A5/.125 B5/.125 D6/.125 G6/.5!*', .8)
    sing.seq(12, BELLY, .95)
    fid2.seq(12, BELLY.rsplit('|', 1)[0], .5, tr=12)
    fid.seq(12, 'r/2 r/.5 A5/.25 C6/.25 F6/.5!* C6/.5* | r/2 r/.5 G5/.25 C6/.25 E6/.5!* C6/.5* | r/2 r/.5 A5/.25 B5/.25 C6/.5!* A5/.5* | r/3.5 B5/.125 C6/.125 D6/.125 B5/.125', .75)
    fid.seq(16, FAST, 1.0)
    fid2.seq(16, '''E4/.5! r/.5 E5/.5!* D5/.5* F5/.5! r/.5 E5/.5!* C5/.5* | D4/.5! r/.5 D5/.5!* D5/.5* E5/.5! r/.5 D5/.5!* B4/.5* |
                    E4/.5! r/.5 E5/.5!* G5/.5* A5/.5! r/.5 F5/.5!* D5/.5* | E5/.25! D5/.25 C5/.25 B4/.25 E4/.5!* r/2.5''', .75)
    cy.seq(16, '''r/.5 C6/.25 E6/.25 G6/.5!* r/.5 r/.5 A5/.25 C6/.25 E6/.5!* r/.5 | r/.5 B5/.25 D6/.25 F6/.5!* r/.5 r/.5 G5/.25 B5/.25 D6/.5!* r/.5 |
                  r/.5 C6/.25 E6/.25 G6/.5!* r/.5 r/.5 F5/.25 A5/.25 C6/.5!* r/.5 | r/4''', .55)

    # the dumplings
    v.hit(3, 1.5, 'v', .85, length=.55, f0=1750, f1=330).hit(3, 3.0, 'p', 1.0).hit(3, 3.45, 'm', .6, f=233, length=.18)
    v.hit(7, 1.5, 'v', .8, length=.26, f0=1500, f1=420).hit(7, 2.25, 'p', .9, f=290, size=.85).hit(7, 2.5, 'v', .85, length=.26, f0=1900, f1=360).hit(7, 3.25, 'p', 1.0, f=230)
    v.hit(15, .75, 'v', .95, length=.95, f0=2100, f1=260, up=.38).hit(15, 3.25, 'p', 1.1, f=190, size=1.3, gain=1)
    v.hit(19, 1.0, 'v', .7, length=.24, f0=1700, f1=420).hit(19, 1.75, 'p', .85, f=270)
    v.hit(11, 3.0, 'm', .55, f=220, length=.20)

    # off-beats: hammers and second fiddle; on the beat the bass
    prev = None
    for bar_, beat, c, dur in full:
        prev = chord(c, 'E4', prev, 3)
        r = bassnote(c, 'D2')
        five = r - 5 if r - 5 >= 31 else r + 7
        for q in range(int(dur)):
            b = beat + q
            if (bar_ in (3, 7) and b >= 2) or (bar_ == 15) or (bar_ == 19 and 1 < b < 2):
                continue
            last = bar_ in (3, 7, 19) and b == 1
            if not 12 <= bar_ < 15:
                bs.note(bar_, b, r if (b % 2 == 0 or dur == 1) else five, .42, .95 if b % 2 == 0 else .82)
            if last:
                ac.note(bar_, b, prev, .3, .8)
                continue
            if not 8 <= bar_ < 12:
                ac.strum(bar_, b + .5, prev, .26, .85 if b % 2 == 0 else .72, spread=.004)
            if bar_ < 4 or 8 <= bar_ < 12:
                fid2.note(bar_, b + .5, prev[1:], .22, .8 if b % 2 == 0 else .68)
    bs.seq(3, 'r/3.5 G2/.5!*', .85)
    bs.seq(7, 'r/3.5 E2/.5!*', .85)
    bs.seq(15, 'G2/1!_ r/2.5 G2/.5*', .95)
    ac.strum(15, 0, ['G3', 'B3', 'D4', 'F4', 'G4'], 1.4, .9, spread=.010, rel=.6)

    # drum, spoons, bowl
    d.pat(0, 3, b='x...x...x...x...', g='..X...x.g.X...x.', m='..x...x...x...x.')
    d.pat(3, 1, b='x...X...........', g='..X.............', m='..x.x...........')
    d.hit(3, 3.5, 'g', .8)
    d.pat(4, 3, b='x...x...x...x..o', g='..X..gx.g.X..gx.', m='x.x.x.x.x.x.x.x.', q='..x...x...x.x.x.')
    d.pat(7, 1, b='x...X...........', g='..X.............', m='..x.x...........')
    d.hit(7, 3.5, 'b', .8).hit(7, 3.75, 'g', .8)
    d.pat(8, 3, q='x..xx..xx..xx..x', r='..o...o...o...o.', w='..x...x...x...xx', b='x.......o.......')
    d.pat(11, 1, q='x..xx..xX..xX...', r='..o...o...x.....', w='..x...x.X...X...', b='x.......X...X...')
    d.pat(12, 3, z='x.......x.......', x='....x.......x...', m='..x...x...x...x.', g='..o...o...o...oo')
    d.pat(15, 1, b='X...............', z='X...............')
    d.hit(15, 3.5, 'g', .6).hit(15, 3.75, 'g', .8)
    for i in range(10):                      # nobody breathes, someone drums fingers on the table
        d.hit(15, .75 + i * .25, 'q', .16 + .035 * i)
    d.pat(16, 3, b='x..ox..ox..ox..o', g='..X.g.X.g.X.g.X.', m='xoxoxoxoxoxoxoxo', x='....x.......x...', q='x..xx..xx..xx..x', r='..x...x...x...x.')
    d.pat(19, 1, b='x...X....x..x.x.', g='..X.....x.x.xxXX', m='xoxoX...x.x.xxxx')
    d.hit(0, 0, 'splash', .6, pan=.3).hit(4, 0, 'splash', .5, pan=-.3).hit(16, 0, 'c', .7, pan=.3)
    return s


def sting():
    """Up the strings, a chord, plop."""
    s = Song('varenyky', bpm=152, beats=4, seconds=1.45, key=KEY, lufs=-12.5)
    s.space(main='studio')
    f = s.track('fiddle', 'fiddle', level=0, pan=-.1, rev=.18)
    f.seq(0, 'G4/.25! A4/.25 B4/.25 D5/.25 C5+E5/.5!* C5+E5/.25* r/.25 E5+C6/1.4!', 1.0)
    c = s.track('cymbalom', 'cymbalom', level=-2, pan=.25, rev=.2, ring=True)
    c.strum(0, 1, ['C4', 'E4', 'G4', 'C5'], .5, .9, spread=.006).strum(0, 2, ['C4', 'G4', 'C5', 'E5', 'G5'], 2, 1.0, spread=.008)
    b = s.track('basolia', 'basolia', level=-2, rev=.06)
    b.seq(0, 'G2/.8! r/.2 C3/.5!* r/.5 C2+C3/1.3!', 1.0)
    d = s.drums(level=-2, rev=.14)
    d.hit(0, 0, 'bubon', .8, f=104).hit(0, 1, 'bubon', .9, f=104).hit(0, 1.5, 'bubon', .9, f=245).hit(0, 2, 'bubon', 1, f=104).hit(0, 2, 'splash', .8).hit(0, 2, 'claps_crowd', .8)
    d.hit(0, 3.05, 'plop', 1.0, gain=4)
    return s


def react():
    """Gulp. Mm!"""
    s = Song('varenyky', bpm=152, beats=4, seconds=.9, key=KEY, lufs=-14)
    s.space(main='room')
    d = s.drums(level=0, rev=.10, human=(0, .02))
    d.hit(0, 0, 'dive', .8, length=.13, f0=1500, f1=500, gain=0).hit(0, .36, 'gulp', 1.0, gain=4).hit(0, 1.02, 'mm', .9, f=220, length=.15, rise=.05, gain=2).hit(0, 1.50, 'mm', 1.0, f=262, length=.26, rise=.24, gain=3)
    return s


@sound
def gulp(vel, rng):
    """A throat closing round something round: a low knock, then a bubble going down the pipe."""
    n = ns(.24)
    t = tt(n)
    x = _membrane(150, n, .7, .015, .035, (1, 2.1), (1, .5))
    m = ns(.11)
    u = np.linspace(0, 1, m)
    k = ns(.025)
    x[k:k + m] += np.sin(TWO_PI * np.cumsum(620 * (1 - .62 * np.sin(np.pi * np.clip(u * .62, 0, 1)) ** 1.2 + .25 * u ** 3)) / SR) * np.sin(np.pi * u ** .8) ** .8 * 1.2
    k2, m2 = ns(.135), ns(.045)
    w = np.linspace(0, 1, m2)
    x[k2:k2 + m2] += np.sin(TWO_PI * np.cumsum(330 * (1 + 1.6 * w ** 1.6)) / SR) * np.sin(np.pi * w) * .8
    return (body(x, ((420, 5, 2), (900, 5, 2)), hpf=90, lpf=3500) + noise(n, rng, 500, 2500) * np.exp(-t / .006) * .3) * vel
