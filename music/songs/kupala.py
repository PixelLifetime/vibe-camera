"""Fern Flower: the night fire by the river as slow techno. Women's open voices in two parts, floor drum, frame drums, a bass that jumps, jaw harp, sparks.
C sharp minor whose second step sometimes sinks (D natural). Every eight bars everybody freezes: a music box, in major, peeps out. Boom, gone. All tunes are ours.
A  the chant   A2  the bass starts to jump, first peep   B  fast spell, answered by "hu!" and jaw harp   C  everyone round the fire, second peep
"""
from kit import *
from kit import _membrane

KEY = 'C# minor'
A = 'C#m | C#m | C#m | D C#m'
A2 = 'C#m | F#m Bm | D C#m | C#m'
B = 'C#m | C#m | Bm F#m | D'
C = 'C#m | F#m Bm | D C#m | C#m'

HOOK = '''C#5/.75! C#5/.25 ~D5/.5 C#5/.5* G#4/.5! B4/.5 C#5/1! | C#5/.5 E5/.75! ~D5/.25 B4/.5 C#5/.5 ~G#4/.9 r/.6 |
          C#5/.75! C#5/.25 ~D5/.5 C#5/.5* G#4/.5! F#4/.5 G#4/1! | A4/.5 B4/.75! ~A4/.25 F#4/.25 ~G#4/.25 F#4/.25 ~E4/.25 ~C#4/.9 r/.6'''
LOW = '''G#4/.75! G#4/.25 ~A4/.5 G#4/.5* E4/.5! F#4/.5 G#4/1! | G#4/.5 C#5/.75! ~B4/.25 F#4/.5 G#4/.5 ~G#4/.9 r/.6 |
         G#4/.75! G#4/.25 ~A4/.5 G#4/.5* E4/.5! C#4/.5 E4/1! | F#4/.5 F#4/.75! ~F#4/.25 D4/.25 ~E4/.25 C#4/.25 ~C#4/.25 ~C#4/.9 r/.6'''
HOOK2 = '''C#5/.75! C#5/.25 ~D5/.5 C#5/.5* G#4/.5! B4/.5 C#5/1! | C#5/.5 F#5/.75! ~E5/.25 C#5/.5 D5/.5 ~B4/.9 r/.6 |
           A4/.75! A4/.25 ~B4/.5 D5/.5* E5/.5! B4/.5 C#5/.5!* r/.5'''
LOW2 = '''G#4/.75! G#4/.25 ~A4/.5 G#4/.5* E4/.5! F#4/.5 G#4/1! | A4/.5 C#5/.75! ~C#5/.25 A4/.5 F#4/.5 ~F#4/.9 r/.6 |
          F#4/.75! F#4/.25 ~F#4/.5 A4/.5* G#4/.5! E4/.5 G#4/.5!* r/.5'''
SPELL = '''E5/.25! E5/.25 D5/.25 C#5/.25 D5/.5!* C#5/.5!* r/2 | E5/.25! E5/.25 D5/.25 C#5/.25 B4/.5!* G#4/.5!* r/2 |
           D5/.25! D5/.25 C#5/.25 B4/.25 C#5/.5!* B4/.5* C#5/.25! C#5/.25 B4/.25 A4/.25 B4/.5!* A4/.5* | A4/.5 B4/.5 C#5/.5 D5/.5 ~F#5/1.35! ~E5/.3 ~D5/.35'''
SPELL2 = '''G#4/.25! G#4/.25 F#4/.25 E4/.25 F#4/.5!* E4/.5!* r/2 | G#4/.25! G#4/.25 F#4/.25 E4/.25 E4/.5!* C#4/.5!* r/2 |
            F#4/.25! F#4/.25 F#4/.25 F#4/.25 F#4/.5!* F#4/.5* A4/.25! A4/.25 F#4/.25 F#4/.25 F#4/.5!* C#4/.5* | F#4/.5 F#4/.5 A4/.5 A4/.5 ~A4/1.35! ~B4/.3 ~A4/.35'''


