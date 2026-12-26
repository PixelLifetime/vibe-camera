"""Midnight Count: a vampire who takes his waltz seriously and nobody else does.
A  harpsichord hook, answered by a two-note 'bum-bum'   A' violin joins   B  cape sweep, broad strings   C  full organ
"""
from kit import *

KEY = 'D harmonic_minor'
A = 'Dm | A7/C# | Dm/F | Gm | Dm/A | Gm/Bb | A7 | Dm'
A2 = 'Dm | A7/C# | Dm/F | Gm | Dm/A | Bb | Em7b5 A7 A7 | Dm'
B = 'Bb | Bb/D | F/C | F/A | Gm | E7/G# | A7 | A7/C#'
C = 'Dm | A7/C# | Dm/F | Gm | Eb/G | A7/E | Dm | A7'

HOOK = '''D5/1! F5/.5 E5/.5* D5/1* | C#5/1.5! Bb4/.5 A4/1* | D5/1! F5/.5 E5/.5* F5/1* | G5/1! r/2 |
          A5/1! Bb5/.5 A5/.5* F5/1* | G5/1! A5/.5 G5/.5* D5/1* | E5/.5 F5/.5 E5/.5 C#5/.5 A4/1* | D5/1! r/2'''
HOOK2 = '''D5/1! F5/.5 E5/.5* D5/1* | C#5/1.5! Bb4/.5 A4/1* | D5/1! F5/.5 E5/.5* F5/1* | G5/1! r/2 |
          A5/1! Bb5/.5 A5/.5* F5/1* | D5/.5 F5/.5 Bb5/1! F5/1* | G5/.5 E5/.5 C#5/.5 Bb4/.5 A4/.5 C#5/.5 | D5/1! r/2'''
HOOKC = '''D5/1! F5/.5 E5/.5* D5/1* | C#5/1.5! Bb4/.5 A4/1* | D5/1! F5/.5 E5/.5* F5/1* | G5/1! r/2 |
          G5/1! Bb5/.5 G5/.5* Eb5/1* | E5/1! G5/.5 E5/.5* C#5/1* | D5/1! r/2 | r/3'''


def waltz(s, sec, harm, pah, bass, organ=None):
    """Bass on one, chords on two and three; beat two a hair early, the Viennese way."""
    prev = None
    for bar_, beat, c, d in harm:
        if beat:
            continue
        prev = chord(c, 'A3', prev, 3)
        b = bassnote(c, 'D3')
        i = (bar_ - harm[0][0]) % 8
        bass.note(bar_, 0, b, 1.1, .85 if i % 2 == 0 else .75)
        if i in (3, 7):                     # leave room for the bum-bum
            continue
        pah.note(bar_, .97, prev, .30, .62)
        pah.note(bar_, 2, prev, .30, .50)
        if i == 1 or (i == 5 and bar_ < 16):   # walking passing note into the next bar
            bass.note(bar_, 2, step(b, 2 if i == 1 else -1, KEY), .8, .6)


