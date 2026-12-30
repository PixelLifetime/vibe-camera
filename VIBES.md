# How to build a vibe

One file, `src/vibes/<id>.ts`, default export of a `VibeDef` (see `src/core/types.ts`). Import everything from `../kit/index.ts`.
Read these first: `src/core/types.ts`, `src/vibes/count.ts` (the finished reference; match or beat its quality), `src/kit/*.ts` (all short).
Its icon is `src/ui/icons/<id>.ts`, its name and line go into `src/text.ts`, its taste in faces into `src/match.ts`, its song into `music/songs/<id>.py`.
Don't change the kit, the core or other vibes. If you need a helper, write it in your own file. If you find a bug in the kit, report it.

## Look at your work
The preview server already runs on port 5199 (if it's down: `nohup tools/serve.sh &`). It plays test clips of 3D people with stored tracking.
- `node tools/shot.mjs --vibe frost --clip ana` gives a sheet of six moments: neutral 0.2 s, smile 0.95, surprise with open mouth 1.8, frown with turned head 2.7, kiss lips 3.6, wink 5.45. Output: `../vibe-test/shots/`. Then Read the picture.
- `--at 0.2,1.8` other moments; `--clip` ana, zoe (big curls), tom (older man), kai (afro, dances), leo (dark skin, dim room), sam (beard, cap), mia (head scarf), gus (glasses, beard), yui (close), duo, trio, five, wide; `--w 1080 --crop 0.1,0.15,0.8,0.5 --cols 1 --at 0.2` a close look; `--pre 0.5 --at 0.1,0.3,0.5` moments of the reveal (it starts `pre` seconds before the first moment).
- `--every 0,2 --out /tmp/x` all frames; check that movement is smooth by tiling some neighbours.
- It prints draw calls, triangles, create time and errors. `npx tsc --noEmit` must stay clean for your file.
Finish by checking ana, kai, leo, gus, mia, zoe and trio.

## Head space
cm; x to the person's left (picture right), y up, z to the camera. `HEAD` has the main places, `onHead()` a point on the skull, `headShell()` a shell for hair, caps and hat insides, `mark()` a live landmark. The camera is at the origin looking along -z; a face is typically 40 to 70 cm away, so props close to the camera grow quickly.
A hidden head shape (skull, face, neck) hides what is behind the head. Bodies are not known, so things behind the shoulders will show in front of them: design around it.
Groups: `head` (turns with the head), `torso` (collars, shoulders; turns a little), `air` (follows the place only), `world` (stays put; camera space).

## What makes one good
1. **A strong silhouette with one clear joke.** Readable in half a second on a phone across a party table. One hero prop, big, plus two or three supporting things. Not clutter.
2. **It sits on the head.** Right size, thickness, a brim or rim with a shadow on the forehead (`paint.shadeTop`), hair hidden where it should be, props that react to head turns with lag (`Wobble`, `Spring`, `Ribbon`).
3. **Rich surfaces.** Real materials (cloth fuzz, gold, glass, ice), colour variation, wear, stitching, small irregularities, baked shading in vertex colours. No plain default spheres and cones.
4. **It lives.** Idle movement, movement on the beat (`beat.pulse`, `beat.pos`), blinking eyes on any creature, particles with different sizes and depths, some in front of the face and most behind or beside it. The face itself stays visible: never cover eyes, nose and mouth for long, and keep the middle of the face free of particles.
5. **It answers the face.** At least three reactions: open mouth (the big one, `f.on.mouthOpen` and `f.expr.mouthOpen`), brows, smile, wink, kiss, head tilt or nod. A creature copying the person's expression is always funny.
6. **The picture belongs to it.** `grade` for colour and mood, an `Overlay` for light, `FacePaint` for skin, brows, cheeks. The skin must keep looking like real skin.
7. **A reveal with a beat.** Things arrive one after another within the first second, with overshoot (`pop(reveal, at, len)`), and leave the same way as `reveal` goes back to 0. At reveal 0 nothing may be visible.

## Kindness
The props are the joke, never the person. No slimming, no nose, chin or eye-shape "fixes", nothing about sex, age, ethnicity or body. Paint works on every skin tone: never whiten or darken the skin itself; use hue, light and make-up with its own colour. Beards, glasses and head scarves stay fine.

## Original
Our own design in every part. If it starts to look like a known film, game, anime or brand character, change shape, colours and emblem until it doesn't. No logos, no real names, no text apart from what your brief asks for.

## Phone budget (mid-range Android)
Up to about 45k triangles, 25 draw calls, 250 particles (times `detail`), a few canvas textures of up to 1024 (prefer 512 and 256), at most one overlay with up to 4 noise lookups, `create()` under about 200 ms here. Merge static parts of one material (`merge`, `tint` with vertexColors), use InstancedMesh for repeats, share materials. No per-frame allocation in long loops, no shadows maps, no lights of your own, no transmission materials, no render targets. `update()` must be cheap and work with any dt from 5 to 100 ms.
No Math.random() in shapes: use `rnd` from the context (Math.random is fine in particles).
