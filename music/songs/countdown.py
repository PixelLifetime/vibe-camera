"""Countdown: a brass band that got invited to a rave, five minutes to midnight, forever.
A  brass hook over house drums   A2  synth and bells double it, the crowd claps   B  everybody links arms   C  ten beeps, a roll, a held breath   D  fireworks
"""
from kit import *

KEY = 'C major'
A = 'C | F | Am7 | G'
B = 'F | G | Am7 | Em7 G'
C = 'Fmaj7 | G7sus4 | G7sus4 | G7'
D = 'C | F | Am7 | Dm7 G7sus4'

HOOK = '''G4/.75! E4/.75 C4/.5* r/.5 D4/.5* E4/.5* G4/.5* | A4/.75! F4/.75 C4/.5* r/.5 D4/.5* F4/.5* A4/.5* |
          C5/.75! A4/.75 E4/.5* r/.5 G4/.5* A4/.5* C5/.5* | B4/.75! G4/.75 D4/.5* r/.5 G4/.5!* G4/.5!* r/.5'''
HOOK2 = '''G4/.75! E4/.75 C4/.5* r/.5 D4/.5* E4/.5* G4/.5* | A4/.75! F4/.75 C4/.5* r/.5 D4/.5* F4/.5* A4/.5* |
           C5/.75! A4/.75 E4/.5* r/.5 G4/.5* C5/.5* D5/.5* | D5/.75! C5/.75 A4/.5* G4/.5* A4/.5* C5/1!'''
ARMS = '''A4/1.5! ~G4/.5 ~F4/1 C5/1! | B4/1.5! ~A4/.5 ~G4/1.5 r/.5 | C5/1.5! ~B4/.5 ~A4/1 E5/1! | D5/1! ~B4/1 ~G4/1 r/1'''
ARMS2 = '''F4/1.5! ~E4/.5 ~C4/1 A4/1! | G4/1.5! ~F4/.5 ~D4/1.5 r/.5 | E4/1.5! ~G4/.5 ~E4/1 C5/1! | B4/1! ~G4/1 ~D4/1 r/1'''


def voiced(tr_, bar0, text, harm, vel, tr=0, n=3, under=.62, **kw):
    """Block harmony: the tune on top, the nearest chord tones close underneath."""
    s = tr_.song
    k = len(tr_.ev)
    tr_.seq(bar0, text, vel, tr=tr, **kw)
    for e in list(tr_.ev[k:]):
        c = [q for q in harm if q[0] * s.beats + q[1] <= e['t'] + .01][-1][2]
        r, iv, _ = parse_chord(c)
        cp = {(r + i) % 12 for i in iv[:4]}
        top, low = e['p'][0], []
        m = top - 3
        while len(low) < n - 1:
            if int(m) % 12 in cp:
                low.append(m)
                m -= 2
            m -= 1
        tr_.ev.append({**e, 'p': low, 'v': e['v'] * under, 'slur': False})


@phrase_inst
def party_horn(ph, rng, a=.012, r=.04, scoop=5.0):
    """Paper blow-out: a reed that is all edge, unrolling as it goes."""
    f, A_, l = curves(ph, rng, glide=.03, a=a, r=r, dip=.4, vib=30, vib_rate=13, vib_delay=.03, scoop=scoop, scoop_t=.05, drift_c=25)
    n = len(f)
    x = osc('pulse12', f, cut=9000, res=.8, poles=2) * A_ + noise(n, rng, 1500, 7000) * A_ * .10
    return body(shape_sat(x * 1.6, 2.2, .3), ((1150, 11, 2.2), (2400, 8, 2.5), (3900, 5, 3)), hpf=420, lpf=6500)


