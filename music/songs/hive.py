"""Queen Bee A-Go-Go: the hairdo is a hive, the hive has a house band. 1965, more or less.
A  'ba-ba' girls and combo organ ask, a fuzz-guitar bee answers and flies from left to right   A2  same with claps, the bee flies back higher
B  organ sings over C sharp minor, twang guitar underneath, one sad chord for the drones   C  the swarm riff, a sudden stop, one very small bee crosses the room, off again
"""
from kit import *

KEY = 'E major'
A = 'E | G | A | C B7'
A2 = 'E | G | A | C B7'
B = 'C#m7 | F#7 | C#m7 | F#7 | A6 | Am6 | E6 G#7 | F#7 B7'
C = 'E7 | E7 | E7 | C B7'

HOOK = '''G#5/.5* G#5/.5* r/.5 B5/.5* r/.5 G#5/.5* E5/1! | r/4 | A5/.5* A5/.5* r/.5 C#6/.5* r/.5 A5/.5* E5/1! | G5/.5* E5/.5* C5/.5* G5/.5!* F#5/.5* D#5/.5* B4/1!'''
HOOK2 = '''G#5/.5* G#5/.5* r/.5 B5/.5* r/.5 G#5/.5* E5/1! | r/4 | A5/.5* A5/.5* r/.5 C#6/.5* r/.5 A5/.5* E5/1! | G5/.5* G5/.5* r/.5 C6/.5!* B5/.5* A5/.5* F#5/1!'''
UNDER = '''E5/.5* E5/.5* r/.5 G#5/.5* r/.5 E5/.5* B4/1! | r/4 | E5/.5* E5/.5* r/.5 A5/.5* r/.5 E5/.5* C#5/1! | E5/.5* E5/.5* r/.5 G5/.5!* F#5/.5* F#5/.5* D#5/1!'''
BEE = 'B4/1.5! ~C5/.25 ~B4/.25 ~A4/.5 ~G4/.5 D5/.5!* r/.5'
BEE2 = 'D5/1.5! ~Eb5/.25 ~D5/.25 ~B4/.5 ~G4/.5 G5/.5!* r/.5'
SONG = '''E5/1.5! D#5/.5 C#5/1 G#4/.5* r/.5 | A#4/.5 C#5/.5 E5/1.5! D#5/.5 C#5/1 | E5/1.5! F#5/.5 G#5/1 B5/.5* r/.5 | A#5/1.5! G#5/.5 F#5/1 C#5/1 |
          E5/1.5! C#6/1.5 B5/.5 A5/.5 | E5/1.5! C6/1.5 B5/.5 A5/.5 | G#5/1 B5/1 C6/1! D#6/1 | C#6/1 A#5/1 B5/.5* r/.5 B5/.5!* r/.5'''


@inst
def combo_organ(f, dur, vel, rng, vib=.010, rate=6.6, r=.035):
    """Transistor organ with the red keys: hollow squares at 8', 4' and 2', one shared vibrato, a hard click."""
    n = ns(dur + r)
    t = tt(n)
    v = 1 + vib * np.sin(TWO_PI * rate * t) * np.clip(t / .12, 0, 1)
    x = .62 * osc('square', f * v, cut=7000) + .50 * osc('square', f * 2.002 * v, cut=8000) + .26 * osc('square', f * 3.996 * v, cut=9000)
    m = min(n, ns(.004))
    x[:m] += noise(m, rng, 2000, 7000) * .5
    return body(x * np.clip(t / .003, 0, 1) * gate(n, dur, r), ((700, 3, 1), (1900, 5, 1.1), (3300, 4, 1.4)), hpf=190, lpf=6800) * (.5 + .5 * vel)


