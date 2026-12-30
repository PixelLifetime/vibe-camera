import { THREE, V, mat, patch, fuzz, canvasTexture, Particles, FacePaint, Overlay, pop, Spring, Wobble, clamp01, damp, lerp, smooth01, noise3, TAU, type VibeDef } from '../kit/index.ts';

/** Stork House: a whitewashed clay house under thatch, painted in the manner of Petrykivka, with a stork's family on the roof. */

const tones = new Map<string, THREE.Color>();
/** A colour made once and shared: never change it in place. */
const C = (s: string) => { let c = tones.get(s); if (!c) tones.set(s, (c = new THREE.Color(s))); return c; };
/** A fixed colour, or a function that sets it per point; a number it returns is the point's `kind` for the shader. */
type Ink = THREE.ColorRepresentation | ((c: THREE.Color, u: number, v: number, p: THREE.Vector3, n: THREE.Vector3) => void | number);
/** Grid surface at(u, v), both 0..1; `closed` joins u = 0 and u = 1. */
function grid(nu: number, nv: number, at: (u: number, v: number, o: THREE.Vector3) => void, closed = false) {
  const pos = new Float32Array((nu + 1) * (nv + 1) * 3), uv = new Float32Array((nu + 1) * (nv + 1) * 2), idx: number[] = [], p = V();
  for (let i = 0, k = 0; i <= nv; i++) for (let j = 0; j <= nu; j++, k++) { at(j / nu, i / nv, p); p.toArray(pos, k * 3); uv[k * 2] = j / nu; uv[k * 2 + 1] = i / nv; }
  for (let i = 0; i < nv; i++) for (let j = 0; j < nu; j++) { const a = i * (nu + 1) + j, b = a + nu + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  if (closed) { const n = g.attributes.normal as THREE.BufferAttribute, w = V(); for (let i = 0; i <= nv; i++) { const a = i * (nu + 1), b = a + nu; w.set(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize(); n.setXYZ(a, w.x, w.y, w.z); n.setXYZ(b, w.x, w.y, w.z); } }
  return g;
}
/** Round thing with half-axes. */
const egg = (x: number, y: number, z: number, w = 12, h = 8) => new THREE.SphereGeometry(1, w, h).scale(x, y, z);
/** Quick tube straight through the given points; r(k) is its radius. */
function wire(pts: THREE.Vector3[], r: (k: number) => number, sides = 5, flat = 1) {
  const n = pts.length - 1, t = V(), a = V(), b = V(), up = V(0.31, 0.2, 0.93);
  return grid(sides, n, (u, v, o) => {
    const i = Math.round(v * n), w = u * TAU, R = r(v); t.copy(pts[Math.min(n, i + 1)]).sub(pts[Math.max(0, i - 1)]).normalize();
    a.crossVectors(t, up).normalize(); b.crossVectors(a, t); o.copy(pts[i]).addScaledVector(a, Math.cos(w) * R).addScaledVector(b, Math.sin(w) * R * flat);
  }, true);
}
/** Many small parts in one draw call; each point has its own colour, roughness, metalness, kind and joint (an Object3D that may move). */
class Bag {
  private pos: number[] = []; private nor: number[] = []; private uvs: number[] = []; private col: number[] = []; private aux: number[] = []; private idx: number[] = [];
  add(g: THREE.BufferGeometry, ink: Ink, joint = 0, rough = 0.6, metal = 0, kind = 0) {
    const P = g.attributes.position.array, N = g.attributes.normal.array, U = g.attributes.uv?.array, I = g.index?.array, base = this.pos.length / 3, n = P.length / 3, p = V(), m = V(), c = new THREE.Color(), fn = typeof ink === 'function' ? ink : null;
    if (!fn) c.set(ink as THREE.ColorRepresentation);
    for (let i = 0, k = 0; i < n; i++, k += 3) {
      let q = kind; const u = U ? U[i * 2] : 0, v = U ? U[i * 2 + 1] : 0;
      if (fn) { const r = fn(c, u, v, p.set(P[k], P[k + 1], P[k + 2]), m.set(N[k], N[k + 1], N[k + 2])); if (typeof r === 'number') q = r; }
      this.pos.push(P[k], P[k + 1], P[k + 2]); this.nor.push(N[k], N[k + 1], N[k + 2]); this.uvs.push(u, v); this.col.push(c.r, c.g, c.b); this.aux.push(joint, rough, metal, q);
    }
    if (I) for (let i = 0; i < I.length; i++) this.idx.push(base + I[i]); else for (let i = 0; i < n; i++) this.idx.push(base + i);
    return this;
  }
  /** `key` and `chunk`: extra shader code after the colour is known (vKind, vObj, diffuseColor, roughnessFactor at hand). */
  mesh(joints: THREE.Object3D[], o: THREE.MeshStandardMaterialParameters = {}, soft = 0, key = '', code: { colour?: string; normal?: string; light?: string } = {}, uniforms: Record<string, THREE.IUniform> = {}) {
    const g = new THREE.BufferGeometry(), f = (a: number[], n: number) => new THREE.Float32BufferAttribute(a, n);
    g.setAttribute('position', f(this.pos, 3)); g.setAttribute('normal', f(this.nor, 3)); g.setAttribute('uv', f(this.uvs, 2)); g.setAttribute('color', f(this.col, 3)); g.setAttribute('aux', f(this.aux, 4)); g.setIndex(this.idx);
    const m = patch(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, ...o }), 'ukr' + key + joints.length, (s) => {
      s.uniforms.uJ = { value: joints.map((j) => j.matrixWorld) }; Object.assign(s.uniforms, uniforms);
      s.vertexShader = `attribute vec4 aux; varying vec3 vAux; varying vec3 vObj; varying vec2 vTex; uniform mat4 uJ[${joints.length}];\n` + s.vertexShader.replace('#include <beginnormal_vertex>', 'mat4 jm=uJ[int(aux.x+0.5)]; vec3 objectNormal=mat3(jm)*normal;').replace('#include <begin_vertex>', 'vec3 transformed=(jm*vec4(position,1.0)).xyz; vAux=aux.yzw; vObj=position; vTex=uv;');
      s.fragmentShader = `varying vec3 vAux; varying vec3 vObj; varying vec2 vTex; ${Object.keys(uniforms).map((k) => `uniform ${uniforms[k].value?.isTexture ? 'sampler2D' : typeof uniforms[k].value === 'number' ? 'float' : 'vec4'} ${k};`).join(' ')}\n` + s.fragmentShader
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=vAux.x; float vKind=vAux.z;' + (code.colour ?? '')).replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vAux.y;')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + (code.normal ?? '')).replace('#include <opaque_fragment>', (code.light ?? '') + '\n#include <opaque_fragment>');
    });
    const mesh = new THREE.Mesh(g, soft ? fuzz(m, soft) : m); mesh.frustumCulled = false; return mesh;
  }
}
const joint = (x = 0, y = 0, z = 0, parent?: THREE.Object3D) => { const j = new THREE.Object3D(); j.position.set(x, y, z); parent?.add(j); return j; };
/** Smooth curve through [x, a, b, c ...] rows. */
function curve(rows: number[][]) {
  const n = rows.length;
  return (x: number, c: number) => {
    let i = 0; while (i < n - 2 && x > rows[i + 1][0]) i++;
    const A = rows[i], B = rows[i + 1], h = B[0] - A[0], t = clamp01((x - A[0]) / h), P = rows[Math.max(0, i - 1)], N = rows[Math.min(n - 1, i + 2)];
    const ma = ((B[c] - P[c]) / Math.max(1e-4, B[0] - P[0])) * h, mb = ((N[c] - A[c]) / Math.max(1e-4, N[0] - A[0])) * h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * A[c] + (t3 - 2 * t2 + t) * ma + (3 * t2 - 2 * t3) * B[c] + (t3 - t2) * mb;
  };
}
/** Frees shapes, materials and the pictures they hold. */
function freeAll(groups: THREE.Group[]) {
  for (const g of groups) g.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); for (const a of m.material ? [m.material].flat() : []) { for (const k of ['map', 'bumpMap'] as const) (a as THREE.MeshStandardMaterial)[k]?.dispose(); a.dispose(); } });
}

const RED = '#d8202a', DEEP = '#8c0f1c', YELLOW = '#ffc91f', ORANGE = '#f5861a', GREEN = '#2f8c3c', DARK = '#12522b', LIGHT = '#93c83e', BLUE = '#2c62c4', SKY = '#86b9ee', LIME = '#fbf7ec';

