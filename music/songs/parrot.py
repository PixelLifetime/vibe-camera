"""Captain Parrot: a jig with a limp. The captain (accordion) has the tune, the parrot repeats the end of every sentence, badly.
A  peg-leg hook   A2  fiddle takes it, accordion a third below   B  sails up in F, fiddle high   C  below deck: crew hums, stomps, parrot heckles, run home
Beats are dotted quarters (112 a minute), a bar is two of them; J() lets the tunes be written in eighths.
"""
from kit import *

KEY = 'D dorian'
A = 'Dm | C | Dm | Am | Dm | G | C Am | Dm'
B = 'F | C | Dm | Am | F | C | G | Am'
C = 'Dm | Dm | C | C | Dm | Dm | G | A7'


def J(text):
    """Durations in eighths -> beats."""
    return re.sub(r'/(\d*\.?\d+)', lambda m: '/' + str(Fraction(m[1]) / 3), text)


HOOK = J('''A5/2! F5/1 A5/1 G5/1 F5/1 | G5/2! E5/1 C5/2!* r/1 | F5/2! D5/1 F5/1 E5/1 D5/1 | E5/2!* r/4 |
            A5/2! F5/1 A5/1 B5/1 C6/1 | B5/2! G5/1 D5/2!* r/1 | E5/1 F5/1 G5/1 E5/2! C5/1 | D5/1* D5/1* r/1 D5/2!* r/1''')
REEL = J('''A5/2! F5/1 (A5 B5)A5/1 G5/1 F5/1 | G5/1! A5/1 G5/1 E5/1 C5/1* r/1 | F5/2! D5/1 (F5 G5)F5/1 E5/1 D5/1 | E5/2!* r/4 |
            A5/2! F5/1 A5/1 B5/1 C6/1 | D6/1! B5/1 G5/1 D5/1 G5/1* r/1 | E5/1 F5/1 G5/1 C6/2! A5/1 | D6/1* D6/1* r/1 D5/2!* r/1''')
SECOND = J('''F5/2! D5/1 F5/1 E5/1 D5/1 | E5/2! C5/1 G4/2!* r/1 | D5/2! A4/1 D5/1 C5/1 A4/1 | C5/2!* r/4 |
              F5/2! D5/1 F5/1 G5/1 A5/1 | G5/2! D5/1 B4/2!* r/1 | C5/1 D5/1 E5/1 C5/2! A4/1 | A4/1* A4/1* r/1 F4/2!* r/1''')
SAIL = J('''A5/3! ~C6/2 ~A5/1 | G5/3! ~E5/2 r/1 | F5/2! E5/1 D5/1 E5/1 F5/1 | E5/2! C5/1 A4/2* r/1 |
            A5/3! ~C6/2 ~D6/1 | E6/2! D6/1 C6/1 B5/1 G5/1 | B5/2! D6/1 B5/2! G5/1 | A5/1!* A5/1* r/1 A5/2!* r/1''')
CREW = J('''D3/3! A2/3 | D3/2! E3/1 F3/2.5 r/.5 | E3/3! C3/3 | G2/3! r/3 | F3/3! D3/3 | F3/2! G3/1 A3/2.5 r/.5 | B3/3! G3/3 | A3/3! r/3''')
RUN = J('r/3 A4/1 B4/1 C#5/1')


@inst
def parrot(f, dur, vel, rng):
    """Polly sings along: a pinched, rasping voice that yelps up into the note."""
    n = ns(dur + .05)
    t = tt(n)
    u = np.clip(t / dur, 0, 1)
    p = f * (1 + .16 * np.exp(-((u - .28) / .16) ** 2) - .06 * u ** 2) * (1 - .22 * np.exp(-t / .012)) * (1 + .012 * drift(n, rng, 45))
    ph = np.cumsum(p) / SR
    rasp = 1 + .75 * np.sin(TWO_PI * ph * .25) + .30 * np.sin(TWO_PI * ph * .5)      # sub-harmonics: the 'krr'
    x = osc('pulse14', p, cut=9000, res=.8, poles=2) * rasp + .30 * noise(n, rng, 1500, 7000)
    x = shape_sat(x, 2.6, .2) * np.clip(t / .006, 0, 1) * gate(n, dur - .015, .05)
    return body(x, ((1150, 9, 3), (1950, 15, 4), (3300, 13, 4), (500, -8, 1)), hpf=420, lpf=8000) * vel


