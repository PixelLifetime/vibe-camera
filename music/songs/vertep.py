"""Vertep: the travelling puppet box. A very serious little court dance for dulcimer, two fiddles and hurdy-gurdy, danced by people made of wood; then the villain,
who never gets to finish his theme because somebody hits him on the head; then the chase. D minor. All tunes are ours.
A  the puppets enter, hop on their wires, clack   A2  fiddles take over   V  the villain sneaks in on a low reed: tock!   G  the chase: the dulcimer runs after
the fiddle, two beats behind, then one, then they have him   G2  gallop for all   Z  the bow
"""
from kit import *
from kit import _membrane

KEY = 'D minor'
A = 'Dm | C | Bb Gm | A7 Dm'
V = 'Dm | Am | Dm | A7'
G = 'Dm | C | Bb | A7'
G2 = 'F | C7 | Dm A7 | Dm'
Z = 'Dm Gm | A7'

HOOK = '''D5/.5!* D6/.5* A5/1!% G5/.25 F5/.25 E5/.25 F5/.25 D5/1!* | C5/.5!* C6/.5* G5/1!% F5/.25 E5/.25 D5/.25 E5/.25 C5/1!* |
          Bb4/.5!* Bb5/.5* F5/1!% E5/.25 D5/.25 E5/.25 F5/.25 G5/.5* Bb5/.5* | A5/.5!* C#5/.5* E5/.5* G5/.5* F5/.25 E5/.25 D5/.25 C#5/.25 D5/.5!* r/.5'''
SECOND = '''A4/.5!* F5/.5* F5/1! E5/.25 D5/.25 C5/.25 D5/.25 A4/1!* | G4/.5!* E5/.5* E5/1! D5/.25 C5/.25 Bb4/.25 C5/.25 G4/1!* |
            F4/.5!* D5/.5* D5/1! C5/.25 Bb4/.25 C5/.25 D5/.25 Bb4/.5* D5/.5* | C#5/.5!* A4/.5* C#5/.5* E5/.5* D5/.25 C#5/.25 Bb4/.25 A4/.25 A4/.5!* r/.5'''
GALOP = '''F5/.5! F5/.25 G5/.25 A5/.5* F5/.5* C6/.5! C6/.25 D6/.25 C6/.5* A5/.5* | Bb5/.5! Bb5/.25 C6/.25 Bb5/.5* G5/.5* E5/.5! E5/.25 F5/.25 G5/.5* C5/.5* |
           D5/.25! F5/.25 A5/.25 F5/.25 D6/.5!* A5/.5* G5/.25! F5/.25 E5/.25 F5/.25 E5/.5* C#5/.5* | D5/.25! E5/.25 F5/.25 G5/.25 A5/.25 Bb5/.25 C#6/.25 E6/.25 D6/.8!* r/1.2'''
GALOP2 = '''C5/.5! C5/.25 E5/.25 F5/.5* C5/.5* A5/.5! A5/.25 Bb5/.25 A5/.5* F5/.5* | G5/.5! G5/.25 A5/.25 G5/.5* E5/.5* C5/.5! C5/.25 D5/.25 E5/.5* G4/.5* |
            A4/.25! D5/.25 F5/.25 D5/.25 F5/.5!* F5/.5* E5/.25! D5/.25 C#5/.25 D5/.25 C#5/.5* A4/.5* | A4/.25! C#5/.25 D5/.25 E5/.25 F5/.25 G5/.25 A5/.25 G5/.25 A5/.8!* r/1.2'''


@inst
def tsymbaly(f, dur, vel, rng, **p):
    """Dulcimer struck with bare wooden sticks, close to a harpsichord: two choirs of wire and a ghost of the octave above."""
    a = dict(beta=.085, t60=2.0, t60hi=.62, bright=10500, tilt=.80, B=4e-5, det=(-1.4, 0, 1.8), peaks=((270, 4, 3), (620, 3, 3), (1500, 3, 1.3), (3500, 5, 1.1)),
             hpf=120, lpf=9000, thump=.10, thumpf=270, nz=.24, nzf=(2200, 8000), ring=False, rel=.12, attack=.0006)
    a.update(p)
    v = .45 + .55 * vel
    x = string(f, dur, v, rng, **a)
    if f * 2 < 2600:
        x = x + .30 * fit(string(f * 2.0014, dur, v, rng, **a), len(x))
    return x


