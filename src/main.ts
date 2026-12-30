import './core/own-address.ts';
import * as THREE from 'three';
import { Camera, CameraError, type Problem } from './camera.ts';
import { asFile, canShare, ClipRecorder, photo, save, type Shot } from './capture.ts';
import { FaceBook } from './core/faces.ts';
import { measureRoom } from './core/room.ts';
import { damp } from './core/smooth.ts';
import { Stage } from './core/stage.ts';
import { Engine, type WayId } from './core/engine.ts';
import { arrived, DownloadError } from './core/program.ts';
import { Tracker, type TrackResult } from './core/tracker.ts';
import { APPLE, INSTALLED } from './device.ts';
import { Director } from './director.ts';
import { readGlasses, readRoom } from './match.ts';
import { Player } from './music/player.ts';
import { LookAhead } from './lookahead.ts';
import { registerWorker } from './offline.ts';
import { LANG, T, vibeName } from './text.ts';
import { CLIP_MAX, UI } from './ui/app.ts';
import { VIBES, Wardrobe } from './wardrobe.ts';

const BASE = import.meta.env.BASE_URL;
const query = new URLSearchParams(location.search);
const DEBUG = query.has('debug');
declare const __BUILD__: string;
/** Always wait for the tracking, however slow: for test pictures on a computer without graphics. */
const LOCK = query.has('lock');
document.documentElement.lang = LANG;

const canvas = document.getElementById('view') as HTMLCanvasElement;
const player = new Player(BASE);
const camera = new Camera();
const book = new FaceBook();
const clip = new ClipRecorder();
let stage!: Stage, director!: Director, wardrobe!: Wardrobe, tracker: Tracker | null = null;
let state: 'start' | 'opening' | 'live' | 'trouble' = 'start';
/** Stands still: page hidden, or a photo is being looked at. */
let halted = false;

const ui = new UI({
  start: () => { player.start(); void begin(); },
  retry: () => { player.start(); void player.resume(); void begin(); },
  photo: () => { if (state === 'live' && !halted) wantPhoto = true; },
  clipStart: startClip, clipStop: () => void stopClip(),
  flip: () => void flip(),
  mute: () => { player.setMuted(!player.muted); ui.setMuted(player.muted); },
  light: () => void camera.setLight(!camera.light).then(showCamera),
  shuffle: () => { calmDown(); director.free(); director.reroll(); },
  pick: (id) => { calmDown(); if (id === null) { director.free(); director.reroll(); } else { director.reroll(director.lead, id); } },
  tap: (x, y) => { if (clip.active || halted) return; const p = director.at(x, y) ?? director.lead; if (p) { p.pinned = false; director.reroll(p); tapped = true; ui.setTip(null); } },
  share: async (s) => { try { await navigator.share({ files: [asFile(s)], title: T.review.shareText }); return true; } catch (e) { return (e as DOMException).name === 'AbortError'; } },
  save, closeReview: () => { resumeAll(); setTimeout(offerInstall, 900); },
  install: (yes) => { if (yes) void installer?.prompt(); installer = null; try { localStorage.setItem('install-asked', String(Date.now())); } catch { /* private mode */ } },
  finder: (c) => { try { localStorage.setItem('finder', c); } catch { /* private mode */ } if (state === 'start' || state === 'trouble') { trying?.stop(); tracker = null; trackerReady = null; if (state === 'start') loadTracker().catch(() => {}); } },
  listOpen: () => { for (const id of VIBES) void wardrobe.def(id).then(() => ui.tint(id)).catch(() => {}); },
});
try { const f = localStorage.getItem('finder'); if (f === 'fast' || f === 'safe') ui.finder = f; } catch { /* private mode */ }
ui.vibes = VIBES; ui.left = () => director?.match.left ?? VIBES.length; ui.licenses = BASE + 'licenses/'; ui.colors = (id) => wardrobe?.defs.get(id)?.colors ?? ['#ff5a36', '#ffe9b0'];

