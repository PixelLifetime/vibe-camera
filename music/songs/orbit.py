"""Goldfish Orbit: cocktail hour on a small moon. The theremin has had two, the goldfish is steering.
A  theremin scoops the tune, vibes blow bubbles back   B  vibes and flute take the wheel, 'ba' choir   C  zero gravity: bass floats, glass stars, one long swoop home
"""
from kit import *

KEY = 'F major'
A = 'Fmaj9 | Fmaj9 | Dbmaj7 | Dbmaj7 | Bbmaj9 | Bbm6 | Am7 D7b9 | Gm9 C13'
B = 'Dm9 | G13 | Cm9 | F13 | Bbmaj9 | Eb9 | Abmaj7 | C9sus4'
C = 'Fmaj9 | Ebmaj9 | Dbmaj9 | C9sus4'

HOOK = '''A4/.5! ~E5/2! ~D5/.5 C5/.5* r/.5 | r/4 | Ab4/.5! ~F5/2! ~Eb5/.5 C5/.5* r/.5 | r/4 |
          A4/.5 ~D5/.5 ~F5/1! ~A5/1.5! ~G5/.5 | ~F5/.5 ~Db5/1 ~G5/1.5! ~F5/.5 r/.5 | E5/1.5! ~C5/.5 ~Eb5/1! ~D5/1 | Bb4/.5 ~D5/.5 ~F5/.5 ~A5/1.5!_ r/1'''
VIBES = '''F5/.5! A5/.5* r/.5 E5/.5* r/.5 F5/.5* D5/.5* A4/.5* | B4/1! r/.5 D5/.5* E5/1.5! r/.5 |
           Eb5/.5! G5/.5* r/.5 D5/.5* r/.5 Eb5/.5* C5/.5* G4/.5* | A4/1! r/.5 C5/.5* D5/1.5! r/.5 |
           D5/.5! F5/.5* r/.5 A5/.5* r/.5 F5/.5* D5/.5* C5/.5* | Db5/1! r/.5 F5/.5* G5/1.5! r/.5 |
           C5/.5! Eb5/.5* r/.5 G5/.5* r/.5 Ab5/.5* G5/.5* Eb5/.5* | Bb4/.5 D5/.5 F5/.5 G5/.5* C6/1.5! r/.5'''


@sound
def blub(vel, rng, f=420, up=1.9, length=.075):
    """One round bubble: a sine that jumps upwards, tuned."""
    n = ns(length + .03)
    t = tt(n)
    x = sine(f * (1 + (up - 1) * np.clip(t / length, 0, 1) ** 1.7)) * np.sin(np.clip(t / length, 0, 1) * np.pi) ** .8
    return shape_sat(x, 1.3) * vel


@sound
def swoop(vel, rng, f0=350, f1=1400, length=.8, vib=5.5):
    """Saucer passing the window."""
    n = ns(length)
    u = tt(n) / length
    f = f0 * (f1 / f0) ** (u * u * (3 - 2 * u)) * (1 + .018 * np.sin(TWO_PI * vib * tt(n)))
    return osc((1, .30, .12, .06), f, cut=6000) * np.sin(np.pi * u ** .7) ** .8 * vel


