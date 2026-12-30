"""Tree Topper: a big band squeezed in under the fir branches. Clarinet has the tune, brass answers with the mute in, then takes it out.
The band stops twice in every round so that one glass bauble can ring on the beat; it falls half a beat late every time. F major, all tunes are ours.
A  clarinet hook   A2  mutes answer, first bauble   B  open brass, clarinet runs   C  brass has the hook, clarinet on top, last bauble bounces
"""
from kit import *

KEY = 'F major'
A = 'F6 | F#dim7 | Gm7 | C7'
A2 = 'Am7 | D7b9 | Gm7 C7 | F6'
B = 'Bb6 | Bbm6 | F6/A | F6 | G9 | G9 | Gm7 | C7'
C = 'F6 | F#dim7 | Gm7 | C7 | Am7 D7b9 | Gm7 C7 | F6 D7 | G7 C7 C7 C7'

HOOK = '''A5/.5! C6/.5 A5/.5* F5/1! D5/.5 C5/.5* r/.5 | C5/.5! Eb5/.5 F#5/.5* A5/1! F#5/.5 Eb5/.5* r/.5 |
          G5/.5! Bb5/.5 G5/.5* D5/1! Bb4/.5 D5/.5* r/.5 | E5/.5! G5/.5 Bb5/.5* (Bb5)A5/1! G5/.5* r/1 |
          C6/.5! A5/.5 G5/.5* E5/1! G5/.5 A5/.5* r/.5 | C6/.5! A5/.5 F#5/.5* Eb5/1! D5/.5 F#5/.5* r/.5 |
          G5/.5! Bb5/.5 D6/.5* (D6)C6/1! Bb5/.5 G5/.5* E5/.5* | F5/.5!* r/.5 F5/.5!* r/2.5'''
SHOUT = '''F5/1.5! D5/.5* r/.5 F5/.5* G5/1! | F5/1.5! Db5/.5* r/.5 F5/.5* G5/1! | C5/.5* F5/.5!* r/.5 A5/1.5! G5/.5* F5/.5* | D5/1.5!^ r/2.5 |
           D5/1.5! B4/.5* r/.5 D5/.5* F5/1! | A5/1.5! G5/.5* r/.5 F5/.5* D5/1! | D5/.5* G5/.5!* r/.5 Bb5/1.5! A5/.5* G5/.5* | E5/.5!* r/.5 G5/.5!* r/2.5'''
BRASSHOOK = '''A4/.5! C5/.5 A4/.5* F4/1! D4/.5 C4/.5* r/.5 | C4/.5! Eb4/.5 F#4/.5* A4/1! F#4/.5 Eb4/.5* r/.5 |
               G4/.5! Bb4/.5 G4/.5* D4/1! Bb3/.5 D4/.5* r/.5 | E4/.5! G4/.5 Bb4/.5* A4/1! G4/.5* r/1 |
               C5/.5! A4/.5 G4/.5* E4/.5!* F#4/.5! A4/.5 Eb5/.5* C5/.5* | D5/.5! Bb4/.5 G4/.5* Bb4/.5!* C5/.5! E5/.5 Bb4/.5* G4/.5* |
               A4/.5! C5/.5 A4/.5* F4/.5!* F#4/.5! A4/.5 C5/.5* Eb5/.5* | D5/.5!* r/.5 C5/.5!* r/2.5'''
WALK = '''F2/1! A2 C3! D3 | F#2! A2 C3! Eb3 | G2! Bb2 D3! Bb2 | C3! E3 G2! G#2 | A2! C3 E3! Eb3 | D3! C3 A2! F#2 | G2! Bb2 C3! E2 | F2/.5!* r/.5 F2/.5!* r/2.5 |
          Bb2/1! D3 F3! D3 | Bb2! Db3 F3! Bb2 | A2! C3 F3! C3 | D3! C3 A2! F#2 | G2! B2 D3! F3 | G3! F3 D3! B2 | Bb2! A2 G2! D3 | C3/.5!* r/.5 C3/.5!* r/2.5 |
          F3/1! E3 D3! C3 | F#2! A2 C3! A2 | G2! D3 Bb2! G2 | C3! D3 E3! G2 | A2! C3 D3! F#2 | G2! Bb2 C3! E3 | F3! C3 D3! F#2 | G2/.5!* r/.5 C3/.5!* r/1.5 E2/1!'''


