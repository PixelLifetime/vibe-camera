"""Pysanka: an egg is being written while it is still busy hatching. Children's spring calls: two pecks, a clap-clap, and the end of the line goes up
like a question; somebody else answers. The scratching in the rhythm is the kistka drawing its wax line. D major, all tunes are ours.
A  clay whistle calls, marimba answers   A2  the kistka joins, both in thirds   B  a long curved line, and in the middle of it, off the beat: CRACK.
Everybody looks at the egg. Piu?   C  the chick has the call now, the band answers, all together
"""
from kit import *
from kit import _pipe, _membrane

KEY = 'D major'
A = 'D6 | Bm7 | G | A7'
A2 = 'D6 | Bm7 | Em7 | A7 D'
B = 'Gmaj7 | F#m7 | Em9 | A7sus4 A7'
C = 'D6 | Bm7 | G | A7'

C1 = 'D5/.25! E5/.25 F#5/.5* D5/.25 E5/.25 F#5/.5* r/.5 A5/.5* B5/.9!_ r/.1'
A1 = 'B4/.25! C#5/.25 D5/.5* B4/.25 C#5/.25 D5/.5* r/.5 D5/.5* F#5/1!'
C2 = 'E5/.25! F#5/.25 G5/.5* E5/.25 F#5/.25 G5/.5* r/.5 B5/.5* D6/.9!_ r/.1'
A_2 = 'C#5/.25! D5/.25 E5/.5* C#5/.25 E5/.25 G5/.5* r/.5 E5/.5!* C#5/.5* A4/.5*'
C1T = 'A4/.25! C#5/.25 D5/.5* A4/.25 C#5/.25 D5/.5* r/.5 F#5/.5* F#5/.9!_ r/.1'
C2T = 'B4/.25! D5/.25 E5/.5* B4/.25 D5/.25 E5/.5* r/.5 G5/.5* B5/.9!_ r/.1'
END = 'C#5/.25! D5/.25 E5/.5* G5/.25 F#5/.25 E5/.5* r/.5 A4/.5* D5/1!*'
CURVE = '''B5/1.5! ~A5/.25 ~G5/.25 ~D5/1 ~F#5/1 | A5/1.5! ~G5/.25 ~F#5/.25 ~C#5/1 ~E5/1 | G5/1.5! ~F#5/.5 ~A5/.5 ~B5/.25_ r/1.25'''


@phrase_inst
def claybird(ph, rng, vib=10, breath=.06, a=.010, r=.035, dip=.55, glide=.012, chiff=.30, up=0.0):
    """A clay whistle in the shape of a bird: round and nearly pure, a 't' on every note. up: semitones that the last note flicks up as it ends."""
    if up:
        t, d, m, v = ph[-1]
        ph = ph[:-1] + [(t, d * .72, m, v), (t + d * .72, d * .28, m + up, v * .75)]
        glide = max(glide, .05)
    return _pipe(ph, rng, (1, .10, .20, .04, .05), breath, a, r, dip, vib, 6.2, chiff, glide, .7, (1.2, 4), .10, .16)


@inst
def chick(f, dur, vel, rng, fall=.55):
    """'Piu': one syllable that starts far too high and lands on the note."""
    ln = min(max(dur, .07), .16)
    n = ns(ln + .03)
    u = np.clip(tt(n) / ln, 0, 1)
    p = f * (1 + fall * np.exp(-u * 7.5) - .03 * u ** 2) * (1 + .012 * drift(n, rng, 60))
    ph_ = TWO_PI * np.cumsum(p) / SR
    x = np.sin(ph_) + .28 * np.sin(2 * ph_) + .10 * np.sin(3 * ph_) + noise(n, rng, 2500, 9000) * .03
    return x * np.clip(u / .06, 0, 1) * (1 - u) ** .55 * (.3 + .7 * vel)


@inst
def lyre(f, dur, vel, rng, **p):
    """Small plucked strings with a wooden body, stopped quickly."""
    a = dict(beta=.15, t60=1.3, t60hi=.35, bright=6200, B=5e-5, det=(0, 1.8), peaks=((260, 5, 3.5), (560, 4, 3), (1500, 3, 2), (3100, 4, 1.4)),
             hpf=130, lpf=8500, thump=.10, thumpf=260, nz=.10, nzf=(2000, 7000), rel=.10)
    a.update(p)
    return string(f, dur, vel, rng, **a)


