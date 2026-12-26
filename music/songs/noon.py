"""High Noon: two people, one street, nobody remembers why. The hat enters first.
A  whistle hook over the gallop, a twang guitar answers   A2  the whistle climbs, low voices and strings   B  trumpets ride across the ridge
C  everybody stops: a tumbleweed crosses to a jaw harp, then the horses come back
"""
from kit import *

KEY = 'E minor'
A = 'Em | C | Am | B7'
A2 = 'Em | G | Am | B7'
B = 'C | G | D | B7'
C = 'Em | Em | Am | B7'

HOOK = '''(C6)B5/1.5! ~G5/.5 ~E5/1 r/.5 F#5/.5 | (A5)G5/1.5! ~E5/.5 ~C5/1 r/.5 D5/.5 | E5/.5 ~F#5/.5 ~G5/.5 ~A5/.5 C6/1.5! ~B5/.5 | B5/2!_ r/2'''
CLIMB = '''(F#6)E6/1.5! ~B5/.5 ~G5/1 r/.5 A5/.5 | (C6)B5/1.5! ~G5/.5 ~D5/1 r/.5 E5/.5 | E5/.5 ~G5/.5 ~A5/.5 ~B5/.5 C6/1! ~E6/1 | D#6/2.5!_ r/1.5'''
RIDGE = '''E5/.75! G5/.25 C6/2! ~B5/.5 ~A5/.5 | B5/1.5! ~A5/.5 G5/.75 A5/.25* D5/1 | F#5/.75! A5/.25 D6/2! ~C6/.5 ~A5/.5 | B5/1.5! ~A5/.25 ~F#5/.25 D#5/1! r/1'''
RIDGE2 = '''C5/.75! E5/.25 E5/2! ~G5/.5 ~F#5/.5 | G5/1.5! ~F#5/.5 D5/.75 F#5/.25* B4/1 | D5/.75! F#5/.25 F#5/2! ~A5/.5 ~F#5/.5 | F#5/1.5! ~F#5/.25 ~D#5/.25 B4/1! r/1'''


@inst
def jawharp(f, dur, vel, rng, talk=0.0):
    """Boi-oi-oing: a steel reed on one note, the mouth sings an arc of overtones. talk shifts the arc."""
    n = ns(max(dur, .28) + .12)
    t = tt(n)
    u = t / (n / SR)
    k = np.arange(1, int(min(48, 7000 / f)) + 1)
    fk = f * k
    c = 700 * 2 ** (talk + 1.5 * np.sin(np.pi * np.clip(u * 1.5, 0, 1)) + .35 * np.sin(TWO_PI * 7 * t) * np.exp(-t / .3))
    x = np.zeros(n)
    for q, w in zip(fk, 1 / k ** .35):
        g = np.exp(-(np.log2(q / c) / .30) ** 2) + .16 * np.exp(-(np.log2(q / (c * 2.6)) / .35) ** 2) + .05
        x += np.sin(TWO_PI * q * t + 1.7 * q) * g * w
    x += noise(n, rng, 1500, 5000) * np.exp(-t / .005) * 1.2
    return shape_sat(x * .35 * np.exp(-t / .26), 1.4) * gate(n, dur + .05, .1) * vel


@inst
def muted_twang(f, dur, vel, rng):
    """Palm on the strings: the gallop of the rhythm guitar."""
    return INSTRUMENTS['guitar_twang'](f, .07, vel, rng, t60=.5, t60hi=.09, bright=4200, rel=.05, thump=.25, thumpf=180)


@sound
def hoof(vel, rng, f=620):
    """Coconut on a dirt road."""
    n = ns(.13)
    t = tt(n)
    x = modal([f, f * 1.62, f * 2.4], [1, .55, .25], [.055, .04, .02], n) + noise(n, rng, 300, 2200) * np.exp(-t / .010) * .5
    return shape_sat(x * vel, 1.5) * np.clip(t / .0008, 0, 1)