@phrase_inst
def lira(ph, rng, a=.03, r=.05, vib=6, glide=.012, buzz=0.0, dip=.35, cut=4600):
    """The blind singer's hurdy-gurdy: a rosined wheel; buzz is the loose bridge that rattles when the wrist jerks."""
    f, A_, l = curves(ph, rng, glide=glide, a=a, r=r, dip=dip, dipw=.012, vib=vib, vib_rate=5.3, vib_delay=.25, drift_c=5, sag=0)
    n = len(f)
    t = tt(n)
    wheel = 1 + .10 * np.sin(TWO_PI * 4.8 * t + rng.uniform(0, 6)) + .06 * drift(n, rng, 18)
    x = .6 * osc('saw', f, cut=cut, res=.8, poles=2) + .5 * osc('saw', f * 1.004, cut=cut, res=.8, poles=2, phase=.3)
    x = x * A_ * wheel + noise(n, rng, 1500, 6000) * A_ * .035
    if buzz:
        e = np.zeros(n)
        for t0, d, m, v in ph:
            i = ns(t0) if t0 > 0 else 0
            e[i:] += np.exp(-tt(n - i) / .07) * np.clip(tt(n - i) / .008, 0, 1) * v
        x = x + shape_sat(osc('pulse7', f, cut=9000, poles=2) * 1.5 + .25 * noise(n, rng, 1500, 6000), 2.0) * e * buzz * A_
    return body(x, ((420, 5, 2.5), (850, 7, 2.2), (1600, 9, 2.0), (2900, 7, 2.5)), hpf=150, lpf=6500)


@phrase_inst
def basolia(ph, rng, a=.014, r=.05, dip=.5, cut=3200, rosin=1.0, vib=5):
    """Home-made bowed bass, a lot of rosin."""
    f, A_, l = curves(ph, rng, glide=.03, a=a, r=r, dip=dip, dipw=.016, vib=vib, vib_rate=5, vib_delay=.2, scoop=.6, scoop_t=.02, accent=.35, drift_c=7)
    n = len(f)
    x = osc('saw', f, cut=np.minimum(cut * (.4 + .9 * A_), 7000), res=.85, poles=2, phase=rng.uniform()) * A_
    x += noise(n, rng, 700, 4500) * A_ * (.05 + .5 * np.exp(-tt(n) / .016)) * rosin * .7
    return shape_sat(body(x, ((105, 4, 3), (210, 5, 3), (430, 6, 2.2), (950, 7, 1.5), (2000, 5, 1.4)), hpf=55, lpf=5000), 1.4, .08)


@phrase_inst
def villain(ph, rng, a=.014, r=.05, vib=10, dip=.5, glide=.03, scoop=1.2):
    """Bass reed on tiptoe: nasal, dry, thinks he is alone."""
    f, A_, l = curves(ph, rng, glide=glide, a=a, r=r, dip=dip, dipw=.016, vib=vib, vib_rate=5.2, vib_delay=.12, vib_in=.1, scoop=scoop, scoop_t=.025, accent=.35)
    n = len(f)
    x = osc('reed', f, cut=np.minimum(1500 + 4500 * A_, 8000), res=.85, poles=2) * A_ + noise(n, rng, 900, 4500) * A_ * .05
    return shape_sat(body(x, ((230, 4, 2), (480, 11, 3), (1150, 10, 3), (2300, 6, 3)), hpf=90, lpf=5000), 1.7, .15)


@sound
def clack(vel, rng, f=760):
    """A carved shoe on a carved floor."""
    n = ns(.11)
    x = modal([f, f * 1.62, f * 2.41, f * 3.9], [1, .8, .5, .25], [.045, .036, .028, .016], n)
    x += noise(n, rng, 1200, 7000) * np.exp(-tt(n) / .002) * 1.0
    k = ns(.018)
    x[k:] += .28 * x[:-k]
    return shape_sat(x * vel, 1.5)


