"""Trembita: a very long horn on a mountain meadow, and a dance that starts whenever it calls. Kolomyika lines (4 + 4 + 6 syllables, two long notes
at the end) in D with raised fourth and flat seventh; the third is major in the light parts and minor in the dark one, as Hutsul fiddlers like it.
The horn plays natural harmonics of a low D only (4 6 7 8 9 10, and 12 in the sting). All tunes are ours.
A  call, fiddle answers   A2  sopilka and fiddle, two stamps   B  the mountain stamps back, jaw harp, dark sopilka   C  dulcimer in double strokes   D  the call on top of the dance
"""
from kit import *

SCALES['lydian_dominant'] = [0, 2, 4, 6, 7, 9, 10]
KEY = 'D lydian_dominant'
A = 'D | D | D | E D'
A2 = 'D | E D | D Am | D7 D'
B = 'D5 | D5 | Dm | Dm6 Dm'
C = 'D | E D | D Am | D7 D'
D = 'D | E D | D Am | D7 D'

CALL = '''A4/.5! ~D5/1.5! A4/.25 ~C5/.25 ~D5/.5 ~E5/1! | ~F#5/.5! ~E5/.25 ~D5/.25 ~A4/1 D5/1.75!_ r/.25'''
L1 = '''D5/.5!* A5/.5! A5/.25 G#5/.25 A5/.25 B5/.25 C6/.5! A5/.5 (A5)G#5/.25 B5/.25 A5/.25 F#5/.25 |
        E5/.5! G#5/.25 B5/.25 A5/.25 G#5/.25 F#5/.25 E5/.25 D5/1! D5/1!*'''
L2 = '''F#5/.5! A5/.25 F#5/.25 E5/.5 D5/.5* E5/.5! G#5/.25 E5/.25 D5/.5 C5/.5* |
        D5/.25! E5/.25 F#5/.25 G#5/.25 A5/.5 C5/.5 D5/1! D5/1!*'''
L1B = '''A4/.5!* F#5/.5! F#5/.25 E5/.25 F#5/.25 G#5/.25 A5/.5! F#5/.5 (F#5)E5/.25 G#5/.25 F#5/.25 D5/.25 |
         B4/.5! E5/.25 G#5/.25 F#5/.25 E5/.25 D5/.25 B4/.25 A4/1! A4/1!*'''
L2B = '''A4/.5! F#5/.25 A4/.25 A4/.5 F#4/.5* C5/.5! E5/.25 C5/.25 A4/.5 A4/.5* | F#4/.25! A4/.25 D5/.25 E5/.25 F#5/.5 A4/.5 A4/1! A4/1!*'''
SOPA = '''r/1 A5/.25 G#5/.25 A5/.25 B5/.25 C6/.5! (B5 C6)A5/.5 G#5/.25 B5/.25 A5/.25 F#5/.25 | E5/.25! F#5/.25 G#5/.25 B5/.25 A5/.25 G#5/.25 F#5/.25 E5/.25 (E5)D5/1!% D5/1!* |
          (G#5)F#5/.5! A5/.25 F#5/.25 E5/.25 D5/.25 D5/.5* (F#5)E5/.5! G#5/.25 E5/.25 D5/.25 E5/.25 C5/.5* | D5/.25! E5/.25 F#5/.25 G#5/.25 A5/.25 B5/.25 C6/.25 A5/.25 D6/1! D5/1!*'''
