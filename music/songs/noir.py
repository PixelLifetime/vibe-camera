"""Case File: rain on the window, a muted horn with one good question, and a bass that tiptoes.
A  horn hook over a two-beat bass   A2  bass walks, tenor answers   B  tenor sings, vibes glow   C  tiptoe: the hook in socks, then a thunderclap turnaround
"""
from kit import *

KEY = 'C harmonic_minor'
A = 'Cm6 | Ab7 G7b9 | Cm6 | Dm7b5 G7b9'
A2 = 'Cm6 | Ab7 G7b9 | Cm6 | Bbm7 Eb7'
B = 'Abmaj9 | Db9 | Cm9 | F9'
C = 'Cm6 | Cm6 | Ab7 | G7b9'

HOOK = '''Eb5/1.5! ~D5/.5 B4/.5* C5/1 r/.5 | r/1 Ab4/.5 C5/.5 Eb5/.5! ~D5/.5 ~B4/1 |
          Eb5/1.5! ~D5/.5 Eb5/.5 G5/1! r/.5 | r/1 F5/.5! ~Eb5/.5 ~D5/.5 Ab4/.5 B4/.5* G4/.5*'''
HOOK2 = '''Eb5/1.5! ~D5/.5 B4/.5* C5/1 r/.5 | r/1 Ab4/.5 C5/.5 Eb5/.5! ~F5/.25 ~Eb5/.25 ~D5/1 |
           Eb5/.5! ~F#5/.25 ~G5/1.25! ~Eb5/.5 ~C5/.5 A4/.5* r/.5 | r/1 Db5/.5 F5/.5 ~G5/.5! ~F5/.5 ~Eb5/1'''
TENOR = '''G4/1.5! ~Bb4/.5 ~C5/.5 ~Eb5/1.5 | Eb5/.5 ~F5/.5 ~Eb5/.5 ~B4/1 ~Ab4/1 r/.5 |
           G4/1.5! ~Bb4/.5 ~D5/.5 ~G5/1.5! | F5/.5 ~Eb5/.5 ~C5/.5 ~A4/1 ~G4/1 r/.5'''


@phrase_inst
def tenor(ph, rng, a=.045, r=.11, vib=17, glide=.055, scoop=.9, breath=.10, cut=8.0):
    """Late-night tenor saxophone: reed buzz through warm formants, air around the note."""
    f, A_, l = curves(ph, rng, glide=glide, a=a, r=r, dip=.22, vib=vib, vib_rate=4.9, vib_delay=.24, scoop=scoop, scoop_t=.05, drift_c=5)
    n = len(f)
    x = osc('pulse22', f, cut=np.clip(f * (2.0 + cut * A_ ** 1.4), 200, 8000), res=.8, poles=2, phase=rng.uniform()) * A_ * (1 + .12 * l)
    nz = noise(n, rng, 900, 5200) * A_ * breath * (1 + 1.6 * np.exp(-tt(n) / .06))
    x = shape_sat(x * 1.1, 1.5, .15)
    return body(x + nz, ((330, 4, 2), (620, 6, 2), (1250, 7, 2), (2600, 6, 2)), hpf=150, lpf=5200)


@sound
def heel(vel, rng):
    """One careful step on wet pavement."""
    n = ns(.16)
    t = tt(n)
    x = modal([310, 520, 1240, 2150], [1, .7, .45, .2], [.05, .04, .03, .02], n)
    return (x + noise(n, rng, 1500, 7000) * (np.exp(-t / .004) * .7 + .10 * np.exp(-t / .03))) * vel