@sound
def tock(vel, rng, f=430):
    """A wooden mallet on a wooden head. Hollow."""
    n = ns(.30)
    t = tt(n)
    x = np.sin(TWO_PI * np.cumsum(f * (1 + .22 * np.exp(-t / .012))) / SR) * np.exp(-t / .050) * 1.2
    x += modal([f * 2.31, f * 3.9, f * 5.6], [.75, .4, .2], [.09, .05, .03], n) + noise(n, rng, 1000, 6000) * np.exp(-t / .0025) * 1.2
    return shape_sat(x * vel, 2.0, .1)


@sound
def oof(vel, rng, f=196, length=.24, fall=7):
    """What the villain says about it: a reed that sits down."""
    n = ns(length + .04)
    t = tt(n)
    u = np.clip(t / length, 0, 1)
    p = f * 2 ** ((2.0 * np.exp(-t / .02) - fall * u ** 1.2 + .5 * np.sin(TWO_PI * 13 * t)) / 12)
    x = osc('reed', p, cut=4200, poles=2) + noise(n, rng, 900, 4000) * .08
    return shape_sat(body(x, ((480, 11, 3), (1000, 11, 3), (2300, 6, 3)), hpf=90, lpf=4500), 1.6, .1) * np.clip(t / .008, 0, 1) * (1 - .6 * u) * gate(n, length, .04) * vel


@sound
def sheet(vel, rng, length=1.1, shake=11.0):
    """Thunder sheet: somebody behind the box shakes a big piece of tin."""
    n = ns(length)
    t = tt(n)
    u = t / length
    F = np.exp(rng.uniform(np.log(70), np.log(2600), 70))
    m = modal(F, rng.uniform(.4, 1, 70) * (F / 300) ** -.25, .9 * (200 / F) ** .2, n, rng.uniform(0, 6.28, 70)) / 6
    w = .5 + .5 * np.sin(TWO_PI * np.cumsum(shake * (1 - .4 * u)) / SR - 1.2)
    x = m * 1.4 + noise(n, rng, 90, 900) * (.35 + 1.0 * w) + noise(n, rng, 900, 4200) * (.10 + .55 * w ** 2)
    return shape_sat(x * vel * np.clip(t / .006, 0, 1) * (1 - u) ** .9, 2.2)


@sound
def trapdoor(vel, rng, f=92):
    """Bang, and the lid bounces once."""
    n = ns(.42)
    out = np.zeros(n)
    for t0, g in ((0, 1), (.105, .38), (.160, .16)):
        k = ns(t0)
        m = n - k
        y = _membrane(f, m, .7, .014, .060, (1, 1.9, 2.9, 4.3), (1, .9, .7, .4)) + modal([310, 520, 870, 1340], [.6, .6, .4, .25], [.09, .07, .05, .03], m)
        y += noise(m, rng, 400, 4500) * np.exp(-tt(m) / .007) * 1.2
        out[k:] += y * g
    return shape_sat(out * vel, 2.2, .1)


@sound
def eek(vel, rng, f=1040, length=.30, up=5):
    """The smallest puppet, in the way."""
    n = ns(length + .04)
    t = tt(n)
    u = np.clip(t / length, 0, 1)
    p = f * 2 ** (up * np.sin(np.pi * u ** .7 * .62) ** 1.3 / 12) * (1 + .022 * np.sin(TWO_PI * 15 * t) * np.clip(u * 3, 0, 1))
    x = osc('reed', p, cut=9000, poles=2) + noise(n, rng, 2500, 8000) * .06
    return body(x, ((1150, 5, 2), (2500, 12, 4), (3500, 9, 5)), hpf=600, lpf=8000) * np.sin(np.pi * np.clip(u, 0, 1) ** .6) ** .5 * gate(n, length, .03) * vel


