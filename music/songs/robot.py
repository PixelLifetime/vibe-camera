"""Cardboard Robot: electro-funk from the kitchen table. The robot has learned to talk this morning and will not stop.
A  'bi bi BO', falls, rises, asks   A2  the synth brass answers, gears jam at the end   B  the robot sings (it has practised)
C  robot and bass talk past each other, it gets stuck on one syllable, power cut, somebody winds it up again
"""
from kit import *
from kit import _membrane

KEY = 'G minor'
BPM = 112
A = 'Gm7 | C9 | F9 | D7#9'
A2 = 'Gm7 | C9 | Eb9 | D7#9'
B = 'Ebmaj7 | F | Dm7 | Gm7 D7#9'
C = 'Gm7 | Gm7 | Gm7 | D7#9'

# root, root, octave hop, then a chromatic slide: down = statement, up = question
HOOK = '''G4/.25! G4/.25 r/.25 G5/.25!* r/.5 D5/.25 C#5/.25 C5/.5! r/.25 Bb4/.25* r/1 |
          G4/.25! G4/.25 r/.25 G5/.25!* r/.5 Bb4/.25 B4/.25 C5/.5! r/.25 D5/.25* r/1 |
          F4/.25! F4/.25 r/.25 F5/.25!* r/.5 Eb5/.25 D5/.25 C5/.5! r/.25 A4/.25* r/1 |
          r/.5 D5/.25! D5/.25 Eb5/.5!* D5/.5* r/.5 C5/.25 A4/.25 F#4/.5! r/.5'''
SAY = 'bi bi bop da i o wap | bi bi bop wo o a dip | bi bi bop da i o wap | do da dip dop wa o ua'
HOOK2 = '''G4/.25! G4/.25 r/.25 G5/.25!* r/.5 D5/.25 C#5/.25 C5/.5! r/.25 Bb4/.25* r/1 |
           G4/.25! G4/.25 r/.25 G5/.25!* r/.5 Bb4/.25 B4/.25 C5/.5! r/.25 D5/.25* r/1 |
           Eb5/.25! Eb5/.25 r/.25 G5/.25!* r/.5 F5/.25 E5/.25 Eb5/.5! r/.25 Db5/.25* r/1 |
           D5/.25! D5/.25 r/.25 F#5/.25!* r/.5 A5/1!_ r/1.5'''
SAY2 = 'bi bi bop da i o wap | bi bi bop wo o a dip | bi bi bop da i o wap | bi bi bop wau'
SING = '''G4/1.5! ~Bb4/.5 ~D5/1.5 r/.5 | C5/1.5! ~A4/.5 ~F5/1.5 r/.5 | A5/1.5! ~F5/.5 ~D5/1.5 r/.5 | F5/.5! D5/.5* Bb4/.5* r/.5 A4/.5! C5/.5* F#5/.5!* r/.5'''
SING_LOW = '''D4/1.5! ~G4/.5 ~Bb4/1.5 r/.5 | A4/1.5! ~F4/.5 ~C5/1.5 r/.5 | F5/1.5! ~D5/.5 ~A4/1.5 r/.5 | D5/.5! Bb4/.5* G4/.5* r/.5 F#4/.5! A4/.5* C5/.5!* r/.5'''

_V = {'a': ((760, 24, 6), (1230, 22, 8), (2550, 20, 9), (3500, 14, 8)), 'o': ((470, 24, 6), (860, 20, 8), (2450, 14, 9), (3400, 10, 8)),
      'u': ((330, 24, 5), (720, 15, 7), (2300, 9, 9), (3300, 7, 8)), 'e': ((500, 23, 6), (1800, 22, 9), (2550, 21, 9), (3500, 14, 8)),
      'i': ((310, 21, 5), (2150, 24, 10), (2950, 23, 10), (3600, 16, 8))}


