import { THREE, V, mat, ball, put, taperTube, noise3, bump, canvasTexture, patch, fuzz, Particles, FacePaint, Overlay, Spring, Wobble, mark, pop, clamp01, damp, lerp, smooth01, TAU, type VibeDef } from '../kit/index.ts';

/** High Noon: a very large hat, a very serious moustache, and a cactus on the brim that stares back. */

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
/** Many small parts in one draw call; each has its own colour, roughness, metalness and joint (an Object3D that may move). */
class Bag {
  private pos: number[] = []; private nor: number[] = []; private col: number[] = []; private aux: number[] = []; private idx: number[] = [];
  add(g: THREE.BufferGeometry, ink: Ink, joint = 0, rough = 0.6, metal = 0) {
    const P = g.attributes.position.array, N = g.attributes.normal.array, U = g.attributes.uv?.array, I = g.index?.array, base = this.pos.length / 3, n = P.length / 3, p = V(), m = V(), c = new THREE.Color(), fn = typeof ink === 'function' ? ink : null;
    if (!fn) c.set(ink as THREE.ColorRepresentation);
    for (let i = 0, k = 0; i < n; i++, k += 3) {
      if (fn) fn(c, U ? U[i * 2] : 0, U ? U[i * 2 + 1] : 0, p.set(P[k], P[k + 1], P[k + 2]), m.set(N[k], N[k + 1], N[k + 2]));
      this.pos.push(P[k], P[k + 1], P[k + 2]); this.nor.push(N[k], N[k + 1], N[k + 2]); this.col.push(c.r, c.g, c.b); this.aux.push(joint, rough, metal);
    }
    if (I) for (let i = 0; i < I.length; i++) this.idx.push(base + I[i]); else for (let i = 0; i < n; i++) this.idx.push(base + i);
    return this;
  }
  mesh(joints: THREE.Object3D[], o: THREE.MeshStandardMaterialParameters = {}, soft = 0) {
    const g = new THREE.BufferGeometry(), f = (a: number[]) => new THREE.Float32BufferAttribute(a, 3);
    g.setAttribute('position', f(this.pos)); g.setAttribute('normal', f(this.nor)); g.setAttribute('color', f(this.col)); g.setAttribute('aux', f(this.aux)); g.setIndex(this.idx);
    const m = patch(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, ...o }), 'bag' + joints.length, (s) => {
      s.uniforms.uJ = { value: joints.map((j) => j.matrixWorld) };
      s.vertexShader = `attribute vec3 aux; varying vec2 vRM; uniform mat4 uJ[${joints.length}];\n` + s.vertexShader.replace('#include <beginnormal_vertex>', 'mat4 jm=uJ[int(aux.x+0.5)]; vec3 objectNormal=mat3(jm)*normal;').replace('#include <begin_vertex>', 'vec3 transformed=(jm*vec4(position,1.0)).xyz; vRM=aux.yz;');
      s.fragmentShader = 'varying vec2 vRM;\n' + s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor=vRM.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vRM.y;');
    });
    const mesh = new THREE.Mesh(g, soft ? fuzz(m, soft) : m); mesh.frustumCulled = false; return mesh;
  }
}
/** A feather lying along +y, face to +z: `hook` bends the tip back, `keel` folds it along the middle. */
const leaf = (len: number, wid: number, hook = 0.25, keel = 0.18, nv = 4, tip = 0.8) => grid(2, nv, (u, v, o) => { const x = u * 2 - 1, w = Math.pow(Math.sin(Math.PI * Math.min(1, 0.1 + 0.9 * Math.pow(v, tip))), 0.75) * wid * 0.5; o.set(x * w, len * (v + (Math.abs(x) > 0.5 ? -0.06 * v : 0)), -hook * len * v * v - Math.abs(x) * keel * w); });
const basis = (g: THREE.BufferGeometry, at: THREE.Vector3, along: THREE.Vector3, out: THREE.Vector3) => {
  const y = along.clone().normalize(), z = out.clone().addScaledVector(y, -out.dot(y)).normalize(), x = y.clone().cross(z); return g.applyMatrix4(new THREE.Matrix4().makeBasis(x, y, z).setPosition(at));
};

