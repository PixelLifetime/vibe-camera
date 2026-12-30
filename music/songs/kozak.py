"""Cossack Moustache: steppe surf. A kobza and a twangy electric guitar play the same proud tune in the same breath, boots stamp in half time, low voices shout hey.
D dorian with a raised fourth, the mode of the old epic songs. At the end of every line the last note curls up like a moustache. All tunes are ours.
A  guitar and kobza   A2  kobza decorates, voices underneath   B  gallop: tremolo picking up the chords, twice as fast   C  the men sing it, everybody plays it
"""
from kit import *
from kit import _membrane

KEY = 'D ukrainian_dorian'
A = 'Dm | C Dm | Dm G | E7 E7 E7 Dm'
B = 'F | C | Dm Bdim | E7 A7'
C = 'Dm | C Dm | Dm G | E7 A7'

HOOK = '''D4/.75! E4/.25 F4/.5 D4/.5* G#4/1! A4/1! | C5/.75! B4/.25 A4/.5 F4/.5 E4/.5 D4/.4* r/1.1 |
          D4/.75! E4/.25 F4/.5 D4/.5* B4/1! A4/1! | G#4/.75! A4/.25 C5/.5 B4/.5 G#4/.5 E4/.5 r/1'''
ROLL = '''D5/.25! D5/.25 E5/.25 D5/.25 F5/.25 E5/.25 D5/.25 F5/.25 G#5/.25! A5/.25 G#5/.25 F5/.25 A5/.25! A5/.25 A5/.25 G#5/.25 |
          C6/.25! C6/.25 C6/.25 B5/.25 A5/.25 G#5/.25 F5/.25 A5/.25 E5/.25! F5/.25 E5/.25 E5/.25 D5/.5!* r/.5 |
          D5/.25! D5/.25 E5/.25 D5/.25 F5/.25 E5/.25 D5/.25 F5/.25 B5/.25! C6/.25 B5/.25 G#5/.25 A5/.25! A5/.25 A5/.25 A5/.25 |
          G#5/.25! G#5/.25 G#5/.25 A5/.25 C6/.25 B5/.25 C6/.25 B5/.25 G#5/.25! F5/.25 E5/.25 E5/.25 D5/.5!* r/.5'''
PICK = '''A4/.25! A4/.25 A4/.25 A4/.25 C5/.25! C5/.25 C5/.25 C5/.25 F5/.25! F5/.25 F5/.25 F5/.25 E5/.5!* C5/.5* |
          G4/.25! G4/.25 G4/.25 G4/.25 C5/.25! C5/.25 C5/.25 C5/.25 E5/.25! E5/.25 E5/.25 E5/.25 D5/.5!* C5/.5* |
          A4/.25! A4/.25 A4/.25 A4/.25 D5/.25! D5/.25 D5/.25 D5/.25 F5/.25! F5/.25 F5/.25 F5/.25 D5/.5!* B4/.5* |
          E5/.25! F5/.25 E5/.25 D5/.25 E5/.25! D5/.25 B4/.25 G#4/.25 A4/.8! r/1.2'''
LAST = '''D4/.75! E4/.25 F4/.5 D4/.5* G#4/1! A4/1! | C5/.75! B4/.25 A4/.5 F4/.5 E4/.5 D4/.4* r/1.1 |
          D4/.75! E4/.25 F4/.5 D4/.5* B4/1! A4/1! | G#4/.75! A4/.25 C5/.5 B4/.5 A4/.25! G4/.25 E4/.25 C#4/.25 r/1'''


@inst
def kobza(f, dur, vel, rng, **p):
    """Round-bellied lute: gut in pairs, a fingernail, a deep wooden bowl."""
    a = dict(beta=.13, t60=1.7, t60hi=.32, bright=6800, B=5e-5, det=(-2.2, 2.6), tilt=.95, peaks=((150, 4, 4), (310, 5, 3), (720, 4, 2.5), (1700, 4, 1.5), (3100, 6, 1.3)),
             hpf=100, lpf=8500, thump=.12, thumpf=155, nz=.18, nzf=(1800, 7000), rel=.12)
    a.update(p)
    return string(f, dur, vel, rng, **a)


