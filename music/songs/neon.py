"""Neon Driver: night, rain on chrome, a visor with opinions.
A  big lead hook over a galloping bass   A2  octave layer, busier arp   B  drums thin out, glass melody   C  harmonised lead, tom fill home
"""
from kit import *

KEY = 'F# minor'
A = 'F#m | A/E | D | E'
B = 'Bm7 | C#m7 | Dmaj7 | E'
C = 'Bm7 | C#m7 | D | C#7sus4 C#7'

HOOK = '''F#5/1.5! E5/1.5 C#5/1 | ~B4/.5 C#5/1 A4/.5* r/.5 E4/.5 A4/.5 B4/.5 |
          C#5/1.5! ~D5/.5 ~C#5/.5 B4/.5 A4/1 | B4/2.5_ r/.5 A4/.5* B4/.5*'''
HOOK2 = '''F#5/1.5! E5/1.5 C#5/1 | ~E5/.5 C#5/1 B4/.5 A4/1.5 E5/.5 |
          F#5/1.5! ~G#5/.5 ~A5/1.5 ~F#5/.5 | G#5/2.5!_ ~F#5/.25 ~E5/.25 B4/.5* C#5/.5*'''
BRIDGE = '''r/.5 D5/.5 F#5/.5 A5/1! ~F#5/.5 E5/1 | r/.5 C#5/.5 E5/.5 G#5/1! ~E5/.5 C#5/1 |
            r/.5 D5/.5 F#5/.5 C#6/1! ~A5/.5 F#5/1 | G#5/1.5! B5/1.5 E5/1'''
CLIMAX = '''B5/1.5! A5/1.5 F#5/1 | G#5/1.5! ~E5/1 ~C#5/.5 E5/1 | F#5/1! ~G#5/.5 A5/1.5! ~G#5/.5 ~F#5/.5 | F#5/2!_ ~E#5/1.5 r/.5'''.replace('E#5', 'F5')