// ---------------------------------------------------------------- starting
const timing: Record<string, number> = {};
let trackerReady: Promise<void> | null = null;
/** An address that asks for a way (?find=gpu, ?delegate=cpu) wins over the switch. Faults on purpose are for the end-to-end test (?debug&fault=...). */
const ASKED = (query.get('find') ?? query.get('delegate')?.toLowerCase()) as WayId | 'auto' | undefined;
let faults = DEBUG ? query.get('fault') ?? '' : '';
function loadTracker() {
  if (trackerReady) return trackerReady;
  const t = new Tracker(), t0 = performance.now(); trying = t;
  t.onFatal = () => { if (tracker === t) { t.stop(); tracker = null; trackerReady = null; if (state === 'live') fail('tracker'); } };
  return (trackerReady = t.init(BASE, ASKED ?? ({ auto: 'auto', fast: 'gpu', safe: 'cpu' } as const)[ui.finder], faults).then(() => { if (trying !== t) return; tracker = t; timing.tracker = Math.round(performance.now() - t0); }).catch((e) => { if (trying === t) trackerReady = null; throw e; }));
}
/** The last tracker, for its notes when it failed. */
let trying: Tracker | null = null;
async function begin() {
  if (state === 'opening') return; state = 'opening';
  const first = !navigator.serviceWorker?.controller;
  ui.loading(T.loading.camera, 0.08, first);
  try {
    if (!stage) {
      try { stage = new Stage(canvas); } catch (e) { throw new CameraError('unsupported', e); }
      canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); location.reload(); });
      wardrobe = new Wardrobe(stage); Engine.excused = () => wardrobe.busy; director = new Director(stage, book, player, wardrobe); director.onReveal = revealed;
      director.readGlasses = (f) => { try { return readGlasses(camera.video, f, camera.video.videoWidth, camera.video.videoHeight, camera.mirror); } catch { return 0; } };
      if ((navigator.hardwareConcurrency ?? 8) <= 4 || ((navigator as any).deviceMemory ?? 8) <= 3) wardrobe.detail = 0.6;
    }
    const t0 = performance.now(), loading = loadTracker(); loading.catch(() => {});
    await camera.open(); timing.camera = Math.round(performance.now() - t0);
    let k = 0;
    const progress = () => { const a = arrived(); if (a >= 1) k += (1 - k) * 0.06; ui.loading(a < 1 ? T.loading.tracker : T.loading.trying, 0.12 + a * 0.63 + k * 0.23, first); };
    progress(); const creep = setInterval(progress, 200);
    try { await loading; } catch (e) { throw new CameraError(e instanceof DownloadError ? 'download' : 'tracker', e); } finally { clearInterval(creep); }
    resize(); shape(); state = 'live'; halted = false; ui.startLive(); ui.setMuted(player.muted); showCamera();
    last = performance.now(); lonely = 0; startLoop(); void keepAwake();
    void afterStart();
  } catch (e) { console.warn(e); fail(e instanceof CameraError ? e.problem : 'unsupported'); }
}
function fail(p: Problem) { state = 'trouble'; stopLoop(); if (clip.active) void clip.stop(''); camera.close(); player.stop(); void player.pause(); ui.trouble(p, p === 'tracker' ? smallPrint() : ''); }
/** For a screenshot: what this phone is and what went wrong, with nothing about the person. */
function smallPrint() {
  const v = camera.size, ua = navigator.userAgent, L = [`Version ${__BUILD__}`, `Graphics: ${stage?.chip ?? 'none'}`, `Browser: ${(ua.match(/(Chrome|Firefox|Version|SamsungBrowser)\/[\d]+/g) ?? [ua.slice(0, 60)]).join(' ')}, ${ua.match(/Android \d+|iPhone OS \d+|Windows|Mac OS X|Linux/)?.[0] ?? ''}`, `Camera: ${v[0]} x ${v[1]}`];
  return [...L, ...(trying?.notes.slice(-4) ?? [])].join('\n');
}
/** Quiet work once the camera runs: the rest of the vibes, their songs, and the offline copy. */
async function afterStart() {
  await new Promise((ok) => setTimeout(ok, 2500));
  for (const id of VIBES) { await wardrobe.def(id).catch(() => {}); await new Promise((ok) => setTimeout(ok, 60)); }
  cacheRest();
}
const { cacheRest } = registerWorker(() => state === 'start', player.ext);

