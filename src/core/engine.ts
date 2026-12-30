import { Detector, type Delegate, type Detection, type Program } from './detector.ts';
import { Fault } from './fault.ts';

/**
 * The ways to run the detector. They differ in what a phone can break: the graphics chip's own computing, pictures
 * handed from one thread to another, or the worker itself.
 */
export type WayId = 'cpu' | 'gpu' | 'plain' | 'page';
export const WAYS: Record<WayId, { delegate: Delegate; worker: boolean; pixels: boolean; name: string }> = {
  cpu: { delegate: 'CPU', worker: true, pixels: false, name: 'processor' },
  gpu: { delegate: 'GPU', worker: true, pixels: false, name: 'graphics chip' },
  plain: { delegate: 'CPU', worker: true, pixels: true, name: 'processor, plain pixels' },
  page: { delegate: 'CPU', worker: false, pixels: true, name: 'processor, on the page' },
};
export type Picture = ImageBitmap | ImageData;

/** It gave no answer in time. The thread may hang for good, so only a new one helps. */
export class Silent extends Error {}

/** One running detector, in a worker or on the page. Whatever happens to it, each question gets an answer or an error. */
export class Engine {
  private worker: Worker | null = null;
  private local: Detector | null = null;
  private fault: Fault | null = null;
  private wait: { id: number; left: number; ok: (r: any) => void; bad: (e: Error) => void } | null = null;
  private clock = 0;
  private asked = 0;
  dead = false;
  /** True while the page builds something heavy: the graphics are shared, so an answer may take longer without being lost. */
  static excused: () => boolean = () => false;
  constructor(readonly way: WayId, private program: Program, private faults: string) {
    let last = performance.now();
    // Counts only time that passed while the page was awake, in small steps: a sleeping phone is not a hanging detector.
    this.clock = window.setInterval(() => {
      const now = performance.now(), dt = Math.min(400, now - last); last = now;
      if (this.wait && !document.hidden && (this.wait.left -= Engine.excused() ? dt / 4 : dt) <= 0) this.settle(null, new Silent('No answer'));
    }, 200);
  }
  private settle(r: unknown, e?: Error) { const w = this.wait; this.wait = null; if (w) e ? w.bad(e) : w.ok(r); }
  private expect<T>(id: number, limit: number) { return new Promise<T>((ok, bad) => { this.wait = { id, left: limit, ok, bad }; }); }

  start(limit: number): Promise<void> {
    const w = WAYS[this.way];
    if (!w.worker) {
      const d = new Detector(); d.onLost = () => this.settle(null, new Error('The browser took the graphics away'));
      this.fault = this.faults ? Fault.read(this.faults, this.way) : null;
      const p = this.expect<void>(0, limit);
      Promise.resolve().then(() => { this.fault?.start(); return d.init(this.program, w.delegate); }).then(() => { this.local = d; this.settle(null); }, (e) => this.settle(null, e));
      return p;
    }
    const k = (this.worker = new Worker(new URL('./detector.worker.ts', import.meta.url), { type: 'module' }));
    k.onmessage = (e) => {
      const m = e.data;
      if (m.type === 'error') this.settle(null, new Error(m.message));
      else if (m.type === 'ready') this.settle(null);
      else if (this.wait?.id === m.id) this.settle(m.r);
    };
    k.onerror = (e) => { e.preventDefault(); this.settle(null, new Error(e.message || 'The worker stopped')); };
    k.onmessageerror = () => this.settle(null, new Error('A message got lost'));
    const p = this.expect<void>(0, limit);
    try { k.postMessage({ type: 'init', program: this.program, delegate: w.delegate, way: this.way, fault: this.faults }); } catch (e) { this.settle(null, e as Error); }
    return p;
  }

  run(picture: Picture, limit: number, checking = false): Promise<Detection> {
    if (this.dead || this.wait) return Promise.reject(new Error(this.dead ? 'Already stopped' : 'Still busy'));
    const id = ++this.asked, p = this.expect<Detection>(id, limit), t = performance.now();
    if (this.worker) {
      try { this.worker.postMessage({ type: 'frame', id, t, picture, checking }, picture instanceof ImageData ? [picture.data.buffer] : [picture]); } catch (e) { this.settle(null, e as Error); }
    } else {
      try { const f = () => this.local!.detect(picture, t); this.settle(this.fault ? this.fault.run(checking, f) : f()); } catch (e) { this.settle(null, e as Error); }
      if (!(picture instanceof ImageData)) picture.close();
    }
    return p;
  }

  stop() { if (this.dead) return; this.dead = true; clearInterval(this.clock); this.worker?.terminate(); this.worker = this.local = null; this.settle(null, new Error('Stopped')); }
}
