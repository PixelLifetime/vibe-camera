"""Carol Star: a small mixed choir goes from door to door with a paper star and a pop drummer. 6/8 (two dotted beats a bar), G major.
A carol of our own: words are only la, o, e, hei. All tunes are ours.
A  verse in thirds   A2  accordion and drums fill up, violin answers   B  voices climb in, one after the other; the smallest one starts too early: shh!
C  refrain to shout along   C2  the same with bells on top
"""
from kit import *
from kit import _membrane, _jingles

KEY = 'G major'
A = 'G | C G | Em7 A7 | D'
A2 = 'G | C G | Am7 | D7 G'
B = 'Em | D/F# | Am7 C | D7'
C = 'G D/F# | Em | C | G D'
C2 = 'G D/F# | Em C | Am G/B D7 | G D7'


def six(text):
    """Write 6/8 in eighths: /2 is a quarter note; a kit beat is three eighths."""
    return re.sub(r'/([\d.]+)', lambda m: f'/{float(m[1]) / 3:.6f}', text)


VERSE = '''B4/2! D5/1 G5/2! F#5/1 | E5/2! C5/1 D5/2 r/1 | B4/2! D5/1 A5/2! G5/1 | F#5/1! G5/1 A5/1 D5/2 r/1'''
VERSE_L = '''G4/2! B4/1 D5/2! D5/1 | C5/2! G4/1 B4/2 r/1 | G4/2! B4/1 C#5/2! E5/1 | D5/1! E5/1 F#5/1 A4/2 r/1'''
VERSE2 = '''B4/2! D5/1 G5/2! F#5/1 | E5/2! G5/1 D5/2 r/1 | C5/1! E5/1 G5/1 A5/2! G5/1 | F#5/1! A5/1 F#5/1 G5/2 r/1'''
VERSE2_L = '''G4/2! B4/1 D5/2! D5/1 | C5/2! E5/1 B4/2 r/1 | A4/1! C5/1 E5/1 E5/2! E5/1 | D5/1! F#5/1 D5/1 B4/2 r/1'''
CLIMB = '''E4/1! F#4/1 G4/1 B4/2! r/1 | F#4/1! G4/1 A4/1 D5/2! r/1 | A4/1! B4/1 C5/1 E5/1! F#5/1 G5/1 | A5/1.4!* r/4.6'''
CLIMB_L = '''r/6 | D4/1! E4/1 F#4/1 A4/2! r/1 | E4/1! G4/1 A4/1 C5/1! D5/1 E5/1 | F#5/1.4!* r/4.6'''
SHOUT = '''G5/2! G5/1 D5/2! D5/1 | B5/2! A5/1 G5/2 r/1 | E5/2! E5/1 G5/2! C6/1 | B5/1! A5/1 G5/1 A5/2! r/1 |
           G5/2! G5/1 D5/2! D5/1 | B5/2! A5/1 G5/2 E5/1 | C6/2!* B5/2!* A5/2!* | G5/2! r/4'''
SHOUT_L = '''D5/2! D5/1 A4/2! A4/1 | G5/2! F#5/1 E5/2 r/1 | C5/2! C5/1 E5/2! G5/1 | G5/1! F#5/1 D5/1 F#5/2! r/1 |
             D5/2! D5/1 A4/2! A4/1 | G5/2! F#5/1 E5/2 C5/1 | E5/2!* G5/2!* F#5/2!* | D5/2! r/4'''
SHOUT_B = '''G3/2! B3/1 A3/2! D3/1 | E3/2! B3/1 G3/2 r/1 | C4/2! G3/1 E3/2! E3/1 | G3/2! B3/1 D4/2! r/1 |
             G3/2! B3/1 A3/2! D3/1 | E3/2! B3/1 C4/2 G3/1 | A3/2!* B3/2!* D4/2!* | B3/2! r/4'''

_V = {'a': ((760, 13, 4.5), (1180, 12, 5), (2650, 12, 5), (3500, 8, 5)), 'o': ((470, 13, 4.5), (860, 11, 5), (2550, 9, 5), (3300, 7, 5)),
      'u': ((350, 13, 4), (760, 8, 4), (2400, 6, 5), (3200, 4, 5)), 'e': ((520, 12, 4.5), (1800, 11, 6), (2600, 11, 6), (3500, 8, 5)),
      'i': ((320, 11, 4), (2200, 12, 7), (2950, 11, 7), (3600, 8, 5))}


