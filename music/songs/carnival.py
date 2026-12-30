"""Feather Weather: a samba parade turns into your street, and the cuica has seen your hat.
A  brass hook, the cuica giggles in every hole   A2  trombones, agogo and cavaquinho pile on   B  the whole street sings (la, no words)
C  drums only; the whistle blows, everybody stops, except the cuica, who thinks that this is very funny; whistle, roll, on we go
"""
from kit import *

KEY = 'D major'
A = 'D6 | F#m7 B7b9 | Em7 | A7'
A2 = 'D6 | F#m7 B7b9 | Em7 A7 | D6 A7'
B = 'G6 | Gm6 | D6 B7 | E9 A7'
C = 'D6 | D6 | A7 | A7'

HOOK = '''D5/.25* F#5/.25* A5/.75! F#5/.25* r/.25 B5/.5! A5/.25 F#5/.5* r/1 | C#5/.25* E5/.25* A5/.75! E5/.25* r/.25 C6/.5! B5/.25 A5/.5* r/1 |
          B4/.25* E5/.25* G5/.75! E5/.25* r/.25 B5/.5! G5/.25 E5/.5* r/1 | r/.25 G5/.25* G5/.25* G5/.25!* r/.25 F#5/.25* r/.25 E5/.25* C#5/.5! E5/.25* r/.25 A4/.25* C#5/.25* r/.5'''
HOOK2 = '''D5/.25* F#5/.25* A5/.75! F#5/.25* r/.25 B5/.5! A5/.25 F#5/.5* r/1 | C#5/.25* E5/.25* A5/.75! E5/.25* r/.25 C6/.5! B5/.25 A5/.5* r/1 |
           B4/.25* E5/.25* G5/.75! E5/.25* r/.25 C#6/.5! B5/.25 G5/.5* r/1 | A5/.5! r/.25 A5/.25* r/.25 F#5/.25* D5/.5! E5/.25* G5/.25* r/.25 B5/.25* C#6/.25* r/.25 E6/.25!* r/.25'''
BONES = '''A4/.25* D5/.25* F#5/.75! D5/.25* r/.25 G5/.5! F#5/.25 D5/.5* r/1 | A4/.25* C#5/.25* E5/.75! C#5/.25* r/.25 A5/.5! F#5/.25 D#5/.5* r/1 |
           G4/.25* B4/.25* E5/.75! B4/.25* r/.25 G5/.5! E5/.25 C#5/.5* r/1 | F#5/.5! r/.25 F#5/.25* r/.25 D5/.25* A4/.5! C#5/.25* E5/.25* r/.25 G5/.25* A5/.25* r/.25 C#6/.25!* r/.25'''
STREET = '''D5/.75! B4/.25 D5/.5 E5/1! r/.25 G5/.25 F#5/.25 E5/.25 D5/.5 | D5/.75! Bb4/.25 D5/.5 E5/1! r/.25 Bb5/.25 A5/.25 G5/.25 E5/.5 |
            F#5/.75! D5/.25 F#5/.5 A5/.5 B5/.75! A5/.25 F#5/.25 D#5/.75 | E5/.75! G#5/.25 B5/.5 D6/.5! C#6/.25 B5/.25 A5/.25 G5/.25 E5/.5!* r/.5'''


@phrase_inst
def cuica(ph, rng, a=.012, r=.03, glide=.05, scoop=2.6, rub=.10):
    """Friction drum: a wet cloth on a stick inside a drum. Low 'hoo', pressed 'ha', and it always sounds like laughing."""
    f, A_, l = curves(ph, rng, glide=glide, a=a, r=r, dip=.6, dipw=.018, vib=10, vib_rate=8, vib_delay=.1, scoop=scoop, scoop_t=.028, drift_c=14, sag=.35, accent=.3)
    n = len(f)
    w = np.cumsum(f) / SR
    x = osc((1, .62, .48, .40, .22, .16, .10, .06), f, cut=np.minimum(f * 9, 9000), poles=2)
    x = x * (1 + .35 * np.sin(TWO_PI * w * .5)) + noise(n, rng, 700, 5000) * (.5 + .5 * np.sin(TWO_PI * w)) * rub
    return body(shape_sat(x * A_, 1.8, .2), ((620, 6, 1.6), (1250, 9, 1.8), (2300, 6, 2)), hpf=230, lpf=6500)


