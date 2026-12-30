"""High Note: an overture that cannot wait, an aria that will not end, and a wine glass that did nothing wrong.
A  soprano hook, choir says 'ha'   A2  violins steal the tune, she laughs in runs   B  the aria climbs a step with every breath, up to the note, and past the glass
C  stretta: the hook at double speed and more final chords than the piece can carry; one violin cannot count
"""
from kit import *

KEY = 'Bb major'
A = 'Bb | F7 | Bb/D Eb | F7'
A2 = 'Bb | F7 | Gm C7 | F7'
B = 'Eb | Bb/D | Cm7 | F7 | Gm | C7/E | F7 | F7'
C = 'Bb F7 | Bb/D Eb F7 F7 | Bb F7 Bb F7 | Bb F7'

HOOK = '''Bb4/.5!* F5/1! ~Eb5/.25 ~D5/.25 D5/.5* C#5/.5* D5/.5* r/.5 | A4/.5!* Eb5/1! ~D5/.25 ~C5/.25 C5/.5* B4/.5* C5/.5* r/.5 |
          D5/.5!* Bb5/1! ~A5/.25 ~G5/.25 G5/.5* F#5/.5* G5/.5* r/.5 | F5/.25!* F5/.25* F5/.25* F5/.25* A5/.5!* C5/.5* F5/1! r/1'''
STEAL = '''Bb5/.5!* F6/1! Eb6/.25 D6/.25 D6/.5* C#6/.5* D6/.5* r/.5 | A5/.5!* Eb6/1! D6/.25 C6/.25 C6/.5* B5/.5* C6/.5* r/.5 |
           Bb5/.5!* D6/1! C6/.25 Bb5/.25 Bb5/.5* A5/.5* Bb5/.5* r/.5 | A5/.25!* A5/.25* A5/.25* A5/.25* C6/.5!* A5/.5* F5/.5!* r/1.5'''
ARIA = '''G4/.5 ~Bb4/.5 ~Eb5/2! ~D5/.5 ~C5/.5 | ~D5/1.5! ~C5/.5 ~Bb4/1 r/1 | Bb4/.5 ~C5/.5 ~G5/2! ~F5/.5 ~Eb5/.5 | ~F5/1.5! ~Eb5/.5 ~C5/1 r/1 |
          D5/.5 ~G5/.5 ~Bb5/2! ~A5/.5 ~G5/.5 | ~G5/1.5! ~E5/.5 ~G5/1 ~Bb5/1 | A5/1! ~Bb5/1 ~B5/1! ~C6/1 | ~C6/2.6!_ r/1.4'''
FAST = '''Bb4/.5!* F5/.5! ~Eb5/.25 ~D5/.25 D5/.5* A4/.5!* Eb5/.5! ~D5/.25 ~C5/.25 C5/.5* |
          D5/.5!* Bb5/.5! ~A5/.25 ~G5/.25 G5/.5* F5/.25!* F5/.25* A5/.25* A5/.25* C6/.5!* r/.5 |
          Bb5/.5!* D5/.25* F5/.25* A5/.5!* Eb5/.25* F5/.25* Bb5/.5!* D5/.25* F5/.25* A5/.5!* C5/.5* | Bb4/.5!* r/3.5'''


@phrase_inst
def diva(ph, rng, vib=42, a=.035, r=.09, glide=.065, scoop=.7, breath=.035, dip=.22, bloom=.5):
    """Trained soprano on 'ah': round, a ringing band near 3 kHz, a vibrato you could hang a coat on."""
    f, A_, l = curves(ph, rng, glide=glide, a=a, r=r, dip=dip, vib=vib, vib_rate=5.9, vib_delay=.12, vib_in=.22, scoop=scoop, scoop_t=.035, drift_c=5, sag=-bloom * .4)
    n = len(f)
    x = osc('glottal', f, cut=np.clip(3000 + 7000 * A_, 200, 11000), res=.75, poles=2, phase=rng.uniform()) * A_ * (1 + .13 * l)
    x += noise(n, rng, 1500, 7000) * A_ * (breath + .12 * np.exp(-tt(n) / .02))
    return body(x, ((840, 11, 1.7), (1330, 9, 2.4), (2900, 14, 3.2), (3700, 9, 4)), hpf=230, lpf=7800, tilt=.6)


