"""In a Minute: roots reggae for somebody who will be right there. In a minute.
A  the melodica slides in late, forgets the end of every sentence, and the echo finishes it   B  the 'ooh' trio helps out
Dub  only bass, drums and springs; a yawn as long as a bar; the tune is waited for
"""
from kit import *

KEY = 'C major'
A = 'Cmaj7 | Em7 | Fmaj7 | Fm6'
B = 'Am7 | D9 | Dm7 | G9sus4'
C = 'Cmaj7 | Fm6 G7'

HOOK = '''D5/.5 ~E5/1.25! G5/.25 ~E5/.5 C5/.5 r/1 | r/1.25 B4/.25 D5/.5! ~E5/.5 r/1.5 |
          E5/.5 ~A5/1.25! G5/.25 ~E5/.5 C5/.5 r/1 | r/1.25 C5/.25 D5/.5! ~F5/.5 r/1.5'''
ECHO = ('G5/.5! ~E5/.25 ~D5/.5', 'Ab5/.5! ~F5/.25 ~D5/.5')
TELL = '''r/.75 C5/.25 E5/.5! E5/.5* D5/.25 ~C5/.25 A4/1 r/.5 | r/.75 C5/.25 E5/.5! ~F#5/.5* E5/.25 ~C5/.25 A4/.5 r/1 |
          r/.75 D5/.25 F5/.5! F5/.5* E5/.25 ~D5/.25 C5/1 r/.5 | r/.5 D5/.5 ~F5/.5 ~A5/1.5! r/1'''


@phrase_inst
def melodica(ph, rng, a=.03, r=.07, glide=.09, scoop=.9, cut=4200, breath=.05):
    """One row of reeds and one pair of lungs: plain reed tone, tremolo from the breath, lazy bends."""
    f, A_, l = curves(ph, rng, glide=glide, a=a, r=r, dip=.35, dipw=.025, vib=7, vib_rate=4.7, vib_delay=.2, scoop=scoop, scoop_t=.05, drift_c=3, sag=.05, accent=.15)
    n = len(f)
    x = osc('reed', f, cut=cut * (.45 + .6 * np.clip(A_, 0, 1)), poles=2, phase=rng.uniform()) + .35 * osc('pulse30', f * 1.0015, cut=cut, poles=2)
    x = x * (1 + .22 * l) + noise(n, rng, 1500, 6000) * breath
    return body(x * A_, ((560, 4, 1.4), (1150, 7, 1.7), (2300, 7, 1.8)), hpf=240, lpf=6000)


@phrase_inst
def yawn(ph, rng, a=.12, r=.18, glide=.35):
    """A very relaxed throat: 'ooo-aaaah-ooo', half of it is air."""
    f, A_, l = curves(ph, rng, glide=glide, a=a, r=r, dip=0, vib=16, vib_rate=4.0, vib_delay=.3, scoop=2, scoop_t=.15, drift_c=22)
    n = len(f)
    u = np.clip(tt(n) / max(q[0] + q[1] for q in ph), 0, 1)
    o = np.sin(np.pi * u ** .8) ** 1.2
    x = osc('glottal', f, cut=6500, poles=2) * (1 + .08 * l) + noise(n, rng, 500, 6000) * (.10 + .22 * u)
    x = x * A_
    shut, wide = body(x, ((420, 13, 3.5), (820, 10, 4), (2500, 5, 5)), hpf=170, lpf=4500), body(x, ((780, 14, 3.5), (1250, 14, 4), (2700, 12, 5)), hpf=200, lpf=7000, tilt=.5)
    return shut * (1 - o) + wide * o


@sound
def timbale(vel, rng, f=330, length=.32):
    n = ns(length)
    t = tt(n)
    x = modal([f, f * 1.6, f * 2.24, f * 2.9, f * 4.1], [1, .7, .5, .35, .25], [.24, .20, .15, .12, .08], n) + noise(n, rng, 1800, 7000) * np.exp(-t / .006) * .6 * vel
    return shape_sat(x * (.35 + .65 * vel), 1.7, .1) * gate(n, length - .05, .05)


