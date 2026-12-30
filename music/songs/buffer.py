"""Brain Buffering: a very smooth band on a very bad connection.
A  slow tune, lush chords, bar 3 sticks and has to catch up   B  bells and keys, the freeze gets shorter and shorter, then skips ahead
C  the tune tries the same beat three times, gives up, 99 %, everything stops, reboots into bar 0
The freezes are real: Tape.finish() re-reads the finished mix along a time map, like a player that runs out of data.
"""
from kit import *

KEY = 'Db major'
BPM = 84
A = 'Dbmaj9 | Bbm9 | Gbmaj9 | Ab13'
B = 'Ebm9 | Ab13 | Fm7 | Bbm9 Bb7#9'
C = 'Ebm9 | Gbm6 | Dbmaj9 | Ab13'

HOOK = '''F5/.5! Ab5/.5 C6/1.5! ~Bb5/.5 ~Ab5/1 | Bb5/.5! ~Ab5/.5 F5/1.5! r/.5 Db5/.5 Eb5/.5 |
          F5/.5! Ab5/.5 Db6/1.5! ~C6/.5 ~Ab5/1 | Bb5/1! ~Ab5/.5 ~F5/.5 ~Eb5/2'''
CHAT = '''r/.5 Gb5/.5! F5/.5 Db5/1! r/.5 Bb4/.5 Db5/.5 | F5/1.5! ~Eb5/.5 C5/1! r/1 |
          r/.5 Ab5/.5! Bb5/.5 Eb5/1! r/.5 C5/.5 Eb5/.5 | F5/.5! Ab5/.5 C6/1! D6/.5! Db6/.5 ~Bb5/1'''
TRY = '''Gb5/.5! Bb5/.5 Db6/1.5! ~C6/.5 ~Bb5/1 | Db6/.5! ~A5/.5 Eb5/1.5! r/.5 Gb5/.5 A5/.5 |
         Ab5/1! F5/.5 Ab5/.5 C6/2! | Bb5/1.5! ~C6/.5 F6/2!'''


@phrase_inst
def velvet(ph, rng, vib=18, cut=2300, glide=.09):
    """The sax that every shopping mall dreamed of: a reedy lead with breath and a slow, sincere vibrato."""
    f, A, l = curves(ph, rng, glide=glide, a=.035, r=.12, dip=.18, vib=vib, vib_rate=5.0, vib_delay=.28, scoop=.7, scoop_t=.05, drift_c=5)
    c = np.minimum(cut * (.45 + .9 * A), 7000)
    x = osc('reed', f, cut=c, res=.9, poles=2) + .5 * osc('saw', f * 1.004, cut=c, poles=2, phase=.4)
    x = x * A * (1 + .14 * l) + noise(len(f), rng, 1500, 6000) * A * .05
    return body(x, ((640, 4, 1.4), (1350, 6, 1.4), (2700, 5, 1.6)), hpf=190, lpf=6500)


@inst
def dxbell(f, dur, vel, rng, ring=1.6):
    """Glassy FM bell with a woody knock."""
    n = ns(ring)
    t = tt(n)
    I = 1.5 * vel * np.exp(-t / .35)
    x = np.sin(TWO_PI * f * t + I * np.sin(TWO_PI * f * 3.5 * t)) * np.exp(-t / (ring * .22))
    y = np.sin(TWO_PI * f * 1.003 * t + .6 * I * np.sin(TWO_PI * f * 7.02 * t)) * np.exp(-t / (ring * .15)) * .4
    e = np.clip(t / .0015, 0, 1) * gate(n, ring - .15, .15) * (.25 + .75 * vel)
    return np.stack([(x + y) * e, (x - y) * e], 1)


@sound
def tick(vel, rng, f=2100):
    """The hourglass drops a grain."""
    n = ns(.03)
    return modal([f, f * 1.52], [1, .5], [.02, .015], n) * vel


