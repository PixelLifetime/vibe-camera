"""Starlight Wand: a wand with a bow on it, set to 'extra'.
A  the drop: a tiny voice sings 'ya', wobbling chords bounce under it, chip answers   B  arcade verse on tiptoe, the voice heckles
C  everything floats, bells rain   D  the wand charges up faster and faster ... pling
"""
from kit import *

KEY = 'Db major'
A = 'Gbmaj9 | Ab | Fm7 | Bbm7 | Gbmaj9 | Ab | Dbmaj9 | F7'
B = 'Bbm7 | Gbmaj7 | Ab | Fm7 | Bbm7 | Gbmaj7 | Ebm7 | Ab7'
C = 'Gbmaj9 | Gbm6 | Fm7 | Bb7'
D = 'Ebm9 | Fm7 | Gbmaj9 | Ab7'
BPM = 142
BPS = BPM / 60

HOOK = '''Db6/.5! r/.25 Ab5/.25 Bb5/.5 Ab5/.5* F5/.75! Ab5/.75 F5/.5* | Eb5/.5! r/.25 F5/.25 Ab5/.5 Bb5/.5* Ab5/1! r/1 |
          C6/.5! r/.25 Ab5/.25 Bb5/.5 Ab5/.5* F5/.75! Eb5/.75 F5/.5* | Db5/.5! r/.25 Eb5/.25 F5/.5 Ab5/.5* F5/1! r/1'''
HOOK2 = '''Db6/.5! r/.25 Ab5/.25 Bb5/.5 Ab5/.5* F5/.75! Ab5/.75 F5/.5* | Eb5/.5! r/.25 F5/.25 Ab5/.5 C6/.5* Eb6/1! r/1 |
           F6/.75! Eb6/.75 Db6/.5* Ab5/.5! r/.25 Bb5/.25 Db6/.5 Eb6/.5* | C6/.5! r/.25 Bb5/.25 A5/.5 C6/.5* Eb6/.75! C6/.75 A5/.5*'''
LOW2 = '''Bb5/.5! r/.25 F5/.25 F5/.5 F5/.5* Db5/.75! F5/.75 Db5/.5* | C5/.5! r/.25 C5/.25 Eb5/.5 Ab5/.5* C6/1! r/1 |
          Db6/.75! C6/.75 Ab5/.5* F5/.5! r/.25 F5/.25 Ab5/.5 C6/.5* | A5/.5! r/.25 F5/.25 F5/.5 A5/.5* C6/.75! A5/.75 F5/.5*'''
ARCADE = '''F5/.5* F5/.5* Ab5/.5! r/.5 Bb5/.5 Ab5/.5* F5/1 | Db5/.5* F5/.5* Bb5/.5! r/.5 Ab5/.5 F5/.5* Db5/1 |
            Eb5/.5* Eb5/.5* Ab5/.5! r/.5 Bb5/.5 C6/.5* Ab5/1 | C6/1! Ab5/.5* F5/.5* r/2 |
            F5/.5* F5/.5* Ab5/.5! r/.5 Bb5/.5 Ab5/.5* Db6/1 | Bb5/.5* Ab5/.5* F5/.5! r/.5 Ab5/.5 Bb5/.5* Db6/1 |
            Eb6/1! Db6/.5* Bb5/.5* Gb5/.5* Bb5/.5* Db6/.5* r/.5 | C6/.5! r/.5 Ab5/.5* Bb5/.5* C6/.5! Eb6/.5!* r/1'''
FLOAT = '''Bb5/1.5! ~Ab5/.5 ~F5/1 ~Ab5/1 | A5/1.5! ~Gb5/.5 ~Eb5/1.5 r/.5 | Ab5/1.5! ~C6/.5 ~Eb6/1 ~C6/1 | D6/1.5! ~Bb5/.5 ~Ab5/1.5 r/.5'''


@phrase_inst
def chop(ph, rng, vib=26, to='a', bite=.055, size=1.24, air=.10):
    """A tiny synthetic voice cut into 'ya' ('wa' with frm='u' would be the grown-up): the vowel opens in `bite` seconds."""
    f, A, l = curves(ph, rng, glide=.045, a=.010, r=.05, dip=.2, vib=vib, vib_rate=6.4, vib_delay=.13, vib_in=.15, scoop=2.2, scoop_t=.018, drift_c=4, accent=.25)
    n = len(f)
    t = tt(n)
    x = osc('glottal', f, cut=9500, poles=2, phase=rng.uniform()) * A * (1 + .1 * l) + noise(n, rng, 2500, 9000) * A * air
    w = np.ones(n)
    for t0, d, m, v in ph:                  # every note says 'y' again
        i = ns(max(t0, 0))
        w[i:] = np.minimum(w[i:], np.clip(tt(n - i) / bite, 0, 1) ** 1.4) if t0 <= 0 else w[i:] * np.clip(.45 + tt(n - i) / bite * .55, 0, 1)
    va = body(x, tuple((q * size, g, b) for q, g, b in _V[to]), hpf=260, lpf=9000, tilt=1.2)
    vi = body(x, tuple((q * size, g, b) for q, g, b in _V['i']), hpf=260, lpf=9000, tilt=1.2)
    return va * w + vi * (1 - w) * .8


