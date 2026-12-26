"""Vinok: a wreath, ribbons, a village dance that does not want to end. Kolomyika phrases (eight eighths, four eighths, two stamps)
in A with the raised fourth and sixth. All tunes are ours.
A  sopilka hook   A2  fiddle joins in thirds   B  major-side lift, fiddle leads, hey!   C  slow bloom, bandura and duet   D  everyone, fast feet
"""
from kit import *

KEY = 'A ukrainian_dorian'
A = 'Am | Am E7 | Am | E7 Am'
B = 'C | G | Am B7 | Em'
C = 'Am | Em | C G | B7 E7'
D = 'Am | Am E7 | C B7 | E7 Am'

HOOK = '''A4/.5 C5 E5! (F#5)E5 F#5 E5 D#5 C5 | D#5/.5! E5 D#5 C5 B4/1! E4/1* | A4/.5 C5 E5! (F#5)E5 G5 F#5 E5 D#5 | B4/.5 D#5 C5 B4 A4/1! A4/1!*'''
SECOND = '''r/2 r/.5 C5/.5 B4 A4 | B4/.5! C5 B4 A4 G#4/1! E4/1* | r/2 E5/.5 D#5 C5 B4 | G#4/.5 B4 A4 G#4 A4/1! A4/1!*'''
LIFT = '''E5/.5! G5/.25 G5/.25 E5/.5 G5/.5 C6/.5! B5/.25 A5/.25 G5/.5 E5/.5 | D5/.5! G5/.25 G5/.25 B5/.5 G5/.5 D6/1! B5/.5* G5/.5* |
          C6/.5! B5/.25 A5/.25 E5/.5 A5/.5 B5/.5! A5/.25 F#5/.25 D#5/.5 F#5/.5 | G5/.25 F#5/.25 E5/.25 D#5/.25 E5/.5 B4/.5 E5/1! E5/1!*'''
BLOOM = '''E5/2! ~F#5/.5 ~E5/.5 ~D#5/.5 ~C5/.5 | B4/2.5! r/.5 E5/.5 ~F#5/.5 | G5/1.5! ~F#5/.5 ~G5/.5 ~A5/.5 ~B5/1 | F#5/1.5! ~D#5/.5 E5/2!_'''
BLOOM2 = '''C5/2! ~D#5/.5 ~C5/.5 ~B4/.5 ~A4/.5 | G4/2.5! r/.5 B4/.5 ~D#5/.5 | E5/1.5! ~D#5/.5 ~D5/.5 ~F#5/.5 ~G5/1 | D#5/1.5! ~B4/.5 G#4/2!_'''
FAST = '''A4/.5 C5 E5! (F#5)E5 F#5/.25 G5 F#5 E5 D#5 E5 D#5 C5 | D#5/.25! E5 F#5 E5 D#5/.5 C5/.5 B4/1! E5/.25 F#5 G#5 B5 |
          C6/.5! B5/.25 A5 G5/.5 E5/.5 F#5/.5! A5/.25 F#5 D#5/.5 B4/.5 | E5/.25 F#5 E5 D#5 C5/.5 B4/.5 A4/1! A4/1!*'''


