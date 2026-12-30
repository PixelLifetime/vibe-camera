# Vibe Camera

A phone web app: point the camera at someone, and their face gets a funny 3D filter that fits their expression, with music
for that vibe. 50 vibes, up to five people at once, photos and clips with sound. Everything runs on the phone; no picture
leaves it unless you share one.

The app contacts only the address it is loaded from. MediaPipe, the face tracking library, normally reports its speed and use
to Google; `tools/quiet-tracker.ts` takes that out of the build, and the build stops if it ever comes back. Whoever hosts the
app (GitHub, for GitHub Pages) can see that someone loaded it, as with any website.

## Run
```
npm install
npm run dev        # http://localhost:5199
npm run build      # finished app in dist/, plain files for any https host
npm run preview    # serves dist/
```
A camera needs a secure address: `localhost` or `https`. Add `?debug` for speeds, expression bars and scores.

## Ways to find faces
Phones differ. On one recent phone, tracking on the graphics chip failed after a few pictures, while the processor worked. So the
app has four ways, in `src/core/engine.ts`: the processor, the graphics chip, the processor with plain pixels, and the
processor without a second thread. The start screen and the trouble screen have a switch:

- **Auto** starts on the processor. Only where that is slow does it try the graphics chip, on a picture with a known face.
- **Faster** starts on the graphics chip.
- **Safer** starts on the processor and keeps the graphics chip for last.

Whichever is chosen, a way that fails, hangs or gives wrong points is replaced while the camera picture goes on. An address
wins over the switch: `?find=cpu`, `gpu`, `plain`, `page` or `auto` (`?delegate=cpu` and `gpu` still work). To see a
breakdown on purpose, open for example `?debug&find=gpu&fault=gpu:hang:5`; `src/core/fault.ts` lists the kinds.

`node tools/e2e.mjs` runs the app in Chromium with a film as its camera and breaks the tracking in each of these ways.
`tools/safari-engine.py` runs it in WebKit, the engine of Safari. An iPhone needs iOS 16.4 or newer.

## Where things are
| Folder | What |
|---|---|
| `src/core` | face tracking (MediaPipe, in a worker), head pose, expressions, drawing |
| `src/kit` | shared art tools: materials, shapes, particles, ribbons, face paint |
| `src/vibes` | one file per vibe; `VIBES.md` says how to make another |
| `src/match.ts` | which expression leads to which vibe: a table of weights |
| `src/director.ts` | who gets what, when it changes, who leads the music |
| `src/music`, `music/` | the player, and the songs as Python code with our own synthesizer |
| `src/text.ts` | all words of the app, ready for a second language |
| `src/ui`, `src/capture.ts`, `src/camera.ts` | screens, photo and clip, camera |
| `tools` | pictures of vibes on test people, end-to-end test, icons, offline copy |

## Who gets which vibe
`src/match.ts` scores every vibe against the expression and picks mostly by luck among the dozen that suit it best. A vibe that
was seen in this run of the app comes back by itself only after all the others had their turn; then a new round begins, and the
last ones shown wait longest. Vibes picked by hand count as seen too. `node tools/round-check.mjs` plays hundreds of evenings to
prove it, and `node tools/e2e.mjs --only all` rolls through all of them in the finished app.

## Put it online
`dist/` works from any folder of any static https host. For GitHub Pages: push `dist/` to a branch called `gh-pages`,
then choose that branch under Settings, Pages. `tools/deploy.sh` does the push.
The earlier sites are kept in the branches `site-40-vibes` and `site-16-vibes`; to go back to one:
`git push origin +origin/site-40-vibes:refs/heads/gh-pages`.

## Credits
The app shows them on its start screen, with the full license texts from `public/licenses`. Face tracking: MediaPipe Tasks Vision and its face model, Apache 2.0. Drawing: three.js, MIT. Fonts: Unbounded and Onest, SIL OFL.
Filters, songs, icons and sounds are our own. Test people: Microsoft Rocketbox, MIT; one small picture of one of them ships with the app, to check the face tracking.
