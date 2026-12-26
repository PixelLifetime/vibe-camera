"""Powdered Wig: a harpsichord with excellent manners meets a bass that has none.
A  harpsichord hook over trap, strings curtsey   A2  strings join, rolls and slides   B  strings sing, harpsichord ripples   C  two hands and two birds, then the ship fires
"""
from kit import *

KEY = 'G harmonic_minor'
A = 'Gm | Cm | D7/F# | Eb D7'
A2 = 'Gm | Cm | D7/F# | Eb Gm'
B = 'Eb | Bb/D | Cm | D7'
C = 'Gm | Gm | Ebmaj7 | D7'

HOOK = '''G5/.25! A5/.25 Bb5/.5* A5/.25 G5/.25 F#5/.5* G5/.5! D5/.5* r/1 | Eb5/.25! F5/.25 G5/.5* F5/.25 Eb5/.25 D5/.5* Eb5/.5! C5/.5* r/1 |
          A5/.25! Bb5/.25 C6/.5* Bb5/.25 A5/.25 G5/.5* F#5/.5! D5/.5* r/1 | Bb5/.25! A5/.25 G5/.25 F5/.25 Eb5/.25 D5/.25 C5/.25 Bb4/.25 A4/.5!* D5/.5* F#5/1!%'''
HOOK2 = HOOK[:HOOK.rindex('A4/.5!*')] + 'A4/.25 Bb4/.25 (G4)F#4/.5!* G4/1!_'
AIR = '''G5/1.5! ~Bb5/.5 ~Eb5/1 ~F5/1 | ~D5/1.5! ~F5/.5 ~Bb4/1.5 r/.5 | Eb5/1.5! ~G5/.5 ~C5/1 ~D5/1 | ~F#5/1.5! ~A5/.5 ~D6/2!'''


@phrase_inst
def bass808(ph, rng, a=.003, r=.06, glide=.09, t60=1.9, grit=2.6):
    """Tuned 808 with slides (~) and enough dirt for a phone speaker."""
    f, A_, _ = curves(ph, rng, glide=glide, a=a, r=r, dip=0, vib=0, drift_c=0, sag=0)
    n = len(f)
    t = tt(n)
    e = np.zeros(n)
    kick_ = np.zeros(n)
    for i, (t0, d, m, v) in enumerate(ph):
        k = ns(t0) if t0 > 0 else 0
        if i == 0:
            e[k:] = np.exp(-6.908 * tt(n - k) / t60)
            kick_[k:] = 2.2 * np.exp(-tt(n - k) / .012)
        else:
            e[k:] = np.maximum(e[k:], .75 * np.exp(-6.908 * tt(n - k) / t60))
    p = np.cumsum(f * (1 + kick_)) / SR
    x = np.sin(TWO_PI * p) * e * A_
    y = shape_sat(x, grit, .25) + .16 * shape_sat(x * 2.2, 4.0, .5) * np.exp(-t / .5)
    z = shape_sat(x * 3, 6.0, .9)
    y += .55 * body(z, ((520, 8, 1.2), (1100, 9, 1.2)), hpf=300, lpf=2600) * (.45 + .55 * np.exp(-t / .22))
    m = ns(.006)
    y[:m] += noise(m, rng, 1000, 5000) * np.linspace(1, 0, m) * .25
    return body(y, ((180, 3, 1.2), (700, 5, 1)), hpf=35, lpf=3200)


@sound
def pop_gun(vel, rng):
    """A very small cannon on a very tall wig: cork, puff, a trace of thunder."""
    n = ns(.7)
    t = tt(n)
    f = 210 + 520 * np.exp(-t / .018)
    x = np.sin(TWO_PI * np.cumsum(f) / SR) * np.exp(-t / .055) + noise(n, rng, 900, 6000) * np.exp(-t / .006) * .8
    x += noise(n, rng, 500, 3200) * np.exp(-t / .13) * 1.2 * np.clip(t / .004, 0, 1)
    x += _boom(n)
    return shape_sat(x * vel, 2.0, .1) * gate(n, .6, .1)


def _boom(n):
    t = tt(n)
    return np.sin(TWO_PI * np.cumsum(62 * (1 + 1.5 * np.exp(-t / .03))) / SR) * np.exp(-t / .16) * .9