def loop():
    s = Song('vinok', bpm=126, beats=4, bars=20, key=KEY, title='Vinok', swing=.53, swing_unit=.25)
    s.space(main='studio', room='room', far='hall')
    s.master(thr=-16, ratio=2.0, drive=1.15, eq=((350, -1.5, .9), (3000, 1, .8)))
    for b, n_ in ((0, 'A'), (4, 'A2'), (8, 'B'), (12, 'C'), (16, 'D')):
        s.section(b, n_)
    ha, ha2, hb, hc, hd = (s.harmony(x, i * 4) for i, x in enumerate((A, A, B, C, D)))
    full = ha + ha2 + hb + hc + hd

    sop = s.track('sopilka', 'sopilka', level=0, pan=-.12, rev=.22, role='lead')
    fid = s.track('fiddle', 'fiddle', level=-1, pan=.22, rev=.18, role='lead')
    fid2 = s.track('fiddle2', 'fiddle', level=-7, pan=.5, rev=.2)
    ban = s.track('bandura', 'bandura', level=-4, pan=-.38, rev=.16, fx=[widen(14, .6)])
    acc = s.track('accordion', 'accordion', level=-9, pan=.3, rev=.12, space='room', musette=9, fx=[widen(17, .7)])
    vln = s.track('violin', 'violin', level=0, pan=.18, rev=.3, space='far', role='lead')
    drone = s.track('drone', 'fiddle', level=-13, pan=.4, rev=.15, vib=0, a=.05, dip=.1)
    voc = s.track('choir', 'choir', level=-10, rev=.35, space='far', vowel='o')
    hey_ = s.track('hey', 'hey', level=-6, rev=.22)
    bass = s.track('bass', 'upright_bass', level=-1.5, rev=.05, space='room', role='bass', fx=[drive(1.8, .5)])
    d = s.drums(level=-1, rev=.10, space='room')
    d.voice('k', 'kick', gain=-1).voice('b', 'bubon', gain=-1, pan=-.1, f=140).voice('g', 'bubon', gain=-3, pan=.15, f=235, jingle=1.0).voice('m', 'tambourine', gain=2, pan=.35)
    d.voice('x', 'claps_crowd', gain=0).voice('j', 'stomp', gain=0).voice('i', 'shaker', gain=0, pan=-.4)
    fx_ = s.drums('fx', level=-15, rev=.3, role='fx')

    # tunes
    sop.seq(0, HOOK, .85)
    sop.seq(4, HOOK, .72, tr=12)          # an octave up, where a sopilka laughs
    fid.seq(4, SECOND, .85)
    fid.seq(8, LIFT, .9)
    sop.seq(8, 'r/4 | r/2 D6/.5% ~B5/.5 ~A5/.5 G5/.5* | r/4 | r/2 B5/.25 C6/.25 B5/.25 A5/.25 G5/.25 F#5/.25 E5/.5*', .7)
    fid2.seq(8, 'C5+E5/.5! C5+E5/.25 C5+E5/.25 C5+E5/.5 C5+E5/.5 C5+E5/.5! C5+E5/.25 C5+E5/.25 C5+E5/.5 C5+E5/.5 | B4+D5/.5! B4+D5/.25 B4+D5/.25 B4+D5/.5 B4+D5/.5 B4+D5/1! B4+D5/.5 B4+D5/.5 |'
                'C5+E5/.5! C5+E5/.25 C5+E5/.25 C5+E5/.5 C5+E5/.5 B4+D#5/.5! B4+D#5/.25 B4+D#5/.25 B4+D#5/.5 B4+D#5/.5 | B4+E5/.5! B4+E5/.25 B4+E5/.25 B4+E5/.5 B4+E5/.5 G4+B4/1! G4+B4/1!', .6)
    vln.seq(12, BLOOM, .85)
    sop.seq(12, 'r/4 | r/1 B5/.5 ~C6/.25 ~B5/.25 ~A5/.5 ~G5/1 r/.5 | r/4 | r/2 G#5/.25 ~A5/.25 ~B5/1.5%', .65)
    fid.seq(12, BLOOM2, .5, vib=16, a=.06, dip=.25)
    sop.seq(16, FAST, .8, tr=12)
    fid.seq(16, FAST, 1.0)
    fid2.seq(16, 'r/1 A4+E5/.5! r/.5 r/1 A4+E5/.5! r/.5 | r/1 A4+E5/.5! r/.5 G#4+E5/1! r/1 | r/1 G4+E5/.5! r/.5 r/1 F#4+D#5/.5! r/.5 | r/1 G#4+E5/.5! r/.5 A4+E5/1! A4+E5/1!', .8)

    # bandura: broken chords, dance version and slow version
    prev = None
    for bar_, beat, c, dur in full:
        prev = chord(c, 'C4', prev, 3)
        v = prev + [prev[0] + 12, prev[1] + 12]
        if 12 <= bar_ < 16:
            up = [v[0] - 12, v[0], v[1], v[2], v[3], v[4], v[3], v[2], v[1], v[2], v[3], v[4], v[3], v[2], v[1], v[2]]
            for i in range(int(dur * 4) if bar_ < 15 or beat < 2 else 0):
                ban.note(bar_, beat + i * .25, up[i], min(1.5, dur - i * .25), .72 if i == 0 else .40 + .12 * (i % 4 == 0) + .06 * (i % 2 == 0), ring=False, rel=.35)
        else:
            pt = [(0, 0, .7), (.5, 2, .5), (.75, 1, .42), (1, 3, .66), (1.5, 2, .5), (1.75, 1, .42), (2, 0, .7), (2.5, 2, .5), (2.75, 3, .46), (3, 4, .68), (3.5, 3, .5), (3.75, 2, .44)]
            for q, i, vel in pt:
                if q < dur:
                    ban.note(bar_, beat + q, v[i], .55, vel + (.12 if bar_ >= 16 else 0), ring=False, rel=.30)
        # oom-pah: accordion off-beats, bass on the beat
        if not 12 <= bar_ < 16 and bar_ >= 4:
            for q in np.arange(.5, dur, 1):
                acc.note(bar_, beat + q, prev, .28, .7 if q % 2 < 1 else .6)
        b = bassnote(c, 'D2')
        if 12 <= bar_ < 16:
            bass.note(bar_, beat, b, dur * .9, .8)
        elif bar_ == 11:                    # walks down by itself, below
            bass.note(11, 0, b, .62, .95).note(11, 1, b + 7, .62, .75)
        elif dur == 4:
            for q, o, vel in ((0, 0, .95), (1, 7 if b + 7 < 48 else -5, .75), (2, 0, .85), (3, 7 if b + 7 < 48 else -5, .78)):
                bass.note(bar_, q, b + o, .62, vel)
        else:
            bass.note(bar_, beat, b, .62, .92).note(bar_, beat + 1, b + (7 if b + 7 < 48 else -5), .62, .78)
    for b in (3, 7, 19):                    # the two stamps: everyone lands together
        ban.strum(b, 2, ['A3', 'E4', 'A4', 'C5', 'E5'], 1, .9, spread=.008).strum(b, 3, ['A3', 'E4', 'A4', 'C5', 'E5'], 1, 1.0, spread=.008)
        d.hit(b, 2, 'j', .9).hit(b, 3, 'j', 1.0).hit(b, 2, 'x', .7).hit(b, 3, 'x', .8)
    bass.seq(11, 'r/2 E2/.5 D#2/.5 C2/.5 B1/.5', .8)
    ban.strum(12, 0, ['A2', 'E3', 'A3', 'C4', 'E4', 'A4', 'C5', 'E5'], 2, .85, spread=.03)
    for i, p in enumerate(('E4', 'F#4', 'G#4', 'B4', 'C5', 'D#5', 'E5', 'F#5')):   # run into D
        ban.note(15, 2 + i * .25, note(p), .3, .6 + .05 * i)
    for b, dd in ((0, 8), (16, 4)):
        for i in range(0, dd, 4):
            drone.note(b + i, 0, ['E3', 'E4'], 15.4, .7)
    prev = None
    for bar_, beat, c, dur in hc:
        voc.note(bar_, beat, chord(c, 'E4', None, 3), dur * .98, .7)
    # hey!
    for b, q, v, ps in ((7, 3, .9, 'A3 E4 A4'), (8, 3.5, .7, 'G3 E4 C5'), (9, 3, .8, 'G3 D4 B4'), (11, 3, .95, 'G3 E4 B4'), (15, 3.5, .8, 'G#3 E4 B4'),
                        (17, 2, .8, 'G#3 E4 B4'), (19, 3, 1.0, 'A3 E4 A4')):
        hey_.note(b, q, ps.split(), .35, v)

    # feet and hands
    d.pat(0, 3, k='x...x...x...x...', b='x..gx.o.x..gx.o.', g='..o...o...o...oo', i='x.g.x.g.x.g.x.g.')
    d.pat(3, 1, k='x...x...x...x...', b='x..gx.o.X...X...')
    d.pat(4, 3, k='x...x...x...x...', b='x..gx.o.x..gx.o.', g='..x...x...x...xx', m='..x...x...x...x.', i='xgogxgogxgogxgog')
    d.pat(7, 1, k='x...x...x...x...', b='x..gx.o.X...X.xx')
    d.pat(8, 3, k='x...x...x...x...', b='x.oox.o.x.oox.o.', g='..x..gx...x..gx.', m='x.gox.gox.gox.go', x='....x.......x...')
    d.pat(11, 1, k='x...x...x...x...', b='x.oox.o.X...X...', x='....x...x...x...')
    d.pat(12, 3, b='x.........o.o...', m='....o.......o...', i='..o...o...o...o.')
    d.pat(15, 1, b='o...o...o.o.xxXX', g='........ooxx.x.x', k='............x.x.')
    d.pat(16, 3, k='x...x...x...x...', b='x.oxx.oxx.oxx.ox', g='..x...x...x...x.', m='xoxoxoxoxoxoxoxo', x='....x.......x...', j='x.......x.......')
    d.pat(19, 1, k='x...x...x...x...', b='x.oxx.oxX...X...', m='xoxoxoxox...x...')
    d.hit(8, 0, 'splash', .6, pan=.3).hit(16, 0, 'c', .7, pan=.3).hit(0, 0, 'splash', .7, pan=-.2)
    fx_.hit(16, 0, 'reverse_cymbal', .8, end=True).hit(12, 0, 'sparkle', .5, pitches=('E6', 'F#6', 'A6', 'B6', 'E7'), gap=.07)
    return s