def loop():
    s = Song('noir', bpm=84, beats=4, bars=16, key=KEY, title='Case File', swing=.64, swing_unit=.5)
    s.space(main='plate', room='studio')
    s.delay(time=1.0, fb=.25, lpf=3000)
    s.master(thr=-17, ratio=1.8, drive=1.2, eq=((300, -1, .9), (1800, -2, .9), (5000, 1, .8)))
    for b, n_ in ((0, 'A'), (4, 'A2'), (8, 'B'), (12, 'C')):
        s.section(b, n_)
    ha, ha2, hb, hc = (s.harmony(x, i * 4) for i, x in enumerate((A, A2, B, C)))

    horn = s.track('horn', 'muted_trumpet', level=0, pan=-.08, rev=.30, dly=.10, role='lead', scoop=1.1, vib=24, fx=[eq((1800, -3, 1.1), (3400, -1, 1.5))])
    sax = s.track('tenor', 'tenor', level=-.5, pan=.18, rev=.26, dly=.06, role='lead')
    vib_ = s.track('vibes', 'vibraphone', level=-6, pan=.38, rev=.28, rate=4.8)
    pno = s.track('piano', 'piano', level=-8, pan=-.38, rev=.20, space='room')
    bass = s.track('bass', 'upright_bass', level=-1, rev=.05, space='room', role='bass', fx=[drive(1.9, .55)])
    pizz = s.track('pizz', 'pizzicato', level=-4, pan=.12, rev=.25)
    s.bed('rain', rain, level=-21)
    d = s.drums(level=-5, rev=.12, space='room', human=(5, .08))
    d.voice('k', 'kick', gain=-3, f0=58, decay=.10).voice('r', gain=0, pan=.30, bell=.32).voice('b', 'brush_hit', gain=0, pan=-.12).voice('u', 'brush_swirl', gain=0, length=.62)
    d.voice('n', 'snap', gain=0, pan=-.35).voice('e', 'heel', gain=2, pan=.3).voice('h', gain=0, pan=-.3).voice('i', 'rim', gain=-1, pan=-.12)
    fx_ = s.drums('fx', level=-12, rev=.35, role='fx')

    # horn asks, vibes shrug
    horn.seq(0, HOOK, .8)
    horn.seq(4, HOOK2, .9)
    vib_.seq(0, 'r/3.5 Eb5+A5/.5! | r/.5 Gb5+C6/.75! r/2.75 | r/3.5 D5+Ab5/.5! | r/.5 C5+F5/.75! r/2.75', .75)
    sax.seq(4, '''r/3 r/.5 G4/.5 | ~Gb4/1 r/3 | r/3 r/.5 Eb4/.5 | ~F4/1.5 r/2.5''', .75)
    vib_.seq(4, 'r/4 | r/3 F5+B5/.5 G5+D6/.5! | r/4 | r/3 Db5+G5/.5! r/.5', .7)

    # B: the tenor remembers something
    sax.seq(8, TENOR, .9)
    vib_.seq(8, '''C5/.5, Eb5/.5 G5/.5 Bb5/1.5! r/1 | r/2 F5/.5 Ab5/.5 B5/.5! Eb6/.5 | D5/.5, Eb5/.5 G5/.5 Bb5/1.5! r/1 | r/2 A5/.5 C6/.5 Eb6/.5! G6/.5''', .62)
    horn.seq(9, 'r/2.5 B4/.5 ~Db5/.5! r/.5', .55)
    horn.seq(11, 'r/2 r/.5 C5/.25 ~D5/.25 ~Eb5/.5! ~D5/.5', .7)

    # C: the hook on tiptoe, one step per beat
    tip = 'Eb3/1!* D3/1* B2/1* C3/1!* | r/4 | Gb3/1* Eb3/1* C3/1* Ab2/1!* | G2/.5! r/3.5'
    bass.seq(12, tip, .95)
    pizz.seq(12, tip, .9, tr=12)
    pizz.seq(12, tip, .6, tr=24)
    horn.seq(12, '''r/4 | r/1.5 C5/.5* Eb5/.5* ~Gb5/1!^ r/.5 | r/4 | r/1 D5/.5 ~F5/.5 ~Ab5/.75! ~G5/.25 ~F5/.5 ~D5/.5''', .85)
    sax.seq(13, 'r/3.5 G3/.5!', .6)
    vib_.seq(13, 'r/.5 Eb5+A5/.5!* r/3 | r/3.5 Gb5+C6/.5! | r/4', .7)

    # piano: shells, late and few
    prev = None
    for bar_, beat, c, dur in ha + ha2 + hb:
        prev = chord(c, 'F4', prev, 4)
        if bar_ < 4:
            pts = [(1.5, .55, .6)] if dur == 4 else [(1.0, .5, .5)]
        elif bar_ < 8:
            pts = [(.0, .3, .5), (1.5, .7, .65)] if dur == 4 else [(0, .3, .5), (1.5, .3, .6)]
        else:
            pts = [(1.0, .3, .45), (2.5, .9, .58)]
        for q, ln, v in pts:
            pno.note(bar_, beat + q, prev, ln, v)
    pno.strum(12, 0, ['C3', 'G3', 'A3', 'C4'], .9, .6, spread=.03)
    pno.strum(14, 0, ['Ab2', 'Gb3', 'C4', 'F4'], 1.2, .55, spread=.03)
    pno.note(15, 0, ['G2', 'F3', 'B3', 'D4', 'Ab4', 'D5'], 1.8, .95).note(15, 3, ['F3', 'B3', 'D4', 'Ab4'], .5, .55)

    # bass: in two, then walking
    bass.seq(0, '''C3/1.5! r/.5 G2/1 r/.5 A2/.5, | Ab2/1.5! r/.5 G2/1 r/.5 B2/.5, | C3/1.5! r/.5 G2/1 Eb3/.5 C#3/.5, | D3/1.5! r/.5 G2/1 G2/.5, B2/.5''', .85)
    bass.seq(4, '''C3/1! D3/1 Eb3/.66 C3/.34, G2/1 | Ab2/1! C3/1 G2/1! B2/1 | C3/1! Bb2/1 A2/.66 G2/.34, F#2/1 | Bb2/1! Db3/1 Eb3/1! G2/1 |
                   Ab2/1! C3/.66 Bb2/.34, Eb3/1! C3/1 | Db3/1! Ab2/1 F2/.66 Ab2/.34, B2/1! | C3/1! Eb3/1 G3/.66 F#3/.34, G3/1 | F3/1! C3/1 A2/.5 B2/.5 C3/.5 D3/.5''', .82)
    bass.seq(15, 'r/1 G2/.5 A2/.5 B2/1 D3/.5 B2/.5', .8)

    # drums
    d.pat(0, 4, k='x.......o.......', u='o.......o.......', b='....x.......x...', n='....x.......x...')
    d.pat(0, 4, r='x...o..gx...o..g', vel=.45)
    d.pat(4, 8, k='o...g...o...g...', r='x...X..ox...X..o', b='....x..g....x.g.', u='o...o...o...o...', h='....x.......x...')
    d.pat(7, 1, b='............x.xX')
    d.pat(11, 1, i='............x...', b='..........ooxxXX')
    d.pat(12, 1, e='x...x...x...X...', n='....x.......x...')
    d.pat(13, 1, n='....x.......x...', u='o...............')
    d.pat(14, 1, e='x...x...x...X...', n='....x.......x...')
    d.pat(15, 1, k='X...........o...', b='X...o..ox.o.xxXX', r='....o..ox...o..o')
    d.hit(0, 0, 'c', .5, pan=.4, gain=-3).hit(4, 0, 'c', .5, pan=.4, gain=-5).hit(8, 0, 'c', .4, pan=-.4, gain=-6).hit(15, 0, 'c', .8, pan=.3, gain=-2)
    fx_.hit(13, .9, 'creak', .9, length=.75, pan=.45, gain=1).hit(15, 0, 'crack', .8, gain=1).hit(15, 0, 'thunder', 1.0, gain=4).hit(8, 0, 'thunder', .4, length=1.8, gain=-3, pan=-.4)
    return s


