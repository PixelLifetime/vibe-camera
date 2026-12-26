"""Counting Sheep: a music box with a cold beat, and sheep that keep missing the fence.
A  lullaby hook, one sheep comments   A2  darker chords, hook leans over them, two sheep   B  a sleepy hum takes over, box plays stars, a hop at the end
"""
from kit import *

KEY = 'Eb major'
A = 'Ebmaj9 | Cm9 | Fm9 | Bb13'
A2 = 'Ebmaj9 | Gm7 C7b9 | Fm9 | Abm6 Bb7'
B = 'Abmaj7 | Gm7 C7 | Fm9 | Bb9sus4 Bb7'

HOOK = '''G5/.75! F5/.25 Eb5/.5 Bb5/1! G5/.5 F5/.5 r/.5 | Eb5/.75! D5/.25 C5/.5 G5/1! Eb5/.5 D5/.5 r/.5 |
          C5/.75! Eb5/.25 F5/.5 Ab5/1! G5/.5 F5/.5 r/.5 | Eb5/.5 F5/.25 G5/.25 (Eb5)D5/1! r/2'''
HOOK2 = '''G5/.75! F5/.25 Eb5/.5 Bb5/1! C6/.5 Bb5/.5 r/.5 | Bb5/.75! G5/.25 F5/.5 D5/.5 E5/.75! G5/.25 Bb5/.5 Db6/.5 |
           Db6/.5! C6/.5 Bb5/.25 Ab5/.25 G5/1! F5/.5 Eb5/.5 r/.5 | F5/.75! Eb5/.25 B4/.5 Eb5/.5 D5/1 r/1'''
HUM = '''C5/1.5! ~Bb4/.5 ~G4/1 Eb4/.5 ~G4/.5 | Bb4/1.5! ~F4/.5 ~E4/1 ~G4/1 | Ab4/1.5! ~G4/.5 ~F4/.5 ~Eb4/.5 ~C4/.5 ~Eb4/.5 | F4/1.5! ~Eb4/.5 ~D4/1 r/1'''
STARS = '''r/1 G6/.25! Eb6/.25 C6/.5 r/1 Bb6/.25! G6/.25 Eb6/.5 | r/1 F6/.25! D6/.25 Bb5/.5 r/1 Bb6/.25! G6/.25 E6/.5 |
           r/1 Ab6/.25! G6/.25 Eb6/.5 r/1 C7/.25! Ab6/.25 F6/.5 | r/1 F6/.25! Eb6/.25 C6/.5 Bb4/.25 D5/.25 F5/.25 Ab5/.25 Bb5/.25! D6/.25 F6/.25 Ab6/.25'''


@inst
def baa(f, dur, vel, rng, size=1.0, bleat=8.2):
    """A sheep: closed 'b', then a nasal 'eh' that trembles in pitch, level and vowel."""
    n = ns(dur + .06)
    t = tt(n)
    u = np.clip(t / dur, 0, 1)
    tr = np.sin(TWO_PI * np.cumsum(bleat * (1 + .10 * drift(n, rng, 5))) / SR + 1.0) * np.clip((t - .05) / .08, 0, 1)
    p = f * (1 + .05 * np.clip(1 - t / .06, 0, 1) - .10 * u ** 2.5) * (1 + .028 * tr + .008 * drift(n, rng, 24))
    x = osc('glottal', p, cut=7500, poles=2) + .16 * noise(n, rng, 900, 5000)
    x = shape_sat(x * (1 + .55 * tr), 1.8, .2)
    e = np.clip(t / .03, 0, 1) ** 1.5 * (1 - .35 * u) * gate(n, dur - .03, .07)
    m = np.clip(t / .06, 0, 1)
    a = body(x, ((610 * size, 13, 4), (1700 * size, 13, 5), (2550 * size, 10, 5), (900 * size, -8, 3)), hpf=220, lpf=5200)
    b = body(x, ((300, 12, 3), (900, 3, 2)), hpf=150, lpf=1500)
    return (a * m + b * (1 - m)) * e * vel