@inst
def hey(f, dur, vel, rng):
    """A few friends shouting 'hey!': breathy onset, vowel e to i, pitch falling at the end."""
    n = ns(.34)
    t = tt(n)
    out = np.zeros((n, 2))
    for v in range(5):
        r = 2 ** (rng.normal(0, .45) / 12) * (1 + .10 * np.sin(np.clip(t / .12, 0, 1) * np.pi / 2) - .28 * np.clip((t - .14) / .2, 0, 1) ** 1.4)
        y = osc('glottal', f * r * (1 + .006 * drift(n, rng, 30)), cut=8000, poles=2) * np.clip((t - .018) / .025, 0, 1)
        y += noise(n, rng, 900, 5000) * (.5 * np.exp(-t / .022) + .06)
        e = np.exp(-np.maximum(t - .13, 0) / .055)
        x = np.zeros(n)
        k = ns(abs(rng.normal(0, .010)))
        x[k:] = (y * e)[:n - k]
        out += pan2(x, rng.uniform(-.7, .7))
    a = body(out, ((560, 14, 5), (1780, 13, 7), (2550, 11, 7), (3500, 8, 6)), hpf=180, lpf=6500)
    b = body(out, ((330, 12, 5), (2250, 14, 8), (3000, 11, 8)), hpf=180, lpf=6500)
    w = np.clip((t - .09) / .12, 0, 1)[:, None]
    return (a * (1 - w) + b * w) * vel * gate(n, .30, .03)[:, None]