DARK = '''A5/.75! ~G#5/.25 ~F5/1 ~E5/.25 ~F5/.25 ~G#5/.5 ~A5/1!% | B5/.5! ~A5/.25 ~G#5/.25 ~F5/.25 ~G#5/.25 ~F5/.5 ~D5/1!_ r/1'''
DOUBLE = '''A5/.25! A5/.25, F#5/.25 F#5/.25, G#5/.25 G#5/.25, E5/.25 E5/.25, F#5/.25! F#5/.25, D5/.25 D5/.25, E5/.25 C5/.25 D5/.25 A4/.25 |
            E5/.25! E5/.25, G#5/.25 G#5/.25, B5/.25! A5/.25 G#5/.25 E5/.25 D5/.125! D5/.125, D5/.125 D5/.125, D5/.125 D5/.125, D5/.125 D5/.125, D5/1! |
            A5/.25! F#5/.25 A5/.25 F#5/.25 E5/.25 D5/.25 F#5/.25 D5/.25 E5/.25! G#5/.25 E5/.25 A5/.25 E5/.25 C5/.25 A4/.25 C5/.25 |
            D5/.25! E5/.25 F#5/.25 G#5/.25 A5/.25 C6/.25 A5/.25 E5/.25 D5/.125! D5/.125, D5/.125 D5/.125, D5/.125 D5/.125, D5/.125 D5/.125, D5+A5/1!'''


@phrase_inst
def trembita(ph, rng, a=.042, r=.13, vib=9, glide=.034, scoop=1.5, scoop_t=.045, breath=.10, edge=1.0, dip=.42, crack=0.0):
    """Three metres of split spruce, glued, bound in birch bark: a breath, a scoop, then a warm brassy tone that flips between harmonics.
    crack: the lips lose the note (0..1), from the second note on."""
    f, A_, l = curves(ph, rng, glide=glide, a=a, r=r, dip=dip, dipw=.020, vib=vib, vib_rate=4.7, vib_delay=.32, scoop=scoop, scoop_t=scoop_t, drift_c=7, accent=.28, sag=.05)
    n = len(f)
    t = tt(n)
    if crack:
        k = np.clip((t - ph[min(1, len(ph) - 1)][0]) / .03, 0, 1) * crack
        f = f * (1 + k * (.030 * np.sin(TWO_PI * 31 * t) + .03 * drift(n, rng, 45)))
        A_ = A_ * (1 - .5 * k * (.5 + .5 * np.sin(TWO_PI * 31 * t + 1)))
    x = osc('saw', f, cut=np.clip(f * (1.5 + 9.5 * edge * np.clip(A_, 0, 1.3) ** 1.5), 200, 8500), res=.85, poles=4, phase=rng.uniform()) * A_ * (1 + .08 * l)
    puff = noise(n, rng, 350, 3800) * (A_ * breath + .30 * ph[0][3] * np.exp(-t / .040) * np.clip(t / .008, 0, 1))
    if crack:
        puff = puff + noise(n, rng, 900, 5000) * k * A_ * .35
    return body(x + puff, ((430, 5, 1.6), (900, 7, 1.5), (1900, 6, 1.6), (3000, 3, 2)), hpf=110, lpf=5400)


@inst
def tsymbaly(f, dur, vel, rng, **p):
    """Hammered dulcimer: three wires a note, wooden hammers, bright and a bit out of tune with itself."""
    a = dict(beta=.10, t60=2.6, t60hi=.60, bright=8000, B=4e-5, det=(-1.6, 0, 2.0), tilt=1.0, peaks=((240, 4, 3), (520, 4, 3), (1500, 3, 1.5), (3200, 5, 1.3), (5200, 3, 1.5)),
             hpf=100, lpf=9500, thump=.10, thumpf=240, nz=.26, nzf=(1800, 7000), ring=True, attack=.0006)
    a.update(p)
    return string(f, dur, vel, rng, **a)


