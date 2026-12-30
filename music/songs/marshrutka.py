"""Marshrutka: the driver's radio, somewhere around the year 2000. A cheap keyboard with every button pressed: four on the floor, slapped octaves,
saw brass, house piano. The turn signal is the hi-hat, somebody always drops the change. F minor with a sharp seventh, all tunes are ours.
A  synth hook   A2  piano and brass join   Radio  pothole! two bars of a village brass band, pothole! two bars of an accordion with a broken heart, pothole!
B  back in the middle of the chorus as if nothing had happened   C  the hook, everybody; then only the signal ticks, a honk, and off again
"""
from kit import *
from kit import _membrane

KEY = 'F harmonic_minor'
A = 'Fm | Db C7 | Fm | Bbm C7'
A2 = 'Fm | Db C7 | Fm | C7 Fm'
RADIO = 'G | D7 G | Am | E7'
B = 'Db | Eb | Cm7 | Fm'
C = 'Fm | Db C7 | Fm | Bbm C7'

H0 = 'F5/.5!* F5/.25 E5/.25 F5/.5* C5/.5!* Ab5/.75! ~G5/.25 F5/.5* r/.5'
H1 = 'Db5/.5!* Db5/.25 C5/.25 Db5/.5* F5/.5!* G5/.75! ~F5/.25 E5/.5* r/.5'
H2 = 'F5/.5!* F5/.25 E5/.25 F5/.5* Ab5/.5!* C6/.75! ~Bb5/.25 Ab5/.5* r/.5'
H3 = 'Db6/.5!* C6/.25 Bb5/.25 Ab5/.5* F5/.5* G5/.75! ~F5/.25 E5/.5* r/.5'
H4 = 'C6/.5!* Bb5/.25 C6/.25 G5/.5* E5/.5* F5/1! r/1'
MARCH = 'B5/.5!* G5/.5* B5/.25 A5/.25 G5/.25 A5/.25 B5/.5!* D6/.5* G5/1! | C6/.25! C6/.25 A5/.25 F#5/.25 D5/.5* F#5/.5* G5/.75! r/1.25'
MARCH2 = 'G5/.5!* D5/.5* G5/.25 F#5/.25 D5/.25 F#5/.25 G5/.5!* B5/.5* D5/1! | A5/.25! A5/.25 F#5/.25 D5/.25 C5/.5* D5/.5* B4/.75! r/1.25'
SIGH = 'E5/1.5! ~F5/.25 ~E5/.25 ~C5/1 ~A4/1 | ~G#4/1 ~B4/1 ~D5/1.25!_ r/.75'
CHORUS = '''Ab5/1.5! ~F5/.5 ~Db5/.5 ~F5/.5 Ab5/1 | Bb5/1.5! ~G5/.5 ~Eb5/.5 ~G5/.5 Bb5/1 | C6/.75! ~Bb5/.75 ~G5/1 ~Eb5/.5 ~G5/1 | F5/2.25!_ r/1.75'''
CHORUS2 = '''F5/1.5! ~Db5/.5 ~Ab4/.5 ~Db5/.5 F5/1 | G5/1.5! ~Eb5/.5 ~Bb4/.5 ~Eb5/.5 G5/1 | G5/.75! ~G5/.75 ~Eb5/1 ~C5/.5 ~Eb5/1 | C5/2.25!_ r/1.75'''


@phrase_inst
def keylead(ph, rng, glide=.035, vib=22, a=.004, r=.07, cut=3600):
    """Preset 'Lead 081': a saw and a hollow pulse, a cheap chorus, a pitch wheel with a thumb on it."""
    f, A_, _ = curves(ph, rng, glide=glide, a=a, r=r, dip=.10, vib=vib, vib_rate=6.0, vib_delay=.16, vib_in=.12, scoop=.35, scoop_t=.018, drift_c=1)
    n = len(f)
    on = np.zeros(n)
    for t0, d, m, v in ph:
        i = ns(max(t0, 0))
        on[i:] = np.exp(-tt(n - i) / .09) * v
    c = np.minimum(cut * 2 ** (1.3 * on) * (.6 + .5 * A_), 12000)
    out = 0
    for sh, det, g, p in (('saw', 1.004, .8, -.5), ('saw', .996, .8, .5), ('pulse22', 1.0, .9, 0), ('pulse22', 2.001, .35, 0)):
        out = out + pan2(osc(sh, f * det, cut=c, res=1.2, poles=4, phase=rng.uniform()) * g, p)
    return out * A_[:, None]