@inst
def curl(f, dur, vel, rng, up=12, wob=1.0, body_='guitar_twang'):
    """One plucked note whose finger slides up the neck and then lets the string wobble: the end of the moustache."""
    n = ns(dur + .12)
    t = tt(n)
    u = np.clip(t / dur, 0, 1)
    w = np.clip((u - .55) / .2, 0, 1) * np.exp(-np.maximum(u - .75, 0) * 2.2)
    semis = up * (.5 - .5 * np.cos(np.pi * np.clip((u - .10) / .55, 0, 1))) ** 1.15 + wob * 1.7 * w * np.sin(TWO_PI * 10.5 * (t - .55 * dur))
    pos = np.cumsum(2 ** (semis / 12))
    src = INSTRUMENTS[body_](f, pos[-1] / SR + .05, vel, rng)
    src = lp(src, 6000 / 2 ** (up / 16), 2)
    src = fit(src, int(pos[-1]) + 8)
    i = pos.astype(int)
    x = src[i] * (1 - (pos - i)) + src[i + 1] * (pos - i)
    return x * (1 + 1.3 * u) * gate(n, dur, .10)


@inst
def boing(f, dur, vel, rng, rate=9.0, lo=5.0, hi=13.0):
    """Jaw harp let go: one steel tongue, the mouth goes boi-oi-oi-oing."""
    n = ns(dur + .10)
    t = tt(n)
    k = np.arange(1, int(min(80, 7000 / f)) + 1)
    r = np.cumsum(rate * (1 + .45 * t / max(dur, .1))) / SR
    c = np.log2(lo + (hi - lo) * (.5 - .5 * np.cos(TWO_PI * r)) * np.exp(-t / (dur * .9)))[:, None]
    lk = np.log2(k)[None, :]
    g = k ** -.5 * (.08 + 1.7 * np.exp(-((lk - c) / .20) ** 2) + .6 * np.exp(-((lk - c - 1.25) / .25) ** 2)) + .3 * (k < 3)
    x = (np.sin(TWO_PI * f * t[:, None] * k + rng.uniform(0, .5, len(k))) * g * np.exp(-t[:, None] * (1.7 + .07 * k))).sum(1)
    x += noise(n, rng, 1500, 6000) * np.exp(-t / .004) * 1.2
    return shape_sat(x * .5, 1.6, .15) * gate(n, dur, .08) * np.clip(t / .001, 0, 1) * vel


@inst
def hey(f, dur, vel, rng, voices=6, length=.30):
    """Broad chests: 'hey!', short, falling."""
    n = ns(length + .06)
    t = tt(n)
    out = np.zeros((n, 2))
    for v in range(voices):
        r = 2 ** (rng.normal(0, .4) / 12) * (1 + .12 * np.sin(np.clip(t / .10, 0, 1) * np.pi / 2) - .30 * np.clip((t - .13) / .2, 0, 1) ** 1.4)
        y = osc('glottal', f * r * (1 + .008 * drift(n, rng, 30)), cut=7500, poles=2) * np.clip((t - .018) / .022, 0, 1)
        y += noise(n, rng, 700, 4500) * (.5 * np.exp(-t / .024) + .07)
        x = np.zeros(n)
        k = ns(abs(rng.normal(0, .010)))
        x[k:] = (y * np.exp(-np.maximum(t - .12, 0) / .06))[:n - k]
        out += pan2(x, rng.uniform(-.8, .8))
    a = body(out, ((520, 14, 4.5), (1550, 14, 5), (2300, 12, 6), (3200, 9, 6)), hpf=140, lpf=6500)
    b = body(out, ((310, 12, 5), (1950, 14, 7), (2700, 11, 7)), hpf=140, lpf=6500)
    w = np.clip((t - .09) / .12, 0, 1)[:, None]
    return shape_sat((a * (1 - w) + b * w) * .5, 1.4) * vel * gate(n, length, .04)[:, None]