@sound
def spur(vel, rng, steps=1):
    """Rowel of a spur: a loose, ragged jingle that slows down."""
    n = ns(.5)
    out = np.zeros((n, 2))
    k = 0.0
    for i in range(7):
        q = ns(k)
        m = n - q
        f = rng.choice([3650, 4150, 4720, 5480]) * rng.uniform(.985, 1.015)
        y = modal(f * np.array([1, 1.41, 1.93, 2.31]), [1, .7, .45, .2], [.16, .12, .09, .06], m)
        out[q:] += pan2(y * (1 - .10 * i) * rng.uniform(.6, 1), .3 * math.sin(i * 2))
        k += .024 + .011 * i
    return out * vel * gate(n, .42, .06)[:, None]


@sound
def dust(vel, rng, length=.55):
    """Dry puff with settling grains."""
    n = ns(length)
    u = tt(n) / length
    x = noise(n, rng, 400, 3200) * np.exp(-u * 6) * np.clip(tt(n) / .012, 0, 1)
    for _ in range(26):
        k = int(n * rng.uniform(.05, .9))
        m = min(n - k, 160)
        x[k:k + m] += noise(m, rng, 2500, 8000) * np.exp(-tt(m) / .0010) * rng.uniform(.1, .6) * (1 - k / n)
    return pan2(x, 0) * vel


@sound
def weed(vel, rng, length=2.2):
    """A tumbleweed: soft uneven bounces of dry twigs, left to right."""
    n = ns(length + .1)
    out = np.zeros((n, 2))
    k, i = .03, 0
    while k < length - .2:
        m = ns(.17)
        t = tt(m)
        y = noise(m, rng, 900, 5200) * np.sin(np.clip(t / .16, 0, 1) * np.pi) ** 1.4 * (1 + .9 * drift(m, rng, 180))
        q = ns(k)
        out[q:q + m] += pan2(y * rng.uniform(.6, 1), -.8 + 1.6 * k / length)[:n - q]
        k += rng.uniform(.19, .33)
        i += 1
    return out * vel


