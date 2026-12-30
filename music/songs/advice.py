"""Bad Advice: a gospel choir on one shoulder, a rock band on the other, and one tune that both think is theirs.
A  two bars of gospel, two bars of rock: the same sentence with blue notes   B  they cut each other off, sooner and sooner, down to single beats
C  they fall into step by accident: choir on top, guitar answers, and it is the best thing either has ever played   last bar: 'ooh?' - 'grr' - go
"""
from kit import *

KEY = 'Bb mixolydian'
BPM = 122
H = ('Bb Bb7/D | Eb Eb Edim7 Bb/F | Bb7 | Bb7 | '                        # gospel, rock
     'Bb/F G7 | C7 Eb7 | Eb7 Eb7 Eb7 Edim7 | Bb/F Bb/F G7 F7#9 | F7#9 Bb | Eb7 Eb7 Edim7 F7 | '      # the quarrel
     'Bb Bb7/D | Eb Eb Edim7 Bb/F | Bb/F G7 | C7 F7 | Bb Bb7 | Eb7 Edim7 | Bb/F F7 F7 Bb | F7')

SAY = 'D5/.5! F5/.5 Bb5/1! ~Ab5/.5 G5/.5 F5/1* | r/.5 G5/.5 F5/.5 Eb5/.5 E5/1! F5/1*'
SAY_LOW = 'Bb4/.5! D5/.5 F5/1! ~D5/.5 D5/.5 D5/1* | r/.5 Eb5/.5 Bb4/.5 Bb4/.5 Bb4/1! D5/1*'
SAY2 = 'F5/.5! G5/.5 D6/1! ~C6/.5 B5/.5 G5/1* | r/.5 G5/.5 Bb5/.5 C6/.5'
SAY2_LOW = 'D5/.5! D5/.5 Bb5/1! ~F5/.5 F5/.5 D5/1* | r/.5 E5/.5 G5/.5 G5/.5'
MOCK = 'Db5/.5! E5/.5 Bb5/1! ~Ab5/.5 F5/.5 Eb5/1* | r/.5 F5/.5 Eb5/.5 Db5/.5 ~Bb4/1.5! r/.5'
RIFF = 'Bb2/.5! Bb2/.5* Db3/.5 Bb2/.5* Eb3/.5! E3/.5 Eb3/.5* Db3/.5* | Bb2/.5! Bb2/.5* Ab2/.5 Bb2/.5* r/.5 F3/.5! Db3/.5 Bb2/.5*'
ALL = '''D5/.5! F5/.5 Bb5/1! ~Ab5/.5 G5/.5 F5/1* | r/.5 G5/.5 F5/.5 Eb5/.5 E5/1! F5/1* | F5/.5! G5/.5 D6/1! ~C6/.5 B5/.5 G5/1* | r/.5 G5/.5 Bb5/.5 C6/.5 A5/1! C6/1* |
         D6/1.5! ~C6/.5 ~Bb5/1 F5/1 | Eb6/1.5! ~Db6/.5 ~Bb5/1 G5/1 | D6/.5! D6/.5!* r/.5 C6/.5! C6/.5!* r/.5 Bb5/1!'''
ALL_LOW = '''Bb4/.5! D5/.5 F5/1! ~D5/.5 D5/.5 D5/1* | r/.5 Eb5/.5 Bb4/.5 Bb4/.5 Bb4/1! D5/1* | D5/.5! D5/.5 Bb5/1! ~F5/.5 F5/.5 D5/1* | r/.5 E5/.5 G5/.5 G5/.5 F5/1! A5/1* |
             Bb5/1.5! ~F5/.5 ~F5/1 D5/1 | Bb5/1.5! ~G5/.5 ~G5/1 E5/1 | Bb5/.5! Bb5/.5!* r/.5 A5/.5! A5/.5!* r/.5 F5/1!'''