_V = {'a': ((760, 13, 5), (1250, 11, 6), (2600, 10, 6), (3600, 9, 6)), 'i': ((320, 11, 4), (2300, 12, 7), (3050, 11, 8), (3700, 8, 6)),
      'e': ((500, 12, 5), (1850, 11, 7), (2600, 10, 7), (3500, 8, 6))}


@inst
def wobsaw(f, dur, vel, rng, lfo=0.0, depth=.85, cut=6500, a=.004, r=.10, spread=20):
    """Future-bass chord voice: a wide saw stack whose filter and level open and close `lfo` times a second, starting open."""
    n = ns(dur + r)
    t = tt(n)
    m = .5 + .5 * np.cos(TWO_PI * lfo * t) if lfo else .55 + .45 * np.exp(-t / .12)
    m = m ** .8
    c = cut * (.45 + .7 * vel) * 2 ** (-3.2 * depth * (1 - m))
    x = hp(unison('saw', f, n, np.minimum(c, 15000), rng, 7, spread, 1.0, .9), 170, 1)
    e = (1 - depth * .72 * (1 - m)) * np.clip(t / a, 0, 1) * gate(n, dur, r)
    return x * e[:, None] * (.3 + .7 * vel)


@sound
def pling(vel, rng, pitches=('Db7',), gap=.05):
    """Triangle-pure magic chime with a shimmer on top."""
    n = ns(gap * len(pitches) + 1.3)
    t = tt(n)
    out = np.zeros((n, 2))
    for i, p in enumerate(pitches):
        f = hz(p)
        k = ns(i * gap)
        y = modal([f, f * 2.002, f * 2.76, f * 4.07, f * 5.4], [1, .4, .3, .16, .08], [1.1, .7, .6, .35, .2], n - k)
        out[k:] += pan2(y * (1 + .25 * np.sin(TWO_PI * 11 * tt(n - k))), .6 * math.sin(2.1 * i))
    return out * vel * np.clip(t / .001, 0, 1)[:, None] * gate(n, n / SR - .3, .3)[:, None]


@sound
def blip(vel, rng, f=700, up=1.9, length=.07):
    """Soap-bubble pop, in tune."""
    n = ns(length)
    u = tt(n) / length
    return sine(f * up ** (u ** 1.5)) * np.sin(np.pi * u) ** .7 * vel