def sting():
    """The name on the door: four quick notes and a chord that knows too much."""
    s = Song('noir', bpm=84, beats=4, seconds=1.75, key=KEY, lufs=-12.5)
    s.space(main='plate', room='studio')
    h = s.track('horn', 'muted_trumpet', level=0, rev=.3, scoop=.7, vib=30)
    h.seq(0, 'Eb5/.2! ~D5/.2 ~B4/.2 r/.15 C5/.25* r/.1 G5/1.15!', .95, leg=1)
    t = s.track('tenor', 'tenor', level=-3, pan=.2, rev=.25)
    t.note(0, 1.1, 'A4', 1.1, .85).note(0, .75, 'Eb4', .15, .7)
    p = s.track('piano', 'piano', level=-2, pan=-.1, rev=.2)
    p.note(0, .75, ['C3', 'G3', 'Eb4'], .2, .8).note(0, 1.1, ['C2', 'C3', 'G3', 'A3', 'Eb4', 'D5'], 1.4, 1.0)
    b = s.track('bass', 'upright_bass', level=-3, rev=0, fx=[drive(1.9, .55)])
    b.note(0, 0, 'G2', .5, .8).note(0, .75, 'C3', .2, .9).note(0, 1.1, 'C2', 1.3, 1)
    d = s.drums(level=-5, rev=.2)
    d.hit(0, 0, 'brush_hit', .8).hit(0, .4, 'brush_hit', .6).hit(0, 1.1, 'k', .9).hit(0, 1.1, 'c', .8).hit(0, .75, 'snap', .8)
    return s