@inst
def drawbars(f, dur, vel, rng, bars=(8, 6, 8, 5, 3, 4, 2, 2, 3), click=1.0, perc=.5):
    """Tone-wheel organ: nine sines under the hand, key click, a percussive third harmonic."""
    n = ns(dur + .03)
    t = tt(n)
    x = np.zeros(n)
    for r, b in zip((.5, 1.498, 1, 2, 2.997, 4, 5.04, 5.99, 8), bars):
        g = f * r
        while g > 5900:                     # the top octave folds back, as on the real machine
            g /= 2
        if b:
            x += 10 ** ((b - 8) * 3 / 20) * np.sin(TWO_PI * (g * t + rng.uniform()))
    x += perc * np.sin(TWO_PI * f * 2.997 * t) * np.exp(-t / .11)
    x *= np.clip(t / .004, 0, 1) * gate(n, dur, .018)
    k = ns(.008)
    x[:k] += noise(k, rng, 1500, 6000) * np.exp(-tt(k) / .002) * .9 * click
    return x * (.55 + .45 * vel)


def leslie(rate=6.6, depth=.00035, am=.32):
    """Horn that spins: pitch, loudness and side go round together."""
    def fn(x, t0, s):
        n = len(x)
        m = shape_sat(x.mean(1) / (np.abs(x).max() + 1e-9) * 1.6, 1.5)
        out = np.empty((n, 2))
        for c, ph in ((0, 0.0), (1, .32)):
            l = lfo(rate, n, t0, s, ph)
            p = np.arange(n) - (.004 + depth * l) * SR
            i = np.floor(p).astype(np.int64)
            fr = p - i
            out[:, c] = (m[np.maximum(i, 0)] * (1 - fr) + m[np.maximum(i + 1, 0)] * fr) * (1 - am * (.5 - .5 * lfo(rate, n, t0, s, ph + .25)))
        return out
    return Fx(fn, .1)


@phrase_inst
def axe(ph, rng, scoop=.8, vib=38, glide=.035, cut=5600, pinch=0.0):
    """Lead guitar in front of the amp: bends into every phrase, vibrates late and too much. pinch: the harmonic that squeals."""
    f, A, l = curves(ph, rng, glide=glide, a=.004, r=.05, dip=.10, dipw=.01, vib=vib, vib_rate=6.4, vib_delay=.14, vib_in=.18, scoop=scoop, scoop_t=.028, drift_c=2, sag=.2, accent=.35)
    n = len(f)
    c = np.minimum(cut * (.4 + .7 * A), 9000)
    x = osc('saw', f, cut=c, poles=2, phase=rng.uniform()) + .3 * osc('pulse30', f * 1.0012, cut=3000, poles=2)
    if pinch:
        w = np.clip(tt(n) / .05, 0, 1) * pinch
        x = x * (1 - .8 * w) + w * 1.6 * osc((0, .2, 1, .5, .2), f, cut=9000, poles=2)
    for t0, d, m, v in ph:
        i = ns(max(t0, 0))
        k = min(ns(.016), n - i)
        if k > 0:
            x[i:i + k] += noise(k, rng, 1500, 6000) * np.exp(-tt(k) / .004) * .8 * v
    return x * A


