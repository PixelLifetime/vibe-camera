"""Dragon Mood: a mountain wakes up, stamps about, and has a very small child.
A  low brass riff over taiko   A2  choir on top, strings gallop   B  the choir's long flight   C  the baby tries the riff (and hiccups)   D  mum shows how it is done
"""
from kit import *

KEY = 'D phrygian'
A = 'Dm | Dm Eb | Bb | Cm Dm'
B = 'Gm | Bb/F | Eb | Dm | Gm | Cm7 | Ebmaj7 | A7b9'
C = 'Dm | Dm Eb | Bb | A7b9'

HOOK = '''D4/1.5! Eb4/.5 D4/.5* C4/.5* D4/1!* | r/.5 A3/.5* D4/.5 F4/.5! Eb4/1.5! D4/.5* |
          D4/1.5! Eb4/.5 D4/.5* C4/.5* Bb3/1!* | r/.5 C4/.5* Eb4/.5 G4/.5! F4/.5 Eb4/.5 D4/1!*'''
FLIGHT = '''D5/2! ~Bb4/1 ~C5/1 | ~D5/1.5 ~F5/.5 ~D5/2 | Eb5/2! ~D5/1 ~Bb4/1 | A4/2.5! r/.5 C5/1 |
            D5/2! ~Bb4/1 ~D5/1 | ~G5/1.5! ~F5/.5 ~Eb5/1 ~C5/1 | D5/1 ~Eb5/1 ~F5/1 ~G5/1 | A5/2!_ r/2'''
UNDER = '''Bb4/2! ~G4/1 ~A4/1 | ~Bb4/1.5 ~D5/.5 ~Bb4/2 | Bb4/2! ~Bb4/1 ~G4/1 | F4/2.5! r/.5 A4/1 |
           Bb4/2! ~G4/1 ~Bb4/1 | ~C5/1.5! ~Bb4/.5 ~G4/1 ~G4/1 | Bb4/1 ~Bb4/1 ~D5/1 ~Eb5/1 | E5/2!_ r/2'''


@phrase_inst
def hatchling(ph, rng, a=.018, r=.05, glide=.035, scoop=2.2):
    """A dragon the size of a cat: small wet throat, vowels between 'eh' and 'ow', a crack in the voice."""
    f, A_, l = curves(ph, rng, glide=glide, a=a, r=r, dip=.5, vib=38, vib_rate=7.5, vib_delay=.10, scoop=scoop, scoop_t=.03, drift_c=18)
    n = len(f)
    x = osc('glottal', f, cut=8500, poles=2) + .35 * osc('glottal', f * .5, cut=5000, poles=2) * (.6 + .4 * drift(n, rng, 9))
    x = x * A_ + noise(n, rng, 1200, 7000) * A_ * .07
    w = np.zeros(n)
    for t0, d, m, v in ph:
        i = ns(t0) if t0 > 0 else 0
        w[i:] = np.clip(tt(n - i) / max(.06, d * .8), 0, 1)
    e = body(x, ((820, 13, 4), (2100, 12, 6), (3300, 10, 6)), hpf=250, lpf=7500)
    o = body(x, ((620, 13, 4), (1150, 12, 5), (2900, 7, 6)), hpf=250, lpf=6500)
    return shape_sat((e * (1 - w) + o * w) * .5, 1.5, .1)


@sound
def roar(vel, rng, length=1.0, f0=92, f1=58):
    """Fire with a throat behind it: growl, then flame."""
    n = ns(length)
    t = tt(n)
    u = t / length
    f = (f0 + (f1 - f0) * u) * (1 + .05 * drift(n, rng, 25)) * (1 + .25 * np.exp(-t / .05))
    g = osc('saw', f, cut=5000, poles=2) * (1 + .6 * np.sin(TWO_PI * np.cumsum(27 + 6 * drift(n, rng, 5)) / SR))
    fl = noise(n, rng, 220, 1500) * (1 + .6 * drift(n, rng, 30)) + noise(n, rng, 1500, 7000) * .55 * (1 + .9 * drift(n, rng, 55))
    x = body(g * 1.3 + noise(n, rng, 300, 2000) * .5, ((480, 12, 2.5), (900, 11, 3), (2300, 7, 3)), hpf=70, lpf=5500) * .55 * np.exp(-((u - .28) / .30) ** 2)
    x = x + fl * np.clip((u - .08) / .22, 0, 1) * (1 - u) ** .8 * 1.1
    return shape_sat(x * vel * np.clip(t / .02, 0, 1), 1.9, .1) * gate(n, length - .05, .05)