// ---------------------------------------------------------------- picture and tracking
/** Three copies of the camera picture take turns: one on screen, one at the detector, one free. */
interface Slot { tex: THREE.Texture; id: number; busy: boolean; at: number }
const slots: Slot[] = Array.from({ length: 3 }, () => {
  const tex = new THREE.Texture(camera.video as unknown as HTMLImageElement);
  tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = false; tex.colorSpace = THREE.NoColorSpace;
  // three.js then uploads the video's current frame, and only when it is told to.
  Object.assign(tex, { isVideoTexture: true, update() {} });
  return { tex, id: 0, busy: false, at: 0 };
});
let shown: Slot | null = null, frameId = 0, fresh = false, sentAt = 0, lastSeenAt = 0, lonely = 0, answeredAt = 0;
/** Locked: each picture waits for its own tracking, so filters sit perfectly. Off when detection is too slow for that. */
let locked = true;
/** No answer for a while: the picture goes on without one, and the filters fade instead of standing beside the face. */
let stale = false;
const ahead = new LookAhead();
function upload(s: Slot) { s.tex.needsUpdate = true; stage.renderer.initTexture(s.tex); s.at = performance.now(); }
let shows = 0;
function put(s: Slot) { shown = s; shows++; stage.showFrame(s.tex); }

function takeFrame(now: number) {
  if (!fresh) return;
  const empty = lonely > 0.6, pause = empty ? (lonely > 5 ? 260 : 120) : 0, detect = !!tracker && !tracker.busy && now - sentAt >= pause, show = !locked || empty || stale || !shown;
  if (!detect && !show) return;
  fresh = false;
  const s = slots.find((x) => !x.busy && x !== shown); if (!s) return;
  upload(s);
  if (show) put(s);
  if (!detect) return;
  const id = (s.id = ++frameId), asked = tracker!.send(camera.video, id, camera.mirror); if (!asked) return;
  s.busy = true; sentAt = now;
  void asked.then((r) => { if (s.id !== id) return; s.busy = false; if (r) seen(r, s); });
}
function seen(r: TrackResult, s: Slot) {
  if (state !== 'live') return;
  const at = s.at, dt = lastSeenAt ? Math.min(0.5, (at - lastSeenAt) / 1000) : 0.033; lastSeenAt = at; answeredAt = performance.now();
  if (stale) { stale = false; book.list.forEach((f) => { f.gone = Math.max(f.gone, 0.5); }); }
  ahead.restore(book.list);
  book.update(r.faces, r.w, r.h, dt);
  ahead.measured(book.list, at);
  if (r.faces.length) lonely = 0;
  const rate = LOCK ? 0 : tracker?.avg ?? 0; if (locked && rate > 70) locked = false; else if (!locked && rate < 52) locked = true;
  if (locked && r.faces.length) put(s);
  stats.results++;
}
/** Runs with each drawn picture, answers or not. */
function waitForAnswers(now: number, dt: number) {
  const patience = Math.max(350, Math.min(1000, (tracker?.avg ?? 0) * 5));
  if (!LOCK && now - answeredAt > patience && now - startedAt > patience && lonely < 0.6) stale = true;
  if (stale) for (const f of book.list) { f.gone += dt; f.clearEvents(); }
}
function look() {
  const v = camera.video, f = director.lead?.face, w = v.videoWidth, h = v.videoHeight; if (!w) return;
  // The light on the props follows the picture; the vibe's choice looks only at the room around the people.
  const m = measureRoom(v, f && { cx: camera.mirror ? 1 - f.cx : f.cx, cy: f.cy, size: f.size }, w / h); if (camera.mirror) m.side = -m.side;
  stage.room = m; director.room = readRoom(v, book.list, w / h, camera.mirror);
}