@inst
def sawbrass(f, dur, vel, rng, a=.016, r=.07, top=6500):
    """Preset 'Brass 1': nobody was ever fooled."""
    n = ns(dur + r)
    t = tt(n)
    e = np.clip(t / a, 0, 1) * (np.exp(-np.maximum(t - a, 0) / .11) * .8 + .2)
    x = unison('saw', f, n, np.minimum(500 + 1300 * vel + top * e * vel ** 1.3, 11000), rng, 4, 11, .8, .95, 4, vib=1 - .02 * np.exp(-t / .014))
    return x * adsr(n, dur, .005, .4, .75, r)[:, None] * (.35 + .65 * vel)


@inst
def housepiano(f, dur, vel, rng, **p):
    """The bright digital piano that was in every hit, sampled once and stretched."""
    a = dict(beta=.11, t60=3.2, t60hi=.9, bright=8500, B=2.5e-4 * (f / 260) ** 1.1, tilt=.75, det=(-2.5, 2.5), peaks=((240, -3, 1.2), (900, 4, 1.4), (2100, 7, 1.3), (3600, 4, 1.6)),
             hpf=170, lpf=8000, thump=.05, nz=.10, nzf=(1500, 6000), rel=.05, attack=.001)
    a.update(p)
    return shape_sat(string(f, dur, vel, rng, **a), 1.6)


@inst
def slaps(f, dur, vel, rng, pop=False):
    """Slap and pop: thumb on the low string, a finger rips the high one."""
    n = ns(dur + .05)
    t = tt(n)
    x = osc('saw', f, n, 420 + (5200 if pop else 3000) * np.exp(-t / (.035 if pop else .05)) * vel, 1.5, 4) + .5 * np.sin(TWO_PI * f * t)
    m = min(n, ns(.012))
    x[:m] += noise(m, rng, 1800, 7000) * np.exp(-tt(m) / .0025) * (1.0 if pop else .6)
    return shape_sat(x * adsr(n, dur, .0012, .22, .4, .04) * vel, 2.4, .12)


@inst
def honk(f, dur, vel, rng, tin=1.0):
    """Two small trumpets behind a bumper, a major third apart, never in tune."""
    n = ns(dur + .05)
    t = tt(n)
    p = 1 - .05 * np.exp(-t / .012) - .02 * np.clip((t - dur + .03) / .05, 0, 1)
    x = osc('reed', f * p, cut=7500, res=.9, poles=2) + .95 * osc('reed', f * 1.252 * p, cut=7500, res=.9, poles=2, phase=.3)
    return body(shape_sat(x * np.clip(t / .006, 0, 1) * gate(n, dur, .03), 2.2), ((820, 7, 2), (1750, 8, 2), (3000, 7, 2.2)), hpf=300, lpf=6500) * vel


@phrase_inst
def tinbrass(ph, rng):
    """The village band, but the size of a radio."""
    return INSTRUMENTS['brass'](ph, rng, voices=3, a=.014, hard=1.1, width=.2, scoop=1.0, vib=18)


@sound
def blink(vel, rng, hi=True):
    """The relay under the dashboard: tick ... tock. Plastic, with a short hollow ring so that it is heard without being a needle."""
    n = ns(.075)
    f = 2350 if hi else 1560
    x = modal([f, f * 1.47, f * 2.31, 690], [1, .6, .35, .45], [.052, .036, .020, .040], n)
    x += noise(n, rng, 2500, 9000) * np.exp(-tt(n) / .0016) * .5
    k = ns(.009)
    x[k:] += .45 * x[:-k]
    return shape_sat(x * np.clip(tt(n) / .0006, 0, 1), 2.6) * vel


@sound
def change(vel, rng, count=3, gap=.075, f=2350):
    """Coins into a plastic tray."""
    n = ns(gap * count * 2.2 + .35)
    out = np.zeros((n, 2))
    k, g = 0.0, gap
    for i in range(count * 2):
        q = ns(k)
        fr = f * (1, 1.19, .94, 1.31)[i % 4] * rng.uniform(.98, 1.02)
        m = n - q
        y = modal(fr * np.array([1, 1.49, 2.13, 2.87, 3.6]), np.array([1, .8, .6, .35, .2]), np.array([.26, .20, .15, .10, .06]), m)
        y[:240] += noise(240, rng, 2500, 9000) * np.exp(-tt(240) / .0012) + .5 * np.sin(TWO_PI * 420 * tt(240))
        out[q:] += pan2(y * (1 if i % 2 == 0 else .45), rng.uniform(-.4, .4))
        k += g * (1.0 if i % 2 == 0 else .55)
        g *= .93
    return out * vel * gate(n, n / SR - .1, .1)[:, None]


