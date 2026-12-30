"""Mavka: her hair is the forest, and a year goes by in sixteen bars. A long wooden flute with a lot of air in it slides over a deep, slow beat in
3 + 3 + 2, kalimba and harp are the leaves, voices stay far behind the trees. B minor. All tunes are ours.
Spring  flute over kalimba, a light beat   Summer  everything in leaf: full drums, harp, voices   Autumn  a new, ripe tune for a low voice, leaves come down
Winter  the first tune in glass, ice ticks. The owl answers at the end of every season, a little worse each time; in winter the forest waits for him.
"""
from kit import *
from kit import _pipe, _cym

KEY = 'B minor'
SPRING = 'Bm9 | Gmaj9 | Em9 | Em7 F#m7'
SUMMER = 'Bm9 | Gmaj9 | Dadd9 | A69'
AUTUMN = 'Gmaj7 | D/F# | Em7 | F#7'
WINTER = 'Bm9 | Gmaj7#11 | Em9 | F#7sus4 F#7'

HOOK = '''B4/1.5! ~F#5/1.5 ~E5/1 | ~C#5/.5 ~D5/1 ~A4/1.5 r/1 | B4/1.5! ~F#5/1.5 ~A5/1 | ~G5/.5 ~F#5/.5 ~E5/.5 ~F#5/1.5_ r/1'''
LEAF = '''B4/.75! ~D5/.75 ~F#5/1.5 ~E5/.5 ~F#5/.5 | ~C#5/.5 ~D5/1 ~A4/1.5 r/.5 B4/.25 ~C#5/.25 | D5/.75! ~E5/.75 ~F#5/1.5 ~A5/.5 ~B5/.5 | ~A5/.75 ~F#5/.75 ~E5/1.25_ r/1.25'''
RIPE = '''D5/1! ~B4/.5 ~D5/1.5 ~E5/1 | ~F#5/1.5 ~E5/.5 ~D5/.5 ~A4/1.25 r/.25 | B4/1! ~G4/.5 ~B4/1.5 ~D5/1 | ~C#5/1.5 ~E5/.5 ~A#4/1.25 r/.75'''
RIPE2 = '''B4/1! ~G4/.5 ~B4/1.5 ~B4/1 | ~D5/1.5 ~A4/.5 ~F#4/.5 ~F#4/1.25 r/.25 | G4/1! ~E4/.5 ~G4/1.5 ~B4/1 | ~A#4/1.5 ~C#5/.5 ~F#4/1.25 r/.75'''


@phrase_inst
def longpipe(ph, rng, vib=15, breath=.20, a=.05, r=.12, dip=.16, glide=.13, scoop=1.3, chiff=.10):
    """A long, plain flute without a mouthpiece: half tone, half wind, slides instead of steps."""
    f, A_, l = curves(ph, rng, glide=glide, a=a, r=r, dip=dip, dipw=.03, vib=vib, vib_rate=4.7, vib_delay=.35, vib_in=.4, scoop=scoop, scoop_t=.06, drift_c=7)
    n = len(f)
    x = osc((1, .34, .22, .10, .07, .03), f, cut=np.minimum(f * (2.2 + 5 * A_), 9000), res=.7, poles=2) * A_ * (1 + .14 * l)
    fm = float(np.median(f))
    nz = noise(n, rng, fm * .9, fm * 2.6) * 1.0 + noise(n, rng, fm * 2.5, 7500) * .7
    puff = np.exp(-tt(n) / .05) * ph[0][3]
    return body(x + nz * (A_ * breath * (1 + .4 * l) + puff * .22), ((900, 3, 1.2), (2300, 3, 1.4)), hpf=200, lpf=8500)


@phrase_inst
def roots(ph, rng, a=.004, r=.09, glide=.10, t60=2.6, grit=2.8):
    """Deep tuned bass that slides, with wood on top so that a phone can tell the notes."""
    f, A_, _ = curves(ph, rng, glide=glide, a=a, r=r, dip=.1, vib=0, drift_c=0, sag=0)
    n = len(f)
    e, k_ = np.zeros(n), np.zeros(n)
    for i, (t0, d, m, v) in enumerate(ph):
        k = ns(t0) if t0 > 0 else 0
        e[k:] = np.maximum(e[k:] * (i > 0), (1 if i == 0 else .85) * np.exp(-6.908 * tt(n - k) / t60))
        if i == 0:
            k_[k:] = 1.4 * np.exp(-tt(n - k) / .012)
    x = np.sin(TWO_PI * np.cumsum(f * (1 + k_)) / SR) * e * A_
    y = shape_sat(x, grit, .3)
    z = body(shape_sat(x * 3, 6.0, .9), ((420, 7, 1.2), (980, 9, 1.3)), hpf=260, lpf=2400) * (.35 + .65 * np.exp(-tt(n) / .25))
    return body(y + .6 * z, ((160, 3, 1.2), (650, 4, 1)), hpf=34, lpf=3000)