def loop():
    s = Song('noon', bpm=100, beats=4, bars=16, key=KEY, title='High Noon')
    s.space(main='spring', room='studio', canyon='hall')
    s.delay(time=1.0, fb=.30, lpf=3000)
    s.master(thr=-17, ratio=1.8, drive=1.2, eq=((300, -1, .9), (3200, 2.5, .8), (8000, 3.5, .7)))
    for b, n_ in ((0, 'A'), (4, 'A2'), (8, 'B'), (12, 'C')):
        s.section(b, n_)
    ha, ha2, hb, hc = (s.harmony(x, i * 4) for i, x in enumerate((A, A2, B, C)))
    full = ha + ha2 + hb + hc

    whi = s.track('whistle', 'whistle', level=-1, pan=-.05, rev=.30, space='canyon', dly=.16, role='lead', fx=[eq(hpf=350)])
    twg = s.track('twang', 'guitar_twang', level=-1, pan=.22, rev=.30, dly=.10, role='lead', fx=[tremolo(6.6, .5), drive(1.8, .4)])
    mut = s.track('gallop', 'muted_twang', level=-3.5, pan=-.35, rev=.14, fx=[eq((2400, 4, .8), hpf=140)])
    aco = s.track('strum', 'guitar_steel', level=-5.5, pan=.45, rev=.12, space='room', fx=[eq((3500, 4, .8), hpf=240)])
    tr1 = s.track('trumpet', 'trumpet', level=0, pan=-.12, rev=.24, space='canyon', role='lead', vib=24)
    tr2 = s.track('trumpet2', 'trumpet', level=-5, pan=.28, rev=.24, space='canyon', vib=20)
    st = s.track('strings', 'strings', level=-7, rev=.28, space='canyon', a=.08, voices=7, cut=4800, fx=[eq((2800, 3, .8), hpf=220)])
    men = s.track('voices', 'choir', level=-5, rev=.32, space='canyon', vowel='o', male=True, a=.05, r=.2, fx=[eq((2300, 3, .8))])
    jaw = s.track('jawharp', 'jawharp', level=-1.5, pan=.1, rev=.12, space='room', role='lead')
    bel = s.track('bell', 'tubular_bell', level=-9, pan=-.3, rev=.3, space='canyon')
    bass = s.track('bass', 'electric_bass', level=-1, rev=.0, role='bass', tone=1.3, fx=[drive(1.9, .5)])
    tim = s.track('timpani', 'timpani', level=-6, rev=.22, space='canyon')
    d = s.drums(level=-1, rev=.12, space='room')
    d.voice('k', 'kick', gain=0, f0=60, decay=.11).voice('s', 'snare', gain=-1, f=182, decay=.15, pan=.05).voice('m', gain=4, pan=.35)
    d.voice('u', 'hoof', gain=5, pan=-.3, f=640).voice('v', 'hoof', gain=6, pan=-.12, f=470).voice('j', 'spur', gain=4, pan=.45).voice('b', 'brush_hit', gain=1, pan=.1)
    d.voice('q', 'tom', gain=0, pan=-.2, f=120)
    fx_ = s.drums('fx', level=-11, rev=.2, role='fx')
    s.bed('wind', wind, level=-19).auto([(0, 0), (11, 0), (12, 9), (13.7, 8), (14.2, 0), (16, 0)])

    # tunes and answers
    whi.seq(0, HOOK, .85)
    whi.seq(4, CLIMB, .9)
    twg.seq(0, 'E3/.5 r/3.5 | r/2.5 E3/.25* G3/.25* A3/.5! ~G3/.5 | r/2.5 A3/.25* C4/.25* D4/.5! ~C4/.5 | r/2 B3/.5! D#4/.25* F#4/.25* A4/.5! ~F#4/.25 D#4/.25*', .85)
    twg.seq(4, 'E3/.5 r/2 E3/.25* G3/.25* B3/1! | r/2.5 D3/.25* G3/.25* B3/.5! ~A3/.5 | r/2.5 A3/.25* C4/.25* E4/.5! ~D4/.5 | r/2.5 B3/.25* D#4/.25* F#4/.25! A4/.25 B4/.5!', .85)
    tr1.seq(8, RIDGE, .9)
    tr2.seq(8, RIDGE2, .8)
    twg.seq(8, 'C3/2!_ r/2 | G2/2!_ r/2 | D3/2!_ r/2 | B2/1! r/1.5 B3/.25* D#4/.25* F#4/.5! ~A4/.5', .8)
    # C: one chord, silence, the jaw harp thinks about it
    for p in ('E2', 'B2', 'E3', 'G3', 'B3', 'E4'):
        twg.note(12, 0, p, 3.4, .85)
    bel.note(12, 0, 'E4', 4, .95).note(0, 0, 'E4', 4, .6).note(8, 0, 'G4', 4, .6)
    for b, q, dd, v, k in ((12, 1, .5, .9, 0), (12, 1.5, .25, .7, .4), (12, 1.75, .25, .7, .2), (12, 2, .8, 1, -.2), (12, 3.5, .4, .8, .5),
                           (13, 0, .5, .95, 0), (13, .5, .25, .7, .4), (13, .75, .25, .7, .2), (13, 1, .8, 1, .6), (13, 2.5, .25, .75, .3), (13, 2.75, .25, .7, .1), (13, 3, .8, 1, -.3)):
        jaw.note(b, q, 'E2', dd, v, talk=k)
    whi.seq(13, 'r/2.5 E5/.5, ~F#5/.5, ~G5/.5 | A5/1.5! ~E5/.5 ~C5/1 r/.5 E5/.5 | F#5/.5 ~A5/.5 ~B5/.5 ~C6/.5 D#6/1.5! ~C6/.5', .8)
    twg.seq(14, 'r/2.5 A3/.25* C4/.25* E4/.5! ~D4/.5 | B2/.5! r/1.5 F#3/.25 A3/.25 B3/.25 D#4/.25 F#4/.5! A4/.5!', .8)

    # low voices answer the climb, hold the ridge
    men.seq(4, 'E3/1! r/1.5 B2/.5* E3/1! | D3/1! r/1.5 G2/.5* D3/1! | E3/1! r/1.5 A2/.5* E3/1! | D#3/1! r/.5 B2/.5 F#3/1.5! r/.5', .85)
    men.seq(4, 'E4/1! r/1.5 B3/.5* E4/1! | D4/1! r/1.5 G3/.5* D4/1! | E4/1! r/1.5 A3/.5* E4/1! | D#4/1! r/.5 B3/.5 F#4/1.5! r/.5', .7)
    prev = None
    for bar_, beat, c, dur in ha2 + hb + hc[2:]:
        prev = chord(c, 'B4' if bar_ < 8 else 'E4', prev, 3)
        st.note(bar_, 0, prev, 3.8 if bar_ != 11 else 2.8, .6 if bar_ < 8 else .8)
        if 8 <= bar_ < 12:
            men.note(bar_, 0, [bassnote(c, 'C3'), bassnote(c, 'C3') + 7], 3.6 if bar_ != 11 else 2.6, .75)

    # the gallop: long, short-short; every bar leans on its last beat
    n_ = len(full)
    prev = None
    for i, (bar_, beat, c, dur) in enumerate(full):
        b, nx = bassnote(c, 'A1'), bassnote(full[(i + 1) % n_][2], 'A1')
        five = b + 7 if b + 7 < 45 else b - 5
        if bar_ in (12, 13):
            if bar_ == 12:
                bass.note(12, 0, 'E1', 2.6, .95)
            else:
                bass.note(13, 0, 'E1', .5, .7).note(13, 2, 'E1', .5, .7)
            continue
        prev = chord(c, 'E3', prev, 3)
        for q in range(4):
            stop = (bar_ == 11 and q == 3) or (bar_ == 15 and q == 3)
            if stop:
                continue
            up = prev if q % 2 else [note(b) + 12, note(b) + 19]
            mut.note(bar_, q, up, .3, .92 if q % 2 == 0 else .80).note(bar_, q + .5, prev[-1:] if bar_ < 8 else prev[1:], .1, .55).note(bar_, q + .75, prev[-1:] if bar_ < 8 else prev[1:], .1, .68)
        if bar_ >= 4 and bar_ != 11:
            v = chord(c, 'E4', None, 4)
            for q, vel, u in ((1, .8, False), (1.75, .5, True), (3, .85, False), (3.5, .5, True)):
                aco.strum(bar_, q, v, .4, vel, spread=.010, up=u)
        walk = step(nx, 1 if nx < b else -1, KEY) if nx != b else five
        line = [(0, b, .7, .95), (1.5, b, .2, .55), (2, five, .7, .85), (3.5, walk, .4, .75)] if bar_ < 8 or bar_ == 14 else \
               [(0, b, .4, .95), (.75, b, .2, .6), (1, five, .6, .8), (2, b, .4, .9), (2.75, b, .2, .6), (3, five, .4, .8), (3.5, walk, .4, .78)]
        if bar_ == 11:
            line = [(0, b, .7, .95), (1, five, .6, .8), (2, b, .9, 1)]
        if bar_ == 15:
            line = [(0, b, .7, .95), (1, five, .6, .8), (2, b, .4, .9), (2.5, 'C#2', .4, .8), (3, 'D#2', .4, .85), (3.5, 'F#2', .4, .9)]
        for q, p, dd, v in line:
            bass.note(bar_, q, p, dd, v)
    for b, q, p, v in ((4, 0, 'E2', .7), (8, 0, 'C3', .9), (9, 0, 'G2', .7), (10, 0, 'D3', .8), (11, 0, 'B2', .8), (11, 2, 'B2', .95), (0, 0, 'E2', .8)):
        tim.note(b, q, p, 1, v)
    for i in range(8):
        tim.note(15, 2 + i * .25, 'B2', .3, .35 + .07 * i)

    # horses, spurs, a lazy backbeat
    d.pat(0, 3, k='x.......x.......', b='....x.......x...', u='x...x...x...x...', v='..ox..ox..ox..ox', m='............x...')
    d.pat(3, 1, k='x.......x.......', b='....x.......x...', u='x...x...x...x...', v='..ox..ox..ox....', q='..............xx')
    d.pat(4, 3, k='x.....x.x.......', s='....x.......x...', u='x...x...x...x...', v='..ox..ox..ox..ox', m='..o.x.o...o.x.o.')
    d.pat(7, 1, k='x.....x.x.......', s='....x.....g.xgxX', u='x...x...x...x...', v='..ox..ox..ox..ox')
    d.pat(8, 3, k='x.....x.x.....x.', s='....X..g....X..g', u='x...x...x...x...', v='..ox..ox..ox..ox', m='x.oox.oox.oox.oo')
    d.pat(11, 1, k='x.....x.X.......', s='....X...X.......', u='x...x...........', v='..ox............', m='x.oox...X.......')
    d.pat(13, 1, u='x.......x.......', v='...............o', j='........x.......')
    d.hit(12, 0, 'k', .9).hit(12, 3, 'j', .7).hit(13, 0, 'j', .85)
    d.pat(14, 1, k='x.......x.......', b='....x.......x...', u='x...x...x...x...', v='..oo..oo..ox..ox')
    d.pat(15, 1, k='x.......x...x...', s='....x...ggooxxxX', u='x...x...x...x...', v='..ox..ox..ox..ox', m='............xxxx')
    d.hit(8, 0, 'c', .7, pan=.3).hit(0, 0, 'splash', .6, pan=-.3).hit(12, 0, 'c', .5, pan=-.3)
    fx_.hit(12, .6, 'weed', .9, length=2.3, gain=2).hit(12, 0, 'dust', .8).hit(13, 1.75, 'creak', .7, pan=-.5, length=.4, f0=60, f1=170, gain=-2)
    fx_.hit(8, 0, 'reverse_cymbal', .8, end=True).hit(0, 0, 'reverse_cymbal', .7, end=True, length=.8)
    return s


