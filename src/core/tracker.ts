import type { Detection } from './detector.ts';
import { Engine, Silent, WAYS, type Picture, type WayId } from './engine.ts';
import { FACE_MIRROR } from './face-data.ts';
import { program } from './program.ts';
import type { RawFace } from './types.ts';

/** Part of the camera frame that the detector looks at, in pixels. */
interface Crop { x: number; y: number; s: number }
export interface TrackResult { id: number; faces: RawFace[]; w: number; h: number; ms: number; delay: number }
declare const __BUILD__: string;

/** What worked on this phone, so that the next start doesn't have to find out again. */
interface Known { key: string; way: WayId; bad: WayId[] }
const KEY = 'face-finder', key = () => `${__BUILD__} ${navigator.userAgent}`;
function recall(): Known | null { try { const k = JSON.parse(localStorage.getItem(KEY) ?? 'null'); return k?.key === key() ? k : null; } catch { return null; } }
function remember(way: WayId, bad: WayId[]) { try { localStorage.setItem(KEY, JSON.stringify({ key: key(), way, bad } satisfies Known)); } catch { /* private mode */ } }

/** Fast enough on the processor not to bother the graphics chip, which has the drawing to do. */
const GOOD = 34;
/** Graphics chips that passed the check and then failed on a real phone. Auto leaves them alone; "Faster" still tries. */
const FAILS_ON = [/Adreno \(TM\) 830/];
function chip() {
  try {
    const gl = document.createElement('canvas').getContext('webgl')!, info = gl.getExtension('WEBGL_debug_renderer_info'), name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    gl.getExtension('WEBGL_lose_context')?.loseContext(); return name;
  } catch { return ''; }
}

/**
 * Sends camera frames to the detector, one at a time. The detector looks at a square: it shrinks its whole input to a
 * tiny picture to find faces, so a square finds people almost twice as far away as the full tall frame does.
 *
 * Phones differ in what they can do. Each way of working is tried on a picture with a known face before it gets the
 * camera, and one that fails, hangs or answers nonsense later is replaced while the camera picture goes on.
 */
export class Tracker {
  private engine: Engine | null = null;
  private faults = '';
  private inFlight = false;
  /** Broke down, and the next way is being tried. */
  mending = false;
  private strikes = 0;
  private falls: { way: WayId; at: number }[] = [];
  private bad = new Set<WayId>();
  private hung = false;
  private crop: Crop | null = null;
  private lost = 0;
  private sweep = 0;
  private size = 512;
  /** Average time per detection, ms. */
  avg = 30;
  /** What happened so far, for the small print on the trouble screen. */
  readonly notes: string[] = [];
  /** No way works any more. */
  onFatal: (message: string) => void = () => {};
  get way(): WayId | null { return this.engine?.way ?? null; }
  get busy() { return this.inFlight || this.mending || !this.engine; }

  async init(base: string, want: WayId | 'auto' = 'auto', faults = '') {
    this.faults = faults;
    const p = await program(base);
    this.make = (way) => new Engine(way, p, this.faults);
    this.check = await loadCheck(base);
    const threads = typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined', known = want === 'auto' ? recall() : null;
    known?.bad.forEach((w) => this.bad.add(w));
    const first = !threads ? 'page' : want !== 'auto' ? want : known?.way ?? 'cpu';
    let best = await this.raise(first, want === 'auto' && !known).catch(() => null);
    if (best && first === 'cpu' && !known && want === 'auto' && best.ms > GOOD && !FAILS_ON.some((x) => x.test(chip()))) {
      const other = await this.raise('gpu', true).catch(() => null);
      if (other && other.ms < best.ms * 0.75) { best.engine.stop(); best = other; } else other?.engine.stop();
    }
    if (this.over) { best?.engine.stop(); throw new Error('Not needed any more'); }
    if (best) this.use(best);
    else if (!(await this.next(first))) {
      try { localStorage.removeItem(KEY); } catch { /* private mode */ }
      throw new Error(this.notes.at(-1) ?? 'No way to find faces works here');
    }
    if (this.over || !this.way) throw new Error('Not needed any more');
    if (want === 'auto') remember(this.way, [...this.bad]);
  }
  private make!: (way: WayId) => Engine;
  private check!: Check;
  private use(b: { engine: Engine; ms: number }) { if (this.over) { b.engine.stop(); return; } this.engine = b.engine; this.avg = b.ms; this.strikes = 0; this.crop = null; }
  private note(way: WayId, what: string) { this.notes.push(`${WAYS[way].name}: ${what}`); console.warn('Face finder,', this.notes.at(-1)); }

