"""Mirrorball: strings that think they are in 1978, a bass that knows it.
A  string hook with brass answers   B  smooth chords, flute and strings sing   C  breakdown: cowbell, congas, clav, riser
"""
from kit import *

KEY = 'A dorian'
A = 'Am7 | Am7 D9 | Fmaj7 | G6 E7'
B = 'Fmaj7 | Em7 | Dm9 | Cmaj7 | Fmaj7 | Em7 | Bb9 | E7#9'
C = 'Am7 | Am7 | Am7 | Bm7 E7#9'

HOOK = '''A5/.75! G5/.75 E5/.5* r/.5 C5/.5* D5/.5* E5/.5* | r/.5 E5/.5* G5/.25 A5/.75! F#5/.5* r/1.5 |
          A5/.75! G5/.75 E5/.5* r/.5 C5/.5* E5/.5* G5/.5* | D5/.75! E5/.75 G5/.5* G#5/.5! G#5/.5 B5/1!'''
HOOK2 = '''A5/.75! G5/.75 E5/.5* r/.5 C5/.5* D5/.5* E5/.5* | r/.5 E5/.5* G5/.25 A5/.75! C6/.5* r/1.5 |
          C6/.75! A5/.75 G5/.5* r/.5 E5/.5* G5/.5* A5/.5* | B5/.75! A5/.75 G5/.5* G#5/.25 A5/.25 B5/.25 C6/.25 D6/.25 E6/.75!'''
SING = '''E5/1.5! ~F5/.5 ~E5/.5 C5/.5 A4/1 | B4/1.5! ~D5/.5 ~B4/1 r/.5 G4/.5 | A4/1 C5/.5 E5/1.5! D5/.5 C5/.5 | E5/2.5!_ r/.5 G5/.5 B5/.5 |
          C6/1.5! ~B5/.5 ~A5/.5 G5/.5 E5/1 | G5/1.5! ~F#5/.5 ~E5/1 r/.5 B4/.5 | D5/1 F5/.5 Ab5/1.5! G5/.5 F5/.5 | G5/1! G#5/1! B5/.5! r/1.5'''


@inst
def scratch(f, dur, vel, rng):
    """Muted 16th on the guitar: string noise with a hint of pitch."""
    n = ns(.05)
    x = noise(n, rng, 900, 4200) * np.exp(-tt(n) / .009) + .25 * np.sin(TWO_PI * f * tt(n)) * np.exp(-tt(n) / .012)
    return x * vel