def sting():
    """Doors swing, one big twang, bell, spur."""
    s = Song('noon', bpm=100, beats=4, seconds=1.75, key=KEY, lufs=-12.5)
    s.space(main='spring', room='studio')
    t = s.track('twang', 'guitar_twang', level=0, rev=.35, fx=[tremolo(6.6, .45), drive(1.8, .4)])
    t.seq(0, 'E3/.25! G3/.25 B3/.25', .85)
    t.strum(0, .75, ['E2', 'B2', 'E3', 'G3', 'B3', 'E4', 'F#4'], 2.2, 1.0, spread=.013)
    b = s.track('bass', 'electric_bass', level=-3, rev=0, fx=[drive(1.9, .5)])
    b.note(0, .75, 'E1', 1.8, 1).note(0, .75, 'E2', 1.8, .7)
    c = s.track('bell', 'tubular_bell', level=-6, rev=.3)
    c.note(0, .75, 'E4', 3, .9)
    d = s.drums(level=-4, rev=.2, space='room')
    d.hit(0, .75, 'k', 1).hit(0, .75, 'dust', .8).hit(0, 1.6, 'spur', .9, pan=.4, gain=4).hit(0, 2.15, 'spur', .7, pan=.5, gain=3)
    w = s.track('whistle', 'whistle', level=-3, rev=.3)
    w.seq(0, 'r/1.25 B5/.4 ~E6/.9!', .8)
    return s