def loop():
    s = Song('count', bpm=138, beats=3, bars=32, key=KEY, title='Midnight Count')
    s.space(main='hall', room='studio')
    s.master(thr=-16, ratio=1.8, drive=1.2, eq=((300, -1.5, .8), (2600, 1.5, .8)))
    for b, n_ in ((0, 'A'), (8, 'A2'), (16, 'B'), (24, 'C')):
        s.section(b, n_)
    ha, ha2, hb, hc = s.harmony(A, 0), s.harmony(A2, 8), s.harmony(B, 16), s.harmony(C, 24)

    hpsi = s.track('harpsi', 'harpsichord', level=0, pan=-.12, rev=.16, role='lead', stop4=.5, fx=[widen(9, .45)])
    organ = s.track('organ', 'pipe_organ', level=-5, pan=.05, rev=.34, stops='principal')
    vln = s.track('violin', 'violin', level=-1, pan=.25, rev=.28, role='lead')
    pizz = s.track('pizz', 'pizzicato', level=-6, pan=.18, rev=.20, space='room', fx=[widen(13, .6)])
    bass = s.track('bass', 'upright_bass', level=-1.5, rev=.08, space='room', role='bass', fx=[drive(1.6, .5)])
    ped = s.track('pedal', 'pipe_organ', level=-9, rev=.25, stops='reed')
    choir_ = s.track('choir', 'choir', level=-7, rev=.35, vowel='o')
    bones = s.track('bones', 'xylophone', level=-7, pan=-.35, rev=.22)
    timp = s.track('timpani', 'timpani', level=-6, pan=-.1, rev=.25)
    bell_ = s.track('bell', 'church_bell', level=-11, pan=.3, rev=.4)
    d = s.drums(level=-4.5, rev=.14, space='room')
    d.voice('k', gain=-2, f0=60, decay=.10).voice('b', 'brush_hit', gain=-2, pan=.15).voice('m', 'tambourine', gain=-1, pan=-.4)
    d.voice('w', 'woodblock', gain=2, pan=-.45).voice('s', 'snare', gain=-5, wires=1.2, pan=.05)
    fx_ = s.drums('fx', level=-15, rev=.4, role='fx')

    # melody
    hpsi.seq(0, HOOK, .82)
    hpsi.seq(0, HOOK, .5, tr=-12)
    hpsi.seq(8, HOOK2, .85)
    hpsi.seq(8, HOOK2, .5, tr=-12)
    hpsi.seq(24, HOOKC, .9)
    hpsi.seq(24, HOOKC, .6, tr=12)
    organ.seq(0, HOOK, .7, leg=.8)
    organ.seq(24, HOOKC, 1.0, leg=.85, stops='full')
    organ.seq(24, HOOKC, .7, tr=-12, leg=.85)
    vln.seq(8, '''r/3 | r/1 A5/.5 ~G5/.5 ~E5/1 | F5/2 ~A5/1 | Bb5/1! A5/.5* G5/.5* D5/1* | F5/2! ~A5/1 | D6/1.5! ~C6/.5 ~Bb5/1 | Bb5/1 ~A5/.5 ~G5/.5 ~E5/1 | F5/1! r/1 A5/.5 ~C6/.5''', .7)
    # B: the cape sweep
    sweep = '''D6/2! ~C6/1 | ~Bb5/1.5 ~C6/.5 ~D6/1 | C6/2! ~Bb5/.5 ~A5/.5 | ~F5/2 A5/1 | G5/1.5! ~A5/.5 ~Bb5/1 | B5/1.5! ~C6/.5 ~B5/1 | A5/2! ~G5/1 | ~E5/1 r/2'''
    vln.seq(16, sweep, .88)
    vln.seq(16, sweep, .55, tr=-12)
    prev = None
    for bar_, beat, c, dd in hb:            # harpsichord ripples under the sweep
        v = chord(c, 'F4', prev, 3)
        prev = v
        up = [v[0], v[1], v[2], v[0] + 12, v[2], v[1]] if bar_ % 2 == 0 else [v[2], v[1], v[0], v[1], v[2], v[1]]
        if bar_ == 23:
            break
        for i, p in enumerate(up):
            hpsi.note(bar_, i * .5, p, .45, .62 if i == 0 else .42 + .06 * (i % 2))
        choir_.note(bar_, 0, chord(c, 'D4', None, 3), 2.9, .62 + .04 * (bar_ - 16))
        organ.note(bar_, 0, chord(c, 'A3', None, 3), 2.8, .55, stops='flute')
    # bar 23: everyone stops, he tiptoes
    organ.note(23, 0, ['A3', 'C#4', 'E4', 'G4', 'A4'], .5, 1.0, stops='full')
    hpsi.seq(23, 'r/1 A4/.5* Bb4/.5* C#5/.5* E5/.5*', .7)
    pizz.seq(23, 'r/1 A3/.5 Bb3/.5 C#4/.5 E4/.5', .7)
    # C: chords for the whole coven
    for bar_, beat, c, dd in hc:
        i = bar_ - 24
        choir_.note(bar_, 0, chord(c, 'F4', None, 3), 2.7 if i not in (3, 6) else .9, .85, vowel='a')
        ped.note(bar_, 0, bassnote(c, 'D3'), 1.6 if i not in (3, 6) else .8, .8)
    organ.seq(31, 'A4+C#5+E5+G5/1! r/2', 1.0, stops='full')
    hpsi.seq(31, 'r/.5 A4/.5 B4/.25 C#5/.25 D5/.25 E5/.25 F5/.25 G5/.25 A5/.5', .8, dyn=(.75, 1.15))

    # the answer: bum-bum
    for b in (3, 7, 11, 15, 27, 30):
        lo = ('G3', 'D3') if b in (3, 11, 27) else ('A3', 'D3')
        for q, p in zip((1, 2), lo):
            v = .95 if q == 2 else .8
            bass.note(b, q, p, .5, v)
            pizz.note(b, q, [note(p) + 12, note(p) + 24], .4, v)
            timp.note(b, q, p if note(p) < 52 else note(p) - 12, .5, v * .9)
            bones.note(b, q, note(p) + 24, .4, v)
            bones.note(b, q, note(p) + 36, .4, v * .8)
            ped.note(b, q, p, .4, v)
    bones.seq(16, 'r/3 | r/2 F6/.5 D6/.5 | r/3 | r/2 C6/.5 A5/.5 | r/3 | r/2 E6/.5 B5/.5 | r/1 C#6/.5 E6/.5 G6/.5 E6/.5', .6)

    for h in (ha, ha2, hb[:-1], hc[:-1]):
        waltz(s, 0, h, pizz, bass)
    bass.note(23, 0, 'C#3', .8, .9)
    bass.note(31, 0, 'A2', .9, .9)

    for b in (0, 8, 16, 24, 28):
        timp.note(b, 0, 'D3' if b not in (16, 28) else 'Bb2' if b == 16 else 'G2', 1, .9 if b in (0, 24) else .7)
    for i in range(6):                      # roll into C and into the loop start
        timp.note(23, 1 + i / 3, 'A2', .3, .35 + .09 * i)
        timp.note(31, 1 + i / 3, 'A2', .3, .35 + .10 * i)
    for b, v in ((0, .8), (16, .5), (24, .8)):
        bell_.note(b, 0, 'D4', 2, v)

    # drums: brushes on two and three, woodblock clock, snare only when he marches
    d.pat(0, 8, k='x.....', b='..x.o.', w='......')
    d.pat(8, 8, k='x.....', b='..x.o.', w='..g...|....g.', m='..o.o.')
    d.pat(16, 7, k='o.....', m='..x.x.', w='x.g.g.|o.g.gg')
    d.pat(24, 7, k='X.....', s='..x.x.|..x.xg', m='..x.x.', b='..x.x.')
    d.pat(31, 1, s='..gggoooxxXX', k='X.....')
    d.pat(15, 1, s='......gggooo')
    d.hit(0, 0, 'c', .6, pan=.3, gain=-4).hit(24, 0, 'c', .85, pan=.3, gain=-3).hit(16, 0, 'c', .45, pan=-.3, gain=-5)
    fx_.hit(15, 1.2, 'wings', .8).hit(23, .9, 'creak', .9, pan=.4).hit(3, 1.6, 'wings', .5, flaps=5)
    fx_.hit(24, 0, 'reverse_cymbal', .8, end=True).hit(0, 0, 'reverse_cymbal', .6, end=True)
    return s


