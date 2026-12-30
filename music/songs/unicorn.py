"""Rainbow Overload: Eurodance on four hooves, no shame at all.
A  the supersaw hook in threes over four on the floor, off-beat bass   A2  an octave of glitter on top, piano answers
B  somebody sings 'hey' to a piano, coconuts gallop   C  claps, risers, the gallop gets faster, one neigh in the hole before the drop
"""
from kit import *

KEY = 'Ab major'
BPM = 136
A = 'Ab | Cm | Db | Eb'
A2 = 'Fm | Cm | Db | Eb'
B = 'Fm | Db | Ab | Eb | Fm | Db | Ab | Eb'
C = 'Db | Eb | Fm | Eb'

HOOK = '''C6/.75! Ab5/.75 Eb6/.75! C6/.75 Bb5/.5 Ab5/.5 | Bb5/.75! G5/.75 Eb5/.75 G5/.75 Bb5/.5 C6/.5 |
          Db6/.75! Ab5/.75 F6/.75! Db6/.75 Ab5/.5 F5/.5 | Bb5/1.5! r/.5 Eb5/.25 F5/.25 G5/.25 Bb5/.25 Eb6/.5!* r/.5'''
HOOK2 = '''C6/.75! Ab5/.75 Eb6/.75! C6/.75 Bb5/.5 Ab5/.5 | Bb5/.75! G5/.75 Eb6/.75! D6/.75 Bb5/.5 G5/.5 |
           Ab5/.75! Db6/.75 F6/.75! Eb6/.75 Db6/.5 C6/.5 | Eb6/1.5! r/2.5'''
SING = '''C5/.5 Eb5/.5 Ab5/1.5! ~G5/.5 Eb5/1 | F5/1! Ab5/.5 F5/.5 ~Db5/1.5 r/.5 | C5/.5 Eb5/.5 Ab5/1.5! ~Bb5/.5 C6/1 | Bb5/2.5!_ r/1.5 |
          C6/1.5! ~Bb5/.5 Ab5/1 C6/1 | Db6/1.5! ~C6/.5 Ab5/1 F5/1 | Eb5/.5 Ab5/.5 C6/1.5! ~Eb6/.5 C6/1 | Bb5/1! Bb5/.5* C6/.5* Bb5/1! r/1'''
UP = '''Ab5/.75! F5/.75 Db6/.75! Ab5/.75 F5/.5 Ab5/.5 | Bb5/.75! G5/.75 Eb6/.75! Bb5/.75 G5/.5 Bb5/.5 |
        C6/.5! Ab5/.25 C6/.5! Ab5/.25 C6/.5! F6/.5! Eb6/.25 F6/.5! Eb6/.25 C6/.5 | Eb6/.5! Eb6/.5!* r/3'''


@phrase_inst
def hey(ph, rng, vib=20):
    """Dance-floor voice: every new note is an 'eh' that opens into 'ay'."""
    f, A, l = curves(ph, rng, glide=.05, a=.018, r=.08, dip=.22, vib=vib, vib_rate=5.9, vib_delay=.2, scoop=1.1, scoop_t=.04, drift_c=5, accent=.2)
    n = len(f)
    x = osc('glottal', f, cut=9000, poles=2) * A * (1 + .1 * l) + noise(n, rng, 1800, 8000) * A * .07
    F = lambda q: body(x, tuple((a * 1.14, g, b) for a, g, b in q), hpf=230, lpf=8000, tilt=1.0)
    a_, i_ = F(((620, 13, 5), (1650, 11, 6), (2600, 10, 7), (3600, 8, 6))), F(((390, 12, 5), (2150, 12, 7), (2900, 11, 8), (3600, 8, 6)))
    w = np.zeros(n)
    for t0, d, m, v in ph:
        i = ns(max(t0, 0))
        w[i:] = np.clip((tt(n - i) - d * .45) / max(d * .5, .05), 0, 1)
    return a_ * (1 - w * .75) + i_ * w * .75