@phrase_inst
def licorice(ph, rng, vib=15, breath=.045, a=.018, r=.06, dip=.38, glide=.035, scoop=.6, edge=1.0):
    """Swing clarinet: hollow low, round at the top, leans into the note from below."""
    f, A_, l = curves(ph, rng, glide=glide, a=a, r=r, dip=dip, dipw=.016, vib=vib, vib_rate=5.4, vib_delay=.16, scoop=scoop, scoop_t=.035, accent=.2)
    x = osc((1, .06, .55, .11, .34, .13, .20, .10, .10, .06, .05), f, cut=np.minimum(f * (2.4 + 7.5 * A_ * edge), 11000), res=.75, poles=2) * A_ * (1 + .09 * l)
    return body(shape_sat(x, 1.2, .08) + noise(len(f), rng, 1500, 6500) * A_ * breath, ((1450, 4, 1.5), (3000, 4, 2)), hpf=150, lpf=7500)


@sound
def bauble(vel, rng, f=1760, bounces=0):
    """Thin glass, a wire loop, a wooden floor. It does not break."""
    n = ns(1.5)
    out = np.zeros(n)
    t0, gap, v = 0.0, .17, 1.0
    for b in range(bounces + 1):
        k = ns(t0)
        m = n - k
        if m < 2000:
            break
        g = f * (1 + .012 * b)
        y = modal(g * np.array([1, 1.006, 2.41, 3.87, 5.6]), [1, .5, .45, .28, .12], np.array([1.3, 1.1, .7, .4, .2]) * (.55 if b < bounces else 1), m)
        y[:300] += noise(300, rng, 2500, 9000) * np.exp(-tt(300) / .0012) * .5
        out[k:] += y * v
        t0, gap, v = t0 + gap, gap * .72, v * .78
    return out * vel * gate(n, 1.35, .12)