@phrase_inst
def voco(ph, rng, v='o', w='', c='b', p='', buzz=.45, slide=.07, size=1.0):
    """Talking synth: a dead straight buzz through a mouth. v the vowel, w where it goes, c = b d w or '' how it opens, p = it shuts with a snap."""
    end = max(t + d for t, d, _, _ in ph)
    if p:
        ph = [(t, d if i + 1 < len(ph) else min(d, .16), m, q) for i, (t, d, m, q) in enumerate(ph)]
    f, A, _ = curves(ph, rng, glide=.012, a=.004, r=.028, dip=.25, dipw=.010, vib=0, drift_c=0, sag=0, accent=.25)
    n = len(f)
    t = tt(n)
    x = osc('saw', f, cut=9500, poles=2) + buzz * osc('pulse22', f * .5, cut=6000, poles=2) + .06 * noise(n, rng, 2500, 9000)
    x = shape_sat(x * A, 1.6)
    r0 = np.sqrt((x ** 2).mean()) * 5

    def F(k):                                   # 'i' and 'u' would whisper next to 'a': most of the difference is taken out
        z = body(x, tuple((q * size, g, b) for q, g, b in _V[k]), hpf=190, lpf=6200, tilt=-.4)
        return z * (r0 / (np.sqrt((z ** 2).mean()) + 1e-9)) ** .75
    y = F(v)
    if w:
        L = max(.05, min(.30, end * .75))
        u = np.clip(t / L, 0, 1)
        y = y * (1 - u) + F(w) * u
    if c == 'b':                                # lips: muffled, then open
        m = np.clip(t / .022, 0, 1) ** 1.5
        y = y * m + lp(y, 420) * (1 - m) * 1.5
        y[:ns(.03)] += _membrane(150, ns(.03), .8, .01, .010)[:len(y)] * .5 * ph[0][3]
    elif c == 'd':                              # tongue: a tick
        k = min(n, ns(.02))
        y[:k] += noise(k, rng, 2200, 6500) * np.exp(-tt(k) / .004) * .9 * ph[0][3]
    elif c == 'w':
        m = np.clip(t / slide, 0, 1) ** 1.6
        y = y * m + F('u') * (1 - m)
    if p:
        i = ns(end if end < .16 else .16)
        k = min(ns(.012), n - i)
        if k > 0:
            y[i:i + k] += noise(k, rng, 500, 2500) * np.exp(-tt(k) / .003) * .5 * ph[0][3]
    return y


def say(track, bar, text, words, vel=.85, **kw):
    """seq() with lyrics: one syllable per new note, slurred notes share it. 'bop' = b + o + shut, 'wau' = w + a gliding to u."""
    n0 = len(track.ev)
    out = track.seq(bar, text, vel, **kw)
    syl = iter(words.replace('|', ' ').split())
    for e in track.ev[n0:]:
        if e['slur']:
            continue
        m = re.fullmatch(r'([bdw]?)([aeiou])([aeiou]?)(p?)', next(syl))
        e['kw'].update(c=m[1], v=m[2], w=m[3], p=m[4])
    assert next(syl, None) is None, 'syllables left over'
    return out


@phrase_inst
def rubber(ph, rng, cut=330, snap=3.1, res=2.4, glide=.055, sub=.28, drive=2.8):
    """Rubber-band bass: resonant filter that says 'bow' on every note, slides when slurred."""
    f, A, _ = curves(ph, rng, glide=glide, a=.003, r=.04, dip=.10, vib=0, drift_c=1, sag=.1, accent=.2)
    n = len(f)
    on = np.zeros(n)
    for t0, d, m, v in ph:
        i = ns(max(t0, 0))
        on[i:] = np.exp(-tt(n - i) / .085) * v
    c = cut * 2 ** (snap * on) * (.8 + .4 * A)
    x = .55 * osc('saw', f * 1.002, cut=c, res=res) + .45 * osc('square', f * .998, cut=c, res=res, phase=.3) + sub * sine(f)
    return shape_sat(x * A, drive, .15)


@sound
def ratchet(vel, rng, length=1.0, r0=26, r1=5, up=False):
    """A gear and its pawl: clicks that slow down from r0 to r1 a second (or the other way round), wood and tin."""
    n = ns(length + .12)
    out = np.zeros((n, 2))
    t0, i = 0.0, 0
    while t0 < length:
        u = t0 / length
        r = r0 * (r1 / r0) ** u
        m = ns(.07)
        f = (1050 if i % 2 else 1290) * (1 + .25 * u * (1 if r1 > r0 else -1)) * rng.uniform(.97, 1.03)
        y = modal([f, f * 1.83, f * 2.71, f * 4.1, 330], [1, .8, .5, .3, .7], [.05, .035, .03, .02, .05], m)
        y[:ns(.004)] += noise(ns(.004), rng, 1500, 8000) * 1.2
        k = ns(t0)
        y = y[:n - k]
        out[k:k + len(y)] += pan2(y * rng.uniform(.75, 1), .35 * math.sin(i * 1.3))
        t0 += 1 / r
        i += 1
    return shape_sat(out * vel, 1.5)


