"""Frost Monarch: enter Their Coldness, followed by a penguin in a bow tie.
A  celesta hook over glass, the penguin (a bassoon) answers   A2  the penguin walks along, flute joins   B  D lydian: the sky opens, strings
C  the hook on warmer chords with everybody, home through F sharp
"""
from kit import *

KEY = 'B minor'
A = 'Bm9 | Gmaj7 | Em9 | F#7sus4 F#7'
A2 = 'Bm9 | Gmaj7 | Em9 | A7sus4 A7'
B = 'Dmaj9 | E/D | Bm9 E | C#m7 F#7'
C = 'Gmaj7 | A | F#m7 Bm7 | Em9 F#7'

HOOK = '''F#5/.5! B5/.25 C#6/.25 D6/1! C#6/.25 B5/.25 C#6/.5 F#5/1 | G5/.5! B5/.25 D6/.25 F#6/1! E6/.25 D6/.25 E6/.5 B5/1 |
          E5/.5! G5/.25 B5/.25 D6/1! B5/.25 A5/.25 B5/.5 F#5/1 | C#6/1! B5/.5 C#6/.5 A#5/.75! F#5/.25 r/1'''
CALL = '''F#5/.5! ~B5/.25 ~C#6/.25 ~D6/1! r/2 | G5/.5! ~B5/.25 ~D6/.25 ~F#6/1! r/2 | E5/.5! ~G5/.25 ~B5/.25 ~D6/1! r/2 | A5/1! ~D6/.5 ~E6/.5 C#6/1! r/1'''
REPLY = '''r/2 C#7/.25! B6/.25 C#7/.5 F#6/1 | r/2 E7/.25! D7/.25 E7/.5 B6/1 | r/2 E7/.25! D7/.25 B6/.5 G6/1 | r/3 A5/.25 C#6/.25 E6/.25 G6/.25'''
SKY = '''A5/1.5! ~G#5/.5 ~F#5/1 ~E5/1 | G#5/1.5! ~F#5/.5 ~E5/.5 ~F#5/.5 ~G#5/.5 ~B5/.5 | C#6/1.5! ~D6/.5 ~B5/1 ~G#5/1 | G#5/1.5! ~B5/.5 ~A#5/1.5 r/.5'''
SKY2 = '''F#5/1.5! ~E5/.5 ~C#5/1 ~B4/1 | E5/1.5! ~D5/.5 ~B4/.5 ~D5/.5 ~E5/.5 ~G#5/.5 | A5/1.5! ~F#5/.5 ~G#5/1 ~E5/1 | E5/1.5! ~G#5/.5 ~F#5/1.5 r/.5'''
CROWN = '''F#5/.5! B5/.25 C#6/.25 D6/1! C#6/.25 B5/.25 C#6/.5 F#5/1 | E5/.5! A5/.25 B5/.25 C#6/1! B5/.25 A5/.25 B5/.5 E5/1 |
           A5/.5! C#6/.25 D6/.25 E6/1! D6/.25 C#6/.25 D6/.5 F#6/1! | G6/1! F#6/.5 D6/.5 C#6/.75! A#5/.25 r/1'''


@inst
def ice_pad(f, dur, vel, rng, a=.22, r=.9):
    """Rubbed wine glasses: near-pure partials that each shimmer at their own speed."""
    n = ns(dur + r)
    t = tt(n)
    out = np.zeros((n, 2))
    for k, g in ((1, 1), (2, .42), (3.01, .20), (4.03, .16), (6.05, .07), (8.1, .04)):
        for sgn in (-1, 1):
            if f * k > 11000:
                continue
            w = 1 + .32 * np.sin(TWO_PI * rng.uniform(1.6, 4.6) * t + rng.uniform(0, 6.28))
            out += pan2(np.sin(TWO_PI * f * k * 2 ** (sgn * 3.5 / 1200) * t + rng.uniform(0, 6.28)) * w * g, sgn * rng.uniform(.2, .9))
    out += np.stack([noise(n, rng, 3500, 9000), noise(n, rng, 3500, 9000)], 1) * .012
    return out * adsr(n, dur, a, 1.5, .85, r)[:, None] * (.35 + .65 * vel)


