"""Nine Naps: the cat has the hat, the hat has the cat, nobody is going anywhere. Jazz-funk on soft paws.
A  two steps, a flick of the tail, a zigzag prowl (vibes)   A2  clavinet sneaks along, the prowl goes uphill   B  the cat sings while the chords sink into the cushion
C  the bass prowls alone, then everything stops for one long stretch, purr, and a jump back up
"""
from kit import *

KEY = 'A dorian'
A = 'Am7 | D9 | Am7 | Bm7 E7#9'
A2 = 'Am7 | D9 | Am7 | F9 E7#9'
B = 'Dm9 | G13 | Cm9 | F13 E7#9'
C = 'Am7 | D9 | Am7 | F9 E7#9'

HOOK = '''A4/.5* r/.5 G5/.5* r/.25 F#5/.25! E5/1 r/.5 C5/.25 B4/.25 | C5/.5* r/.5 A5/.5* r/.25 G#5/.25! F#5/1 r/.5 D5/.25 D#5/.25 |
          E5/.25! C5/.25* r/.25 Eb5/.25! B4/.25* r/.25 D5/.25! Bb4/.25* r/.25 C5/.25! A4/.25* r/.25 G4/.25 A4/.25* r/.5 |
          r/2 G5/.5!* r/.25 G#5/.25* r/.25 E5/.25 D5/.25 B4/.25*'''
HOOK2 = '''A4/.5* r/.5 G5/.5* r/.25 F#5/.25! E5/1 r/.5 C5/.25 B4/.25 | C5/.5* r/.5 A5/.5* r/.25 G#5/.25! F#5/1 r/.5 E5/.25 G#4/.25 |
           A4/.25! C5/.25* r/.25 B4/.25! D5/.25* r/.25 C5/.25! Eb5/.25* r/.25 D5/.25! F#5/.25* r/.25 G5/.25 A5/.25* r/.5 |
           G5/.25!* r/.5 G5/.25!* r/.5 F5/.25 Eb5/.25* D5/.5! B4/.25 G#4/.25* r/1'''
LOW = '''A2/.5* r/.5 G3/.5* r/.25 F#3/.25! ~E3/1 r/.5 C3/.25 B2/.25 | C3/.5* r/.5 A3/.5* r/.25 G#3/.25! ~F#3/1 r/.5 D3/.25 D#3/.25'''

_CAT = (((420, 9, 3), (2500, 17, 4), (3600, 13, 5)), ((1150, 17, 2.6), (1750, 15, 3.5), (3200, 13, 4)), ((560, 12, 3), (1000, 11, 3), (2900, 6, 5)))


@phrase_inst
def meow(ph, rng, a=.035, r=.10, glide=.10, vib=26, scoop=2.2, roll=0.0, fall=0.0):
    """'m-i-aa-ow' on every note: a small throat whose vowel travels from i to a to u. roll = purred r at the start, fall = semitones at the end."""
    f, A_, l = curves(ph, rng, glide=glide, a=a, r=r, dip=.30, vib=vib, vib_rate=5.7, vib_delay=.16, scoop=scoop, scoop_t=.055, drift_c=12)
    n = len(f)
    t = tt(n)
    w = np.zeros((3, n))
    for t0, d, m, v in ph:
        i = ns(t0) if t0 > 0 else 0
        u = np.clip((t[i:] - t0) / max(d, .12), 0, 1.2)
        w[0, i:] = np.clip(1 - u / .30, 0, 1)
        w[2, i:] = np.clip((u - .55) / .4, 0, 1)
        w[1, i:] = 1 - w[0, i:] - w[2, i:]
    if fall:
        t0, d = ph[-1][0], ph[-1][1]
        f = f * 2 ** (-fall / 12 * np.clip((t - t0 - d * .35) / (d * .65), 0, 1) ** 1.5)
    x = osc('glottal', f, cut=9000, poles=2, phase=rng.uniform()) * (1 + .1 * l) + .06 * noise(n, rng, 1500, 8000)
    if roll:
        x = x * (1 - np.exp(-t / roll) * (.5 + .5 * np.sin(TWO_PI * 27 * t)))
    x = shape_sat(x, 1.5, .2) * A_
    return sum(body(x, p, hpf=420, lpf=7500, tilt=1.0) * w[i] for i, p in enumerate(_CAT))