def loop():
    s = Song('neon', bpm=100, beats=4, bars=16, key=KEY, title='Neon Driver')
    s.space(main='plate', room='studio')
    s.delay(time=.75, fb=.42, lpf=3400)
    s.master(thr=-17, ratio=2.0, drive=1.25, eq=((280, -1.5, .9), (3500, 2.0, .7)))
    for b, n_ in ((0, 'A'), (4, 'A2'), (8, 'B'), (12, 'C')):
        s.section(b, n_)
    h1, h2, h3, h4 = s.harmony(A, 0), s.harmony(A, 4), s.harmony(B, 8), s.harmony(C, 12)

    lead = s.track('lead', 'lead_synth', level=0, rev=.20, dly=.24, role='lead', shape='saw', cut=3600, env=1.1, voices=3, spread=11,
                   glide=.05, vib=16, fx=[eq((1400, 2, .8), hpf=200)])
    high = s.track('high', 'lead_synth', level=-6, pan=.2, rev=.3, dly=.2, shape='square', cut=2200, env=.8, voices=2, spread=8, glide=.05, vib=12)
    bell = s.track('glass', 'glass', level=-1, pan=-.1, rev=.35, dly=.4, role='lead')
    warm = s.track('warm', 'lead_synth', level=-4, rev=.25, dly=.15, shape='tri', cut=2600, vib=12, glide=.04)
    pad_ = s.track('pad', 'pad', level=-10, rev=.25, duck=.55, cut=1500, env=1.3, a=.12, r=.35, voices=6, spread=15, fx=[chorus(.5)])
    stab = s.track('stab', 'supersaw', level=-9, rev=.25, duck=.3, cut=4200, d=.25, s=.25, r=.12, spread=20)
    arp = s.track('arp', 'pluck_synth', level=-7, pan=-.15, rev=.18, dly=.25, duck=.35, cut=800, env=3.0, decay=.13, res=1.6, fx=[widen(12, .6)])
    bass = s.track('bass', 'synth_bass', level=-1.5, rev=0, role='bass', duck=.45, cut=520, env=2.5, decay=.11, sub=.45)
    s.bed('rain', rain, level=-20)
    d = s.drums(level=0, rev=.10, space='room')
    d.voice('k', 'kick_house', gain=0, decay=.14).voice('s', 'snare_80s', gain=0).voice('h', gain=1, pan=.25).voice('o', gain=0, pan=.25, decay=.12)
    d.voice('x', gain=-3).voice('q', 'tom_80s', gain=0, pan=-.4, f=165).voice('w', 'tom_80s', gain=0, pan=0, f=125).voice('e', 'tom_80s', gain=0, pan=.4, f=92)
    d.voice('m', gain=1, pan=-.35)
    fx_ = s.drums('fx', level=-13, rev=.3, role='fx')

    # leads
    lead.seq(0, HOOK, .8)
    lead.seq(4, HOOK2, .88)
    high.seq(4, HOOK2, .7, tr=12)
    bell.seq(8, BRIDGE, .8)
    warm.seq(8, BRIDGE, .65, tr=-12)
    lead.seq(12, CLIMAX, .95)
    high.seq(12, '''F#5/1.5! F#5/1.5 D5/1 | E5/1.5! ~C#5/1 ~G#4/.5 C#5/1 | D5/1! ~E5/.5 F#5/1.5! ~E5/.5 ~D5/.5 | C#5/2!_ ~C#5/1.5 r/.5''', .85)

    # pads and stabs
    prev = None
    for bar_, beat, c, dur in h1 + h2 + h3 + h4:
        prev = chord(c, 'A3', prev)
        pad_.note(bar_, beat, prev, dur * .98, .75 if bar_ >= 8 else .62)
        if 4 <= bar_ < 8 or bar_ >= 12:
            for q in ((0, 1.5, 3) if dur == 4 else (0, 1.5)):
                stab.note(bar_, beat + q, chord(c, 'E4', None, 3), .28, .85 if q == 0 else .65)

    # arpeggio: three-note cells against the four-beat bar
    for bar_, beat, c, dur in h1 + h2 + h3 + h4:
        r, iv, _ = parse_chord(c)
        v = chord(c, 'C#4', None, 3)
        cell = [v[0], v[1], v[2], v[0] + 12, v[1] + 12, v[2] + 12]
        order = [0, 2, 3, 1, 3, 4] if bar_ < 8 else [0, 3, 2, 4, 3, 5]
        for i in range(int(dur * 4)):
            j = i + int(beat * 4)
            if bar_ < 4 and j % 4 == 3 and bar_ % 2 == 0:
                continue
            arp.note(bar_, beat + i * .25, cell[order[j % 6]], .2, .5 + .28 * (j % 4 == 0) + .14 * (j % 3 == 0) + (.10 if bar_ >= 12 else 0))
    arp.auto([(0, -1), (4, 0), (7.9, 0), (8, 3), (11.9, 2), (12, 0), (16, 0)])

    # bass: gallop, with a walk into the next chord
    gal = [(0, 0, .95), (.5, 0, .62), (.75, 0, .70), (1, 12, .85), (1.5, 0, .62), (1.75, 0, .70), (2, 0, .92), (2.5, 0, .62), (2.75, 12, .78), (3, 0, .80), (3.5, 0, .66), (3.75, 7, .75)]
    allh = h1 + h2 + h3 + h4
    for bar_, beat, c, dur in allh:
        b = bassnote(c, 'D2')
        if 8 <= bar_ < 12:                  # B: long notes and a heartbeat
            for q, o, v in ((0, 0, .9), (1.5, 0, .6), (2.5, 7, .7), (3, 12, .75), (3.5, 7, .6)):
                bass.note(bar_, q, b + o, .9 if q == 0 else .4, v)
            continue
        for q, o, v in gal:
            if q < dur:
                bass.note(bar_, beat + q, b + o, .22, v * (1 if q else 1.05))
    bass.note(3, 3.5, 'G#1', .24, .8).note(7, 3, 'A2', .24, .8).note(7, 3.5, 'G#2', .24, .8)

    # drums
    k1, h_ = 'x.....x.x.......', 'x.o.x.o.x.o.x.oo'
    d.pat(0, 3, k=k1, s='....X.......X...', h=h_)
    d.pat(3, 1, k=k1, s='....X.......X..o', h='x.o.x.o.x.o.x...', o='..............x.')
    d.pat(4, 3, k='x.....x.x.x.....', s='....X.......X...', x='....x.......x...', h='xoxoxoxoxoxoxoxo', m='..x...x...x...x.')
    d.pat(7, 1, k='x.....x.x.......', s='....X...........', q='........xx......', w='..........xx....', e='............XxX.', h='xoxoxoxo........')
    d.pat(8, 4, k='x.......x.......', x='....x.......x...', h='..o...o...o...oo')
    d.pat(11, 1, s='..........ooxxXX', q='............x...', e='..............x.')
    d.pat(12, 3, k='x...x...x...x...', s='....X.......X...', x='....x.......x...', h='xoxoxoxoxoxoxoxo', o='..x...x...x...x.', m='..x...x...x...x.')
    d.pat(15, 1, k='x...x...x.......', s='....X.......XgXX', q='......xx........', w='........xxx.....', e='...........xX.x.', h='xoxoxo..........')
    d.hit(0, 0, 'c', .85, pan=.3).hit(4, 0, 'c', .7, pan=-.3).hit(8, 0, 'c', .75, pan=.3).hit(12, 0, 'c', .9, pan=-.2)
    fx_.hit(12, 0, 'riser', .9, end=True, length=2.4).hit(0, 0, 'riser', .7, end=True, length=1.2).hit(8, 0, 'impact', .8)
    fx_.hit(8, 0, 'whoosh', .8, length=.9, end=True).hit(10, 3, 'laser', .35, pan=.6, f0=1800, f1=240, length=.35)
    return s


