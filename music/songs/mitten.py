"""The Mitten: somebody lost it in the snow, and it is warm inside. A counting song: one bar of tiptoe tune, one bar of roll call. The roll call has
eight places, and every time one more animal answers from its own place: mouse, frog, hare, fox, wolf, boar, bear, always from the smallest to the
biggest. Whoever is in stays in and helps the band from then on. The leap in the tune gets wider with each guest. All tunes are ours.
A  mouse (piccolo), frog (guiro)   A2  hare (pizzicato), fox (clarinet)   B  D minor: wolf (horn), boar (trombone)   C  bear (tuba), all seven at once
D  one breath too many: it stretches, a gasp, everybody rolls out into the snow, and the mouse is alone again
"""
from kit import *
from kit import _brass, _membrane, _pipe

KEY = 'F major'
A = 'F | F | C7 | C7'
A2 = 'F | F | Gm7 C7 | F A7'
B = 'Dm | Dm A7 | Bb | C7'
C = 'F | F | F | Gm7 C7'
D = 'C7 | C7'

TIP = {0: 'F4/.5!* A4/.5* G4/.25 F4/.25 D4/.5* C4/.5!* r/.5 C5/.5!* A4/.5*',
       2: 'G4/.5!* Bb4/.5* A4/.25 G4/.25 E4/.5* C4/.5!* r/.5 E5/.5!* C5/.5*',
       4: 'A4/.5!* C5/.5* Bb4/.25 A4/.25 F4/.5* C4/.5!* r/.5 F5/.5!* C5/.5*',
       6: 'Bb4/.5!* D5/.5* C5/.25 Bb4/.25 G4/.5* E4/.5!* r/.5 G4/.5!* Bb4/.5*',
       8: 'D4/.5!* F4/.5* E4/.25 D4/.25 A3/.5* F3/.5!* r/.5 A4/.5!* D4/.5*',
       10: 'D4/.5!* F4/.5* G4/.25 F4/.25 D4/.5* Bb3/.5!* r/.5 D5/.5!* Bb4/.5*',
       12: 'F4/.5!* A4/.5* G4/.25 F4/.25 D4/.5* C4/.5!* r/.5 C5/.5!* A4/.5*'}
ALL = '''F5/.5! A5/.5 G5/.25 F5/.25 D5/.5 C5/.5! C5/.25 D5/.25 F5/.5! A5/.5 | Bb5/.5! D6/.5 C6/.25 Bb5/.25 G5/.5 E5/.5! C6/.25 Bb5/.25 G5/.5! E5/.5'''
FOX = {8: 'A4/1.5! ~G#4/.25 ~A4/.25 ~D5/.75 ~C5/.25 ~A4/.5 r/.5', 10: 'F4/1.5! ~E4/.25 ~F4/.25 ~Bb4/.75 ~A4/.25 ~F4/.5 r/.5', 12: 'C5/1.5! ~B4/.25 ~C5/.25 ~F5/.75 ~D5/.25 ~C5/.5 r/.5'}


@phrase_inst
def fagot(ph, rng, a=.016, r=.05, vib=10, glide=.028, scoop=.35, dip=.45):
    """A bassoon in felt slippers: double reed, long wooden nose, short notes."""
    f, A_, l = curves(ph, rng, glide=glide, a=a, r=r, dip=dip, dipw=.015, vib=vib, vib_rate=5.2, vib_delay=.2, scoop=scoop, scoop_t=.02, drift_c=4, accent=.30)
    n = len(f)
    x = osc('pulse17', f, cut=np.clip(f * (4 + 13 * A_), 300, 7000), res=.8, poles=2, phase=rng.uniform()) * A_ * (1 + .1 * l)
    x = shape_sat(x * 1.1, 1.5, .15) + noise(n, rng, 900, 3800) * A_ * (.03 + .18 * np.exp(-tt(n) / .012))
    return body(x, ((455, 10, 2.2), (1160, 10, 2.0), (2250, 7, 2.2), (260, -2, 1.2)), hpf=90, lpf=5000)