  /** Starts one way and tries it on a picture whose answer is known. */
  private async raise(way: WayId, timed = false) {
    const engine = this.make(way), times: number[] = [];
    try {
      await engine.start(way === 'gpu' ? 20000 : 12000);
      // The graphics chip can answer well a few times and then fail, so it gets a longer trial.
      const t0 = performance.now(), most = way === 'gpu' ? 30 : timed ? 9 : 3;
      for (let i = 0; i < most && (i < 3 || performance.now() - t0 < 2500); i++) {
        const r = await engine.run(this.paint(way, this.check.img, { x: 0, y: 0, s: this.check.img.width }, this.check.img.width, this.check.img.height, 512), i ? 5000 : 15000, true), off = this.check.off(r);
        times.push(r.ms);
        if (i && off > 0.03) throw new Error(r.n ? `points off by ${(off * 100).toFixed(0)}%` : 'missed the test face');
      }
      // An empty picture, so that the test face isn't looked for in the camera.
      const r = await engine.run(this.paint(way, null, { x: 0, y: 0, s: 1 }, 1, 1, 512), 5000, true);
      if (r.n) throw new Error('saw a face in an empty picture');
      times.sort((a, b) => a - b);
      return { engine, ms: times[times.length >> 2] };
    } catch (e) { engine.stop(); this.note(way, `failed its test, ${(e as Error).message}`); this.bad.add(way); if (e instanceof Silent) this.hung = true; throw e; }
  }

  /** Puts the next way to work after `from` broke down. */
  private async next(from: WayId): Promise<boolean> {
    // A second chance for a way that worked, then on to the others. A hang on the page would freeze it all, so not there after one.
    const again = this.falls.filter((f) => f.way === from).length;
    const order = ([...(from !== 'gpu' && again === 1 ? [from] : []), 'cpu', 'plain', 'page', 'gpu'] as WayId[]).filter((w, i, l) => l.indexOf(w) === i && !(w === from && again !== 1) && !this.bad.has(w) && !(w === 'page' && this.hung));
    for (const way of order) try { this.use(await this.raise(way)); this.note(way, 'took over'); return true; } catch { /* the next one */ }
    return false;
  }
  private async mend(why: Error) {
    if (this.mending) return; this.mending = true;
    const from = this.engine!.way, now = performance.now();
    this.engine!.stop(); this.engine = null;
    this.note(from, why.message); if (why instanceof Silent) this.hung = true;
    this.falls = this.falls.filter((f) => now - f.at < 120_000); this.falls.push({ way: from, at: now });
    if (this.falls.filter((f) => f.way === from).length > 1 || from === 'gpu') this.bad.add(from);
    const ok = this.falls.length <= 6 && !this.over && await this.next(from);
    this.mending = false;
    if (this.over) this.stop(); else if (ok) { if (recall()) remember(this.way!, [...this.bad]); } else this.onFatal(why.message);
  }