@phrase_inst
def buzz(ph, rng, p0=-.9, p1=.9, a=.02, r=.06, glide=.04, wob=30):
    """Fuzz guitar that thinks it is a bee: wings (fast flutter), square clipping, and it crosses the stage from p0 to p1."""
    f, A_, l = curves(ph, rng, glide=glide, a=a, r=r, dip=.2, vib=wob, vib_rate=10.5, vib_delay=.05, vib_in=.1, scoop=1.0, scoop_t=.05, drift_c=10)
    n = len(f)
    t = tt(n)
    u = np.clip(t / t[-1], 0, 1)
    f = f * (1 + .006 * np.cos(np.pi * u))                                # doppler: a little sharp coming, a little flat going
    w = np.cumsum(f) / SR
    x = osc('saw', f, cut=9000, poles=2) + .7 * osc('pulse22', f * 1.006, cut=9000, poles=2)
    x = np.tanh(x * (1 + .55 * np.sin(TWO_PI * w * .25) + .35 * np.sin(TWO_PI * 43 * t)) * 6 + .4)
    x = body(x, ((900, 7, 1.5), (1900, 10, 1.7), (3400, 6, 2), (400, -5, 1)), hpf=330, lpf=6000) * A_
    p = p0 + (p1 - p0) * (u * u * (3 - 2 * u))
    g = (p + 1) * np.pi / 4
    return np.stack([x * np.cos(g), x * np.sin(g)], 1) * 1.19 * (.75 + .25 * np.sin(np.pi * u))[:, None]


@inst
def ba(f, dur, vel, rng, people=5, r=.06):
    """'Ba!': lips pop open, the vowel is all smile."""
    n = ns(dur + r + .02)
    t = tt(n)
    out = np.zeros((n, 2))
    for v in range(people):
        c = 2 ** ((rng.normal(0, 5) + 8 * (v - (people - 1) / 2)) / 1200)
        p = f * c * (1 - .09 * np.exp(-t / .014)) * (1 + .0045 * np.sin(TWO_PI * rng.uniform(5.2, 6.1) * t + rng.uniform(0, 6)) * np.clip((t - .15) / .15, 0, 1))
        y = osc('glottal', p, cut=8500, poles=2, phase=rng.uniform()) + noise(n, rng, 1500, 7000) * .05
        k = ns(abs(rng.normal(0, .004)))
        z = np.zeros(n)
        z[k:] = y[:n - k]
        out += pan2(z, (2 * v / (people - 1) - 1) * .75)
    o = np.clip((t - .012) / .03, 0, 1)[:, None]                          # lips
    shut, open_ = body(out, ((260, 10, 3), (700, 2, 2)), hpf=130, lpf=1100), body(out, ((860, 13, 4), (1330, 13, 5), (2700, 11, 6), (3700, 9, 6)), hpf=240, lpf=7000, tilt=.5)
    x = shut * (1 - o) * .7 + open_ * o * (1 + .5 * np.exp(-t / .05))[:, None]
    return x * (np.clip(t / .006, 0, 1) * gate(n, dur, r))[:, None] * (.3 + .7 * vel) / people ** .5


@sound
def bee(vel, rng, f=235, length=1.8, p0=-.95, p1=.95, busy=1.0):
    """One bee, real size: wing buzz that wanders in pitch and passes your nose in the middle."""
    n = ns(length)
    t = tt(n)
    u = t / length
    near = np.exp(-((u - .5) / .22) ** 2)
    p = f * (1 + .06 * drift(n, rng, 5 * busy) + .02 * np.sin(TWO_PI * 13 * t) - .10 * np.tanh((u - .5) * 9))
    x = osc((1, .9, .8, .7, .5, .45, .4, .3, .28, .22, .2, .15, .12, .1), p, cut=6500, poles=2) * (1 + .3 * drift(n, rng, 30))
    x = body(x, ((720, 6, 2), (1500, 8, 2), (2600, 6, 2)), hpf=300, lpf=6000) * (.18 + .82 * near) * np.clip(u / .06, 0, 1) * np.clip((1 - u) / .06, 0, 1)
    g = (p0 + (p1 - p0) * (.5 + .5 * np.tanh((u - .5) * 5)) + 1) * np.pi / 4
    return np.stack([x * np.cos(g), x * np.sin(g)], 1) * vel