@sound
def squawk(vel, rng, f=880, length=.34):
    """'Rrraaak!'"""
    n = ns(length)
    t = tt(n)
    u = t / length
    p = f * (.72 + .75 * np.sin(np.pi * np.clip(u * 1.25, 0, 1)) ** .7 - .25 * u) * (1 + .05 * drift(n, rng, 60))
    ph = np.cumsum(p) / SR
    am = 1 + .8 * np.sin(TWO_PI * ph * .25) + .5 * np.sin(TWO_PI * np.cumsum(34 + 40 * u) / SR)
    x = shape_sat((osc('saw', p, cut=9000, poles=2) + .5 * noise(n, rng, 1200, 8000)) * am, 2.5, .2)
    e = np.clip(t / .012, 0, 1) * np.clip((1 - u) / .25, 0, 1)
    return body(x * e, ((1100, 10, 3), (2100, 14, 3), (3500, 11, 4)), hpf=450, lpf=8500) * vel


@sound
def coins(vel, rng, count=11, length=.42):
    """A small purse, tipped out: each coin rings, a few bounce."""
    n = ns(length + .55)
    out = np.zeros((n, 2))
    for i in range(count):
        k = ns(length * (i / count) ** 1.25 + abs(rng.normal(0, .006)))
        for b in range(1 if i % 3 else 3):
            q = k + ns(.055 * b * (1 - .18 * b))
            f = rng.uniform(2300, 4300) if b == 0 else f
            m = n - q
            if m < 500:
                break
            y = modal(f * np.array([1, 1.49, 2.13, 2.87, 3.6]), np.array([1, .8, .6, .4, .25]), np.array([.30, .24, .18, .12, .08]) * rng.uniform(.6, 1.3), m)
            y[:200] += noise(200, rng, 3000, 9000) * np.exp(-tt(200) / .0012)
            out[q:] += pan2(y * .55 ** b * rng.uniform(.6, 1), -.6 + 1.2 * i / count)
    return out * vel * gate(n, n / SR - .12, .12)[:, None]


@inst
def crew_hey(f, dur, vel, rng, people=6):
    """Sailors: 'hey!', low and round."""
    n = ns(.36)
    t = tt(n)
    out = np.zeros((n, 2))
    for v in range(people):
        r = 2 ** (rng.normal(0, .5) / 12) * (1 + .09 * np.sin(np.clip(t / .12, 0, 1) * np.pi / 2) - .26 * np.clip((t - .14) / .2, 0, 1) ** 1.4)
        y = osc('glottal', f * r * (1 + .008 * drift(n, rng, 30)), cut=7500, poles=2) * np.clip((t - .02) / .025, 0, 1)
        y += noise(n, rng, 700, 4500) * (.5 * np.exp(-t / .024) + .07)
        x = np.zeros(n)
        k = ns(abs(rng.normal(0, .011)))
        x[k:] = (y * np.exp(-np.maximum(t - .14, 0) / .06))[:n - k]
        out += pan2(x, rng.uniform(-.8, .8))
    a = body(out, ((500, 14, 4), (1600, 12, 6), (2400, 10, 7), (3300, 7, 6)), hpf=130, lpf=6000)
    b = body(out, ((310, 12, 5), (2000, 13, 7), (2800, 10, 8)), hpf=130, lpf=6000)
    w = np.clip((t - .10) / .12, 0, 1)[:, None]
    return (a * (1 - w) + b * w) * vel * gate(n, .32, .03)[:, None]