@phrase_inst
def hum(ph, rng, vib=16, a=.09, r=.2, glide=.13):
    """Somebody humming with their mouth nearly closed, half asleep. Two takes, a little apart."""
    out = 0
    for c, g in ((-5, -.45), (6, .45)):
        f, A, l = curves([(t0, d, m + c / 100, v) for t0, d, m, v in ph], rng, glide=glide, a=a, r=r, dip=.15, vib=vib, vib_rate=4.8, vib_delay=.3, scoop=.8, scoop_t=.07, drift_c=6)
        x = osc('glottal', f, cut=np.minimum(3200 * (.5 + .6 * A), 6000), poles=2, phase=rng.uniform()) * A * (1 + .1 * l)
        x = body(x + noise(len(f), rng, 700, 5000) * A * .035, ((330, 9, 3), (780, 7, 3), (2200, 6, 3), (3000, 4, 3)), hpf=140, lpf=5200)
        out = out + pan2(x, g)
    return out


@sound
def hop(vel, rng, f0=330, length=.30):
    """A sheep taking off: rubbery little arc, up and over."""
    n = ns(length)
    u = tt(n) / length
    f = f0 * 2 ** (1.25 * np.sin(np.pi * np.clip(u * 1.05, 0, 1)) ** .8)
    return osc((1, .35, .18, .06), f, cut=4000) * np.sin(np.pi * u) ** .5 * vel


@sound
def tock(vel, rng, f=1250):
    """Bedside clock."""
    n = ns(.07)
    return modal([f, f * 1.9, f * 3.1], [1, .5, .3], [.030, .022, .015], n) * vel


def tape(rate=.45, depth=.0016):
    """Slow wow and a softened top, as from an old cassette."""
    return chorus(rate, depth, .009, .9)


