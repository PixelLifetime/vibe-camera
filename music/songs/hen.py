"""Hen Party: a banjo pecks (every sentence starts with the same note twice), and the fiddle answers in fluent hen. Bluegrass in G, no drum kit:
washboard, boots, mandolin chops, a bass that walks. All tunes are ours.
A  banjo pecks, hen answers   A2  fiddle has the tune, banjo rolls   B  E minor, something is about to happen: clucks get faster, everybody stops, an egg   C  barn dance with chicks
"""
from kit import *

KEY = 'G major'
A = 'G | G | C G | D7 G'
A2 = 'G | G | C G | D7 G'
B = 'Em | C | A7 | D7'
C = 'G | G | C G | A7 D7'

PECK = '''D5/.25! D5/.25 G4/.25, D4/.25, E5/.25! G4/.25, D5/.25 G4/.25, B4/.25! B4/.25 G4/.25, D4/.25, (A4)B4/.25! G4/.25, A4/.25 G4/.25, |
          G4/.25! A4/.25 B4/.25 D5/.25 G5/.5!* r/2.5 |
          E5/.25! E5/.25 G4/.25, C5/.25, G5/.25! G4/.25, E5/.25 C5/.25, D5/.25! D5/.25 G4/.25, B4/.25, (A4)B4/.25! G4/.25, A4/.25 G4/.25, |
          F#5/.25! F#5/.25 A4/.25, D5/.25, E5/.25! D5/.25 C5/.25 A4/.25 (A4)B4/.25! A4/.25 G4/.5!* r/1'''
BOW = '''D5/.25! D5/.25 D5/.25 B4/.25 E5/.25! ~G5/.25 E5/.25 D5/.25 B4/.25! B4/.25 B4/.25 G4/.25 (A4)B4/.25! ~D5/.25 B4/.25 A4/.25 |
         G4/.25! A4/.25 B4/.25 D5/.25 B4+G5/.5!* r/2.5 |
         E5/.25! E5/.25 E5/.25 C5/.25 G5/.25! ~A5/.25 G5/.25 E5/.25 D5/.25! D5/.25 D5/.25 B4/.25 (A4)B4/.25! ~D5/.25 B4/.25 G4/.25 |
         F#5/.25! F#5/.25 A5/.25 F#5/.25 E5/.25! D5/.25 C5/.25 A4/.25 G4+B4/.5!* G4+B4/.25 G4+B4/.25 B4+G5/.5!* r/.5'''
BROOD = '''G5/.5! ~F#5/.25 ~E5/.25 B4/.5* E5/.5* G5/.75! ~A5/.25 ~G5/.25 ~F#5/.25 ~E5/.5 | E5/.5! ~D5/.25 ~C5/.25 G4/.5* C5/.5* E5/.75! ~G5/.25 ~E5/.25 ~D5/.25 ~C5/.5 |
           C#5/.25! E5/.25 A5/.5!* G5/.25! A5/.25 E5/.5* C#5/.25! E5/.25 G5/.25 A5/.25 B5/.5! A5/.5* | C6/.5!* r/3.5'''
BARN = '''D5/.25! D5/.25 E5/.25 G5/.25 E5/.25! ~G5/.25 E5/.25 D5/.25 B4/.25! B4/.25 D5/.25 E5/.25 D5/.25! ~B4/.25 A4/.25 G4/.25 |
          G4/.25! A4/.25 B4/.25 D5/.25 E5/.25! G5/.25 A5/.25 B5/.25 G5+B5/.5!* G5+B5/.25 G5+B5/.25 D5+G5/.5!* r/.5 |
          E5/.25! E5/.25 G5/.25 C6/.25 G5/.25! ~A5/.25 G5/.25 E5/.25 D5/.25! D5/.25 G5/.25 B5/.25 G5/.25! ~E5/.25 D5/.25 B4/.25 |
          C#5/.25! E5/.25 A5/.25 G5/.25 E5/.25! C#5/.25 A4/.25 C#5/.25 D5/.5!* r/.5 A4/.25 D5/.25 F#5/.25 A5/.25'''