def sting():
    """Organ fanfare with thunder: here he is."""
    s = Song('count', bpm=138, beats=3, seconds=1.75, key=KEY, lufs=-12.5)
    s.space(main='hall')
    o = s.track('organ', 'pipe_organ', level=0, rev=.4, stops='full')
    o.seq(0, 'A4+A5/.25 G4+G5/.25 A4+A5/.25 r/.25', .8, leg=1)
    o.note(0, 1, ['D3', 'A3', 'D4', 'F4', 'A4', 'D5', 'F5'], 1.15, 1.0)
    h = s.track('h', 'harpsichord', level=-5, rev=.2)
    h.strum(0, 1, ['D4', 'F4', 'A4', 'D5', 'F5', 'A5', 'D6'], 2, .9, spread=.022)
    d = s.drums(level=-5, rev=.25)
    d.hit(0, 1, 'impact', .9).hit(0, 1, 'c', .8).hit(0, 1, 'thunder', .8, gain=-3)
    return s


def react():
    """A flutter of bats and a coffin lid."""
    s = Song('count', bpm=138, beats=3, seconds=1.5, key=KEY, lufs=-14)
    s.space(main='studio')
    d = s.drums(level=0, rev=.25)
    d.hit(0, 0, 'wings', 1, gain=2).hit(0, .9, 'creak', 1, pan=-.3, gain=2)
    b = s.track('bones', 'xylophone', level=-5, rev=.25)
    b.seq(0, 'r/2.1 A5+A6/.33 D5+D6/.4', .9)
    c = s.track('bass', 'pizzicato', level=-6, rev=.2)
    c.seq(0, 'r/2.1 A3+A4/.33 D3+D4/.4', .9)
    return s