  /** Looks for faces in the video's picture of this moment. Always answers: null when there is nothing to say about it. */
  send(video: HTMLVideoElement, id: number, mirror: boolean): Promise<TrackResult | null> | null {
    const w = video.videoWidth, h = video.videoHeight;
    if (this.busy || !w) return null;
    const crop = this.pickCrop(w, h), at = performance.now(), e = this.engine!;
    let picture: Picture;
    try { picture = this.paint(e.way, video, crop, w, h, Math.min(Math.round(crop.s), this.size)); } catch (err) { this.strike(new Error(`no picture, ${(err as Error).message}`)); return null; }
    this.inFlight = true;
    return e.run(picture, Math.min(6000, Math.max(2500, this.avg * 8))).then((r) => {
      this.inFlight = false;
      const faces = this.read(r, crop, w, h);
      if (!faces) { this.strike(new Error('nonsense points')); return null; }
      this.strikes = 0; this.avg += 0.1 * (r.ms - this.avg);
      this.moveCrop(faces, w, h);
      return { id, faces: mirror ? faces.map(mirrorFace) : faces, w, h, ms: r.ms, delay: performance.now() - at };
    }, (err: Error) => { this.inFlight = false; if (err instanceof Silent) void this.mend(err); else this.strike(err); return null; });
  }
  /** One failed picture is a hiccup. Several in a row are not. */
  private strike(e: Error) { if (++this.strikes >= 3) void this.mend(e); }
  private over = false;
  stop() { this.over = true; this.engine?.stop(); this.engine = null; }
  /** The camera changed: what was known about its picture no longer holds. */
  forget() { this.crop = null; this.lost = this.sweep = 0; }

  private soft = canvas(false);
  private plain: Ctx | null = null;
  /** The square, drawn small. Drawing happens at once, so it shows the same moment as the picture on screen. */
  private paint(way: WayId, src: CanvasImageSource | null, c: Crop, w: number, h: number, out: number): Picture {
    const pixels = WAYS[way].pixels || !('transferToImageBitmap' in this.soft.canvas), g = pixels ? (this.plain ??= canvas(true)) : this.soft;
    if (g.canvas.width !== out) g.canvas.width = g.canvas.height = out;
    g.fillStyle = '#777'; g.fillRect(0, 0, out, out);
    const k = out / c.s; if (src) g.drawImage(src, -c.x * k, -c.y * k, w * k, h * k);
    return pixels ? g.getImageData(0, 0, out, out) : (g.canvas as OffscreenCanvas).transferToImageBitmap();
  }

  /** Points in the whole frame, or null when they can't be a face. */
  private read(r: Detection, crop: Crop, w: number, h: number): RawFace[] | null {
    const faces: RawFace[] = [];
    let small = 1e9;
    for (let f = 0; f < r.n; f++) {
      const lm = r.lm.slice(f * 478 * 3, (f + 1) * 478 * 3);
      if (!faceLike(lm)) continue;
      small = Math.min(small, Math.hypot(lm[234 * 3] - lm[454 * 3], lm[234 * 3 + 1] - lm[454 * 3 + 1]) * crop.s);
      for (let i = 0; i < 478; i++) {
        lm[i * 3] = (crop.x + lm[i * 3] * crop.s) / w;
        lm[i * 3 + 1] = (crop.y + lm[i * 3 + 1] * crop.s) / h;
        lm[i * 3 + 2] = (lm[i * 3 + 2] * crop.s) / w;
      }
      const bs: Record<string, number> = {};
      r.names.forEach((n, i) => (bs[n] = r.bs[f * 52 + i]));
      faces.push({ lm, bs });
    }
    // Small faces need the full picture; for large ones a smaller picture says the same in less time.
    if (faces.length) this.size = small < 190 ? 720 : small > 240 ? 512 : this.size;
    return r.n && !faces.length ? null : faces;
  }

  private pickCrop(w: number, h: number): Crop {
    const s = Math.min(w, h), room = Math.max(w, h) - s;
    if (this.crop && this.crop.x + this.crop.s <= Math.max(w, this.crop.s) + 1) return this.crop;
    // Nobody yet: look at the upper middle, the middle, the top, the bottom, and the whole frame in turn.
    const step = [0.25, 0.5, 0, 0.85, -1][Math.floor(this.sweep++ / 2) % 5];
    if (step < 0) return h >= w ? { x: (w - h) / 2, y: 0, s: h } : { x: 0, y: (h - w) / 2, s: w };
    return h >= w ? { x: 0, y: Math.round(room * step), s } : { x: Math.round(room * step), y: 0, s };
  }