@phrase_inst
def carol(ph, rng, vowel='a', voices=4, kind='w', a=.020, r=.09, vib=13, glide=.035, on=1.0, width=.8, scoop=.4, breath=.04, spread=8):
    """People who sing because it is fun: each note begins with lips or tongue ('la', 'mo') and then the mouth opens. kind w(omen) m(en) k(id)."""
    k = {'w': 1.0, 'm': .84, 'k': 1.22}[kind]
    det = rng.permutation(np.linspace(-1, 1, voices)) * spread if voices > 1 else np.zeros(1)
    out = 0
    for v in range(voices):
        p = [(t0, d, m + det[v] / 100, vv) for t0, d, m, vv in ph]
        f, A_, l = curves(p, rng, glide=glide, a=a * rng.uniform(.8, 1.3), r=r, dip=.35, dipw=.022, vib=vib * rng.uniform(.6, 1.2), vib_rate=rng.uniform(5, 6), vib_delay=.18, scoop=scoop, scoop_t=.03, drift_c=5, accent=.15)
        y = osc('glottal', f, cut=np.minimum(5200 + 5200 * A_, 10000), poles=2, phase=rng.uniform()) * A_ + noise(len(f), rng, 1500, 7000) * A_ * breath
        j = ns(abs(rng.normal(0, .006)))
        out = out + pan2(np.concatenate([np.zeros(j), y[:len(y) - j]]), width * (2 * v / max(1, voices - 1) - 1) if voices > 1 else 0)
    out = out / voices ** .5
    x = body(out, tuple((f_ * k, g, q) for f_, g, q in _V[vowel]), hpf=130 if kind == 'm' else 190, lpf=7000, tilt=.3)
    if on:
        t = tt(len(out))
        w = np.zeros(len(out))
        for t0, d, m, v in ph:
            w = np.maximum(w, np.exp(-((t - max(t0, 0) - .012) / .024) ** 2))
        w = (w * on)[:, None]
        x = x * (1 - w) + body(out, ((290 * k, 10, 3), (1100 * k, -4, 1), (2500 * k, 4, 4)), hpf=150, lpf=2600) * w * .8
    return x


@inst
def hei(f, dur, vel, rng, voices=6, kind=1.0):
    """'Hei!': breath, vowel e to i, thrown away at the end."""
    n = ns(.36)
    t = tt(n)
    out = np.zeros((n, 2))
    for v in range(voices):
        r = 2 ** (rng.normal(0, .35) / 12) * (1 + .09 * np.sin(np.clip(t / .11, 0, 1) * np.pi / 2) - .24 * np.clip((t - .15) / .2, 0, 1) ** 1.4)
        y = osc('glottal', f * r * (1 + .006 * drift(n, rng, 30)), cut=8500, poles=2) * np.clip((t - .016) / .022, 0, 1)
        y += noise(n, rng, 900, 5500) * (.55 * np.exp(-t / .020) + .05)
        x = np.zeros(n)
        k = ns(abs(rng.normal(0, .009)))
        x[k:] = (y * np.exp(-np.maximum(t - .14, 0) / .06))[:n - k]
        out += pan2(x, rng.uniform(-.8, .8))
    a = body(out, ((570 * kind, 14, 5), (1820 * kind, 13, 6), (2600 * kind, 12, 6), (3500, 8, 6)), hpf=170, lpf=7000)
    b = body(out, ((330 * kind, 12, 5), (2250 * kind, 14, 7), (3000 * kind, 11, 7)), hpf=170, lpf=7000)
    w = np.clip((t - .10) / .12, 0, 1)[:, None]
    return (a * (1 - w) + b * w) * vel * gate(n, .31, .04)[:, None]


