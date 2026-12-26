/** One-euro filter over a small vector: calm when still, quick when it moves. */
export class OneEuro {
  private x: Float32Array | null = null;
  private dx: Float32Array;
  constructor(private n: number, private minCut: number, private beta: number, private dCut = 1) {
    this.dx = new Float32Array(n);
  }
  reset() { this.x = null; }
  apply(v: ArrayLike<number> & { [i: number]: number }, dt: number) {
    if (!this.x) { this.x = Float32Array.from(v); this.dx.fill(0); return; }
    const x = this.x, ad = alpha(this.dCut, dt);
    let speed = 0;
    for (let i = 0; i < this.n; i++) {
      const d = (v[i] - x[i]) / dt;
      this.dx[i] += ad * (d - this.dx[i]);
      speed += this.dx[i] * this.dx[i];
    }
    const a = alpha(this.minCut + this.beta * Math.sqrt(speed), dt);
    for (let i = 0; i < this.n; i++) { x[i] += a * (v[i] - x[i]); v[i] = x[i]; }
  }
}
function alpha(cut: number, dt: number) { const r = 1 / (2 * Math.PI * cut); return 1 / (1 + r / Math.max(dt, 1e-3)); }

/** Framerate-independent approach towards a target. */
export const damp = (from: number, to: number, rate: number, dt: number) => to + (from - to) * Math.exp(-rate * dt);
export const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const ramp = (x: number, a: number, b: number) => clamp01((x - a) / (b - a));
export const smooth01 = (x: number) => { x = clamp01(x); return x * x * (3 - 2 * x); };