  /** Keeps the square around the people, and moves it rarely, because each move costs the tracker a fresh search. */
  private moveCrop(faces: RawFace[], w: number, h: number) {
    if (!faces.length) { if (++this.lost > 4) this.crop = null; return; }
    this.lost = 0;
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const f of faces) for (let i = 0; i < 468; i += 3) {
      const x = f.lm[i * 3] * w, y = f.lm[i * 3 + 1] * h;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    const base = Math.min(w, h), size = Math.max(x1 - x0, y1 - y0);
    const c = this.crop, pad = base * 0.05;
    if (c && x0 > c.x + pad * (c.x > 0 ? 1 : -9) && x1 < c.x + c.s - pad * (c.x + c.s < w ? 1 : -9) && y0 > c.y + pad * (c.y > 0 ? 1 : -9) && y1 < c.y + c.s - pad * (c.y + c.s < h ? 1 : -9) && c.s <= Math.max(base, size * 1.8)) return;
    const s = Math.min(Math.max(w, h), Math.max(base, size * 1.35));
    const place = (a: number, b: number, len: number) => s >= len ? (len - s) / 2 : Math.min(len - s, Math.max(0, (a + b) / 2 - s / 2));
    this.crop = { x: Math.round(place(x0, x1, w)), y: Math.round(place(y0, y1, h)), s: Math.round(s) };
  }
}

const IRIS: Record<number, number> = { 468: 473, 469: 476, 470: 475, 471: 474, 472: 477, 473: 468, 476: 469, 475: 470, 474: 471, 477: 472 };
/** The selfie camera shows a mirror image: flip the points and swap left and right, so that the head model still fits. */
function mirrorFace(f: RawFace): RawFace {
  const lm = new Float32Array(f.lm.length);
  for (let i = 0; i < 478; i++) {
    const j = i < 468 ? FACE_MIRROR[i] : IRIS[i];
    lm[i * 3] = 1 - f.lm[j * 3]; lm[i * 3 + 1] = f.lm[j * 3 + 1]; lm[i * 3 + 2] = f.lm[j * 3 + 2];
  }
  const bs: Record<string, number> = {};
  for (const k in f.bs) {
    const o = k.endsWith('Left') ? k.slice(0, -4) + 'Right' : k.endsWith('Right') ? k.slice(0, -5) + 'Left' : k;
    bs[o] = f.bs[k];
  }
  return { lm, bs };
}

const LIPS = [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291];
/** Eyes, mouth, chin and forehead where a face has them, whichever way it is turned. */
export function faceLike(lm: Float32Array) {
  const d = (a: number, b: number) => Math.hypot(lm[a * 3] - lm[b * 3], lm[a * 3 + 1] - lm[b * 3 + 1], lm[a * 3 + 2] - lm[b * 3 + 2]);
  const eyes = d(33, 263), tall = d(10, 152), wide = d(234, 454);
  const x = lm[1 * 3], y = lm[1 * 3 + 1];
  // Neighbours along the lips lie close together, unless the points are scrambled.
  let lips = 0; for (let k = 1; k < LIPS.length; k++) lips += d(LIPS[k - 1], LIPS[k]);
  return lips < wide && eyes > 0.008 && eyes < 1.5 && x > -0.5 && x < 1.5 && y > -0.5 && y < 1.5 && tall / eyes > 1.15 && tall / eyes < 3.2 && wide / eyes > 1.05 && wide / eyes < 2.6 && d(1, 168) / tall < 0.6;
}

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
function canvas(pixels: boolean): Ctx {
  const c = !pixels && typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(512, 512) : document.createElement('canvas');
  return (c as HTMLCanvasElement).getContext('2d', { alpha: false, willReadFrequently: pixels })!;
}

/** A made-up person's picture and where the points on it belong. */
interface Check { img: HTMLImageElement; off: (r: Detection) => number }
let checkKept: Check | null = null;
async function loadCheck(base: string): Promise<Check> {
  if (checkKept) return checkKept;
  const img = new Image(); img.src = base + 'models/check.jpg'; await img.decode();
  const at: number[] = await (await fetch(base + 'models/check.json')).json();
  return (checkKept = { img, off: (r) => {
    if (r.n !== 1) return 9;
    let sum = 0; for (let k = 0; k < at.length; k += 3) sum += Math.hypot(r.lm[at[k] * 3] - at[k + 1] / 1e4, r.lm[at[k] * 3 + 1] - at[k + 2] / 1e4);
    return Number.isFinite(sum) ? sum / (at.length / 3) : 9;
  } });
}