@sound
def pothole(vel, rng):
    """The front axle finds it, the back axle too: thump, tin, springs, change."""
    n = ns(.62)
    out = np.zeros((n, 2))
    for t0, g in ((0, 1.0), (.13, .7)):
        k = ns(t0) if t0 else 0
        m = n - k
        t = tt(m)
        y = _membrane(58, m, 1.6, .03, .11, (1, 1.6, 2.5, 3.4), (1, .7, .5, .3)) * 1.2 + noise(m, rng, 200, 1500) * np.exp(-t / .03) * .9
        y += modal([233, 410, 655, 980, 1540], [.5, .5, .4, .3, .2], [.12, .10, .08, .06, .05], m)
        out[k:] += pan2(shape_sat(y * g, 1.9, .1), 0)
    for _ in range(12):                      # everything on the dashboard
        k = ns(rng.uniform(.03, .34))
        m = ns(.05)
        f = rng.uniform(1400, 4800)
        out[k:k + m] += pan2(modal([f, f * 1.6], [1, .6], [.025, .015], m), rng.uniform(-.8, .8)) * rng.uniform(.1, .4)
    return out * vel * gate(n, .5, .1)[:, None]


@sound
def dial(vel, rng, length=.35, f0=600, f1=2600):
    """Between two stations: hiss, a whistle that slides through zero, half a word of somebody's news."""
    n = ns(length)
    u = tt(n) / length
    wh = np.abs(f1 * (u - .55) * 2.2) + 60
    x = noise(n, rng, 700, 5200) * (.75 + .4 * drift(n, rng, 30)) + .55 * np.sin(TWO_PI * np.cumsum(wh) / SR) * np.exp(-((u - .5) / .33) ** 2)
    v = body(osc('glottal', 135 * (1 + .12 * drift(n, rng, 9)), cut=6000, poles=2), ((500 + f0 * .3, 15, 4), (1500, 14, 5), (2500, 10, 5)), hpf=350, lpf=3500)
    x += v * np.clip(np.sin(TWO_PI * 11 * tt(n)), 0, 1) * (u > .3) * .5
    return bp(x, 420, 4200) * gate(n, length - .012, .012) * np.clip(tt(n) / .004, 0, 1) * vel


@sound
def skid(vel, rng, length=.5, f=1180):
    """Tyres that would rather have stayed at the last stop."""
    n = ns(length)
    u = tt(n) / length
    p = f * (1.10 - .28 * u ** 1.5) * (1 + .018 * drift(n, rng, 90) + .02 * np.sin(TWO_PI * 38 * tt(n)))
    x = osc('pulse30', p, cut=6500, poles=2) * .7 + osc('saw', p * 1.31, cut=6000, poles=2) * .45 + noise(n, rng, 900, 5500) * .6
    return body(x, ((1250, 9, 2.5), (2600, 8, 2.5)), hpf=600, lpf=6500) * np.clip(u / .06, 0, 1) * (1 - u) ** .5 * vel