@sound
def clank(vel, rng, f=410):
    """A saucepan lid that has been promoted to dish antenna."""
    n = ns(.45)
    x = modal(f * np.array([1, 1.63, 2.41, 3.27, 4.6, 6.1]), [1, .9, .8, .6, .4, .3], [.22, .30, .2, .14, .1, .06], n)
    x[:ns(.01)] += noise(ns(.01), rng, 1200, 7000) * np.exp(-tt(ns(.01)) / .002) * 1.2
    return shape_sat(x * vel, 1.4) * gate(n, .38, .06)


@sound
def servo(vel, rng, f0=300, f1=900, length=.22):
    """Small electric motor: zzip."""
    n = ns(length + .02)
    u = np.clip(tt(n) / length, 0, 1)
    f = f0 * (f1 / f0) ** (u * u * (3 - 2 * u))
    x = osc('pulse30', f, cut=5000, poles=2) * (1 + .5 * np.sin(TWO_PI * 60 * tt(n))) + .15 * noise(n, rng, 2000, 7000)
    return body(x, ((1400, 9, 2), (3100, 8, 2)), hpf=350) * np.sin(np.pi * np.clip(u, 0, 1)) ** .5 * vel * gate(n, length, .02)


@sound
def steam(vel, rng, length=.3):
    n = ns(length)
    u = tt(n) / length
    x = np.stack([noise(n, rng, 2500, 9500), noise(n, rng, 2500, 9500)], 1)
    return x * (np.clip(u / .04, 0, 1) * (1 - u) ** 1.7)[:, None] * vel


class Wound(Song):
    """A band driven by clockwork: jams = [(beat, slow, until)]: the whole mix runs down within `slow` beats and is silent `until` that beat.
    `over` is a drum kit that the jam does not touch."""
    jams, over = (), None

    def finish(self, mix):
        B = 60 / self.bpm * SR
        g = np.ones(self.n)
        y = mix.copy()
        for a, slow, until in self.jams:
            i, k, e = int(a * B), int(slow * B), int(round(until * B))
            u = np.arange(k) / k
            p = i + k * (u - u ** 2 / 2) * 1.0
            j = np.clip(p.astype(int), 0, self.n - 2)
            fr = (p - j)[:, None]
            y[i:i + k] = mix[j] * (1 - fr) + mix[j + 1] * fr
            g[i:i + k] = np.clip((1 - u) / .22, 0, 1) ** .7
            g[i + k:e] = 0
            m = ns(.003)
            g[e - m:e] = np.linspace(0, 1, m)
        y *= g[:, None]
        if self.over is not None:
            y = y + self.over.render()
        return super().finish(y)