@phrase_inst
def slidebass(ph, rng, a=.005, r=.07, glide=.09):
    """Upright bass with one finger that never leaves the string."""
    f, A_, _ = curves(ph, rng, glide=glide, a=a, r=r, dip=0, vib=9, vib_rate=5, vib_delay=.2, drift_c=2)
    n = len(f)
    t = tt(n)
    e, th = np.zeros(n), np.zeros(n)
    for i, (t0, d, m, v) in enumerate(ph):
        k = ns(t0) if t0 > 0 else 0
        e[k:] = np.maximum(e[k:] * .9, 1) * np.exp(-tt(n - k) / .95)
        q = min(n - k, ns(.12))
        th[k:k + q] += (modal([98, 196, 410], [.5, .3, .22], [.10, .07, .05], q) + noise(q, rng, 500, 2200) * np.exp(-tt(q) / .006) * .16) * v * (1 if i == 0 else .35)
    x = osc('saw', f, cut=np.clip(f * (2.5 + 9 * e ** 2), 120, 3200), res=.8, poles=2) * .7 + np.sin(TWO_PI * np.cumsum(f) / SR) * .5
    x = body(x * e * A_, ((190, 4, 2.5), (420, 8, 1.6), (900, 9, 1.3)), hpf=45, lpf=3600) + th
    return shape_sat(x, 1.9, .2)


@sound
def purr(vel, rng, length=1.6, rate=25):
    """Breath in, breath out, with the motor running."""
    n = ns(length)
    u = tt(n) / length
    br = np.sin(np.pi * np.clip(u / .46, 0, 1)) ** .7 * .8 + np.sin(np.pi * np.clip((u - .5) / .5, 0, 1)) ** .7
    ph = np.cumsum(rate * np.where(u < .48, 1.12, .95) * (1 + .05 * drift(n, rng, 9))) / SR
    p = np.exp(-(ph % 1) / .22)
    x = noise(n, rng, 120, 2600) * p + .5 * np.sin(TWO_PI * ph * 4) * p
    return shape_sat(body(x, ((230, 8, 2), (560, 10, 2), (1150, 7, 2)), hpf=110, lpf=3000) * br, 1.5) * vel