// ---------------------------------------------------------------- the loop
let raf = 0, vfc = 0, last = 0, startedAt = 0, clock = 0, lookT = 9, wantPhoto = false, tapped = false, liveFor = 0, reveals = 0;
const stats = { frames: 0, results: 0, t: 0, fps: 0, rps: 0, draw: 0 };
function onVideoFrame() { fresh = true; if (state === 'live') vfc = camera.video.requestVideoFrameCallback(onVideoFrame); }
function startLoop() {
  stopLoop(); raf = requestAnimationFrame(tick); startedAt = answeredAt = performance.now(); stale = false;
  if ('requestVideoFrameCallback' in camera.video) vfc = camera.video.requestVideoFrameCallback(onVideoFrame);
}
function stopLoop() { cancelAnimationFrame(raf); if (vfc) camera.video.cancelVideoFrameCallback?.(vfc); raf = vfc = 0; }
function tick(now: number) {
  raf = requestAnimationFrame(tick);
  if (halted) { last = now; return; }
  let dt = (now - last) / 1000;
  const nobody = book.list.length === 0;
  if (nobody && lonely > 5 && dt < 0.062) return;       // nobody for a while: about 15 pictures a second
  if (slow && dt < 0.03) return;                        // a phone that can't hold 60 gets a steady 30
  last = now; dt = Math.min(0.1, Math.max(0.001, dt)); clock += dt; liveFor += dt;
  if (!vfc) fresh = true;
  lonely += dt;
  waitForAnswers(now, dt);
  takeFrame(now);
  book.tick(dt, 2.5);
  if (!locked) ahead.apply(book.list, now); else ahead.restore(book.list);
  if ((lookT += dt) > 0.45 && shown) { lookT = 0; look(); }
  director.update(dt);
  const beat = director.beat();
  const t0 = performance.now();
  stage.update(dt, clock, beat);
  for (const f of book.list) f.clearEvents();
  if (shown) stage.render();
  if (wantPhoto && shown) { wantPhoto = false; void takePhoto(); }
  stats.draw = damp(stats.draw, performance.now() - t0, 3, dt);
  overlayUI(dt);
  pace(dt, nobody);
  if (DEBUG) debug(dt);
}
function overlayUI(dt: number) {
  const W = innerWidth, H = innerHeight, alive = new Set<number>();
  for (const p of director.people) {
    alive.add(p.face.id);
    if (p.state === 'show') { ui.burst(p.face.id); continue; }
    if (p.face.gone > 0.3 || clip.active) continue;
    const [x, y] = stage.toCanvas(p.face.cx, p.face.cy), [x2] = stage.toCanvas(p.face.cx + p.face.size / 2, 0);
    ui.mark(p.face.id, x * W, (y - 0.01) * H, Math.max(46, (x2 - x) * W * 1.62), p.state === 'dress' ? 1 : Math.min(1, p.t / p.look), director.people.length > 2 && p !== director.lead ? '' : vibeName(p.spin));
  }
  ui.unmark(alive);
  const l = director.lead, away = book.list.every((f) => f.gone > 0.5);
  ui.copyFace(l && l.face.gone < 0.5 ? l.face.expr : null, clock);
  if (l?.state === 'show') ui.setCurrent(l.vibe, l.pinned);
  ui.nobody(away && lonely > 1.6 && !clip.active, !!tracker?.mending);
  player.hush(away && lonely > 2.2); if (away && lonely > 9 && player.playing && !clip.active) player.stop();
  tips(dt, l?.state === 'show' ? l.t : 0);
  if (clip.active) { ui.recording(clip.seconds); if (clip.seconds >= CLIP_MAX) { ui.dropHold(); void stopClip(); } }
}
/** Drops the resolution when drawing can't keep up, and raises it again when there is room. */
let ratio = 1, top = 1, slow = false, paceT = 0, paceN = 0, good = 0;
function pace(dt: number, nobody: boolean) {
  if (nobody || clip.active || document.hidden) { paceT = paceN = 0; return; }
  paceT += dt; paceN++; if (paceT < 1.4) return;
  const ms = (paceT / paceN) * 1000; paceT = paceN = 0;
  const goal = slow ? 36 : 21;
  if (ms > goal + 1.5) { good = 0; if (ratio > 0.85) { ratio = Math.max(0.8, ratio * 0.84); apply(); } else if (!slow && ms > 24) { slow = true; wardrobe.detail = 0.5; } }
  else if (ms < (slow ? 34.5 : 17.8) && ratio < top && ++good > 6) { good = 0; ratio = Math.min(top, ratio * 1.12); apply(); }
}
/** Even sizes, because video encoders refuse odd ones. */
function apply() { const even = (v: number) => Math.max(2, Math.round((v * ratio) / 2) * 2); stage.setSize(even(innerWidth), even(innerHeight), 1); }
function resize() {
  if (!stage || clip.active) return;
  // The camera gives about 720 x 1280, so far finer drawing would only cost battery.
  top = Math.min(devicePixelRatio || 1, 1.75, Math.sqrt(1_500_000 / (innerWidth * innerHeight))); ratio = ratio === 1 ? top : Math.min(ratio, top); apply();
}
function shape() { const v = camera.video; if (stage && v.videoWidth) { stage.setVideo(v.videoWidth, v.videoHeight, camera.mirror); shown = null; slots.forEach((s) => { s.busy = false; s.id = 0; }); tracker?.forget(); fresh = true; } }
addEventListener('resize', resize); screen.orientation?.addEventListener?.('change', () => setTimeout(resize, 60));
camera.onShape = shape; camera.onLost = () => { if (state === 'live' && !document.hidden) fail('lost'); };

