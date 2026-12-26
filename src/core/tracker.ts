import { Detector, type Delegate, type Detection } from './detector.ts';
import { FACE_MIRROR } from './face-data.ts';
import type { RawFace } from './types.ts';

/** Part of the camera frame that the detector looks at, in pixels. */
interface Crop { x: number; y: number; s: number }
export interface TrackResult { id: number; faces: RawFace[]; w: number; h: number; ms: number; delay: number }

/**
 * Sends camera frames to the detector, one at a time. The detector looks at a square: it shrinks its whole input to a
 * tiny picture to find faces, so a square finds people almost twice as far away as the full tall frame does.
 */
export class Tracker {
  private worker: Worker | null = null;
  private local: Detector | null = null;
  private pending: { id: number; crop: Crop; w: number; h: number; mirror: boolean; at: number } | null = null;
  private crop: Crop | null = null;
  private lost = 0;
  private sweep = 0;
  private times: number[] = [];
  private timesBy: Partial<Record<Delegate, number>> = {};
  private judged = false;
  private switching = false;
  private auto = true;
  delegate: Delegate = 'GPU';
  /** Average time per detection, ms. */
  avg = 30;
  onResult: (r: TrackResult) => void = () => {};
  onFatal: (message: string) => void = () => {};

  async init(base: string, want: Delegate | 'auto') {
    this.auto = want === 'auto';
    const abs = new URL(base, location.href).href;
    if (typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined') {
      try {
        await new Promise<void>((ok, bad) => {
          const w = new Worker(new URL('./detector.worker.ts', import.meta.url), { type: 'module' });
          const first = (e: MessageEvent) => {
            if (e.data.type === 'ready') { this.delegate = e.data.delegate; w.onmessage = (ev) => this.onMessage(ev.data); this.worker = w; ok(); }
            else if (e.data.type === 'error') { w.terminate(); bad(new Error(e.data.message)); }
          };
          w.onmessage = first;
          w.onerror = (e) => { w.terminate(); bad(new Error(e.message || 'worker failed')); };
          w.postMessage({ type: 'init', base: abs, want });
        });
        return;
      } catch (e) { console.warn('Face tracking runs on the page itself:', e); }
    }
    const d = new Detector();
    await d.init(abs, want);
    this.local = d; this.delegate = d.delegate;
  }

  get busy() { return !!this.pending || this.switching; }

  /** Starts one detection. The caller keeps the picture of frame `id` until onResult. */
  async send(video: HTMLVideoElement, id: number, mirror: boolean) {
    const w = video.videoWidth, h = video.videoHeight;
    if (this.busy || !w) return false;
    const crop = this.pickCrop(w, h);
    this.pending = { id, crop, w, h, mirror, at: performance.now() };
    const out = Math.min(crop.s, 720);
    let bmp: ImageBitmap;
    try {
      bmp = await createImageBitmap(video, crop.x, crop.y, crop.s, crop.s, out < crop.s ? { resizeWidth: out, resizeHeight: out, resizeQuality: 'low' } : {});
    } catch { this.pending = null; return false; }
    if (this.worker) this.worker.postMessage({ type: 'frame', id, t: performance.now(), bitmap: bmp }, [bmp]);
    else {
      try { const r = this.local!.detect(bmp, performance.now()); bmp.close(); this.finish(id, r); }
      catch (e) { bmp.close(); this.pending = null; this.fail(String(e)); }
    }
    return true;
  }

  private errors = 0;
  private fail(msg: string) {
    this.pending = null;
    console.warn('Detection failed:', msg);
    if (++this.errors === 3 && this.delegate === 'GPU') void this.use('CPU');
    if (this.errors > 8) this.onFatal(msg);
  }
  private onMessage(m: any) {
    if (m.type === 'result') this.finish(m.id, m.r);
    else if (m.type === 'remade') { this.delegate = m.delegate; this.switching = false; this.times = []; }
    else if (m.type === 'error') { if (m.stage === 'remake') { this.switching = false; this.judged = true; } this.fail(m.message); }
  }
  private async use(d: Delegate) {
    this.switching = true;
    if (this.worker) this.worker.postMessage({ type: 'remake', delegate: d });
    else { await this.local!.remake(d); this.delegate = d; this.switching = false; this.times = []; }
  }

  private finish(id: number, r: Detection) {
    const p = this.pending; this.pending = null;
    if (!p || p.id !== id) return;
    this.errors = 0;
    this.avg += 0.1 * (r.ms - this.avg);
    this.judge(r);
    const faces: RawFace[] = [];
    for (let f = 0; f < r.n; f++) {
      const lm = r.lm.slice(f * 478 * 3, (f + 1) * 478 * 3);
      for (let i = 0; i < 478; i++) {
        lm[i * 3] = (p.crop.x + lm[i * 3] * p.crop.s) / p.w;
        lm[i * 3 + 1] = (p.crop.y + lm[i * 3 + 1] * p.crop.s) / p.h;
        lm[i * 3 + 2] = (lm[i * 3 + 2] * p.crop.s) / p.w;
      }
      const bs: Record<string, number> = {};
      r.names.forEach((n, i) => (bs[n] = r.bs[f * 52 + i]));
      faces.push({ lm, bs });
    }
    this.moveCrop(faces, p.w, p.h);
    this.onResult({ id, faces: p.mirror ? faces.map(mirrorFace) : faces, w: p.w, h: p.h, ms: r.ms, delay: performance.now() - p.at });
  }

  /** On some phones the graphics chip is slower at this than the processor. If it's slow, try the other and keep the faster. */
  private judge(r: Detection) {
    if (!this.auto || this.judged || !r.n) return;
    this.times.push(r.ms);
    if (this.times.length < 40) return;
    const ms = this.times.slice(10).sort((a, b) => a - b)[15];
    this.timesBy[r.delegate] = ms;
    const other: Delegate = r.delegate === 'GPU' ? 'CPU' : 'GPU';
    const known = this.timesBy[other];
    if (known === undefined && ms > 38 && r.delegate === 'GPU') void this.use('CPU');
    else { this.judged = true; if (known !== undefined && known < ms) void this.use(other); }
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