@inst
def drymba(f, dur, vel, rng, h0=5.0, h1=10.0, q=.20):
    """Jaw harp: one steel tongue on a low note, the mouth picks overtones from h0 to h1 ('doyng')."""
    n = ns(dur + .10)
    t = tt(n)
    u = np.clip(t / max(dur, .05), 0, 1)
    k = np.arange(1, int(min(80, 6500 / f)) + 1)
    fc = np.log2(h0 + (h1 - h0) * np.sin(u * np.pi / 2) ** 1.2)[:, None]
    lk = np.log2(k)[None, :]
    g = k ** -.55 * (.10 + 1.6 * np.exp(-((lk - fc) / q) ** 2) + .55 * np.exp(-((lk - fc - 1.25) / (q * 1.2)) ** 2)) + .35 * (k < 3)
    x = (np.sin(TWO_PI * f * t[:, None] * k * (1 + .0008 * (k % 3)) + rng.uniform(0, .5, len(k))) * g * np.exp(-t[:, None] * (2.4 + .10 * k))).sum(1)
    x += noise(n, rng, 1500, 6000) * np.exp(-t / .004) * 1.2
    return shape_sat(x * .5, 1.5, .15) * gate(n, dur, .08) * np.clip(t / .001, 0, 1) * vel


@sound
def sheepbell(vel, rng, f=1510):
    """Hammered brass round a neck: a dull double clank, never quite the same."""
    n = ns(.42)
    out = np.zeros(n)
    f = f * 2 ** (rng.normal(0, .25) / 12)
    for t0, v in ((0, 1), (rng.uniform(.05, .09), rng.uniform(.3, .7))):
        k = ns(t0) if t0 else 0
        m = n - k
        y = modal(f * np.array([.62, 1, 1.47, 2.09, 2.9]), [.5, 1, .7, .45, .2], [.16, .34, .24, .15, .08], m)
        y[:240] += noise(240, rng, 1500, 7000) * np.exp(-tt(240) / .0015) * .8
        out[k:] += y * v
    return out * vel * gate(n, .34, .07)