def loop():
    s = Wound('robot', bpm=BPM, beats=4, bars=16, key=KEY, title='Cardboard Robot', swing=.54, swing_unit=.25)
    s.space(main='studio', room='room')
    s.delay(time=.75, fb=.28, lpf=4200, hpf=450)
    s.master(thr=-17, ratio=2.0, drive=1.2, eq=((48, -3, .9), (300, -1, .9), (1300, 2, .8)))
    for b, n_ in ((0, 'A'), (4, 'A2'), (8, 'B'), (12, 'C')):
        s.section(b, n_)
    ha, ha2, hb, hc = s.harmony(A, 0), s.harmony(A2, 4), s.harmony(B, 8), s.harmony(C, 12)
    full = ha + ha2 + hb + hc

    bot = s.track('robot', 'voco', level=0, rev=.10, dly=.10, role='lead', human=(2, .03))
    low = s.track('robot_low', 'voco', level=-7, pan=-.3, rev=.12, human=(2, .03), size=.92)
    hi = s.track('robot_hi', 'voco', level=-8, pan=.35, rev=.15, human=(2, .03), size=1.12)
    brs = s.track('synthbrass', 'supersaw', level=-4.5, rev=.12, cut=3600, a=.004, d=.18, s=.5, r=.06, voices=5, spread=14, env=.8, fx=[eq((1500, 2, .8), hpf=260)])
    stab = s.track('stab', 'pluck_synth', level=-9, pan=.3, rev=.10, shape='square', cut=1300, env=2.4, decay=.08, res=1.8, voices=2, fx=[wah(lo=600, hi=2600)])
    blip_ = s.track('bleep', 'lead_synth', level=-7, pan=.45, rev=.12, dly=.22, shape='square', cut=4200, vib=0, voices=2, spread=4, glide=.02, r=.03)
    pad_ = s.track('pad', 'pad', level=-11, rev=.2, duck=.4, cut=1500, a=.08, r=.25, fx=[chorus()])
    bass = s.track('bass', 'rubber', level=-1.5, rev=0, role='bass', duck=.15)
    d = s.drums(level=-.5, rev=.06, space='room')
    d.voice('k', 'kick_808', gain=0, f0=49, decay=.16).voice('s', 'snare_trap', gain=-1).voice('x', gain=0).voice('h', gain=0, pan=.2, decay=.032).voice('o', gain=0, pan=.2, decay=.11)
    d.voice('u', 'cowbell', gain=0, pan=-.35, f=545).voice('r', 'rim', gain=0, pan=.4)
    d.voice('q', 'tom', gain=-1, pan=-.3, f=205).voice('w', 'tom', gain=-1, pan=.05, f=150).voice('e', 'tom', gain=-1, pan=.35, f=108)
    fx_ = s.drums('gears', level=-10, rev=.10, role='fx', space='room')
    s.over = Drums(s, 'over', level=-6, rev=0, role='fx')

    # the robot
    say(bot, 0, HOOK, SAY, .85)
    say(bot, 4, HOOK2, SAY2, .9)
    say(low, 4, HOOK2, SAY2, .8, tr=-12)
    say(bot, 8, SING, 'wu wu wa do dap dop da di dap', .9)
    say(low, 8, SING_LOW, 'wu wu wa do dap dop da di dap', .85)
    # C: question, answer, question ... stuck
    say(bot, 12, '''G4/.25! G4/.25 r/.25 G5/.25!* r/.5 F5/.25 G5/.25 r/2 | Bb4/.25! Bb4/.25 r/.25 Bb5/.25!* r/.5 G5/.25 Bb5/.25 r/2 |
                    G4/.5! G4/.5 G4/.25! G4/.25 G4/.25 G4/.25 G#4/.25! G#4/.25 A4/.25 A4/.25 Bb4/.125! Bb4 B4 B4 C5! C5 C#5 C#5 | D5/2!_ r/2''',
        'bi bi bop bo dip bi bi bop bo dip ' + 'bi ' * 18 + 'wau', .88)

    # synth brass: pokes in the rests of the second round, long swells under the song
    brs.seq(4, '''r/2.75 F4+Bb4+D5/.25!* r/.25 G4+Bb4+D5/.5!* r/.25 | r/3 E4+Bb4+D5/.25!* r/.25 E4+G4+C5/.25!* r/.25 |
                  r/2.75 G4+Db5+F5/.25!* r/.25 G4+Bb4+Eb5/.5!* r/.25 | r/4''', .85)
    brs.note(0, 0, ['F4', 'Bb4', 'D5'], .22, 1.0).note(2, 0, ['Eb4', 'A4', 'C5'], .22, .9)
    bot.auto([(0, 0), (7.9, 0), (8, -1.2), (11.9, -1.2), (12, 0), (16, 0)])
    brs.seq(11, 'r/2 F#4+C5+F5/.5!* r/.5 F#4+C5+F5/.25!* r/.75', .8)
    brs.seq(12, 'r/2 r/.5 G4+Bb4+D5/.25!* r/1.25 | r/2 r/.5 G4+Bb4+F5/.25!* r/.25 G4+Bb4+D5/.25!* r/.75', .75)
    prev = None
    for bar_, beat, c, dur in full:         # scratchy off-beat stabs
        prev = chord(c, 'G4', prev, 3)
        if bar_ in (7, 14, 15):
            continue
        for q, v in ((.5, .6), (1.25, .5), (1.75, .75), (3.5, .6)) if bar_ < 8 else ((.75, .5), (1.75, .7)) if bar_ < 12 else ((.5, .5),):
            if beat <= q < beat + dur:
                stab.note(bar_, q, prev, .18, v)
    prev = None
    for bar_, beat, c, dur in hb:
        prev = chord(c, 'Bb3', prev, 4)
        pad_.note(bar_, beat, prev, dur * .96, .7)
    blip_.seq(8, 'r/3 Bb5/.25 D6/.25! G6/.25* r/.25 | r/3 A5/.25 C6/.25! F6/.25* r/.25 | r/3 A5/.25 F5/.25! D6/.25* r/.25 | r/4', .8)
    blip_.seq(3, 'r/3.5 A5/.125 C6 D6 F#6', .7)

    # bass: sits on the one, springs an octave, slides into the next bar; fills where the robot breathes
    n_ = len(full)
    for i, (bar_, beat, c, dur) in enumerate(full):
        b = bassnote(c, 'A#1')
        nx = bassnote(full[(i + 1) % n_][2], 'A#1')
        N = lambda q, p, dd, v, sl=False: bass.note(bar_, beat + q, p, dd, v, sl)
        if bar_ < 8 and dur == 4:
            N(0, b, .42, 1); N(.75, b + 12, .16, .75); N(1.5, b + 10, .2, .7); N(1.75, b + 12, .2, .85)
            if bar_ == 7:
                N(2, b, 1.9, .9)
            elif bar_ % 2 == 0:
                N(2.25, b, .2, .8); N(3, b, .2, .9); N(3.25, b + 7, .2, .75); N(3.5, b + 10, .25, .85); N(3.75, b + 12, .22, .8, True)
            else:
                N(2.25, b, .2, .8); N(3, b + 12, .25, .9); N(3.25, b + 10, .25, .8, True); N(3.5, b + 7, .2, .75); N(3.75, nx + (1 if nx < b else -1), .22, .85)
        elif bar_ < 12:
            if dur == 4:
                N(0, b, 1.3, .95); N(1.5, b, .2, .7); N(1.75, b + 12, .2, .8); N(2.5, b, .45, .8); N(3, b + 7, .4, .75); N(3.5, b + 12, .25, .8); N(3.75, nx, .22, .75, True)
            else:
                N(0, b, .4, .95); N(.75, b + 12, .2, .75); N(1.5, b + 7, .2, .8)
    bass.seq(12, '''G1/.5! r/1.5 r/.25 G2/.25! F2/.25 G2/.25* D2/.25! ~F2/.25 ~G2/.25 r/.25 | G1/.5! r/1.5 r/.25 Bb2/.25! G2/.25 Bb2/.25* F2/.25! ~F#2/.25 ~G2/.25 r/.25 |
                    G1/.5! G1/.5 G1/.5! G1/.5 G#1/.5! A1/.5 Bb1/.25 B1/.25 C2/.25 C#2/.25 | D2/2!_ r/2''', .9)

    # machine
    kk, cc = 'x..x..x...x.....', 'x..x..x.x..x..x.'
    d.pat(0, 3, k=kk, s='....X.......X...', x='....x.......x...', h='x.oxx.o.x.oxx.o.', u=cc)
    d.pat(3, 1, k='x..x..x.........', s='....X.......X..x', x='....x.......x...', h='x.oxx.o.x.......', r='........x.xx....')
    d.pat(4, 3, k='x..x..x...x..x..', s='....X.......X..g', x='....x.......x...', h='xoxxxoxoxoxxxoxo', o='..............x.', u=cc)
    d.pat(7, 1, k='x..x..x.x.......', s='....X...X.......', x='....x...x.......', h='xoxxxoxx........')
    d.pat(8, 3, k='x.........x.....', x='....x.......x...', h='..x...x...x...x.', r='...x..x....x..x.', q='.............x..', w='..............x.')
    d.pat(11, 1, k='x.......x.......', x='....x.......X...', s='............X.xx', h='..x...x...x.....', q='.........xx.....')
    d.pat(12, 2, k='x..x............', x='....x...........', s='....X...........', u='........x.xx.x.x', h='x.o.x.o.o.o.o.o.')
    d.pat(14, 1, k='x...x...x...x...', s='........x.x.xxXX', r='x.x.xxxx........', h='..x...x...x...x.')
    d.hit(15, 0, 'k', 1).hit(15, 0, 's', .9).hit(15, 0, 'x', .9).hit(15, 0, 'splash', .5)
    d.hit(0, 0, 'splash', .6, pan=.3).hit(4, 0, 'splash', .5, pan=-.3).hit(8, 0, 'c', .55, pan=.3)

    # kitchen-table engineering
    for b, q, f in ((0, 3, 410), (2, 3, 366), (5, 3.5, 410), (9, 3.5, 460)):
        fx_.hit(b, q, 'clank', .7, f=f, pan=-.4)
    for b, q, a, z in ((1, 3, 300, 900), (6, 3, 900, 300), (8, 3.25, 400, 1100), (10, 3.25, 1100, 400)):
        fx_.hit(b, q, 'servo', .7, f0=a, f1=z, pan=.4)
    fx_.hit(4, 0, 'steam', .8, pan=-.5).hit(8, 0, 'steam', .8, pan=.5, length=.5).hit(12, 0, 'steam', .7, pan=-.5)

    # the jams: gears run down, a kick to the box, and on
    s.jams = [(7 * 4 + 2, 1.0, 32), (15 * 4 + 1, 1.0, 64)]
    s.over.hit(7, 2.25, 'ratchet', .6, length=.75, r0=24, r1=5).hit(7, 3.5, 'clank', 1.0, f=300)
    s.over.hit(15, 1.25, 'ratchet', .5, length=.55, r0=20, r1=6).hit(15, 2.5, 'ratchet', .9, length=.72, r0=7, r1=34).hit(15, 3.75, 'servo', .8, f0=350, f1=1500, length=.12)
    return s