@sound
def eggshake(vel, rng, back=False):
    """A shaker the size of an egg: the seeds fly over, then they land."""
    n = ns(.085)
    t = tt(n)
    e = (.35 * np.sin(np.clip(t / .030, 0, 1) * np.pi) + np.exp(-((t - .034) / .009) ** 2)) if not back else np.exp(-((t - .016) / .011) ** 2)
    x = noise(n, rng, 5200 if back else 4300, 11500, 2) * e
    for _ in range(9):
        k = int(n * rng.uniform(.1, .7))
        m = min(120, n - k)
        x[k:k + m] += noise(m, rng, 4500, 12000) * np.exp(-tt(m) / .0006) * rng.uniform(.2, .7) * e[k]
    return x * (.15 + .85 * vel)


@sound
def kistka(vel, rng, length=.11, up=True, f=2300):
    """A tiny brass funnel draws one line on a shell."""
    n = ns(length + .02)
    u = np.clip(tt(n) / length, 0, 1)
    w = u if up else 1 - u
    fs = f * 2 ** (.9 * w)
    y = noise(n, rng, 900, 11000)
    grain = np.diff(np.floor(np.cumsum(fs * .075 * (1 + .35 * drift(n, rng, 40))) / SR), prepend=0) * rng.uniform(.4, 1, n) * 7
    c = sum(bp(y * .5 + grain, q * .86, q * 1.16) * np.exp(-((np.log2(fs / q)) / .28) ** 2) for q in np.geomspace(f, f * 2, 6))
    return (c + .22 * hp(y, 5000)) * np.sin(np.pi * u ** .8) ** .6 * vel


@sound
def eggcrack(vel, rng, size=1.0, bits=9):
    """A shell gives way: one sharp edge, a hollow knock, small splinters running round the egg."""
    n = ns(.30 * size + .05)
    out = np.zeros((n, 2))
    def snap_(v, f, p, k):
        m = min(n - k, ns(.045))
        t = tt(m)
        y = modal([f, f * 1.63, f * 2.71, f * 3.9], [1, .8, .6, .3], [.026, .018, .012, .008], m) + noise(m, rng, 2200, 13000) * np.exp(-t / .0016) * 1.6
        out[k:k + m] += pan2(y * v, p)
    snap_(1.0, 1750, 0, 0)
    snap_(.8, 2350, .1, ns(.011))
    m = ns(.09)
    out[:m] += pan2(modal([470, 940, 1420], [.9, .5, .3], [.045, .03, .02], m), 0)
    for i in range(bits):
        snap_(rng.uniform(.18, .55) * (1 - .6 * i / bits), rng.uniform(2400, 5200), rng.uniform(-.7, .7), ns(.03 + .24 * size * (i / bits) ** 1.4 + rng.uniform(0, .012)))
    return lp(shape_sat(out, 2.2), 11000, 2) * vel


@sound
def cork(vel, rng, f=430):
    """The lid comes off: pop."""
    n = ns(.09)
    u = np.linspace(0, 1, n)
    x = np.sin(TWO_PI * np.cumsum(f * (1 + 2.0 * u ** 1.3)) / SR) * np.exp(-u * 4.5) * np.clip(u / .03, 0, 1)
    return (x + noise(n, rng, 900, 5000) * np.exp(-tt(n) / .0025) * .5) * vel