def loop():
    s = Song('vertep', bpm=144, beats=4, bars=22, key=KEY, title='Vertep')
    s.space(main='studio', room='room')
    s.master(thr=-17, ratio=2.2, drive=1.5, eq=((320, -1, .9), (3300, -1, .9)))
    for b, n_ in ((0, 'A'), (4, 'A2'), (8, 'villain'), (12, 'chase'), (16, 'gallop'), (20, 'bow')):
        s.section(b, n_)
    full = []
    for i, x in zip((0, 4, 8, 12, 16, 20), (A, A, V, G, G2, Z)):
        full += s.harmony(x, i)

    ts = s.track('tsymbaly', 'tsymbaly', level=0, pan=.16, rev=.16, role='lead', rel=.16)
    cont = s.track('continuo', 'tsymbaly', level=-8, pan=.40, rev=.10, space='room', rel=.07, bright=7000)
    f1 = s.track('fiddle', 'fiddle', level=0, pan=-.20, rev=.16, role='lead')
    f2 = s.track('fiddle2', 'fiddle', level=-4.5, pan=-.46, rev=.16)
    vi = s.track('villain', 'villain', level=0, pan=.05, rev=.14, role='lead')
    dr = s.track('lira', 'lira', level=-10, pan=-.34, rev=.10, space='room', buzz=1.1, vib=0, a=.03, dip=.10)
    pz = s.track('pizz', 'pizzicato', level=-9, pan=-.30, rev=.18)
    bs = s.track('basolia', 'basolia', level=-2, pan=.02, rev=.06, space='room', role='bass', fx=[drive(1.5, .4)])
    d = s.drums(level=-2.5, rev=.10, space='room')
    d.voice('k', 'stomp', gain=-1.5).voice('b', 'bubon', gain=-.5, f=112, jingle=.2, pan=-.05).voice('g', 'bubon', gain=-2, f=228, jingle=.7, pan=.15).voice('m', 'tambourine', gain=1, pan=.34).voice('x', 'claps_crowd', gain=-1)
    p = s.drums('puppets', level=-3.5, rev=.12, role='fx', human=(3, .06))
    p.voice('q', 'clack', gain=0, pan=-.40).voice('w', 'clack', gain=0, pan=.36, f=960).voice('t', 'tock', gain=4, pan=.05).voice('o', 'oof', gain=1, pan=.08).voice('d', 'trapdoor', gain=4, pan=-.05).voice('e', 'eek', gain=-2, pan=.3)
    st = s.drums('storm', level=-5, rev=.16, role='fx')

    # the dance
    ts.seq(0, HOOK, .86)
    f1.seq(4, HOOK, .92)
    f2.seq(4, SECOND, .8)
    ts.seq(4, '''D5/.25! F5/.25 A5/.25 F5/.25 D6/.25 A5/.25 F5/.25 A5/.25 D6/.25! A5/.25 F5/.25 A5/.25 D5/.5* r/.5 | C5/.25! E5/.25 G5/.25 E5/.25 C6/.25 G5/.25 E5/.25 G5/.25 C6/.25! G5/.25 E5/.25 G5/.25 C5/.5* r/.5 |
                 Bb4/.25! D5/.25 F5/.25 D5/.25 Bb5/.25 F5/.25 D5/.25 F5/.25 G5/.25! D5/.25 Bb4/.25 D5/.25 G5/.25 Bb5/.25 D6/.25 Bb5/.25 | A5/.25! E5/.25 C#5/.25 E5/.25 A5/.25 G5/.25 E5/.25 C#5/.25 D5/.25! F5/.25 A5/.25 F5/.25 D6/.5!* r/.5''', .5)
    ts.auto([(0, 0), (3.9, 0), (4, -6), (7.9, -6), (8, -4), (11.9, -4), (12, 0), (15.9, 0), (16, -4), (19.9, -4), (20, 0), (22, 0)])

    # the villain, and the hammer
    vi.seq(8, 'D3/.5!* r/.25 D3/.25* F3/.5* r/.5 G#3/.75! ~A3/.2 r/1.05', .95)
    vi.seq(9, 'A2/.5!* r/.25 A2/.25* C3/.5* r/.5 D#3/.45!_ r/1.55', .95)
    vi.seq(10, 'D3/.45!_ r/1.55 D3/.42,_ r/1.58', .95)
    vi.seq(11, 'D3/.25! Eb3/.25 E3/.25 F3/.25 F#3/.25 G3/.25 G#3/.25 A3/.25 Bb3/.25 B3/.25 C4/.25 C#4/.25 r/1', .9)
    for b, q, v, f in ((8, 3, 1.0, 430), (9, 2.5, .95, 430), (9, 3, 1.0, 500), (10, .5, 1.0, 430), (10, 2.5, 1.0, 560)):
        p.hit(b, q, 't', v, f=f)
        if (b, q) != (9, 2.5):
            p.hit(b, q + .10, 'o', .85, f=208 if b == 8 else 175 if b == 9 else 196, length=.24 if b < 10 else .15)
    for i in range(12):                          # now he runs, and the hammer runs after him
        if i % 2 == 1:
            p.hit(11, i * .25, 't', .55 + .04 * i, f=400 * 1.05 ** i)
    f1.seq(8, 'r/3.5 D6/.25* D6/.25* | r/3.5 E6/.25* C6/.25* | r/1 D6/.25* F6/.25* r/2.5 | r/3 E5/.125 F5/.125 G5/.125 A5/.125 B5/.125 C#6/.125 D6/.125 E6/.125', .55)
    for b, c in ((8, ['D4', 'F4', 'A4']), (9, ['C4', 'E4', 'A4']), (10, ['D4', 'F4', 'A4']), (11, ['C#4', 'E4', 'G4'])):
        for q, v in ((.5, .6), (1.5, .7), (2.5, .5)) if b < 10 else ((1.5, .45),) if b == 10 else ((0, .8), (1, .8), (2, .9)):
            pz.note(b, q, c, .3, v)

    # the chase: the same words, two beats later, then one beat later, then both
    f1.seq(12, '''D5/.25! E5/.25 F5/.25 A5/.25 D6/.5!* A5/.5* r/2 | C5/.25! D5/.25 E5/.25 G5/.25 C6/.5!* G5/.5* r/2 |
                  Bb4/.25! D5/.25 F5/.25 Bb5/.25 r/1 D6/.25! C6/.25 Bb5/.25 F5/.25 r/1 | A4/.25! C#5/.25 E5/.25 G5/.25 r/1 A5/.25! G5/.25 F5/.25 E5/.25 F5/.25! E5/.25 D5/.25 C#5/.25''', .95)
    ts.seq(12, '''r/2 D5/.25! E5/.25 F5/.25 A5/.25 D6/.5!* A5/.5* | r/2 C5/.25! D5/.25 E5/.25 G5/.25 C6/.5!* G5/.5* |
                  r/1 Bb4/.25! D5/.25 F5/.25 Bb5/.25 r/1 D6/.25! C6/.25 Bb5/.25 F5/.25 | r/1 A4/.25! C#5/.25 E5/.25 G5/.25 A5/.25! G5/.25 F5/.25 E5/.25 F5/.25! E5/.25 D5/.25 C#5/.25''', .95)
    f2.seq(12, '''r/2 A4/.5* r/.5 A4/.5* r/.5 | r/2 G4/.5* r/.5 G4/.5* r/.5 | r/4 | r/2 C#5/.25! C#5/.25 D5/.25 C#5/.25 D5/.25! C#5/.25 A4/.25 A4/.25''', .7)
    f1.seq(16, GALOP, 1.0)
    f2.seq(16, GALOP2, .85)
    ts.seq(16, '''F5/.25! A5/.25 C6/.25 A5/.25 F5/.25! A5/.25 C6/.25 A5/.25 F5/.25! A5/.25 C6/.25 A5/.25 F5/.25! A5/.25 C6/.25 A5/.25 | E5/.25! G5/.25 Bb5/.25 G5/.25 E5/.25! G5/.25 Bb5/.25 G5/.25 C5/.25! E5/.25 G5/.25 E5/.25 C5/.25! E5/.25 G5/.25 E5/.25 |
                  D5/.25! F5/.25 A5/.25 F5/.25 D5/.25! F5/.25 A5/.25 F5/.25 C#5/.25! E5/.25 G5/.25 E5/.25 A4/.25! C#5/.25 E5/.25 G5/.25 | F5/.25! D5/.25 F5/.25 A5/.25 D5/.25 G5/.25 E5/.25 A5/.25 D5+A5+D6/.8!* r/1.2''', .6)

    # the bow: the same steps, but slowly, because everyone is looking
    ts.seq(20, 'D5/1!_ D6/1_ Bb5/1.5!% ~A5/.5 | G5/.5! F5/.5 E5/1.4!% r/.6 A4/.25 C#5/.25 E5/.25 G5/.25', .9)
    f1.seq(20, 'A4/1! ~F5/1 ~G5/1.5 ~F5/.5 | E5/.5! ~D5/.5 ~C#5/1.4 r/1.6', .6, a=.05)
    f1.auto([(0, 0), (19.9, 0), (20, -5), (22, -5)])

    # continuo, drone, bass
    prev = None
    for bar_, beat, c, dur in full:
        prev = chord(c, 'D4', prev, 3)
        r = bassnote(c, 'D2')
        five = r - 5 if r - 5 >= 31 else r + 7
        if 8 <= bar_ < 12:
            continue
        if bar_ >= 20:
            cont.strum(bar_, beat, [r + 12] + prev, min(dur, 2) * .8, .7, spread=.040, rel=.3)
            bs.note(bar_, beat, r, min(dur, 2.4) * .8, .75)
            continue
        if bar_ == 19:
            bs.note(19, 0, 'D3', .4, .95).note(19, 1, 'A2', .4, .9).note(19, 2, 'D2', .7, 1)
            cont.note(19, .5, prev, .2, .8).note(19, 1.5, prev, .2, .8).note(19, 2, prev, .6, .95)
            continue
        for q in range(int(dur)):
            b = beat + q
            if bar_ < 8:
                if bar_ in (3, 7) and b == 3:
                    continue
                bs.note(bar_, b, r if q % 2 == 0 else five, .40, .92 if b % 2 == 0 else .78)
                if b in (1, 3) or (bar_ >= 4 and b % 1 == 0):
                    cont.note(bar_, b + (.5 if bar_ >= 4 else 0), prev, .20, .8 if b % 2 else .65)
            else:
                bs.note(bar_, b, r if q % 2 == 0 else five, .34, .95 if b % 2 == 0 else .85)
                cont.note(bar_, b + .5, prev, .16, .85 if b % 2 == 0 else .75)
    for b in (0, 1, 2, 4, 5, 6):                 # the wheel, and the wrist that makes it bark
        for q, ln, v in ((0, .95, .8), (1, .95, .6), (2, .45, .8), (2.5, .45, .6), (3, .95, .7)):
            dr.note(b, q, ['D3', 'D4'], ln, v, slur=False)
    for b in (3, 7):
        dr.note(b, 0, ['A3', 'E4'], 1.9, .8).note(b, 2, ['D3', 'D4'], 1.4, .8)
    for b in range(12, 19):
        lo = {12: 'D', 13: 'C', 14: 'D', 15: 'E', 16: 'C', 17: 'C', 18: 'D'}[b]
        for q in np.arange(0, 4, .5):
            dr.note(b, float(q), [lo + '3', lo + '4'] if not (b == 18 and q >= 2) else ['E3', 'E4'], .42, .85 if q % 1 == 0 else .55)
    dr.note(20, 0, ['D3', 'D4'], 3.9, .6).note(21, 0, ['A3', 'E4'], 2.4, .6)

    # shoes and skins
    p.pat(0, 3, q='x.......x.......', w='....x.......x.x.')
    p.pat(3, 1, q='x.......x...X...', w='....x.........X.')
    p.pat(4, 3, q='x...o...x...o...', w='..x...x...x...xx')
    p.pat(7, 1, q='x...o...x...X...', w='..x...x.......X.')
    p.pat(8, 2, .5, q='x.......x.......', w='...x............')
    d.pat(0, 3, b='x.......x.......', g='....o.......o...')
    d.pat(3, 1, b='x.......x...x...', g='....o.........x.')
    d.pat(4, 3, b='x...o...x...o...', g='..o.x.o...o.x.oo', m='....x.......x...', k='x.......x.......')
    d.pat(7, 1, b='x...o...x...x...', g='..o.x.o.......x.', m='....x.......x...', k='x.......x...x...')
    d.pat(11, 1, .7, b='x...x...x...xxxx', g='............xxxX')
    d.pat(12, 3, k='X...x...X...x...', b='x.xxx.xxx.xxx.xx', g='....x.......x...', m='..x...x...x...x.')
    d.pat(15, 1, k='X...x...X.x.X.x.', b='x.xxx.xxx.xxxxxx', g='....x...x.x.xxxX', m='..x...x.x.x.x.x.')
    d.pat(16, 3, k='X...x...X...x...', b='x.xxx.xxx.xxx.xx', g='..x.x.x...x.x.xx', m='xoxoxoxoxoxoxoxo', x='....x.......x...')
    d.pat(19, 1, k='X...x...X.......', b='x.xxx.xxX.......', g='..x.x.x.X.......', m='xoxoxoxoX.......', x='....x...X.......')
    p.pat(12, 3, .55, q='x.x.....x.x.....', w='....x.x.....x.x.')
    d.hit(12, 0, 'c', .7, gain=-2, pan=.2).hit(16, 0, 'c', .8, gain=-1, pan=-.2).hit(4, 0, 'splash', .5, pan=.3)
    st.hit(12, 0, 'sheet', .9, length=1.3).hit(16, 0, 'sheet', 1.0, length=1.6, shake=9)
    p.hit(19, 3, 'd', 1.0).hit(19, 3.45, 'e', .7, f=1175, length=.16, up=-6)
    # wooden bow: knees, neck, knees again
    p.hit(20, 0, 'q', .7).hit(20, 2, 'q', .8, f=600).hit(20, 2.12, 'w', .5, f=720).hit(21, 1, 'w', .6).hit(21, 2.5, 'q', .8, f=600).hit(21, 2.62, 'w', .6, f=820)
    d.hit(20, 0, 'b', .7).hit(20, 2, 'b', .6).hit(21, 0, 'b', .7).hit(21, 3, 'g', .6).hit(21, 3.5, 'g', .8)
    return s