def loop():
    s = Song('orbit', bpm=112, beats=4, bars=20, key=KEY, title='Goldfish Orbit')
    s.space(main='plate', room='studio', far='space')
    s.delay(time=.75, fb=.38, lpf=3600)
    s.master(thr=-17, ratio=1.8, drive=1.15, eq=((330, -2, .9), (600, -1.5, 1.2), (3200, 4, .6), (8000, 2, .7)))
    for b, n_ in ((0, 'A'), (8, 'B'), (16, 'C')):
        s.section(b, n_)
    ha, hb, hc = s.harmony(A, 0), s.harmony(B, 8), s.harmony(C, 16)
    full = ha + hb + hc

    th = s.track('theremin', 'theremin', level=0, pan=-.05, rev=.26, dly=.16, role='lead', vib=34, glide=.15, a=.05, r=.12, fx=[drive(2.4, .7), eq((2400, 4, .8))])
    vb = s.track('vibes', 'vibraphone', level=-1, pan=.22, rev=.22, dly=.10, role='lead', rate=5.6, depth=.38, hard=2.2)
    fl = s.track('flute', 'flute', level=-4, pan=-.25, rev=.26, dly=.10)
    gtr = s.track('guitar', 'guitar_nylon', level=-6, pan=-.42, rev=.12, space='room')
    ep = s.track('epiano', 'epiano', level=-10, pan=.42, rev=.20, trem=.35, bark=.8)
    cho = s.track('choir', 'choir', level=-7, rev=.32, vowel='u', a=.04, r=.16, voices=6)
    gls = s.track('glass', 'glass', level=-8, pan=.1, rev=.35, space='far', dly=.25)
    bass = s.track('bass', 'upright_bass', level=-1.5, rev=.03, space='room', role='bass', fx=[drive(1.9, .55)])
    d = s.drums(level=-3, rev=.10, space='room')
    d.voice('k', 'kick', gain=-3, f0=56, decay=.10).voice('i', 'rim', gain=0, pan=-.22).voice('u', 'shaker', gain=3, pan=.35).voice('h', gain=0, pan=.3).voice('o', gain=0, pan=.3, decay=.10)
    d.voice('q', 'conga', gain=0, pan=-.45, f=290).voice('w', 'conga', gain=0, pan=-.3, f=205).voice('g', 'triangle', gain=0, pan=.5).voice('b', 'brush_hit', gain=-2, pan=.05)
    bub = s.drums('bubbles', level=-6, rev=.2, role='fx', human=(4, .05))
    bub.voice('z', 'blub', gain=0)
    fx_ = s.drums('fx', level=-13, rev=.3, space='far', role='fx')

    # A: scoop, and the fish answers
    th.seq(0, HOOK, .8)
    vb.seq(0, '''r/4 | r/.5 C6/.5* A5/.5* G5/.5! E5/.5* G5/.5* C5/.5! r/.5 | r/4 | r/.5 C6/.5* Ab5/.5* F5/.5! Eb5/.5* F5/.5* C5/.5! r/.5 |
                  r/4 | r/4 | r/1.5 G5/.5* r/1 F#5/.5* r/.5 | r/3 D6/.5* E6/.5!''', .8)
    for b, ps in ((1, (523, 440, 392, 330)), (3, (523, 415, 349, 311))):
        for i, f in enumerate(ps):
            bub.hit(b, 1 + i * .5, 'z', .8 - .08 * i, f=f, pan=-.5 + .33 * i)
    fl.seq(4, 'r/4 | r/4 | C5/1.5 ~A4/.5 ~C5/1 ~A4/1 | r/4', .5)
    th.auto([(0, 0), (15.9, 0), (16, -4), (19, -3), (19.9, -1), (20, 0)])
    vb.auto([(0, 0), (7.4, 0), (8, 2.5), (15.8, 2.5), (16, 0), (20, 0)])
    cho.auto([(0, -2), (15.9, -2), (16, -3), (20, -3)])
    d.auto([(0, 0), (7.9, 0), (8, 1), (15.9, 1), (16, 0), (20, 0)])
    # B: vibes lead, flute doubles the ends, theremin sighs
    vb.seq(8, VIBES, .85)
    fl.seq(8, '''r/4 | r/2 E5/1.5! r/.5 | r/4 | r/2 D5/1.5! r/.5 | D5/.5! F5/.5* r/.5 A5/.5* r/.5 F5/.5* D5/.5* C5/.5* | Db5/1! r/.5 F5/.5* G5/1.5! r/.5 |
                  C5/.5! Eb5/.5* r/.5 G5/.5* r/.5 Ab5/.5* G5/.5* Eb5/.5* | Bb4/.5 D5/.5 F5/.5 G5/.5* C6/1.5! r/.5''', .75)
    th.seq(9, 'r/3 G4/.5 ~B4/.5 | r/4 | r/3 F4/.5 ~A4/.5 | r/4 | r/3 Eb4/.5 ~Bb4/.5 | r/4 | r/3 C5/.25 ~G5/.75!', .6)
    for bar_, beat, c, dur in hb:
        v = chord(c, 'G4', None, 3)
        if (bar_ - 8) % 2 == 0:
            cho.note(bar_, 1, v, .28, .85).note(bar_, 2.5, v, .28, .7)
        else:
            cho.note(bar_, 0, v, 2.6, .7)
    # C: nobody is holding the drinks
    th.seq(16, '''A5/.5! ~E6/2! ~D6/.5 C6/.5* r/.5 | G5/.5! ~D6/2! ~C6/.5 Bb5/.5* r/.5 | Ab5/.5! ~F6/2! ~Eb6/.5 C6/.5* r/.5 | D6/1! ~Bb5/.5 ~G5/.5 ~F5/.5 ~D5/.5 ~C5/.5 ~Bb4/.5''', .62)
    for k, (bar_, beat, c, dur) in enumerate(hc):
        v = chord(c, 'E5', None, 4)
        for i, j in enumerate((0, 2, 1, 3, 2, 3)):
            gls.note(bar_, .5 + i * .5, v[j] + (12 if i > 3 else 0), .5, .60 - .04 * i)
        cho.note(bar_, 0, chord(c, 'G4', None, 4), 3.8, .5, vowel='o')
    vb.seq(18, 'r/4 | r/2 G4/.25 Bb4/.25 C5/.25 D5/.25 E5/.25 G5/.25 Bb5/.25 C6/.25', .75, dyn=(.8, 1.1))
    for i, (b, q, f) in enumerate(((16, 1.5, 392), (16, 1.75, 523), (16, 3, 659), (17, .5, 466), (17, 2, 349), (17, 2.25, 466), (17, 2.5, 587), (18, 1, 415), (18, 1.75, 523), (18, 3.5, 698), (19, 0, 392))):
        bub.hit(b, q, 'z', .75, f=f, pan=.7 * math.sin(i * 2.1))

    # guitar: bossa hands
    prev = None
    for bar_, beat, c, dur in full:
        prev = chord(c, 'A4', prev, 4)
        if bar_ >= 16:
            gtr.strum(bar_, 0, prev, 3.5, .6, spread=.035)
            continue
        odd = bar_ % 2
        pt = [(0, .6), (1, .5), (2.5, .62), (3.5, .5)] if not odd else [(.5, .6), (1.5, .52), (2, .55), (3, .6)]
        for q, v in pt:
            if beat <= q < beat + dur:
                gtr.strum(bar_, q, prev, .34, v, spread=.006)
        if bar_ >= 4:
            ep.note(bar_, beat + (.5 if dur == 4 else 0), chord(c, 'A4' if bar_ < 8 else 'E4', None, 3), dur * (.55 if bar_ < 8 else .3), .5)

    # bass: dotted bossa, a little lift into each new chord
    for i, (bar_, beat, c, dur) in enumerate(full):
        b = bassnote(c, 'C#2') if bar_ < 16 else bassnote(c, 'F2')
        nx = bassnote(full[(i + 1) % len(full)][2], 'C#2')
        fifth = b + 7 if b + 7 <= 45 else b - 5
        if bar_ >= 16:
            bass.note(bar_, 0, b, 1.8, .72).note(bar_, 2.5, b + 12, .9, .5)
        elif dur == 4:
            bass.note(bar_, 0, b, 1.25, .9).note(bar_, 1.5, fifth, .42, .65).note(bar_, 2, fifth, 1.25, .82)
            same = nx == b
            bass.note(bar_, 3.5, b if same else nx + (1 if nx < b else -1), .42, .68)
        else:
            bass.note(bar_, beat, b, 1.25, .88).note(bar_, beat + 1.5, fifth, .42, .66)

    # drums
    clave = 'x..x..x...x..x..|..x...x..x..x...'
    d.pat(0, 4, k='x.....oxo.....ox|x.....oxo.....ox', u='xgogxgogxgogxgog|xgogxgogxgogxgog', i=clave)
    d.pat(4, 2, h='..x...x...x...x.|..x...x...x...xo', b='....o.......o...|....o.......o...')
    d.pat(7, 1, q='........x.x.xx..', w='..............xX')
    d.pat(8, 4, k='x.....oxo.....ox|x.....oxo.....ox', u='xgogxgogxgogxgog|xgogxgogxgogxgog', i=clave, h='x.xgx.xgx.xgx.xg|x.xgx.xgx.xgx.x.', q='....x.......xx..|....x......x.x..', w='......xx........|......x.......xx')
    d.pat(8, 4, o='................|..............x.', b='....x.......x...|....x.......x...')
    d.pat(15, 1, q='........xxx.....', w='...........xxxX.')
    d.pat(16, 3, u='x...o...x...o...', g='x...............', w='..........x..x..')
    d.pat(19, 1, u='x.g.x.g.xgxgxxxx', w='x...............', q='........o.x.x.xx', k='............x.x.')
    d.hit(0, 0, 'splash', .6, pan=.3).hit(8, 0, 'splash', .7, pan=-.3).hit(16, 0, 'splash', .5, pan=.3)
    fx_.hit(0, 0, 'swoop', .8, end=True, f0=260, f1=1046, length=.9).hit(8, 0, 'reverse_cymbal', .7, end=True).hit(15, 3, 'swoop', .7, f0=1760, f1=440, length=1.0, pan=.4)
    fx_.hit(12, 0, 'sparkle', .5, pitches=('D6', 'F6', 'A6', 'C7', 'D7'), kind='glass', gap=.07)
    return s


