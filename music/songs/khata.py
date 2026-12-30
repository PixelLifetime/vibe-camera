"""Khata: early summer, a white house, a stork on the roof who joins in with his beak. Bandura in a rolling pattern, a sopilka that starts every
sentence the same way and finishes it lower, open-throated voices, brushes. E minor with the bright (dorian) sixth. All tunes are ours.
A  sopilka over bandura   A2  voices answer, beat fills up   B  the voices lead in two parts and end with a call   C  both, and the stork takes his solo
"""
from kit import *

KEY = 'E dorian'
A = 'Em | A/C# | Cmaj7 | G/B D'
A2 = 'Em | A/C# | Cmaj7 | G/B D'
B = 'G | D/F# | Em | A'
C = 'Cmaj7 | Bm7 | Am7 | D'

HOOK = '''B5/.75! ~A5/.25 B5/.5 (C#6)D6/1! ~B5/.5 ~A5/.25 ~G5/.25 r/.5 | A5/.75! ~G5/.25 A5/.5 C#6/1!% ~A5/.5 ~G5/.25 ~E5/.25 r/.5 |
          G5/.75! ~F#5/.25 G5/.5 (A5)B5/1! ~G5/.5 ~E5/.25 ~D5/.25 r/.5 | G5/.5! ~A5/.5 B5/1! (B5)A5/1.25!% r/.75'''
HOOK2 = '''B5/.5! ~D6/.25 ~A5/.25 B5/.5 (C#6)D6/.75! ~E6/.25 ~B5/.5 ~A5/.25 ~G5/.25 r/.5 | A5/.5! ~C#6/.25 ~G5/.25 A5/.5 C#6/1!% ~A5/.5 ~G5/.25 ~E5/.25 r/.5 |
           G5/.5! ~B5/.25 ~F#5/.25 G5/.5 (A5)B5/.75! ~D6/.25 ~G5/.5 ~E5/.25 ~D5/.25 r/.5 | G5/.5! ~A5/.5 B5/.5! ~D6/.5 (B5)A5/1.25!% r/.75'''
HIGH = '''E6/.75! ~D6/.25 B5/.5 (A5)G5/1! ~A5/.5 ~B5/.25 ~G5/.25 r/.5 | D6/.75! ~B5/.25 A5/.5 (G5)F#5/1! ~G5/.5 ~A5/.25 ~F#5/.25 r/.5 |
          C6/.75! ~B5/.25 A5/.5 E5/1! ~G5/.5 ~A5/.25 ~B5/.25 r/.5 | (G5)A5/1.25!% r/2.25 F#5/.25, ~A5/.25'''
SONG = '''B4/1! ~D5/1.5 ~E5/.5 ~D5/.9 r/.1 | A4/1! ~D5/1.5 ~E5/.5 ~F#5/.9 r/.1 | G5/1.5! ~F#5/.5 ~E5/.5 ~D5/.5 ~B4/.9 r/.1 | C#5/1! ~E5/1 ~A5/1.4! r/.6'''
SONG2 = '''G4/1! ~B4/1.5 ~C#5/.5 ~B4/.9 r/.1 | F#4/1! ~A4/1.5 ~B4/.5 ~D5/.9 r/.1 | E5/1.5! ~D5/.5 ~B4/.5 ~B4/.5 ~G4/.9 r/.1 | A4/1! ~C#5/1 ~E5/1.4! r/.6'''


@phrase_inst
def bilyi(ph, rng, voices=4, a=.045, r=.08, vib=5, glide=.05, guk=0.0, width=.7, scoop=.5):
    """'White voice': three or four women singing outdoors, open throat, hardly any vibrato. guk: the flick up to the octave that ends a line."""
    out, det = 0, rng.permutation(np.linspace(-1, 1, voices)) * 8
    for v in range(voices):
        p = [(t0, d, m + det[v] / 100, vv) for t0, d, m, vv in ph]
        f, A_, l = curves(p, rng, glide=glide, a=a * rng.uniform(.8, 1.3), r=r, dip=.16, vib=vib, vib_rate=rng.uniform(4.6, 5.6), vib_delay=.3, scoop=scoop, scoop_t=.032, drift_c=9)
        t = tt(len(f))
        if guk:
            end = ph[-1][0] + ph[-1][1]
            f = f * 2 ** (guk / 12 * np.clip((t - end + .10) / .045, 0, 1) ** 1.5)
        y = osc('saw', f, cut=np.minimum(4200 + 5200 * A_, 9500), res=.75, poles=2, phase=rng.uniform()) * A_
        y = y + noise(len(f), rng, 1500, 7000) * A_ * .035
        out = out + pan2(y, width * (2 * v / max(1, voices - 1) - 1))
    return body(out / voices ** .5, ((840, 14, 4), (1260, 12, 5), (2950, 14, 4.5), (3900, 8, 6), (420, 3, 2)), hpf=190, lpf=7000)