@phrase_inst
def fox(ph, rng, vib=12, breath=.04, a=.03, r=.07, dip=.26, glide=.07, scoop=1.2, edge=.9):
    """Sly clarinet: comes in from below, never quite lets go of a note."""
    f, A_, l = curves(ph, rng, glide=glide, a=a, r=r, dip=dip, dipw=.018, vib=vib, vib_rate=5.1, vib_delay=.2, scoop=scoop, scoop_t=.05, accent=.2)
    x = osc((1, .05, .60, .09, .38, .13, .24, .11, .13, .08, .07), f, cut=np.minimum(f * (2.3 + 8 * A_ * edge), 10000), res=.8, poles=2) * A_ * (1 + .08 * l)
    return body(shape_sat(x, 1.3, .08) + noise(len(f), rng, 1500, 6500) * A_ * breath, ((1500, 5, 1.5), (3000, 3, 2)), hpf=150, lpf=7000)


@phrase_inst
def piccolo(ph, rng, vib=12, breath=.05, a=.012, r=.05, dip=.4, glide=.012, chiff=.25):
    """The mouse's voice."""
    return _pipe(ph, rng, (1, .24, .16, .05, .03), breath, a, r, dip, vib, 6.0, chiff, glide, .6, (1.2, 4), .10, .14)


@phrase_inst
def horn(ph, rng, a=.045, r=.12, vib=6, dip=.25, glide=.07, scoop=1.0, hard=.7):
    """French horn, a little way off between the trees."""
    x = _brass(ph, rng, 2, 6, a, r, 2.0, 8 * hard, vib, ((350, 6, 1.4), (720, 7, 1.5), (1500, 4, 1.4)), 4200, dip, .3, glide, scoop)
    return x


@phrase_inst
def grunt(ph, rng, a=.014, r=.05, growl=.6, scoop=2.2, vib=0, dip=.3, glide=.05):
    """Trombone through a boar's nose: flutter-tongue and a push from below."""
    x = _brass(ph, rng, 1, 0, a, r, 2.4, 14, vib, ((300, 4, 1.6), (620, 9, 2.0), (1350, 9, 1.8), (2500, 4, 2)), 5200, dip, 0, glide, scoop, growl)
    return shape_sat(x, 1.5, .15)


@phrase_inst
def bear(ph, rng, a=.018, r=.07, dip=.4, glide=.03, scoop=1.1, growl=.18):
    """Tuba with a fur coat on; its middle is loud enough for a phone."""
    x = _brass(ph, rng, 1, 0, a, r, 2.6, 8, 0, ((120, 3, 2), (330, 6, 1.4), (720, 7, 1.6), (1500, 3, 1.6)), 3000, dip, 0, glide, scoop, growl)
    return shape_sat(x, 1.6, .12)


@sound
def croak(vel, rng, length=.17, r0=62, r1=120, f=720):
    """A frog who plays himself: guiro teeth through a wide mouth."""
    n = ns(length + .03)
    u = np.clip(tt(n) / length, 0, 1)
    ph_ = np.cumsum(r0 + (r1 - r0) * u ** 1.5) / SR
    p = np.diff(np.floor(ph_), prepend=0)
    x = signal.lfilter([1], [1, -.90], p) + noise(n, rng, 1200, 6500) * np.exp(-(ph_ % 1) / .16) * .22
    k = 1 + .35 * np.mean(u)
    return body(x, ((f * k, 17, 4), (f * 2.15 * k, 16, 4.5), (3000, 9, 3)), hpf=300, lpf=6000) * np.sin(np.pi * u ** .75) ** .5 * vel


