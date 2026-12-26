import * as THREE from 'three';
export { clamp01, damp, ramp, smooth01 } from '../core/smooth.ts';
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
export const TAU = Math.PI * 2;

/** Seeded random numbers 0..1, so a design looks the same each time. */
export function rng(seed: number) {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
/** Eased pop for things that appear with the reveal: 0 -> overshoot -> 1. `at` and `len` are parts of the reveal (0..1). */
export function pop(reveal: number, at = 0, len = 0.6, over = 1.4) {
  const x = Math.min(1, Math.max(0, (reveal - at) / len));
  if (x <= 0) return 0.0001;
  const y = x - 1;
  return Math.max(0.0001, 1 + (over + 1) * y * y * y + over * y * y);
}
/** Cheap smooth 3D noise, about -1..1. */
export function noise3(x: number, y: number, z: number) {
  const h = (i: number, j: number, k: number) => { const n = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return (n - Math.floor(n)) * 2 - 1; };
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
  const f = (t: number) => t * t * (3 - 2 * t);
  const u = f(x - i), v = f(y - j), w = f(z - k);
  const l = (a: number, b: number, t: number) => a + (b - a) * t;
  return l(l(l(h(i, j, k), h(i + 1, j, k), u), l(h(i, j + 1, k), h(i + 1, j + 1, k), u), v), l(l(h(i, j, k + 1), h(i + 1, j, k + 1), u), l(h(i, j + 1, k + 1), h(i + 1, j + 1, k + 1), u), v), w);
}
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** A springy number: follows its target with bounce. freq in Hz, damping 1 = no bounce, 0.3 = wobbly. */
export class Spring {
  v = 0;
  constructor(public x = 0, public freq = 3, public damping = 0.4) {}
  step(target: number, dt: number) {
    const n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n, w = this.freq * TAU;
    for (let i = 0; i < n; i++) { this.v += (w * w * (target - this.x) - 2 * this.damping * w * this.v) * h; this.x += this.v * h; }
    return this.x;
  }
  kick(v: number) { this.v += v; }
}
/**
 * Something that dangles or wobbles on the head (tassel, ears, feather, ship): give it the face, read rx and rz (radians)
 * and put them on a pivot. It lags behind the head's movement and swings.
 */
export class Wobble {
  rx: number; rz: number;
  private sx: Spring; private sz: Spring;
  private lastYaw = NaN; private lastPitch = NaN; private lastRoll = NaN;
  constructor(freq = 2.4, damping = 0.22, public gain = 1) { this.sx = new Spring(0, freq, damping); this.sz = new Spring(0, freq, damping); this.rx = this.rz = 0; }
  step(f: { vel: THREE.Vector3; yaw: number; pitch: number; roll: number }, dt: number) {
    if (Number.isNaN(this.lastYaw)) { this.lastYaw = f.yaw; this.lastPitch = f.pitch; this.lastRoll = f.roll; }
    const dy = (f.yaw - this.lastYaw) / Math.max(dt, 1e-3), dp = (f.pitch - this.lastPitch) / Math.max(dt, 1e-3), dr = (f.roll - this.lastRoll) / Math.max(dt, 1e-3);
    this.lastYaw = f.yaw; this.lastPitch = f.pitch; this.lastRoll = f.roll;
    const g = this.gain, lim = (x: number, m: number) => Math.max(-m, Math.min(m, x));
    this.rz = this.sz.step(lim((f.vel.x * 0.012 + dy * 0.1 - dr * 0.12) * g, 0.8), dt);
    this.rx = this.sx.step(lim((-f.vel.y * 0.012 - dp * 0.12 - f.vel.z * 0.006) * g, 0.8), dt);
  }
}