def loop():
    s = Song('mirrorball', bpm=118, beats=4, bars=20, key=KEY, title='Mirrorball', swing=.54, swing_unit=.25)
    s.space(main='plate', room='studio')
    s.delay(time=.75, fb=.3)
    s.master(thr=-17, ratio=2.0, drive=1.2, eq=((320, -2, .9), (6500, 1.5, .7)))
    for b, n_ in ((0, 'A'), (4, 'A2'), (8, 'B'), (16, 'C')):
        s.section(b, n_)
    ha, hb, hc = s.harmony(A, 0) + s.harmony(A, 4), s.harmony(B, 8), s.harmony(C, 16)
    full = ha + hb + hc

    st = s.track('strings', 'strings', level=0, rev=.22, role='lead', a=.03, r=.10, voices=8, cut=5200, vib=12, dip=.35, fx=[eq((2600, 2, .8), hpf=220)])
    hi = s.track('strings_hi', 'strings', level=-7, pan=.1, rev=.3, a=.03, r=.10, voices=6, cut=5200, vib=12, dip=.35, fx=[eq(hpf=400)])
    fl = s.track('flute', 'flute', level=-3, pan=-.25, rev=.28, dly=.15, role='lead', a=.025)
    br = s.track('brass', 'brass', level=-3, pan=.05, rev=.16, voices=5, hard=1.1)
    gtr = s.track('guitar', 'guitar_clean', level=-7, pan=-.5, rev=.08, space='room', fx=[wah(lo=700, hi=2600, sens=.9), comp(-14, 3, .004, .08), eq((2500, 3, 1), hpf=300)])
    scr = s.track('scratch', 'scratch', level=-14, pan=-.5, rev=.06, space='room')
    ep = s.track('epiano', 'epiano', level=-9, pan=.35, rev=.14, trem=.25, bark=1.3)
    clv = s.track('clav', 'clav', level=-5, pan=.35, rev=.10, space='room', fx=[wah(lo=500, hi=2400)])
    bass = s.track('bass', 'electric_bass', level=-.5, rev=.0, role='bass', tone=1.5, fx=[comp(-14, 3, .008, .1), drive(1.5, .4)], duck=.18)
    pop = s.track('pop', 'slap_bass', level=-6, rev=.03, space='room')
    d = s.drums(level=0, rev=.07, space='room')
    d.voice('k', 'kick_house', gain=0).voice('s', 'snare', gain=-1, f=205).voice('x', gain=-1).voice('h', gain=0, pan=.2).voice('o', gain=1, pan=.2, decay=.10)
    d.voice('m', gain=0, pan=-.35).voice('a', 'conga', gain=0, pan=-.45, f=260).voice('z', 'conga', gain=0, pan=-.3, f=190).voice('u', 'cowbell', gain=1, pan=.45)
    d.voice('q', 'tom', pan=-.3, f=190).voice('w', 'tom', pan=0, f=145).voice('e', 'tom', pan=.3, f=105).voice('n', 'snap', pan=.4, gain=1)
    fx_ = s.drums('fx', level=-13, rev=.3, role='fx')

    # hook and answers
    st.seq(0, HOOK, .85)
    st.seq(0, HOOK, .5, tr=-12)
    st.seq(4, HOOK2, .9)
    hi.seq(4, HOOK2, .8, tr=12)
    st.seq(4, HOOK2, .5, tr=-12)
    for b in (0, 4):
        br.seq(b, 'r/4 | r/2.5 A4+C5+E5+F#5/.25! r/.25 A4+C5+E5+F#5/.5! r/.5 | r/2 A4+C5+E5/.25 r/.75 A4+C5+E5/.25! r/.75 | r/4', .8)
    br.seq(3, 'r/2 G#4+B4+D5/.5 G#4+B4+D5/.5 E4+G#4+D5/.9!', .85)
    br.seq(7, 'r/2 E4+G#4+D5/.25* r/.5 E4+G#4+D5/1.1!^ r/.15', .95)
    # B: long line, flute on top, strings answer in sixths underneath
    fl.seq(8, SING, .85)
    st.seq(8, SING, .72, tr=-12, leg=1.0)
    hi.seq(8, 'r/2 r/.5 A5/.25 C6/.25 E6/.25 C6/.25 A5/.5* | r/4 | r/2 r/.5 F5/.25 A5/.25 C6/.25 A5/.25 F5/.5* | r/3 E6/.5! ~D6/.5 | r/2 r/.5 A5/.25 C6/.25 F6/.25 E6/.25 C6/.5* | r/4 | r/2 D6/.25! C6/.25 Bb5/.25 Ab5/.25 F5/.25 D5/.25 Bb4/.5* | r/4', .7)
    br.seq(8, 'r/4 | r/3 B4+D5+E5+G5/.25! r/.75 | r/4 | r/3 G4+B4+E5/.5!^ r/.5 | r/4 | r/3 B4+D5+E5+G5/.25! r/.75 | F4+Ab4+C5+D5/3, r/1 | G4+D5+G#4/1! G4+D5+G#4/1! G4+D5+B4/.4! r/1.6', .8)

    # C: winks from the band, then the strings run back up to the hook
    br.seq(16, 'r/3 A4+C5+E5/.25! r/.75 | r/4 | r/3 A4+C5+E5+G5/.25! r/.25 A4+C5+E5+G5/.25* r/.25', .75)
    st.seq(17, 'r/2.5 E5/.25 G5/.25 A5/.5!^ r/.5 | r/4 | r/2 E4+E5/.25 F#4+F#5 G4+G5 A4+A5 B4+B5 C5+C6 D5+D6 E5+E6', .75, dyn=(.8, 1.2))

    # rhythm section
    chop = [(0, .8, 1), (.75, .6, 1), (1.5, .75, 1), (2.25, .6, 1), (2.75, .7, 1), (3.5, .8, 1)]
    prev = None
    for bar_, beat, c, dur in full:
        prev = chord(c, 'A4', prev, 3)
        for q, v, _ in chop:
            if beat <= q < beat + dur:
                gtr.strum(bar_, q, prev, .16, v, spread=.004, up=q % 1 != 0)
        if bar_ < 16:
            v4 = chord(c, 'D4', None, 4)
            if bar_ < 8:
                ep.note(bar_, beat, v4, .3, .7).note(bar_, beat + 1.5, v4, .45, .55)
            else:
                ep.note(bar_, beat, v4, 1.4, .6).note(bar_, beat + 1.5, v4, .9, .5).note(bar_, beat + 3, v4, .5, .6)
    for b in range(20):
        for i in range(16):
            if not any(abs(i * .25 - q) < .01 for q, _, _ in chop):
                scr.note(b, i * .25, 'E4', .05, .35 + .3 * (i % 4 == 2) + .12 * (i % 2 == 0))
    clv.seq(16, '''A3/.25! r A3/.25, C4+E4/.25! r A3/.25, G3/.25 r A3/.25! r G4/.25! A4/.25 r E4/.25 D4/.25, C4/.25, |
                   A3/.25! r A3/.25, C4+E4/.25! r A3/.25, G3/.25 r A3/.25! r C5/.25! A4/.25 r G4/.25 E4/.25, D4/.25, |
                   A3/.25! r A3/.25, C4+E4/.25! r A3/.25, G3/.25 r A3/.25! r G4/.25! A4/.25 r E4/.25 D4/.25, C4/.25, |
                   B3/.25! r D4+F#4/.25! r A4/.25 r B3/.5 G3+D4+G#4/.25! r G3+D4+G#4/.25! r G3+D4+G#4/.75! r/.25''', .8)

    # bass: octaves with approach notes; the last 8th leans into the next chord
    n_ = len(full)
    for i, (bar_, beat, c, dur) in enumerate(full):
        b = bassnote(c, 'A1')
        nx = bassnote(full[(i + 1) % n_][2], 'A1')
        lean = nx - 1 if nx != b else b + 10
        if dur == 4:
            pt = [(0, b, .45, .95), (.75, b, .2, .6), (1, b + 12, .2, .0), (1.5, b, .4, .75), (2, b, .4, .85), (2.5, b + 7, .2, .65), (3.25, b + 10 if 'm' in c else b + 9, .2, .7), (3.5, lean, .4, .8)]
            pops = [(1, b + 12, .8), (2.75, b + 12, .7)]
        else:
            pt = [(0, b, .45, .95), (.75, b, .2, .65), (1.5, lean, .4, .8)]
            pops = [(1, b + 12, .8)]
        for q, p, dd, v in pt:
            if v:
                bass.note(bar_, beat + q, p, dd, v)
        for q, p, v in pops:
            pop.note(bar_, beat + q, p, .16, v)
            bass.note(bar_, beat + q, p, .16, v * .7)

    # drums
    kk, hh, oo, ss = 'x...x...x...x...', 'x.o.x.oox.o.x.oo', '..x...x...x...x.', '....x.......x...'
    d.pat(0, 8, k=kk, h=hh, o=oo, s=ss, x='....x.......x...')
    d.pat(4, 4, m='x.gox.gox.gox.go', a='...x..x....x..x.', z='..........x.....')
    d.pat(8, 8, k=kk, h='xoxoxoxoxoxoxoxo', o=oo, s=ss, m='..x...x...x...x.', a='...o..x....o..xx', z='x.........x.....')
    d.pat(3, 1, s='..............xx')
    d.pat(7, 1, q='........xx......', w='..........xx....', e='............xxX.')
    d.pat(15, 1, s='..........xxxxXX', e='............x.x.')
    d.pat(16, 4, k=kk, n='....x.......x...', u='x..x..x...x.x...', a='x.gxg.x.x.gxg.xx', z='..x.......x.....', m='..o...o...o...o.')
    d.pat(18, 2, h='..o...o...o...oo', x='....x.......x...')
    d.pat(19, 1, s='....x...ooooxxXX', q='............x...', e='..............x.')
    d.hit(0, 0, 'c', .8, pan=.35).hit(4, 0, 'c', .6, pan=-.35).hit(8, 0, 'c', .8, pan=.35).hit(12, 0, 'c', .6, pan=-.35).hit(16, 0, 'c', .6, pan=.35)
    fx_.hit(0, 0, 'riser', .9, end=True, length=3.0).hit(8, 0, 'reverse_cymbal', .8, end=True).hit(16, 0, 'sparkle', .6, pitches=('A5', 'C6', 'E6', 'G6', 'A6', 'C7'))
    return s