def loop():
    s = Song('advice', bpm=BPM, beats=4, bars=18, key=KEY, title='Bad Advice', swing=.64, swing_unit=.5)
    s.space(main='plate', room='studio', church='hall')
    s.delay(time=1.0, fb=.25, lpf=3600)
    s.master(thr=-17, ratio=2.0, drive=1.2, eq=((320, -2, .9), (3000, 1, .8), (8000, 1, .7)), lpf=14000)
    for b, n_ in ((0, 'A'), (4, 'B'), (10, 'C')):
        s.section(b, n_)
    s.harmony(H, 0)

    # the good one
    cho = s.track('choir', 'choir', level=0, rev=.22, space='church', vowel='a', voices=8, a=.035, r=.12, vib=18, role='lead', fx=[eq((900, 2, .8), (2600, 6, .8))])
    cho2 = s.track('choir_low', 'choir', level=-5, rev=.22, space='church', vowel='a', voices=6, a=.035, r=.12, vib=16, fx=[eq((2600, 5, .8))])
    ooh = s.track('ooh', 'choir', level=-10, rev=.3, space='church', vowel='o', a=.06, r=.2)
    org = s.track('organ', 'drawbars', level=-3.5, pan=-.25, rev=.14, fx=[leslie(), eq((2200, 2, .8), hpf=140)])
    # the bad one
    gtr = s.track('guitar', 'dist_guitar', level=-2.5, rev=.06, space='room', double=True, human=(5, .05), fx=[amp(14), eq((650, -2, 1), (2600, 1.5, .8), hpf=95)])
    axe_ = s.track('axe', 'axe', level=-.5, pan=.22, rev=.16, dly=.10, role='lead', human=(4, .04), fx=[amp(11, mids=4), eq((900, 2, .9), hpf=300)])
    # they share a bass player and a drummer, who take no sides
    bass = s.track('bass', 'electric_bass', level=-1.5, rev=0, role='bass', tone=1.6, fx=[comp(-14, 3, .006, .1), drive(2.0, .5)], duck=.12)
    d = s.drums(level=-.5, rev=.09, space='room')
    d.voice('k', 'kick', gain=0, f0=57, decay=.10, click=.5).voice('s', 'snare', gain=0, f=192, crack=1.2).voice('h', gain=1, pan=.25).voice('r', gain=2, pan=.3).voice('o', gain=2, pan=.25, decay=.14)
    d.voice('x', 'claps_crowd', gain=1).voice('m', gain=3, pan=-.35).voice('c', gain=-1, pan=.4, t60=1.7).voice('z', 'crash', gain=-1, pan=-.4, t60=1.5)
    d.voice('q', 'tom', gain=0, pan=-.35, f=190).voice('w', 'tom', gain=0, pan=0, f=142).voice('e', 'tom', gain=0, pan=.35, f=98)
    fx_ = s.drums('fx', level=-14, rev=.3, role='fx')

    # ---- the sentences
    cho.seq(0, SAY, .85)
    cho2.seq(0, SAY_LOW, .8)
    axe_.seq(2, MOCK, .9)
    cho.seq(4, SAY2, .88)                   # ... and is cut off here, bar 5 beat 2
    cho2.seq(4, SAY2_LOW, .82)
    axe_.seq(5, 'r/2 Eb5/.5! G5/.5 ~Db6/1! | ~Bb5/.5 G5/.5 Eb5/.5* Bb4/.5* ~Db5/.9! r/.1 r/1', .95)
    cho.seq(6, 'r/3 G5/.5! Bb5/.5 | D6/1! Bb5/1* B5/.5! ~G5/.4 r/.1', .95)
    cho2.seq(6, 'r/3 E5/.5! G5/.5 | F5/1! F5/1* D5/.5! ~D5/.4 r/.1', .85)
    axe_.seq(7, 'r/3 Eb5/.5! F5/.5 | Ab5/.5! C6/.5 ~Eb6/.9! r/.1', .98)
    cho.seq(8, 'r/2 D6/.5! C6/.5 Bb5/.9* r/.1 | r/2 G5/.5! Bb5/.5* C6/.4!* r/.6', .98)
    cho2.seq(8, 'r/2 F5/.5! F5/.5 D5/.9* r/.1 | r/2 E5/.5! G5/.5* A5/.4!* r/.6', .9)
    axe_.seq(9, 'Db6/.5! Bb5/.5 ~G5/.9! r/.1 r/1 A5/.4!* r/.6', 1.0)

    # ---- together
    cho.seq(10, ALL, .9)
    cho2.seq(10, ALL_LOW, .85)
    axe_.seq(10, '''r/4 | r/2 Bb4/.5 Db5/.5 ~D5/.5! ~F5/.5 | r/4 | r/2 C5/.5! Eb5/.5 F5/.5!* Ab5/.5!* |
                    r/2 Ab5/.5 Bb5/.5 ~D6/1! | r/2 G5/.5 Bb5/.5 ~Db6/1! | F5/.5! F5/.5!* r/.5 Eb5/.5! Eb5/.5!* r/.5 D5/1!^ | r/2 Eb5/.9!^ r/1''', .85)
    ooh.seq(14, 'F4+Bb4+D5/4 | G4+Bb4+Db5/4', .8)
    cho.seq(17, 'r/1 F5+A5+C6/.95!', .95, vowel='o')
    cho.seq(17, 'r/3 A4/.34! ~C5/.33 ~Eb5/.33', .8, _raw=True)

    # ---- organ
    def org_hits(bar, beat, c, dur, v=.75, near='F4'):
        org.note(bar, beat, chord(c, near, None, 4 if '7' in c else 3), dur, v)
    for bar_, beat, c, dur in s.harm:
        if bar_ in (4, 12) and beat == 2:   # the choir leans on the fourth, so does the organ
            org_hits(bar_, 2, 'G7sus4', .45, .8); org_hits(bar_, 2.5, 'G7', 1.0, .85)
        elif bar_ in (0, 1, 4):
            if dur == 2:
                org_hits(bar_, beat, c, .85, .85); org_hits(bar_, beat + 1.5, c, .4, .7)
            else:
                org_hits(bar_, beat, c, .7, .8)
        elif 10 <= bar_ < 16:
            org_hits(bar_, beat, c, dur * .95 if bar_ >= 14 else min(dur * .7, 1.3), .75)
    org_hits(5, 0, 'C7', 1.8, .9)
    org_hits(6, 3, 'Edim7', .95, .9); org_hits(7, 0, 'Bb/F', 1.9, .9); org_hits(7, 2, 'G7', .9, .9)
    org_hits(8, 2, 'Bb', 1.9, .95); org_hits(9, 2, 'Edim7', .9, .95); org_hits(9, 3, 'F7', .35, 1)
    for q, c in ((0, 'Bb'), (.5, 'Bb'), (1.5, 'F7'), (2, 'F7'), (3, 'Bb')):
        org_hits(16, q, c, .4 if q < 3 else .9, .95)
    org_hits(17, 0, 'F7', .4, 1)
    org.seq(1, 'r/3 r/.5 Bb4/.17 ~C5/.17 ~D5/.16', .8, _raw=True)
    org.seq(4, 'r/2 r/.5 G5/.17 A5/.17 B5/.16 r/1', .7, _raw=True)

    # ---- guitars
    def power(track, bar, text, v, short=False):
        n0 = len(track.ev)
        track.seq(bar, text, v)
        for e in track.ev[n0:]:
            if len(e['p']) == 1:            # two notes are written out where a fifth would argue with the choir
                p = e['p'][0]
                e['p'] = [p, p + 7, p + 12]
    power(gtr, 2, RIFF, .95)
    power(gtr, 5, 'r/2 Eb3/.5! Eb3/.5* Gb3/.5 Eb3/.5* | Ab3/.5! A3/.5 Ab3/.5* Gb3/.5* Eb3/.9! r/.1 r/1', .98)
    power(gtr, 7, 'r/3 F3/.5! F3/.5* | Ab3/.5! F3/.5* C3/.9! r/.1 r/2 | Eb3/.5! Eb3/.5* Db3+G3/.9! r/.1 r/1 F3/.4!* r/.6', 1.0)
    power(gtr, 10, '''Bb2/1.3! r/.2 Bb2/.4* r/.1 D3+Bb3/1.3! r/.2 D3+Bb3/.4* r/.1 | Eb3/1.3! r/.2 Eb3/.4* r/.1 E3+Bb3/.9! r/.1 F3+Bb3/.9! r/.1 |
                      F3/1.3! r/.2 F3/.4* r/.1 G3/1.3! r/.2 G3/.4* r/.1 | C3/1.3! r/.2 C3/.4* r/.1 F3/.9! r/.1 F2/.9! r/.1 |
                      Bb2/.5! Bb2/.5* D3+Bb3/.5 Bb2/.5* Bb2/.5! Ab2+F3/.5 Bb2/.9! r/.1 | Eb3/.5! Eb3/.5* G3+Bb3/.5 Eb3/.5* E3+Bb3/.9! r/.1 E3+Bb3/.9! r/.1 |
                      Bb2/.5! Bb2/.5!* r/.5 F3/.5! F3/.5!* r/.5 Bb2/.9! r/.1 | F2/.4!* r/1.6 Eb3/.9! r/1.1''', .92)
    cho.auto([(0, 0), (9.95, 0), (10, -1), (16.9, -1), (17, 0), (18, 0)])
    cho2.auto([(0, 0), (9.95, 0), (10, -2.5), (17, -2.5), (18, 0)])
    d.auto([(0, 0), (9.95, 0), (10, -1), (17, -1), (18, 0)])
    gtr.auto([(0, 0), (9.95, 0), (10, -4), (16, -4), (17, -1), (18, 0)])

    # ---- bass: walks for the choir, digs in with the guitars
    bass.seq(0, 'Bb1/1! D2/1 F2/1 D2/.5 F2/.5 | Eb2/1! G2/1 E2/1 F2/.5 A1/.5', .85)
    bass.seq(2, RIFF, .95, tr=0)
    bass.seq(4, 'F2/1! D2/1 G2/1 B1/.5 D2/.5 | C2/1! E2/1 Eb2/.5! Eb2/.5* Gb2/.5 Eb2/.5* | Ab2/.5! A2/.5 Ab2/.5* Gb2/.5* Eb2/1! E2/1! | F2/1! D2/1 G2/1 F2/.5! F2/.5* |'
                ' Ab2/.5! F2/.5* C2/1! Bb1/1! D2/1 | Eb2/.5! Eb2/.5* Db2/1! E2/1! F2/.4!* r/.6', .9)
    bass.seq(10, '''Bb1/1! Bb1/.5 F2/.5 D2/1! F2/.5 D2/.5 | Eb2/1! G2/.5 Eb2/.5 E2/1! F2/1! | F2/1! D2/.5 F2/.5 G2/1! B1/.5 D2/.5 | C2/1! E2/.5 G2/.5 F2/1! A1/1! |
                    Bb1/1! D2/1 F2/1 Ab2/1 | Eb2/1! G2/1 E2/1! G2/1 | F2/.5! F2/.5* r/.5 F2/.5! F2/.5* r/.5 Bb1/1! | F2/.4!* r/2.6 F2/.34 A2/.33 C3/.33''', .92)

    # ---- drums: claps and tambourine for the choir, the big kit for the guitars
    for b in (0, 1, 4):
        d.pat(b, 1, k='x...x...', x='..x...x.', m='xoxoxoxo', s='..g...g.')
    d.pat(1, 1, s='......xX')
    for b in (2, 3):
        d.pat(b, 1, k='x..xx...', s='..X...X.', o='xoxoxoxo')
    d.pat(3, 1, q='.....x..', w='......x.', e='.......X')
    d.pat(5, 1, k='x...x..x', x='..x.....', m='xoxo....', s='......X.', o='....xoxo')
    d.pat(6, 1, k='x..xx.x.', s='..X.....', o='xoxoxo..', m='......xo', x='......x.')
    d.pat(7, 1, k='x...x.xx', x='..x.....', m='xoxoxo..', s='......X.', o='......xo')
    d.pat(8, 1, k='x.x.x...', s='..X.....', o='xoxo....', x='......x.', m='....xoxo')
    d.pat(9, 1, k='x.x.x.x.', s='..X...X.', o='xoxo....', m='....xoxo', x='....x.x.')
    for b, q, k in ((2, 0, 'c'), (5, 2, 'c'), (7, 3, 'z'), (9, 0, 'c'), (9, 3, 'z'), (10, 0, 'c'), (14, 0, 'z')):
        d.hit(b, q, k, .85)
    for b in range(10, 16):
        d.pat(b, 1, k='x..xx..x' if b % 2 == 0 else 'x..xx...', s='..X...X.', x='..x...x.', r='xoxoxoxo', m='xoxoxoxo')
    d.pat(13, 1, q='....x...', w='.....x..', e='.......x')
    d.pat(16, 1, k='xx.xx.x.', s='XX.XX.X.', x='xx.xx.x.', z='x..x..x.')
    d.hit(17, 0, 'k', 1).hit(17, 0, 's', 1).hit(17, 0, 'x', 1)
    d.pat(17, 1, q='......x.', w='.......x', s='......xX')
    d.hit(17, 1, 'm', .7).hit(17, 1.5, 'm', .5)
    fx_.hit(0, 0, 'sparkle', .5, pitches=('F6', 'Bb6', 'D7', 'F7')).hit(17, 1, 'sparkle', .7, pitches=('A6', 'C7', 'F7')).hit(4, 0, 'reverse_cymbal', .7, end=True, length=.6)
    return s