@sound
def firework(vel, rng, whistle_=.45, crackle=1.0, length=2.0):
    """Whistle up, thud, then crackle falling slowly."""
    n = ns(length)
    t = tt(n)
    x = np.zeros((n, 2))
    if whistle_:
        m = ns(whistle_)
        u = tt(m) / whistle_
        x[:m] += pan2(np.sin(TWO_PI * np.cumsum(700 + 1900 * u ** .8 + 25 * np.sin(TWO_PI * 30 * tt(m))) / SR) * np.sin(np.pi * u ** 1.4) ** .6 * .28, -.2)
    k = ns(whistle_) if whistle_ else 0
    q = n - k
    tq = tt(q)
    b = np.sin(TWO_PI * np.cumsum(75 * (1 + 2.2 * np.exp(-tq / .025))) / SR) * np.exp(-tq / .16) + noise(q, rng, 200, 2600) * np.exp(-tq / .05) * .9
    x[k:] += pan2(shape_sat(b, 2.0, .1), 0) * .8
    for _ in range(int(70 * crackle)):
        d = .08 + abs(rng.normal(0, .42))
        i = k + ns(d)
        m = ns(.018)
        if i + m < n:
            x[i:i + m] += pan2(noise(m, rng, 2200, 9000) * np.exp(-tt(m) / rng.uniform(.0012, .004)), rng.uniform(-.9, .9)) * rng.uniform(.5, 1.9) * math.exp(-d / .8)
    return x * vel * gate(n, length - .15, .15)[:, None]


@sound
def cheer(vel, rng, length=1.6, people=14):
    """A room full of friends: 'wooo'."""
    n = ns(length)
    t = tt(n)
    out = np.zeros((n, 2))
    for _ in range(people):
        f0 = 2 ** rng.uniform(-.75, .85) * 330
        st = abs(rng.normal(0, .10))
        ln = rng.uniform(.55, .95) * length
        u = np.clip((t - st) / ln, 0, 1)
        f = f0 * (1 + rng.uniform(.25, .6) * np.sin(np.pi * u ** .8)) * (1 + .012 * drift(n, rng, 8))
        e = np.sin(np.pi * u ** .55) ** .8
        y = osc('glottal', f, cut=6000, poles=2) * e + noise(n, rng, 700, 4500) * e * .10
        k = rng.uniform(.9, 1.15)
        out += pan2(body(y, ((430 * k, 12, 4), (900 * k, 9, 4), (2700 * k, 9, 4)), hpf=200, lpf=6000), rng.uniform(-.9, .9))
    return out * vel / people ** .5


@sound
def beep(vel, rng, f=1046, length=.11):
    n = ns(length + .05)
    x = osc('square', f, n, cut=4200, poles=2) * .6 + np.sin(TWO_PI * f * 2 * tt(n)) * .3
    return x * adsr(n, length, .002, .08, .7, .03) * vel


