"""Wedding Korovai: a village band plays the wedding waltz, everybody has already danced, nobody wants to go home. The tune leans on the second beat,
like somebody who steps on a loved one's foot. Clarinet and trumpet in sixths, warm accordion, tuba, a big drum with a cymbal. B flat major, all tunes are ours.
A  clarinet and trumpet   A2  the accordion embroiders, the fiddle fills the gaps   B  a deep breath: long notes, no drum
Kiss  the trumpet lands on the note before the last and stays there; the guests call three times, louder each time   C  smack! and round we go
"""
from kit import *
from kit import _brass, _membrane, _cym

KEY = 'Bb major'
A = 'Bb | Bb | F7 | F7 | Cm7 | Bb/D | F7 | Bb F7 F7'
A2 = 'Bb | Bb | F7 | F7 | Cm7 | Bb/D | F7 | Bb Bb Bb7'
B = 'Eb | Eb | Bb | Bb | C7 | C7'
KISS = 'F7 | F7 | F7 | F7 | F7 | F7'
C = 'Bb | Bb | F7 | F7 | Cm7 | Bb/D | F7 | Bb F7 F7'

HOOK = '''D5/1! D5/.5 Eb5/.5 F5/1 | D5/1 Bb5/1.5! ~G5/.5 | C5/1! C5/.5 D5/.5 Eb5/1 | A4/1 A5/1.5! ~F5/.5 |
          Eb5/1! Eb5/.5 F5/.5 G5/1 | F5/1 D6/1.5! ~Bb5/.5 | A5/1! G5/.5 Eb5/.5 C5/1 | Bb4/1! r/2'''
SIXTH = '''F4/1! F4/.5 G4/.5 Bb4/1 | F4/1 D5/1.5! ~Bb4/.5 | Eb4/1! Eb4/.5 F4/.5 A4/1 | C4/1 C5/1.5! ~A4/.5 |
           G4/1! G4/.5 A4/.5 Bb4/1 | D5/1 F5/1.5! ~D5/.5 | C5/1! Eb5/.5 C5/.5 A4/1 | D4/1! r/2'''
LACE = '''D5/.5! F5/.5 D5/.5 Eb5/.5 F5/1 | D5/.5 F5/.5 Bb5/1.5!% G5/.5 | C5/.5! Eb5/.5 C5/.5 D5/.5 Eb5/1 | C5/.5 Eb5/.5 A5/1.5!% F5/.5 |
          Eb5/.5! G5/.5 Eb5/.5 F5/.5 G5/1 | F5/.5 Bb5/.5 D6/1.5!% C6/.5 | A5/.5! C6/.5 A5/.5 G5/.5 Eb5/.5 C5/.5 | Bb4/1! r/2'''
BREATH = '''G5/3!_ | ~F#5/1 ~G5/1 ~Bb5/1 | F5/3!_ | ~E5/1 ~F5/1 ~D5/1 | E5/2!_ ~G5/1 | ~Bb5/1.5 ~G5/.5 ~E5/1'''
BREATH2 = '''Bb4/3!_ | ~A4/1 ~Bb4/1 ~G5/1 | D5/3!_ | ~C#5/1 ~D5/1 ~Bb4/1 | C5/2!_ ~E5/1 | ~G5/1.5 ~E5/.5 ~C5/1'''
LAST = '''A5/.5! Bb5/.5 C6/.5 A5/.5 F5/.5 Eb5/.5 | Bb4/1!* r/1 C5/.5 C#5/.5'''


@phrase_inst
def klarnet(ph, rng, vib=13, breath=.045, a=.018, r=.055, dip=.4, glide=.035, scoop=.5, edge=1.0):
    """Wedding clarinet: warm, a bit of a sob between two notes."""
    f, A_, l = curves(ph, rng, glide=glide, a=a, r=r, dip=dip, dipw=.015, vib=vib, vib_rate=5.7, vib_delay=.14, scoop=scoop, scoop_t=.03, accent=.2)
    n = len(f)
    x = osc((1, .06, .58, .11, .36, .15, .23, .12, .13, .09, .07), f, cut=np.minimum(f * (2.3 + 8 * A_ * edge), 10500), res=.78, poles=2) * A_ * (1 + .10 * l)
    return body(shape_sat(x, 1.3, .08) + noise(n, rng, 1500, 6500) * A_ * breath, ((950, 3, 1.5), (1600, 4, 1.6), (3000, 4, 2)), hpf=170, lpf=7500)