@sound
def zing(vel, rng, length=.42):
    """Every light on the string at once: a crackle and a run up the glass."""
    n = ns(length + .5)
    t = tt(n)
    out = np.zeros((n, 2))
    for i, p in enumerate((1396.9, 1760, 2093, 2349.3, 2793.8, 3520, 4186)):
        k = ns(i * length / 9)
        m = n - k
        out[k:] += pan2(modal([p, p * 2.32], [1, .3], [.6, .3], m) * (.6 + .06 * i), .8 * math.sin(i * 2.1))
    buzz = osc('saw', np.full(n, 120.0), cut=9000, poles=2) * (rng.uniform(0, 1, n // 480 + 1).repeat(480)[:n] > .45) * np.exp(-t / .10)
    return (out + pan2(hp(buzz, 1200) * .9, 0)) * vel * gate(n, n / SR - .1, .1)[:, None]


def loop():
    s = Song('tree', bpm=164, beats=4, bars=24, key=KEY, title='Tree Topper', swing=.63, swing_unit=.5)
    s.space(main='studio', room='room', far='hall')
    s.master(thr=-16, ratio=2.0, drive=1.15, eq=((300, -1.5, .9), (2800, -1, .9), (8500, 2, .7)))
    for b, n_ in ((0, 'A'), (4, 'A2'), (8, 'B'), (12, 'B2'), (16, 'C'), (20, 'C2')):
        s.section(b, n_)
    full = s.harmony(A, 0) + s.harmony(A2, 4) + s.harmony(B, 8) + s.harmony(C, 16)

    cl = s.track('clarinet', 'licorice', level=0, pan=-.12, rev=.18, role='lead', early=.010)
    tp = s.track('trumpet', 'trumpet', level=0, pan=.10, rev=.16, role='lead', vib=24, scoop=.8)
    br = s.track('brass', 'brass', level=-4, pan=.14, rev=.14, voices=3, width=.8)
    mu = s.track('mutes', 'muted_trumpet', level=-5, pan=.36, rev=.16, scoop=1.4, fx=[eq((1700, -3, 1.2))])
    cel = s.track('celesta', 'celesta', level=-7, pan=-.40, rev=.25)
    gtr = s.track('guitar', 'guitar_steel', level=-11, pan=-.32, rev=.06, space='room', rel=.03)
    bass = s.track('bass', 'upright_bass', level=-1, rev=.04, space='room', role='bass', fx=[drive(1.9, .55)])
    d = s.drums(level=-4, rev=.10, space='room')
    d.voice('b', 'brush_hit', gain=0, pan=.05).voice('u', 'brush_swirl', gain=1, length=.34).voice('k', 'kick', gain=-2, f0=58, decay=.09).voice('h', gain=0, pan=-.25).voice('r', gain=1, pan=.28, bell=.3)
    d.voice('j', 'sleigh', gain=1, pan=.42).voice('s', 'snare', gain=-1, wires=1.1, decay=.10)
    g = s.drums('bauble', level=-4, rev=.45, space='far', role='lead', human=(0, 0), swing=False)
    fx_ = s.drums('fx', level=-15, rev=.3, role='fx')

    def section_(line, bar_, vel, tr=0, low=3):
        """The brass section under a lead line: the next chord notes below each note of the tune."""
        n0 = len(tp.ev)
        tp.seq(bar_, line, vel, tr=tr)
        for e in tp.ev[n0:]:
            if e['kw'].get('_raw') or e['kw'].get('_fall') and e['slur']:
                continue
            c = s.chord_at(e['t'])
            r, iv, _ = parse_chord(c)
            pcs = {(r + i) % 12 for i in iv}
            under, p = [], int(e['p'][0]) - 1
            while len(under) < low and p > 50:
                if p % 12 in pcs and int(e['p'][0]) - p > 1 and (not under or under[-1] - p > 1):
                    under.append(p)
                p -= 1
            br.note(0, e['t'], under, e['d'], e['v'] * .92, **({'_fall': 1} if e['kw'].get('_fall') else {}))

    cl.seq(0, HOOK, .85)
    # A2: mutes fill the holes that the clarinet leaves
    mu.seq(4, '''r/3 G4+C5+E5/.5!* E4+A4+C5/.5* | r/3 F#4+A4+C5/.5!* F#4+C5+Eb5/.5* | r/4 | A4+C5+F5/.5!* r/.5 A4+D5+F5/.5!* r/2.5''', .85)
    mu.seq(2, 'r/3 F4+Bb4+D5/1!^ | r/2.5 E4+Bb4+C5/.5* E4+Bb4+D5/1!^', .7)
    # B: mutes out
    section_(SHOUT, 8, .9)
    cl.seq(11, 'r/1.5 C5/.5 D5/.5 F5/.5 A5/.5 C6/.5', .75)
    cl.seq(12, 'r/3.5 G5/.25 A5/.25 | B5/1!% r/3 | r/3.5 F5/.5 | r/4', .7)
    # C: brass low with the hook, clarinet plays round it
    section_(BRASSHOOK, 16, .9, tr=0)
    cl.seq(16, '''r/2.5 F5/.5 A5/.5 C6/.5 | D6/1.5!% C6/.5* r/1 A5/.5 C6/.5 | Bb5/1.5!% G5/.5* r/1 G5/.5 Bb5/.5 | C6/.5! D6/.5 E6/.5* C6/1! Bb5/.5 G5/.5 E5/.5 |
                  A5/1.5!% G5/.5* F#5/.5! A5/.5 C6/.5* Eb6/.5* | D6/1.5!% Bb5/.5* C6/.5! E6/.5 D6/.5* Bb5/.5* | F5/.5! A5/.5 C6/.5* D6/.5!* F#5/.5! A5/.5 C6/.5* Eb6/.5* | F6/.5!* r/.5 E6/.5!* r/2.5''', .8)
    # celesta: icing
    cel.seq(0, 'r/3.5 F6/.25 A6/.25 | r/4 | r/3.5 D6/.25 G6/.25 | r/3 E6/.333 G6/.333 Bb6/.334', .7)
    cel.seq(8, 'D6+F6/.5* r/1.5 r/.5 D6+G6/.5* r/1 | Db6+F6/.5* r/1.5 r/.5 Db6+G6/.5* r/1 | r/4 | r/4 | B5+F6/.5* r/1.5 r/.5 A5+D6/.5* r/1 | B5+F6/.5* r/1.5 r/.5 B5+G6/.5* r/1', .6)
    cel.seq(16, 'r/3.5 F6/.25 A6/.25 | r/3.5 F#6/.25 A6/.25 | r/3.5 D6/.25 G6/.25 | r/4', .65)

    bass.seq(0, WALK, .82, leg=.86)
    prev = None
    for bar_, beat, c, dur in full:
        prev = chord(c, 'A3', prev, 3)
        for q in range(int(dur)):
            b = beat + q
            if bar_ in (7, 15, 23) and b > 1:
                continue
            gtr.strum(bar_, b, prev, .16, .75 if b % 2 == 1 else .55, spread=.004)

    # the bauble: it should have been on beat three
    g.hit(7, 2.5, 'bauble', .9, f=1760, pan=.25).hit(15, 2.5, 'bauble', .95, f=2093, pan=-.25).hit(23, 1.98 + .5, 'bauble', .95, f=1568, bounces=5, pan=.1)

    # brushes; sticks from B on
    for b in list(range(0, 7)):
        d.pat(b, 1, b='x.xxx.xx' if b % 2 == 0 else 'x.xxx.xo', u='x...x...', h='..x...x.', k='x...o...', vel=.75)
        if b >= 4:
            d.pat(b, 1, j='..x...x.')
    d.pat(7, 1, b='X.X.....', k='X.X.....', j='..x.....')
    d.pat(7, 1, b='.......x', h='......x.')
    for b in list(range(8, 15)):
        d.pat(b, 1, r='x.xxx.xx', s='..X..gX.' if b % 2 == 0 else '..X.g.X.', h='..x...x.', k='x..ox...', j='..x...x.', vel=.78)
    d.pat(15, 1, s='X.X.....', k='X.X.....', c='..o.....')
    d.pat(15, 1, s='......xX', vel=.6)
    for b in list(range(16, 23)):
        d.pat(b, 1, r='x.xxx.xx', s='..X..gXg' if b % 2 == 0 else '.gX.g.X.', h='..x...x.', k='x.x.x.x.', j='x.X.x.X.', vel=.8)
    d.pat(23, 1, s='X.X.....', k='X.X.....', c='..o.....')
    d.hit(23, 3, 's', .5).hit(23, 3.5, 's', .75).hit(23, 3, 'k', .7).hit(23, 3, 'j', .7)
    d.hit(8, 0, 'c', .7, pan=.3).hit(16, 0, 'c', .7, pan=-.3).hit(0, 0, 'splash', .5, pan=.3)
    fx_.hit(8, 0, 'whoosh', .6, end=True, length=.4)
    return s


def sting():
    """Clarinet up the ladder, the whole band, and one bauble, late."""
    s = Song('tree', bpm=164, beats=4, seconds=1.5, key=KEY, lufs=-12.5, swing=.63)
    s.space(main='studio')
    c = s.track('clarinet', 'licorice', level=0, pan=-.12, rev=.18)
    c.seq(0, 'C5/.333! ~D5/.333 ~F5/.334 ~A5/.333 ~C6/.333 ~D6/.334 F6/1.1!', .95)
    t = s.track('trumpet', 'trumpet', level=-1, pan=.1, rev=.16)
    t.seq(0, 'r/1 E5/.5!* r/.5 A5/1.0!^', 1.0)
    b = s.track('brass', 'brass', level=-1, pan=.15, rev=.15, voices=4)
    b.seq(0, 'r/1 Bb3+E4+G4+C5/.5!* r/.5 A3+D4+F4+C5+F5/1.0!^', 1.0)
    u = s.track('bass', 'upright_bass', level=-3, rev=0, fx=[drive(1.9, .55)])
    u.seq(0, 'C3/.8! r/.2 G2/.5* r/.5 F2/1!', 1.0)
    d = s.drums(level=-3, rev=.14)
    d.hit(0, 0, 'sleigh', .8).hit(0, 1, 'snare', .8).hit(0, 1, 'k', .8).hit(0, 2, 'c', .9).hit(0, 2, 'k', 1).hit(0, 2, 'sleigh', 1).hit(0, 1.5, 'snare', .5)
    d.hit(0, 3.15, 'bauble', .9, f=1760, gain=2)
    return s


def react():
    """Zing, and the brass section falls off its chairs."""
    s = Song('tree', bpm=164, beats=4, seconds=.9, key=KEY, lufs=-14)
    s.space(main='studio')
    d = s.drums(level=0, rev=.12, human=(0, 0))
    d.hit(0, 0, 'zing', 1.0, length=.24, gain=3).hit(0, .82, 'snare', .7, gain=-3)
    b = s.track('brass', 'brass', level=0, rev=.12, voices=4, glide=.10)
    for v, p0 in ((1.0, ('F4', 'A4', 'D5', 'F5')),):
        for i, (q, dq, k) in enumerate(((.82, .62, 0), (1.44, .16, -2), (1.60, .16, -5), (1.76, .16, -9), (1.92, .2, -14))):
            b.note(0, q, [note(p) + k for p in p0], dq, v * (1, .9, .7, .5, .3)[i], slur=i > 0)
    return s
