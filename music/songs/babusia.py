"""Babusia's Scarves: a warm kitchen, a small swing band that has to keep its elbows in, knitting needles for a hi-hat and a kettle that knows where the tune ends.
E flat major, swing. The tune is short, caring and will not be argued with: each time it is over there is one more. All tunes are ours.
A  clarinet and needles   A2  musette joins, first "mm-mm, one more"   B  a hug: accordion sings, pizzicato pats   C  everybody, the end - kettle - one more - the end - kettle - mm-mm ...
"""
from kit import *

KEY = 'Eb major'
A = 'Eb | Gm7 | Fm7 Bb7 | Eb Bb7'
A2 = 'Eb | Gm7 C7 | Fm7 Bb7 | Eb Bb7'
B = 'Ab | Eb/G | F7 | Bb7'
C = 'Eb | Gm7 C7 | Fm7 Bb7 | Eb'
D = 'Fm7 Bb7 | Eb Bb7'

HOOK = '''Eb5/.5!* Eb5/.5* D5/.5 F5/.5 Eb5/.5!* C5/.5* r/1 | D5/.5!* D5/.5* C5/.5 Eb5/.5 D5/.5!* Bb4/.5* r/1 |
          C5/.5!* C5/.5* B4/.5 D5/.5 C5/.5! Ab4/.5 Bb4/.5 D5/.5 | Eb5/1! G4/.5 Bb4/.5 Eb5/.5!* r/1.5'''
UNDER = '''G4/.5!* G4/.5* F4/.5 Ab4/.5 G4/.5!* Eb4/.5* r/1 | Bb4/.5!* Bb4/.5* A4/.5 C5/.5 Bb4/.5!* G4/.5* r/1 |
           Ab4/.5!* Ab4/.5* G4/.5 B4/.5 Ab4/.5! F4/.5 F4/.5 Ab4/.5 | G4/1! Eb4/.5 G4/.5 G4/.5!* r/1.5'''
HUG = '''C5/1.5! ~Eb5/.5 ~Ab5/1 ~G5/.5 ~F5/.5 | G5/1.5! ~Eb5/.5 ~Bb4/1.6 r/.4 | A4/1.5! ~C5/.5 ~F5/1 ~Eb5/.5 ~C5/.5 | D5/1! ~F5/.5 ~Ab5/.5 G5/.5!* F5/.5* D5/.5* Bb4/.5*'''
HUG2 = '''Ab4/1.5! ~C5/.5 ~C5/1 ~Bb4/.5 ~Ab4/.5 | Bb4/1.5! ~Bb4/.5 ~G4/1.6 r/.4 | F4/1.5! ~A4/.5 ~A4/1 ~C5/.5 ~A4/.5 | Bb4/1! ~D5/.5 ~F5/.5 Eb5/.5!* D5/.5* Bb4/.5* Ab4/.5*'''


@phrase_inst
def clarinet(ph, rng, vib=14, breath=.045, a=.018, r=.055, dip=.4, glide=.03, scoop=.55, edge=.8):
    """Kitchen clarinet: hollow, warm, a little scoop into the long notes."""
    f, A_, l = curves(ph, rng, glide=glide, a=a, r=r, dip=dip, dipw=.016, vib=vib, vib_rate=5.3, vib_delay=.18, scoop=scoop, scoop_t=.032, accent=.18)
    n = len(f)
    x = osc((1, .06, .55, .10, .32, .12, .20, .08, .11, .06, .06, .03), f, cut=np.minimum(f * (2.2 + 7 * A_ * edge), 10000), res=.75, poles=2) * A_ * (1 + .08 * l)
    x = shape_sat(x, 1.25, .08) + noise(n, rng, 1500, 6000) * A_ * breath
    return body(x, ((520, 2, 1.5), (1500, 4, 1.5), (3000, 3, 2)), hpf=140, lpf=7000)