def sting():
    """Amen and power chord, both at once, both sure they were first."""
    s = Song('advice', bpm=BPM, beats=4, seconds=1.5, key=KEY, lufs=-12.5, swing=.64)
    s.space(main='plate', room='studio')
    c = s.track('choir', 'choir', level=0, rev=.25, a=.02, r=.15, voices=8, fx=[eq((2600, 5, .8))])
    c.seq(0, 'Eb4+G4+Bb4+Eb5/.9! r/.1 D4+F4+Bb4+D5+F5/2!', .95)
    g = s.track('guitar', 'dist_guitar', level=-1, rev=.08, space='room', double=True, fx=[amp(14), eq((650, -2, 1), hpf=95)])
    g.note(0, .5, ['Eb3', 'Bb3', 'Eb4'], .4, .95).note(0, 1, ['Bb2', 'F3', 'Bb3', 'D4'], 1.9, 1)
    o = s.track('organ', 'drawbars', level=-4, rev=.12, fx=[leslie()])
    o.note(0, 0, ['Eb4', 'G4', 'Bb4'], .9, .9).note(0, 1, ['D4', 'F4', 'Bb4', 'F5'], 1.9, 1)
    b = s.track('bass', 'electric_bass', level=-3, rev=0, tone=1.6, fx=[drive(2, .5)])
    b.note(0, 0, 'Eb2', .8, .9).note(0, 1, 'Bb1', 1.8, 1)
    d = s.drums(level=-2, rev=.12)
    d.hit(0, 0, 'claps_crowd', .8).hit(0, 0, 'tambourine', .9).hit(0, .5, 's', .8).hit(0, 1, 'k', 1).hit(0, 1, 's', 1).hit(0, 1, 'c', .8).hit(0, 1, 'claps_crowd', .9)
    return s


def react():
    """'Aah!' and a squeal, on top of each other."""
    s = Song('advice', bpm=BPM, beats=4, seconds=.9, key=KEY, lufs=-14)
    s.space(main='plate')
    c = s.track('choir', 'choir', level=0, pan=-.3, rev=.2, a=.012, r=.12, voices=7, fx=[eq((2600, 5, .8))])
    c.seq(0, 'D5+F5+Bb5/1.4!', 1)
    a = s.track('axe', 'axe', level=-1, pan=.3, rev=.12, fx=[amp(12, mids=3), eq(hpf=350)])
    a.seq(0, 'r/.12 F5/.25! ~Ab5/.2 ~Bb5/.95!', 1, pinch=.8, vib=60)
    return s
