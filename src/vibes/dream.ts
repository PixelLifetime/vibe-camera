import { THREE, V, mat, lathe, plate, put, merge, tint, taperTube, onHead, ball, warp, canvasTexture, softDot, Particles, FacePaint, Overlay, mark, pop, Spring, fuzz, patch, clamp01, smooth01, damp, lerp, ramp, noise3, TAU, EYE_L, EYE_R, type VibeDef } from '../kit/index.ts';

/** Counting Sheep: a long knitted nightcap, a drowsy moon lamp, and sheep that jump over the head and count themselves. */

const pics = new Map<string, THREE.Texture>();
/** Pictures are drawn once and shared by all instances. */
const pic = (id: string, make: () => THREE.Texture) => { let t = pics.get(id); if (!t) pics.set(id, (t = make())); return t; };
const free = (groups: THREE.Group[]) => { for (const g of groups) g.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); (m.material as THREE.Material | undefined)?.dispose(); }); };

// ---------------------------------------------------------------- the nightcap
/** Below this height the cap sits on the head; above it, the tail hangs from a soft rope. */
const YS = 13, NODES = 14;
const REST = [V(0, 13, -3), V(1, 15.8, -3), V(4, 17.9, -2.7), V(8, 17.6, -2), V(11.4, 14.6, -1), V(13, 9.6, -0.2), V(13.4, 3.4, 0.2), V(13.4, -2.6, 0.3)];

/** The spine of the hat's tail: held by the head near its root, free and heavy at its end. Runs in camera space, read in head space. */
class Tail {
  /** Two straight nodes below the root come first. */
  readonly C = Array.from({ length: NODES + 2 }, () => V());
  readonly N = Array.from({ length: NODES + 2 }, () => V());
  readonly T = Array.from({ length: NODES + 2 }, () => V());
  /** How the spine bends, smoothed along it: the wool creases towards this side. */
  readonly K = Array.from({ length: NODES + 2 }, () => V());
  readonly seg: number;
  private rest: THREE.Vector3[]; private p: THREE.Vector3[]; private o: THREE.Vector3[]; private from: THREE.Vector3[]; private want: THREE.Vector3[];
  private on = false; private inv = new THREE.Matrix4(); private v = V(); private q = V();
  constructor(private hold: (i: number) => number, private rad: (s: number) => number) {
    const c = new THREE.CatmullRomCurve3(REST, false, 'centripetal');
    this.rest = c.getSpacedPoints(NODES - 1); this.seg = c.getLength() / (NODES - 1);
    [this.p, this.o, this.from, this.want] = [0, 1, 2, 3].map(() => this.rest.map((x) => x.clone())) as [THREE.Vector3[], THREE.Vector3[], THREE.Vector3[], THREE.Vector3[]];
  }
  step(M: THREE.Matrix4, dt: number, gust: number) {
    const { p, o, from, want, v, q, seg } = this, n = NODES; this.inv.copy(M).invert();
    for (let i = 0; i < n; i++) { want[i].copy(this.rest[i]).applyMatrix4(M); from[i].copy(p[i]); }
    if (!this.on || want[0].distanceTo(p[0]) > 35) { this.on = true; for (let i = 0; i < n; i++) { p[i].copy(want[i]); o[i].copy(p[i]); from[i].copy(p[i]); } }
    dt = Math.min(dt, 0.06); const steps = Math.max(1, Math.ceil(dt / 0.017)), h = dt / steps, drag = Math.exp(-2.1 * h);
    for (let s = 1; s <= steps; s++) {
      for (let i = 2; i < n; i++) { v.copy(p[i]).sub(o[i]).multiplyScalar(drag); o[i].copy(p[i]); p[i].add(v); p[i].y -= 520 * h * h; p[i].x += gust * (i / n) * h * h; }
      for (let i = 0; i < 2; i++) { p[i].lerpVectors(from[i], want[i], s / steps); o[i].copy(p[i]); }
      for (let i = 2; i < n; i++) p[i].addScaledVector(v.copy(want[i]).sub(p[i]), this.hold(i));
      for (let k = 0; k < 7; k++) {
        for (let i = 2; i < n; i++) { const a = p[i - 1], b = p[i]; v.copy(b).sub(a); const d = v.length() || 1e-4, e = (d - seg) / d; if (i === 2) b.addScaledVector(v, -e); else { a.addScaledVector(v, e * 0.5); b.addScaledVector(v, -e * 0.5); } }
        for (let i = 3; i < n; i++) p[i - 1].addScaledVector(v.copy(p[i - 2]).add(p[i]).multiplyScalar(0.5).sub(p[i - 1]), 0.22);
      }
      // the wool lies on the head and cheek, it does not sink into them
      for (let i = 6; i < n; i++) {
        q.copy(p[i]).applyMatrix4(this.inv); const r = this.rad(i * seg) + (i > n - 3 ? 1.8 : 0.6), y = Math.max(0, q.y - 3.2) / (11 + r), ax = 8.6 + r, az = 8.4 + r, z = (q.z + 2) / az, d = Math.sqrt((q.x / ax) ** 2 + y * y + z * z);
        if (d >= 1) continue;
        // beside the face it only slides sideways, never round to the front
        if (z > -0.2) q.x = (q.x < -2 && y < 0.6 ? -1 : 1) * ax * Math.sqrt(Math.max(0.02, 1 - y * y - z * z)); else { q.x /= d; q.z = (q.z + 2) / d - 2; }
        p[i].copy(q.applyMatrix4(M));
      }
    }
    const { C, N, T } = this;
    for (let i = 0; i < n; i++) C[i + 2].copy(p[i]).applyMatrix4(this.inv);
    for (let i = 0; i < 2; i++) C[i].set(0, YS - (2 - i) * seg, -3);
    for (let i = 0; i < 3; i++) { T[i].set(0, 1, 0); N[i].set(1, 0, 0); }
    for (let i = 3; i < n + 2; i++) { T[i].copy(C[Math.min(n + 1, i + 1)]).sub(C[i - 1]).normalize(); N[i].copy(N[i - 1]).addScaledVector(T[i], -N[i - 1].dot(T[i])).normalize(); }
    const { K } = this, m = n + 1;
    for (let i = 0; i <= m; i++) K[i].copy(T[Math.min(m, i + 1)]).sub(T[Math.max(0, i - 1)]).divideScalar(2 * seg);
    for (let r = 0; r < 2; r++) { q.copy(K[0]); for (let i = 1; i < m; i++) { v.copy(K[i]); K[i].multiplyScalar(0.5).addScaledVector(q, 0.25).addScaledVector(K[i + 1], 0.25); q.copy(v); } }
  }
}
const tailR = (s: number) => { const P = [[-9, 10.2], [0, 7.6], [3, 6.7], [6, 5.5], [10, 4.3], [15, 3.35], [21, 2.5], [27, 1.75], [33, 1.05]]; let i = 0; while (i < P.length - 2 && s > P[i + 1][0]) i++; const [a, b] = [P[i], P[i + 1]], k = clamp01((s - a[0]) / (b[0] - a[0])); return lerp(a[1], b[1], k); };
const brimAt = (a: number) => 0.43 - 0.4 * (1 - Math.cos(a));
const PANELS = 6;