@inst
def kettle(f, dur, vel, rng, rise=.10, slip=5):
    """Steam finds the note: a hiss, a slide up, two tones a hair apart, and it droops when somebody lifts the pot."""
    n = ns(dur + .16)
    t = tt(n)
    up = slip * np.exp(-t / (rise * .45))
    dn = 7 * np.clip((t - dur + .02) / .16, 0, 1) ** 1.3
    p = f * 2 ** ((-up - dn + .10 * np.sin(TWO_PI * 11 * t) * np.clip(t / .15, 0, 1)) / 12)
    x = sine(p) + .55 * sine(p * 1.0065) + .22 * sine(2 * p) + .10 * sine(3 * p)
    x = x * np.clip(t / (rise * .8), 0, 1) ** 1.5 * (1 + .12 * drift(n, rng, 30))
    x += noise(n, rng, min(f * 1.2, 5000), min(f * 4, 12000)) * .30 * np.clip(t / .02, 0, 1)
    return x * gate(n, dur + .10, .05) * vel


@sound
def needle(vel, rng, f=3100):
    """Two steel needles: tick, and the tick of the other one."""
    n = ns(.06)
    x = modal([f, f * 1.51, f * 2.27, f * .43], [1, .7, .4, .25], [.030, .022, .014, .02], n) + noise(n, rng, 3000, 11000) * np.exp(-tt(n) / .0015) * .9
    k = ns(.011)
    x[k:] += .35 * x[:-k]
    return shape_sat(x * vel, 2.0)


@sound
def pat(vel, rng, f=185):
    """A mitten pats a cheek: soft, twice as kind as a clap."""
    n = ns(.14)
    x = noise(n, rng, 250, 1500) * np.exp(-tt(n) / .016) * 1.2 + np.sin(TWO_PI * f * tt(n)) * np.exp(-tt(n) / .025) * .8
    return x * np.clip(tt(n) / .003, 0, 1) * vel


@sound
def mm(vel, rng, f=262, length=.20, a_=.0, b_=-3.0, open_=.0):
    """'Mm!' with the mouth shut. a_ to b_ is the bend in semitones."""
    n = ns(length + .06)
    t = tt(n)
    u = np.clip(t / length, 0, 1)
    p = f * 2 ** ((a_ + (b_ - a_) * u ** 1.4 - 1.6 * np.exp(-t / .022) + .35 * np.sin(TWO_PI * 5.5 * t) * u) / 12) * (1 + .006 * drift(n, rng, 25))
    x = osc('glottal', p, cut=6000, poles=2) * np.sin(np.clip(t / .025, 0, 1) * np.pi / 2) * gate(n, length - .02, .07)
    return body(x, ((280, 11, 3), (560, 6, 3), (1100, 9, 4), (2250, 12, 5), (3100, 7, 5)), hpf=150, lpf=4800, tilt=1.0) * vel


def steam(n, rng):
    """The pot simmers: a soft hiss and small bubbles."""
    x = np.stack([noise(n, rng, 2500, 9000), noise(n, rng, 2500, 9000)], 1) * (.5 + .25 * drift(n, rng, 2))[:, None] * .5
    for i in rng.integers(0, n - 4000, int(7 * n / SR)):
        m = ns(rng.uniform(.03, .06))
        f = rng.uniform(300, 800) * (1 + .8 * np.linspace(0, 1, m) ** 1.6)
        x[i:i + m] += pan2(sine(f) * np.sin(np.linspace(0, np.pi, m)) * rng.uniform(.3, 1.4), rng.uniform(-.6, .6))
    return x