@phrase_inst
def bilyi(ph, rng, voices=5, a=.030, r=.07, vib=4, glide=.05, guk=0.0, width=.75, scoop=.8, edge=1.0):
    """Open throat, chest voice, no vibrato to speak of, everyone a little apart. guk: the flick upward that ends a line, in semitones."""
    out, det = 0, rng.permutation(np.linspace(-1, 1, voices)) * 8
    for v in range(voices):
        p = [(t0, d, m + det[v] / 100, vv) for t0, d, m, vv in ph]
        f, A_, l = curves(p, rng, glide=glide * rng.uniform(.7, 1.3), a=a * rng.uniform(.8, 1.4), r=r, dip=.20, vib=vib, vib_rate=rng.uniform(4.6, 5.6), vib_delay=.3, scoop=scoop, scoop_t=.030, drift_c=6, accent=.12)
        t = tt(len(f))
        if guk:
            end = ph[-1][0] + ph[-1][1]
            f = f * 2 ** (guk / 12 * np.clip((t - end + .11) / .05, 0, 1) ** 1.5)
        y = osc('saw', f, cut=np.minimum(4400 + 5600 * A_, 10000), res=.75, poles=2, phase=rng.uniform()) * A_
        y = y + noise(len(f), rng, 1500, 7000) * A_ * .04
        k = ns(abs(rng.normal(0, .007)))
        if k:
            y = np.concatenate([np.zeros(k), y[:-k]])
        out = out + pan2(y, width * (2 * v / max(1, voices - 1) - 1))
    return body(out / voices ** .5, ((880, 14, 4), (1320, 12, 5), (3000, 14 * edge, 4.5), (3900, 8, 6), (440, 3, 2)), hpf=190, lpf=7200)


@inst
def hu(f, dur, vel, rng, up=12, length=.24):
    """The call at the end of a line: a push of breath, 'hu!', and the voice jumps over itself."""
    n = ns(length + .06)
    t = tt(n)
    out = np.zeros((n, 2))
    for v in range(5):
        r = 2 ** ((rng.normal(0, .25) - 1.5 * np.exp(-t / .03) + up * np.clip((t - length * .42) / (length * .5), 0, 1) ** 1.6) / 12)
        y = osc('saw', f * r, cut=6500, poles=2) * np.clip((t - .022) / .02, 0, 1) + noise(n, rng, 700, 4500) * (.9 * np.exp(-(t / .026) ** 2) + .05)
        k = ns(abs(rng.normal(0, .009)))
        x = np.zeros(n)
        x[k:] = y[:n - k]
        out += pan2(x, rng.uniform(-.8, .8))
    return body(out, ((430, 12, 3), (900, 11, 4), (2700, 10, 4), (3600, 6, 5)), hpf=200, lpf=6500) * gate(n, length, .05)[:, None] * vel


@inst
def drymba(f, dur, vel, rng, h0=5.0, h1=10.0, q=.20):
    """Jaw harp: one steel tongue on a low note, the mouth picks overtones from h0 to h1."""
    n = ns(dur + .10)
    t = tt(n)
    u = np.clip(t / max(dur, .05), 0, 1)
    k = np.arange(1, int(min(80, 6500 / f)) + 1)
    fc = np.log2(h0 + (h1 - h0) * np.sin(u * np.pi / 2) ** 1.2)[:, None]
    lk = np.log2(k)[None, :]
    g = k ** -.55 * (.10 + 1.6 * np.exp(-((lk - fc) / q) ** 2) + .55 * np.exp(-((lk - fc - 1.25) / (q * 1.2)) ** 2)) + .30 * (k < 3)
    x = (np.sin(TWO_PI * f * t[:, None] * k * (1 + .0008 * (k % 3)) + rng.uniform(0, .5, len(k))) * g * np.exp(-t[:, None] * (2.4 + .10 * k))).sum(1)
    x += noise(n, rng, 1500, 6000) * np.exp(-t / .004) * 1.2
    return shape_sat(x * .5, 1.5, .15) * gate(n, dur, .08) * np.clip(t / .001, 0, 1) * vel