@phrase_inst
def flugel(ph, rng, a=.024, r=.08, vib=20, dip=.35, glide=.035, scoop=.7):
    """A trumpet with a soft heart (and a wide vibrato)."""
    return _brass(ph, rng, 1, 0, a, r, 1.9, 11, vib, ((620, 3, 1.4), (1250, 6, 1.4), (2500, 5, 1.6)), 7000, dip, 0, glide, scoop)


@phrase_inst
def bigtuba(ph, rng, a=.018, r=.07, dip=.4, scoop=.9):
    """Tuba; scoop: how far below he starts when he has just been laughing."""
    x = _brass(ph, rng, 1, 0, a, r, 2.6, 7.5, 0, ((120, 3, 2), (330, 6, 1.4), (720, 6, 1.6)), 2800, dip, 0, .02, scoop)
    return shape_sat(x, 1.5, .1)


@sound
def barrel(vel, rng, f=61):
    """The wedding drum: boom, and a skin that has seen many weddings."""
    n = ns(.42)
    x = _membrane(f, n, 1.2, .02, .12, (1, 1.7, 2.55, 3.7), (1, .7, .5, .35)) + noise(n, rng, 250, 2400) * np.exp(-tt(n) / .012) * .8 * (.3 + vel)
    return shape_sat(x * (.35 + .65 * vel), 2.2, .12) * gate(n, .35, .07)


@sound
def tray(vel, rng, t60=.4):
    """The cymbal on top of it, tapped: tss."""
    n = ns(.2)
    x = _cym(rng, n, 55, 2100, 10500, t60, -.1)
    return lp(x, 9500, 1) * np.exp(-tt(n) / .05)[:, None] * gate(n, .15, .05)[:, None] * (.25 + .75 * vel)


@sound
def smack(vel, rng, size=1.0):
    """A kiss on the cheek: lips squeak, then let go."""
    m = ns(.105 * size)
    n = m + ns(.11)
    u = np.linspace(0, 1, m)
    x = np.zeros(n)
    p = 620 * (1 + 1.9 * u ** 1.8) * (1 + .05 * np.sin(TWO_PI * 95 * tt(m)))
    x[:m] = body(osc('reed', p, cut=7000) * .5 + noise(m, rng, 1500, 7500) * .35, ((1500, 9, 2.5), (2900, 8, 3)), hpf=500) * np.sin(np.pi * u ** 1.4) ** .8
    t = tt(n - m)
    x[m - ns(.004):n - ns(.004)] += (np.sin(TWO_PI * np.cumsum(900 + 1500 * np.exp(-t / .010)) / SR) * np.exp(-t / .016) * 1.3 + noise(n - m, rng, 1300, 9000) * np.exp(-t / .005) * 1.2
                                    + noise(n - m, rng, 700, 3200) * np.exp(-t / .028) * .25)
    return shape_sat(x, 1.4) * vel


@sound
def grain(vel, rng, count=46, length=.55, coins_=3):
    """A handful of wheat falls on bread, shoulders and floor, with a few coins in it."""
    n = ns(length + .3)
    out = np.zeros((n, 2))
    for i in range(count):
        k = ns(length * rng.beta(1.5, 2.2))
        f = rng.uniform(2300, 6200)
        m = ns(.018)
        y = modal([f, f * 1.7], [1, .5], [.012, .008], m) + noise(m, rng, 2500, 9000) * np.exp(-tt(m) / .0012) * .5
        out[k:k + m] += pan2(y, rng.uniform(-.9, .9)) * rng.uniform(.2, .8)
    for i in range(coins_):
        k = ns(length * (.25 + .6 * i / max(1, coins_)))
        f = rng.uniform(2500, 3900)
        m = n - k
        out[k:] += pan2(modal(f * np.array([1, 1.49, 2.13, 2.87]), [1, .8, .5, .3], [.22, .18, .13, .09], m), rng.uniform(-.6, .6)) * .5
    return out * vel * gate(n, n / SR - .1, .1)[:, None]