@phrase_inst
def men(ph, rng, vowel='o', voices=5, a=.030, r=.09, vib=12, glide=.05, width=.8):
    """Low voices, chest first, in unison, not too neat."""
    F = {'o': ((430, 13, 4), (800, 12, 4.5), (2250, 9, 4), (3000, 7, 5)), 'a': ((640, 13, 4), (1050, 12, 5), (2350, 11, 5), (3100, 8, 5))}[vowel]
    out, det = 0, rng.permutation(np.linspace(-1, 1, voices)) * 12
    for v in range(voices):
        p = [(t0, d, m + det[v] / 100, vv) for t0, d, m, vv in ph]
        f, A_, l = curves(p, rng, glide=glide, a=a * rng.uniform(.8, 1.3), r=r, dip=.35, dipw=.02, vib=vib * rng.uniform(.6, 1.2), vib_rate=rng.uniform(4.6, 5.6), vib_delay=.2, scoop=.8, scoop_t=.04, drift_c=10, accent=.15)
        out = out + pan2(osc('saw', f, cut=np.minimum(3800 + 5000 * A_, 9000), poles=2, phase=rng.uniform()) * A_ + noise(len(f), rng, 1200, 6000) * A_ * .03, width * (2 * v / (voices - 1) - 1))
    return body(out / voices ** .5, F, hpf=110, lpf=6000)


@sound
def boots(vel, rng, f=70):
    """Six pairs of boots on hard ground, almost together."""
    n = ns(.40)
    out = np.zeros((n, 2))
    for i in range(5):
        k = ns(abs(rng.normal(0, .007)))
        m = n - k
        y = _membrane(f * rng.uniform(.9, 1.15), m, .9, .018, .075, (1, 1.7, 2.6, 3.9), (1, .7, .5, .3)) + noise(m, rng, 150, 1400) * np.exp(-tt(m) / .028) * .8 + noise(m, rng, 1500, 5000) * np.exp(-tt(m) / .004) * .5
        out[k:] += pan2(y, rng.uniform(-.5, .5))
    return shape_sat(out / 2.4 * vel, 2.2, .1) * gate(n, .32, .07)[:, None]