@inst
def handbell(f, dur, vel, rng):
    """A bronze bell in a gloved hand: strike note, its twelfth, a little shimmer."""
    n = ns(1.7)
    k = min(1.5, (700 / f) ** .5)
    R = np.array([1, 1.004, 3.0, 3.012, 5.35, 8.1, .5])
    A_ = np.array([1, .5, .34, .2, .13 * (.3 + vel), .05 * vel, .10])
    x = modal(f * R, A_, np.array([1.9, 1.6, 1.0, .9, .45, .2, 1.2]) * k, n, rng.uniform(0, .5, 7))
    m = ns(.012)
    x[:m] += noise(m, rng, 2500, 8000) * np.exp(-tt(m) / .002) * .15 * vel
    return x * np.clip(tt(n) / .0008, 0, 1) * gate(n, 1.5, .15) * (.25 + .75 * vel)


@sound
def deepdrum(vel, rng, f=62):
    """Carolers' big drum, carried on the belly."""
    n = ns(.55)
    x = _membrane(f, n, 1.1, .024, .15, (1, 1.6, 2.35, 3.4), (1, .75, .5, .35))
    x += noise(n, rng, 250, 2200) * np.exp(-tt(n) / .012) * .8 * (.3 + vel)
    return shape_sat(x * (.35 + .65 * vel), 2.3, .12) * gate(n, .45, .08)


@sound
def shh(vel, rng, length=.42):
    """A finger on somebody's lips."""
    n = ns(length + .05)
    t = tt(n)
    x = body(rng.standard_normal(n), ((2500, 16, 2.2), (3900, 14, 2), (6500, 5, 2)), hpf=1500, lpf=8000)
    return x * np.clip(t / .018, 0, 1) * (.75 + .25 * np.exp(-t / .06)) * gate(n, length - .05, .12) * vel


@sound
def cough(vel, rng, f=230):
    """'H-hm!'"""
    n = ns(.17)
    t = tt(n)
    x = osc('glottal', f * (1.15 - .9 * t), cut=4000, poles=2) * np.clip((t - .025) / .015, 0, 1) + noise(n, rng, 500, 3500) * (.6 * np.exp(-t / .02) + .15)
    return body(x, ((420, 10, 3), (1300, 8, 3), (2500, 6, 4)), hpf=150, lpf=4500) * np.exp(-np.maximum(t - .05, 0) / .035) * vel


def sing(tr, bar, text, vel, vowels='a o a e', tr_=0, dyn=None, **kw):
    """seq() with one vowel per note, in turn."""
    n0 = len(tr.ev)
    tr.seq(bar, six(text), vel, tr=tr_, dyn=dyn, **kw)
    vs = vowels.split()
    for i, e in enumerate(tr.ev[n0:]):
        e['kw']['vowel'] = vs[i % len(vs)]