// ---------------------------------------------------------------- Petrykivka painting: every mark is one stroke of a cat-hair brush
/** Collects strokes in the order they are painted; a second picture keeps that order, so that they can appear one after another. */
class Petrykivka {
  private list: ((c: CanvasRenderingContext2D, ink: (a: string, b: string, x0: number, y0: number, x1: number, y1: number) => string | CanvasGradient, real: boolean) => void)[] = [];
  /** "Seed": pressed down at x, y, then lifted along `a`; two colours on one brush. */
  seed(x: number, y: number, a: number, l: number, w: number, c1: string, c2 = c1, bend = 0) {
    this.list.push((c, ink, real) => {
      const ca = Math.cos(a), sa = Math.sin(a), at = (u: number, v: number): [number, number] => { const q = v + bend * l * u * u; return [x + ca * u * l - sa * q, y + sa * u * l + ca * q]; }, tip = at(1, 0), back = at(-0.12, 0);
      c.fillStyle = ink(c1, c2, x, y, tip[0], tip[1]); c.beginPath(); c.moveTo(...back); c.bezierCurveTo(...at(-0.10, -w), ...at(0.45, -w * 0.95), ...tip); c.bezierCurveTo(...at(0.45, w * 0.95), ...at(-0.10, w), ...back); c.fill(); if (!real) edge(c);
      if (real && l > 9) { c.strokeStyle = 'rgba(255,255,255,0.20)'; c.lineWidth = Math.max(0.6, w * 0.13); c.beginPath(); c.moveTo(...at(0.08, -w * 0.32)); c.quadraticCurveTo(...at(0.4, -w * 0.42), ...at(0.72, -w * 0.08)); c.stroke(); }
    }); return this;
  }
  /** Finger or brush dab: a berry. */
  dab(x: number, y: number, r: number, c1: string, c2 = c1) { this.list.push((c, ink, real) => { c.fillStyle = ink(c2, c1, x - r, y - r, x + r * 0.6, y + r * 0.6); c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); if (!real) edge(c); if (real && r < 14) { c.fillStyle = 'rgba(255,255,255,0.5)'; c.beginPath(); c.arc(x - r * 0.35, y - r * 0.35, r * 0.2, 0, TAU); c.fill(); } }); return this; }
  /** Crescent that hugs a circle. */
  hug(x: number, y: number, r: number, a0: number, a1: number, w: number, c1: string, c2 = c1) { this.list.push((c, ink, real) => { c.fillStyle = ink(c1, c2, x + Math.cos(a0) * r, y + Math.sin(a0) * r, x + Math.cos(a1) * r, y + Math.sin(a1) * r); c.beginPath(); for (let i = 0; i <= 14; i++) { const k = i / 14, a = lerp(a0, a1, k), q = r + w * Math.sin(Math.pow(k, 0.7) * Math.PI); c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } for (let i = 14; i >= 0; i--) { const a = lerp(a0, a1, i / 14); c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } c.fill(); if (!real) edge(c); }); return this; }
  stem(p: number[], w: number, s: string) { this.list.push((c, ink, real) => { c.strokeStyle = ink(s, s, 0, 0, 1, 1); c.lineWidth = real ? w : w + 3; c.lineCap = 'round'; c.beginPath(); c.moveTo(p[0], p[1]); c.bezierCurveTo(p[2], p[3], p[4], p[5], p[6], p[7]); c.stroke(); }); return this; }
  /** "Comb": seeds that fan out from one place. */
  comb(x: number, y: number, a: number, n: number, spread: number, l: number, w: number, c1: string, c2 = c1, off = 0) { for (let i = 0; i < n; i++) { const k = n > 1 ? i / (n - 1) - 0.5 : 0, b = a + k * spread, m = l * (1 - 0.9 * k * k); this.seed(x + Math.cos(b) * (off + m), y + Math.sin(b) * (off + m), b + Math.PI, m, w, c1, c2, k * 0.25); } return this; }
  /** The onion flower: crescents round a heart, a comb that opens at its top. */
  onion(x: number, y: number, r: number, a: number, cs: string[]) {
    this.comb(x, y, a, 11, 2.9, r * 0.60, r * 0.15, cs[0], cs[1], r * 0.60); this.dab(x, y, r * 0.80, cs[2]);
    for (let i = 0; i < 3; i++) { const q = r * (0.68 - i * 0.18), c1 = cs[i % 2], c2 = i % 2 ? cs[0] : cs[1]; for (const s of [1, -1]) this.hug(x + Math.cos(a) * r * 0.05 * i, y + Math.sin(a) * r * 0.05 * i, q, a + s * (Math.PI - 0.2), a + s * (0.36 + 0.1 * i), r * 0.21, c1, c2); }
    this.comb(x + Math.cos(a + Math.PI) * r * 0.22, y + Math.sin(a + Math.PI) * r * 0.22, a, 5, 1.3, r * 0.42, r * 0.085, '#ffffff', cs[1], r * 0.05); for (let i = 0; i < 7; i++) { const b = a + Math.PI + (i - 3) * 0.42; this.dab(x + Math.cos(b) * r * 1.0, y + Math.sin(b) * r * 1.0, r * 0.06, cs[0]); } return this;
  }
  /** Curly round flower out of rings of seeds. */
  curly(x: number, y: number, r: number, c1: string, c2: string, c3: string, n = 13) { for (let i = 0; i < n; i++) { const b = (i / n) * TAU; this.seed(x + Math.cos(b) * r, y + Math.sin(b) * r, b + Math.PI, r * 0.72, r * 0.2, c1, c2, 0.12); } for (let i = 0; i < n - 4; i++) { const b = (i / (n - 4)) * TAU + 0.2; this.seed(x + Math.cos(b) * r * 0.56, y + Math.sin(b) * r * 0.56, b + Math.PI, r * 0.38, r * 0.12, c3, c2, -0.1); } return this.dab(x, y, r * 0.2, c3); }
  /** Ferny leaf: pairs of seeds along a curved rib. */
  fern(x: number, y: number, a: number, l: number, bend: number, n = 7, c1 = GREEN, c2 = LIGHT) { const at = (k: number) => [x + Math.cos(a + bend * k * 0.5) * l * k, y + Math.sin(a + bend * k * 0.5) * l * k, a + bend * k]; this.stem([x, y, at(0.35)[0], at(0.35)[1], at(0.7)[0], at(0.7)[1], at(1)[0], at(1)[1]], Math.max(1, l * 0.025), DARK); for (let i = 0; i < n; i++) { const k = 0.16 + (0.8 * i) / n, p = at(k), m = l * 0.36 * (1.12 - k) * Math.sin((k * 0.8 + 0.25) * Math.PI) ** 0.5; for (const s of [1, -1]) this.seed(p[0] + Math.cos(p[2] + s * 0.95) * m, p[1] + Math.sin(p[2] + s * 0.95) * m, p[2] + s * 0.95 + Math.PI, m, m * 0.24, i % 2 ? c1 : c2, DARK, s * -0.18); } const e = at(1); return this.seed(e[0] + Math.cos(e[2]) * l * 0.12, e[1] + Math.sin(e[2]) * l * 0.12, e[2] + Math.PI, l * 0.2, l * 0.05, c2, DARK); }
  kalyna(x: number, y: number, r: number, n = 9) { for (let i = 0; i < n; i++) { const b = i * 2.4, q = r * Math.sqrt((i + 0.4) / n); this.dab(x + Math.cos(b) * q, y + Math.sin(b) * q, r * 0.29, RED, '#ff6a4a'); } return this; }
  draw(c: CanvasRenderingContext2D, order?: CanvasRenderingContext2D, k = 1) {
    this.list.forEach((f, i) => { f(c, (a, b, x0, y0, x1, y1) => { if (a === b) return a; const g = c.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, a); g.addColorStop(0.35, a); g.addColorStop(1, b); return g; }, true); if (order) { const v = Math.round(18 + (237 * (i + 1)) / this.list.length), s = `rgb(${v},${v},${v})`; order.save(); order.scale(k, k); f(order, () => s, false); order.restore(); } });
  }
}

const edge = (c: CanvasRenderingContext2D) => { c.strokeStyle = c.fillStyle; c.lineWidth = 3; c.stroke(); };

// ---------------------------------------------------------------- the ground plan: a box with soft corners, walked by length from the middle of the front
const ring = (a: number, A: number, B: number, e: number, y: number, o: THREE.Vector3) => { const s = Math.sin(a), c = Math.cos(a); return o.set(A * Math.sign(s) * Math.abs(s) ** e, y, B * Math.sign(c) * Math.abs(c) ** e); };
const WALK = (() => { const n = 1600, len = new Float32Array(n + 1), p = V(), q = V(); ring(-Math.PI, 9.4, 9.2, 0.34, 0, q); for (let i = 1; i <= n; i++) { ring(-Math.PI + (i / n) * TAU, 9.4, 9.2, 0.34, 0, p); len[i] = len[i - 1] + p.distanceTo(q); q.copy(p); } return { n, len, total: len[n] }; })();
/** Angle for a share f (0..1) of the way round; 0.5 is the middle of the front. */
const walk = (f: number) => { const want = clamp01(f) * WALK.total; let a = 0, b = WALK.n; while (b - a > 1) { const m = (a + b) >> 1; if (WALK.len[m] < want) a = m; else b = m; } return -Math.PI + ((a + (want - WALK.len[a]) / Math.max(1e-5, WALK.len[b] - WALK.len[a])) / WALK.n) * TAU; };

