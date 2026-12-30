"""Extra Wasabi: city pop at half past eleven, neon in the puddles, one stool free at the counter.
A  synth-brass hook that steps down the street, chopsticks fill every hole: tok-tok   A2  bells and harmony, a detour through the back alleys
B  electric piano and guitar octaves take a slow taxi   C  slap bass against chopsticks: they almost have it ... they drop it; back up through a cloud of maj9
"""
from kit import *

KEY = 'E major'
A = 'Amaj9 | B9sus4 | G#m7 | C#m9'
A2 = 'Amaj9 | B9sus4 | G#m7 C#7b9 | F#m9 B13'
B = 'Emaj9 | D#m7b5 G#7b9 | C#m9 | Bm9 E9'
C = 'F#m9 | F#m9 | Cmaj9 | B9sus4'

HOOK = '''G#5/.5! E5/.25* G#5/.5 B5/.75 r/.25 A5/.25 G#5/.25 E5/.25* r/1 | F#5/.5! C#5/.25* F#5/.5 A5/.75 r/.25 G#5/.25 F#5/.25 C#5/.25* r/1 |
          D#5/.5! B4/.25* D#5/.5 F#5/.75 r/.25 G#5/.25 F#5/.25 D#5/.25* r/1 | E5/.5! C#5/.25* E5/.5 G#5/.5 B5/.5 C#6/.9! r/.85'''
HOOK2 = '''G#5/.5! E5/.25* G#5/.5 B5/.75 r/.25 A5/.25 G#5/.25 E5/.25* r/1 | F#5/.5! C#5/.25* F#5/.5 A5/.75 r/.25 G#5/.25 F#5/.25 C#5/.25* r/1 |
           D#5/.5! B4/.25* D#5/.5 F#5/.5 G#5/.25* F5/.5! G#5/.25* B5/.5 D6/.75 | C#6/.5! A5/.25* G#5/.5 E5/.75 D#5/.5! F#5/.25 A5/.25 C#6/.5!* r/.5'''
UNDER = '''E5/.5! B4/.25* E5/.5 G#5/.75 r/.25 F#5/.25 E5/.25 B4/.25* r/1 | C#5/.5! A4/.25* C#5/.5 F#5/.75 r/.25 E5/.25 C#5/.25 A4/.25* r/1 |
           B4/.5! F#4/.25* B4/.5 D#5/.5 D#5/.25* B4/.5! F5/.25* G#5/.5 B5/.75 | A5/.5! E5/.25* E5/.5 C#5/.75 A4/.5! D#5/.25 F#5/.25 A5/.5!* r/.5'''
TAXI = '''r/.5 B4/.5 ~E5/.5 ~F#5/.5 G#5/1.5! F#5/.25 ~E5/.25 | F#5/.5 ~A5/1! C#5/.5 D#5/.5 ~F#5/.5 ~A5/.5 ~G#5/.5 |
          G#5/1.5! ~E5/.5 r/.5 D#5/.25 ~E5/.25 B5/.5! G#5/.5* | A5/1.5! ~F#5/.5 G#5/.5 ~B5/.5 ~D6/.75! r/.25'''


@inst
def polybrass(f, dur, vel, rng, a=.028, r=.10, top=6200, rest=2300):
    """Eighties polysynth brass: detuned saws whose filter blooms a moment after the key goes down."""
    n = ns(dur + r)
    t = tt(n)
    e = np.clip(t / a, 0, 1) ** .8 * (np.exp(-np.maximum(t - a, 0) / .16) * .75 + .25)
    c = 380 + (rest - 380) * np.clip(t / a, 0, 1) * (.5 + .5 * vel) + top * e * vel ** 1.4
    x = unison('saw', f, n, np.minimum(c, 12000), rng, 4, 9, .75, .9, 4, vib=1 - .010 * np.exp(-t / .018))
    x = x + .35 * unison('pulse35', f, n, np.minimum(c * .8, 9000), rng, 2, 5, .3, .9, 4)
    return x * adsr(n, dur, .008, .5, .78, r)[:, None] * (.35 + .65 * vel)


@inst
def bell80(f, dur, vel, rng):
    """FM bell from a preset called something like 'crystal'."""
    n = ns(1.1)
    t = tt(n)
    x = np.sin(TWO_PI * f * t + (1.6 * vel * np.exp(-t / .12)) * np.sin(TWO_PI * f * 3.5 * t)) + .35 * np.sin(TWO_PI * f * 2.003 * t + .8 * np.exp(-t / .05) * np.sin(TWO_PI * f * 7 * t))
    return x * np.exp(-t / .30) * np.clip(t / .0015, 0, 1) * gate(n, 1.0, .1) * (.25 + .75 * vel)


