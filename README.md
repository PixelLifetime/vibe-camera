# Vibe Camera

A phone web app: point the camera at someone, and their face gets a funny 3D filter that fits their expression, with music
for that vibe. 16 vibes, up to five people at once, photos and clips with sound. Everything runs on the phone; no picture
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
A camera needs a secure address: `localhost` or `https`. Add `?debug` for speeds, expression bars and scores,
`?delegate=cpu` or `?delegate=gpu` to choose what tracks the face.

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

## Put it online
`dist/` works from any folder of any static https host. For GitHub Pages: push `dist/` to a branch called `gh-pages`,
then choose that branch under Settings, Pages. `tools/deploy.sh` does the push.

## Credits
Full license texts are in `public/licenses`. Face tracking: MediaPipe Tasks Vision and its face model, Apache 2.0. Drawing: three.js, MIT. Fonts: Unbounded and Onest, SIL OFL.
Filters, songs, icons and sounds are our own. Test people (not shipped): Microsoft Rocketbox, MIT.