def loop():
    s = Song('countdown', bpm=128, beats=4, bars=20, key=KEY, title='Countdown', swing=.54, swing_unit=.25)
    s.space(main='plate', room='studio')
    s.delay(time=.75, fb=.3)
    s.master(thr=-17, ratio=2.2, drive=1.25, eq=((320, -2, .9), (5000, 1, .7)))
    for b, n_ in ((0, 'A'), (4, 'A2'), (8, 'B'), (12, 'C'), (16, 'D')):
        s.section(b, n_)
    ha, ha2, hb, hc, hd = (s.harmony(x, i * 4) for i, x in enumerate((A, D, B, C, D)))
    full = ha + ha2 + hb + hc + hd

    br = s.track('brass', 'brass', level=0, rev=.14, role='lead', voices=4, hard=1.1, r=.06)
    tp = s.track('trumpet', 'trumpet', level=-1, pan=-.12, rev=.16, role='lead', r=.05, fx=[eq((2600, -2, 1.2))])
    ld = s.track('lead', 'lead_synth', level=-3, rev=.18, dly=.15, role='lead', shape='saw', cut=4200, voices=5, spread=14, vib=8, glide=.02, duck=.2)
    bel = s.track('bells', 'glockenspiel', level=-6, pan=.2, rev=.26, dly=.12)
    tub = s.track('tubular', 'tubular_bell', level=-9, pan=-.2, rev=.3)
    pno = s.track('piano', 'piano', level=-6, pan=-.15, rev=.12, space='room', duck=.25, bright=6500, fx=[comp(-14, 3, .004, .1), widen(12, .5)])
    saw = s.track('stabs', 'supersaw', level=-8.5, rev=.18, duck=.45, cut=6000, d=.3, s=.35, r=.10, spread=20)
    cho = s.track('choir', 'choir', level=-2, rev=.26, role='lead', vowel='o', voices=8, a=.04, r=.14, duck=.15)
    bass = s.track('bass', 'synth_bass', level=-1.5, rev=0, role='bass', duck=.35, cut=520, env=2.4, decay=.12, sub=.5, shape='saw')
    ph_ = s.track('party_horn', 'party_horn', level=-5, pan=.35, rev=.14)
    d = s.drums(level=0, rev=.08, space='room', human=(2, .05))
    d.voice('k', 'kick_house', gain=1).voice('x', gain=0).voice('h', gain=0, pan=.2).voice('o', gain=1, pan=.2, decay=.10).voice('s', 'snare', gain=-1, f=210)
    d.voice('q', 'claps_crowd', gain=0).voice('l', 'sleigh', gain=1, pan=-.3).voice('m', gain=0, pan=-.35).voice('z', 'beep', gain=0).voice('w', 'woodblock', gain=1, pan=.3, f=1046)
    fx_ = s.drums('fx', level=-7, rev=.22, role='fx')

    # the hook
    voiced(br, 0, HOOK, ha, .85, under=.5)
    tp.seq(0, HOOK, .85)
    tp.seq(16, HOOK2, .8, tr=12)
    voiced(br, 4, HOOK2, ha2, .88)
    voiced(br, 16, HOOK2, hd, 1.0)
    ld.seq(4, HOOK2, .75, tr=12)
    ld.seq(16, HOOK2, .95, tr=12)
    ld.seq(16, HOOK2, .6)
    bel.seq(4, HOOK2, .8, tr=24)
    bel.seq(0, 'r/2 r/.5 E6/.25 G6/.25 C7/.5 r/.5 | r/4 | r/2 r/.5 E6/.25 G6/.25 A6/.5 r/.5 | r/3 D6/.25 G6/.25 B6/.25 D7/.25', .75)
    bel.seq(16, 'C7/.5! G6 E6 G6 C7 G6 E6 G6 | C7/.5! A6 F6 A6 C7 A6 F6 A6 | C7/.5! A6 E6 A6 C7 A6 E6 A6 | C7/.5! A6 F6 A6 B6 G6 D6 G6', .62)
    ph_.seq(3, 'r/3.25 G4/.5!', .9)
    for b, p in ((1, 'C5'), (5, 'C5'), (17, 'C5'), (18, 'E5')):          # a toot in the hole of the tune
        ph_.note(b, 2, p, .34, .8)
    ph_.seq(7, 'r/3 r/.5 C5/.5!', .5)

    # B: arms round shoulders
    cho.seq(8, ARMS, .9, leg=.98)
    cho.seq(8, ARMS2, .5, leg=.98)
    ld.seq(8, ARMS, .7, leg=.98, cut=2600)
    bel.seq(8, 'r/2 F6/.5 A6/.5 C7/1 | r/2 r/.5 G6/.5 B6/.5 D7/.5 | r/2 E6/.5 A6/.5 C7/1 | r/3 G6/.25 A6/.25 B6/.25 D7/.25', .7)
    for b, p in ((8, 'C5'), (9, 'D5'), (10, 'C5'), (11, 'B4')):
        tub.note(b, 0, p, 3, .8)

    # C: the count. Ten beeps, then a breath
    lad = ('G5', 'A5', 'B5', 'C6', 'D6', 'E6', 'F6', 'G6', 'A6', 'B6')
    for i in range(10):
        b, q = 13 + (1 + i) // 4, (1 + i) % 4
        d.hit(b, q, 'z', .7 + .03 * i, f=hz(lad[i]) / 2)
        bel.note(b, q, note(lad[i]), .4, .7 + .03 * i)
        tub.note(b, q, note(lad[i]) - 12, .5, .55 + .04 * i)
    voiced(br, 12, 'A4/1.5! ~G4/.5 ~E4/1.5 r/.5', hc, .7)
    cho.seq(12, 'C5/3.8 r/.2 | D5/3.8 r/.2 | D5/3.8 r/.2 | F5/2.6 r/1.4', .7, dyn=(.8, 1.3))
    for b, ps, ln in ((12, ('A3', 'C4', 'E4'), 3.8), (13, ('G3', 'C4', 'F4'), 3.8), (14, ('G3', 'C4', 'F4'), 3.8), (15, ('G3', 'B3', 'F4'), 2.7)):
        saw.note(b, 0, ps, ln, .5 + .1 * (b - 12), a=.05, s=.9)

    # piano house and stabs
    prev = None
    for bar_, beat, c, dur in full:
        prev = chord(c, 'E4', prev, 4 if '7' in c else 3)
        v = prev + [prev[0] + 12]
        if 8 <= bar_ < 12 or 4 <= bar_ < 8 or bar_ >= 16:
            for q, ln, vel in ((0, .6, .8), (.75, .3, .6), (1.5, .4, .75), (2.5, .4, .7), (3.25, .3, .6), (3.5, .4, .7)):
                if beat <= q < beat + dur:
                    pno.note(bar_, q, v, ln, vel)
        if bar_ < 4 or bar_ >= 16:
            for q in (.5, 1.5, 2.5, 3.5):
                if beat <= q < beat + dur:
                    saw.note(bar_, q, chord(c, 'G3', None, 3), .22, .75)

    # bass
    for i, (bar_, beat, c, dur) in enumerate(full):
        b = bassnote(c, 'E2') if c[0] != 'C' else 36
        if bar_ < 8 or bar_ >= 16:          # off-beat pump with an octave skip
            for q, o, ln, vel in ((.5, 0, .3, .95), (1.5, 0, .3, .9), (1.75, 12, .18, .6), (2.5, 0, .3, .95), (3.25, 12, .18, .6), (3.5, 0, .3, .9)):
                if beat <= q < beat + dur:
                    bass.note(bar_, q, b + o, ln, vel)
        elif bar_ < 12:
            for q, o, ln, vel in ((0, 0, .7, .9), (.75, 0, .2, .6), (1.5, 12, .4, .7), (2, 0, .7, .85), (2.75, 0, .2, .6), (3.5, 7 if b < 41 else -5, .4, .7)):
                if beat <= q < beat + dur:
                    bass.note(bar_, q, b + o, ln, vel)
    for b in (3, 19):                       # climb back to the top of the tune
        bass.note(b, 3, 'A2', .18, .7).note(b, 3.75, 'B2', .2, .85)
    for q in np.arange(0, 11, .5):
        bass.note(13, q, 'G1' if q % 1 == 0 else 'G2', .3, .45 + .045 * q)

    # drums
    kk = 'x...x...x...x...'
    d.pat(0, 4, k=kk, x='....x.......x...', h='x.o.x.o.x.o.x.oo', o='..x...x...x...x.', l='x.o.x.o.x.o.x.o.')
    d.pat(3, 1, s='..........x.x...', q='..........x.x...')
    d.pat(4, 4, k=kk, x='....x.......x...', h='xoxoxoxoxoxoxoxo', o='..x...x...x...x.', q='....x.......x..x', m='x.gox.gox.gox.go')
    d.pat(7, 1, s='............xxXX')
    d.pat(8, 4, k=kk, q='....x.......x...', h='..x...x...x...xo', l='x.o.x.o.x.o.x.o.', m='....x.......x...')
    d.pat(11, 1, s='........x..x..x.')
    d.pat(12, 1, k='x...............', l='x...o...x...o...')
    d.pat(13, 1, w='x...x...x...x...', k='x...x...x...x...', s='....x.......x...', vel=.55)
    d.pat(14, 1, w='x...x...x...x...', k='x...x...x...x...', s='x.x.x.x.x.x.x.x.', vel=.65)
    d.pat(15, 1, w='x...x...x.......', k='x.x.x.x.x.......', s='xxxxxxxxxxxx....', vel=.8)
    d.pat(16, 4, k=kk, x='....X.......X...', h='xoxoxoxoxoxoxoxo', o='..X...X...X...X.', q='....x..x....x..x', m='x.gox.gox.gox.go', l='x.o.x.o.x.o.x.o.')
    d.pat(19, 1, s='........x.x.xxXX')
    d.hit(0, 0, 'c', .8, pan=.3).hit(4, 0, 'c', .7, pan=-.3).hit(8, 0, 'c', .8, pan=.3).hit(12, 0, 'c', .6, pan=-.3).hit(16, 0, 'c', 1.0, pan=.3).hit(18, 0, 'c', .6, pan=-.3)
    fx_.hit(16, 0, 'riser', 1.0, end=True, length=3.4, gain=1).hit(16, 0, 'firework', 1.0, whistle_=0, gain=4).hit(16, 0, 'cheer', 1.0, length=2.2, gain=3)
    fx_.hit(17, 2.05, 'firework', .8, pan=-.6, gain=-2).hit(18, 2.05, 'firework', .7, pan=.6, gain=-3).hit(7, 3, 'cheer', .6, length=1.0, gain=-3).hit(0, 0, 'cheer', .6, length=1.4, gain=-4)
    fx_.hit(8, 0, 'reverse_cymbal', .8, end=True).hit(0, 0, 'reverse_cymbal', .7, end=True)
    return s