def loop():
    s = Song('starlight', bpm=BPM, beats=4, bars=24, key=KEY, title='Starlight Wand')
    s.space(main='plate', room='studio')
    s.delay(time=.75, fb=.33, lpf=5200, hpf=500)
    s.master(thr=-17, ratio=2.0, drive=1.2, eq=((52, -3, .9), (300, -2, .9), (2300, 1.5, .8), (7500, 1.5, .7)))
    for b, n_ in ((0, 'A'), (8, 'B'), (16, 'C'), (20, 'D')):
        s.section(b, n_)
    ha, hb, hc, hd = s.harmony(A, 0), s.harmony(B, 8), s.harmony(C, 16), s.harmony(D, 20)
    full = ha + hb + hc + hd

    vox = s.track('chop', 'chop', level=0, rev=.16, dly=.16, role='lead')
    vox2 = s.track('chop2', 'chop', level=-7, pan=.3, rev=.2, dly=.1, size=1.32)
    bell = s.track('bell', 'glockenspiel', level=-9, pan=-.2, rev=.25, dly=.2)
    chip = s.track('chip', 'lead_synth', level=-2, pan=-.1, rev=.10, dly=.18, role='lead', shape='pulse25', cut=5200, env=.8, voices=2, spread=5, glide=.012, vib=16, r=.05)
    run = s.track('run', 'pluck_synth', level=-7, pan=.25, rev=.15, dly=.25, shape='square', cut=1800, env=2.2, decay=.10, voices=2, spread=6)
    wob = s.track('wob', 'wobsaw', level=-2.2, rev=.12, duck=.55, fx=[eq((1000, -1.5, .8), (3000, 1.5, .8), hpf=230)])
    keys = s.track('keys', 'music_box', level=-7, pan=.2, rev=.22, dly=.12, strike=.12)
    air = s.track('air', 'pad', level=-10, rev=.3, duck=.4, cut=1900, env=1.6, a=.2, r=.5, voices=6, spread=16, air=.3)
    gls = s.track('glass', 'glass', level=-6, pan=-.15, rev=.35, dly=.3)
    bass = s.track('bass', 'synth_bass', level=-2, rev=0, role='bass', duck=.35, shape='saw', cut=420, env=2.4, decay=.14, sub=.45, drive=2.8)
    d = s.drums(level=-1, rev=.09, space='room')
    d.voice('k', 'kick_house', gain=0, decay=.16).voice('s', 'snare_trap', gain=0).voice('x', gain=0).voice('h', gain=1, pan=.2, decay=.035).voice('o', gain=1, pan=.2, decay=.10)
    d.voice('n', 'snap', gain=0, pan=-.3).voice('i', 'shaker', gain=1, pan=-.35).voice('v', 'kick_808', gain=0)
    d.voice('q', 'tom_80s', gain=-2, pan=-.35, f=240).voice('w', 'tom_80s', gain=-2, pan=.35, f=175)
    fx_ = s.drums('fx', level=-11, rev=.3, role='fx')

    # the tiny voice
    vox.seq(0, HOOK, .82)
    vox.seq(4, HOOK2, .88)
    vox2.seq(4, LOW2, .75)
    for b in (0, 4):                        # bells only touch the accents
        for q, p in ((0, 'Db6'), (2, 'F6'), (8, 'C6'), (10, 'F6')) if b == 0 else ((0, 'Db6'), (2, 'F6'), (6, 'Eb6'), (8, 'F6'), (12, 'C6'), (14, 'Eb6')):
            bell.note(b, q, note(p) + 12, .5, .8)
    vox.seq(11, 'r/2 F5/.5! Ab5/.25 F5/.25 C6/.5!* r/.5', .85)
    vox.seq(8, 'r/4 | r/4 | r/4 | r/4 | r/4 | r/4 | r/4 | r/3 Ab5/.5! C6/.5!*', .85)
    vox.seq(16, FLOAT, .8, bite=.09)
    vox2.seq(16, 'F5/2 ~Db5/2 | Eb5/2! ~Db5/1.5 r/.5 | F5/2 ~Ab5/2 | F5/2! ~D5/1.5 r/.5', .7, bite=.09)
    build = '''Gb5/.5 Bb5/.5 Db6/.5! r/.5 Gb5/.5 Bb5/.5 Db6/.5! r/.5 | Ab5/.5 C6/.5 Eb6/.5! r/.5 Ab5/.5 C6/.5 Eb6/.5! r/.5 |
               Bb5/.25 Db6/.25 F6/.25! r/.25 Bb5/.25 Db6/.25 F6/.25! r/.25 Bb5/.25 Db6/.25 F6/.25! r/.25 Bb5/.25 Db6/.25 F6/.25! r/.25 |
               C6/.25 Eb6/.25 Gb6/.25! r/.25 C6/.25 Eb6/.25 Gb6/.25! r/.25 Ab6/.5!* r/1.5'''
    vox.seq(20, build, .8, dyn=(.8, 1.1))
    chip.seq(20, build, .7, tr=-12, dyn=(.6, 1.1))

    # arcade verse
    chip.seq(8, ARCADE, .85)
    # chip answers in the holes of the hook
    run.seq(1, 'r/2 r/.5 Eb6/.25! C6/.25 Ab5/.25 C6/.25 Eb6/.25 Ab6/.25!', .8)
    run.seq(3, 'r/2 r/.5 Ab6/.25! F6/.25 Db6/.25 Bb5/.25 Db6/.25 F6/.25', .8)
    run.seq(5, 'r/2 r/.5 Ab5/.25! C6/.25 Eb6/.25 Ab6/.25 Eb6/.25 C6/.25', .85)

    # chords. A: two bounces and a wobble; its second half speaks in triplets
    prev = None
    for bar_, beat, c, dur in ha:
        prev = chord(c, 'F4', prev, 4)
        v = prev
        top = [v[0] - 12] + v if bar_ % 2 == 0 else v
        wob.note(bar_, 0, top, .55, .95).note(bar_, .75, v, .55, .8)
        if bar_ in (3, 7):
            wob.note(bar_, 1.5, v, 1.45, .9, lfo=2 * BPS).note(bar_, 3, v, .42, .85).note(bar_, 3.5, [p + 12 if i < 2 else p for i, p in enumerate(v)], .4, 1.0)
        elif bar_ % 2 == 0:
            wob.note(bar_, 1.5, v, 1.45, .9, lfo=2 * BPS).note(bar_, 3, v, .95, .85, lfo=4 * BPS)
        else:
            wob.note(bar_, 1.5, v, 2.4, .9, lfo=(3 if bar_ < 4 else 4) * BPS)
    prev = None
    for bar_, beat, c, dur in hb:           # B: music box on the off-beats
        prev = chord(c, 'Ab4', prev, 3)
        for q, ps, v in ((.5, prev, .6), (1.5, prev, .75), (2.5, prev, .6), (3.5, prev[1:], .7)):
            if bar_ == 15 and q > 2:
                continue
            keys.note(bar_, q, ps, .4, v)
        if bar_ >= 12:
            air.note(bar_, 0, chord(c, 'F4', None, 4), 3.9, .55)
    prev = None
    for bar_, beat, c, dur in hc:
        prev = chord(c, 'Eb4', prev, 4)
        air.note(bar_, 0, prev, 3.95, .85)
        v = chord(c, 'Bb5', None, 3)
        cell = [v[0], v[1], v[2], v[0] + 12, v[2], v[1]]
        for i in range(16):
            if i % 8 != 7:
                gls.note(bar_, i * .25, cell[(i * (1 if bar_ % 2 == 0 else 5)) % 6], .5, .42 + .3 * (i % 8 == 0) + .14 * (i % 4 == 0))
    for bar_, beat, c, dur in hd:           # D: chords pump faster every bar, and brighter
        v = chord(c, 'F4', None, 4)
        i = bar_ - 20
        if i < 3:
            wob.note(bar_, 0, v, 3.95, .55 + .1 * i, lfo=(1, 2, 4)[i] * BPS, cut=2200 * 1.6 ** i)
        else:
            wob.note(bar_, 0, v, .95, .9, lfo=4 * BPS).note(bar_, 1, v, .95, .95, lfo=6 * BPS).note(bar_, 2, [p + 12 for p in v], .3, 1.0)

    # bass
    n_ = len(full)
    for i, (bar_, beat, c, dur) in enumerate(full):
        b, nx = bassnote(c, 'Eb2'), bassnote(full[(i + 1) % n_][2], 'Eb2')
        lean = step(nx, -1 if nx >= b else 1, KEY)
        if bar_ < 8:
            for q, p, dd, v in ((0, b, .6, 1), (.75, b, .6, .85), (1.5, b, 1.2, .95), (3, b + 12, .4, .75), (3.5, lean, .4, .85)):
                bass.note(bar_, q, p, dd, v)
        elif bar_ < 16:                     # tiptoe octaves
            for q, p, v in ((0, b, 1), (.5, b + 12, .7), (1, b, .85), (1.5, b + 12, .75), (2, b, .95), (2.5, b + 12, .7), (3, b + 7 if bar_ % 2 == 0 else b, .8), (3.5, lean, .85)):
                if bar_ == 15 and q > 2.5:
                    continue
                bass.note(bar_, q, p, .24, v)
        elif bar_ < 20:
            bass.note(bar_, 0, b, 2.4, .75).note(bar_, 2.5, b + 12, .4, .5).note(bar_, 3, b + 7, .9, .6)
        else:
            k = bar_ - 20
            if k == 3:
                bass.note(23, 0, b, .9, .9).note(23, 1, b, .9, .95).note(23, 2, b + 12, .3, 1.0)
                continue
            for q in np.arange(0, 4, (2, 1, .5)[k]):
                bass.note(bar_, q, b, (2, 1, .5)[k] * .8, .7 + .1 * k)

    # the breakdown and the charge stay under the drop
    vox.auto([(0, 0), (15.9, 0), (16, -2), (19.9, -2), (20, -2.5), (23, -1), (23.9, 0), (24, 0)])
    air.auto([(0, 0), (16, -1.5), (24, -1.5)])
    bass.auto([(0, 0), (8, 0), (15.9, 0), (16, -2.5), (20, -2), (23, -1), (23.9, 0), (24, 0)])

    # drums
    d.pat(0, 3, k='x..x......x.....', s='........X.......', x='........x.......', h='x.o.x.o.x.o.x.oo')
    d.pat(3, 1, k='x..x......x...x.', s='........X.....gx', x='........x.......', h='x.o.x.o.x.......')
    d.pat(4, 3, k='x..x..x...x..x..', s='........X.......', x='........x.......', h='x.o.x.oox.o.x.o.', o='..............x.')
    d.pat(7, 1, k='x..x..x...x.....', s='........X...XxXX', x='........x.......', h='x.o.x.o.........')
    for b, q in ((1, 3), (5, 3)):           # triplet hat rolls
        for i in range(6):
            d.hit(b, q + i / 6, 'h', .5 + .08 * i)
    d.pat(8, 4, k='x...x...x...x...', n='....X.......X...', h='..x...x...x...x.', i='x.oox.oox.oox.oo')
    d.pat(12, 3, k='x...x...x...x...', x='....x.......x...', n='....X.......X...', o='..x...x...x...x.', i='x.oox.oox.oox.oo')
    d.pat(15, 1, k='x...x...x.......', x='....x...........', s='........xxx.XX..', q='..........x.....')
    d.pat(16, 4, v='x...............', n='........x.......', h='..o...o...o...oo')
    d.pat(20, 1, k='x.......x.......', x='....x.......x...', h='..x...x...x...x.')
    d.pat(21, 1, k='x...x...x...x...', x='....x.......x...', h='..x...x...x...x.', s='..o...o...o...o.')
    d.pat(22, 1, k='x...x...x...x...', s='o.o.o.o.x.x.x.x.', x='....x.......x...')
    d.pat(23, 1, k='x...x...x.......', s='xxxxXXXXX.......', x='........x.......')
    d.hit(0, 0, 'c', .8, pan=.35).hit(8, 0, 'splash', .6, pan=-.3).hit(16, 0, 'c', .6, pan=.3).hit(4, 0, 'c', .55, pan=-.35)
    fx_.hit(0, 0, 'riser', .9, end=True, length=2.6, hi=11000).hit(23, 2.5, 'pling', 1.0, pitches=('Ab6', 'C7', 'Eb7', 'Ab7'), gap=.06, gain=4)
    fx_.hit(16, 0, 'sparkle', .8, pitches=('Db7', 'Bb6', 'Ab6', 'F6', 'Db6', 'Bb5'), gap=.06).hit(8, 0, 'whoosh', .7, end=True, length=.5)
    for b, q, f in ((9, 1.5, 620), (9, 1.75, 830), (13, 1.5, 830), (13, 1.75, 1100), (11, 3.5, 700)):
        fx_.hit(b, q, 'blip', .8, f=f, pan=.4)
    return s