def sting():
    """Curtain: three hops on the wire, chord, the lid falls shut."""
    s = Song('vertep', bpm=144, beats=4, seconds=1.5, key=KEY, lufs=-12.5)
    s.space(main='studio')
    a = s.track('tsymbaly', 'tsymbaly', level=0, pan=.15, rev=.2, rel=.5)
    a.seq(0, 'D5/.5!* D6/.5* A5/.5!% G5/.125 F5/.125 E5/.125 C#5/.125', .95)
    a.strum(0, 2, ['D3', 'A3', 'D4', 'F4', 'A4', 'D5'], 1.4, 1.0, spread=.010)
    f = s.track('fiddle', 'fiddle', level=-1, pan=-.25, rev=.18)
    f.seq(0, 'r/1 F5/.5! E5/.5 D5+A5/1.2!', 1.0)
    b = s.track('basolia', 'basolia', level=-2, rev=.05)
    b.seq(0, 'D3/.4! r/.6 A2/.8! r/.2 D2+D3/1.2!', 1.0)
    d = s.drums(level=-1.5, rev=.12)
    d.hit(0, 0, 'clack', .8, gain=1).hit(0, .5, 'clack', .8, f=960, gain=1).hit(0, 1, 'bubon', .8, f=112).hit(0, 1.5, 'bubon', .6, f=228).hit(0, 2, 'bubon', 1, f=112).hit(0, 2, 'stomp', .9).hit(0, 2, 'splash', .6)
    d.hit(0, 3.0, 'tock', 1.0, gain=2)
    return s


def react():
    """Tin thunder, the trapdoor, eek."""
    s = Song('vertep', bpm=144, beats=4, seconds=.9, key=KEY, lufs=-14)
    s.space(main='room')
    d = s.drums(level=0, rev=.12, human=(0, .02))
    d.hit(0, 0, 'sheet', 1.0, length=.62, shake=13, gain=0).hit(0, .62, 'trapdoor', 1.0, gain=3).hit(0, 1.18, 'eek', 1.0, length=.30, gain=4).hit(0, 1.95, 'clack', .6, gain=0)
    return s