@sound
def floordrum(vel, rng, f=58):
    """A drum the size of a table, lying on the grass: boom, then the skin slaps back."""
    n = ns(.62)
    x = _membrane(f, n, 1.3, .026, .17, (1, 1.59, 2.3, 3.2, 4.4), (1, .75, .55, .4, .25))
    x += noise(n, rng, 250, 2600) * np.exp(-tt(n) / .012) * .9 * (.3 + vel)
    return shape_sat(x * (.35 + .65 * vel), 2.4, .12) * gate(n, .5, .1)


@sound
def spark(vel, rng, f=3200):
    """One snap of a burning twig."""
    n = ns(.05)
    x = noise(n, rng, f * .6, min(f * 2.4, 14000)) * np.exp(-tt(n) / .0035) + modal([f * .41, f * .73], [.7, .4], [.022, .014], n)
    return shape_sat(x * vel, 1.8)


def crackle(n, rng):
    """The bonfire: a low flutter and hundreds of small snaps, in clusters."""
    x = np.stack([noise(n, rng, 120, 700), noise(n, rng, 120, 700)], 1) * (.10 + .05 * drift(n, rng, 9))[:, None]
    w = np.clip(.45 + .8 * drift(n, rng, 1.6), .05, 1)
    for i in rng.integers(0, n - 2600, int(26 * n / SR)):
        if rng.uniform() > w[i]:
            continue
        m = 2400
        f = rng.uniform(1400, 5200)
        y = noise(m, rng, f * .6, min(2.2 * f, 14000)) * np.exp(-tt(m) / rng.uniform(.0012, .006)) * rng.uniform(.15, 1) ** 2 * 2.2
        x[i:i + m] += pan2(y, rng.uniform(-.8, .8))
    return x


