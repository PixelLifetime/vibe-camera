"""Koza: the Malanka goat goes from house to house with the village band. Two trumpets short of breath, a clarinet that shows off, tuba,
a big drum with a cymbal on top, bells. G minor with a raised fourth; when the goat is called back to life it is G major. All tunes are ours.
A  the goat hops (low on the beat, high off it)   A2  clarinet, horns behind the beat   B  B flat, proud, and then the goat drops dead   C  up again, in major   D  everyone, last round
"""
from kit import *
from kit import _membrane, _cym

KEY = 'G ukrainian_dorian'
A = 'Gm | Gm | Gm F | A7 D Gm Gm'
A2 = 'Gm | Gm | Gm F | A7 D Gm Gm'
B = 'Bb | F7 | Gm D7 | Gm'
C = 'G | G | G A7 | A7 A7 D D'
D = 'Gm | Gm | Gm F | A7 D Gm D7'

HOOK = '''G4/.5* D5/.5! r/.5 D5/.5* C#5/.25 D5/.25 E5/.5 D5/1! | Bb4/.5* D5/.5! r/.5 D5/.5* C#5/.25 Bb4/.25 A4/.5 G4/1! |
          G4/.5* D5/.5! r/.5 D5/.5* E5/.25 F5/.25 G5/.5 F5/1! | E5/.5!* C#5/.5* D5/.25 C#5/.25 Bb4/.25 A4/.25 G4/1! r/1'''
LOW = '''D4/.5* Bb4/.5! r/.5 Bb4/.5* A4/.25 Bb4/.25 C#5/.5 Bb4/1! | G4/.5* Bb4/.5! r/.5 Bb4/.5* A4/.25 G4/.25 F#4/.5 D4/1! |
         D4/.5* Bb4/.5! r/.5 Bb4/.5* C5/.25 D5/.25 E5/.5 C5/1! | C#5/.5!* A4/.5* A4/.25 A4/.25 G4/.25 F#4/.25 D4/1! r/1'''
CLAR = '''G5/.5* D6/.5! r/.5 D6/.25 D6/.25 C#6/.25 D6/.25 E6/.25 C#6/.25 (C#6)D6/1! | Bb5/.5* D6/.5! r/.5 D6/.25 D6/.25 C#6/.25 Bb5/.25 A5/.25 F#5/.25 (F#5)G5/1! |
          G5/.5* D6/.5! r/.5 D6/.25 D6/.25 E6/.25 F6/.25 G6/.25 E6/.25 (E6)F6/1! | E6/.25! F6/.25 E6/.25 C#6/.25 D6/.25 C#6/.25 Bb5/.25 A5/.25 G5/1! r/1'''
PROUD = '''D5/1.5! ~F5/.5 G5/.5* F5/.5* D5/1 | C5/1.5! ~Eb5/.5 F5/.5* Eb5/.5* C5/1 | Bb4/.5 D5/.5 G5/1! ~F#5/.5 ~A5/.5 D5/1'''
PROUD2 = '''Bb4/1.5! ~D5/.5 Eb5/.5* D5/.5* Bb4/1 | A4/1.5! ~C5/.5 D5/.5* C5/.5* A4/1 | G4/.5 Bb4/.5 D5/1! ~C5/.5 ~C5/.5 A4/1'''
MAJOR = '''G4/.5* D5/.5! r/.5 D5/.5* C#5/.25 D5/.25 E5/.5 D5/1! | B4/.5* D5/.5! r/.5 D5/.5* C#5/.25 B4/.25 A4/.5 G4/1! |
           G4/.5* D5/.5! r/.5 D5/.5* E5/.25 F#5/.25 G5/.5 A5/1! | G5/.5!* E5/.5* C#5/.25 E5/.25 G5/.25 E5/.25 F#5/1! r/1'''
MAJOR2 = '''D4/.5* B4/.5! r/.5 B4/.5* A4/.25 B4/.25 C#5/.5 B4/1! | G4/.5* B4/.5! r/.5 B4/.5* A4/.25 G4/.25 F#4/.5 D4/1! |
            D4/.5* B4/.5! r/.5 B4/.5* C#5/.25 D5/.25 E5/.5 E5/1! | E5/.5!* C#5/.5* A4/.25 C#5/.25 E5/.25 C#5/.25 D5/1! r/1'''