@inst
def donk(f, dur, vel, rng):
    """Off-beat bass: a hard rubber ball with a pitch."""
    n = ns(dur + .05)
    t = tt(n)
    p = f * (1 + 1.6 * np.exp(-t / .009))
    ph = TWO_PI * np.cumsum(p) / SR
    x = np.sin(ph + 2.4 * vel * np.exp(-t / .07) * np.sin(2 * ph)) + .45 * osc('saw', p, cut=300 + 2200 * np.exp(-t / .06), res=1.4)
    return shape_sat(x * adsr(n, dur, .002, .18, .55, .04) * vel, 2.2, .1)


@inst
def neigh(f, dur, vel, rng, rate=13.5):
    """A happy horse: leaps up, trills all the way down, ends in a snort."""
    n = ns(dur + .16)
    t = tt(n)
    u = np.clip(t / dur, 0, 1)
    r = np.cumsum(rate * (1.15 - .45 * u)) / SR
    w = np.sin(TWO_PI * r)
    p = f * np.interp(u, (0, .08, .22, .5, 1), (.75, 1.45, 1.5, 1.2, .72)) * (1 + (.03 + .10 * np.clip(u * 3, 0, 1)) * w) * (1 + .015 * drift(n, rng, 50))
    x = (osc('glottal', p, cut=9000, poles=2) + .35 * osc('saw', p, cut=7000, poles=2)) * (1 + (.25 + .45 * u) * w) + noise(n, rng, 1500, 8000) * (.10 + .15 * u)
    x = shape_sat(x * np.clip(t / .015, 0, 1) * gate(n, dur, .05), 1.6)
    y = body(x, ((820, 12, 3), (1900, 13, 4), (3100, 11, 5)), hpf=380, lpf=8500)
    s = noise(n, rng, 300, 2600) * (1 + .8 * np.sin(TWO_PI * 26 * t)) * np.clip((t - dur * .93) / .02, 0, 1) * np.exp(-np.maximum(t - dur * .95, 0) / .045)
    return (y + s * .5) * vel


@sound
def hoof(vel, rng, f=760):
    """Half a coconut on a kitchen board."""
    n = ns(.11)
    x = modal([f, f * 1.38, f * 2.5, f * .52], [1, .55, .25, .6], [.045, .035, .02, .06], n)
    k = ns(.005)
    x[:k] += noise(k, rng, 800, 4000) * np.exp(-tt(k) / .0015) * .8
    return shape_sat(x * vel, 1.4)


def gallop(d, bar, beats, vel=.7, first=0.0, step_=.5):
    """da-da-DUM ... two sixteenths and a landing."""
    q = first
    while q < first + beats - 1e-6:
        for o, k, v in ((0, 'y', 1.0), (step_ * .5, 'z', .62), (step_ * .75, 'y', .75)) if step_ >= .5 else ((0, 'y', 1.0), (step_ * .5, 'z', .7)):
            d.hit(bar, q + o, k, vel * v)
        q += step_