@sound
def smash(vel, rng, length=.95):
    """One wine glass, many opinions: crack, burst, pieces that land."""
    n = ns(length)
    t = tt(n)
    out = np.stack([noise(n, rng, 2500, 11000), noise(n, rng, 2500, 11000)], 1) * (np.exp(-t / .012) + .35 * np.exp(-t / .06))[:, None] * 1.3
    for i in range(34):
        t0 = abs(rng.normal(0, .035)) if i < 14 else .06 + (length - .3) * rng.uniform() ** 1.5
        k, m = ns(t0), ns(rng.uniform(.05, .22))
        if k + m >= n:
            continue
        f = rng.uniform(1900, 6800)
        y = modal(f * np.array([1, 1.47, 2.09, 2.9]), [1, .7, .5, .3], np.array([1, .8, .6, .4]) * rng.uniform(.06, .26), m, rng.uniform(0, 6, 4))
        out[k:k + m] += pan2(y * gate(m, m / SR - .01, .01), rng.uniform(-.9, .9)) * rng.uniform(.25, .9) * (1 if i < 14 else .55)
    return out * vel * gate(n, length - .1, .1)[:, None]


@sound
def shiver(vel, rng, f=2093, length=.9, rate=(13, 24), ping=0.0):
    """The glass hears the note: it rings, then it trembles against its neighbour."""
    n = ns(length + .03)
    t = tt(n)
    u = np.clip(t / length, 0, 1)
    w = np.cumsum(rate[0] + (rate[1] - rate[0]) * u) / SR
    p = np.cumsum(f * (1 + .006 * np.sin(TWO_PI * w))) / SR
    x = np.sin(TWO_PI * p) + .35 * np.sin(TWO_PI * p * 2.32) + .2 * np.sin(TWO_PI * p * 4.25)
    tick = np.diff(np.floor(w), prepend=0)
    x = x * (.45 + .55 * np.abs(np.sin(np.pi * w))) + body(tick * (.3 + u) * 2.0, ((3300, 26, 10), (5200, 24, 12)), hpf=2000) * .8
    return x * (u ** 1.3 * .9 + .1 + ping * np.exp(-t / .05)) * np.clip(t / .002, 0, 1) * gate(n, length, .02) * vel