def loop():
    s = Song('zirka', bpm=72, beats=2, bars=20, key=KEY, title='Carol Star')
    s.space(main='plate', room='room', far='hall')
    s.master(thr=-16.5, ratio=2.0, drive=1.2, eq=((330, -1.5, .9), (2500, 2, .8), (8500, 1, .7)))
    for b, n_ in ((0, 'A'), (4, 'A2'), (8, 'B'), (12, 'C'), (16, 'C2')):
        s.section(b, n_)
    full = []
    for i, x in enumerate((A, A2, B, C, C2)):
        full += s.harmony(x, i * 4)
    E = 1 / 3                                   # one eighth

    hi = s.track('choir_hi', 'carol', level=0, pan=-.10, rev=.22, space='far', role='lead', early=.022)
    lo = s.track('choir_lo', 'carol', level=-3, pan=.22, rev=.22, space='far', voices=3, early=.020)
    men = s.track('men', 'carol', level=-4.5, pan=.05, rev=.18, space='far', voices=3, kind='m', early=.020)
    kid = s.track('kid', 'carol', level=-1, pan=.38, rev=.18, voices=1, kind='k', role='lead', vib=6, on=.6, early=.01, human=(0, 0))
    hey_ = s.track('hei', 'hei', level=-2, rev=.22, space='far')
    vln = s.track('violin', 'fiddle', level=-3, pan=.36, rev=.22, vib=18, a=.03, dip=.4)
    acc = s.track('accordion', 'accordion', level=-9, pan=-.34, rev=.10, space='room', musette=12, fx=[widen(15, .5)])
    bell = s.track('bells', 'handbell', level=-5, pan=-.22, rev=.35, space='far')
    bass = s.track('bass', 'electric_bass', level=-1, rev=0, role='bass', tone=1.3, duck=.25)
    d = s.drums(level=-1, rev=.10, space='room', fx=[drive(1.6, .6)])
    d.voice('k', 'deepdrum', gain=0).voice('m', 'tambourine', gain=1.5, pan=.30).voice('j', 'sleigh', gain=0, pan=-.30).voice('x', 'claps_crowd', gain=-2).voice('s', 'snare', gain=-3.5, f=200, decay=.10)
    d.voice('z', 'stomp', gain=-2)
    who = s.drums('smallest', level=-2, rev=.15, role='fx', human=(0, .03))

    # the carol
    sing(hi, 0, VERSE, .92, 'a o e a a o a o e a o e a o a')
    sing(lo, 0, VERSE_L, .86, 'a o e a a o a o e a o e a o a')
    sing(hi, 4, VERSE2, .88, 'a o e a a o a o e a a e o a a')
    sing(lo, 4, VERSE2_L, .8, 'a o e a a o a o e a a e o a a')
    sing(men, 0, 'G3/5 r/1 | C4/3 G3/2 r/1 | E3/3 A3/2 r/1 | D4/5 r/1', .62, 'o')
    sing(men, 4, 'G3/3 G3/2 B3/1 | C4/3 G3/2 r/1 | A3/3 C4/2 A3/1 | D4/3 G3/2 r/1', .7, 'o o a')
    sing(men, 8, CLIMB, .85, 'o a o a', tr_=-12)
    sing(hi, 8, CLIMB.split('|', 1)[0] + '| r/6 | r/6 | r/6', .55, 'o a o a')
    sing(hi, 9, CLIMB.split('|', 1)[1], .9, 'o a o a e o a o e a a')
    sing(lo, 8, CLIMB_L, .82, 'o a o a e o a o e a a')
    sing(hi, 12, SHOUT, .98, 'e i a a a e a a e a a a a o e a')
    hi.auto([(0, 0), (11.9, 0), (12, .4), (15.9, .4), (16, 2.0), (19.6, 2.0), (20, 0)])
    sing(lo, 12, SHOUT_L, .9, 'e i a a a e a a e a a a a o e a')
    sing(men, 12, SHOUT_B, .9, 'a o a o')
    # bar 11: the smallest one could not wait
    kid.note(11, 1.6 * E, 'G5', 1.0 * E, 1.0, vowel='e').note(11, 2.7 * E, 'G5', .55 * E, .9, vowel='i')
    kid.note(11, 3.25 * E, note('G5') - .4, .30 * E, .55, slur=True)
    who.hit(11, 3.45 * E, 'shh', 1.0, pan=-.15, length=.36, gain=3).hit(11, 5.15 * E, 'cough', .7, pan=.38, f=330, gain=-2)

    for b, q, ps, v in ((3, 5, 'D4 A4', .55), (7, 5, 'G4 B4 D5', .85), (13, 5, 'B3 E4 G4 B4', 1.0), (15, 5, 'A3 D4 F#4 A4', 1.0), (19, 2, 'G3 D4 G4 B4', .9), (19, 3, 'A3 D4 F#4 A4', 1.05)):
        hey_.note(b, q * E, ps.split(), .4, v)

    # the violin has something to say in every gap
    vln.seq(1, six('r/4 B5/.5! ~C6/.5 ~D6/1*'), .75)
    vln.seq(3, six('r/3 F#5/.5! ~A5/.5 ~D6/1.5!%  r/.5'), .75)
    vln.seq(4, six('r/6 | r/4 G5/.5! ~A5/.5 ~B5/1* | r/6 | r/4 D6/.5! ~B5/.5 ~G5/1*'), .75)
    vln.seq(8, six('E5/6_ | ~D5/6_ | C5/3 ~E5/3 | F#5/1!* r/5'), .6, a=.08)
    vln.seq(12, six('''B5/2! ~D6/1 A5/2 ~F#5/1 | G5/1! ~F#5/1 ~E5/1 G5/.5! ~A5/.5 ~B5/2* | G5/2! ~E5/1 C6/2 ~E6/1 | D6/1 ~C6/1 ~B5/1 D6/.5! ~C6/.5 ~A5/2* |
                       B5/2! ~D6/1 A5/2 ~F#5/1 | G5/1! ~A5/1 ~B5/1 E6/1! ~D6/1 ~C6/1 | E6/2!* D6/2!* F#6/2!* | G6/1.6!* r/1.4 D5/.5! ~E5/.5 ~F#5/.5 ~A5/.5 ~C6/.5 ~D6/.5'''), .8)
    vln.auto([(0, 0), (11.9, 0), (12, -4), (15.9, -4), (16, -7), (18.9, -6), (19.4, 1), (20, 0)])

    # handbells: two in the verse, a peal in the last round
    for b, q, p, v in ((0, 0, 'G5', .6), (1, 3, 'D6', .6), (2, 0, 'B5', .6), (3, 3, 'A5', .55), (4, 0, 'G5', .6), (5, 3, 'D6', .6), (7, 3, 'G6', .7), (8, 0, 'B5', .6), (9, 0, 'D6', .6), (10, 0, 'E6', .6), (10, 3, 'G6', .7), (11, 0, 'A6', .8), (11, 0, 'D6', .7),
                       (12, 0, 'G6', .9), (12, 0, 'D6', .8), (13, 0, 'B6', .8), (14, 0, 'G6', .8), (15, 3, 'A6', .8)):
        bell.note(b, q * E, p, 1, v)
    bell.seq(16, six('G6/1! D6/1 B5/1 F#6/1! D6/1 A5/1 | G6/1! E6/1 B5/1 G6/1! E6/1 C6/1 | E6/2! D6/2! F#6/2! | G6+B5+D6/3!_ D6/1 A6/1 F#6/1'), .70)

    bell.auto([(0, 0), (15.9, 0), (16, -3.5), (18.9, -3.5), (19, 0), (20, 0)])
    lo.auto([(0, 0), (15.9, 0), (16, -1.5), (19, -1.5), (20, 0)])

    # accordion breathes on the off-beats, bass walks root and fifth
    prev = None
    for bar_, beat, c, dur in full:
        prev = chord(c, 'B3', prev, 3)
        r = bassnote(c, 'G2' if bar_ >= 12 else 'E2')
        if bar_ == 11:
            acc.note(11, 0, ['D4', 'F#4', 'A4', 'C5'], .42, .9)
            bass.note(11, 0, 'D2', .42, 1.0)
            continue
        if bar_ == 19 and beat >= 1:
            acc.note(19, 1, ['F#3', 'A3', 'C4', 'D4'], .9, .8)
            bass.note(19, 1, 'D2', .6, .95).note(19, 5 * E, 'D3', .28, .8)
            continue
        if bar_ == 18:
            acc.note(18, beat, prev, .5, .95)
            bass.note(18, beat, r, .5, 1.0)
            continue
        for q in range(int(round(dur))):
            t0 = beat + q
            if 8 <= bar_ < 11:
                acc.note(bar_, t0, prev, .98, .55 + .1 * (bar_ - 8))
            else:
                acc.note(bar_, t0 + 1 * E, prev, .22, .55).note(bar_, t0 + 2 * E, prev, .26, .8)
            five = r + 7 if r + 7 < 47 else r - 5
            if '/' in c:                        # the fifth of the chord, not of the bass note
                five = min((note('A1') + 12 * o for o in range(3)), key=lambda m: abs(m - r)) if c[0] == 'D' else r
            p = r if (q == 0 or dur < 2) else five
            if bar_ < 4:
                bass.note(bar_, t0, p, .8, .85)
            else:
                bass.note(bar_, t0, p, .55, .95).note(bar_, t0 + 2 * E, p + (12 if p + 12 < 52 else 0) if bar_ >= 12 else p, .26, .7)

    # drum, hands, jingles: twelve steps are a bar
    d.pat(0, 3, .92, k='X.....x.....', m='x.o.x.x.o.x.', x='......o.....')
    d.pat(3, 1, .92, k='X.....x...o.', m='x.o.x.x.o.x.', x='......o.....', z='......x.....')
    d.pat(4, 3, k='X...o.....x.', s='......X.....', m='x.ogx.x.ogx.', j='x.....x.....', x='......x.....')
    d.pat(7, 1, k='X...o.x...x.', s='......X...oo', m='x.ogx.x.ogx.', j='x.....x.....', x='......x...x.')
    d.pat(8, 1, k='X.....x.....', m='x...o.x...o.', z='x.....x.....')
    d.pat(9, 1, k='X.....x...x.', m='x.o.o.x.o.o.', z='x.....x.....', s='..........oo')
    d.pat(10, 1, k='X...x.x...x.', m='xoxoxoxoxoxo', z='x.....x.....', s='g.g.o.ooxxXX')
    d.hit(11, 0, 'k', 1.05).hit(11, 0, 'splash', .8, gain=-2).hit(11, 0, 'z', .8)
    d.hit(11, 2.7 * E, 'j', .4)
    d.pat(12, 3, k='X...x.....x.', s='......X.....', m='x.xgx.x.xgx.', j='x.....x.....', x='......X.....', z='x.....x.....')
    d.pat(15, 1, k='X...x.....x.', s='......X...xx', m='x.xgx.x.xgx.', j='x.....x.....', x='......X...X.', z='x.....x.....')
    d.pat(16, 2, k='X...x.....x.', s='......X...o.', m='xoxoxoxoxoxo', j='x...x.x...x.', x='......X.....', z='x.....x.....')
    d.pat(18, 1, k='X...X...X...', s='x...x...X...', m='x...x...x...', j='x...x...x...', x='x...x...X...', z='x...x...x...')
    d.pat(19, 1, k='X.....X.....', s='......x.oxxX', m='x...x.x.o.x.', x='....x.X.....', z='x.....x.....')
    d.hit(0, 0, 'splash', .5, pan=.3).hit(4, 0, 'splash', .5, pan=-.3).hit(12, 0, 'c', .95, pan=.2).hit(16, 0, 'c', .8, pan=-.2)
    return s


