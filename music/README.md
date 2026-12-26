# Vibe Camera music

Loops, stings and reacts, composed in Python and synthesised from scratch. No samples, no known tunes.

```
kit.py            instruments, drums, effects, Song/Track, mastering, export
songs/<id>.py     one song: loop(), sting(), react(), each returns a Song
build.py          python3 build.py [id ...]      render, encode, merge into public/music/songs.json (safe in parallel)
                  python3 build.py --shots id    only sting + react, a few seconds
check.py          python3 check.py id            measurements, harmony, masking, picture in /home/user/vibe-test/music/<id>.png
                  python3 check.py --harmony id  notes only, instant: run it while you compose
                  python3 check.py --kit [name]  tuning, attack, brightness of instruments
```

A loop takes 25 to 60 s to build on the shared machine. Use one process each. Do not edit `kit.py` from a song: write a local function in the
song file and register it with `@inst`, `@phrase_inst` or `@sound` (they work from there too).

## Files the app reads
`<id>.ogg` / `<id>.m4a` hold `[last 0.25 s] + [loop] + [first 0.25 s]`. Play from `loopStart`, loop between `loopStart` and `loopEnd`
(seconds, in `songs.json`). A decoder that shifts the audio by some milliseconds still loops cleanly, thanks to the padding.
Bar n starts at `loopStart + n * beatsPerBar * 60 / bpm`. `sections` gives the bar where each part starts, for visuals.
Stings are in the song's key and on its opening chord, so they can sound on top of the first bar.

## A song, annotated
```python
from kit import *

def loop():
    s = Song('demo', bpm=120, beats=4, bars=16, key='A minor', title='Demo', swing=.56, swing_unit=.25)  # light 16th swing
    s.space(main='plate', room='room')         # reverbs: booth room studio plate spring hall cathedral space
    s.delay(time=.75, fb=.35)                  # ping-pong echo, time in beats
    s.section(0, 'A'); s.section(8, 'B')
    ch = s.harmony('Am7 | Fmaj7 | Dm7 | E7 ' + '| Am7 | Fmaj7 | Dm7 | E7' * 3)  # used by the checker and by you

    lead = s.track('lead', 'lead_synth', level=0, rev=.2, dly=.25, role='lead', shape='square', cut=3000)
    hook = '''A4/.5! C5 ~E5 D5* r/.5 E5/.5 G5/1! | F5/.5 E5 C5/1 A4/1.5 r/.5 |
              D5/.5! F5 ~A5 G5* r/.5 F5/.5 E5/1 | (D#5)E5/1.5! D5/.5 B4/1 G#4/1'''
    for bar in (0, 4, 8, 12):
        lead.seq(bar, hook, vel=.8, tr=12 if bar == 12 else 0)   # a real song changes more than this

    keys, v = s.track('keys', 'epiano', level=-8, pan=-.2, rev=.2, fx=[chorus()]), None
    for bar, beat, c, beats in ch:
        v = chord(c, 'C4', prev=v, n=4)        # voicing near C4, led smoothly from the last one
        keys.note(bar, beat, v, beats * .9, .6)
        keys.note(bar, beat + 2.5, v, .4, .45)

    bass = s.track('bass', 'electric_bass', level=-2, rev=0, role='bass', duck=.35)   # pumps with every 'k'
    for bar, beat, c, beats in ch:
        r = bassnote(c, 'A1')
        for q, p, vel in ((0, r, .9), (1.5, r + 12, .6), (2, r, .8), (3.5, r + 7, .65)):
            bass.note(bar, q, p, .45, vel)

    d = s.drums(level=-1)
    d.voice('k', 'kick_house').voice('h', gain=-1, pan=.25)
    d.pat(0, 8, k='x...x...x...x...', s='....X.......X..g', h='xoxoxoxoxoxoxoxo')   # 8 times
    d.pat(7, 1, s='....X.....xxoxXX')                                              # fill on top
    d.hit(8, 0, 'c', .8)
    return s

def sting():  s = Song('demo', bpm=120, seconds=1.4, key='A minor', lufs=-12.5); ...; return s
def react():  s = Song('demo', bpm=120, seconds=.8, key='A minor', lufs=-14); ...; return s
```

### Text notation (`track.seq(bar, text, vel, tr=semitones, dyn=(from, to))`)
`D5/1.5` pitch / beats (the length is kept until changed), `r/1` rest, `D4+F4+A4/2` chord, `|` checks that the bar is full.
Prefix: `~` slur from the previous note (glides on strings, winds, leads), `(C#5 E5)` grace notes.
Suffix: `!` accent, `,` soft, `*` staccato, `_` full length, `%` trill, `^` fall-off. Order: `~(C#5)D5/1!*`.
Bars and beats count from 0. `step('A4', 2, 'A minor')` moves by scale steps. `scale()`, `chord()`, `bassnote()`, `hz()`, `name()` help.

### Levels
`level` is loudness while the part plays, in dB against a lead at 0: the kit measures the stem after its effects, so instruments and
effects can be swapped without touching the mix. Good starting points: lead 0, drums -1 (dance) to -6, bass -2, chords -7 to -9,
pads -10 to -12, sparkle -9, textures -18 or less. `auto([(bar, dB), ...])` rides the level. `rev`/`dly` are wet amounts (0 to about .5).

### Track options
`pan`, `rev`, `space='main'|'room'|your name`, `dly`, `fx=[...]`, `duck=0..1`, `double=True` (two takes, hard left and right),
`human=(ms, velocity spread)`, `early=` seconds (slow instruments are already moved early so that they sound on the beat),
`role='lead'|'bass'|...` (the checker looks harder at leads and basses), and any parameter of the instrument.
Parameters can also be given per note or per `seq`.