LAST = '''E5/.5!* C#5/.5* D5/.25 C#5/.25 Bb4/.25 A4/.25 G4/.5!* r/.5 D4/.25 F#4/.25 A4/.25 C5/.25'''


@phrase_inst
def clarinet(ph, rng, vib=8, breath=.05, a=.016, r=.045, dip=.45, glide=.022, scoop=.45, edge=1.0):
    """Village clarinet: hollow (odd harmonics), a bit shrill at the top, quick tongue."""
    f, A_, l = curves(ph, rng, glide=glide, a=a, r=r, dip=dip, dipw=.014, vib=vib, vib_rate=5.6, vib_delay=.18, scoop=scoop, scoop_t=.028, accent=.2)
    n = len(f)
    x = osc((1, .05, .62, .10, .40, .15, .26, .12, .16, .09, .09, .05), f, cut=np.minimum(f * (2.2 + 8 * A_ * edge), 11000), res=.75, poles=2) * A_ * (1 + .08 * l)
    x = shape_sat(x, 1.3, .08) + noise(n, rng, 1500, 6500) * A_ * breath
    return body(x, ((1500, 4, 1.5), (3000, 4, 2)), hpf=180, lpf=7500)


@sound
def bigdrum(vel, rng, f=64):
    """Barrel-sized drum on a strap: boom with a flappy skin."""
    n = ns(.45)
    x = _membrane(f, n, 1.1, .022, .13, (1, 1.7, 2.5, 3.6), (1, .7, .5, .35))
    x += noise(n, rng, 250, 2200) * np.exp(-tt(n) / .014) * .8 * (.3 + vel)
    return shape_sat(x * (.35 + .65 * vel), 2.2, .12) * gate(n, .38, .07)


@sound
def plate(vel, rng, t60=.55):
    """The cymbal bolted to the drum, hit with a bit of wire: tsss, a little cracked."""
    n = ns(.26)
    x = _cym(rng, n, 60, 1700, 10500, t60, -.1) + modal([2310, 3470], [.25, .2], [.12, .09], n)[:, None]
    return lp(x, 9500, 1) * np.exp(-tt(n) / .07)[:, None] * gate(n, .2, .05)[:, None] * (.25 + .75 * vel)


@sound
def clack(vel, rng, f=640):
    """The goat's wooden jaw, pulled shut by a string."""
    n = ns(.13)
    x = modal([f, f * 1.62, f * 2.41, f * 3.9], [1, .85, .5, .25], [.055, .045, .035, .02], n)
    x += noise(n, rng, 900, 6000) * np.exp(-tt(n) / .003) * 1.1
    k = ns(.021)                            # the wood bounces once
    x[k:] += .35 * x[:-k]
    return shape_sat(x * vel, 1.6)


@sound
def bleat(vel, rng, f=415, length=.55, rate=10.5, fall=.16):
    """'Me-e-e-eh': lips open, then the voice wobbles and gives up."""
    n = ns(length + .05)
    t = tt(n)
    u = np.clip(t / length, 0, 1)
    w = np.sin(TWO_PI * np.cumsum(rate * (1.12 - .28 * u) * (1 + .05 * drift(n, rng, 12))) / SR - 1.2)
    on = np.clip((t - .07) / .05, 0, 1)
    p = f * (.90 + .13 * np.sin(np.clip(t / .11, 0, 1) * np.pi / 2) - fall * u ** 2.2) * (1 + .055 * w * on + .010 * drift(n, rng, 40))
    ph_ = np.cumsum(p) / SR
    x = osc('pulse18', p, cut=8500, res=.8, poles=2) * (1 + .35 * np.sin(TWO_PI * ph_ * .5) * (.4 + u)) + noise(n, rng, 1200, 7000) * (.10 + .10 * u)
    x = x * (1 - on * .86 * (.5 - .5 * w) ** 1.5) * np.clip(t / .012, 0, 1) * gate(n, length - .03, .06)
    m = np.exp(-(t / .045) ** 2)            # the 'm'
    return (body(x, ((280, 9, 3), (1000, -8, 1)), hpf=180, lpf=1800) * m * .6
            + body(x, ((640, 11, 4), (1750, 15, 5), (2650, 13, 5), (3700, 8, 5)), hpf=330, lpf=7500) * (1 - m)) * vel