@sound
def crunch(vel, rng, length=.15, f=1.0):
    """One small foot in dry snow: heel, then toe."""
    n = ns(length)
    t = tt(n)
    x = np.zeros(n)
    for i in range(30):
        k = int(n * .80 * (rng.uniform(0, .45) if i < 17 else rng.uniform(.5, 1)))
        m = min(n - k, ns(rng.uniform(.003, .012)))
        q = rng.uniform(1500, 5200) * f
        x[k:k + m] += noise(m, rng, q * .7, min(q * 1.5, 12000)) * np.exp(-tt(m) / .0035) * rng.uniform(.3, 1)
    x += noise(n, rng, 260 * f, 1200 * f) * (np.exp(-t / .025) + .5 * np.exp(-((t - length * .5) / .02) ** 2)) * .6
    return shape_sat(x * np.clip(t / .002, 0, 1) * np.clip((length - t) / .03, 0, 1), 1.8) * vel


@sound
def boing(vel, rng, f=170, length=.5, wob=15, up=1.5):
    """A big knitted spring lets go."""
    n = ns(length + .05)
    t = tt(n)
    u = np.clip(t / length, 0, 1)
    p = f * (1 + (up - 1) * u) * (1 + .30 * np.exp(-u * 2.2) * np.sin(TWO_PI * np.cumsum(wob * (1 + .9 * u)) / SR))
    ph_ = TWO_PI * np.cumsum(p) / SR
    x = np.sin(ph_ + 2.3 * np.exp(-u * 2.5) * np.sin(3.01 * ph_)) + .5 * np.sin(2 * ph_ + 1.2 * np.sin(5 * ph_) * np.exp(-u * 3))
    return shape_sat(x * np.exp(-u * 2.4) * np.clip(t / .003, 0, 1), 1.4) * gate(n, length, .04) * vel


@sound
def gasp(vel, rng, length=.34):
    """'Hhhh!': seven small chests and one very big one breathe in at once."""
    n = ns(length)
    u = tt(n) / length
    out = np.zeros((n, 2))
    for i in range(4):
        x = body(noise(n, rng, 500, 8000), ((700 + 330 * i, 13, 4), (1700 + 420 * i, 12, 5), (3100, 7, 4)), hpf=400, lpf=7500) * u ** 1.3 * gate(n, length - .03, .03)
        out += pan2(x, -.6 + .4 * i)
    return out * vel


@sound
def flump(vel, rng, f=95):
    """Somebody round lands in deep snow."""
    n = ns(.26)
    t = tt(n)
    x = _membrane(f, n, .8, .02, .05, (1, 1.7, 2.6), (1, .6, .4)) + noise(n, rng, 500, 4200) * (np.exp(-t / .016) + .3 * np.exp(-t / .07)) * .9
    return shape_sat(x * vel, 1.6, .1) * gate(n, .2, .05)


@sound
def achoo(vel, rng):
    """A ... a ... CHOO!"""
    n = ns(.86)
    out = np.zeros(n)
    voice = lambda m, p, e, F, br: body((osc('glottal', p, cut=8000, poles=2) + noise(m, rng, 1200, 7000) * br) * e, F, hpf=170, lpf=7500, tilt=.8)
    a_ = ((760, 13, 5), (1250, 11, 6), (2600, 10, 7), (3500, 7, 6))
    for t0, ln, p0, p1, v in ((0, .11, 300, 345, .55), (.15, .15, 365, 470, .8)):
        m = ns(ln + .03)
        u = np.clip(tt(m) / ln, 0, 1)
        k = ns(t0)
        out[k:k + m] += voice(m, p0 + (p1 - p0) * u ** 1.4, np.sin(np.pi * u ** .8) ** .6, a_, .35) * v
    k, m = ns(.36), ns(.085)                 # ch
    u = np.linspace(0, 1, m)
    out[k:k + m] += noise(m, rng, 2300, 7500, 2) * np.clip(u / .06, 0, 1) * (1 - u) ** .5 * 2.6
    k, m = ns(.405), ns(.30)                 # oo
    u = np.clip(tt(m) / .27, 0, 1)
    p = 590 * (1 - .52 * u ** .8)
    e = np.clip(u / .06, 0, 1) * (1 - u) ** .7
    out[k:k + m] += voice(m, p, e, ((390, 12, 4), (980, 10, 5), (2400, 8, 6), (3300, 6, 6)), .55) * 1.6 + noise(m, rng, 900, 6500) * e ** 2 * .7
    return shape_sat(out, 1.5) * vel