def loop():
    s = Song('trembita', bpm=138, beats=4, bars=20, key=KEY, title='Mountain Call', swing=.52, swing_unit=.25)
    s.space(main='studio', room='room', far='hall')
    s.delay(time=1.5, fb=.42, lpf=2300, hpf=250, rev=.5)            # the other side of the valley
    s.master(thr=-16, ratio=2.0, drive=1.15, eq=((300, -1, .9), (3200, -1, .9)))
    for b, n_ in ((0, 'A'), (4, 'A2'), (8, 'B'), (12, 'C'), (16, 'D')):
        s.section(b, n_)
    full = []
    for i, x in enumerate((A, A2, B, C, D)):
        full += s.harmony(x, i * 4)

    tr = s.track('trembita', 'trembita', level=1, pan=-.05, rev=.28, space='far', dly=.22, role='lead', early=.020)
    echo = s.track('echo', 'trembita', level=-10, pan=.55, rev=.9, space='far', edge=.45, breath=.03, fx=[eq(lpf=1900)])
    fid = s.track('fiddle', 'fiddle', level=0, pan=.18, rev=.16, role='lead')
    fid2 = s.track('fiddle2', 'fiddle', level=-7, pan=.42, rev=.16)
    sop = s.track('sopilka', 'sopilka', level=-1, pan=-.25, rev=.24, role='lead')
    ts = s.track('tsymbaly', 'tsymbaly', level=-1, pan=-.2, rev=.18, role='lead', t60=2.0)
    ac = s.track('tsymbaly_ac', 'tsymbaly', level=-7.5, pan=-.42, rev=.12, space='room', ring=False, rel=.22, nz=.18)
    lo = s.track('tsymbaly_lo', 'tsymbaly', level=-6, pan=-.1, rev=.08, space='room', role='bass', ring=False, rel=.25, bright=4500, fx=[drive(1.5, .4)])
    dry = s.track('drymba', 'drymba', level=-6, pan=.38, rev=.08, space='room')
    dr = s.track('basolia', 'cello', level=-6, pan=.08, rev=.08, space='room', a=.02, r=.06, vib=0, cut=3200, fx=[drive(1.6, .4)])
    d = s.drums(level=-1.5, rev=.10, space='room')
    d.voice('b', 'bubon', gain=0, f=88, jingle=.25, pan=-.05).voice('g', 'bubon', gain=-3, f=215, jingle=.9, pan=.16).voice('m', 'tambourine', gain=1, pan=.38).voice('z', 'stomp', gain=0).voice('x', 'claps_crowd', gain=-1).voice('i', 'rim', gain=-3, pan=-.3)
    far = s.drums('far', level=-8, rev=1.0, space='far', role='fx', fx=[eq(lpf=1700)])
    herd = s.drums('herd', level=-16, rev=.35, role='fx', human=(14, .15))

    # the horn
    tr.seq(0, CALL, .9)
    tr.seq(8, 'r/2 D4/.5! ~A4/.5 ~D5/1! | ~E5/.25 ~D5/.25 ~A4/1.25 D5/.25 ~A4/1.75!_ r/.25', .8)
    tr.seq(12, 'A4/.25! ~D5/1.5! r/2.25', .7)
    tr.seq(16, CALL, .95)
    tr.seq(18, 'r/3 A4/.25 ~D5/.75! | ~F#5/1! ~D5/1 D5/1! A4/.25 ~C5/.75', .85)
    for e in tr.ev:                          # where the harmonics really are
        e['p'] = [p + {6: -.12, 0: -.24, 4: .03}.get(int(p) % 12, 0) for p in e['p']]
    echo.seq(3, 'r/3 A4/.25 ~D5/.75', .7)
    echo.seq(11, 'r/2.5 A4/.25! ~F4/.25 ~D4/.25 r/.75', .8)      # it repeats what the sopilka said
    echo.seq(15, 'r/3 A4/.25 ~D5/.75', .6)

    # the dance
    fid.seq(2, L1, .9)
    fid.seq(4, L1, .88)
    fid.seq(6, L2, .92)
    fid2.seq(6, L2B, .7)
    sop.seq(4, SOPA, .8, tr=0)
    sop.seq(10, DARK, .85)
    fid.seq(10, 'D4+A4/3!_ r/1 | D4+A4/3!_ r/1', .35)
    ts.seq(12, DOUBLE, .85)
    fid2.seq(12, 'r/.5 F#4+D5/.5* r/.5 F#4+D5/.5* r/.5 F#4+D5/.5* r/.5 F#4+D5/.5* | r/.5 E4+B4/.5* r/.5 E4+B4/.5* A4+F#5/1! A4+F#5/1!*', .8)
    fid2.seq(14, 'r/.5 F#4+D5/.5* r/.5 F#4+D5/.5* r/.5 E4+C5/.5* r/.5 E4+C5/.5* | r/.5 F#4+C5/.5* r/.5 F#4+C5/.5* A4+F#5/1! A4+F#5/1!*', .8)
    sop.seq(14, 'r/4 | r/2 D6/.5!% A5/.5* D6/.5!* r/.5', .7)
    fid.seq(16, L1, .9)
    fid2.seq(16, L1B, .75)
    sop.seq(17, 'r/2 D6/.25 E6/.25 F#6/.25 E6/.25 D6/.5!* A5/.5*', .7)
    fid.seq(18, '''F#5/.25! G#5/.25 A5/.25 F#5/.25 E5/.25 F#5/.25 D5/.5* E5/.25! F#5/.25 G#5/.25 E5/.25 D5/.25 E5/.25 C5/.5* |
                   D5/.25! E5/.25 F#5/.25 G#5/.25 A5/.25 B5/.25 C6/.25 A5/.25 D6/1! D5/.5!* r/.5''', .95)
    fid2.seq(18, L2B, .7)
    sop.seq(18, 'A5/.5 F#5/.5 r/3 | r/4', .5)

    # under it: hammers in sixteenths, a low string on the beat, jaw harp between
    prev = None
    for bar_, beat, c, dur in full:
        dark = 8 <= bar_ < 12
        prev = chord(c, 'F#4', prev, 3) if c != 'D5' else [note('A3'), note('D4'), note('A4')]
        v = sorted(prev)
        r = bassnote(c, 'D3')
        for q in range(int(dur)):
            b = beat + q
            stamp = (bar_ in (3, 5, 7, 13, 15, 17, 19) and b >= 2)
            if stamp:
                ac.strum(bar_, b, ['D4', 'F#4', 'A4', 'D5'], .6, .85, spread=.006)
                lo.note(bar_, b, 'D3', .6, .95)
                continue
            if dark:
                if bar_ >= 10 and not (bar_ == 11 and b >= 2):
                    for i in range(4):
                        ac.note(bar_, b + i * .25, [v[0], v[2]][i % 2] if q % 2 == 0 else [v[1], v[2]][i % 2], .22, .62 if i == 0 else .40)
                continue
            for i, (p, vel) in enumerate(((v[0], .55), (v[2], .72), (v[1], .48), (v[2], .66))):
                if 12 <= bar_ < 16 and i % 2 == 0:
                    continue                 # the soloist needs the hammers
                ac.note(bar_, b + i * .25, p, .22, vel)
            lo.note(bar_, b, r if q % 2 == 0 else (r - 5 if r - 5 >= 45 else r + 7), .45, .95 if b % 2 == 0 else .8)
    for b in (0, 1, 2, 4, 5, 6, 12, 13, 14, 16, 17, 18):
        dr.note(b, 0, ['D2', 'A2'], .42, .9).note(b, 1.5, ['D2', 'A2'], .3, .6)
        if b % 2 == 0:
            dr.note(b, 2, ['D2', 'A2'], .42, .8).note(b, 3.5, ['D2', 'A2'], .3, .65)
    for b in (3, 5, 7, 13, 15, 17, 19):
        dr.note(b, 0, ['E2', 'B2'] if b in (3, 5, 13, 17) else ['D2', 'A2'], .42, .85).note(b, 2, ['D2', 'A2'], .6, 1).note(b, 3, ['D2', 'A2'], .5, 1)
    # jaw harp: a riff of its own, alone in B
    for b in range(20):
        if b in (11, 14, 15, 18, 19):
            continue
        solo = 8 <= b < 11
        for q, ln, h0, h1, v in ((0, .5, 5, 9, .9), (.75, .25, 8, 8, .6), (1, .5, 9, 5, .75), (1.5, .5, 6, 11, .85), (2, .5, 5, 9, .85), (2.75, .25, 10, 10, .6), (3, .5, 12, 7, .8), (3.5, .5, 7, 8, .65)):
            if b in (3, 5, 7, 13, 17) and q >= 2 or b == 8 and q < 1.5:
                continue
            dry.note(b, q, 'D2', ln, v if solo else v * .72, h0=h0, h1=h1)
    dry.auto([(0, 0), (7.9, 0), (8, 5), (10, 5), (10.2, 1), (12, 0), (20, 0)])
    lo.seq(11, 'r/2 D3/.6! r/1.4', .8)

    # skin and wood
    d.pat(0, 2, b='x..x..x.x..x..x.', g='....x.......x..o', m='..x...x...x...x.')
    for b in (2, 4, 6, 12, 14):
        d.pat(b, 1, b='x..x..x.x..x..x.', g='....x..o....x.xo', m='..x...x...x...x.')
        d.pat(b + 1, 1, b='x..x..x.X...X...', g='....x..o........', m='..x...x.X...X...', z='........X...X...')
    d.pat(5, 1, i='..x...x.........').pat(4, 1, i='..x...x...x...x.').pat(6, 1, i='..x...x...x...x.')
    d.pat(7, 1, x='........X...X...', i='..x...x.........')
    d.pat(8, 2, m='........o...o...', i='....x.....x.x...')
    d.pat(9, 1, b='............o.o.')
    d.pat(10, 1, b='X.....o.x.......', g='............x...', m='..x...x...x...x.')
    d.pat(11, 1, b='X.....o.X.......', m='..x...x.X.......', z='........X.......')
    d.pat(12, 1, x='....x.......x...').pat(13, 1, x='....x...X...X...').pat(14, 1, x='....x.......x...').pat(15, 1, x='....x...X...X...', g='........xoxoxxXX')
    d.pat(16, 1, b='x.oxx.o.x.oxx.o.', g='..x.x.xo..x.x.xo', m='xoxoxoxoxoxoxoxo', x='....x.......x...')
    d.pat(17, 1, b='x.oxx.o.X...X...', g='..x.x.xo........', m='xoxoxoxoX...X...', z='........X...X...', x='....x...X...X...')
    d.pat(18, 1, b='x.oxx.o.x.oxx.o.', g='..x.x.xo..x.x.xo', m='xoxoxoxoxoxoxoxo', x='....x.......x...')
    d.pat(19, 1, b='x.oxx.o.X...X...', g='..x.x.xo.....xxX', m='xoxoxoxoX...X...', z='........X...X...', x='....x...X...X...')
    d.hit(0, 0, 'splash', .5, pan=.3).hit(16, 0, 'splash', .7, pan=-.3)
    # two stamps, and the mountain stamps back
    far.hit(8, 0, 'stomp', 1.0).hit(8, 0, 'claps_crowd', .9).hit(8, 1, 'stomp', .9).hit(8, 1, 'claps_crowd', .8)
    # sheep, unimpressed
    for i, (b, q, f) in enumerate(((0, 1.2, 1510), (1, 3.1, 1290), (3, 1.0, 1510), (5, .9, 1720), (8, 1.6, 1510), (8, 2.9, 1290), (9, .6, 1720), (9, 2.2, 1510), (9, 3.3, 1290), (10, 1.4, 1510), (11, 2.7, 1720), (11, 3.4, 1510),
                                   (14, 1.3, 1290), (17, 1.1, 1510))):
        herd.hit(b, q, 'sheepbell', .8 if 8 <= b < 12 else .6, f=f, pan=.75 * math.sin(i * 2.3))
    return s