def loop():
    s = Song('dream', bpm=72, beats=4, bars=12, key=KEY, title='Counting Sheep', swing=.60, swing_unit=.25)
    s.space(main='plate', room='room')
    s.delay(time=.75, fb=.36, lpf=3600, hpf=400)
    s.master(thr=-18, ratio=2.2, drive=1.35, eq=((300, -2, .8), (2600, 1.5, .8), (5500, 2.5, .7)))
    for b, n_ in ((0, 'A'), (4, 'A2'), (8, 'B')):
        s.section(b, n_)
    ha, ha2, hb = s.harmony(A, 0), s.harmony(A2, 4), s.harmony(B, 8)
    full = ha + ha2 + hb

    box = s.track('box', 'music_box', level=0, pan=-.1, rev=.18, dly=.16, role='lead', strike=.08, human=(9, .07), fx=[comp(-14, 3, .001, .09), tape(.5, .0009), eq((2800, 4, .8), (6000, 2, .8))])
    voc = s.track('hum', 'hum', level=-1.8, rev=.24, dly=.10, role='lead', human=(8, .04))
    ep = s.track('epiano', 'epiano', level=-4.5, pan=.12, rev=.12, duck=.35, trem=.22, rate=3.2, bark=1.2, human=(9, .08), fx=[tape(), eq((300, -2, .8), (2200, 4, .8), hpf=130)])
    pad_ = s.track('pad', 'pad', level=-12, rev=.3, duck=.3, shape='tri', cut=1500, a=.5, r=.8, air=.4)
    kal = s.track('kalimba', 'kalimba', level=-7, pan=.35, rev=.2, dly=.15)
    shp = s.track('sheep', 'baa', level=-4, pan=.4, rev=.16, space='room')
    lamb = s.track('lamb', 'baa', level=-5, pan=-.45, rev=.18, space='room', size=1.28, bleat=9.6)
    ep.auto([(0, .8), (7.9, 0), (8, -1.2), (11.5, -1), (12, .8)])
    bass = s.track('bass', 'upright_bass', level=-2, rev=.03, space='room', role='bass', human=(9, .06), fx=[drive(2.1, .6)])
    d = s.drums(level=-2, rev=.10, space='room', human=(7, .10), fx=[drive(2.4, .75), comp(-12, 3, .001, .07), eq((250, 1, 1), lpf=8500)])
    d.voice('k', 'kick', gain=0, f0=56, decay=.12, click=.25).voice('s', 'snare', gain=-1.5, f=172, decay=.12, crack=.3).voice('r', 'rim', gain=1, pan=.1)
    d.voice('h', gain=-1, pan=.25, decay=.035).voice('o', gain=-1.5, pan=.25, decay=.10).voice('t', 'tock', gain=2, pan=-.5).voice('b', 'brush_hit', gain=-2, pan=-.1)
    fx_ = s.drums('fx', level=-11, rev=.2, role='fx')
    s.bed('vinyl', vinyl, level=-24)

    box.seq(0, HOOK, .85)
    box.seq(4, HOOK2, .88)
    box.seq(8, STARS, .72)
    voc.seq(8, HUM, .85)
    voc.seq(6, 'r/3 C4/.5, ~Eb4/.5, | F4/1.5! ~Eb4/.5 ~D4/1.5 r/.5', .6)

    # the flock: comments fall into the holes of the tune
    shp.note(3, 2, 'F4', .62, .95).note(7, 3, 'D4', .42, .8).note(11, 3.5, 'F4', .35, .6)
    lamb.note(7, 3.5, 'Bb4', .34, .95).note(3, 3, 'Bb4', .36, .55).note(1, 3.5, 'Eb5', .22, .55).note(9, 3.5, 'E5', .22, .5)
    for b, q, f in ((3, 1.5, 300), (7, 2.5, 330), (11, 2, 262), (5, 3.5, 392)):
        fx_.hit(b, q, 'hop', .8, f0=f, pan=.4 if b != 7 else -.4)

    # electric piano: chord, then a lazy answer just before the beat
    prev = None
    for i, (bar_, beat, c, dur) in enumerate(full):
        prev = chord(c, 'D4', prev, 4)
        v = prev
        if dur == 4:
            ep.strum(bar_, 0, v, 1.35, .72, spread=.016).note(bar_, 1.75, v[1:], .5, .5)
            ep.strum(bar_, 2.5, v, 1.1, .6, spread=.012)
            if bar_ % 2 == 1:
                ep.note(bar_, 3.75, [step(v[-1], 1, KEY)], .22, .45)
        else:
            ep.strum(bar_, beat, v, 1.2, .72, spread=.016).note(bar_, beat + 1.5, v[1:], .42, .55)
        if bar_ >= 4:
            pad_.note(bar_, beat, chord(c, 'G4', None, 3), dur * .97, .6 if bar_ < 8 else .8)
    kal.seq(4, 'r/2 r/.5 G5/.25 Bb5/.25 D6/.5* r/.5 | r/4 | r/2 r/.5 Ab5/.25 C6/.25 Eb6/.5* r/.5 | r/4', .7)
    kal.seq(0, 'r/3 r/.5 Bb5/.25, D6/.25, | r/3 r/.5 G5/.25, Bb5/.25, | r/3 r/.5 Ab5/.25, C6/.25, | r/4', .6)

    # bass
    n_ = len(full)
    for i, (bar_, beat, c, dur) in enumerate(full):
        b, nx = bassnote(c, 'D2'), bassnote(full[(i + 1) % n_][2], 'D2')
        five = b + 7 if b + 7 < 46 else b - 5
        lean = nx + (1 if nx < b else -1) if nx != b else five
        if dur == 4:
            pt = ((0, b, 1.3, .95), (1.5, b, .22, .5), (1.75, five, .6, .72), (2.5, b, .9, .85), (3.5, lean, .45, .75)) if bar_ % 2 == 0 else \
                 ((0, b, 1.3, .95), (1.75, b + 12, .4, .7), (2.5, five, .9, .8), (3.25, b, .2, .5), (3.5, lean, .45, .75))
        else:
            pt = ((0, b, 1.1, .92), (1.25, five, .22, .6), (1.5, lean, .45, .75))
        for q, p, dd, v in pt:
            bass.note(bar_, beat + q, p, dd, v)

    # drums: behind the beat, half asleep; the clock never stops
    d.pat(0, 3, k='x.....x..x......', s='....x..g....x...', h='x.o.x.oox.o.x.o.', t='x...o...x...o...')
    d.pat(3, 1, k='x.....x.........', s='....x...........', h='x.o.x...........', t='x...o...x...o...')
    d.pat(4, 3, k='x.....xo..x.....', s='....x..g....x.g.', h='x.o.x.oox.o.x.o.', o='..............o.', t='x...o...x...o...')
    d.pat(7, 1, k='x.....x...x.....', s='....x.......o.gg', h='x.o.x.o.x.......', t='x...o...x...o...')
    d.pat(8, 3, k='x.........x.....', r='....x.......x..g', b='..o...o...o...o.', h='x...o...x...o.o.', t='x...o...x...o...')
    d.pat(11, 1, k='x.........x.....', r='....x...........', s='............ooxx', h='x...o...........', t='x...o...x...o...')
    d.hit(4, 0, 'splash', .35, pan=-.3).hit(0, 0, 'splash', .4, pan=.3)
    fx_.hit(8, 0, 'sparkle', .6, pitches=('Eb7', 'C7', 'Bb6', 'G6', 'Eb6'), gap=.09, kind='music_box')
    return s