def sea(n, rng):
    """Waves against the hull."""
    a, b = noise(n, rng, 250, 1400), noise(n, rng, 1400, 6000)
    e = (.5 + .5 * drift(n, rng, .9)) ** 2
    return np.stack([a * .7 + b * e, np.roll(a, 700) * .7 + np.roll(b, 1500) * np.roll(e, 5000)], 1)


def loop():
    s = Song('parrot', bpm=112, beats=2, bars=32, key=KEY, title='Captain Parrot')

    def lilt(b):                            # a jig is not three equal eighths: long, short, middling
        k = math.floor(b + 1e-9)
        x = b - k
        return k + float(np.interp(x, (0, 1 / 3, 2 / 3, 1), (0, .358, .682, 1)))
    s.warp = lilt
    s.space(main='studio', room='room')
    s.delay(time=2 / 3, fb=.3, lpf=4200)
    s.master(thr=-16, ratio=1.9, drive=1.2, eq=((320, -1.5, .9), (3000, 1, .8), (8000, 1.5, .7)))
    for b, n_ in ((0, 'A'), (8, 'A2'), (16, 'B'), (24, 'C')):
        s.section(b, n_)
    ha, ha2, hb, hc = s.harmony(A, 0), s.harmony(A, 8), s.harmony(B, 16), s.harmony(C, 24)
    full = ha + ha2 + hb + hc

    acc = s.track('accordion', 'accordion', level=0, pan=-.15, rev=.14, role='lead', musette=14)
    acc2 = s.track('accordion2', 'accordion', level=-7, pan=-.4, rev=.12, musette=11, fx=[eq(hpf=200)])
    fid = s.track('fiddle', 'fiddle', level=0, pan=.22, rev=.18, role='lead', fx=[eq((2800, 1.5, .8))])
    pol = s.track('parrot', 'parrot', level=-3, pan=.5, rev=.14, dly=.10, space='room')
    gtr = s.track('bouzouki', 'guitar_steel', level=-6, pan=.4, rev=.10, space='room', det=(0, 5), rel=.05, fx=[eq((2800, 2, .8), hpf=170)])
    men = s.track('crew', 'choir', level=.8, rev=.22, vowel='o', male=True, a=.05, r=.14, vib=12, fx=[eq((700, 2, .8), (2300, 4, .8))], role='lead')
    tub = s.track('tuba', 'tuba', level=-3.5, rev=.08, space='room')
    hey = s.track('hey', 'crew_hey', level=-3, rev=.18)
    bass = s.track('bass', 'upright_bass', level=-2, rev=.05, space='room', role='bass', fx=[drive(1.9, .55)])
    d = s.drums(level=-1, rev=.10, space='room')
    d.voice('k', 'stomp', gain=0).voice('b', 'bubon', gain=0, f=118, jingle=0, pan=-.12).voice('g', 'bubon', gain=-1, f=205, jingle=0, pan=.12)
    d.voice('m', gain=4, pan=.35).voice('x', 'claps_crowd', gain=0).voice('w', 'woodblock', gain=1, pan=-.45, f=1250).voice('y', 'woodblock', gain=1, pan=-.3, f=960).voice('i', 'shaker', gain=1, pan=-.35)
    fx_ = s.drums('fx', level=-12, rev=.2, role='fx')
    s.bed('sea', sea, level=-20)

    # the tune
    acc.seq(0, HOOK, .85)
    acc.seq(0, HOOK, .5, tr=-12)
    fid.seq(8, REEL, .88)
    acc.seq(8, SECOND, .72)
    fid.seq(16, SAIL, .9)
    fid.seq(16, SAIL, .5, tr=-12)
    men.seq(24, CREW, .85, tr=12)
    men.seq(24, CREW, .8)
    tub.seq(24, CREW, .7)
    fid.seq(31, RUN, .9)
    acc.seq(31, J('r/3 A4+E5/1 B4+E5/1 C#5+G5/1'), .85)
    fid.seq(4, J('r/6 | r/3 r/1 B4/1 D5/1 | r/6 | r/6'), .6)
    # C: the fiddle scratches at the crew's long notes
    fid.seq(25, J('r/3 A5/1 (B5)A5/1 F5/1 | r/6 | r/6 | r/6 | r/3 D6/1 (E6)D6/1 A5/1 | r/3 D6/1 B5/1 G5/1'), .7)

    # the parrot repeats the last word
    pol.seq(3, J('r/3 E5/1.4! E5/.6 C5/1'), .9)
    pol.seq(7, J('r/5 D5/1!'), .7)
    pol.seq(11, J('r/2 E5/1 E5/1.4! E5/.6 F#5/1'), .95)
    pol.seq(19, J('r/5 A4/1!'), .6)
    pol.seq(23, J('r/3.8 r/1.2 A5/1!'), .8)
    pol.seq(27, J('r/3 G4/1! C5/1 G4/1!'), .95)
    fx_.hit(31, 1 / 3, 'squawk', .9, pan=.5, gain=5, f=930).hit(15, 1 + 2 / 3, 'squawk', .7, pan=.5, gain=3, f=1040, length=.22)

    # strums: down on the beat, quick up on the third eighth
    prev = None
    for bar_, beat, c, dur in full:
        prev = chord(c, 'G4' if bar_ < 16 else 'A4', prev, 3)
        if 24 <= bar_ < 28:
            continue
        for q in range(int(dur)):
            gtr.strum(bar_, beat + q, [prev[0] - 12] + prev if bar_ >= 16 else prev, .5, .80 if (beat + q) % 2 == 0 else .72, spread=.007)
            if not (bar_ % 8 in (3, 7) and q + beat == 1):
                gtr.strum(bar_, beat + q + 2 / 3, prev, .22, .55, spread=.005, up=True)
        if 16 <= bar_ < 24:                 # B: accordion breathes off the beat
            for q in range(int(dur)):
                acc2.note(bar_, beat + q + 1 / 3, prev, .20, .6).note(bar_, beat + q + 2 / 3, prev, .22, .75)

    # bass: root, fifth, and a skip into the next bar
    n_ = len(full)
    for i, (bar_, beat, c, dur) in enumerate(full):
        b, nx = bassnote(c, 'D2'), bassnote(full[(i + 1) % n_][2], 'D2')
        five = b - 5 if b - 5 >= 29 and b > 34 else b + 7
        if bar_ == 31:
            bass.seq(31, J('A2/2! r/1 A2/1 B2/1 C#3/1'), .85)
        elif dur < 2:
            bass.note(bar_, beat, b, .55, .85).note(bar_, beat + 2 / 3, five, .25, .6)
        elif bar_ % 8 == 7:                 # the limp
            bass.note(bar_, 0, b, .28, .9).note(bar_, 1 / 3, b, .28, .8).note(bar_, 1, b, .5, 1.0)
        elif 24 <= bar_ < 28:
            bass.note(bar_, 0, b, .8, .9).note(bar_, 1, b, .5, .75)
        else:
            bass.note(bar_, 0, b, .60, .95).note(bar_, 1, five, .55, .78)
            if bar_ % 2 == 1 or bar_ >= 16:
                bass.note(bar_, 1 + 2 / 3, step(nx, -1 if nx > five else 1, KEY), .26, .65)
    # answers from the deck: two stamps in the holes of the hook
    for b in (3, 11):
        bass.seq(b, J('r/3 A2/2!* A2/1*' if b == 3 else 'r/3 A2/1* G2/1* E2/1*'), .8)
    for b, q, v in ((7, 1, .9), (15, 0, .7), (15, 1, 1.0), (19, 1, .7), (23, 0, .75), (23, 1, 1.0), (27, 1, .9)):
        hey.note(b, q, ['D3', 'A3', 'D4'] if b in (7, 15) else ['E3', 'A3', 'E4'] if b != 27 else ['G2', 'C3', 'G3'], .4, v)

    # drums
    d.pat(0, 7, k='x..o..', b='x.gx.g', g='..x..o', m='..x..x')
    d.pat(7, 1, k='xx.X..', b='xx.X..', m='xx.X..', x='...X..')
    d.pat(8, 7, k='x..x..', b='x.gx.g', g='..x..x', m='x.xx.x', i='xgoxgo', x='...x..')
    d.pat(15, 1, k='xx.X..', b='xx.X..', m='xx.X..', x='xx.X..')
    d.pat(16, 7, k='x..x..', b='xg.xg.', g='..xx.x', m='xoxxox', w='x.xx.x|xoxx.x', x='...x..')
    d.pat(23, 1, k='xx.X..', b='xx.X..', m='xx.X..', x='xx.X..', w='xx.X..')
    d.pat(24, 4, k='X..X..', w='...x..|..xx.x', y='x.....|x.....', x='...o..')
    d.pat(28, 2, k='X..X..', b='x.gx.g', g='..x..x', w='...x..|..xx.x', y='x.....', m='..x..x', x='...x..')
    d.pat(30, 1, k='X..X..', b='xoxxox', g='.x.xxx', m='x.xx.x', x='...x..')
    d.pat(31, 1, k='X.....', b='X..xxX', g='...xxX', m='X..xxx')
    d.hit(0, 0, 'splash', .6, pan=.3).hit(8, 0, 'splash', .5, pan=-.3).hit(16, 0, 'c', .6, pan=.3)
    fx_.hit(16, 0, 'whoosh', .9, end=True, length=.9, f=1300).hit(16, 0, 'coins', .6, pan=-.3, gain=4).hit(24, 0, 'whoosh', .8, length=1.6, f=700).hit(0, 0, 'coins', .4, pan=-.4)
    return s


