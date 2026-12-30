import { THREE, V, mat, ball, plate, put, noise3, onHead, taperTube, canvasTexture, patch, fuzz, Particles, FacePaint, Overlay, Spring, Wobble, mark, pop, clamp01, damp, lerp, smooth01, softDot, TAU, EYE_L, EYE_R, type VibeDef } from '../kit/index.ts';

/** Beehive Updo: a towering sixties hairdo that is a real hive: straw coils, honey over the hairline, and bees who take care of the styling. */

const pics = new Map<string, THREE.Texture>();
/** Pictures are drawn once and shared by all instances. */
const pic = (id: string, make: () => THREE.Texture) => { let t = pics.get(id); if (!t) pics.set(id, (t = make())); return t; };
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
/** The tower sways: everything on it bends by the same rule, in the shaders and here. */
const uBend = () => ({ value: new THREE.Vector2() }), BEND = 'uniform vec2 uBend; vec3 sway(vec3 p){ float h=max(0.0,p.y-8.0); float k=h*h*0.012+h*0.10; return p+vec3(uBend.x*k,-0.5*(uBend.x*uBend.x+uBend.y*uBend.y)*k,uBend.y*k); }\n';
const bendIt = (p: THREE.Vector3, b: THREE.Vector2) => { const h = Math.max(0, p.y - 8), k = h * h * 0.012 + h * 0.10; p.x += b.x * k; p.z += b.y * k; return p; };
/** Many small parts in one draw call; each vertex has a colour, roughness, metalness, own light and a joint (an Object3D that may move). */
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
    g.dispose(); return this;
  }
  mesh(joints: THREE.Object3D[], bend: THREE.IUniform, o: THREE.MeshStandardMaterialParameters = {}) {
    const g = new THREE.BufferGeometry(), f = (a: number[], n = 3) => new THREE.Float32BufferAttribute(a, n);
    g.setAttribute('position', f(this.pos)); g.setAttribute('normal', f(this.nor)); g.setAttribute('color', f(this.col)); g.setAttribute('aux', f(this.aux, 4)); g.setIndex(this.idx);
    const m = patch(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, ...o }), 'bagb' + joints.length, (s) => {
      s.uniforms.uJ = { value: joints.map((j) => j.matrixWorld) }; s.uniforms.uBend = bend;
      s.vertexShader = `attribute vec4 aux; varying vec3 vRM; uniform mat4 uJ[${joints.length}];\n${BEND}` + s.vertexShader.replace('#include <beginnormal_vertex>', 'mat4 jm=uJ[int(aux.x+0.5)]; vec3 objectNormal=mat3(jm)*normal;').replace('#include <begin_vertex>', 'vec3 transformed=sway((jm*vec4(position,1.0)).xyz); vRM=aux.yzw;');
      s.fragmentShader = 'varying vec3 vRM;\n' + s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor=vRM.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vRM.y;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=diffuseColor.rgb*vRM.z;');
    });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; return mesh;
  }
}
/** Piecewise smooth curve through [x, y] points. */
const curve = (pts: number[][]) => (x: number) => { let i = 0; while (i < pts.length - 2 && x > pts[i + 1][0]) i++; const [a, b] = [pts[i], pts[i + 1]], q = pts[Math.max(0, i - 1)], r = pts[Math.min(pts.length - 1, i + 2)], h = b[0] - a[0], t = clamp01((x - a[0]) / h), m0 = ((b[1] - q[1]) / Math.max(0.01, b[0] - q[0])) * h, m1 = ((r[1] - a[1]) / Math.max(0.01, r[0] - a[0])) * h; return a[1] * (1 + 2 * t) * (1 - t) ** 2 + m0 * t * (1 - t) ** 2 + b[1] * t * t * (3 - 2 * t) + m1 * t * t * (t - 1); };

// ---------------------------------------------------------------- the tower
const TOP = 26.6, COILS = 11, edgeY = (a: number) => { const s = Math.abs(a); return s < 0.9 ? 8.0 - 0.5 * (s / 0.9) ** 2 : s < 1.5 ? lerp(7.5, 1.6, smooth01((s - 0.9) / 0.6)) : lerp(1.6, -3.4, smooth01((s - 1.5) / 1.1)); };
const RX = curve([[-4, 7.6], [1, 9.6], [5, 10.4], [9, 10.9], [13, 11.2], [17, 10.4], [21, 8.4], [24.4, 5.2], [26, 2.4], [TOP, 0.01]]), RF = curve([[-4, 7], [5, 8.8], [8, 8.7], [11, 9.9], [14, 10.4], [17, 9.9], [21, 8.0], [24.4, 5.0], [26, 2.3], [TOP, 0.01]]), RB = curve([[-4, 9.2], [1, 11.4], [6, 12.4], [12, 12.6], [17, 11.4], [21, 9.2], [24.4, 5.6], [26, 2.5], [TOP, 0.01]]);
/** Point on the tower: a = angle (0 front), k = 0 at the hairline, 1 at the tip, out = cm off the surface. */
function tower(a: number, k: number, out: number, o: THREE.Vector3) {
  const y = lerp(edgeY(a), TOP, k), s = Math.sin(a), c = Math.cos(a), dome = smooth01((y - 19) / 7); return o.set(s * (RX(y) + out * (1 - dome * 0.6)), y + out * dome * 0.8, c * ((c > 0 ? RF(y) : RB(y)) + out * (1 - dome * 0.6)) - 3 - 0.05 * Math.max(0, y - 12));
}
const coil = (k: number) => { const f = ((k * COILS) % 1) * 2 - 1; return Math.sqrt(Math.max(0, 1 - f * f)); };
/** Straw rope: long fibres with a twist, wound with a flat strip every few centimetres. Tiles sideways; one coil high. */
const strawPic = (linear: boolean) => canvasTexture(512, 128, (c, w, h) => {
  c.fillStyle = linear ? '#6a6a6a' : '#f0ba50'; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 1500; i++) { const x = (i * 97.3) % w, y = (i * 41.7) % h, l = 40 + ((i * 13) % 90), g = (i * 7919) % 100; c.strokeStyle = linear ? `rgba(${60 + g * 1.7},${60 + g * 1.7},${60 + g * 1.7},0.55)` : ['rgba(255,221,140,0.55)', 'rgba(170,104,28,0.42)', 'rgba(244,184,84,0.6)', 'rgba(255,238,184,0.42)', 'rgba(120,66,14,0.32)'][i % 5]; c.lineWidth = 1 + (g % 3) * 0.7; for (const o of [0, -w]) { c.beginPath(); c.moveTo(x + o, y); c.quadraticCurveTo(x + o + l / 2, y + 5, x + o + l, y + 14); c.stroke(); } }
  for (let i = 0; i < 4; i++) { const x = i * 128 + 40; for (const [d, ww, col] of linear ? [[0, 26, '#1e1e1e'], [0, 20, '#e8e8e8']] as const : [[1, 28, 'rgba(70,34,6,0.75)'], [0, 21, '#c8842f'], [-5, 4, 'rgba(255,214,140,0.6)'], [5, 3, 'rgba(90,46,10,0.5)']] as const) { c.strokeStyle = col as string; c.lineWidth = ww as number; c.beginPath(); c.moveTo(x + (d as number) - 16, h + 6); c.quadraticCurveTo(x + (d as number), h / 2, x + (d as number) + 20, -6); c.stroke(); } }
}, { linear, repeat: [1, 1] });

