import { THREE, V, mat, ball, put, headShell, canvasTexture, patch, fuzz, Particles, FacePaint, Overlay, Spring, Wobble, mark, pop, clamp01, damp, lerp, smooth01, TAU, EYE_L, EYE_R, type VibeDef, type Face } from '../kit/index.ts';

/** Rainbow Overload: a pearl horn with a doughnut stuck on it, a mane that never settles, and a rainbow that pours out of the open mouth. */

const tones = new Map<string, THREE.Color>();
/** A colour made once and shared: never change it in place. */
const C = (s: string) => { let c = tones.get(s); if (!c) tones.set(s, (c = new THREE.Color(s))); return c; };
type Ink = THREE.ColorRepresentation | ((c: THREE.Color, u: number, v: number, p: THREE.Vector3, n: THREE.Vector3) => void);
/** Grid surface at(u, v), both 0..1; `closed` joins u = 0 and u = 1. */
function grid(nu: number, nv: number, at: (u: number, v: number, o: THREE.Vector3) => void, closed = false) {
  const pos = new Float32Array((nu + 1) * (nv + 1) * 3), uv = new Float32Array((nu + 1) * (nv + 1) * 2), idx: number[] = [], p = V();
  for (let i = 0, k = 0; i <= nv; i++) for (let j = 0; j <= nu; j++, k++) { at(j / nu, i / nv, p); p.toArray(pos, k * 3); uv[k * 2] = j / nu; uv[k * 2 + 1] = i / nv; }
  for (let i = 0; i < nv; i++) for (let j = 0; j < nu; j++) { const a = i * (nu + 1) + j, b = a + nu + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  if (closed) { const n = g.attributes.normal as THREE.BufferAttribute, w = V(); for (let i = 0; i <= nv; i++) { const a = i * (nu + 1), b = a + nu; w.set(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize(); n.setXYZ(a, w.x, w.y, w.z); n.setXYZ(b, w.x, w.y, w.z); } }
  return g;
}
/** Many small parts in one draw call; each has its own colour, roughness, metalness, own light and joint (an Object3D that may move). */
class Bag {
  private pos: number[] = []; private nor: number[] = []; private col: number[] = []; private aux: number[] = []; private idx: number[] = [];
  add(g: THREE.BufferGeometry, ink: Ink, joint = 0, rough = 0.6, metal = 0, glow = 0) {
    const P = g.attributes.position.array, N = g.attributes.normal.array, U = g.attributes.uv?.array, I = g.index?.array, base = this.pos.length / 3, n = P.length / 3, p = V(), m = V(), c = new THREE.Color(), fn = typeof ink === 'function' ? ink : null;
    if (!fn) c.set(ink as THREE.ColorRepresentation);
    for (let i = 0, k = 0; i < n; i++, k += 3) {
      if (fn) fn(c, U ? U[i * 2] : 0, U ? U[i * 2 + 1] : 0, p.set(P[k], P[k + 1], P[k + 2]), m.set(N[k], N[k + 1], N[k + 2]));
      this.pos.push(P[k], P[k + 1], P[k + 2]); this.nor.push(N[k], N[k + 1], N[k + 2]); this.col.push(c.r, c.g, c.b); this.aux.push(joint, rough, metal, glow);
    }
    if (I) for (let i = 0; i < I.length; i++) this.idx.push(base + I[i]); else for (let i = 0; i < n; i++) this.idx.push(base + i);
    return this;
  }
  mesh(joints: THREE.Object3D[], o: THREE.MeshStandardMaterialParameters = {}, soft = 0) {
    const g = new THREE.BufferGeometry(), f = (a: number[], n = 3) => new THREE.Float32BufferAttribute(a, n);
    g.setAttribute('position', f(this.pos)); g.setAttribute('normal', f(this.nor)); g.setAttribute('color', f(this.col)); g.setAttribute('aux', f(this.aux, 4)); g.setIndex(this.idx);
    const m = patch(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, ...o }), 'bagg' + joints.length, (s) => {
      s.uniforms.uJ = { value: joints.map((j) => j.matrixWorld) };
      s.vertexShader = `attribute vec4 aux; varying vec3 vRM; uniform mat4 uJ[${joints.length}];\n` + s.vertexShader.replace('#include <beginnormal_vertex>', 'mat4 jm=uJ[int(aux.x+0.5)]; vec3 objectNormal=mat3(jm)*normal;').replace('#include <begin_vertex>', 'vec3 transformed=(jm*vec4(position,1.0)).xyz; vRM=aux.yzw;');
      s.fragmentShader = 'varying vec3 vRM;\n' + s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor=vRM.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vRM.y;').replace('#include <opaque_fragment>', 'outgoingLight+=diffuseColor.rgb*vRM.z;\n#include <opaque_fragment>');
    });
    const mesh = new THREE.Mesh(g, soft ? fuzz(m, soft) : m); mesh.frustumCulled = false; return mesh;
  }
}
/** A small body feather lying along +y, face to +z. */
const leaf = (len: number, wid: number, hook = 0.25, keel = 0.18, nv = 4, tip = 0.8) => grid(2, nv, (u, v, o) => { const x = u * 2 - 1, w = Math.pow(Math.sin(Math.PI * Math.min(1, 0.1 + 0.9 * Math.pow(v, tip))), 0.75) * wid * 0.5; o.set(x * w, len * (v + (Math.abs(x) > 0.5 ? -0.06 * v : 0)), -hook * len * v * v - Math.abs(x) * keel * w); });
const frame = (at: THREE.Vector3, along: THREE.Vector3, out: THREE.Vector3) => { const y = along.clone().normalize(), z = out.clone().addScaledVector(y, -out.dot(y)).normalize(); return new THREE.Matrix4().makeBasis(y.clone().cross(z), y, z).setPosition(at); };
const PASTEL = ['#ff86b8', '#ffb78a', '#ffe792', '#9ff0b4', '#8ae2fb', '#a9b4ff', '#dca4ff'];