@sound
def beak(vel, rng, f=1180):
    """One clap of a stork's beak: hollow, dry wood."""
    n = ns(.06)
    x = modal([f * .52, f, f * 1.63, f * 2.7], [.5, 1, .7, .3], [.040, .032, .022, .012], n)
    return shape_sat((x + noise(n, rng, 1500, 7000) * np.exp(-tt(n) / .0014) * .8) * vel, 1.4)


@sound
def clatter(vel, rng, length=.7, r0=24, r1=9, f=1180, curve=1.3, swell=.25):
    """The stork throws back his head: a roll of claps whose rate goes from r0 to r1 a second."""
    n = ns(length + .08)
    out = np.zeros((n, 2))
    t, i = 0.0, 0
    while t < length:
        u = t / length
        v = (swell + (1 - swell) * np.sin(np.pi * min(1, u * 1.4 + .18)) if u < .3 else 1 - .35 * u) * (1 if i % 2 == 0 else .72)
        y = beak(float(vel * v), rng, f * (1 + .22 * np.sin(np.pi * u) - .06 * u) * (1 if i % 2 == 0 else .94))
        k = ns(t)
        out[k:k + len(y)] += pan2(y, .25 * math.sin(i * .7))[:n - k]
        t += (1 / (r0 + (r1 - r0) * u ** curve)) * rng.uniform(.94, 1.06)
        i += 1
    return out


def crickets(n, rng):
    """Two or three of them, far off in the grass."""
    out = np.zeros((n, 2))
    t = np.arange(n) / SR
    for f, rate, p, a in ((4350, 2.1, -.7, 1), (4780, 1.7, .6, .8), (5150, 2.6, .1, .35)):
        ph = t * rate + rng.uniform()
        g = np.clip(np.sin(TWO_PI * ph) * 1.6 - .5, 0, 1) * (.5 + .5 * np.sin(TWO_PI * t * 31)) ** 1.5
        out += pan2(np.sin(TWO_PI * f * t) * g * a * (.8 + .2 * drift(n, rng, .4)), p)
    return out + np.stack([noise(n, rng, 2500, 7000), noise(n, rng, 2500, 7000)], 1) * .035