@phrase_inst
def bassoon(ph, rng, a=.016, r=.05, dip=.5, vib=10):
    """The penguin: dry, dignified, slightly absurd."""
    f, A, l = curves(ph, rng, glide=.012, a=a, r=r, dip=dip, dipw=.014, vib=vib, vib_rate=5.2, vib_delay=.2, scoop=.5, scoop_t=.018, accent=.3)
    n = len(f)
    x = osc('pulse22', f, cut=np.minimum(3800 * (.4 + .7 * A), 9000), res=.7, poles=2, phase=rng.uniform()) * A * (1 + .1 * l)
    return body(x + noise(n, rng, 900, 4000) * A * .02, ((270, 3, 2), (490, 11, 3), (1180, 9, 3), (2300, 4, 2.5)), hpf=90, lpf=5200)


@inst
def honk(f, dur, vel, rng):
    """Small penguin, big opinion: nasal, cracks upwards, drops at the end."""
    n = ns(dur + .05)
    t = tt(n)
    u = np.clip(t / dur, 0, 1)
    p = f * (.80 + .24 * np.sin(np.clip(u / .35, 0, 1) * np.pi / 2) - .16 * np.clip((u - .7) / .3, 0, 1) ** 1.5)
    p = p * (1 + .035 * np.sin(TWO_PI * 31 * t) + .012 * drift(n, rng, 40))
    x = osc('pulse12', p, cut=7000, res=.9, poles=2) + .25 * noise(n, rng, 700, 4500)
    x = shape_sat(x * (1 + .35 * np.sin(TWO_PI * 31 * t)), 2.4, .25)
    e = np.sin(np.clip(t / .018, 0, 1) * np.pi / 2) * gate(n, dur - .02, .05)
    return body(x * e, ((640, 9, 3), (1350, 14, 3), (2450, 11, 3)), hpf=260, lpf=5500) * vel


@sound
def snowstep(vel, rng, length=.17):
    """A boot in deep snow: crunch made of many small squeaky grains."""
    n = ns(length)
    x = np.zeros(n)
    for i in range(34):
        k = int(n * .82 * rng.uniform(0, 1) ** 1.3)
        m = min(n - k, ns(rng.uniform(.004, .016)))
        q = rng.uniform(1100, 4200)
        x[k:k + m] += noise(m, rng, q * .7, q * 1.5) * np.exp(-tt(m) / .004) * rng.uniform(.3, 1)
    x += noise(n, rng, 250, 1100) * np.exp(-tt(n) / .035) * .8
    return shape_sat(x * np.clip(tt(n) / .003, 0, 1) * (1 - tt(n) / length) ** .7, 1.8) * vel


@sound
def ice_tick(vel, rng, f=3100):
    """An icicle tapped with a fingernail."""
    n = ns(.16)
    return modal([f, f * 1.53, f * 2.41], [1, .5, .3], [.11, .07, .04], n) * vel * np.clip(tt(n) / .0005, 0, 1)


@sound
def ice_crack(vel, rng, length=.62):
    """A lake deciding to break: snaps that race away, each with a falling 'pew' of the ice sheet."""
    n = ns(length + .25)
    out = np.zeros((n, 2))
    times = np.r_[0, np.sort(length * rng.uniform(.10, 1, 11) ** 1.2)]
    for i, t0 in enumerate(times):
        k = ns(t0)
        m = min(n - k, ns(.16))
        t = tt(m)
        g = 1.0 if i in (0, 4, 8) else rng.uniform(.25, .6)
        y = noise(m, rng, 1800, 9000) * np.exp(-t / .0035) * 1.6
        y += sine(900 + rng.uniform(1800, 3600) * np.exp(-t / .016)) * np.exp(-t / .035) * .9
        y += modal(rng.uniform(1500, 7000, 5), rng.uniform(.2, .6, 5), .09, m)
        out[k:k + m] += pan2(y * g, -.6 + 1.2 * i / 11 + rng.uniform(-.2, .2))
    return out * vel