@sound
def tok(vel, rng, f=1480, length=.11):
    """Two chopsticks meet: dry bamboo, a click and a very short hollow note."""
    n = ns(length)
    t = tt(n)
    x = modal([f, f * 1.52, f * 2.31, f * 3.4], [1, .65, .4, .25], [.055, .038, .025, .014], n) + noise(n, rng, 2500, 9000) * np.exp(-t / .0018) * .7
    k = ns(.007)
    y = np.zeros(n)
    y[k:] = x[:n - k] * .35                                                # the second stick lands a hair later
    return shape_sat((x + y) * vel, 1.5) * np.clip(t / .0004, 0, 1)


@sound
def slip(vel, rng, length=.42, f0=1500, f1=240):
    """And it is gone: a wet little slide with a plop."""
    n = ns(length)
    u = tt(n) / length
    x = osc((1, .25, .12), f1 * (f0 / f1) ** ((1 - np.clip(u / .8, 0, 1)) ** 1.2), cut=6000) * np.clip(u / .03, 0, 1) * np.clip((.84 - u) / .05, 0, 1) * .75
    k, m = ns(length * .80), ns(length * .19)
    x[k:k + m] += (sine(300 * (1 + 2.6 * (tt(m) / (m / SR)) ** 1.5)) * np.sin(np.linspace(0, np.pi, m)) ** .7)[:n - k] * 1.1
    return shape_sat(x, 1.4) * vel