/** Cosine and sine around a lock, eight sides. */
const RIM = Array.from({ length: 18 }, (_, i) => (i % 2 ? Math.sin : Math.cos)(((i >> 1) / 8) * TAU));
/** One lock of hair: its shape in head space, colours, width. */
interface Lock { pts: THREE.Vector3[]; w: number; a: string; b: string; stiff: number; wave: number; ph: number }
/** Hair that remembers its shape but arrives late: every point is a damped spring in camera space, softer towards the tip. One draw call. */
class Mane {
  readonly mesh: THREE.Mesh; private geo = new THREE.BufferGeometry(); private pos: THREE.BufferAttribute; private nor: THREE.BufferAttribute;
  private x: Float32Array; private v: Float32Array; private n = 9; private rs: number[]; private sides = 8; private half = new THREE.Quaternion();
  private T = V(); private A = V(); private B = V(); private W = V(); private E = V(); private c: THREE.Vector3[] = []; private mid = V(); private inv = new THREE.Matrix4();
  constructor(private locks: Lock[], m: THREE.Material) {
    this.rs = locks.map((l) => (l.stiff > 0.5 ? 15 : 26)); const { n, sides } = this, L = locks.length, vs = this.rs.reduce((q, r) => q + r + 1, 0) * (sides + 1), col = new Float32Array(vs * 3), uv = new Float32Array(vs * 2), idx: number[] = [], c = new THREE.Color(); this.x = new Float32Array(L * n * 3); this.v = new Float32Array(L * n * 3);
    // the same number of points for every lock
    for (const l of locks) l.pts = new THREE.CatmullRomCurve3(l.pts, false, 'centripetal').getSpacedPoints(n - 1);
    let k = 0; for (let l = 0; l < L; l++) { const rings = this.rs[l], a = C(locks[l].a), b = C(locks[l].b); for (let i = 0; i <= rings; i++) for (let j = 0; j <= sides; j++, k++) { const q = i / rings; c.copy(a).lerp(b, smooth01(q * 1.15 - 0.1)).multiplyScalar((0.72 + 0.32 * Math.min(1, q * 3)) * (j % 2 ? 0.74 : 1.08)).lerp(C('#ffffff'), j % 4 === 0 ? 0.16 : 0.02); c.toArray(col, k * 3); uv[k * 2] = (j / sides) * 2 + l * 0.37; uv[k * 2 + 1] = q; if (i < rings && j < sides) { const e = k + sides + 1; idx.push(k, e, k + 1, k + 1, e, e + 1); } } }
    this.pos = new THREE.BufferAttribute(new Float32Array(vs * 3), 3).setUsage(THREE.DynamicDrawUsage) as THREE.BufferAttribute; this.nor = new THREE.BufferAttribute(new Float32Array(vs * 3), 3).setUsage(THREE.DynamicDrawUsage) as THREE.BufferAttribute;
    this.geo.setAttribute('position', this.pos); this.geo.setAttribute('normal', this.nor); this.geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); this.geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); this.geo.setIndex(idx); this.mesh = new THREE.Mesh(this.geo, m); this.mesh.frustumCulled = false; for (let i = 0; i < n; i++) this.c.push(V());
  }
  update(f: Face, dt: number, t: number, grow: number, lift: number, puff: number) {
    const { n, x, v, sides, T, A, B, W, c, mid, inv } = this, P = this.pos.array as Float32Array, N = this.nor.array as Float32Array; dt = Math.min(dt, 0.06); const steps = Math.max(1, Math.ceil(dt / 0.018)), h = dt / steps;
    this.half.identity().slerp(f.quat, 0.35); inv.copy(f.matrix).invert(); mid.set(0, 2.5, -3);
    let q = 0;
    for (let l = 0; l < this.locks.length; l++) {
      const L = this.locks[l], rings = this.rs[l];
      for (let i = 0; i < n; i++) {
        const k = i / (n - 1), o = (l * n + i) * 3, p = L.pts[i], sway = k * k * (0.9 * Math.sin(t * 1.5 + L.ph) + 0.5 * Math.sin(t * 2.7 + L.ph * 2)), rise = lift * k * (1.4 + Math.sin(L.ph * 5));
        A.set(p.x + sway * 0.5 + (p.x > 0 ? 1 : -1) * puff * k * 1.6, p.y + rise + Math.abs(sway) * 0.2, p.z + sway * 0.4); B.copy(A).applyQuaternion(this.half).add(f.pos); A.applyMatrix4(f.matrix); A.lerp(B, clamp01((k - 0.25) * 0.85) * (1 - L.stiff));
        if (i < 2 || Math.abs(x[o] - A.x) + Math.abs(x[o + 1] - A.y) > 30 || Number.isNaN(x[o])) { x[o] = A.x; x[o + 1] = A.y; x[o + 2] = A.z; v[o] = v[o + 1] = v[o + 2] = 0; continue; }
        const w = TAU * lerp(5.2, lerp(1.25, 2.8, L.stiff), Math.sqrt(k)), z = 0.36; for (let s = 0; s < steps; s++) for (let d = 0; d < 3; d++) { const g = d === 0 ? A.x : d === 1 ? A.y : A.z; v[o + d] += (w * w * (g - x[o + d]) - 2 * z * w * v[o + d]) * h; x[o + d] += v[o + d] * h; }
      }
      for (let i = 0; i < n; i++) { const o = (l * n + i) * 3; c[i].set(x[o], x[o + 1], x[o + 2]).applyMatrix4(inv); if (i > 0) { const e = this.E.copy(c[i]).sub(mid), r = Math.hypot(e.x / 10.0, e.y / 12.6, e.z / 11.2); if (r < 1) c[i].copy(mid).addScaledVector(e, 1 / Math.max(r, 0.05)); } }
      for (let i = 0; i <= rings; i++) {
        const u = (i / rings) * (n - 1), a = Math.min(n - 2, Math.floor(u)), s = u - a, p0 = c[Math.max(0, a - 1)], p1 = c[a], p2 = c[a + 1], p3 = c[Math.min(n - 1, a + 2)], k = i / rings, s2 = s * s, s3 = s2 * s;
        const h0 = -0.5 * s3 + s2 - 0.5 * s, h1 = 1.5 * s3 - 2.5 * s2 + 1, h2 = -1.5 * s3 + 2 * s2 + 0.5 * s, h3 = 0.5 * s3 - 0.5 * s2, d0 = -1.5 * s2 + 2 * s - 0.5, d1 = 4.5 * s2 - 5 * s, d2 = -4.5 * s2 + 4 * s + 0.5, d3 = 1.5 * s2 - s;
        W.set(p0.x * h0 + p1.x * h1 + p2.x * h2 + p3.x * h3, p0.y * h0 + p1.y * h1 + p2.y * h2 + p3.y * h3, p0.z * h0 + p1.z * h1 + p2.z * h2 + p3.z * h3); T.set(p0.x * d0 + p1.x * d1 + p2.x * d2 + p3.x * d3, p0.y * d0 + p1.y * d1 + p2.y * d2 + p3.y * d3, p0.z * d0 + p1.z * d1 + p2.z * d2 + p3.z * d3).normalize();
        A.copy(W).sub(mid); A.addScaledVector(T, -A.dot(T)); if (A.lengthSq() < 1e-4) A.set(0, 0, 1); A.normalize(); B.crossVectors(T, A);
        const wv = L.wave * Math.sin(k * 9.5 + L.ph) * Math.min(1, k * 3), wd = L.w * grow * Math.pow(Math.sin(Math.PI * Math.min(1, 0.16 + 0.84 * Math.pow(k, 0.85))), 0.7) + 0.02, tw = Math.cos(k * 9.5 + L.ph) * L.wave * 0.35; W.addScaledVector(B, wv);
        const bx = B.x, by = B.y, bz = B.z, ax = A.x, ay = A.y, az = A.z, ox = W.x, oy = W.y, oz = W.z, tx = T.x * tw * 0.4, ty = T.y * tw * 0.4, tz = T.z * tw * 0.4;
        for (let j = 0; j <= sides; j++, q += 3) { const nx = RIM[j * 2] * 0.66, ny = RIM[j * 2 + 1], r = (j % 2 ? 0.88 : 1.05) * wd, X = RIM[j * 2] * r, Y = ny * 0.66 * r; P[q] = ox + bx * X + ax * Y; P[q + 1] = oy + by * X + ay * Y; P[q + 2] = oz + bz * X + az * Y; N[q] = bx * nx + ax * ny - tx; N[q + 1] = by * nx + ay * ny - ty; N[q + 2] = bz * nx + az * ny - tz; }
      }
    }
    this.pos.needsUpdate = this.nor.needsUpdate = true;
  }
}