def sting():
    """The mirror ball drops: string run up, brass hit, sparkle."""
    s = Song('mirrorball', bpm=118, beats=4, seconds=1.75, key=KEY, lufs=-12.5)
    s.space(main='plate')
    v = s.track('strings', 'strings', level=-1, rev=.25, a=.015, r=.1, voices=8, dip=.2, glide=.02)
    v.seq(0, 'A4+A5/.167 ~B4+B5 ~C5+C6 ~D5+D6 ~E5+E6 ~G5+G6 ~A5+A6/1.5!', .85, leg=1)
    b = s.track('brass', 'brass', level=0, rev=.2, hard=1.2)
    b.note(0, 1, ['A3', 'E4', 'G4', 'C5', 'E5', 'A5'], .30, 1.0).note(0, 1.75, ['A3', 'E4', 'G4', 'C5', 'E5', 'A5'], .5, .9)
    q = s.track('bass', 'slap_bass', level=-3, rev=0)
    q.note(0, 1, 'A1', .4, 1).note(0, 1.5, 'A2', .15, .8).note(0, 1.75, 'A1', .5, 1)
    d = s.drums(level=-3, rev=.15)
    d.hit(0, 1, 'k', 1).hit(0, 1, 'c', .8).hit(0, 1.75, 'k', .9).hit(0, 1.75, 'x', .9).hit(0, .5, 's', .5).hit(0, .75, 's', .7)
    d.hit(0, 1.75, 'sparkle', .5, pitches=('E6', 'G6', 'A6', 'C7', 'E7'))
    return s


def react():
    """A spin: whoosh, light sparkle, one brass wink."""
    s = Song('mirrorball', bpm=118, beats=4, seconds=1.3, key=KEY, lufs=-14)
    s.space(main='plate')
    d = s.drums(level=0, rev=.25)
    d.hit(0, 0, 'whoosh', .8, length=.4).hit(0, .4, 'sparkle', .9, pitches=('A5', 'C6', 'E6', 'G6', 'B6', 'E7'), gain=3)
    b = s.track('brass', 'brass', level=-3, rev=.2)
    b.seq(0, 'r/1 E4+G4+C5/.2 r/.05 A4+C5+E5/.5!^', .9)
    return s