def loop():
    s = Song('khata', bpm=100, beats=4, bars=16, key=KEY, title='Stork House', swing=.56, swing_unit=.25)
    s.space(main='plate', room='room', far='hall')
    s.delay(time=.75, fb=.3, lpf=3500)
    s.master(thr=-17, ratio=1.9, drive=1.2, eq=((300, -1, .9), (850, -1, 1), (2600, 1.5, .8), (8500, 4, .6)))
    for b, n_ in ((0, 'A'), (4, 'A2'), (8, 'B'), (12, 'C')):
        s.section(b, n_)
    full = []
    for i, x in enumerate((A, A2, B, C)):
        full += s.harmony(x, i * 4)

    sop = s.track('sopilka', 'sopilka', level=0, pan=-.10, rev=.26, dly=.10, role='lead', vib=13, a=.022, breath=.09, glide=.024, chiff=.16)
    v1 = s.track('voice', 'bilyi', level=0, pan=-.12, rev=.26, space='far', role='lead', early=.045)
    v2 = s.track('voice2', 'bilyi', level=-3, pan=.28, rev=.26, space='far', voices=3, early=.040)
    ban = s.track('bandura', 'bandura', level=-2.5, pan=.16, rev=.16, ring=False, rel=.55, bright=9500, fx=[widen(13, .5)])
    pad_ = s.track('choir', 'choir', level=-12, rev=.35, space='far', vowel='a', a=.35, r=.6)
    bass = s.track('bass', 'upright_bass', level=-2, rev=.05, space='room', role='bass', t60=2.2, fx=[drive(1.7, .5)])
    s.bed('crickets', crickets, level=-27)
    d = s.drums(level=-3, rev=.10, space='room', human=(5, .08))
    d.voice('k', 'kick', gain=0, f0=52, decay=.13, click=.16, sat=1.8).voice('s', 'brush_hit', gain=1, pan=.06).voice('i', 'shaker', gain=3, pan=.32, length=.08).voice('u', 'brush_swirl', gain=0, length=.55)
    d.voice('w', 'beak', gain=-2.5, pan=-.36, f=1180).voice('y', 'beak', gain=-2.5, pan=-.26, f=960).voice('n', 'snap', gain=-1, pan=-.12)
    st = s.drums('stork', level=-4, rev=.2, role='fx', human=(0, .03))
    fx_ = s.drums('fx', level=-16, rev=.4, role='fx')

    sop.seq(0, HOOK, .85)
    sop.seq(4, HOOK2, .88)
    # voices answer in the hole at the end of each line
    v1.seq(4, 'r/2.5 B4/.5 ~D5/.9! r/.1 | r/2.5 C#5/.5 ~E5/.9! r/.1 | r/2.5 B4/.5 ~D5/.9! r/.1 | r/2 D5/1! ~F#5/.6 r/.4', .7, guk=7)
    v2.seq(4, 'r/2.5 G4/.5 ~B4/.9! r/.1 | r/2.5 A4/.5 ~C#5/.9! r/.1 | r/2.5 G4/.5 ~B4/.9! r/.1 | r/2 A4/1! ~D5/.6 r/.4', .7)
    three = SONG.rsplit('|', 1)
    v1.seq(8, three[0], .85)
    v1.seq(11, three[1], .92, guk=12)
    v2.seq(8, SONG2, .8)
    sop.seq(8, 'r/3 B5/.25 ~D6/.25 ~B5/.5% | r/2.5 A5/.25 ~D6/.25 ~F#6/.5 ~D6/.5 | r/3 G5/.25 ~B5/.25 ~E6/.5% | r/3.25 E5/.25 ~A5/.25 ~C#6/.25', .6)
    sop.seq(12, HIGH, .92)
    v1.seq(12, 'G4/2.5! ~A4/.5 ~B4/.9 r/.1 | A4/2.5! ~B4/.5 ~D5/.9 r/.1 | E5/2.5! ~D5/.5 ~C5/.9 r/.1 | D5/1.25! r/2.75', .7)
    v2.seq(12, 'E4/2.5! ~F#4/.5 ~G4/.9 r/.1 | F#4/2.5! ~G4/.5 ~B4/.9 r/.1 | C5/2.5! ~B4/.5 ~A4/.9 r/.1 | A4/1.25! r/2.75', .65)

    # bandura: thumb on the beat, fingers roll 3 + 3 + 2 above it
    prev = None
    for bar_, beat, c, dur in full:
        prev = chord(c, 'D4', prev, 4 if len(parse_chord(c)[1]) > 3 else 3)
        v = sorted(prev)[-3:]
        up = v + [v[0] + 12, v[1] + 12]
        r = bassnote(c, 'G2')
        if bar_ == 15:
            ban.strum(15, 0, ['D3', 'A3', 'D4', 'F#4', 'A4', 'D5'], 1.4, .85, spread=.022, rel=1.0)
            continue
        pt = [(0, r, .82), (.25, up[1], .38), (.5, up[2], .52), (.75, up[3], .74), (1, up[2], .46), (1.25, up[1], .36), (1.5, up[4], .78), (1.75, up[2], .42),
              (2, r + 12, .74), (2.25, up[1], .38), (2.5, up[2], .50), (2.75, up[3], .72), (3, up[2], .46), (3.25, up[4], .60), (3.5, up[3], .56), (3.75, up[1], .40)]
        if dur == 2:
            pt = [(q, p, ve) for q, p, ve in pt if q < 2]
        for q, p, ve in pt:
            if 8 <= bar_ < 12 and q % .5 == .25 and q % 1 == .25:
                continue
            ban.note(bar_, beat + q, p, min(.9 if q % 1 == 0 else .7, dur - q + .02), ve)
        b = bassnote(c, 'E2')
        if dur == 4:
            bass.note(bar_, 0, b, 1.2, .9).note(bar_, 1.5, b, .4, .6).note(bar_, 2.5, b + 7 if b + 7 < 45 and '/' not in c else b, .9, .75)
        else:
            bass.note(bar_, beat, b, 1.1, .9).note(bar_, beat + 1.5, b, .4, .65)
        if bar_ >= 8:
            pad_.note(bar_, beat, chord(c, 'B3', None, 3), dur * .97, .7)
    bass.note(15, 0, 'D2', 1.3, .95).note(15, 3.0, 'A2', .4, .7).note(15, 3.5, 'D3', .4, .75)

    # brushes, a soft drum, and somebody's beak
    d.pat(0, 3, k='x.....x...x.....', s='....x.......x...', i='o.g.x.g.o.g.x.go', w='..x.....x.xx....', y='......x.......x.')
    d.pat(3, 1, k='x.....x.x.x.....', s='....x.......x...', i='o.g.x.g.o.g.x.go', w='..x.....x.......')
    d.pat(4, 3, k='x..o..x...x..o..', s='....x..g....x..g', i='xgogxgogxgogxgog', w='..x...x.x.xx....', y='...x..........x.', n='....o.......o...')
    d.pat(7, 1, k='x..o..x.x.x.....', s='....x..g....x.oo', i='xgogxgogxgogxgog', w='..x...x.........')
    d.pat(8, 3, k='x.......x.x.....', s='....x.......x...', i='o.g.o.g.o.g.o.g.', u='x.......x.......', n='....x.......x...')
    d.pat(11, 1, k='x.......x.......', s='....x.....g.ooxx', i='o.g.o.g.o.g.o.g.', u='x.......x.......')
    d.pat(12, 3, k='x..o..x...x..ox.', s='....X..g....X..g', i='xoxoxoxoxoxoxoxo', w='..x...x.x.xx....', y='...x..........x.', n='....x.......x...')
    d.pat(15, 1, k='X.............x.', s='X...........g.xx', i='x...........xoxo')
    # the stork: a rattle at the end of each verse, his solo at the end of the round, two chicks copy him
    st.hit(3, 3.25, 'clatter', .7, length=.36, r0=22, r1=15, pan=-.3)
    st.hit(7, 3.25, 'clatter', .75, length=.36, r0=24, r1=15, pan=-.3, f=1240)
    st.hit(15, 1.25, 'clatter', 1.0, length=.78, r0=13, r1=27, pan=-.25, curve=1.0, swell=.4)
    st.hit(15, 2.75, 'clatter', .6, length=.17, r0=22, r1=20, pan=.35, f=2050, gain=-2).hit(15, 3.17, 'clatter', .6, length=.15, r0=24, r1=22, pan=.5, f=2350, gain=-2)
    fx_.hit(8, 0, 'reverse_cymbal', .6, end=True, length=1.0).hit(8, 0, 'sparkle', .4, pitches=('D6', 'G6', 'A6', 'B6', 'D7'), gap=.08).hit(12, 0, 'sparkle', .5, pitches=('E6', 'G6', 'B6', 'D7', 'E7'), gap=.08)
    d.hit(8, 0, 'splash', .4, pan=.3, gain=-3).hit(12, 0, 'splash', .5, pan=-.3, gain=-3)
    return s


