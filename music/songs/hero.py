"""Big Finale: a hero who has not finished the speech yet, and the band will not wait.
A  guitar hook over driving chords, the crowd shouts back   B  half-time, violin gives the speech, piano argues
C  the climb, then one beat of nothing   D  the hook again on new chords, twin guitars, strings race past
"""
from kit import *

KEY = 'E minor'
A = 'Em | C | D | G D/F# | Em | C | Am7 | B7'
B = 'Em | Em/D | Cmaj7 | G/B | Am7 | Em/G | F#m7b5 | B7'
C = 'Am7 | Bm7 | Cmaj7 D | B7'
D = 'Cmaj7 | D | Bm7 | Em | Cmaj7 | D | Am7 | B7'

HOOK = '''E5/1.5! B5/1! ~A5/.5 G5/.5 A5/.5 | G5/1.5! E5/1 r/.5 D5/.5 E5/.5 | F#5/1.5! A5/1! ~G5/.5 F#5/.5 G5/.5 | D5/1! B4/.5* D5/1.5! r/1 |
          E5/1.5! B5/1! ~A5/.5 G5/.5 A5/.5 | C6/1.5! G5/1 r/.5 A5/.5 B5/.5 | C6/1! B5/.5* A5/1! G5/.5 F#5/.5 E5/.5 | F#5/1.5! D#5/1 r/1.5'''
SPEECH = '''B4/2! ~E5/1.5 ~F#5/.5 | G5/1.5! ~F#5/.5 D5/2 | E5/1.5! ~G5/1 ~F#5/.5 E5/.5 ~D5/.5 | B4/2.5_ r/.5 D5/.5 ~E5/.5 |
            C5/2! ~E5/1.5 ~G5/.5 | B5/1.5! ~A5/.5 G5/2 | A5/1.5! ~G5/.5 F#5/1 ~E5/1 | F#5/2! ~D#5/1.5 r/.5'''
CLIMB = 'C5/.5 E5/.5 A5/1.5! ~G5/.5 E5/1 | D5/.5 F#5/.5 B5/1.5! ~A5/.5 F#5/1 | E5/.5 G5/.5 C6/1! F#5/.5 A5/.5 D6/1! | D#6/1!^ r/1.5 F#5/.5! A5/.5! B5/.5!'
FINAL = '''E5/1.5! B5/1! ~A5/.5 G5/.5 A5/.5 | A5/1.5! F#5/1 r/.5 G5/.5 A5/.5 | B5/1.5! D6/1! ~B5/.5 A5/.5 B5/.5 | G5/1! A5/.5* B5/1.5! r/1 |
           E5/1.5! B5/1! ~A5/.5 G5/.5 B5/.5 | D6/1.5! A5/1 r/.5 B5/.5 D6/.5 | E6/1.5! D6/1! ~C6/.5 B5/.5 A5/.5 | B5/.5! C6/.5 B5/.5 D#6/1.5! r/1'''
TWIN = '''C5/1.5! G5/1! ~E5/.5 E5/.5 E5/.5 | F#5/1.5! D5/1 r/.5 E5/.5 F#5/.5 | F#5/1.5! B5/1! ~F#5/.5 F#5/.5 G5/.5 | E5/1! F#5/.5* G5/1.5! r/1 |
          C5/1.5! G5/1! ~E5/.5 E5/.5 G5/.5 | A5/1.5! F#5/1 r/.5 G5/.5 A5/.5 | C6/1.5! B5/1! ~A5/.5 G5/.5 E5/.5 | F#5/.5! A5/.5 F#5/.5 A5/1.5! r/1'''