@phrase_inst
def rusalka(ph, rng, vib=17, a=.06, r=.16, glide=.10, scoop=.7, breath=.12):
    """One low voice, close to the microphone, mouth nearly closed: between 'oo' and 'oh'."""
    f, A_, l = curves(ph, rng, glide=glide, a=a, r=r, dip=.18, dipw=.03, vib=vib, vib_rate=5.2, vib_delay=.28, scoop=scoop, scoop_t=.05, drift_c=6)
    n = len(f)
    x = osc('glottal', f, cut=np.minimum(3000 + 4500 * A_, 8000), poles=2, phase=rng.uniform()) * A_ * (1 + .1 * l)
    x += noise(n, rng, 1500, 7500) * A_ * breath
    return body(x, ((460, 13, 4), (860, 11, 5), (2650, 11, 5), (3500, 7, 6)), hpf=170, lpf=7500, tilt=.4)


@sound
def owl(vel, rng, f=370, length=.42, bend=.10, puffs=1):
    """'Hoo': a round note blown over the neck of a bottle, a little fur on it."""
    ln = length / (1 + .45 * (puffs - 1))
    n = ns(length + ln * .5 + .06)
    out = np.zeros(n)
    for i in range(puffs):
        m = ns(ln if i == puffs - 1 else ln * .36)
        u = np.linspace(0, 1, m)
        p = f * (1 + bend * np.sin(np.pi * np.clip(u * 1.15, 0, 1)) - .05 * u) * (1 + .012 * np.sin(TWO_PI * 7 * tt(m)))
        ph_ = np.cumsum(p) / SR
        y = (np.sin(TWO_PI * ph_) + .30 * np.sin(2 * TWO_PI * ph_) + .13 * np.sin(3 * TWO_PI * ph_)) * np.sin(np.pi * u ** .65) ** .8
        y += noise(m, rng, f * 1.2, f * 5) * np.sin(np.pi * u ** .6) * .10
        k = ns(i * ln * .5)
        out[k:k + m] += y[:n - k] * (.8 if i < puffs - 1 else 1)
    return out * vel


@sound
def leaves(vel, rng, length=.12, f=1.0):
    """A branch shaken once: dry, light, many small edges."""
    n = ns(length + .05)
    x = np.zeros(n)
    for _ in range(22):
        k = int(n * .8 * rng.beta(1.6, 2.6))
        m = min(n - k, ns(rng.uniform(.004, .014)))
        q = rng.uniform(2600, 7500) * f
        x[k:k + m] += noise(m, rng, q * .75, min(q * 1.5, 13000)) * np.exp(-tt(m) / .004) * rng.uniform(.3, 1)
    return x * vel


@sound
def icetick(vel, rng, f=2790):
    """A drop that froze on the way."""
    n = ns(.22)
    x = modal([f, f * 1.51, f * 2.43, f * 3.31], [1, .55, .35, .15], [.16, .10, .06, .03], n)
    x[:240] += noise(240, rng, 3500, 11000) * np.exp(-tt(240) / .0012) * .7
    return x * vel


@sound
def gust(vel, rng, length=.9, f0=350, f1=2100):
    """Wind through long hair: it starts at the crown and runs down to the tips."""
    n = ns(length)
    u = tt(n) / length
    out = np.zeros((n, 2))
    c = np.log(f0) + (np.log(f1) - np.log(f0)) * np.sin(np.pi * np.clip(u * 1.05, 0, 1)) ** 1.2
    fs = np.geomspace(f0 * .7, f1 * 1.8, 9)
    for ch in range(2):
        nz = rng.standard_normal(n)
        for q in fs:
            out[:, ch] += bp(nz, q * .82, q * 1.22) * np.exp(-((c - np.log(q)) / .34) ** 2)
    whistle_ = np.sin(TWO_PI * np.cumsum(np.exp(c) * 1.02) / SR) * .10
    return (out + whistle_[:, None]) * (np.sin(np.pi * u ** .8) ** 1.2 * (1 + .25 * drift(n, rng, 14)))[:, None] * vel