def sting():
    """Lift-off: a scoop up an octave and a bright, slightly silly chord."""
    s = Song('orbit', bpm=112, beats=4, seconds=1.75, key=KEY, lufs=-12.5)
    s.space(main='plate')
    s.delay(time=.5, fb=.3)
    t = s.track('theremin', 'theremin', level=0, rev=.25, dly=.15, vib=40, glide=.22, a=.03, fx=[drive(1.7, .5)])
    t.seq(0, 'C5/.6! ~C6/.9! ~A5/1.2!', .9, leg=1)
    v = s.track('vibes', 'vibraphone', level=-1, rev=.25, hard=1.5, ring=True)
    v.strum(0, .75, ['F3', 'C4', 'E4', 'A4', 'G5', 'C6'], 2, .95, spread=.03)
    b = s.track('bass', 'upright_bass', level=-4, rev=0, fx=[drive(1.9, .55)])
    b.note(0, .75, 'F2', 1.5, .95)
    d = s.drums(level=-4, rev=.2)
    d.hit(0, .75, 'splash', .8).hit(0, .75, 'k', .8).hit(0, 0, 'rim', .8).hit(0, .375, 'rim', .6)
    for i, f in enumerate((523, 659, 784, 1046)):
        d.hit(0, 1.5 + i * .25, 'blub', .9, f=f, pan=-.5 + .33 * i, gain=3)
    return s


def react():
    """Bubbles run up the helmet, the theremin follows them with its eyebrows."""
    s = Song('orbit', bpm=112, beats=4, seconds=1.4, key=KEY, lufs=-14)
    s.space(main='plate')
    d = s.drums(level=0, rev=.15, human=(0, .03))
    for i, f in enumerate((349, 440, 392, 523, 466, 659, 587, 784, 698, 1046)):
        d.hit(0, i * .11, 'blub', .7 + .03 * i, f=f, pan=.6 * math.sin(i * 1.7), length=.07)
    t = s.track('theremin', 'theremin', level=-1, rev=.25, vib=45, glide=.3, a=.05, fx=[drive(1.7, .5)])
    t.seq(0, 'r/.7 F4/.35 ~F5/.55! ~E5/.7!', .9, leg=1)
    return s