/** The hat before its tail is bent: position = (x, height, z from the spine). The vertex shader hangs it on the spine. */
function capGeometry(length: number) {
  const segs = 96, low = 7, rings = 40, pos: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [], v = V();
  const dv = 0.55; let vv = 0, last = 0;
  for (let i = 0; i <= rings; i++) {
    const k = i / rings, tall = i < low ? 0 : (i - low) / (rings - low), sTop = tall * length;
    if (i >= low) { vv += ((sTop - last) / 10) * Math.pow(7.6 / tailR(sTop), dv); last = sTop; }
    for (let j = 0; j <= segs; j++) {
      const a = (j / segs) * TAU + Math.PI, w = a > Math.PI ? a - TAU : a, e0 = brimAt(w) + 0.12, y0 = onHead(w, e0, 1.2, v).y;
      const y = i < low ? lerp(y0, YS, i / low) : YS + sTop, s = y - YS, g = 1.3, t = clamp01((y - 3.2) / (10.9 + g)), c = Math.sqrt(1 - t * t), tr = tailR(s);
      const front = Math.cos(w) > 0 ? 8.5 : 10.4, ex = (8.7 + g) * c, ez = (front + g) * c, soft = smooth01((s + 5) / 7);
      let x = Math.sin(w) * lerp(Math.max(ex, tr * 0.98), tr, soft), z = Math.cos(w) * lerp(Math.max(ez, tr * (front / 9)), tr, soft);
      // cables stand out, folds where the hat flops over
      const pu = ((j / segs) * PANELS) % 1, cab = Math.exp(-(((pu - 0.26) / 0.13) ** 2)), sc = Math.min(1, tr / 7);
      const fold = Math.sin(s * 0.95 + Math.sin(w * 2 + 1) * 1.3) * Math.exp(-(((s - 6.5) / 5) ** 2)) * 0.42 + Math.sin(s * 0.6 + w * 3) * 0.16;
      const up = 1 + (cab * 0.42 * sc + fold) / Math.max(2, Math.hypot(x, z)); x *= up; z *= up;
      const tip = clamp01((length - s) / 1.6); x *= 0.35 + 0.65 * Math.sqrt(tip); z *= 0.35 + 0.65 * Math.sqrt(tip);
      pos.push(x, y, z); uv.push((j / segs) * (PANELS / 2), (i < low ? (y - YS) / 10 : vv) + 10);
      const shade = 0.72 + 0.28 * smooth01((y - y0) / 2.6), dip = clamp01(0.94 + fold * 0.35 + cab * 0.07); col.push(shade * dip, shade * dip * (0.98 + 0.02 * k), shade * dip);
    }
  }
  for (let i = 0; i < rings; i++) for (let j = 0; j < segs; j++) { const p = i * (segs + 1) + j, q = p + segs + 1; idx.push(p, p + 1, q, q, p + 1, q + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  const n = g.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i <= rings; i++) { const p = i * (segs + 1), q = p + segs; v.set(n.getX(p) + n.getX(q), n.getY(p) + n.getY(q), n.getZ(p) + n.getZ(q)).normalize(); n.setXYZ(p, v.x, v.y, v.z); n.setXYZ(q, v.x, v.y, v.z); }
  return g;
}
/** The folded rib: a thick band with knit ribs, rounded at the fold. */
function brimGeometry() {
  const segs = 210, ribs = 42, prof: [number, number][] = [[0.2, 0.25], [0.75, -0.28], [1.45, 0.05], [1.85, 1.0], [1.9, 2.1], [1.7, 3.1], [1.1, 3.75], [0.3, 3.5]];
  const pos: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [], v = V(), m = prof.length;
  for (let j = 0; j <= segs; j++) for (let i = 0; i < m; i++) {
    const a = (j / segs) * TAU + Math.PI, w = a > Math.PI ? a - TAU : a, rib = Math.cos(a * ribs), [out, up] = prof[i], wave = 0.16 * Math.sin(a * 5 + 1) + 0.1 * Math.sin(a * 11), face = i > 0 && i < m - 1 ? 1 : 0;
    onHead(w, brimAt(w) + (up + wave * (i > 3 ? 1 : 0.4)) / 11.5, 0.35 + out + face * (0.24 * rib + 0.1 * noise3(a * 9, i, 3)), v);
    pos.push(v.x, v.y, v.z); uv.push((j / segs) * ribs, i / (m - 1) * 5);
    const ao = lerp(0.42, 1, smooth01(rib * 0.5 + 0.6)) * [0.45, 0.66, 0.86, 1, 1, 0.98, 0.8, 0.5][i], h = 0.97 + 0.05 * noise3(a * 20, i * 2, 1); col.push(ao * h, ao * h * lerp(0.93, 1, ao), ao * h * lerp(0.95, 1, ao));
  }
  for (let j = 0; j < segs; j++) for (let i = 0; i < m - 1; i++) { const p = j * m + i, q = p + m; idx.push(p, q, p + 1, q, q + 1, p + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
/** Yarn ends round a soft core. */
function pompom(r: number, strands: number, rnd: () => number) {
  const pos: number[] = [], nor: number[] = [], col: number[] = [], idx: number[] = [], d = V(), a = V(), b = V(), p = V(), c = new THREE.Color();
  const core = ball(r * 0.8, 3), cp = core.attributes.position;
  for (let i = 0; i < cp.count; i++) { p.fromBufferAttribute(cp, i); pos.push(p.x, p.y, p.z); p.normalize(); nor.push(p.x, p.y, p.z); col.push(0.62, 0.52, 0.56); }
  idx.push(...Array.from(core.index!.array));
  for (let i = 0; i < strands; i++) {
    const y = 1 - (2 * (i + 0.5)) / strands, f = i * 2.39996, q = Math.sqrt(1 - y * y); d.set(Math.cos(f) * q + (rnd() - 0.5) * 0.12, y, Math.sin(f) * q + (rnd() - 0.5) * 0.12).normalize();
    a.set(d.y, -d.x, 0.3).cross(d).normalize(); b.crossVectors(d, a); const len = r * (0.94 + rnd() * 0.16), th = r * (0.04 + rnd() * 0.02), base = pos.length / 3;
    c.set(rnd() < 0.16 ? '#a77a9d' : rnd() < 0.4 ? '#f7e6cf' : '#fff4e2').multiplyScalar(0.9 + rnd() * 0.12);
    for (let k = 0; k < 2; k++) for (let j = 0; j < 3; j++) {
      const t = (j / 3) * TAU, w = th * (k ? 1.25 : 0.9); p.copy(d).multiplyScalar(k ? len : r * 0.74).addScaledVector(a, Math.cos(t) * w).addScaledVector(b, Math.sin(t) * w); pos.push(p.x, p.y, p.z);
      p.copy(d).multiplyScalar(1.4).addScaledVector(a, Math.cos(t)).addScaledVector(b, Math.sin(t)).normalize(); nor.push(p.x, p.y, p.z); const s = k ? 1 : 0.5; col.push(c.r * s, c.g * s, c.b * s);
    }
    for (let j = 0; j < 3; j++) { const e = (j + 1) % 3; idx.push(base + j, base + e, base + 3 + j, base + e, base + 3 + e, base + 3 + j); } idx.push(base + 3, base + 4, base + 5);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); return g;
}
/** Knit pattern, 20 x 10 cm: two rope cables between stocking stitch, with sewn-on felt stars. Height map and colours from one drawing. */
let knitT: { map: THREE.Texture; bump: THREE.Texture } | null = null;
function knit() {
  if (knitT) return knitT;
  const W = 512, H = 256, map = new ImageData(W, H), bmp = new ImageData(W, H), dome = (q: number) => Math.sqrt(Math.max(0, 1 - q * q));
  const stars: [number, number, number, number][] = [[7.55, 3.1, 1.95, 0.2], [7.5, 8.2, 0.95, -0.3], [17.5, 7.9, 1.95, -0.15], [17.6, 2.9, 0.95, 0.4]];
  // distance to a five-pointed star's edge, from the line between a tip and the notch beside it
  const S5 = TAU / 5, ex = Math.sin(S5 / 2) * 0.56, ey = Math.cos(S5 / 2) * 0.56 - 1, el = Math.hypot(ex, ey);
  const starAt = (x: number, y: number, R: number, rot: number) => { const r = Math.hypot(x, y) / R; let a = (((Math.atan2(x, y) + rot) % S5) + S5) % S5; a = Math.min(a, S5 - a); return ((r * Math.sin(a) * ey - (r * Math.cos(a) - 1) * ex) / el) * -R; };
  const plum = [122, 80, 112], cream = [255, 240, 214];
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const X = (i / W) * 20, Y = (1 - j / H) * 10, px = X % 10, cx = px - 2.6, h0 = Math.sin(i * 12.9898 + j * 78.233) * 43758.5453, grain = h0 - Math.floor(h0); let h: number, tone = 1, sew = 0;
    if (Math.abs(cx) < 2.1) {
      const ph = (Y / 5) * TAU, a = 0.95 * Math.sin(ph), top = Math.cos(ph) > 0 ? 1 : -1, near = 0.42 * Math.abs(Math.cos(ph));
      const A = (cx - a) / 1.02, B = (cx + a) / 1.02, ha = Math.abs(A) < 1 ? dome(A) + top * near : -1, hb = Math.abs(B) < 1 ? dome(B) - top * near : -1, on = ha > hb, q = on ? A : B, slope = on ? 1 : -1;
      if (Math.max(ha, hb) > -1) { const t = Y * 1.55 + Math.abs(q) * 0.75 + slope * q * 0.35, l = t - Math.floor(t); h = 0.42 + 0.36 * Math.max(ha, hb) + 0.17 * Math.pow(Math.sin(Math.PI * l), 0.6) - 0.1 * Math.exp(-((q / 0.12) ** 2)) ; tone = 1.02; }
      else h = 0.18;
    } else if (px < 0.42 || (px > 4.7 && px < 5.2)) { const l = (Y / 0.42) % 1; h = 0.14 + 0.14 * Math.sin(Math.PI * l); tone = 0.8; }
    else { const u = ((px - 5.2) / 0.8) % 1, q = Math.abs(u * 2 - 1), l0 = Y / 0.625 + q * 0.62, l = l0 - Math.floor(l0); h = 0.3 + 0.34 * dome((q - 0.52) / 0.56) * Math.pow(Math.sin(Math.PI * l), 0.5); }
    let c = plum, k = 0.4 + 0.82 * Math.min(1, h * 1.15);
    for (const [sx, sy, R, rot] of stars) {
      let dy = Y - sy; if (dy > 5) dy -= 10; if (dy < -5) dy += 10; if (Math.abs(X - sx) > R + 0.3 || Math.abs(dy) > R + 0.3) continue; const d = starAt(X - sx, dy, R, rot) + 0.13 * R;
      if (d < 0) { const e = clamp01(-d / 0.16); sew = Math.abs(d + 0.27 * Math.min(1, R)) < 0.05 && Math.sin(Math.atan2(X - sx, dy) * R * 13) > -0.2 ? 1 : 0; h = 0.72 + 0.22 * Math.sqrt(e) - sew * 0.2; c = cream; k = 0.74 + 0.28 * e - sew * 0.42; tone = 1; }
      else if (d < 0.22) k *= 0.6 + 0.4 * (d / 0.22);
    }
    k *= tone * (0.93 + grain * 0.14); const o = (j * W + i) * 4, hv = 255 * clamp01(h * 0.92 + grain * 0.04);
    map.data[o] = c[0] * k; map.data[o + 1] = c[1] * k * (c === plum ? 0.96 + 0.06 * k : 1); map.data[o + 2] = c[2] * k; map.data[o + 3] = 255; bmp.data[o] = bmp.data[o + 1] = bmp.data[o + 2] = hv; bmp.data[o + 3] = 255;
  }
  return (knitT ??= { map: canvasTexture(W, H, (c) => c.putImageData(map, 0, 0), { repeat: [1, 1] }), bump: canvasTexture(W, H, (c) => c.putImageData(bmp, 0, 0), { linear: true, repeat: [1, 1] }) });
}

// ---------------------------------------------------------------- the sheep
interface Part { g: THREE.BufferGeometry; part?: number; piv?: THREE.Vector3; uv?: [number, number] }
/** Like merge(), but remembers for each vertex which moving part it belongs to and where that part turns. */
function join(parts: Part[]) {
  const pos: number[] = [], nor: number[] = [], col: number[] = [], uv: number[] = [], tag: number[] = [], idx: number[] = [];
  for (const { g, part = 0, piv, uv: flat } of parts) {
    const b = pos.length / 3, n = g.attributes.position.count; if (!g.attributes.normal) g.computeVertexNormals();
    for (let i = 0; i < n; i++) {
      for (const [a, out] of [[g.attributes.position, pos], [g.attributes.normal, nor], [g.attributes.color, col]] as const) out.push(a.getX(i), a.getY(i), a.getZ(i));
      if (flat || !g.attributes.uv) uv.push(flat?.[0] ?? 0.75, flat?.[1] ?? 0.5); else uv.push(g.attributes.uv.getX(i), g.attributes.uv.getY(i));
      tag.push(piv?.x ?? 0, piv?.y ?? 0, piv?.z ?? 0, part);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) idx.push(g.index.getX(i) + b); else for (let i = 0; i < n; i++) idx.push(b + i);
  }
  const g = new THREE.BufferGeometry(), set = (k: string, a: number[], s: number) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, s));
  set('position', pos, 3); set('normal', nor, 3); set('color', col, 3); set('uv', uv, 2); set('aPart', tag, 4); g.setIndex(idx); return g;
}
/** A body of wool: each curl is a bulge with its own swirl (texture in the left half of the map). */
function wool(r: [number, number, number], curls: number, size: number, high: number, detail: number, rnd: () => number) {
  const cs = Array.from({ length: curls }, (_, i) => { const y = 1 - (2 * (i + 0.5)) / curls, q = Math.sqrt(1 - y * y), f = i * 2.39996 + rnd() * 0.35; const d = V(Math.cos(f) * q, y + (rnd() - 0.5) * 0.1, Math.sin(f) * q).normalize(); return { p: V(d.x * r[0], d.y * r[1], d.z * r[2]), d, a: rnd() * TAU, s: 0.88 + rnd() * 0.3 }; });
  const near = (p: THREE.Vector3) => { let b = cs[0], m = 1e9; for (const c of cs) { const q = p.distanceToSquared(c.p) / (c.s * c.s); if (q < m) { m = q; b = c; } } return [b, Math.sqrt(m)] as const; };
  const g = ball(1, detail), hs: number[] = [];
  warp(g, (v) => { const d = v.clone().normalize(); v.set(d.x * r[0], d.y * r[1], d.z * r[2]); const [, m] = near(v), h = Math.sqrt(Math.max(0, 1 - (m / size) ** 2)); hs.push(h); v.addScaledVector(d, high * h - high * 0.4); });
  const dark = new THREE.Color('#8d7f9e'), light = new THREE.Color('#fff8ea'), under = new THREE.Color('#d9cfe4'); let i = 0;
  tint(g, (v) => { const h = hs[i++]; return dark.clone().lerp(light, smooth01(0.15 + h * 1.15)).lerp(under, clamp01(-v.y / r[1]) * 0.55); });
  const f = g.toNonIndexed(), p = f.attributes.position, uv = new Float32Array(p.count * 2), a = V(), b = V(), c = V(), m = V(), t = V(), s = V();
  for (let k = 0; k < p.count; k += 3) {
    a.fromBufferAttribute(p, k); b.fromBufferAttribute(p, k + 1); c.fromBufferAttribute(p, k + 2); m.copy(a).add(b).add(c).divideScalar(3); const [cu] = near(m);
    t.set(cu.d.y, -cu.d.x, 0.35).cross(cu.d).normalize(); s.crossVectors(cu.d, t);
    [a, b, c].forEach((q, j) => { q.sub(cu.p); const x = q.dot(t), y = q.dot(s), k2 = 0.225 / (size * 1.05); uv[(k + j) * 2] = 0.25 + Math.max(-0.24, Math.min(0.24, (x * Math.cos(cu.a) - y * Math.sin(cu.a)) * k2)); uv[(k + j) * 2 + 1] = 0.5 + Math.max(-0.48, Math.min(0.48, (x * Math.sin(cu.a) + y * Math.cos(cu.a)) * k2 * 2)); });
  }
  f.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return f;
}
const NECK = V(0, 1.1, 2.5);
function sheepGeometry(rnd: () => number) {
  const skin = '#6f5673', deep = '#4b3850', parts: Part[] = [];
  parts.push({ g: wool([2.75, 2.55, 3.2], 34, 1.42, 0.85, 7, rnd) });
  for (const [x, z, part] of [[-1.3, 1.6, 7], [1.3, 1.6, 7], [-1.3, -1.7, 8], [1.3, -1.7, 8]]) {
    const leg = tint(lathe([[0.001, -2.35], [0.46, -2.3], [0.52, -1.9], [0.44, -1.5], [0.42, -0.6], [0.5, 0.2]], 7, 1), (v) => new THREE.Color(v.y < -1.55 ? '#2f2236' : skin).multiplyScalar(v.y > -0.7 ? 0.7 : 1)); parts.push({ g: put(leg, x, -1.75, z), part, piv: V(x, -1.6, z) });
  }
  parts.push({ g: tint(put(ball(0.62, 1), 0, 0.7, -3.75, 0.3, 0, 0, [1, 0.9, 0.9]), '#fff3e2') });
  const h = V(0, 1.85, 3.95), face = new THREE.Color(skin), low = new THREE.Color('#a98a9c'), dk = new THREE.Color(deep);
  const headG = warp(ball(1, 4), (v) => { const f = Math.max(0, v.z), top = Math.max(0, v.y); v.set(v.x * (1.42 - 0.18 * top + 0.05 * f), v.y * (1.55 - 0.42 * f) - f * f * 0.5, v.z * (1.35 + 0.35 * f)); });
  const skull = new THREE.Mesh(headG.clone().translate(h.x, h.y, h.z), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), ray = new THREE.Raycaster(), Z = V(0, 0, -1);
  const on = (x: number, y: number, out = 0) => { ray.set(V(x, y, 20), Z); return V(x, y, (ray.intersectObject(skull)[0]?.point.z ?? 4.6) + out); };
  parts.push({ g: put(tint(headG, (v) => face.clone().lerp(low, smooth01((v.z - 0.85) / 0.7) * smooth01(0.6 - v.y)).lerp(dk, clamp01(-v.z * 0.4 + 0.1))), h.x, h.y, h.z), part: 1 });
  const tuft = wool([1.5, 1.0, 1.25], 9, 0.98, 0.5, 3, rnd); parts.push({ g: put(tuft, 0, 3.45, 3.3), part: 1 });
  for (const s of [-1, 1]) {
    const ear = warp(ball(1, 2), (v) => { const k = (v.x * s + 1) / 2; v.set(v.x * 1.3, v.y * 0.24 - k * k * 0.75, v.z * (0.62 - 0.25 * k) + 0.18 * k); }); parts.push({ g: put(tint(ear, (v, n) => new THREE.Color(n.z > 0.25 && Math.abs(v.x) < 1 ? '#c98fa2' : skin)), s * 2.25, 2.75, 3.6, 0.25, 0, s * -0.12), part: 1 });
    const eye = on(s * 0.7, 2.0, -0.05);
    parts.push({ g: tint(put(ball(0.62, 2), eye.x, eye.y, eye.z - 0.12, 0, 0, 0, [1, 1.12, 0.7]), '#fffaf0'), part: 2, piv: eye });
    parts.push({ g: tint(put(ball(0.3, 1), eye.x - s * 0.07, eye.y, eye.z + 0.27, 0, 0, 0, [1, 1.1, 0.45]), '#241628'), part: 2, piv: eye }, { g: tint(put(ball(0.09, 0), eye.x - s * 0.07 + 0.1, eye.y + 0.13, eye.z + 0.42), '#ffffff'), part: 2, piv: eye });
    parts.push({ g: tint(taperTube([on(eye.x - 0.46, eye.y + 0.1, 0.06), on(eye.x - 0.25, eye.y - 0.17, 0.12), on(eye.x, eye.y - 0.27, 0.13), on(eye.x + 0.25, eye.y - 0.17, 0.12), on(eye.x + 0.46, eye.y + 0.1, 0.06)], (k) => 0.1 + 0.08 * Math.sin(k * Math.PI), 9, 5), '#ffeedd'), part: 3, piv: on(eye.x, eye.y - 0.1) });
    parts.push({ g: tint(put(ball(0.34, 1), ...on(s * 1.02, 1.4).toArray(), 0, s * 0.6, 0, [1, 0.62, 0.3]), '#c9839a'), part: 1 }, { g: tint(put(ball(0.1, 0), ...on(s * 0.22, 1.42, 0.02).toArray(), 0, 0, 0, [1, 1.3, 0.5]), '#4b2c44'), part: 1 });
  }
  const lip = on(0, 0.88);
  parts.push({ g: tint(taperTube([on(-0.5, 1.1, 0.03), on(-0.25, 0.9, 0.05), on(0, 1.05, 0.05), on(0.25, 0.9, 0.05), on(0.5, 1.1, 0.03)], () => 0.06, 14, 5), '#40263c'), part: 5, piv: lip });
  parts.push({ g: tint(put(ball(1, 2), 0, 0.7, lip.z - 0.22, 0.45, 0, 0, [0.68, 0.86, 0.42]), '#4a1630'), part: 4, piv: lip }, { g: tint(put(ball(1, 1), 0, 0.34, lip.z - 0.02, 0.6, 0, 0, [0.42, 0.3, 0.26]), '#ef8b98'), part: 4, piv: lip });
  // a very small nightcap for one of them
  const cp = V(0, 3.6, 3.4), cp1 = new THREE.Color('#3f7f8f'), cp2 = new THREE.Color('#ffe9c4');
  const cone = taperTube([V(0, 3.7, 3.35), V(0.05, 4.8, 3.2), V(0.7, 5.75, 3.2), V(1.75, 5.65, 3.5), V(2.25, 4.75, 3.8)], (k) => 1.42 * (1 - k) ** 0.8 + 0.14, 12, 8), cu = cone.attributes.uv; let ci = 0;
  tint(cone, () => (Math.floor(cu.getY(ci++) * 9) % 2 ? cp2 : cp1)); parts.push({ g: cone, part: 6, piv: cp });
  parts.push({ g: tint(put(new THREE.TorusGeometry(1.38, 0.34, 5, 14), 0, 3.85, 3.35, Math.PI / 2, 0, 0), cp2), part: 6, piv: cp }, { g: tint(put(warp(ball(0.52, 2), (v) => v.multiplyScalar(1 + 0.12 * noise3(v.x * 6, v.y * 6, v.z * 6))), 2.35, 4.5, 3.85), cp2), part: 6, piv: cp });
  return join(parts);
}
function swirl(linear: boolean) {
  return canvasTexture(256, 128, (c) => {
    c.fillStyle = '#fff'; c.fillRect(0, 0, 256, 128); if (linear) { c.fillStyle = '#999'; c.fillRect(0, 0, 256, 128); }
    c.save(); c.beginPath(); c.rect(0, 0, 124, 128); c.clip(); c.fillStyle = linear ? '#b4b4b4' : '#fffdf8'; c.fillRect(0, 0, 128, 128); c.lineCap = 'round';
    for (const [w, col] of (linear ? [[13, '#6a6a6a'], [7, '#404040']] : [[11, 'rgba(190,172,205,0.45)'], [4.5, 'rgba(140,118,165,0.6)']]) as [number, string][]) {
      c.strokeStyle = col; c.lineWidth = w; c.beginPath(); for (let i = 0; i <= 70; i++) { const k = i / 70, a = k * TAU * 1.75, r = 4 + 54 * k; c[i ? 'lineTo' : 'moveTo'](62 + Math.cos(a) * r, 64 + Math.sin(a) * r); } c.stroke();
    }
    c.lineWidth = 1; for (let i = 0; i < 46; i++) { const a = i * 2.4, r = 6 + i * 1.2, g = linear ? 'rgba(230,230,230,0.35)' : 'rgba(255,255,255,0.5)'; c.strokeStyle = g; c.beginPath(); c.arc(62, 64, r, a, a + 1.1); c.stroke(); } c.restore();
  }, { linear });
}
const SHEEP_GLSL = `
  attribute vec4 aPart; attribute vec3 aHead; attribute vec4 aState;
  mat3 headTurn(){ float a=aHead.x,b=aHead.y,c=aHead.z; float ca=cos(a),sa=sin(a),cb=cos(b),sb=sin(b),cc=cos(c),sc=sin(c);
    return mat3(ca,0.0,-sa, 0.0,1.0,0.0, sa,0.0,ca)*mat3(1.0,0.0,0.0, 0.0,cb,sb, 0.0,-sb,cb)*mat3(cc,sc,0.0, -sc,cc,0.0, 0.0,0.0,1.0); }
  mat3 legTurn(){ float a=(aPart.w>7.5?1.0:-1.0)*aState.z; float c=cos(a),s=sin(a); return mat3(1.0,0.0,0.0, 0.0,c,s, 0.0,-s,c); }
  float partSize(){ float p=aPart.w; return p<1.5?1.0: p<2.5?aState.x: p<3.5?1.0-aState.x: p<4.5?aState.y: p<5.5?1.0-aState.y: p<6.5?aState.w:1.0; }
`;

// ---------------------------------------------------------------- numbers, drawn by hand (box 10 x 16)
type C2 = CanvasRenderingContext2D;
const DIGIT: ((c: C2) => void)[] = [
  (c) => c.ellipse(5, 8, 4, 7, 0, 0, TAU),
  (c) => { c.moveTo(2, 4.2); c.lineTo(5.6, 1); c.lineTo(5.6, 15); },
  (c) => { c.arc(5, 5, 4, Math.PI, Math.PI * 0.22); c.lineTo(1, 15); c.lineTo(9.2, 15); },
  (c) => { c.arc(4.6, 4.5, 3.5, -Math.PI * 0.85, Math.PI * 0.5); c.moveTo(4.6, 8); c.arc(4.6, 11.2, 3.9, -Math.PI * 0.45, Math.PI * 0.85); },
  (c) => { c.moveTo(7, 15); c.lineTo(7, 1); c.lineTo(1, 10.6); c.lineTo(9.6, 10.6); },
  (c) => { c.moveTo(8.6, 1); c.lineTo(2.3, 1); c.lineTo(1.8, 7.2); c.arc(4.8, 10.4, 4.3, -Math.PI * 0.72, Math.PI * 0.8); },
  (c) => { c.moveTo(7.6, 1); c.quadraticCurveTo(1, 5, 1, 10.8); c.ellipse(5, 10.8, 4, 4.2, 0, Math.PI, Math.PI + TAU); },
  (c) => { c.moveTo(1, 1); c.lineTo(9, 1); c.quadraticCurveTo(5, 7, 4, 15); },
  (c) => { c.ellipse(5, 4.5, 3.3, 3.5, 0, 0, TAU); c.moveTo(9, 11.4); c.ellipse(5, 11.4, 4, 3.7, 0, 0, TAU); },
  (c) => { c.moveTo(2.5, 15); c.quadraticCurveTo(9, 11, 9, 5.2); c.ellipse(5, 5.2, 4, 4.2, 0, 0, -TAU, true); },
];
function drawSign(c: C2, ox: number, n: number) {
  c.save(); c.translate(ox, 0); c.beginPath(); c.rect(0, 0, 128, 128); c.clip();
  c.fillStyle = '#b98352'; c.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 26; i++) { c.strokeStyle = i % 3 ? 'rgba(92,52,30,0.28)' : 'rgba(255,214,160,0.25)'; c.lineWidth = 1 + (i % 4) * 0.7; c.beginPath(); c.moveTo(0, i * 5.1); c.bezierCurveTo(40, i * 5.1 + Math.sin(i * 2.1) * 5, 86, i * 5.1 - Math.sin(i * 1.3) * 5, 128, i * 5.1 + 1); c.stroke(); }
  c.fillStyle = '#fff3da'; c.beginPath(); c.roundRect(15, 15, 98, 98, 22); c.fill(); c.strokeStyle = 'rgba(120,70,40,0.45)'; c.lineWidth = 3; c.stroke();
  c.strokeStyle = '#8b5a86'; c.lineWidth = 2.4; c.setLineDash([7, 6]); c.beginPath(); c.roundRect(22, 22, 84, 84, 16); c.stroke(); c.setLineDash([]);
  const s = String(n), k = s.length === 1 ? 4.4 : s.length === 2 ? 3.6 : 2.4, step = 13.6; c.translate(64 - ((s.length - 1) * step * k) / 2 - 5 * k, 64 - 8 * k); c.scale(k, k); c.lineCap = c.lineJoin = 'round';
  [...s].forEach((d, i) => { for (const [w, col, o] of [[4.1, 'rgba(90,50,90,0.25)', 0.7], [3.5, '#6c3d72', 0]] as const) { c.save(); c.translate(i * step, o); c.strokeStyle = col; c.lineWidth = w; c.beginPath(); DIGIT[+d](c); c.stroke(); c.restore(); } });
  c.restore();
}