def loop():
    s = Song('kozak', bpm=104, beats=4, bars=16, key=KEY, title='Cossack Moustache')
    s.space(main='spring', room='room', far='hall')
    s.delay(time=.5, fb=.22, lpf=3000, ping=False)
    s.master(thr=-16.5, ratio=2.1, drive=1.35, eq=((320, -1.5, .9), (2300, -2, .9), (8000, 1.5, .7)))
    for b, n_ in ((0, 'A'), (4, 'A2'), (8, 'B'), (12, 'C')):
        s.section(b, n_)
    full = []
    for i, x in enumerate((A, A, B, C)):
        full += s.harmony(x, i * 4)

    g = s.track('guitar', 'guitar_twang', level=0, pan=-.18, rev=.22, dly=.10, role='lead', human=(3, .05), bright=9500, fx=[tremolo(5.2, .22), drive(1.8, .45)])
    k = s.track('kobza', 'kobza', level=-1.5, pan=.24, rev=.10, space='room', role='lead', human=(4, .06))
    cu = s.track('curl', 'curl', level=1, pan=-.10, rev=.35, dly=.15, role='lead', human=(0, 0), fx=[drive(1.8, .5)])
    bo = s.track('boing', 'boing', level=-4, pan=.20, rev=.12, space='room', human=(0, 0))
    rh = s.track('rhythm', 'guitar_twang', level=-10, pan=.46, rev=.18, rel=.04, bright=6000, fx=[drive(1.6, .4)])
    ks = s.track('kobza_strum', 'kobza', level=-10, pan=.55, rev=.08, space='room', rel=.06)
    mn = s.track('men', 'men', level=-2.5, pan=.0, rev=.22, space='far', role='')
    hy = s.track('hey', 'hey', level=-3, rev=.22, space='far', human=(4, .04))
    bs = s.track('bass', 'electric_bass', level=-1.5, rev=0, role='bass', tone=1.4, fx=[drive(1.6, .4)])
    d = s.drums(level=-1, rev=.10, space='room')
    d.voice('k', 'boots', gain=0).voice('K', 'kick', gain=0).voice('s', 'snare', gain=-1, f=195, decay=.15).voice('x', 'claps_crowd', gain=-2).voice('m', 'tambourine', gain=2.5, pan=.34).voice('t', 'tom', gain=0, f=104, pan=.18).voice('T', 'tom', gain=0, f=78, pan=-.12)
    d.voice('r', 'ride', gain=1, pan=-.30).voice('h', 'hat', gain=0, pan=-.28)

    # one tune, two instruments, four centuries apart
    g.seq(0, HOOK, .92)
    k.seq(0, HOOK, .85, tr=12)
    g.seq(4, HOOK, .95)
    k.seq(4, ROLL, .85)
    g.seq(8, PICK, .95)
    g.seq(12, LAST, 1.0)
    k.seq(12, ROLL.rsplit('|', 1)[0], .85)
    k.seq(15, 'G#5/.25! G#5/.25 G#5/.25 A5/.25 C6/.25 B5/.25 C6/.25 B5/.25 A5/.25! G5/.25 E5/.25 C#5/.25 A4/.25 C#5/.25 E5/.25 G5/.25', .9)
    k.seq(8, '''r/3 F5/.25! E5/.25 D5/.25 C5/.25 | r/3 E5/.25! D5/.25 C5/.25 G4/.25 | r/3 D5/.25! F5/.25 B5/.25 D6/.25 | E6/.25! F6/.25 E6/.25 D6/.25 E6/.25! D6/.25 B5/.25 G#5/.25 A5/.8! r/1.2''', .8)

    # the end of the line has its own ideas
    for b, p, up, ln, v in ((1, 'D4', 12, .95, .95), (3, 'D4', 19, 1.0, 1.0), (5, 'D4', 12, .95, .95), (7, 'D4', 24, 1.0, 1.0), (13, 'D4', 12, .95, 1.0)):
        cu.note(b, 3 if b not in (3, 7) else 3, p, ln, v, up=up)
        if b in (3, 7):
            bo.note(b, 3.45, 'D2', .55, .9, rate=8 if b == 3 else 11)
    cu.note(11, 2.55, 'A3', 1.45, 1.0, up=24, wob=1.4)
    bo.note(11, 3.2, 'A2', .8, 1.0, rate=10)
    cu.note(15, 3, 'A3', .95, .95, up=17, wob=.2)      # it lands on the D of bar 0

    # men: a floor under A2, the tune itself in C
    mn.seq(4, 'D3+D4/4_ | C3+G3/2_ D3+A3/1.9_ r/.1 | D3+D4/2_ D3+B3/2_ | E3+G#3/2.9_ r/1.1', .6)
    mn.seq(12, LAST.rsplit('|', 1)[0], .95, tr=-12, vowel='a')
    mn.seq(15, 'G#3/.75! A3/.25 C4/.5 B3/.5 A3/.9 r/1.1', .95, vowel='a')
    mn.auto([(0, 0), (7.9, -4), (4, -4), (12, 1), (16, 1)])
    for b, q, ps, v in ((1, 3, 'D3 A3', .8), (3, 3, 'D3 A3', .95), (5, 3, 'D3 A3', .85), (7, 3, 'D3 A3 D4', 1.0), (8, 3.5, 'C3 A3', .8), (9, 3.5, 'C3 G3', .8), (10, 3.5, 'D3 B3', .85), (11, 2, 'A2 E3 A3', 1.0), (13, 3, 'D3 A3 D4', 1.0), (15, 3, 'A2 E3 A3', .9)):
        hy.note(b, q, ps.split(), .4, v)

    # bass and rhythm hands
    prev = None
    for bar_, beat, c, dur in full:
        prev = chord(c, 'F4', prev, 3) if c != 'Dm' else [note('A3'), note('D4'), note('A4')]     # open: the tune decides
        r = bassnote(c, 'D2')
        if 8 <= bar_ < 12:
            if bar_ == 11 and beat >= 2:
                bs.note(11, 2, 'A1', .5, 1.0)
                rh.strum(11, 2, ['A3', 'E4', 'A4', 'C#5'], .5, .9, spread=.012)
                continue
            for q in np.arange(0, dur, .5):
                bs.note(bar_, beat + q, r if q % 1 == 0 else (r + 12 if q % 2 == 1.5 else r), .36, .95 if q % 1 == 0 else .7)
                bs.note(bar_, beat + q + .25, r, .16, .5) if q % 1 == .5 else None
            for q in np.arange(0, dur, 1):
                ks.strum(bar_, beat + q + .5, prev, .2, .8, spread=.006).strum(bar_, beat + q + .75, prev, .14, .55, spread=.006, up=True)
                rh.strum(bar_, beat + q, prev, .12, .5, spread=.004)
            continue
        if dur >= 2:
            bs.note(bar_, beat, r, .65, 1.0).note(bar_, beat + 1.5, r, .4, .75)
            if dur == 4:
                bs.note(bar_, 2, r, .65, .9).note(bar_, 3, r - 5 if r - 5 >= 28 else r + 7, .4, .7).note(bar_, 3.5, r, .4, .75)
        elif bar_ in (3, 7) and beat in (0, 1, 2):
            bs.note(bar_, beat, r, .7, .95 if beat == 0 else .8)
        else:
            bs.note(bar_, beat, r, .6, 1.0)
        if bar_ >= 4:                           # surf chops on two and four
            for q in np.arange(0, dur, 1):
                if (beat + q) % 2 == 1:
                    rh.strum(bar_, beat + q, prev, .16, .8, spread=.010)
        else:
            rh.strum(bar_, beat, prev, min(dur, 1.5) * .8, .6, spread=.022)

    # boots, hands, toms
    d.pat(0, 1, k='X.....x.x.....x.', s='........X.......', x='........X.......', m='x.o.x.o.x.o.x.o.')
    d.pat(1, 1, k='X.....x.x...X...', s='........X.......', x='........X...x...', m='x.o.x.o.x.o.x...')
    d.pat(2, 1, k='X.....x.x.....x.', s='........X.......', x='........X.......', m='x.o.x.o.x.o.x.o.')
    d.pat(3, 1, k='X.....x.x...X...', s='........X.......', x='........X...X...', m='x.o.x.o.x.o.x...', t='..........x.....')
    d.pat(4, 1, k='X.....x.x..x..x.', K='X.........x.....', s='........X.......', x='........X.......', m='xgogxgogxgogxgog', h='..x...x...x...x.')
    d.pat(5, 1, k='X.....x.x...X...', K='X.........x.....', s='........X.....g.', x='........X...x...', m='xgogxgogxgogx...', h='..x...x...x.....')
    d.pat(6, 1, k='X.....x.x..x..x.', K='X.........x.....', s='........X.......', x='........X.......', m='xgogxgogxgogxgog', h='..x...x...x...x.')
    d.pat(7, 1, k='X.....x.x...X...', K='X.........x.....', s='........X.......', x='........X...X...', m='xgogxgogx.......', t='..........xx....', T='...........x....')
    d.pat(8, 3, K='X...x.x.X...x.x.', s='....X..x....X..x', r='x.o.x.o.x.o.x.o.', m='..x...x...x...x.', T='........o.......')
    d.pat(11, 1, K='X...x...X.......', s='x.x.x.xxX.......', t='.x.x.x..........', x='........X.......', k='........X.......')
    d.pat(12, 1, k='X.....x.x..x..x.', K='X.....x...x.....', s='........X.......', x='........X.......', m='xoxoxoxoxoxoxoxo', r='x...x...x...x...')
    d.pat(13, 1, k='X.....x.x...X...', K='X.....x...x.....', s='........X.....gx', x='........X...x...', m='xoxoxoxoxoxoxoxo', r='x...x...x...x...')
    d.pat(14, 1, k='X.....x.x..x..x.', K='X.....x...x.....', s='........X.......', x='........X.......', m='xoxoxoxoxoxoxoxo', r='x...x...x...x...')
    d.pat(15, 1, k='X.....x.x.......', K='X.....x...x.....', s='........X...xxxX', x='........X.......', m='xoxoxoxox.......', t='............x...', T='.............x..')
    d.hit(0, 0, 'splash', .6, pan=.3).hit(8, 0, 'c', .8, pan=.2, gain=-1).hit(12, 0, 'c', .9, pan=-.2)
    return s


