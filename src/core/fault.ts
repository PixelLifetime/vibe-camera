import type { Detection } from './detector.ts';

/**
 * Makes the detector fail on purpose, for the end-to-end test. A real phone's graphics can throw, hang or answer
 * nonsense, and this browser's never do. Only used with ?debug&fault=way:kind:from, for example "gpu:hang:5";
 * from -1 it fails in the check before the camera view already.
 */
export class Fault {
  private n = 0;
  constructor(private kind: string, private from: number) {}
  static read(text: string, way: string) {
    for (const part of text.split(',')) { const [w, kind, from] = part.split(':'); if (kind && (w === way || w === 'all')) return new Fault(kind, Number(from ?? 0)); }
    return null;
  }
  start() { if (this.kind === 'start') throw new Error('Test fault: no start'); if (this.kind === 'mute') for (;;); }
  run(checking: boolean, detect: () => Detection): Detection {
    const on = checking ? this.from < 0 : this.n++ >= this.from;
    if (on && this.kind === 'throw') throw new Error('Test fault: detection failed');
    if (on && this.kind === 'hang') for (;;);
    const r = detect();
    if (on && this.kind === 'nan') r.lm.fill(NaN);
    if (on && this.kind === 'wild') for (let i = 0; i < r.lm.length; i++) r.lm[i] = Math.random();
    if (on && this.kind === 'shift') for (let i = 0; i < r.lm.length; i += 3) r.lm[i] += 0.12;
    if (on && this.kind === 'slow') for (const t = performance.now(); performance.now() - t < 400;);
    return r;
  }
}