@sound
def bellows(vel, rng, length=.7):
    """The accordion breathes in without a note."""
    n = ns(length)
    u = tt(n) / length
    return (noise(n, rng, 350, 1500) + .5 * noise(n, rng, 1500, 4500)) * np.sin(np.pi * u ** .7) ** 1.5 * (1 + .3 * drift(n, rng, 12)) * vel


def loop():
    s = Song('korovai', bpm=174, beats=3, bars=36, key=KEY, title='Wedding Korovai')
    s.space(main='studio', room='room', far='hall')
    s.master(thr=-16, ratio=2.0, drive=1.2, eq=((330, -1.5, .9), (2800, .5, .9), (7500, 3, .7)))
    for b, n_ in ((0, 'A'), (8, 'A2'), (16, 'B'), (22, 'Kiss'), (28, 'C')):
        s.section(b, n_)
    full = []
    at = 0
    for x in (A, A2, B, KISS, C):
        full += s.harmony(x, at)
        at += x.count('|') + 1

    cl = s.track('clarinet', 'klarnet', level=0, pan=-.16, rev=.18, role='lead', early=.008)
    tp = s.track('trumpet', 'flugel', level=-1, pan=.14, rev=.18, role='lead', human=(8, .06))
    ac = s.track('accordion', 'accordion', level=-.5, pan=.05, rev=.14, role='lead', musette=15, cut=4600)
    fd = s.track('fiddle', 'fiddle', level=-3, pan=-.38, rev=.18)
    vl = s.track('violin', 'violin', level=-4, pan=-.28, rev=.28, space='far')
    pah = s.track('pah', 'accordion', level=-6.5, pan=.36, rev=.10, space='room', musette=11, cut=3800, fx=[widen(15, .6)])
    hn = s.track('horns', 'brass', level=-7.5, pan=.24, rev=.12, space='room', voices=3, hard=.55, a=.014)
    tb = s.track('tuba', 'bigtuba', level=-1.5, rev=.06, space='room', role='bass', fx=[drive(1.8, .5)])
    d = s.drums(level=-2.5, rev=.10, space='room', human=(5, .07))
    d.voice('k', 'barrel', gain=0).voice('p', 'tray', gain=-1.5, pan=.20).voice('b', 'bubon', gain=-5, pan=-.22, f=230, jingle=1.0).voice('x', 'claps_crowd', gain=-1.5).voice('z', 'stomp', gain=0)
    d.voice('w', 'woodblock', gain=-2, pan=-.3, f=980)
    fx_ = s.drums('fx', level=-3, rev=.16, role='fx', human=(0, .03))

    ac.auto([(0, .5), (15.8, .5), (16, -1.5), (21.9, -1.5), (22, -1), (36, -.5)])
    vl.auto([(0, -1), (36, -1)])
    # A, in sixths
    cl.seq(0, HOOK, .88)
    tp.seq(0, SIXTH, .72)
    fd.seq(7, 'r/1 F5/.5 G5/.5 A5/.5 C6/.5', .8)
    # A2: accordion with lace, clarinet below, fiddle in the gaps
    ac.seq(8, LACE, .88)
    cl.seq(8, SIXTH, .62)
    fd.seq(8, '''r/3 | r/3 | r/3 | r/3 | r/3 | r/3 | r/3 | r/1 D6/.5! ~C6/.5 ~Bb5/.5 ~Ab5/.5''', .8)
    for b, ps in ((8, 'F4+D5'), (10, 'F4+C5'), (12, 'G4+Eb5')):
        fd.note(b, 1, [note(p) for p in ps.split('+')], .35, .6).note(b, 2, [note(p) for p in ps.split('+')], .35, .5)
    fd.seq(9, 'r/2.5 D6/.25 F6/.25', .7)
    fd.seq(11, 'r/2.5 C6/.25 Eb6/.25', .7)
    fd.seq(13, 'r/2.5 F6/.25 D6/.25', .7)
    # B: everybody breathes
    ac.seq(16, BREATH, .85, a=.05)
    vl.seq(16, BREATH2, .8)
    cl.seq(17, 'r/1.5 D5/.5 ~Eb5/.5 ~G5/.5 | ~Bb5/1!_ r/2 | r/1.5 Bb4/.5 ~D5/.5 ~F5/.5 | ~G5/1!_ r/2', .55)
    # the kiss: note before last, five bars
    ac.seq(22, 'A5/3!_ | ~A5/1.5, r/1.5', .85, a=.05)
    vl.seq(22, 'C5/3!_ | ~C5/2, r/1', .8)
    tp.auto([(0, 0), (21.5, 0), (22, 2), (27, 2), (28, .5), (36, 0)])
    tp.seq(22, 'A5/3! ~A5/3 ~A5/3 ~A5/3 ~A5/1.5 ~G#5/.5, ~A5/.75! ~Bb5/.25', .85, vib=34)
    # C: round we go
    head = HOOK.rsplit('|', 2)[0]
    cl.seq(28, head, .95)
    cl.seq(34, LAST, .95)
    tp.seq(28, SIXTH.rsplit('|', 2)[0], .82)
    tp.seq(34, 'C5/.5! D5/.5 Eb5/.5 C5/.5 A4/.5 A4/.5 | D4/1!* r/1 A4/.5 Bb4/.5', .85)
    ac.seq(28, head, .6)
    fd.seq(28, '''F6/.5! D6/.5 Bb5/.5 D6/.5 F6/.5 D6/.5 | Bb5/.5 D6/.5 F6/1! D6/1 | Eb6/.5! C6/.5 A5/.5 C6/.5 Eb6/.5 C6/.5 | A5/.5 C6/.5 F6/1! C6/1 |
                  G6/.5! Eb6/.5 C6/.5 Eb6/.5 G6/.5 Eb6/.5 | F6/.5 D6/.5 Bb5/1! D6/1 | Eb6/.5! D6/.5 C6/.5 A5/.5 C6/.5 A5/.5 | Bb5/1!* r/2''', .72)

    # boom under it, pah pah behind it
    prev = None
    done = set()
    for bar_, beat, c, dur in full:
        r = bassnote(c, 'D2')
        prev = chord(c, 'F4', prev, 3)
        v = sorted(prev)
        if beat:
            if bar_ in (7, 35):
                tb.note(bar_, beat, r if beat == 1 else r + 4, .55, .8)
            continue
        if 22 <= bar_ < 28:
            continue
        root = parse_chord(c)[0]
        low = r if bar_ % 2 == 0 else (min((m for m in range(33, 48) if m % 12 == (root + 7) % 12), key=lambda m: abs(m - 36)) if '/' not in c else r)
        if 16 <= bar_ < 22:
            tb.note(bar_, 0, low, 1.6, .7)
            pah.note(bar_, 1, v, 1.7, .5)
            continue
        tb.note(bar_, 0, low, .75, .98, scoop=1.6 if bar_ % 4 == 3 else .9)
        if bar_ in (7, 15, 35):
            pah.note(bar_, 1, v, .4, .7)
            continue
        for q, vel in ((1, .78), (2, .66)):
            pah.note(bar_, q, v, .42, vel)
            if bar_ >= 28 or bar_ in (3, 5):
                hn.note(bar_, q, [p - 12 for p in v] if v[0] > 62 else v, .34, vel)
    tb.seq(15, 'r/2 Ab2/.5 F2/.5', .7)
    # the guests: bit-ter, bit-ter, BIT-TER
    for b, vel, all_ in ((24, .7, 0), (25, .85, 1), (26, 1.0, 2)):
        tb.note(b, 0, 'F2', .5, vel).note(b, 1, 'C2', .5, vel * .9)
        hn.note(b, 0, ['F3', 'A3', 'C4'], .4, vel).note(b, 1, ['Eb3', 'A3', 'C4'], .4, vel * .9)
        d.hit(b, 0, 'k', vel).hit(b, 1, 'k', vel * .8)
        if all_:
            d.hit(b, 0, 'x', vel).hit(b, 1, 'x', vel * .85)
        if all_ > 1:
            d.hit(b, 0, 'z', 1.0).hit(b, 1, 'z', .9)
            pah.note(b, 0, ['F4', 'A4', 'C5'], .4, .9).note(b, 1, ['F4', 'A4', 'Eb5'], .4, .8)
    for b in (23, 24, 25):
        d.hit(b, 2, 'w', .45).hit(b, 2.5, 'w', .35)
    fx_.hit(23, 1.5, 'bellows', .8, length=.55, gain=-2, pan=.05)
    fx_.hit(27, .55, 'smack', 1.0, gain=6)
    fx_.hit(27, 1.0, 'grain', .8, gain=2)
    fd.seq(27, 'r/1.5 F5/.5 A5/.5 C6/.5', .95)
    tb.seq(27, 'r/2 F2/.5 A2/.5', .95)
    d.hit(27, 2, 'k', .8).hit(27, 2.5, 'k', .9).hit(27, 2, 'b', .8).hit(27, 2.5, 'b', 1.0)

    # drum: boom, tss tss
    for b in range(36):
        if 16 <= b < 28:
            continue
        big = b >= 28
        end = b in (7, 15)
        d.hit(b, 0, 'k', 1.0 if b % 2 == 0 else .82)
        if not end:
            d.hit(b, 1, 'p', .85).hit(b, 2, 'p', .62)
        if b >= 8 and not end:
            d.hit(b, 1, 'b', .7).hit(b, 2, 'b', .5)
            if b % 2:
                d.hit(b, 2.5, 'b', .35)
        if big and b < 35:
            d.hit(b, 0, 'z', .75).hit(b, 1, 'x', .75).hit(b, 2, 'x', .55)
        if end:
            d.hit(b, 1, 'p', .7).hit(b, 2, 'k', .6).hit(b, 2.5, 'k', .7)
    for b in (16, 18, 20):
        d.hit(b, 0, 'k', .45).hit(b, 0, 'tri', .5).hit(b + 1, 2, 'tri', .3)
    d.voice('tri', 'triangle', gain=0, pan=.35)
    d.hit(0, 0, 'splash', .6, pan=.3).hit(8, 0, 'splash', .4, pan=-.3).hit(28, 0, 'c', .9, pan=.25)
    return s


