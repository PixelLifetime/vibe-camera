"""Potion Mishap: a bassoon on tiptoe, a recipe nobody read to the end, a frog with an opinion.
A  bassoon hook, celesta drips; everyone waits for the bang, it comes on the wrong beat   A2  celesta and pizzicato have the tune, the bass clarinet slinks
under it; the bang is late, the frog is not   B  it simmers in A major, clarinet in curls over a bubbling bassoon   C  all hands, too much powder
"""
from kit import *

KEY = 'F# harmonic_minor'
A = 'F#m | G#m7b5 C#7 | F#m | D7 C#7'
B = 'A | E7/G# | Bm6 | C#7'
C = 'F#m | G#m7b5 C#7 | F#m | D7 C#7'

HOOK = '''C#4/.5!* C#4/.5* r/.5 A3/.5! ~G#3/.5 F#3/.5* r/1 | D4/.5!* D4/.5* r/.5 B3/.5! ~G#3/.5 F3/.5* r/1 |
          A3/.5!* C#4/.5* F#4/1! ~E4/.5 C#4/.5* r/.5 C4/.5* | D4/.5! C4/.5* D4/.5* F#4/.5!* F4/1! r/1'''
HOOK2 = '''C#4/.5!* C#4/.5* r/.5 A3/.5! ~G#3/.5 F#3/.5* r/1 | D4/.5!* D4/.5* r/.5 B3/.5! ~G#3/.5 F3/.5* r/1 |
           A3/.5!* C#4/.5* F#4/1! ~A4/.5 F#4/.5* C#4/.5* C4/.5* | D4/.5! C4/.5* D4/.5* F#4/.5!* G#4/.5!* r/.5 B3/.5* C4/.5*'''
CURL = '''E5/1.5! ~F#5/.5 ~E5/.5 ~C#5/.5 ~A4/1 | D5/1.5! ~E5/.5 ~D5/.5 ~B4/.5 ~G#4/1 |
          F#5/1.5! ~G#5/.5 ~F#5/.5 ~D5/.5 ~B4/1 | C#5/.5 ~F5/.5 ~G#5/.5 ~B5/1! r/1.5'''


@phrase_inst
def bassoon(ph, rng, a=.018, r=.055, vib=13, glide=.03, scoop=.4, dip=.45):
    """Double reed with a long wooden nose: buzz through formants near 450 and 1150 Hz."""
    f, A_, l = curves(ph, rng, glide=glide, a=a, r=r, dip=dip, dipw=.016, vib=vib, vib_rate=5.2, vib_delay=.2, scoop=scoop, scoop_t=.02, drift_c=4, accent=.28)
    n = len(f)
    x = osc('pulse17', f, cut=np.clip(f * (5 + 15 * A_), 300, 7500), res=.8, poles=2, phase=rng.uniform()) * A_ * (1 + .1 * l)
    x = shape_sat(x * 1.1, 1.5, .15) + noise(n, rng, 900, 3800) * A_ * (.03 + .16 * np.exp(-tt(n) / .012))
    return body(x, ((455, 11, 2.2), (1160, 9, 2.0), (2150, 6, 2.2), (260, -3, 1.2)), hpf=90, lpf=4500)


@phrase_inst
def clarinet(ph, rng, a=.028, r=.07, vib=7, glide=.045, scoop=.25, dip=.3, dark=1.0):
    """Hollow wooden pipe, odd harmonics. dark<1 for the bass clarinet's velvet."""
    f, A_, l = curves(ph, rng, glide=glide, a=a, r=r, dip=dip, vib=vib, vib_rate=5.0, vib_delay=.25, scoop=scoop, scoop_t=.03, drift_c=4, accent=.12)
    n = len(f)
    x = osc((1, .05, .62, .07, .40, .12, .26, .12, .16, .10, .10, .06, .05), f, cut=np.clip(f * (2.5 + 9 * A_) * dark, 200, 9000), res=.75, poles=2) * A_ * (1 + .08 * l)
    x += noise(n, rng, 1200, 5000) * A_ * (.018 + .10 * np.exp(-tt(n) / .015))
    return body(x, ((420, 3, 1.5), (1500, 5, 1.5), (2900, 3, 2)), hpf=80, lpf=6000)