@sound
def buhai(vel, rng, f=98, length=.55):
    """Friction drum: wet fingers pull a horse-hair tail through a barrel. It moos like a bull."""
    n = ns(length + .05)
    t = tt(n)
    u = np.clip(t / length, 0, 1)
    p = f * (.86 + .26 * np.sin(np.pi * u ** .8)) * (1 + .03 * drift(n, rng, 35))
    x = osc('saw', p, cut=3200, poles=2) * (1 + .5 * drift(n, rng, 55)) + noise(n, rng, 250, 2500) * .35
    return shape_sat(body(x, ((240, 9, 3), (520, 12, 3), (980, 9, 3), (1900, 5, 2)), hpf=90, lpf=3500) * np.sin(np.pi * u ** .7) ** .8, 1.6, .1) * vel * gate(n, length, .04)


def loop():
    s = Song('koza', bpm=132, beats=4, bars=20, key=KEY, title='Malanka Goat', swing=.53, swing_unit=.25)
    s.space(main='studio', room='room', far='hall')
    s.master(thr=-16, ratio=2.0, drive=1.2, eq=((330, -1.5, .9), (2800, -1, .9), (7500, 1, .7)))
    for b, n_ in ((0, 'A'), (4, 'A2'), (8, 'B'), (12, 'C'), (16, 'D')):
        s.section(b, n_)
    full = []
    for i, x in enumerate((A, A2, B, C, D)):
        full += s.harmony(x, i * 4)

    t1 = s.track('trumpet', 'trumpet', level=0, pan=-.18, rev=.18, role='lead', human=(9, .07), scoop=.8, vib=20)
    t2 = s.track('trumpet2', 'trumpet', level=-4, pan=.16, rev=.18, human=(14, .10), scoop=1.1, vib=26)
    cl = s.track('clarinet', 'clarinet', level=0, pan=.20, rev=.20, role='lead', early=.008)
    hn = s.track('horns', 'brass', level=-10, pan=.30, rev=.12, space='room', voices=3, hard=.55, a=.014)
    tb = s.track('tuba', 'tuba', level=-1.5, rev=.06, space='room', role='bass', fx=[drive(1.8, .5)])
    d = s.drums(level=-2, rev=.10, space='room')
    d.voice('k', 'bigdrum', gain=0).voice('p', 'plate', gain=-9, pan=.18).voice('j', 'sleigh', gain=1, pan=-.35).voice('q', 'clack', gain=-2.5, pan=.32).voice('x', 'claps_crowd', gain=-1).voice('z', 'stomp', gain=0)
    g = s.drums('goat', level=-6, rev=.16, role='fx', human=(4, .04))
    g.voice('g', 'bleat', gain=0, pan=.30).voice('u', 'buhai', gain=2, pan=-.32)
    bell = s.track('bell', 'glockenspiel', level=-5, pan=-.3, rev=.5, space='far', ring=True)
    fx_ = s.drums('fx', level=-12, rev=.25, role='fx')

    # tunes
    t1.seq(0, HOOK, .85)
    t2.seq(0, LOW, .75)
    cl.seq(4, CLAR, .85)
    t1.seq(8, PROUD, .85)
    t2.seq(8, PROUD2, .75)
    cl.seq(8, 'r/2 r/.5 D6/.25 Eb6/.25 F6/.25 D6/.25 Bb5/.5* | r/2 r/.5 C6/.25 D6/.25 Eb6/.25 C6/.25 A5/.5* | r/4', .7)
    t1.seq(12, MAJOR, .92)
    t2.seq(12, MAJOR2, .8)
    cl.seq(12, '''r/1 B5/.25 C#6/.25 D6/.5!* r/1 D6/.25 E6/.25 F#6/.5!* | r/1 B5/.25 C#6/.25 D6/.5!* r/1 G5/.25 A5/.25 B5/.5!* |
                  r/1 B5/.25 C#6/.25 D6/.5!* E6/.25 F#6/.25 G6/.25 F#6/.25 E6/1!% | E6/.5!* C#6/.5* A5/.25 C#6/.25 E6/.25 G6/.25 F#6/1! r/1''', .72)
    t1.seq(16, HOOK.rsplit('|', 1)[0], .92)
    t2.seq(16, LOW.rsplit('|', 1)[0], .8)
    t1.seq(19, LAST, .95)
    t2.seq(19, 'C#5/.5!* A4/.5* A4/.25 A4/.25 G4/.25 F#4/.25 D4/.5!* r/1.5', .85)
    cl.seq(16, '''G5/.25! A5/.25 Bb5/.25 C#6/.25 D6/.5!* Bb5/.5* C#6/.25 D6/.25 E6/.25 C#6/.25 D6/.5!* G5/.5* | Bb5/.25! C#6/.25 D6/.25 E6/.25 D6/.5!* Bb5/.5* C#6/.25 Bb5/.25 A5/.25 F#5/.25 G5/.5!* D5/.5* |
                  G5/.25! A5/.25 Bb5/.25 C#6/.25 D6/.5!* G6/.5* E6/.25 F6/.25 G6/.25 E6/.25 F6/1!% | E6/.25! F6/.25 E6/.25 C#6/.25 D6/.25 C#6/.25 Bb5/.25 A5/.25 G5/.5!* r/.5 D5/.25 F#5/.25 A5/.25 C6/.25''', .8)

    # bar 11: the goat drops. The whole band slides off its chair, one bell, a small question
    for tr, top, v in ((t1, 'G5', .85), (t2, 'Bb4', .75)):
        q = 0.0
        for i in range(9):
            w = .16 + .02 * i
            tr.note(11, q, note(top) - .10 * i ** 2.15, w, v * (1 - .085 * i), slur=i > 0, glide=.2)
            q += w
    q = 0.0
    for i in range(8):
        w = .18 + .025 * i
        tb.note(11, q, note('G2') - .09 * i ** 2, w, .95 * (1 - .07 * i), slur=i > 0)
        q += w
    bell.note(11, 2.75, 'D6', 2, .8)

    # tuba below, horns behind the beat
    prev = None
    for bar_, beat, c, dur in full:
        if bar_ == 11:
            continue
        prev = chord(c, 'G3' if bar_ < 12 else 'A3', prev, 3)
        r = bassnote(c, 'D2')
        five = r - 5 if r - 5 >= 31 else r + 7
        for q in range(int(dur)):
            stop = bar_ in (3, 7, 15) and beat + q == 3
            if stop:
                continue
            tb.note(bar_, beat + q, r if q % 2 == 0 else five, .5, .95 if (beat + q) % 2 == 0 else .8)
            if (bar_ >= 4) and not (bar_ in (7, 15) and beat + q >= 2) and not (bar_ == 10 and beat + q > 1):
                hn.note(bar_, beat + q + .5, prev, .24, .75 if (beat + q) % 2 == 0 else .62)
    tb.seq(3, 'r/3 A2/.5* Bb2/.5*', .8)
    tb.seq(15, 'r/3 D3/.25 C3/.25 Bb2/.25 A2/.25', .85)

    # feet, hooves, bells
    d.pat(0, 3, k='x...x...x...x...', p='..x...x...x...x.', j='x..ox..ox..ox..o', q='....x...........')
    d.pat(3, 1, k='x...x...X.......', p='..x...x.........', j='x..ox..oX.......', q='............X.X.')
    d.pat(4, 3, k='x...x...x...x...', p='..x...x...x...x.', j='xoxoxoxoxoxoxoxo', q='....x..o....x..o')
    d.pat(7, 1, k='x...x...X.......', p='..x...x.........', j='xoxoxoxoX.......', q='............XX.X')
    d.pat(8, 2, k='x.......x.....x.', p='....x.......x...', j='....x.......x...', q='..x...x...x...x.')
    d.pat(10, 1, k='x.......x.......', p='....x...........', j='....x.......o...')
    for q, v in ((0, 1.0), (.8, .55), (1.75, .4)):
        d.hit(11, q, 'k', v)
    d.hit(11, 1.9, 'q', .7).hit(11, 2.02, 'q', .35).hit(11, 1.9, 'j', .5)
    d.pat(12, 3, k='x...x...x...x...', p='..x...x...x...x.', j='x.xxx.xxx.xxx.xx', x='....x.......x...', z='....x.......x...')
    d.pat(15, 1, k='x...x...X.......', p='..x...x.........', j='x.xxx.xxX.......', x='....x...X.......', q='............X.XX')
    d.pat(16, 3, k='x..xx...x..xx.x.', p='..x...x...x...x.', j='xoxxxoxxxoxxxoxx', x='....x.......x...', q='.....x.x.....x.x')
    d.pat(19, 1, k='x...x...X...x.x.', p='..x...x.........', j='xoxxxoxxX...xxxx', x='....x...X.......')
    d.hit(0, 0, 'splash', .7, pan=.3).hit(4, 0, 'splash', .5, pan=-.3).hit(12, 0, 'c', .9, pan=.2).hit(16, 0, 'splash', .7, pan=.3)
    # what the goat has to say
    g.hit(3, 3, 'g', .85, f=440, length=.36).hit(7, 3, 'g', .9, f=494, length=.38).hit(11, 3.45, 'g', .45, f=370, length=.22, rate=9).hit(15, 3, 'g', 1.0, f=587, length=.36, fall=.05)
    for b, v in ((8, .8), (9, .7), (12, 1.0), (14, .9), (16, .9), (18, .9)):
        g.hit(b, 0, 'u', v, f=98 if b != 9 else 87)
    fx_.hit(12, 0, 'whoosh', .9, end=True, length=.35, f=1500)
    return s