@sound
def bird(vel, rng, f=2600, notes=((0, 1.0, 1.25, .07), (.10, 1.3, 1.0, .06), (.18, 1.15, 1.5, .10))):
    """Little chirps: (start, from, to, length), pitch ratios of f."""
    n = ns(max(q[0] + q[3] for q in notes) + .05)
    out = np.zeros(n)
    for t0, a, b, ln in notes:
        m = ns(ln)
        u = tt(m) / ln
        ff = f * (a + (b - a) * u ** .7) * (1 + .03 * np.sin(TWO_PI * 38 * tt(m)))
        k = ns(t0)
        out[k:k + m] += (np.sin(TWO_PI * np.cumsum(ff) / SR) + .15 * np.sin(2 * TWO_PI * np.cumsum(ff) / SR)) * np.sin(np.pi * u ** .7) ** .8
    return out * vel


def loop():
    s = Song('wig', bpm=86, beats=4, bars=16, key=KEY, title='Powdered Wig')
    s.space(main='studio', room='room', far='hall')
    s.delay(time=.75, fb=.25)
    s.master(thr=-17, ratio=2.0, drive=1.25, eq=((320, -.5, .9), (900, 1.5, .8), (7000, -2, .7)), lpf=13000)
    for b, n_ in ((0, 'A'), (4, 'A2'), (8, 'B'), (12, 'C')):
        s.section(b, n_)
    ha, ha2, hb, hc = (s.harmony(x, i * 4) for i, x in enumerate((A, A2, B, C)))

    hp_ = s.track('harpsi', 'harpsichord', level=0, pan=-.10, rev=.16, role='lead', stop4=.5, fx=[eq((520, 2, 1), (4200, -4, .8), lpf=7000), widen(9, .45)])
    lh = s.track('lefthand', 'harpsichord', level=-6, pan=.15, rev=.12, stop4=.2, fx=[eq((4200, -4, .8), lpf=6500)])
    st = s.track('strings', 'strings', level=-1, rev=.20, space='far', role='lead', a=.035, r=.12, voices=7, cut=5000, vib=13)
    sp = s.track('spiccato', 'strings', level=-6, pan=.15, rev=.14, short=True, voices=5, cut=5500)
    vc = s.track('cello', 'cello', level=-7, pan=-.3, rev=.18)
    bass = s.track('bass', 'bass808', level=-.5, rev=0, role='bass')
    d = s.drums(level=-1, rev=.07, space='room', human=(1.5, .05))
    d.voice('k', 'kick_808', gain=-1, decay=.10).voice('s', 'snare_trap', gain=-1.6).voice('x', 'clap', gain=-2).voice('h', gain=-1.5, pan=.18, decay=.032, bright=.8).voice('o', gain=0, pan=.18, decay=.13)
    d.voice('n', 'snap', gain=0, pan=-.3).voice('w', 'woodblock', gain=0, pan=.4, f=1175).voice('t', 'triangle', gain=0, pan=-.45)
    fx_ = s.drums('fx', level=-9, rev=.2, role='fx')

    # the hook, and the curtsey (two spiccato chords and a tick)
    hp_.seq(0, HOOK, .85)
    hp_.seq(0, HOOK, .5, tr=-12)
    hp_.seq(4, HOOK2, .9)
    hp_.seq(4, HOOK2, .45, tr=-12)
    for b in (0, 4):
        sp.seq(b, 'r/3 D4+G4+Bb4/.5!* D4+G4+Bb4/.5* | r/3 Eb4+G4+C5/.5!* Eb4+G4+C5/.5* | r/3 D4+F#4+C5/.5!* D4+F#4+C5/.5* | r/4', .9)
    # A2: strings weave a slower line around it
    st.seq(4, 'D5/1.5! ~Eb5/.5 ~D5/1 r/1 | G4/1.5! ~Bb4/.5 ~C5/1 r/1 | F#4/1.5! ~G4/.5 ~A4/1 r/1 | G4/1 ~Bb4/1 ~A4/.5 ~C5/.5 ~Bb4/1', .54)
    # B: the air
    st.seq(8, AIR, .9)
    st.seq(8, AIR, .55, tr=-12)
    prev = None
    for bar_, beat, c, dur in hb:
        v = chord(c, 'D5', prev, 3)
        prev = v
        w = [v[0] - 12] + [v[1] - 12, v[2] - 12] + v
        for i, j in enumerate((0, 2, 3, 4, 5, 4, 3, 2, 1, 2, 3, 4, 5, 4, 3, 2)):
            if bar_ == 11 and i >= 8:
                break
            lh.note(bar_, i * .25, w[j], .3, .72 if i % 8 == 0 else .48 + .08 * (i % 4 == 0))
    hp_.seq(9, 'r/2.5 F5/.25 G5/.25 (Bb5)A5/.5!* Bb5/.5* | r/4 | r/2 F#5/.125 G5 A5 Bb5 C6 Bb5 A5 G5 F#5/.5!* D5/.5*', .75)
    # C: two hands in polite disagreement; the birds take sides
    hp_.seq(12, '''G5/.5!* D5/.5* G5/.25 A5/.25 Bb5/.5* A5/.5!* D5/.5* r/1 | Bb5/.5!* G5/.5* Bb5/.25 C6/.25 D6/.5* C6/.5!* F#5/.5* r/1 |
                   G5/.25! D5 Eb5 Bb4 G5 D5 Eb5 Bb4 Bb5! G5 Eb5 D5 Bb5 G5 Eb5 D5 | C6/.25! A5 F#5 D5 A5 F#5 D5 C5 D5/.125 Eb5 F#5 G5 A5 Bb5 C6 D6 F#6/.5!* r/.5''', .85)
    lh.seq(12, '''r/2 G4/.5!* D4/.5* G4/.25 A4/.25 Bb4/.5* | G4/.5!* D4/.5* r/1 Bb3/.5* D4/.5* G4/.25 A4/.25 Bb4/.5* | Eb3+Eb4/.5!* r/1.5 Eb3+Eb4/.5!* r/1.5 | D3+D4/.5!* r/1.5 D3+D4/.5!* r/1.5''', .85)
    sp.seq(14, '''G4+Bb4/.5!* r/.5 G4+Bb4/.5* r/.5 G4+Bb4/.5!* r/.25 G4+Bb4/.25* G4+Bb4/.25* G4+Bb4/.25* G4+Bb4/.5* | F#4+A4/.5!* r/.25 F#4+A4/.25* F#4+A4/.5* F#4+A4/.25* F#4+A4/.25* A4+C5/.25* A4+C5/.25* C5+D5/.25* C5+D5/.25* D5+F#5/.5!* r/.5''', .85)

    for bar_, beat, c, dur in ha2 + hb:
        vc.note(bar_, beat, bassnote(c, 'C3') + 0, dur * .96, .6)

    # 808: slides into the answers
    bass.seq(0, '''G2/1.25! r/.25 G2/.5 r/.5 G2/.5 ~D3/.5! ~G2/.5 | C2/1.25! r/.25 C2/.5 r/.5 C2/.5 ~C3/.5! ~G2/.5 | F#2/1.25! r/.25 F#2/.5 r/.5 F#2/.5 ~C3/.5! ~A2/.5 | Eb2/1! r/.5 Eb2/.5 D2/.75! D2/.75 ~D3/.5''', .9)
    bass.seq(4, '''G2/1.25! r/.25 G2/.5 r/.5 G2/.5 ~G3/.5! ~D3/.5 | C2/1.25! r/.25 C2/.5 r/.5 C2/.5 ~C3/.5! ~G2/.5 | F#2/1.25! r/.25 F#2/.5 r/.5 F#2/.5 ~D3/.5! ~A2/.5 | Eb2/1! r/.5 Eb2/.5 G2/1.25! ~F2/.25 ~D2/.5''', .92)
    bass.seq(8, '''Eb2/1.75! Eb2/.75 r/.5 Eb2/.5 ~Bb2/.5 | D2/1.75! D2/.75 r/.5 F2/.5 ~D2/.5 | C2/1.75! C2/.75 r/.5 C2/.5 ~C3/.5 | D2/1.75! D2/.75 r/.5 D3/.5! ~D2/.5''', .92)
    bass.seq(12, 'G2/.5! r/3.5 | G2/.5! r/2.5 D2/.5 F#2/.5 | Eb2/1.75! Eb2/.75 r/.5 Eb2/.5 ~Eb3/.5 | D2/1.5! r/.5 D2/.5! D2/.5 r/1', .9)

    # drums, thirty-seconds on the hat
    d.pat(0, 4, k='x.....x...x.....', s='....x.......x...', x='....x.......x...')
    d.pat(0, 4, h='x.o.x.o.x.o.x.o.x.o.x.o.xoxoxoxo|x.o.x.o.x.o.x.o.x.o.x.o.x...xxxx')
    d.pat(4, 4, k='x..x..x...x..x..', s='....x.......x..g', x='....x.......x...')
    d.pat(4, 4, h='xoxoxoxoxoxoxoxoxoxoxoxoxxxxxxxx|xoxoxoxoxxxxxoxoxoxoxoxoxoxoxoxo')
    d.pat(4, 4, o='......x.........|..............x.')
    d.pat(8, 4, k='x......x..x.....', s='....x.......x...', x='....x.......x...', n='..x.......x.....', t='x...............')
    d.pat(8, 4, h='x...o...x...o...x...o...x...o...|x...o...x...o...x...o...xoxoxxxx')
    d.pat(11, 1, s='............x.xX')
    d.pat(12, 2, n='....x.......x...', w='..o...o...o...o.')
    d.pat(14, 1, k='x...x...x...x...', s='x...x...x...x...', vel=.7)
    d.pat(15, 1, k='x...x...x.x.....', s='x.x.x.x.xxxxX...', vel=.75)
    for b, n_ in ((3, 12), (7, 12)):       # triplet roll on the last beat
        for i in range(6):
            d.hit(b, 3 + i / 6, 'h', .5 + .08 * i)
    d.hit(0, 0, 'c', .6, pan=.3, gain=-2).hit(4, 0, 'c', .6, pan=-.3, gain=-3).hit(8, 0, 'c', .7, pan=.3, gain=-2)
    fx_.hit(15, 3, 'pop_gun', 1.0, gain=3).hit(12, 3, 'bird', .9, pan=-.5).hit(13, 3, 'bird', .9, pan=.5, f=3000).hit(13, 3.5, 'bird', .7, pan=-.5, f=2500)
    fx_.hit(7, 3.25, 'bird', .5, pan=.6, f=3000, gain=-3).hit(0, 0, 'reverse_cymbal', .7, end=True, length=.7).hit(8, 0, 'reverse_cymbal', .8, end=True)
    return s


