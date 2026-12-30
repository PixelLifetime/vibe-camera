import { THREE, V, mat, ball, plate, put, taperTube, canvasTexture, patch, fuzz, noise3, Particles, FacePaint, Overlay, Spring, Wobble, pop, clamp01, damp, lerp, smooth01, TAU, EYE_L, EYE_R, BROW_L, type VibeDef } from '../kit/index.ts';

/** Bad Advice: a fluffy one with a harp, a round red one with a guitar, and a person whose halo won't stay up. They take turns of two bars, and neither is right. */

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
/** Joints of one adviser. The figure faces +z; its middle is the origin. */
const PARTS = ['seat', 'body', 'eyeL', 'eyeR', 'lidL', 'lidR', 'browL', 'browR', 'mouth', 'smile', 'armL', 'armR', 'legL', 'legR', 'wingL', 'wingR', 'extra', 'prop', 'shout'] as const;
type Part = (typeof PARTS)[number];

const def: VibeDef = {
  id: 'advice',
  colors: ['#d4342c', '#ffe6a3'],
  create({ rnd, detail }) {
    const head = new THREE.Group(), torso = new THREE.Group(), air = new THREE.Group(), uGood = { value: 0 }, uBad = { value: 0 }, uT = { value: 0 };
    const mixTo = (c: THREE.Color, a: THREE.Color, b: THREE.Color, k: number) => c.copy(a).lerp(b, clamp01(k)), GOLD: Ink = (c, _u, _v, p) => { mixTo(c, C('#ffd76e'), C('#b87412'), 0.25 + 0.5 * noise3(p.x * 1.5, p.y * 1.5, p.z * 1.5)); };
    const id = (n: Part) => PARTS.indexOf(n);

    const RING: [number, string][] = [[0, '#0d0812'], [0.26, '#0d0812'], [0.42, '#0d0812'], [0.421, '#5a3a10'], [0.52, 'iris'], [0.66, 'light'], [0.661, '#2a1a1e'], [0.73, '#2a1a1e'], [0.731, '#ffffff'], [1.2, '#ffffff'], [1.9, '#eee6f0'], [3.1, '#d8cbe0']];
    const eyeG = grid(16, RING.length - 1, (u, v, o) => { const t = RING[Math.round(v * (RING.length - 1))][0], a = u * TAU; o.set(Math.sin(t) * Math.sin(a), Math.sin(t) * Math.cos(a), Math.cos(t)); }, true), lidG = grid(14, 6, (u, v, o) => { const a = u * Math.PI, b = v * Math.PI * 0.56; o.set(Math.cos(a), Math.sin(a) * Math.cos(b), Math.sin(a) * Math.sin(b)); });
    /** Eyes, lids, mouth, arms, legs: the same plan for both, in their own colours. */
    const face = (b: Bag, o: { iris: string; light: string; lid: string; lash: string; brow: string; browR: number; hand: string; sleeve: string; boot: string; sole: string }) => {
      for (const s of [-1, 1]) {
        const e = id(s > 0 ? 'eyeL' : 'eyeR'), l = id(s > 0 ? 'lidL' : 'lidR'), a = id(s > 0 ? 'armL' : 'armR'), g = id(s > 0 ? 'legL' : 'legR');
        b.add(eyeG.clone().scale(1.02, 1.02, 1.02), (c, _u, v) => { const q = RING[Math.round(v * (RING.length - 1))][1]; c.set(q === 'iris' ? o.iris : q === 'light' ? o.light : q); }, e, 0.08, 0, 0.05); b.add(put(ball(0.2, 1), 0.34, 0.4, 0.92), '#ffffff', e, 0.1, 0, 0.6); b.add(put(ball(0.09, 1), -0.3, -0.26, 0.98), '#ffffff', e, 0.1, 0, 0.5);
        b.add(lidG.clone().scale(1.1, 1.1, 1.1), (c, _u, v) => { c.set(v > 0.88 ? o.lash : o.lid); }, l, 0.6);
        b.add(taperTube([V(-s * 0.85, 0.05, 0), V(0, 0.32, 0.12), V(s * 0.95, 0.0, -0.1)], (k) => o.browR * (0.55 + 0.75 * Math.sin((0.15 + 0.75 * k) * Math.PI)), 12, 6), o.brow, id(s > 0 ? 'browL' : 'browR'), 0.8);
        // arm: hangs down from the shoulder, a mitten with a thumb at its end
        b.add(taperTube([V(0, 0.2, 0), V(s * 0.12, -1.0, 0.18), V(0, -2.2, 0.28)], (k) => 0.52 - 0.12 * k, 9, 8), o.sleeve, a, 0.75); b.add(put(ball(0.62, 2), 0, -2.65, 0.32, 0, 0, 0, [0.95, 1.05, 0.8]), o.hand, a, 0.7); b.add(put(ball(0.27, 1), -s * 0.55, -2.4, 0.5, 0, 0, s * 0.6, [0.8, 1.3, 0.8]), o.hand, a, 0.7); for (let i = -1; i < 2; i++) b.add(put(ball(0.27, 1), i * 0.34, -3.12, 0.32, 0, 0, 0, [0.85, 1.1, 0.9]), o.hand, a, 0.7);
        b.add(taperTube([V(0, 0.3, -0.4), V(s * 0.1, 0, 0.8), V(s * 0.15, -0.8, 1.5)], () => 0.5, 8, 7), o.sleeve, g, 0.75); b.add(put(ball(0.8, 2), s * 0.15, -1.3, 1.95, 0.25, 0, 0, [0.85, 0.72, 1.35]), (c, _u, _v, p) => { c.set(p.y < -1.52 ? o.sole : o.boot); }, g, 0.35);
      }
      b.add(put(ball(1, 3), 0, 0, 0, 0, 0, 0, [1.25, 0.95, 0.42]), (c, _u, _v, p) => { mixTo(c, C('#6d0f22'), C('#2a0510'), 0.4 + p.y * 0.8); }, id('mouth'), 0.6); b.add(put(ball(1, 2), 0, -0.5, 0.18, 0, 0, 0, [0.72, 0.36, 0.34]), '#ff7288', id('mouth'), 0.35);
      b.add(taperTube([V(-1.25, 0.28, -0.16), V(-0.6, -0.14, 0.14), V(0.1, -0.26, 0.2), V(0.75, -0.08, 0.12), V(1.3, 0.4, -0.18)], (k) => 0.11 + 0.05 * Math.sin(k * Math.PI), 14, 6), '#3a0d14', id('smile'), 0.6);
      for (let i = 0; i < 5; i++) { const a = -0.9 + i * 0.45; b.add(put(taperTube([V(0, 4.9, 0), V(0, 5.6, 0), V(0, 6.6, 0)], (k) => 0.13 + 0.26 * k * (1.2 - k), 8, 5), 0, 0, 0, 0.15, 0, a), o.light, id('shout'), 0.4, 0, 0.5); }
    };

    // --- the fluffy one: tufts of wool, a tidy face, slippers of gold
    const wa = new Bag(), wool0 = C('#7d88c6'), wool1 = C('#fff9f2'), wool2 = C('#ffe9d6');
    wa.add(put(ball(1, 3), 0, 0, 0, 0, 0, 0, [2.95, 2.9, 2.7]), '#c9cfec', id('body'), 1); wa.add(put(ball(1, 4), 0, 0.1, 1.05, 0, 0, 0, [2.15, 1.95, 1.98]), (c, _u, _v, p) => { mixTo(c, C('#ffe6d4'), C('#fff4ea'), 0.5 + p.y * 0.3); for (const s of [-1, 1]) c.lerp(C('#ff9d9d'), 0.75 * Math.exp(-((p.x - s * 1.55) ** 2 + (p.y + 0.55) ** 2) * 2.6)); }, id('body'), 0.8);
    { // round curls all over, bigger on top, none on the face
      const n = V(), p = V(), N = 92; for (let i = 0; i < N; i++) { const y = 1 - (2 * (i + 0.5)) / N, a = i * 2.39996, r = Math.sqrt(1 - y * y); n.set(Math.cos(a) * r, y, Math.sin(a) * r); if (n.z > 0.3 && Math.hypot(n.x * 1.02, n.y * 1.1 - 0.02) < 0.80) continue; const q = 0.72 + rnd() * 0.36 + Math.max(0, n.y) * 0.22, warm = rnd(); p.copy(n).multiply(V(2.75, 2.7, 2.45)).multiplyScalar(0.98 + rnd() * 0.1); const g = ball(q, n.z > 0.05 && n.y > -0.7 ? 2 : 1), at = g.attributes.position; for (let k = 0; k < at.count; k++) { const w = 1 + 0.07 * Math.sin(at.getX(k) * 4.1 + i) + 0.07 * Math.sin(at.getY(k) * 3.7 + i * 2); at.setXYZ(k, at.getX(k) * w, at.getY(k) * w, at.getZ(k) * w); } g.computeVertexNormals(); wa.add(put(g, p.x, p.y, p.z), (c, _u, _v, v, m) => { mixTo(c, wool0, warm > 0.72 ? wool2 : wool1, 0.24 + 0.60 * m.dot(n) + 0.26 * m.y + 0.04 * v.y); }, id('body'), 0.95); }
      for (const [x, y, z, q] of [[-0.75, 2.35, 1.75, 0.72], [0.15, 2.6, 1.9, 0.82], [0.95, 2.3, 1.75, 0.66], [0.4, 3.35, 0.9, 0.7], [-0.5, 3.2, 0.7, 0.74]]) wa.add(put(ball(q, 2), x, y, z), (c, _u, _v, _p, m) => { mixTo(c, wool0, wool1, 0.62 + 0.45 * m.y + 0.2 * m.z); }, id('body'), 0.95); }
    face(wa, { iris: '#2f74c9', light: '#8fd0ff', lid: '#fbdccb', lash: '#7a5a78', brow: '#e8dcea', browR: 0.2, hand: '#ffeadb', sleeve: '#fffaf4', boot: '#ffcf5a', sole: '#c98a1e' }); wa.add(put(plate((s) => { s.moveTo(-0.95, 0.25); s.quadraticCurveTo(0, 0.45, 0.95, 0.25); s.lineTo(0.85, -0.1); s.quadraticCurveTo(0, 0.05, -0.85, -0.1); }, 0.12, 0.05, 6, 1), 0, 0.42, 0.28), '#fffdf6', id('mouth'), 0.25);
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) wa.add(put(leaf(2.4 + i * 0.42, 1.05, 0.12, 0.25, 4, 0.95), 0, 0, -i * 0.04, 0, 0, -s * (0.55 + i * 0.27)), (c, _u, v) => { mixTo(c, C('#c3cbee'), wool1, 0.35 + v * 0.8); }, id(s > 0 ? 'wingL' : 'wingR'), 0.6);
    // halo on a bent wire
    wa.add(taperTube([V(0.1, -0.5, -1.2), V(0.55, 0.6, -1.5), V(0.2, 1.3, -1.35)], () => 0.07, 12, 4), '#d8c27a', id('extra'), 0.3, 1); wa.add(put(new THREE.TorusGeometry(1.45, 0.25, 8, 28), 0.05, 1.45, 0, Math.PI / 2 - 0.28, 0.24, 0), '#ffc53a', id('extra'), 0.2, 0.8, 0.45);
    // his cloud
    for (const [x, y, z, r] of [[0, -0.2, 0, 2.1], [-2.0, -0.35, 0.2, 1.55], [2.05, -0.3, 0.1, 1.65], [-0.9, -0.5, 1.4, 1.5], [1.1, -0.55, 1.35, 1.45], [-3.2, -0.6, -0.1, 1.0], [3.25, -0.6, 0, 1.05], [0.2, -0.9, 0.8, 1.7]]) wa.add(put(ball(r, 2), x, y, z, 0, 0, 0, [1, 0.8, 1]), (c, _u, _v, p, n) => { mixTo(c, C('#9aa4da'), C('#ffffff'), 0.62 + n.y * 0.55 + p.y * 0.1); }, id('seat'), 1, 0, 0.1);
    // the harp
    { const j = id('prop'); wa.add(taperTube([V(-1.5, -2.5, 0), V(-1.75, -0.4, 0), V(-1.55, 1.9, 0), V(-1.75, 2.9, 0), V(-2.3, 3.2, 0), V(-2.45, 2.75, 0), V(-2.1, 2.55, 0)], (k) => 0.27 - 0.1 * Math.max(0, k - 0.65), 26, 7), GOLD, j, 0.22, 1); wa.add(taperTube([V(-1.65, 2.3, 0), V(-0.7, 2.75, 0), V(0.4, 2.0, 0), V(1.5, 1.75, 0), V(2.15, 2.2, 0), V(1.95, 2.7, 0)], (k) => 0.3 - 0.12 * k, 24, 7), GOLD, j, 0.22, 1); wa.add(taperTube([V(-1.5, -2.5, 0), V(-0.4, -1.5, 0), V(0.9, 0.2, 0), V(1.95, 2.0, 0)], (k) => 0.46 - 0.18 * k, 18, 8), GOLD, j, 0.24, 1);
      for (let i = 0; i < 9; i++) { const k = (i + 0.7) / 9, x = lerp(-1.3, 1.75, k), y0 = -2.3 + 4.0 * Math.pow(k, 1.1), y1 = 2.5 - 0.65 * Math.sin(k * 2.6); wa.add(put(new THREE.CylinderGeometry(0.035, 0.035, Math.max(0.1, y1 - y0), 4), x, (y0 + y1) / 2, 0), i % 3 ? '#fff6dc' : '#ff8f8f', j, 0.3, 0.2, 0.3); } wa.add(put(ball(0.36, 1), -1.75, 3.55, 0), '#fff1c0', j, 0.2, 0.6, 0.2); }

    // --- the red one: round, spotted, with a quiff, small horns and boots
    const re = new Bag(), hot = C('#f0382a'), deepR = C('#8e0f1c'), warmR = C('#ff8a4a');
    const pear = (v: THREE.Vector3) => { const w = 1 + 0.10 * Math.max(0, -v.y) - 0.05 * Math.max(0, v.y); return v.set(v.x * 3.15 * w, v.y * 3.0, v.z * 2.95 * w); };
    { const g = ball(1, 7), a = g.attributes.position, v = V(); for (let i = 0; i < a.count; i++) { pear(v.fromBufferAttribute(a, i)); const wart = 1 + 0.018 * noise3(v.x * 1.6, v.y * 1.6, v.z * 1.6); a.setXYZ(i, v.x * wart, v.y * wart, v.z * wart); } g.computeVertexNormals(); re.add(g, (c, _u, _v, p) => { mixTo(c, deepR, hot, 0.62 + p.y * 0.16 + p.z * 0.10); c.lerp(warmR, 0.75 * Math.exp(-((p.x / 1.7) ** 2 + ((p.y + 1.5) / 1.3) ** 2) * 1.0) * (p.z > 0 ? 1 : 0)); const q = noise3(p.x * 1.5 + 5, p.y * 1.5, p.z * 1.5); if (q > 0.36 && (p.z < 1.7 || p.y > 1.7)) c.lerp(deepR, 0.65); for (const s of [-1, 1]) c.lerp(C('#ffb05a'), 0.5 * Math.exp(-((p.x - s * 2.0) ** 2 + (p.y + 0.5) ** 2) * 2.4) * (p.z > 0 ? 1 : 0)); }, id('body'), 0.42); }
    face(re, { iris: '#e08a00', light: '#ffd84a', lid: '#b3141f', lash: '#2a0508', brow: '#1b0c10', browR: 0.34, hand: '#ff5038', sleeve: '#e02d24', boot: '#1c1418', sole: '#ff8a2a' });
    for (const [x, w, h] of [[-0.62, 0.17, 0.52], [0.66, 0.2, 0.62], [0.08, 0.13, 0.3], [-0.22, 0.12, 0.26]]) re.add(put(new THREE.ConeGeometry(w, h, 7), x, 0.52 - h * 0.35, 0.36, Math.PI), '#fff4dc', id('mouth'), 0.25); re.add(put(new THREE.ConeGeometry(0.17, 0.44, 7), 0.72, 0.12, 0.12, 0.1, 0, 0), '#fff4dc', id('smile'), 0.25);
    for (const s of [-1, 1]) {
      re.add(taperTube([V(s * 1.55, 2.3, 0.4), V(s * 2.1, 3.3, 0.5), V(s * 2.0, 4.3, 0.3), V(s * 1.45, 4.9, 0.2)], (k) => 0.62 * Math.pow(1 - k, 0.75) + 0.03, 18, 9), (c, _u, v) => { mixTo(c, C('#ffe6b0'), C('#3a1a14'), smooth01(v * 1.3 - 0.15)); if (Math.sin(v * 34) > 0.6) c.multiplyScalar(0.72); }, id('body'), 0.35);
      re.add(put(plate((q) => { q.moveTo(0, 0); q.quadraticCurveTo(s * 0.8, 1.9, s * 2.7, 2.5); q.quadraticCurveTo(s * 2.5, 1.5, s * 3.2, 0.5); q.quadraticCurveTo(s * 2.3, 0.8, s * 1.95, -0.1); q.quadraticCurveTo(s * 1.4, 0.4, s * 0.95, -0.55); q.quadraticCurveTo(s * 0.5, -0.2, 0, 0); }, 0.12, 0.06, 7, 1), 0, 0, 0), (c, _u, _v, p) => { mixTo(c, C('#4a0a14'), C('#d8322a'), Math.hypot(p.x, p.y) * 0.26 + 0.2 * Math.sin(Math.atan2(p.y, Math.abs(p.x)) * 9)); }, id(s > 0 ? 'wingL' : 'wingR'), 0.5);
      const a = id(s > 0 ? 'armL' : 'armR'); re.add(put(new THREE.TorusGeometry(0.5, 0.17, 6, 14), 0, -2.05, 0.28, Math.PI / 2 - 0.1), '#17121a', a, 0.4); for (let i = 0; i < 6; i++) { const q = (i / 6) * TAU; re.add(put(new THREE.ConeGeometry(0.11, 0.3, 5), Math.sin(q) * 0.72, -2.05, 0.28 + Math.cos(q) * 0.72, 0, 0, 0).applyMatrix4(new THREE.Matrix4()), '#e6e9f0', a, 0.2, 1); }
    }
    for (let i = 0; i < 9; i++) { const x = (i - 4) / 4; re.add(taperTube([V(x * 0.85, 2.5, 1.1 - Math.abs(x) * 0.4), V(x * 1.0 + 0.1, 3.5 - Math.abs(x) * 0.4, 1.9), V(x * 0.8 + 0.5, 4.2 - Math.abs(x) * 0.7, 1.6), V(x * 0.55 + 1.0, 4.0 - Math.abs(x) * 0.8, 0.8 + (i % 3) * 0.2)], (k) => 0.42 * Math.pow(1 - k, 0.6) + 0.03, 12, 6), (c, u, v) => { mixTo(c, C('#120a12'), C('#4a3a5a'), 0.35 * Math.sin(u * TAU * 2) + 0.4 * v); }, id('body'), 0.3); }
    re.add(taperTube([V(0, 0, 0), V(0.6, -0.9, -1.3), V(1.6, -0.6, -2.0), V(2.4, 0.9, -1.9), V(3.2, 1.7, -1.6)], (k) => 0.34 - 0.18 * k, 26, 7), (c, _u, v) => { mixTo(c, deepR, hot, v); }, id('extra'), 0.45); re.add(put(plate((s) => { s.moveTo(0, -0.5); s.bezierCurveTo(1.0, -0.2, 0.9, 0.7, 0.45, 1.0); s.quadraticCurveTo(0.5, 0.55, 0.25, 0.6); s.quadraticCurveTo(0.35, 1.3, -0.15, 1.9); s.quadraticCurveTo(-0.1, 1.2, -0.55, 0.95); s.bezierCurveTo(-1.0, 0.4, -0.7, -0.3, 0, -0.5); }, 0.2, 0.14, 8, 2), 3.35, 1.9, -1.6, 0, 0, -0.4), (c, _u, _v, p) => { mixTo(c, C('#ff4a1a'), C('#ffd23a'), (p.y - 1.6) * 0.6); }, id('extra'), 0.4, 0, 0.35);
    // the amplifier he sits on
    { const j = id('seat'), box = (w: number, h: number, d: number, r: number) => plate((s) => { s.moveTo(-w / 2 + r, -h / 2); s.lineTo(w / 2 - r, -h / 2); s.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r); s.lineTo(w / 2, h / 2 - r); s.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2); s.lineTo(-w / 2 + r, h / 2); s.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r); s.lineTo(-w / 2, -h / 2 + r); s.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2); }, d, 0.15, 4, 2);
      re.add(put(box(6.6, 4.2, 3.6, 0.4), 0, -1.6, -0.2), (c, _u, _v, p) => { mixTo(c, C('#1a1518'), C('#3a3036'), 0.4 + 0.5 * Math.sin(p.x * 23 + p.y * 17) * Math.sin(p.y * 31 + p.z * 13)); }, j, 0.7); re.add(put(box(5.9, 2.5, 0.12, 0.2), 0, -2.15, 1.78), (c, _u, _v, p) => { mixTo(c, C('#7a5a34'), C('#c9a468'), 0.5 + 0.5 * Math.sin(p.x * 14) * Math.sin(p.y * 14)); }, j, 0.9); re.add(put(box(5.9, 0.75, 0.12, 0.12), 0, -0.25, 1.8), GOLD, j, 0.3, 1);
      for (let i = 0; i < 5; i++) { re.add(put(new THREE.CylinderGeometry(0.21, 0.25, 0.26, 10), -2.1 + i * 0.85, -0.25, 2.08, Math.PI / 2), '#151014', j, 0.4); re.add(put(new THREE.BoxGeometry(0.05, 0.2, 0.05), -2.1 + i * 0.85, -0.17, 2.24, 0, 0, i * 1.3), '#ffffff', j, 0.4); } re.add(put(ball(0.17, 1), 2.35, -0.25, 2.0), '#ff3a1a', j, 0.2, 0, 1.6);
      for (const x of [-1, 1]) for (const y of [-3.55, 0.35]) re.add(put(ball(0.42, 1), x * 3.15, y, 1.55), '#c9ccd4', j, 0.25, 1);
      re.add(put(plate((s) => { s.moveTo(0, -0.75); s.bezierCurveTo(0.9, -0.6, 0.8, 0.2, 0.4, 0.4); s.quadraticCurveTo(0.45, 0.1, 0.2, 0.05); s.quadraticCurveTo(0.3, 0.6, -0.15, 1.0); s.quadraticCurveTo(-0.05, 0.45, -0.45, 0.3); s.bezierCurveTo(-0.9, 0, -0.75, -0.6, 0, -0.75); }, 0.1, 0.05, 6, 1), 0, -2.2, 2.0, 0, 0, 0, 1.05), '#ff5a1e', j, 0.4, 0, 0.35); }
    // the guitar: one long horn, one short, a burst of colour
    { const j = id('prop'); re.add(plate((s) => { s.moveTo(-2.2, -0.2); s.bezierCurveTo(-2.5, 0.9, -1.7, 1.5, -0.9, 1.05); s.quadraticCurveTo(-0.3, 0.7, 0.1, 1.05); s.quadraticCurveTo(0.7, 1.7, 1.7, 1.75); s.quadraticCurveTo(1.0, 1.2, 0.85, 0.45); s.lineTo(0.85, -0.35); s.quadraticCurveTo(0.95, -0.9, 1.35, -1.25); s.quadraticCurveTo(0.6, -1.35, 0.1, -1.0); s.quadraticCurveTo(-0.3, -0.7, -0.8, -1.15); s.bezierCurveTo(-1.7, -1.75, -2.5, -1.2, -2.2, -0.2); }, 0.42, 0.13, 8, 2), (c, _u, _v, p) => { const d = Math.hypot(p.x + 0.55, p.y * 1.25); mixTo(c, C('#ffc23a'), C('#c41a1a'), d * 0.75 - 0.35).lerp(C('#1a0a0e'), clamp01(d * 1.1 - 1.35)); }, j, 0.16);
      re.add(put(new THREE.BoxGeometry(4.6, 0.46, 0.26), 2.9, 0.02, 0.24), '#5a3218', j, 0.5); for (let i = 0; i < 9; i++) re.add(put(new THREE.BoxGeometry(0.05, 0.46, 0.05), 1.1 + i * 0.44, 0.02, 0.39), '#dfe3ea', j, 0.3, 1); re.add(put(plate((s) => { s.moveTo(-0.2, -0.24); s.lineTo(0.9, -0.55); s.quadraticCurveTo(1.35, -0.1, 1.3, 0.6); s.lineTo(0.2, 0.42); s.lineTo(-0.2, 0.24); }, 0.18, 0.06, 5, 1), 5.3, 0.02, 0.2), '#1a0a0e', j, 0.25); for (let i = 0; i < 4; i++) re.add(put(ball(0.13, 1), 5.55 + i * 0.27, 0.62 + i * 0.05, 0.25), '#e6e9f0', j, 0.2, 1);
      for (const x of [-0.9, 0.05]) re.add(put(new THREE.BoxGeometry(0.36, 0.86, 0.14), x, 0.02, 0.4), '#f3ecd8', j, 0.4); for (let i = 0; i < 5; i++) re.add(put(new THREE.BoxGeometry(6.9, 0.022, 0.022), 2.0, -0.14 + i * 0.08, 0.5), '#f6f8ff', j, 0.2, 1, 0.2); re.add(put(new THREE.BoxGeometry(0.2, 0.8, 0.24), -1.45, 0.02, 0.42), '#cfd4de', j, 0.2, 1); for (const [x, y] of [[-1.5, -0.85], [-1.0, -0.95]]) re.add(put(new THREE.CylinderGeometry(0.17, 0.17, 0.2, 8), x, y, 0.42, Math.PI / 2), '#ffd45a', j, 0.25, 1); }

    interface Adviser { s: number; j: Record<Part, THREE.Group>; root: THREE.Group; mesh: THREE.Mesh; mouth: Spring; say: number; near: Spring; hop: Spring; lid: Spring; armI: Spring; armO: Spring; turn: Spring; blink: number }
    const build = (bag: Bag, s: number, soft: number): Adviser => {
      const j = Object.fromEntries(PARTS.map((n) => [n, new THREE.Group()])) as Record<Part, THREE.Group>, root = new THREE.Group(), all = new THREE.Group(); all.add(root, j.seat, j.prop); root.add(j.body); j.body.add(j.eyeL, j.eyeR, j.lidL, j.lidR, j.browL, j.browR, j.mouth, j.smile, j.armL, j.armR, j.legL, j.legR, j.wingL, j.wingR, j.extra, j.shout);
      const mesh = bag.mesh(PARTS.map((n) => j[n]), { envMapIntensity: 0.95 }, soft); torso.add(mesh); (j.body as THREE.Group & { all?: THREE.Group }).all = all;
      return { s, j, root, mesh, mouth: new Spring(0, 6, 0.45), say: 0, near: new Spring(0, 2.6, 0.45), hop: new Spring(0, 3.6, 0.28), lid: new Spring(0.4, 5, 0.6), armI: new Spring(0, 4, 0.4), armO: new Spring(0, 4, 0.4), turn: new Spring(0, 2.6, 0.5), blink: 1 + rnd() * 2 };
    };
    // the fluffy one on the person's right (left in the picture), the red one on the other side
    const A = [build(wa, -1, 0.45), build(re, 1, 0.3)], alls = A.map((a) => (a.j.body as THREE.Group & { all?: THREE.Group }).all!);
    for (const [i, a] of A.entries()) { const y = i ? 0.95 : 0.75, z = i ? 2.42 : 2.55, dx = i ? 1.12 : 1.02; for (const [e, l, b, s] of [['eyeL', 'lidL', 'browL', 1], ['eyeR', 'lidR', 'browR', -1]] as const) { a.j[e].position.set(s * dx, y, z); a.j[l].position.copy(a.j[e].position); a.j[b].position.set(s * dx, y + 1.35, z + 0.55); } a.j.mouth.position.set(0, i ? -1.15 : -0.95, i ? 2.62 : 2.75); a.j.smile.position.set(0, i ? -0.95 : -0.75, i ? 2.98 : 3.02); a.j.armL.position.set(i ? 2.75 : 2.5, 0.1, 0.9); a.j.armR.position.set(i ? -2.75 : -2.5, 0.1, 0.9); a.j.legL.position.set(1.15, -2.3, 1.2); a.j.legR.position.set(-1.15, -2.3, 1.2); a.j.wingL.position.set(1.6, 0.9, -2.2); a.j.wingR.position.set(-1.6, 0.9, -2.2); a.j.extra.position.set(0, i ? -1.6 : 3.1, i ? -2.4 : 0); a.j.shout.position.set(0, 0, 0.5); }

    // --- the person's own halo, and the one small horn it keeps landing on
    const hb = new Bag(), hj = [new THREE.Group(), new THREE.Group()], hroot = new THREE.Group(); hroot.add(...hj);
    hb.add(taperTube([V(0, -1.4, 0), V(0.15, 0.6, 0.1), V(0.75, 2.9, 0.15), V(0.35, 5.0, -0.1), V(-0.35, 6.2, -0.35)], (k) => 1.42 * Math.pow(1 - k, 0.72) + 0.04, 30, 14), (c, u, v) => { mixTo(c, C('#d2241e'), C('#4a0a10'), smooth01(v * 1.4 - 0.35)); c.multiplyScalar(0.82 + 0.28 * Math.sin(v * 52 + Math.sin(u * TAU) * 0.8)); }, 0, 0.3); hb.add(put(new THREE.TorusGeometry(1.38, 0.24, 7, 22), 0.02, -0.5, 0, Math.PI / 2 + 0.05), '#8e0f1c', 0, 0.6);
    hb.add(put(new THREE.TorusGeometry(4.8, 0.74, 10, 48), 0, 0, 0, Math.PI / 2), '#ffbe3a', 1, 0.14, 0.9, 0.24); for (let i = 0; i < 26; i++) { const a = (i / 26) * TAU; hb.add(put(ball(0.15, 1), Math.sin(a) * 4.8, 0.72, Math.cos(a) * 4.8), '#fff0c0', 1, 0.15, 0.6, 0.35); }
    const halo = hb.mesh(hj, { envMapIntensity: 1.3 }); head.add(halo);
    const shine = new THREE.Mesh(put(new THREE.TorusGeometry(4.9, 1.7, 8, 36), 0, 0, 0, Math.PI / 2), new THREE.ShaderMaterial({ uniforms: { uK: { value: 0 } }, vertexShader: 'varying vec3 vN,vE; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.0); vN=normalize(normalMatrix*normal); vE=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }', fragmentShader: 'uniform float uK; varying vec3 vN,vE; void main(){ float f=pow(abs(dot(normalize(vN),normalize(vE))),3.0); gl_FragColor=vec4(vec3(1.0,0.60,0.18)*f*uK,1.0); }', transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, toneMapped: false })); shine.frustumCulled = false; shine.renderOrder = 30; shine.matrixAutoUpdate = false; head.add(shine);

    // --- light on the face: warm gold from one side, red from the other
    const paint = new FacePaint(`uniform float uGood,uBad; float gh(vec2 q){ q=fract(q*vec2(123.34,456.21)); q+=dot(q,q+45.32); return fract(q.x*q.y); }
      vec3 extra(vec3 col, vec3 skin, vec2 uv, vec4 make, vec3 n, float amount){ float l=0.25+luma(skin); float g=smoothstep(0.05,0.95,-n.x*0.9+0.25-(uv.x-0.5)*0.8), b=smoothstep(0.05,0.95,n.x*0.9+0.25+(uv.x-0.5)*0.8);
        float on=smoothstep(0.02,0.75,texture2D(tFx,uv).r); g*=on; b*=on; col+=vec3(1.0,0.58,0.12)*g*g*uGood*l*0.17*amount; col=mix(col,col*vec3(1.10,0.70,0.64),b*b*uBad*0.34*amount); col+=vec3(1.0,0.12,0.04)*b*b*uBad*l*0.17*amount;
        float m=texture2D(tFx,uv).b; vec2 q=uv*190.0,i=floor(q),f=fract(q)-0.5; float h=gh(i); float s=smoothstep(0.34,0.08,length(f-(vec2(gh(i+3.0),gh(i+5.0))-0.5)*0.4))*smoothstep(0.76,0.98,fract(h*7.0+uTime*0.12+dot(n.xy,vec2(5.0,3.0)*(h-0.5)*2.0))); return col+mix(vec3(1.0,0.86,0.45),vec3(1.0,0.35,0.15),step(0.5,uv.x))*s*m*amount*(0.7+0.6*uBeat); }`, { uGood, uBad }), m = paint.make; paint.maskSkin({ edge: 90, eyes: false, lips: false });
    for (const [e, s] of [[EYE_L, 1], [EYE_R, -1]] as const) {
      const out = paint.at(s > 0 ? 263 : 33), inn = paint.at(s > 0 ? 362 : 133), top = paint.at(s > 0 ? 386 : 159), p = new Path2D(); if (s > 0) { p.moveTo(inn[0] - 4, inn[1] + 2); p.bezierCurveTo(inn[0] + 16, top[1] - 44, out[0] - 10, top[1] - 52, out[0] + 78, out[1] - 62); p.quadraticCurveTo(out[0] + 40, out[1] - 6, out[0] + 4, out[1] + 12); p.closePath(); paint.soft(m, p, 'rgba(210,24,24,0.66)', 9); paint.soft(m, paint.path(e, { grow: 1.2 }), 'rgba(40,2,8,0.6)', 6); }
      else { p.moveTo(inn[0] + 6, inn[1]); p.bezierCurveTo(inn[0] - 20, top[1] - 50, out[0] + 14, top[1] - 54, out[0] - 34, out[1] - 26); p.quadraticCurveTo(out[0] - 14, out[1] + 4, out[0], out[1] + 8); p.closePath(); paint.soft(m, p, 'rgba(255,206,92,0.68)', 10); paint.soft(m, paint.path(e, { grow: 1.1 }), 'rgba(120,70,20,0.35)', 5); }
      paint.soft(paint.fx, p, 'rgb(0,0,210)', 14); m.save(); m.globalCompositeOperation = 'destination-out'; paint.soft(m, paint.path(e, { grow: 0.96 }), '#000', 4); m.restore();
      const [cx, cy] = paint.at(s > 0 ? 425 : 205), c = new Path2D(); c.ellipse(cx + s * 34, cy - 62, 78, 50, -s * 0.4, 0, TAU); paint.soft(m, c, s > 0 ? 'rgba(200,20,30,0.26)' : 'rgba(255,170,110,0.28)', 26); paint.soft(paint.fx, c, 'rgb(0,0,90)', 28);
    }
    { // one wicked brow, drawn over the red side only
      const b = BROW_L.slice(0, 5).map((i) => paint.at(i)); m.save(); m.filter = 'blur(2px)'; m.fillStyle = 'rgba(92,8,12,0.72)'; m.beginPath(); m.moveTo(b[0][0] + 24, b[0][1] - 32); m.quadraticCurveTo(b[2][0] + 10, b[2][1] - 12, b[4][0] - 8, b[4][1] + 10); m.lineTo(b[4][0] - 2, b[4][1] + 32); m.quadraticCurveTo(b[2][0] + 6, b[2][1] + 22, b[0][0] + 24, b[0][1] - 32); m.fill(); m.restore();
    }

    // --- the picture splits in two moods at its edges
    const split = new Overlay(`float L=1.0-uv.x, R=uv.x; float keep=smoothstep(uFaceR*0.9,uFaceR*2.0,length(p));
      float ray=0.5+0.5*sin(atan(uv.y-1.08,(uv.x+0.05)*uAspect)*26.0+uTime*0.5); float g=(smoothstep(0.45,1.0,L)*0.26+smoothstep(0.9,0.0,length((uv-vec2(0.0,1.05))*vec2(uAspect,1.0)))*0.30*(0.35+0.65*ray));
      float f=fbm(vec2(uv.x*7.0,uv.y*5.0-uTime*1.1)); float r=smoothstep(0.45,1.0,R)*0.30+smoothstep(0.62,0.0,uv.y+0.55*(1.0-R))*smoothstep(0.30,0.72,f)*0.50;
      col=(vec3(1.0,0.74,0.30)*g*uGood+vec3(1.0,0.13,0.04)*r*uBad)*mix(0.12,1.0,keep); a=uAmount;`, { blending: 'add', uniforms: { uGood, uBad }, head: 'uniform float uGood,uBad;' });

    const sprT = canvasTexture(320, 64, (c) => {
      c.fillStyle = c.strokeStyle = '#fff'; c.lineCap = c.lineJoin = 'round'; c.beginPath(); c.ellipse(24, 48, 11, 8, -0.4, 0, TAU); c.fill(); c.lineWidth = 5; c.beginPath(); c.moveTo(34, 46); c.lineTo(34, 8); c.stroke(); c.lineWidth = 7; c.beginPath(); c.moveTo(34, 10); c.quadraticCurveTo(50, 16, 48, 32); c.stroke();
      c.beginPath(); c.moveTo(102, 4); c.lineTo(80, 36); c.lineTo(95, 35); c.lineTo(86, 60); c.lineTo(114, 24); c.lineTo(98, 26); c.closePath(); c.fill(); c.beginPath(); for (let q = 0; q < 10; q++) { const a = (q / 10) * TAU - Math.PI / 2, R = q % 2 ? 13 : 29; c.lineTo(160 + Math.cos(a) * R, 33 + Math.sin(a) * R); } c.fill();
      c.lineWidth = 6; for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(200, 32, 14 + i * 14, -0.7, 0.7); c.stroke(); } const g = c.createRadialGradient(288, 32, 0, 288, 32, 31); g.addColorStop(0, '#fff'); g.addColorStop(0.3, 'rgba(255,255,255,0.6)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(256, 0, 64, 64);
    });
    const bits = new Particles({ max: Math.round(80 * detail) + 10, map: sprT, cols: 5, fadeIn: 0.1, fadeOut: 0.35 }), glow = new Particles({ max: Math.round(90 * detail) + 10, map: sprT, cols: 5, blending: 'add', fadeIn: 0.15, fadeOut: 0.6, renderOrder: 56 }); air.add(bits.mesh, glow.mesh);

    const P = V(), Q1 = V(), W = V(), H = [V(), V()], Q = new THREE.Quaternion(), E = new THREE.Euler();
    const wob = new Wobble(2.2, 0.22, 1), haloS = new Spring(0, 2.0, 0.42), haloY = new Spring(0, 3, 0.3), swapS = new Spring(0, 1.1, 0.75), hornS = new Spring(0, 5, 0.25);
    let last = 1e9, shout = 0, swap = 0, cool = 0, hf = 0, slapped = true, winkT = 0, winked = false, shoutT = 9, hang = 14.3, size = 1.34, spinH = 0;
    /** Where a prop sits when this adviser holds it. */
    const HOLD = [{ p: V(2.75, -1.35, 2.7), r: V(0.0, -0.45, -0.14), s: 0.86 }, { p: V(-0.35, -2.3, 3.45), r: V(0.12, -0.12, 0.3), s: 0.92 }];
    return {
      head, torso, air, paint, overlays: [split],
      grade: { exposure: 0.86, contrast: 1.1, saturation: 1.06, shadows: '#2a0f22', highlights: '#ffeccb', toning: 0.2, vignette: 0.55, vignetteColor: '#1c0610', bloom: 0.3 },
      update(f, dt, t, reveal, beat) {
        if (t < last) { shout = hf = winkT = cool = 0; swap = 0; swapS.x = swapS.v = 0; slapped = true; bits.list.length = glow.list.length = 0; for (const a of A) { a.say = 0; a.mouth.x = 0; } } last = t;
        const x = f.expr; uT.value = t; wob.step(f, dt); const who = Math.floor(beat.pos / 8) % 2, open = x.mouthOpen > 0.28;
        shout = damp(shout, open ? 1 : 0, open ? 14 : 5, dt); shoutT += dt; if (f.on.mouthOpen) { shoutT = 0; for (const a of A) a.hop.kick(14); hornS.kick(8); }
        // one brow up: they swap instruments, and find out why that was a bad idea
        cool -= dt; if (x.browSkew > 0.42 && cool < 0 && reveal > 0.9 && hf <= 0) { swap = 1 - swap; cool = 2.2; for (const a of A) a.hop.kick(9); } const sw = swapS.step(swap, dt), arc = Math.sin(Math.PI * clamp01(sw));
        winkT = x.wink > 0.4 || (Math.min(x.blinkL, x.blinkR) < 0.2 && Math.abs(x.blinkL - x.blinkR) > 0.32) ? winkT + dt : 0; const wk = winkT > 0.06; if (wk && !winked && hf <= 0 && reveal > 0.9) { hf = 1.45; slapped = false; } winked = wk; hf = Math.max(0, hf - dt);
        const T = 1.45 - hf, fly = hf > 0 ? smooth01(clamp01(T / 0.36)) * (1 - smooth01(clamp01((T - 0.85) / 0.6))) : 0;
        // close to the camera there is less room beside the face
        const room = clamp01((-f.pos.z * 0.345 - 13.2) / 4.2); hang = damp(hang, lerp(10.6, 14.3, room), 4, dt); size = damp(size, lerp(0.92, 1.34, room), 4, dt);

        for (let i = 0; i < 2; i++) {
          const a = A[i], { j, s } = a, on = who === i ? 1 : 0; a.say = damp(a.say, on, 5, dt); const say = a.say * (1 - shout), k = pop(reveal, 0.12 + i * 0.16, 0.5, 1.6), inn = -s; // the arm and side nearest to the person
          const lean = clamp01((f.roll * -s - 0.10) * 7) * (1 - fly), near = a.near.step(lean, dt), hop = a.hop.step(0, dt), bob = Math.exp(-beat.phase * 4) * (0.35 + 0.65 * a.say), sit = i ? -8.6 : -9.0;
          // seat first, then the one who sits on it
          Q1.set(s * hang, sit - 3.4 * size + (1 - Math.min(1, k)) * -14, -1.6); j.seat.position.copy(Q1); j.seat.scale.setScalar(Math.max(0.001, size * clamp01(k * 1.4))); j.seat.rotation.set(0, -s * 0.28, i ? 0.015 * Math.sin(t * 40) * a.say * beat.pulse : 0.05 * Math.sin(t * 1.3)); if (!i) j.seat.position.y += 0.35 * Math.sin(t * 1.6);
          W.set(s * hang, sit + 0.35 * bob + Math.max(-0.4, hop * 0.5) + (i ? 0 : 0.35 * Math.sin(t * 1.6)) + (1 - Math.min(1, k)) * -14, -1.2); P.set(s * (hang - 1.6), -3.2 + 0.2 * Math.sin(t * 9) * lean, 0.8); W.lerp(P, clamp01(near)); if (!i) { j.seat.position.x = lerp(j.seat.position.x, W.x, clamp01(near)); j.seat.position.y = lerp(j.seat.position.y, W.y - 3.4 * size, clamp01(near)); }
          P.set(s * 4.3 * size, 19.8 + 0.4 * Math.sin(t * 8), 2.5); W.lerp(P, fly); W.x += s * Math.sin(Math.PI * fly) * 5 * (hf > 0 ? 1 : 0); a.root.position.copy(W); a.root.scale.setScalar(Math.max(0.001, size * clamp01(k * 1.4)));
          const turn = a.turn.step(-s * (0.22 + 0.34 * a.say * (1 - shout) + 0.45 * near + 0.32 * fly), dt); a.root.rotation.set(0.04 - 0.16 * shout, turn, inn * (-0.10 * near + 0.05 * Math.sin(beat.pos * Math.PI) * a.say) - s * 0.03 + wob.rz * 0.35, 'YXZ');
          const sq = 0.05 * bob - 0.015 * hop; j.body.scale.set(1 + sq, 1 - sq + 0.05 * shout, 1 + sq); j.body.rotation.set(0.05 * Math.sin(t * 1.9 + i) - 0.10 * shout, 0, 0);
          // mouths repeat the person, or talk when it is their turn
          const talk = say * (0.30 + 0.45 * Math.abs(Math.sin(t * 9.3 + i) * Math.sin(t * 4.1 + i * 2))) * (Math.sin(t * 1.1 + i) > -0.75 ? 1 : 0), mo = a.mouth.step(clamp01(Math.max(x.mouthOpen * 1.25, talk, near * 0.3)), dt), wide = 1 + 0.25 * x.smile - 0.35 * x.kiss; j.mouth.scale.set((0.72 + 0.34 * clamp01(mo)) * wide, Math.max(0.02, 1.35 * mo), 1); j.mouth.position.y = (i ? -1.0 : -0.8) - 0.35 * mo; const shut = clamp01(1 - mo * 5); j.smile.scale.set(0.95 * wide, (i ? 1.15 : 0.75) * (0.8 + 0.9 * x.smile - 1.5 * x.frown), 1).multiplyScalar(Math.max(0.001, shut));
          // eyes: at the person, at the other one, or up in despair
          const bored = (1 - a.say) * (1 - shout) * (1 - near) * (1 - fly), roll = Math.sin(t * 0.9 + i * 2) > 0.35 ? 1 : 0, ex = lerp(-s * 0.5 + (fly > 0.3 ? -s * 0.2 : 0), s * 0.35 * Math.sin(t * 0.8), bored), ey = lerp(-0.12, 0.42 * roll, bored) + 0.3 * near; for (const e of ['eyeL', 'eyeR'] as const) j[e].rotation.set(-ey, ex, 0, 'YXZ');
          a.blink -= dt; if (a.blink < -0.15) a.blink = 1.3 + Math.random() * 2.8; const bl = a.blink < 0 ? Math.sin((-a.blink / 0.15) * Math.PI) : 0, lid = a.lid.step(clamp01((i ? 0.30 : 0.40) + 0.22 * bored - 0.42 * shout - 0.3 * x.browUp - 0.25 * fly + 0.12 * x.squint), dt), wkL = hf > 0 && T > 0.4 ? 0.8 : 0; j.lidL.rotation.x = lerp(-1.3, 0.72, clamp01(Math.max(lid, bl, i ? wkL : 0))); j.lidR.rotation.x = lerp(-1.3, 0.72, clamp01(Math.max(lid, bl, i ? 0 : wkL))); if (i) { j.lidL.rotation.z = -0.28 * (1 - shout); j.lidR.rotation.z = 0.28 * (1 - shout); }
          const bu = 0.35 * x.browUp + 0.4 * shout + 0.12 * bob; j.browL.position.y = (i ? 2.15 : 2.1) + bu; j.browR.position.y = j.browL.position.y + 0.28 * say; j.browL.rotation.z = i ? 0.42 - 0.75 * shout : -0.18 - 0.2 * shout; j.browR.rotation.z = i ? -0.42 + 0.75 * shout : 0.18 + 0.2 * shout;
          // arms: the outer one plays, the inner one explains
          const jab = Math.max(0, Math.sin(beat.pos * Math.PI)) * say, hiIn = Math.max(shout * 2.3, fly * 2.2, near * 1.75, say * (1.35 + 0.45 * jab)), io = a.armI.step(hiIn, dt), oo = a.armO.step(Math.max(shout * 2.3, 0.55 + 0.25 * fly), dt), wv = shout * 0.35 * Math.sin(t * 24 + i), strum = (0.35 * say + 0.12) * Math.sin(beat.pos * TAU) * (1 - shout);
          const I = inn > 0 ? 'armL' : 'armR', O = inn > 0 ? 'armR' : 'armL', slap = hf > 0 && T > 0.36 && T < 0.62 ? Math.sin(((T - 0.36) / 0.26) * Math.PI) * 0.7 : 0; j[I].rotation.set(-0.55 - 0.45 * near + 0.35 * (1 - clamp01(io)) - 0.3 * fly, 0, inn * (io + wv - slap * 0.5), 'ZXY'); j[O].rotation.set(-1.05 + strum + 0.75 * shout, 0, -inn * (oo - 0.75 * (1 - shout) + wv), 'ZXY');
          const kick = Math.sin(beat.pos * Math.PI + i) * 0.35 * (0.3 + a.say); j.legL.rotation.set(-0.1 + kick + 0.5 * fly - 0.5 * shout, 0, 0); j.legR.rotation.set(-0.1 - kick + 0.5 * fly - 0.5 * shout, 0, 0);
          const fl = Math.max(fly, clamp01(near), shout * 0.8, (1 - Math.min(1, k)) * 1), beatW = Math.sin(t * (12 + 16 * fl)); j.wingL.rotation.set(0, -0.35 - 0.55 * beatW * (0.12 + fl), 0.1 * beatW * fl); j.wingR.rotation.set(0, 0.35 + 0.55 * beatW * (0.12 + fl), -0.1 * beatW * fl); if (i) j.extra.rotation.set(0.1 * Math.sin(t * 2.2), 0.35 * Math.sin(t * 1.7) + 0.3 * wob.rz, 0.12 * Math.sin(t * 2.6)); else j.extra.rotation.set(0.10 * Math.sin(t * 1.4) - wob.rx * 0.8, 0, 0.16 + 0.07 * Math.sin(t * 1.9) + wob.rz * 0.8 + 0.05 * hop);
          j.shout.scale.setScalar(Math.max(0.001, shout * (0.95 + 0.12 * Math.sin(t * 30)))); a.mesh.visible = reveal > 0.12 + i * 0.16; alls[i].updateMatrixWorld(true);
        }
        // the instruments: in the hands of their owner, or of the other one
        for (let i = 0; i < 2; i++) {
          const g = A[i].j.prop, h = HOLD[i], k = sw, own = A[i], oth = A[1 - i]; const at = (a: Adviser, m: number, o: THREE.Vector3) => { o.copy(h.p); o.x *= m; return o.applyMatrix4(a.root.matrixWorld); }; at(own, 1, H[0]); at(oth, -1, H[1]); g.position.copy(H[0]).lerp(H[1], clamp01(k)); g.position.y += arc * (i ? 30 : 24); g.position.z += arc * (i ? 2 : -5) - 4.6 * fly; g.position.x += lerp(own.s, oth.s, clamp01(k)) * 3.4 * fly; const r = own.root.rotation, r2 = oth.root.rotation, b = 1 - clamp01(k); E.set(h.r.x + lerp(r2.x, r.x, b), h.r.y + lerp(r2.y, r.y, b), (h.r.z + (i ? 0.05 * Math.sin(beat.pos * TAU) * own.say : 0)) + arc * 6.283 * (i ? 1 : -1) + shout * (i ? 0.25 : -0.1) + lerp(r2.z, r.z, b), 'YXZ'); g.quaternion.setFromEuler(E); g.scale.setScalar(Math.max(0.001, h.s * lerp(oth.root.scale.x, own.root.scale.x, b))); g.updateMatrixWorld(true);
        }

        // the person's halo: slides, hooks on the horn, is put back, slides again; a smile helps for a while
        const bar = (beat.pos % 8) / 8, want = fly > 0.05 || hf > 0 ? 1 : x.smile > 0.45 ? 0 : bar < 0.2 ? 0 : smooth01((bar - 0.22) / 0.34), hs = haloS.step(want, dt), ph = pop(reveal, 0.35, 0.45, 1.6), horn = pop(reveal, 0.55, 0.4, 2.4), hk = hornS.step(0, dt), hy = haloY.step(beat.pulse * 0.5 * (1 - clamp01(hs)) + shout * 1.4, dt); spinH += dt * (0.5 + 5 * clamp01(hs) * (0.35 + x.frown + x.browDown));
        hj[0].position.set(5.3, 13.0, 1.2); hj[0].rotation.set(0.12 + hk * 0.02, 0, -0.42 + hk * 0.03 + wob.rz * 0.1); hj[0].scale.set(Math.max(0.001, Math.min(1.15, horn)), Math.max(0.001, horn), Math.max(0.001, Math.min(1.15, horn)));
        const q = Math.max(-0.05, hs), dip = Math.sin(Math.PI * clamp01(q)) * 1.5; hj[1].position.set(lerp(0, 9.0, q) + wob.rz * 2, lerp(18.8 + hy + 0.35 * Math.sin(t * 1.7), 13.6, q) + dip * 0.5 + (1 - Math.min(1, ph)) * 10, lerp(-1.5, 1.6, q)); hj[1].rotation.set(0.22 + wob.rx * 0.8 + 0.05 * Math.sin(t * 1.3), 0, lerp(0.05 * Math.sin(t * 1.1), -0.95 + 0.10 * Math.sin(t * 5.2) * Math.max(0, 1 - Math.abs(bar - 0.62) * 5), q) + wob.rz * 0.7, 'ZXY'); hj[1].rotateY(spinH); hj[1].scale.setScalar(Math.max(0.001, ph)); hroot.updateMatrixWorld(true); halo.visible = shine.visible = reveal > 0.35; shine.matrix.copy(hj[1].matrixWorld); shine.matrixWorldNeedsUpdate = true; (shine.material as THREE.ShaderMaterial).uniforms.uK.value = (0.22 + 0.12 * beat.pulse + 0.22 * x.smile + 0.12 * uGood.value) * reveal;

        // whose turn it is colours the room; a shout from both splits it
        const calm = 0.30; uGood.value = damp(uGood.value, lerp(calm + 0.45 * A[0].say, 1.45, shout) * (0.9 + 0.2 * beat.pulse), 9, dt); uBad.value = damp(uBad.value, lerp(calm + 0.45 * A[1].say, 1.45, shout) * (0.9 + 0.2 * beat.pulse), 9, dt);

        // notes and bolts, a slap, sound waves
        const seat = (i: number, o: THREE.Vector3) => o.copy(A[i].root.position).applyQuaternion(torso.parent ? torso.parent.quaternion : Q.identity()).add(torso.parent ? W.copy(torso.parent.position).sub(f.pos) : W.set(0, 0, 0));
        for (let i = 0; i < 2; i++) { const e = Math.max(A[i].say, shout * 1.4) * reveal, s = A[i].s; if (Math.random() < dt * detail * (3.5 + 5 * shout) * e) { seat(i, P); const good = (i === 0) !== (sw > 0.5); bits.emit({ x: P.x + s * (Math.random() * 2) - s * 1.5, y: P.y + 4.5, z: P.z + 3, vx: s * (1 + Math.random() * 3) - s * 3, vy: 7 + Math.random() * 6, life: 1.3 + Math.random() * 0.6, s0: 2.2 + Math.random() * 1.0, s1: 2.8, frame: good ? 0 : 1, sway: good ? 5 : 1, drag: 0.6, rot: (Math.random() - 0.5) * 0.7, vr: good ? 0.4 : 0, ...(good ? { r: 1, g: 0.86, b: 0.42 } : { r: 1, g: 0.32, b: 0.14 }) }); }
          if (Math.random() < dt * detail * 10 * (0.4 + e)) { seat(i, P); glow.emit({ x: P.x + (Math.random() - 0.5) * 8, y: P.y - 3 + Math.random() * 7, z: P.z + (Math.random() - 0.5) * 5, vx: (Math.random() - 0.5) * 4, vy: i ? 8 + Math.random() * 10 : 2 + Math.random() * 3, life: 0.7 + Math.random() * 0.8, s0: i ? 0.55 : 0.8, s1: 0.15, frame: 4, sway: 4, ...(i ? { r: 1, g: 0.42, b: 0.1 } : { r: 1, g: 0.9, b: 0.6 }) }); }
          if (open && shoutT > 0.02 && Math.random() < dt * 11 * detail) { seat(i, P); bits.emit({ x: P.x - s * 3.4, y: P.y - 0.8, z: P.z + 3.4, vx: -s * 12, vy: 4, life: 0.4, s0: 1.6, s1: 4.6, frame: 3, rot: s > 0 ? Math.PI : 0, a: 0.85, ...(i ? { r: 1, g: 0.35, b: 0.15 } : { r: 1, g: 0.88, b: 0.5 }) }); }
          if (A[i].near.x > 0.6 && Math.random() < dt * 5) { seat(i, P); bits.emit({ x: P.x - s * 2.6, y: P.y + 0.8, z: P.z + 3.4, vx: -s * 5, vy: 1.5, life: 0.5, s0: 0.9, s1: 1.9, frame: 3, rot: s > 0 ? Math.PI : 0, a: 0.9, r: 1, g: 0.97, b: 0.9 }); } }
        if (hf > 0 && !slapped && T > 0.46) { slapped = true; W.set(0, 23, 5).applyQuaternion(f.quat); for (let i = 0; i < 26 * detail + 6; i++) { const a = Math.random() * TAU, v = 14 + Math.random() * 34, b = i % 2; bits.emit({ x: W.x, y: W.y, z: W.z, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: Math.random() * 10, life: 0.6 + Math.random() * 0.6, s0: 0.9 + Math.random() * 1.5, s1: 0.3, frame: 2, drag: 2.2, gravity: 26, rot: Math.random() * 6, vr: Math.random() * 8 - 4, ...(b ? { r: 1, g: 0.84, b: 0.36 } : { r: 1, g: 0.34, b: 0.16 }) }); } glow.emit({ x: W.x, y: W.y, z: W.z + 1, life: 0.35, s0: 7, s1: 22, frame: 4, r: 1, g: 0.85, b: 0.6 }); haloY.kick(14); }
        bits.opacity = glow.opacity = reveal; bits.update(dt); glow.update(dt);
      },
      dispose() { for (const g of [head, torso, air]) g.traverse((o) => { const w = o as THREE.Mesh; w.geometry?.dispose(); (w.material as THREE.Material | undefined)?.dispose(); }); sprT.dispose(); paint.dispose(); split.dispose(); },
    };
  },
};
export default def;