def loop():
    s = Song('cat', bpm=104, beats=4, bars=16, key=KEY, title='Nine Naps', swing=.60, swing_unit=.25)
    s.space(main='plate', room='room')
    s.delay(time=.75, fb=.28, lpf=3200)
    s.master(thr=-17, ratio=1.8, drive=1.2, eq=((320, -1.5, .9), (2800, 2, .8), (7000, 2, .7)))
    for b, n_ in ((0, 'A'), (4, 'A2'), (8, 'B'), (12, 'C')):
        s.section(b, n_)
    ha, ha2, hb, hc = (s.harmony(x, i * 4) for i, x in enumerate((A, A2, B, C)))
    full = ha + ha2 + hb + hc

    vb = s.track('vibes', 'vibraphone', level=0, pan=.14, rev=.16, dly=.08, role='lead', hard=2.4, depth=.22, rate=4.4, fx=[drive(1.6, .4)])
    mw = s.track('meow', 'meow', level=-1, pan=-.12, rev=.20, dly=.10, role='lead')
    clv = s.track('clav', 'clav', level=-4, pan=-.5, rev=.08, space='room', fx=[wah(lo=480, hi=2300)])
    chop = s.track('chop', 'guitar_clean', level=-8, pan=.6, rev=.08, space='room', fx=[eq((2500, 3, 1), hpf=300)])
    ep = s.track('epiano', 'epiano', level=-9, pan=.34, rev=.18, trem=.3, bark=1.1)
    bass = s.track('bass', 'upright_bass', level=-1, rev=.03, space='room', role='bass', fx=[drive(1.9, .55)])
    sld = s.track('slide', 'slidebass', level=.5, rev=.05, space='room', role='bass', fx=[drive(1.9, .55)])
    d = s.drums(level=-2, rev=.10, space='room', human=(4, .07))
    d.voice('k', 'kick', gain=-1, f0=57, decay=.11).voice('n', 'snap', gain=2, pan=-.18).voice('b', 'brush_hit', gain=0, pan=.1).voice('u', 'brush_swirl', gain=1, length=.5)
    d.voice('h', gain=0, pan=.32).voice('o', gain=0, pan=.32, decay=.10).voice('i', 'rim', gain=0, pan=.18).voice('s', 'snare', gain=-3, wires=1.2, decay=.09).voice('q', 'conga', gain=0, pan=-.4, f=270).voice('w', 'conga', gain=0, pan=-.3, f=195)
    fx_ = s.drums('fx', level=-9, rev=.12, role='fx')

    # A: steps, flick, prowl
    vb.seq(0, HOOK, .85)
    mw.seq(3, 'r/.25 G4/.25 ~D5/.5! ~B4/.5 r/2.5', .8)
    clv.seq(0, 'r/4 | r/4 | r/4 | r/2 D4+G4/.25!* r/.5 D4+G#4/.25* r/1', .8)
    # A2: clav doubles an octave down, everything climbs
    vb.seq(4, HOOK2, .9)
    clv.seq(4, HOOK2, .8, tr=-12)
    mw.seq(5, 'r/3 A4/.25 ~E5/.5!^ r/.25', .7)
    mw.seq(7, 'r/2.9 D5/.35 ~G5/.4! r/.35', .6)
    # B: the cat takes the microphone
    mw.seq(8, '''A4/.5 ~D5/.5 ~F5/1.25! ~E5/.25 ~C5/.5 r/1 | r/4 | G4/.5 ~C5/.5 ~Eb5/1.25! ~D5/.25 ~Bb4/.5 r/1 | A4/.5 ~C5/.5 ~D5/.5 ~Eb5/.5 ~E5/1.5! r/.5''', .85)
    vb.seq(8, '''r/3 E5/.25 F5/.25 G5/.25 A5/.25 | r/.5 B5/.25!* A5/.25* r/.25 F5/.25* r/.25 E5/.25* D5/.5! B4/.25* r/1.25 |
                 r/3 D5/.25 Eb5/.25 F5/.25 G5/.25 | A5/.25!* r/.25 G5/.25* Eb5/.25* r/1 r/.5 G5/.25!* r/.25 G#5/.25* E5/.25* r/.5''', .8)
    # C: the bass has the tune, the clav has its back; then the stretch
    sld.seq(12, LOW, .95)
    clv.seq(12, LOW, .85, tr=12)
    vb.seq(12, 'r/3 E5+G5/.25!* r/.75 | r/3 F#5+C6/.25!* r/.75', .75)
    mw.seq(12, 'r/3.3 D5/.2 ~E5/.4! r/.1 | r/4', .6)
    vb.seq(14, 'C5+E5+G5/.25!* r/3.75 | G5/.25!* r/.5 A5/.25!* r/.5 G5/.25 Eb5/.25* D5/.5! B4/.25 G#4/.25* r/.5 G4/.25 G#4/.25', .95)
    clv.seq(14, 'A3+C4+G4/.25!* r/3.75 | Eb4+A4/.25!* r/.5 Eb4+A4/.25!* r/.5 F4/.25 Eb4/.25* D4+G#4/.5! B3/.25 G#3/.25* r/1', .9)
    sld.seq(14, 'A2/.4! r/.35 A2/.45! ~A3/1.3 ~E4/1.3 r/.2', .85, glide=.42)
    mw.note(14, 1.1, 'A4', 1.3, .6, glide=.4).note(14, 2.4, 'E5', 1.3, .95, slur=True)
    fx_.hit(14, .55, 'purr', 1.0, length=1.9, gain=4).hit(3, .1, 'purr', .6, length=1.0, gain=-2, pan=-.2).hit(9, 2.9, 'purr', .7, length=.6, gain=0, pan=-.2)

    # chords
    prev = None
    for bar_, beat, c, dur in full:
        prev = chord(c, 'A3' if bar_ >= 8 else 'E4', prev, 4)
        if 4 <= bar_ < 7 or 8 <= bar_ < 12:
            for q, v in ((.5, .7), (1.75, .6), (2.5, .7), (3.25, .55)):
                if beat <= q < beat + dur:
                    chop.strum(bar_, q, chord(c, 'A4', None, 3), .14, v, spread=.004)
        if bar_ in (3, 7, 15) or bar_ in (13, 14):
            continue
        if bar_ < 8:
            ep.note(bar_, beat + .25, prev, .3, .55).note(bar_, beat + 2.75, prev, .7, .5)
        elif bar_ < 12:
            ep.note(bar_, beat, prev, dur * .8, .55)

    # bass: lazy, with a push into beat 3
    bass.seq(0, '''A2/.75! r/.25 A2/.25* r/.25 E2/.25 G2/.25 A2/.75 r/.25 C3/.25* r/.25 C#3/.5 | D3/.75! r/.25 D3/.25* r/.25 A2/.25 C3/.25 D3/.75 r/.25 A2/.25* r/.25 G#2/.5 |
                   A2/.75! r/.25 A2/.25* r/.25 E2/.25 G2/.25 A2/.75 r/.25 G2/.25* r/.25 A#2/.5 | B2/.75! r/.25 F#2/.5 F2/.5 E2/.75! r/.25 E2/.25* r/.25 G#2/.5''', .85)
    bass.seq(4, '''A2/.5! A3/.25* r/.25 G2/.25 A2/.25* r/.5 A2/.5 C3/.5 E3/.25* r/.25 Eb3/.5 | D3/.5! D4/.25* r/.25 C3/.25 D3/.25* r/.5 D3/.5 F#3/.5 A3/.25* r/.25 G#2/.5 |
                   A2/.5! B2/.5 C3/.5 C#3/.5 D3/.5 D#3/.5 E3/.5 F#3/.5 | F2/.25!* r/.5 F2/.25!* r/.5 A2/.25 B2/.25* E2/.5! G#2/.25 B2/.25* E2/.25!* r/.75''', .85)
    bass.seq(8, '''D3/1! r/.25 A2/.25 C3/.25 D3/.25* r/.5 A2/.5 D3/.5* C#3/.5 | G2/1! r/.25 D3/.25 F3/.25 G3/.25* r/.5 F3/.5 D3/.5* B2/.5 |
                   C3/1! r/.25 G2/.25 Bb2/.25 C3/.25* r/.5 G2/.5 C3/.5* B2/.5 | F2/1! r/.25 C3/.25 Eb3/.25 F3/.25* E2/1! G#2/.25* B2/.25* E3/.25* r/.25''', .85)
    bass.seq(15, 'F2/.25!* r/.5 F2/.25!* r/.5 A2/.25 B2/.25* E2/.5! G#2/.25 B2/.25* D3/.25* r/.25 G2/.25 G#2/.25', .9)

    # drums: soft paws
    d.pat(0, 3, k='x.....o...x.....', n='....x.......x...', b='....x..g....x.g.', h='x.o.x.oox.o.x.og', i='.......g.....o..')
    d.pat(3, 1, k='x.........x.....', n='....x.......x...', b='....x..g..x.xxXX', h='x.o.x.o.........')
    d.pat(4, 3, k='x..o..x...x..o..', n='....x.......x...', s='....x..g.g..x..g', h='xoxoxoxoxoxoxoxo', o='..............x.', q='...x..x....x..xx', w='..........x.....')
    d.pat(7, 1, k='X..X....X...x...', s='X..X..oxX.xX....', n='............x...', o='X..X............')
    d.pat(8, 3, k='x.......x.o.....', n='....x.......x...', u='o.......o.......', i='....x.......x..o', h='o.x.o.x.o.x.o.x.', q='......o.......xx', w='...o.......o....')
    d.pat(11, 1, k='x.......x.......', n='....x.......x...', i='....x.......x...', b='..........o.xxXX', h='o.x.o.x.o.x.o.x.')
    d.pat(12, 2, k='x.......x.o.....', n='....X.......X...', i='..o...o...o..o..', h='o...o...o...o...', w='..............oo')
    d.pat(14, 1, k='X...............', s='X...............', n='............x...')
    d.pat(15, 1, k='X..X....X...x...', s='X..X..oxX.xX..XX', n='............X...', o='X..X............', b='............x.xX')
    d.hit(0, 0, 'c', .5, pan=.4, gain=-2).hit(4, 0, 'c', .5, pan=-.4, gain=-2).hit(8, 0, 'c', .5, pan=.4, gain=-3)
    return s