NECK = '''D6/.25! D6/.25 G5/.25, B5/.25, E6/.25! G5/.25, D6/.25 G5/.25, B5/.25! B5/.25 G5/.25, D5/.25, (A5)B5/.25! G5/.25, A5/.25 G5/.25, |
          G5/.25! A5/.25 B5/.25 D6/.25 G5/.25! B5/.25 D6/.25 E6/.25 G6/.5!* D6/.25 B5/.25 G5/.5!* r/.5 |
          E6/.25! E6/.25 G5/.25, C6/.25, G6/.25! G5/.25, E6/.25 C6/.25, D6/.25! D6/.25 G5/.25, B5/.25, (A5)B5/.25! G5/.25, A5/.25 G5/.25, |
          C#6/.25! C#6/.25 A5/.25, E5/.25, G5/.25! E5/.25 C#5/.25 A4/.25 D5/.5!* r/.5 r/1'''


@inst
def banjo(f, dur, vel, rng, **p):
    """Steel strings on a drum skin: snaps, rings for a moment, gone."""
    a = dict(beta=.075, t60=.80, t60hi=.38, bright=9500, B=8e-5, tilt=.75, peaks=((380, -2, 1.2), (900, 5, 1.6), (1850, 6, 1.5), (3400, 5, 1.4)), hpf=200, lpf=9000,
             thump=.07, thumpf=300, nz=.16, nzf=(2500, 8000), attack=.001, rel=.16)
    a.update(p)
    return string(f, dur, vel, rng, **a)


@inst
def mandolin(f, dur, vel, rng, **p):
    """Paired strings, small box; short notes give the backbeat chop."""
    a = dict(beta=.10, t60=1.0, t60hi=.32, bright=7500, B=7e-5, det=(0, 4.5), tilt=.85, peaks=((420, 4, 2.5), (1100, 4, 2), (2800, 5, 1.4)), hpf=190, lpf=8500,
             thump=.10, thumpf=290, nz=.24, nzf=(1800, 7000), attack=.0007, rel=.035)
    a.update(p)
    return string(f, dur, vel, rng, **a)


def _hen(p, e, rng, a, b, w, rasp):
    """Voice of a hen on a fiddle: bowed saw with bow crunch; formants glide from a to b with w (0..1)."""
    n = len(p)
    ph_ = np.cumsum(p) / SR
    x = osc('saw', p, cut=8500, res=.8, poles=2) * (1 + rasp * np.sin(TWO_PI * ph_ * .5) + rasp * .5 * np.sin(TWO_PI * ph_ * .25))
    x = shape_sat(x + noise(n, rng, 1500, 7000) * .16, 1.7, .15) * e
    return body(x, a, hpf=350, lpf=7500) * (1 - w) + body(x, b, hpf=300, lpf=7000) * w


@sound
def bok(vel, rng, f=587, length=.085):
    """'Bok': closes as fast as it opened."""
    n = ns(length + .05)
    t = tt(n)
    u = np.clip(t / length, 0, 1)
    p = f * (.86 + .24 * np.sin(np.pi * u ** .6)) * (1 - .12 * u ** 2)
    e = np.clip(t / .006, 0, 1) * np.where(t < length, 1 - .35 * u, 0) * np.clip((length - t) / .008, 0, 1)
    x = _hen(p, e, rng, ((820, 14, 4), (1500, 9, 4), (2900, 9, 4)), ((520, 12, 4), (1000, 9, 4), (2700, 6, 4)), u, .35)
    k, m = ns(length), ns(.03)
    x[k:k + m] += (noise(m, rng, 1200, 4500) * np.exp(-tt(m) / .006))[:n - k] * .55
    return x * vel