@sound
def anvil(vel, rng, f=1180):
    """The smith next door, who has learnt to live with it."""
    n = ns(.6)
    x = modal([f, f * 1.52, f * 2.31, f * 2.74, f * 3.93, f * 5.1], [1, .7, .9, .5, .6, .3], [.5, .35, .30, .22, .15, .10], n, rng.uniform(0, 6, 6))
    return (x + noise(n, rng, 2500, 9000) * np.exp(-tt(n) / .004) * .9) * vel * gate(n, .45, .12)


@sound
def hic(vel, rng, f=520, puff=.5):
    """A hiccup and the tiny flame that comes with it."""
    n = ns(.55)
    t = tt(n)
    a = np.clip(t / .008, 0, 1) * np.exp(-np.maximum(t - .055, 0) / .014)
    ff = f * (1 + .95 * np.clip(t / .075, 0, 1) ** 1.5)
    y = osc('glottal', ff, cut=9000, poles=2)
    x = body(y * a, ((700, 13, 4), (1700, 12, 5), (3100, 9, 5)), hpf=300, lpf=8000) * .55
    x += noise(n, rng, 1800, 8000) * np.exp(-((t - .004) / .006) ** 2) * .3
    p = noise(n, rng, 500, 5500) * (1 + .7 * drift(n, rng, 60)) * np.clip((t - .10) / .02, 0, 1) * np.exp(-np.maximum(t - .12, 0) / .10)
    return (x + p * puff) * vel


