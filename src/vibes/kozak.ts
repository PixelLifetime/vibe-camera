import { THREE, V, mat, patch, fuzz, canvasTexture, Particles, FacePaint, Overlay, pop, Spring, Wobble, clamp01, damp, lerp, smooth01, noise3, TAU, type VibeDef } from '../kit/index.ts';

/** Cossack Moustache: two long combed tails with a will of their own. They curl, droop, point, greet, get knotted, and play a small kobza like two hands. */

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
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); if (closed) seam(g, nu, nv);
  return g;
}
const seam = (g: THREE.BufferGeometry, nu: number, nv: number) => { const n = g.attributes.normal as THREE.BufferAttribute; for (let i = 0; i <= nv; i++) { const a = i * (nu + 1), b = a + nu, x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b), l = Math.hypot(x, y, z) || 1; n.setXYZ(a, x / l, y / l, z / l); n.setXYZ(b, x / l, y / l, z / l); } };
/** Round thing with half-axes. */
const egg = (x: number, y: number, z: number, w = 12, h = 8) => new THREE.SphereGeometry(1, w, h).scale(x, y, z);
/** Quick tube straight through the given points; r(k) is its radius. */
function wire(pts: THREE.Vector3[], r: (k: number) => number, sides = 5, flat = 1) {
  const n = pts.length - 1, t = V(), a = V(), b = V(), up = V(0.31, 0.2, 0.93);
  return grid(sides, n, (u, v, o) => {
    const i = Math.round(v * n), w = u * TAU, R = r(v); t.copy(pts[Math.min(n, i + 1)]).sub(pts[Math.max(0, i - 1)]).normalize();
    a.crossVectors(t, up).normalize(); b.crossVectors(a, t); o.copy(pts[i]).addScaledVector(a, Math.cos(w) * R).addScaledVector(b, -Math.sin(w) * R * flat);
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
  /** `code`: extra shader code; `vertex` may move `lp` (the point before its joint), `colour` runs when vKind, vObj, vTex, diffuseColor and roughnessFactor are known. */
  mesh(joints: THREE.Object3D[], o: THREE.MeshStandardMaterialParameters = {}, soft = 0, key = '', code: { head?: string; vertex?: string; colour?: string } = {}, uniforms: Record<string, THREE.IUniform> = {}) {
    const g = new THREE.BufferGeometry(), f = (a: number[], n: number) => new THREE.Float32BufferAttribute(a, n), us = Object.keys(uniforms).map((k) => `uniform ${typeof uniforms[k].value === 'number' ? 'float' : 'vec4'} ${k};`).join(' ');
    g.setAttribute('position', f(this.pos, 3)); g.setAttribute('normal', f(this.nor, 3)); g.setAttribute('uv', f(this.uvs, 2)); g.setAttribute('color', f(this.col, 3)); g.setAttribute('aux', f(this.aux, 4)); g.setIndex(this.idx);
    const m = patch(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, ...o }), 'kozbag' + key + joints.length, (s) => {
      s.uniforms.uJ = { value: joints.map((j) => j.matrixWorld) }; Object.assign(s.uniforms, uniforms);
      s.vertexShader = `attribute vec4 aux; varying vec3 vAux; varying vec3 vObj; varying vec2 vTex; uniform mat4 uJ[${joints.length}]; ${us}\n` + s.vertexShader.replace('#include <beginnormal_vertex>', 'mat4 jm=uJ[int(aux.x+0.5)]; vec3 objectNormal=mat3(jm)*normal;').replace('#include <begin_vertex>', `vec3 lp=position; ${code.vertex ?? ''} vec3 transformed=(jm*vec4(lp,1.0)).xyz; vAux=aux.yzw; vObj=position; vTex=uv;`);
      s.fragmentShader = `varying vec3 vAux; varying vec3 vObj; varying vec2 vTex; ${us} ${code.head ?? ''}\n` + s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor=vAux.x; float vKind=vAux.z;' + (code.colour ?? '')).replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vAux.y;');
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

const BLUE = '#1d4c9e', RED = '#c4141c', GOLD = '#e9b23c';

// ---------------------------------------------------------------- the moustache's body language
// A tail is a chain: NL knots that sit on the upper lip, then NF links with a heading each. Everything is written for the person's left (+x)
// and mirrored for the right. Heading 0 points outwards, PI/2 up, -PI/2 down; a pose may wind on beyond that, so that spirals unroll properly.
const NL = 6, NF = 18, NN = NL + NF, LONG = 17.5, STEP = LONG / NF;
/** Lip knots from the middle outwards: skin above and edge of the lip, first for the left side, then for the right. */
const LIP = [[164, 0, 164, 0], [393, 267, 167, 37], [391, 269, 165, 39], [322, 270, 92, 40], [410, 409, 186, 185], [287, 291, 57, 61]];
interface Pose { a: Float32Array; l: Float32Array; g: Float32Array; z: Float32Array }
const blank = (): Pose => ({ a: new Float32Array(NF), l: new Float32Array(NF).fill(1), g: new Float32Array(NF).fill(1), z: new Float32Array(NF) });
/** Pose from a function of u (0 at the corner of the mouth, 1 at the tip): heading, stretch, girth, forwards. */
const shape = (fn: (u: number) => number[], P = blank()) => { for (let i = 0; i < NF; i++) { const [a, l = 1, g = 1, z = 0] = fn(i / (NF - 1)); P.a[i] = a; P.l[i] = l; P.g[i] = g; P.z[i] = z; } return P; };
/** Pose that runs through points [x, y, forwards]. */
const trace = (pts: number[][], girth = 1) => {
  const q = new THREE.CatmullRomCurve3(pts.map(([x, y, z = 0]) => V(x, y, z))).getSpacedPoints(NF), P = blank(); let was = -0.4;
  for (let i = 0; i < NF; i++) { const dx = q[i + 1].x - q[i].x, dy = q[i + 1].y - q[i].y; let a = Math.atan2(dy, dx); while (a - was > Math.PI) a -= TAU; while (a - was < -Math.PI) a += TAU; P.a[i] = was = a; P.l[i] = Math.hypot(dx, dy) / STEP; P.z[i] = q[i + 1].z; P.g[i] = girth; }
  return P;
};
const mixIn = (T: Pose, P: Pose, w: number) => { if (w < 0.002) return; w = Math.min(1, w); for (let i = 0; i < NF; i++) { T.a[i] += (P.a[i] - T.a[i]) * w; T.l[i] += (P.l[i] - T.l[i]) * w; T.g[i] += (P.g[i] - T.g[i]) * w; T.z[i] += (P.z[i] - T.z[i]) * w; } };
const HUB = 0.24;
const POSES = {
  rest: shape((u) => [lerp(-0.42, -1.56, smooth01(u / 0.42)) + 0.75 * smooth01((u - 0.72) / 0.28)]),
  // a real spiral: each link is shorter than the last and turns more
  curl: (() => { let d = 0; return shape((u) => { const n = lerp(1.62, 0.42, u); d += n * STEP * 0.5; const a = -0.5 + 0.45 * smooth01(d / 3) + 2.15 * (Math.exp(0.118 * Math.max(0, d - 2.4)) - 1); d += n * STEP * 0.5; return [a, n, 1.02, 0.3 + 1.0 * u]; }); })(),
  droop: shape((u) => [lerp(-0.7, -1.78, smooth01(u / 0.26)) + 0.34 * smooth01((u - 0.55) / 0.45), 1.04, 0.86]),
  up: shape((u) => [-0.42 + 0.46 * smooth01(u / 0.14) + 1.44 * smooth01((u - 0.24) / 0.15), 0.96, 1 - 0.15 * smooth01((u - 0.3) / 0.1) + 0.6 * smooth01((u - 0.45) / 0.2) + 2.4 * smooth01((u - 0.68) / 0.2), 0.8]),
  heart: trace([[3.2, -3.9], [4.5, -1.7], [6.9, -0.5], [9.2, -1.8], [9.6, -4.8], [7.5, -8.6], [3.9, -12.2], [0.35, -14.6]]),
  point: shape((u) => [-0.42 + 0.62 * smooth01(u / 0.3) - 0.24 * smooth01((u - 0.5) / 0.5), 0.72, 1 + 0.25 * smooth01((u - 0.5) / 0.4)]),
  under: trace([[3.2, -4.3], [4.3, -7.2], [2.4, -10], [-1.6, -11.2], [-6, -10.6], [-11, -8.6]]),
  spin: shape((u) => [u < HUB ? -0.12 : 0, u < HUB ? 1.05 : 0.5, 1 + 0.35 * smooth01((u - 0.4) / 0.4), 1.2]),
  tap: trace([[3.2, -4.2], [6.6, -5], [10, -2.6], [11.4, 2], [11, 6], [9.6, 8.6]]),
  ear: trace([[3.2, -4.2], [6.5, -5.4], [9.9, -4.4], [11.6, -1.4], [11, 1.4, -2], [9.4, 1.6, -3.4]]),
  dust: trace([[3.2, -4.2], [6, -5.4], [9, -8.4], [11.6, -12], [13.4, -15.6]]),
  knot: trace([[3.2, -4.2], [3.4, -7.6, 0.2], [0.6, -10.2, 0.9], [-3.2, -10.6, 0.7], [-4.7, -12.6, 0], [-2.6, -14, -0.6], [0, -11.8, -0.9], [2.6, -13.4, 0], [4.2, -16.4, 0.4]], 0.72),
  fret: trace([[3.2, -4.2], [6.4, -5.2], [9.0, -7.4, 2.4], [10.0, -10.2, 5.4], [9.2, -13.2, 6.4], [6.8, -15.6, 4.6]], 0.92),
  pluck: trace([[3.2, -4.2], [6, -5.4], [8.8, -8.6, 1.4], [9.6, -13, 4.4], [7.8, -17.2, 5.6], [4.4, -20.4, 4]], 0.92),
};
/** How far in front of the face a tail runs. */
const front = (x: number, y: number) => { const X = Math.max(0, Math.abs(x) - 3.4), z = Math.max(-0.6, 5.35 - 0.05 * X * X); return lerp(z, 9.6, smooth01((-12.2 - y) / 5.5) * clamp01((11 - Math.abs(x)) / 4)); };
const girthC = curve([[0, 0.66], [0.05, 0.8], [0.1, 0.94], [0.17, 1.14], [0.24, 1.34], [0.32, 1.38], [0.45, 1.16], [0.6, 0.9], [0.75, 0.62], [0.88, 0.36], [1, 0.07]]);

const def: VibeDef = {
  id: 'kozak',
  colors: ['#1d4c9e', '#ff7461'],
  create({ rnd, detail }) {
    const head = new THREE.Group(), torso = new THREE.Group(), air = new THREE.Group();
    const between = (a: number, b: number) => a + rnd() * (b - a);
    const S = V(), P = V(), D = V(), Q = new THREE.Quaternion(), E = new THREE.Euler(), FWD = V(0, 0, 1);

    // --- the moustache: strands laid out across a tail (x up, y forwards, in shares of its girth; z along it), bent by the shader
    const knots = Array.from({ length: NN * 2 }, () => new THREE.Vector4(0, 0, 0, 0));
    const pos: number[] = [], nor: number[] = [], uvs: number[] = [], hue: number[] = [], idx: number[] = [];
    const strand = (s: number, w0: number, rho: number, r: number, k0: number, k1: number, sides: number, segs: number, tone: number, twist: number, core = 0) => {
      const o = pos.length / 3, rs = rnd();
      for (let i = 0; i <= segs; i++) { const q = i / segs, k = lerp(k0, k1, q), w = w0 + twist * k, out = core ? 1 : lerp(0.3, 1, smooth01(q / 0.14)), rr = r * (core ? 1 : Math.min(1, 0.25 + q / 0.08) * Math.pow(clamp01((1 - q) / 0.3), 0.55) + 0.02);
        for (let j = 0; j <= sides; j++) { const a = (j / sides) * TAU, x = Math.cos(a), y = Math.sin(a); pos.push(Math.cos(w) * rho * out + x * rr, Math.sin(w) * rho * out * 0.8 + y * rr * (core ? 0.8 : 1), k); nor.push(lerp(x, Math.cos(w), core ? 0 : 0.45), lerp(y, Math.sin(w), core ? 0 : 0.45), 0); uvs.push(j / sides + rs * 7, k); hue.push(s > 0 ? 0 : NN, tone, core ? 0.3 : clamp01(rho * 1.1 - 0.1)); } }
      for (let i = 0; i < segs; i++) for (let j = 0; j < sides; j++) { const a = o + i * (sides + 1) + j, b = a + sides + 1; if (s > 0) idx.push(a, b, a + 1, b, b + 1, a + 1); else idx.push(a, a + 1, b, b, a + 1, b + 1); }
    };
    for (const s of [1, -1]) {
      strand(s, 0, 0, 0.80, 0.0, 0.97, 8, 30, 0.2, 0, 1);
      for (let i = 0; i < 46; i++) { const late = i % 3 === 0; strand(s, i * 2.399, between(0.70, 0.98), between(0.17, 0.30), late ? between(0.03, 0.2) : between(0, 0.03), i % 4 === 0 ? between(0.62, 0.9) : between(0.94, 1), 3, 23, rnd(), 2.3); }
      for (let i = 0; i < 16; i++) strand(s, i * 2.1 + 0.4, between(1.0, 1.22), between(0.045, 0.075), between(0.02, 0.3), between(0.55, 0.98), 3, 13, 0.6 + 0.4 * rnd(), 2.0);
      // the brush over the lip
      for (let i = 0; i < 12; i++) strand(s, between(-2.6, -1.0) + Math.PI, between(0.8, 0.95), between(0.13, 0.2), i * 0.014, i * 0.014 + between(0.1, 0.2), 3, 7, rnd(), 5);
    }
    const hairG = new THREE.BufferGeometry(); hairG.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); hairG.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); hairG.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); hairG.setAttribute('aHue', new THREE.Float32BufferAttribute(hue, 3)); hairG.setIndex(idx);
    const hairM = patch(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.5, envMapIntensity: 0.55 }), 'kozakhair', (s) => {
      s.uniforms.uN = { value: knots };
      s.vertexShader = `attribute vec3 aHue; uniform vec4 uN[${NN * 2}]; varying vec3 vT; varying vec4 vH;\n` + s.vertexShader.replace('#include <beginnormal_vertex>', `
        int o=int(aHue.x+0.5); float sd=o>0?-1.0:1.0, kx=clamp(position.z,0.0,0.9999)*${(NN - 1).toFixed(1)}; int i=int(kx); float t=kx-float(i);
        vec4 b=uN[o+i], c=uN[o+i+1], a=i>0?uN[o+i-1]:b*2.0-c, d=i<${NN - 2}?uN[o+i+2]:c*2.0-b;
        vec4 p1=c-a, p2=2.0*a-5.0*b+4.0*c-d, p3=3.0*b-a-3.0*c+d, ct=0.5*(2.0*b+p1*t+p2*t*t+p3*t*t*t); vec3 tg=normalize((p1+2.0*p2*t+3.0*p3*t*t).xyz+vec3(1e-5*sd,0.0,0.0));
        vec3 up=normalize(cross(vec3(0.0,0.0,1.0),tg)+vec3(0.0,1e-5,0.0))*sd, fw=cross(tg,up)*sd; vec3 objectNormal=normalize(up*normal.x+fw*normal.y); vT=normalMatrix*tg*sd; vH=vec4(uv,aHue.yz);`)
        .replace('#include <begin_vertex>', 'vec3 transformed=ct.xyz+(up*position.x+fw*position.y)*max(0.0,ct.w);');
      s.fragmentShader = `varying vec3 vT; varying vec4 vH; float h1(float x){ return fract(sin(x*12.9898)*43758.5453); } float n1(float x){ float i=floor(x); return mix(h1(i),h1(i+1.0),smoothstep(0.0,1.0,x-i)); }\n` + s.fragmentShader
        .replace('#include <color_fragment>', `#include <color_fragment>
          float fine=0.6*n1(vH.x*23.0+vH.y*3.0)+0.4*n1(vH.x*61.0-vH.y*5.0), wide=n1(vH.x*5.0+40.0); vec3 deep=vec3(0.010,0.0055,0.0045), warm=vec3(0.052,0.021,0.011), glow=vec3(0.17,0.070,0.028);
          diffuseColor.rgb=mix(deep,warm,clamp(vH.z*0.75+(fine-0.5)*0.7+0.1,0.0,1.0)); diffuseColor.rgb=mix(diffuseColor.rgb,glow,smoothstep(0.72,1.0,vH.z)*0.55*smoothstep(0.1,0.6,vH.y)+0.25*smoothstep(0.7,1.0,vH.y)*fine); diffuseColor.rgb*=mix(0.25,1.0,vH.w);`)
        .replace('#include <opaque_fragment>', `
          vec3 T=normalize(vT), Vw=normalize(vViewPosition), sp=vec3(0.0); float sh=(fine-0.5)*0.34+(wide-0.5)*0.16;
          vec3 T1=normalize(T+normal*(sh+0.06)), T2=normalize(T+normal*(sh-0.20));
          #if NUM_DIR_LIGHTS > 1
          vec3 H=normalize(directionalLights[0].direction+Vw); float a1=dot(T1,H), a2=dot(T2,H), wr=smoothstep(-0.35,0.55,dot(normal,directionalLights[0].direction));
          sp+=directionalLights[0].color*wr*(vec3(0.42,0.38,0.33)*pow(max(0.0,1.0-a1*a1),110.0)+vec3(0.20,0.085,0.035)*pow(max(0.0,1.0-a2*a2),18.0));
          H=normalize(directionalLights[1].direction+Vw); a1=dot(T1,H); sp+=directionalLights[1].color*smoothstep(-0.2,0.6,dot(normal,directionalLights[1].direction))*vec3(0.34,0.27,0.22)*pow(max(0.0,1.0-a1*a1),60.0);
          #endif
          float rim=pow(1.0-abs(dot(Vw,normal)),3.0); sp+=hemisphereLights[0].skyColor*vec3(0.16,0.085,0.04)*rim*smoothstep(-0.4,0.6,normal.y);
          outgoingLight+=sp*mix(0.25,1.0,vH.w)*(0.55+0.9*fine);\n#include <opaque_fragment>`);
    });
    const tache = new THREE.Mesh(hairG, hairM); tache.frustumCulled = false; head.add(tache);

    // --- hat: a band of grey lambskin, a red silk bag that falls to one side
    const hat = new THREE.Group(); head.add(hat); const HATY = 7.0;
    const curls = (light: boolean) => canvasTexture(1024, 320, (c, w, h) => {
      let q = 1; const r = () => { q = (q * 16807) % 2147483647; return q / 2147483647; }; c.fillStyle = light ? '#69676c' : '#484848'; c.fillRect(0, 0, w, h); c.lineCap = 'round';
      for (let i = 0; i < 2600; i++) { const x = r() * w, y = r() * h, R = 3.5 + r() * 6.5, a = r() * TAU, dir = r() < 0.5, g = 122 + r() * 74, L = 3.6 + r() * 2.4; for (const dx of x < 40 ? [0, w] : x > w - 40 ? [0, -w] : [0]) { const arc = (rr: number, st: string, lw: number, l0: number, l1: number) => { c.strokeStyle = st; c.lineWidth = lw; c.beginPath(); c.arc(x + dx, y, rr, dir ? a + l0 : a - l1, dir ? a + l1 : a - l0); c.stroke(); };
        arc(R, light ? 'rgba(52,50,57,0.5)' : 'rgba(0,0,0,0.55)', 9, 0, L); arc(R, light ? `rgb(${g * 0.86},${g * 0.85},${g * 0.87})` : `rgb(${g * 0.8},${g * 0.8},${g * 0.8})`, 6, 0.1, L - 0.1); arc(R - 0.6, light ? `rgba(${g + 8},${g + 6},${g + 5},0.7)` : `rgb(${g + 30},${g + 30},${g + 30})`, 2.6, 0.3, L - 0.5); } }
    }, { linear: !light, repeat: [1, 1] });
    const bandC = curve([[0, 9.0, 1.6], [0.07, 9.15, 0.2], [0.14, 9.8, -0.25], [0.23, 10.4, 0.5], [0.5, 10.75, 4.6], [0.76, 11.2, 8.6], [0.86, 10.9, 9.9], [0.94, 10.1, 10.2], [1, 9.2, 9.4]]);
    const bandG = grid(112, 20, (u, v, o) => { const a = u * TAU - Math.PI, y = bandC(v, 2), n = 0.5 * noise3(Math.sin(a) * 9, y * 0.95, Math.cos(a) * 9) + 0.24 * noise3(Math.sin(a) * 18, y * 1.9, Math.cos(a) * 18), r = bandC(v, 1) + (v > 0.1 && v < 0.97 ? n : 0); o.set(Math.sin(a) * r * 0.965, y + n * 0.25, Math.cos(a) * r * 1.02 - 3); }, true);
    { const uv = bandG.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2, uv.getY(i) * 0.8); }
    const furMap = curls(true), furBump = curls(false); furMap.wrapS = furBump.wrapS = THREE.RepeatWrapping;
    hat.add(new THREE.Mesh(bandG, fuzz(new THREE.MeshStandardMaterial({ map: furMap, bumpMap: furBump, bumpScale: 3.2, roughness: 0.82, side: THREE.DoubleSide, envMapIntensity: 0.6 }), 0.4)));
    hat.add(new THREE.Mesh(new THREE.CircleGeometry(9.6, 40).rotateX(Math.PI / 2).translate(0, 2.4, -3), mat.std({ color: '#5a0a12', roughness: 0.9, side: THREE.DoubleSide })));
    // the bag: rings that tip over more and more, so that it folds and hangs; [x, y, tip, half-width, half-depth]
    const ringsB = [[0, 9.0, 0, 9.7, 9.8], [0, 10.6, 0.03, 10.3, 10.4], [-0.5, 12.0, 0.14, 9.6, 9.9], [-3.4, 13.3, 0.5, 6.7, 8.6], [-7.6, 13.3, 1.15, 3.5, 6.9], [-10.9, 11.6, 1.9, 2.3, 5.5], [-12.5, 8.2, 2.7, 1.7, 4.4], [-12.9, 4.4, 3.0, 1.3, 3.2], [-13.0, 0.9, 3.1, 0.9, 1.9], [-13.0, -1.3, 3.14, 0.45, 0.5]];
    const bagC = curve(ringsB.map((r, i) => [i / 9, ...r])), BU = 40, BV = 32, bagG = grid(BU, BV, (u, v, o) => o.set(u, v, 0), true), bagRest: Float32Array = new Float32Array((BU + 1) * (BV + 1) * 3), silkM = mat.satin('#ffffff', { roughness: 0.36, envMapIntensity: 1.15, map: canvasTexture(512, 256, (c) => {
      c.fillStyle = '#b30f1c'; c.fillRect(0, 0, 512, 256); for (let i = 0; i < 40; i++) { const x = (i / 40) * 512 + rnd() * 6, w = 6 + rnd() * 16, g = c.createLinearGradient(x - w, 0, x + w, 0), a = 0.05 + rnd() * 0.16; g.addColorStop(0, 'rgba(70,0,10,0)'); g.addColorStop(0.5, `rgba(70,0,10,${a})`); g.addColorStop(1, 'rgba(70,0,10,0)'); c.fillStyle = g; c.fillRect(x - w, 0, w * 2, 256); }
      const g = c.createLinearGradient(0, 256, 0, 200); g.addColorStop(0, 'rgba(50,0,8,0.75)'); g.addColorStop(1, 'rgba(50,0,8,0)'); c.fillStyle = g; c.fillRect(0, 200, 512, 56);
      for (let q = 0; q < 4; q++) for (const [lw, s, d] of [[13, '#7a4a0c', []], [9, '#e2a532', []], [4, '#ffe9a2', [5, 4]]] as const) { c.strokeStyle = s; c.lineWidth = lw; c.setLineDash([...d]); c.beginPath(); c.moveTo(q * 128 + 64, 0); c.lineTo(q * 128 + 64, 256); c.stroke(); } c.setLineDash([]);
    }) });
    for (let i = 0; i <= BV; i++) for (let j = 0; j <= BU; j++) { const v = i / BV, a = (j / BU) * TAU, e = smooth01(v * 3), f = 0.32 * e * Math.sin(a * 7 + v * 5) * (1 - 0.5 * v) + 0.22 * e * Math.sin(a * 13 - v * 9 + 1); bagRest.set([Math.cos(a) * (bagC(v, 4) + f), Math.sin(a) * (bagC(v, 5) + f), v], (i * (BU + 1) + j) * 3); }
    const bagM = new THREE.Mesh(bagG, silkM); bagM.frustumCulled = false; hat.add(bagM); bagM.position.set(0, 0, -3); bagM.rotation.y = 0.72; bagM.updateMatrix();

    // --- small parts on the head: gold braid round the hat, the tassel, the dots under two exclamation marks
    const jHat = joint(), jTas = joint(), dots = [joint(), joint()], hbag = new Bag(), goldI: Ink = (c, _u, v) => { c.set('#f4c552').lerp(C('#a86f16'), 0.5 + 0.5 * Math.sin(v * 900)); };
    for (const q of [0, 1]) hbag.add(wire(Array.from({ length: 101 }, (_, i) => { const a = (i / 100) * TAU, w = a * 22 + q * Math.PI; return V(Math.sin(a) * (10.45 + 0.2 * Math.cos(w)) * 0.97, 10.2 + 0.24 * Math.sin(w), Math.cos(a) * (10.45 + 0.2 * Math.cos(w)) * 1.01 - 3); }), () => 0.27, 4), (c) => { c.set(q ? '#ffd778' : '#d99a2c'); }, 0, 0.32, 0.7);
    hbag.add(egg(0.75, 0.8, 0.75, 12, 9).translate(0, -0.2, 0), (c, u) => { c.set('#ffd262').lerp(C('#a86a14'), 0.5 + 0.5 * Math.sin(u * TAU * 9)); }, 1, 0.35, 0.6).add(wire(Array.from({ length: 17 }, (_, i) => V(Math.sin((i / 16) * TAU) * 0.55, -0.95, Math.cos((i / 16) * TAU) * 0.55)), () => 0.16, 5), '#ffe08a', 1, 0.3, 0.7);
    for (let i = 0; i < 34; i++) { const a = i * 2.4, r = 0.14 + 0.52 * Math.sqrt(i / 34), l = between(3.0, 3.6), w = 1.55; hbag.add(wire([V(Math.sin(a) * r, -0.9, Math.cos(a) * r), V(Math.sin(a) * r * 1.35, -1.9, Math.cos(a) * r * 1.35), V(Math.sin(a + 0.1) * r * w, -0.9 - l, Math.cos(a + 0.1) * r * w)], (k) => 0.12 - 0.03 * k, 3), (c, _u, v) => { c.set(i % 3 ? '#f0b838' : '#c98a20').lerp(C('#fff0b0'), v * 0.35); }, 1, 0.45, 0.35); }
    dots.forEach((_, i) => { hbag.add(egg(1.15, 1.15, 1.0, 14, 10), (c, u, v, _p, n) => { c.set('#1a0c07').lerp(C('#6a3418'), clamp01(0.25 + 0.5 * n.y + 0.45 * Math.sin(u * 70 + v * 6))); }, 2 + i, 0.42); });
    // a crested lark that thinks the hat is a good place to sing from
    const lark = joint(), larkH = joint(0, 1.25, 0.85, lark), larkJ = joint(0, -0.05, 0.42, larkH), larkW = [1, -1].map((s) => joint(s * 0.62, 0.45, 0.35, lark)), down1 = C('#f4e6c6'), brown = C('#9a7040'), dark = C('#4a3018');
    const plume: Ink = (c, _u, _v, p, n) => { c.copy(brown).lerp(dark, clamp01(0.35 + 0.6 * Math.sin(p.x * 11 + p.z * 3) * Math.sin(p.z * 7))).lerp(down1, clamp01(-n.y * 1.5 - 0.05 + n.z * 0.35)); };
    hbag.add(egg(0.85, 0.80, 1.25, 11, 8).rotateX(-0.35), plume, 4, 0.9).add(egg(0.60, 0.56, 0.62, 10, 8).translate(0, 0.12, 0.05), plume, 5, 0.9).add(wire([V(0, 0.45, -0.05), V(0, 0.92, -0.35), V(0, 1.12, -0.75)], (k) => 0.24 * (1.08 - k), 4, 0.6), brown, 5, 0.9).add(wire([V(0, 0.12, 0.55), V(0, 0.08, 0.9), V(0, 0, 1.22)], (k) => 0.17 * (1.08 - k), 5), '#6a5038', 5, 0.4).add(wire([V(0, 0.08, 0.12), V(0, 0.03, 0.45), V(0, 0, 0.72)], (k) => 0.14 * (1.08 - k), 5), '#8a6a48', 6, 0.4).add(wire([V(0, -0.1, -0.9), V(0, -0.35, -1.7), V(0, -0.5, -2.4)], () => 0.42, 5, 0.2), dark, 4, 0.9);
    for (const s of [1, -1]) { hbag.add(egg(0.12, 0.13, 0.13, 7, 5).translate(s * 0.50, 0.22, 0.30), '#0c0808', 5, 0.08).add(egg(0.035, 0.04, 0.04, 4, 3).translate(s * 0.60, 0.28, 0.36), '#ffffff', 5, 0.1).add(wire([V(s * 0.3, -0.6, 0.1), V(s * 0.32, -1.05, 0.2), V(s * 0.32, -1.1, 0.55)], () => 0.06, 4), '#c08a5a', 4, 0.6); hbag.add(grid(4, 6, (u, v, o) => { const w = (u - 0.45) * 1.25 * Math.sin((0.2 + 0.8 * v) * Math.PI) ** 0.5; o.set(s * (0.12 + 0.16 * Math.sin(u * 3)), 0.1 - 0.35 * v + w * 0.5, -v * 1.9 + 0.1 - w * 0.2); }), (c, u, v) => { c.copy(brown).lerp(u < 0.3 || Math.sin(v * 26) > 0.3 ? dark : down1, 0.5); }, s > 0 ? 7 : 8, 0.9); }
    const small = hbag.mesh([jHat, jTas, ...dots, lark, larkH, larkJ, ...larkW], { envMapIntensity: 1.1 }, 0.1, 'hat'); head.add(small);

    // --- blue zhupan: good cloth, a narrow standing collar lined with red, a close row of buttons with gold loops
    const fy = curve([[0, -14.9, 2.6], [0.08, -16.0, 4.0], [0.25, -20.5, 6.4], [0.5, -28, 7.8], [0.6, -32, 8.0], [1, -66, 9]]), sy = curve([[0, 7.0, -13.2], [0.08, 9.2, -13.7], [0.22, 15.6, -15.4], [0.34, 20.6, -18.0], [0.46, 23.6, -23], [0.6, 24.8, -30], [1, 27, -66]]);
    const onCoat = (a: number, v: number, o: THREE.Vector3, off = 0) => { const s = Math.sin(a), c = Math.cos(a), k = s * s, arm = Math.exp(-(((Math.abs(a) - 0.93) / 0.11) ** 2)) * smooth01((v - 0.36) / 0.16), f = (v > 0.12 ? 0.30 * smooth01((v - 0.12) * 4) * Math.sin(a * 7 + v * 9 * Math.sign(a)) * Math.abs(s) : 0) - 2.2 * arm, sg = Math.sign(s) * Math.abs(s) ** 0.85; return o.set(sg * (sy(v, 1) + off + f), lerp(fy(v, 1), sy(v, 2), k), c * (fy(v, 2) + 4 + off + f) - 4 + off * 0.3); };
    const coatT = canvasTexture(1024, 1024, (c) => {
      const g0 = c.createLinearGradient(0, 0, 0, 1024); g0.addColorStop(0, '#12306c'); g0.addColorStop(0.3, '#193f86'); g0.addColorStop(1, '#122e66'); c.fillStyle = g0; c.fillRect(0, 0, 1024, 1024); c.lineCap = 'round';
      // Folds of one kind share one blurred stroke: every blur costs a pass over the whole picture.
      const folds = new Map<string, Path2D>(), fold = (x0: number, y0: number, x1: number, y1: number, bx: number, w: number, s: string) => { const k = w + '|' + s, p = folds.get(k) ?? new Path2D(); folds.set(k, p); p.moveTo(x0, y0); p.quadraticCurveTo(bx, (y0 + y1) / 2, x1, y1); };
      const seams: (() => void)[] = [];
      for (const s of [1, -1]) { const X = (x: number) => 512 + s * x; fold(X(203), 350, X(205), 1060, X(200), 34, 'rgba(3,8,30,0.85)'); fold(X(236), 380, X(250), 1060, X(240), 22, 'rgba(110,150,225,0.28)');
        for (let i = 0; i < 6; i++) { const y = 330 + i * 44, l = 1 - i * 0.08; fold(X(196), y, X(196 - 130 * l), y - 26 + i * 34, X(130), 15, 'rgba(4,12,44,0.50)'); fold(X(192), y - 15, X(196 - 118 * l), y - 44 + i * 34, X(128), 7, 'rgba(120,160,235,0.30)'); }
        for (let i = 0; i < 6; i++) { const y = 400 + i * 90; fold(X(214), y, X(330), y + 50 + rnd() * 40, X(270), 16, 'rgba(4,12,44,0.46)'); fold(X(218), y - 18, X(320), y + 30 + rnd() * 30, X(270), 7, 'rgba(120,160,235,0.28)'); }
        seams.push(() => { c.strokeStyle = 'rgba(8,20,60,0.75)'; c.lineWidth = 4; c.beginPath(); c.moveTo(X(180), 40); c.bezierCurveTo(X(300), 120, X(300), 260, X(296), 420); c.stroke(); c.strokeStyle = 'rgba(140,180,245,0.35)'; c.lineWidth = 1.5; c.setLineDash([7, 6]); c.beginPath(); c.moveTo(X(172), 40); c.bezierCurveTo(X(290), 120, X(290), 260, X(286), 420); c.stroke(); c.setLineDash([]); }); }
      for (const [k, p] of folds) { const [w, s] = k.split('|'); c.save(); c.filter = `blur(${+w * 0.55}px)`; c.strokeStyle = s; c.lineWidth = +w; c.stroke(p); c.restore(); } seams.forEach((f) => f());
      for (const [x, w, s] of [[512 + 30, 10, 'rgba(5,14,46,0.55)'], [512 + 22, 8, '#b57f1e'], [512 + 22, 4, '#ffdc80'], [512 - 26, 8, '#b57f1e'], [512 - 26, 4, '#ffdc80']] as const) { c.strokeStyle = s; c.lineWidth = w; c.beginPath(); c.moveTo(x, 0); c.lineTo(x, 1024); c.stroke(); }
      for (const X of [0, 760]) { c.fillStyle = '#a50f18'; c.fillRect(X, 900, 264, 124); c.fillStyle = '#e2a532'; c.fillRect(X, 892, 264, 12); } // red cuffs
      for (let i = 0; i < 9000; i++) { c.fillStyle = `rgba(${rnd() < 0.5 ? '190,215,255' : '4,12,40'},0.06)`; c.fillRect(rnd() * 1024, rnd() * 1024, 2 + rnd() * 5, 1); }
    });
    const coatG = grid(88, 30, (u, v, o) => onCoat((u - 0.5) * 4.7, v, o)); { const uv = coatG.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i)); }
    const coat = new THREE.Group(); torso.add(coat); coat.add(new THREE.Mesh(coatG, mat.velvet('#ffffff', { map: coatT, bumpScale: 0.25 })));

    const jCoat = joint(), kob = joint(-3.2, -21.6, 10.2, jCoat), tb = new Bag();
    for (const side of [0, 1]) tb.add(grid(52, 6, (u, v, o) => { const a = lerp(-2.95, 2.95, u), r = 6.9 + 0.5 * v + (side ? -0.32 : 0) + 0.12 * Math.sin(v * Math.PI), cf = Math.cos(a); o.set(Math.sin(a) * r * 1.02, lerp(-13.7, -14.9, 0.5 + 0.5 * cf) - 0.5 + v * (2.5 + 0.7 * (1 - cf) * 0.5), cf * r * 0.94 - 3.7); }), (c, _u, v) => { c.set(side ? '#a50f18' : '#183e85'); if (v > 0.86) c.set('#f0bd4a'); if (!side) c.multiplyScalar(0.72 + 0.3 * v); }, 0, 0.85);
    for (let i = 0; i < 13; i++) { const v = 0.035 + i * 0.0385; onCoat(-0.012, v, P, 0.25); const x = P.x, y = P.y, z = P.z; tb.add(egg(0.52, 0.52, 0.36, 12, 8).translate(x, y, z + 0.2), (c, _u, _v, _p, n) => { c.set('#ffd571').lerp(C('#8f5a10'), clamp01(0.5 - n.y * 0.6)); }, 0, 0.22, 0.85); for (const s of [1, -1]) for (const q of [0.16, -0.16]) tb.add(wire([V(x + s * 0.3, y + q, z), V(x + s * 1.3, y + q * 1.3, z - 0.02), V(x + s * 2.3, y + q * 0.6, z - 0.16), V(x + s * 2.65, y, z - 0.2)], () => 0.13, 4), '#e8b03a', 0, 0.35, 0.6); }
    // sash of red silk
    tb.add(grid(56, 10, (u, v, o) => { const a = (u - 0.5) * 3.5, q = lerp(0.595, 0.675, v); onCoat(a, q, o, 0.55 + 0.5 * Math.sin(v * Math.PI) + 0.22 * Math.sin(v * 19 + 3 * Math.sin(a * 2))); }), (c, u, v) => { c.set('#d0151f').lerp(C('#6d0610'), clamp01(0.5 - 0.5 * Math.sin(v * 38 + 3 * Math.sin((u - 0.5) * 7)))); if (v < 0.06 || v > 0.94) c.set(GOLD); }, 0, 0.38, 0.1);

    // --- kobza: round belly, short neck, a carved sun in its board, strings on the neck and five short ones beside
    const outl = (a: number, k: number, o: THREE.Vector3) => o.set(Math.sin(a) * 5.0 * (1 - 0.13 * Math.cos(a)) * k, (Math.cos(a) * 5.9 + (Math.cos(a) > 0 ? 0.5 * Math.cos(a) ** 6 : 0)) * k, 0);
    tb.add(grid(48, 12, (u, v, o) => { outl(u * TAU, v, o); o.z = 0.32 * (1 - v * v); }, true), (c, _u, v, p) => { c.set('#eebf74').lerp(C('#c07a30'), 0.6 * v * v); const r = Math.hypot(p.x, p.y - 0.7); if (r < 1.55) c.set('#20100a'); if (v > 0.93) c.set('#3a1a0a'); return r < 1.75 ? 0 : 2; }, 1, 0.24);
    tb.add(grid(48, 9, (u, v, o) => { const e = v * Math.PI * 0.5; outl(u * TAU, Math.cos(e) ** 0.7, o); o.z = -3.6 * Math.sin(e); }, true), (c, u, v) => { c.set(Math.floor(u * 16) % 2 ? '#8a3f16' : '#a9581f').multiplyScalar(1 - 0.35 * v); }, 1, 0.22);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; tb.add(egg(0.2, 0.62, 0.1, 6, 5).translate(0, 0.95, 0).rotateZ(a).translate(0, 0.7, 0.38), '#d99a4c', 1, 0.35); tb.add(egg(0.11, 0.11, 0.08, 6, 4).translate(Math.sin(a + 0.26) * 2.0, 0.7 + Math.cos(a + 0.26) * 2.0, 0.33), '#7a1a14', 1, 0.4); } tb.add(wire(Array.from({ length: 33 }, (_, i) => V(Math.sin((i / 32) * TAU) * 1.68, 0.7 + Math.cos((i / 32) * TAU) * 1.68, 0.34)), () => 0.12, 5), '#6a2d10', 1, 0.3); tb.add(egg(0.3, 0.3, 0.14, 8, 6).translate(0, 0.7, 0.38), '#d99a4c', 1, 0.35);
    const slab = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, bend = 0) => { const g = new THREE.BoxGeometry(1, 1, 1, 1, 6, 1), p = g.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) { const k = p.getY(i) + 0.5; p.setXYZ(i, p.getX(i) * 2 * lerp(x0, x1, k), lerp(y0, y1, k), lerp(z0, z1, p.getZ(i) + 0.5) - bend * k * k); } g.computeVertexNormals(); return g; };
    tb.add(slab(0.95, 0.72, 4.6, 14.2, -0.75, 0.42), '#8a4418', 1, 0.3).add(slab(0.8, 0.6, 3.6, 14.2, 0.4, 0.66), (c) => { c.set('#2a130b'); }, 1, 0.3).add(slab(0.85, 1.05, 14.1, 18.0, -0.55, 0.4, 2.2), '#9a5020', 1, 0.3).add(egg(1.1, 0.8, 0.5, 10, 7).translate(0, 18.1, -2.3), '#7a3a14', 1, 0.3).add(slab(0.75, 0.75, 14.0, 14.35, 0.3, 0.9), '#f4ead2', 1, 0.4);
    for (let i = 0; i < 5; i++) tb.add(slab(0.78, 0.78, 7 + i * 1.55, 7.12 + i * 1.55, 0.6, 0.78), '#e9d8b0', 1, 0.35); tb.add(slab(1.55, 1.55, -3.55, -3.05, 0.2, 0.75), '#2a130b', 1, 0.35);
    for (let i = 0; i < 4; i++) { const x = (i - 1.5) * 0.36; tb.add(wire([V(x * 1.7, -3.2, 0.85), V(x * 1.45, 1, 0.98), V(x * 1.2, 6, 0.98), V(x, 14.2, 0.95)], () => 0.045, 3), '#fff3d0', 1, 0.2, 0.6, 3 + i * 0.1); const s = i % 2 ? 1 : -1; tb.add(wire([V(s * 0.8, 15 + (i >> 1) * 1.5, -0.7 - (i >> 1) * 0.6), V(s * 2.0, 15.1 + (i >> 1) * 1.5, -0.7 - (i >> 1) * 0.6)], (k) => 0.17 + 0.16 * smooth01(k * 2 - 1), 6), '#2a130b', 1, 0.3); }
    for (let i = 0; i < 5; i++) { const a = 0.62 + i * 0.2; outl(a, 0.94, P); tb.add(wire([V(0.95 + i * 0.14, -3.2, 0.85), V(lerp(0.95, P.x, 0.5) + i * 0.08, (P.y - 3.2) / 2, 0.8), V(P.x, P.y, 0.45)], () => 0.035, 3), '#fff3d0', 1, 0.2, 0.6, 3.5).add(egg(0.17, 0.17, 0.3, 6, 5).translate(P.x, P.y, 0.4), '#2a130b', 1, 0.3); }
    const uPl = { value: new THREE.Vector4() }, things = tb.mesh([jCoat, kob], { envMapIntensity: 1.1 }, 0.08, 'coat', {
      head: 'float h2(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); } float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }',
      vertex: 'if(aux.w>2.9) lp.x+=sin((position.y+3.2)*0.18)*uPl.x*0.16*sin(uPl.y*90.0+position.x*9.0);',
      colour: 'if(vKind>1.9&&vKind<2.1){ float gr=n2(vec2(vObj.x*9.0+n2(vObj.xy*0.6)*1.5,vObj.y*0.5)); diffuseColor.rgb*=0.80+0.34*gr; roughnessFactor+=0.12*gr; }',
    }, { uPl }); coat.add(things);

    // --- picture: steppe under a big sky, feather grass at the edges
    const kovyl = canvasTexture(384, 768, (c, w, h) => {
      c.clearRect(0, 0, w, h); c.lineCap = 'round';
      for (let i = 0; i < 17; i++) { // stems with a long silky plume
        const x0 = 30 + rnd() * 110, L = h * (0.45 + 0.5 * rnd()), lean = 40 + rnd() * 220 * (L / h), at = (k: number): [number, number] => [x0 + lean * k * k * (0.5 + 0.5 * k), h - L * k * (1 - 0.18 * k * k * k)], back = i < 6;
        c.strokeStyle = back ? '#8a7f3c' : '#b6a450'; c.lineWidth = 2.6; c.beginPath(); for (let k = 0; k <= 10; k++) c.lineTo(...at(k / 10 * 0.55)); c.stroke();
        for (let j = 0; j < 90; j++) { const k = 0.42 + 0.58 * (j / 90), p = at(k), q = at(Math.min(1.12, k + 0.10)), dx = q[0] - p[0], dy = q[1] - p[1], sp = (rnd() - 0.5) * 0.8 * (1.1 - Math.abs(k - 0.7)), g = back ? 200 : 236 + rnd() * 19; c.strokeStyle = `rgba(${g},${g * 0.95},${g * 0.80},${back ? 0.3 : 0.42})`; c.lineWidth = 1.2; c.beginPath(); c.moveTo(...p); c.quadraticCurveTo(p[0] + dx * 0.5 - dy * sp * 0.3, p[1] + dy * 0.5 + dx * sp * 0.3, p[0] + dx - dy * sp, p[1] + dy + dx * sp + 8); c.stroke(); }
      }
      for (let i = 0; i < 70; i++) { const x = rnd() * 190, l = 90 + rnd() * 190, b = (rnd() - 0.3) * 90; c.strokeStyle = ['#c9a63c', '#e3c25a', '#9a8a34', '#f0d780'][i % 4]; c.lineWidth = 3 + rnd() * 3; c.beginPath(); c.moveTo(x, h); c.quadraticCurveTo(x + b * 0.3, h - l * 0.6, x + b, h - l); c.stroke(); }
    }, { linear: true });
    const field = canvasTexture(1024, 512, (c, w, h) => { // above: open steppe with old burial mounds; below: ripe wheat with a few poppies and cornflowers
      c.clearRect(0, 0, w, h); c.lineCap = 'round'; const lay = (top: (x: number) => number, a: string, b: string, y1: number) => { const g = c.createLinearGradient(0, 20, 0, y1); g.addColorStop(0, a); g.addColorStop(1, b); c.fillStyle = g; c.beginPath(); c.moveTo(0, 256); for (let x = 0; x <= w; x += 4) c.lineTo(x, top(x)); c.lineTo(w, 256); c.fill(); }, bump = (x: number, m: number, q: number) => Math.exp(-(((x - m) / q) ** 2));
      const far = (x: number) => 104 + 5 * Math.sin(x * 0.012 + 1) - 58 * bump(x, 300, 92) - 24 * bump(x, 700, 60) - 13 * bump(x, 828, 40), mid = (x: number) => 142 + 7 * Math.sin(x * 0.009 + 2.4);
      lay(far, '#93a06a', '#e2d090', 190); for (const [m, q, H] of [[300, 92, 58], [700, 60, 24], [828, 40, 13]]) { const g = c.createLinearGradient(m - q, 0, m + q * 1.1, 0); g.addColorStop(0, 'rgba(52,86,84,0)'); g.addColorStop(0.36, 'rgba(56,84,64,0.55)'); g.addColorStop(0.55, 'rgba(120,130,80,0.1)'); g.addColorStop(0.76, 'rgba(255,226,140,0.6)'); g.addColorStop(1, 'rgba(255,226,140,0)'); c.save(); c.beginPath(); c.moveTo(0, 256); for (let x = 0; x <= w; x += 4) c.lineTo(x, far(x)); c.lineTo(w, 256); c.clip(); c.filter = 'blur(6px)'; c.fillStyle = g; c.beginPath(); c.ellipse(m, 108, q * 1.3, H, 0, 0, TAU); c.fill(); c.restore(); }
      for (let i = 0; i < 900; i++) { const x = rnd() * w, y = far(x) + 3 + rnd() * 60; c.strokeStyle = `rgba(${rnd() < 0.5 ? '255,240,180' : '74,92,48'},${0.10 + rnd() * 0.14})`; c.lineWidth = 1.2; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 8 + rnd() * 26, y + rnd() * 2 - 1); c.stroke(); }
      lay(mid, '#b7aa4c', '#8b8a34', 256); for (let i = 0; i < 1500; i++) { const x = rnd() * w, y = mid(x) + rnd() * 100, l = 6 + rnd() * 9; c.strokeStyle = ['rgba(238,214,118,0.55)', 'rgba(104,112,40,0.5)', 'rgba(196,176,78,0.6)'][i % 3]; c.lineWidth = 1.4; c.beginPath(); c.moveTo(x, y); c.lineTo(x + rnd() * 6 - 2, y - l); c.stroke(); }
      c.translate(0, 256); h = 256; const g = c.createLinearGradient(0, 70, 0, h); g.addColorStop(0, 'rgba(214,150,40,0)'); g.addColorStop(0.25, '#d79a30'); g.addColorStop(1, '#8a5412'); c.fillStyle = g; c.fillRect(0, 70, w, h - 70);
      for (let i = 0; i < 520; i++) { const d = i / 520, x = rnd() * w, y = lerp(62, 200, d) + rnd() * 26, k = lerp(0.6, 1.5, d), b = (rnd() - 0.35) * 0.55, t = 0.72 + rnd() * 0.5; for (const X of x < 40 ? [x, x + w] : x > w - 40 ? [x, x - w] : [x]) { c.save(); c.translate(X, y); c.scale(0.68, 1); c.strokeStyle = `rgb(${190 * t},${136 * t},${46 * t})`; c.lineWidth = 2 * k; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(-b * 14, 40, -b * 30, h - y); c.stroke(); c.rotate(b);
        if (i % 37 === 5) { c.fillStyle = '#c81e1a'; for (const q of [-1, 0, 1]) { c.beginPath(); c.ellipse(q * 5 * k, -2 * k, 6 * k, 5.5 * k, q * 0.4, 0, TAU); c.fill(); } c.fillStyle = '#2a0d10'; c.beginPath(); c.arc(0, -k, 2 * k, 0, TAU); c.fill(); }
        else if (i % 41 === 7) { c.fillStyle = '#2f5fd0'; for (let q = 0; q < 8; q++) { const a = (q / 8) * TAU; c.beginPath(); c.ellipse(Math.cos(a) * 5 * k, Math.sin(a) * 4 * k, 3.4 * k, 2 * k, a, 0, TAU); c.fill(); } }
        else { c.strokeStyle = `rgba(${255 * t},${214 * t},${120 * t},0.85)`; c.lineWidth = 0.9 * k; for (let q = 0; q < 7; q++) { const s = q % 2 ? 1 : -1; c.beginPath(); c.moveTo(s * 2 * k, -q * 4 * k); c.lineTo(s * 7 * k, -(q * 4 + 18) * k); c.stroke(); } for (let q = 0; q < 9; q++) { const s = q % 2 ? 1 : -1; c.fillStyle = `rgb(${(236 + s * 14) * t},${(172 + s * 16) * t},${(58 + s * 10) * t})`; c.beginPath(); c.ellipse(s * 2.5 * k, (4 - q * 3.4) * k, 2.3 * k, 4.6 * k, s * 0.45, 0, TAU); c.fill(); } }
        c.restore(); } }
    }, { linear: true }); field.wrapS = THREE.RepeatWrapping;
    const steppe = new Overlay(`
      float x=uv.x*uAspect, y=uv.y+0.20*(1.0-uAmount), w=uWind.x; float far=smoothstep(uFaceR*1.5,uFaceR*2.5,length(vec2(p.x,p.y>0.0?p.y*0.30:p.y)));
      float sky=smoothstep(0.50,1.0,uv.y)*far; lay(col,a,mix(vec3(0.62,0.82,0.98),vec3(0.22,0.50,0.90),smoothstep(0.55,1.0,uv.y)),sky*0.32*uAmount);
      vec2 cq=vec2(x*2.6-uTime*0.035-uWind.y,uv.y*6.0); float cl=smoothstep(0.50,0.74,fbm(cq)+0.10*uv.y)*smoothstep(0.62,0.80,uv.y)*far; lay(col,a,mix(vec3(0.80,0.88,0.97),vec3(1.0,0.99,0.95),smoothstep(0.50,0.80,fbm(cq+vec2(0.0,0.25)))),cl*0.5*uAmount);
      // rolling land with old burial mounds, then ripe wheat in the wind
      vec4 ld=texture2D(uField,vec2(x*0.98+0.02,0.5+0.5*clamp(y/0.134,0.004,0.996))); ld*=step(y,0.134); a=ld.a+a*(1.0-ld.a); col=(ld.rgb*ld.a+col*(a-ld.a))/max(a,0.001);
      float fy=y/0.094, gust=noise(vec2(x*4.0-uTime*(0.8+1.6*w),1.0)); vec2 fu=vec2(x*1.65-(0.018+0.05*w)*fy*fy*(gust+0.35*sin(uTime*2.1+x*14.0)),fy); if(fy<1.0){ vec4 k=texture2D(uField,vec2(fu.x,clamp(fu.y,0.004,0.99)*0.5)); k.rgb*=0.86+0.34*gust; a=k.a+a*(1.0-k.a); col=(k.rgb*k.a+col*(a-k.a))/max(a,0.001); }
      // grass in both lower corners
      bool lf=x<uAspect*0.5; float side=lf?x:uAspect-x; vec2 t=vec2(side,y)/(vec2(0.23,0.46)*min(1.0,uAspect*1.7)*(lf?1.0:0.84)); if(t.y<1.0){ float bend=t.y*t.y*(0.05*sin(uTime*1.3+(lf?0.0:2.0))+0.03*sin(uTime*2.9+t.y*4.0)+0.10*uBeat*0.3+(lf?1.0:-1.0)*0.25*w); vec2 u=vec2(t.x-bend,t.y); if(u.x>0.0&&u.x<1.0){ vec4 k=texture2D(uGrass,u); a=k.a+a*(1.0-k.a); col=(k.rgb*k.a+col*(a-k.a))/max(a,0.001); } }
      // the wind itself
      float ln=smoothstep(0.80,0.98,noise(vec2(x*2.2-uTime*5.5,floor(uv.y*46.0)*7.3)))*smoothstep(0.35,0.0,abs(fract(uv.y*46.0)-0.5)); lay(col,a,vec3(1.0,0.98,0.90),ln*w*0.55*far);`,
      { uniforms: { uField: { value: field }, uGrass: { value: kovyl }, uWind: { value: new THREE.Vector2() } }, head: 'uniform sampler2D uGrass,uField; uniform vec2 uWind; void lay(inout vec3 c,inout float a,vec3 k,float m){ m=clamp(m,0.0,1.0); float n=m+a*(1.0-m); c=(k*m+c*a*(1.0-m))/max(n,1e-4); a=n; }' });

    // --- what flies: wheat, sparks and small horseshoes, dust, notes, one tear
    const bits = canvasTexture(384, 64, (c) => {
      c.clearRect(0, 0, 384, 64); c.lineCap = 'round'; const cell = (i: number, fn: () => void) => { c.save(); c.translate(i * 64 + 32, 32); fn(); c.restore(); };
      cell(0, () => { c.strokeStyle = '#d9a53a'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(0, 29); c.lineTo(0, -6); c.stroke(); for (let i = 0; i < 11; i++) { const s = i % 2 ? 1 : -1, y = 14 - i * 3.4; c.save(); c.translate(s * 5 * (i === 10 ? 0 : 1), y); c.rotate(s * 0.5 * (i === 10 ? 0 : 1)); c.fillStyle = i % 3 ? '#f2bf4a' : '#d9932a'; c.beginPath(); c.ellipse(0, 0, 3.6, 7, 0, 0, TAU); c.fill(); c.strokeStyle = '#ffe49a'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(0, -5); c.lineTo(s * 2, -14); c.stroke(); c.restore(); } });
      cell(1, () => { for (const [lw, s] of [[15, '#5e6672'], [11, '#b9c2cf'], [3, '#f4f8ff']] as const) { c.strokeStyle = s; c.lineWidth = lw; c.beginPath(); c.arc(0, -2, 15, 2.45, 0.7); c.stroke(); } c.fillStyle = '#3a404a'; for (let i = 0; i < 6; i++) { const a = 2.75 + i * 0.74; c.beginPath(); c.arc(Math.cos(a) * 15, -2 + Math.sin(a) * 15, 2, 0, TAU); c.fill(); } });
      cell(2, () => { const g = c.createRadialGradient(0, 0, 0, 0, 0, 30); g.addColorStop(0, 'rgba(255,255,240,1)'); g.addColorStop(0.25, 'rgba(255,220,120,0.9)'); g.addColorStop(1, 'rgba(255,160,30,0)'); c.fillStyle = g; c.beginPath(); for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU, r = i % 2 ? 7 : 30; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.fill(); });
      cell(3, () => { const g = c.createRadialGradient(0, 0, 0, 0, 0, 31); g.addColorStop(0, 'rgba(255,255,255,0.8)'); g.addColorStop(0.5, 'rgba(255,255,255,0.4)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(-32, -32, 64, 64); });
      cell(4, () => { c.fillStyle = '#7a1218'; c.strokeStyle = '#7a1218'; c.lineWidth = 5; c.beginPath(); c.ellipse(-7, 17, 10, 7.5, -0.35, 0, TAU); c.fill(); c.beginPath(); c.moveTo(1.5, 15); c.lineTo(1.5, -20); c.quadraticCurveTo(4, -8, 16, -6); c.stroke(); });
      cell(5, () => { const g = c.createRadialGradient(-4, 8, 2, 0, 8, 20); g.addColorStop(0, '#ffffff'); g.addColorStop(0.45, '#a8dcff'); g.addColorStop(1, '#4a9be0'); c.fillStyle = g; c.beginPath(); c.moveTo(0, -28); c.bezierCurveTo(5, -10, 18, -2, 18, 10); c.bezierCurveTo(18, 32, -18, 32, -18, 10); c.bezierCurveTo(-18, -2, -5, -10, 0, -28); c.fill(); });
    });
    const fly = new Particles({ max: 110, map: bits, cols: 6, fadeIn: 0.04, fadeOut: 0.25 }), glint = new Particles({ max: 50, map: bits, cols: 6, blending: 'add', fadeIn: 0.05, fadeOut: 0.6 }), motes = new Particles({ max: 40, blending: 'add', fadeIn: 0.3, fadeOut: 0.4 }); air.add(fly.mesh, glint.mesh, motes.mesh);
    // the round blur of a turning propeller
    const discT = canvasTexture(256, 256, (c) => { c.translate(128, 128); for (let i = 0; i < 240; i++) { const a = rnd() * TAU, l = 0.3 + rnd() * 1.4, r = 14 + rnd() * 108; c.strokeStyle = `rgba(${40 + rnd() * 80},${20 + rnd() * 34},${10 + rnd() * 18},${0.16 + rnd() * 0.26})`; c.lineWidth = 1.5 + rnd() * 4; c.beginPath(); c.arc(0, 0, r, a, a + l); c.stroke(); } });
    const discs = [1, -1].map(() => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: discT, transparent: true, depthWrite: false, side: THREE.DoubleSide })); m.renderOrder = 20; head.add(m); return m; });

    // --- skin: shade under the hat and the hair, sun on the cheeks
    const paint = new FacePaint('vec3 extra(vec3 col, vec3 skin, vec2 uv, vec4 make, vec3 n, float amount){ float s=smoothstep(0.05,0.95,n.y*0.7+n.x*0.7); return col+vec3(0.15,0.085,0.015)*s*(0.3+luma(skin))*amount; }');
    paint.shadeTop(0.1, 0.34); for (const [i, s] of [[425, 1], [205, -1]] as const) { const [x, y] = paint.at(i), p = new Path2D(); p.ellipse(x + s * 10, y - 40, 60, 46, 0, 0, TAU); paint.soft(paint.make, p, 'rgba(222,86,46,0.20)', 28); }
    { const [x, y] = paint.mid(164, 0), a = new Path2D(); a.ellipse(x, y + 4, 118, 26, 0, 0, TAU); paint.soft(paint.fx, a, 'rgb(0,120,0)', 16); for (const [i, s] of [[287, 1], [57, -1]] as const) { const [cx, cy] = paint.at(i), b = new Path2D(); b.ellipse(cx + s * 30, cy + 26, 62, 38, s * 0.5, 0, TAU); paint.soft(paint.fx, b, 'rgb(0,95,0)', 24); } }

    // --- life
    const ang = [new Float32Array(NF), new Float32Array(NF)], vel = [new Float32Array(NF), new Float32Array(NF)], want = [blank(), blank()], now = [blank(), blank()], pts = Array.from({ length: 2 }, () => Array.from({ length: NN }, () => V())), tip = [V(), V()], goal = [V(), V()], hold = [0, 0], coil = blank();
    const wob = new Wobble(1.9, 0.26, 0.9), nod = new Spring(0, 4.2, 0.3), hatY = new Spring(0, 1.7, 0.5), swing = Array.from({ length: 6 }, (_, i) => new Spring(0, 2.6 - i * 0.18, 0.2)), kobS = new Spring(0, 3.2, 0.35), inv = new THREE.Quaternion(), down = V(), push = V(), bagN = Array.from({ length: BV + 1 }, () => new Float32Array(5));
    let was = 0, act = '', actT = 0, actS = 1, quiet = 0, turn = 0, ly = NaN, lr = NaN, shakes = 0, shakeT = 0, lastDir = 0, play = 0, spin = 0, spinA = 0, hatTurn = 0, gaze = 0, tearT = 0, wind = 0, blown = 0, hits = 0, fretI = 0, lastBeat = -1, moods = [0, 0, 0, 0, 0];
    const settle = (p: Pose) => { for (const a of [0, 1]) { ang[a].set(p.a); vel[a].fill(0); for (const k of ['l', 'g', 'z'] as const) now[a][k].set(p[k]); } };
    const puff = (p: THREE.Vector3, n: number, frame: number, v: number, s0: number, life: number, o: object = {}) => { for (let i = 0; i < n; i++) { const a = Math.random() * TAU, u = 0.3 + Math.random() * 0.7; (frame === 2 ? glint : fly).emit({ x: p.x, y: p.y, z: p.z + 0.3, vx: Math.cos(a) * v * u, vy: Math.sin(a) * v * u + v * 0.3, vz: Math.random() * 2, life: life * (0.7 + Math.random() * 0.6), s0: s0 * (0.7 + Math.random() * 0.6), s1: frame === 3 ? s0 * 2.4 : s0 * 0.4, frame, rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 5, ...o }); } };
    /** Bell for an act of length L: in, hold, out. */
    const bell = (t: number, L: number, i = 0.25, o = 0.3) => smooth01(t / i) * smooth01((L - t) / o);
    return {
      head, torso, air, paint, overlays: [steppe],
      grade: { exposure: 1.03, contrast: 1.06, saturation: 1.12, shadows: '#27406e', highlights: '#ffeebc', toning: 0.16, vignette: 0.22, vignetteColor: '#4a2c08', bloom: 0.28 },
      update(f, dt, t, reveal, beat) {
        const x = f.expr, l = f.local; if (was <= 0.001 && reveal > 0) { act = ''; quiet = turn = shakes = play = spin = spinA = hatTurn = gaze = wind = blown = 0; lastBeat = -1; moods.fill(0); settle(POSES.curl); hatY.x = hatY.v = 0; ly = lr = NaN; } was = reveal; dt = Math.min(dt, 0.1);
        wob.step(f, dt); inv.copy(f.quat).invert(); down.set(0, -1, 0).applyQuaternion(inv); push.copy(f.vel).applyQuaternion(inv).multiplyScalar(-0.011); if (Number.isNaN(ly)) { ly = f.yaw; lr = f.roll; }
        const dy = (f.yaw - ly) / Math.max(dt, 1e-3), dr = (f.roll - lr) / Math.max(dt, 1e-3); ly = f.yaw; lr = f.roll; const ready = reveal > 0.97;

        // --- what is going on: shaking, winking, looking aside, nothing at all
        shakeT -= dt; if (shakeT < 0) shakes = 0; if (Math.abs(dy) > 1.1) { const d = Math.sign(dy); if (d !== lastDir) { lastDir = d; shakes++; shakeT = 0.55; } } if (shakes >= 4 && ready && act !== 'knot') { act = 'knot'; actT = 0; shakes = 0; }
        if (f.on.wink && ready && act !== 'knot') { act = 'tap'; actT = 0; actS = x.blinkL > x.blinkR ? 0 : 1; hits = 0; }
        const eye = (i: number, a: number, b: number) => { const m = (l[a * 3] + l[b * 3]) / 2, hw = Math.abs(l[a * 3] - l[b * 3]) / 2; return Math.max(-1, Math.min(1, (l[i * 3] - m) / Math.max(0.5, hw))); }, look = (eye(473, 362, 263) + eye(468, 33, 133)) / 2; gaze = damp(gaze, Math.abs(look) > 0.34 ? Math.sign(look) * clamp01((Math.abs(look) - 0.3) * 6) : 0, 7, dt);
        const loud = Math.max(x.smile, x.browUp, x.mouthOpen, x.kiss, x.browDown, x.frown, Math.abs(gaze)); quiet = loud < 0.4 ? quiet + dt : 0;
        const verse = Math.floor(beat.pos / 4) % 8 >= 3 && t > 2.4; play = damp(play, verse && quiet > 0.7 && !act && ready ? 1 : 0, 6, dt);
        if (!act && !verse && quiet > 1.9 && ready) { turn = (turn + 1) % 3; act = ['twirl', 'dust', 'ear'][turn]; actT = 0; actS = Math.random() < 0.5 ? 0 : 1; }
        const LEN: Record<string, number> = { tap: 1.35, twirl: 2.8, dust: 2.4, ear: 2.4, knot: 3.1 }; if (act) { actT += dt; if (actT > LEN[act] || (loud > 0.6 && act !== 'tap' && act !== 'knot')) { act = ''; quiet = 0; } }
        const [w0, w1, w2, w3] = [clamp01(Math.max(x.browDown, x.frown) * 1.3 - 0.15), clamp01(x.browUp * 1.25 - 0.15) * (1 - x.mouthOpen * 0.4), clamp01(x.smile * 1.3 - 0.1), clamp01(x.kiss * 1.4 - 0.25)]; const o = ready ? smooth01((x.mouthOpen - 0.22) / 0.3) : 0;
        spin = damp(spin, o, o > spin ? 9 : 5, dt); if (o > 0.2) spinA += dt * lerp(8, 29, spin); else spinA = damp(spinA, 0, 7, dt); if (spinA > Math.PI) { spinA -= TAU; for (const a of ang) for (let i = 0; i < NF; i++) if (i / (NF - 1) >= HUB) a[i] -= TAU; }
        wind = damp(wind, o, 4, dt); blown += dt * wind; steppe.material.uniforms.uWind.value.set(wind, blown * 2.2);

        // --- the hat: dips, nods, and takes off
        if (f.on.mouthOpen && ready) hatY.kick(26); const lift = hatY.step(o * 7.2, dt), up = Math.max(0, lift); if (o > 0.2) hatTurn += dt * 7.5 * spin; else { const n = Math.ceil(hatTurn / TAU - 0.12) * TAU; hatTurn = damp(hatTurn, n, 5, dt); if (n - hatTurn < 0.01) hatTurn = 0; } if (lift < 0 && hatY.v < -8) { hatY.x = 0; hatY.v = -hatY.v * 0.25; nod.kick(5); P.set(0, HATY + 1, 3).applyQuaternion(f.quat); puff(P, 7, 3, 9, 2.2, 0.7, { r: 0.9, g: 0.8, b: 0.6, a: 0.5 }); }
        const pH = pop(reveal, 0, 0.42, 1.1), nd = nod.step(0, dt), perk = w1 * 0.9; hat.visible = reveal > 0.004; hat.position.set(0, HATY + up + perk * 0.8 + Math.max(0, 1 - pH) * 16, 0.2); hat.rotation.set(-0.13 + wob.rx * 0.12 + nd * 0.07 - perk * 0.05 + up * 0.02 * Math.sin(t * 5), hatTurn, wob.rz * 0.12 + 0.015 * Math.sin(beat.pos * Math.PI) + up * 0.035 * Math.sin(t * 6)); hat.scale.setScalar(Math.max(0.0001, clamp01(reveal * 6))); hat.scale.y *= 1 + 0.02 * beat.pulse - 0.05 * Math.max(-1, Math.min(1, nd * 0.2));
        // its silk bag swings from ring to ring
        { let ax = 0, az = 0; const kick = -wob.rz * 0.5 + (o > 0.2 ? 0.12 : 0), bagA = bagG.attributes.position as THREE.BufferAttribute; let px = 0, py = 0, pz = 0, qx = 0, qy = 0;
          for (let i = 0; i <= BV; i++) { const v = i / BV, cx = bagC(v, 1), cy = bagC(v, 2), tp = bagC(v, 3), seg = Math.max(0, v * 9 - 3), n = Math.min(5, Math.floor(seg)); if (i && v > 0.34) { const s = swing[n]; ax += (s.x * 0.5 * 9) / BV; az += (wob.rx * 0.25 * 9) / BV; } const dx = cx - qx, dyy = cy - qy, ca = Math.cos(ax), sa = Math.sin(ax); if (!i) { px = cx; py = cy; } else { px += dx * ca - dyy * sa; py += dx * sa + dyy * ca; pz += az * Math.abs(dyy) * 0.6; } qx = cx; qy = cy; bagN[i].set([px, py, pz, tp + ax, 0]); }
          for (let i = 0; i < 6; i++) swing[i].step(kick * (0.5 + i * 0.12) + 0.05 * Math.sin(beat.pos * Math.PI - i * 0.5) - f.roll * 0.22, dt);
          for (let i = 0, k = 0; i <= BV; i++) { const [cx, cy, cz, tp] = bagN[i], c = Math.cos(tp), s = Math.sin(tp); for (let j = 0; j <= BU; j++, k++) { const e = bagRest[k * 3], z = cz + bagRest[k * 3 + 1], X = cx + c * e, Y = cy + s * e, R = Math.hypot(X, z), out = lerp(11.8, 7, smooth01((Y - 8.8) / 3)) * smooth01((-X - 3) / 4), keep = R < out ? out / Math.max(1, R) : 1; bagA.setXYZ(k, X * keep, Y, z * keep); } } bagA.needsUpdate = true; bagG.computeVertexNormals(); seam(bagG, BU, BV); }
        hat.updateMatrix(); jHat.position.copy(hat.position); jHat.quaternion.copy(hat.quaternion); jHat.scale.copy(hat.scale); jHat.updateMatrixWorld(true);
        { const e = bagG.attributes.position as THREE.BufferAttribute, k = BV * (BU + 1), m = k + BU / 2; jTas.position.set((e.getX(k) + e.getX(m)) / 2, (e.getY(k) + e.getY(m)) / 2, (e.getZ(k) + e.getZ(m)) / 2).applyMatrix4(bagM.matrix).applyMatrix4(hat.matrix); jTas.quaternion.copy(inv).multiply(Q.setFromEuler(E.set(wob.rx * 1.3 + 0.1 * Math.sin(t * 2.1), 0, wob.rz * 1.5 + 0.10 * Math.sin(beat.pos * Math.PI) + (o > 0.2 ? 0.5 * Math.sin(t * 9) : 0)))); jTas.scale.setScalar(Math.max(0.0001, pop(reveal, 0.3, 0.4))); jTas.updateMatrixWorld(true); }

        { const fl = clamp01(up * 0.35 + (1 - pop(reveal, 0.55, 0.4, 0.4)) * 1.5), sing = Math.max(0, Math.sin(beat.pos * Math.PI * 2)) * (Math.floor(beat.pos / 2) % 4 < 2 ? 1 : 0.15), hop = Math.abs(Math.sin(beat.pos * Math.PI)) * 0.35 * (1 - fl), wv = Math.sin(t * 46);
          lark.position.set(6.3, 15.0 + hop, -0.4).applyMatrix4(hat.matrix); if (fl > 0.05) lark.position.lerp(P.set(13 + 1.2 * Math.sin(t * 2.7), HATY + 8 + 1.2 * Math.sin(t * 4.1), 2), fl); lark.rotation.set(-0.1 - 0.5 * fl, -0.55 + 0.5 * Math.sin(t * 0.6) * (1 - fl), 0.06 * Math.sin(beat.pos * Math.PI)); lark.scale.setScalar(Math.max(0.0001, 1.22 * smooth01((reveal - 0.5) * 4)));
          larkH.rotation.set(-0.35 * sing + 0.1, 0.4 * Math.sin(t * 1.1 + 1), 0.25 * Math.sin(t * 0.7)); larkJ.rotation.x = 0.55 * sing; larkW.forEach((w, i) => { const s = i ? -1 : 1; w.quaternion.setFromEuler(E.set(0, -s * fl * 1.35, s * fl * (0.3 + 1.0 * wv), 'ZYX')).multiply(Q.setFromAxisAngle(FWD, -s * fl * 1.3)); }); lark.updateMatrixWorld(true);
          if (sing > 0.9 && Math.random() < dt * 2.2 && ready) { P.set(0, 0.6, 1.4).applyMatrix4(larkH.matrixWorld).applyQuaternion(f.quat); fly.emit({ x: P.x, y: P.y, z: P.z, vx: 2 + Math.random() * 3, vy: 3 + Math.random() * 2, life: 1.2, s0: 0.8, s1: 1.2, frame: 4, sway: 4 }); } }

        // --- coat and kobza
        const pC = pop(reveal, 0.05, 0.42, 0.7); coat.visible = reveal > 0.02; coat.scale.set(lerp(0.8, 1, clamp01(pC)), Math.max(0.0001, pC), lerp(0.8, 1, clamp01(pC))); coat.position.y = -34 * (1 - coat.scale.y);
        const b4 = Math.floor(beat.pos), pB = kobS.step(play, dt), pK = pop(reveal, 0.4, 0.45, 1.2); if (b4 !== lastBeat) { lastBeat = b4; fretI = (fretI + 1 + ((b4 * 7) % 3)) % 5; if (play > 0.6) { uPl.value.x = 1; kobS.kick(0.6); P.set(-3 + Math.random() * 3, -18, 12); if (b4 % 2 === 0) fly.emit({ x: P.x, y: P.y, z: P.z, vx: (Math.random() - 0.5) * 9 - 3, vy: 5 + Math.random() * 3, vz: 0.5, life: 1.5, s0: 1.1, s1: 1.7, frame: 4, sway: 5, rot: (Math.random() - 0.5) * 0.5, r: 1, g: 1, b: 1 }); } }
        uPl.value.x = damp(uPl.value.x, 0, 5, dt); uPl.value.y = t; kob.position.set(-3.0, -22.0 + 2.2 * pB + (0.25 + 0.45 * play) * beat.pulse - (1 - Math.min(1, pK)) * 12, 10.4); kob.rotation.set(-0.10, 0.06, -1.02 - 0.06 * pB + (0.03 + 0.05 * play) * Math.sin(beat.pos * Math.PI)); kob.scale.setScalar(Math.max(0.0001, pK) * 0.98); jCoat.updateMatrixWorld(true);
        const body = torso.parent, toHead = (p: THREE.Vector3) => { if (body) p.applyQuaternion(body.quaternion).add(body.position).sub(f.pos).applyQuaternion(inv); return p; };

        // --- the tails
        const grow = smooth01((reveal - 0.32) / 0.5), pT = pop(reveal, 0.26, 0.36, 1.3), sway = Math.sin(beat.pos * Math.PI) * 0.07, subs = Math.max(1, Math.ceil(dt / 0.009)), h = dt / subs;
        for (let q = 0; q < 2; q++) {
          const s = q ? -1 : 1, T = want[q], A = ang[q], W = vel[q], R = now[q], K = pts[q], mine = act && (actS === q || act === 'knot') ? 1 : 0; let reach = 0;
          // knots on the living lip
          for (let i = 0; i < NL; i++) { const L = LIP[i], a = L[q * 2] * 3, b = L[q * 2 + 1] * 3, g = girthC(i / (NN - 1), 1); K[i].set(s * lerp(l[a], l[b], 0.5) + (i === 5 ? 0.62 : i === 4 ? 0.18 : i ? 0 : 0.16), l[b + 1] + g - (i === 5 ? 0.66 : i === 4 ? 0.34 : 0.16), lerp(l[a + 2], l[b + 2], 0.5) + 0.34 + (i === 5 ? 0.62 : i === 4 ? 0.3 : 0)); }
          // moods, one over the other
          T.a.set(POSES.rest.a); T.l.fill(1); T.g.fill(1); T.z.fill(0);
          mixIn(T, q ? POSES.pluck : POSES.fret, play); const gz = gaze * s; mixIn(T, gz > 0 ? POSES.point : POSES.under, Math.abs(gz));
          mixIn(T, POSES.droop, w0); mixIn(T, POSES.up, w1); mixIn(T, POSES.curl, w2 * (1 - 0.8 * w1 * (w1 > w2 ? 1 : 0))); mixIn(T, POSES.heart, w3);
          if (mine) { const e = bell(actT, LEN[act]);
            if (act === 'twirl') { const tw = 10.5 * Math.sin(clamp01(actT / 2.6) * Math.PI) ** 0.8 + 0.5 * Math.sin(actT * 11); shape((u) => [POSES.rest.a[Math.round(u * (NF - 1))] + tw * Math.max(0, (u - 0.46) / 0.54) ** 1.25, 1], coil); mixIn(T, coil, e); }
            else if (act === 'dust') { mixIn(T, POSES.dust, e); goal[q].set(12.6 + 2.1 * Math.sin(actT * 11), -14.6 + 0.9 * Math.cos(actT * 11), 5); reach = e * 0.85; if (e > 0.8 && Math.random() < dt * 16) { P.set(s * goal[q].x, goal[q].y - 0.4, 5).applyQuaternion(f.quat); puff(P, 1, 3, 5, 1.6, 0.8, { r: 0.95, g: 0.88, b: 0.72, a: 0.6 }); } }
            else if (act === 'ear') { mixIn(T, POSES.ear, e); goal[q].set(9.7 + 0.45 * Math.sin(actT * 17), 1.3 + 0.55 * Math.cos(actT * 17), 1.2); reach = e * 0.8; }
            else if (act === 'tap') { mixIn(T, POSES.tap, bell(actT, 1.35, 0.2, 0.4)); const n = Math.max(0, Math.cos((actT - 0.42) * TAU * 2.6)); goal[q].set(10.1 - 0.7 * n, HATY + 0.5 + 0.9 * n, 3.2); reach = bell(actT, 1.05, 0.34, 0.25); if (hits < 2 && actT > 0.42 + hits * 0.385) { hits++; nod.kick(4.5); P.set(s * 9.6, HATY + 1.2, 4).applyQuaternion(f.quat); puff(P, 6, 2, 9, 1.6, 0.45); puff(P, 2, 3, 5, 1.2, 0.5, { a: 0.5 }); } }
            else if (act === 'knot') { const e2 = smooth01(actT / 0.45) * (actT < 2.15 ? 1 : 0); mixIn(T, POSES.knot, e2); if (e2 > 0.5) { const st = smooth01((actT - 0.7) / 1.3); for (let i = 0; i < NF; i++) T.a[i] += st * 0.5 * Math.sin(actT * 23 + i * 1.3 + q * 2); } if (actT > 2.15 && actT - dt <= 2.15) { for (let i = 0; i < NF; i++) W[i] += (Math.random() - 0.5) * 46; P.set(0, -11.5, 7).applyQuaternion(f.quat); if (!q) { puff(P, 10, 2, 16, 1.8, 0.5); puff(P, 6, 3, 9, 2, 0.6, { a: 0.6 }); } } } }
          if (spin > 0.02) { shape((u) => { const p = POSES.spin, i = Math.round(u * (NF - 1)); return [u < HUB ? p.a[i] : (q ? 0.9 : 0) + spinA, p.l[i], p.g[i], p.z[i]]; }, coil); mixIn(T, coil, spin); }
          const base = Math.atan2(K[5].y - K[4].y, K[5].x - K[4].x), pxx = s * (push.x - dy * 0.30) + s * down.x * 0.75, pyy = push.y + (down.y + 1) * 0.75, wild = 1 - 0.75 * play;
          for (let i = 0; i < NF; i++) { const u = i / (NF - 1), id = i * 0.38; T.a[i] += (1 - u) ** 3 * (base + 0.42) * (1 - spin) + ((sway * (0.4 + u) + 0.05 * Math.sin(t * 1.7 - id + q * 1.4)) * (1 - 0.6 * w2) + (Math.cos(A[i]) * pyy - Math.sin(A[i]) * pxx) * (0.25 + 1.15 * u) - s * dr * 0.10 * u + 0.05 * beat.pulse * u) * wild; }
          if (reveal < 0.95) mixIn(T, POSES.curl, 1 - smooth01((reveal - 0.45) / 0.5));
          for (let k = 0; k < subs; k++) for (let i = 0; i < NF; i++) { const u = i / (NF - 1), fr = lerp(6.2, 2.5, u ** 0.8) + 4 * play, w = fr * TAU, dm = lerp(0.6, 0.34, u); W[i] += (w * w * (T.a[i] - A[i]) - 2 * dm * w * W[i]) * h; A[i] += W[i] * h; }
          for (let i = 0; i < NF; i++) { R.l[i] = damp(R.l[i], T.l[i], 11, dt); R.g[i] = damp(R.g[i], T.g[i], 11, dt); R.z[i] = damp(R.z[i], T.z[i], 9, dt); }
          for (let i = 0; i < NF; i++) { const a = K[NL - 1 + i], b = K[NL + i], L = STEP * R.l[i] * grow; b.set(a.x + Math.cos(A[i]) * L, a.y + Math.sin(A[i]) * L, 0); b.z = lerp(K[5].z, front(b.x, b.y), smooth01((i + 1) / 5)) + R.z[i]; }
          // the last bit of the way: exact places for the ends (strings, brim, ear)
          if (play > 0.02 && !act) { const ph = beat.phase, onN = 9.2 + fretI * 1.15; if (!q) goal[q].set(0.7 + 0.35 * Math.sin(t * 24) * beat.pulse, onN, 1.7 + 0.9 * clamp01(0.3 - ph) * 3); else goal[q].set(lerp(1.9, -1.9, smooth01(ph / 0.2)) + 3.8 * smooth01((ph - 0.3) / 0.6), -0.9 + 0.5 * Math.sin(beat.pos * 2), 1.9 + 2.2 * Math.sin(clamp01((ph - 0.25) / 0.7) * Math.PI)); toHead(goal[q].applyMatrix4(kob.matrixWorld)); goal[q].x *= s; reach = Math.max(reach, play); }
          hold[q] = damp(hold[q], reach > 0.5 ? 1 : 0, 9, dt); const rc = Math.max(hold[q] * (reach > 0.02 ? 1 : 0), 0) * Math.min(1, reach * 1.2); if (rc > 0.01) { P.copy(goal[q]).sub(K[NN - 1]).multiplyScalar(rc); for (let i = 0; i < NF; i++) K[NL + i].addScaledVector(P, smooth01((i + 1) / NF) * ((i + 1) / NF) ** 0.35); }
          for (let i = 0; i < NN; i++) { const p = K[i]; knots[q * NN + i].set(p.x * s, p.y, p.z, girthC(i / (NN - 1), 1) * Math.max(0, pT) * (i < NL ? 1 + 0.03 * beat.pulse : R.g[i - NL] * (1 + 0.035 * beat.pulse)) * (0.4 + 0.6 * grow)); }
          tip[q].set(K[NN - 1].x * s, K[NN - 1].y, K[NN - 1].z);
          // under a tail that stands up like an exclamation mark: its dot
          const dk = smooth01(w1 * 1.6 - 0.6) * (1 - w2) * (1 - spin) * (act ? 0 : 1) * grow, hb = K[NL + 5]; dots[q].position.set(s * (hb.x + 0.2), hb.y - 3.4 - 0.5 * beat.pulse, hb.z); dots[q].rotation.set(0, t, 0); dots[q].scale.setScalar(Math.max(0.0001, dk)); dots[q].updateMatrixWorld(true);
          const d = discs[q], hu = K[NL + 4]; d.visible = spin > 0.05; d.position.set(s * hu.x, hu.y, hu.z + 0.4); d.rotation.z = -s * t * 17; d.scale.setScalar(12.5 * smooth01(spin)); (d.material as THREE.MeshBasicMaterial).opacity = 0.85 * spin * reveal;
        }
        tache.visible = small.visible = reveal > 0.004;

        // --- air
        tearT -= dt; if (w0 > 0.6 && tearT < 0 && ready) { tearT = 2.6; P.copy(tip[turn % 2]).applyQuaternion(f.quat); fly.emit({ x: P.x, y: P.y - 0.7, z: P.z + 0.4, vy: -1, gravity: 26, life: 1.3, s0: 1.7, s1: 1.7, frame: 5 }); }
        if (o > 0.25) { fly.stream(34 * detail * spin, dt, () => { const w = Math.random() < 0.72, s = Math.random() < 0.5 ? -1 : 1; return { x: s * (9 + Math.random() * 12), y: -16 + Math.random() * 14, z: -6 + Math.random() * 16, vx: s * (3 + Math.random() * 14), vy: 12 + Math.random() * 18, life: 1.1 + Math.random() * 0.9, s0: w ? 2.2 + Math.random() * 1.4 : 1.8, s1: 2, frame: w ? 0 : 1, rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 10, gravity: 12, sway: 8 }; });
          glint.stream(26 * detail * spin, dt, () => { const s = Math.random() < 0.5 ? 0 : 1; P.copy(tip[s]).applyQuaternion(f.quat); const a = Math.random() * TAU; return { x: P.x, y: P.y, z: P.z + 0.5, vx: Math.cos(a) * 18, vy: Math.sin(a) * 18, life: 0.3 + Math.random() * 0.35, s0: 2.2, s1: 0.5, frame: 2, rot: a, gravity: 20 }; }); }
        motes.stream(8 * detail, dt, () => ({ x: Math.random() * 50 - 25, y: Math.random() * 40 - 22, z: Math.random() * 22 - 18, vx: 2 + Math.random() * 3 + wind * 14, vy: 0.4 + Math.random(), life: 2.5 + Math.random() * 2, s0: 0.25 + Math.random() * 0.4, s1: 0.2, r: 1, g: 0.88, b: 0.55, a: 0.7, sway: 2 }));
        for (const p of [fly, glint, motes]) { p.opacity = reveal; p.update(dt); }
      },
      dispose() { freeAll([head, torso, air]); for (const x of [bits, kovyl, field, discT]) x.dispose(); fly.dispose(); glint.dispose(); motes.dispose(); paint.dispose(); steppe.dispose(); },
    };
  },
};
export default def;