def loop():
    s = Song('unicorn', bpm=BPM, beats=4, bars=20, key=KEY, title='Rainbow Overload')
    s.space(main='plate', room='studio')
    s.delay(time=.75, fb=.32, lpf=5000, hpf=500)
    s.master(thr=-17, ratio=2.1, drive=1.2, eq=((52, -2, .9), (300, -2, .9), (2600, 1, .8), (8000, 1, .7)))
    for b, n_ in ((0, 'A'), (4, 'A2'), (8, 'B'), (16, 'C')):
        s.section(b, n_)
    ha, ha2, hb, hc = s.harmony(A, 0), s.harmony(A2, 4), s.harmony(B, 8), s.harmony(C, 16)
    full = ha + ha2 + hb + hc

    saw = s.track('supersaw', 'supersaw', level=0, rev=.18, dly=.16, role='lead', duck=.25, cut=8000, voices=7, spread=20, d=.3, s=.6, r=.09, fx=[eq((1200, 2, .8), hpf=260)])
    sub8 = s.track('supersaw_low', 'supersaw', level=-7, rev=.12, duck=.3, cut=4200, voices=5, spread=16, d=.3, s=.6, r=.08, fx=[eq(hpf=200)])
    glit = s.track('glitter', 'pluck_synth', level=-9, pan=.2, rev=.3, dly=.25, shape='square', cut=2400, env=2.0, decay=.10, voices=2, spread=8)
    vox = s.track('hey', 'hey', level=0, rev=.22, dly=.16, role='lead')
    chor = s.track('choir', 'choir', level=-10, rev=.28, vowel='a', a=.05, r=.15)
    pno = s.track('piano', 'piano', level=-4.5, pan=-.18, rev=.14, duck=.12, bright=6500, fx=[comp(-14, 3, .005, .1), eq((2800, 3, .8), hpf=200)])
    pad_ = s.track('pad', 'pad', level=-11, rev=.25, duck=.55, cut=2200, a=.05, r=.25, voices=6, spread=18, fx=[eq(hpf=280)])
    horse = s.track('horse', 'neigh', level=-1, pan=.15, rev=.18, dly=.1, role='lead')
    bass = s.track('bass', 'donk', level=-1.5, rev=0, role='bass', duck=.2)
    d = s.drums(level=-.5, rev=.06, space='room')
    d.voice('k', 'kick_house', gain=0, decay=.15, click=.45).voice('x', gain=0).voice('s', 'snare_trap', gain=-1).voice('o', gain=2, pan=.15, decay=.10).voice('h', gain=0, pan=-.2)
    d.voice('m', gain=1, pan=-.35).voice('q', 'tom_80s', gain=-1, pan=-.35, f=210).voice('w', 'tom_80s', gain=-1, pan=.35, f=150)
    hv = s.drums('hooves', level=-7, rev=.10, role='perc', space='room')
    hv.voice('y', 'hoof', gain=0, pan=-.25, f=700).voice('z', 'hoof', gain=0, pan=.25, f=930)
    fx_ = s.drums('fx', level=-11, rev=.3, role='fx')

    # hook
    saw.seq(0, HOOK, .85)
    sub8.seq(0, HOOK, .8, tr=-12)
    saw.seq(4, HOOK2, .92)
    sub8.seq(4, HOOK2, .85, tr=-12)
    glit.seq(4, HOOK2, .7, tr=12)
    glit.seq(2, 'r/4 | r/2 Eb6/.25 F6/.25 G6/.25 Bb6/.25 Eb7/.5!* r/.5', .8)
    saw.seq(16, UP, .75, dyn=(.65, 1.15), cut=5200)
    sub8.seq(16, UP, .7, tr=-12, dyn=(.6, 1.1))
    # voice and its friends
    vox.seq(8, SING, .85)
    chor.seq(12, '''Ab4+C5+Eb5/3.5! r/.5 | Ab4+Db5+F5/3.5! r/.5 | Ab4+C5+Eb5/3.5! r/.5 | G4+Bb4+Eb5/3! r/1''', .75)
    vox.seq(3, 'r/3 Eb5/.6!* r/.4', .7)
    vox.seq(17, 'r/3 Eb5/.5!* r/.5 | r/3 F5/.5!* r/.5', .7)

    # piano: the stab pattern everybody knows how to dance to; keeps quiet while the hook is new
    prev = None
    for bar_, beat, c, dur in full:
        prev = chord(c, 'Eb4', prev, 3)
        v = prev
        if 4 <= bar_ < 7:
            for q, vv in ((.5, .8), (1.25, .65), (2, .8), (2.75, .65), (3.5, .8)):
                pno.note(bar_, q, v, .22, vv)
        elif 8 <= bar_ < 16:
            r = bassnote(c, 'Ab2')
            for q, vv, top in ((0, .85, 0), (.75, .7, 0), (1.5, .85, 1), (2.25, .65, 0), (3, .8, 1), (3.5, .7, 0)):
                if bar_ == 15 and q > 1.5:
                    continue
                pno.note(bar_, q, v + ([v[0] + 12] if top else []), .3, vv)
            pno.note(bar_, 0, [r, r + 12], .7, .8).note(bar_, 1.5, [r, r + 12], .7, .7)
        elif 16 <= bar_ < 19:
            for i, q in enumerate(np.arange(0, 4, 1 if bar_ == 16 else .5)):
                pno.note(bar_, q, [p + 12 for p in v] if bar_ == 18 else v, .28, .7 + .05 * (bar_ - 16) + (.1 if q % 1 == 0 else 0))
        if bar_ < 8 or 12 <= bar_ < 16:
            pad_.note(bar_, 0, chord(c, 'C4', None, 3), 3.9 if bar_ != 7 else 1.4, .7)
    pno.note(19, 0, ['G4', 'Bb4', 'Eb5', 'G5'], .3, .95).note(19, .5, ['G4', 'Bb4', 'Eb5', 'G5'], .3, 1.0)
    pno.seq(6, 'r/4 | r/2 G5+G6/.5!* Ab5+Ab6/.5* Bb5+Bb6/.5* r/.5', .85)

    # bass
    n_ = len(full)
    for i, (bar_, beat, c, dur) in enumerate(full):
        b, nx = bassnote(c, 'C2'), bassnote(full[(i + 1) % n_][2], 'C2')
        if bar_ == 19:
            bass.note(19, 0, b, .3, 1).note(19, .5, b, .3, 1)
            continue
        if 16 <= bar_:
            for q in np.arange(0, 4, .5):
                bass.note(bar_, q, b, .3, .85 if q % 1 else .7)
            continue
        if 8 <= bar_ < 12:
            bass.note(bar_, 0, b, 1.3, .8).note(bar_, 1.5, b, 1.2, .8).note(bar_, 3, b + 12, .4, .7).note(bar_, 3.5, b + 7, .4, .7)
            continue
        for q in (.5, 1.5, 2.5, 3.5):
            if bar_ == 7 and q > 1.5:
                break
            bass.note(bar_, q, b if q < 3 else nx if bar_ % 2 else b, .36, .95)
            if bar_ >= 4:
                bass.note(bar_, q + .25, b + 12, .18, .65)

    # drums
    d.pat(0, 4, k='x...x...x...x...', x='....x.......x...', o='..x...x...x...x.', h='x..xx..xx..xx..x')
    d.pat(3, 1, s='............x.xx')
    d.pat(4, 3, k='x...x...x...x...', x='....x.......x...', s='....o.......o..g', o='..x...x...x...x.', h='xx.xxx.xxx.xxx.x', m='x.oxx.oxx.oxx.ox')
    d.pat(7, 1, k='x...x...........', x='....x...........', o='..x...x.........', q='........xx......', w='..........xx....', s='............xxXX')
    d.pat(8, 4, k='x...............', h='x.o.x.o.x.o.x.o.', x='............o...')
    d.pat(12, 3, k='x...x...x...x...', x='....x.......x...', h='x.o.x.o.x.o.x.o.', m='..x...x...x...x.')
    d.pat(15, 1, k='x...x...x.......', x='....x.......x...', s='............xxXX', m='..x...x.........')
    d.pat(16, 1, k='x...x...x...x...', s='..x...x...x...x.', x='....x.......x...')
    d.pat(17, 1, k='x...x...x...x...', s='..x.x.x...x.x.x.', x='....x.......x...')
    d.pat(18, 1, k='x...x...x...x...', s='x.x.x.x.xxxxxxXX', x='x...x...x...x...')
    d.pat(19, 1, k='x.x.............', x='x.x.............')
    d.hit(0, 0, 'c', .8, pan=.35).hit(4, 0, 'c', .7, pan=-.35).hit(8, 0, 'splash', .6, pan=.3).hit(12, 0, 'c', .6, pan=.3)

    # the horse
    gallop(hv, 7, 2, .8, first=1.75, step_=.5)
    for b in range(8, 15):
        gallop(hv, b, 4, .62 if b < 12 else .5, step_=1.0 if b < 10 else .5)
    gallop(hv, 16, 4, .6, step_=1.0)
    gallop(hv, 17, 4, .65, step_=.5)
    gallop(hv, 18, 4, .7, step_=.25)
    gallop(hv, 19, 1, .85, first=3.0, step_=.5)
    horse.note(19, .95, 'Bb4', 1.9, .95)
    horse.note(7, 2.0, 'Bb4', 1.5, .6)

    P = ('Ab5', 'C6', 'Eb6', 'Ab6', 'C7', 'Eb7')
    fx_.hit(0, 0, 'reverse_cymbal', .9, end=True, length=.8).hit(19, 0, 'riser', .9, end=True, length=4.5, hi=11000).hit(4, 0, 'sparkle', .7, pitches=P)
    fx_.hit(8, 0, 'whoosh', .8, end=True, length=.7).hit(12, 0, 'sparkle', .6, pitches=P[::-1]).hit(16, 0, 'sparkle', .5, pitches=('Db6', 'F6', 'Ab6', 'Db7'))
    return s