def loop():
    s = Song('frost', bpm=80, beats=4, bars=16, key=KEY, title='Frost Monarch', swing=.545, swing_unit=.25)
    s.space(main='hall', room='studio')
    s.delay(time=.75, fb=.34, lpf=5000, hpf=500)
    s.master(thr=-17, ratio=1.8, drive=1.15, eq=((300, -1, .9), (3200, 1.5, .8), (8500, 3, .7)))
    for b, n_ in ((0, 'A'), (4, 'A2'), (8, 'B'), (12, 'C')):
        s.section(b, n_)
    ha, ha2, hb, hc = (s.harmony(x, i * 4) for i, x in enumerate((A, A2, B, C)))
    full = ha + ha2 + hb + hc

    cel = s.track('celesta', 'celesta', level=0, pan=-.08, rev=.22, dly=.14, role='lead', human=(5, .05), fx=[eq((2600, 3, .8))])
    top = s.track('top', 'glockenspiel', level=-10, pan=.25, rev=.35, dly=.2)
    glass_ = s.track('glasspad', 'ice_pad', level=-7.5, rev=.25)
    flt = s.track('flute', 'flute', level=-1, pan=.22, rev=.28, role='lead')
    peng = s.track('penguin', 'bassoon', level=-1.5, pan=-.25, rev=.12, space='room', role='lead')
    hk = s.track('honk', 'honk', level=-3, pan=-.25, rev=.14, space='room')
    st = s.track('strings', 'strings', level=0, rev=.26, role='lead', a=.10, r=.3, voices=8, cut=4600, vib=15, glide=.07, fx=[eq((2600, 2, .8), hpf=200)])
    st2 = s.track('strings_low', 'strings', level=-6, rev=.26, a=.12, r=.3, voices=6, cut=3600, vib=13)
    hrp = s.track('harp', 'harp', level=-5, pan=.35, rev=.22, dly=.08, bright=5200)
    pz = s.track('pizz', 'pizzicato', level=-7, pan=.2, rev=.18, space='room', fx=[widen(13, .5)])
    voc = s.track('choir', 'choir', level=-9, rev=.35, vowel='u', a=.2)
    bass = s.track('bass', 'upright_bass', level=-2.5, rev=.05, space='room', role='bass', fx=[drive(2.0, .55)])
    d = s.drums(level=-2.5, rev=.14, space='room')
    d.voice('k', 'kick_house', gain=0, f0=52, decay=.15, click=.2).voice('s', 'snowstep', gain=5, pan=.05).voice('j', 'sleigh', gain=1, pan=.3).voice('i', 'ice_tick', gain=3, pan=-.4)
    d.voice('r', 'rim', gain=-1, pan=.1)
    fx_ = s.drums('fx', level=-13, rev=.35, role='fx')

    # the hook
    cel.seq(0, HOOK, .85)
    flt.seq(4, CALL, .85)
    cel.seq(4, REPLY, .85)
    cel.seq(4, REPLY, .6, tr=-12)
    cel.seq(12, CROWN, .95)
    cel.seq(12, CROWN, .55, tr=12)
    for b, q, p in ((0, 1, 'D7'), (1, 1, 'F#7'), (2, 1, 'D7'), (3, 0, 'C#7'), (8, 0, 'A6'), (9, 0, 'G#6'), (10, 0, 'C#7'), (11, 2, 'A#6')):
        top.note(b, q, p, 1, .8)

    # the penguin answers, then walks, then dares to sing one line under the strings
    peng.seq(3, 'r/3 F#3/.25!* F#3/.25* C#4/.25* A#3/.25!*', .9)
    peng.seq(4, '''B2/.5!* F#3/.5* D3/.5* F#3/.5* B2/.5!* F#3/.25* G3/.25* F#3/.5* D3/.5* | G2/.5!* D3/.5* B2/.5* D3/.5* G2/.5!* D3/.25* E3/.25* D3/.5* B2/.5* |
                   E3/.5!* B3/.5* G3/.5* B3/.5* E3/.5!* B3/.25* C#4/.25* B3/.5* G3/.5* | A3/.5!* E3/.5* D3/.5* E3/.5* A3/.25!* G3/.25* E3/.25* C#3/.25* r/1''', .8)
    hk.seq(7, 'r/3 A4/.17! r/.08 A4/.45!', .95)
    peng.seq(11, 'r/2 r/1 A#2/.25* C#3/.25* E3/.25* F#3/.25!*', .8)
    peng.seq(15, 'r/3 F#3/.25!* E3/.25* C#3/.25* A#2/.25!*', .9)

    # B: the sky
    st.seq(8, SKY, .85)
    st2.seq(8, SKY2, .7)
    prev = None
    for bar_, beat, c, dur in hb:
        v = chord(c, 'A4', prev, 4)
        prev = v
        up = sorted(q + o for q in v for o in (-12, 0, 12))[:8]
        for i in range(int(dur * 4)):
            j = i % 8 if bar_ % 2 == 0 or dur < 4 else (i % 8 if i < 8 else 7 - i % 8)
            hrp.note(bar_, beat + i * .25, up[j], .45, .42 + .28 * (i % 8 == 0) + .10 * (i % 4 == 0) + .02 * j, ring=False, rel=.35)
    for bar_, beat, c, dur in ha:           # A: a quiet clockwork of plucked eighths keeps it walking
        v = chord(c, 'F#4', None, 3)
        for i in range(int(dur * 2)):
            hrp.note(bar_, beat + i * .5, [v[0], v[2], v[1] + 12, v[2]][i % 4] - 12 * (i % 4 == 0), .5, .62 if i % 4 == 0 else .45, ring=False, rel=.3)
    cel.auto([(0, 1.2), (8, 1), (12, 0), (15.9, 0), (16, 1.2)])
    glass_.auto([(0, 2), (4, 0), (15.9, 0), (16, 2)])
    hrp.auto([(0, 1), (8, 0), (16, 0)])
    st.auto([(0, 0), (8, -1), (16, -1)])
    st.seq(12, 'r/1.5 D6/2.5 | r/1.5 C#6/2.5 | r/.5 C#6/1.5 ~D6/2 | E6/2 ~C#6/1.5 r/.5', .5)
    st2.seq(12, 'B4/4_ | A4/4_ | A4/2 ~F#4/2 | G4/2 ~F#4/1.5 r/.5', .6)

    # glass chords breathe: they re-enter on the off-beat so that the first beat belongs to the bell
    prev = None
    for bar_, beat, c, dur in full:
        prev = chord(c, 'D4', prev, 4)
        glass_.note(bar_, beat + (.5 if dur == 4 and bar_ % 4 else 0), prev, dur - (.6 if dur == 4 and bar_ % 4 else .05), .7)
        if 8 <= bar_ < 12:
            voc.note(bar_, beat, chord(c, 'F#4', None, 3), dur * .97, .75)
        elif bar_ >= 12:                    # C: plucked strings push it forward
            v = chord(c, 'F#4', None, 3)
            for q, i, vel in ((.5, 0, .6), (.75, 1, .5), (1.5, 2, .75), (2.5, 1, .6), (2.75, 2, .5), (3.5, 0, .7)):
                if q < dur and not (bar_ == 15 and beat + q >= 3):
                    pz.note(bar_, beat + q, v[i], .3, vel)

    # bass: heart-beat under A, lilt under the penguin, pedal D under the sky
    n_ = len(full)
    for i, (bar_, beat, c, dur) in enumerate(full):
        b, nx = bassnote(c, 'D2'), bassnote(full[(i + 1) % n_][2], 'D2')
        if 4 <= bar_ < 8:                   # the penguin has the off-beats
            bass.note(bar_, beat, b, .9 if dur == 4 else .7, .85)
            if dur == 4:
                bass.note(bar_, 2, b, .9, .75)
            continue
        if dur == 4:
            five = b + 7 if b + 7 < 48 else b - 5
            bass.note(bar_, 0, b, 1.3, .95).note(bar_, 1.75, b, .25, .6).note(bar_, 2.5, five, .5, .75).note(bar_, 3.25, b + 12 if b + 12 < 52 else five, .25, .55)
            bass.note(bar_, 3.5, step(nx, 1 if nx < b else -1, KEY) if nx != b else five, .45, .75)
        else:
            bass.note(bar_, beat, b, 1.1, .92).note(bar_, beat + 1.5, b + 7 if b + 7 < 48 else b - 5, .42, .7)

    # drums: heart, snow, bells
    d.pat(0, 3, k='x.....x...x.....', s='....x.......x..g', j='x.o.x.o.x.o.x.o.', i='......g...o....g')
    d.pat(3, 1, k='x.....x.........', s='....x...........', j='x.o.x.o.x.o.....')
    d.pat(4, 3, k='x.......x.......', s='..o.x.o...o.x.o.', j='..x...x...x...x.', r='............g...')
    d.pat(7, 1, k='x.......x.......', s='..o.x.o...x.....', j='..x...x...x.....')
    d.pat(8, 4, k='x.........x.....', s='............x...', j='x.o.x.oox.o.x.oo', i='....o......o....')
    d.pat(12, 3, k='x..x..x...x.....', s='....x..g....x..g', j='x.o.x.oox.o.x.oo', i='......o...o....o', r='....o.......o...')
    d.pat(15, 1, k='x..x..x.........', s='....x...ggooxxxx', j='x.o.x.o.oooxxxXX')
    fx_.hit(8, 0, 'reverse_cymbal', .8, end=True).hit(12, 0, 'sparkle', .9, pitches=('D6', 'F#6', 'B6', 'D7', 'F#7'), kind='celesta')
    fx_.hit(8, 0, 'sparkle', .7, pitches=('A7', 'G#7', 'E7', 'C#7', 'A6', 'F#6', 'E6'), gap=.075, kind='celesta').hit(0, 0, 'reverse_cymbal', .7, end=True, length=.9)
    fx_.hit(12, 0, 'crash', .5, gain=-2).hit(11, 3, 'ice_crack', .5, length=.4, gain=-3)
    s.bed('wind', wind, level=-21)
    return s