@sound
def kaboom(vel, rng, f=120, length=1.0, glassy=.5):
    """A potion goes off: thump, crackling puff, bits of green glass."""
    n = ns(length)
    t = tt(n)
    x = np.sin(TWO_PI * np.cumsum(f * (.6 + 3.4 * np.exp(-t / .045))) / SR) * np.exp(-t / .12)
    x += noise(n, rng, 350, 2200) * np.exp(-t / .10) * 1.5 + noise(n, rng, 1500, 8000) * np.exp(-t / .02) * 1.2
    x = body(shape_sat(x, 2.6, .15), ((520, 6, 1.2), (1300, 5, 1.2)), hpf=70)
    p = np.stack([noise(n, rng, 600, 3800), noise(n, rng, 600, 3800)], 1) * (np.clip(t / .03, 0, 1) * np.exp(-t / .24) * .5)[:, None]
    out = pan2(x, 0) + p
    for i in range(9):
        k = ns(.05 + .45 * (i / 9) ** 1.3 + rng.uniform(0, .02))
        m = ns(.12)
        if k + m < n:
            fr = rng.uniform(2100, 5200)
            out[k:k + m] += pan2(modal([fr, fr * 1.53, fr * 2.3], [1, .6, .3], [.10, .07, .04], m), rng.uniform(-.8, .8)) * glassy * rng.uniform(.15, .5)
    return out * vel * gate(n, length - .12, .12)[:, None]


@sound
def ribbit(vel, rng, f=128, length=.30):
    """Rib-BIT: two croaks, the second one looks up."""
    n = ns(length + .04)
    t = tt(n)
    out = np.zeros(n)
    for t0, ln, a, b, g in ((0, .11, 1.0, 1.12, .75), (.15, .15, 1.18, 1.75, 1.0)):
        m = ns(ln)
        u = tt(m) / ln
        p = f * (a + (b - a) * u ** 1.6)
        ph = np.cumsum(p) / SR
        y = osc('pulse12', p, cut=7000, poles=2) * (.35 + .65 * (np.sin(TWO_PI * ph * .5) > -.2)) * np.sin(np.pi * u ** .8) ** .6
        k = ns(t0 * length / .30)
        out[k:k + m] += y[:n - k] * g
    return body(out + noise(n, rng, 800, 3000) * np.abs(out) * .2, ((640, 14, 3.5), (1420, 14, 4), (2600, 8, 3)), hpf=250, lpf=5200) * vel


@sound
def blub(vel, rng, f=330, length=.10, up=1.3):
    """One fat bubble."""
    n = ns(length + .03)
    u = np.clip(tt(n) / length, 0, 1)
    p = np.cumsum(f * (1 + up * u ** 1.7)) / SR
    return (np.sin(TWO_PI * p) + .25 * np.sin(2 * TWO_PI * p)) * np.sin(np.pi * u) ** .7 * vel