@sound
def bakaw(vel, rng, f=523, length=.46, top=1.75):
    """'B'kaaaaw!': a short push, a crack, a long proud slide."""
    n = ns(length + .05)
    t = tt(n)
    v = np.clip((t - .085) / (length - .085), 0, 1)
    p = np.where(t < .06, f * .95, f * (1.12 + (top - 1.12) * np.sin(np.pi * np.clip(v * 1.12, 0, 1) ** .62) ** .9 - .30 * v ** 2)) * (1 + .014 * drift(n, rng, 45))
    e = np.where(t < .05, np.clip(t / .006, 0, 1) * .75, np.clip((t - .085) / .010, 0, 1) * (1 - .45 * v ** 1.5)) * gate(n, length - .03, .05)
    x = _hen(p, e, rng, ((980, 14, 3.5), (1700, 12, 4), (3000, 11, 4)), ((620, 13, 4), (1080, 10, 4), (2800, 7, 4)), v ** 1.6, .5)
    k, m = ns(.062), ns(.03)
    x[k:k + m] += noise(m, rng, 1500, 6000) * np.exp(-tt(m) / .007) * .7
    return x * vel


@sound
def peep(vel, rng, f=3100):
    """A chick with an opinion."""
    n = ns(.09)
    u = tt(n) / .09
    p = f * (1.12 - .42 * u ** 1.4 + .10 * np.sin(np.pi * u))
    return (sine(p) + .25 * sine(p * 2)) * np.sin(np.pi * u ** .6) ** .8 * vel


@sound
def egg(vel, rng):
    """Pop."""
    n = ns(.16)
    m = ns(.055)
    u = np.linspace(0, 1, m)
    x = np.zeros(n)
    x[:m] = np.sin(TWO_PI * np.cumsum(330 * (1 + 2.4 * u ** 1.6)) / SR) * np.sin(np.pi * u) ** .5
    x[:480] += noise(480, rng, 800, 5000) * np.exp(-tt(480) / .002) * .5
    k = ns(.06)
    x[k:] += modal([1450, 2380], [.35, .2], [.05, .035], n - k)
    return x * vel


@sound
def washboard(vel, rng, length=.055, up=False):
    """Thimbles down a ribbed tin board."""
    n = ns(length + .03)
    t = tt(n)
    u = np.clip(t / length, 0, 1)
    rate = 210 * (1 + (.5 * u if up else .5 * (1 - u)))
    ph_ = np.cumsum(rate) / SR
    ridge = np.exp(-((ph_ % 1) / .22) ** 1.2)
    x = noise(n, rng, 1900, 8500) * ridge + modal([2750, 4120], [.10, .08], [.03, .02], n)
    return body(x, ((2600, 6, 2), (4300, 4, 2)), hpf=900) * np.clip(t / .003, 0, 1) * gate(n, length, .02) * vel