@sound
def ding(vel, rng, notes=('Ab5', 'Eb6'), gap=.09, ring=.8):
    """Our own machine: soft round tones, one after another."""
    n = ns(gap * len(notes) + ring)
    out = np.zeros((n, 2))
    for i, p in enumerate(notes):
        k = ns(i * gap)
        t = tt(n - k)
        f = hz(p)
        y = (np.sin(TWO_PI * f * t + .9 * np.exp(-t / .05) * np.sin(TWO_PI * 2 * f * t)) + .25 * np.sin(TWO_PI * 3 * f * t) * np.exp(-t / .06)) * np.exp(-t / (ring * .2)) * np.clip(t / .003, 0, 1)
        out[k:] += pan2(y, -.3 + .6 * i / max(1, len(notes) - 1))
    return out * vel * gate(n, n / SR - .08, .08)[:, None]


@sound
def oops(vel, rng, length=.42):
    """Error: a small square chord that is sorry."""
    n = ns(length)
    t = tt(n)
    sag = 1 - .035 * np.clip((t - .16) / .2, 0, 1)
    x = sum(osc('pulse40', hz(p) * sag, cut=2600, poles=2) * g for p, g in (('F4', 1), ('B4', .8), ('E5', .7)))
    return x * np.clip(t / .004, 0, 1) * gate(n, length - .1, .09) * vel


class Tape(Song):
    """cuts = [(at, length, source, speed[, gain])] in beats: from `at` on, play the mix from `source` at `speed` instead. gaps = [(at, length)] silence.
    A slow wow runs over everything. `over` holds sounds that do not freeze."""
    cuts, gaps, over = (), (), None

    def finish(self, mix):
        B, n = 60 / self.bpm * SR, self.n
        t = np.arange(n, dtype=float)
        w = 1 + round(.45 * n / SR)
        t += .00065 * SR * np.sin(TWO_PI * w * np.arange(n) / n)          # +-3 cents: a worn cassette
        g = np.ones(n)
        fade = ns(.004)
        for at, ln, src, sp, *v in self.cuts:
            i, k = int(round(at * B)), int(round(ln * B))
            t[i:i + k] = src * B + sp * np.arange(k)
            g[i:i + k] *= np.minimum(1, np.minimum(np.arange(k), k - np.arange(k)) / fade) * (v[0] if v else 1)
        for at, ln in self.gaps:
            g[int(round(at * B)):int(round((at + ln) * B))] = 0
        j = np.floor(t).astype(int)
        fr = (t - j)[:, None]
        y = (mix[j % n] * (1 - fr) + mix[(j + 1) % n] * fr) * g[:, None]
        if self.over is not None:
            y = y + self.over.render()
        return super().finish(y)