def loop():
    s = Song('opera', bpm=132, beats=4, bars=20, key=KEY, title='High Note')
    s.space(main='hall', room='studio')
    s.master(thr=-17, ratio=2.0, drive=1.15, eq=((330, -2, .9), (3000, 1.5, .8), (8000, 6, .7)))
    for b, n_ in ((0, 'A'), (4, 'A2'), (8, 'B'), (16, 'C')):
        s.section(b, n_)
    ha, ha2, hb, hc = s.harmony(A, 0), s.harmony(A2, 4), s.harmony(B, 8), s.harmony(C, 16)

    vox = s.track('diva', 'diva', level=0, pan=0, rev=.16, role='lead', early=.012)
    vln = s.track('violins', 'strings', level=-1, pan=-.12, rev=.12, role='lead', a=.022, r=.07, voices=6, cut=5600, vib=12, dip=.35, early=.008, width=.6)
    pat_ = s.track('patter', 'strings', level=-4.5, pan=.10, rev=.10, space='room', short=True, voices=4, cut=5200, early=.006)
    sus = s.track('strings', 'strings', level=-9, rev=.2, voices=6, a=.10, r=.2, cut=3600)
    men = s.track('choir', 'choir', level=-1.5, rev=.16, a=.028, r=.10, voices=8, vib=14, early=.018)
    piz = s.track('pizzicato', 'pizzicato', level=-6, pan=.32, rev=.14, fx=[widen(12, .4)])
    bass = s.track('basses', 'upright_bass', level=-2, rev=.06, space='room', role='bass', fx=[drive(1.8, .5)])
    tmp = s.track('timpani', 'timpani', level=-4, pan=-.2, rev=.16)
    d = s.drums(level=-4.5, rev=.12)
    d.voice('k', 'taiko', gain=-3, f=64, decay=.18).voice('s', 'snare', gain=-3, f=210, pan=.1).voice('c', gain=0).voice('t', 'triangle', gain=2, pan=.4).voice('q', 'triangle', gain=2, pan=.4, open=False)
    fx_ = s.drums('fx', level=-4, rev=.14, role='fx', human=(1, .03))

    # her
    vox.auto([(0, 2), (7.9, 2), (8, 1), (11.9, 0), (14, -1.5), (15.9, -1.5), (16, 2)])
    vox.seq(0, HOOK, .85)
    vox.seq(4, '''r/2 F5/.25!* D5/.25* Bb4/.25* D5/.25* F5/.5!* r/.5 | r/2 Eb5/.25!* C5/.25* A4/.25* C5/.25* Eb5/.5!* r/.5 |
                  r/2 G5/.25!* E5/.25* C5/.25* E5/.25* Bb5/.5!* r/.5 | r/4''', .85)
    vox.seq(8, ARIA, .84, dyn=(.86, 1.16))
    vox.seq(16, FAST, .95)
    # violins
    vln.seq(4, STEAL, .85)
    vln.seq(4, STEAL, .6, tr=-12)
    vln.seq(16, FAST, .85, tr=12)
    vln.seq(16, FAST, .6)
    for b in (0, 16):                       # curtain up
        vln.note(b, 0, ['F4', 'D5', 'Bb5'], .22, 1.1)
        men.note(b, 0, ['F4', 'Bb4', 'D5'], .3, .9)
    vln.seq(3, 'r/3 F5/.25* G5/.25* A5/.25* C6/.25*', .7)
    vln.seq(9, 'r/2.5 D5/.25 Eb5/.25 F5/.5* Bb5/.5* | r/4 | r/2.5 C5/.25 D5/.25 Eb5/.5* A5/.5*', .7)
    vln.seq(19, 'r/2 C5/.25! Eb5 F5 A5 C6! A5 F5 A4', .85, dyn=(.8, 1.15))
    # the public
    ha_ = 'F4+Bb4+D5/.4!*'
    men.seq(0, f'r/3.5 {ha_} r/.1 | r/3.5 F4+A4+Eb5/.4!* r/.1 | r/3.5 G4+Bb4+Eb5/.4!* r/.1 | r/3 F4+A4+C5/.5!* F4+A4+C5/.5!*', .9)
    men.seq(4, f'r/3.5 {ha_} r/.1 | r/3.5 F4+A4+Eb5/.4!* r/.1 | r/3.5 G4+Bb4+E5/.4!* r/.1 | F4+A4+C5/.25!* F4+A4+C5/.25* F4+A4+C5/.25* F4+A4+C5/.25* F4+A4+C5/.5!* F4+A4+C5/.5* C4+F4+A4/.5!* r/1.5', .9)
    men.seq(9, 'r/3 F4+Bb4/.5* F4+Bb4+D5/.5!* | r/4 | r/3 F4+A4/.5* F4+A4+Eb5/.5!*', .7)
    men.seq(16, '''r/1.5 F4+Bb4+D5/.5!* r/1.5 F4+A4+Eb5/.5!* | r/1.5 G4+Bb4+Eb5/.5!* F4+A4+C5/.25* F4+A4+C5/.25* F4+A4+C5/.25* F4+A4+C5/.25* F4+A4+Eb5/.5!* r/.5 |
                   F4+Bb4+D5/.5!* r/.5 F4+A4+Eb5/.5!* r/.5 F4+Bb4+D5/.5!* r/.5 F4+A4+Eb5/.5!* r/.5 | F4+Bb4+D5/.5!* r/3.5''', .95)

    # patter: sixteenths that chatter, and leave holes for her
    prev = None
    for bar_, beat, c, dur in ha + ha2 + hc:
        if bar_ in (7, 18, 19):
            continue
        prev = chord(c, 'F4' if bar_ < 16 else 'A4', prev, 3)
        v = prev
        for i in range(int(dur * 4)):
            q = beat + i * .25
            if bar_ == 3 and q >= 3:
                continue
            j = (0, 1, 2, 1)[i % 4]
            pat_.note(bar_, q, v[j], .2, .8 if i % 4 == 0 else .55 if i % 2 == 0 else .46)
    prev = None
    for bar_, beat, c, dur in hb[:6]:       # aria: a big guitar made of violins
        prev = chord(c, 'D4', prev, 3)
        for q in (.5, 1, 1.5, 2.5, 3, 3.5):
            piz.note(bar_, q, prev, .3, .75 if q % 1 else .6)
        sus.note(bar_, beat, prev, dur * .98, .6)
    sus.note(14, 0, ['A3', 'Eb4', 'F4'], 1, .6).note(14, 1, ['Bb3', 'D4', 'F4'], 1, .7).note(14, 2, ['B3', 'D4', 'F4'], 1, .8).note(14, 3, ['C4', 'Eb4', 'F4', 'A4'], 1, .9)
    for i in range(16):                     # tremolo under the climb
        p = (('F4', 'A4'), ('F4', 'Bb4'), ('F4', 'B4'), ('A4', 'C5'))[i // 4]
        pat_.note(14, i * .25, list(p), .22, .5 + .03 * i)
    piz.seq(19, 'r/1.5 Bb4+D5+Bb5/.25! r/2.25', 1.1)          # he cannot count
    piz.seq(0, 'r/1 F4+Bb4/.5* r/1.5 F4+Bb4/.5!* r/.5 | r/1 F4+A4/.5* r/1.5 F4+A4/.5!* r/.5 | r/1 F4+Bb4/.5* r/1.5 G4+Bb4/.5!* r/.5 | r/4', .6)

    # basses
    bass.seq(0, 'Bb2/.5!* r/.5 F2/.5* r/.5 Bb2/.5!* r/.5 F2/.5* Bb2/.5!* | F2/.5!* r/.5 C3/.5* r/.5 F2/.5!* r/.5 C3/.5* F2/.5!* | D3/.5!* r/.5 Bb2/.5* r/.5 Eb3/.5!* r/.5 Bb2/.5* Eb3/.5!* | F2/.25!* F2/.25* F2/.25* F2/.25* F2/.5!* r/.5 F2/1! F2/.5!* F2/.5!*', .9)
    bass.seq(4, 'Bb2/.5!* r/.5 F2/.5* r/.5 Bb2/.5!* r/.5 F2/.5* Bb2/.5!* | F2/.5!* r/.5 C3/.5* r/.5 F2/.5!* r/.5 C3/.5* F2/.5!* | G2/.5!* r/.5 D3/.5* r/.5 C3/.5!* r/.5 G2/.5* C3/.5!* | F2/.25!* F2/.25* F2/.25* F2/.25* F2/.5!* F2/.5* F2/.5!* r/1.5', .9)
    bass.seq(8, 'Eb2/1! r/1 Bb2/.5* r/.5 Eb3/.5* r/.5 | D3/1! r/1 Bb2/.5* r/.5 F2/.5* r/.5 | C3/1! r/1 G2/.5* r/.5 C3/.5* r/.5 | F2/1! r/1 C3/.5* r/.5 F2/.5* F#2/.5* | G2/1! r/1 D3/.5* r/.5 G2/.5* r/.5 | E2/1! r/1 C3/.5* r/.5 E2/.5* r/.5', .9)
    bass.seq(14, 'F2/.5!* F2/.5* F2/.5!* F2/.5* F2/.5!* F2/.5* F2/.5!* F2/.5* | F2/.5!* r/3.5', .95)
    bass.seq(16, 'Bb2/.5!* Bb2/.5* F2/.5* Bb2/.5* F2/.5!* F2/.5* C3/.5* F2/.5* | D3/.5!* D3/.5* Eb3/.5* Eb3/.5* F2/.5!* F2/.5* F2/.5!* r/.5 | Bb2/.5!* r/.5 F2/.5!* r/.5 Bb2/.5!* r/.5 F2/.5!* r/.5 | Bb2/.5!* r/1.5 F2/.5!* F2/.5* F2/.5* F2/.5*', .95)

    # timpani and what the kitchen could spare
    Bb, F_, Eb = 'Bb2', 'F2', 'Eb3'
    for b, q, p, v in ((0, 0, Bb, .9), (0, 3.5, Bb, .7), (1, 0, F_, .85), (1, 3.5, F_, .7), (2, 0, Bb, .85), (2, 2, Eb, .7), (3, 0, F_, .8), (3, 1, F_, .8), (3, 3, F_, .95), (3, 3.5, F_, 1.0),
                       (4, 0, Bb, .9), (5, 0, F_, .85), (6, 0, 'G2', .8), (6, 2, 'C3', .8), (7, 0, F_, .8), (7, 1, F_, .9), (7, 1.5, F_, .8), (7, 2, F_, 1.0),
                       (16, 0, Bb, .95), (16, 2, F_, .85), (17, 0, Bb, .8), (17, 1, Eb, .8), (17, 2, F_, .8), (17, 3, F_, .9), (18, 0, Bb, .95), (18, 1, F_, .9), (18, 2, Bb, .95), (18, 3, F_, .9), (19, 0, Bb, 1.0)):
        tmp.note(b, q, p, 1, v)
    for i in range(16):
        tmp.note(14, i * .25, 'F2', .3, .35 + .035 * i)
    for i in range(10):
        tmp.note(15, i * .25, 'F2', .3, max(.2, .55 - .04 * i))
    for i in range(8):
        tmp.note(19, 2 + i * .25, 'F2', .3, .4 + .06 * i)
    d.pat(0, 3, k='x.......x.......', q='..x...x...x...x.')
    d.pat(3, 1, k='x...x...x...x.x.', q='..x.', s='............x.x.')
    d.pat(4, 3, k='x.......x.......', t='x...............', q='..x...x...x...x.', s='....o.......o.oo')
    d.pat(7, 1, k='x...x.x.X.......', s='xoooxoxoX.......')
    d.pat(8, 6, k='x...............', q='....x.....x.x...')
    d.pat(14, 1, s='gggggggooooooooo', vel=.8)
    d.pat(16, 2, k='x...x...x...x...', s='..xo..xo..xo..xo', q='x.x.x.x.x.x.x.x.')
    d.pat(18, 1, k='X...X...X...X...', s='X.ooX.ooX.ooX.oo', t='x.......x.......')
    d.pat(19, 1, k='X.......o...o...', s='X.......ooooxxxx')
    for b, q, v in ((0, 0, .7), (3, 3.5, .6), (7, 2, .7), (16, 0, .9), (18, 0, .7), (18, 2, .7), (19, 0, .9)):
        d.hit(b, q, 'c', v, pan=.3 if b % 2 else -.3)
    # the note, the glass, the end of the glass
    fx_.hit(14, 2, 'shiver', .5, length=.9, rate=(9, 13), pan=.3, gain=-4).hit(15, 0, 'shiver', 1.0, length=1.18, rate=(13, 30), pan=.3, gain=1)
    gls = s.drums('glass', level=3, rev=.14, role='fx', human=(1, .02))
    gls.hit(15, 2.62, 'smash', 1.0, pan=.2)
    fx_.hit(16, 0, 'reverse_cymbal', .7, end=True, length=.45, gain=-4)
    return s


def sting():
    """Curtain: drum roll, dominant, tonic, and she is already up there."""
    s = Song('opera', bpm=132, beats=4, seconds=1.5, key=KEY, lufs=-12.5)
    s.space(main='studio')
    v = s.track('diva', 'diva', level=0, rev=.22, early=.01)
    v.seq(0, 'F5/.25* A5/.25* C6/.5!* Bb5/2.2!', .95, leg=1)
    q = s.track('strings', 'strings', level=-2, rev=.18, a=.015, r=.1, voices=7)
    q.note(0, .5, ['F4', 'A4', 'Eb5', 'C6'], .35, .95).note(0, 1, ['Bb3', 'F4', 'D5', 'Bb5'], 2.0, 1.0)
    c = s.track('choir', 'choir', level=-3, rev=.2, a=.03, r=.12)
    c.note(0, .5, ['F4', 'A4', 'Eb5'], .35, .9).note(0, 1, ['F4', 'Bb4', 'D5'], 2.0, 1.0)
    b = s.track('bass', 'upright_bass', level=-3, rev=0, fx=[drive(1.8, .5)])
    b.note(0, .5, 'F2', .4, .95).note(0, 1, 'Bb2', 1.6, 1).note(0, 1, 'Bb1', 1.6, .9)
    t = s.track('timpani', 'timpani', level=-3, rev=.15)
    for i in range(4):
        t.note(0, i * .125, 'F2', .2, .5 + .1 * i)
    t.note(0, .5, 'F2', .5, .9).note(0, 1, 'Bb2', 1.5, 1.0)
    d = s.drums(level=-5, rev=.15)
    d.hit(0, 1, 'c', .9).hit(0, .5, 'snare', .7).hit(0, 1, 'triangle', .9, gain=2)
    return s


def react():
    """The glass: 'ting-ng-ng-ng', gone."""
    s = Song('opera', bpm=132, beats=4, seconds=.9, key=KEY, lufs=-14)
    s.space(main='studio')
    d = s.drums(level=0, rev=.14, human=(0, .02))
    d.hit(0, 0, 'shiver', 1.0, f=1865, length=.36, rate=(16, 34), ping=.8, gain=1).hit(0, .80, 'smash', 1.0, gain=6, length=.52)
    return s