def loop():
    s = Song('babusia', bpm=118, beats=4, bars=18, key=KEY, title="Babusia's Scarves", swing=.64)
    s.space(main='studio', room='room')
    s.master(thr=-17, ratio=2.2, drive=1.4, eq=((430, -2.5, .8), (1300, 1, .9), (8000, .5, .7)))
    for b, n_ in ((0, 'A'), (4, 'A2'), (8, 'B'), (12, 'C'), (16, 'one more')):
        s.section(b, n_)
    full = []
    for i, x in zip((0, 4, 8, 12, 16), (A, A2, B, C, D)):
        full += s.harmony(x, i)

    cl = s.track('clarinet', 'clarinet', level=0, pan=-.14, rev=.18, role='lead')
    ac = s.track('accordion', 'accordion', level=-1, pan=.18, rev=.14, role='lead', musette=16, a=.022, swell=.25)
    ac2 = s.track('accordion2', 'accordion', level=-6, pan=.36, rev=.14, musette=16, a=.022)
    vl = s.track('fiddle', 'fiddle', level=-4, pan=-.42, rev=.18, vib=20, a=.03)
    pz = s.track('pizz', 'pizzicato', level=-6, pan=.40, rev=.14, fx=[drive(1.7, .7)])
    ch = s.track('chords', 'accordion', level=-11, pan=.40, rev=.08, space='room', musette=8, fx=[widen(15, .5)])
    ke = s.track('kettle', 'kettle', level=-3, pan=.10, rev=.16, human=(0, 0))
    bs = s.track('bass', 'upright_bass', level=-1, pan=0, rev=.05, space='room', role='bass', fx=[drive(1.8, .5)])
    d = s.drums(level=-3, rev=.10, space='room', fx=[drive(1.7, .7)])
    d.voice('n', 'needle', gain=0, pan=.22).voice('N', 'needle', gain=0, pan=-.22, f=2650).voice('s', 'brush_hit', gain=0, pan=.05).voice('w', 'brush_swirl', gain=0, length=.42).voice('k', 'kick', gain=-2, f0=56, click=.2, sat=1.8).voice('p', 'pat', gain=0, pan=-.15).voice('q', 'pat', gain=0, pan=.18, f=215).voice('x', 'snap', gain=-2, pan=.1)
    v = s.drums('voice', level=-2, rev=.12, role='fx', human=(0, .03))
    s.bed('pot', steam, level=-25)

    # the tune
    cl.seq(0, HOOK, .85)
    ac.seq(4, HOOK, .88)
    cl.seq(4, '''r/3 G5/.5! ~Bb5/.5* | r/3 F5/.5! ~E5/.5* | r/4 | r/4''', .7)
    ac2.seq(6, UNDER.split('|', 2)[2], .8)
    ac.seq(8, HUG, .85)
    ac2.seq(8, HUG2, .7)
    cl.seq(8, 'r/2.5 C6/.5! ~Bb5/.5 ~Ab5/.5 | r/2 G5/.5! ~Bb5/.5 ~G5/.5 ~Eb5/.5 | r/2.5 A5/.5! ~C6/.5 ~A5/.5 | r/4', .62)
    cl.seq(12, HOOK, .95)
    ac.seq(12, UNDER, .85, tr=0)
    vl.seq(12, 'r/2 r/1 G5/.5! ~Eb6/.5* | r/2 r/1 E5/.5! ~C6/.5* | r/4 | G5/1! ~Eb5/.5 ~G5/.5 Bb5/.5!* r/1.5', .8)
    # one more: the last two bars of it again, everybody, as if nobody had said goodbye
    cl.seq(16, HOOK.split('|', 2)[2], .95, tr=12)
    ac.seq(16, UNDER.split('|', 2)[2], .9)
    vl.seq(16, HOOK.split('|', 2)[2], .9)

    cl.auto([(0, 0), (11.9, 0), (12, 2), (15.9, 2), (16, 0), (18, 0)])
    vl.auto([(0, 0), (15.9, 0), (16, 3), (18, 3)])
    pz.auto([(0, 0), (11.9, 0), (12, -2.5), (18, -2.5)])
    ac.auto([(0, 0), (7.9, 0), (8, -1.6), (11.9, -1.6), (12, -5), (15.9, -5), (16, -3), (18, -3)])
    ac2.auto([(0, 0), (7.9, 0), (8, -1.5), (18, -1.5)])
    bs.auto([(0, 0), (7.9, 0), (8, -1.2), (11.9, -1.2), (12, -.8), (18, -.8)])

    # the kettle has been waiting for that last note
    for b, ln, ve in ((3, .55, .75), (7, .60, .85), (15, .90, 1.0), (17, .50, .9)):
        ke.note(b, 2, 'Eb6' if b != 7 else 'Bb6', ln, ve)
    ke.note(15, 2, 'Bb6', .85, .45)
    # mm-mm. One more.
    v.hit(3, 3, 'mm', .85, f=262, b_=-1, length=.15).hit(3, 3.5, 'mm', 1.0, f=311, a_=0, b_=2.5, length=.24)
    v.hit(7, 3, 'mm', .85, f=294, b_=-1, length=.15).hit(7, 3.5, 'mm', 1.0, f=349, a_=0, b_=-2.5, length=.24)
    v.hit(15, 3.0, 'mm', .95, f=262, b_=-1, length=.17).hit(15, 3.5, 'mm', 1.05, f=349, a_=0, b_=3, length=.26)
    v.hit(17, 3, 'mm', .9, f=277, b_=-1, length=.15).hit(17, 3.5, 'mm', 1.0, f=330, a_=0, b_=2.5, length=.24)

    # bass walks round the table
    walk = {0: 'Eb2 G2 Bb2 C3', 1: 'G2 Bb2 D3 C3', 2: 'F2 Ab2 Bb2 D2', 3: 'Eb2 Bb1 Eb2 r', 4: 'Eb2 G2 Bb2 Eb3', 5: 'G2 D2 C2 E2', 6: 'F2 C2 Bb1 D2', 7: 'Eb2 Bb1 Eb2 r',
            8: 'Ab2 C3 Eb3 C3', 9: 'G2 Bb2 Eb2 Eb2', 10: 'F2 A2 C3 A2', 11: 'Bb2 Ab2 F2 D2', 12: 'Eb2 G2 Bb2 Eb3', 13: 'G2 D3 C3 E2', 14: 'F2 F3 Bb2 D2', 15: 'Eb2 Bb1 Eb2 r', 16: 'F2 F3 Bb2 D2', 17: 'Eb2 Bb1 Eb2 r'}
    for b, w in walk.items():
        for q, p in enumerate(w.split()):
            if p != 'r':
                bs.note(b, q, p, .80 if (b, q) not in ((3, 2), (7, 2), (15, 2), (17, 2)) else .45, .95 if q % 2 == 0 else .82)
        if b in (1, 5, 9, 13):
            bs.note(b, 3.5, note(w.split()[3]) + (1 if b != 9 else 2), .3, .55)

    # chords between the beats
    prev = None
    for bar_, beat, c, dur in full:
        prev = chord(c, 'D4', prev, 3)
        for q in range(int(dur)):
            b = beat + q
            if bar_ in (3, 7, 15, 17) and b >= 2:
                if b == 2:
                    pz.note(bar_, 2, ['Eb4', 'G4', 'Bb4'], .4, .9)
                continue
            if 8 <= bar_ < 12:
                pz.note(bar_, b, prev[q % 3] + 12 if b % 2 else prev, .35, .75 if b % 2 == 0 else .6)
                pz.note(bar_, b + .5, prev[(q + 1) % 3] + 12, .25, .5)
            else:
                if b % 2 == 1:
                    ch.note(bar_, b, prev, .28, .85)
                if bar_ >= 4:
                    pz.note(bar_, b + .5, prev, .22, .62 if b % 2 == 0 else .5)
                elif b in (0, 2):
                    pz.note(bar_, b + .5, prev, .22, .5)

    # needles, brushes, mittens: eight steps are a bar, the kit swings them
    d.pat(0, 3, n='x...x...', N='..xo..xo', s='..x...x.', k='x...o...', w='x...x...')
    d.pat(3, 1, n='x...X...', N='..xo..oo', s='..x.x...', k='x...x...')
    d.pat(4, 3, n='x..ox..o', N='..xo..xo', s='..x...x.', k='x..ox...', w='x...x...', p='..x...x.')
    d.pat(7, 1, n='x..oX...', N='..xo..oo', s='..x.X...', k='x...X...', p='..x.....')
    d.pat(8, 3, n='o...o...', N='..o...o.', w='x...x...', k='x.......', p='....x...', q='.....x..')
    d.pat(11, 1, n='o...o...', N='..o...o.', w='x.......', k='x.......', s='....xoxx')
    d.pat(12, 3, n='x.oxx.ox', N='..xo..xo', s='..X...X.', k='x..xx..o', x='..x...x.', p='..x...x.')
    d.pat(15, 1, n='x.ox....', N='..xo....', s='..x.X...', k='x...X...', x='..x.X...')
    d.pat(16, 1, n='x.oxx.ox', N='..xo..xo', s='..X...XX', k='x..xx..o', x='..x...x.', p='..x...x.')
    d.pat(17, 1, n='x.oxX...', N='..xo..oo', s='..x.X...', k='x...X...', x='..x.X...')
    d.hit(12, 0, 'splash', .6, pan=.3).hit(16, 0, 'splash', .7, pan=-.3).hit(4, 0, 'splash', .4, pan=.3)
    return s