def loop():
    s = Song('mitten', bpm=112, beats=4, bars=18, key=KEY, title='Room for One More', swing=.55, swing_unit=.25)
    s.space(main='studio', room='room', snow='plate')
    s.master(thr=-17.5, ratio=2.2, drive=1.25, eq=((320, -1.5, .9), (2600, 1, .8), (7500, 2, .7)))
    for b, n_ in ((0, 'A'), (4, 'A2'), (8, 'B'), (12, 'C'), (16, 'D')):
        s.section(b, n_)
    full = []
    for i, x in enumerate((A, A2, B, C, D)):
        full += s.harmony(x, i * 4)

    bsn = s.track('bassoon', 'fagot', level=0, pan=-.08, rev=.12, role='lead', early=.006)
    pic = s.track('mouse', 'piccolo', level=-1.5, pan=.22, rev=.24, space='snow', role='lead')
    har = s.track('hare', 'pizzicato', level=-3, pan=-.34, rev=.12, bright=4200)
    clr = s.track('fox', 'fox', level=-2.5, pan=.30, rev=.18, early=.014)
    hrn = s.track('wolf', 'horn', level=-3, pan=-.30, rev=.36, space='snow', early=.02)
    boa = s.track('boar', 'grunt', level=-3, pan=.16, rev=.10, space='room')
    bea = s.track('bear', 'bear', level=-1.5, rev=.06, space='room', role='bass', fx=[drive(1.8, .5)])
    piz = s.track('tiptoe', 'pizzicato', level=-6, pan=.10, rev=.12, fx=[widen(12, .5)])
    bass = s.track('bass', 'upright_bass', level=-3, rev=.05, space='room', role='bass', fx=[drive(1.9, .55)])
    gl = s.track('glock', 'glockenspiel', level=-7, pan=.28, rev=.30, space='snow', ring=False)
    d = s.drums(level=-3, rev=.10, space='room', human=(5, .08))
    d.voice('k', 'kick', gain=0, f0=62, decay=.10, click=.10, sat=1.9).voice('l', 'crunch', gain=4, pan=-.30).voice('r', 'crunch', gain=4, pan=.30, f=1.18)
    d.voice('b', 'brush_hit', gain=2, pan=.06).voice('w', 'woodblock', gain=1, pan=-.2, f=690).voice('j', 'sleigh', gain=0, pan=.35).voice('z', 'stomp', gain=0).voice('f', 'flump', gain=0)
    frog = s.drums('frog', level=-4, rev=.10, role='fx', human=(2, .04))
    frog.voice('q', 'croak', gain=3, pan=-.42)
    fx_ = s.drums('fx', level=-4, rev=.16, role='fx', human=(0, .03))

    home = lambda c, p: min((m for m in range(24, 108) if (m - parse_chord(c)[0]) % 12 in (0, 4, 3, 7)[:4] and (m - parse_chord(c)[0]) % 12 in parse_chord(c)[1]), key=lambda m: abs(m - note(p)))

    def roll(bar_, n):
        """Everybody who is in says so, from his own place in the bar."""
        ch = lambda b: s.chord_at(bar_ * 4 + b)
        soft = .92
        if n > 0:
            p = home(ch(0), 'F6')
            pic.note(bar_, 0, p - 2, .07, .7, _raw=True).note(bar_, .07, p, .26, 1.0, slur=True, _raw=True)
        if n > 1:
            frog.hit(bar_, .5, 'q', 1.0)
        if n > 2:
            p = home(ch(1), 'A5')
            har.note(bar_, 1, p, .2, 1.0).note(bar_, 1.25, p, .2, .85)
        if n > 3:
            p = home(ch(1.5), 'C5')
            clr.note(bar_, 1.5, p, .42, soft, scoop=4.0)
        if n > 4:
            p = home(ch(2), 'C4')
            hrn.note(bar_, 2, p, .22, 1.0).note(bar_, 2.22, p + (3 if ch(2) in ('F', 'Dm') else 5), .24, .9, slur=True, _raw=True)
        if n > 5:
            boa.note(bar_, 2.5, home(ch(2.5), 'F3'), .3, 1.0)
        if n > 6:
            bea.note(bar_, 3, home(ch(3), 'F2'), .62, 1.0)
            d.hit(bar_, 3, 'z', 1.0).hit(bar_, 3, 'k', 1.0)

    for t in (pic, clr, boa, bea, har, d):
        t.auto([(0, 0), (13.9, 0), (14, -1.3), (17.0, -1.3), (17.2, 0), (18, 0)])
    bsn.auto([(0, 1), (13.9, 1), (14, -.5), (17, -.5), (18, 1)])

    # tune, roll call, tune, roll call ...
    for b, t in TIP.items():
        bsn.seq(b, t, .88)
        gl.seq(b, re.sub(r'/\.25', '/.25,', t), .62, tr=24 if b < 12 else 12)
        roll(b + 1, b // 2 + 1)
    # whoever is in helps from now on
    for b in range(2, 13, 2):
        ch = s.chord_at(b * 4 + 2)
        p = [home(ch, 'C6'), home(ch, 'F6')]
        pic.note(b, 2.5, p[0] if p[0] != p[1] else p[0] - 5, .2, .55).note(b, 2.75, p[1], .18, .75)
    for b in range(4, 13, 2):
        frog.hit(b, 1.5, 'q', .5, gain=-2, length=.10).hit(b, 3.5, 'q', .5, gain=-2, length=.10)
    for b in range(6, 13, 2):
        for q in range(4):
            v = sorted(chord(s.chord_at(b * 4 + q), 'A4', None, 3))
            har.note(b, q + .5, v[1], .2, .62).note(b, q + .75, v[2], .2, .5)
    for b, t in FOX.items():
        clr.seq(b, t, .55, vib=16)
    hrn.seq(10, 'D4/2! ~F4/2,', .5, scoop=.5)
    hrn.seq(12, 'A3/2! ~C4/2,', .55, scoop=.5)
    boa.seq(12, 'r/.5 F3/.5!* r/1 F3/.25* F3/.25* r/1.5', .75)

    # all seven at once
    pic.seq(14, ALL, .82, tr=12)
    clr.seq(14, ALL, .72, scoop=.4, glide=.03)
    bsn.seq(14, '''F4/.5! A4/.5 G4/.25 F4/.25 D4/.5 C4/.5! C4/.25 D4/.25 F4/.5! A4/.5 | Bb4/.5! D5/.5 C5/.25 Bb4/.25 G4/.5 E4/.5! C5/.25 Bb4/.25 G4/.5! E4/.5''', .9)
    hrn.seq(14, 'C4/1! ~D4/1 ~C4/1 A3/1 | D4/1! ~G4/1 E4/1! ~C4/1', .85, scoop=.5)
    boa.seq(14, 'r/.5 A3/.5!* r/.5 A3/.5* r/.5 A3/.5!* r/.5 F3/.25* F3/.25* | r/.5 Bb3/.5!* r/.5 G3/.5* r/.5 G3/.5!* r/.5 E3/.25* G3/.25*', .85)
    bea.seq(14, 'F2/.5!* r/.5 C2/.5* r/.5 F2/.5!* r/.5 A2/.5* r/.5 | G2/.5!* r/.5 D2/.5* r/.5 C2/.5!* r/.5 C2/.5* D2/.25* E2/.25*', .95)
    for b in (14, 15):
        for q in range(4):
            v = sorted(chord(s.chord_at(b * 4 + q), 'A4', None, 3))
            har.note(b, q, v[2], .2, .8).note(b, q + .25, v[0], .2, .55).note(b, q + .5, v[1], .2, .7).note(b, q + .75, v[2], .2, .55)
            frog.hit(b, q + .5, 'q', .8 if q % 2 else .6, length=.11)

    # it stretches ...
    push = '''E5/.25! F5/.25 G5/.25 E5/.25 F5/.25! G5/.25 A5/.25 F5/.25 G5/.25! A5/.25 Bb5/.25 B5/.25 C6/.25!* r/.75'''
    pic.seq(16, push, .85, tr=12, dyn=(.7, 1.1))
    clr.seq(16, push, .8, dyn=(.7, 1.1), scoop=.3, glide=.03)
    bsn.seq(16, push, .85, tr=-12, dyn=(.8, 1.1))
    hrn.seq(16, 'C4/1! ~D4/1 ~E4/.5 ~F4/.5 E4/.25!* r/.75', .95, scoop=.4)
    boa.seq(16, 'E3/.5!* E3/.5* F3/.5!* F3/.5* G3/.5!* G3/.25* G3/.25* G3/.25!* r/.75', .95)
    bea.seq(16, 'C2/.5!* C2/.5* C2/.5* C2/.5* C2/.5!* C2/.25* C2/.25* C2/.25!* r/.75', .95)
    fx_.hit(16, 0, 'creak', .8, length=1.6, f0=55, f1=300, gain=1, pan=.2)
    fx_.hit(16, 3.95, 'gasp', 1.0, end=True, gain=5)
    # ... and out they roll, the smallest first, the bear last
    fx_.hit(17, 0, 'boing', 1.0, gain=4, length=.6).hit(17, 0, 'whoosh', .9, gain=2, length=.5, f=2200)
    pic.seq(17, 'C7/.125! ~Bb6 ~A6 ~G6 ~F6 ~E6 ~D6 ~C6/.125 r/2.5 E6/.125 ~G6/.25! r/.125', .8)
    har.seq(17, 'r/.5 E6/.125! D6 C6 Bb5 G5 E5 C5/.125 r/2.625', .9)
    clr.seq(17, 'r/.75 C6/.125! ~Bb5 ~G5 ~E5 ~D5 ~C5 ~Bb4/.125 r/2.375', .85)
    hrn.seq(17, 'r/1.125 G4/.25! ~C4/.375 r/2.25', .9, glide=.25)
    boa.seq(17, 'r/1.5 G3/.25! ~C3/.35 r/1.9', 1.0, glide=.3)
    bea.seq(17, 'r/2 E2/.25! ~C2/.25 r/1.5', 1.0, glide=.2)
    for q, v, f, p in ((1.0, .35, 190, -.5), (1.25, .45, 165, .4), (1.5, .55, 140, -.2), (1.75, .7, 120, .5), (2.05, .85, 100, -.4), (2.5, 1.1, 74, 0)):
        d.hit(17, q, 'f', v, pan=p, f=f)
    bass.seq(17, 'r/3 C3/.25* r/.25 E3/.25* C3/.25*', .85)

    # tiptoe underneath
    for bar_, beat, c, dur in full:
        if bar_ >= 14:
            continue
        r = bassnote(c, 'F2')
        v = sorted(chord(c, 'A3', None, 3))
        for q in range(int(dur)):
            b = beat + q
            tune = bar_ % 2 == 0
            five = r + 7 if r + 7 <= 48 else r - 5
            bass.note(bar_, b, r if b % 2 == 0 else five, .4, (.9 if b % 2 == 0 else .72))
            if tune or bar_ < 9:
                piz.note(bar_, b + .5, v[1:], .22, .62 if b % 2 else .75)

    # feet in the snow; in the roll call only those who are still outside
    for b in range(0, 13, 2):
        d.pat(b, 1, l='x...o...x...o...', r='..o.g.x...o.g.x.', k='x.......x.......' if b < 4 else 'x.......x.x.....')
        n = b // 2 + 1
        d.hit(b + 1, 0, 'k', .8)
        for i in range(n, 8):
            if i < 6 and n < 6:
                d.hit(b + 1, i * .5, 'l' if i % 2 else 'r', .35 + .07 * i)
        if n < 6:
            d.hit(b + 1, 3, 'w', .7).hit(b + 1, 3.5, 'w', .85, f=690)
        if n == 6:
            d.hit(b + 1, 3, 'z', .8).hit(b + 1, 3.5, 'z', .95)
        if b >= 4:
            d.pat(b, 1, b='....x.......x...').hit(b + 1, 1, 'b', .6).hit(b + 1, 3, 'b', .7)
    d.pat(14, 2, k='x...x...x...x...', b='....X..g....X..g', j='x.o.x.o.x.o.x.o.', l='x...x...x...x...', r='..x...x...x...x.', z='x.......x.......')
    d.pat(16, 1, k='x...x...x.x.x...', b='....x...x.x.x...', j='xoxoxoxoxxxxX...')
    d.hit(14, 0, 'c', .6, pan=.3).hit(0, 0, 'triangle', .5, pan=.4)
    return s


def sting():
    """The whole roll call in one breath, and it fits."""
    s = Song('mitten', bpm=112, beats=4, seconds=1.45, key=KEY, lufs=-12.5)
    s.space(main='studio')
    h = dict(human=(0, .02))
    s.track('mouse', 'piccolo', level=2, pan=.25, rev=.15, **h).seq(0, 'C6/.08 ~F6/.17!', 1.0)
    s.track('hare', 'pizzicato', level=3, pan=-.3, rev=.12, bright=4200, **h).seq(0, 'r/.5 A5/.12! A5/.13', 1.0)
    s.track('fox', 'fox', level=2, pan=.2, rev=.12, scoop=3.0, **h).seq(0, 'r/.75 C5/.25!', 1.0)
    s.track('wolf', 'horn', level=3, pan=-.2, rev=.15, a=.02, **h).seq(0, 'r/1 C4/.12! ~F4/.13', 1.0)
    s.track('boar', 'grunt', level=2, pan=.1, rev=.1, **h).seq(0, 'r/1.25 F3/.25!', 1.0)
    s.track('bear', 'bear', level=1, rev=.05, fx=[drive(1.8, .5)], **h).seq(0, 'r/1.6 F2/.85!', 1.0)
    # and everybody at once
    s.track('mouse_end', 'piccolo', level=-6, pan=.25, rev=.2, **h).seq(0, 'r/1.6 F6/.8!', .9)
    s.track('hare_end', 'pizzicato', level=-4, pan=-.3, rev=.12, **h).seq(0, 'r/1.6 F4+A4+C5/.8!', 1.0)
    s.track('fox_end', 'fox', level=-4, pan=.2, rev=.15, **h).seq(0, 'r/1.6 A5/.8!', .9)
    s.track('wolf_end', 'horn', level=-4, pan=-.2, rev=.2, a=.02, **h).seq(0, 'r/1.6 C4+F4/.8!', .9)
    s.track('boar_end', 'grunt', level=-5, pan=.1, rev=.1, **h).seq(0, 'r/1.6 A3/.8!', .9)
    s.track('glock', 'glockenspiel', level=-7, pan=.2, rev=.3, **h).seq(0, 'r/1.6 F5+A5+C6+F6/1!', .9)
    f = s.drums('frog', level=2, rev=.12, human=(0, .02))
    f.hit(0, .25, 'croak', 1.0)
    d = s.drums(level=-2, rev=.12, human=(0, .02))
    d.hit(0, 1.6, 'stomp', 1.0).hit(0, 1.6, 'splash', .7).hit(0, 1.6, 'sleigh', .8).hit(0, 2.35, 'boing', .7, f=230, length=.25, gain=2)
    for q in (0, .5, 1.0):
        d.hit(0, q, 'crunch', .7, gain=3)
    return s


def react():
    """A... a... CHOO! And the mitten springs open."""
    s = Song('mitten', bpm=112, beats=4, seconds=.9, key=KEY, lufs=-14)
    s.space(main='room')
    d = s.drums(level=0, rev=.12, human=(0, 0))
    d.hit(0, 0, 'achoo', 1.0, gain=6).hit(0, .82, 'boing', .9, gain=2, f=190, length=.42, up=1.9)
    return s