def sting():
    """Lights out: a falling music box, a warm chord, one sheep."""
    s = Song('dream', bpm=72, beats=4, seconds=1.75, key=KEY, lufs=-12.5)
    s.space(main='plate')
    m = s.track('box', 'music_box', level=0, rev=.25, strike=.14, fx=[eq((2800, 3, .8))])
    for i, p in enumerate(('Bb6', 'G6', 'F6', 'Eb6', 'D6', 'Bb5')):
        m.note(0, i * .125, p, 1, .95 - .04 * i)
    m.note(0, .8, ['Eb5', 'G5', 'D6'], 1, .95)
    e = s.track('epiano', 'epiano', level=0, rev=.2, bark=1.3, fx=[tape(), eq((1800, 2, .9), hpf=120)])
    e.strum(0, .8, ['G3', 'Bb3', 'D4', 'F4', 'Bb4'], 1.2, .85, spread=.014)
    b = s.track('bass', 'upright_bass', level=-3, rev=0, fx=[drive(2.1, .6)])
    b.note(0, .8, 'Eb2', 1.2, .95)
    a = s.track('sheep', 'baa', level=-2, pan=.3, rev=.2)
    a.note(0, 1.25, 'Bb4', .36, .9)
    d = s.drums(level=-5, rev=.15)
    d.hit(0, .8, 'k', .9).hit(0, .8, 'splash', .4)
    return s


def react():
    """A yawn that slides over the top, three notes of music box, a very small 'baa'."""
    s = Song('dream', bpm=72, beats=4, seconds=1.7, key=KEY, lufs=-14)
    s.space(main='plate')
    y = s.track('yawn', 'yawn', level=0, rev=.2)
    y.seq(0, 'Eb4/.35 ~C5/.35! ~Bb4/.2 ~Eb4/.5', .85, leg=1)
    m = s.track('box', 'music_box', level=-4, pan=-.2, rev=.3, strike=.14)
    m.seq(0, 'r/.75 Bb6/.166 G6/.166 Eb6/.4!', .85)
    a = s.track('lamb', 'baa', level=-3, pan=.4, rev=.15, size=1.28, bleat=9.6)
    a.note(0, 1.5, 'Bb4', .32, .9)
    return s


@phrase_inst
def yawn(ph, rng):
    """'Aaah-ooh': one long glide, vowel closing, breath on top."""
    f, A, l = curves(ph, rng, glide=.28, a=.10, r=.18, dip=.05, vib=12, vib_rate=4.5, vib_delay=.4, scoop=1.5, scoop_t=.08, drift_c=10)
    n = len(f)
    x = osc('glottal', f, cut=5500, poles=2) * A + noise(n, rng, 800, 6000) * A * .22
    w = np.clip((tt(n) - .30) / .55, 0, 1)
    a = body(x, tuple((q * 1.05, g, b) for q, g, b in _AH), hpf=170, lpf=6000)
    o = body(x, ((430, 13, 5), (800, 10, 6), (2500, 5, 7)), hpf=170, lpf=4500)
    return a * (1 - w) + o * w


_AH = ((730, 13, 5), (1120, 11, 6), (2500, 9, 7), (3400, 7, 6))