def sting():
    """One breath, up the harmonics, stamp."""
    s = Song('trembita', bpm=138, beats=4, seconds=1.5, key=KEY, lufs=-12.5)
    s.space(main='studio', far='hall')
    t = s.track('trembita', 'trembita', level=0, rev=.3, space='far', scoop=1.0, a=.025)
    t.seq(0, 'A4/.33! ~D5/.33 ~E5/.33 ~F#5/.5! ~A5/1.7!_', 1.0)
    c = s.track('tsymbaly', 'tsymbaly', level=-3, pan=-.25, rev=.2)
    for i, p in enumerate(('D4', 'F#4', 'A4', 'C5', 'D5', 'E5', 'F#5', 'G#5', 'A5', 'B5')):
        c.note(0, i * .15, p, 1, .55 + .045 * i)
    c.strum(0, 1.5, ['D3', 'D4', 'A4', 'D5', 'F#5', 'A5'], 2, 1.0, spread=.005)
    d = s.drums(level=-2, rev=.15)
    d.hit(0, 1.5, 'stomp', 1).hit(0, 1.5, 'bubon', 1, f=100).hit(0, 1.5, 'claps_crowd', .8).hit(0, 0, 'bubon', .7, f=100).hit(0, .75, 'bubon', .5, f=200).hit(0, 2.5, 'sheepbell', .8, gain=1).hit(0, 2.5, 'stomp', .8)
    return s


def react():
    """A proud blast that breaks in the middle, and one sheep who heard it."""
    s = Song('trembita', bpm=138, beats=4, seconds=.9, key=KEY, lufs=-14)
    s.space(main='studio', far='hall')
    t = s.track('trembita', 'trembita', level=0, rev=.18, space='far', human=(0, 0), a=.016, scoop=2.2, r=.05)
    t.note(0, 0, 'A4', .72, 1.0).note(0, .72, note('E5') + .4, .42, 1.0, slur=True, crack=1.0).note(0, 1.14, 'G#5', .18, .7, slur=True).note(0, 1.32, 'D5', .14, .4, slur=True)
    t.ev[0]['kw']['crack'] = 1.0
    d = s.drums(level=-4, rev=.15)
    d.hit(0, 1.62, 'sheepbell', 1.0)
    return s
