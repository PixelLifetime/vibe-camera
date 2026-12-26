import * as THREE from 'three';
import type { Face, RawFace } from './types.ts';
import { solvePose } from './pose.ts';
import { ExpressionReader, emptyExpr } from './expression.ts';
import { OneEuro, clamp01, damp } from './smooth.ts';

/** One tracked person: keeps its id only by where it is in the picture. Nothing here knows or stores who it is. */
export class LiveFace implements Face {
  pos = new THREE.Vector3();
  quat = new THREE.Quaternion();
  matrix = new THREE.Matrix4();
  vel = new THREE.Vector3();
  yaw = 0; pitch = 0; roll = 0;
  local = new Float32Array(478 * 3);
  expr = emptyExpr();
  on = { mouthOpen: false, blink: false, wink: false, browUp: false, smile: false, nod: false };
  presence = 0;
  /** Seconds since last seen, and how long it has been watched. */
  gone = 0; age = 0;
  /** Centre and width in the picture, 0..1. */
  cx = 0; cy = 0; size = 0;
  bs: Record<string, number> = {};
  /** Smoothed movement, 0..1: dancing or still. */
  energy = 0;
  /** Raw measured pose, for looking a little ahead. */
  private reader = new ExpressionReader();
  private fPos = new OneEuro(3, 2.2, 0.12);
  private fQuat = new OneEuro(4, 2.6, 7);
  private fLocal = new OneEuro(478 * 3, 7, 0.02);
  private mp = new THREE.Vector3();
  private mq = new THREE.Quaternion();
  constructor(public id: number) {}

  observe(raw: RawFace, w: number, h: number, dt: number) {
    dt = Math.min(0.2, Math.max(dt, 0.008));
    if (this.gone > 0.4) { this.fPos.reset(); this.fQuat.reset(); this.fLocal.reset(); }
    const lx = this.pos.x, ly = this.pos.y, lz = this.pos.z, first = this.age === 0;
    solvePose(raw.lm, w, h, this.mp, this.mq, this.local);
    const p = [this.mp.x, this.mp.y, this.mp.z];
    this.fPos.apply(p, dt);
    if (this.mq.dot(this.quat) < 0) this.mq.set(-this.mq.x, -this.mq.y, -this.mq.z, -this.mq.w);
    const q = [this.mq.x, this.mq.y, this.mq.z, this.mq.w];
    this.fQuat.apply(q, dt);
    this.pos.set(p[0], p[1], p[2]);
    this.quat.set(q[0], q[1], q[2], q[3]).normalize();
    this.fLocal.apply(this.local, dt);
    this.matrix.compose(this.pos, this.quat, new THREE.Vector3(1, 1, 1));
    if (!first) {
      const k = 1 - Math.exp(-dt * 14);
      this.vel.x += k * ((this.pos.x - lx) / dt - this.vel.x);
      this.vel.y += k * ((this.pos.y - ly) / dt - this.vel.y);
      this.vel.z += k * ((this.pos.z - lz) / dt - this.vel.z);
    }
    const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(this.quat);
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.quat);
    this.yaw = Math.atan2(fwd.x, fwd.z);
    this.pitch = -Math.asin(Math.max(-1, Math.min(1, fwd.y)));
    this.roll = Math.atan2(right.y, Math.hypot(right.x, right.z));
    this.bs = raw.bs;
    this.reader.read(raw.bs, this.local, this.pitch, dt, this.expr, this.on);
    let x0 = 2, x1 = -1, sy = 0;
    for (let i = 0; i < 468; i += 2) { const x = raw.lm[i * 3]; if (x < x0) x0 = x; if (x > x1) x1 = x; sy += raw.lm[i * 3 + 1]; }
    this.cx = (x0 + x1) / 2; this.cy = sy / 234; this.size = x1 - x0;
    this.energy = damp(this.energy, clamp01(this.vel.length() / 45), 1.5, dt);
    this.gone = 0; this.age += dt;
  }
  clearEvents() { for (const k in this.on) (this.on as any)[k] = false; }
}

/** Matches new detections to the people already followed, by nearness in the picture. */
export class FaceBook {
  list: LiveFace[] = [];
  private next = 1;
  onNew: (f: LiveFace) => void = () => {};
  onGone: (f: LiveFace) => void = () => {};

  update(raw: RawFace[], w: number, h: number, dt: number) {
    const seen = raw.map((r) => {
      let x0 = 2, x1 = -1, y0 = 9, y1 = -9;
      for (let i = 0; i < 468; i += 2) { const x = r.lm[i * 3], y = r.lm[i * 3 + 1]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      return { r, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, size: x1 - x0, used: false };
    });
    // Drop a second detection that sits on top of a better one.
    for (let i = 0; i < seen.length; i++) for (let j = 0; j < i; j++)
      if (!seen[j].used && Math.hypot(seen[i].cx - seen[j].cx, ((seen[i].cy - seen[j].cy) * h) / w) < 0.35 * Math.max(seen[i].size, seen[j].size)) seen[i].used = true;
    const pairs: { f: LiveFace; s: (typeof seen)[0]; d: number }[] = [];
    for (const f of this.list) for (const s of seen) if (!s.used) {
      const d = Math.hypot(f.cx - s.cx, ((f.cy - s.cy) * h) / w) / Math.max(f.size, s.size);
      if (d < 1.1 + f.gone * 1.5) pairs.push({ f, s, d });
    }
    pairs.sort((a, b) => a.d - b.d);
    const done = new Set<LiveFace>();
    for (const { f, s } of pairs) {
      if (s.used || done.has(f)) continue;
      s.used = true; done.add(f);
      f.observe(s.r, w, h, dt + f.gone);
    }
    for (const s of seen) if (!s.used) {
      const f = new LiveFace(this.next++);
      f.observe(s.r, w, h, dt); done.add(f);
      this.list.push(f); this.onNew(f);
    }
    for (const f of this.list) if (!done.has(f)) { f.gone += dt; f.clearEvents(); }
  }
  /** Each drawn frame: fades, and forgets people who left. */
  tick(dt: number, keep: number) {
    for (const f of this.list) f.presence = damp(f.presence, f.gone > 0.25 ? 0 : 1, f.gone > 0.25 ? 9 : 14, dt);
    this.list = this.list.filter((f) => { if (f.gone > keep) { this.onGone(f); return false; } return true; });
  }
}