def loop():
    s = Song('kupala', bpm=122, beats=4, bars=16, key=KEY, title='Fern Flower')
    s.space(main='plate', room='room', far='hall')
    s.delay(time=.75, fb=.4, lpf=3200)
    s.master(thr=-16.5, ratio=2.1, drive=1.25, eq=((60, -2.5, 1), (300, -1.5, .9), (2100, 2.5, .8), (8500, 3, .7)))
    for b, n_ in ((0, 'A'), (4, 'A2'), (8, 'B'), (12, 'C')):
        s.section(b, n_)
    for i, x in enumerate((A, A2, B, C)):
        s.harmony(x, i * 4)

    v1 = s.track('voices', 'bilyi', level=0, pan=-.10, rev=.20, space='far', role='lead', early=.030)
    v2 = s.track('voices2', 'bilyi', level=-5.5, pan=.24, rev=.20, space='far', voices=4, early=.026, edge=.9)
    hu_ = s.track('hu', 'hu', level=-3, rev=.30, space='far', dly=.18, human=(4, .05))
    box = s.track('box', 'music_box', level=-1, pan=.05, rev=.45, space='far', dly=.10, role='lead', human=(3, .04))
    dry = s.track('drymba', 'drymba', level=-5, pan=.34, rev=.08, space='room')
    dr = s.track('drone', 'pad', level=-13, rev=.20, cut=1100, env=.8, a=.05, r=.10, duck=.65, voices=5)
    bass = s.track('bass', 'synth_bass', level=-2, rev=0, role='bass', shape='saw', cut=520, env=2.4, decay=.12, sub=.5, duck=.45)
    d = s.drums(level=-.5, rev=.08, space='room')
    d.voice('k', 'kick_house', gain=0).voice('z', 'floordrum', gain=1).voice('b', 'bubon', gain=-1.5, f=118, jingle=0, pan=-.22).voice('g', 'bubon', gain=-2.5, f=210, jingle=.5, pan=.22)
    d.voice('x', 'claps_crowd', gain=-1).voice('i', 'spark', gain=-1, pan=.30).voice('j', 'spark', gain=-1, pan=-.34, f=2300).voice('m', 'tambourine', gain=1, pan=.12)
    s.bed('fire', crackle, level=-23)
    fx_ = s.drums('fx', level=-10, rev=.25, role='fx')

    # the chant. The flick at the end of a line belongs to the last phrase only
    def chant(tr, bar, text, vel, flick=()):
        n0 = len(tr.ev)
        tr.seq(bar, text, vel)
        heads = [e for e in tr.ev[n0:] if not e['slur']]
        for b, g in flick:
            last = [e for e in heads if e['t'] < b * 4 + 3.6][-1]
            last['kw']['guk'] = g
    chant(v1, 0, HOOK, .86, ((3, 12),))
    chant(v2, 0, LOW, .72)
    chant(v1, 4, HOOK2, .9, ((5, 5),))
    chant(v2, 4, LOW2, .8)
    chant(v1, 8, SPELL, .92)
    chant(v2, 8, SPELL2, .8)
    chant(v1, 12, HOOK2, .98, ((13, 5),))
    chant(v2, 12, LOW2, .9)
    for b, q, p, v in ((1, 3.5, 'G#4', .8), (3, 3.5, 'C#5', .7), (5, 3.5, 'B4', .8), (8, 2.5, 'C#5', .75), (8, 3, 'E5', .95), (9, 2.5, 'G#4', .75), (9, 3, 'C#5', .95), (13, 3.5, 'B4', .95)):
        hu_.note(b, q, p, .4, v, up=12 if b in (3, 8, 9) else 9)

    # the flower: major, very small, and it never gets to finish
    box.seq(7, 'r/.75 G#5/.25 C#6/.25 F6/.25 G#6/.5! F#6/.25 D#6/.25 F6/.5', .85)
    box.seq(15, 'r/.5 G#5/.25 C#6/.25 F6/.25 G#6/.5! F#6/.25 G#6/.25 A#6/.25 C#7/.5!', .92)

    # jaw harp: mumbles under the chant, talks back in B
    for b in range(16):
        if b in (7, 15):
            continue
        solo = b in (8, 9)
        pt = ((0, .5, 5, 9, .85), (.75, .25, 8, 8, .55), (1, .5, 9, 6, .7), (1.75, .25, 7, 7, .5), (2, .5, 6, 11, .85), (2.75, .25, 10, 10, .55), (3, .5, 12, 8, .75), (3.5, .5, 6, 9, .6))
        if solo:
            pt = ((2, .25, 6, 10, .95), (2.25, .25, 10, 10, .6), (2.5, .25, 8, 13, .9), (3.25, .25, 12, 9, .8), (3.5, .5, 14, 6, 1.0))
        for q, ln, h0, h1, v in pt:
            if (b in (3, 6, 14) and q < 2) or b == 11:      # its one note is C sharp: silent while the harmony sinks
                continue
            dry.note(b, q, 'C#2', ln, v, h0=h0, h1=h1)
    dry.auto([(0, 0), (4, 0), (4.1, -3), (7.9, -3), (8, 3), (10, 3), (10.1, -2), (16, -2)])

    # drone and the bass that jumps
    for b in (0, 2, 4, 5, 8, 9, 10, 12, 13):
        n_ = {0: 7.9, 2: 3.95 * 2}.get(b, 3.95)
        ps = {5: ['F#3', 'C#4'], 13: ['F#3', 'C#4'], 10: ['F#3', 'B3']}.get(b, ['C#3', 'G#3', 'C#4'])
        if b == 0 or b == 2:
            ps = ['C#3', 'G#3']
        if b in (5, 13):
            dr.note(b, 0, ps, 1.95, .8).note(b, 2, ['F#3', 'B3'], 1.95, .8)
            continue
        dr.note(b, 0, ps, n_ if b != 2 else 4, .8)
    for b in (3, 6, 14):
        dr.note(b, 0, ['D3', 'A3'], 1.95, .8).note(b, 2, ['C#3', 'G#3'], 1.9 if b == 3 else 1.6, .8)
    dr.note(11, 0, ['D3', 'A3', 'D4'], 3.9, .9)
    roots = {b: ('C#2', 'C#2') for b in range(16)}
    roots.update({3: ('D2', 'C#2'), 5: ('F#1', 'B1'), 6: ('D2', 'C#2'), 10: ('B1', 'F#1'), 11: ('D2', 'D2'), 13: ('F#1', 'B1'), 14: ('D2', 'C#2')})
    for b in range(16):
        if b in (7, 15):
            continue
        for q in range(4):
            r = note(roots[b][q // 2])
            if b in (6, 14) and q == 3:
                bass.note(b, 3, r, .3, .95)
                continue
            if b < 4:
                bass.note(b, q + .5, r, .30, .85 if q % 2 == 0 else .75)
                if q == 3:
                    bass.note(b, 3.75, r + 12, .18, .6)
            elif 8 <= b < 11:
                if q in (0, 1) or b == 10:
                    bass.note(b, q, r, .20, .9).note(b, q + .75, r, .18, .65)
                else:
                    bass.note(b, q + .5, r + 12, .20, .85)
            else:
                bass.note(b, q + .25, r, .18, .6).note(b, q + .5, r, .22, .92).note(b, q + .75, r + 12, .16, .72)

    # a little machine that wakes up in the spell and boils round the fire
    ac = s.track('acid', 'pluck_synth', level=-6, pan=-.18, rev=.12, dly=.12, duck=.4, cut=700, env=2.6, res=2.2, decay=.12, voices=2, spread=5)
    for b in (8, 9, 10, 11, 12, 13, 14):
        for i in range(16 if b != 14 else 12):
            half = {10: 'B2 F#2', 11: 'D3 D3', 13: 'F#2 B2', 14: 'D3 C#3'}.get(b, 'C#3 C#3').split()[i // 8]
            r = note(half) + 12
            up = (0, 12, 7, 12, 0, 12, 7, 10 if half in ('B2', 'C#3', 'F#2') else 9)[i % 8]
            v = (.62, .34, .5, .42)[i % 4] + (.25 if b >= 12 else .03 * (b - 8))
            ac.note(b, i * .25, r + up, .17, v, cut=(420, 520, 640, 800, 1100, 1250, 1400)[b - 8])
    ac.auto([(0, 0), (8, -4), (11.9, -1), (12, 0), (16, 0)])

    # skins, sparks
    d.pat(0, 3, .66, k='X...x...X...x...', z='x...............', b='..xo..x...xo..x.', g='......o......xox', i='..o...o...o...o.')
    d.pat(3, 1, .7, k='X...x...X...x...', z='x...............', b='..xo..x...xo..x.', g='......o....xxxxX', i='..o...o...o...o.')
    d.pat(4, 2, k='x...x...x...x...', z='x.......x.......', b='..xo.xx...xo.xx.', g='....x.o.....x.ox', i='..x.o.x...x.o.x.', j='o...o...o...o..o', m='....x.......x...')
    d.pat(6, 1, k='x...x...x...X...', z='x.......x...X...', b='..xo.xx...xx....', g='....x.o.....X...', i='..x.o.x...x.....', j='o...o...o.......', m='....x...........')
    d.hit(7, 0, 'z', .5)
    d.hit(7, 3, 'z', 1.05).hit(7, 3, 'k', 1).hit(7, 3, 'c', .7, gain=-2).hit(7, 3.5, 'g', .7).hit(7, 3.75, 'g', .9)
    d.pat(8, 2, k='x...x.........x.', z='x.....x.........', b='x.x.x.x.........', g='........x.xx.xxX', j='o.o.o.o.o.o.o.o.')
    d.pat(10, 1, k='x...x...x...x...', z='x.......x.......', b='x.xxx.x.x.xxx.x.', g='....x.......x..x', j='o.o.o.o.o.o.o.o.', m='....x.......x...')
    d.pat(11, 1, k='x...x...x.x.xxxx', z='x.......x.......', b='x.xxx.xxx.xxxxxx', g='....x...x.x.xxxX', x='............x.x.')
    d.pat(12, 2, k='x...x...x...x...', z='x.......x.......', b='x.xo.xx.x.xo.xx.', g='....x.ox....x.ox', i='xoxoxoxoxoxoxoxo', j='..o...o...o...o.', m='..x...x...x...x.', x='....x.......x...')
    d.pat(14, 1, k='x...x...x...X...', z='x.......x...X...', b='x.xo.xx.x.xx....', g='....x.ox....X...', i='xoxoxoxoxoxo....', m='..x...x...x.....', x='....x.......X...')
    d.hit(15, 0, 'z', .5)
    d.hit(15, 3, 'z', 1.1).hit(15, 3, 'k', 1).hit(15, 3, 'c', .8, gain=-2)
    d.pat(15, 1, g='............xxxX', b='.............x.x')
    d.hit(0, 0, 'splash', .5, pan=.3).hit(8, 0, 'splash', .7, pan=-.3).hit(12, 0, 'c', .9, pan=.2)
    fx_.hit(4, 0, 'fire_breath', .7, length=.8).hit(12, 0, 'fire_breath', 1.0, length=1.1).hit(12, 0, 'reverse_cymbal', .8, end=True, length=1.0).hit(0, 0, 'whoosh', .7, end=True, length=.45, f=1300)
    return s


def sting():
    """Two steps up, the whole circle shouts, the fire answers."""
    s = Song('kupala', bpm=122, beats=4, seconds=1.45, key=KEY, lufs=-12.5)
    s.space(main='plate', far='hall')
    a = s.track('voices', 'bilyi', level=0, pan=-.1, rev=.22, space='far', a=.018)
    a.seq(0, 'G#4/.25! ~B4/.25 ~D5/.25! ~C#5/1.35!', 1.0, guk=12)
    b = s.track('voices2', 'bilyi', level=-3, pan=.25, rev=.22, space='far', a=.018)
    b.seq(0, 'E4/.25! ~F#4/.25 ~A4/.25! ~G#4/1.35!', .9)
    c = s.track('box', 'music_box', level=-6, rev=.4)
    for i, p in enumerate(('G#5', 'C#6', 'E6', 'G#6', 'C#7')):
        c.note(0, 1.0 + i * .12, p, 1, .7 + .06 * i)
    u = s.track('bass', 'synth_bass', level=-4, rev=0, cut=500, sub=.5)
    u.note(0, .75, 'C#2', 1.3, 1)
    d = s.drums(level=-1.5, rev=.15)
    d.hit(0, 0, 'floordrum', .7).hit(0, .75, 'floordrum', 1.05).hit(0, .75, 'claps_crowd', .8).hit(0, .75, 'splash', .7).hit(0, .25, 'bubon', .5, f=210).hit(0, .5, 'bubon', .7, f=210).hit(0, .75, 'fire_breath', .8, length=.9, gain=-3)
    return s


def react():
    """Whoosh: the flower opens. A flame and a bright chord, for one moment in major."""
    s = Song('kupala', bpm=122, beats=4, seconds=.9, key=KEY, lufs=-14)
    s.space(main='plate')
    d = s.drums(level=0, rev=.10, human=(0, .02))
    d.hit(0, 0, 'spark', 1.0, gain=2).hit(0, .08, 'spark', .7, f=2300, gain=1).hit(0, 0, 'whoosh', 1.0, length=.30, f=1500, gain=1).hit(0, .42, 'fire_breath', 1.0, length=.62, gain=1).hit(0, .42, 'floordrum', .8, f=74, gain=-3)
    c = s.track('chime', 'glockenspiel', level=0, rev=.3, human=(0, .02))
    for i, p in enumerate(('C#5', 'G#5', 'C#6', 'F6', 'G#6', 'C#7')):
        c.note(0, .40 + i * .045, p, 1, .95)
    m = s.track('box', 'tubular_bell', level=-5, rev=.3, human=(0, 0))
    m.note(0, .42, ['C#5', 'F5', 'G#5'], 1, .9)
    return s