@sound
def tapestop(vel, rng, length=.62):
    """A finger on the record: a bar of this very song runs out of power."""
    m = ns(1.0)
    t = tt(m)
    y = np.zeros(m)
    for p, g in (('C4', .5), ('E4', .5), ('G4', .5), ('B4', .35), ('E5', .9), ('G5', .3)):
        y += g * osc('reed', hz(p), m, 4500, poles=2)
    y *= .35 + .65 * np.exp(-(t % .15) / .06)
    for q in np.arange(0, 1, .15):
        k = ns(q)
        h = noise(ns(.03), rng, 4000, 11000) * np.exp(-tt(ns(.03)) / .01) * 1.2
        y[k:k + len(h)] += h[:m - k]
    n = ns(length)
    u = tt(n) / length
    pos = np.cumsum((1 - np.clip((u - .10) / .9, 0, 1)) ** 1.5)
    x = np.interp(pos, np.arange(m), y)
    return body(shape_sat(x, 1.3), ((900, 4, 1.2), (2300, 5, 1.4)), hpf=150, lpf=8000) * np.clip((1 - u) / .15, 0, 1) * vel


def loop():
    s = Song('sloth', bpm=72, beats=4, bars=10, key=KEY, title='In a Minute', swing=.59, swing_unit=.25, lufs=-14.3)
    s.space(main='plate', room='room', tank='spring')
    s.delay(time=.75, fb=.46, lpf=2800, hpf=420)
    s.master(thr=-17, ratio=1.8, drive=1.25, eq=((300, -1.5, .9), (3200, 4.5, .7), (7500, 3, .7)))
    for b, n_ in ((0, 'A'), (4, 'B'), (8, 'Dub')):
        s.section(b, n_)
    ha, hb, hc = s.harmony(A, 0), s.harmony(B, 4), s.harmony(C, 8)
    full = ha + hb + hc

    mel = s.track('melodica', 'melodica', level=0, pan=-.06, rev=.14, dly=.10, role='lead')
    ech = s.track('echo', 'melodica', level=-3, pan=.45, rev=.45, dly=.30, space='tank', cut=2600, breath=.02, fx=[eq(hpf=420, lpf=3200)])
    ech2 = s.track('echo2', 'melodica', level=-9, pan=-.55, rev=.5, dly=.2, space='tank', cut=1900, breath=.02, fx=[eq(hpf=480, lpf=2300)])
    ooh = s.track('trio', 'choir', level=-4, pan=.12, rev=.24, vowel='o', a=.05, r=.16, voices=6, fx=[eq((1500, 3, .8), hpf=220)])
    gtr = s.track('skank', 'guitar_clean', level=-4, pan=-.52, rev=.10, space='room', fx=[eq((1800, 4, .9), hpf=320)])
    pno = s.track('piano', 'piano', level=-6.5, pan=.5, rev=.08, space='room', bright=6500, fx=[eq((2300, 3, .9), hpf=260)])
    org = s.track('bubble', 'pipe_organ', level=-9, pan=.22, rev=.06, space='room', stops='flute', fx=[eq((900, 5, .9), hpf=200), drive(1.7, .5)])
    thr = s.track('throw', 'guitar_clean', level=-5, pan=0, rev=.5, dly=.5, space='tank', fx=[eq((1800, 4, .9), hpf=320)])
    yw = s.track('yawn', 'yawn', level=-3, pan=.1, rev=.22, dly=.18)
    bass = s.track('bass', 'electric_bass', level=0, rev=0, role='bass', tone=.95, fx=[drive(2.2, .6), eq((700, 3, .9))])
    d = s.drums(level=-1.5, rev=.10, space='room')
    d.voice('k', 'kick', gain=0, f0=56, decay=.12).voice('i', 'rim', gain=1.5, pan=.08).voice('s', 'snare', gain=-3, f=215, decay=.09).voice('h', gain=1, pan=.3).voice('o', gain=0, pan=.3, decay=.12)
    d.voice('u', 'shaker', gain=2, pan=-.4).voice('t', 'timbale', gain=0, pan=.3).voice('y', 'timbale', gain=0, pan=-.2, f=247).voice('q', 'conga', gain=0, pan=-.45, f=294).voice('w', 'conga', gain=0, pan=-.35, f=196)
    spr = s.drums('springs', level=-9, rev=.75, dly=.35, space='tank', role='fx')

    # A: he starts, the echo ends
    mel.seq(0, HOOK, .85)
    for b, e in ((1, ECHO[0]), (3, ECHO[1])):
        ech.seq(b, 'r/2.5 ' + e, .85)
        ech2.seq(b + 1, 'r/.25 ' + e, .7)
    # B: storytelling, with help
    mel.seq(4, TELL, .88)
    ooh.seq(4, '''r/4 | r/2.5 A4+C5+E5/.25!* A4+C5+E5/.25* F#4+A4+C5/1 | r/4 | r/2.75 A4+C5+F5/.25!* G4+C5+D5/1''', .8)
    ech.seq(7, 'r/3 F5/.25! ~A5/.75', .6)
    # Dub: where is he? there he is
    ech.seq(8, 'r/1.5 E5/.5! r/2', .8)
    ech2.seq(8, 'r/2.25 E5/.5 r/.25 E5/.5, r/.5', .8)
    mel.seq(9, 'r/2.75 B4/.25 D5/.5! ~F5/.5!^', .8)
    yw.note(8, 2.4, 'G4', .7, .55).note(8, 3.1, 'D5', 1.2, .9, slur=True).note(9, .3, 'F4', 1.3, .65, slur=True)
    thr.strum(8, .5, ['G4', 'B4', 'E5'], .14, .95, spread=.004).strum(9, 2.5, ['F4', 'B4', 'D5'], .14, .95, spread=.004)
    spr.hit(8, 1, 's', .8).hit(8, 3, 'rim', .9).hit(9, 1, 's', .7).hit(3, 3, 'rim', .8).hit(7, 3, 's', .6)

    # skank, piano, organ bubble
    prev = None
    for bar_, beat, c, dur in full:
        prev = chord(c, 'A4', prev, 3)
        low = chord(c, 'E4', None, 3)
        for q in (.5, 1.5, 2.5, 3.5):
            if not beat <= q < beat + dur or bar_ >= 8:
                continue
            gtr.strum(bar_, q, prev, .13, .85 if q in (1.5, 3.5) else .75, spread=.004, up=True)
            pno.note(bar_, q, low, .14, .7)
        for i in range(int(dur * 4)):
            q = beat + i * .25
            if bar_ == 8 or bar_ == 9 and q >= 2:
                continue
            j = int(round(q * 4)) % 4
            if j == 2:
                org.note(bar_, q, low, .13, .85)
            elif j in (1, 3):
                org.note(bar_, q, low[0] - 12 if low[0] > 55 else low[0], .12, .6)
    gtr.strum(9, .5, chord('Fm6', 'A4', None, 3), .13, .8, spread=.004, up=True).strum(9, 1.5, chord('Fm6', 'A4', None, 3), .13, .8, spread=.004, up=True)
    pno.note(9, .5, chord('Fm6', 'E4', None, 3), .14, .7).note(9, 1.5, chord('Fm6', 'E4', None, 3), .14, .7)

    # bass: speaks slowly and means it
    bass.seq(0, '''C2/.75! r/.25 E2/.5 G2/.5 r/.5 C2/.25 r/.25 D2/.5* D#2/.5 | E2/.75! r/.25 G2/.5 B2/.5 r/.5 E2/.25 r/.25 G2/.5* E2/.5 |
                   F2/.75! r/.25 A2/.5 C3/.5 r/.5 F2/.25 r/.25 G2/.5* F2/.5 | F2/.75! r/.25 Ab2/.5 C3/.5 r/.5 D2/.25 r/.25 F2/.5* G#2/.5''', .9)
    bass.seq(4, '''A2/.5! A2/.25 r/.25 r/.5 C3/.5 E2/.5 r/.25 G2/.25 A2/.5* C3/.5 | D2/.5! D2/.25 r/.25 r/.5 F#2/.5 A2/.5 r/.25 C3/.25 A2/.5* F#2/.5 |
                   D2/.5! D2/.25 r/.25 r/.5 F2/.5 A2/.5 r/.25 C3/.25 A2/.5* F2/.5 | G2/.5! G2/.25 r/.25 r/.5 D2/.5 G2/.5 r/.25 F2/.25 G2/.5* B1/.5''', .9)
    bass.seq(8, '''C2/.75! r/.25 E2/.5 G2/.5 r/.5 C2/.25 r/.25 G2/.25 A2/.25 G2/.5 | F2/.75! r/.25 Ab2/.5 C3/.5 G2/.5! r/.25 G2/.25 A2/.5 B2/.5''', .95)

    # drums: the one is dropped, it did not feel like it
    d.pat(0, 4, k='....X.......X...', i='....x.......x..g', h='o.xoo.xoo.xoo.xo', u='....o.......o...')
    d.pat(3, 1, t='..............xx', y='............x...')
    d.pat(4, 4, k='x...X...x...X...', i='....x..o....x...', h='o.xoo.xoo.xoo.x.', o='..............x.', u='xgogxgogxgogxgog', q='..x...xx..x.....', w='..........x...xx')
    d.pat(7, 1, t='........x.xx....', y='............x.x.')
    d.pat(8, 1, k='....X.......X...', i='....x..o.o..x...', h='o.xoo.xoo.xoo.xo', w='...........x..x.')
    d.pat(9, 1, k='....X.......X...', s='........o.oxxxXX', h='o.xoo.xo........', t='...........x.x..', y='.............x.X')
    d.hit(0, 0, 'splash', .5, pan=.4).hit(4, 0, 'c', .5, pan=-.35, gain=-2)
    return s