def loop():
    s = Song('sushi', bpm=110, beats=4, bars=16, key=KEY, title='Extra Wasabi', swing=.53, swing_unit=.25)
    s.space(main='plate', room='room')
    s.delay(time=.75, fb=.32, lpf=4200)
    s.master(thr=-17, ratio=1.9, drive=1.2, eq=((320, -2, .9), (3000, 1, .8), (8000, 2.5, .7)))
    for b, n_ in ((0, 'A'), (4, 'A2'), (8, 'B'), (12, 'C')):
        s.section(b, n_)
    ha, ha2, hb, hc = (s.harmony(x, i * 4) for i, x in enumerate((A, A2, B, C)))
    full = ha + ha2 + hb + hc

    br = s.track('synthbrass', 'polybrass', level=0, rev=.15, dly=.06, role='lead')
    br2 = s.track('brass_low', 'polybrass', level=-5, pan=-.2, rev=.12)
    bell = s.track('bell', 'bell80', level=-6, pan=.3, rev=.25, dly=.12)
    ld = s.track('lead', 'lead_synth', level=-1, pan=-.05, rev=.20, dly=.12, role='lead', shape='pulse30', cut=2400, env=.8, glide=.05, vib=16)
    oct_ = s.track('octaves', 'guitar_clean', level=-3, pan=.28, rev=.14, dly=.06, fx=[comp(-14, 3), chorus(.8, .0018, mix=.35), eq((1800, 3, .9))])
    ep = s.track('epiano', 'epiano', level=-7, pan=-.28, rev=.16, trem=.3, bark=1.25, fx=[chorus(.6, .002, mix=.35), eq((2200, 2, .8), hpf=170)])
    gtr = s.track('guitar', 'guitar_clean', level=-9, pan=.6, rev=.08, space='room', fx=[chorus(1.1, .0015, mix=.35), eq((2800, 4, .9), hpf=380)])
    glow = s.track('glow', 'pad', level=-13, rev=.25, cut=1700, a=.12, r=.4, duck=.35, fx=[eq(hpf=300)])
    bass = s.track('bass', 'electric_bass', level=-2, rev=0, role='bass', tone=1.4, fx=[comp(-14, 3, .008, .1), drive(1.6, .45)], duck=.15)
    slp = s.track('slap', 'slap_bass', level=-2, rev=.02, space='room', role='bass', fx=[comp(-14, 3, .006, .1)])
    d = s.drums(level=-1, rev=.08, space='room')
    d.voice('k', 'kick_house', gain=-1).voice('s', 'snare_80s', gain=-1, f=180, length=.30).voice('x', 'clap', gain=-3).voice('h', gain=1, pan=.28).voice('o', gain=2, pan=.28, decay=.10)
    d.voice('u', 'shaker', gain=1, pan=-.5).voice('q', 'tom_80s', gain=-1, pan=-.35, f=185).voice('w', 'tom_80s', gain=-1, pan=.3, f=123)
    st = s.drums('sticks', level=-3, rev=.10, dly=.05, space='room', role='fx', human=(2, .03))
    st.voice('a', 'tok', gain=0, pan=.32, f=1480).voice('b', 'tok', gain=0, pan=.42, f=1976)
    fx_ = s.drums('fx', level=-10, rev=.25, role='fx')

    # A: hook and chopsticks
    br.seq(0, HOOK, .85)
    br.seq(0, HOOK, .45, tr=-12)
    for b in (0, 1, 2, 4, 5):
        st.hit(b, 3, 'a', .95).hit(b, 3.5, 'b', 1.0)
    st.hit(3, 3.25, 'a', .8).hit(3, 3.5, 'a', .85).hit(3, 3.75, 'b', 1.0).hit(7, 3.5, 'a', .9).hit(7, 3.75, 'b', 1.0)
    # A2: bells on top, second brass a third below
    br.seq(4, HOOK2, .9)
    br2.seq(4, UNDER, .8)
    bell.seq(4, HOOK2, .8, tr=12)
    # B: slow taxi
    ld.seq(8, TAXI, .85)
    for lift in (0, -12):
        oct_.seq(8, TAXI, .75, tr=lift)
    br2.seq(8, 'r/4 | r/4 | r/4 | r/2 r/.5 G#4+B4+D5+F#5/.25!* r/.25 G#4+B4+D5+F#5/.75!', .85)
    bell.seq(8, 'r/3 B5/.25 D#6/.25 F#6/.25 G#6/.25 | r/4 | r/3 G#5/.25 B5/.25 D#6/.25 E6/.25 | r/4', .6)
    # C: slap against sticks
    riff = 'F#2/.25! r/.25 F#3/.25!* A2/.25 r/.25 B2/.25 C#3/.25* E3/.25!*'
    slp.seq(12, riff + ' r/2 | ' + riff + ' r/2', .95)
    slp.seq(14, 'C2/.5! C3/.25* r/.25 G2/.25 B2/.25* C3/.25!* r/.25 C2/.5 G2/.25 A2/.25* B2/.25 C3/.25* E3/.5!* | B1/.5! B2/.25* r/.25 F#2/.25 A2/.25* B2/.25!* r/.25 B1/.25 r/.25 C#3/.25* D#3/.25* E3/.25* F#3/.25* F2/.5', .9)
    for q, k in ((2, 'a'), (2.5, 'b'), (2.75, 'a'), (3.25, 'a'), (3.5, 'a'), (3.75, 'b')):
        st.hit(12, q, k, 1.0)
    for q, k, v in ((2, 'a', .8), (2.5, 'a', .9), (2.75, 'a', .9), (2.9, 'a', .95), (3.03, 'b', 1.0)):
        st.hit(13, q, k, v)
    fx_.hit(13, 3.17, 'slip', 1.0, gain=6, pan=.35)
    ep.note(12, 1.75, chord('F#m9', 'C#4', None, 4), .22, .85)
    ep.note(13, 1.75, chord('F#m9', 'C#4', None, 4), .22, .85)
    br.seq(14, 'E5/.5! B4/.25* E5/.5 G5/.75 r/.25 F#5/.25 E5/.25 B4/.25* r/1 | E5/.25!* E5/.25* F#5/.25* r/.25 A5/.25!* r/.25 B5/.25!* r/.25 C#6/1.25! r/.75', .88)
    br2.seq(14, 'B4/.5! G4/.25* B4/.5 E5/.75 r/.25 D5/.25 B4/.25 G4/.25* r/1 | A4+B4/.25!* A4+B4/.25* A4+C#5/.25* r/.25 E5/.25!* r/.25 F#5/.25!* r/.25 A5/1.25! r/.75', .8)
    st.hit(14, 3, 'a', .95).hit(14, 3.5, 'b', 1.0).hit(15, 3.25, 'a', .9).hit(15, 3.5, 'a', .95).hit(15, 3.75, 'b', 1.0)

    # keys, guitar, glow
    prev = None
    chop = (0, .5, .75, 1.25, 1.5, 2, 2.5, 2.75, 3.25, 3.5)
    for bar_, beat, c, dur in full:
        prev = chord(c, 'D4', prev, 4)
        hi = chord(c, 'B4', None, 3)
        if bar_ not in (12, 13):
            if dur == 4:
                ep.note(bar_, 0, prev, 1.3, .72).note(bar_, 1.75, prev, .3, .8).note(bar_, 2.5, prev, 1.2, .62)
            else:
                ep.note(bar_, beat, prev, .6, .74).note(bar_, beat + .75, prev, 1.0, .64)
            if 4 <= bar_ < 12 or bar_ >= 14:
                glow.note(bar_, beat, chord(c, 'G4', None, 4), dur * .96, .6)
        for q in chop if bar_ >= 4 else (.5, 1.5, 2.5, 2.75):
            if beat <= q < beat + dur and bar_ not in (12, 13) and not (bar_ == 15 and q > 1.4):
                gtr.strum(bar_, q, hi, .10 if q % 1 else .16, .85 if q in (0, 1.5, 2.75) else .62, spread=.003, up=q % .5 != 0)

    # bass: octaves that skip the puddles
    n_ = len(full)
    for i, (bar_, beat, c, dur) in enumerate(full):
        if bar_ >= 12:
            continue
        b = bassnote(c, 'A1')
        nx = bassnote(full[(i + 1) % n_][2], 'A1')
        ap = nx + (1 if nx < b else -1) if nx != b else b + 7
        five = b + (6 if 'b5' in c else 7)
        if dur == 4:
            for q, p, ln, v in ((0, b, .55, .95), (.75, b, .2, .7), (1.75, five, .22, .72), (2, b, .5, .85), (2.75, five, .2, .7), (3.5, ap, .42, .78)):
                bass.note(bar_, q, p, ln, v)
            for q, p, v in ((1, b + 12, .8), (1.5, b + 12, .6), (3, b + 12, .8)):
                slp.note(bar_, q, p, .15, v)
        else:
            for q, p, ln, v in ((0, b, .55, .95), (.75, b, .2, .7), (1.5, ap, .42, .78)):
                bass.note(bar_, beat + q, p, ln, v)
            slp.note(bar_, beat + 1, b + 12, .15, .8)

    # drums: light on its feet
    kk = 'x...x...x...x...'
    d.pat(0, 8, k=kk, s='....x.......x...', h='x.oox.oox.oox.oo', o='..x...x...x...x.', u='g.x.g.x.g.x.g.x.')
    d.pat(3, 1, s='..............ox')
    d.pat(4, 4, x='....x.......x...')
    d.pat(7, 1, q='............xx..', w='..............xX')
    d.pat(8, 4, k='x.....x.x.....x.', s='....x.......x...', h='xoxoxoxoxoxoxoxo', u='xgogxgogxgogxgog')
    d.pat(11, 1, s='..........oxxxXX', o='..............x.')
    d.pat(12, 2, k='x..x..x.........', x='....X...........', h='o.o.o.o.........')
    d.pat(14, 1, k=kk, s='....x.......x...', h='x.oox.oox.oox.oo', o='..x...x...x...x.', x='....x.......x...')
    d.pat(15, 1, k='xx..x.x.x...x...', s='xx..x.x.x...xxXX', q='.........xx.....', w='...........x....', o='..x...x...x.....')
    d.hit(0, 0, 'c', .7, pan=.35).hit(4, 0, 'c', .6, pan=-.35).hit(8, 0, 'c', .6, pan=.35).hit(14, 0, 'c', .7, pan=-.35)
    fx_.hit(14, 0, 'reverse_cymbal', .8, end=True, length=.7, gain=2).hit(8, 0, 'sparkle', .5, pitches=('E6', 'F#6', 'G#6', 'B6', 'D#7'), kind='glass').hit(0, 0, 'whoosh', .7, end=True, length=.8, f=1500)
    return s