def sting():
    """Three, two, one: beep, beep, and the band jumps out of the cake."""
    s = Song('countdown', bpm=128, beats=4, seconds=1.75, key=KEY, lufs=-12.5)
    s.space(main='plate')
    d = s.drums(level=0, rev=.15, human=(0, .02))
    d.hit(0, 0, 'beep', .8, f=784, gain=1).hit(0, .75, 'beep', .85, f=784, gain=1).hit(0, 1.5, 'k', 1).hit(0, 1.5, 'c', .9).hit(0, 1.5, 'clap', .9)
    d.hit(0, 1.5, 'firework', 1.0, whistle_=0, length=1.0, gain=3).hit(0, 1.5, 'cheer', .9, length=1.1, gain=2)
    b = s.track('brass', 'brass', level=0, rev=.2, hard=1.3)
    b.note(0, 1.5, ['C4', 'E4', 'G4', 'C5', 'E5'], .30, 1.0).note(0, 2.0, ['C4', 'E4', 'G4', 'C5', 'G5'], 1.4, 1.05)
    u = s.track('bass', 'synth_bass', level=-3, rev=0)
    u.note(0, 1.5, 'C2', 1.8, 1.0)
    g = s.track('bells', 'glockenspiel', level=-4, rev=.25)
    for i, p in enumerate(('C6', 'E6', 'G6', 'C7')):
        g.note(0, 2.0 + i * .125, p, 1, .8)
    return s


def react():
    """Party blower out, party blower back in, one small firework."""
    s = Song('countdown', bpm=128, beats=4, seconds=1.6, key=KEY, lufs=-14)
    s.space(main='studio')
    p = s.track('party_horn', 'party_horn', level=0, rev=.12)
    p.seq(0, 'G4/.55! ~A4/.35 ~D4/.18^', .95, leg=1)
    d = s.drums(level=-1, rev=.15)
    d.hit(0, 1.0, 'firework', 1.0, whistle_=.22, length=1.1, gain=2)
    return s