def sting():
    """The curtain, the curtsey, the bass."""
    s = Song('wig', bpm=86, beats=4, seconds=1.75, key=KEY, lufs=-12.5)
    s.space(main='studio')
    h = s.track('harpsi', 'harpsichord', level=0, rev=.2, stop4=.6, fx=[widen(9, .45)])
    for i, p in enumerate(('D4', 'G4', 'A4', 'Bb4', 'C5', 'D5', 'Eb5', 'F#5', 'G5', 'A5', 'Bb5', 'C6')):
        h.note(0, i * .082, p, .2, .6 + .03 * i)
    h.strum(0, 1, ['G3', 'D4', 'G4', 'Bb4', 'D5', 'G5', 'D6'], 1.6, 1.0, spread=.012)
    v = s.track('strings', 'strings', level=-2, rev=.2, a=.02, r=.15)
    v.note(0, 1, ['G4', 'Bb4', 'D5', 'G5'], .25, 1.0).note(0, 1.5, ['F#4', 'A4', 'D5'], .2, .85).note(0, 1.75, ['G4', 'Bb4', 'D5', 'G5'], .7, 1.0)
    b = s.track('bass', 'bass808', level=-1, rev=0)
    b.note(0, 1, 'G2', 1.4, 1.0)
    d = s.drums(level=-3, rev=.15)
    d.hit(0, 1, 'snare_trap', .9).hit(0, 1, 'clap', .8).hit(0, 1, 'c', .7).hit(0, 1.75, 'triangle', .7).hit(0, 1, 'kick_808', .9, decay=.1)
    return s


def react():
    """The ship on the wig fires; the harpsichord ducks; the bird has an opinion."""
    s = Song('wig', bpm=86, beats=4, seconds=1.5, key=KEY, lufs=-14)
    s.space(main='studio')
    d = s.drums(level=0, rev=.2, human=(0, .03))
    d.hit(0, 0, 'pop_gun', 1.0, gain=3).hit(0, 1.32, 'bird', 1.0, pan=.3, gain=4, f=2700)
    h = s.track('harpsi', 'harpsichord', level=0, rev=.2, stop4=.6)
    for i, p in enumerate(('D6', 'C6', 'Bb5', 'A5', 'G5', 'F#5', 'Eb5', 'D5', 'C5', 'Bb4', 'A4', 'G4')):
        h.note(0, .22 + i * .072, p, .12, .95 - .02 * i)
    h.note(0, 1.18, ['D4', 'G4'], .25, 1.0)
    return s