def loop():
    s = Song('marshrutka', bpm=136, beats=4, bars=20, key=KEY, title='Radio Marshrutka')
    s.space(main='studio', room='room', hall='plate')
    s.delay(time=.75, fb=.30, lpf=4200)
    s.master(thr=-15.5, ratio=2.2, drive=1.3, eq=((280, -1, .9), (3000, .5, .9), (8000, 3, .7)))
    for b, n_ in ((0, 'A'), (4, 'A2'), (8, 'Radio'), (12, 'B'), (16, 'C')):
        s.section(b, n_)
    full = []
    for i, x in enumerate((A, A2, RADIO, B, C)):
        full += s.harmony(x, i * 4)

    ld = s.track('lead', 'keylead', level=0, rev=.14, dly=.16, role='lead', duck=.12)
    ld2 = s.track('lead_low', 'keylead', level=-8, pan=-.2, rev=.10, cut=2200)
    vx = s.track('chorus', 'keylead', level=0, pan=.05, rev=.24, space='hall', dly=.18, role='lead', cut=2100, vib=30, glide=.07, a=.02, fx=[chorus()])
    vx2 = s.track('chorus_low', 'keylead', level=-6, pan=-.25, rev=.24, space='hall', cut=1700, vib=30, glide=.07, a=.02)
    br = s.track('sawbrass', 'sawbrass', level=-5, pan=.12, rev=.14)
    pno = s.track('piano', 'housepiano', level=-6, pan=-.24, rev=.12, duck=.25, fx=[widen(11, .5)])
    bass = s.track('bass', 'slaps', level=-1.5, rev=0, role='bass', duck=.2, fx=[drive(1.4, .4)])
    hk = s.track('honk', 'honk', level=-2, pan=.30, rev=.12, space='room')
    radio = eq((1100, 3, 1), hpf=330, lpf=3300)
    mt = s.track('march', 'tinbrass', level=.5, rev=.06, space='room', role='lead', fx=[drive(2.2, .6), radio])
    mt2 = s.track('march2', 'tinbrass', level=-3.5, rev=.06, space='room', fx=[drive(2.2, .6), radio])
    mb = s.track('march_tuba', 'tuba', level=-2.5, rev=.05, space='room', fx=[drive(2.4, .7), eq((700, 5, 1), hpf=190, lpf=2600)])
    ac = s.track('accordion', 'accordion', level=1, rev=.10, space='room', role='lead', musette=17, a=.03, fx=[drive(1.8, .5), radio])
    ac2 = s.track('accordion2', 'accordion', level=-5, rev=.10, space='room', musette=12, fx=[drive(1.8, .5), radio])
    d = s.drums(level=-.5, rev=.06, space='room', human=(1, .04))
    d.voice('k', 'kick_house', gain=1).voice('x', 'clap', gain=0).voice('s', 'snare', gain=-4, f=205, decay=.09).voice('i', 'blink', gain=2.5, pan=.26).voice('j', 'blink', gain=1, pan=.20, hi=False)
    d.voice('o', gain=-1, pan=-.25).voice('t', 'tom_80s', gain=0).voice('m', 'tambourine', gain=1, pan=.3)
    band = s.drums('radio_drums', level=-5.5, rev=.05, space='room', role='fx', fx=[drive(2.0, .5), radio])
    fx_ = s.drums('street', level=-1, rev=.10, space='room', role='fx', human=(0, .03))

    # the hook
    for b, t in ((0, H0), (1, H1), (2, H2), (3, H3), (4, H0), (5, H1), (6, H2), (7, H4), (16, H0), (17, H1), (18, H2)):
        ld.seq(b, t, .88)
        if b >= 4:
            ld2.seq(b, t, .75, tr=-12)
        if b >= 16:
            br.seq(b, t, .7)
    ld.seq(19, 'Db6/.5!* C6/.25 Bb5/.25 Ab5/.5* F5/.5* G5/.5!* r/1.5', .92)
    ld2.seq(19, 'Db6/.5!* C6/.25 Bb5/.25 Ab5/.5* F5/.5* G5/.5!* r/1.5', .75, tr=-12)
    # brass answers in the holes
    for b, c, ps in ((4, 'Fm', 'F4 Ab4 C5'), (5, 'C7', 'E4 G4 C5'), (6, 'Fm', 'Ab4 C5 F5')):
        br.note(b, 3.5, ps.split(), .2, .9)
        br.note(b, 1.5, ps.split() if b != 5 else ['F4', 'Ab4', 'Db5'], .2, .6)
    br.seq(7, 'E4+Bb4+C5/.5!* r/.5 E4+Bb4+C5/.25* E4+Bb4+C5/.25* r/.5 F4+Ab4+C5/1! r/1', .85)
    # chorus
    vx.seq(12, CHORUS, .88)
    vx2.seq(12, CHORUS2, .75)
    ld.seq(12, 'r/3.5 Ab5/.25 F5/.25 | r/3.5 Bb5/.25 G5/.25 | r/3.25 Eb6/.25* C6/.25* r/.25 | r/2.25 F5/.25 Ab5/.25 C6/.25 Ab5/.25!* C6/.25* F6/.5!*', .7)
    br.seq(12, 'r/.5 F4+Ab4+Db5/.25!* r/2.25 F4+Ab4+Db5/.5* r/.5 | r/.5 G4+Bb4+Eb5/.25!* r/2.25 G4+Bb4+Eb5/.5* r/.5 | r/.5 G4+Bb4+Eb5/.25!* r/2.25 G4+C5+Eb5/.5* r/.5 | Ab4+C5+F5/.5!* r/.5 Ab4+C5+F5/.25* Ab4+C5+F5/.25* r/2.5', .6)
    # other people's radio
    mt.seq(8, MARCH, .95)
    mt2.seq(8, MARCH2, .85)
    for b, q, p in ((8, 0, 'G2'), (8, 1, 'D2'), (8, 2, 'G2'), (8, 3, 'D2'), (9, 0, 'D2'), (9, 1, 'A2'), (9, 2, 'G2')):
        mb.note(b, q, p, .5, .9)
        if (b, q) != (9, 2):
            mt2.note(b, q + .5, {'G': ['G4', 'B4'], 'D': ['F#4', 'C5']}['D' if b == 9 else 'G'], .2, .5)
    ac.seq(10, SIGH, .95)
    ac2.seq(10, 'r/1 A3+C4+E4/.6 r/.4 A3+C4+E4/.6 r/.4 A3+C4+E4/.6 r/.4 | r/1 G#3+D4+E4/.6 r/.4 G#3+D4+E4/.6 r/1.4', .7)
    band.pat(8, 1, k='x...x...x...x...', p='..x...x...x...x.', s='....x.....x.x.xx').pat(9, 1, k='x...x...x.......', p='..x...x...x.....', s='x.x.x.x.x.......')
    band.voice('p', 'hat_open', gain=2)

    # piano: the pattern everybody's fingers know; bass in octaves
    prev = None
    for bar_, beat, c, dur in full:
        if 8 <= bar_ < 12:
            continue
        prev = chord(c, 'A4', prev, 3)
        v = sorted(prev)
        r = bassnote(c, 'F2' if parse_chord(c)[0] in (5, 3, 1, 0) else 'Bb1')
        r = r - 12 if r > 42 else r
        cut_ = bar_ == 19
        if bar_ >= 4:
            pat = ((0, .9), (.75, .7), (1.5, .8), (2.25, .65), (3, .85), (3.5, .7)) if dur == 4 else ((0, .9), (.75, .7), (1.5, .8))
        else:
            pat = ((.5, .7), (1.5, .65), (2.5, .7), (3.5, .65)) if dur == 4 else ((.5, .7), (1.5, .65))
        for q, vel in pat:
            if not (cut_ and beat + q > 2.2) and not (bar_ == 7 and beat + q > 3.2):
                pno.note(bar_, beat + q, v, .3 if bar_ >= 4 else .22, vel)
        for q in np.arange(0, dur, .5):
            b = beat + q
            if cut_ and b >= 2.5 or (bar_ == 7 and b >= 3.4):
                continue
            up_ = q % 1 == .5
            bass.note(bar_, b, r + (12 if up_ else 0), .24 if up_ else .34, .82 if up_ else .95, pop=up_)
            if not up_ and b in (1, 3) and bar_ % 2:
                bass.note(bar_, b + .25, r, .15, .55)

    # machine drums, with the turn signal on top
    d.pat(0, 4, k='x...x...x...x...', x='....x.......x...', i='..x...x...x...x.', j='x...x...x...x...')
    d.pat(4, 3, k='x...x...x...x...', x='....x.......x...', i='..x...x...x...x.', j='x...x...x...x...', o='..x...x...x...x.', s='.......o..o.....')
    d.pat(7, 1, k='x...x...x...x...', x='....x...........', i='..x...x...x.....', j='x...x...x...x...', s='............xx..')
    d.hit(3, 3, 't', .7, f=190).hit(3, 3.25, 't', .7, f=190).hit(3, 3.5, 't', .8, f=150).hit(3, 3.75, 't', .9, f=115)
    d.pat(12, 3, k='x...x...x...x...', x='....x.......x...', i='..x...x...x...x.', j='x...x...x...x...', o='..x...x...x...x.', m='xoxoxoxoxoxoxoxo')
    d.pat(15, 1, k='x...x...x...x...', x='....x.......x.xx', i='..x...x...x...x.', j='x...x...x...x...', m='xoxoxoxoxoxoxoxo', s='........x.x.xxxx')
    d.pat(16, 3, k='x...x...x...x...', x='....x..o....x.o.', i='..x...x...x...x.', j='x...x...x...x...', o='..x...x...x...x.', m='xoxoxoxoxoxoxoxo', s='.......o..o....o')
    d.pat(19, 1, k='x...x...X.......', x='....x...X.......', i='..x...x...X...X.', j='x...x...x...X...', m='xoxoxoxoX.......')
    d.hit(4, 0, 'c', .6, pan=.3).hit(12, 0, 'c', .9, pan=-.3).hit(16, 0, 'c', .7, pan=.3).hit(0, 0, 'splash', .7, pan=-.2)

    # the road
    for b in (7, 9, 11):
        fx_.hit(b, 3.25, 'pothole', 1.0 if b != 9 else .85, gain=1.5)
        fx_.hit(b + 1, 0, 'dial', .9, end=True, length=.27, gain=1 if b != 11 else 2)
    fx_.hit(8, 0, 'dial', .35, length=.25, gain=-3).hit(10, 0, 'dial', .4, length=.3, gain=-3, f1=1700)
    fx_.hit(1, 3.5, 'change', .8, gain=1, pan=.35, count=2).hit(5, 3.5, 'change', .8, gain=0, pan=-.35, count=2, f=2100).hit(13, 3.5, 'change', .7, gain=-1, pan=.4, count=2).hit(17, 3.5, 'change', .9, gain=1, pan=-.3, count=3)
    hk.note(3, 3.5, 'Ab4', .16, .8).note(3, 3.75, 'Ab4', .2, .9)
    hk.note(19, 2.5, 'Ab4', .30, .95).note(19, 3.0, 'Ab4', .85, 1.0)
    fx_.hit(20, 0, 'skid', .9, end=True, length=.42, gain=-1, pan=-.2)
    return s