def sting():
    """A hand across the bandura, one call, and the beak says yes."""
    s = Song('khata', bpm=100, beats=4, seconds=1.5, key=KEY, lufs=-12.5)
    s.space(main='plate')
    b = s.track('bandura', 'bandura', level=0, rev=.22)
    for i, p in enumerate(('E3', 'B3', 'E4', 'G4', 'B4', 'C#5', 'D5', 'E5')):
        b.note(0, i * .085, p, 2, .58 + .05 * i)
    b.strum(0, .75, ['E3', 'B3', 'E4', 'G4', 'B4', 'E5'], 2, .95, spread=.010)
    v = s.track('voice', 'bilyi', level=-1, pan=-.1, rev=.25, a=.025)
    v.seq(0, 'r/.25 B4/.25 ~D5/.25 ~E5/1.0!', 1.0, guk=12)
    v2 = s.track('voice2', 'bilyi', level=-4, pan=.25, rev=.25, a=.025)
    v2.seq(0, 'r/.25 G4/.25 ~A4/.25 ~B4/1.0!', .9)
    u = s.track('bass', 'upright_bass', level=-4, rev=0, fx=[drive(1.7, .5)])
    u.note(0, .75, 'E2', 1.4, 1)
    d = s.drums(level=-3, rev=.2)
    d.hit(0, .75, 'k', .8).hit(0, .75, 'splash', .5).hit(0, 1.75, 'clatter', 1.0, length=.28, r0=24, r1=15, gain=3)
    return s


def react():
    """The beak: very fast, then slower, then one more to be sure."""
    s = Song('khata', bpm=100, beats=4, seconds=.9, key=KEY, lufs=-14)
    s.space(main='room')
    d = s.drums(level=0, rev=.14, human=(0, 0))
    d.hit(0, 0, 'clatter', 1.0, length=.76, r0=29, r1=6.5, curve=1.1, swell=.6)
    return s