def sting():
    """Accordion swagger, two stamps, 'hey!', a coin on the deck."""
    s = Song('parrot', bpm=112, beats=2, seconds=1.7, key=KEY, lufs=-12.5)
    s.space(main='studio', room='room')
    a = s.track('accordion', 'accordion', level=0, rev=.18, musette=14)
    a.seq(0, J('D5/.5 E5/.5 F5/.5 G5/.5 A5/1! F5/.5 E5/.5 D4+A4+D5/1!* D4+A4+D5/1* r/1 D4+A4+D5+F5/2.4!'), .9)
    f = s.track('fiddle', 'fiddle', level=-4, pan=.3, rev=.2)
    f.seq(0, J('D5/.5 E5/.5 F5/.5 G5/.5 A5/1! F5/.5 E5/.5 D5/1!* D5/1* r/1 A5/2.4!'), .85)
    b = s.track('bass', 'upright_bass', level=-3, rev=0, fx=[drive(1.9, .5)])
    b.seq(0, J('r/4 D2/1* D2/1* r/1 D2/2.4!'), 1)
    h = s.track('hey', 'crew_hey', level=-1, rev=.2)
    h.note(0, 7 / 3, ['D3', 'A3', 'D4'], .4, 1)
    d = s.drums(level=-3, rev=.14)
    for q, v in ((4 / 3, .8), (5 / 3, .8), (7 / 3, 1)):
        d.hit(0, q, 'stomp', v).hit(0, q, 'b', v).hit(0, q, 'tambourine', v)
    d.hit(0, 7 / 3, 'claps_crowd', .9).hit(0, 7 / 3 + .1, 'coins', .5, length=.2, gain=1)
    return s


def react():
    """Squawk, its echo off the cliffs, coins."""
    s = Song('parrot', bpm=112, beats=2, seconds=1.5, key=KEY, lufs=-14)
    s.space(main='studio')
    s.delay(time=.36, fb=.42, lpf=4500, hpf=500)
    d = s.drums(level=0, rev=.18, dly=.40)
    d.hit(0, 0, 'squawk', 1, f=900, length=.24)
    c = s.drums('coins', level=-2, rev=.15)
    c.hit(0, .75, 'coins', .9)
    p = s.track('parrot', 'parrot', level=-2, pan=.4, rev=.15)
    p.note(0, 1.85, 'A4', .10, .8).note(0, 2.05, 'D5', .2, .95)
    return s