def loop():
    s = Song('cauldron', bpm=108, beats=4, bars=16, key=KEY, title='Potion Mishap', swing=.64, swing_unit=.5)
    s.space(main='studio', room='room', cave='plate')
    s.delay(time=.5, fb=.3, lpf=4200)
    s.master(thr=-17, ratio=1.9, drive=1.2, eq=((300, -1.5, .9), (2600, 2, .8), (7000, 2, .7)))
    for b, n_ in ((0, 'A'), (4, 'A2'), (8, 'B'), (12, 'C')):
        s.section(b, n_)
    ha, ha2, hb, hc = (s.harmony(x, i * 4) for i, x in enumerate((A, A, B, C)))

    bsn = s.track('bassoon', 'bassoon', level=0, pan=-.10, rev=.14, role='lead', early=.006)
    clr = s.track('clarinet', 'clarinet', level=0, pan=.16, rev=.20, role='lead', early=.010)
    bcl = s.track('bassclar', 'clarinet', level=-4, pan=.22, rev=.14, dark=.8, early=.010, fx=[drive(1.6, .5)])
    cel = s.track('celesta', 'celesta', level=-3, pan=.32, rev=.26, space='cave', dly=.10)
    piz = s.track('pizzicato', 'pizzicato', level=-4, pan=-.30, rev=.16, fx=[widen(12, .5)])
    bass = s.track('bass', 'upright_bass', level=-2, rev=.05, space='room', role='bass', fx=[drive(1.9, .55)])
    d = s.drums(level=-3, rev=.10, space='room')
    d.voice('k', 'kick', gain=-1, f0=60, decay=.09).voice('b', 'brush_hit', gain=1, pan=.08).voice('n', 'snap', gain=1, pan=-.25)
    d.voice('w', 'woodblock', gain=2, pan=-.38, f=740).voice('v', 'woodblock', gain=2, pan=.38, f=1110).voice('h', gain=1, pan=.25).voice('u', 'brush_swirl', gain=0, length=.42)
    fx_ = s.drums('fx', level=-6, rev=.16, role='fx', human=(2, .04))
    bang = s.drums('bang', level=4, rev=.18, role='fx', human=(1, .02))
    fx_.voice('q', 'ribbit', gain=2, pan=.45).voice('l', 'blub', gain=-3)

    # A: tiptoe
    bsn.auto([(0, 1.5), (7.95, 1.5), (8, 0), (12, 0)])
    clr.auto([(0, -2.5), (11.95, -2.5), (12, 0)])
    bass.auto([(0, 1), (7.95, 1), (8, -.5), (11.95, -.5), (12, .5)])
    bsn.seq(0, HOOK, .85)
    cel.seq(0, 'r/3 C#6/.5* F#6/.5!* | r/3 B5/.5* F6/.5!* | r/4 | r/4', .8)
    piz.seq(0, '''r/1 A3+C#4/.5* r/1 A3+C#4/.5* r/1 | r/1 B3+D4/.5* r/1 G#3+B3/.5* r/1 | r/1 A3+C#4/.5* r/1 A3+C#4/.5* r/1 | F#3+C4/.5* r/.5 F#3+C4/.5* r/.5 G#3+C#4+F4/.5!* r/1.5''', .75)
    bass.seq(0, '''F#2/.5!* r/.5 C#3/.5* r/.5 F#2/.5* r/1.5 | G#2/.5!* r/.5 D3/.5* r/.5 C#3/.5* r/1.5 | F#2/.5!* r/.5 C#3/.5* r/.5 A2/.5* r/.5 C#3/.5* r/.5 | D3/.5!* r/.5 A2/.5* r/.5 C#3/.5!* r/1.5''', .9)
    # A2: the small instruments steal the tune
    cel.seq(4, HOOK, .85, tr=24)
    piz.seq(4, HOOK, .95, tr=12)
    bcl.seq(4, '''F#3/1.5! ~A3/.5 ~G#3/.5 ~F#3/.5 ~C#3/1 | ~D3/1.5! ~F#3/.5 ~F3/.5 ~G#3/.5 ~C#3/1 | A3/1! ~C#4/1 ~B3/1 ~A3/1 | F#3/1! ~A3/1 ~G#3/1! r/1''', .8)
    bsn.seq(4, 'r/3 F#3/.5!* C#3/.5* | r/3 F3/.5!* C#3/.5* | r/4 | r/4', .7)
    bass.seq(4, '''F#2/.5!* r/.5 F#2/.5* r/.5 C#3/.5* r/.5 C#2/.5* r/.5 | D2/.5!* r/.5 G#2/.5* r/.5 C#3/.5* r/.5 G#2/.5* r/.5 | F#2/.5!* r/.5 A2/.5* r/.5 C#3/.5* r/.5 C3/.5* r/.5 | D2/.5!* r/.5 A2/.5* r/.5 C#3/.5!* r/1.5''', .85)
    # B: simmering
    clr.seq(8, CURL, .82)
    bub = '''A3/.5!* E3/.5* C#4/.5* E3/.5* A3/.5!* E3/.5* C#4/.5* E3/.5* | G#3/.5!* E3/.5* B3/.5* E3/.5* G#3/.5!* E3/.5* D4/.5* B3/.5* |
             F#3/.5!* D3/.5* B3/.5* D3/.5* G#3/.5!* D3/.5* B3/.5* F#3/.5* | F3/.5!* G#3/.5* C#4/.5* F3/.5* r/2'''
    bsn.seq(8, bub, .62)
    cel.seq(8, 'r/3 E6/.5* C#6/.5* | r/3 D6/.5* B5/.5* | r/3 F#6/.5* D6/.5* | r/4', .7)
    piz.seq(8, 'r/1 C#4+E4/.5* r/1.5 C#4+E4/.5* r/.5 | r/1 B3+D4/.5* r/1.5 B3+D4/.5* r/.5 | r/1 B3+D4/.5* r/1.5 B3+D4/.5* r/.5 | C#4+F4/.5* r/.5 C#4+F4/.5* r/2.5', .7)
    bass.seq(8, 'A2/1! r/1 E2/1 A2/.5 A2/.5* | G#2/1! r/1 E2/1 G#2/.5 G#2/.5* | B2/1! r/1 F#2/1 B2/.5 C3/.5* | C#3/1! G#2/.5* C#2/.5!* r/2', .85)
    # C: everybody in the kitchen
    bsn.seq(12, HOOK2, .95)
    bsn.seq(12, HOOK2, .6, tr=-12)
    clr.seq(12, HOOK2, .85, tr=12)
    piz.seq(12, HOOK2, .8, tr=12)
    cel.seq(12, 'r/3 C#6/.5* F#6/.5!* | r/3 B5/.5* F6/.5!* | r/1 C#6/.5* F#6/.5* A6/.5!* F#6/.5* r/1 | r/4', .85)
    bass.seq(12, '''F#2/.5!* F#2/.5* C#3/.5* r/.5 F#2/.5!* A2/.5* C#3/.5* A2/.5* | G#2/.5!* G#2/.5* D3/.5* r/.5 C#3/.5!* B2/.5* G#2/.5* F2/.5* |
                    F#2/.5!* F#2/.5* C#3/.5* r/.5 A2/.5!* C#3/.5* F#2/.5* E2/.5* | D2/.5!* r/.5 A2/.5* r/.5 C#3/.5!* r/1.5''', .92)

    # kitchen noises; the bang on the wrong beat, then the frog, then far too much of it
    bang.hit(3, 3.5, 'kaboom', .9).hit(8, .5, 'kaboom', .8, f=150, length=.7, gain=-2).hit(15, 2.5, 'kaboom', 1.0, gain=1, length=1.2, glassy=.8)
    fx_.hit(7, 3.5, 'q', 1.0, gain=4)
    fx_.hit(11, 2, 'q', .8, pan=.45, gain=2).hit(11, 3, 'l', .8, f=300).hit(11, 3.33, 'l', .8, f=380).hit(11, 3.67, 'l', .9, f=470)
    fx_.hit(1, 3, 'q', .5, gain=-2).hit(5, 3, 'q', .5, gain=-2)
    for i, (b, q, f) in enumerate(((0, 2.5, 280), (2, 3, 330), (4, 3.5, 300), (6, 3, 350), (8, 1.5, 440), (8, 2.5, 330), (9, 1, 370), (9, 2.5, 494), (10, 1.5, 440), (10, 2.5, 587), (10, 3, 660), (12, 3.5, 330), (14, 3.5, 370))):
        fx_.hit(b, q, 'l', .7, f=f, pan=.7 * math.sin(i * 2.1))

    # wood, brushes, fingers (eight swung steps to a bar)
    d.pat(0, 3, k='x...x...', b='..x...x.', w='x.......', v='......xx', n='..x...x.')
    d.pat(3, 1, k='x...x...', b='..x.....', w='x.x.x...', n='..x.....')
    d.pat(4, 3, k='x...x...', b='..x...x.', w='x.xx....', v='....x.xx', n='..x...x.', h='x.ox.ox.')
    d.pat(7, 1, k='x...x...', b='..x.....', w='x.x.x...', n='..x.....')
    d.pat(8, 3, k='x...x..o', u='o...o...', n='..x...x.', b='..x...xo', h='xoxoxoxo')
    d.pat(11, 1, k='x.x.....', b='xxx.....', w='x.x.....', vel=.85)
    d.pat(12, 3, k='x..xx...', b='..X...X.', n='..x...x.', w='xx......', v='......xx', h='xoxoxoxo')
    d.pat(15, 1, k='x...X...', b='xoxxX...', w='x.xxx...', v='......xx')
    d.hit(0, 0, 'splash', .5, pan=.3).hit(12, 0, 'c', .5, pan=-.3).hit(8, 0, 'splash', .5, pan=-.3)
    return s