## Instruments (sounding range that works)
| kind | names |
|---|---|
| plucked | `guitar_nylon` `guitar_steel` `guitar_clean` (funk chops: short notes) `guitar_twang` (add `tremolo()`, spring) `bandura` `harp` (both ring on) `ukulele` `pizzicato` `harpsichord` (stop4=0..1) `clav` |
| guitar amp | `dist_guitar` with `fx=[amp(14)]`, power chords `C5`-style, `double=True` |
| bass | `upright_bass` `electric_bass` (tone=1.5 brighter) `slap_bass` `synth_bass` (shape, cut, env, decay, sub) `tuba` |
| keys, bars | `piano` `epiano` (bark, trem) `music_box` `celesta` `glockenspiel` `xylophone` (C5 to C7) `vibraphone` `marimba` `kalimba` `glass` `tubular_bell` `church_bell` |
| organ | `pipe_organ` stops = flute, principal, full, reed |
| synth | `pad` (cut, env, a, r, air) `supersaw` `pluck_synth` `lead_synth` (glide, vib, shape) shapes: saw square pulse25 tri reed glottal or a tuple of harmonics |
| bowed* | `fiddle` (quick, folky) `violin` `cello` `strings` (section; short=True for spiccato) |
| winds* | `flute` `sopilka` (A4 to E6) `pan_flute` `whistle` (human) `muted_trumpet` `trumpet` `brass` (section stabs) `low_brass` `accordion` (musette=cents) |
| voices, odd* | `choir` (vowel a o u e i, male=True) `vox_lead` `theremin` `kazoo` |
| drums with pitch | `timpani` |

\* phrase instruments: slurred notes (`~`) become one breath or bow with glides; notes without `~` are separate strokes.

## Drum and effect sounds (`d.hit(bar, beat, name, vel, pan=, gain=, end=)`, or in `pat`)
Short names in `pat`: `k` kick `s` snare `h` hat `o` hat_open `r` ride `c` crash `x` clap `t` tom `m` tambourine `b` bubon `w` woodblock.
`d.voice('s', 'snare_80s', gain=-1, pan=.1, ...)` changes a voice or adds a new key.
kick kick_house kick_808 snare snare_80s snare_trap rim hat hat_open ride crash splash tom tom_80s conga clap claps_crowd snap stomp
taiko taiko_rim tambourine bubon shaker sleigh cowbell triangle woodblock brush_hit brush_swirl.
Effects: riser whoosh reverse_cymbal (use `end=True`: it then ends on that beat) impact wings creak thunder laser sparkle bubbles
fire_breath squeak vinyl_scratch. Put effects in a second kit: `s.drums('fx', level=-12, role='fx')`. Beds: `s.bed('rain', rain, level=-26)`, `vinyl`, `wind`.
The `k` hits of kits with role `drums` drive `duck`.

## Track effects
`eq((Hz, dB, Q), hpf=, lpf=, tilt=)` `drive(amount, mix)` `amp(gain)` `chorus()` `tremolo(rate, depth, stereo)` `wah()` `comp()` `widen()`.
Master: `s.master(thr, ratio, drive, eq=((Hz, dB, Q),), tilt=)`. Loudness (-14 LUFS), limiting and loop wrapping are automatic.

## Tips learned
- Compose first, with `check.py --harmony id` (instant). It lists semitone rubs on beats. Rubs that last a passing eighth are fine;
  fix the ones where a chord instrument holds the note that the tune avoids, and notes still sounding after a chord change.
- Then render, run `check.py id` and read three things: *heard* (a lead under .55 is masked: thin the chords out or move them to another
  octave before you turn the lead up), *octaves* (2k and 4k more than 4 dB under the guide sounds dull, 250 to 500 more than 4 dB over sounds
  boxy, 4k and 8k over the guide sounds harsh on a phone) and *loudness by bars* (parts should differ by 1 to 2.5 LU, not 0 and not 5).
- Look at the picture: a horizontal line that runs through the whole song is a drone you did not intend (a drum tuned to one pitch, a pad
  that never moves). Dark columns are rests, good. A wall of orange is an arrangement with too many parts.
- The tune starts on the first beat of bar 0. No intro. The last bar should pull into bar 0: a dominant chord, a fill, a run, a riser with `end=True`
  at bar 0 (it wraps to the end of the loop).
- One idea per part. Two bars of tune, then an answer by another instrument, is more fun than eight bars of tune. Leave a hole for a joke.
- Change something every 4 bars: octave, counter-line, drum pattern, bass rhythm. Repeat the hook, but never with the same arrangement.
- Accents make groove: vary velocities by place in the bar (`!`, `,`, `X x o g`), keep the kick steady and the ghosts soft, make short notes short (`*`).
- Bass under about 80 Hz is silent on a phone. Notes from E1 up are fine because the bass sounds carry harmonics, but the line should still
  read when you play it an octave up. `drive(1.6, .5)` helps.
- Ringing instruments (`bandura`, `harp`, bells) blur fast chord changes: pass `ring=False, rel=.3` in busy places.
- Keep reverb short in fast songs (`studio`, `room`), long only under slow ones. Bass and kick get none.
- Harmony of a long held note against `maj7`/`9` chords is flagged only when it is not in the chord symbol: write the symbol you mean.
- Percussion loudness is already equalised. If a drum disappears, change its `gain` in `voice()`, not the velocity (that also makes it duller).