def sting():
    """Gallop, glitter, the brightest chord in the shop, 'hey!'."""
    s = Song('unicorn', bpm=BPM, beats=4, seconds=1.5, key=KEY, lufs=-12.5)
    s.space(main='plate')
    h = s.drums('hooves', level=-3, rev=.1)
    for q, k, v in ((0, 760, .8), (.25, 930, .6), (.5, 760, .9), (.75, 930, .7)):
        h.hit(0, q, 'hoof', v, f=k)
    w = s.track('supersaw', 'supersaw', level=0, rev=.22, r=.2)
    w.note(0, 1, ['Ab3', 'Eb4', 'Ab4', 'C5', 'Eb5', 'C6'], .4, .95).note(0, 1.75, ['Ab3', 'Eb4', 'Ab4', 'C5', 'Eb5', 'Eb6'], 1.4, 1)
    p = s.track('piano', 'piano', level=-3, rev=.15, bright=7000)
    p.note(0, 1, ['Ab4', 'C5', 'Eb5', 'Ab5'], .4, 1).note(0, 1.75, ['Ab4', 'C5', 'Eb5', 'Ab5'], 1.2, 1)
    v = s.track('hey', 'hey', level=0, rev=.2)
    v.seq(0, 'r/1.75 Eb5+Ab5/1.1!', .95)
    b = s.track('bass', 'donk', level=-3, rev=0)
    b.note(0, 1, 'Ab1', .4, 1).note(0, 1.75, 'Ab1', 1.0, 1)
    d = s.drums(level=-3, rev=.15)
    d.hit(0, 1, 'k', 1).hit(0, 1, 'x', .8).hit(0, 1.75, 'k', 1).hit(0, 1.75, 'x', 1).hit(0, 1.75, 'c', .6)
    d.hit(0, 1.75, 'sparkle', .6, pitches=('Ab6', 'C7', 'Eb7', 'Ab7'))
    return s


def react():
    """Glitter up, whinny down."""
    s = Song('unicorn', bpm=BPM, beats=4, seconds=.9, key=KEY, lufs=-14)
    s.space(main='studio')
    d = s.drums(level=-4, rev=.2)
    d.hit(0, 0, 'sparkle', 1, pitches=('Ab5', 'Bb5', 'C6', 'Eb6', 'F6', 'Ab6', 'C7', 'Eb7'), gap=.028)
    h = s.track('horse', 'neigh', level=0, rev=.15)
    h.note(0, .5, 'Ab4', 1.2, 1)
    return s