def loop():
    s = Tape('buffer', bpm=BPM, beats=4, bars=12, key=KEY, title='Brain Buffering', swing=.55, swing_unit=.25)
    s.space(main='plate', room='studio', big='hall')
    s.delay(time=.75, fb=.38, lpf=3200)
    s.master(thr=-17, ratio=1.9, drive=1.2, eq=((300, -2, .9), (1300, 1, .8), (3200, 1.5, .8)))
    for b, n_ in ((0, 'A'), (4, 'B'), (8, 'C')):
        s.section(b, n_)
    ha, hb, hc = s.harmony(A, 0), s.harmony(B, 4), s.harmony(C, 8)
    full = ha + hb + hc

    lead = s.track('velvet', 'velvet', level=0, rev=.24, dly=.22, role='lead', fx=[chorus(.6)])
    bell = s.track('bell', 'dxbell', level=-1.5, pan=.2, rev=.30, dly=.25, role='lead')
    ep = s.track('epiano', 'epiano', level=-6.5, pan=-.15, rev=.18, bark=1.2, trem=.12, fx=[chorus(.8, .003), eq((1800, 2, .8), hpf=170)])
    pad_ = s.track('pad', 'pad', level=-10, rev=.3, duck=.3, cut=1700, env=.8, a=.25, r=.5, voices=6, spread=17, air=.25, fx=[chorus(.4), eq(hpf=220)])
    arp = s.track('arp', 'pluck_synth', level=-10, pan=.35, rev=.2, dly=.3, shape='square', cut=1100, env=2.2, decay=.12, voices=2)
    bass = s.track('bass', 'synth_bass', level=-2, rev=0, role='bass', shape='saw', cut=380, env=2.4, decay=.16, sub=.3, drive=2.4, duck=.2)
    d = s.drums(level=-1.5, rev=.07, space='room')
    d.voice('k', 'kick', gain=0, f0=52, decay=.13).voice('s', 'snare_80s', gain=1).voice('h', gain=-1, pan=.25).voice('o', gain=-1, pan=.25, decay=.13).voice('i', 'shaker', gain=1, pan=-.35)
    d.voice('q', 'tom_80s', gain=-1, pan=-.4, f=190).voice('w', 'tom_80s', gain=-1, pan=0, f=142).voice('e', 'tom_80s', gain=-1, pan=.4, f=100).voice('n', 'snap', gain=0, pan=-.3)
    fx_ = s.drums('fx', level=-14, rev=.35, role='fx')
    s.over = Drums(s, 'over', level=-5, rev=0, role='fx')

    lead.seq(0, HOOK, .85)
    bell.seq(4, CHAT, .85)
    lead.seq(5, 'r/2.5 Ab4/.5 C5/.5 ~Eb5/.5', .6)
    lead.seq(7, 'r/2 D5/.5! Db5/.5 ~Bb4/1', .7)
    lead.seq(8, TRY, .9)
    bell.seq(0, 'r/4 | r/3 Bb5/.5 C6/.5 | r/4 | r/4', .6)
    bell.seq(1, 'r/2.5 F6/.25! C6/.25 Ab5/.5 r/.5', .7)
    bell.seq(9, 'r/2 r/.5 Eb6/.25! C6/.25 A5/.5 r/.5', .7)
    bell.seq(10, 'C6/1! Ab5/.5 C6/.5 Eb6/2!', .6)

    prev = None
    for bar_, beat, c, dur in full:
        prev = chord(c, 'Db4', prev, 4)
        v = prev
        if bar_ == 11:
            ep.note(11, 0, v, 1.9, .8).note(11, 2, v, 1.9, .7)
        elif dur == 4:
            ep.note(bar_, 0, v, 1.35, .8).note(bar_, 1.5, v, .9, .6).note(bar_, 2.75, v[1:], .4, .55).note(bar_, 3.25, v, .65, .7)
        else:
            ep.note(bar_, beat, v, 1.3, .75).note(bar_, beat + 1.5, v, .45, .6)
        pad_.note(bar_, beat, chord(c, 'Gb4', None, 3), dur * .98, .75)
        if bar_ < 4 or 8 <= bar_ < 11:
            w = chord(c, 'F5', None, 4)
            for i, j in enumerate((0, 2, 1, 3, 2, 1, 3, 2, 0, 2, 1, 3, 2, 3, 1, 2)):
                if i % 4 != 0 and (bar_ >= 8 or i % 4 != 3):
                    arp.note(bar_, i * .25, w[j], .2, .45 + .2 * (i % 4 == 2))

    arp.auto([(0, 0), (8, -3), (12, 0)])

    n_ = len(full)
    for i, (bar_, beat, c, dur) in enumerate(full):
        b, nx = bassnote(c, 'Bb1'), bassnote(full[(i + 1) % n_][2], 'Bb1')
        N = lambda q, p, dd, v: bass.note(bar_, beat + q, p, dd, v)
        if dur == 2:
            N(0, b, 1.2, .9); N(1.5, b + 7, .45, .7)
        else:
            N(0, b, 1.3, .95); N(1.5, b, .2, .6); N(1.75, b + 12, .5, .8); N(2.5, b + 7, .45, .7); N(3, b, .4, .8); N(3.5, step(nx, 1 if nx < b else -1, KEY), .45, .75)

    d.pat(0, 4, k='x.....x...x.....', s='....X.......X...', h='x.o.x.oox.o.x.o.', i='..x...x...x...x.')
    d.pat(2, 1, o='..............x.')
    d.pat(4, 3, k='x.......x.x.....', s='....X.......X...', h='xoxoxoxoxoxoxoxo', n='....x.......x...')
    d.pat(7, 1, k='x.......x.......', s='....X...........', q='........xx......', w='..........xx....', e='............XxX.')
    d.pat(8, 3, k='x.....x...x..x..', s='....X.......X...', h='x.oxx.oxx.oxx.ox', o='......x.......x.', i='..x...x...x...x.')
    d.pat(11, 1, k='x.......x.......', s='....X.......X...', h='x.o.x.o.x.o.x.o.')
    d.hit(0, 0, 'c', .6, pan=.3).hit(4, 0, 'splash', .5, pan=-.3).hit(8, 0, 'c', .6, pan=.3)
    fx_.hit(8, 0, 'reverse_cymbal', .8, end=True).hit(4, 0, 'whoosh', .7, end=True, length=.9)

    # --- the connection ---
    cuts = [(13 + i * .25, .25, 13.0, 1.0, 1 - .11 * i) for i in range(6)] + [(15.0, 1.0, 13.25, 2.75)]      # bar 3: sticks, then hurries
    q = 28 + 2.5                                                                              # bar 7: the fill gets stuck in smaller and smaller bites
    for ln, k in ((.25, 2), (.125, 4), (.0625, 8)):
        for i in range(k):
            cuts.append((q, ln, 30.0, 1.0, .8 - .05 * len(cuts) / 2))
            q += ln
    cuts += [(37 + i, 1.0, 36.0, 1.0) for i in range(2)] + [(39, .5, 36.0, 1.0), (39.5, .5, 37.0, 6.0)]     # bar 9: the same beat again, and again
    cuts += [(45, .25, 44.75, 1.0), (45.25, .25, 44.75, 1.0)]
    s.cuts = cuts
    s.gaps = [(45.5, 1.75)]
    s.cuts += [(47.25, .75, 45.0, 4.0)]
    o = s.over
    for i in range(6):                      # dots going round
        o.hit(3, 1 + i * .25, 'tick', .35 + .04 * i, f=1500 + 170 * i, pan=math.sin(i) * .5)
    for i in range(4):
        o.hit(11, 1.5 + i * .5, 'tick', .45, f=(2100, 1700)[i % 2], pan=(-.3, .3)[i % 2])
    o.hit(11, 2.5, 'ding', 1.0, notes=('Ab5', 'C6', 'F6'), gap=.12, ring=.9, gain=4)
    return s