def sting():
    """A pinch of this, a pinch of that, bang, and the frog has seen it all."""
    s = Song('cauldron', bpm=108, beats=4, seconds=1.45, key=KEY, lufs=-12.5)
    s.space(main='studio')
    b = s.track('bassoon', 'bassoon', level=0, rev=.15)
    b.seq(0, 'F#3/.25* A3/.25* C4/.25* C#4/.25* F#4/1!', .95, leg=1)
    b.seq(0, 'r/1 F#3/1!', .85)
    c = s.track('celesta', 'celesta', level=-2, pan=.2, rev=.25)
    c.seq(0, 'F#5/.25 A5 C6 C#6 F#6+A6/1!', .85)
    p = s.track('pizz', 'pizzicato', level=-3, rev=.15)
    p.note(0, 1, ['F#2', 'C#3', 'F#3', 'A3', 'C#4', 'F#4'], .7, 1.0)
    d = s.drums(level=-1, rev=.12)
    for q, k in ((0, 'w'), (.25, 'w'), (.5, 'w'), (.75, 'w')):
        d.hit(0, q, k, .8, f=740 + 400 * q)
    d.hit(0, 1, 'kaboom', 1.0, gain=2, length=.8).hit(0, 1.85, 'ribbit', 1.0, gain=4, pan=.3)
    return s


def react():
    """Poof: a suck of air, a small boom, sparks."""
    s = Song('cauldron', bpm=108, beats=4, seconds=.9, key=KEY, lufs=-14)
    s.space(main='studio')
    d = s.drums(level=0, rev=.12, human=(0, .03))
    d.hit(0, .28, 'whoosh', .9, end=True, length=.18, f=1500, gain=-2).hit(0, .28, 'kaboom', 1.0, gain=5, f=150, length=.6)
    d.hit(0, .42, 'sparkle', .9, pitches=('F#6', 'A6', 'C#7', 'F#7'), gap=.05, gain=1).hit(0, .95, 'blub', .9, f=420, gain=0)
    return s