const def: VibeDef = {
  id: 'khata',
  colors: ['#2c62c4', '#ffd45a'],
  create({ rnd, detail }) {
    const head = new THREE.Group(), air = new THREE.Group();
    const between = (a: number, b: number) => a + rnd() * (b - a);
    const M = new THREE.Matrix4(), S = V(), P = V(), D = V(), Q = new THREE.Quaternion();

    // --- whitewashed walls, a blue foot, flowers that paint themselves
    const house = new THREE.Group(), roof = new THREE.Group(); head.add(house); house.add(roof);
    const WH = 5.9, SPAN = 27, TW = 1024, TH = Math.round((WH / SPAN) * TW), px = TW / SPAN; // the picture covers 27 cm round the front
    const uGrow = { value: 0 }, orderC = document.createElement('canvas'); orderC.width = TW / 2; orderC.height = Math.round(TH / 2); const oc = orderC.getContext('2d')!; oc.fillStyle = '#000'; oc.fillRect(0, 0, TW, TH);
    const STRIPE = 1.55, WX = 5.55, WY = 3.55, wallT = canvasTexture(TW, TH, (c) => {
      c.fillStyle = LIME; c.fillRect(0, 0, TW, TH); for (let i = 0; i < 260; i++) { c.fillStyle = `rgba(${rnd() < 0.6 ? '170,150,120' : '255,255,255'},0.07)`; c.beginPath(); c.ellipse(rnd() * TW, rnd() * TH, 6 + rnd() * 40, 3 + rnd() * 10, rnd(), 0, TAU); c.fill(); }
      const sy = TH - STRIPE * px; c.fillStyle = '#2f66b8'; c.beginPath(); c.moveTo(0, TH); c.lineTo(0, sy); for (let x = 0; x <= TW; x += 16) c.lineTo(x, sy + 1.6 * Math.sin(x * 0.03)); c.lineTo(TW, TH); c.fill(); c.fillStyle = 'rgba(255,255,255,0.85)'; for (let x = 10; x < TW; x += 22) { c.beginPath(); c.arc(x, sy + 9, 3, 0, TAU); c.fill(); }
      const cx = TW / 2, X = (cm: number) => cx + cm * px, Yy = (cm: number) => TH - cm * px, p = new Petrykivka();
      // the bouquet between the windows
      p.stem([X(0), Yy(1.7), X(-0.2), Yy(2.6), X(0.2), Yy(3), X(0), Yy(3.6)], 4, DARK); for (const s of [1, -1]) p.fern(X(s * 0.1), Yy(1.9), s > 0 ? -0.35 : Math.PI + 0.35, 1.7 * px, -s * 0.9, 6).stem([X(0), Yy(2.2), X(s * 0.8), Yy(2.6), X(s * 1.5), Yy(3.2), X(s * 1.55), Yy(3.9)], 3, DARK).curly(X(s * 1.62), Yy(4.0), 0.60 * px, ORANGE, YELLOW, DEEP, 11).fern(X(s * 0.3), Yy(4.4), s > 0 ? -1.0 : Math.PI + 1.0, 1.15 * px, s * 0.5, 5).kalyna(X(s * 0.95), Yy(2.75), 0.30 * px, 7);
      p.onion(X(0), Yy(3.85), 0.98 * px, -Math.PI / 2, [RED, YELLOW, DEEP]);
      // garlands beside and under each window, and one along the top
      for (const s of [1, -1]) { p.stem([X(s * 2.4), Yy(1.95), X(s * 4), Yy(1.65), X(s * 7), Yy(1.7), X(s * 8.9), Yy(2.1)], 2.5, DARK); for (let i = 0; i < 9; i++) { const q = s * (2.9 + i * 0.68); p.seed(X(q), Yy(1.98 + 0.12 * (i % 2)), s > 0 ? 2.4 : 0.74, 0.42 * px, 0.1 * px, i % 2 ? LIGHT : GREEN, DARK); if (i % 3 === 1) p.curly(X(q), Yy(1.95), 0.32 * px, i % 2 ? BLUE : RED, i % 2 ? SKY : ORANGE, YELLOW, 9); }
        p.onion(X(s * 10.2), Yy(3.6), 0.95 * px, -Math.PI / 2, [BLUE, SKY, '#1a3a86']).fern(X(s * 10.2), Yy(2.7), s > 0 ? -0.5 : Math.PI + 0.5, 1.5 * px, -s * 0.8, 6).fern(X(s * 10.2), Yy(2.7), s > 0 ? Math.PI + 0.5 : -0.5, 1.2 * px, s * 0.8, 5).kalyna(X(s * 11.6), Yy(4.6), 0.4 * px, 9);
        for (let i = 0; i < 11; i++) { const q = s * (0.7 + i * 0.82); p.seed(X(q), Yy(5.35 + 0.10 * Math.sin(i * 1.9)), s > 0 ? Math.PI + 0.25 : -0.25, 0.62 * px, 0.12 * px, i % 2 ? RED : GREEN, i % 2 ? YELLOW : LIGHT, 0.1 * s); if (i % 2) p.dab(X(q + s * 0.3), Yy(5.12), 0.09 * px, BLUE, SKY); } }
      p.draw(c, oc, 0.5);
    });
    const orderT = new THREE.CanvasTexture(orderC); orderT.colorSpace = THREE.NoColorSpace;
    const wallG = grid(88, 9, (u, v, o) => { const a = walk(u), y = v * (WH + 0.6); ring(a, 9.4, 9.2, 0.34, y, o); const n = 0.10 * noise3(o.x * 0.3, y * 0.5, o.z * 0.3) + (y < STRIPE ? 0.14 : 0); o.x *= 1 + n * 0.1; o.z *= 1 + n * 0.1; }, true);
    { const uv = wallG.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) - 0.5) * (WALK.total / SPAN) + 0.5, Math.min(0.997, (uv.getY(i) * (WH + 0.6)) / WH)); }
    const uLamp = { value: 0 }, wallM = patch(mat.std({ map: wallT, roughness: 0.92, side: THREE.DoubleSide, envMapIntensity: 0.7 }), 'khatawall', (s) => {
      s.uniforms.uOrder = { value: orderT }; s.uniforms.uGrow = uGrow; s.uniforms.uLamp = uLamp; s.vertexShader = 'varying float vH;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vH=position.y;');
      s.fragmentShader = 'uniform sampler2D uOrder; uniform float uGrow,uLamp; varying float vH;\n' + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        float od=texture2D(uOrder,vMapUv).r; if(od>uGrow) diffuseColor.rgb=vH<${STRIPE.toFixed(2)}?vec3(0.03,0.13,0.48):vec3(0.95,0.93,0.84); diffuseColor.rgb*=mix(1.0,0.52,smoothstep(3.9,5.9,vH));`);
    }); house.add(new THREE.Mesh(wallG, wallM));

    // --- thatch: thick, stepped, with soft rounded eaves
    const straw = canvasTexture(512, 512, (c) => {
      c.fillStyle = '#b48b45'; c.fillRect(0, 0, 512, 512); c.lineCap = 'round';
      for (let i = 0; i < 2600; i++) { const x = rnd() * 512, y = rnd() * 512, l = 30 + rnd() * 90, t = rnd(), s = t < 0.3 ? '92,62,24' : t < 0.55 ? '236,200,116' : t < 0.8 ? '200,158,84' : '150,128,84'; c.strokeStyle = `rgba(${s},${0.25 + rnd() * 0.45})`; c.lineWidth = 0.8 + rnd() * 2; for (const dx of [0, x < 20 ? 512 : x > 492 ? -512 : 0]) { c.beginPath(); c.moveTo(x + dx, y); c.lineTo(x + dx + rnd() * 8 - 4, y + l); c.stroke(); } }
      for (let k = 0; k < 5; k++) { const y = 512 - (0.27 + k * 0.135) * 512, g = c.createLinearGradient(0, y - 4, 0, y + 34); g.addColorStop(0, 'rgba(255,226,150,0.35)'); g.addColorStop(0.12, 'rgba(60,34,8,0.55)'); g.addColorStop(1, 'rgba(60,34,8,0)'); c.fillStyle = g; c.fillRect(0, y - 4, 512, 38); }
      for (let i = 0; i < 26; i++) { c.fillStyle = `rgba(110,130,60,${0.06 + rnd() * 0.12})`; c.beginPath(); c.ellipse(rnd() * 512, rnd() * 380, 10 + rnd() * 40, 6 + rnd() * 16, 0, 0, TAU); c.fill(); }
      const g = c.createLinearGradient(0, 512, 0, 400); g.addColorStop(0, 'rgba(50,28,6,0.9)'); g.addColorStop(0.45, 'rgba(70,40,10,0.45)'); g.addColorStop(1, 'rgba(70,40,10,0)'); c.fillStyle = g; c.fillRect(0, 400, 512, 112);
    }, { repeat: [4, 1] });
    const slope = curve([[0, 9.0, 8.8, 0.36, 0.95], [0.07, 11.3, 11.2, 0.42, 0.05], [0.12, 12.2, 12.1, 0.46, -0.10], [0.17, 12.75, 12.6, 0.48, 0.28], [0.22, 12.65, 12.45, 0.50, 1.05], [0.30, 11.9, 11.5, 0.54, 1.95], [0.5, 9.9, 8.6, 0.62, 3.6], [0.72, 7.9, 5.1, 0.75, 5.0], [0.9, 6.5, 2.0, 0.9, 5.65], [1, 6.0, 0.02, 1, 5.75]]);
    const onRoof = (f: number, k: number, o: THREE.Vector3) => { const a = walk(f), st = k > 0.24 && k < 0.93 ? (((k - 0.27) / 0.135) % 1 + 1) % 1 : 0, lift = k > 0.24 && k < 0.93 ? 0.34 * (1 - st) : 0; ring(a, slope(k, 1) + lift, Math.max(0.02, slope(k, 2) + lift), slope(k, 3), slope(k, 4) + lift * 0.4 + 0.10 * noise3(f * 30, k * 6, 2) * (1 - k), o); o.y += k < 0.3 ? -0.45 * Math.cos(a) * Math.cos(a) * (Math.cos(a) > 0 ? 1 : 0.3) * (1 - k / 0.3) : 0; return o; };
    const roofG = grid(72, 40, (u, v, o) => onRoof(u, v, o), true), roofM = mat.std({ map: straw, bumpMap: straw, bumpScale: 2.2, roughness: 0.95, side: THREE.DoubleSide, envMapIntensity: 0.55 }); roof.add(new THREE.Mesh(roofG, roofM));
    const fringe = new THREE.InstancedMesh(wire([V(0, 0, 0), V(0.05, -0.5, 0.05), V(0, -1, 0)], (k) => 0.075 * (1.2 - 0.6 * k), 3), mat.std({ roughness: 0.8, side: THREE.DoubleSide }), 300); { const col = new THREE.Color(); for (let i = 0; i < 300; i++) { const f = 0.12 + 0.76 * ((i + rnd()) / 300), k = between(0.10, 0.19); onRoof(f, k, P); const a = walk(f); D.set(Math.sin(a) * between(0.15, 0.9), -1, Math.cos(a) * between(0.15, 0.9)).normalize(); Q.setFromUnitVectors(S.set(0, -1, 0), D); const l = between(0.6, 1.25); M.compose(P, Q, S.set(1.2, l, 1.2)); fringe.setMatrixAt(i, M); fringe.setColorAt(i, col.set(['#e6c06a', '#c69a48', '#f3d68c', '#9c7434'][i % 4])); } } fringe.frustumCulled = false; roof.add(fringe);

    // --- joints and everything that is not wall or thatch
    const jHouse = joint(), jRoof = joint(0, 0, 0, jHouse), J: THREE.Object3D[] = [jHouse, jRoof], bag = new Bag(), nj = (x: number, y: number, z: number, p: THREE.Object3D) => { const j = joint(x, y, z, p); J.push(j); return j; }, id = (j: THREE.Object3D) => J.indexOf(j), FZ = 9.28;
    // windows, each with two shutters that shut when the eye below does
    const panes: THREE.Object3D[][] = [];
    for (const s of [1, -1]) {
      const x = s * WX, W2 = 1.35, H2 = 1.42; bag.add(new THREE.BoxGeometry(W2 * 2, H2 * 2, 0.1).translate(x, WY, FZ), (c, _u, _v, p) => { c.set('#24324a').lerp(C('#4d6a8c'), clamp01((p.y - WY) / H2 * 0.5 + 0.5)); return 6; }, 0, 0.12);
      for (const [dx, dy, w, h] of [[0, H2, W2 + 0.2, 0.17], [0, -H2, W2 + 0.2, 0.17], [W2, 0, 0.17, H2 + 0.17], [-W2, 0, 0.17, H2 + 0.17]]) bag.add(new THREE.BoxGeometry(w * 2, h * 2, 0.42).translate(x + dx, WY + dy, FZ + 0.08), '#2a5cb0', 0, 0.55); bag.add(new THREE.BoxGeometry(0.14, H2 * 2, 0.2).translate(x, WY, FZ + 0.08), '#fdf9ee', 0, 0.6); bag.add(new THREE.BoxGeometry(W2 * 2, 0.14, 0.2).translate(x, WY + 0.35, FZ + 0.08), '#fdf9ee', 0, 0.6);
      bag.add(new THREE.BoxGeometry(W2 * 2 + 0.9, 0.16, 0.95).translate(x, WY - H2 - 0.2, FZ + 0.4), '#e9e0cc', 0, 0.8);
      for (const q of [1, -1]) bag.add(grid(3, 5, (u, v, o) => o.set(x + q * lerp(W2 - 0.1, lerp(0.35, 0.95, v), u), WY + H2 - 0.2 - v * 1.7, FZ + 0.09 + 0.05 * Math.sin(u * 9))), (c, _u, v) => { c.set(v > 0.9 ? RED : '#ffffff').multiplyScalar(0.9); return 7; }, 0, 0.9);
      panes.push([1, -1].map((q) => { const j = nj(x + q * (W2 + 0.18), WY, FZ + 0.36, jHouse), n = id(j), w = W2 + 0.12, bx = (dx: number, dy: number, bw: number, bh: number, z: number, ink: Ink, r = 0.5) => bag.add(new THREE.BoxGeometry(bw, bh, z).translate(q * dx, dy, 0), ink, n, r); bx(w / 2, 0, w, H2 * 2 + 0.2, 0.14, '#3f7fd2'); for (const [dx, dy, bw, bh] of [[w / 2, H2, w, 0.26], [w / 2, -H2, w, 0.26], [0.13, 0, 0.26, H2 * 2 + 0.2], [w - 0.13, 0, 0.26, H2 * 2 + 0.2]]) bx(dx, dy, bw, bh, 0.26, '#1f4c9c');
        for (const z of [1, -1]) { for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; bag.add(egg(0.19, 0.11, 0.05, 6, 4).rotateZ(a).translate(q * w / 2 + Math.cos(a) * 0.24, 0.25 + Math.sin(a) * 0.24, z * 0.09), i % 2 ? YELLOW : '#ff6a3a', n, 0.6); } bag.add(egg(0.12, 0.12, 0.07, 6, 4).translate(q * w / 2, 0.25, z * 0.1), DEEP, n, 0.6); for (const l of [1, -1]) bag.add(egg(0.3, 0.09, 0.05, 6, 4).rotateZ(l * 0.8).translate(q * w / 2 + l * 0.2, -0.42, z * 0.09), LIGHT, n, 0.6); } return j; }));
    }
    // wattle fence round the edge, with a jug and a pot drying on its posts
    const fenceAt = (f: number, y: number, o: THREE.Vector3, off = 0) => { const a = walk(f), n = off / 11; return ring(a, 11.35 * (1 + n), 11.0 * (1 + n), 0.5, y, o); }, rod = ['#8a6338', '#a57b48', '#6f4c28', '#b88d58', '#7d5830'];
    const F0 = 0.03, F1 = 0.97, posts = 32; for (let r = 0; r < 6; r++) bag.add(wire(Array.from({ length: 126 }, (_, i) => { const k = i / 125, f = lerp(F0, F1, k); return fenceAt(f, -1.62 + r * 0.38 + 0.06 * Math.sin(i * 0.9 + r), V(), 0.30 * Math.sin(k * (posts - 1) * Math.PI + (r % 2) * Math.PI)); }), () => 0.19, 5), (c, u, v) => { c.set(rod[(r * 2 + Math.floor(v * 9)) % 5]).multiplyScalar(0.75 + 0.3 * Math.cos(u * TAU)); }, 0, 0.85);
    bag.add(grid(56, 3, (u, v, o) => { const a = walk(u); fenceAt(u, -1.75, o, 0.1); o.x = lerp(o.x, Math.sin(a) * 7.1, v); o.z = lerp(o.z, Math.cos(a) * 8.0, v); o.y += 0.5 * Math.sin(v * 1.6); }, true), (c, u, v) => { c.set('#3f7d2c').lerp(C('#1c3d18'), v * 0.8).multiplyScalar(0.9 + 0.2 * Math.sin(u * 190)); }, 0, 1);
    const tops: THREE.Vector3[] = []; for (let i = 0; i < posts; i++) { const f = lerp(F0, F1, (i + 0.5) / posts), h = i === 11 || i === 20 ? 2.1 : between(0.7, 1.15), b = fenceAt(f, -1.95, V()), t = fenceAt(f + between(-0.002, 0.002), h, V()); bag.add(wire([b, V().lerpVectors(b, t, 0.5), t, V().copy(t).add(V(0, 0.12, 0))], (k) => (k > 0.9 ? 0.09 : 0.27), 6), (c, _u, v) => { c.set(v > 0.9 ? '#e0bd86' : rod[i % 5]); }, 0, 0.85); if (i === 11 || i === 20) tops.push(t); }
    const clay = (rows: number[][], at: THREE.Vector3, flip: number, bands: number[]) => { const g = curve(rows); bag.add(grid(16, 12, (u, v, o) => { const a = u * TAU; o.set(Math.sin(a) * g(v, 1), flip * g(v, 2), Math.cos(a) * g(v, 1)); }, true).translate(at.x, at.y, at.z), (c, _u, v) => { c.set('#a4512a').lerp(C('#6d2f14'), v * 0.4); for (const b of bands) if (Math.abs(v - b) < 0.05) c.set('#f3e2b8'); }, 0, 0.3); };
    clay([[0, 0.02, 1.9], [0.12, 0.62, 1.85], [0.4, 1.05, 1.0], [0.6, 0.72, 0.1], [0.75, 0.62, -0.3], [0.92, 0.82, -0.75], [1, 0.72, -0.8]], tops[1].clone().add(V(0, 0.1, 0)), 1, [0.34, 0.5]);
    // the cat has taken the other post
    const cat = nj(tops[0].x, tops[0].y + 0.05, tops[0].z, jHouse), catH = nj(0, 2.25, 0.35, cat), tail = nj(0, 0.4, -0.6, cat), tail2 = nj(0.0, -1.5, 0, tail), fur = C('#3a3540'), fur2 = C('#5d5665'), catI: Ink = (c, _u, _v, p, n) => { c.copy(fur).lerp(fur2, clamp01(0.4 + n.y * 0.4 + 0.3 * Math.sin(p.y * 7))); };
    bag.add(egg(0.95, 1.35, 1.0, 12, 9).translate(0, 1.0, -0.1), catI, id(cat), 0.95).add(egg(0.55, 0.8, 0.4, 8, 6).translate(0, 1.05, 0.72), '#fbf6ee', id(cat), 0.95); for (const s of [-1, 1]) bag.add(egg(0.27, 0.75, 0.3, 7, 5).translate(s * 0.36, 0.55, 0.85), catI, id(cat), 0.95).add(egg(0.3, 0.2, 0.4, 7, 5).translate(s * 0.36, -0.02, 1.05), '#fbf6ee', id(cat), 0.95);
    bag.add(egg(0.92, 0.8, 0.82, 13, 9), catI, id(catH), 0.95).add(egg(0.42, 0.3, 0.3, 8, 6).translate(0, -0.22, 0.68), '#fbf6ee', id(catH), 0.95).add(egg(0.12, 0.09, 0.08, 5, 4).translate(0, -0.08, 0.97), '#ff8f95', id(catH), 0.5);
    const catL = [1, -1].map((s) => { bag.add(wire([V(s * 0.55, 0.45, 0), V(s * 0.72, 0.95, 0), V(s * 0.76, 1.25, 0)], (k) => 0.42 * (1.05 - k), 4), catI, id(catH), 0.95).add(egg(0.25, 0.27, 0.12, 8, 6).translate(s * 0.38, 0.12, 0.72), '#ffd23a', id(catH), 0.1).add(egg(0.08, 0.22, 0.08, 5, 5).translate(s * 0.38, 0.12, 0.81), '#120c10', id(catH), 0.1); const l = nj(s * 0.38, 0.4, 0.72, catH); bag.add(egg(0.3, 0.3, 0.17, 8, 6).translate(0, -0.28, 0.06), fur, id(l), 0.95); return l; });
    bag.add(wire([V(0, 0, 0), V(0.1, -0.7, -0.1), V(0, -1.5, 0)], () => 0.27, 6), catI, id(tail), 0.95).add(wire([V(0, 0, 0), V(0.1, -0.8, 0.1), V(0.4, -1.5, 0.3), V(1.0, -1.7, 0.4)], (k) => 0.27 - 0.08 * k, 6), catI, id(tail2), 0.95);
    // hollyhocks, a sunflower, marigolds
    const disc = (at: THREE.Vector3, look: THREE.Vector3, r: number, n: number, cup: number, ink: Ink, jn: number, wav = 0.12) => { Q.setFromUnitVectors(V(0, 0, 1), look.clone().normalize()); bag.add(grid(n * 2, 3, (u, v, o) => { const a = u * TAU, q = r * v * (1 - wav + wav * Math.abs(Math.sin(a * n * 0.5)) * 1.6); o.set(Math.cos(a) * q, Math.sin(a) * q, cup * v * v * r - 0.12 * r * Math.sin(a * n) * v); }).applyMatrix4(M.compose(at, Q, S.set(1, 1, 1))), ink, jn, 0.75); };
    const plants = [[10.6, 5.6, 7.6, ['#ff9fc4', '#d81f5e'], 0.12], [-11.9, 3.4, 6.6, ['#fff3f0', '#e0567e'], -0.1], [12.3, 3.2, 5.3, ['#d3203c', '#6a0820'], 0.26]].map(([x, z, h, cs, lean]) => { const j = nj(x as number, -1.6, z as number, jHouse), n = id(j), H = h as number, [a, b] = cs as string[], top = (k: number) => V((lean as number) * H * k * k, H * k, 0); bag.add(wire([top(0), top(0.35), top(0.7), top(1)], (k) => 0.17 * (1.1 - 0.7 * k), 5), GREEN, n, 0.8);
      for (let i = 0; i < 7; i++) { const k = 0.26 + i * 0.108, s = i % 2 ? 1 : -1, r = i > 5 ? 0.42 : 1.08 * (1.12 - k * 0.62), p = top(k).add(V(s * 0.55, 0, 0.55)); disc(p, V(s * 0.35 + (x as number) * 0.02, 0.12, 1), r, 5, 0.42, (c, _u, v) => { c.set(b).lerp(C(a), smooth01(v * 1.7 - 0.35)); if (v < 0.05) c.set('#ffe07a'); }, n); bag.add(egg(r * 0.16, r * 0.16, r * 0.3, 6, 5).translate(p.x, p.y, p.z + 0.15 * r), '#fff0a0', n, 0.7); if (i < 5) disc(top(k - 0.06).add(V(-s * 0.75, -0.25, 0.25)), V(-s * 0.6, 0.35, 0.8), 0.92 * (1.1 - k), 5, -0.2, (c, _u, v) => { c.set(DARK).lerp(C(LIGHT), v * 0.6); }, n); } bag.add(egg(0.24, 0.3, 0.24, 6, 5).translate(top(1).x, H + 0.1, 0), LIGHT, n, 0.8); return j; });
    const sunJ = nj(-11.6, -1.7, 8.2, jHouse), sn = id(sunJ), sc = V(-1.0, 5.3, 0.6); bag.add(wire([V(0, 0, 0), V(-0.2, 2.6, 0), V(-0.75, 4.2, 0), V(-1.0, 5.2, 0.2)], () => 0.2, 6), '#4f8f36', sn, 0.8); for (const [y, s] of [[2.6, 1], [3.9, -1]]) disc(V(-0.35 + s * 0.8, y, 0.5), V(s * 0.5, 0.5, 0.7), 1.0, 4, -0.2, (c, _u, v) => { c.set(DARK).lerp(C('#6cae3c'), v * 0.8); }, sn);
    for (const [n, R, w, z] of [[16, 2.15, 0.36, 0], [14, 1.85, 0.34, 0.16]] as const) for (let i = 0; i < n; i++) { const a = (i / n) * TAU + z * 2; bag.add(grid(2, 3, (u, v, o) => { const q = (u * 2 - 1) * w * Math.sin((v * 0.86 + 0.14) * Math.PI) ** 0.7, r = lerp(0.85, R, v); o.set(sc.x + Math.cos(a) * r - Math.sin(a) * q, sc.y + Math.sin(a) * r + Math.cos(a) * q, sc.z + z + 0.25 * v * v - 0.12 * (1 - Math.abs(u * 2 - 1)) * v); }), (c, _u, v) => { c.set('#e98c08').lerp(C('#ffd62e'), smooth01(v * 1.5)); }, sn, 0.75); } bag.add(egg(1.08, 1.08, 0.42, 16, 9).translate(sc.x, sc.y, sc.z + 0.12), (c, _u, _v, p) => { const r = Math.hypot(p.x - sc.x, p.y - sc.y); c.set(r < 0.45 ? '#6c7a2a' : r < 0.85 ? '#4a2410' : '#b86f18').multiplyScalar(0.8 + 0.35 * Math.sin(p.x * 23) * Math.sin(p.y * 23)); }, sn, 0.9);
    for (let i = 0; i < 9; i++) { const f = lerp(0.36, 0.64, i / 8) + between(-0.006, 0.006), p = fenceAt(f, between(0.75, 1.25), V(), -1.0), r = between(0.55, 0.72); if (Math.abs(p.x) > 1.6 || i % 2) for (const q of [1, 0.62]) disc(V(p.x, p.y + (1 - q) * 0.1, p.z + (1 - q) * 0.45), V(p.x * 0.03, 0.35, 1), r * q, 7, 0.3, (c, _u, v) => { c.set('#8e1c0c').lerp(C(i % 2 ? '#ff8a12' : '#ffb81c'), smooth01(v * 1.3 - 0.1)); }, 0, 0.18); bag.add(wire([V(p.x, p.y, p.z), V(p.x, -1.2, p.z)], () => 0.09, 4), GREEN, 0, 0.8); }

    // --- on the ridge: a chimney, crossed poles, the big nest
    bag.add(new THREE.BoxGeometry(1.7, 3.4, 1.7).translate(-5.4, 5.8, 0.6), (c, _u, _v, p) => { c.set(LIME).multiplyScalar(0.94); if (p.y > 7.2) c.set('#efe6d2'); }, 1, 0.9).add(new THREE.BoxGeometry(2.2, 0.4, 2.2).translate(-5.4, 7.5, 0.6), '#2f66b8', 1, 0.8).add(new THREE.BoxGeometry(1.2, 0.2, 1.2).translate(-5.4, 7.72, 0.6), '#1c1512', 1, 1);
    for (let i = 0; i < 5; i++) { const x = -3.6 + i * 2.1; if (Math.abs(x - 1.5) < 1.6) continue; for (const s of [1, -1]) bag.add(wire([V(x, 6.8, s * -1.0), V(x + 0.1, 5.85, 0.1 * s), V(x, 4.2, s * 2.6)], () => 0.15, 5), rod[i % 5], 1, 0.9); }
    const nest = nj(1.5, 4.6, 3.5, jRoof), nn = id(nest), twig = ['#6d4d2c', '#8f6a3e', '#4f3620', '#a88350', '#7a5a34'];
    bag.add(egg(3.5, 1.5, 3.4, 16, 8).translate(0, 0.35, 0), '#3b2816', nn, 1); for (let i = 0; i < 120; i++) { const a = rnd() * TAU, y = between(-0.4, 1.75), r = 3.1 + 0.75 * Math.sin(clamp01((y + 0.6) / 2.3) * 2.4) + between(-0.2, 0.35), b = a + between(0.35, 0.75) * (i % 2 ? 1 : -1), r2 = r + between(-0.1, 0.5); bag.add(wire([V(Math.sin(a) * r, y, Math.cos(a) * r), V(Math.sin((a + b) / 2) * r * 1.06, y + between(-0.1, 0.2), Math.cos((a + b) / 2) * r * 1.06), V(Math.sin(b) * r2, y + between(-0.4, 0.5), Math.cos(b) * r2)], (k) => 0.14 - 0.07 * k, 3), twig[i % 5], nn, 0.95); }

    // --- white stork: black flight feathers, long red beak and legs
    const white = C('#fdfbf5'), shadow = C('#c5c6cf'), black = C('#1c1a22'), beakR = C('#d8301c'), wool: Ink = (c, _u, _v, _p, n) => { c.copy(white).lerp(shadow, clamp01(-n.y * 0.75)); };
    const st = nj(0.3, 1.2, 0, nest), body = nj(0, 2.6, 0, st), n1 = nj(0, 0.9, 1.45, body), n2 = nj(0, 1.75, 0.35, n1), hd = nj(0, 1.65, 0.1, n2), jw = nj(0, -0.12, 0.62, hd), wings = [1, -1].map((s) => nj(s * 0.95, 0.75, 0.7, body)), legs = [1, -1].map((s) => nj(s * 0.5, 1.6, -0.1, st));
    bag.add(egg(1.32, 1.3, 2.15, 14, 10).rotateX(-0.22), wool, id(body), 0.8).add(egg(0.85, 0.95, 0.95, 10, 8).translate(0, 0.35, 1.3), wool, id(body), 0.8); for (let i = 0; i < 9; i++) { const x = (i - 4) * 0.13; bag.add(wire([V(x, 1.0 - Math.abs(x) * 0.3, 1.6), V(x * 1.2, 0.2, 2.25), V(x * 1.1, -0.65 - 0.3 * (i % 2), 2.05)], (k) => 0.17 * (1.1 - k), 4), wool, id(body), 0.8); } // throat plumes
    bag.add(wire([V(0, -0.5, -0.2), V(0, 0.5, 0.18), V(0, 1.2, 0.36), V(0, 1.8, 0.35)], (k) => 0.72 - 0.34 * Math.min(1, k * 1.25), 10), wool, id(n1), 0.8).add(wire([V(0, -0.15, 0), V(0, 0.6, 0.08), V(0, 1.2, 0.0), V(0, 1.75, 0.05)], (k) => 0.40 + 0.06 * Math.max(0, k - 0.6), 10), wool, id(n2), 0.8);
    bag.add(egg(0.56, 0.52, 0.72, 12, 9).translate(0, 0.08, 0.12), wool, id(hd), 0.8); const beak = (g: number, lift: number): THREE.BufferGeometry => grid(8, 7, (u, v, o) => { const a = u * TAU, r = 0.33 * (1 - v * 0.93); o.set(Math.sin(a) * r, (g > 0 ? Math.max(0, Math.cos(a)) : Math.min(0, Math.cos(a))) * r * 1.1 + lift * v * v, 0.5 + v * 5.1); });
    bag.add(beak(1, 0.05).translate(0, -0.1, 0), (c, _u, v) => { c.copy(beakR).lerp(C('#ff6a3c'), v * 0.4); }, id(hd), 0.3).add(beak(-1, 0.05).translate(0, 0.02, -0.62), (c, _u, v) => { c.copy(beakR).lerp(C('#ff6a3c'), v * 0.4).multiplyScalar(0.88); }, id(jw), 0.3).add(egg(0.16, 0.05, 1.4, 6, 4).translate(0, -0.12, 1.2), '#7a0f12', id(jw), 0.6);
    for (const s of [1, -1]) { bag.add(egg(0.1, 0.2, 0.3, 8, 6).translate(s * 0.47, 0.14, 0.46), black, id(hd), 0.5).add(egg(0.09, 0.13, 0.13, 8, 6).translate(s * 0.53, 0.17, 0.46), '#140d10', id(hd), 0.06).add(egg(0.03, 0.045, 0.045, 5, 4).translate(s * 0.605, 0.22, 0.51), '#ffffff', id(hd), 0.1, 0, 5); }
    wings.forEach((w, i) => { const s = i ? -1 : 1, n = id(w); bag.add(grid(6, 8, (v, u, o) => { const x = v * 2 - 1, wd = 1.15 * Math.sin(Math.pow(u * 0.9 + 0.1, 0.55) * Math.PI) ** 0.6; o.set(s * (0.42 * (1 - x * x) + 0.12), -0.35 * u + x * wd * 0.75 - 0.1, 0.3 - u * 2.5); }), (c, _u, v) => { c.copy(white).lerp(shadow, 0.35 * v); }, n, 0.8); for (let k = 0; k < 8; k++) { const y = 0.35 - k * 0.21, L = 2.5 - 0.22 * Math.abs(k - 2); bag.add(grid(2, 5, (u, v, o) => { const q = (u * 2 - 1) * 0.24 * Math.sin((v * 0.85 + 0.15) * Math.PI) ** 0.5; o.set(s * (0.40 - 0.04 * k - 0.35 * v * v), y + q - 0.35 * v, -1.35 - v * L); }), (c, u) => { c.copy(black).lerp(C('#3a4360'), 0.5 * (1 - Math.abs(u * 2 - 1))); }, n, 0.45); } });
    legs.forEach((l) => bag.add(wire([V(0, 0.2, 0), V(0, -0.8, 0.12), V(0, -1.0, 0.1), V(0, -2.2, -0.05)], (k) => (k > 0.3 && k < 0.7 ? 0.17 : 0.12), 6), '#d8351f', id(l), 0.5));
    // two chicks, grey down and short dark beaks
    const chicks = [[-1.9, 0.35, 1.9, 1.0], [2.0, 0.3, 1.7, 0.86]].map(([x, y, z, s]) => { const j = nj(x, y + 1.0, z, nest), h = nj(0, 1.25, 0.25, j), k = nj(0, -0.1, 0.5, h); j.scale.setScalar(s); const down: Ink = (c, _u, _v, p, n) => { c.set('#e9e6e0').lerp(C('#b4b0b2'), clamp01(0.3 - n.y * 0.6 + 0.3 * noise3(p.x * 4, p.y * 4, p.z * 4))); }; bag.add(egg(1.0, 1.05, 1.0, 11, 8), down, id(j), 1).add(wire([V(0, 0.4, 0), V(0, 1.0, 0.15), V(0, 1.4, 0.25)], () => 0.5, 8), down, id(j), 1).add(egg(0.72, 0.68, 0.74, 12, 9).translate(0, 0.1, 0.05), down, id(h), 1); for (let i = 0; i < 9; i++) { const a = i * 0.7; bag.add(wire([V(Math.sin(a) * 0.2, 0.7, Math.cos(a) * 0.2), V(Math.sin(a) * 0.42, 1.08, Math.cos(a) * 0.4)], (q) => 0.09 * (1.1 - q), 3), '#f4f1ea', id(h), 1); }
      const cb = (g: number) => grid(7, 4, (u, v, o) => { const a = u * TAU, r = 0.27 * (1 - v * 0.9); o.set(Math.sin(a) * r, (g > 0 ? Math.max(0, Math.cos(a)) : Math.min(0, Math.cos(a))) * r, 0.5 + v * 1.45); }); bag.add(cb(1), (c, _u, v) => { c.set('#2d2830').lerp(C('#8a4a3a'), 1 - v); }, id(h), 0.4).add(cb(-1).translate(0, 0.1, -0.5), '#3a3036', id(k), 0.4).add(egg(0.15, 0.05, 0.4, 5, 4).translate(0, 0.08, 0.35), '#f0705a', id(k), 0.6); for (const e of [1, -1]) bag.add(egg(0.17, 0.2, 0.12, 8, 6).translate(e * 0.42, 0.22, 0.52), '#17121a', id(h), 0.06).add(egg(0.06, 0.07, 0.04, 5, 4).translate(e * 0.42 + 0.05, 0.3, 0.63), '#ffffff', id(h), 0.1, 0, 5); return { j, h, k }; });
    const parts = bag.mesh(J, { envMapIntensity: 0.9 }, 0.18, 'khata', { light: 'if(vKind>5.5&&vKind<6.5) outgoingLight=mix(outgoingLight,vec3(1.35,0.88,0.34)*(0.75+0.35*smoothstep(2.4,4.4,vObj.y)),uLamp); else if(vKind>6.5) outgoingLight=mix(outgoingLight,vec3(1.25,1.0,0.66),uLamp*0.7); else if(vKind>4.5&&vKind<5.5) outgoingLight=vec3(1.0);' }, { uLamp }); head.add(parts);
    // lamplight on the sills
    const glowT = canvasTexture(64, 64, (c) => { const g = c.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,214,130,1)'); g.addColorStop(0.4, 'rgba(255,180,80,0.4)'); g.addColorStop(1, 'rgba(255,150,50,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); }), glows = [1, -1].map((s) => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowT, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); m.position.set(s * WX, WY - 0.2, FZ + 1.0); m.scale.setScalar(7.5); house.add(m); return m; });

    // --- swallows
    const swG = new Bag(); swG.add(egg(0.42, 0.36, 1.25, 8, 6), (c, _u, _v, _p, n) => { c.set(n.y < -0.35 ? '#fff4e6' : '#1a2a5c'); }, 0, 0.35).add(egg(0.34, 0.32, 0.4, 7, 5).translate(0, 0.08, 1.15), (c, _u, _v, p) => { c.set(p.y < 0.02 ? '#b8442a' : '#1a2a5c'); }, 0, 0.35).add(wire([V(0, 0.05, 1.4), V(0, 0.02, 1.75)], (k) => 0.09 * (1.1 - k), 4), '#17131a', 0); for (const s of [1, -1]) { swG.add(grid(3, 7, (v, u, o) => { const w = 0.62 * (1 - u) ** 0.6; o.set(s * (0.25 + u * 3.1), 0.05, 0.45 + (v - 0.5) * w * 2 - 1.3 * u * u); }), '#223468', 0, 0.4).add(grid(1, 4, (v, u, o) => o.set(s * (0.08 + 0.5 * u * u + (v - 0.5) * 0.22 * (1 - u * 0.8)), 0, -1.0 - u * 1.9)), '#1a2a5c', 0, 0.4); }
    const swM = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, side: THREE.DoubleSide }), 'swallow', (s) => { s.uniforms.uT = uT; s.vertexShader = 'uniform float uT;\n' + s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed=position; float w=max(0.0,abs(position.x)-0.3), id=float(gl_InstanceID); float an=(0.25+0.75*sin(uT*17.0+id*2.0))*step(0.0,sin(uT*1.7+id*2.1)+0.35)*0.9+0.12; if(position.z>-1.0){ transformed.y+=w*sin(an); transformed.x=sign(position.x)*(min(abs(position.x),0.3)+w*cos(an)); }'); }), uT = { value: 0 };
    const swallows = new THREE.InstancedMesh(swG.mesh([joint()]).geometry, swM, 4); swallows.frustumCulled = false; air.add(swallows);

    // --- smoke from the chimney, now and then a heart; the clatter of a beak
    const puffT = canvasTexture(192, 64, (c) => { c.clearRect(0, 0, 192, 64); const g = c.createRadialGradient(32, 32, 2, 32, 32, 30); g.addColorStop(0, 'rgba(255,255,255,0.95)'); g.addColorStop(0.6, 'rgba(255,255,255,0.5)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); c.fillStyle = '#ff4a5e'; c.beginPath(); c.moveTo(96, 54); c.bezierCurveTo(62, 30, 72, 6, 96, 20); c.bezierCurveTo(120, 6, 130, 30, 96, 54); c.fill(); c.fillStyle = 'rgba(255,255,255,0.75)'; c.beginPath(); c.ellipse(84, 23, 5, 3.4, -0.6, 0, TAU); c.fill(); c.strokeStyle = '#fff2c0'; c.lineWidth = 8; c.lineCap = 'round'; c.beginPath(); c.moveTo(160, 14); c.lineTo(160, 50); c.stroke(); });
    const smoke = new Particles({ max: 40, map: puffT, cols: 3, fadeIn: 0.15, fadeOut: 0.6 }), clack = new Particles({ max: 24, map: puffT, cols: 3, fadeIn: 0.05, fadeOut: 0.4 }), motes = new Particles({ max: 34, blending: 'add', fadeIn: 0.3, fadeOut: 0.4 }); air.add(smoke.mesh, clack.mesh, motes.mesh);

    // --- a painted sprig on each temple, and in the lower corners of the picture
    const faceO = document.createElement('canvas'); faceO.width = faceO.height = 512; const fo = faceO.getContext('2d')!; fo.fillStyle = '#000'; fo.fillRect(0, 0, 512, 512); const faceOT = new THREE.CanvasTexture(faceO); faceOT.colorSpace = THREE.NoColorSpace;
    const paint = new FacePaint('uniform sampler2D uOrd; uniform float uGrow; vec3 extra(vec3 col, vec3 skin, vec2 uv, vec4 make, vec3 n, float amount){ float o=texture2D(uOrd,uv).r; col=mix(col,skin,step(uGrow,o)*step(0.02,o)); return col+vec3(0.10,0.07,0.02)*smoothstep(0.2,0.9,n.x)*(0.3+luma(skin))*amount; }', { uOrd: { value: faceOT }, uGrow });
    paint.shadeTop(0.16, 0.6); for (const [i, s] of [[425, 1], [205, -1]] as const) { const [x, y] = paint.at(i), p = new Path2D(); p.ellipse(x + s * 8, y - 28, 58, 46, 0, 0, TAU); paint.soft(paint.make, p, 'rgba(230,78,70,0.24)', 26); }
    { const p = new Petrykivka(); for (const [eye, s] of [[263, 1], [33, -1]] as const) { const [ex, ey] = paint.at(eye), X = (d: number) => ex + s * d, gl = new Path2D(); gl.ellipse(X(56), ey, 60, 120, 0, 0, TAU); paint.soft(paint.fx, gl, 'rgb(0,0,165)', 30); const a = (r: number) => (s > 0 ? r : Math.PI - r);
      p.stem([X(30), ey + 74, X(66), ey + 40, X(80), ey - 16, X(56), ey - 88], 3.5, DARK).fern(X(64), ey + 34, a(0.75), 74, -s * 0.6, 5).fern(X(74), ey - 28, a(-0.5), 64, -s * 0.5, 5).fern(X(62), ey - 74, a(-2.0), 60, s * 0.5, 5).curly(X(68), ey - 4, 32, RED, YELLOW, DEEP, 12).curly(X(50), ey - 98, 21, BLUE, SKY, YELLOW, 10).kalyna(X(34), ey + 78, 16, 7); for (let i = 0; i < 4; i++) p.dab(X(18 - i * 12), ey + 96 + i * 6, 4.8 - i * 0.7, i % 2 ? YELLOW : RED, i % 2 ? '#fff0a0' : '#ff8a6a'); } p.draw(paint.make, fo, 0.5); }
    const cornO = document.createElement('canvas'); cornO.width = 160; cornO.height = 400; const co = cornO.getContext('2d')!; co.fillStyle = '#000'; co.fillRect(0, 0, 160, 400); const cornT = canvasTexture(320, 800, (c) => { c.clearRect(0, 0, 320, 800); const p = new Petrykivka();
      p.stem([40, 740, 150, 640, 10, 520, 70, 400], 6, DARK).stem([70, 400, 120, 300, 30, 220, 74, 110], 5, DARK).stem([60, 660, 130, 640, 170, 600, 190, 560], 5, DARK).fern(66, 560, -0.35, 130, -0.7, 7).fern(52, 500, -2.3, 70, 0.5, 5).fern(76, 330, -0.5, 120, -0.6, 7).fern(66, 260, -2.4, 74, 0.6, 5).fern(72, 120, -1.45, 110, 0.35, 7).fern(110, 690, 0.1, 150, -0.5, 7).fern(190, 560, -0.7, 90, 0.5, 6).fern(66, 180, -0.3, 80, -0.6, 5);
      p.curly(74, 130, 34, BLUE, SKY, YELLOW, 13).curly(190, 556, 34, ORANGE, YELLOW, DEEP, 13).curly(66, 232, 24, YELLOW, ORANGE, RED, 11).kalyna(150, 472, 30, 12).kalyna(30, 330, 24, 10).kalyna(186, 640, 24, 9).onion(66, 420, 58, -1.1, [BLUE, SKY, '#1a3a86']).onion(58, 690, 96, -0.9, [RED, YELLOW, DEEP]); for (const [x, y, r] of [[130, 92, 6], [142, 74, 5], [150, 58, 3.6], [220, 480, 6], [230, 462, 4.5], [236, 446, 3.4], [130, 262, 5], [142, 248, 3.8], [240, 720, 6], [256, 716, 4.6]]) p.dab(x, y, r, RED, '#ff8a6a');
      p.draw(c, co, 0.5); }, { linear: true }); const cornOT = new THREE.CanvasTexture(cornO); cornOT.colorSpace = THREE.NoColorSpace;
    const morning = new Overlay(`
      vec2 q=vec2(uv.x*uAspect,uv.y); bool lf=q.x<uAspect*0.5; float side=lf?q.x:uAspect-q.x; vec2 sz=vec2(0.4,1.0)*min(0.40,uAspect*0.72)*(lf?1.0:0.80);
      vec2 sun=vec2(uAspect*0.92,1.02), d=q-sun; float r=length(d), an=atan(d.y,d.x); float ray=noise(vec2(an*6.0,uTime*0.10))*noise(vec2(an*13.0+4.0,uTime*0.16));
      col=vec3(1.0,0.90,0.62); a=(exp(-r*4.4)*0.46+smoothstep(0.10,0.70,ray)*exp(-r*2.3)*0.30)*uAmount;
      vec2 t=vec2(side,q.y)/sz; if(t.x<1.0&&t.y<1.0){ float br=0.012*sin(uTime*1.1+t.y*3.0)*t.y; vec2 u=vec2(clamp(t.x+br,0.0,1.0),t.y); vec4 k=texture2D(uCorn,u); float od=texture2D(uCornO,u).r; float on=step(od,uGrow2); vec4 sh=texture2D(uCorn,clamp(u+vec2(-0.008,0.010),0.0,1.0)); float m=k.a*on; a=max(a,sh.a*on*0.14)*(1.0-m)+m; col=mix(mix(col,vec3(0.16,0.10,0.06),sh.a*on*0.8),k.rgb/max(k.a,0.001)*k.a+col*(1.0-k.a),m); }`,
      { uniforms: { uCorn: { value: cornT }, uCornO: { value: cornOT }, uGrow2: { value: 0 } }, head: 'uniform sampler2D uCorn,uCornO; uniform float uGrow2;' });

    // --- life
    const wob = new Wobble(2.0, 0.32, 0.8), squash = new Spring(0, 3.4, 0.35), lift = new Spring(0, 3.6, 0.35), shut = [new Spring(0, 7, 0.55), new Spring(0, 7, 0.55)], flapS = new Spring(0, 4, 0.5), back = new Spring(0, 3, 0.6), LAG = 24, past = new Float32Array(LAG * 2);
    let was = 0, li = 0, lamp = 0, glance = 0, look = 0, tilt = 0, blinkAt = 2, clacked = 0, flapT = 0, catLook = 0, wingT = 0;
    const heard = (now: number, d: number) => { let best = 0; for (let i = 0; i < LAG; i++) if (past[i * 2] <= now - d && past[i * 2] > now - d - 0.12) best = Math.max(best, past[i * 2 + 1]); return best; };
    return {
      head, air, paint, overlays: [morning],
      grade: { exposure: 1.02, contrast: 1.06, saturation: 1.14, shadows: '#2a4a7a', highlights: '#fff2cc', toning: 0.11, vignette: 0.2, vignetteColor: '#3a2a10', bloom: 0.3 },
      update(f, dt, t, reveal, beat) {
        const x = f.expr; if (was <= 0.001 && reveal > 0) { past.fill(0); lamp = 0; } was = reveal; wob.step(f, dt); uT.value = t;
        const i2 = (li++ % LAG) * 2; past[i2] = t; past[i2 + 1] = x.mouthOpen;
        const pW = pop(reveal, 0, 0.35, 1.4), pR = pop(reveal, 0.18, 0.38, 1.5), pN = pop(reveal, 0.4, 0.3, 1.2), pS = smooth01((reveal - 0.52) / 0.42);
        const grow = clamp01((reveal - 0.28) / 0.72); uGrow.value = reveal >= 1 ? 1 : grow; morning.material.uniforms.uGrow2.value = uGrow.value;
        // the house breathes and bounces; its roof tips when you are surprised
        if (f.on.mouthOpen) squash.kick(-9); if (f.on.nod) flapS.kick(18); const sq = squash.step(0, dt) * 0.03 + 0.022 * beat.pulse + 0.008 * Math.sin(t * 57) * x.mouthOpen, up = Math.max(-0.1, lift.step(Math.max(x.browUp * 1.0, x.eyesWide * 0.5) * (reveal > 0.9 ? 1 : 0), dt));
        house.visible = parts.visible = reveal > 0.004; house.position.set(0, 7.3 + (1 - Math.min(1, pW)) * -1.5, -3); house.rotation.set(-0.11 + wob.rx * 0.1, 0, wob.rz * 0.1); house.scale.set(lerp(0.7, 1, clamp01(pW)) * (1 + sq * 0.5), Math.max(0.0001, pW * (1 - sq)), lerp(0.7, 1, clamp01(pW)) * (1 + sq * 0.5));
        roof.position.set(0, WH - 0.35 + (1 - Math.min(1, pR)) * 14 + Math.max(0, up) * 1.15, -0.2 * Math.max(0, up)); roof.rotation.set(0.02 * up + wob.rx * 0.12, 0, wob.rz * 0.16 + 0.018 * Math.sin(beat.pos * Math.PI) + 0.05 * up * Math.sin(t * 9)); roof.scale.setScalar(Math.max(0.0001, clamp01(pR * 1.6))); roof.visible = reveal > 0.18;
        jHouse.position.copy(house.position); jHouse.quaternion.copy(house.quaternion); jHouse.scale.copy(house.scale); jRoof.position.copy(roof.position); jRoof.quaternion.copy(roof.quaternion); jRoof.scale.copy(roof.scale);
        // shutters blink with the eyes, lamps come on with a smile
        const lidsC = [x.blinkL, x.blinkR]; panes.forEach((p, i) => { const k = shut[i].step(lidsC[i] > 0.5 ? 1 : 0, dt); p.forEach((j, n) => { const q = n ? 1 : -1; j.rotation.y = q * clamp(lerp(0.16, 3.14, k) - 0.05 * beat.pulse * (1 - k), 0.05, 3.14); }); });
        lamp = damp(lamp, clamp01(x.smile * 1.4 + 0.06), x.smile > 0.3 ? 9 : 2.5, dt); uLamp.value = clamp01(lamp * (0.93 + 0.07 * Math.sin(t * 11))); glows.forEach((g, i) => { g.material.opacity = 0.75 * clamp01(lamp - 0.08) * (1 - 0.9 * clamp01(shut[i].x)) * reveal; });
        plants.forEach((p, i) => { p.rotation.set(-wob.rx * 0.5, 0, -wob.rz * 0.7 + 0.05 * Math.sin(t * 1.3 + i * 2) + 0.04 * Math.sin(beat.pos * Math.PI + i)); p.scale.setScalar(pop(reveal, 0.36 + i * 0.05, 0.4)); }); sunJ.rotation.set(-wob.rx * 0.5, 0, -wob.rz * 0.7 + 0.05 * Math.sin(t * 1.1) + 0.05 * Math.sin(beat.pos * Math.PI)); sunJ.scale.setScalar(pop(reveal, 0.34, 0.42));
        nest.scale.setScalar(pN);

        // --- the stork: watches, then throws its head back and clatters
        const cry = x.mouthOpen, on = back.step(cry > 0.3 ? 1 : 0, dt), th = clamp01(on); glance -= dt; if (glance < 0) { glance = 1 + Math.random() * 2.2; look = (Math.random() - 0.5) * 1.5; tilt = (Math.random() - 0.5) * 0.4; }
        const down = clamp01(Math.max(x.browUp, x.smile * 0.7)) * (1 - th), landing = 1 - pS, fl = clamp01(Math.max(Math.abs(flapS.step(0, dt)) * 0.5, landing * 1.2, Math.abs(f.roll) * 1.8 - 0.25)); flapT += dt * (9 + 10 * landing); wingT = damp(wingT, fl, 10, dt);
        st.position.set(0.2 + landing * 22, 1.2 + landing * landing * 12 + 0.25 * beat.pulse * (1 - landing) + 0.9 * th, landing * 3 - 0.4); st.scale.setScalar(Math.max(0.0001, clamp01((reveal - 0.5) * 8)) * 1.12); st.rotation.set(-f.pitch * 0.8 + 0.1, -0.92 + landing * -0.5, -f.roll * 0.45 - wob.rz * 0.2);
        body.rotation.set(-0.10 - 0.22 * th + 0.25 * down, 0, 0.04 * Math.sin(beat.pos * Math.PI)); body.position.y = 2.3 - 0.15 * beat.pulse; n1.rotation.set(damp(n1.rotation.x, lerp(0.02 + 0.55 * down + 0.10 * beat.pulse, -0.62, th), 14, dt), damp(n1.rotation.y, (look * 0.4 + 0.45 * down) * (1 - th), 6, dt), 0); n2.rotation.set(lerp(-0.10 + 0.5 * down, -0.75, th), n1.rotation.y * 0.5, 0);
        const beatHead = Math.sin(t * 57) * 0.05 * th; hd.rotation.set(lerp(0.22 + 0.25 * down - 0.10 * beat.pulse, -1.15, th) + beatHead, damp(hd.rotation.y, (look * 0.6 + 0.5 * down) * (1 - th), 7, dt), tilt * (1 - th)); jw.rotation.x = 0.02 + th * 0.30 * (0.5 + 0.5 * Math.sin(t * 61)) + 0.12 * Math.max(0, beat.pulse - 0.6) * (1 - th);
        const wv = Math.sin(flapT); wings.forEach((w, i) => { const s = i ? -1 : 1; w.rotation.set(0.15 * wingT, s * wingT * 1.25, s * wingT * (0.35 + 0.75 * wv) + s * 0.04 * beat.pulse, 'ZYX'); w.scale.set(1, 1 + 0.35 * wingT, 1 + 0.55 * wingT); }); legs.forEach((l, i) => { l.rotation.x = landing * 1.2 + (i ? 1 : -1) * 0.06 * Math.sin(beat.pos * Math.PI); });
        chicks.forEach((c, i) => { const h = heard(t, 0.16 + 0.14 * i), o = clamp01(h * 1.3); c.j.position.y = [1.35, 1.3][i] + 0.45 * o + 0.30 * Math.max(0, up) + 0.18 * Math.abs(Math.sin(beat.pos * Math.PI + i)); c.j.rotation.set(0, [0.35, -0.3][i], 0.10 * Math.sin(beat.pos * Math.PI + i * 2)); c.h.rotation.set(damp(c.h.rotation.x, lerp(0.05 + 0.3 * down, -0.95, o), 16, dt), look * 0.25 * (i ? -1 : 1), 0.12 * Math.sin(t * 1.9 + i)); c.k.rotation.x = 0.05 + o * 0.55 * (0.5 + 0.5 * Math.sin(t * 49 + i * 2)) + 0.15 * Math.max(0, Math.sin(t * 2.3 + i * 2.5) - 0.8) * 5 * (1 - o); });
        // --- the cat: tail on the beat, one eye on you
        blinkAt -= dt; if (blinkAt < -0.18) { blinkAt = 2 + Math.random() * 3; catLook = (Math.random() - 0.3) * 0.9; } const cb = Math.max(blinkAt < 0 ? 1 : 0, x.wink * 1.2, 0.35 * x.smile + 0.18); catH.rotation.set(-0.06 - 0.5 * th + 0.08 * beat.pulse, damp(catH.rotation.y, catLook + 0.5 * th, 5, dt), 0.08 * Math.sin(t * 0.8)); catL.forEach((l) => { l.scale.y = Math.max(0.05, clamp01(cb)); }); tail.rotation.set(0.25, 0, 0.45 * Math.sin(beat.pos * Math.PI)); tail2.rotation.set(0, 0, 0.7 * Math.sin(beat.pos * Math.PI - 0.8)); cat.scale.setScalar(1.05 * pop(reveal, 0.5, 0.35));
        jHouse.updateMatrixWorld(true);

        // --- air
        const n = 4; for (let i = 0; i < n; i++) { const a = t * (0.62 + 0.07 * i) + i * 1.7, R = 17 + 2.2 * i, on2 = pop(reveal, 0.5 + i * 0.07, 0.3); P.set(Math.sin(a) * R, 14 + 6 * Math.sin(a * 1.3 + i * 2) + i, -9 + Math.cos(a) * 7); D.set(Math.cos(a) * R, 7.8 * Math.cos(a * 1.3 + i * 2), -Math.sin(a) * 7).normalize(); M.lookAt(D, S.set(0, 0, 0), P.clone().set(-Math.sin(a) * 0.5, 1, 0)); Q.setFromRotationMatrix(M); swallows.setMatrixAt(i, M.compose(P, Q, S.setScalar(Math.max(0.0001, 0.95 * on2)))); } swallows.instanceMatrix.needsUpdate = true; swallows.visible = reveal > 0.02;
        smoke.stream((3.2 + 3 * x.smile) * detail * (reveal > 0.6 ? 1 : 0), dt, () => { P.set(-5.4, 8.0, 0.6).applyMatrix4(jRoof.matrixWorld).applyQuaternion(f.quat); const h = Math.random() < x.smile * 0.75; return { x: P.x, y: P.y, z: P.z, vx: -1.5 - Math.random() * 1.5, vy: 4.5 + Math.random() * 2, life: 2.4 + Math.random(), s0: h ? 1.4 : 1.3, s1: h ? 2.6 : 5.5, a: h ? 0.95 : 0.5, frame: h ? 1 : 0, sway: 3, rot: h ? (Math.random() - 0.5) * 0.5 : Math.random() * 6, vr: h ? 0 : 0.4 }; });
        clacked -= dt; if (th > 0.6 && clacked < 0) { clacked = 0.09; P.set(0, 0.2, 3.6).applyMatrix4(hd.matrixWorld).applyQuaternion(f.quat); for (let k = 0; k < 2; k++) { const a = Math.random() * TAU; clack.emit({ x: P.x + Math.cos(a) * 1.3, y: P.y + Math.sin(a) * 1.3, z: P.z + 1, vx: Math.cos(a) * 15, vy: Math.sin(a) * 15, life: 0.3, s0: 1.3, s1: 1.9, rot: a - Math.PI / 2, frame: 2, drag: 3, r: 0.95, g: 0.42, b: 0.18 }); } }
        motes.stream(6 * detail * reveal, dt, () => ({ x: (Math.random() - 0.5) * 46, y: Math.random() * 36 - 14, z: -8 - Math.random() * 18, vx: 1, vy: 0.8, life: 3 + Math.random() * 2, s0: 0.3 + Math.random() * 0.5, s1: 0.4, r: 1, g: 0.92, b: 0.6, a: 0.7, sway: 2 })); smoke.opacity = clack.opacity = motes.opacity = reveal; smoke.update(dt); clack.update(dt); motes.update(dt);
      },
      dispose() { freeAll([head, air]); for (const x of [wallT, orderT, straw, glowT, puffT, faceOT, cornT, cornOT]) x.dispose(); smoke.dispose(); clack.dispose(); motes.dispose(); paint.dispose(); morning.dispose(); },
    };
  },
};
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
export default def;