def sting():
    """The band is ready. The tune comes a little after that."""
    s = Song('sloth', bpm=72, beats=4, seconds=1.5, key=KEY, lufs=-12.5)
    s.space(main='plate', room='room', tank='spring')
    s.delay(time=.25, fb=.4, lpf=2800)
    g = s.track('skank', 'guitar_clean', level=-3, pan=-.3, rev=.25, space='tank', fx=[eq((1800, 4, .9), hpf=320)])
    g.strum(0, .375, ['G4', 'C5', 'E5'], .3, .95, spread=.006)
    m = s.track('melodica', 'melodica', level=0, rev=.2, dly=.15, glide=.12)
    m.seq(0, 'r/.62 C5/.2 ~E5/.2 ~G5/.62!', 1.0, leg=1)
    o = s.track('bubble', 'pipe_organ', level=-4, rev=.12, stops='principal')
    o.note(0, .375, ['C4', 'E4', 'G4', 'B4'], 1.0, .85)
    b = s.track('bass', 'electric_bass', level=-2, rev=0, fx=[drive(2.2, .6)])
    b.note(0, .375, 'C2', 1.1, 1)
    d = s.drums(level=-2, rev=.2, space='tank')
    for q, v, f in ((0, .7, 330), (.125, .8, 330), (.25, .9, 247)):
        d.hit(0, q, 'timbale', v, f=f)
    d.hit(0, .375, 'k', 1).hit(0, .375, 'rim', .9).hit(0, .375, 'c', .6)
    return s


def react():
    """The record runs down into a yawn."""
    s = Song('sloth', bpm=72, beats=4, seconds=.9, key=KEY, lufs=-14)
    s.space(main='room')
    d = s.drums(level=-1, rev=.08, human=(0, .02))
    d.hit(0, 0, 'tapestop', .95, length=.55)
    y = s.track('yawn', 'yawn', level=0, rev=.12, a=.08, r=.12, glide=.22, early=0)
    y.seq(0, 'r/.28 G4/.2 ~C5/.25! ~D4/.3', 1.0, leg=1)
    return s