def sting():
    """Tuck, tuck, knot. Toot."""
    s = Song('babusia', bpm=118, beats=4, seconds=1.45, key=KEY, lufs=-12.5, swing=.64)
    s.space(main='studio')
    c = s.track('clarinet', 'clarinet', level=0, pan=-.12, rev=.2)
    c.seq(0, 'Bb4/.5!* D5/.5* Eb5/.5!* r/.5 Bb5/.7!', 1.0)
    a = s.track('accordion', 'accordion', level=-2, pan=.18, rev=.15, musette=16)
    a.seq(0, 'F4+Ab4/.5!* Ab4+Bb4/.5* G4+Bb4/.5!* r/.5 G4+Bb4+Eb5/.7!', .95)
    b = s.track('bass', 'upright_bass', level=-2, rev=0, fx=[drive(1.8, .5)])
    b.seq(0, 'Bb2/.5 Bb1/.5 Eb2/.8! r/.2 Eb2/.7!', 1.0)
    k = s.track('kettle', 'kettle', level=-2, pan=.1, rev=.2, human=(0, 0))
    k.note(0, 2, 'Eb6', .35, 1.0)
    d = s.drums(level=-3, rev=.12)
    for q, v in ((0, .7), (.5, .7), (1, .9), (2, 1.0)):
        d.hit(0, q, 'brush_hit', v).hit(0, q, 'pat', v, gain=2)
    d.hit(0, 0, 'needle', .7, gain=1).hit(0, .5, 'needle', .7, f=2650, gain=1).hit(0, 1, 'needle', .8, gain=1).hit(0, 1.5, 'needle', .6, f=2650, gain=1).hit(0, 2, 'splash', .4)
    return s


def react():
    """'Mm-mm!' Toot."""
    s = Song('babusia', bpm=118, beats=4, seconds=.9, key=KEY, lufs=-14)
    s.space(main='room')
    d = s.drums(level=0, rev=.10, human=(0, .02))
    d.hit(0, 0, 'mm', .9, f=262, b_=-1, length=.15, gain=2).hit(0, .42, 'mm', 1.05, f=330, a_=0, b_=3.0, length=.26, gain=3).hit(0, .42, 'pat', .8, gain=-2)
    k = s.track('kettle', 'kettle', level=-3, rev=.16, human=(0, 0))
    k.note(0, 1.02, 'Eb6', .42, 1.0, rise=.05)
    return s