def loop():
    s = Song('dragon', bpm=140, beats=4, bars=24, key=KEY, title='Dragon Mood')
    s.space(main='hall', room='studio')
    s.master(thr=-17, ratio=2.0, drive=1.3, eq=((280, -1.5, .9), (2800, 2.5, .8), (7000, 4, .7)))
    for b, n_ in ((0, 'A'), (4, 'A2'), (8, 'B'), (16, 'C'), (20, 'D')):
        s.section(b, n_)
    ha, ha2, hb, hc, hd = s.harmony(A, 0), s.harmony(A, 4), s.harmony(B, 8), s.harmony(C, 16), s.harmony(A, 20)

    lb = s.track('low_brass', 'low_brass', level=0, rev=.10, role='lead', hard=1.5, growl=.10, voices=5, fx=[eq((1500, 3, 1), hpf=70)])
    lo = s.track('trombones', 'low_brass', level=-4, rev=.10, space='room', role='bass', hard=1.1, voices=3, fx=[drive(1.8, .5)])
    hn = s.track('horns', 'brass', level=-5, pan=.2, rev=.22, voices=5, hard=.9)
    cho = s.track('choir', 'choir', level=-.5, rev=.24, role='lead', vowel='a', voices=6, a=.05, r=.18, glide=.05)
    men = s.track('men', 'choir', level=-7, rev=.28, vowel='o', male=True, voices=5, a=.03, r=.12)
    st = s.track('strings', 'strings', level=-6, rev=.10, space='room', short=True, voices=5, cut=7000)
    baby = s.track('baby', 'hatchling', level=1, pan=.05, rev=.14, space='room', role='lead')
    pizz = s.track('pizz', 'pizzicato', level=-4, pan=-.2, rev=.16, space='room')
    xyl = s.track('xylo', 'xylophone', level=-9, pan=.35, rev=.16)
    d = s.drums(level=-1, rev=.12, space='room')
    d.voice('k', 'taiko', gain=0, f=73.4, decay=.17).voice('q', 'taiko', gain=-2.5, pan=-.4, f=98, decay=.12).voice('w', 'taiko', gain=-2, pan=.4, f=156, decay=.11)
    d.voice('e', 'anvil', gain=0, pan=.15).voice('h', 'hat', gain=1, pan=.25)
    d.voice('i', 'taiko_rim', gain=1, pan=.25).voice('j', 'taiko_rim', gain=-2, pan=-.35).voice('a', 'clap', gain=-1).voice('u', 'shaker', gain=2, pan=.2)
    fx_ = s.drums('fx', level=-8, rev=.22, role='fx')

    # the riff
    lb.seq(0, HOOK, .88)
    lb.seq(4, HOOK, .92)
    cho.seq(4, HOOK, .8, tr=12, leg=.8)
    lb.seq(20, HOOK, 1.0)
    cho.seq(20, HOOK, .9, tr=12, leg=.85)
    hn.seq(20, '''r/2.5 A4+D5/.25* A4+D5/.25* A4+D5/.5!* r/.5 | r/2 Bb4+Eb5/.5!* Bb4+Eb5/.25* Bb4+Eb5/.25* G4+Bb4/.5* r/.5 | r/2.5 Bb4+D5/.25* Bb4+D5/.25* Bb4+D5/.5!* r/.5 | r/3 A4+D5/.5! r/.5''', .85)
    # horn answers in the holes of A
    hn.seq(0, 'r/4 | r/4 | r/4 | r/4 | r/3 r/.5 D5/.25* D5/.25* | F5/.5!* r/3 r/.5 | r/3 r/.5 D5/.25* D5/.25* | Eb5/.5!* r/3 r/.5', .8)
    men.seq(0, 'r/3 D3+A3/.5!* D3+A3/.5!* | r/4 | r/3 Bb2+F3/.5!* Bb2+F3/.5!* | r/3 D3+A3/.5!* D3+A3/.5!*', .9)

    # B: flight
    cho.seq(8, FLIGHT, .9, leg=1.0)
    second = lambda x: x[x.index('|', x.index('|', x.index('|', x.index('|') + 1) + 1) + 1) + 1:]      # bars 5 to 8 only: the flight gains height
    lb.seq(12, second(FLIGHT), .55, tr=-12, leg=.95, growl=0.0, hard=.9)
    hn.seq(12, second(UNDER), .58, leg=.95, a=.05)
    hn.seq(8, 'r/4 | r/2.5 D5/.25* D5/.25* D5/.5!* r/.5 | r/4 | r/2.5 A4/.25* A4/.25* A4/.5!* r/.5', .7)
    # C: the small one
    baby.seq(16, '''D5/1.5! Eb5/.5 D5/.5* C5/.5* D5/1!* | r/.5 A4/.5* D5/.5 F5/.5! Eb5/1! r/1 |
                    D5/1.5! Eb5/.5 D5/.5* C5/.5* Bb4/1!* | r/4''', .9)
    pizz.seq(16, '''D3+D4/.5* r/.5 A3+F4/.5*, r/.5 D3+D4/.5* r/.5 A3+F4/.5*, r/.5 | D3+D4/.5* r/.5 A3+F4/.5*, r/.5 Eb3+Eb4/.5* r/.5 Bb3+G4/.5*, r/.5 |
                    Bb2+D4/.5* r/.5 F3+D4/.5*, r/.5 Bb2+D4/.5* r/.5 F3+Bb3/.5*, r/.5 | A2+C#4/.5* r/3.5''', .85)
    xyl.seq(16, 'r/4 | r/4 | r/3 D6/.25 C6/.25 Bb5/.5* | r/4', .6)

    # strings: gallop on the third, fifth, root of each chord
    prev = None
    for bar_, beat, c, dur in ha2 + hb[:-1] + hd:
        v = chord(c, 'F4', prev, 3)
        prev = v
        b8 = 8 <= bar_ < 16
        pt = [(0, 0, .9), (.5, 1, .55), (.75, 1, .6), (1, 2, .75), (1.5, 1, .55), (1.75, 1, .6)] if not b8 else [(0, 0, .8), (.25, 1, .5), (.5, 2, .6), (.75, 1, .5), (1, 0, .7), (1.25, 1, .5), (1.5, 2, .62), (1.75, 1, .5)]
        for h in range(int(dur // 2)):
            if bar_ < 8 and beat + 2 * h < 2:       # A2: the gallop answers the riff, it does not sit on it
                continue
            for q, i, vel in pt:
                st.note(bar_, beat + 2 * h + q, v[i], .22, vel)
    st.seq(15, 'A4+E5/.5! r/3.5', .9)
    st.seq(19, 'r/2 A3/.25 Bb3/.25 C#4/.25 E4/.25 G4/.25 A4/.25 Bb4/.25 C#5/.25', .8, dyn=(.7, 1.3))
    st.seq(3, 'r/2 A3/.25 Bb3/.25 C4/.25 D4/.25 Eb4/.25 F4/.25 G4/.25 A4/.25', .7, dyn=(.6, 1.3))

    # trombones: the ground
    for bar_, beat, c, dur in ha + ha2 + hd:
        b = bassnote(c, 'Eb2')
        for q, ln, v, o in (((0, .6, 1, 0), (1.5, .3, .7, 0), (2.5, .3, .75, 7), (3, .5, .9, 0)) if dur == 4 else ((0, .6, .95, 0), (1.5, .3, .8, 7 if bar_ % 2 else 0))):
            lo.note(bar_, beat + q, b + o, ln, v)
    for bar_, beat, c, dur in hb[:-1]:
        b = bassnote(c, 'F2')
        for q, ln, v in ((0, 1.3, .95), (1.5, .4, .65), (2, .4, .7), (3, .8, .85)):
            lo.note(bar_, q, b if q != 3 else b + (7 if b + 7 < 50 else -5), ln, v)
    lo.note(15, 0, 'A2', 1.8, 1.0).note(19, 3, 'A2', .8, .8)

    # drums
    d.pat(0, 4, k='X.....x.X.......', q='...x......x.xx..', i='....x.......x..x', j='..o...o...o...o.')
    d.pat(0, 4, e='............x...|................')
    d.pat(3, 1, w='............xxXX')
    d.pat(4, 4, k='X.....x.X..x....', q='...x.xx...x.xx..', w='....X.......X...', i='x.xgx.xgx.xgx.xg', a='....x.......x...', e='....x.......x...')
    d.pat(7, 1, w='..........x.xxXX', q='........x.x.....')
    d.pat(8, 7, k='X.....x.....x...', q='...o..o...o...oo', w='....x.......x...', j='x.ggx.ggx.ggx.gg', u='xoxoxoxoxoxoxoxo', a='....o.......o...')
    d.pat(15, 1, k='X.......x.x.xxXX', q='........xxxxxxxx', w='X...........xxxx')
    d.pat(16, 3, i='....o.......o...', j='x.......o.......', u='..o...o...o...o.')
    d.pat(19, 1, k='........x.x.xxXX', q='..........xxxxxx', w='............xxXX')
    d.pat(20, 4, k='X..x..x.X..x..x.', q='..xo.xx...xo.xx.', w='....X.......X...', i='x.xxx.xxx.xxx.xx', a='....X.......X...', e='....x..x....x..x', h='..x...x...x...x.')
    d.pat(23, 1, w='............X.X.')
    d.hit(0, 0, 'c', .8, pan=.3).hit(4, 0, 'c', .8, pan=-.3).hit(8, 0, 'c', .9, pan=.3).hit(12, 0, 'c', .6, pan=-.3).hit(20, 0, 'c', 1.0, pan=.3).hit(15, 0, 'c', .7, pan=0)
    fx_.hit(15, 1, 'roar', 1.0, length=1.25, gain=2).hit(20, 0, 'roar', .9, length=1.0, gain=-3).hit(0, 0, 'reverse_cymbal', .8, end=True)
    fx_.hit(17, 3, 'hic', .9, pan=.1, gain=3).hit(19, .5, 'hic', 1.0, pan=.1, gain=5, f=600).hit(19, 1.5, 'hic', .8, pan=.1, gain=2, f=700, puff=.9)
    return s


def sting():
    """The gate of the mountain: two steps and a chord made of smoke."""
    s = Song('dragon', bpm=140, beats=4, seconds=1.75, key=KEY, lufs=-12.5)
    s.space(main='hall', room='studio')
    b = s.track('brass', 'low_brass', level=0, rev=.25, hard=1.3, growl=.15, voices=5)
    b.seq(0, 'D3+D4/.75! Eb3+Eb4/.25 D3+D4/2!', 1.0, leg=1)
    c = s.track('choir', 'choir', level=-1, rev=.3, a=.03, r=.2)
    c.note(0, 1, ['D4', 'A4', 'D5', 'F5'], 1.9, 1.0)
    d = s.drums(level=0, rev=.2)
    d.hit(0, 0, 'taiko', 1).hit(0, .75, 'taiko', .7, f=110).hit(0, 1, 'taiko', 1.0).hit(0, 1, 'taiko', .9, f=110).hit(0, 1, 'c', .9)
    d.hit(0, 1, 'roar', 1.0, length=1.1)
    return s


def react():
    """A proper roar of flame, and then the baby: hic."""
    s = Song('dragon', bpm=140, beats=4, seconds=1.6, key=KEY, lufs=-14)
    s.space(main='studio')
    d = s.drums(level=0, rev=.18)
    d.hit(0, 0, 'roar', 1.0, length=.95, gain=2).hit(0, 0, 'taiko', .8)
    d.hit(0, 2.45, 'hic', 1.0, f=620, gain=5, puff=.8)
    return s