def loop():
    s = Song('hive', bpm=148, beats=4, bars=20, key=KEY, title='Queen Bee A-Go-Go')
    s.space(main='studio', room='room', tank='spring')
    s.delay(time=.5, fb=.25, lpf=3500)
    s.master(thr=-17, ratio=1.9, drive=1.25, eq=((330, -1, .9), (3000, 1, .8), (8000, 2, .7)))
    for b, n_ in ((0, 'A'), (4, 'A2'), (8, 'B'), (16, 'C')):
        s.section(b, n_)
    ha, ha2, hb, hc = s.harmony(A, 0), s.harmony(A2, 4), s.harmony(B, 8), s.harmony(C, 16)
    full = ha + ha2 + hb + hc

    girls = s.track('girls', 'ba', level=0, rev=.16, role='lead')
    girls2 = s.track('girls2', 'ba', level=-4, rev=.18, people=4)
    org = s.track('organ', 'combo_organ', level=-1, pan=.22, rev=.10, role='lead')
    comp_ = s.track('organ_comp', 'combo_organ', level=-8, pan=.35, rev=.08, space='room')
    bz = s.track('buzz', 'buzz', level=-.5, rev=.10, dly=.04, role='lead')
    tw = s.track('twang', 'guitar_twang', level=-4, pan=-.35, rev=.22, space='tank', fx=[tremolo(7.4, .35)])
    aah = s.track('aah', 'choir', level=-8, rev=.25, vowel='a', a=.05, r=.15, voices=5, fx=[eq(hpf=250)])
    bass = s.track('bass', 'electric_bass', level=-1.5, rev=.02, space='room', role='bass', tone=1.5, fx=[drive(1.7, .5)])
    d = s.drums(level=0, rev=.11, space='room')
    d.voice('k', 'kick', gain=0, f0=58).voice('s', 'snare', gain=0, f=196).voice('m', gain=2, pan=-.4).voice('x', 'claps_crowd', gain=1).voice('r', gain=0, pan=.35)
    d.voice('q', 'tom', gain=0, pan=-.3, f=196).voice('w', 'tom', gain=0, pan=.25, f=131).voice('u', 'cowbell', gain=-2, pan=.4, f=659).voice('h', gain=0, pan=.3)
    fx_ = s.drums('fx', level=-8, rev=.14, role='fx')

    # A: ask ... and the bee answers
    girls.seq(0, HOOK, .9)
    org.seq(0, HOOK, .6)
    bz.seq(1, BEE, .9)
    # A2: two girls more, organ runs in the gaps, the bee comes back from the right
    girls.seq(4, HOOK2, .95)
    girls2.seq(4, UNDER, .85)
    org.seq(4, HOOK2, .6)
    org.seq(4, 'r/4 | r/2.5 D6/.25* B5/.25* G5/.25* D5/.25* G5/.25* B5/.25* | r/4 | r/4', .7)
    bz.seq(5, BEE2, .95, p0=.9, p1=-.9)
    # B: the organ sings, the girls punctuate
    org.seq(8, SONG, .9)
    girls2.seq(8, '''r/2.5 E5/.5* G#4/.5* r/.5 | r/2.5 E5/.5* E5/.5* r/.5 | r/2.5 E5/.5* E5/.5* r/.5 | r/2.5 C#5/.5* E5/.5* r/.5 | r/4 | r/4 | r/4 | r/2 F#5/.5!* r/.5 A5/.5!* r/.5''', .85)
    girls.seq(8, '''r/2.5 G#5/.5* E5/.5* r/.5 | r/2.5 A#5/.5* A#5/.5* r/.5 | r/2.5 G#5/.5* G#5/.5* r/.5 | r/2.5 F#5/.5* A#5/.5* r/.5 | r/4 | r/4 | r/4 | r/2 B5/.5!* r/.5 B5/.5!* r/.5''', .6)
    for b, c, q, ln in ((12, 'A6', 0, 3.7), (13, 'Am6', 0, 3.7), (14, 'E6', 0, 1.8), (14, 'G#7', 2, 1.8), (15, 'F#7', 0, 1.6)):
        aah.note(b, q, chord(c, 'E4', None, 3), ln, .75)
    tw.seq(8, '''C#3/.5! C#3/.5* E3/.5 G#3/.5* B3/.5 G#3/.5* E3/.5 G#3/.5* | F#3/.5! F#3/.5* A#3/.5 C#4/.5* E4/.5 C#4/.5* A#3/.5 E3/.5* |
                 C#3/.5! C#3/.5* E3/.5 G#3/.5* B3/.5 G#3/.5* E3/.5 G#3/.5* | F#3/.5! F#3/.5* A#3/.5 C#4/.5* E4/.5 C#4/.5* A#3/.5 E3/.5* |
                 A3/1! E3/.5 A3/.5 C#4/1 E3/1 | A3/1! E3/.5 A3/.5 C4/1 E3/1 | E3/1! B3/1 G#3/1! F#3/1 | F#3/1! C#4/1 B3/.5!* r/.5 B3/.5!* r/.5''', .8)
    bz.seq(15, 'r/3.5 B4/.5!', .5)
    # C: the swarm riff: low, fuzzy, all of them at once; then nobody; then one
    riff = 'E4/.5!* E4/.5* G4/.25 ~G#4/.75! r/.5 E4/.5* D4/.5 B3/.5* | E4/.5!* E4/.5* G4/.25 ~G#4/.75! r/.5 B4/.5* D5/.5! ~B4/.5*'
    bz.seq(16, riff, .95, p0=-.5, p1=.5, wob=14)
    org.seq(16, 'r/2 r/.5 E5+G#5+D6/.5!* r/1 | r/2 r/.5 E5+G#5+D6/.5!* r/1', .85)
    girls.seq(17, 'r/4 | E5+G#5+B5/.5!* r/3.5 | G5/.5* G5/.5* r/.5 C6/.5!* B5/.5* A5/.5* F#5/.5* A5/.5*', .95)
    girls2.seq(18, 'r/4 | E5/.5* E5/.5* r/.5 G5/.5!* F#5/.5* F#5/.5* D#5/.5* F#5/.5*', .9)
    org.seq(18, 'E5+G#5+D6/.5!* r/3.5 | G5/.5* G5/.5* r/.5 C6/.5!* B5/.5* A5/.5* F#5/.5* A5/.5*', .7)
    tw.seq(16, 'E3/.5!* E3/.5* G3/.25 G#3/.75 r/.5 E3/.5* D3/.5 B2/.5* | E3/.5!* E3/.5* G3/.25 G#3/.75 r/.5 E3/.5* D3/.5 B2/.5* | E3/.5!* r/3.5', .9)
    fx_.hit(18, .75, 'bee', 1.0, length=1.35, f=247, gain=4)
    for i, (b, f, a, z) in enumerate(((16, 220, -1, 1), (16.5, 262, 1, -1), (17, 196, -.8, 1), (17.25, 247, 1, -.6))):
        fx_.hit(b, 0, 'bee', .8, length=1.4, f=f, p0=a, p1=z, gain=-1)
    fx_.hit(3, 2, 'bee', .5, length=.9, f=233, p0=.9, p1=-.9, gain=-2).hit(11, 1, 'bee', .5, length=1.1, f=262, gain=-2)

    # organ comping: stabs off the beat
    prev = None
    for b, q, c, dur in full:
        if b >= 16:
            break
        prev = chord(c, 'D4', prev, 3)
        if b < 8:
            for z in (.5, 1.5, 2.5, 3.5):
                if q <= z < q + dur:
                    comp_.note(b, z, prev, .2, .7)

    # bass: walks in go-go boots
    n_ = len(full)
    for i, (b, q, c, dur) in enumerate(full):
        r = bassnote(c, 'G#1' if c[0] in 'EG' else 'B1')
        nx = bassnote(full[(i + 1) % n_][2], 'B1')
        third = r + (3 if 'm' in c else 4)
        if b == 18:
            bass.note(b, 0, r, .4, 1.0)
        elif b in (16, 17):
            bass.seq(b, 'E2/.5!* E2/.5* G2/.25 G#2/.75 r/.5 E2/.5* D2/.5 B1/.5*', .9)
        elif b < 8 or b == 19:
            pt = [(0, r, .45, .95), (.5, r, .3, .7), (1, r + 7, .45, .8), (1.5, r + 9 if 'm' not in c else r + 10, .4, .75), (2, r + 7, .45, .85), (2.5, r, .3, .7), (3, third, .45, .8), (3.5, nx + (1 if nx < r else -1) if nx != r else r + 7, .4, .8)]
            if dur == 2:
                pt = [(0, r, .45, .95), (.5, r, .3, .7), (1, third, .45, .8), (1.5, nx + (1 if nx < r else -1), .4, .8)]
            for z, p, ln, v in pt:
                bass.note(b, q + z, p, ln, v)
        elif b == 15 and q == 2:
            bass.note(b, 2, r, .3, .95).note(b, 3, r, .3, 1.0)
        else:
            for z, p, ln, v in ((0, r, .8, .92), (1, r + 7, .45, .72), (1.5, r + 7, .3, .6), (2, r, .8, .85), (3, r + 7, .45, .72), (3.5, r + 9 if 'm' not in c else r + 10, .4, .7)):
                if z < dur:
                    bass.note(b, q + z, p, ln, v)

    # drums
    d.pat(0, 7, k='x...x.x.', s='..X...X.', m='oxxxoxxx', h='x.x.x.x.')
    d.pat(3, 1, s='..X...XX')
    d.pat(4, 3, s='...x....', x='..xx..x.', u='x...x...')
    d.pat(7, 1, k='xx.x..x.', s='xx.xxxXX', m='xxxxxxxx', x='xx.x..x.')
    d.pat(8, 7, k='x..xx.x.', s='..X...X.', r='x.xxx.xx', m='..x...x.')
    d.pat(12, 3, x='..x...x.')
    d.pat(15, 1, k='x...X.X.', s='..X.X.X.', r='x.x.....', m='xxxxx.x.', x='....X.X.')
    d.pat(16, 2, k='x...x.x.', s='..Xx..X.', q='xx..x...', w='....x.xx', x='..xx..x.', m='xxxxxxxx', u='x.x.x.x.')
    d.pat(18, 1, k='X.......', s='X.......', q='................', h='................')
    d.pat(18, 1, s='..............xx')
    d.pat(19, 1, k='xx.X....', s='xx.X....', m='xxxxxxxx', x='xx.X....')
    d.pat(19, 1, s='........xxxxXXXX', w='............x.x.', vel=.7)
    d.hit(0, 0, 'c', .8, pan=.35).hit(4, 0, 'c', .6, pan=-.35).hit(8, 0, 'c', .7, pan=.35).hit(12, 0, 'c', .5, pan=-.35).hit(16, 0, 'c', .7, pan=.35)
    return s


