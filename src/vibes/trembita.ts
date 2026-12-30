import { THREE, V, mat, bump, patch, fuzz, canvasTexture, Particles, FacePaint, Overlay, mark, pop, Spring, Wobble, clamp01, damp, lerp, smooth01, TAU, type VibeDef } from '../kit/index.ts';

/** Mountain Call: a Hutsul felt hat and sheepskin waistcoat, and a trembita so long that its far end has a sheep of its own. */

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

const RED = '#c8171d', ORANGE = '#f07a16', GREEN = '#12803c', YELLOW = '#f6c21c', PLUM = '#7a1a4e', INK = '#17131a', BRASS = '#eab84a', WHITE = '#fbf3df';

const def: VibeDef = {
  id: 'trembita',
  colors: ['#c8171d', '#f6c21c'],
  create({ rnd, detail }) {
    const head = new THREE.Group(), torso = new THREE.Group(), air = new THREE.Group();
    const between = (a: number, b: number) => a + rnd() * (b - a);
    const M = new THREE.Matrix4(), S = V(), P = V(), X = V(), Y = V(), Z = V(), Q = new THREE.Quaternion(), E = new THREE.Euler();

    // --- krysania: black felt, a flat round crown, a narrow brim turned up a little
    const hat = new THREE.Group(); head.add(hat);
    const oval = (a: number, r: number, y: number, o: THREE.Vector3) => o.set(Math.sin(a) * r * 0.915, y, Math.cos(a) * r * 1.02);
    const prof = curve([[0, 9.0, 0.1], [0.10, 10.2, -0.35], [0.2, 12.2, -0.3], [0.3, 13.7, 0.35], [0.36, 14.35, 1.05], [0.385, 14.5, 1.32], [0.41, 14.3, 1.42], [0.45, 13.7, 0.95], [0.52, 12.3, 0.25], [0.6, 10.5, 0.2], [0.64, 9.95, 0.7], [0.72, 9.7, 4.2], [0.80, 9.5, 7.6], [0.84, 9.05, 8.75], [0.88, 7.9, 9.35], [0.94, 4.5, 9.5], [1, 0.01, 9.45]]);
    const brim = (a: number, y: number, r: number) => y + 0.55 * Math.cos(2 * a) * -1 * smooth01((r - 10) / 4.5) + 0.12 * Math.sin(a * 5 + 1) * smooth01((r - 11) / 3.5);
    const feltG = grid(64, 34, (u, v, o) => { const a = u * TAU - Math.PI, r = prof(v, 1), y = prof(v, 2); oval(a, r, brim(a, y, r) + (v > 0.86 ? 0.16 * Math.sin(a * 2 + 1) * (1 - v) * 6 : 0), o); }, true);
    hat.add(new THREE.Mesh(feltG, mat.felt('#1b181e', { envMapIntensity: 0.8 })));

    // the band: cords, brass, beads and sequins, a quarter of the way round in one picture
    const W = 1024, HB = 320, paintBand = (c: CanvasRenderingContext2D, gloss: boolean) => {
      const col = (s: string, m = '#005a00') => (gloss ? m : s), metal = '#0040ff', shiny = '#003000';
      c.fillStyle = col('#5e0d14'); c.fillRect(0, 0, W, HB);
      const cord = (y: number, h: number, a: string, b: string, m?: string) => { c.save(); c.beginPath(); c.rect(0, y, W, h); c.clip(); c.fillStyle = col(a, m); c.fillRect(0, y, W, h); for (let x = -h * 2; x < W + h; x += W / Math.round(W / (h * 0.9))) { c.fillStyle = col(b, m); c.beginPath(); c.moveTo(x, y + h); c.lineTo(x + h * 0.45, y + h); c.lineTo(x + h * 1.25, y); c.lineTo(x + h * 0.8, y); c.fill(); if (!gloss) { c.strokeStyle = 'rgba(0,0,0,0.42)'; c.lineWidth = 2; c.beginPath(); c.moveTo(x, y + h); c.lineTo(x + h * 0.8, y); c.moveTo(x + h * 0.45, y + h); c.lineTo(x + h * 1.25, y); c.stroke(); } } if (!gloss) { const g = c.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, 'rgba(0,0,0,0.5)'); g.addColorStop(0.35, 'rgba(255,255,255,0.22)'); g.addColorStop(1, 'rgba(0,0,0,0.55)'); c.fillStyle = g; c.fillRect(0, y, W, h); } c.restore(); };
      const dot = (x: number, y: number, r: number, s: string, m = shiny) => { if (gloss) { c.fillStyle = m; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); return; } c.fillStyle = 'rgba(0,0,0,0.45)'; c.beginPath(); c.arc(x + 1, y + 2, r + 1.5, 0, TAU); c.fill(); c.fillStyle = s; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); c.fillStyle = 'rgba(255,255,255,0.65)'; c.beginPath(); c.arc(x - r * 0.3, y - r * 0.35, r * 0.3, 0, TAU); c.fill(); };
      cord(0, 24, RED, YELLOW); cord(24, 20, GREEN, '#0a5226');
      // beads in rhombs
      c.fillStyle = col('#8e1016'); c.fillRect(0, 44, W, 62);
      for (let i = 0; i < 16; i++) { const x = i * 64 + 32; for (const [r, s] of [[28, YELLOW], [20, INK], [15, ORANGE], [8, WHITE]] as const) { c.fillStyle = col(s); c.beginPath(); c.moveTo(x - r * 1.1, 75); c.lineTo(x, 75 - r); c.lineTo(x + r * 1.1, 75); c.lineTo(x, 75 + r); c.fill(); } dot(x, 75, 5, RED); for (const y of [51, 99]) dot(x + 32, y, 6, GREEN); dot(x + 32, 75, 6.5, '#ffdf7a', metal); }
      cord(106, 18, YELLOW, '#b8741a', '#0030a0'); cord(124, 20, ORANGE, RED);
      // pressed brass with bosses
      if (gloss) { c.fillStyle = metal; c.fillRect(0, 144, W, 52); } else { const g = c.createLinearGradient(0, 144, 0, 196); g.addColorStop(0, '#8a5a18'); g.addColorStop(0.2, '#ffdf86'); g.addColorStop(0.8, '#d99a30'); g.addColorStop(1, '#6e430e'); c.fillStyle = g; c.fillRect(0, 144, W, 52);
        for (let i = 0; i < 16; i++) { const x = i * 64 + 32; c.strokeStyle = '#80510f'; c.lineWidth = 3.5; for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU; c.beginPath(); c.moveTo(x + Math.cos(a) * 9, 170 + Math.sin(a) * 9); c.lineTo(x + Math.cos(a) * 20, 170 + Math.sin(a) * 20); c.stroke(); } c.fillStyle = '#fff0b4'; c.beginPath(); c.arc(x, 170, 7, 0, TAU); c.fill(); c.strokeStyle = '#7a4a0c'; c.beginPath(); c.arc(x, 170, 7, 0, TAU); c.stroke(); for (const y of [152, 188]) { c.fillStyle = '#ffeaa0'; c.beginPath(); c.arc(x + 32, y, 4.5, 0, TAU); c.fill(); c.stroke(); } } }
      cord(196, 20, PLUM, '#d6549a'); 
      // woven zigzag
      c.fillStyle = col('#0d4f2a'); c.fillRect(0, 216, W, 50); for (const [off, s, w] of [[0, YELLOW, 11], [13, RED, 9], [-12, ORANGE, 7]] as const) { c.strokeStyle = col(s); c.lineWidth = w; c.lineJoin = 'miter'; c.beginPath(); for (let i = -1; i <= 33; i++) c.lineTo(i * 32, 241 + off + (i % 2 ? 11 : -11)); c.stroke(); } for (let i = 0; i < 32; i++) dot(i * 32 + (i % 2 ? 0 : 0), i % 2 ? 224 : 259, 4.5, WHITE);
      cord(266, 18, RED, '#7a0a10'); for (let i = 0; i < 40; i++) dot(i * 25.6 + 12.8, 293, 8.5, i % 2 ? '#ffe08a' : '#f3f0ff', metal); cord(302, 18, GREEN, YELLOW);
    };
    const bandT = canvasTexture(W, HB, (c) => paintBand(c, false), { repeat: [4, 1] }), bandM = canvasTexture(W / 2, HB / 2, (c) => { c.scale(0.5, 0.5); paintBand(c, true); }, { linear: true, repeat: [4, 1] });
    const rows = [0, 0.075, 0.137, 0.33, 0.387, 0.45, 0.6125, 0.675, 0.83, 0.887, 0.944, 1], bandG = grid(88, 33, (u, v, o) => { const k = 1 - v; let i = 0; while (i < rows.length - 2 && k > rows[i + 1]) i++; const q = clamp01((k - rows[i]) / (rows[i + 1] - rows[i])), fat = rows[i + 1] - rows[i] < 0.1 ? 0.30 : 0.14, a = u * TAU - Math.PI; oval(a, lerp(9.98, 9.72, k) + 0.05 + fat * Math.sqrt(Math.max(0, 1 - (q * 2 - 1) ** 2)), 0.75 + k * 5.7, o); }, true);
    hat.add(new THREE.Mesh(bandG, mat.std({ map: bandT, roughnessMap: bandM, metalnessMap: bandM, roughness: 1.4, metalness: 1, envMapIntensity: 1.15, side: THREE.DoubleSide })));

    // --- a tuft of dark capercaillie and cock feathers at the side
    const featherT = canvasTexture(256, 512, (c) => {
      c.clearRect(0, 0, 256, 512); c.lineCap = 'round';
      for (const s of [-1, 1]) for (let i = 0; i < 230; i++) { const k = i / 230, y = 470 - k * 440, w = 112 * Math.pow(Math.sin(Math.min(1, k * 0.86 + 0.13) * Math.PI), 0.55) * (0.94 + 0.08 * Math.sin(i * 0.9)) * (rnd() < 0.05 ? 0.8 : 1), up = 54 * (1 - k * 0.5), g = 0.5 + 0.5 * Math.sin(i * 0.31 + s); c.strokeStyle = `rgb(${14 + 12 * g},${24 + 34 * g * (1 - k * 0.5)},${26 + 20 * g})`; c.lineWidth = 3.6; c.beginPath(); c.moveTo(128, y); c.quadraticCurveTo(128 + s * w * 0.6, y - up * 0.4, 128 + s * w, y - up); c.stroke(); }
      c.globalCompositeOperation = 'source-atop'; for (let i = 0; i < 16; i++) { c.fillStyle = 'rgba(226,220,204,0.7)'; c.beginPath(); c.ellipse(128 + (rnd() - 0.5) * 170, 60 + rnd() * 120, 2 + rnd() * 3, 1.5 + rnd() * 2, rnd() * 3, 0, TAU); c.fill(); }
      c.globalCompositeOperation = 'source-over'; c.strokeStyle = '#4b3a2a'; c.lineWidth = 7; c.beginPath(); c.moveTo(128, 511); c.lineTo(128, 60); c.stroke(); c.strokeStyle = '#a28c6c'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(127, 511); c.lineTo(127, 80); c.stroke();
    });
    const uWind = { value: new THREE.Vector4() }, featherM = patch(new THREE.MeshStandardMaterial({ map: featherT, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.5, envMapIntensity: 0.55 }), 'capercaillie', (s) => {
      s.uniforms.uWind = uWind; s.vertexShader = 'uniform vec4 uWind;\n' + s.vertexShader.replace('#include <begin_vertex>', `vec3 transformed=position; float k=position.y, id=float(gl_InstanceID); transformed.z-=k*k*(0.20+uWind.y*0.6+0.03*sin(uWind.w*1.7+id)); transformed.x+=k*k*(uWind.x*0.6+0.03*sin(uWind.w*1.3+id*2.0)); transformed.z-=0.35*position.x*position.x;`);
      s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'float fe=pow(1.0-abs(dot(normalize(vViewPosition),normal)),1.6); outgoingLight+=mix(vec3(0.0,0.20,0.12),vec3(0.05,0.08,0.34),0.5+0.5*sin(vMapUv.y*9.0))*fe*0.30*(ambientLightColor+0.2);\n#include <opaque_fragment>');
    });
    const plumes = [[0.02, 0.35, 15.5, 4.2], [0.26, 0.2, 14.5, 4.0], [-0.2, 0.45, 13.8, 3.9], [0.5, 0.1, 12.8, 3.7], [-0.4, 0.6, 11.6, 3.5], [0.74, 0.0, 10.6, 3.3], [0.12, -0.2, 11.0, 3.6], [0.42, -0.35, 9.4, 3.2]], tuft = V(-8.7, 4.4, 0.8);
    const feathers = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1, 2, 10).translate(0, 0.5, 0), featherM, plumes.length); feathers.frustumCulled = false; hat.add(feathers);

    // --- joints: hat, the sheep on the brim, the horn, the sheep on its end
    const jHat = joint(), jHorn = joint(), J = [jHat, jHorn], bag = new Bag(), yarn = [RED, YELLOW, GREEN, ORANGE, '#d8327a'];
    const pompon = (at: THREE.Vector3, r: number, tone: string, jn = 0) => { bag.add(egg(r * 0.72, r * 0.72, r * 0.72, 8, 6).translate(at.x, at.y, at.z), tone, jn, 1); for (let i = 0; i < 44; i++) { const y = 1 - ((i + 0.5) / 44) * 2, s = Math.sqrt(1 - y * y), a = i * 2.39996, d = V(Math.cos(a) * s, y, Math.sin(a) * s); bag.add(wire([V().copy(at).addScaledVector(d, r * 0.45), V().copy(at).addScaledVector(d, r * between(0.95, 1.1))], (k) => r * (0.11 + 0.17 * k), 4), (c, _u, v) => { c.set(tone).multiplyScalar(0.5 + 0.62 * v); }, jn, 1); } };
    for (const [x, y, z, r, i] of [[9.2, 3.1, 3.6, 1.3, 0], [10.0, 2.5, 1.2, 1.3, 1], [9.6, 4.9, 2.3, 1.2, 3], [9.9, 4.6, 0.2, 1.1, 2], [8.4, 5.3, 4.4, 1.05, 4]] as const) pompon(V(-x, y, z), r, yarn[i]);
    // woollen tassels that hang over the edge beside the ear
    const drops = [0, 1, 2, 3].map((i) => { const j = joint(-12.6 + i * 0.05, 1.0, 3.6 - i * 1.5, jHat); J.push(j); const n = J.length - 1, L = 5 + (i % 2) * 1.5; bag.add(wire([V(0, 0.6, 0), V(0.2, 0, 0), V(0.2, -L * 0.5, 0)], () => 0.12, 4), yarn[(i + 1) % 5], n, 0.8); bag.add(egg(0.42, 0.42, 0.42, 8, 6).translate(0.2, -L * 0.5, 0), BRASS, n, 0.25, 1); for (let k = 0; k < 12; k++) { const a = (k / 12) * TAU; bag.add(wire([V(0.2, -L * 0.5 - 0.2, 0), V(0.2 + Math.cos(a) * 0.38, -L * 0.5 - 1.1, Math.sin(a) * 0.38), V(0.2 + Math.cos(a) * 0.46, -L * 0.5 - 2.5 - 0.3 * (k % 3), Math.sin(a) * 0.46)], (q) => 0.14 + 0.05 * q, 4), (c, _u, v) => { c.set(yarn[i]).multiplyScalar(0.62 + 0.45 * v); }, n, 1); } return j; });

    // sheep: long white wool, dark face, a brass bell. It sits like a cat on a windowsill.
    const fleeceTone = [C('#fffaf0'), C('#f1e6d2'), C('#fffdf8')], muzzle = C('#2d2529');
    const makeSheep = (parent: THREE.Object3D, curls: number) => {
      const root = joint(0, 0, 0, parent), body = joint(0, 0, 0, root), neck = joint(0, 3.7, 0.9, body), jaw = joint(0, -0.45, 1.0, neck), lidL = joint(0.78, 0.55, 1.18, neck), lidR = joint(-0.78, 0.55, 1.18, neck), earL = joint(1.15, 0.7, 0.1, neck), earR = joint(-1.15, 0.7, 0.1, neck), bell = joint(0, 2.55, 2.45, body), legL = joint(0.85, 0.7, 2.1, body), legR = joint(-0.85, 0.7, 2.1, body), pL = joint(0.55, 0.12, 0, lidL), pR = joint(-0.55, 0.12, 0, lidR);
      const base = J.length; J.push(root, body, neck, jaw, lidL, lidR, earL, earR, bell, legL, legR, pL, pR); const [, B, N, W, LL, LR, EL, ER, BE, GL, GR] = Array.from({ length: 13 }, (_, i) => base + i);
      const curl = (x: number, y: number, z: number, r: number, jn: number, spin: number) => { const c0 = fleeceTone[Math.floor(rnd() * 3)]; bag.add(egg(r, r * 0.94, r, 9, 6).rotateX(spin).rotateZ(spin * 2).translate(x, y, z), (c, u, v, p) => { const sw = 0.5 + 0.5 * Math.sin(u * TAU * 1 + v * 11); c.copy(c0).multiplyScalar((0.70 + 0.32 * sw) * (0.78 + 0.22 * clamp01((p.y - y) / r * 0.5 + 0.7))); }, jn, 1, 0, 1); };
      bag.add(egg(1.9, 1.95, 1.8, 12, 8).translate(0, 1.95, 0), '#cbbda4', B, 1);
      for (let i = 0; i < curls; i++) { const y = 1 - ((i + 0.5) / curls) * 1.9, s = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.39996; curl(Math.sin(a) * s * 1.85, 1.95 + y * 1.85, Math.cos(a) * s * 1.75, between(0.62, 0.86), B, i); }
      bag.add(egg(1.02, 1.1, 1.0, 14, 10).translate(0, 0.35, 0.5), muzzle, N, 0.85); bag.add(egg(0.74, 0.62, 0.95, 14, 9).translate(0, 0.0, 1.35), (c, _u, _v, p) => { c.copy(muzzle).lerp(C('#54434a'), clamp01((p.z - 1.4) * 0.9)); }, N, 0.8);
      for (let i = 0; i < 9; i++) { const a = i * 0.7, r = i ? 0.85 : 0; curl(Math.sin(a) * r, 1.35 + (i ? 0 : 0.35), 0.15 + Math.cos(a) * r * 0.7, 0.62, N, i); }
      for (const s of [-1, 1]) { bag.add(egg(0.11, 0.07, 0.07, 6, 5).translate(s * 0.24, 0.12, 2.24), '#140e12', N, 0.4);
        bag.add(grid(6, 6, (v, u, o) => { const x = v * 2 - 1, w = 0.58 * Math.sin(Math.pow(u * 0.94 + 0.06, 0.6) * Math.PI); o.set(s * u * 2.2, x * w - 0.35 * u * u, -0.35 * x * x * w); }), (c, _u, v) => { c.set('#3a2e33').lerp(C('#c98f8c'), 0.7 * v); }, s > 0 ? EL : ER, 0.9);
        const e = s > 0 ? pL : pR, ei = J.indexOf(e); e.position.set(0, 0, 0); bag.add(egg(0.52, 0.58, 0.40, 14, 10), '#fffdf6', ei, 0.14); bag.add(egg(0.30, 0.40, 0.16, 12, 8).translate(-s * 0.08, 0, 0.31), '#120c12', ei, 0.07); bag.add(egg(0.11, 0.13, 0.05, 7, 5).translate(-s * 0.08 + 0.11, 0.15, 0.45), '#ffffff', ei, 0.1, 0, 5);
        bag.add(egg(0.58, 0.64, 0.47, 14, 10), (c, _u, _v, p) => { c.copy(muzzle).lerp(C('#4a3b41'), clamp01(0.5 - p.y)); return p.y < 0 ? 9 : 0; }, s > 0 ? LL : LR, 0.8);
        // front legs dangle
        const G = s > 0 ? GL : GR; bag.add(wire([V(0, 0, 0), V(0, -0.1, 0.9), V(0, -1.2, 1.35), V(0, -2.2, 1.35)], (k) => 0.44 - 0.12 * k, 7), muzzle, G, 0.85); bag.add(egg(0.42, 0.34, 0.5, 9, 6).translate(0, -2.35, 1.45), '#120d10', G, 0.4); curl(0, 0.05, 0.25, 0.66, G, s);
      }
      bag.add(egg(0.52, 0.22, 0.72, 10, 6).translate(0, -0.12, 0.55), '#3b2f34', W, 0.8); bag.add(egg(0.30, 0.10, 0.5, 8, 5).translate(0, 0.02, 0.55), '#ef8f96', W, 0.5);
      bag.add(new THREE.TorusGeometry(1.35, 0.2, 6, 20).rotateX(Math.PI / 2 - 0.35).translate(0, 3.0, 0.8), (c, u) => { c.set(Math.floor(u * 14) % 2 ? RED : YELLOW); }, B, 0.7);
      bag.add(grid(14, 7, (u, v, o) => { const a = u * TAU, r = [0.12, 0.34, 0.42, 0.46, 0.54, 0.66, 0.74, 0.6][Math.round(v * 7)]; o.set(Math.sin(a) * r, 0.05 - v * 1.35, Math.cos(a) * r); }, true), (c, _u, v) => { c.set(BRASS).lerp(C('#8a5510'), v > 0.6 && v < 0.75 ? 0.7 : 0.1); }, BE, 0.22, 1); bag.add(egg(0.2, 0.26, 0.2, 7, 5).translate(0, -1.45, 0), '#6d4510', BE, 0.3, 1);
      return { root, body, neck, jaw, lids: [lidL, lidR], ears: [earL, earR], bell, legs: [legL, legR], eyes: [pL, pR] };
    };
    const A = makeSheep(jHat, 46), Bb = makeSheep(jHorn, 30), flock = [A, Bb];
    const parts = bag.mesh(J, { envMapIntensity: 1 }, 0.35, 'hutsul', { colour: 'if(vKind>8.5) discard;', light: 'if(vKind>4.5&&vKind<5.5) outgoingLight=vec3(1.0);' }); head.add(parts);

    // --- the trembita: straight split spruce wound with birch bark, a little wider at the very end. Built 46 long on x.
    const LEN = 46, bark = canvasTexture(1024, 128, (c) => {
      c.fillStyle = '#dcb67e'; c.fillRect(0, 0, 1024, 128);
      for (let i = 0; i < 26; i++) { const x = (i / 26) * 1024 - 20, sl = 26, t = ['#e6c490', '#d3a86c', '#efd3a4', '#c99b5e'][i % 4]; c.fillStyle = t; c.beginPath(); c.moveTo(x, 0); c.lineTo(x + 40, 0); c.lineTo(x + 40 + sl, 128); c.lineTo(x + sl, 128); c.fill(); c.strokeStyle = 'rgba(84,44,16,0.75)'; c.lineWidth = 3; c.beginPath(); c.moveTo(x, 0); c.lineTo(x + sl, 128); c.stroke(); c.strokeStyle = 'rgba(255,240,208,0.7)'; c.lineWidth = 2; c.beginPath(); c.moveTo(x + 3.5, 0); c.lineTo(x + 3.5 + sl, 128); c.stroke(); }
      for (let i = 0; i < 300; i++) { const x = rnd() * 1024, y = rnd() * 128, l = 3 + rnd() * 9; c.fillStyle = `rgba(${rnd() < 0.7 ? '92,48,22' : '255,246,224'},${0.25 + rnd() * 0.45})`; c.fillRect(x, y, 1.6, l); }
      const g = c.createLinearGradient(0, 0, 0, 128); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(70,30,10,0.18)'); c.fillStyle = g; c.fillRect(0, 0, 1024, 128);
    }, { repeat: [1, 1] });
    const hornR = curve([[0, 0.62], [0.012, 0.95], [0.03, 0.62], [0.06, 0.58], [0.4, 0.74], [0.75, 0.96], [0.9, 1.14], [0.96, 1.36], [1, 1.7]]), uToot = { value: new THREE.Vector4(-9, -9, -9, 0) };
    const hornBag = grid(84, 14, (u, v, o) => { const k = u < 0.94 ? u / 0.94 : 1 - (u - 0.94) * 1.6, r = u < 0.94 ? hornR(k, 1) : hornR(k, 1) * 0.86, a = v * TAU; o.set(k * LEN, Math.cos(a) * r, Math.sin(a) * r); });
    { const uv = hornBag.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 2.2); }
    const hornM = patch(mat.std({ map: bark, roughness: 0.6, side: THREE.DoubleSide, envMapIntensity: 0.9 }), 'trembita', (s) => {
      s.uniforms.uToot = uToot; s.vertexShader = `uniform vec4 uToot; varying float vL;\n` + s.vertexShader.replace('#include <begin_vertex>', `vec3 transformed=position; float k=position.x/${LEN.toFixed(1)}; vL=k; vec3 dk=(vec3(k)-uToot.xyz)/0.045; float bump=dot(exp(-dk*dk),vec3(1.0)); transformed.yz*=1.0+bump*1.05*smoothstep(0.0,0.05,k); transformed.y+=sin(k*7.0-uToot.w)*0.10*k;`);
      s.fragmentShader = 'varying float vL;\n' + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        if(gl_FrontFacing&&vL>0.9) diffuseColor.rgb*=0.28; float ring=step(abs(vL-0.034),0.007)+step(abs(vL-0.30),0.004)+step(abs(vL-0.62),0.004)+step(0.985,vL); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(0.16,0.07,0.03),clamp(ring,0.0,1.0)*0.8); if(vL<0.028) diffuseColor.rgb=vec3(0.20,0.09,0.04);`);
    });
    const hornMesh = new THREE.Mesh(hornBag, hornM), hornG = new THREE.Group(); hornMesh.frustumCulled = false; hornG.add(hornMesh); head.add(hornG);
    // rings of sound from its end
    const rings = new THREE.InstancedMesh(new THREE.TorusGeometry(1, 0.055, 5, 40).rotateY(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#fff2c4', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }), 6); rings.frustumCulled = false; head.add(rings);
    const toots = Array.from({ length: 6 }, () => ({ age: 9 }));

    // --- keptar: a sleeveless sheepskin, wool inside, every inch worked
    const keptarT = canvasTexture(512, 1024, (c) => {
      c.fillStyle = '#7b2f17'; c.fillRect(0, 0, 512, 1024); for (let i = 0; i < 500; i++) { c.fillStyle = `rgba(${rnd() < 0.5 ? '40,10,0' : '190,96,50'},0.06)`; c.beginPath(); c.arc(rnd() * 512, rnd() * 1024, 4 + rnd() * 22, 0, TAU); c.fill(); }
      const stud = (x: number, y: number, r = 6) => { c.fillStyle = 'rgba(20,4,0,0.55)'; c.beginPath(); c.arc(x + 1.5, y + 2.5, r + 1, 0, TAU); c.fill(); const g = c.createRadialGradient(x - r * 0.35, y - r * 0.4, 0, x, y, r); g.addColorStop(0, '#fffbe0'); g.addColorStop(0.4, '#f4c558'); g.addColorStop(1, '#7c4c10'); c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); };
      const wool = (pts: number[][], s: string, w: number) => { c.lineJoin = 'miter'; c.lineCap = 'butt'; c.strokeStyle = 'rgba(20,4,0,0.45)'; c.lineWidth = w + 3; c.beginPath(); pts.forEach(([x, y]) => c.lineTo(x, y + 2)); c.stroke(); c.strokeStyle = s; c.lineWidth = w; c.beginPath(); pts.forEach(([x, y]) => c.lineTo(x, y)); c.stroke(); c.save(); c.setLineDash([3, 4]); c.strokeStyle = 'rgba(255,255,255,0.28)'; c.lineWidth = w * 0.5; c.stroke(); c.restore(); };
      const col = (x: number, w: number, s: string) => { c.fillStyle = s; c.fillRect(x, 0, w, 1024); }, zig = (x: number, amp: number, step: number, s: string, w: number, off = 0) => wool(Array.from({ length: Math.ceil(1024 / step) + 2 }, (_, i) => [x + ((i + off) % 2 ? amp : -amp), i * step - step / 2]), s, w);
      const rhomb = (x: number, y: number, R: number, list: string[]) => { list.forEach((s, i) => { const r = R * (1 - i / list.length); c.fillStyle = s; c.beginPath(); c.moveTo(x - r * 0.86, y); c.lineTo(x, y - r); c.lineTo(x + r * 0.86, y); c.lineTo(x, y + r); c.fill(); }); stud(x, y, 8); for (const [a, b] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) stud(x + a * R * 0.93, y + b * R * 1.05, 5.5); };
      const sun = (x: number, y: number, R: number) => { [[1, INK], [0.92, RED], [0.72, YELLOW], [0.62, GREEN], [0.4, ORANGE]].forEach(([k, s]) => { c.fillStyle = s as string; c.beginPath(); c.arc(x, y, R * (k as number), 0, TAU); c.fill(); }); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; stud(x + Math.cos(a) * R * 0.82, y + Math.sin(a) * R * 0.82, 4.5); wool([[x + Math.cos(a) * R * 0.42, y + Math.sin(a) * R * 0.42], [x + Math.cos(a) * R * 0.6, y + Math.sin(a) * R * 0.6]], WHITE, 3); } stud(x, y, 9); };
      // along the front edge, from the opening outwards
      col(0, 30, INK); for (let y = 12; y < 1024; y += 24) stud(15, y, 7); col(30, 10, YELLOW); col(40, 46, RED); zig(63, 14, 20, YELLOW, 5); zig(63, 14, 20, GREEN, 5, 1); col(86, 8, GREEN); col(94, 22, INK); for (let y = 0; y < 1024; y += 22) { wool([[97, y], [105, y + 11], [113, y]], ORANGE, 5); } col(116, 9, ORANGE); 
      zig(150, 16, 26, RED, 9); zig(150, 16, 26, YELLOW, 4); for (let i = 0; i < 40; i++) stud(i % 2 ? 140 : 160, i * 26 + 0, 4);
      for (let i = 0; i < 6; i++) { const y = 90 + i * 176; if (i % 2) sun(258, y, 66); else rhomb(258, y, 84, [INK, YELLOW, RED, WHITE, GREEN, ORANGE, INK]); for (const x of [196, 322]) { wool([[x - 16, y + 88 - 18], [x, y + 88], [x - 16, y + 88 + 18]], GREEN, 7); wool([[x + 16, y + 88 - 18], [x, y + 88], [x + 16, y + 88 + 18]], ORANGE, 7); stud(x, y + 88, 7); } }
      zig(362, 14, 24, GREEN, 8); zig(362, 14, 24, ORANGE, 4); col(386, 8, YELLOW); col(394, 40, RED); for (let y = 16; y < 1024; y += 38) { c.fillStyle = INK; c.beginPath(); c.moveTo(396, y); c.lineTo(414, y - 17); c.lineTo(432, y); c.lineTo(414, y + 17); c.fill(); stud(414, y, 6); } col(434, 8, GREEN); col(442, 34, INK); zig(459, 9, 15, YELLOW, 4); col(476, 36, RED); for (let y = 10; y < 1024; y += 22) stud(490, y, 6);
    });
    const coat = new THREE.Group(); torso.add(coat);
    const inner = curve([[0, 6.4, -12.2, -2.5], [0.12, 5.9, -14.6, 3.2], [0.26, 3.6, -18.4, 7.4], [0.42, 1.9, -22.6, 9.6], [0.7, 1.7, -30, 10.4], [1, 1.9, -40, 10.6]]), outer = curve([[0, 14.6, -15.2, -5.2], [0.12, 14.0, -17.4, 0.8], [0.26, 12.1, -20.4, 4.2], [0.42, 11.2, -24.2, 5.8], [0.7, 12.6, -31, 5.8], [1, 14, -40, 5.6]]);
    const onPanel = (s: number, u: number, v: number, o: THREE.Vector3) => { const q = Math.sin(u * Math.PI) * 1.1; return o.set(s * lerp(inner(v, 1), outer(v, 1), u), lerp(inner(v, 2), outer(v, 2), u) + q * 0.35, lerp(inner(v, 3), outer(v, 3), u) + q); };
    const panels = [1, -1].map((s) => { const g = grid(10, 26, (u, v, o) => onPanel(s, u, v, o)), uv = g.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i)); return g; });
    const nape = grid(20, 5, (u, v, o) => { const a = Math.PI + (u - 0.5) * 3.5; o.set(Math.sin(a) * lerp(6.9, 14, v), -11.6 - 3.8 * v * v, -3.6 + Math.cos(a) * lerp(6.6, 9.6, v)); });
    const keptarM = mat.std({ map: keptarT, roughness: 0.6, bumpMap: bump.felt(), bumpScale: 0.6, side: THREE.DoubleSide }); for (const g of [...panels, nape]) coat.add(new THREE.Mesh(g, keptarM));
    // the fleece shows at every edge
    const curlT = canvasTexture(128, 128, (c) => { c.clearRect(0, 0, 128, 128); c.lineCap = 'round'; for (let i = 0; i < 60; i++) { const x = 64 + (rnd() - 0.5) * 74, g = i < 26 ? 170 + rnd() * 40 : 225 + rnd() * 30, L = 70 + rnd() * 50, ph = rnd() * 6; c.strokeStyle = `rgb(${g},${g},${g})`; c.lineWidth = 3.4 - (i / 60) * 1.2; c.beginPath(); for (let k = 0; k <= 12; k++) { const y = (k / 12) * L; c.lineTo(x + (64 - x) * 0.25 * (k / 12) + Math.sin(k * 1.15 + ph) * (3 + k * 0.55), y); } c.stroke(); } });
    const fleeceM = patch(new THREE.MeshStandardMaterial({ color: '#fff8ea', map: curlT, alphaTest: 0.4, roughness: 1, side: THREE.DoubleSide, envMapIntensity: 0.6 }), 'keptarfleece', (s) => { s.vertexShader = 'varying float vK;\n' + s.vertexShader.replace('#include <beginnormal_vertex>', 'vK=-position.y; vMapUv.y=1.0-vMapUv.y; vec3 objectNormal=normalize(vec3(position.x*1.6,0.5,1.0));'); s.fragmentShader = 'varying float vK;\n' + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb*=mix(vec3(0.62,0.54,0.46),vec3(1.04),smoothstep(0.0,0.6,vK));').replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal*=faceDirection;'); });
    const seats: [THREE.Vector3, THREE.Vector3][] = []; for (const s of [1, -1]) for (const [u, n, d] of [[0, 120, -1], [1, 104, 1]] as const) for (let i = 0; i < n; i++) { const v = (i + rnd()) / n, p = onPanel(s, u, v, V()); seats.push([p.add(V(between(-0.35, 0.35), between(-0.3, 0.3), between(-0.1, 0.5))), V(s * d * (0.9 + 0.5 * rnd()), between(-0.9, 0.5), between(-0.1, 0.9))]); }
    const fleece = new THREE.InstancedMesh(grid(2, 3, (u, k, o) => { const x = u * 2 - 1; o.set(x * 0.5, -k, 0.3 * Math.sin(k * 2.4) - 0.18 * x * x); }), fleeceM, seats.length); fleece.frustumCulled = false; coat.add(fleece);
    seats.forEach(([p, d], i) => { Y.copy(d).normalize().negate(); Z.set(between(-0.3, 0.3), 0.5, 1); X.crossVectors(Y, Z).normalize(); Z.crossVectors(X, Y).normalize(); const l = between(1.7, 2.5); fleece.setMatrixAt(i, M.makeBasis(X, Y, Z).scale(S.set(l * 1.05, l, l)).setPosition(p)); });

    // --- beech leaves: some lie on the hat until the horn blows
    const leafT = canvasTexture(256, 128, (c) => {
      c.clearRect(0, 0, 256, 128); [['#d9801c', '#8a3f0c'], ['#e8b030', '#a0600e']].forEach(([a, b], i) => { c.save(); c.translate(64 + i * 128, 64); c.fillStyle = a; c.beginPath(); c.moveTo(0, 56); c.bezierCurveTo(-46, 30, -40, -30, 0, -56); c.bezierCurveTo(40, -30, 46, 30, 0, 56); c.fill(); c.strokeStyle = b; c.lineWidth = 3; c.beginPath(); c.moveTo(0, 62); c.lineTo(0, -46); for (let k = -3; k < 4; k++) { c.moveTo(0, k * 13 + 8); c.lineTo(28, k * 13 - 8); c.moveTo(0, k * 13 + 8); c.lineTo(-28, k * 13 - 8); } c.stroke(); c.restore(); });
    });
    const NL = 20, leafG = grid(2, 3, (u, v, o) => { const x = u * 2 - 1, y = v * 2 - 1; o.set(x * 0.8, 0.22 * x * x + 0.18 * y * y, -y * 0.95); }), leaves = new THREE.InstancedMesh(leafG, mat.std({ map: leafT, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.7 }), NL); leaves.frustumCulled = false; head.add(leaves);
    { const uv = leafG.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 0.5); patch(leaves.material as THREE.MeshStandardMaterial, 'beech', (s) => { s.vertexShader = s.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n vMapUv.x+=mod(float(gl_InstanceID),2.0)*0.5;'); }); }
    const lie = Array.from({ length: NL }, (_, i) => { const top = i < 10, a = top ? rnd() * TAU : [-0.2, 0.25, 0.6, -1.2, -1.5, 1.2, 2.2, -2.4, 0.05, 3][i - 10], r = top ? 2 + rnd() * 5.6 : 11.9 + rnd() * 1.2, p = oval(a, r, 0, V()); p.y = top ? 9.75 + 0.02 * i : 0.62 + brim(a, 0, r); return { home: p, spin: rnd() * TAU, tilt: top ? 0 : 0.22, on: 1, p: V(), v: V(), w: V(), age: 0, s: between(0.9, 1.25) }; });
    const flying = new Particles({ max: 60, map: leafT, cols: 2, fadeIn: 0.1, fadeOut: 0.3 }), glint = new Particles({ max: 24, blending: 'add', fadeIn: 0.3, fadeOut: 0.6 }); air.add(flying.mesh); head.add(glint.mesh);

    // --- wind on the cheeks, the hat's shade
    const paint = new FacePaint(); paint.shadeTop(0.2, 0.75);
    for (const [i, s] of [[425, 1], [205, -1]] as const) { const [x, y] = paint.at(i), p = new Path2D(); p.ellipse(x + s * 10, y - 30, 60, 46, s * -0.3, 0, TAU); paint.soft(paint.make, p, 'rgba(206,62,44,0.26)', 26); }
    const warps = [{ at: 205, radius: 4.6, strength: 0 }, { at: 425, radius: 4.6, strength: 0 }];

    // --- the Carpathians, round and blue, with an echo that rolls through them
    const uCall = { value: new THREE.Vector4(0, 9, 0, 0) };
    const hills = new Overlay(`
      float x=uv.x*uAspect, y=uv.y+0.24*(1.0-uAmount)*(1.0-uAmount), tr=uAspect; a=0.0; col=vec3(0.0);
      float mist=noise(vec2(x*7.0+uTime*0.10,y*22.0));
      // light over the ridge
      lay(col,a,vec3(1.0,0.86,0.62),smoothstep(0.30,0.12,y)*0.30);
      for(int i=0;i<4;i++){ float f=float(i); float X=x*(3.6+f*1.1)+f*2.7;
        float h=0.172-0.038*f+(0.021-0.002*f)*sin(X)+0.009*sin(X*2.3+1.0+f)+0.003*sin(X*5.1+f)+(i==0?0.012*(1.0-abs(sin(X*1.4+0.6)))+0.004*sin(X*9.0):0.0);
        float go=uCall.y*1.15-f*0.16, back=1.55-(uCall.y-0.35-f*0.2)*0.85; float w1=(x/tr-(1.12-go))/0.085, w2=(x/tr-back)/0.12*step(1.0,uCall.y);
        float wave=uCall.x*(exp(-w1*w1)+0.45*exp(-w2*w2)*step(0.001,back)); h+=wave*(0.036-0.004*f);
        vec3 hi=i==0?vec3(0.42,0.58,0.80):i==1?vec3(0.25,0.44,0.68):i==2?vec3(0.09,0.25,0.36):vec3(0.30,0.50,0.20), lo=i==0?vec3(0.72,0.82,0.93):i==1?vec3(0.50,0.68,0.84):i==2?vec3(0.16,0.38,0.42):vec3(0.08,0.22,0.09);
        float d=y-h, d0=d; if(i>=1&&i<3){ float n=i==1?120.0:76.0; float cell=floor(x*n), fx=fract(x*n)-0.5, th=(i==1?0.008:0.015)*(0.45+0.75*hash21(vec2(cell,f)))*step(0.22,hash21(vec2(cell*0.37,f+3.0))); float row=fract(d*(i==1?340.0:200.0)); d-=th*max(0.0,1.0-abs(fx)*2.2)*(0.82+0.18*row); }
        float m=smoothstep(0.0022,-0.0012,d); lay(col,a,mix(hi,lo,smoothstep(0.004,-0.05,d0))+vec3(1.0,0.90,0.62)*(wave*exp(-abs(d0)*70.0)*0.75+(i==3?0.16:0.05)*smoothstep(0.012,0.0,abs(d0))),m*(i==0?0.86:1.0));
        lay(col,a,vec3(0.90,0.95,1.0),smoothstep(0.05,0.0,abs(y-h+0.030))*smoothstep(0.42,0.85,mist)*(i<3?0.55:0.0));
      }
      // the call itself: arcs that come in from where the horn leaves the picture
      vec2 c0=vec2(tr+0.05,uFace.y-0.055); float R=length((vec2(uv.x*uAspect,uv.y)-c0)*vec2(1.0,0.8)), fr=uCall.z; for(int i=0;i<3;i++){ float rr=fr*0.62-float(i)*0.085; float k=smoothstep(0.02,0.10,rr)*smoothstep(0.50,0.16,rr); float w=0.0045+0.010*rr; lay(col,a,vec3(1.0,0.93,0.68),k*smoothstep(w,w*0.35,abs(R-rr))*0.85*smoothstep(uFaceR*0.8,uFaceR*1.15,length(p*vec2(1.15,0.85)))); }
      // sheep on the meadow hop as the wave goes under them
      for(int i=0;i<5;i++){ float f=float(i), sx=tr*(0.10+0.195*f+0.03*sin(f*2.4)), X=sx*6.9+8.1; float h=0.058+0.015*sin(X)+0.009*sin(X*2.3+4.0)+0.003*sin(X*5.1+3.0); float go=uCall.y*1.15-0.48, w1=(sx/tr-(1.12-go))/0.10; float hop=uCall.x*exp(-w1*w1)*0.060+0.006*uBeat*step(0.5,fract(f*0.5+0.1)); float dir=mod(f,2.0)<0.5?1.0:-1.0;
        vec2 q=(vec2(x,y)-vec2(sx,h+0.004+hop))/(0.66+0.2*fract(f*0.37)); q.x*=dir; float leg=step(abs(abs(q.x)-0.0075),0.0014)*step(-0.013,q.y)*step(q.y,0.0); lay(col,a,vec3(0.16,0.12,0.14),leg);
        float an=atan(q.y-0.002,q.x), wool=length(vec2(q.x,(q.y-0.002)*1.35))-0.0145-0.0013*sin(an*9.0); lay(col,a,mix(vec3(0.72,0.72,0.78),vec3(1.0,0.99,0.95),smoothstep(-0.008,0.010,q.y)),smoothstep(0.0012,-0.0008,wool)); lay(col,a,vec3(0.17,0.13,0.15),smoothstep(0.0012,-0.0008,length((q-vec2(0.0165,0.0065))*vec2(1.0,1.3))-0.0062)); }`,
      { uniforms: { uCall }, head: 'uniform vec4 uCall; void lay(inout vec3 c,inout float a,vec3 k,float m){ m=clamp(m,0.0,1.0); float n=m+a*(1.0-m); c=(k*m+c*a*(1.0-m))/max(n,1e-4); a=n; }' });

    // --- life
    const wob = new Wobble(1.9, 0.3, 0.8), az = new Spring(0, 1.8, 0.6), el = new Spring(1.27, 2.4, 0.5), lift = new Spring(0, 1.9, 0.6), hatHop = new Spring(0, 3.2, 0.32), hops = [new Spring(0, 2.4, 0.3), new Spring(0, 2.4, 0.3)], puff = new Spring(0, 5, 0.3), looks = [0, 0];
    let was = 0, blow = 0, blown = false, sinceToot = 9, tootN = 0, callT = 9, callA = 0, blinkAt = 1.5, lookT = 0, chew = 0; const heads = [-9, -9, -9], dir = V(), mouth = V(), tip = V(), Qh = new THREE.Quaternion();
    return {
      head, torso, air, paint, warps, overlays: [hills],
      grade: { exposure: 1.02, contrast: 1.05, saturation: 1.1, shadows: '#123a6b', highlights: '#fff0cf', toning: 0.2, vignette: 0.28, vignetteColor: '#0d2540', bloom: 0.2 },
      update(f, dt, t, reveal, beat) {
        const x = f.expr; if (was <= 0.001 && reveal > 0) { blow = callA = 0; callT = sinceToot = 9; heads.fill(-9); lie.forEach((l) => { l.on = 1; l.age = 0; }); toots.forEach((r) => { r.age = 9; }); } was = reveal;
        wob.step(f, dt); const pHat = pop(reveal, 0, 0.42, 1.2), pCoat = pop(reveal, 0.08, 0.42, 0.8), pHorn = smooth01((reveal - 0.32) / 0.6), pSheep = pop(reveal, 0.34, 0.4, 2);
        // --- blowing
        const want = clamp01(Math.max(x.mouthOpen * 1.15, x.kiss * 1.1, x.cheekPuff * 1.3) - 0.1) * (reveal > 0.8 ? 1 : 0), on = blown ? want > 0.25 : want > 0.45; sinceToot += dt;
        if (on && !blown) { sinceToot = 9; lift.kick(4); }
        if (on && sinceToot > (tootN % 4 === 3 ? 0.62 : 0.36)) { sinceToot = 0; heads[tootN % 3] = 0; tootN++; if (callT > 1.1 || callA < 0.2) { callT = 0; callA = 1; } hatHop.kick(5); }
        blown = on; blow = damp(blow, on ? want : 0, on ? 12 : 5, dt); callT += dt; callA = damp(callA, on ? 1 : callT > 2.4 ? 0 : 0.8, on ? 6 : 1.6, dt); uCall.value.set(callA, callT, sinceToot < 1.4 ? sinceToot + 0.12 : 9, 0);
        for (let i = 0; i < 3; i++) { if (heads[i] > -1) { const before = heads[i]; heads[i] += dt * 2.5; if (before < 0.98 && heads[i] >= 0.98) { const r = toots.reduce((a, b) => (a.age > b.age ? a : b)); r.age = 0; hops[1].kick(26); hops[0].kick(12); } if (heads[i] > 1.2) heads[i] = -9; } }
        uToot.value.set(heads[0], heads[1], heads[2], t * 2.2); const p2 = puff.step(blow, dt); warps[0].strength = warps[1].strength = 0.2 * clamp01(p2) * (0.8 + 0.2 * Math.sin(t * 24));

        // --- hat
        const h = hatHop.step(0, dt); hat.visible = reveal > 0.005; hat.position.set(0, 7.35 + (1 - Math.min(1, pHat)) * 16 + Math.max(0, pHat - 1) * 5 + Math.max(-0.3, h) * 0.5 + beat.pulse * 0.10, -3.1); hat.scale.setScalar(lerp(0.6, 1, clamp01(pHat))); hat.rotation.set(-0.10 + wob.rx * 0.1 - h * 0.01, (1 - clamp01(pHat)) * 2.4, -0.055 + wob.rz * 0.1 + 0.012 * Math.sin(beat.pos * Math.PI));
        jHat.position.copy(hat.position); jHat.quaternion.copy(hat.quaternion); jHat.scale.copy(hat.scale); parts.visible = reveal > 0.02;
        uWind.value.set(wob.rz * 0.9 - 0.05 * blow * Math.sin(t * 31), -wob.rx * 0.9 + 0.25 * blow + 0.04 * beat.pulse - 0.12 * x.browUp, 0, t);
        const spread = 1 + 0.22 * Math.max(x.browUp, blow); plumes.forEach(([lean, back, len, w], i) => { E.set(-0.18 - back * 0.5, 0.35, 0.16 + lean * 0.75 * spread + 0.02 * Math.sin(t * 1.4 + i), 'ZXY'); Q.setFromEuler(E); feathers.setMatrixAt(i, M.compose(P.set(tuft.x - lean * 1.2, tuft.y, tuft.z - 0.3 * i), Q, S.set(w, len * pop(reveal, 0.3 + i * 0.03, 0.35), len))); }); feathers.instanceMatrix.needsUpdate = true;
        drops.forEach((d, i) => { d.rotation.set(wob.rx * 1.3 - hat.rotation.x - f.pitch * 0.5, 0, wob.rz * 1.5 - f.roll * -0.6 + 0.08 * Math.sin(beat.pos * Math.PI + i * 0.8)); });
        coat.visible = reveal > 0.05; coat.scale.set(lerp(0.7, 1, clamp01(pCoat)), Math.max(0.02, pCoat), lerp(0.7, 1, clamp01(pCoat))); coat.position.y = -40 * (1 - coat.scale.y);

        // --- the horn: carried upright beside the face, its far end nearly out of the picture; swings down across it to be blown
        const d = -f.pos.z, long = clamp(d * 0.635, 26, 56) * pHorn, up = clamp01(lift.step(blow > 0.1 ? 1 : 0, dt)), upS = smooth01(up);
        mark(f, mouth, 13, 14); mouth.x -= 0.3; mouth.z += 1.15; mouth.lerp(P.set(6.4, -10.5, 6.4), 1 - upS);
        const e = el.step(lerp(1.27 + 0.10 * Math.sin(t * 0.6) + 0.035 * Math.sin(beat.pos * Math.PI) + wob.rz * -0.25, 0.20 + 0.04 * Math.sin(t * 7), upS) - f.roll * (upS > 0.5 ? -0.25 : -0.7), dt), a = az.step(clamp(0.38 * upS - f.yaw * 0.7, -0.5, 0.45), dt);
        dir.set(Math.cos(a) * Math.cos(e), Math.sin(e), -Math.sin(a) * Math.cos(e) - 0.12 * (1 - upS)).normalize(); hornG.visible = reveal > 0.32; hornG.position.copy(mouth); hornG.quaternion.setFromUnitVectors(X.set(1, 0, 0), dir); hornG.scale.set(Math.max(0.001, long / LEN), 1, 1); tip.copy(mouth).addScaledVector(dir, long);
        toots.forEach((r, i) => { r.age += dt; const k = r.age / 0.9, s = k < 1 ? 1.6 + 10 * k : 0.0001; rings.setMatrixAt(i, M.compose(P.copy(tip).addScaledVector(dir, 14 * Math.min(1, k)), hornG.quaternion, S.setScalar(s))); rings.setColorAt(i, tone.setScalar(k < 1 ? (1 - k) * 0.8 * reveal : 0)); }); rings.visible = leaves.visible = reveal > 0.02; rings.instanceMatrix.needsUpdate = true; rings.instanceColor!.needsUpdate = true;

        // --- both sheep
        jHorn.position.copy(mouth).addScaledVector(dir, long * 0.8).add(P.set(0, lerp(-1.6, 1.0, upS), lerp(1.3, 0, upS))); jHorn.quaternion.copy(Qh.copy(f.quat).invert()).multiply(Q.setFromEuler(E.set(0.05, lerp(-0.25, -0.5, upS), clamp(-el.v * 0.10, -0.7, 0.7)))); jHorn.scale.setScalar(clamp01(pHorn * 2 - 1) + 0.0001);
        lookT -= dt; if (lookT < 0) { lookT = 1 + Math.random() * 2; looks[0] = (Math.random() - 0.4) * 1.0; looks[1] = (Math.random() - 0.5) * 0.8; } blinkAt -= dt; if (blinkAt < -0.15) blinkAt = 1.6 + Math.random() * 2.4; const bl = blinkAt < 0 ? Math.sin((-blinkAt / 0.15) * Math.PI) : 0; chew += dt * (4.5 + beat.level * 2);
        flock.forEach((s, i) => {
          const hop = Math.max(0, hops[i].step(0, dt)), fright = clamp01(hop * 0.6 + blow * 0.75), sw = Math.sin(beat.pos * Math.PI + i * 1.5);
          if (i === 0) { s.root.position.set(5.6, 0.75 + hop * 1.3, 11.4); s.root.rotation.set(0.05, 0.22, -0.04 + wob.rz * 0.3 - f.roll * 0.3); s.root.scale.setScalar(Math.max(0.0001, pSheep) * 0.98); }
          else { s.root.position.set(0, hop * 1.2, 0); s.root.scale.setScalar(1.05); }
          s.body.scale.set(1 + 0.13 * fright, 1 + 0.05 * fright - 0.05 * beat.pulse + 0.07 * Math.min(1, hop), 1 + 0.12 * fright); s.body.rotation.z = 0.06 * sw * (1 - fright);
          s.neck.rotation.set(-0.05 - 0.22 * fright - x.browUp * 0.18 + 0.12 * beat.pulse * (i ? 0.4 : 1), damp(s.neck.rotation.y, i === 0 ? lerp(looks[0], 0.75, blow) : looks[1], 6, dt), damp(s.neck.rotation.z, 0.13 * sw + (i ? 0 : f.roll * -0.5), 8, dt)); const baa = Math.max(x.smile * (0.5 + 0.5 * Math.sin(t * 34)) * (Math.sin(t * 5) > -0.2 ? 0.8 : 0.1), fright * 0.9); s.jaw.rotation.x = 0.12 + baa * 0.6; s.jaw.position.x = 0.12 * Math.sin(chew + i) * (1 - fright); s.jaw.position.y = -0.45 - 0.08 * (0.5 + 0.5 * Math.cos(chew + i)) * (1 - fright);
          const k = [x.blinkL, x.blinkR]; s.lids.forEach((l, n) => { const shut = clamp01(Math.max(bl, x.wink > 0.4 ? k[n] : 0)) * (1 - fright); l.rotation.set(lerp(-1.05 - 0.5 * fright, 0.95, shut), 0, 0); s.eyes[n].rotation.set(l.rotation.x * -1, 0, 0); s.eyes[n].scale.setScalar(1 + 0.2 * fright); });
          s.ears[0].rotation.set(0, -0.35, -0.25 + 0.7 * fright + 0.10 * Math.sin(t * 3 + i) + beat.pulse * 0.15); s.ears[1].rotation.set(0, 0.35, 0.25 - 0.7 * fright - 0.10 * Math.sin(t * 3.3 + i) - beat.pulse * 0.15);
          const hug = i ? 1 - upS : 0; s.legs.forEach((l, n) => { l.rotation.z = (n ? 1 : -1) * 0.35 * hug; }); s.legs[0].rotation.set(0.35 * Math.sin(beat.pos * Math.PI) - 0.6 * fright - 0.1, 0, 0); s.legs[1].rotation.set(-0.35 * Math.sin(beat.pos * Math.PI) - 0.6 * fright - 0.1, 0, 0); s.bell.rotation.set(-0.1 + 0.25 * beat.pulse, 0, 0.35 * sw + wob.rz * 1.2 + 0.4 * Math.sin(t * 30) * fright);
        });
        jHat.updateMatrixWorld(true); jHorn.updateMatrixWorld(true);

        // --- leaves
        const gust = on && blow > 0.4; Qh.copy(f.quat).invert();
        lie.forEach((l, i) => {
          if (l.on === 1 && gust && Math.random() < dt * 9) { l.on = 2; l.age = 0; l.p.copy(l.home).applyMatrix4(jHat.matrixWorld); l.v.set((Math.random() - 0.7) * 26, 14 + Math.random() * 16, 4 + Math.random() * 14); l.w.set(Math.random() * 9 - 4, Math.random() * 9 - 4, Math.random() * 6 - 3); }
          l.age += dt; let s = l.s * clamp01((reveal - 0.4) * 3);
          if (l.on === 2) { l.v.multiplyScalar(Math.exp(-1.1 * dt)); l.v.addScaledVector(Y.set(0, -26, 0).applyQuaternion(Qh), dt); l.p.addScaledVector(l.v, dt); E.set(l.w.x * l.age, l.spin + l.w.y * l.age, l.w.z * l.age); if (l.age > 1.7) { l.on = 3; l.age = 0; } s *= 1 - smooth01((l.age - 1.2) / 0.5); if (l.on === 3) s = 0; }
          else { P.copy(l.home); if (l.on === 3) { const k = clamp01((l.age - 1.5 - i * 0.12) / 0.9); P.y += (1 - k) * 12; P.x += Math.sin(k * 7 + i) * (1 - k) * 3; s *= smooth01(k * 5); if (k >= 1) l.on = 1; } l.p.copy(P).applyMatrix4(jHat.matrixWorld); E.set(l.tilt * Math.cos(l.spin), l.spin, 0.1 * Math.sin(i)); }
          leaves.setMatrixAt(i, M.compose(l.p, Q.setFromEuler(E), S.setScalar(Math.max(0.0001, s))));
        }); leaves.instanceMatrix.needsUpdate = true;
        flying.stream((2.2 + 16 * blow) * detail * reveal, dt, () => ({ x: blow > 0.3 ? 24 : (Math.random() - 0.5) * 50, y: blow > 0.3 ? Math.random() * 28 - 4 : 30, z: -6 - Math.random() * 16, vx: blow > 0.3 ? -34 - Math.random() * 22 : -3, vy: blow > 0.3 ? 4 : -7, life: 3 + Math.random() * 2, s0: 1.3 + Math.random() * 0.8, s1: 1.2, rot: Math.random() * 6, vr: Math.random() * 4 - 2, gravity: 2.5, sway: 7, frame: Math.random() < 0.5 ? 0 : 1, tumble: 0.7 })); flying.opacity = reveal; flying.update(dt);
        // sequins catch the light on a smile
        glint.stream((2 + 26 * x.smile + 6 * beat.pulse) * detail * (reveal > 0.8 ? 1 : 0), dt, () => { const a = (Math.random() - 0.5) * 2.4; oval(a, 10.6, [1.2, 3.2, 5.9][Math.floor(Math.random() * 3)], P); P.applyMatrix4(jHat.matrixWorld); return { x: P.x, y: P.y, z: P.z, life: 0.35 + Math.random() * 0.3, s0: 0.5, s1: 1.7, r: 1, g: 0.9, b: 0.65 }; }); glint.opacity = reveal; glint.update(dt);
      },
      dispose() { freeAll([head, torso, air]); for (const x of [bandT, bandM, featherT, bark, keptarT, curlT, leafT]) x.dispose(); flying.dispose(); glint.dispose(); paint.dispose(); hills.dispose(); },
    };
  },
};
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x)), tone = new THREE.Color();
export default def;