def loop():
    s = Song('hen', bpm=126, beats=4, bars=16, key=KEY, title='Hen Party', swing=.52, swing_unit=.25)
    s.space(main='studio', room='room')
    s.master(thr=-16.5, ratio=2.2, drive=1.3, eq=((330, -1, .9), (3000, -1, .9)))
    for b, n_ in ((0, 'A'), (4, 'A2'), (8, 'B'), (12, 'C')):
        s.section(b, n_)
    full = []
    for i, x in enumerate((A, A2, B, C)):
        full += s.harmony(x, i * 4)

    bj = s.track('banjo', 'banjo', level=0, pan=-.12, rev=.12, role='lead', early=.004, fx=[comp(-13, 3, .002, .08)])
    roll = s.track('banjo_roll', 'banjo', level=-7, pan=-.42, rev=.10, space='room', bright=7000)
    fid = s.track('fiddle', 'fiddle', level=0, pan=.18, rev=.16, role='lead')
    fid2 = s.track('fiddle2', 'fiddle', level=-7, pan=.45, rev=.16)
    man = s.track('mandolin', 'mandolin', level=-5, pan=.36, rev=.08, space='room')
    bass = s.track('bass', 'upright_bass', level=-1.5, rev=.04, space='room', role='bass', fx=[drive(1.9, .55)])
    h = s.drums('hen', level=-1, rev=.12, space='room', role='lead', human=(3, .05))
    h.voice('b', 'bok', gain=0, pan=.22).voice('k', 'bakaw', gain=1, pan=.22).voice('e', 'egg', gain=2, pan=0)
    ch_ = s.drums('chicks', level=-11, rev=.15, role='fx')
    d = s.drums(level=-5, rev=.08, space='room')
    d.voice('z', 'stomp', gain=0).voice('w', 'washboard', gain=0, pan=-.28).voice('v', 'washboard', gain=0, pan=-.28, up=True).voice('x', 'claps_crowd', gain=0).voice('q', 'woodblock', gain=0, pan=.3, f=1100).voice('m', 'tambourine', gain=0, pan=.3)

    # banjo and fiddle share the tune
    bj.seq(0, PECK, .88)
    bj.auto([(0, 0), (11.9, 0), (12, -2.5), (15.7, -2.5), (15.9, 0)])
    fid.seq(4, BOW, .9)
    fid.seq(8, BROOD, .88)
    fid.seq(12, BARN, .92)
    bj.seq(12, NECK, .75)
    fid2.seq(8, 'B4/1! ~G4/1 B4/2 | G4/1! ~E4/1 G4/2 | E4+C#5/1! E4+C#5/1 E4+C#5/.5! E4+C#5/.5 E4+G4/.5! E4+G4/.5 | F#4+A4/.5!* r/3.5', .6)

    # what the hen has to say about it (pitches: the fiddle's open strings)
    D5, E5, G5, B4 = 587.3, 659.3, 784.0, 493.9
    for b, k in ((1, 0), (5, 1)):
        for i, q in enumerate((1.5, 1.75, 2.0) if k == 0 else (1.5, 1.75, 2.0, 2.25)):
            h.hit(b, q, 'b', .9 if i == 0 else .75, f=D5 if i % 2 == 0 else B4)
        h.hit(b, 2.5 if k == 0 else 2.75, 'k', 1.0, f=D5 if k == 0 else E5, length=.46 if k == 0 else .42)
    h.hit(3, 3.0, 'b', .9, f=G5).hit(3, 3.5, 'b', .8, f=D5)
    h.hit(7, 3.5, 'b', .9, f=G5 * 1.12)
    # B, last bar: everybody stops
    for i, q in enumerate((.75, 1.25, 1.67, 2.0, 2.25, 2.45, 2.62)):
        h.hit(11, q, 'b', .6 + .06 * i, f=B4 * 2 ** (i / 12), length=.085 - .004 * i)
    h.hit(11, 2.8, 'k', 1.05, f=D5, length=.40, top=1.95).hit(11, 3.75, 'e', 1.0)
    h.hit(13, 3.5, 'b', .85, f=G5).hit(15, 2.5, 'b', .85, f=G5).hit(15, 2.75, 'b', .75, f=D5)
    for i, (b, q) in enumerate(((12, .5), (12, .75), (12, 2.5), (13, 1.5), (13, 1.75), (13, 3.0), (14, .5), (14, 2.5), (14, 2.75), (15, 2.5), (15, 3.0), (15, 3.25), (15, 3.5))):
        ch_.hit(b, q, 'peep', .8, f=3100 * (1, 1.12, .94)[i % 3], pan=(-.6, .1, .7)[i % 3])

    # rolls, chops, bass
    prev = None
    for bar_, beat, c, dur in full:
        prev = chord(c, 'B4', prev, 3)
        v = sorted(prev)
        r = bassnote(c, 'D2')
        five = r - 5 if r - 5 >= 28 else r + 7
        for q in range(int(dur)):
            b = beat + q
            if bar_ == 11 and b > 0 or bar_ == 15 and b == 3:
                continue
            bass.note(bar_, b, r if q % 2 == 0 else five, .55, .95 if b % 2 == 0 else .82)
            if bar_ == 11:
                man.strum(bar_, b, v, .5, .9, spread=.004)
                continue
            man.strum(bar_, b + .5, [p - 12 for p in v[1:]] + v, .075, .92 if b % 2 == 1 else .78, spread=.0035)
            if 4 <= bar_ < 11:                    # forward roll, thumb on the high drone
                pat_ = (v[0] - 0, v[1], note('G5') if c not in ('D7', 'A7') else v[1] + 12, v[2]) if q % 2 == 0 else (v[1], v[0], v[2], note('G5') if c not in ('D7', 'A7') else v[0] + 12)
                for i, p in enumerate(pat_):
                    roll.note(bar_, b + i * .25, p, .3, .78 if i == 0 else .55 if i == 2 else .48)
    bass.seq(3, 'r/3 A1/.5* B1/.5*', .8)
    bass.seq(15, 'r/3 A2/.5* F#2/.5*', .85)

    # tin and boots
    d.pat(0, 4, z='x.......x.......', w='x..xx..xx..xx..x', v='..x...x...x...x.')
    d.pat(4, 4, z='x...x...x...x...', w='x..xx..xx..xx..x', v='..x...x...x...x.', q='..............x.')
    d.pat(8, 2, z='x.......x.......', w='x...x...x...x...', v='..x...x...x...x.', q='x..x..x...x.x...')
    d.pat(10, 1, z='x...x...x.x.x.x.', w='x..xx..xx.xxx.xx', v='..x...x...x...x.', q='x..x..x...x.x...')
    d.hit(11, 0, 'z', 1).hit(11, 0, 'x', .8).hit(11, 0, 'splash', .5)
    d.pat(12, 3, z='x...x...x...x...', w='x.xxx.xxx.xxx.xx', v='..x...x...x...x.', x='....x.......x...', m='..x...x...x...x.')
    d.pat(15, 1, z='x...x...X.......', w='x.xxx.xxX...xxxx', v='..x...x.........', x='....x...X.......', m='..x...x.........')
    d.hit(12, 0, 'splash', .6, pan=.3)
    return s