def sting():
    """Two hops, a chord out of breath, the jaw has the last word."""
    s = Song('koza', bpm=132, beats=4, seconds=1.45, key=KEY, lufs=-12.5)
    s.space(main='studio')
    a = s.track('trumpet', 'trumpet', level=0, pan=-.15, rev=.2, scoop=.8, vib=26)
    b = s.track('trumpet2', 'trumpet', level=-2, pan=.18, rev=.2, scoop=1.0, vib=30)
    c = s.track('clarinet', 'clarinet', level=-2, pan=.1, rev=.2)
    a.seq(0, 'G4/.25* D5/.25!* C#5/.25 D5/.25 (F5)G5/1.3!', 1.0)
    b.seq(0, 'D4/.25* Bb4/.25!* A4/.25 Bb4/.25 (C#5)D5/1.3!', .95)
    c.seq(0, 'r/.5 E5/.125 F#5/.125 A5/.125 C#6/.125 D6/1.3!%', .85)
    t = s.track('tuba', 'tuba', level=-2, rev=.05, fx=[drive(1.8, .5)])
    t.seq(0, 'G2/.4! r/.1 D2/.4 r/.1 G2/1.2!', 1.0, leg=1)
    d = s.drums(level=-2, rev=.15)
    d.hit(0, 0, 'bigdrum', .9).hit(0, .5, 'bigdrum', .7).hit(0, 1, 'bigdrum', 1).hit(0, 1, 'c', .8).hit(0, 1, 'sleigh', 1).hit(0, 0, 'sleigh', .8).hit(0, .5, 'sleigh', .6).hit(0, 1.5, 'sleigh', .7).hit(0, 2, 'sleigh', .5)
    d.hit(0, 2.25, 'clack', .9, gain=3).hit(0, 2.5, 'clack', 1.0, f=720, gain=4)
    return s


def react():
    """Me-e-e-eh, clack."""
    s = Song('koza', bpm=132, beats=4, seconds=.9, key=KEY, lufs=-14)
    s.space(main='studio', room='room')
    d = s.drums(level=0, rev=.12, space='room', human=(0, .02))
    d.hit(0, 0, 'clack', .8, gain=1).hit(0, .10, 'bleat', 1.0, f=466, length=.55, gain=3).hit(0, 1.45, 'clack', 1.0, gain=3, f=600).hit(0, 1.45, 'sleigh', .7).hit(0, 1.68, 'clack', .7, gain=2, f=680)
    return s