const def: VibeDef = {
  id: 'noon',
  colors: ['#c4622a', '#ffd9a0'],
  create({ rnd, detail }) {
    const head = new THREE.Group(), torso = new THREE.Group(), air = new THREE.Group();
    const q = V(), q2 = V(), T = V(), B = V(), NN = V();

    // --- the hat: brim (under side, rim, upper side) and a creased crown in one closed skin
    const HB = V(0, 6.75, -3), hat = new THREE.Group(); hat.position.copy(HB); head.add(hat);
    const RX = 9.8, RF = 9.4, RB = 11.2, H = 12.6;
    const brim = (a: number, s: number, off: number, o: THREE.Vector3) => {
      const sx = Math.abs(Math.sin(a)), side = Math.pow(sx, 1.7), front = Math.cos(a) > 0, L = lerp(front ? 9.8 : 9.2, 9.6, side) + 0.35 * noise3(a * 1.7 + 5, 1, 3), n = 9, ds = (L * s) / n;
      let r = 0, y = 0, ph = 0; const dip = front ? -0.2 : -0.12;
      for (let i = 0; i < n; i++) { const k = ((i + 0.5) / n) * s; ph = lerp(dip * Math.sin(k * 2.6), 1.42 * Math.pow(k, 1.35), side) + 0.07 * k * noise3(a * 2.6, 2, 8); r += Math.cos(ph) * ds; y += Math.sin(ph) * ds; }
      r += Math.sin(ph) * off; y -= Math.cos(ph) * off; const x = Math.sin(a), z = Math.cos(a); return o.set(x * (RX + r), y, z * ((z > 0 ? RF : RB) + r));
    };
    const N1 = 11, N2 = 21, NV = 40, NU = 104;
    const crown = (a: number, k: number, o: THREE.Vector3) => {
      const x = Math.sin(a), z = Math.cos(a), wall = Math.min(1, k / 0.68), top = clamp01((k - 0.68) / 0.32), t = top * Math.PI * 0.5;
      const rr = (1 - 0.17 * wall ** 1.4) * (top > 0 ? 0.62 + 0.38 * Math.cos(t) - 0.62 * top ** 2.2 : 1), y = H * (0.86 * wall + 0.14 * Math.sin(t));
      o.set(x * RX * Math.max(0, rr), y, z * (z > 0 ? RF : RB) * Math.max(0, rr) + 0);
      // long crease on top, a dent at each side of the front
      const up = smooth01((y - H * 0.6) / (H * 0.4)); o.y -= 3.3 * up * Math.exp(-((o.x / 2.3) ** 2)) * (0.45 + 0.55 * Math.exp(-(((o.z - 1) / 8) ** 4))); o.y += 0.7 * up * (o.z / 9);
      for (const s of [-1, 1]) { const dx = o.x - s * 6.4, dy = o.y - H * 0.7, dz = o.z - 4.6, g = Math.exp(-(dx * dx / 9 + dy * dy / 9 + dz * dz / 12)); o.x -= s * 2.0 * g; o.z -= 1.5 * g; }
      return o;
    };
    const hatG = grid(NU, NV, (u, v, o) => {
      const a = (u * 2 - 1) * Math.PI, i = Math.round(v * NV);
      if (i <= N1) brim(a, i / N1, 0.2 * Math.sqrt(Math.max(0, 1 - (i / N1) ** 8)) + 0.03, o);
      else if (i <= N2) { const s = 1 - (i - N1) / (N2 - N1); brim(a, s, -0.2 * Math.sqrt(Math.max(0, 1 - s ** 8)) - 0.03, o); }
      else crown(a, (i - N2) / (NV - N2), o);
    }, true);
    { const p = hatG.attributes.position, n = p.count, col = new Float32Array(n * 3), c = new THREE.Color(), felt = C('#8d5a30'), deep = C('#4a2a14'), dust = C('#dcb98a'), rub = C('#c79660'), sweat = C('#3a2110');
      for (let k = 0; k < n; k++) {
        const i = Math.floor(k / (NU + 1)), x = p.getX(k), y = p.getY(k), z = p.getZ(k), m = noise3(x * 0.3, y * 0.3, z * 0.3) * 0.6 + noise3(x * 0.8, y * 0.8, z * 0.8) * 0.35;
        if (i <= N2) { const s = i <= N1 ? i / N1 : 1 - (i - N1) / (N2 - N1); c.copy(deep).lerp(felt, clamp01((i <= N1 ? 0.15 : 0.35) + s * 0.75 + m * 0.3)).lerp(rub, s ** 6 * 0.7).lerp(dust, clamp01(m - 0.12) * (i > N1 ? 0.9 : 0.4)); }
        else { const kk = (i - N2) / (NV - N2), tide = y - 3.6 - 0.9 * noise3(x * 0.35, 3, z * 0.35), dent = Math.exp(-((x / 2.2) ** 2)) * smooth01((y - 7) / 3); c.copy(deep).lerp(felt, clamp01(0.35 + kk * 1.1 + m * 0.35 - dent * 0.45)).lerp(sweat, 0.5 * Math.exp(-((tide / 0.5) ** 2)) + (tide < 0 ? 0.28 : 0)).lerp(dust, clamp01((kk - 0.5) * 0.9 + m * 0.6 - dent * 0.5) * 0.55); }
        c.toArray(col, k * 3);
      }
      hatG.setAttribute('color', new THREE.BufferAttribute(col, 3)); }
    hat.add(new THREE.Mesh(hatG, mat.felt('#ffffff', { vertexColors: true, bumpScale: 0.8 })));

    // --- band, concho, stitches, cactus, straw: one draw call with joints
    const NAMES = ['hat', 'pot', 'body', 'armL', 'armR', 'eyeL', 'eyeR', 'topL', 'topR', 'lowL', 'lowR', 'browL', 'browR', 'mouth', 'stache', 'straw', 'bloom'] as const, J = Object.fromEntries(NAMES.map((n) => [n, new THREE.Group()])) as Record<(typeof NAMES)[number], THREE.Group>, id = (n: (typeof NAMES)[number]) => NAMES.indexOf(n);
    const root = new THREE.Group(), bag = new Bag(); root.add(J.hat, J.straw); J.hat.add(J.pot); J.pot.add(J.body); J.body.add(J.armL, J.armR, J.eyeL, J.eyeR, J.topL, J.topR, J.lowL, J.lowR, J.browL, J.browR, J.mouth, J.stache, J.bloom);
    const wall = (a: number, y: number, off: number, o: THREE.Vector3) => { const k = (y / (H * 0.86)) * 0.68; crown(a, k, o); const x = Math.sin(a), z = Math.cos(a); o.x += x * off; o.z += z * off; return o; };
    const hide: Ink = (c, u, v, p) => { const e = Math.abs(v - 0.5) * 2; c.copy(C('#5a2412')).lerp(C('#2b1009'), clamp01(e * 1.4 - 0.5)).lerp(C('#a2562c'), clamp01(noise3(p.x * 1.5, p.y * 1.5, p.z * 1.5) * 0.5)); const w = Math.abs(((u * 26) % 1) - 0.5) * 2; if (e < 0.55 && Math.abs(e - 0.5 * w) < 0.13) c.lerp(C('#c98648'), 0.75); };
    bag.add(grid(168, 6, (u, v, o) => { const a = (u * 2 - 1) * Math.PI; wall(a, 0.25 + v * 2.5, 0.12 + 0.2 * Math.sqrt(Math.max(0, 1 - (v * 2 - 1) ** 6)), o); }, true), hide, 0, 0.45);
    for (let i = 0; i < 74; i++) for (const y of [0.62, 2.38]) { const a = -Math.PI + (i / 74) * TAU; if (Math.cos(a) < -0.55) continue; wall(a, y, 0.38, q); wall(a + 0.02, y, 0.38, q2); T.copy(q2).sub(q).normalize(); bag.add(basis(new THREE.BoxGeometry(0.11, 0.52, 0.1), q, T, V(Math.sin(a), 0, Math.cos(a))), '#f0d6a2', 0, 0.8); }
    // rolled binding on the rim
    bag.add(grid(150, 6, (u, v, o) => { const a = (u * 2 - 1) * Math.PI, b = v * TAU; brim(a, 1, 0, q); brim(a + 0.01, 1, 0, q2); T.copy(q2).sub(q).normalize(); brim(a, 0.95, 0, q2); B.copy(q).sub(q2).normalize(); NN.crossVectors(T, B); o.copy(q).addScaledVector(B, Math.cos(b) * 0.3).addScaledVector(NN, Math.sin(b) * 0.33); }, true), (c, _u, _v, p) => { c.copy(C('#4c2713')).lerp(C('#a9713f'), clamp01(0.3 + noise3(p.x * 0.9, p.y, p.z * 0.9))); }, 0, 0.6);
    const concho = (a: number, R: number) => {
      wall(a, 1.95, 0.42, q); const m = new THREE.Matrix4().makeRotationY(a).setPosition(q);
      bag.add(grid(48, 5, (u, v, o) => { const w = u * TAU, r = v * R * (1 + 0.07 * v * Math.cos(w * 12)); o.set(Math.sin(w) * r, Math.cos(w) * r, 0.42 * (1 - v * v) + 0.1 * Math.max(0, Math.cos(w * 12)) * v); }, true).applyMatrix4(m), (c, u, v) => { c.copy(C('#dfe4e8')).lerp(C('#4b4d55'), clamp01(0.75 - Math.abs(Math.cos(u * TAU * 6)) * 1.2) * smooth01((v - 0.4) * 4) * 0.9); }, 0, 0.24, 1);
      bag.add(put(ball(1, 2), 0, 0, 0.4, 0, 0, 0, [R * 0.5, R * 0.6, R * 0.32]).applyMatrix4(m), (c, _u, _v, p) => { const n = Math.abs(noise3(p.x * 2.6, p.y * 2.6, p.z * 2.6)); c.copy(C('#12b5b0')).lerp(C('#7fe6d4'), clamp01(noise3(p.x, p.y, 4) + 0.2)).lerp(C('#3b2413'), n < 0.09 ? 0.85 : 0); }, 0, 0.12);
      for (let i = 0; i < 18; i++) { const w = (i / 18) * TAU; bag.add(put(new THREE.SphereGeometry(R * 0.085, 5, 4), Math.sin(w) * R * 0.56, Math.cos(w) * R * 0.66, 0.42).applyMatrix4(m), '#f4f6f8', 0, 0.2, 1); }
    };
    concho(-0.3, 1.8); concho(-1.12, 1.15); concho(0.42, 1.15);

    // the cactus, in its pot on the left front of the brim
    brim(0.86, 0.52, 0, q); J.pot.position.copy(q).add(V(-0.35, 1.05, -0.2)); const potY = J.pot.position.y; J.body.position.set(0, 1.9, 0);
    bag.add(grid(28, 9, (u, v, o) => { const P = [[1.2, 0], [1.42, 0], [1.72, 1.5], [1.78, 1.62], [2.08, 1.68], [2.12, 2.3], [1.86, 2.36], [1.7, 2.05], [0.8, 2.0], [0, 2.05]][Math.round(v * 9)], a = u * TAU; o.set(Math.sin(a) * P[0], P[1], Math.cos(a) * P[0]); }, true), (c, u, v, p) => { if (v > 0.84) c.copy(C('#3c2514')); else { c.copy(C('#c8643a')).lerp(C('#8d3d20'), clamp01(0.4 - p.y * 0.25 + noise3(p.x * 2, p.y * 2, p.z * 2) * 0.4)); if (p.y > 0.55 && p.y < 1.4 && v < 0.4) c.lerp(C('#f0c890'), Math.abs(((u * 9) % 1) - 0.5) * 2 > (p.y - 0.4) ? 0.7 : 0); } }, id('pot'), 0.75);
    const RIB = 11, green: Ink = (c, u, _v, p) => { const g = 0.5 + 0.5 * Math.cos(u * TAU * RIB); c.copy(C('#1f5a2c')).lerp(C('#5fae4a'), g * 0.85).lerp(C('#b8d873'), clamp01(p.y * 0.05 + noise3(p.x, p.y, p.z) * 0.2) * g); };
    const pillar = (r: number, h: number, ribs: number) => grid(ribs * 6, 14, (u, v, o) => { const a = u * TAU, t = Math.min(1, v / 0.62), cap = clamp01((v - 0.62) / 0.38) * Math.PI * 0.5, rr = r * (0.84 + 0.16 * Math.sin(t * 2.4)) * Math.cos(cap) ** 0.8 * (1 + 0.085 * Math.cos(a * ribs) * (1 - 0.5 * Math.sin(cap))); o.set(Math.sin(a) * rr, (h - r) * t + r * Math.sin(cap), Math.cos(a) * rr); }, true);
    bag.add(pillar(1.95, 6.9, RIB), green, id('body'), 0.55);
    for (const [n, s, y, len] of [['armL', 1, 3.3, 2.7], ['armR', -1, 2.5, 2.1]] as const) {
      J[n].position.set(s * 1.7, y, 0);
      bag.add(taperTube([V(-s * 0.4, 0, 0), V(s * 0.9, -0.05, 0), V(s * 1.75, 0.35, 0), V(s * 1.95, 1.2, 0), V(s * 1.9, len, 0), V(s * 1.9, len + 0.5, 0)], (k) => (0.72 + 0.05 * Math.sin(k * 6)) * (k > 0.82 ? Math.sqrt(Math.max(0, 1 - ((k - 0.82) / 0.18) ** 2)) : 1), 20, 14), (c, u, _v, p) => { c.copy(C('#256332')).lerp(C('#6bb851'), 0.5 + 0.5 * Math.cos(u * TAU * 7)).lerp(C('#b8d873'), clamp01(p.y * 0.12)); }, id(n), 0.55);
      for (let i = 0; i < 12; i++) { const a = i * 2.4, yy = 1.0 + (i / 12) * len * 0.8; bag.add(basis(new THREE.ConeGeometry(0.045, 0.55, 3), V(s * 1.92 + Math.sin(a) * 0.82, yy, Math.cos(a) * 0.82), V(Math.sin(a), 0.25, Math.cos(a)), V(0, 1, 0)), '#fff3cf', id(n), 0.6); }
    }
    for (let i = 0; i < 96; i++) { const rib = i % RIB, a = (rib / RIB) * TAU, y = 0.7 + Math.floor(i / RIB) * 0.68 + (rib % 2) * 0.34, near = Math.cos(a) > 0.55 && y > 2.2; if (near || y > 6) continue; const rr = 2.06 * (y > 5 ? Math.sqrt(Math.max(0.05, 1 - ((y - 5) / 1.95) ** 2)) : 1); for (const d of [-0.5, 0.5]) bag.add(basis(new THREE.ConeGeometry(0.045, 0.62, 3), V(Math.sin(a) * rr, y, Math.cos(a) * rr), V(Math.sin(a + d), 0.3, Math.cos(a + d)), V(0, 1, 0)), '#fff3cf', id('body'), 0.6); }
    J.bloom.position.set(0.3, 6.95, 0.55);
    for (let r = 0; r < 2; r++) for (let i = 0; i < 8; i++) bag.add(put(leaf(1.35 - r * 0.35, 0.72, -0.35, 0.2, 4, 0.9), 0, 0, 0, Math.PI / 2 - 0.55 - r * 0.45, 0, 0).applyMatrix4(new THREE.Matrix4().makeRotationY((i / 8) * TAU + r * 0.4)), (c, _u, v) => { c.copy(C('#d92a68')).lerp(C(r ? '#ffb4d0' : '#ff74a4'), v); }, id('bloom'), 0.5);
    bag.add(put(ball(0.34, 2), 0, 0.32, 0), '#ffd23a', id('bloom'), 0.7);
    // its face: eyes with four lids, brows of bristles, a mouth and a small moustache of its own
    const RING: [number, string][] = [[0, '#120a08'], [0.34, '#120a08'], [0.5, '#120a08'], [0.501, '#6a3210'], [0.68, '#b8662a'], [0.72, '#3a1a08'], [0.721, '#fffaf0'], [1.2, '#ffffff'], [1.9, '#e8dcc8'], [3.1, '#c8b898']];
    for (const [n, s] of [['L', 1], ['R', -1]] as const) {
      J[`eye${n}`].position.set(s * 0.86, 4.35, 1.62); for (const l of ['top', 'low'] as const) J[`${l}${n}`].position.copy(J[`eye${n}`].position);
      bag.add(grid(18, RING.length - 1, (u, v, o) => { const t = RING[Math.round(v * (RING.length - 1))][0], a = u * TAU; o.set(Math.sin(t) * Math.sin(a), Math.sin(t) * Math.cos(a), Math.cos(t)).multiplyScalar(0.86); }, true), (c, _u, v) => { c.set(RING[Math.round(v * (RING.length - 1))][1]); }, id(`eye${n}`), 0.08);
      const lid = (up: number) => grid(14, 6, (u, v, o) => { const a = u * Math.PI, b = v * Math.PI * 0.55; o.set(Math.cos(a) * 0.95 * up, up * Math.sin(a) * Math.cos(b) * 0.95, Math.sin(a) * Math.sin(b) * 0.95); });
      bag.add(lid(1), (c, _u, v) => { c.copy(C('#4c9a40')).lerp(C('#173f20'), v > 0.9 ? 1 : 0.15); }, id(`top${n}`), 0.55).add(lid(-1), (c, _u, v) => { c.copy(C('#6fb953')).lerp(C('#173f20'), v > 0.9 ? 0.8 : 0.1); }, id(`low${n}`), 0.55);
      bag.add(put(ball(0.17, 1), s * 0.86 + 0.26, 4.68, 2.36), '#ffffff', id('body'), 0.1);
      J[`brow${n}`].position.set(s * 0.9, 5.5, 2.05);
      for (let i = 0; i < 9; i++) { const k = i / 8; bag.add(put(new THREE.ConeGeometry(0.11, 0.62, 4), (k - 0.5) * 1.5, 0.1 * Math.sin(k * 3), 0.05 * (i % 2), 0.3, 0, -(k - 0.5) * 1.1 - s * 0.2), i % 2 ? '#5b2d12' : '#3b1a0a', id(`brow${n}`), 0.7); }
    }
    J.mouth.position.set(0, 2.4, 1.9); bag.add(put(ball(1, 2), 0, 0, 0, 0, 0, 0, [0.62, 0.5, 0.2]), '#3a0f12', id('mouth'), 0.7).add(put(ball(1, 2), 0, -0.2, 0.08, 0, 0, 0, [0.36, 0.22, 0.16]), '#e0566a', id('mouth'), 0.5);
    J.stache.position.set(0, 3.12, 2.0); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) bag.add(taperTube([V(s * 0.05, 0.02 - i * 0.03, 0.1), V(s * 0.6, 0.02 - i * 0.1, 0.12), V(s * 1.15, -0.2 - i * 0.05, -0.05), V(s * 1.5, 0.12 + i * 0.05, -0.2), V(s * 1.42, 0.45, -0.2)], (k) => 0.17 * (1 - k) ** 0.6 + 0.02, 10, 5), i % 2 ? '#8a451c' : '#5b2a10', id('stache'), 0.45);
    // a stalk of wheat, chewed at the corner of the mouth
    bag.add(taperTube([V(0.6, 0.15, -0.6), V(-1.2, -0.25, 1.0), V(-3.6, -0.65, 2.2), V(-6.2, -0.4, 2.8)], (k) => 0.17 - 0.06 * k, 16, 6), (c, u, v) => { c.copy(C('#e8c469')).lerp(C('#a97a2c'), 0.5 + 0.5 * Math.sin(u * TAU) * 0.6).lerp(C('#7d5a20'), Math.abs(v - 0.55) < 0.03 ? 0.8 : 0); }, id('straw'), 0.6);
    for (let i = 0; i < 13; i++) { const s = i % 2 ? 1 : -1, k = i / 12, p = V(-5.7 - k * 2.9, -0.42 + 0.25 * k + s * 0.2, 2.7 + k * 0.1); const d = V(-1, 0.12 + s * 0.5 * (1 - k * 0.6), 0.25 * ((i % 3) - 1)); bag.add(basis(put(ball(1, 1), 0, 0.45, 0, 0, 0, 0, [0.22, 0.5, 0.2]), p, d, V(0, 0, 1)), i % 3 ? '#e3b04c' : '#c98f35', id('straw'), 0.6); bag.add(basis(put(new THREE.ConeGeometry(0.035, 1.7, 3), 0, 1.5, 0), p, d, V(0, 0, 1)), '#f0d48a', id('straw'), 0.7); }
    const bits = bag.mesh([...NAMES.map((n) => J[n])], { envMapIntensity: 1.05 }, 0.18); head.add(bits);

    // --- the moustache: a few dozen locks of hair, bent in the vertex shader by what the mouth does
    const tacheU = { uWide: { value: 1 }, uLift: { value: 0 }, uCurl: { value: 0 } };
    const mid = new THREE.CatmullRomCurve3([V(-0.3, 0.3, 0.0), V(1.4, 0.62, 0.42), V(3.1, 0.2, 0.12), V(4.8, -0.75, -0.7), V(6.4, -0.95, -1.35), V(7.7, 0.0, -1.7), V(7.9, 1.45, -1.75), V(7.0, 2.05, -1.65), V(6.45, 1.35, -1.55)]);
    const girth = (k: number) => lerp(1.12 * Math.pow(Math.sin(Math.min(1, 0.16 + k * 1.25) * Math.PI), 0.8), 0.15, smooth01(k * 1.3)) * (1 - 0.8 * smooth01((k - 0.8) / 0.2)) + 0.02;
    { const list: { g: THREE.BufferGeometry; s: number; core: number; tone: number; k0: number; k1: number }[] = [], F = mid.computeFrenetFrames(60, false); void F;
      const lock = (s: number, a: number, rho: number, r: number, k0: number, k1: number, sides: number, segs: number, core: number, tone: number) => {
        const pts: THREE.Vector3[] = []; for (let i = 0; i <= 13; i++) { const k = lerp(k0, k1, i / 13), p = mid.getPointAt(k), t = mid.getTangentAt(k), n = V(-t.y, t.x, 0).normalize(), z = t.clone().cross(n), g = girth(k) * rho, w = a + k * 2.2; p.addScaledVector(n, Math.cos(w) * g).addScaledVector(z, Math.sin(w) * g * 0.8); p.x *= s; pts.push(p); }
        list.push({ g: taperTube(pts, (k) => r * Math.pow(Math.max(0, Math.sin((0.03 + 0.97 * k) * Math.PI)), 0.42) * lerp(1, girth(lerp(k0, k1, k)) + 0.12, 0.78) + 0.012, segs, sides, 0.8), s, core, tone, k0, k1 });
      };
      for (const s of [-1, 1]) {
        lock(s, 0, 0, 0.8, 0, 1, 8, 30, 1, 0.2);
        for (let i = 0; i < 30; i++) lock(s, (i / 30) * TAU * 3.0, 0.62 + rnd() * 0.34, 0.2 + rnd() * 0.12, rnd() * 0.12, i % 3 === 0 ? 0.55 + rnd() * 0.35 : 0.9 + rnd() * 0.1, 4, 18, 0, rnd());
      }
      const total = list.reduce((n, l) => n + l.g.attributes.position.count, 0), pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), col = new Float32Array(total * 3), su = new Float32Array(total * 2), uvs = new Float32Array(total * 2), idx: number[] = [], c = new THREE.Color(), dark = C('#2a1006'), rust = C('#7c3714'), tip = C('#d68a44'); let o = 0;
      for (const l of list) { const P = l.g.attributes.position, N = l.g.attributes.normal, U = l.g.attributes.uv; for (let i = 0; i < l.g.index!.count; i++) idx.push(o + l.g.index!.getX(i));
        for (let i = 0; i < P.count; i++, o++) { const k = lerp(l.k0, l.k1, U.getY(i)); pos.set([P.getX(i), P.getY(i), P.getZ(i)], o * 3); nor.set([N.getX(i), N.getY(i), N.getZ(i)], o * 3); su[o * 2] = l.s; su[o * 2 + 1] = k; uvs[o * 2] = U.getY(i) * 0.7 + l.tone; uvs[o * 2 + 1] = U.getX(i) * 0.5 + l.tone * 3; c.copy(dark); if (!l.core) c.lerp(rust, 0.3 + l.tone * 0.7).lerp(tip, clamp01(k * 0.4 - 0.1 + (l.tone > 0.72 ? 0.34 : 0))); c.toArray(col, o * 3); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2)); g.setAttribute('su', new THREE.BufferAttribute(su, 2)); g.setIndex(idx);
      const m = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.08, envMapIntensity: 1.2, bumpMap: bump.brushed(), bumpScale: 3 }), 'tache', (sh) => { Object.assign(sh.uniforms, tacheU);
        sh.vertexShader = `attribute vec2 su; uniform float uWide,uLift,uCurl; vec2 rot2(vec2 p,float a){ float s=sin(a),c=cos(a); return vec2(c*p.x-s*p.y,s*p.x+c*p.y); }\n` + sh.vertexShader
          .replace('#include <beginnormal_vertex>', 'float cu=su.x*uCurl*smoothstep(0.45,1.0,su.y), li=su.x*uLift*smoothstep(0.02,0.6,su.y); vec3 objectNormal=normal; objectNormal.xy=rot2(normal.xy,cu+li);')
          .replace('#include <begin_vertex>', 'vec3 transformed=position; vec2 pv=vec2(su.x*5.6,-0.85); transformed.xy=pv+rot2(transformed.xy-pv,cu); transformed.xy=rot2(transformed.xy-vec2(su.x*0.4,0.4),li)+vec2(su.x*0.4,0.4); transformed.x*=mix(1.0,uWide,1.0-smoothstep(0.3,0.9,su.y)*0.6);'); });
      const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.name = 'tache'; head.add(mesh); }
    const tache = head.children[head.children.length - 1];

    // --- neckerchief
    const print = canvasTexture(512, 512, (c, w, h) => {
      c.fillStyle = '#a3201c'; c.fillRect(0, 0, w, h); c.fillStyle = c.strokeStyle = '#ffe6c0'; c.lineCap = 'round';
      for (let y = 0; y < 9; y++) for (let x = 0; x < 9; x++) { const X = (x + (y % 2) / 2) * 57 + 20, Y = y * 57 + 28; c.save(); c.translate(X, Y);
        if ((x + y) % 3 === 0) { c.lineWidth = 6; c.beginPath(); c.moveTo(0, 13); c.lineTo(0, -12); c.moveTo(0, 3); c.lineTo(9, 3); c.lineTo(9, -6); c.moveTo(0, 7); c.lineTo(-9, 7); c.lineTo(-9, -1); c.stroke(); }
        else if ((x + y) % 3 === 1) { c.beginPath(); for (let i = 0; i < 16; i++) { const r = i % 2 ? 4 : 12, a = (i / 16) * TAU; c.lineTo(Math.sin(a) * r, Math.cos(a) * r); } c.fill(); }
        else for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; c.beginPath(); c.arc(Math.sin(a) * 8, Math.cos(a) * 8, 3, 0, TAU); c.fill(); }
        c.restore(); c.beginPath(); c.arc(X + 28, Y + 1, 2.4, 0, TAU); c.fill(); }
      for (let i = 0; i < 1400; i++) { c.fillStyle = `rgba(${rnd() > 0.5 ? '255,200,140' : '30,0,0'},0.07)`; c.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 9, 1); }
    }, { repeat: [1, 1] });
    const scarfG = grid(96, 22, (u, v, o) => {
      const a = (u * 2 - 1) * Math.PI, s = Math.abs(a), x = Math.sin(a), z = Math.cos(a), tri = clamp01(1 - s / 1.32), L = 3.6 + 12.5 * tri ** 1.05, roll = Math.min(1, v / 0.3), fall = clamp01((v - 0.3) / 0.7);
      const top = lerp(-10.2, -13.4, 0.5 + 0.5 * z), out = 1.9 * Math.sin(roll * 2.0) + fall * (0.9 + 2.0 * tri), fold = (0.22 + 0.55 * fall) * Math.sin(a * 13 + 2.5 * Math.sin(a * 4) + v * 2) * (0.35 + 0.65 * Math.sin(Math.min(1, v * 1.4) * 1.57)) + 0.35 * noise3(a * 4, v * 4, 2) + 0.42 * Math.sin(v * 15 - Math.cos(a) * 3.2) * (1 - v) * (0.4 + 0.6 * clamp01(z));
      const r = out + fold, narrow = 1 - 0.22 * fall * tri; o.set(x * (8.0 + r) * narrow, top + 1.3 * Math.sin(roll * Math.PI * 0.8) * (1 - fall) - fall * L * 0.93, z * ((z > 0 ? 7.2 : 8.2) + r) - 4 + fall * tri * 1.2);
    }, true);
    { const p = scarfG.attributes.position, uv = scarfG.attributes.uv, col = new Float32Array(p.count * 3), c = new THREE.Color(); for (let i = 0; i < p.count; i++) { const v = uv.getY(i), a = (uv.getX(i) * 2 - 1) * Math.PI; c.setScalar(lerp(0.5, 1, clamp01(v * 5)) * (0.76 + 0.24 * Math.sin(a * 13 + 2.5 * Math.sin(a * 4) + v * 2 + 0.7)) * (1 - 0.3 * (1 - v) * Math.max(0, Math.cos(v * 15 - Math.cos(a) * 3.2))) * (v > 0.93 ? 0.62 : 1)); c.toArray(col, i * 3); uv.setXY(i, a * 0.58, v * (0.35 + 0.55 * clamp01(1 - Math.abs(a) / 1.32))); } scarfG.setAttribute('color', new THREE.BufferAttribute(col, 3)); }
    const scarf = new THREE.Group(); scarf.add(new THREE.Mesh(scarfG, mat.cloth('#ffffff', { map: print, vertexColors: true, bumpScale: 0.4 }))); torso.add(scarf);

    // --- tumbleweed: a ball of twigs
    const weedB = new Bag(); for (let i = 0; i < 38; i++) { const ax = V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize(), up = Math.abs(ax.y) > 0.8 ? V(1, 0, 0) : V(0, 1, 0), e1 = ax.clone().cross(up).normalize(), e2 = ax.clone().cross(e1), r = 3.4 + rnd() * 2.6, a0 = rnd() * TAU, off = (rnd() - 0.5) * 3.4, span = 2 + rnd() * 3.4;
      weedB.add(taperTube(Array.from({ length: 9 }, (_, j) => { const a = a0 + (j / 8) * span, rr = r * (1 + 0.16 * Math.sin(j * 2.1 + i)) * (j === 8 ? 1.12 : 1); return e1.clone().multiplyScalar(Math.cos(a) * rr).addScaledVector(e2, Math.sin(a) * rr).addScaledVector(ax, off + Math.sin(j * 1.3 + i) * 0.6); }), (k) => 0.13 * (1.15 - k), 16, 3), (c, _u, v) => { c.set(i % 3 ? '#b07a3c' : '#7a4e24').lerp(C('#e3bd7c'), v * 0.6); }, 0, 0.9); }
    const weed = new THREE.Group(), weedM = new THREE.Mesh(weedB.mesh([new THREE.Group()]).geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 })); weed.add(weedM); weed.visible = false; air.add(weed);

    // --- dust
    const puff = canvasTexture(128, 128, (c) => { for (let i = 0; i < 26; i++) { const a = rnd() * TAU, r = rnd() * 34, x = 64 + Math.cos(a) * r, y = 64 + Math.sin(a) * r, s = 12 + rnd() * 18, g = c.createRadialGradient(x, y, 0, x, y, s); g.addColorStop(0, 'rgba(255,255,255,0.22)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); } });
    const dust = new Particles({ max: 70, map: puff, fadeIn: 0.12, fadeOut: 0.6, renderOrder: 45 }), motes = new Particles({ max: 90, blending: 'add', fadeIn: 0.25, fadeOut: 0.4 }), land = new Particles({ max: 44, map: puff, fadeIn: 0.05, fadeOut: 0.75, renderOrder: 55 }); air.add(dust.mesh, motes.mesh); head.add(land.mesh);

    // --- skin: the shadow of the brim, and trail dust on the cheeks
    const paint = new FacePaint(); const m = paint.make;
    { const p = new Path2D(), [, ey] = paint.at(168), [, by] = paint.at(105); p.ellipse(512, by - 70, 330, ey - by + 150, 0, 0, TAU); paint.soft(paint.fx, p, 'rgb(0,118,0)', 70);
      const lip = paint.path([61, 40, 37, 0, 267, 270, 291, 409, 269, 11, 39, 185], { grow: 1.25, dy: -8 }); paint.soft(paint.fx, lip, 'rgb(0,120,0)', 22);
      m.save(); for (const [i, s] of [[280, 1], [50, -1], [5, 0]] as const) { const [x, y] = paint.at(i); for (let k = 0; k < 9; k++) { const q3 = new Path2D(), dx = (rnd() - 0.5) * 110, dy = (rnd() - 0.5) * 60; q3.ellipse(x + dx * (s ? 1 : 0.4), y + dy + 10, 16 + rnd() * 34, 5 + rnd() * 10, s * 0.5 + rnd() * 0.4, 0, TAU); paint.soft(m, q3, `rgba(${170 + rnd() * 40},${105 + rnd() * 30},58,0.2)`, 9); } } m.restore(); }

    // the rest of the shadow lies on a thin shell around the whole head, so temples and hair get it too
    const under = brimShade(); head.add(under.mesh);

    // glint in the eyes when it gets serious
    const starT = canvasTexture(128, 128, (c) => { c.translate(64, 64); const g = c.createRadialGradient(0, 0, 0, 0, 0, 60); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.12, 'rgba(255,240,210,0.7)'); g.addColorStop(0.4, 'rgba(255,200,120,0.12)'); g.addColorStop(1, 'rgba(255,180,90,0)'); c.fillStyle = g; c.fillRect(-64, -64, 128, 128); c.fillStyle = '#fff'; for (let i = 0; i < 4; i++) { c.rotate(Math.PI / 2); c.beginPath(); c.moveTo(0, -3.4); c.quadraticCurveTo(16, -0.6, 62, 0); c.quadraticCurveTo(16, 0.6, 0, 3.4); c.fill(); } });
    const glint = [473, 468].map((i) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: starT, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, toneMapped: false })); s.renderOrder = 60; s.userData.i = i; head.add(s); return s; });

    const uMood = { value: 0 }, film = new Overlay(`
      float n=noise(vec2(uv.x*7.0+uTime*0.3,uv.y*30.0-uTime*2.4)), low=smoothstep(0.42,0.0,uv.y), rim=smoothstep(0.12,0.45,length(p*vec2(1.1,0.85)));
      // hot air rising, a low sun from the side
      vec3 light=vec3(1.0,0.66,0.30)*(low*0.20+0.10*uMood)*pow(n,2.0)*rim;
      vec2 S=vec2(uAspect*0.5-0.03,0.40), d=vec2((uv.x-0.5)*uAspect,uv.y-0.5)-S; float r=length(d), an=atan(d.y,d.x);
      light+=vec3(1.0,0.72,0.36)*(0.20*exp(-r*3.0)+0.05*exp(-r*1.3)*(0.6+0.4*sin(an*17.0+sin(uTime*0.2)*3.0)*sin(an*9.0-uTime*0.13)))*(1.0+0.15*uBeat);
      // film: grain, a hair now and then, a flicker
      vec2 gc=gl_FragCoord.xy+fract(uTime*7.3)*431.0; float g=hash21(vec2(hash21(gc*0.0137),hash21(gc.yx*0.0171)))-0.5; float tick=floor(uTime*11.0); float sx=hash21(vec2(tick,3.0)); float line=smoothstep(0.0016,0.0,abs(uv.x-sx))*step(0.72,hash21(vec2(tick,9.0)))*0.22;
      // letterbox when the stare begins
      float h=0.135*uMood, bar=max(smoothstep(h,h-0.003,uv.y),smoothstep(1.0-h,1.0-h+0.003,uv.y))*step(0.002,uMood);
      float shade=0.30*uMood*smoothstep(0.10,0.40,abs(p.y-0.01));
      float cover=max(bar,shade)+max(0.0,-g)*0.10; light+=max(0.0,g)*0.085+line; light*=1.0-bar;
      a=clamp(cover+0.03,0.0,1.0)*uAmount; col=(vec3(0.07,0.03,0.015)*shade*(1.0-bar)*0.6+light)*uAmount/max(a,0.0001);`, { uniforms: { uMood }, head: 'uniform float uMood;' });

    // --- life
    const v = V(), v2 = V(), warp = { at: 168, radius: 10, strength: 0 }, wob = new Wobble(1.9, 0.28, 0.9), pot = new Wobble(2.6, 0.2, 1), land2 = new Spring(0, 4, 0.3), curl = new Spring(0, 3.4, 0.32), lift = new Spring(0, 4, 0.4), squash = new Spring(0, 4.5, 0.25), arms = new Spring(0, 3, 0.35), ears = new Spring(0, 3, 0.4);
    let hy = 0, hv = 0, spin = 0, flying = false, mood = 0, moodOn = 0, roll = -1, rest = 4, dir = 1;
    return {
      head, torso, air, paint, overlays: [film], warps: [warp],
      grade: { exposure: 1.02, contrast: 1.16, saturation: 0.68, shadows: '#08484f', highlights: '#ffbe70', toning: 0.5, vignette: 0.6, vignetteColor: '#2a1006' },
      update(f, dt, t, reveal, beat) {
        const x = f.expr; wob.step(f, dt); pot.step(f, dt);
        // the stare
        const want = clamp01(Math.max(x.browDown * 1.15, x.squint * 0.95 * (1 - x.wink) * (1 - Math.min(x.blinkL, x.blinkR)), x.frown * 0.7) - 0.3) * 1.5 * (1 - x.kiss) * (1 - x.mouthOpen) * (1 - clamp01(x.smile * 1.6)); mood = damp(mood, want > 0.35 ? 1 : 0, want > 0.35 ? 9 : 5, dt); moodOn = mood > 0.3 ? moodOn + dt : 0; uMood.value = mood * reveal; warp.strength = 0.17 * mood;
        // the hat jumps when the jaw drops, and lands with a puff
        if (f.on.mouthOpen && reveal > 0.7 && !flying) { hv = 78; flying = true; spin = 0; arms.kick(16); }
        if (flying) { hv -= 265 * dt; hy += hv * dt; spin += dt; if (hy <= 0 && hv < 0) { hy = 0; flying = false; land2.kick(-26); squash.kick(-13); for (let i = 0; i < 26 * detail; i++) { const a = (i / 26) * TAU / detail + Math.random() * 0.3; land.emit({ x: Math.sin(a) * 15, y: 5.4 + 3 * Math.abs(Math.sin(a)), z: Math.cos(a) * 15 - 2, vx: Math.sin(a) * (24 + Math.random() * 20), vy: 2 + Math.random() * 9, vz: Math.cos(a) * 5, drag: 3, life: 0.7 + Math.random() * 0.7, s0: 3.5, s1: 11, r: 0.84, g: 0.62, b: 0.38, a: Math.cos(a) > 0.75 ? 0.35 : 0.95, rot: Math.random() * 6, vr: Math.random() - 0.5 }); } hv = 0; } }
        const ph = pop(reveal, 0.05, 0.5, 1.1), h = land2.step(0, dt), sq = squash.step(0, dt), up = hy + (1 - Math.min(1, ph)) * 16 + Math.max(-0.5, h * 0.25);
        hat.visible = bits.visible = reveal > 0.02; hat.position.set(0, HB.y + up, HB.z - hy * 0.12); hat.rotation.set(-0.075 - 0.5 * Math.max(0, Math.min(0.35, f.pitch - 0.16)) + wob.rx * 0.09 - Math.sin(clamp01(spin / 0.6) * Math.PI) * (flying ? 0.27 : 0) + x.browDown * 0.07 - x.browUp * 0.07, 0, 0.05 + wob.rz * 0.1 + (flying ? 0.16 * Math.sin(spin * 9) : 0)); hat.scale.set(lerp(0.6, 1, clamp01(ph)) * (1 - sq * 0.02), lerp(0.6, 1, clamp01(ph)) * (1 + sq * 0.03), lerp(0.6, 1, clamp01(ph)) * (1 - sq * 0.02));
        paint.amount = 1 - 0.95 * clamp01(hy / 2.5); under.amount.value = 0.72 * clamp01(reveal * 2 - 0.4) * clamp01(1 - up / 9);
        J.hat.position.copy(hat.position); J.hat.quaternion.copy(hat.quaternion); J.hat.scale.copy(hat.scale);
        // the cactus: same eyes, same brows, same mouth
        const pc = pop(reveal, 0.5, 0.42), bob = beat.pulse, sb = Math.floor(beat.pos) % 2 ? 1 : -1, narrow = clamp01(Math.max(x.squint, x.browDown * 0.9) * 1.05);
        J.pot.scale.setScalar(pc * 1.04); J.pot.rotation.set(pot.rx * 0.3 + 0.12, 0.12, pot.rz * 0.3 + 0.12); J.pot.position.y = potY + (flying ? Math.max(0, -hv * 0.02) : 0);
        J.body.scale.set(1 - sq * 0.03 + bob * 0.02, 1 + sq * 0.045 - bob * 0.035 + (flying ? 0.1 : 0), 1 - sq * 0.03); J.body.rotation.set(0, 0, pot.rz * 0.35 + sb * 0.045 * bob - f.roll * 0.5 - 0.12);
        const ar = arms.step(clamp01(x.eyesWide * 0.8 + x.mouthOpen) * 0.9, dt); J.armL.rotation.z = 0.12 * ar + 0.05 * sb * bob + (flying ? 0.35 * Math.sin(t * 34) : 0); J.armR.rotation.z = -0.12 * ar + 0.05 * sb * bob - (flying ? 0.35 * Math.sin(t * 34) : 0); J.armL.position.y = 3.3 + ar * 0.5; J.armR.position.y = 2.5 + ar * 0.7;
        for (const [n, s, shut] of [['L', 1, x.blinkL], ['R', -1, x.blinkR]] as const) {
          const close = Math.max(shut, narrow * 0.72), wide = x.eyesWide * 0.5 + x.browUp * 0.3; J[`top${n}`].rotation.x = lerp(-0.95 - wide * 0.5, 0.42, close); J[`low${n}`].rotation.x = lerp(0.98 + wide * 0.4, -0.02, close);
          J[`eye${n}`].rotation.set(0.02, s * 0.1 - 0.12 + Math.sin(t * 0.7) * 0.12, 0); J[`brow${n}`].position.y = 5.5 + x.browUp * 0.55 - narrow * 0.52; J[`brow${n}`].rotation.z = s * (0.42 * narrow - 0.15 * x.browUp);
        }
        J.mouth.scale.set(1 + x.smile * 0.3 - x.kiss * 0.5, 0.2 + x.mouthOpen * 1.25, 1); J.mouth.position.y = 2.4 - x.mouthOpen * 0.3; J.stache.rotation.z = Math.sin(t * 22) * 0.12 * x.kiss; J.stache.scale.set(1 + 0.12 * x.smile, 1, 1); J.bloom.rotation.set(0.75 + pot.rx * 0.5, t * 0.15, pot.rz * 0.6); J.bloom.scale.setScalar(1 + 0.12 * bob + 0.25 * x.smile);
        // moustache on the live lip
        mark(f, v, 0); mark(f, v2, 164); v.lerp(v2, 0.42); const L = f.local, wide = Math.abs(L[291 * 3] - L[61 * 3]) / 5.4, tw = Math.sin(t * 26) * 0.13 * x.kiss + Math.sin(t * 19) * 0.07 * clamp01(x.frown + x.sneer), pm = pop(reveal, 0.3, 0.45);
        tache.position.set(v.x, v.y + 0.02, v.z + 0.42 + x.kiss * 0.25); tache.rotation.set(-0.06, 0, Math.atan2(L[291 * 3 + 1] - L[61 * 3 + 1], L[291 * 3] - L[61 * 3]) * 0.7 + tw * 0.5); tache.scale.set(pm * 0.98, pm * 0.98, pm * 0.98); tache.visible = reveal > 0.3;
        tacheU.uWide.value = clamp01(wide - 0.72) + 0.72 - x.kiss * 0.1; tacheU.uCurl.value = curl.step(0.95 * x.smile - 0.55 * clamp01(x.frown + x.browDown * 0.6) + 0.35 * x.browUp + 0.05 * bob, dt) + tw; tacheU.uLift.value = lift.step(0.2 * x.smile - 0.16 * clamp01(x.frown + x.browDown * 0.5) - 0.12 * x.mouthOpen + 0.25 * x.kiss, dt) + tw * 0.4;
        // wheat stalk
        mark(f, v, 61, 78); const chew = Math.sin(beat.pos * Math.PI) * 0.1 + Math.sin(t * 13) * 0.22 * clamp01(x.kiss + x.frown * 0.6); J.straw.position.copy(v).add(v2.set(0.25, 0, 0)); J.straw.rotation.set(0.05 + chew * 0.6, 0.12, -0.12 + ears.step(chew + x.smile * -0.25 + x.mouthOpen * 0.35, dt)); J.straw.scale.setScalar(pop(reveal, 0.62, 0.35) * 0.92);
        root.updateMatrixWorld(true);
        const ps = pop(reveal, 0.12, 0.5, 0.8); scarf.scale.set(lerp(0.85, 1, ps), Math.max(0.001, clamp01(ps)), lerp(0.85, 1, ps)); scarf.position.y = -12 * (1 - scarf.scale.y); scarf.rotation.set(wob.rx * 0.12, 0, wob.rz * 0.12); scarf.visible = reveal > 0.12;
        for (const s of glint) { mark(f, v, s.userData.i); s.position.copy(v); s.position.z += 0.5; const shut = s.userData.i === 473 ? x.blinkL : x.blinkR, k = Math.max(0, Math.sin(clamp01((moodOn - 0.12 - (s.userData.i === 473 ? 0.08 : 0)) / 0.7) * Math.PI)) + 0.16 * mood; s.scale.setScalar(0.4 + 5.2 * k); s.material.rotation = moodOn * 0.9; s.material.opacity = clamp01(k * 1.4) * (1 - shut) * reveal; }
        // tumbleweed: on a frown, or when it has been quiet for long
        rest -= dt; if (roll < 0 && reveal > 0.9 && rest < 0 && (mood > 0.6 || x.frown > 0.5 || rest < -11)) { roll = 0; dir = Math.random() < 0.5 ? 1 : -1; }
        if (roll >= 0) { roll += dt / 2.9; const wx = dir * lerp(-42, 42, roll), hop = Math.abs(Math.sin(roll * Math.PI * 4.2)); weed.visible = true; weed.position.set(wx, -9 + hop * 7, -17); weedM.rotation.set(0.3, 0, -wx / 5.2); weed.scale.set(1.05, 0.92 + 0.13 * hop, 1.05).multiplyScalar(reveal); if (hop < 0.25) dust.stream(16 * detail, dt, () => ({ x: wx + Math.random() * 6 - 3, y: -14, z: -16, vx: dir * 6, vy: 4 + Math.random() * 5, life: 1.1, s0: 4, s1: 11, r: 0.88, g: 0.7, b: 0.46, a: 0.5, rot: Math.random() * 6 })); if (roll > 1) { roll = -1; rest = 3.5; weed.visible = false; } }
        dust.stream(5 * detail, dt, () => { const s = Math.random() < 0.5 ? -1 : 1; return { x: s * (15 + Math.random() * 12), y: -22 + Math.random() * 16, z: -12 + Math.random() * 14, vx: -4 - Math.random() * 5, vy: 1 + Math.random() * 1.5, life: 3.5 + Math.random() * 2, s0: 9, s1: 17, r: 0.9, g: 0.7, b: 0.44, a: 0.24, rot: Math.random() * 6, vr: 0.15 }; });
        motes.stream(15 * detail, dt, () => ({ x: Math.random() * 54 - 27, y: Math.random() * 46 - 26, z: Math.random() * 26 - 20, vx: -2 - Math.random() * 4, vy: Math.random() * 2 - 0.6, life: 2.5 + Math.random() * 2.5, s0: 0.22 + Math.random() * 0.4, s1: 0.2, r: 1, g: 0.78, b: 0.45, a: 0.7, sway: 2.5 }));
        dust.opacity = motes.opacity = land.opacity = reveal; dust.update(dt); motes.update(dt); land.update(dt);
      },
      dispose() { for (const g of [head, torso, air]) g.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); for (const a of m.material ? [m.material].flat() : []) { (a as THREE.MeshStandardMaterial).map?.dispose(); a.dispose(); } }); paint.dispose(); film.dispose(); },
    };
  },
};
/** A soft shadow from a hat all around the head: drawn over the picture before any prop. */
function brimShade() {
  const amount = { value: 0 };
  const g = grid(48, 8, (u, v, o) => { const a = (u * 2 - 1) * Math.PI, y = lerp(2.4, 11.5, v), k = Math.cos(Math.asin(clamp01((y - 3.2) / 11.6))), x = Math.sin(a), z = Math.cos(a); o.set(x * (8.5 * k + 0.1), y, z * ((z > 0 ? 8.7 : 10.4) * k) - 3); }, true);
  const m = new THREE.ShaderMaterial({ uniforms: { uA: amount }, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor,
    vertexShader: 'varying float vK,vF; void main(){ vec4 p=modelViewMatrix*vec4(position,1.0); vF=dot(normalize(normalMatrix*normal),normalize(-p.xyz)); vK=uv.y; gl_Position=projectionMatrix*p; }',
    fragmentShader: 'varying float vK,vF; uniform float uA; void main(){ float a=uA*smoothstep(0.0,0.62,vK)*smoothstep(0.02,0.5,vF); gl_FragColor=vec4(mix(vec3(1.0),vec3(0.10,0.055,0.04),a),1.0); }' });
  const mesh = new THREE.Mesh(g, m); mesh.renderOrder = -70; mesh.frustumCulled = false; return { mesh, amount };
}
export default def;