def sting():
    """Tok-tok, ta-daa, one bell for the chef."""
    s = Song('sushi', bpm=110, beats=4, seconds=1.45, key=KEY, lufs=-12.5)
    s.space(main='plate', room='room')
    b = s.track('synthbrass', 'polybrass', level=0, rev=.2)
    b.note(0, .5, ['C#4', 'E4', 'G#4', 'B4', 'E5'], .2, .9).note(0, 1, ['A3', 'E4', 'G#4', 'C#5', 'E5', 'B5'], 1.0, 1.05)
    l = s.track('slap', 'slap_bass', level=-3, rev=0)
    l.note(0, .5, 'E2', .2, .9).note(0, .75, 'G#2', .15, .8).note(0, 1, 'A1', 1.0, 1)
    v = s.track('bell', 'bell80', level=-5, rev=.3)
    v.seq(0, 'r/1.25 G#5/.125 B5/.125 C#6/.125 E6/.125 G#6/.5!', .85)
    k = s.drums('sticks', level=-3, rev=.12, space='room')
    k.hit(0, 0, 'tok', .95, f=1480).hit(0, .25, 'tok', 1.0, f=1976)
    d = s.drums(level=-4, rev=.14, space='room')
    d.hit(0, .5, 's', .7).hit(0, 1, 'k', 1).hit(0, 1, 'snare_80s', .9).hit(0, 1, 'c', .8)
    return s


def react():
    """Tok-tok ... BRAPP."""
    s = Song('sushi', bpm=110, beats=4, seconds=.85, key=KEY, lufs=-14)
    s.space(main='room')
    k = s.drums('sticks', level=0, rev=.08, human=(0, .02))
    k.hit(0, 0, 'tok', 1, f=1480, gain=2).hit(0, .22, 'tok', 1.05, f=1976, gain=2)
    b = s.track('synthbrass', 'polybrass', level=0, rev=.12, top=7500)
    b.note(0, .55, ['E4', 'G#4', 'C#5', 'E5', 'B5'], .55, 1.1)
    l = s.track('slap', 'slap_bass', level=-6, rev=0)
    l.note(0, .55, 'A2', .5, 1)
    return s