def sting():
    """Peck, peck, chord, and the hen signs it."""
    s = Song('hen', bpm=126, beats=4, seconds=1.45, key=KEY, lufs=-12.5)
    s.space(main='studio')
    b = s.track('banjo', 'banjo', level=0, pan=-.12, rev=.15)
    b.seq(0, 'D5/.25! D5/.25 G4/.25 B4/.25 D5/.25! E5/.25 A5/.25 B5/.25', .9)
    b.strum(0, 2, ['G3', 'D4', 'G4', 'B4', 'D5', 'G5'], 2, 1.0, spread=.012, rel=.6)
    f = s.track('fiddle', 'fiddle', level=-1, pan=.18, rev=.18)
    f.seq(0, 'r/1 D5/.25! E5/.25 F#5/.25 A5/.25 B4+G5/.9!', .95)
    m = s.track('mandolin', 'mandolin', level=-5, pan=.35, rev=.1)
    m.strum(0, 2, ['G4', 'B4', 'D5', 'G5'], .5, .95, spread=.005)
    u = s.track('bass', 'upright_bass', level=-2, rev=0, fx=[drive(1.9, .55)])
    u.seq(0, 'G2/.8! r/.2 D2/.8! r/.2 G2/1!', 1.0)
    d = s.drums(level=-3, rev=.12)
    d.hit(0, 0, 'stomp', .8).hit(0, 1, 'stomp', .8).hit(0, 2, 'stomp', 1).hit(0, 2, 'claps_crowd', .9).hit(0, 2.42, 'bakaw', 1.0, f=523, length=.26, gain=4)
    return s


def react():
    """Bok-bok-b'kaaaw, plop."""
    s = Song('hen', bpm=126, beats=4, seconds=.9, key=KEY, lufs=-14)
    s.space(main='room')
    d = s.drums(level=0, rev=.12, human=(0, .02))
    d.hit(0, 0, 'bok', .85, f=587).hit(0, .29, 'bok', .8, f=523).hit(0, .58, 'bakaw', 1.0, f=587, length=.42, top=1.9, gain=1).hit(0, 1.62, 'egg', 1.0, gain=3)
    return s