def sting():
    """Boots, boots, one proud chord, and the end curls up."""
    s = Song('kozak', bpm=104, beats=4, seconds=1.5, key=KEY, lufs=-12.5)
    s.space(main='spring', room='room')
    a = s.track('guitar', 'guitar_twang', level=0, pan=-.15, rev=.25, fx=[drive(1.8, .5)])
    a.seq(0, 'D4/.25!* F4/.25 G#4/.25! A4/.5!', 1.0)
    k = s.track('kobza', 'kobza', level=-2, pan=.25, rev=.12, space='room')
    k.seq(0, 'D5/.25!* F5/.25 G#5/.25! A5/.5!', .95)
    k.strum(0, 1, ['D3', 'A3', 'D4', 'F4', 'A4'], 1.0, .9, spread=.012, rel=.4)
    c = s.track('curl', 'curl', level=0, rev=.3, human=(0, 0), fx=[drive(1.8, .5)])
    c.note(0, 1.0, 'D4', 1.35, 1.0, up=24, wob=1.4)
    b = s.track('bass', 'electric_bass', level=-3, rev=0, tone=1.4)
    b.note(0, 0, 'D2', .4, .9).note(0, 1, 'D2', 1.2, 1)
    h = s.track('hey', 'hey', level=-1, rev=.2, human=(0, 0))
    h.note(0, 1, ['D3', 'A3', 'D4'], .4, 1.0)
    d = s.drums(level=-1.5, rev=.12, space='room')
    d.hit(0, 0, 'boots', .9).hit(0, .5, 'boots', .8).hit(0, 1, 'boots', 1.0).hit(0, 1, 'claps_crowd', .9).hit(0, 1, 'splash', .6).hit(0, 0, 'tambourine', .8, gain=2).hit(0, .5, 'tambourine', .7, gain=2)
    return s


def react():
    """Boi-oi-oing. Hey!"""
    s = Song('kozak', bpm=104, beats=4, seconds=.9, key=KEY, lufs=-14)
    s.space(main='room')
    b = s.track('boing', 'boing', level=0, rev=.12, human=(0, 0))
    b.note(0, 0, 'D2', .95, 1.0, rate=8.5, lo=5, hi=16)
    h = s.track('hey', 'hey', level=0, rev=.16, human=(0, 0))
    h.note(0, .86, ['D3', 'A3', 'D4'], .4, 1.0, length=.28)
    d = s.drums(level=-3, rev=.10, human=(0, 0))
    d.hit(0, .88, 'boots', .9).hit(0, .88, 'claps_crowd', .5)
    return s