// ---------------------------------------------------------------- moments
function revealed(p: { vibe: string | null }, lead: boolean) { if (p.vibe) { ui.reveal(p.vibe, lead && !clip.active); reveals++; lastReveal = clock; } }
let lastReveal = 0, tipped = 0, tipT = 0;
function tips(dt: number, held: number) {
  if (tipT > 0) { tipT -= dt; if (tipT <= 0) ui.setTip(null); return; }
  if (held < 5.5 || held > 7 || ui.covered || ui.cardUp) return;
  if (tipped === 0 && !tapped) { tipped = 1; tipT = 3.6; ui.setTip(T.live.hintTap); } else if (tipped === 1 && reveals > 1 && ClipRecorder.type) { tipped = 2; tipT = 3.6; ui.setTip(T.live.hintHold); }
}
function calmDown() { ui.setTip(null); tipT = 0; tapped = true; }
function showCamera() { ui.setCamera(camera.canFlip, camera.canLight, camera.light); }
async function flip() {
  if (clip.active) return;
  try { halted = true; await camera.flip(); showCamera(); book.list.forEach((f) => (f.gone = 9)); lonely = 0; } catch (e) { fail(e instanceof CameraError ? e.problem : 'busy'); return; } finally { halted = false; }
  startLoop();
}
async function takePhoto() {
  const s = photo(canvas, director.lead?.vibe ? vibeName(director.lead.vibe) : T.app), vibe = director.lead?.vibe ?? null;
  ui.flash(); navigator.vibrate?.(18);
  try { open(await s, vibe); } catch { ui.setTip(T.review.failed); tipT = 3; }
}
function startClip() {
  if (state !== 'live' || halted) return false;
  if (!ClipRecorder.type) { ui.setTip(T.review.clipUnsupported); tipT = 3.5; return false; }
  const ok = clip.start(canvas, player.stream); if (ok) { director.busy = true; navigator.vibrate?.(25); ui.recording(0); }
  return ok;
}
async function stopClip() {
  if (!clip.active) return;
  const vibe = director.lead?.vibe ?? null;
  // A slip of the finger still gives a usable clip.
  if (clip.seconds < 1) await new Promise((ok) => setTimeout(ok, 1000 - clip.seconds * 1000));
  const s = await clip.stop(vibe ? vibeName(vibe) : T.app); director.busy = false; ui.recording(null); resize();
  if (s) open(s, vibe); else { ui.setTip(T.review.failed); tipT = 3; }
}
let lastShot: Shot | null = null;
function open(s: Shot, vibe: string | null) { lastShot = s; halted = true; player.under(true); ui.review(s, vibe, canShare(s)); }
function resumeAll() { lastShot = null; halted = false; player.under(false); last = answeredAt = performance.now(); }