def sting():
    """A bandura sweep, a grace-note call, two stamps and a hey."""
    s = Song('vinok', bpm=126, beats=4, seconds=1.75, key=KEY, lufs=-12.5)
    s.space(main='studio')
    b = s.track('bandura', 'bandura', level=0, rev=.2)
    for i, p in enumerate(('A3', 'E4', 'A4', 'B4', 'C5', 'D#5', 'E5', 'F#5', 'G5')):
        b.note(0, i * .11, p, 1, .6 + .04 * i)
    b.strum(0, 2, ['A3', 'E4', 'A4', 'C5', 'E5', 'A5'], 1, 1.0, spread=.006).strum(0, 1, ['A3', 'E4', 'A4', 'E5'], 1, .8, spread=.006)
    p = s.track('sopilka', 'sopilka', level=0, pan=-.1, rev=.25)
    p.seq(0, 'r/.5 E5/.25 ~F#5/.25 (G5 A5)G5/.25! ~F#5/.25 ~E5/.25 ~D#5/.25 (F#5)E5/1!', .9)
    d = s.drums(level=-2, rev=.15)
    d.hit(0, 1, 'stomp', .8).hit(0, 1, 'b', .8).hit(0, 2, 'stomp', 1).hit(0, 2, 'b', 1).hit(0, 2, 'claps_crowd', .9).hit(0, 1, 'claps_crowd', .7)
    h = s.track('hey', 'hey', level=-1, rev=.2)
    h.note(0, 2, ['A3', 'E4', 'A4'], .4, 1.0)
    u = s.track('bass', 'upright_bass', level=-4, rev=0)
    u.note(0, 1, 'A2', .8, .8).note(0, 2, 'A1', 1.2, 1).note(0, 2, 'A2', 1.2, .8)
    return s


def react():
    """A fiddle flourish that ends with raised eyebrows."""
    s = Song('vinok', bpm=126, beats=4, seconds=1.35, key=KEY, lufs=-14)
    s.space(main='studio')
    f = s.track('fiddle', 'fiddle', level=0, rev=.2)
    f.seq(0, 'E5/.167! ~F#5 ~G5 ~F#5 ~E5 ~D#5 ~C5/.167 ~B4 ~A4 (G#5)A5/.6!^', .9)
    d = s.drums(level=-5, rev=.15)
    d.hit(0, 1.5, 'b', .9).hit(0, 1.5, 'm', .8).hit(0, 0, 'm', .5)
    return s