def sting():
    """Up on tiptoe, a kiss, ta-daa."""
    s = Song('korovai', bpm=174, beats=3, seconds=1.5, key=KEY, lufs=-12.5)
    s.space(main='studio')
    h = dict(human=(3, .03))
    c = s.track('clarinet', 'klarnet', level=0, pan=-.15, rev=.2, **h)
    c.seq(0, 'F5/.5! G5/.5 A5/.5* r/.5 Bb5/.3!* r/.2 D6/1.7!', 1.0)
    t = s.track('trumpet', 'flugel', level=0, pan=.15, rev=.2, vib=28, **h)
    t.seq(0, 'A4/.5! Bb4/.5 C5/.5* r/.5 D5/.3!* r/.2 F5/1.7!', 1.0)
    a = s.track('accordion', 'accordion', level=-4, pan=.2, rev=.15, musette=15, **h)
    a.seq(0, 'r/2 F4+Bb4+D5/.3!* r/.2 F4+Bb4+D5/1.7!', .9)
    b = s.track('tuba', 'bigtuba', level=-2, rev=.05, fx=[drive(1.8, .5)], **h)
    b.seq(0, 'F2/.6! r/.9 F2/.4 r/.1 Bb2/.3!* r/.2 Bb1/1.6!', 1.0)
    d = s.drums(level=-1, rev=.14, human=(0, .02))
    d.hit(0, 0, 'barrel', .8).hit(0, 1.25, 'smack', 1.0, gain=5, size=.8).hit(0, 2, 'barrel', .8).hit(0, 2.5, 'barrel', 1.0).hit(0, 2.5, 'c', .8).hit(0, 2.5, 'claps_crowd', .8).hit(0, 2.7, 'grain', .9, gain=2, length=.45)
    return s


def react():
    """Smack! Ta-daa, and wheat on everything."""
    s = Song('korovai', bpm=174, beats=3, seconds=.9, key=KEY, lufs=-14)
    s.space(main='studio')
    d = s.drums(level=0, rev=.12, human=(0, .02))
    d.hit(0, 0, 'smack', 1.0, gain=7).hit(0, .95, 'grain', 1.0, gain=2, length=.40, count=40).hit(0, .98, 'barrel', .8, gain=-3)
    t = s.track('trumpet', 'flugel', level=-1, pan=.1, rev=.16, human=(0, .02))
    t.seq(0, 'r/.65 F5/.25!* r/.08 Bb5/.95!', 1.0)
    u = s.track('clarinet', 'klarnet', level=-3, pan=-.2, rev=.16, human=(0, .02))
    u.seq(0, 'r/.65 D5/.25!* r/.08 D6/.95!', 1.0)
    return s