def loop():
    s = Song('pysanka', bpm=128, beats=4, bars=16, key=KEY, title='Freshly Hatched', swing=.54, swing_unit=.25)
    s.space(main='studio', room='room')
    s.delay(time=.75, fb=.28, lpf=4500)
    s.master(thr=-16, ratio=2.0, drive=1.2, eq=((320, -1.5, .9), (2500, 1, .8)), lpf=12000)
    for b, n_ in ((0, 'A'), (4, 'A2'), (8, 'B'), (12, 'C')):
        s.section(b, n_)
    full = []
    for i, x in enumerate((A, A2, B, C)):
        full += s.harmony(x, i * 4)

    pip = s.track('whistle', 'claybird', level=0, pan=-.10, rev=.16, dly=.10, role='lead')
    pip2 = s.track('whistle2', 'claybird', level=-6, pan=-.38, rev=.16)
    mar = s.track('marimba', 'marimba', level=-1, pan=.16, rev=.16, role='lead', hard=1.5)
    chk = s.track('chick', 'chick', level=-1, pan=.04, rev=.14, dly=.10, role='lead', human=(3, .05))
    ly = s.track('lyre', 'lyre', level=-6.5, pan=-.26, rev=.12, space='room', fx=[widen(12, .5)])
    ly2 = s.track('lyre_ans', 'lyre', level=-5, pan=.34, rev=.12, space='room')
    run = s.track('marimba_low', 'marimba', level=-9, pan=.40, rev=.12, space='room')
    bass = s.track('bass', 'electric_bass', level=-1, rev=0, role='bass', tone=1.3, duck=.2, fx=[drive(1.6, .5)])
    d = s.drums(level=-2, rev=.08, space='room')
    d.voice('k', 'kick', gain=1, f0=60, decay=.10, click=.30).voice('s', 'rim', gain=1, pan=.08).voice('i', 'eggshake', gain=5, pan=.34).voice('j', 'eggshake', gain=5, pan=-.34, back=True)
    d.voice('x', 'clap', gain=0, spread=.008, tail=.07, bright=1.15).voice('t', 'conga', gain=-1, f=330, pan=-.2).voice('w', 'woodblock', gain=0, f=1180, pan=.25)
    pen = s.drums('kistka', level=-7, rev=.08, role='fx', human=(2, .06))
    pen.voice('u', 'kistka', gain=3, pan=-.20).voice('n', 'kistka', gain=3, pan=.10, up=False).voice('l', 'kistka', gain=3, pan=0, length=.34, f=1900)
    egg_ = s.drums('egg', level=0, rev=.10, role='fx', human=(0, 0))

    def call(tr, bar_, text, vel, up=3, **kw):
        """The last note of a call flicks up."""
        i0 = len(tr.ev)
        tr.seq(bar_, text, vel, **kw)
        tr.ev[-1]['kw']['up'] = up
        return tr.ev[i0:]

    # A: call, answer
    call(pip, 0, C1, .88)
    mar.seq(1, A1, .85, tr=0)
    ly2.seq(1, A1, .8, tr=12)
    call(pip, 2, C2, .92, up=2)
    mar.seq(3, A_2, .88)
    ly2.seq(3, A_2, .8, tr=12)
    # A2: the same with everybody nearer
    call(pip, 4, C1, .9)
    call(pip2, 4, C1T, .75)
    mar.seq(5, A1, .85, tr=12)
    ly2.seq(5, A1, .8)
    call(pip, 6, C2, .95, up=2)
    call(pip2, 6, C2T, .78, up=0)
    mar.seq(7, END, .9)
    pip.seq(7, END, .8)
    ly2.seq(7, END, .85, tr=12)
    # B: one long line, drawn without lifting the pen
    pip.seq(8, CURVE, .88, a=.03, vib=16, glide=.05, breath=.08)
    mar.seq(8, '''r/2.5 D5/.25 G5/.25 B5/.5!* D6/.5* | r/2.5 C#5/.25 F#5/.25 A5/.5!* C#6/.5* | r/4''', .8)
    # the chick tries its voice
    chk.note(11, 0, 'E6', .3, .8)
    chk.note(11, 1.0, 'E6', .3, .85).note(11, 1.5, 'A6', .3, .95)
    chk.note(11, 3.0, 'C#6', .2, .7).note(11, 3.25, 'E6', .2, .8).note(11, 3.5, 'A6', .3, 1.0)
    # C: and has the call
    chk.seq(12, C1, .92, tr=12)
    pip.seq(12, 'r/2.5 F#5/.5* F#5/1!', .55)
    mar.seq(13, A1, .92, tr=12)
    pip.seq(13, A1, .75)
    ly2.seq(13, A1, .85)
    chk.seq(14, C2, .95, tr=12)
    pip.seq(14, C2, .7)
    pip2.seq(14, C2T, .7)
    mar.seq(15, 'C#5/.25! D5/.25 E5/.25 G5/.25 F#5/.25! G5/.25 A5/.25 B5/.25 C#6/.25!* r/.25 E6/.5!* C#6/.5!* A5/.5*', .95)
    pip.seq(15, 'C#5/.25! D5/.25 E5/.5* C#5/.25 E5/.25 G5/.5* r/.5 G5/.5!* E5/.5!* C#5/.5*', .85)
    chk.seq(15, 'r/3.5 A6/.5!', .9)

    # small strings between the beats, bass on two feet
    prev = None
    for bar_, beat, c, dur in full:
        prev = chord(c, 'F#4', prev, 3)
        v = sorted(prev)
        r = bassnote(c, 'D2')
        five = r + 7 if r + 7 <= 48 else r - 5
        if bar_ == 10:
            for q in (.5, 1.5, 2.5):
                ly.note(10, q, v, .2, .75)
            bass.note(10, 0, r, .7, .95).note(10, 1, five, .4, .7).note(10, 2, r, .4, .8)
            continue
        if bar_ == 11:
            if beat == 0:
                bass.note(11, 2, 'A2', .3, .8).note(11, 2.75, 'A2', .2, .6)
            else:
                bass.note(11, 3, 'A2', .22, .8).note(11, 3.25, 'B2', .22, .8).note(11, 3.5, 'C#3', .4, .95)
                ly.note(11, 3.5, v, .2, .8)
            continue
        for q in np.arange(0, dur, 1):
            b = beat + q
            if 8 <= bar_ < 10:
                for i, o in enumerate((0, 1, 2, 1)):
                    ly.note(bar_, b + i * .25, v[o], .22, (.75, .5, .62, .5)[i])
            else:
                ly.note(bar_, b + .5, v, .20, .8 if b % 2 else .68)
                if bar_ >= 4:
                    ly.note(bar_, b + .75, v[2], .18, .45)
        if dur == 4:
            for q, p, vel, ln in ((0, r, .95, .42), (.75, r, .6, .2), (1.5, five, .75, .4), (2.5, r, .8, .4), (3, r + 12, .7, .3), (3.5, five, .72, .3)):
                bass.note(bar_, q, p, ln, vel)
        else:
            bass.note(bar_, beat, r, .42, .95).note(bar_, beat + .75, r, .2, .6).note(bar_, beat + 1, five, .4, .8)
        if bar_ >= 12 or 4 <= bar_ < 8:
            for q in np.arange(0, dur, .5):
                run.note(bar_, beat + q, v[int(q * 2) % 3] - 12, .3, .7 if q % 1 == 0 else .5)

    # eggs, hands, small drums; two claps in the hole of the call
    call_, ans = '........xx......', '........xx..x...'
    egg_l, egg_r = 'x.g.x.x.x.g.x.x.', '.o.x.o.o.o.x.o.o'
    for b in (0, 2, 4, 6, 12, 14):
        hot = b >= 4
        d.pat(b, 1, i=egg_l, j=egg_r, k='x.....x...x.....' if not hot else 'x..x..x...x...x.', x=call_, s='....x.......x...' if hot else '....o.......o...')
        if b != 14:
            d.pat(b + 1, 1, i=egg_l, j=egg_r, k='x.....x...x.....' if not hot else 'x..x..x...x...x.', x=ans, s='....x.......x...' if hot else '....o.......o...')
    d.pat(3, 1, t='..............xx').pat(4, 4, t='...o..x....o..x.').pat(12, 3, t='...o..x....o..x.', w='x..x..x.....x.x.')
    d.pat(8, 2, i='x.x.x.x.x.x.x.x.', j='.g.g.g.g.g.g.g.g', k='x.........x.....', s='....x.......x...', t='......o.o.....o.')
    d.pat(10, 1, i='x.x.x.x.x.x.....', j='.g.g.g.g.g......', k='x.......x.......', s='....x...........')
    d.pat(11, 1, i='........x.x.xxxx', j='......g.g.goxoxo', k='........x...x...', t='............ooxx')
    d.pat(15, 1, i='x.x.x.x.x.x.x.x.', j='.x.x.x.x.x.x.x.x', k='x...x...x...x...', x='....x...x...x.xx', s='....x...x...x...')
    d.hit(0, 0, 'splash', .6, pan=.3).hit(4, 0, 'splash', .4, pan=-.3).hit(12, 0, 'c', .6, pan=.3)
    # the pen
    pen.pat(0, 4, u='....o.........o.')
    pen.pat(4, 4, u='x..x....x..x....', n='.....x.x.....x.x')
    pen.pat(8, 2, l='x.......x.......', u='......x.......x.', n='.......x.......x')
    pen.hit(10, 0, 'l', .9)
    pen.pat(12, 3, u='x..x....x..x....', n='.....x.x.....x.x')
    # crack
    egg_.hit(10, 2.75, 'eggcrack', 1.0, gain=3)
    for q, f, p in ((3.4, 2600, .5), (3.6, 3300, -.4)):
        egg_.hit(10, q, 'icrumb', .4, f=f, pan=p, gain=-4)
    egg_.hit(11, .5, 'eggcrack', .5, size=.5, bits=4, gain=1).hit(11, 2.5, 'cork', .8, gain=4)
    egg_.hit(7, 3.5, 'eggcrack', .3, size=.3, bits=2, gain=-3)
    return s