def sting():
    """Brakes, doors, next stop."""
    s = Song('marshrutka', bpm=136, beats=4, seconds=1.45, key=KEY, lufs=-12.5)
    s.space(main='studio')
    h = dict(human=(1, .02))
    l = s.track('lead', 'keylead', level=0, rev=.15, **h)
    l.seq(0, 'C5/.25! E5/.25 F5/.25 Ab5/.25 C6/.5!* C6/.25* r/.25 F6/1!', .95)
    b = s.track('brass', 'sawbrass', level=-2, pan=.15, rev=.15, **h)
    b.seq(0, 'r/1 E4+G4+C5/.5!* E4+G4+C5/.25* r/.25 F4+Ab4+C5+F5/1!', .95)
    u = s.track('bass', 'slaps', level=-2, rev=0, **h)
    u.seq(0, 'C2/.4! r/.1 C3/.4 r/.1 C2/.4! r/.1 C3/.4 r/.1 F1/.9!', 1.0)
    k = s.track('honk', 'honk', level=-3, pan=.2, rev=.1, **h)
    k.note(0, 2.62, 'Ab4', .16, .9).note(0, 2.85, 'Ab4', .25, 1.0)
    d = s.drums(level=-1, rev=.1, human=(0, .02))
    d.hit(0, 0, 'kick_house', .9).hit(0, 1, 'kick_house', .9).hit(0, 1, 'clap', .8).hit(0, 2, 'kick_house', 1).hit(0, 2, 'c', .8).hit(0, 2, 'clap', .9)
    for q in (.5, 1.5):
        d.hit(0, q, 'blink', .9, gain=4)
    d.hit(0, 2.1, 'change', .9, gain=1, count=2)
    return s


def react():
    """Honk! Tyres. Everybody's change on the floor."""
    s = Song('marshrutka', bpm=136, beats=4, seconds=.9, key=KEY, lufs=-14)
    s.space(main='room')
    k = s.track('honk', 'honk', level=0, rev=.10, human=(0, .02))
    k.note(0, 0, 'Ab4', .20, .95).note(0, .30, 'Ab4', .42, 1.0)
    d = s.drums(level=-1, rev=.10, human=(0, .02))
    d.hit(0, .55, 'skid', 1.0, length=.36, gain=1).hit(0, 1.25, 'pothole', .7, gain=-2).hit(0, 1.22, 'change', 1.0, gain=4, count=3, gap=.05)
    return s