def sting():
    """Start-up: three soft tones, a big chord, one stutter."""
    s = Tape('buffer', bpm=BPM, beats=4, seconds=1.5, key=KEY, lufs=-12.5)
    s.space(main='plate')
    b = s.track('bell', 'dxbell', level=0, rev=.3)
    b.seq(0, 'F5/.25! Ab5/.25 C6/.25 r/.25 F6+C6/1!', .95)
    e = s.track('epiano', 'epiano', level=-3, rev=.25, fx=[chorus(.8, .003)])
    e.note(0, 1, ['Db3', 'Ab3', 'F4', 'C5', 'Eb5'], 1.2, .9)
    p = s.track('pad', 'pad', level=-6, rev=.3, cut=2200, a=.03, r=.3)
    p.note(0, 1, ['Db4', 'F4', 'Ab4', 'C5'], 1.1, .9)
    q = s.track('bass', 'synth_bass', level=-3, rev=0, cut=400)
    q.note(0, 1, 'Db2', 1.1, 1)
    d = s.drums(level=-3, rev=.15)
    d.hit(0, 1, 'k', 1).hit(0, 1, 'snare_80s', .9)
    s.cuts = [(1 + i * .125, .125, 1.0, 1.0) for i in range(1, 4)]
    return s


def react():
    """Sorry chord, click, a grain falls."""
    s = Song('buffer', bpm=BPM, beats=4, seconds=.75, key=KEY, lufs=-14)
    s.space(main='studio')
    d = s.drums(level=0, rev=.12, human=(0, 0))
    d.hit(0, 0, 'oops', 1).hit(0, .66, 'tick', .9, f=1250, gain=4).hit(0, .74, 'tick', .7, f=900, gain=4)
    return s