def sting():
    """Ignition: sweep, chord, arpeggio up the dashboard."""
    s = Song('neon', bpm=100, beats=4, seconds=1.7, key=KEY, lufs=-12.5)
    s.space(main='plate')
    s.delay(time=.375, fb=.35)
    st = s.track('stab', 'supersaw', level=0, rev=.3, cut=6500, d=.5, s=.45, r=.3)
    st.note(0, .25, ['F#3', 'C#4', 'F#4', 'A4', 'C#5', 'G#5'], 1.3, 1.0)
    b = s.track('bass', 'synth_bass', level=-3, rev=0)
    b.note(0, .25, 'F#1', 1.4, 1.0).note(0, .25, 'F#2', 1.4, .8)
    a = s.track('arp', 'pluck_synth', level=-3, rev=.2, dly=.3, cut=1400, res=1.5)
    for i, p in enumerate(('F#5', 'A5', 'C#6', 'E6', 'G#6', 'C#7')):
        a.note(0, .5 + i * .125, p, .12, .7 + .05 * i)
    d = s.drums(level=-3, rev=.2)
    d.hit(0, .25, 'whoosh', .9, length=.35, end=True).hit(0, .25, 'k', 1).hit(0, .25, 'snare_80s', .9).hit(0, .25, 'c', .7).hit(0, 1.75, 'tom_80s', .8, f=110).hit(0, 2, 'snare_80s', .7)
    return s


def react():
    """The visor blinks: three robot chirps and a zap."""
    s = Song('neon', bpm=100, beats=4, seconds=.95, key=KEY, lufs=-14)
    s.space(main='studio')
    s.delay(time=.1875, fb=.3)
    l = s.track('chirp', 'lead_synth', level=0, rev=.12, dly=.3, shape='square', cut=3800, glide=.03, vib=0, voices=2, spread=6)
    l.seq(0, 'C#6/.125! ~F#6/.125 r/.125 A5/.125! ~C#6/.125 r/.125 F#6/.375! ~C#6/.2', .85)
    d = s.drums(level=-5, rev=.15)
    d.hit(0, .75, 'laser', .8, f0=3000, f1=370, length=.30).hit(0, .75, 'snap', .5)
    return s