def sting():
    """'Ba-ba BAAA!' and a bee that could not stop in time."""
    s = Song('hive', bpm=148, beats=4, seconds=1.35, key=KEY, lufs=-12.5)
    s.space(main='studio', room='room')
    g = s.track('girls', 'ba', level=0, rev=.18)
    g.seq(0, 'E5+G#5/.5* E5+G#5/.5* E5+G#5+B5+E6/1.6!', .95)
    o = s.track('organ', 'combo_organ', level=-3, pan=.2, rev=.12)
    o.seq(0, 'B4+E5/.5* B4+E5/.5* G#4+B4+E5/1.6!', .8)
    z = s.track('buzz', 'buzz', level=-5, rev=.1)
    z.seq(0, 'r/1.3 B4/.3 ~E5/1.1!^', .9)
    b = s.track('bass', 'electric_bass', level=-3, rev=0, tone=1.5, fx=[drive(1.7, .5)])
    b.seq(0, 'E2/.5* E2/.5* E2/1.6!', .95)
    d = s.drums(level=-2, rev=.14, space='room')
    for q, v in ((0, .8), (.5, .8), (1, 1.0)):
        d.hit(0, q, 'k', v).hit(0, q, 's', v).hit(0, q, 'tambourine', v)
    d.hit(0, 1, 'c', .8).hit(0, 1, 'claps_crowd', .9)
    return s


def react():
    """The swarm goes up, 'ba!'"""
    s = Song('hive', bpm=148, beats=4, seconds=.9, key=KEY, lufs=-14)
    s.space(main='room')
    z = s.track('buzz', 'buzz', level=0, rev=.08, glide=.5, wob=45)
    z.seq(0, 'B3/.4 ~B4/.95!', .95, leg=1)
    d = s.drums(level=-5, rev=.1)
    d.hit(0, 0, 'bee', 1, length=.55, f=262, p0=.9, p1=-.9, busy=2).hit(0, .1, 'bee', .9, length=.5, f=311, busy=2)
    g = s.track('girls', 'ba', level=1, rev=.12)
    g.note(0, 1.38, ['E5', 'G#5', 'B5'], .45, 1.05)
    d.hit(0, 1.38, 'snare', .9)
    return s