/** What comes out of the mouth. Slices leave the lips on a steady clock, fall freely, and stay joined to their neighbours. */
class Pour {
  readonly mesh: THREE.Mesh; readonly slices: { p: THREE.Vector3; v: THREE.Vector3; side: THREE.Vector3; w: number; age: number; tag: number; join: boolean }[] = [];
  private geo = new THREE.BufferGeometry(); private acc = 0; private count = 0; private on = false; private was = V(); readonly NU = 21; readonly NV = 46; private pool: Pour['slices'] = [];
  constructor(m: THREE.Material) {
    const { NU, NV } = this, vs = NU * NV, idx: number[] = []; for (let i = 0; i < NV - 1; i++) for (let j = 0; j < NU - 1; j++) { const a = i * NU + j, b = a + NU; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    for (const [k, n] of [['position', 3], ['normal', 3], ['aS', 3], ['aU', 2]] as const) this.geo.setAttribute(k, new THREE.BufferAttribute(new Float32Array(vs * n), n).setUsage(THREE.DynamicDrawUsage)); this.geo.setIndex(idx); this.mesh = new THREE.Mesh(this.geo, m); this.mesh.frustumCulled = false; this.mesh.visible = false;
  }
  clear() { this.pool.push(...this.slices); this.slices.length = 0; this.on = false; this.acc = 0; this.mesh.visible = false; }
  /** `at` = the lips in camera space, `out` = where the mouth points, `side` = its width. */
  update(dt: number, open: boolean, at: THREE.Vector3, out: THREE.Vector3, down: THREE.Vector3, side: THREE.Vector3, w: number, t: number) {
    dt = Math.min(dt, 0.08); const S = this.slices, STEP = 1 / 42;
    for (const s of S) { s.age += dt; s.v.y -= 105 * dt; s.v.multiplyScalar(Math.exp(-0.7 * dt)); s.p.addScaledVector(s.v, dt); }
    while (S.length && (S[0].age > 1.0 || S.length > this.NV)) this.pool.push(S.shift()!);
    if (open) {
      if (!this.on) { if (S.length) this.clear(); this.acc = STEP; this.was.copy(at); } this.on = true; const span = Math.max(dt, STEP); this.acc += dt;
      while (this.acc >= STEP) { this.acc -= STEP; const s = this.pool.pop() ?? { p: V(), v: V(), side: V(), w: 1, age: 0, tag: 0, join: true }, late = this.acc; s.v.copy(out).multiplyScalar(17).addScaledVector(down, 40).addScaledVector(side, 5 * Math.sin((t - late) * 7)); s.p.copy(at).lerp(this.was, clamp01(late / span)).addScaledVector(s.v, late); s.side.copy(side); s.w = w; s.age = late; s.tag = this.count++; S.push(s); }
      this.was.copy(at);
    } else this.on = false;
    const n = S.length; this.mesh.visible = n > 2; if (n <= 2) return;
    const { NU, NV } = this, g = this.geo.attributes, P = g.position.array as Float32Array, N = g.normal.array as Float32Array, A = g.aS.array as Float32Array, U = g.aU.array as Float32Array, T = this.T, Q = this.Q, X = this.X;
    for (let i = 0; i < NV; i++) {
      const k = Math.min(n - 1, i), s = S[k], a = S[Math.max(0, k - 1)], b = S[Math.min(n - 1, k + 1)]; T.copy(b.p).sub(a.p).normalize(); X.copy(s.side).addScaledVector(T, -s.side.dot(T)).normalize(); Q.crossVectors(T, X).normalize();
      const head = Math.sqrt(clamp01((k + 0.15) / 3.2)), tail = this.on ? 1 : Math.sqrt(clamp01((n - 1 - k + 0.1) / 4)), wide = s.w * (1 + 2.5 * Math.pow(Math.min(1, s.age * 1.6), 0.8)) * head * tail, wave = Math.min(1, s.age * 3) * (1.1 * Math.sin(s.tag * 0.52) + 0.35 * Math.sin(s.tag * 0.23 + 1)), sway = Math.min(1, s.age * 2.4) * 1.5 * Math.sin(s.tag * 0.2);
      for (let j = 0; j < NU; j++) { const u = (j / (NU - 1)) * 2 - 1, o = (i * NU + j) * 3, z = Math.sqrt(Math.max(0, 1 - u * u)), lift = -0.17 * wide * z - wave - 0.35 * Math.sin(u * 3 + s.tag * 0.4) * Math.min(1, s.age * 3); P[o] = s.p.x + X.x * (u * wide * 0.5 + sway) - Q.x * lift; P[o + 1] = s.p.y + X.y * (u * wide * 0.5 + sway) - Q.y * lift; P[o + 2] = s.p.z + X.z * (u * wide * 0.5 + sway) - Q.z * lift; const nx = u * 0.75, nz = 0.35 + 0.65 * z, sl = -0.35 * Math.cos(s.tag * 0.52); N[o] = Q.x * nz + X.x * nx + T.x * sl; N[o + 1] = Q.y * nz + X.y * nx + T.y * sl; N[o + 2] = Q.z * nz + X.z * nx + T.z * sl; A[o] = X.x; A[o + 1] = X.y; A[o + 2] = X.z; const q = (i * NU + j) * 2; U[q] = u * 0.5 + 0.5; U[q + 1] = s.tag * 0.1; }
    }
    for (const k of ['position', 'normal', 'aS', 'aU']) g[k].needsUpdate = true; this.geo.setDrawRange(0, (Math.min(n, NV) - 1) * (NU - 1) * 6);
  }
  private T = V(); private Q = V(); private X = V();
}

const def: VibeDef = {
  id: 'unicorn',
  colors: ['#c06bd8', '#ffe3f4'],
  create({ rnd, detail }) {
    const head = new THREE.Group(), air = new THREE.Group(), world = new THREE.Group(), uT = { value: 0 }, uRb = { value: 0 };
    const mixTo = (c: THREE.Color, a: THREE.Color, b: THREE.Color, k: number) => c.copy(a).lerp(b, clamp01(k));

    // --- hair: a combed shell under many loose locks
    const strands = canvasTexture(256, 256, (c) => { c.fillStyle = '#808080'; c.fillRect(0, 0, 256, 256); for (let i = 0; i < 420; i++) { const x = rnd() * 256, g = 60 + rnd() * 160; c.strokeStyle = `rgba(${g},${g},${g},0.55)`; c.lineWidth = 0.8 + rnd() * 2.4; c.beginPath(); c.moveTo(x, 256); c.bezierCurveTo(x + 7, 170, x - 7, 80, x + rnd() * 8 - 4, 0); c.stroke(); } }, { linear: true, repeat: [1, 1] });
    const sheen = <M extends THREE.Material>(m: M) => patch(m, 'sheen', (s) => { s.vertexShader = 'varying vec2 vHair;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vHair=uv;'); s.fragmentShader = 'varying vec2 vHair;\n' + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n float hu=vHair.x*6.2832, st=0.5*sin(hu*9.0+sin(vHair.y*6.0)*1.6)+0.3*sin(hu*23.0+vHair.y*5.0)+0.2*sin(hu*41.0-vHair.y*8.0); diffuseColor.rgb*=0.90+0.20*st; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.0),0.16*smoothstep(0.55,0.95,st));').replace('#include <opaque_fragment>', 'float sf=1.0-abs(dot(normalize(vViewPosition),normal)); outgoingLight+=diffuseColor.rgb*(0.26+0.34*sf*sf)+vec3(1.0,0.9,1.0)*pow(max(0.0,normal.y),6.0)*0.10; if(!gl_FrontFacing) outgoingLight*=0.55;\n#include <opaque_fragment>'); });
    const hairM = sheen(mat.std({ vertexColors: true, roughness: 0.5, bumpMap: strands, bumpScale: 1.3, side: THREE.DoubleSide, envMapIntensity: 0.6 }));
    const edge = (a: number) => { const s = Math.abs(a), j = 0.022 * Math.sin(a * 31 + Math.sin(a * 11) * 2) + 0.014 * Math.sin(a * 57); return j + (s < 0.45 ? 0.51 : s < 1.15 ? lerp(0.51, 0.02, smooth01((s - 0.45) / 0.7)) : lerp(0.02, -0.55, smooth01((s - 1.15) / 0.6))); };
    const shell = headShell(edge, (a, k) => 0.22 + 1.75 * Math.sin(Math.min(1, k * 1.8) * Math.PI * 0.5) + 0.28 * Math.sin(a * 24 + k * 5) * Math.min(1, k * 6) * (1 - k), 96, 16);
    { const P = shell.attributes.position, uv = shell.attributes.uv, col = new Float32Array(P.count * 3), c = new THREE.Color(), n = PASTEL.length; for (let i = 0; i < P.count; i++) { const a = Math.atan2(P.getX(i), P.getZ(i) + 3), q = ((Math.abs(a) / Math.PI) * 9 + 0.5 + (a < 0 ? 3 : 0)) % n, j = Math.floor(q); c.copy(C(PASTEL[j])).lerp(C(PASTEL[(j + 1) % n]), smooth01((q - j) * 2 - 0.5)).multiplyScalar((0.55 + 0.45 * Math.min(1, uv.getY(i) * 5)) * (0.82 + 0.2 * Math.sin(a * 24 + uv.getY(i) * 5))); c.toArray(col, i * 3); uv.setX(i, uv.getX(i) * 6); } shell.setAttribute('color', new THREE.BufferAttribute(col, 3)); strands.wrapS = THREE.RepeatWrapping; }
    const cap = new THREE.Mesh(shell, hairM); head.add(cap);
    const locks: Lock[] = [], add = (pts: [number, number, number][], w: number, c: number, stiff: number, wave: number) => locks.push({ pts: pts.map((p) => V(...p)), w, a: PASTEL[((c % 7) + 7) % 7], b: PASTEL[(((c + 1 + (locks.length % 2)) % 7) + 7) % 7], stiff, wave, ph: rnd() * 9 });
    // the crest: rises behind the horn and tips over to one side
    for (let i = 0; i < 13; i++) { const z = 3.4 - i * 1.2, h = 3.2 + Math.sqrt(Math.max(0, 1 - ((z + 3) / 12) ** 2)) * 12.4, s = i % 5 === 1 || i % 5 === 3 ? -1 : 1, r = 0.8 + rnd() * 0.4, u = 2.6 + 2.2 * Math.sin((i / 12) * Math.PI) + rnd() * 1.4; add([[-s * 0.9, h - 1.4, z], [-s * 0.3, h + u * 0.8, z + 0.4], [s * 2.0 * r, h + u * 1.35, z + 0.8], [s * 4.8 * r, h + u * 0.85, z + 1.1], [s * 6.4 * r, h - 0.9, z + 1.3], [s * 7.4 * r, h - 2.8, z + 1.8], [s * 9.0 * r, h - 3.4, z + 2.2]], 2.0 + rnd() * 0.5, i * 2 + 1, 0.6, 0.3); }
    // long locks down both sides, the front ones frame the face; the tips curl out
    for (const s of [-1, 1]) for (let i = 0; i < 11; i++) { const k = i / 10, z = lerp(4.0, -10.5, k), out = lerp(10.9, 10.0, k) + rnd() * 0.7, len = -10.5 - 5.5 * rnd() - 2.5 * Math.sin(k * 3), w = 1 + 1.5 * rnd(); add([[s * 0.6, 14.8 - k * 1.8, z * 0.8 - 1.2], [s * 5.2, 14.2 - k * 1.6, z * 0.9 - 0.4], [s * 9.8, 9.6 - k, z], [s * (out + 1.6), 4.0, z * 0.85 - 0.4], [s * (out + 0.7), -1.8, z * 0.72 - 0.6], [s * (out + 2.4), -7.0, z * 0.7], [s * (out + 2.0 + w * 0.7), len, z * 0.75 + 0.8], [s * (out + 4.0 + w), len - 2.6, z * 0.75 + 1.6]], 2.15 - 0.45 * (i % 2), i * 3 + (s > 0 ? 0 : 4), 0.12, 1.0); }
    // the fringe parts around the horn
    for (const [s, c, a, b] of [[1, 0, 0, 1], [1, 4, 1.0, 0.8], [1, 2, 2.0, 1.1], [-1, 5, 0, 1], [-1, 3, 1.0, 0.8], [-1, 6, 2.0, 1.1]] as const) add([[s * 0.4, 14.6 - a * 0.6, 2.4], [s * 2.4, 12.9 - a * 0.5, 6.2], [s * 5.4, 10.6 - a * 0.4, 6.6 - a * 0.2], [s * 8.4, 7.6 - a * 0.6, 4.6 - a], [s * 10.2, 2.8, 2.2 - a], [s * (10.8 + a * 0.4), -2.2 * b, 1.6 - a], [s * 11.4, -6.4 * b, 2.2], [s * 13.0, -8.8 * b, 3.0]], 1.75, c, 0.35, 0.45);
    // short bangs under the horn
    for (let i = 0; i < 8; i++) { const q = i - 3.5, d = Math.sign(q), n = Math.abs(q); add([[q * 0.45, 13.2, 5.0], [q * 0.95, 11.4, 6.9], [q * 1.45, 9.7 - n * 0.12, 7.2 - n * 0.12], [q * 1.95 + d * 0.3, 8.3 - n * 0.35, 6.7 - n * 0.35], [q * 2.45 + d * 0.8, 7.5 - n * 0.62, 6.3 - n * 0.6]], 1.05 + 0.1 * (i % 2), i * 3 + 2, 0.92, 0.12); }
    const mane = new Mane(locks, hairM); head.add(mane.mesh);

    // --- horn, ears, doughnut
    const J = Object.fromEntries(['horn', 'earL', 'earR', 'nut'].map((n) => [n, new THREE.Group()])) as Record<string, THREE.Group>, JN = Object.keys(J), id = (n: string) => JN.indexOf(n), jr = new THREE.Group(), bag = new Bag(), hornRoot = new THREE.Group(); jr.add(hornRoot, J.earL, J.earR); hornRoot.add(J.horn, J.nut); hornRoot.position.set(0, 11.2, 4.4); hornRoot.rotation.x = 0.36;
    const HL = 14.5, hornR = (k: number) => 1.85 * Math.pow(1 - k, 0.82) + 0.05, hornG = grid(30, 64, (u, k, o) => { const a = u * TAU, w = a * 2 + k * TAU * 5.2, r = hornR(k) * (0.80 + 0.26 * Math.pow(Math.abs(Math.cos(w * 0.5)), 0.7)); o.set(Math.sin(a) * r, k * HL, Math.cos(a) * r); }, true);
    { const uv = hornG.attributes.uv, col = new Float32Array(uv.count * 3), c = new THREE.Color(), sk = C('#d6b8ff'), pk = C('#ffd9ec'), wh = C('#ffffff'); for (let i = 0; i < uv.count; i++) { const k = uv.getY(i), g = Math.pow(Math.abs(Math.cos(uv.getX(i) * TAU + k * TAU * 2.6)), 0.7); c.copy(sk).lerp(pk, k).lerp(wh, g * 0.85).multiplyScalar(0.55 + 0.5 * g); c.toArray(col, i * 3); } hornG.setAttribute('color', new THREE.BufferAttribute(col, 3)); }
    const horn = new THREE.Mesh(hornG, patch(mat.std({ vertexColors: true, roughness: 0.16, metalness: 0.15, envMapIntensity: 1.5 }), 'nacre', (s) => { s.uniforms.uT = uT; s.vertexShader = 'varying float vH;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vH=position.y;'); s.fragmentShader = 'uniform float uT; varying float vH;\n' + s.fragmentShader.replace('#include <opaque_fragment>', 'float nf=1.0-abs(dot(normalize(vViewPosition),normal)); vec3 ir=0.5+0.5*cos(6.2832*(nf*1.1+vH*0.09-uT*0.12+vec3(0.0,0.33,0.67))); outgoingLight=mix(outgoingLight,outgoingLight*(0.55+0.95*ir)+ir*0.10,0.62)+vec3(1.0,0.92,1.0)*pow(nf,2.5)*0.45;\n#include <opaque_fragment>'); })); horn.frustumCulled = false; horn.matrixAutoUpdate = false; head.add(horn);
    // a gold collar and small silk flowers where it starts
    bag.add(put(new THREE.TorusGeometry(1.95, 0.24, 6, 30), 0, 0.6, 0, Math.PI / 2), '#ffcf5e', id('horn'), 0.2, 1); 
    for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU, col = PASTEL[(i * 3) % 7]; for (let q = 0; q < 5; q++) bag.add(put(leaf(0.95, 0.8, 0.35, 0.3, 2, 0.7), 0, 0, 0, 0.9, 0, 0).applyMatrix4(new THREE.Matrix4().makeRotationZ((q / 5) * TAU)).applyMatrix4(frame(V(Math.sin(a) * 2.25, 0.35, Math.cos(a) * 2.25), V(0, 1, 0), V(Math.sin(a), 0.35, Math.cos(a)))), (c, _u, v) => { mixTo(c, C(col), C('#ffffff'), v * 0.75); }, id('horn'), 0.6, 0, 0.12); bag.add(put(ball(0.24, 1), Math.sin(a) * 2.5, 0.45, Math.cos(a) * 2.5), '#ffd45c', id('horn'), 0.4); }
    for (const [n, s] of [['earL', 1], ['earR', -1]] as const) {
      J[n].position.set(s * 7.2, 12.4, 0.8); const j = id(n);
      const shape = (u: number, v: number, o: THREE.Vector3, off: number) => { const x = u * 2 - 1, w = 1.95 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.14 + 0.86 * Math.pow(v, 0.85))), 0.8); o.set(x * w, v * 6.4, -1.15 * (1 - x * x) * Math.sin(Math.min(1, v * 1.3 + 0.12) * Math.PI) * -1 * -1 - 0.5 * v * v + off); };
      bag.add(grid(10, 10, (u, v, o) => shape(u, v, o, -0.16)), (c, u, v) => { mixTo(c, C('#fff6fb'), C('#e4c9ff'), Math.abs(u - 0.5) * 0.5 + (1 - v) * 0.5); }, j, 0.75); bag.add(grid(10, 10, (u, v, o) => { shape(0.5 + (u - 0.5) * 0.86, v * 0.95 + 0.01, o, 0.12); }), (c, u, v) => { mixTo(c, C('#ff9cc4'), C('#ffe0ee'), Math.pow(Math.abs(u - 0.5) * 2, 2) * 0.8 + v * 0.25); }, j, 0.7);
      for (let i = 0; i < 7; i++) bag.add(put(leaf(2.4 - Math.abs(i - 3) * 0.25, 0.6, -0.12, 0.2, 3), (i - 3) * 0.3, 0.3, 0.25, 0.1, 0, -(i - 3) * 0.13), (c, _u, v) => { mixTo(c, C('#ffd3e6'), C('#ffffff'), v); }, j, 0.8);
      bag.add(put(new THREE.TorusGeometry(0.62, 0.09, 5, 18), s * 1.55, 2.0, 0.1, 0, 0.6, 0), '#ffcf5e', j, 0.2, 1);
    }
    // the doughnut, with icing that ran before it set, and one bite
    const RR = 2.75, rr = 1.32, bite = (a: number) => Math.exp(-(((a - 1.25) / 0.34) ** 2)), nj = id('nut');
    const ringAt = (a: number, b: number, g: number, o: THREE.Vector3) => { const bt = bite(a), r = (rr + g) * (1 + 0.05 * Math.sin(a * 5)), R = RR + Math.cos(b) * r - bt * Math.max(0, Math.cos(b) + 0.35) * 1.75; return o.set(Math.sin(a) * R, Math.sin(b) * r * 0.92, Math.cos(a) * R); };
    bag.add(grid(44, 14, (u, v, o) => { ringAt(u * TAU, v * TAU, 0, o); }, true), (c, u, v) => { const bt = bite(u * TAU), b = Math.sin(v * TAU); mixTo(c, C('#e3964a'), C('#ffd59a'), Math.exp(-((b + 0.05) ** 2) * 30)); c.lerp(C('#b8692a'), clamp01(-b) * 0.5); if (Math.cos(v * TAU) > -0.5 && bt > 0.3) c.copy(C('#ffe3ad')).multiplyScalar(0.86 + 0.22 * Math.sin(u * 300) * Math.sin(v * 60)); }, nj, 0.75);
    bag.add(grid(60, 9, (u, v, o) => { const a = u * TAU, drip = 0.35 + 0.30 * Math.sin(a * 7 + Math.sin(a * 3) * 2) + 0.15 * Math.sin(a * 11), b = lerp(-0.05 - drip * 0.85, Math.PI + 0.25 + 0.15 * Math.sin(a * 6), v); ringAt(a, b, 0.17 * Math.pow(Math.sin(v * Math.PI), 0.35) - 0.02 - (bite(a) > 0.32 ? 0.4 : 0), o); }, true), (c, u) => { mixTo(c, C('#ff5fa5'), C('#ff93c4'), 0.4 + 0.3 * Math.sin(u * 40)); }, nj, 0.12, 0, 0.12);
    for (let i = 0; i < 46; i++) { const a = rnd() * TAU, b = 0.35 + rnd() * 2.3, o = V(), n = V(); if (bite(a) > 0.25) continue; ringAt(a, b, 0.2, o); ringAt(a, b, 1.2, n).sub(o); bag.add(new THREE.CylinderGeometry(0.095, 0.095, 0.52, 5).applyMatrix4(frame(o, V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5), n)), ['#ffffff', '#ffe14d', '#5fd8ff', '#8cf29a', '#b88cff'][i % 5], nj, 0.35, 0, 0.12); }
    const gear = bag.mesh(Object.values(J), { envMapIntensity: 1.1 }, 0.2); head.add(gear);

    // --- the rainbow
    const pourM = patch(new THREE.MeshStandardMaterial({ roughness: 0.22, metalness: 0, envMapIntensity: 0.7, side: THREE.DoubleSide }), 'pour', (s) => {
      s.uniforms.uT = uT; s.vertexShader = 'attribute vec3 aS; attribute vec2 aU; varying vec3 vS; varying vec2 vQ;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vS=normalize((modelViewMatrix*vec4(aS,0.0)).xyz); vQ=aU;');
      s.fragmentShader = `uniform float uT; varying vec3 vS; varying vec2 vQ; float ph(vec2 q){ q=fract(q*vec2(123.34,456.21)); q+=dot(q,q+45.32); return fract(q.x*q.y); }
        vec3 band(float i){ return i<0.5?vec3(1.0,0.10,0.28):i<1.5?vec3(1.0,0.33,0.05):i<2.5?vec3(1.0,0.76,0.06):i<3.5?vec3(0.16,0.82,0.22):i<4.5?vec3(0.05,0.66,0.95):i<5.5?vec3(0.16,0.26,1.0):vec3(0.58,0.16,1.0); }\n` + s.fragmentShader
        .replace('#include <color_fragment>', 'float x7=clamp(vQ.x,0.001,0.999)*7.0, i7=floor(x7), f7=fract(x7); diffuseColor.rgb=mix(band(i7),vec3(1.0),0.05)*(0.72+0.34*sin(f7*3.1416)); ')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal=normalize(normal+vS*(f7-0.5)*1.1*(gl_FrontFacing?1.0:-1.0));')
        .replace('#include <opaque_fragment>', `outgoingLight=outgoingLight*0.72+diffuseColor.rgb*0.42; vec2 gq=vec2(vQ.x*30.0,vQ.y*14.0), gi=floor(gq), gf=fract(gq)-0.5; float gh=ph(gi); float gl=smoothstep(0.42,0.0,abs(gf.x)+abs(gf.y))*step(0.80,gh)*(0.5+0.5*sin(uT*9.0+gh*60.0)); outgoingLight+=vec3(1.0)*gl*0.9; float gloss=pow(max(0.0,1.0-abs(f7-0.34)*4.5),3.0); outgoingLight+=vec3(1.0)*gloss*0.16*(0.6+0.4*sin(vQ.y*9.0));\n#include <opaque_fragment>`);
    });
    const pour = new Pour(pourM); world.add(pour.mesh);
    // small clouds that ride on it
    const CN = 8, blob = new THREE.SphereGeometry(1, 12, 8), puffM = patch(mat.std({ color: '#ffffff', roughness: 1, envMapIntensity: 0.7, emissive: '#f7d6ff', emissiveIntensity: 0.32 }), 'puffy', (s) => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight+=mix(vec3(0.10,0.02,0.16),vec3(0.16),smoothstep(-0.8,0.6,normal.y));\n#include <opaque_fragment>'); }), puffs = new THREE.InstancedMesh(blob, puffM, CN * 4); puffs.frustumCulled = false; world.add(puffs);
    const lay = [[0, 0, 0, 1], [0.95, -0.18, 0.1, 0.72], [-0.95, -0.2, 0.05, 0.76], [0.25, 0.55, -0.2, 0.7]], puffAt = Array.from({ length: CN }, (_, i) => ({ s: 0, p: V(), back: i % 2 ? 0.62 : -0.62, at: [0.02, 0.05, 0.2, 0.34, 0.5, 0.63, 0.8, 0.95][i], r: [1.15, 1.05, 1.0, 1.2, 0.95, 1.3, 1.1, 1.3][i] }));
    const inside = new THREE.Sprite(new THREE.SpriteMaterial({ map: canvasTexture(64, 64, (c) => { const g = c.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,250,235,1)'); g.addColorStop(0.35, 'rgba(255,200,240,0.6)'); g.addColorStop(1, 'rgba(180,140,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); }), blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, toneMapped: false })); inside.renderOrder = -10; head.add(inside);

    // --- make-up: pearly lids, glitter freckles, and rainbow light over the cheeks when you smile
    const paint = new FacePaint(`uniform float uRb; float gh(vec2 q){ q=fract(q*vec2(123.34,456.21)); q+=dot(q,q+45.32); return fract(q.x*q.y); }
      vec3 extra(vec3 col, vec3 skin, vec2 uv, vec4 make, vec3 n, float amount){ vec3 fx=texture2D(tFx,uv).rgb; float g=fx.b;
        vec2 d=(uv-vec2(0.5,0.12))*vec2(1.0,1.15); float r=length(d); float x=(r-0.33)/0.16+0.03*sin(uTime*1.3+uv.x*9.0); float on=smoothstep(0.0,0.12,x)*smoothstep(1.0,0.88,x)*smoothstep(0.10,0.22,abs(uv.x-0.5)); vec3 rb=clamp(abs(fract(vec3(0.95-x*0.80)+vec3(0.0,0.667,0.333))*6.0-3.0)-1.0,0.0,1.0);
        float l=luma(skin); col=mix(col,col*(0.62+rb*0.75)+rb*(0.10+0.16*l),on*uRb*0.62*amount);
        float s=0.0; for(int k=0;k<2;k++){ float z=k==0?190.0:95.0; vec2 q=uv*z+float(k)*3.7,i=floor(q),f=fract(q)-0.5; float h=gh(i); s+=smoothstep(0.34,0.06,length(f-(vec2(gh(i+3.0),gh(i+5.0))-0.5)*0.4))*smoothstep(0.72,0.98,fract(h*7.0+uTime*0.13+dot(n.xy,vec2(5.0,3.0)*(h-0.5)*2.0)))*(k==0?0.8:1.0); }
        vec3 tint=0.6+0.4*cos(6.2832*(gh(floor(uv*95.0))+vec3(0.0,0.33,0.67))); return col+tint*s*g*amount*(0.85+0.5*uBeat); }`, { uRb }), m = paint.make;
    paint.shadeTop(0.13, 0.5);
    for (const [e, s] of [[EYE_L, 1], [EYE_R, -1]] as const) {
      const out = paint.at(s > 0 ? 263 : 33), inn = paint.at(s > 0 ? 362 : 133), top = paint.at(s > 0 ? 386 : 159), g = m.createLinearGradient(inn[0], 0, out[0] + s * 40, 0); g.addColorStop(0, 'rgba(255,190,225,0.75)'); g.addColorStop(0.5, 'rgba(190,150,255,0.72)'); g.addColorStop(1, 'rgba(110,200,255,0.72)');
      const p = new Path2D(); p.moveTo(inn[0] - s * 6, inn[1]); p.bezierCurveTo(inn[0] + s * 20, top[1] - 58, out[0] - s * 10, top[1] - 62, out[0] + s * 58, out[1] - 50); p.quadraticCurveTo(out[0] + s * 34, out[1] - 8, out[0] + s * 4, out[1] + 6); p.closePath(); paint.soft(m, p, g as unknown as CanvasGradient, 9); paint.soft(paint.fx, p, 'rgb(0,0,190)', 12);
      m.save(); m.globalCompositeOperation = 'destination-out'; paint.soft(m, paint.path(e, { grow: 0.96 }), '#000', 4); m.restore();
      const [cx, cy] = paint.at(s > 0 ? 425 : 205), b = new Path2D(); b.ellipse(cx + s * 34, cy - 64, 80, 50, -s * 0.35, 0, TAU); paint.soft(m, b, 'rgba(255,96,160,0.26)', 26); paint.soft(paint.fx, b, 'rgb(0,0,150)', 30);
      for (let i = 0; i < 15; i++) { const x = cx + s * (rnd() * 118 - 30), y = cy - 74 + (rnd() - 0.5) * 76, r = 3.2 + rnd() * 4.6, col = PASTEL[i % 7]; m.save(); m.translate(x, y); m.rotate(rnd() * 3); m.fillStyle = col; m.shadowColor = 'rgba(120,40,120,0.45)'; m.shadowBlur = 3; m.beginPath(); if (i % 3) m.arc(0, 0, r * 0.72, 0, TAU); else for (let q = 0; q < 10; q++) { const a = (q / 10) * TAU, R = q % 2 ? r * 0.7 : r * 1.55; m.lineTo(Math.cos(a) * R, Math.sin(a) * R); } m.fill(); m.shadowBlur = 0; m.fillStyle = 'rgba(255,255,255,0.8)'; m.beginPath(); m.arc(-r * 0.2, -r * 0.2, r * 0.25, 0, TAU); m.fill(); m.restore(); }
    }
    { const [x, y] = paint.at(4), e = new Path2D(); e.ellipse(x, y - 2, 34, 25, 0, 0, TAU); paint.soft(m, e, 'rgba(255,120,175,0.38)', 13); }

    // --- the air: a prism in one corner, clouds at the bottom
    const sky = new Overlay(`vec2 q=vec2(uv.x*uAspect,uv.y); float far=smoothstep(uFaceR*1.2,uFaceR*2.3,length(p));
      float r=length(q-vec2(uAspect*1.02,1.10)); float x=(r-0.44)/0.20; vec3 rb=clamp(abs(fract(vec3(0.95-x*0.8)+vec3(0.0,0.667,0.333))*6.0-3.0)-1.0,0.0,1.0); float on=smoothstep(0.0,0.25,x)*smoothstep(1.0,0.75,x)*0.34*far*smoothstep(0.62,0.86,uv.y)*(0.85+0.15*sin(uTime+uv.x*5.0));
      float cl=0.0; vec3 cc=vec3(1.0); for(int k=0;k<2;k++){ float fk=float(k), z=k==0?10.5:8.5, X=q.x*z+fk*2.3+uTime*(k==0?0.05:-0.035), side=abs(uv.x-0.5)*2.0, base=(k==0?0.025:-0.005)+0.075*side*side*side; float best=0.0, sh=0.0; for(int j=-1;j<=1;j++){ float c=floor(X)+float(j), h=hash21(vec2(c,fk+3.0)); vec2 d=vec2(X-c-0.5-0.3*(h-0.5),(uv.y-base+0.02*fk)*z*1.15); float rr=0.52+0.30*h, e=1.0-length(d)/rr; if(e>best){ best=e; sh=d.y/rr; } } float m=max(smoothstep(0.0,0.05,best),smoothstep(base+0.02,base,uv.y)); vec3 w=mix(k==0?vec3(0.86,0.70,1.0):vec3(1.0,0.80,0.92),vec3(1.0,0.985,1.0),smoothstep(-0.1,0.95,sh+best*0.5)); cc=mix(cc,w,m); cl=max(cl,m*0.96); }
      col=mix(rb*0.6+0.4,cc,cl); a=max(on,cl)*uAmount;`);

    const sprT = canvasTexture(256, 64, (c) => { c.fillStyle = '#fff'; c.save(); c.translate(32, 32); for (let i = 0; i < 4; i++) { c.rotate(Math.PI / 4); c.save(); c.scale(1, 0.1); c.beginPath(); c.arc(0, 0, i % 2 ? 30 : 17, 0, TAU); c.fill(); c.restore(); } c.restore(); c.beginPath(); for (let q = 0; q < 10; q++) { const a = (q / 10) * TAU - Math.PI / 2, R = q % 2 ? 12 : 27; c.lineTo(96 + Math.cos(a) * R, 33 + Math.sin(a) * R); } c.fill(); c.beginPath(); c.roundRect(138, 24, 44, 16, 8); c.fill(); const g = c.createRadialGradient(224, 32, 0, 224, 32, 31); g.addColorStop(0, '#fff'); g.addColorStop(0.45, 'rgba(255,255,255,0.75)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(192, 0, 64, 64); });
    const bits = new Particles({ max: Math.round(130 * detail) + 10, map: sprT, cols: 4, fadeIn: 0.04, fadeOut: 0.35 }), glow = new Particles({ max: Math.round(90 * detail) + 10, map: sprT, cols: 4, blending: 'add', fadeIn: 0.1, fadeOut: 0.6, renderOrder: 56 }); world.add(bits.mesh, glow.mesh);
    const cols = PASTEL.map((s) => { const c = new THREE.Color(s).convertLinearToSRGB(); return { r: c.r, g: c.g, b: c.b }; }), hue = () => cols[Math.floor(Math.random() * 7)];

    const P = V(), S = V(), W = V(), D = V(), X = V(), Y = V(), Q = new THREE.Quaternion(), E = new THREE.Euler(), M = new THREE.Matrix4();
    const wob = new Wobble(2.2, 0.2, 1), nutW = new Wobble(2.8, 0.14, 1.3), hornS = new Spring(0, 5, 0.18), earY = [new Spring(0, 4, 0.3), new Spring(0, 4, 0.3)], earX = new Spring(0, 4, 0.32), nutY = new Spring(0, 3.4, 0.25), lift = new Spring(0, 2.0, 0.3), puffS = new Spring(0, 2.2, 0.35);
    let last = 1e9, spin = 0, hornA = 0, nutV = 0, nutA = 0, flick = 1.5, flickE = 0, flickT = 0, wet = 0, sneeze = 0, winkT = 0, winked = false;
    return {
      head, air, world, paint, overlays: [sky],
      grade: { exposure: 0.99, contrast: 1.03, saturation: 1.12, shadows: '#4f3a86', highlights: '#fff2fa', toning: 0.24, vignette: 0.26, vignetteColor: '#c48ae8', bloom: 0.35 },
      update(f, dt, t, reveal, beat) {
        if (t < last) { spin = hornA = nutV = nutA = wet = sneeze = winkT = 0; flick = 1.5; pour.clear(); bits.list.length = glow.list.length = 0; for (const p of puffAt) p.s = 0; } last = t;
        const x = f.expr; uT.value = t; wob.step(f, dt); nutW.step(f, dt); uRb.value = damp(uRb.value, clamp01(x.smile * 1.3), 7, dt);

        // the horn drills when the brows go down; the doughnut only half agrees
        const drill = clamp01((x.browDown - 0.3) * 2.2); spin = damp(spin, 0.5 + drill * 25, drill > 0.1 ? 4 : 2.2, dt); hornA -= spin * dt; nutV = damp(nutV, spin > 3 ? spin * 0.55 : 0, 1.7, dt); nutA -= nutV * dt; if (Math.abs(hornA) > 1e4) hornA = 0;
        winkT = x.wink > 0.4 || (Math.min(x.blinkL, x.blinkR) < 0.2 && Math.abs(x.blinkL - x.blinkR) > 0.32) ? winkT + dt : 0; const wk = winkT > 0.06, sn = wk && !winked; winked = wk;
        if (sn) { sneeze = 1; hornS.kick(22); nutY.kick(16); lift.kick(8); puffS.kick(9); } sneeze = Math.max(0, sneeze - dt * 2.2); if (f.on.mouthOpen) { nutY.kick(12); lift.kick(7); puffS.kick(8); hornS.kick(-10); } if (f.on.nod) nutY.kick(9);
        const ph = pop(reveal, 0.22, 0.42, 2.2), hs = hornS.step(0, dt), buzz = spin > 6 ? Math.sin(t * 90) * 0.012 * drill : 0;
        hornRoot.scale.set(Math.min(1.1, ph), ph, Math.min(1.1, ph)); hornRoot.rotation.set(0.36 + hs * 0.05 + drill * 0.16, 0, buzz + hs * 0.02); J.horn.rotation.y = hornA; const ny = nutY.step(0, dt), pn = pop(reveal, 0.62, 0.36, 1.2), drop = 1 - Math.min(1, pn);
        J.nut.position.set(0, 5.4 + Math.max(-0.7, ny * 0.45) + drop * 16 + drill * 0.7 + 0.18 * beat.pulse, 0); J.nut.rotation.set(-0.16 + nutW.rx * 0.45 + (0.05 + 0.10 * drill) * Math.sin(nutA * 1.0), nutA, 0.12 + nutW.rz * 0.45 + (0.05 + 0.10 * drill) * Math.cos(nutA * 1.0), 'XZY'); J.nut.scale.setScalar(Math.max(0.001, clamp01(pn * 2)));
        // ears: listen, turn, flick
        flick -= dt; if (flick < 0) { flick = 1.2 + Math.random() * 2.4; flickE = Math.random() < 0.5 ? 0 : 1; flickT = 0.34; } flickT = Math.max(0, flickT - dt); const pe = pop(reveal, 0.12, 0.4, 2), ex = earX.step(-0.5 * x.browUp + 0.95 * clamp01(x.browDown + x.frown * 0.5) - 0.25 * clamp01(x.mouthOpen), dt);
        for (const [n, s, i] of [['earL', 1, 0], ['earR', -1, 1]] as const) { const fl = flickE === i && flickT > 0 ? Math.sin(flickT * 55) * 0.35 : 0, y = earY[i].step(s * 0.45 + f.yaw * -0.9 + 0.3 * Math.sin(t * 0.7 + i * 2) + (Math.floor(beat.pos / 2) % 2 === i ? s * 0.35 : 0), dt); J[n].rotation.set(-0.12 - ex * 0.75 + wob.rx * 0.5, y, -s * (0.34 + ex * 0.55 - 0.05 * beat.pulse) + wob.rz * 0.6 + fl, 'ZXY'); J[n].scale.setScalar(1.3 * pe); }
        jr.updateMatrixWorld(true); horn.visible = gear.visible = reveal > 0.12; // the pearl horn is drawn on its own, so give it the joint's place
        horn.matrix.copy(J.horn.matrixWorld); horn.matrixWorldNeedsUpdate = true;

        // hair
        const pc = pop(reveal, 0, 0.35, 0.8); cap.visible = reveal > 0.01; cap.scale.setScalar(lerp(0.86, 1, clamp01(pc))); mane.mesh.visible = reveal > 0.08; mane.update(f, dt, t, clamp01((reveal - 0.08) * 1.7), lift.step(0.5 * beat.pulse + x.mouthOpen * 1.2, dt), puffS.step(x.mouthOpen * 0.6 + x.smile * 0.25, dt));

        // the rainbow, from the lips
        const open = x.mouthOpen > 0.26 && reveal > 0.7; mark(f, W, 13, 14); mark(f, P, 78); mark(f, S, 308); const mw = Math.max(2.4, P.distanceTo(S) * 0.92); W.z += 0.15; W.y -= 0.35; inside.position.copy(W); inside.position.z += 0.2; inside.scale.set(mw * 2.6, 6.5 * clamp01(x.mouthOpen * 1.4), 1); wet = damp(wet, open ? 1 : 0, open ? 18 : 9, dt); (inside.material as THREE.SpriteMaterial).opacity = wet * 0.6; inside.visible = wet > 0.02;
        W.applyMatrix4(f.matrix); X.set(1, 0, 0).applyQuaternion(f.quat); Y.set(0, -1, 0).applyQuaternion(f.quat); Y.y -= 0.5; Y.normalize(); D.set(0, 0, 1).applyQuaternion(f.quat); pour.update(dt, open, W, D, Y, X, mw, t);
        const Sl = pour.slices, ns = Sl.length;
        for (let i = 0; i < CN; i++) {
          const q = puffAt[i], j = Math.round((1 - q.at) * (ns - 1)), s = ns > 2 ? Sl[Math.max(0, Math.min(ns - 1, i === CN - 1 ? 0 : j))] : null, grow = s && (i < 2 ? open : true) && (ns > q.at * 34 || i === CN - 1) ? 1 : 0; q.s = damp(q.s, grow, grow ? 16 : 10, dt);
          if (s) { const w = s.w * (1 + 2.5 * Math.pow(Math.min(1, s.age * 1.6), 0.8)), off = i < 2 ? 0.52 : 0.5; P.copy(s.p).addScaledVector(s.side, (i === CN - 1 ? 0 : q.back / 0.62) * w * off + Math.min(1, s.age * 2.4) * 1.5 * Math.sin(s.tag * 0.2)); if (i < 2) { P.y -= 1.0; P.z += 0.2; } if (q.s < 0.1) q.p.copy(P); q.p.lerp(P, 1 - Math.exp(-26 * dt)); }
          for (let k = 0; k < 4; k++) { const l = lay[k], r = q.r * q.s * (1 + 0.08 * Math.sin(t * 5 + i + k)); puffs.setMatrixAt(i * 4 + k, M.compose(P.set(q.p.x + l[0] * r, q.p.y + l[1] * r, q.p.z + l[2] * r + 0.6), Q.identity(), S.setScalar(Math.max(1e-4, l[3] * r)))); }
        }
        puffs.instanceMatrix.needsUpdate = true; puffs.visible = puffAt.some((q) => q.s > 0.01);
        if (ns > 3) { bits.stream(46 * detail, dt, () => { const s = Sl[Math.floor(Math.random() * ns)], q = Math.random() * 2 - 1, w = s.w * (0.6 + s.age * 1.4); return { x: s.p.x + s.side.x * q * w, y: s.p.y, z: s.p.z + 1.4, vx: s.v.x * 0.3 + q * 14, vy: s.v.y * 0.35 + 12 + Math.random() * 18, vz: 4, life: 0.5 + Math.random() * 0.6, s0: 0.4 + Math.random() * 1.0, s1: 0.2, frame: Math.random() < 0.5 ? 1 : 3, gravity: 60, rot: Math.random() * 6, vr: 5, ...hue() }; }); glow.stream(24 * detail, dt, () => { const s = Sl[Math.floor(Math.random() * ns)], q = Math.random() * 2 - 1; return { x: s.p.x + s.side.x * q * s.w * 1.3, y: s.p.y + 1, z: s.p.z + 1.8, vy: s.v.y * 0.5, life: 0.35 + Math.random() * 0.3, s0: 1 + Math.random() * 2.2, s1: 0.4, frame: 0 }; }); }

        // glitter sneeze
        if (sn) { mark(f, W, 4); W.z += 0.8; W.y -= 0.8; W.applyMatrix4(f.matrix); for (let i = 0; i < 64 * detail; i++) { const a = Math.random() * TAU, q = Math.sqrt(Math.random()) * 0.55, v = 38 + Math.random() * 70; P.copy(D).multiplyScalar(0.55).addScaledVector(Y, 0.55).addScaledVector(X, Math.cos(a) * q * 1.6); P.y += Math.sin(a) * q; bits.emit({ x: W.x, y: W.y, z: W.z, vx: P.x * v, vy: P.y * v, vz: P.z * v * 0.45, life: 0.7 + Math.random() * 1.0, s0: 0.45 + Math.random() * 1.15, s1: 0.3, frame: [0, 1, 3][i % 3], gravity: 40, drag: 2.4, rot: Math.random() * 6, vr: Math.random() * 8 - 4, tumble: 0.4, ...hue() }); } for (let i = 0; i < 6; i++) bits.emit({ x: W.x, y: W.y - 1, z: W.z, vx: D.x * 24 + (Math.random() - 0.5) * 46, vy: -30 + Math.random() * 16, vz: 10, life: 0.55, s0: 1.6, s1: 5, frame: 3, drag: 4, a: 0.28, r: 1, g: 0.86, b: 0.97 }); }
        // chips and sprinkles off the drill
        if (spin > 6 && drill > 0.05) for (let i = 0; i < 2; i++) if (Math.random() < 34 * dt * detail) { const a = Math.random() * TAU, q = Math.random(); P.set(Math.sin(a) * hornR(q), q * HL * 0.95 + 0.6, Math.cos(a) * hornR(q)).applyMatrix4(hornRoot.matrixWorld).applyMatrix4(f.matrix); glow.emit({ x: P.x, y: P.y, z: P.z + 0.4, vx: Math.cos(a) * 40, vy: 6 + Math.random() * 14, vz: 6, life: 0.3 + Math.random() * 0.25, s0: 1.4 + Math.random() * 2.2, s1: 0.4, frame: 0, r: 1, g: 0.85, b: 0.5, gravity: 40 }); }
        if (spin > 6) bits.stream(62 * detail * drill, dt, () => { const a = Math.random() * TAU; P.set(Math.sin(a) * 2.6, 6.6, Math.cos(a) * 2.6).applyMatrix4(hornRoot.matrixWorld).applyMatrix4(f.matrix); return { x: P.x, y: P.y, z: P.z, vx: Math.cos(a) * 34, vy: 10 + Math.random() * 20, vz: -Math.sin(a) * 20, life: 0.8 + Math.random() * 0.5, s0: 0.95 + Math.random() * 0.6, s1: 0.8, frame: 2, gravity: 70, rot: Math.random() * 6, vr: 12, ...hue() }; });
        glow.stream((9 + 14 * x.smile) * detail * reveal, dt, () => { const a = Math.random() * TAU, onHorn = Math.random() < 0.4; if (onHorn) P.set((Math.random() - 0.5) * 3, Math.random() * HL, 1.5).applyMatrix4(hornRoot.matrixWorld); else P.set(Math.sin(a) * (11 + Math.random() * 6), 4 + Math.cos(a) * 14, 2 - Math.random() * 6); P.applyMatrix4(f.matrix); return { x: P.x, y: P.y, z: P.z, life: 0.5 + Math.random() * 0.6, s0: 0.7 + Math.random() * 2.1, s1: 0.2, frame: 0, r: 1, g: 0.9, b: 1 }; });
        bits.opacity = glow.opacity = reveal; bits.update(dt); glow.update(dt); if (reveal <= 0.02) { pour.mesh.visible = false; puffs.visible = false; }
      },
      dispose() { for (const g of [head, air, world]) g.traverse((o) => { const w = o as THREE.Mesh; if ((o as THREE.Sprite).isSprite) { (o as THREE.Sprite).material.map?.dispose(); (o as THREE.Sprite).material.dispose(); return; } w.geometry?.dispose(); (w.material as THREE.Material | undefined)?.dispose(); }); strands.dispose(); sprT.dispose(); paint.dispose(); sky.dispose(); },
    };
  },
};
export default def;