let installer: { prompt(): Promise<unknown> } | null = null;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installer = e as unknown as typeof installer; });
function offerInstall() {
  if (!(installer || (APPLE && !INSTALLED)) || state !== 'live' || ui.covered || clip.active || reveals < 2 || liveFor < 40) return;
  try { if (Date.now() - Number(localStorage.getItem('install-asked') ?? 0) < 12 * 864e5) return; } catch { return; }
  ui.install(true, !installer);
}

// ---------------------------------------------------------------- battery
let lock: { release(): Promise<void> } | null = null;
async function keepAwake() { try { lock = await (navigator as any).wakeLock?.request('screen'); } catch { lock = null; } }
let sleeping = false;
document.addEventListener('visibilitychange', async () => {
  if (document.hidden) {
    void player.pause(); if (state !== 'live') return;
    if (clip.active) await stopClip();
    sleeping = true; stopLoop(); camera.close(); void lock?.release().catch(() => {}); lock = null;
  } else {
    void player.resume(); if (!sleeping) return; sleeping = false;
    try { await camera.open(); showCamera(); last = performance.now(); lonely = 0; startLoop(); void keepAwake(); } catch (e) { fail(e instanceof CameraError ? e.problem : 'busy'); }
  }
});

// ---------------------------------------------------------------- looking under the bonnet: ?debug
function debug(dt: number) {
  stats.frames++; stats.t += dt; if (stats.t < 0.5) return;
  stats.fps = stats.frames / stats.t; stats.rps = stats.results / stats.t; stats.frames = stats.results = stats.t = 0;
  const f = director.lead?.face, bar = (v: number) => '#'.repeat(Math.round(v * 10)).padEnd(10, '.');
  const L = [`draw ${stats.fps.toFixed(0)}/s ${stats.draw.toFixed(1)} ms  x${ratio.toFixed(2)}${slow ? ' slow' : ''}`, `find ${stats.rps.toFixed(0)}/s ${(tracker?.avg ?? 0).toFixed(0)} ms ${tracker?.way} ${stale ? 'no answer' : locked ? 'locked' : 'live'}`, `video ${camera.video.videoWidth}x${camera.video.videoHeight}  faces ${book.list.length}`, `calls ${stage.renderer.info.render.calls}  tri ${stage.renderer.info.render.triangles}`,
    `room ${Object.entries(director.room).map(([k, v]) => k[0] + k[1] + ' ' + v.toFixed(2)).join(' ')}`];
  if (f) for (const [k, v] of Object.entries(f.expr)) L.push(`${bar(v)} ${k}`);
  for (const s of director.scores.slice(0, 6)) L.push(`${s.total.toFixed(2)} (${s.fit.toFixed(2)}) ${s.id}`);
  ui.debug(L.join('\n'));
}
/** For the end-to-end test only. */
if (DEBUG) (window as any).__app = { hint: () => ui.install(true, true), faults: (f: string) => { faults = f; }, get state() { return { state, halted, timing, faces: book.list.length, people: director?.people.map((p) => ({ id: p.face.id, state: p.state, vibe: p.vibe, reveal: p.rig.reveal, t: p.t })) ?? [], lead: director?.lead?.vibe ?? null, playing: player.playing, audio: { time: player.time, level: player.meterLevel, running: player.running }, shows: shows, mem: stage && { ...stage.renderer.info.memory, programs: stage.renderer.info.programs?.length }, reveals, left: director?.match.left, slots: slots.filter((x) => x.busy).length, find: { ms: tracker?.avg, way: tracker?.way ?? null, stale, notes: trying?.notes, asked: frameId, rps: stats.rps }, draw: { fps: stats.fps, ms: stats.draw, ratio, slow, locked }, scores: director?.scores, traits: director?.traits, clipType: ClipRecorder.type, shot: lastShot && { kind: lastShot.kind, type: lastShot.blob.type, size: lastShot.blob.size, name: lastShot.name } }; }, get director() { return director; }, get shot() { return lastShot; }, wardrobe: () => wardrobe };

ui.start();
// Fetch what the start needs and try it out while the person reads the first screen.
setTimeout(() => { if (!(navigator as any).connection?.saveData) loadTracker().catch(() => {}); }, 600);