def sting():
    """The throne room freezes: glass run down, a low chord, icicles."""
    s = Song('frost', bpm=80, beats=4, seconds=1.75, key=KEY, lufs=-12.5)
    s.space(main='hall')
    c = s.track('celesta', 'celesta', level=0, rev=.3, fx=[eq((2600, 3, .8))])
    for i, p in enumerate(('F#7', 'D7', 'C#7', 'B6', 'F#6', 'D6', 'C#6')):
        c.note(0, i * .085, p, 1, .95 - .03 * i)
    c.note(0, .7, ['B4', 'D5', 'F#5', 'B5', 'C#6'], 1.5, 1.0)
    g = s.track('glass', 'ice_pad', level=-3, rev=.3, a=.02, r=.5)
    g.note(0, .7, ['B3', 'F#4', 'C#5', 'D5', 'F#5'], 1.2, 1.0)
    st = s.track('strings', 'strings', level=-4, rev=.3, a=.02)
    st.note(0, .7, ['B2', 'B3', 'F#4', 'D5'], 1.2, .9)
    b = s.track('bass', 'upright_bass', level=-3, rev=0, fx=[drive(2, .5)])
    b.note(0, .7, 'B1', 1.5, 1)
    d = s.drums(level=-4, rev=.25)
    d.hit(0, .7, 'ice_crack', .9, length=.3, gain=1).hit(0, .7, 'k', .9).hit(0, .7, 'sleigh', .9)
    return s


def react():
    """Crrrk ... honk-honk. The butler apologises for the noise."""
    s = Song('frost', bpm=80, beats=4, seconds=1.45, key=KEY, lufs=-14)
    s.space(main='studio')
    d = s.drums(level=0, rev=.22)
    d.hit(0, 0, 'ice_crack', 1.0, length=.5)
    h = s.track('honk', 'honk', level=1, rev=.14)
    h.seq(0, 'r/1 F#4/.17! r/.07 B4/.35!', .9)
    c = s.track('celesta', 'celesta', level=-8, rev=.3)
    c.seq(0, 'r/1.5 D7/.12 F#7/.3', .8)
    return s