@sound
def snore(vel, rng, f=62, length=.55):
    """A hedgehog under a leaf."""
    n = ns(length)
    u = tt(n) / length
    p = np.cumsum(f * (1 + .25 * np.sin(np.pi * u))) / SR
    x = np.diff(np.floor(p), prepend=0) * 8 + noise(n, rng, 400, 3000) * (.25 + .5 * (p % 1 < .35))
    return body(x, ((520, 13, 3), (1300, 11, 3.5), (2500, 6, 3)), hpf=250, lpf=4200) * np.sin(np.pi * u) ** 1.2 * vel


def loop():
    s = Song('mavka', bpm=96, beats=4, bars=16, key=KEY, title='Four Seasons, One Hairdo')
    s.space(main='plate', room='room', far='cathedral')
    s.delay(time=.75, fb=.48, lpf=3000, hpf=350, rev=.35)
    s.master(thr=-17, ratio=2.0, drive=1.25, eq=((300, -1.5, .9), (2700, 1.5, .8), (8000, 2.5, .7)))
    for b, n_ in ((0, 'Spring'), (4, 'Summer'), (8, 'Autumn'), (12, 'Winter')):
        s.section(b, n_)
    full = []
    for i, x in enumerate((SPRING, SUMMER, AUTUMN, WINTER)):
        full += s.harmony(x, i * 4)

    fl = s.track('flute', 'longpipe', level=0, pan=-.06, rev=.26, dly=.24, role='lead')
    vo = s.track('voice', 'rusalka', level=0, pan=.05, rev=.22, dly=.10, role='lead', early=.05)
    vo2 = s.track('voice2', 'rusalka', level=-6, pan=-.35, rev=.30, early=.05)
    gl = s.track('glass', 'glass', level=-.5, pan=.06, rev=.30, dly=.22, role='lead')
    kal = s.track('kalimba', 'kalimba', level=-5, pan=.26, rev=.16, dly=.10, fx=[widen(13, .5)])
    hp_ = s.track('harp', 'harp', level=-8, pan=-.28, rev=.22, bright=4600, ring=False, rel=.6, fx=[widen(17, .5)])
    ch = s.track('far', 'choir', level=-10, rev=.6, space='far', vowel='u', a=.4, r=.8)
    pd = s.track('mist', 'pad', level=-13, rev=.2, cut=900, env=.8, a=.5, r=.8, air=.5, duck=.45)
    bs = s.track('roots', 'roots', level=-1.5, rev=0, role='bass')
    d = s.drums(level=-1.5, rev=.10, space='room', human=(4, .07))
    d.voice('k', 'kick', gain=0, f0=49, decay=.20, click=.18, sat=2.3).voice('s', 'snare', gain=-1.5, f=172, decay=.16, wires=.8, crack=.45).voice('n', 'snap', gain=0, pan=-.12)
    d.voice('i', 'rim', gain=0, pan=.12).voice('l', 'leaves', gain=2, pan=.38).voice('v', 'leaves', gain=1, pan=-.40, f=.8).voice('h', gain=0, pan=.22).voice('t', 'taiko', gain=-3, f=84, decay=.26)
    d.voice('c', 'icetick', gain=2, pan=.42).voice('e', 'icetick', gain=1, pan=-.40, f=2349)
    ow = s.drums('owl', level=-3.5, rev=.45, role='fx', human=(0, .02))
    ow.voice('o', 'owl', gain=3, pan=.40)
    fx_ = s.drums('fx', level=-13, rev=.4, role='fx')
    s.bed('air', wind, level=-25)

    # the year, sung
    fl.seq(0, HOOK, .85)
    fl.seq(4, LEAF, .92)
    vo.seq(8, RIPE, .88)
    vo2.seq(8, RIPE2, .7)
    fl.seq(9, 'r/2.5 A5/.5, ~F#5/.5 ~D5/.5 | r/4 | r/2.75 F#5/.25, ~E5/.25 ~C#5/.5 r/.25', .6)
    gl.seq(12, '''B5/1.5! F#6/1.5 E6/1 | C#6/.5 D6/1 A5/1.5 r/1 | B5/1.5! F#6/1.5 A6/1 | F#6/1_ r/3''', .85)
    fl.seq(12, 'r/4 | r/2.5 F#5/.5, ~E5/.25 ~D5/.75_ | r/4 | r/4', .55)
    ch.auto([(0, -4), (3.8, -4), (4, 0), (12, 0), (12.2, -2), (16, -4)])
    prev = None
    for bar_, beat, c, dur in full:
        prev = chord(c, 'D4', prev, 3)
        if 4 <= bar_ < 15:
            ch.note(bar_, beat, [p + (12 if bar_ >= 12 else 0) for p in prev], dur * .97, .7)
        if (bar_, beat) != (15, 2):
            pd.note(bar_, beat, prev, dur * .97, .65)

    # kalimba: three, three, two
    prev = None
    for bar_, beat, c, dur in full:
        if (bar_, beat) == (15, 2):
            continue
        prev = chord(c, 'B4', prev, 4)
        v = sorted(prev)
        v = v if len(v) > 3 else v + [v[0] + 12]
        if bar_ == 15:
            for q, i, vel in ((0, 0, .9), (.5, 1, .6), (1, 2, .5)):
                kal.note(bar_, q, v[i], .5, vel)
            continue
        pt = [(0, 0, .95), (.5, 2, .5), (1, 3, .6), (1.5, 1, .9), (2, 3, .5), (2.5, 2, .6), (3, 0, .85), (3.5, 3, .6)]
        if 4 <= bar_ < 8:
            pt += [(.75, 1, .4), (1.75, 2, .42), (2.75, 1, .4), (3.75, 2, .45)]
        if 8 <= bar_ < 12:
            pt = [(0, 0, .8), (1.5, 1, .75), (2.5, 3, .5), (3, 2, .75)]
        if bar_ >= 12:
            pt = [(0, 0, .75), (1.5, 1, .7), (3, 2, .7)]
        for q, i, vel in pt:
            if beat <= q < beat + dur:
                kal.note(bar_, q, v[i], .5, vel)

    # harp: grows upwards in summer, comes down as leaves in autumn
    sc = scale(KEY, 'B2', 'B6')
    for bar_, beat, c, dur in full:
        r, iv, _ = parse_chord(c)
        tones = [m for m in range(48, 90) if (m - r) % 12 in {i % 12 for i in iv}]
        if 4 <= bar_ < 8:
            lo = [m for m in tones if m >= 54][:8]
            for i in range(8):
                hp_.note(bar_, i * .5 + .25, lo[(i * 3) % 8 if bar_ % 2 else i], .8, .42 + .22 * (i in (0, 3, 6)))
        if 8 <= bar_ < 12:
            hi = [m for m in tones if m <= 88][-9:][::-1]
            for i in range(6 if bar_ != 11 else 7):
                hp_.note(bar_, 1.0 + i * .5 - (.25 if i % 2 else 0), hi[i + (bar_ % 2)], 1.0, .75 - .05 * i)
        if bar_ == 12 or bar_ == 14:
            hp_.strum(bar_, 0, [m for m in tones if 59 <= m <= 80][:5], 3, .6, spread=.045, ring=True)
    up = [m for m in scale('F# phrygian_dominant', 'F#3', 'F#6')]
    for i, p in enumerate(up):                # the wind gets up before spring
        hp_.note(15, 2.75 + 1.22 * (i / len(up)) ** .9, p, .8, .40 + .55 * i / len(up), _raw=True)

    # roots
    for bar_, beat, c, dur in full:
        r = bassnote(c, 'C2')
        five = r + 8 if '/' in c else r + 7 if r + 7 < 48 else r - 5
        if bar_ == 15:
            if beat == 0:
                bs.note(15, 0, r, 1.3, .9)
            continue
        if dur < 4:
            bs.note(bar_, beat, r, 1.4, .85).note(bar_, beat + 1.5, r, .45, .65)
            continue
        if bar_ < 4:
            bs.note(bar_, 0, r, 1.4, .85).note(bar_, 1.5, r, 1.3, .7).note(bar_, 3, five, .8, .65)
        elif bar_ < 8:
            bs.note(bar_, 0, r, 1.35, 1.0).note(bar_, 1.5, r, .4, .75).note(bar_, 2.5, r, .5, .8).note(bar_, 3, r + 12 if r < 36 else r - 5, .5, .8, slur=True).note(bar_, 3.5, r + 7 if r < 40 else r, .4, .7, slur=True)
        elif bar_ < 12:
            bs.note(bar_, 0, r, 1.4, .95).note(bar_, 1.5, five, 1.4, .75, slur=True).note(bar_, 3, r, .9, .8)
        else:
            bs.note(bar_, 0, r, 1.4, .85).note(bar_, 1.5, r, .5, .6)
    bs.seq(15, 'r/3 F#1/.5, ~A#1/.5', .8)

    # the slow beat
    d.pat(0, 3, k='x.....x.....o...', i='........x.....g.', l='x..o..x..o..x.o.', v='..g..g..g..g..g.', n='........o.......')
    d.pat(3, 1, k='x.....x.........', i='........x.......', l='x..o..x..o..x.o.', v='..g..g..g..g..g.')
    d.pat(4, 3, k='x.....x...x.....', s='........X......g', n='........x.......', h='x.oxo.x.x.oxo.xo', l='x..x..x..x..x.x.', v='..o..o..o..o..o.')
    d.pat(7, 1, k='x.....x.........', s='........X...g.oo', h='x.oxo.x.x.......', l='x..x..x..x..x.x.', v='..o..o..o..o..o.')
    d.pat(8, 3, k='x.....x.....x...', s='........x.......', t='x.....x.....o.o.', h='..o...o...o...o.', v='o..x..o..x..o.x.')
    d.pat(11, 1, k='x.....x.........', s='........x.......', t='x.....x.........', v='o..x..o..x..o.x.')
    d.pat(12, 3, k='x.....o.........', c='x..x..x...x..o..', e='.o..x...x..o..x.', i='........o.......')
    d.pat(15, 1, k='X...............', c='x..x............')
    d.hit(4, 0, 'splash', .5, pan=.3).hit(8, 0, 'splash', .4, pan=-.3)
    # the owl: right, right, late and flat, asleep
    ow.hit(3, 3.0, 'o', .8, f=370, length=.40, puffs=2)
    ow.hit(7, 3.0, 'o', .85, f=330, length=.40, puffs=2)
    ow.hit(11, 3.35, 'o', .8, f=349, length=.40, puffs=2, bend=.03)
    ow.hit(15, 1.25, 'o', .95, f=370, length=.55, bend=.22).hit(15, 2.15, 'snore', .8, gain=0, pan=-.35, length=.45)
    fx_.hit(4, 0, 'gust', .8, end=True, length=1.1).hit(8, 0, 'gust', .8, end=True, length=1.1, f1=1500).hit(12, 0, 'gust', .9, end=True, length=1.2, f1=2800).hit(0, 0, 'gust', 1.0, end=True, length=.95, gain=2)
    fx_.hit(12, 0, 'sparkle', .5, pitches=('B6', 'F#7', 'C#7', 'D7'), gap=.09, kind='glass')
    return s