def sting():
    """Flick, flick, flop: the cat has landed."""
    s = Song('cat', bpm=104, beats=4, seconds=1.45, key=KEY, lufs=-12.5)
    s.space(main='plate', room='room')
    v = s.track('vibes', 'vibraphone', level=0, rev=.2, hard=2.4, depth=.22, ring=True, fx=[drive(1.6, .4)])
    v.seq(0, 'G5/.25 F#5/.25 E5/.25 ', .85)
    v.strum(0, .75, ['A3', 'E4', 'C5', 'F#5', 'A5', 'B5'], 1.6, 1.0, spread=.012)
    c = s.track('clav', 'clav', level=-4, rev=.1, fx=[wah(lo=480, hi=2300)])
    c.seq(0, 'G4/.25* F#4/.25* E4/.25* A3+E4+G4/.5!', .9)
    m = s.track('meow', 'meow', level=-4, pan=-.1, rev=.2, fall=4)
    m.note(0, 1.2, 'A5', .7, .9)
    b = s.track('bass', 'upright_bass', level=-3, rev=0, fx=[drive(1.9, .55)])
    b.note(0, .5, 'E2', .2, .8).note(0, .75, 'A2', 1.5, 1)
    d = s.drums(level=-3, rev=.15, space='room')
    d.hit(0, 0, 'snap', .7).hit(0, .25, 'snap', .7).hit(0, .75, 'k', 1).hit(0, .75, 's', .7).hit(0, .75, 'c', .6)
    return s


def react():
    """The yawn: 'mrrraaaow'."""
    s = Song('cat', bpm=104, beats=4, seconds=.9, key=KEY, lufs=-14)
    s.space(main='room')
    m = s.track('meow', 'meow', level=0, rev=.10, roll=.09, fall=9, glide=.16, scoop=4, vib=10, a=.02, r=.05)
    m.seq(0, 'E4/.35 ~A4/.35! ~E5/.75!', .95, leg=1)
    d = s.drums(level=-9, rev=.1)
    d.hit(0, 0, 'purr', .9, length=.5)
    return s