// ---------------------------------------------------------------- bees
/** One bee looking along +z, about 2.4 cm long; `lash` gives long eyelashes. Calls add(geometry, colour, roughness). */
function bee(add: (g: THREE.BufferGeometry, ink: Ink, rough: number, glow?: number) => void, fine: number) {
  const fur = C('#ffc21f'), dark = C('#2a1509'), pale = C('#ffe79a');
  add(put(ball(1, fine), 0, 0, -0.35, 0, 0, 0, [0.86, 0.82, 1.12]), (c, _u, _v, p) => { const z = -(p.z + 0.35 - 0.5); c.copy(fur); const f = Math.sin(z * 4.6 - 0.7); if (z > 0.1 && f > 0) c.copy(dark); else if (z > 0.1) c.lerp(pale, 0.2); if (p.z < -1.25) c.copy(dark); }, 0.8);
  add(put(ball(1, fine - 1), 0, 0.10, 0.40, 0, 0, 0, [0.82, 0.80, 0.62]), (c, _u, _v, p, n) => { c.copy(fur).lerp(pale, clamp01(n.y) * 0.6 + 0.15 * Math.sin(p.x * 14 + p.y * 9)); }, 0.95);
  add(put(ball(1, fine - 1), 0, 0.12, 0.98, 0, 0, 0, [0.68, 0.64, 0.52]), (c, _u, _v, p) => { c.copy(p.y > 0.42 ? dark : C('#ffd253')); }, 0.7);
  for (const s of [-1, 1]) {
    add(put(ball(1, fine - 1), s * 0.32, 0.22, 1.36, 0, s * 0.35, 0, [0.22, 0.29, 0.14]), '#150a08', 0.06); add(put(ball(0.085, 0), s * 0.32 + 0.07, 0.33, 1.49), '#ffffff', 0.1, 0.8); add(put(ball(1, fine - 2), s * 0.46, -0.10, 1.28, 0, s * 0.5, 0, [0.13, 0.08, 0.05]), '#ff8f7a', 0.7, 0.1);
    add(taperTube([V(s * 0.2, 0.62, 1.15), V(s * 0.36, 1.0, 1.45), V(s * 0.52, 1.12, 1.72)], (k) => 0.045 + (k > 0.8 ? 0.05 : 0), 6, 4), dark, 0.6);
    for (const z of [0.62, 0.3, 0.0]) add(taperTube([V(s * 0.55, -0.45, z), V(s * 0.82, -0.78, z + 0.08), V(s * 0.72, -1.05, z + 0.16)], () => 0.055, 4, 3), dark, 0.6);
  }
  add(taperTube([V(-0.13, -0.06, 1.47), V(0, -0.14, 1.5), V(0.13, -0.06, 1.47)], () => 0.028, 6, 3), dark, 0.6); add(put(new THREE.ConeGeometry(0.1, 0.4, 5), 0, 0, -1.6, -Math.PI / 2, 0, 0), dark, 0.4);
}
const wingShape = () => plate((s) => { s.moveTo(0, -0.12); s.quadraticCurveTo(0.9, -0.35, 1.7, 0.2); s.quadraticCurveTo(2.0, 0.75, 1.3, 0.85); s.quadraticCurveTo(0.4, 0.7, 0, 0.12); }, 0.02, 0, 5);
const airPic = () => canvasTexture(256, 256, (c) => {
  const puff = (x: number, y: number, r: number, a: number) => { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(255,255,255,${a})`); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); };
  for (let i = 0; i < 22; i++) { const a = i * 2.4, r = 34 * Math.sqrt(i / 22); puff(64 + Math.cos(a) * r, 64 + Math.sin(a) * r, 24, 0.32); }
  c.fillStyle = '#fff'; c.beginPath(); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, r = i % 2 ? 8 : 52; c[i ? 'lineTo' : 'moveTo'](192 + Math.sin(a) * r, 64 + Math.cos(a) * r); } c.fill();
  c.save(); c.translate(64, 192); c.beginPath(); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; c[i ? 'lineTo' : 'moveTo'](Math.sin(a) * 50, Math.cos(a) * 50); } c.closePath(); c.fillStyle = '#ffb21f'; c.fill(); c.strokeStyle = '#fff0b8'; c.lineWidth = 9; c.stroke(); c.restore();
  c.fillStyle = '#fff'; c.beginPath(); c.ellipse(192, 192, 26, 52, 0.4, 0, TAU); c.fill(); c.fillStyle = 'rgba(240,200,120,0.6)'; c.beginPath(); c.ellipse(188, 214, 14, 24, 0.4, 0, TAU); c.fill();
});

const def: VibeDef = {
  id: 'hive',
  colors: ['#e89a16', '#ffe9a8'],
  create({ rnd, detail }) {
    const head = new THREE.Group(), air = new THREE.Group(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = V(), P = V(), q = V(), v = V(), bend = uBend(), uTm = { value: 0 };

    // --- the tower of straw
    const RN = COILS * 6, straw = pic('straw', () => strawPic(false)), strawB = pic('strawb', () => strawPic(true)); for (const x of [straw, strawB]) x.wrapS = x.wrapT = THREE.RepeatWrapping;
    const hiveG = grid(56, RN, (u, w, o) => { const a = u * TAU - Math.PI, k = Math.min(0.9995, w), r = coil(k); tower(a, k, -0.55 + 0.95 * r + 0.10 * noise3(a * 3, k * 14, 2), o); }, true);
    { const n = hiveG.attributes.position.count, uv = hiveG.attributes.uv, col = new Float32Array(n * 3), c = new THREE.Color(), a0 = C('#ffd873'), a1 = C('#94540f'), a2 = C('#fff0b0'); for (let i = 0; i < n; i++) { const w = uv.getY(i), u = uv.getX(i), r = coil(Math.min(0.9995, w)),  ci = Math.floor(w * COILS); c.copy(a1).lerp(a0, smooth01(r * 1.15)).lerp(a2, 0.35 * clamp01(r - 0.6) * 2.2 * (0.6 + 0.4 * Math.sin(ci * 2.1))).multiplyScalar(lerp(0.78, 1.0, smooth01(w * 6))); c.toArray(col, i * 3); uv.setXY(i, u * 5 + ci * 0.37, w * COILS); } hiveG.setAttribute('color', new THREE.BufferAttribute(col, 3)); }
    const strawM = patch(fuzz(mat.std({ map: straw, bumpMap: strawB, bumpScale: 2.6, vertexColors: true, roughness: 0.62, envMapIntensity: 0.7, side: THREE.DoubleSide }), 0.35), 'sway', (s) => { s.uniforms.uBend = bend; s.vertexShader = BEND + s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed=sway(position);'); });
    const hive = new THREE.Group(); hive.add(new THREE.Mesh(hiveG, strawM)); head.add(hive);

    // --- everything on it: ribbon and bow, two flipped curls, door, honeycomb, daisies
    const names = ['hive', 'bow', 'curlL', 'curlR', 'd0', 'd1', 'd2', 'd3', 'd4', 'd5'], J = Object.fromEntries(names.map((n) => [n, new THREE.Group()])) as Record<string, THREE.Group>, id = (n: string) => names.indexOf(n), rootJ = new THREE.Group(); rootJ.add(...names.map((n) => J[n])); const deco = new Bag(), curls: [THREE.Mesh, THREE.Group][] = [];
    const teal = C('#12b0ad'), tealD = C('#087a80'), mint = C('#b8f2e6'), kAt = (a: number, y: number) => clamp01((y - edgeY(a)) / (TOP - edgeY(a)));
    const frame = (a: number, k: number, out: number) => { const o = tower(a, k, out, V()), n = tower(a, k, out + 1, V()).sub(o).normalize(), x = V(0, 1, 0).cross(n).normalize(); return new THREE.Matrix4().makeBasis(x, n.clone().cross(x), n).setPosition(o); };
    deco.add(grid(100, 6, (u, w, o) => { const a = u * TAU - Math.PI, k = lerp(0.135, 0.262, w); tower(a, k, 0.72 - 0.34 * Math.abs(w * 2 - 1) ** 3 + 0.05 * Math.sin(a * 23 + w * 5), o); }, true), (c, _u, w) => { c.copy(teal).lerp(tealD, 0.5 * Math.abs(w * 2 - 1) ** 2); if (w < 0.1 || w > 0.9) c.copy(mint); }, 0, 0.36);
    { // the bow: two loops, two ends, a knot
      const fr = frame(-0.86, 0.205, 1.0), j = id('bow'), shade = (c: THREE.Color, k: number, e: number) => { c.copy(teal).lerp(tealD, 0.65 * (1 - k)); if (e > 0.82) c.copy(mint); }; J.bow.applyMatrix4(fr);
      for (const s of [-1, 1]) { deco.add(put(grid(4, 22, (u, w, o) => { const f = w * TAU, t = (1 - Math.cos(f)) / 2, y = (u - 0.5) * lerp(1.1, 3.3, Math.pow(t, 0.8)); o.set(s * 3.9 * Math.pow(t, 0.8), y + 0.35 * t, 0.95 * Math.sin(f) * Math.pow(t, 0.4) + 0.3); }), 0, 0, 0, 0, 0, s * 0.22), (c, u, w) => shade(c, (1 - Math.cos(w * TAU)) / 2, Math.abs(u * 2 - 1)), j, 0.36);
        deco.add(grid(4, 10, (u, w, o) => { o.set(s * (0.3 + w * 2.0) + (u - 0.5) * lerp(0.8, 2.0, w), -w * 4.6 - (w > 0.95 ? -0.7 * (1 - Math.abs(u * 2 - 1)) : 0), 0.3 * Math.sin(w * 5) + 0.1); }), (c, u, w) => shade(c, 0.4 + w * 0.6, Math.abs(u * 2 - 1)), j, 0.36); }
      deco.add(put(ball(1, 3), 0, 0, 0.55, 0, 0, 0, [0.78, 0.92, 0.6]), teal, j, 0.36);
    }
    // flipped curls beside the cheeks: twisted straw, thinner towards the tip
    for (const [n, s] of [['L', 1], ['R', -1]] as const) {
      const pts = [[9.3, 8.5, -0.6], [10.6, 4.4, 0.2], [10.7, -0.8, 0.9], [10.2, -5.0, 1.6], [10.9, -8.3, 2.3], [13.0, -9.1, 2.9], [14.3, -7.2, 3.1], [13.4, -5.6, 3.0]].map(([x, y, z]) => V(s * x, y, z)), cv = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), nu = 36, ns = 12, fr = cv.computeFrenetFrames(nu, false);
      const cg = grid(ns, nu, (u, w, o) => { const i = Math.round(w * nu), a = u * TAU, r = (w < 0.1 ? lerp(1.1, 1.75, w / 0.1) : lerp(1.75, 0.55, Math.pow((w - 0.1) / 0.9, 1.3))) * (w > 0.94 ? Math.sqrt(Math.max(0.02, 1 - ((w - 0.94) / 0.06) ** 2)) : 1) * (1 + 0.13 * Math.abs(Math.sin(a * 1.5 + w * 21 * s)) - 0.06); cv.getPointAt(w, o); o.addScaledVector(fr.normals[i], Math.cos(a) * r).addScaledVector(fr.binormals[i], Math.sin(a) * r); }, true), cu = cg.attributes.uv, cc = new Float32Array(cu.count * 3), ct = new THREE.Color();
      for (let i = 0; i < cu.count; i++) { const u = cu.getX(i), w = cu.getY(i), f = Math.abs(Math.sin(u * TAU * 1.5 + w * 21 * s)); ct.copy(C('#94540f')).lerp(C('#ffdf86'), smooth01(f * 1.6)).toArray(cc, i * 3); cu.setXY(i, w * 1.9, u * 2 + w * 3.3 * s); } // the fibres run along the curl
      cg.setAttribute('color', new THREE.BufferAttribute(cc, 3)); const cm = new THREE.Mesh(cg, strawM); cm.matrixAutoUpdate = false; curls.push([cm, J['curl' + n]]); head.add(cm);
      const tq = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), cv.getTangentAt(0.55)); deco.add(new THREE.TorusGeometry(1.38, 0.36, 6, 18).applyMatrix4(new THREE.Matrix4().compose(cv.getPointAt(0.55), tq, V(1, 1, 1))), teal, id('curl' + n), 0.36);
    }
    // the door, with a rope round it and a little wooden step
    const HA = 0.16, HK = kAt(HA, 18.0), hf = frame(HA, HK, 0.42), onDoor = (g: THREE.BufferGeometry) => g.applyMatrix4(hf);
    deco.add(onDoor(put(new THREE.CircleGeometry(2.0, 28), 0, 0, 0.02, 0, 0, 0, [1, 1.08, 1])), (c, _u, _v, p) => { c.copy(C('#1c0b04')).lerp(C('#5a2a0a'), clamp01((17.0 - p.y) * 0.5)); }, 0, 0.9).add(onDoor(put(new THREE.TorusGeometry(2.1, 0.44, 8, 34), 0, 0, 0.1, 0, 0, 0, [1, 1.08, 1])), (c, u, w) => { c.copy(C('#c47a26')).lerp(C('#7a3f0e'), 0.5 + 0.5 * Math.sin(u * TAU * 14 + w * TAU)); void w; }, 0, 0.6).add(onDoor(put(plate((s) => { s.moveTo(-2.1, 0); s.quadraticCurveTo(0, 2.9, 2.1, 0); s.closePath(); }, 0.35, 0.1, 10, 1), 0, -2.15, 0.1, Math.PI / 2 + 0.12, 0, 0)), (c, _u, _v, p) => { c.copy(C('#a8622a')).lerp(C('#d89a52'), 0.5 + 0.5 * Math.sin(p.x * 5 + p.z * 1.3)); }, 0, 0.7);
    // a piece of open comb
    const cf = frame(-0.62, kAt(-0.62, 17.6), 0.25), hexR = 0.86; deco.add(put(ball(1, 3), -0.45, 0, -0.35, 0, 0, 0, [2.7, 3.3, 0.9]).applyMatrix4(cf), '#8f4c0c', 0, 0.6);
    [[0, 0], [1, 0], [-1, 0], [0, 1], [1, 1], [0, -1], [1, -1], [-1, 1], [0, 2], [-1, -1], [1, 2], [0, -2]].forEach(([i, j], n) => { const x = (i + (Math.abs(j) % 2) * 0.5 - 0.35) * hexR * 1.76, y = j * hexR * 1.53, sh = new THREE.Shape(), ho = new THREE.Path(); for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU; sh[k ? 'lineTo' : 'moveTo'](Math.sin(a) * hexR, Math.cos(a) * hexR); ho[k ? 'lineTo' : 'moveTo'](Math.sin(a) * hexR * 0.74, Math.cos(a) * hexR * 0.74); } ho.closePath(); sh.holes.push(ho);
      deco.add(put(new THREE.ExtrudeGeometry(sh, { depth: 0.55, bevelEnabled: false }), x, y, 0.35 - 0.06 * Math.hypot(x, y)).applyMatrix4(cf), '#ffc24a', 0, 0.45, 0, 0.12); deco.add(put(new THREE.CircleGeometry(hexR * 0.8, 6), x, y, (n % 4 === 1 ? 0.45 : 0.78) - 0.06 * Math.hypot(x, y), 0, 0, Math.PI / 6).applyMatrix4(cf), n % 4 === 1 ? '#6b3206' : '#ff9a0c', 0, 0.06, 0, n % 4 === 1 ? 0 : 0.35); });
    // daisies
    const spots = [[0.98, 0.20, 1.7], [0.62, 0.23, 1.2], [-1.35, 0.33, 1.25], [0.72, 0.62, 1.35], [-0.42, 0.77, 1.15], [0.35, 0.80, 0.9]] as const;
    spots.forEach(([a, k, r], i) => { const g = J['d' + i]; g.applyMatrix4(frame(a, k, 0.95)); g.userData.q = g.quaternion.clone(); const j = id('d' + i); for (let p = 0; p < 11; p++) for (const lay of [0]) deco.add(put(grid(2, 5, (u, w, o) => { const x = u * 2 - 1, W = 0.26 * Math.pow(Math.sin(Math.PI * (0.12 + 0.8 * w)), 0.7); o.set(x * W * r, (0.2 + w * 0.95) * r, (0.16 * Math.sin(w * 2.6) - 0.12 * w * w - 0.05 * x * x + lay) * r); }), 0, 0, (p % 2) * 0.05, 0, 0, (p / 11) * TAU), (c, _u, w) => { c.copy(C('#ffffff')).lerp(C('#f7dfa8'), clamp01(0.5 - w) * 1.2); }, j, 0.7, 0, 0.12);
      deco.add(put(ball(1, 2), 0, 0, 0.1 * r, 0, 0, 0, [0.36 * r, 0.36 * r, 0.22 * r]), (c, _u, _v, p) => { c.copy(C('#ff9f10')).lerp(C('#ffd23a'), clamp01(p.z * 3)); }, j, 0.8, 0, 0.15); });
    const decoM = deco.mesh(names.map((n) => J[n]), bend, { envMapIntensity: 1 }); head.add(decoM);

    // --- honey: a thick glossy sheet with drops, over the hairline and out of the door
    const tips: THREE.Vector3[] = [], sheet = (a0: number, a1: number, nu: number, yTop: (a: number) => number, base: (a: number) => number, drips: number[][], thick: number) => {
      const len = (a: number) => drips.reduce((m, [c, l, w]) => Math.max(m, l * Math.exp(-(((a - c) / w) ** 4))), 0);
      for (const [c, l] of drips) { const y = base(c) - l; if (l > 1.4 && Math.abs(c) > 0.8) { onSkin(c, y, 0.4, q); /* only the outer ones let go of drops, so that none runs over the nose or mouth */ tips.push(q.clone()); } }
      return grid(nu, 11, (u, w, o) => { const a = lerp(a1, a0, u), side = clamp01(Math.min(a - a0, a1 - a) / 0.10), y0 = yTop(a), y1 = lerp(y0 - 0.1, base(a) - len(a), Math.pow(side, 0.6)), k = 1 - Math.pow(1 - w, 1.25), y = lerp(y0, y1, k), s = (y - y1), l = len(a), belly = 1 + 0.75 * Math.exp(-(((s - 0.45) / 0.45) ** 2)) * clamp01(l * 0.8); onSkin(a, y, thick * belly * Math.pow(clamp01(Math.min(s / 0.55, (y0 - y) / 0.5 + 0.0)), 0.5) * Math.sqrt(side) + 0.03, o); });
    };
    /** On the tower above its edge, on the forehead below it. */
    function onSkin(a: number, y: number, out: number, o: THREE.Vector3) { const e = edgeY(a); if (y > e) return tower(a, (y - e) / (TOP - e), 0.36 + out, o); const t = tower(a, 0, 0.36 + out, V()), k = smooth01((e - y) / 0.9); onHead(a, Math.asin(Math.max(-0.4, Math.min(0.98, (y - 3.2) / (10.9 + 0.35 + out)))), 0.35 + out, o); return o.set(lerp(t.x, o.x, k), y, lerp(t.z, o.z, k)); }
    const honeyA = sheet(-1.30, 1.30, 132, (a) => edgeY(a) + 1.7 + 0.35 * Math.sin(a * 7), (a) => edgeY(a) - 0.45 + 0.12 * Math.sin(a * 13), [[-1.12, 2.2, 0.075], [-0.86, 0.8, 0.07], [-0.62, 2.7, 0.085], [-0.34, 0.9, 0.07], [-0.10, 1.7, 0.08], [0.16, 0.6, 0.08], [0.42, 2.3, 0.085], [0.68, 0.9, 0.07], [0.90, 3.0, 0.08], [1.14, 1.5, 0.07]], 0.8);
    const honeyB = sheet(HA - 0.21, HA + 0.21, 32, () => 16.2, () => 15.4, [[HA - 0.12, 1.6, 0.035], [HA + 0.01, 3.1, 0.04], [HA + 0.13, 2.0, 0.036]], 0.7);
    const syrup = (key: string, vert: (s: string) => string) => patch(new THREE.MeshStandardMaterial({ color: '#e27400', roughness: 0.05, envMapIntensity: 1.5, transparent: true }), key, (s) => { s.uniforms.uBend = bend; s.uniforms.uTm = uTm; s.vertexShader = vert(s.vertexShader); s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `float nv=abs(dot(normalize(vViewPosition),normal)),fr=pow(1.0-nv,1.5); vec3 sk=hemisphereLights[0].skyColor; float low=pow(clamp(dot(normal,normalize(vec3(0.2,-0.75,0.6))),0.0,1.0),3.0); float ld=luminance(reflectedLight.directDiffuse+reflectedLight.indirectDiffuse)/max(0.05,luminance(diffuseColor.rgb)); vec3 amber=mix(mix(vec3(0.36,0.075,0.0),vec3(1.0,0.37,0.008),smoothstep(0.05,0.80,ld*0.75+0.6*low)),vec3(0.42,0.10,0.0),fr*0.85); outgoingLight=amber*clamp(ld*0.8+0.26,0.26,1.0)+totalSpecular*1.05; diffuseColor.a=clamp(0.84+0.16*fr+luminance(totalSpecular),0.0,1.0);\n#include <opaque_fragment>`); });
    const honeyM = syrup('honey', (g) => BEND + 'uniform float uTm;\n' + g.replace('#include <begin_vertex>', 'vec3 transformed=sway(position); transformed.y-=0.10*sin(uTm*0.9+position.x*2.1)*uv.y*uv.y;'));
    const honey = new THREE.Group(), hA = new THREE.Mesh(honeyA, honeyM), hB = new THREE.Mesh(honeyB, honeyM); honey.add(hA, hB); hA.renderOrder = hB.renderOrder = 6; head.add(honey);
    const DN = 3, dropG = grid(12, 10, (u, w, o) => { const a = -u * TAU, t = w * Math.PI, r = Math.sin(t) * (w > 0.5 ? 1 - 0.72 * Math.pow((w - 0.5) * 2, 0.9) : 1); o.set(Math.sin(a) * r * 0.42, -Math.cos(t) * (w > 0.5 ? 0.95 : 0.46), Math.cos(a) * r * 0.42); }, true), drops = new THREE.InstancedMesh(dropG, syrup('drop', (g) => g), DN); drops.frustumCulled = false; drops.renderOrder = 7; head.add(drops);

    // --- the swarm
    const BN = detail > 0.75 ? 14 : 10, tmp = new Bag(); bee((g, i, r, gl = 0) => tmp.add(g, i, 0, r, 0, gl), 2); const beeG = tmp.mesh([new THREE.Group()], bend).geometry;
    const beeM = patch(fuzz(new THREE.MeshStandardMaterial({ vertexColors: true, envMapIntensity: 0.9 }), 0.7), 'bee', (s) => { s.vertexShader = 'attribute vec4 aux; varying vec2 vRG;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvRG=aux.yw;'); s.fragmentShader = 'varying vec2 vRG;\n' + s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor=vRG.x;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=diffuseColor.rgb*(vRG.y+0.06);'); });
    const bees = new THREE.InstancedMesh(beeG, beeM, BN + 1); bees.frustumCulled = false; air.add(bees);
    const wL = wingShape(), wR = wingShape().applyMatrix4(new THREE.Matrix4().makeScale(-1, 1, 1)); { const ix = wR.index; if (ix) for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i); ix.setX(i, ix.getX(i + 1)); ix.setX(i + 1, a); } }
    const wingBag = new Bag().add(put(wL, 0.2, 0.72, 0.35, -Math.PI / 2 + 0.55, 0, 0), '#eaf6ff').add(put(wR, -0.2, 0.72, 0.35, -Math.PI / 2 + 0.55, 0, 0), '#eaf6ff'), wingG = wingBag.mesh([new THREE.Group()], bend).geometry;
    const wingM = patch(new THREE.MeshStandardMaterial({ color: '#dff1ff', roughness: 0.15, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 1.6 }), 'wing', (s) => { s.uniforms.uTm = uTm; s.vertexShader = 'uniform float uTm;\n' + s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed=position; float wx=max(0.0,abs(position.x)-0.2); float an=0.35+0.85*sin(uTm*61.0+float(gl_InstanceID)*2.4); transformed.x=sign(position.x)*(min(abs(position.x),0.2)+wx*cos(an)); transformed.y+=wx*sin(an);'); });
    const wings = new THREE.InstancedMesh(wingG, wingM, BN + 1); wings.frustumCulled = false; wings.renderOrder = 12; air.add(wings);
    const fly = Array.from({ length: BN }, (_, i) => ({ p: V(0, 17, 6), v: V(), s: 0, ph: rnd() * 9, sp: 0.8 + rnd() * 0.5, k: i, yaw: 0 }));

    // --- the hairdresser: the same bee, bigger, with cat-eye glasses, an updo of her own, a comb and a spray can
    const K = Object.fromEntries(['her', 'comb', 'can'].map((n) => [n, new THREE.Group()])) as Record<string, THREE.Group>, rootK = new THREE.Group(); rootK.add(K.her); K.her.add(K.comb, K.can); const hb = new Bag(), noBend = uBend(); bee((g, i, r, gl = 0) => hb.add(g, i, 0, r, 0, gl), 3);
    for (const s of [-1, 1]) { const fr = plate((c) => { c.moveTo(0.04, 0.02); c.quadraticCurveTo(0.1, 0.34, 0.5, 0.36); c.lineTo(0.92, 0.62); c.quadraticCurveTo(0.86, -0.2, 0.42, -0.26); c.quadraticCurveTo(0.08, -0.26, 0.04, 0.02); const h = new THREE.Path(); h.moveTo(0.14, 0.02); h.quadraticCurveTo(0.18, 0.24, 0.46, 0.25); h.lineTo(0.72, 0.34); h.quadraticCurveTo(0.7, -0.12, 0.42, -0.16); h.quadraticCurveTo(0.16, -0.16, 0.14, 0.02); c.holes.push(h); }, 0.05, 0.03, 6, 1); if (s < 0) fr.applyMatrix4(new THREE.Matrix4().makeRotationY(Math.PI)); hb.add(put(fr, 0, 0.20, 1.58, 0, s * 0.14, 0), '#f0387e', 0, 0.2); }
    hb.add(grid(18, 26, (u, w, o) => { const a = u * TAU, r = (0.60 * Math.pow(1 - w, 0.42) + 0.03) * (1 + 0.10 * Math.abs(Math.sin(w * Math.PI * 5))); o.set(Math.sin(a) * r, 0.58 + w * 1.45, 0.78 + Math.cos(a) * r - 0.25 * w); }, true), (c, _u, w) => { c.copy(C('#7a3a10')).lerp(C('#d98324'), Math.abs(Math.sin(w * Math.PI * 5))); }, 0, 0.5);
    hb.add(put(ball(1, 2), 0.42, 0.98, 1.28, 0, 0, 0.4, [0.24, 0.14, 0.1]), teal, 0, 0.4).add(put(ball(1, 2), 0.72, 0.86, 1.15, 0, 0, -0.5, [0.24, 0.14, 0.1]), teal, 0, 0.4);
    K.comb.position.set(-0.7, -0.1, 0.9); K.can.position.set(0.7, -0.15, 0.9);
    hb.add(taperTube([V(0, 0, 0), V(-0.5, 0.05, 0.25), V(-0.95, 0.35, 0.3)], () => 0.075, 6, 5), '#2a1509', 1, 0.6).add(put(new THREE.BoxGeometry(1.7, 0.26, 0.12), -1.55, 0.62, 0.3, 0, 0, -0.35), '#ff6a8a', 1, 0.2); for (let i = 0; i < 8; i++) hb.add(put(new THREE.BoxGeometry(0.08, 0.5, 0.08), -0.9 - i * 0.19 + 0.12, 0.12 + i * 0.07, 0.3, 0, 0, -0.35), '#ff6a8a', 1, 0.2);
    hb.add(taperTube([V(0, 0, 0), V(0.45, 0, 0.25), V(0.85, 0.2, 0.3)], () => 0.075, 6, 5), '#2a1509', 2, 0.6).add(put(new THREE.CylinderGeometry(0.34, 0.34, 1.25, 14), 1.05, 0.45, 0.3), (c, _u, w) => { c.copy(w > 0.35 && w < 0.65 ? C('#fff3cf') : C('#12b0ad')); }, 2, 0.2).add(put(new THREE.CylinderGeometry(0.16, 0.30, 0.3, 12), 1.05, 1.2, 0.3), '#f4f4f4', 2, 0.25, 0.6).add(put(new THREE.BoxGeometry(0.26, 0.14, 0.14), 0.92, 1.4, 0.3), '#f0387e', 2, 0.3);
    const herM = hb.mesh([K.her, K.comb, K.can], noBend, { envMapIntensity: 1.1 }); air.add(herM);

    const mist = new Particles({ max: 90, map: pic('air', airPic), cols: 2, rows: 2, fadeIn: 0.08, fadeOut: 0.5, renderOrder: 55 }); air.add(mist.mesh);

    // --- make-up: gold cat-eye liner, warm cheeks, light through honey from above
    const paint = new FacePaint(`vec3 extra(vec3 col, vec3 skin, vec2 uv, vec4 make, vec3 n, float amount){ float r=smoothstep(0.25,1.0,abs(n.x)); col+=vec3(0.28,0.14,0.02)*(r*0.45+smoothstep(0.62,0.9,uv.y)*0.28)*amount*(0.2+luma(skin)); float g=fract(sin(dot(floor(uv*260.0),vec2(127.1,311.7)))*43758.5); col+=vec3(1.0,0.82,0.45)*step(0.9,g)*smoothstep(0.10,0.5,texture2D(tFx,uv).b)*(0.35+0.35*sin(uTime*3.0+g*80.0))*amount; return col; }`);
    { const mk = paint.make; paint.shadeTop(0.05, 0.6);
      for (const [i, s] of [[425, 1], [205, -1]] as const) { const [x, y] = paint.at(i), p = new Path2D(); p.ellipse(x + s * 26, y - 36, 62, 42, s * -0.35, 0, TAU); paint.soft(mk, p, 'rgba(238,118,72,0.26)', 32); }
      for (const [ids, out, s] of [[EYE_L, 263, 1], [EYE_R, 33, -1]] as const) { // upper lid from the inner corner outwards, then the wing
        const up = ids.slice(0, 9).map((i) => paint.at(i)).reverse(), [ox, oy] = paint.at(out), wing = (w: number, dy: number, L: number, col: string, blur: number) => { const p = new Path2D(); p.moveTo(up[1][0], up[1][1] - dy); for (let i = 2; i < up.length - 1; i++) p.lineTo(up[i][0], up[i][1] - dy - w * 0.25 * Math.sin((i / up.length) * Math.PI)); p.quadraticCurveTo(ox + s * 14, oy - dy - 4, ox + s * L, oy - 34 - L * 0.32); p.quadraticCurveTo(ox + s * 26, oy - 34 - w * 0.9 - dy, up[up.length - 3][0], up[up.length - 3][1] - dy - w * 1.05); for (let i = up.length - 4; i > 1; i--) p.lineTo(up[i][0], up[i][1] - dy - w * (0.35 + 0.6 * (i / up.length))); p.closePath(); paint.soft(mk, p, col, blur); return p; };
        paint.soft(mk, paint.path([...ids], { grow: 1.5, dy: -16 }), 'rgba(255,176,64,0.24)', 16);
        const g = wing(23, 9, 72, 'rgba(255,190,58,0.96)', 1.5); paint.soft(paint.fx, g, 'rgb(0,0,120)', 3); wing(9, 3, 62, 'rgba(58,26,8,0.92)', 1.2); }
    }

    // --- the go-go years: wavy bands of orange, cream and pink that swim in from the corners, under a honey-coloured light
    const uFizz = { value: 0 }, gogo = new Overlay(`float near=0.45+0.55*smoothstep(0.075,0.125,uFaceR); float farf=smoothstep(uFaceR*1.35,uFaceR*2.7,length(p*vec2(1.12,0.80))); vec2 q=vec2(uv.x*uAspect,uv.y);
      vec2 c1=vec2(-0.10*uAspect,1.04),c2=vec2(1.12*uAspect,-0.06); vec2 d1=q-c1,d2=q-c2; float a1=atan(d1.y,d1.x),a2=atan(d2.y,d2.x);
      float r1=length(d1)+0.030*sin(a1*9.0+uTime*0.7)+0.012*uBeat, r2=length(d2)+0.035*sin(a2*8.0-uTime*0.6)+0.012*uBeat+0.6*(1.0-near); float r=min(r1,r2*0.95+0.02); float lim=0.34+0.05*uFizz; float t=fract(r*8.5-uTime*0.10)*4.0;
      vec3 k=mix(vec3(0.98,0.47,0.10),vec3(1.0,0.86,0.56),smoothstep(0.94,1.0,t)); k=mix(k,vec3(0.94,0.32,0.42),smoothstep(1.94,2.0,t)); k=mix(k,vec3(1.0,0.72,0.16),smoothstep(2.94,3.0,t)); k=mix(k,vec3(0.98,0.47,0.10),smoothstep(3.94,4.0,t));
      float sw=smoothstep(lim,lim-0.012,r)*farf*0.80*near; float gl=smoothstep(0.75,0.0,length(vec2(uv.x-0.5,(uv.y-1.0)*0.8)))*0.26*farf*near; float dk=0.30*farf*near; a=max(max(sw,dk),gl); col=mix(mix(vec3(0.30,0.13,0.03),vec3(1.0,0.72,0.30),gl/max(dk+gl,0.001)),k,sw/max(a,0.001)); a*=uAmount;`, { uniforms: { uFizz }, head: 'uniform float uFizz;' });
    gogo.material.transparent = false; gogo.mesh.renderOrder = -70; const aspect = gogo.material.uniforms.uAspect as THREE.IUniform<number>;

    const sway = new Wobble(1.25, 0.16, 1), nod = new Spring(0, 1.5, 0.18), curlW = new Wobble(2.1, 0.2, 1), hers = V(12, 19, 5), door = V(), nose = V(), doorL = V().setFromMatrixPosition(hf).add(V(0, 0, 0.6));
    let form = 0, burst = 0, kissT = 0, last = -1, spray = 0, zeal = 0, dance = 0, grump = 0, peek = 0; const dropT = [0.2, 1.4, 2.5];
    const heart = (k: number, o: THREE.Vector3) => { const a = k * TAU; return o.set(6.6 * Math.sin(a) ** 3, 0.42 * (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) + 0.6, 0); };
    /** Points up, at the hairdo. */
    const arrow = (i: number, n: number, o: THREE.Vector3) => { const tip = 7; if (i < tip) { const s = i - 3; return o.set(s * 1.75, 5.6 - Math.abs(s) * 1.75, 0); } const k = (i - tip) / Math.max(1, n - tip - 1); return o.set(0, 3.3 - k * 10.4, 0); };
    return {
      head, air, paint, overlays: [gogo],
      grade: { exposure: 0.98, contrast: 1.05, saturation: 1.08, shadows: '#5a2608', highlights: '#ffe7ae', toning: 0.30, vignette: 0.4, vignetteColor: '#3a1604', bloom: 0.2 },
      update(f, dt, t, reveal, beat) {
        const x = f.expr; uTm.value = t % 300; paint.amount = smooth01((reveal - 0.12) / 0.4); if (t <= dt * 1.5) { form = burst = kissT = spray = zeal = dance = grump = 0; last = -1; mist.list.length = 0; for (const b of fly) { b.p.set(0, 17, 6); b.v.set(0, 0, 0); b.s = 0; } }
        sway.step(f, dt); curlW.step(f, dt); const nb = Math.floor(beat.pos), hit = nb !== last; last = nb; const d = Math.max(20, -f.pos.z), hw = 0.6128 * d * Math.min(1, aspect.value), topY = (0.6128 * d) / Math.max(1, aspect.value) - f.pos.y;
        dance = damp(dance, x.smile, 5, dt); grump = damp(grump, Math.max(x.browDown, x.frown * 0.8), 6, dt); peek = damp(peek, x.browUp, 10, dt);

        // --- the updo wobbles like a jelly, and never quite falls
        if (f.on.mouthOpen) nod.kick(3.2); const nd = nod.step(0, dt), side = Math.floor(beat.pos) % 2 ? 1 : -1; bend.value.set(Math.max(-0.9, Math.min(0.9, sway.rz * 1.5 + side * beat.pulse * 0.05 * (1 + dance))), Math.max(-0.8, Math.min(0.8, -sway.rx * 1.2 + nd * 0.6 + 0.02 * Math.sin(t * 1.1))));
        const ph = pop(reveal, 0, 0.55, 1.1), tall = clamp01(ph) + Math.max(0, ph - 1) * 0.7; hive.visible = reveal > 0.004; hive.scale.set(lerp(0.86, 1, clamp01(ph)), Math.max(0.02, tall), lerp(0.86, 1, clamp01(ph))); hive.position.y = 7 * (1 - tall);
        const pd = pop(reveal, 0.38, 0.35, 1.4); decoM.visible = reveal > 0.36; J.hive.scale.set(lerp(1.12, 1, clamp01(pd)), 1, lerp(1.12, 1, clamp01(pd))).multiplyScalar(pd > 0.02 ? 1 : 0.0001); J.bow.scale.setScalar(pop(reveal, 0.5, 0.35, 2)); J.bow.rotation.z = 0.06 * Math.sin(t * 2) + bend.value.x * 0.2;
        for (const [n, s] of [['L', 1], ['R', -1]] as const) { const pk = pop(reveal, 0.42 + (s > 0 ? 0 : 0.06), 0.4, 1.8), g = J['curl' + n]; g.scale.set(clamp01(pk * 1.3), pk, clamp01(pk * 1.3)); g.position.set(0, 7 * (1 - pk), 0); g.rotation.set(curlW.rx * 0.22, 0, curlW.rz * 0.20 + s * 0.02 * beat.pulse); }
        spots.forEach((_, i) => { const g = J['d' + i]; g.scale.setScalar(pop(reveal, 0.58 + i * 0.05, 0.25, 2.4) * (1 + 0.10 * beat.pulse * (i % 2 ? 1 : 0.3))); g.quaternion.copy(g.userData.q as THREE.Quaternion).multiply(Q.setFromAxisAngle(S.set(0, 0, 1), 0.12 * Math.sin(t * 1.3 + i) + dance * t * (i % 2 ? 1.5 : -1.5) % TAU)); }); rootJ.updateMatrixWorld(true); for (const [m, g] of curls) { m.matrix.copy(g.matrixWorld); m.matrixWorldNeedsUpdate = true; m.visible = reveal > 0.42; }

        // --- honey creeps down and lets go of a drop now and then
        const hf2 = smooth01((reveal - 0.55) / 0.4); honey.visible = reveal > 0.55; hA.scale.set(1, 1, lerp(0.93, 1, hf2)); hA.position.y = 0.6 * (1 - hf2); honeyM.opacity = 1; hB.visible = reveal > 0.6; if (hf2 < 1) { hA.scale.y = lerp(0.72, 1, hf2); hA.position.y = 9.7 * (1 - hA.scale.y); } else hA.scale.y = 1;
        for (let i = 0; i < DN; i++) { dropT[i] += dt * (1 + grump * 1.5); const T = dropT[i], tp = tips[(i * 2 + Math.floor(i / 3)) % Math.max(1, tips.length)] ?? q.set(0, 7, 6), grow = clamp01(T / 1.6), fall = Math.max(0, T - 1.9); if (fall > 0.75) dropT[i] = -0.8 - rnd() * 2.5; P.copy(tp); P.y -= 0.25 + grow * 0.5 + 60 * fall * fall; P.z += 0.25; M.compose(P, Q.identity(), S.set(1, 1 + Math.min(0.5, fall * 2), 1).multiplyScalar(Math.max(0.0001, T > 0 ? grow * (reveal > 0.9 ? 1 : 0) * (fall > 0 ? 1 - smooth01((fall - 0.45) / 0.3) : 1) : 0.0001))); drops.setMatrixAt(i, M); } drops.instanceMatrix.needsUpdate = true; drops.visible = reveal > 0.9;

        const low = -topY - 2 * f.pos.y < -24.5 ? -18.8 : 17; // the figure hangs below the chin, or in front of the hive if there is no room
        // --- the swarm: in and out on the beat; a figure in the air on an open mouth; one lands on the nose for a kiss
        if (f.on.mouthOpen && reveal > 0.8) { form++; burst = 1.7; } if (x.mouthOpen > 0.45 && burst > 0) burst = Math.max(burst, 0.5); burst -= dt; if (x.kiss > 0.4 && burst < 0 && reveal > 0.9) kissT = 0.9; kissT -= dt;
        bendIt(door.copy(doorL), bend.value).applyQuaternion(f.quat); mark(f, nose, 4); nose.y += 0.9; nose.z += 0.75; nose.applyQuaternion(f.quat); const show = burst > 0, out = smooth01((reveal - 0.7) / 0.2);
        for (let i = 0; i < BN; i++) {
          const b = fly[i]; let want = 0.95, spd = 5.5, lookX = 0;
          if (show) { if (form % 2) heart((i + 0.5) / BN, q); else arrow(i, BN, q); q.x *= 1 + beat.pulse * 0.07; q.y *= 1 + beat.pulse * 0.07; q.y += low; q.z = low > 0 ? 11.5 : 5; q.x += 0.18 * Math.sin(t * 9 + i * 2); q.y += 0.18 * Math.sin(t * 7 + i); spd = 10.5 - (i % 5) * 0.5; want = 0.98; }
          else if (i === 0 && kissT > 0) { q.copy(nose); spd = 9; want = 0.66; }
          else {
            const c = ((t * 0.17 * b.sp + b.ph) % 1 + 1) % 1, idle = i < 7; // seven commute, the rest stay in
            if (!idle || c < 0.12 || c > 0.9) { q.copy(door); q.z += 0.2; if (!idle || c < 0.04 || c > 0.95) want = b.p.distanceTo(door) < 2.2 ? (i === 13 % BN && !idle ? 0.7 * clamp01(peek * 1.4) : 0) : 0.95; }
            else { const g = (c - 0.12) / 0.78, a = b.ph * 3 + g * TAU * (i % 2 ? 1.2 : -1.2), R = 12.2 + 1.6 * Math.sin(b.ph * 5); q.set(Math.sin(a) * R, 14 + 6.5 * Math.sin(b.ph * 2 + g * 5) + dance * 1.6 * Math.abs(Math.sin(beat.pos * Math.PI)), 4 + Math.cos(a) * 9); if (Math.abs(q.x) < 7.5 && q.y < 11) q.y = 12; q.y = Math.min(q.y, topY - 1.6); q.x += (1 + grump * 1.6) * 0.8 * Math.sin(t * (6 + grump * 14) + b.ph * 7); q.y += 0.6 * Math.sin(t * 5 + b.ph * 3); }
          }
          // nobody crosses the face: down and up again round the sides
          if (!(i === 0 && kissT > 0)) { const s = i % 2 ? 1 : -1, p = b.p; if (q.y < -9 && p.y > -9.5) { q.set(s * 14, p.y > 6.5 && Math.abs(p.x) < 10.5 ? Math.max(p.y - 2, 8) : -14, 7); spd = 9; } else if (q.y > 5 && p.y < 6.5) { q.set(s * 14, Math.abs(p.x) < 10.5 && p.y < -8 ? p.y : 11, 7); spd = 8; } }
          v.copy(b.p); b.p.lerp(q, 1 - Math.exp(-spd * dt)); v.subVectors(b.p, v).divideScalar(Math.max(dt, 1e-3)); b.v.lerp(v, 1 - Math.exp(-8 * dt)); b.s = damp(b.s, want, 9, dt); lookX = Math.max(-1.25, Math.min(1.25, b.v.x * 0.07)); b.yaw = damp(b.yaw, lookX, 8, dt);
          E.set(Math.max(-0.5, Math.min(0.5, -b.v.y * 0.02)) + 0.1, b.yaw + 0.15 * Math.sin(t * 2 + i), Math.max(-0.5, Math.min(0.5, -b.v.x * 0.015)) + dance * 0.25 * Math.sin(beat.pos * Math.PI + i)); const s = Math.max(0.0001, b.s * out); M.compose(b.p, Q.setFromEuler(E), S.setScalar(s)); bees.setMatrixAt(i, M); wings.setMatrixAt(i, M);
        }

        // --- the hairdresser works on the other side: combs on the beat, sprays on every fourth
        const hx = Math.min(11.8, hw - f.pos.x - 3.4), kh = pop(reveal, 0.66, 0.34, 1.6), busy = show ? 1 : 0; P.set(hx + 0.6 * Math.sin(t * 0.9), Math.min(20.5, topY - 4.6) + 1.1 * Math.sin(t * 1.3) - busy * 1.5, 7.2).applyQuaternion(Q.identity().slerp(f.quat, 0.5)); P.x = Math.min(P.x, (hw * (d - 7)) / d - f.pos.x - 3.3); hers.lerp(P, 1 - Math.exp(-4 * dt)); if (t < 0.1) hers.copy(P).add(S.set(14, 8, 0));
        if (hit && nb % 4 === 0 && reveal > 0.95) spray = 1; if (f.on.wink) spray = 1.4; spray = Math.max(0, spray - dt * 1.6); zeal = damp(zeal, spray > 0.2 ? 1 : 0, 9, dt);
        K.her.position.copy(hers); K.her.rotation.set(0.05 + 0.06 * Math.sin(t * 2.1), -0.62 + 0.15 * Math.sin(t * 0.8) - (f.on.mouthOpen ? 0.3 : 0) + 0.35 * busy, 0.10 * Math.sin(t * 1.7)); K.her.scale.setScalar(1.95 * Math.max(0.0001, kh)); K.comb.rotation.set(0, 0, -0.35 + 0.55 * Math.sin(beat.pos * Math.PI) * (1 - zeal * 0.7)); K.can.rotation.set(-0.25 * zeal, -0.5 - 0.5 * zeal, 0.25 * zeal + 0.05 * Math.sin(t * 50) * zeal); rootK.updateMatrixWorld(true); herM.visible = reveal > 0.64;
        if (spray > 0.15 && reveal > 0.8) mist.stream(46 * detail, dt, () => { q.set(0.8, 1.4, 0.35).applyMatrix4(K.can.matrixWorld); const w = Math.random() < 0.22; return { x: q.x, y: q.y, z: q.z, vx: -14 - Math.random() * 9, vy: (Math.random() - 0.3) * 7, vz: -1 + Math.random() * 2, drag: 1.8, life: 0.7 + Math.random() * 0.5, s0: w ? 0.8 : 1.0, s1: w ? 1.6 : 6.0, frame: w ? 1 : 0, a: w ? 0.95 : 0.34, r: 1, g: w ? 0.86 : 0.97, b: w ? 0.5 : 0.92, rot: Math.random() * 6, vr: 1 }; });
        M.copy(K.her.matrixWorld); wings.setMatrixAt(BN, M); bees.setMatrixAt(BN, M.makeScale(0.0001, 0.0001, 0.0001)); bees.instanceMatrix.needsUpdate = wings.instanceMatrix.needsUpdate = true; bees.visible = wings.visible = reveal > 0.6;

        // pollen in the light; a few loose hexagons and petals when the bees burst out
        mist.stream(5 * detail * reveal, dt, () => ({ x: (Math.random() - 0.5) * 36, y: -8 + Math.random() * 34, z: Math.random() < 0.5 ? -12 : 10 * Math.sign(Math.random()) - 14, vy: 1.4, life: 2.6 + Math.random(), s0: 0.45 + Math.random() * 0.5, frame: 1, r: 1, g: 0.86, b: 0.5, a: 0.8, sway: 2.5 }));
        if (f.on.mouthOpen && reveal > 0.8) for (let i = 0; i < 16 * detail; i++) { const s = i % 2 ? 1 : -1; mist.emit({ x: door.x + s * 3, y: door.y + 1, z: door.z + 1, vx: s * (15 + Math.random() * 16), vy: 6 + Math.random() * 18, vz: 1, gravity: 26, drag: 0.6, life: 1.2 + Math.random() * 0.5, s0: 1.0 + Math.random(), frame: i % 2 ? 2 : 3, rot: Math.random() * 6, vr: Math.random() * 8 - 4, tumble: 0.6 }); }
        uFizz.value = damp(uFizz.value, show ? 1 : dance * 0.6, 4, dt); mist.opacity = clamp01(reveal * 1.5 - 0.2); mist.update(dt);
      },
      dispose() { for (const g of [head, air]) g.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); (m.material as THREE.Material | undefined)?.dispose(); }); mist.dispose(); paint.dispose(); gogo.dispose(); },
    };
  },
};
export default def;