def sting():
    """Switch, servo, 'bi-bo-BAAP', chord, a lid falls."""
    s = Song('robot', bpm=BPM, beats=4, seconds=1.45, key=KEY, lufs=-12.5)
    s.space(main='studio')
    v = s.track('robot', 'voco', level=0, rev=.15, human=(1, .02))
    say(v, 0, 'G4/.25! G4/.25 G5/.5! D5+G5/1.2!_', 'bi bo da wau', .95)
    b = s.track('synthbrass', 'supersaw', level=-3, rev=.15, cut=5000, voices=5, spread=14)
    b.note(0, 1, ['F4', 'Bb4', 'D5'], 1.1, .95)
    q = s.track('bass', 'rubber', level=-2, rev=0)
    q.seq(0, 'G1/.25! G1/.25 r/.5 G1/1.2!', 1)
    d = s.drums(level=-2, rev=.12)
    d.hit(0, 0, 'k', .8).hit(0, .5, 'servo', .6, f0=300, f1=1400, length=.22).hit(0, 1, 'kick_808', 1, decay=.24).hit(0, 1, 'x', 1).hit(0, 1, 'snare_trap', .8).hit(0, 1.75, 'clank', .8, f=410).hit(0, 2.25, 'clank', .4, f=365)
    return s


def react():
    """'Bzzt ... boop?'"""
    s = Song('robot', bpm=BPM, beats=4, seconds=.8, key=KEY, lufs=-14)
    s.space(main='room')
    d = s.drums(level=-1, rev=.1)
    d.hit(0, 0, 'bzzt', 1).hit(0, .1, 'clank', .3, f=520)
    v = s.track('robot', 'voco', level=0, rev=.12, human=(1, .02))
    say(v, 0, 'r/.62 G4/.2! ~D5/.12 ~G5/.35', 'bo', 1.0)
    v.ev[0]['kw'].update(w='u', p='')
    return s


@sound
def bzzt(vel, rng, length=.24):
    """A loose wire: mains hum through a crackle."""
    n = ns(length)
    t = tt(n)
    x = osc('saw', 98, n, 7000, poles=2) * (rng.uniform(0, 1, n // 480 + 1) > .28).repeat(480)[:n] + noise(n, rng, 2500, 9000) * .5 * (rng.uniform(0, 1, n // 240 + 1) > .5).repeat(240)[:n]
    return shape_sat(x, 3) * np.clip(t / .003, 0, 1) * gate(n, length - .02, .02) * vel