@phrase_inst
def gtr_lead(ph, rng, scoop=.45, vib=30, glide=.03, cut=5200):
    """Sustained lead guitar before the amp: pick attack, bend into the note, wide late vibrato. Use fx=[amp(...)]."""
    f, A, l = curves(ph, rng, glide=glide, a=.004, r=.05, dip=.10, dipw=.01, vib=vib, vib_rate=6.1, vib_delay=.17, vib_in=.2,
                     scoop=scoop, scoop_t=.022, drift_c=2, sag=.25, accent=.35)
    n = len(f)
    x = osc('saw', f, cut=np.minimum(cut * (.4 + .7 * A), 9000), res=.75, poles=2, phase=rng.uniform())
    x = x + .35 * osc('square', f * 1.0015, cut=2600, poles=2, phase=rng.uniform())
    for t0, d, m, v in ph:
        i, k = ns(max(t0, 0)), ns(.018)
        k = min(k, n - i)
        if k > 0:
            x[i:i + k] += noise(k, rng, 1500, 6000) * np.exp(-tt(k) / .004) * .8 * v
    return x * A


@inst
def gang(f, dur, vel, rng, people=7, fall=.22):
    """Friends shouting 'oi!': o opens to i, everybody a little late and a little wrong."""
    n = ns(.36)
    t = tt(n)
    out = np.zeros((n, 2))
    for v in range(people):
        r = 2 ** (rng.normal(0, .5) / 12) * (1 + .13 * np.sin(np.clip(t / .11, 0, 1) * np.pi / 2) - fall * np.clip((t - .13) / .2, 0, 1) ** 1.3)
        y = osc('glottal', f * r * (1 + .008 * drift(n, rng, 32)), cut=8500, poles=2) * np.clip((t - .006) / .018, 0, 1)
        y += noise(n, rng, 800, 5000) * (.35 * np.exp(-t / .015) + .08)
        e = np.exp(-np.maximum(t - .14, 0) / .055)
        x = np.zeros(n)
        k = ns(abs(rng.normal(0, .009)))
        x[k:] = (y * e)[:n - k]
        out += pan2(x, rng.uniform(-.8, .8))
    a = body(out, ((520, 14, 4), (900, 11, 5), (2450, 8, 7), (3300, 7, 6)), hpf=170, lpf=6500)
    b = body(out, ((330, 11, 5), (2200, 14, 7), (2950, 11, 8)), hpf=170, lpf=6500)
    w = np.clip((t - .08) / .10, 0, 1)[:, None]
    return (a * (1 - w) + b * w) * vel * gate(n, .32, .03)[:, None]


@sound
def ink(vel, rng, length=.32, f=2300):
    """One stroke of a big brush: bristles on paper, fast start, dry end, left to right."""
    n = ns(length)
    u = tt(n) / length
    e = np.clip(u / .10, 0, 1) ** 1.3 * (1 - u) ** .9
    br = 1 + .55 * drift(n, rng, 260) + .35 * drift(n, rng, 70)
    x = (noise(n, rng, f * .35, f * 1.1) * (1 - u) + noise(n, rng, f, f * 2.6) * (.35 + u)) * e * br * vel
    p = 1.7 * u - .85
    return np.stack([x * np.sqrt((1 - p) / 2), x * np.sqrt((1 + p) / 2)], 1) * 1.4


@sound
def powerup(vel, rng, length=.8, f0=165, oct_=2.0):
    """Aura charging: a stacked tone climbs while its flutter gets faster."""
    n = ns(length)
    u = tt(n) / length
    f = f0 * 2 ** (oct_ * u ** 1.25)
    fl = np.cumsum(9 + 26 * u ** 1.5) / SR
    am = 1 - .5 * (.5 + .5 * np.cos(TWO_PI * fl)) * (1 - .4 * u)
    out = np.zeros((n, 2))
    for r, g, p in ((1, .8, -.4), (1.5, .55, .4), (2.005, .6, -.7), (3.0, .35, .7)):
        out += pan2(osc('saw', f * r, cut=np.minimum(500 * 2 ** (4.2 * u), 9000), res=1.1, phase=rng.uniform()) * g, p)
    out += np.stack([noise(n, rng, 1500, 8000), noise(n, rng, 1500, 8000)], 1) * (.05 + .35 * u ** 2)[:, None]
    return out * (am * (.55 + .45 * u ** 1.1) * np.clip(tt(n) / .006, 0, 1) * vel)[:, None] * gate(n, length - .012, .01)[:, None]