@sound
def icrumb(vel, rng, f=2800):
    """A splinter of shell lands on the table."""
    n = ns(.05)
    x = modal([f, f * 1.7], [1, .5], [.03, .02], n)
    k = ns(.022)
    x[k:] += .5 * x[:-k]
    return x * vel


def sting():
    """One stroke of the pen, the call, crack, piu."""
    s = Song('pysanka', bpm=128, beats=4, seconds=1.4, key=KEY, lufs=-12.5)
    s.space(main='studio')
    h = dict(human=(0, .02))
    p = s.track('whistle', 'claybird', level=0, rev=.18, **h)
    p.seq(0, 'D5/.25! E5/.25 F#5/.25* A5/.25* D6/.7!', 1.0)
    p.ev[-1]['kw']['up'] = 4
    m = s.track('marimba', 'marimba', level=-1, pan=.2, rev=.15, hard=1.5, **h)
    m.seq(0, 'D4+A4/.25! E4+C#5/.25 F#4+D5/.25 A4+F#5/.25 D4+A4+D5+F#5/1!', .95)
    l = s.track('lyre', 'lyre', level=-3, pan=-.25, rev=.15, **h)
    l.strum(0, 1, ['D4', 'F#4', 'A4', 'D5', 'F#5'], 1, .95, spread=.008, rel=.5)
    b = s.track('bass', 'electric_bass', level=-3, rev=0, tone=1.3, **h)
    b.seq(0, 'A2/.25 r/.25 A2/.25 r/.25 D2/.8!', .95)
    c = s.track('chick', 'chick', level=0, pan=.1, rev=.15, **h)
    c.note(0, 2.45, 'A6', .4, 1.0)
    d = s.drums(level=-1, rev=.12, human=(0, .02))
    for q in (0, .25, .5, .75):
        d.hit(0, q, 'eggshake', .8, gain=6)
    d.hit(0, 0, 'kistka', .9, length=.40, gain=-2).hit(0, 1, 'kick', .9).hit(0, 1, 'clap', .8).hit(0, 1, 'splash', .7).hit(0, 2.0, 'eggcrack', 1.0, gain=4, size=.6)
    return s


def react():
    """Crack ... pop. Piu!"""
    s = Song('pysanka', bpm=128, beats=4, seconds=.9, key=KEY, lufs=-14)
    s.space(main='room')
    d = s.drums(level=0, rev=.10, human=(0, 0))
    d.hit(0, 0, 'eggcrack', 1.0, gain=3, size=.75, bits=10).hit(0, .72, 'cork', 1.0, gain=5)
    c = s.track('chick', 'chick', level=0, rev=.12, human=(0, 0))
    c.note(0, 1.05, 'F#6', .22, .8).note(0, 1.38, 'D7', .4, 1.0)
    return s