def react():
    """The string bends, the hat lands, the spur has the last word."""
    s = Song('noon', bpm=100, beats=4, seconds=1.5, key=KEY, lufs=-14)
    s.space(main='spring', room='studio')
    t = s.track('twang', 'bend', level=0, rev=.35, fx=[tremolo(7, .35), drive(1.9, .4)])
    t.note(0, 0, 'E3', 1.6, .95)
    d = s.drums(level=-1, rev=.12, space='room')
    d.hit(0, 1, 'stomp', .8).hit(0, 1, 'dust', 1, gain=4).hit(0, 1.55, 'spur', 1, pan=.3, gain=5)
    return s


@inst
def bend(f, dur, vel, rng, up=3.0):
    """One twang string pulled up to the minor third and let go again."""
    n = ns(dur + .3)
    t = tt(n)
    c = np.interp(t, (0, .10, .26, .42, 9), (0, 0, up, 0, 0))
    c = signal.sosfiltfilt(signal.butter(2, 9, 'low', fs=SR, output='sos'), c) + .12 * np.sin(TWO_PI * 5.5 * t) * np.clip((t - .45) / .2, 0, 1)
    ph = np.cumsum(f * 2 ** (c / 12)) / SR
    x = np.zeros(n)
    for k in range(1, 34):
        a = abs(math.sin(math.pi * k * .07) * math.sin(math.pi * k * .09)) / k * float(resp(np.array([f * k]), ((1900, 6, 1.1), (3200, 5, 1.6)), 90, 7000)[0])
        x += a * np.sin(TWO_PI * k * ph * math.sqrt(1 + 1.1e-4 * k * k) + k) * np.exp(-t * (1.2 + .09 * k))
    x = x / np.abs(x).max()
    x[:900] += noise(900, rng, 2000, 7000) * np.exp(-tt(900) / .005) * .12
    return shape_sat(x * np.clip(t / .0015, 0, 1), 1.4) * vel * gate(n, dur, .25)