def power(c, near='A2'):
    b = bassnote(c, near)
    r = parse_chord(c)
    if r[2] != r[0]:                        # slash chord: root on top of the given bass
        return [b, b + ((r[0] - b) % 12 or 12), b + ((r[0] - b) % 12 or 12) + 7]
    return [b, b + 7, b + 12] if 'm7b5' not in c else [b, b + 6, b + 12]


def loop():
    s = Song('hero', bpm=174, beats=4, bars=28, key=KEY, title='Big Finale')
    s.space(main='plate', room='studio')
    s.delay(time=1.0, fb=.28, lpf=3600)
    s.master(thr=-17, ratio=2.0, drive=1.25, eq=((330, -2.0, .9), (3200, 1.5, .8), (9000, 1.5, .7)))
    for b, n_ in ((0, 'A'), (8, 'B'), (16, 'C'), (20, 'D')):
        s.section(b, n_)
    ha, hb, hc, hd = s.harmony(A, 0), s.harmony(B, 8), s.harmony(C, 16), s.harmony(D, 20)
    full = ha + hb + hc + hd

    lead = s.track('lead', 'gtr_lead', level=1, rev=.16, dly=.16, role='lead', human=(4, .04), fx=[amp(9, mids=4), eq((900, 2, .9), hpf=300)])
    twin = s.track('twin', 'gtr_lead', level=-5, pan=.45, rev=.16, dly=.1, human=(6, .05), fx=[amp(8, mids=3), eq(hpf=320)])
    vln = s.track('violin', 'violin', level=0, pan=.1, rev=.28, dly=.10, role='lead', a=.045)
    sec = s.track('strings', 'strings', level=-6, pan=-.1, rev=.25, a=.03, r=.10, voices=7, cut=5200, dip=.3, fx=[eq((2600, 2, .8), hpf=260)])
    gtr = s.track('guitar', 'dist_guitar', level=-4.5, rev=.06, space='room', double=True, human=(6, .05), fx=[amp(13), eq((650, -2, 1), (1700, -2.5, .9), hpf=95)])
    pno = s.track('piano', 'piano', level=-6, pan=-.25, rev=.18, fx=[eq((2600, 3, .8), hpf=170)])
    oi = s.track('gang', 'gang', level=-3, rev=.20)
    bass = s.track('bass', 'electric_bass', level=-1.5, rev=0, role='bass', tone=1.7, fx=[comp(-14, 3, .006, .08), drive(2.2, .55)], duck=.15)
    d = s.drums(level=0, rev=.10, space='room')
    d.voice('k', 'kick', gain=0, f0=58, decay=.09, click=.6).voice('s', 'snare', gain=0, f=200, crack=1.2).voice('h', gain=2, pan=.25).voice('o', gain=2, pan=.25, decay=.12)
    d.voice('c', gain=-1, pan=.4, t60=1.6).voice('z', 'crash', gain=-1, pan=-.4, t60=1.6)
    d.voice('q', 'tom', pan=-.4, f=185).voice('w', 'tom', pan=0, f=140).voice('e', 'tom', pan=.4, f=98)
    fx_ = s.drums('fx', level=-12, rev=.25, role='fx')

    # tunes
    lead.seq(0, HOOK, .82)
    vln.seq(8, SPEECH, .85)
    lead.seq(8, 'r/4 | r/4 | r/4 | r/1 B4/.25! ~D5/.25 ~E5/.25 ~G5/.25 A5/.5! ~B5/1^ r/.5 | r/4 | r/4 | r/4 | r/4', .75)
    lead.seq(16, CLIMB, .85, dyn=(.85, 1.1))
    lead.seq(20, FINAL, .95)
    twin.seq(20, TWIN, .85)

    # strings: hold hands with the hook in A, race in D
    sec.seq(4, 'G5/3_ ~F#5/1 | E5/3_ ~G5/1 | A5/3_ ~G5/1 | F#5/1! r/3', .65)
    sec.seq(8, 'r/4 | r/4 | r/4 | r/4 | A4/3_ ~G4/1 | B4/3_ ~D5/1 | C5/3_ ~A4/1 | B4/2_ ~A4/2', .5)
    sec.seq(16, 'E5/.5* E5/.5* E5/.5! E5/.5* E5/.5* E5/.5! E5/.5* E5/.5* | F#5/.5* F#5/.5* F#5/.5! F#5/.5* F#5/.5* F#5/.5! F#5/.5* F#5/.5* |'
                'G5/.5* G5/.5* G5/.5! G5/.5* A5/.5* A5/.5! A5/.5* A5/.5* | B5/1! r/3', .7, dyn=(.75, 1.1))
    sec.seq(20, '''r/4 | r/2 D5/.25 ~E5 ~F#5 ~G5 ~A5 ~B5 ~C6 ~D6 | r/4 | r/2 E6/.25! ~D6 ~B5 ~A5 ~G5 ~F#5 ~E5 ~D5 |
                   r/4 | r/2 D5/.25 ~E5 ~F#5 ~G5 ~A5 ~B5 ~C6 ~D6 | E5/.5! r/.5 E5/.5 r/.5 E5/.5! r/.5 E5/.5 r/.5 | r/1.5 F#5/.25! ~A5 ~B5 ~C6 ~D#6 ~F#6 r/1''', .8)

    # rhythm guitars: pushes on 1, 2-and, 4 with chugs between
    for bar_, beat, c, dur in ha + hd:
        p = power(c)
        hits = ((0, 1.35, 1.0), (1.5, 1.3, .9), (3, .85, .95)) if dur == 4 else ((0, 1.3, 1.0), (1.5, .45, .85))
        if bar_ in (3, 23):
            hits = ((0, 1.35, 1), (1.5, 1.2, .95)) if dur == 4 else ((0, 1.3, 1), (1.5, .4, .85)) if beat == 0 else ((0, .8, 1),)
        if bar_ == 7:
            hits = ((0, 1.35, 1), (1.5, .9, .95), (3, .3, .9), (3.5, .3, 1))
        if bar_ == 27:
            hits = ((0, 1.35, 1), (1.5, 1.4, .95))
        for q, dd, v in hits:
            gtr.note(bar_, beat + q, p, dd, v)
        if bar_ >= 20:
            continue
        for q in (1, 2.5) if dur == 4 and bar_ not in (3, 7) else ():
            gtr.note(bar_, beat + q, p[0], .16, .7, bright=2600)
    for bar_, beat, c, dur in hb:           # B: palm mutes, low and quiet, open chord every fourth bar
        p = power(c)
        if bar_ in (11, 15):
            gtr.note(bar_, 0, p, 1.8, .8)
            continue
        for q in (0, .5, 1.5, 2, 3, 3.5):
            gtr.note(bar_, q, p[0] if q else p[:2], .17, .85 if q in (0, 1.5, 3) else .62, bright=2300)
    for bar_, beat, c, dur in hc[:-1]:
        p = power(c)
        for q in np.arange(0, dur, .5):
            gtr.note(bar_, beat + q, p if q in (0, 1.5, 3) else p[0], .42 if q in (0, 1.5, 3) else .17, .95 if q in (0, 1.5, 3) else .7)
    gtr.note(19, 0, power('B7'), .9, 1.0)
    gtr.auto([(0, 0), (7.9, 0), (8, -3), (15.9, -2), (16, -1), (20, 0), (28, 0)])

    # piano: broken octaves that answer the violin, offbeat hammering in the climb
    prev = None
    for bar_, beat, c, dur in hb:
        prev = chord(c, 'E4', prev, 3)
        v = prev
        cell = [v[0], v[2], v[1] + 12, v[2], v[0] + 12, v[2], v[1] + 12, v[2]]
        if bar_ % 2 == 1 and bar_ != 15:    # second bar of each pair: up and away
            cell = [v[0], v[1], v[2], v[0] + 12, v[1] + 12, v[2] + 12, v[1] + 12, v[0] + 12]
        for i, p in enumerate(cell):
            pno.note(bar_, i * .5, p, .5, .72 if i in (0, 3, 6) else .5)
    pno.seq(20, 'r/4 | r/4 | r/4 | r/3 B5+B6/.5! E6+E7/.5!* | r/4 | r/4 | r/4 | r/4', .8)
    pno.seq(0, 'r/4 | r/4 | r/4 | r/3 D6+D7/.5! F#6/.5!* | r/4 | r/4 | r/4 | r/4', .7)

    # bass
    for i, (bar_, beat, c, dur) in enumerate(full):
        b = bassnote(c, 'A1')
        nx = bassnote(full[(i + 1) % len(full)][2], 'A1')
        if bar_ == 19:
            bass.note(19, 0, b, .9, 1.0)
            for q, p in ((2.5, b + 7), (3, b + 10), (3.5, b + 12)):
                bass.note(19, q, p, .42, .9)
            continue
        if 8 <= bar_ < 16:                  # half-time: long, then a step towards the next chord
            bass.note(bar_, 0, b, 1.4, .9).note(bar_, 1.5, b, .42, .65).note(bar_, 2, b + (12 if b < 36 else 0), .9, .75)
            bass.note(bar_, 3, b + 7 if b + 7 < 50 else b - 5, .42, .65).note(bar_, 3.5, nx + (2 if nx < b else -1) if nx != b else b, .42, .7)
            continue
        # A drives on roots, its second half and D dance: octave, fifth, then a run into the next chord
        line = [0, 0, 0, 0, 0, 0, 0, 0] if bar_ < 4 else [0, 0, 12, 0, 0, 12, 7, 10] if bar_ < 20 else [0, 12, 0, 0, 12, 0, 7, 12]
        for i_, q in enumerate(np.arange(0, dur, .5)):
            p, left = b + line[i_], dur - q
            if left <= 1 and nx != b and bar_ in (3, 23, 26):   # two steps that lean into the next root
                way = 1 if nx > b else -1
                p = step(nx, -way * round(left * 2), KEY)
            elif left <= .5 and nx != b:
                p = step(nx, -1 if nx > b else 1, KEY)
            bass.note(bar_, beat + q, p, .40 if q not in (1, 2.5) else .26, 1.0 if q in (0, 1.5, 3) else .74)
    # crowd
    for b, q, v in ((3, 3, .95), (3, 3.5, .8), (7, 3, .95), (7, 3.5, 1.0), (19, 1, 1.0), (23, 3, 1.0), (23, 3.5, .85), (27, 3, 1.0)):
        oi.note(b, q, ['B3', 'E4', 'B4'] if b not in (7, 19, 27) else ['B3', 'F#4', 'B4'], .4, v)
    oi.seq(16, 'r/3.5 E4+A4/.4! r/.1 | r/3.5 F#4+B4/.4! r/.1', .6)

    # drums
    d.pat(0, 3, k='x.....x.x.x.....', s='....X.......X...', h='x.o.x.o.x.o.x.o.')
    d.pat(3, 1, k='x.....x.x...x.x.', s='....X.....g.X.X.', h='x.o.x.o.x.o.....')
    d.pat(4, 3, k='x.....x.x.x...x.', s='....X..g....X..g', h='x.o.x.o.x.o.x.o.', o='..............x.')
    d.pat(7, 1, k='x.....x.x.......', s='....X...XXx.X.X.', q='...........x....', h='x.o.x.o.........')
    for b in range(8, 15):
        d.pat(b, 1, k='x.....x.........' if b % 2 == 0 else 'x.........x...x.', s='........X.......' if b % 2 == 0 else '........X......g', h='x.o.x.o.x.o.x.o.' if b >= 12 else 'x...x...x...x...')
    d.pat(15, 1, k='x...............', s='........x.x.xxXX', q='....x.x.........', w='............x...')
    d.pat(16, 2, k='x...x...x...x...', s='..x...x...x...x.', h='....')
    d.pat(18, 1, k='x...x...x...x...', s='x.x.x.x.x.x.xxxx', q='................')
    d.hit(19, 0, 'k', 1).hit(19, 0, 's', 1).hit(19, 0, 'c', .8).hit(19, 1, 'k', .9).hit(19, 1, 's', .9)
    d.pat(19, 1, s='..........x.x.X.', w='..........x.....', q='............x...', e='..............x.')
    d.pat(20, 3, k='x...x...x...x...', s='....X.......X...', o='..x...x...x...x.', h='x...x...x...x...')
    d.pat(23, 1, k='x...x...x...x.x.', s='....X.......X.X.', o='..x...x...x.....')
    d.pat(24, 3, k='x...x.x.x...x.x.', s='....X..g....X..g', o='..x...x...x...x.', h='x...x...x...x...')
    d.pat(27, 1, k='x.....x.....x...', s='....X...........', q='......Xx........', w='........Xx......', e='..........Xx....', z='............x...')
    for b, k_, v in ((0, 'c', .9), (4, 'z', .7), (8, 'c', .6), (16, 'z', .6), (20, 'c', 1), (24, 'z', .8), (22, 'z', .5)):
        d.hit(b, 0, k_, v)
    fx_.hit(8, 0, 'ink', .8, length=.4).hit(20, 0, 'reverse_cymbal', .9, end=True, length=.9).hit(20, 0, 'riser', .8, end=True, length=1.3).hit(0, 0, 'ink', .7)
    fx_.hit(12, 0, 'ink', .6, f=1700, length=.35).hit(0, 0, 'reverse_cymbal', .6, end=True, length=.5)
    return s