@sound
def apito(vel, rng, length=.5, f=2350, rate=31):
    """Samba whistle with a pea in it."""
    n = ns(length)
    t = tt(n)
    pea = np.sin(TWO_PI * np.cumsum(rate * (1 + .08 * drift(n, rng, 8))) / SR)
    p = f * (1 + .028 * pea) * (1 - .10 * np.exp(-t / .012)) * np.where(t > length - .04, 1 - .06 * (t - length + .04) / .04, 1)
    x = sine(p) + .30 * sine(p * 2.0) + .10 * sine(p * 3.0) + .35 * sine(p * 1.19)
    x = x * (.62 + .38 * pea) + noise(n, rng, f * .8, f * 2.4) * .16
    return shape_sat(x * np.clip(t / .008, 0, 1) * gate(n, length - .03, .03), 1.3) * vel


@sound
def surdo(vel, rng, f=73, decay=.24, mute=False):
    """Big bass drum, soft beater; the skin's upper notes and some saturation carry it on a phone."""
    n = ns(.7 if not mute else .22)
    t = tt(n)
    x = _membrane(f, n, .30, .03, decay if not mute else .05, (1, 1.59, 2.14, 2.92, 4.1), (1, .7, .45, .35, .2)) + noise(n, rng, 150, 900) * np.exp(-t / .014) * .8
    return shape_sat(x * (.35 + .65 * vel), 2.6, .15) * gate(n, n / SR - .08, .08)


@sound
def tamborim(vel, rng, f=740):
    """Hand-size frame drum hit with a nylon switch: one bright slap."""
    n = ns(.10)
    t = tt(n)
    x = modal([f, f * 1.62, f * 2.35, f * 3.3], [1, .8, .55, .3], [.055, .045, .035, .02], n) + noise(n, rng, 2200, 9000) * np.exp(-t / .005) * 1.1
    return shape_sat(x * vel, 1.8)


@sound
def agogo(vel, rng, f=880):
    """Double iron bell."""
    n = ns(.32)
    return modal([f, f * 1.51, f * 2.64, f * 3.78, f * 5.1], [1, .55, .5, .3, .15], [.22, .16, .12, .08, .05], n) * np.clip(tt(n) / .0008, 0, 1) * vel


@sound
def repique(vel, rng, f=392):
    n = ns(.22)
    t = tt(n)
    x = _membrane(f, n, .18, .012, .055, (1, 1.6, 2.3, 3.1), (1, .7, .5, .3)) + noise(n, rng, 1500, 8000) * np.exp(-t / .006) * .9 * vel
    return shape_sat(x * (.3 + .7 * vel), 1.9, .1) * gate(n, .17, .04)


def _membrane(f0, n, drop, dt, decay, ratios, amps):
    t = tt(n)
    ph = np.cumsum(f0 * (1 + drop * np.exp(-t / dt))) / SR
    return sum(a * np.sin(TWO_PI * ph * r + .3 * i) * np.exp(-t / (decay / (1 + .55 * i))) for i, (r, a) in enumerate(zip(ratios, amps)))