/** A stuffed five-pointed star, about 1 cm in radius. */
function puffyStar(r: number, thick: number) {
  const seg = 30, ring = 5, pos: number[] = [], idx: number[] = [];
  for (let i = 0; i <= ring; i++) for (let j = 0; j <= seg; j++) { const p = -Math.PI / 2 + (i / ring) * Math.PI, a = (j / seg) * TAU, w = 0.76 + 0.24 * Math.pow(0.5 + 0.5 * Math.cos(a * 5), 1.2), q = Math.pow(Math.cos(p), 0.7); pos.push(Math.sin(a) * w * q * r, Math.cos(a) * w * q * r, Math.sin(p) * thick * (0.75 + 0.25 * w)); }
  for (let i = 0; i < ring; i++) for (let j = 0; j < seg; j++) { const p = i * (seg + 1) + j, q = p + seg + 1; idx.push(p, q, p + 1, q, q + 1, p + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

const def: VibeDef = {
  id: 'dream',
  colors: ['#8a5a86', '#ffe6b8'],
  create({ rnd, detail }) {
    const head = new THREE.Group(), air = new THREE.Group();

    // --- nightcap
    const hold = [1, 1, 0.6, 0.5, 0.4, 0.24, 0.1, 0.04], tail = new Tail((i) => hold[i] ?? 0.012, tailR), wove = knit(), len = tail.seg * (NODES - 1);
    const capM = fuzz(new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, map: wove.map, bumpMap: wove.bump, bumpScale: 5, roughness: 0.95, envMapIntensity: 0.55 }), 0.28);
    patch(capM, 'nightcap', (s) => {
      s.uniforms.uC = { value: tail.C }; s.uniforms.uN = { value: tail.N }; s.uniforms.uT = { value: tail.T }; s.uniforms.uK = { value: tail.K };
      s.vertexShader = `uniform vec3 uC[${NODES + 2}],uN[${NODES + 2}],uT[${NODES + 2}],uK[${NODES + 2}];\n` + s.vertexShader
        // a cubic B-spline through the nodes; on the inner side of a sharp bend the wool is pressed into a crease instead of crossing itself
        .replace('#include <beginnormal_vertex>', `vec3 cC=vec3(0.0,position.y,-3.0),cN=vec3(1.0,0.0,0.0),cT=vec3(0.0,1.0,0.0),cK=vec3(0.0); float cs=(position.y-${YS.toFixed(1)})/${tail.seg.toFixed(4)}+2.0;
          if(cs>1.0){ int i1=int(min(floor(cs),${NODES.toFixed(1)})); float f=cs-float(i1),g=1.0-f,f2=f*f,f3=f2*f; int i3=min(i1+2,${NODES + 1});
            float a=g*g*g/6.0,b=(3.0*f3-6.0*f2+4.0)/6.0,c=(-3.0*f3+3.0*f2+3.0*f+1.0)/6.0,d=f3/6.0; vec3 t0=uT[i1-1],t1=uT[i1],t2=uT[i1+1],t3=uT[i3];
            cC=uC[i1-1]*a+uC[i1]*b+uC[i1+1]*c+(i1+2>${NODES + 1}?uC[i1+1]*2.0-uC[i1]:uC[i3])*d; cT=normalize(t0*a+t1*b+t2*c+t3*d);
            cN=uN[i1-1]*a+uN[i1]*b+uN[i1+1]*c+uN[i3]*d; cN=normalize(cN-cT*dot(cN,cT)); cK=uK[i1-1]*a+uK[i1]*b+uK[i1+1]*c+uK[i3]*d; }
          vec3 cB=cross(cN,cT); vec3 objectNormal=cN*normal.x+cT*normal.y+cB*normal.z;`)
        .replace('#include <begin_vertex>', 'vec3 off=cN*position.x+cB*position.z; float kc=dot(off,cK); if(kc>0.0){ float kq=kc/0.8; off+=cK/max(dot(cK,cK),1e-5)*(kc/pow(1.0+kq*kq*kq*kq,0.25)-kc); } vec3 transformed=cC+off;');
    });
    const cap = new THREE.Group(), capMesh = new THREE.Mesh(capGeometry(len), capM); capMesh.frustumCulled = false;
    const ribT = pic('rib', () => canvasTexture(32, 64, (c) => { c.fillStyle = '#777'; c.fillRect(0, 0, 32, 64); for (let k = -1; k < 5; k++) for (const s of [-1, 1]) { const y = k * 16 + 8; c.strokeStyle = '#fff'; c.lineWidth = 9; c.lineCap = 'round'; c.beginPath(); c.moveTo(16 + s * 3, y + 7); c.lineTo(16 + s * 11, y - 5); c.stroke(); c.strokeStyle = '#333'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(16 + s * 3, y + 14); c.lineTo(16 + s * 13, y + 2); c.stroke(); } }, { linear: true, repeat: [1, 1] }));
    const brim = new THREE.Mesh(brimGeometry(), fuzz(new THREE.MeshStandardMaterial({ color: '#f7e4cb', vertexColors: true, bumpMap: ribT, bumpScale: 1.1, roughness: 0.95, envMapIntensity: 0.55, side: THREE.DoubleSide }), 0.3));
    const pom = new THREE.Mesh(pompom(3.1, 380, rnd), fuzz(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, envMapIntensity: 0.6 }), 0.4));
    cap.add(capMesh, brim, pom); head.add(cap);

    // --- sheep: N jumpers and one that sleeps on the cap, one draw call
    const N = 5, ALL = N + 1, sheepG = sheepGeometry(rnd), aHead = new THREE.InstancedBufferAttribute(new Float32Array(ALL * 3), 3), aState = new THREE.InstancedBufferAttribute(new Float32Array(ALL * 4), 4);
    aHead.setUsage(THREE.DynamicDrawUsage); aState.setUsage(THREE.DynamicDrawUsage); sheepG.setAttribute('aHead', aHead); sheepG.setAttribute('aState', aState);
    const sheepM = fuzz(new THREE.MeshStandardMaterial({ vertexColors: true, map: pic('curl', () => swirl(false)), bumpMap: pic('curlBump', () => swirl(true)), bumpScale: 2.2, roughness: 0.92, envMapIntensity: 0.6, emissive: '#2a2140', emissiveIntensity: 0.35 }), 0.4);
    patch(sheepM, 'sheep', (s) => {
      s.vertexShader = SHEEP_GLSL + s.vertexShader
        .replace('#include <beginnormal_vertex>', `mat3 pR=mat3(1.0); vec3 pv=vec3(0.0); if(aPart.w>6.5){ pR=legTurn(); pv=aPart.xyz; } else if(aPart.w>0.5){ pR=headTurn(); pv=vec3(${NECK.toArray().map((x) => x.toFixed(2)).join(',')}); } vec3 objectNormal=pR*normal;`)
        .replace('#include <begin_vertex>', 'vec3 transformed=pv+pR*(aPart.xyz+(position-aPart.xyz)*max(partSize(),0.0001)-pv);');
    });
    const flock = new THREE.InstancedMesh(sheepG, sheepM, ALL); flock.frustumCulled = false; air.add(flock);

    // --- number signs
    const signCv = document.createElement('canvas'); signCv.width = 256; signCv.height = 128; const signC = signCv.getContext('2d')!; drawSign(signC, 0, 1); drawSign(signC, 128, 2);
    const signT = new THREE.CanvasTexture(signCv); signT.colorSpace = THREE.SRGBColorSpace; signT.anisotropy = 4;
    const signM = mat.std({ map: signT, roughness: 0.65, envMapIntensity: 0.7 });
    const signs = [0, 1].map((i) => {
      const w = 2.9, b = plate((s) => { const r = 1; s.moveTo(-w + r, -w); s.lineTo(w - r, -w); s.quadraticCurveTo(w, -w, w, -w + r); s.lineTo(w, w - r); s.quadraticCurveTo(w, w, w - r, w); s.lineTo(-w + r, w); s.quadraticCurveTo(-w, w, -w, w - r); s.lineTo(-w, -w + r); s.quadraticCurveTo(-w, -w, -w + r, -w); }, 0.35, 0.14, 5, 2);
      const p = b.attributes.position, uv = b.attributes.uv as THREE.BufferAttribute; for (let k = 0; k < p.count; k++) uv.setXY(k, (i + clamp01(0.5 + p.getX(k) / 6.2)) / 2, clamp01(0.5 + p.getY(k) / 6.2));
      const post = new THREE.CylinderGeometry(0.28, 0.24, 5.2, 7), pu = post.attributes.uv as THREE.BufferAttribute; for (let k = 0; k < pu.count; k++) pu.setXY(k, (i + 0.05) / 2, 0.02 + pu.getY(k) * 0.06);
      const g = merge([b, put(post, 0, -4.6, -0.12)]); g.translate(0, 7, 0); const m = new THREE.Mesh(g, signM); m.visible = false; m.userData = { n: 0, s: new Spring(0, 2.6, 0.35) }; air.add(m); return m;
    });

    // --- the moon is a stuffed lamp on a string
    const moon = new THREE.Group(), arc: THREE.Vector3[] = []; for (let i = 0; i <= 14; i++) { const a = -2.62 + 2.35 * ((i / 14) * 2 - 1); arc.push(V(Math.cos(a) * 3.7, Math.sin(a) * 3.7, 0)); }
    const mr = (k: number) => 0.24 + 2.55 * Math.pow(Math.sin(k * Math.PI), 1.25), fx = -3.35, fy = -1.9;
    const mBase = new THREE.Color('#f6cf86'), mEdge = new THREE.Color('#b96a4a'), mBlush = new THREE.Color('#ff8f77'), mCool = new THREE.Color('#f7c27a');
    const body = tint(taperTube(arc, (k) => mr(k) * 0.62, 34, 18, 1 / 0.62), (v, n) => { const c = mBase.clone().lerp(mEdge, smooth01(1.05 - Math.abs(n.z)) * 0.9); for (const s of [-1, 1]) { const d = Math.hypot(v.x - fx - s * 1.5, v.y - fy + 0.45); c.lerp(mBlush, v.z > 0 ? Math.exp(-((d / 0.62) ** 2)) * 0.75 : 0); } return c.lerp(mCool, 0.5 * clamp01(noise3(v.x * 0.55, v.y * 0.55, 2))); });
    const moonParts = [body, tint(new THREE.TorusGeometry(0.34, 0.1, 6, 14).translate(1.1, 3.75, 0), '#a86a3a'), tint(new THREE.CylinderGeometry(0.06, 0.06, 34, 5).translate(1.1, 21, 0), '#e8d6b4')];
    for (const s of [-1, 1]) moonParts.push(tint(taperTube([V(fx + s * 0.95 - 0.62, fy + 0.5, 1.42), V(fx + s * 0.95, fy + 0.1, 1.68), V(fx + s * 0.95 + 0.62, fy + 0.5, 1.42)], (k) => 0.07 + 0.07 * Math.sin(k * Math.PI), 10, 5), '#6b3a3a'));
    moonParts.push(tint(taperTube([V(fx - 0.62, fy - 0.72, 1.55), V(fx, fy - 1.12, 1.55), V(fx + 0.62, fy - 0.72, 1.55)], (k) => 0.06 + 0.06 * Math.sin(k * Math.PI), 10, 5), '#6b3a3a'), tint(put(ball(0.3, 2), fx, fy - 0.1, 1.62, 0, 0, 0, [1.1, 0.8, 0.7]), '#ffc58a'));
    const cv = new THREE.CatmullRomCurve3(arc); for (let i = 2; i < 25; i++) { const k = i / 26, p = cv.getPointAt(k), n = p.clone().normalize(), r = mr(k); moonParts.push(tint(put(new THREE.CapsuleGeometry(0.055, 0.32, 1, 5), p.x + n.x * r * 0.84, p.y + n.y * r * 0.84, r * 0.62 * 0.56, 0, 0, Math.atan2(n.y, n.x) - Math.PI / 2 + 0.35), '#b9654a')); }
    const moonM = fuzz(mat.std({ vertexColors: true, roughness: 0.75, emissive: '#ff9d45', emissiveIntensity: 0.42, envMapIntensity: 0.5 }), 0.3); moon.add(new THREE.Mesh(merge(moonParts), moonM)); air.add(moon);

    // --- little lamp stars
    const lampN = 5, lampG = merge([tint(puffyStar(1.45, 0.6), '#ffe9b0'), tint(new THREE.CylinderGeometry(0.035, 0.035, 34, 4).translate(0, 18.2, 0), '#d8c8b0')]), lampM = mat.std({ vertexColors: true, roughness: 0.5, emissive: '#ffb04a', emissiveIntensity: 0.9 });
    const lamps = new THREE.InstancedMesh(lampG, lampM, lampN); lamps.frustumCulled = false;
    const halo = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: softDot(), color: '#ffb765', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, opacity: 0.26 }), lampN + 1); halo.frustumCulled = false; halo.renderOrder = -5;
    air.add(lamps, halo); const spots = [[-5.5, -2.6, 1], [6.5, -4.6, 0.9], [12.6, -1.8, 1.15], [17.6, -8.5, 0.95], [-19, -15, 0.85]], swing = new Spring(0, 0.55, 0.12);

    // --- Z letters and feathers
    const bits = pic('bits', () => canvasTexture(512, 512, (c) => {
      const Z = (ox: number, oy: number, a: string, b: string) => { c.save(); c.translate(ox + 128, oy + 128); c.lineCap = c.lineJoin = 'round'; const path = () => { c.beginPath(); c.moveTo(-56, -58); c.lineTo(54, -58); c.lineTo(-56, 58); c.lineTo(58, 58); };
        for (const [w, col, dx, dy, bl] of [[58, 'rgba(60,30,90,0.55)', 4, 10, 9], [54, b, 0, 0, 1], [44, a, -2, -4, 5], [14, 'rgba(255,255,255,0.85)', -7, -13, 6]] as const) { c.save(); c.filter = `blur(${bl}px)`; c.translate(dx, dy); c.strokeStyle = col; c.lineWidth = w; path(); c.stroke(); c.restore(); }
        c.strokeStyle = 'rgba(120,80,150,0.5)'; c.lineWidth = 2.5; c.setLineDash([9, 8]); path(); c.stroke(); c.restore(); };
      Z(0, 0, '#fdeccb', '#d9a96f'); Z(256, 0, '#e6d4ff', '#9a7fcf');
      const feather = (ox: number, oy: number, bend: number) => { c.save(); c.translate(ox + 128, oy + 128); c.rotate(0.5); const at = (k: number) => [Math.sin(k * 2.2) * bend, 100 - k * 200];
        for (let s = -1; s <= 1; s += 2) for (let i = 0; i < 90; i++) { const k = 0.14 + (i / 90) * 0.86, [x, y] = at(k), w = 46 * Math.pow(Math.sin(Math.min(1, k * 1.02) * Math.PI), 0.55) * (0.88 + 0.12 * Math.sin(i * 1.7)); c.strokeStyle = i % 3 ? 'rgba(255,253,248,0.85)' : 'rgba(214,204,236,0.85)'; c.lineWidth = 3.2; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + s * w * 0.6, y - 6, x + s * w, y - 26 - (i % 7 === 0 ? 7 : 0)); c.stroke(); }
        c.strokeStyle = '#cdbfae'; c.lineWidth = 4; c.lineCap = 'round'; c.beginPath(); for (let i = 0; i <= 20; i++) { const [x, y] = at(i / 20); c[i ? 'lineTo' : 'moveTo'](x, y); } c.stroke(); c.restore(); };
      feather(0, 256, 16); feather(256, 256, -22);
    }));
    const puffs = new Particles({ max: 60, map: bits, cols: 2, rows: 2, fadeIn: 0.12, fadeOut: 0.35, renderOrder: 55 }); air.add(puffs.mesh);

    // --- sleepy cheeks, lavender shimmer
    const paint = new FacePaint(`float gh(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5); }
      vec3 extra(vec3 col, vec3 skin, vec2 uv, vec4 make, vec3 n, float amount){ vec2 c=floor(uv*190.0); float g=gh(c),tw=0.5+0.5*sin(uTime*2.5+g*40.0); vec2 q=fract(uv*190.0)-0.5; float sh=texture2D(tFx,uv).b;
        col+=vec3(0.95,0.85,1.0)*step(0.86,g)*tw*smoothstep(0.42,0.05,length(q))*smoothstep(0.03,0.2,sh)*amount*0.55; return col; }`);
    paint.shadeTop(0.12, 0.62); paint.skin = { tint: new THREE.Color(1.02, 0.96, 1.04), amount: 0.5, desaturate: 0.05, lift: 0, contrast: 1 }; paint.maskSkin({ strength: 0.5 });
    const mk = paint.make, oval = (i: number, dx: number, dy: number, rx: number, ry: number, rot = 0) => { const [x, y] = paint.at(i), p = new Path2D(); p.ellipse(x + dx, y + dy, rx, ry, rot, 0, TAU); return p; };
    for (const [i, s] of [[425, 1], [205, -1]] as const) { paint.soft(mk, oval(i, s * 26, -34, 66, 50, s * -0.3), 'rgba(232,112,126,0.27)', 36); paint.soft(mk, oval(i, s * 30, -40, 34, 24, s * -0.3), 'rgba(240,130,142,0.14)', 22); }
    paint.soft(mk, oval(4, 0, -4, 24, 18), 'rgba(255,120,130,0.22)', 12);
    for (const [e, low] of [[EYE_L, 450], [EYE_R, 230]] as const) {
      paint.soft(mk, paint.path(e, { grow: 1.45, dy: -14 }), 'rgba(150,118,206,0.30)', 14);
      const u = oval(low, 0, 0, 52, 15, low === 450 ? -0.12 : 0.12); paint.soft(mk, u, 'rgba(196,168,240,0.24)', 12); paint.soft(paint.fx, u, 'rgb(0,0,60)', 13); paint.soft(paint.fx, paint.path(e, { grow: 1.4, dy: -20 }), 'rgb(0,0,60)', 10);
    }

    // --- under the blanket: a dark quilt at the edges, moonbeams, dust
    const night = new Overlay(`vec2 q=vec2(uv.x*uAspect,uv.y); vec2 mq=q-vec2(0.06*uAspect,1.04); float ang=atan(mq.y,mq.x), r=length(mq);
      float beam=smoothstep(0.42,0.82,noise(vec2(ang*11.0+uTime*0.06,uTime*0.09)))*smoothstep(1.25,0.1,r)*(0.20+0.03*sin(uTime*0.9));
      vec3 light=vec3(0.80,0.84,1.0); float L=beam;
      for(int i=0;i<2;i++){ float k=float(i); vec2 g=q*(9.0+k*7.0)+vec2(uTime*0.10*(k+1.0),-uTime*(0.16+0.1*k)); vec2 c=floor(g); float h=hash21(c+k*17.0); vec2 o=vec2(h,fract(h*57.3))*0.6+0.2; float d=length(fract(g)-o); L+=step(0.55,h)*smoothstep(0.075*(0.5+fract(h*9.1)),0.0,d)*(0.35+0.35*sin(uTime*1.4+h*60.0))*(0.35+beam*4.0); }
      col=light; a=L;
      // the blanket: scalloped folds at the bottom and in the corners, lifted by the breath
      float br=0.008*sin(uTime*1.25); float x=uv.x-0.5; float n=noise(vec2(uv.x*5.0,uTime*0.05));
      float low=uv.y-(0.045+br+0.34*x*x+0.022*sin(uv.x*13.0+0.7)+0.03*n); float side=0.5-abs(x)-(-0.035+0.16*pow(abs(uv.y-0.55)*1.6,2.4)+0.010*sin(uv.y*17.0+x*4.0));
      float edge=min(low,side*1.4); float cover=smoothstep(0.035,-0.012,edge);
      float fold=0.5+0.5*sin(uv.x*46.0+sin(uv.y*22.0)*1.5+n*4.0); vec2 qd=abs(fract(mat2(0.707,0.707,-0.707,0.707)*q*13.0)-0.5); float stitch=smoothstep(0.03,0.0,min(qd.x,qd.y));
      vec3 cloth=mix(vec3(0.07,0.065,0.17),vec3(0.21,0.17,0.33),fold*0.5+0.4*smoothstep(-0.10,0.02,edge)); cloth*=1.0-0.35*stitch; cloth+=vec3(0.22,0.18,0.30)*smoothstep(0.03,0.0,abs(edge+0.004))*0.35;
      float sh=smoothstep(0.17,0.0,edge)*0.45*(1.0-cover); col=mix(mix(col,vec3(0.04,0.03,0.12),sh/(sh+a+0.001)),cloth,cover); a=max(cover*0.95,max(a,sh))*uAmount;`);
    // drawn before the props, so that the sheep stand in front of the blanket and the moonbeams
    night.material.transparent = false; night.mesh.renderOrder = -70;
    const aspect = night.material.uniforms.uAspect as THREE.IUniform<number>;

    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), E = new THREE.Euler(), S = V(), P = V(), v = V(), UP = V(0, 1, 0);
    const yawn = new Float32Array(ALL), wide = new Float32Array(ALL), grade = { exposure: 0.76, contrast: 1.06, saturation: 0.86, shadows: '#17195c', highlights: '#f2cfc4', toning: 0.5, vignette: 0.8, vignetteColor: '#0c0926', bloom: 0.12 };
    let clock = NaN, slow = 0, lids = 0, stare = 0, nap = 0, napT = 0, glow = 0, zzz = 0; const drop = new Spring(1.25, 1, 0.6), squash = new Spring(1, 3.4, 0.28);
    let slot = 0; const place = (i: number, yaw: number, tilt: number, sx: number, sy: number) => { E.set(0, 0, tilt); Q.setFromEuler(E); E.set(0, yaw, 0); Q.multiply(Q2.setFromEuler(E)); M.compose(P, Q, S.set(sx, sy, sx)); flock.setMatrixAt(i, M); };
    return {
      head, air, paint, grade, overlays: [night],
      update(f, dt, t, reveal, beat) {
        const x = f.expr, breath = Math.sin(t * 1.25);
        grade.exposure = 0.76 + 0.035 * breath; paint.amount = 1;
        // what fits in the picture, in cm around the head
        const d = Math.max(20, -f.pos.z), hh = (0.6128 * d) / Math.max(1, aspect.value), hw = Math.min(hh * aspect.value, 24), top = hh - f.pos.y, right = Math.max(11.5, Math.min(15.6, hw - f.pos.x - 3.8)), left = Math.min(-11.5, Math.max(-15.6, -hw - f.pos.x + 3.8)), floor = Math.max(-14, -hh - f.pos.y + 5);

        // --- cap
        const pc = pop(reveal, 0, 0.55, 1.5); cap.scale.set(pc, pc, pc); cap.position.set(0, 7 * (1 - pc), -3 * (1 - pc)); cap.visible = reveal > 0.004;
        tail.step(f.matrix, dt, 30 * Math.sin(t * 0.8) + 26 * (beat.pulse - 0.3) * (Math.floor(beat.pos) % 2 ? 1 : -1));
        const e = NODES + 1; pom.position.copy(tail.C[e]).addScaledVector(tail.T[e], 2.0); pom.quaternion.setFromUnitVectors(UP, tail.T[e]); const pp = pop(reveal, 0.35, 0.45, 2.2); pom.scale.setScalar(pp);

        // --- how awake is the flock?
        stare = damp(stare, x.browUp > 0.42 ? 1 : 0, x.browUp > 0.42 ? 16 : 5, dt); lids = damp(lids, Math.min(x.blinkL, x.blinkR), 2, dt); const tired = Math.max(x.sleepy, ramp(lids, 0.32, 0.5)) > 0.15; slow = damp(slow, tired ? 1 : 0, tired ? 5 : 1.6, dt);
        if (Number.isNaN(clock)) clock = 3 + (beat.pos % 1);
        let off = (beat.pos - clock) % 1; if (off > 0.5) off -= 1; if (off < -0.5) off += 1;
        const rate = lerp(1, 0.3, slow) * (1 - clamp01(stare * 1.25 - 0.1)); clock += dt * ((beat.bpm / 60) * rate + (rate > 0.95 ? off * 1.2 : 0));
        glow = damp(glow, x.smile, 5, dt);

        // --- jumpers: 0-2 trot in and wait, 2-5 fly, 5-6.8 show the number, then off
        slot = 0; const small = Math.max(0.78, Math.min(1, hw / 18));
        for (let i = 0; i < N; i++) {
          const c = clock - 2 * i, cyc = Math.floor(c / (2 * N)), p = c - cyc * 2 * N, no = i + N * cyc + 1, z0 = i % 2 ? 2.2 : 3.4; let sy = 1, tilt = 0, yaw = -0.95, legs = 0, show = no > 0 && p < 8.6 ? 1 : 0, look = 0.95;
          const hop = (k: number, n: number) => Math.abs(Math.sin(k * Math.PI * n));
          if (p < 2) { const k = smooth01(p / 1.4), h = hop(k, 2); P.set(right + 13 * (1 - k), floor + h * 1.8, z0); legs = h * 0.5; sy = p > 1.4 ? 1 - 0.24 * smooth01((p - 1.5) / 0.45) + beat.pulse * 0.0 : 1; yaw = lerp(-1.2, -0.8, k); }
          else if (p < 5) {
            const s = (p - 2) / 3, a = s * Math.PI, mid = (left + right) / 2, half = (right - left) / 2, apex = Math.min(28.5, Math.max(16, top - 6.4));
            P.set(mid + half * Math.cos(a), floor + (apex - floor) * Math.pow(Math.sin(a), 0.82), z0 + 3.5 * Math.exp(-(((s - 0.17) / 0.16) ** 2)) + Math.max(0, 25 - apex) * 0.9 * Math.sin(a));
            tilt = -Math.cos(a) * 0.62; legs = 0.85 * Math.sin(a) + 0.12 * Math.sin(p * 9); sy = 1 + 0.16 * Math.exp(-s * 9) + 0.05 * Math.exp(-(1 - s) * 8); yaw = -1.12;
          } else if (p < 6.9) { const k = p - 5; P.set(left, floor, z0); sy = 1 - 0.34 * Math.exp(-k * 4.2) * Math.cos(k * 11); yaw = lerp(-1.1, -0.45, smooth01(k * 2)); look = 0.5; }
          else { const k = smooth01((p - 6.9) / 1.7), h = hop(k, 2); P.set(left - 14 * k, floor + h * 1.8, z0); legs = h * 0.5; yaw = lerp(-0.45, -1.2, clamp01(k * 4)); }
          if (p < 2 || p >= 5) sy *= 1 - 0.05 * beat.pulse; const sz = 0.9 * small * show * pop(reveal, 0.3 + (i % 3) * 0.12, 0.45, 1.2); if (p < 2 || p >= 5) P.y += 4.05 * sy * sz;
          yawn[i] = damp(yawn[i], x.mouthOpen > 0.3 ? 1 : 0, 9 - i * 0.9, dt); wide[i] = damp(wide[i], stare > 0.4 ? 1 : 0, 22 - i * 2, dt);
          const wY = yawn[i], wS = wide[i]; if (sz < 0.01) continue; place(slot, yaw, tilt * (1 - 0.25 * wS), sz / Math.sqrt(sy), sz * sy);
          aHead.setXYZ(slot, lerp(look, -yaw, Math.max(wS, wY * 0.6)), lerp(0.16 + 0.07 * Math.sin(t * 1.3 + i), -0.02, wS) - 0.34 * wY * (1 - wS * 0.6), -tilt * lerp(0.5, 0.95, wS) + 0.08 * Math.sin(t * 0.9 + i * 2)); aState.setXYZW(slot++, wS, wY, legs, i === 2 ? 1 : 0);
          // its sign
          if (p >= 5 && p < 8.6 && no > 0) {
            const m = signs[no % 2], u = m.userData as { n: number; s: Spring };
            if (u.n !== no) { u.n = no; u.s.x = 0; u.s.v = 0; drawSign(signC, (no % 2) * 128, no); signT.needsUpdate = true; }
            const k = u.s.step(p < 6.7 ? 1 : 0, dt); m.visible = k > 0.02 && reveal > 0.02; m.scale.setScalar(Math.max(0.001, k) * Math.min(1, reveal * 1.5) * 0.95); m.position.set(P.x + 0.9, P.y + 0.6, z0 - 2.4); m.rotation.set(0, 0.12, 0.06 + 0.05 * Math.sin(t * 2.2) + (1 - k) * 0.7);
          }
        }
        for (const m of signs) if (reveal < 0.02) m.visible = false;

        // --- eyes closed: one floats down and naps on the cap
        if (slow > 0.35) { napT = 2.6; if (!nap) { nap = 1; drop.x = 1; drop.v = 0; } } else { napT -= dt; if (napT < 0 && nap) nap = 2; if (stare > 0.6 && nap) nap = 2; }
        const s0 = drop.x, dk = drop.step(nap === 1 ? 0 : 1.25, dt); if (nap === 1 && s0 > 0.03 && dk <= 0.03) squash.kick(-5); const sq = squash.step(1, dt);
        if (nap === 2 && dk > 1.15) nap = 0;
        if (nap) {
          P.set(-4.2, 19.6 + 14 * Math.max(0, dk), 1.4).applyQuaternion(f.quat); const sy = 0.86 * sq * (1 + 0.025 * breath), k = 0.86 * clamp01(reveal * 2) * clamp01((1.2 - dk) * 6);
          E.set(f.pitch * 0.6, 0, f.roll + 0.3 + 0.5 * Math.max(0, dk) * Math.sin(t * 5)); Q.setFromEuler(E); E.set(0, -0.75, 0); Q.multiply(Q2.setFromEuler(E)); M.compose(P, Q, S.set(k / Math.sqrt(sy), k * sy, k / Math.sqrt(sy))); flock.setMatrixAt(slot, M);
          yawn[N] = damp(yawn[N], x.mouthOpen > 0.3 ? 1 : 0, 6, dt); aHead.setXYZ(slot, 0.45, 0.42 + 0.05 * breath - 0.4 * yawn[N], -0.22); aState.setXYZW(slot++, 0, yawn[N], 1.35, 0);
        }
        flock.count = slot; flock.visible = slot > 0; flock.instanceMatrix.needsUpdate = aHead.needsUpdate = aState.needsUpdate = true;

        // --- moon and lamps swing on their strings
        const sw = swing.step(-f.vel.x * 0.006, dt), mk = pop(reveal, 0.15, 0.6, 1.1), mx = Math.max(-14.2, -hw - f.pos.x + 6.6), my = Math.min(25, top - 6.6);
        moon.position.set(mx + 1.1 * 0.82, my + 3.1 + 24 * (1 - Math.min(1, mk)), -9); moon.scale.setScalar(0.84 * Math.min(1.1, mk)); moon.rotation.z = 0.075 * Math.sin(t * 0.95) + sw; moon.children[0].position.set(-1.1, -3.75, 0); moon.visible = reveal > 0.02;
        moonM.emissiveIntensity = 0.24 + 0.05 * breath + 0.3 * glow + 0.06 * beat.pulse;
        const hs = clamp01(reveal * 2 - 0.4); P.set(mx - 1.6, my - 0.6, -10.5); M.compose(P, Q.identity(), S.setScalar(27 * hs * (1 + 0.04 * breath + 0.25 * glow))); halo.setMatrixAt(lampN, M);
        for (let i = 0; i < lampN; i++) {
          const [lx, ly, ls] = spots[i], k = pop(reveal, 0.3 + i * 0.09, 0.4, 1.6), tw = 1 + 0.10 * Math.sin(t * (1.3 + i * 0.23) + i * 2) + (beat.pulse * 0.10 + glow * 0.35) * ((Math.floor(beat.pos) + i) % 2 ? 1 : 0.35);
          P.set(lx, Math.min(33, top) + ly - (i < 3 ? 0 : 0) + 10 * (1 - Math.min(1, k)), -8 - (i % 2) * 2); E.set(0, Math.sin(t * 0.7 + i) * 0.5, 0.06 * Math.sin(t * 1.1 + i * 1.7) + sw); M.compose(P, Q.setFromEuler(E), S.setScalar(ls * 0.85 * k)); lamps.setMatrixAt(i, M);
          P.z -= 1; M.compose(P, Q.identity(), S.setScalar(8.5 * ls * hs * tw)); halo.setMatrixAt(i, M);
        }
        lamps.instanceMatrix.needsUpdate = halo.instanceMatrix.needsUpdate = true; halo.visible = reveal > 0.02;

        // --- yawn: letters and feathers drift off to the side
        mark(f, v, 13, 14).applyQuaternion(f.quat);
        const letter = (px: number, py: number, pz: number, big: number) => { const s = rnd() < 0.5 ? 0 : 1; puffs.emit({ x: px, y: py, z: pz, vx: 3 + rnd() * 3.5, vy: 6 + rnd() * 3, vz: 2.5, life: 2.8 + rnd(), s0: 1.1 * big, s1: (4.4 + rnd() * 1.8) * big, rot: rnd() * 0.5 - 0.25, vr: (rnd() - 0.5) * 0.5, drag: 0.25, sway: 4, frame: s, a: 0.97 }); };
        if (f.on.mouthOpen) for (let i = 0; i < 9; i++) { const a = rnd() * TAU; const sd = i % 2 ? 1 : -1; puffs.emit({ x: v.x + sd * (9 + rnd() * 2), y: v.y + 2 + Math.sin(a) * 5, z: v.z - 4 + rnd() * 6, vx: sd * (10 + rnd() * 12), vy: 7 + rnd() * 10, life: 3 + rnd() * 1.6, s0: 3.2 + rnd() * 1.8, s1: 4, rot: rnd() * 6, vr: (rnd() - 0.5) * 2, drag: 1.1, gravity: 4.5, sway: 4, tumble: 0.35, frame: 2 + (rnd() < 0.5 ? 0 : 1), a: 0.95 }); }
        zzz -= dt; if (x.mouthOpen > 0.4 && zzz < 0) { zzz = 0.24 / detail; letter(v.x + 4 + rnd() * 2, v.y + 0.5, v.z + 1, 1); }
        else if (zzz < -0.55 && reveal > 0.9) { zzz = 0.6 + rnd(); if (nap === 1 && dk < 0.1) { P.set(-6, 20.5, 3).applyQuaternion(f.quat); letter(P.x, P.y, P.z, 0.7); } }
        puffs.opacity = clamp01(reveal * 1.6 - 0.3); puffs.update(dt);
      },
      dispose() { free([head, air]); signT.dispose(); paint.dispose(); night.dispose(); },
    };
  },
};
export default def;