GLISS = ('Db6', 'Eb6', 'F6', 'Ab6', 'Bb6', 'Db7', 'Eb7', 'F7', 'Ab7')


def sting():
    """Wand flick, glitter run, chord and a proud 'ya!'."""
    s = Song('starlight', bpm=BPM, beats=4, seconds=1.7, key=KEY, lufs=-12.5)
    s.space(main='plate')
    s.delay(time=.5, fb=.3, lpf=6000)
    w = s.track('wob', 'wobsaw', level=0, rev=.2, fx=[eq(hpf=200)])
    w.note(0, 1.25, ['Gb3', 'Db4', 'F4', 'Ab4', 'Bb4', 'F5'], .5, .9).note(0, 2, ['Gb3', 'Db4', 'F4', 'Ab4', 'Bb4', 'F5'], 1.9, 1.0, lfo=3 * BPS)
    b = s.track('bass', 'synth_bass', level=-3, rev=0, cut=420, sub=.7)
    b.note(0, 1.25, 'Gb2', .5, .9).note(0, 2, 'Gb1', 1.8, 1).note(0, 2, 'Gb2', 1.8, .7)
    v = s.track('chop', 'chop', level=1, rev=.2, dly=.2)
    v.seq(0, 'r/1.25 Ab5/.5! r/.25 Db6/1.2!', .95)
    d = s.drums(level=-3, rev=.2)
    d.hit(0, 0, 'sparkle', 1, pitches=GLISS[:7], gap=.06, gain=2).hit(0, 1.25, 'k', .9).hit(0, 2, 'k', 1).hit(0, 2, 'x', .9).hit(0, 2, 'c', .6)
    return s


def react():
    """Glissando of sparks, then one round chime."""
    s = Song('starlight', bpm=BPM, beats=4, seconds=1.5, key=KEY, lufs=-14)
    s.space(main='plate')
    d = s.drums(level=0, rev=.25)
    d.hit(0, 0, 'sparkle', .85, pitches=GLISS, gap=.045, kind='music_box').hit(0, 1.15, 'pling', 1, pitches=('Db7', 'Ab7'), gap=.07, gain=4)
    v = s.track('chop', 'chop', level=-5, rev=.25)
    v.seq(0, 'r/1.15 F5+Db6/.5!', .8, to='e')
    return s