def loop():
    s = Song('carnival', bpm=104, beats=4, bars=16, key=KEY, title='Feather Weather', swing=.535, swing_unit=.25, lufs=-14.3)
    s.space(main='studio', room='room', street='plate')
    s.delay(time=.75, fb=.2)
    s.master(thr=-17, ratio=2.0, drive=1.25, eq=((330, -2, .9), (3000, 3.5, .7), (8000, 2, .7)))
    for b, n_ in ((0, 'A'), (4, 'A2'), (8, 'B'), (12, 'C')):
        s.section(b, n_)
    ha, ha2, hb, hc = (s.harmony(x, i * 4) for i, x in enumerate((A, A2, B, C)))
    full = ha + ha2 + hb + hc

    br = s.track('brass', 'brass', level=0, pan=.06, rev=.14, role='lead', voices=5, hard=1.05)
    bon = s.track('bones', 'low_brass', level=-4, pan=-.18, rev=.12, voices=3)
    cui = s.track('cuica', 'cuica', level=-1.5, pan=.32, rev=.12, role='lead')
    ppl = s.track('street', 'choir', level=0, pan=0, rev=.18, space='street', role='lead', vowel='a', a=.035, r=.08, voices=8, vib=14, breath=.09, dip=.35, fx=[eq((1500, 2, .8), hpf=230)])
    men = s.track('street_low', 'choir', level=-4, rev=.18, space='street', vowel='a', male=True, a=.035, r=.08, voices=7, vib=12, breath=.09, dip=.35, fx=[eq((1400, 3, .8), hpf=180)])
    cav = s.track('cavaquinho', 'ukulele', level=-6.5, pan=-.48, rev=.08, space='room', bright=6500, t60=.8, fx=[eq((2600, 4, .9), hpf=350)])
    bass = s.track('bass', 'electric_bass', level=-2.5, rev=0, role='bass', tone=1.3, fx=[drive(1.8, .5)])
    d = s.drums(level=0, rev=.10, space='room', human=(4, .07))
    d.voice('l', 'surdo', gain=6, f=73).voice('j', 'surdo', gain=3, f=98).voice('c', 'surdo', gain=1, f=98, mute=True, pan=.1).voice('t', 'tamborim', gain=0, pan=.42).voice('q', 'tamborim', gain=-2, pan=.55, f=831)
    d.voice('s', 'snare', gain=-4, f=262, wires=1.2, decay=.08, pan=-.12).voice('h', 'shaker', gain=4, pan=-.55).voice('a', 'agogo', gain=0, pan=-.3, f=880).voice('b', 'agogo', gain=0, pan=-.38, f=587)
    d.voice('r', 'repique', gain=1, pan=.18).voice('m', 'tambourine', gain=1, pan=.6).voice('x', 'claps_crowd', gain=0).voice('y', 'crash', gain=0, pan=.3)
    ap = s.drums('whistle', level=-5, rev=.16, role='fx', human=(2, .03))
    ap.voice('p', 'apito', gain=0, pan=-.1)

    # A: hook, giggle, hook, giggle
    br.seq(0, HOOK, .88)
    br.seq(0, HOOK, .5, tr=-12)
    cui.seq(0, 'r/3 A4/.25 F#5/.25!* r/.25 F#5/.25* | r/3 B4/.25 F#5/.25!* D#5/.25* r/.25 | r/3 G4/.25 ~E5/.25! ~B4/.25 E5/.25* | r/3.5 E4/.25 ~A4/.25!', .9)
    # A2: more of everything
    br.seq(4, HOOK2, .92)
    bon.seq(4, BONES, .85, tr=-12)
    cui.seq(4, 'r/3 A4/.25 F#5/.25!* F#5/.25* F#5/.25!* | r/3 r/.25 B4/.25 ~F#5/.5! | r/3 A4/.25* E5/.25!* C#5/.25* A4/.25* | r/4', .9)
    # B: the street sings
    ppl.seq(8, STREET, .9)
    men.seq(8, STREET, .85, tr=-12)
    br.seq(8, 'r/3 G4+B4+E5/.25!* r/.75 | r/3 G4+Bb4+E5/.25!* r/.75 | r/4 | r/3 C#5+G5+A5/.25!* r/.25 C#5+G5+A5/.25!* r/.25', .8)
    bon.seq(8, 'G3+D4/1.5 r/2.5 | G3+D4/1.5 r/2.5 | F#3+D4/1.5 r/.5 F#3+D#4/1.5 r/.5 | E3+D4/1.5 r/2.5', .7)
    cui.seq(9, 'r/2.5 D4/.25 ~Bb4/.25! r/1 | r/4 | r/3.25 E5/.25!* r/.25 E5/.25!*', .8)
    # C: break, whistle, silence, laughter
    cui.seq(12, 'D4/.25 ~A4/.5! r/.25 D4/.25 ~F#4/.25* r/.5 A4/.25* A4/.25* ~D5/.5! r/1 | D4/.25 ~A4/.5! r/.25 D4/.25 ~F#4/.25* r/.5 r/2', .9)
    cui.seq(14, '''r/.25 A3/.25 ~E4/.45! ~C#4/.3 r/.25 E4/.25!* E4/.25* C#4/.25* A3/.25 ~G4/.45! ~E4/.3 r/.25 G4/.25!* G4/.25* E4/.25*''', 1.05, glide=.10)
    cui.seq(15, 'A3/.25 ~A4/.4! ~E4/.35 r/3', 1.0, glide=.12)
    cui.auto([(0, 0), (13.4, 0), (13.6, 5), (15.4, 5), (15.6, 0), (16, 0)])
    br.seq(13, 'D5+F#5+A5/.25!* r/.75 r/.5 D5+F#5+A5/.25!* r/2.25', .85)
    br.seq(15, 'r/1.5 A4/.25!* A4/.25* A4/.25* C#5/.25* E5/.25!* r/.25 G5/.25* A5/.25* C#6/.25!* r/.25', .95)
    br.seq(15, 'r/1.5 A4/.25!* A4/.25* A4/.25* C#5/.25* E5/.25!* r/.25 G5/.25* A5/.25* C#6/.25!* r/.25', .6, tr=-12)
    ap.hit(13, 2, 'p', 1.0, length=.34).hit(13, 2.75, 'p', 1.0, length=.14).hit(13, 3, 'p', 1.1, length=.5)
    ap.hit(15, .75, 'p', 1.0, length=.11, gain=2).hit(15, 1, 'p', 1.0, length=.11, gain=2).hit(15, 1.25, 'p', 1.05, length=.13, gain=2)
    ap.hit(7, 2.5, 'p', .7, length=.12, gain=-3).hit(7, 2.75, 'p', .7, length=.12, gain=-3).hit(7, 3, 'p', .8, length=.40, gain=-3).hit(3, 3, 'p', .7, length=.3, gain=-4)

    # cavaquinho: never stops scratching
    prev = None
    pt = ((0, .85), (.5, .6), (.75, .8), (1.25, .62), (1.75, .85), (2, .6), (2.5, .62), (2.75, .8), (3.25, .62), (3.5, .78), (3.75, .55))
    for bar_, beat, c, dur in full:
        if bar_ >= 12:
            continue
        prev = chord(c, 'D5', prev, 4)
        for q, v in pt:
            if beat <= q + (.25 if q == 1.75 else 0) < beat + dur or (q == 1.75 and dur == 4):
                cav.strum(bar_, q, prev, .20, v, spread=.005, up=q % .5 != 0)

    # bass: with the surdo, one step ahead of the chord
    n_ = len(full)
    for i, (bar_, beat, c, dur) in enumerate(full):
        if bar_ >= 13:
            continue
        b = bassnote(c, 'D2')
        five = b - 5 if b - 5 >= 28 else b + 7
        nx = bassnote(full[(i + 1) % n_][2], 'D2') if bar_ < 12 else b
        for h in range(int(dur // 2)):
            last = h == int(dur // 2) - 1
            bass.note(bar_, beat + 2 * h, b, .65, .85).note(bar_, beat + 2 * h + .75, b, .2, .6).note(bar_, beat + 2 * h + 1, five, .65, .95)
            bass.note(bar_, beat + 2 * h + 1.75, nx if last else b, .22, .72)
    bass.note(13, 0, 'D2', .5, .9).note(13, 1, 'A1', .5, .95).note(13, 1.5, 'D2', .3, 1.0)
    bass.seq(15, 'r/1.5 A1/.25!* r/.25 A1/.5! r/.25 A1/.25 C#2/.25* E2/.25* G2/.25* r/.25', .95)

    # bateria
    tam, tam2 = 'x.x.xx.x.x.x.xx.', 'XooXooXoXooXooXo'
    d.pat(0, 4, j='x.......x.......', l='....X.......X...', c='......o...o...o.', t=tam, s='XgogXgogXgogXgoX', h='xgoxxgoxxgoxxgox')
    d.pat(3, 1, r='............xxXX')
    d.pat(4, 4, j='x.......x.......', l='....X.......X...', c='......o...x..oo.', t=tam, s='XgoxgxoxXgoxgxox', h='xgoxxgoxxgoxxgox', a='x.x.....x.x.....', b='....x.xx....x.x.', m='..x...x...x...x.')
    d.pat(7, 1, r='........x.xxXoXX')
    d.pat(8, 4, j='x.......x.......', l='....X.......X...', c='......o...o...o.', t=tam2, q=tam2, s='XgogXgogXgogXgoX', h='xgoxxgoxxgoxxgox', x='....x.......x...', a='x.....x...x.....', b='..x.x...x.....x.', vel=.78)
    d.pat(11, 1, r='.........xxxXoXX')
    d.pat(12, 1, j='x.......x.......', l='....X.......X...', c='......x...x..xx.', t='X.X.XX.X.X.X.XX.', q='x.x.xx.x.x.x.xx.', s='XgoxgxoxXgoxgxox', h='xgoxxgoxxgoxxgox', r='x..x..x.x..x..x.', a='x.x.....x.x.....', b='....x.xx....x.x.', m='x.x.x.x.x.x.x.x.')
    d.pat(13, 1, j='x...............', l='....X.X.........', t='X.X.XXX.........', q='x.x.xxx.........', s='XgoxgxX.........', h='xgoxxgx.........', r='x..x..X.........', a='x.x.............', b='....x.x.........', x='......X.........')
    d.pat(15, 1, s='......xxxoxxxxXX', r='......X.x.xxXxXX', l='......X.X...X...', t='......X.X.X.XXXX', h='......goxgoxxgox', m='......x.x.x.x.x.', x='......X.........')
    d.hit(0, 0, 'y', .7).hit(4, 0, 'y', .6, pan=-.3).hit(8, 0, 'y', .7)
    return s


def sting():
    """Roll, 'ta-DAAA', whistle."""
    s = Song('carnival', bpm=104, beats=4, seconds=1.45, key=KEY, lufs=-12.5)
    s.space(main='studio', room='room')
    b = s.track('brass', 'brass', level=0, rev=.18, hard=1.15)
    b.seq(0, 'D5+F#5/.25* F#5+A5/.25* A4+D5+F#5+A5/1.3!', .95)
    o = s.track('bones', 'low_brass', level=-4, rev=.15)
    o.seq(0, 'D4/.25* D4/.25* D3+A3+D4/1.3!', .9)
    d = s.drums(level=-2, rev=.12, space='room')
    for i, v in enumerate((.5, .6, .8, 1)):
        d.hit(0, i * .125, 'repique', v, gain=2)
    d.hit(0, .5, 'surdo', 1, gain=6).hit(0, .5, 'crash', .8).hit(0, .5, 'tamborim', 1).hit(0, 1, 'tamborim', .8).hit(0, 1.25, 'tamborim', .8).hit(0, 1.5, 'tamborim', 1).hit(0, 1.5, 'surdo', .9, gain=4, f=98)
    c = s.track('cuica', 'cuica', level=-3, pan=.3, rev=.12)
    c.seq(0, 'r/1 A4/.25 F#5/.3!*', .95)
    a = s.drums('whistle', level=-6, rev=.2)
    a.hit(0, 1.6, 'apito', 1, length=.32)
    return s


def react():
    """Cuica laughs, whistle: penalty for the hat."""
    s = Song('carnival', bpm=104, beats=4, seconds=.9, key=KEY, lufs=-14)
    s.space(main='room')
    c = s.track('cuica', 'cuica', level=0, rev=.10)
    c.seq(0, 'D4/.18 ~A4/.22! F#5/.17!* F#5/.17* D5/.17* A4/.17*', 1.0, leg=1)
    a = s.drums('whistle', level=-3, rev=.12, human=(0, .02))
    a.hit(0, 1.12, 'apito', 1, length=.24)
    return s