def sting():
    """Knock, knock, and the whole star lights up."""
    s = Song('zirka', bpm=72, beats=2, seconds=1.5, key=KEY, lufs=-12.5)
    s.space(main='plate', far='hall')
    a = s.track('hi', 'carol', level=0, pan=-.1, rev=.25, space='far', a=.012)
    sing(a, 0, 'D5/.5! G5/.5! B5/3.4!', 1.0, 'e a a')
    b = s.track('lo', 'carol', level=-2.5, pan=.2, rev=.25, space='far', voices=3, a=.012)
    sing(b, 0, 'B4/.5! D5/.5! G5/3.4!', .95, 'e a a')
    m = s.track('men', 'carol', level=-4, rev=.2, space='far', voices=3, kind='m', a=.012)
    sing(m, 0, 'D3/.5! B3/.5! D4/3.4!', .9, 'e a a')
    c = s.track('bells', 'handbell', level=-3, rev=.3)
    for i, p in enumerate(('G5', 'B5', 'D6', 'G6', 'B6')):
        c.note(0, .333 + i * .075, p, 1, .75 + .06 * i)
    u = s.track('bass', 'electric_bass', level=-4, rev=0, tone=1.3)
    u.note(0, .333, 'G2', 1.3, 1)
    d = s.drums(level=-2, rev=.15)
    d.hit(0, 0, 'deepdrum', .7).hit(0, .167, 'deepdrum', .7).hit(0, .333, 'deepdrum', 1.05).hit(0, .333, 'c', .7).hit(0, .333, 'claps_crowd', .9).hit(0, .333, 'sleigh', 1).hit(0, .667, 'sleigh', .6).hit(0, 1.0, 'sleigh', .5)
    return s


def react():
    """Hei! with bells on."""
    s = Song('zirka', bpm=72, beats=2, seconds=.9, key=KEY, lufs=-14)
    s.space(main='studio')
    h = s.track('hei', 'hei', level=0, rev=.18, human=(0, 0))
    h.note(0, 0, ['G4', 'B4', 'D5', 'G5'], .5, 1.05)
    c = s.track('bells', 'handbell', level=-3, rev=.25, human=(0, 0))
    c.note(0, .02, ['G5', 'D6'], 1, .9).note(0, .22, 'B6', 1, .9).note(0, .36, 'G6', 1, .8).note(0, .50, 'D7', 1, .8)
    d = s.drums(level=-4, rev=.12, human=(0, 0))
    d.hit(0, .02, 'sleigh', 1.0, gain=2).hit(0, .36, 'sleigh', .6, gain=2).hit(0, .02, 'deepdrum', .6)
    return s