def react():
    """Lightning, then a horn that says 'uh-oh'."""
    s = Song('noir', bpm=84, beats=4, seconds=1.75, key=KEY, lufs=-14)
    s.space(main='studio')
    d = s.drums(level=0, rev=.25)
    d.hit(0, 0, 'crack', 1.0, gain=5).hit(0, .05, 'thunder', .9, length=1.7, gain=0)
    h = s.track('horn', 'wah_horn', level=0, rev=.25)
    h.seq(0, 'r/.8 Eb5/.3! r/.12 ~B4/.95!', .95, leg=1)
    return s


@sound
def crack(vel, rng):
    """The bright rip of a close lightning strike."""
    n = ns(.5)
    t = tt(n)
    x = noise(n, rng, 1200, 9000) * (np.exp(-t / .012) + .55 * np.exp(-((t - .05) / .012) ** 2) + .4 * np.exp(-((t - .09) / .02) ** 2) + .12 * np.exp(-t / .12))
    return shape_sat(x + noise(n, rng, 200, 1400) * np.exp(-t / .06) * .7, 2.2) * vel


@phrase_inst
def wah_horn(ph, rng, a=.02, r=.09):
    """Muted trumpet with a hand over the bell: every note opens and closes ('wah')."""
    f, A_, l = curves(ph, rng, glide=.05, a=a, r=r, dip=.4, vib=34, vib_rate=5.6, vib_delay=.22, scoop=1.4, scoop_t=.05)
    n = len(f)
    x = osc('saw', f, cut=np.clip(f * (2.5 + 11 * A_), 100, 9000), res=.9, poles=4) * A_ * (1 + .1 * l)
    w = np.zeros(n)
    for t0, d, m, v in ph:
        i = ns(t0) if t0 > 0 else 0
        u = np.clip(tt(n - i) / max(d, .1), 0, 1)
        w[i:] = np.sin(np.pi * u ** .6) ** .8
    lo, hi = body(x, ((520, 10, 2.2), (1500, 4, 2)), hpf=250, lpf=2200), body(x, ((900, 5, 1.6), (1750, 12, 2.4), (3200, 9, 2.4)), hpf=350, lpf=6500)
    return lo * (1 - w)[:, None] if x.ndim == 2 else lo * .5 * (1 - w) + hi * w