def sting():
    """Snare flam, chord, a guitar scream and the crowd."""
    s = Song('hero', bpm=174, beats=4, seconds=1.7, key=KEY, lufs=-12.5)
    s.space(main='plate', room='studio')
    g = s.track('guitar', 'dist_guitar', level=-2, rev=.08, space='room', double=True, fx=[amp(13), eq((650, -2, 1), hpf=95)])
    g.note(0, 1, ['E2', 'B2', 'E3'], .4, 1).note(0, 2, ['E2', 'B2', 'E3', 'B3'], 3, 1)
    l = s.track('lead', 'gtr_lead', level=0, rev=.2, fx=[amp(9, mids=4), eq(hpf=300)])
    l.seq(0, 'B4/.25! ~D5/.25 ~E5/.25 ~G5/.25 ~A5/1 ~B5/2.2!', .95, vib=45)
    b = s.track('bass', 'electric_bass', level=-3, rev=0, fx=[drive(2.2, .5)])
    b.note(0, 1, 'E2', .5, 1).note(0, 2, 'E1', 2.6, 1).note(0, 2, 'E2', 2.6, .8)
    o = s.track('gang', 'gang', level=-1, rev=.2)
    o.note(0, 2, ['B3', 'E4', 'B4'], .4, 1.0)
    d = s.drums(level=-2, rev=.15, space='room')
    d.hit(0, 0, 's', .7).hit(0, .5, 's', .8).hit(0, 1, 'k', 1).hit(0, 1, 's', 1).hit(0, 2, 'k', 1).hit(0, 2, 'c', 1).hit(0, 2, 's', .9)
    return s


def react():
    """Power-up, two brush strokes, landing."""
    s = Song('hero', bpm=174, beats=4, seconds=1.45, key=KEY, lufs=-14)
    s.space(main='studio')
    d = s.drums(level=0, rev=.18)
    d.hit(0, 0, 'ink', .8, gain=1, length=.18, f=3000).hit(0, 0, 'powerup', .95, length=.72).hit(0, 1.35, 'ink', .9, gain=3, length=.24, f=2000).hit(0, 2.1, 'ink', 1, gain=4, length=.34, f=2600)
    d.hit(0, 2.1, 'k', .9).hit(0, 2.1, 's', .5)
    g = s.track('guitar', 'dist_guitar', level=-4, rev=.15, fx=[amp(12), eq(hpf=110)])
    g.note(0, 2.1, ['E3', 'B3', 'E4'], 1.2, .95)
    return s