def sting():
    """The wind goes through once and the forest opens its eyes."""
    s = Song('mavka', bpm=96, beats=4, seconds=1.5, key=KEY, lufs=-12.5)
    s.space(main='plate')
    h = s.track('harp', 'harp', level=-2, pan=-.15, rev=.25, bright=5200)
    for i, p in enumerate(('B2', 'F#3', 'B3', 'C#4', 'D4', 'F#4', 'A4', 'B4', 'C#5', 'D5', 'F#5')):
        h.note(0, i * .075, p, 2, .5 + .045 * i)
    f = s.track('flute', 'longpipe', level=0, rev=.25, a=.03, glide=.09)
    f.seq(0, 'B4/.5! ~E5/.35 ~F#5/1.45!_', 1.0)
    k = s.track('kalimba', 'kalimba', level=-3, pan=.25, rev=.2)
    k.note(0, .85, ['B4', 'D5', 'F#5', 'B5'], 1, .95).note(0, 1.6, 'C#6', 1, .7).note(0, 1.85, 'F#6', 1, .8)
    b = s.track('roots', 'roots', level=-2, rev=0)
    b.note(0, .85, 'B1', 1.4, 1)
    c = s.track('far', 'choir', level=-7, rev=.4, vowel='u', a=.12)
    c.note(0, .8, ['B3', 'F#4', 'D5'], 1.4, .9)
    d = s.drums(level=-2, rev=.2)
    d.hit(0, .85, 'gust', .8, end=True, length=.5, gain=-3).hit(0, .85, 'taiko', .9).hit(0, .85, 'leaves', .9, gain=3).hit(0, 1.85, 'icetick', .6)
    return s


def react():
    """A breath of wind, every string of the harp, and somebody woke the owl."""
    s = Song('mavka', bpm=96, beats=4, seconds=.9, key=KEY, lufs=-14)
    s.space(main='studio')
    h = s.track('harp', 'harp', level=-3, pan=-.1, rev=.15, bright=6000, human=(0, .03), ring=False, rel=.3)
    up = ['B3', 'D4', 'E4', 'F#4', 'A4', 'B4', 'D5', 'E5', 'F#5', 'A5', 'B5', 'D6', 'E6', 'F#6']
    for i, p in enumerate(up):
        h.note(0, .03 + i * .058, p, .5, .5 + .035 * i)
    d = s.drums(level=0, rev=.12, human=(0, .02))
    d.hit(0, 0, 'gust', 1.0, length=.62, f0=400, f1=2600, gain=1).hit(0, .86, 'owl', 1.0, f=440, length=.30, bend=.16, gain=3).hit(0, .1, 'leaves', .8, gain=0).hit(0, .4, 'leaves', .7, gain=0)
    return s
