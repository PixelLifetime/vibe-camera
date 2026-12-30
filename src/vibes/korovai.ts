import { THREE, V, mat, patch, fuzz, canvasTexture, Particles, FacePaint, Overlay, pop, plate, Spring, Wobble, clamp01, damp, lerp, smooth01, noise3, TAU, type Particle, type VibeDef } from '../kit/index.ts';

/** Wedding Korovai: a tall glazed bread that is still rising, with two dough doves who are hopelessly in love, and a slice for everyone. */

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
  /** `at`: sets the part in its place after it has been coloured. */
  add(g: THREE.BufferGeometry, ink: Ink, joint = 0, rough = 0.6, metal = 0, kind = 0, at: THREE.Matrix4 | null = null) {
    const nm = at ? new THREE.Matrix3().getNormalMatrix(at) : null;
    const P = g.attributes.position.array, N = g.attributes.normal.array, U = g.attributes.uv?.array, I = g.index?.array, base = this.pos.length / 3, n = P.length / 3, p = V(), m = V(), c = new THREE.Color(), fn = typeof ink === 'function' ? ink : null;
    if (!fn) c.set(ink as THREE.ColorRepresentation);
    for (let i = 0, k = 0; i < n; i++, k += 3) {
      let q = kind; const u = U ? U[i * 2] : 0, v = U ? U[i * 2 + 1] : 0;
      if (fn) { const r = fn(c, u, v, p.set(P[k], P[k + 1], P[k + 2]), m.set(N[k], N[k + 1], N[k + 2])); if (typeof r === 'number') q = r; }
      p.set(P[k], P[k + 1], P[k + 2]); m.set(N[k], N[k + 1], N[k + 2]); if (at) { p.applyMatrix4(at); m.applyMatrix3(nm!).normalize(); } this.pos.push(p.x, p.y, p.z); this.nor.push(m.x, m.y, m.z); this.uvs.push(u, v); this.col.push(c.r, c.g, c.b); this.aux.push(joint, rough, metal, q);
    }
    if (I) for (let i = 0; i < I.length; i++) this.idx.push(base + I[i]); else for (let i = 0; i < n; i++) this.idx.push(base + i);
    return this;
  }
  /** `code`: extra shader code; `vertex` may move `lp` (the point before its joint), `colour` runs when vKind, vObj, vTex, diffuseColor and roughnessFactor are known. */
  mesh(joints: THREE.Object3D[], o: THREE.MeshStandardMaterialParameters = {}, soft = 0, key = '', code: { head?: string; vertex?: string; colour?: string; normal?: string; light?: string } = {}, uniforms: Record<string, THREE.IUniform> = {}) {
    const g = new THREE.BufferGeometry(), f = (a: number[], n: number) => new THREE.Float32BufferAttribute(a, n), us = Object.keys(uniforms).map((k) => `uniform ${typeof uniforms[k].value === 'number' ? 'float' : 'vec4'} ${k};`).join(' ');
    g.setAttribute('position', f(this.pos, 3)); g.setAttribute('normal', f(this.nor, 3)); g.setAttribute('uv', f(this.uvs, 2)); g.setAttribute('color', f(this.col, 3)); g.setAttribute('aux', f(this.aux, 4)); g.setIndex(this.idx);
    const m = patch(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, ...o }), 'korbag' + key + joints.length, (s) => {
      s.uniforms.uJ = { value: joints.map((j) => j.matrixWorld) }; Object.assign(s.uniforms, uniforms);
      s.vertexShader = `attribute vec4 aux; varying vec3 vAux; varying vec3 vObj; varying vec2 vTex; uniform mat4 uJ[${joints.length}]; ${us}\n` + s.vertexShader.replace('#include <beginnormal_vertex>', 'mat4 jm=uJ[int(aux.x+0.5)]; vec3 objectNormal=mat3(jm)*normal;').replace('#include <begin_vertex>', `vec3 lp=position; ${code.vertex ?? ''} vec3 transformed=(jm*vec4(lp,1.0)).xyz; vAux=aux.yzw; vObj=position; vTex=uv;`);
      s.fragmentShader = `varying vec3 vAux; varying vec3 vObj; varying vec2 vTex; ${us} ${code.head ?? ''}\n` + s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor=vAux.x; float vKind=vAux.z;' + (code.colour ?? '')).replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vAux.y;')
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


// ---------------------------------------------------------------- the bread, measured from the middle of its board
const RED = '#c4141c', PERI = '#5f78e6', LEAF = '#1c5a2a';
/** Profile of the crust [share, radius, height]; above it a cap of six flaps closes the top. */
const domeC = curve([[0, 9.5, 1.2], [0.18, 10.4, 2.7], [0.40, 10.6, 4.5], [0.60, 10.0, 6.2], [0.76, 8.7, 7.4], [0.90, 7.0, 8.2], [1, 5.6, 8.5]]), CAP = 5.6, CAPY = 8.5;
/** The slice: middle and half-width as angles. */
const SA = 0.63, SW = 0.31, inSlice = (a: number) => Math.abs(a - SA) < SW;
/** Dough swells more the higher up it is: `k` = 0 at rest, 1 fully risen. Same formula as in the shader. */
const swell = (p: THREE.Vector3, k: number) => { const h = Math.max(0, p.y - 0.9), r = 1 + k * (0.03 + 0.15 * Math.sin(Math.min(1, h / 10) * 2.5)); p.x *= r; p.z *= r; p.y += h * 0.30 * k; return p; };
const SWELL = 'if(aux.x<1.5){ float sh=max(0.0,position.y-0.9), sr=1.0+uPuff*(0.03+0.15*sin(min(1.0,sh/10.0)*2.5)); lp.xz*=sr; lp.y+=sh*0.30*uPuff; }';
const lin = (s: string) => { const c = C(s); return `vec3(${c.r.toFixed(4)},${c.g.toFixed(4)},${c.b.toFixed(4)})`; };
/** Baking: kind 1..2 is dough, kind 3..4 the big crust; the fraction says how brown. Kind 2.5 is the fluffy inside. */
const BAKE = {
  head: `float h3(vec3 p){ p=fract(p*0.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
    float n3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); vec2 e=vec2(0.0,1.0); return mix(mix(mix(h3(i),h3(i+e.yxx),f.x),mix(h3(i+e.xyx),h3(i+e.yyx),f.x),f.y),mix(mix(h3(i+e.xxy),h3(i+e.yxy),f.x),mix(h3(i+e.xyy),h3(i+e.yyy),f.x),f.y),f.z); } float crumbH=0.0, isDough=0.0, isCrumb=0.0;`,
  colour: `float kd=floor(vKind+0.0001); isCrumb=step(2.4,vKind)*step(vKind,2.6); isDough=(step(0.99,vKind)*step(vKind,1.999)+step(2.99,vKind)*step(vKind,3.999));
    if(isDough>0.5){ float big=step(2.99,vKind), b=vKind-kd, n=n3(vObj*mix(1.6,0.75,big)+3.0), fi=n3(vObj*mix(7.0,4.2,big)); crumbH=fi; b+=(n-0.5)*mix(0.22,0.42,big)+(fi-0.5)*0.15;
      float cr=0.0, flour=0.0; if(big>0.5) cr=smoothstep(0.045,0.012,abs(n3(vObj*vec3(0.42,0.75,0.42)+11.0)-0.52))*smoothstep(0.50,0.62,n3(vObj*0.35+5.0)); else flour=smoothstep(0.66,0.84,n3(vObj*0.9+20.0))*smoothstep(0.35,0.75,fi)*(1.0-smoothstep(0.30,0.6,b))*0.38; b=clamp(b,0.0,1.0)*(1.0-0.75*cr); crumbH-=cr*1.6;
      vec3 c=mix(${lin('#efd098')},${lin('#dc9a3c')},smoothstep(0.0,0.30,b)); c=mix(c,${lin('#ad5d16')},smoothstep(0.26,0.56,b)); c=mix(c,${lin('#74340f')},smoothstep(0.54,0.80,b)); c=mix(c,${lin('#3a1304')},smoothstep(0.80,1.05,b)); diffuseColor.rgb=c*vColor.rgb;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(0.95,0.91,0.84),flour); roughnessFactor=mix(0.42,0.20,smoothstep(0.12,0.62,b))+0.07*fi+0.5*flour+0.3*cr; }
    if(isCrumb>0.5){ float a=n3(vObj*2.3), d=n3(vObj*5.2+9.0), hole=smoothstep(0.58,0.74,a*0.6+d*0.45); crumbH=-(hole*2.2)+0.8*n3(vObj*11.0); diffuseColor.rgb=mix(${lin('#ffefc4')},${lin('#eebf6c')},hole*0.85); diffuseColor.rgb=mix(diffuseColor.rgb,${lin('#8a3d0f')},smoothstep(0.93,0.99,vTex.y)); roughnessFactor=0.95; }`,
  normal: `if(isDough+isCrumb>0.5){ vec3 sx=dFdx(-vViewPosition), sy=dFdy(-vViewPosition), R1=cross(sy,normal), R2=cross(normal,sx); float dt=dot(sx,R1); vec2 dh=vec2(dFdx(crumbH),dFdy(crumbH))*mix(0.011,0.085,isCrumb); normal=normalize(abs(dt)*normal-sign(dt)*(dh.x*R1+dh.y*R2)); }`,
  // light goes a little way into the dough
  light: `if(isDough+isCrumb>0.5){ float dl=luminance(outgoingLight); outgoingLight+=diffuseColor.rgb*vec3(1.0,0.72,0.40)*hemisphereLights[0].skyColor*(0.13+0.16*isCrumb)*(1.0-smoothstep(0.1,0.9,dl)); outgoingLight+=diffuseColor.rgb*vec3(1.0,0.86,0.62)*pow(1.0-abs(dot(normalize(vViewPosition),normal)),2.6)*0.30*hemisphereLights[0].skyColor; outgoingLight+=isCrumb*step(vTex.x,-0.5)*vec3(1.0,0.62,0.20)*uHeat*(0.55+0.45*crumbH); }`,
};
/** Dough ink: `f` says how brown each point is, 0..1. */
const dough = (f: number | ((u: number, v: number, p: THREE.Vector3, n: THREE.Vector3) => number), base = 1): Ink => (c, u, v, p, n) => { c.set('#ffffff'); return base + 0.985 * clamp01(typeof f === 'number' ? f : f(u, v, p, n)); };
const crumb: Ink = (c) => { c.set('#ffffff'); return 2.5; };

const def: VibeDef = {
  id: 'korovai',
  colors: ['#c9731f', '#a9b8ff'],
  create({ rnd, detail }) {
    const head = new THREE.Group(), torso = new THREE.Group(), air = new THREE.Group();
    const between = (a: number, b: number) => a + rnd() * (b - a);
    const M = new THREE.Matrix4(), S = V(), P = V(), D = V(), X = V(), Y = V(), Z = V(), Q = new THREE.Quaternion(), E = new THREE.Euler();

    // --- joints: the bread and what sits on it, all riding on one invisible cake stand
    const stand = joint(), names: Record<string, number> = {}, J: THREE.Object3D[] = [], nj = (n: string, p: THREE.Object3D = stand, x = 0, y = 0, z = 0) => { const j = joint(x, y, z, p); names[n] = J.length; J.push(j); return j; };
    const jBread = nj('bread'), jSlice = nj('slice'), jBoard = nj('board'), flaps = Array.from({ length: 6 }, (_, i) => nj('flap' + i)), twigsJ = [0, 1, 2].map((i) => nj('twig' + i)), roses = [0, 1, 2].map((i) => nj('rose' + i, i === 1 ? jSlice : stand)), jHeart = nj('heart'), jFlag = nj('flag'), horns = [0, 1].map((i) => nj('horn' + i)); void jBread;
    const bag = new Bag();

    // --- figures of pale dough, made flat (x right, y up, z out) and then set on the crust
    type Part = [THREE.BufferGeometry, Ink, number?, number?];
    const seat = (a: number, k: number, lift = 0, spin = 0, s = 1) => {
      const r = domeC(k, 1), dr = domeC(Math.min(1, k + 0.01), 1) - domeC(Math.max(0, k - 0.01), 1), dy = domeC(Math.min(1, k + 0.01), 2) - domeC(Math.max(0, k - 0.01), 2), l = Math.hypot(dr, dy), nr = dy / l, ny = -dr / l;
      Z.set(Math.sin(a) * nr, ny, Math.cos(a) * nr); X.set(Math.cos(a), 0, -Math.sin(a)); Y.crossVectors(Z, X); P.set(Math.sin(a) * r, domeC(k, 2), Math.cos(a) * r).addScaledVector(Z, lift);
      return new THREE.Matrix4().makeBasis(X, Y, Z).setPosition(P).multiply(new THREE.Matrix4().makeRotationZ(spin)).multiply(new THREE.Matrix4().makeScale(s, s, s));
    };
    const set = (parts: Part[], m: THREE.Matrix4 | null, jn: number) => { for (const [g, ink, r = 0.35, mt = 0] of parts) bag.add(g, ink, jn, r, mt, 0, m); };
    const leafG = (l: number, w: number, cut = 5): Part => [grid(4, 9, (u, v, o) => { const x = u * 2 - 1, wd = w * Math.sin(Math.pow(v * 0.94 + 0.03, 0.75) * Math.PI) ** 0.8 * (1 - 0.16 * Math.abs(Math.sin(v * cut * Math.PI)) * Math.abs(x)); o.set(x * wd, v * l, 0.24 * (1 - x * x) - 0.12 * Math.exp(-((x / 0.22) ** 2)) + 0.3 * Math.sin(v * 2.6) * l * 0.28); }), dough((u, v) => 0.03 + 0.4 * Math.abs(u * 2 - 1) ** 4 + 0.35 * smooth01(v * 2 - 1.1))];
    const roseG = (r: number): Part[] => { const out: Part[] = []; for (const [n, r0, r1, h, w, a0] of [[5, 0.34, 1.06, 0.10, 1.5, 0.3], [5, 0.24, 0.80, 0.30, 1.42, 0.95], [4, 0.10, 0.54, 0.46, 1.7, 0.2]] as const) for (let i = 0; i < n; i++) { const a = a0 + (i / n) * TAU; out.push([grid(6, 4, (u, v, o) => { const q = (u - 0.5) * w, e = 1 - Math.abs(u * 2 - 1) ** 2.4, rr = r * lerp(r0, r1 * (0.72 + 0.28 * e + 0.03 * Math.sin(u * 19)), v); o.set(Math.cos(a + q) * rr, Math.sin(a + q) * rr, r * (h * (0.3 + 0.7 * v) + 0.20 * Math.sin(v * 2.5) + 0.09 * (u - 0.5) - 0.05 * e)); }), dough((u, v) => 0.03 + 0.68 * v ** 5 + 0.25 * Math.abs(u * 2 - 1) ** 6)]); }
      out.push([wire(Array.from({ length: 16 }, (_, i) => { const k = i / 15, a = k * TAU * 1.6, q = r * (0.03 + 0.19 * k); return V(Math.cos(a) * q, Math.sin(a) * q, r * (0.66 - 0.14 * k)); }), () => r * 0.085, 5), dough((_u, _v, _p, n) => 0.06 + 0.4 * smooth01(n.z))]); return out; };
    const sunG = (r: number): Part[] => { const out: Part[] = [[wire(Array.from({ length: 34 }, (_, i) => { const k = i / 33, a = k * TAU * 2.4, q = r * (0.08 + 0.52 * k); return V(Math.cos(a) * q, Math.sin(a) * q, 0.34 - 0.12 * k); }), (k) => r * 0.13 * (0.7 + 0.4 * k), 6), dough((_u, _v, _p, n) => 0.02 + 0.26 * smooth01(n.z * 1.2 - 0.4))]]; for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; out.push([egg(r * 0.10, r * 0.24, r * 0.12, 5, 4).translate(0, r * 0.88, 0.1).rotateZ(a), dough((_u, v) => 0.04 + 0.45 * (1 - v) ** 2)]); } return out; };
    const coneG = (r: number): Part[] => { const out: Part[] = [[egg(r * 0.62, r * 0.62, r * 1.15, 9, 7).translate(0, 0, r * 0.8), dough(0.2)]]; for (let q = 0; q < 4; q++) for (let i = 0; i < 8 - q; i++) { const a = ((i + (q % 2) * 0.5) / (8 - q)) * TAU, z = r * (0.25 + q * 0.42), rr = r * 0.62 * Math.sqrt(Math.max(0.05, 1 - ((z / r - 0.8) / 1.15) ** 2)); out.push([new THREE.ConeGeometry(r * 0.22, r * 0.55, 4).translate(0, r * 0.26, 0).rotateX(0.75).translate(0, rr * 0.8, z).rotateZ(a), dough((_u, _v, p) => 0.25 + 0.65 * smooth01((Math.hypot(p.x, p.y) - r * 0.62) / (r * 0.35)))]); } return out; };
    const earG = (l: number): Part[] => { const out: Part[] = [[wire([V(0, -l * 0.45, 0.12), V(0, 0, 0.2), V(0, l * 0.5, 0.2)], () => 0.12, 5), dough(0.12)]]; for (let i = 0; i < 11; i++) { const s = i === 10 ? 0 : i % 2 ? 1 : -1, y = l * (-0.28 + 0.075 * i); out.push([egg(l * 0.065, l * 0.13, l * 0.065, 5, 4).rotateZ(-s * 0.45).translate(s * l * 0.085, y, 0.24), dough((_u, v) => 0.03 + 0.42 * (1 - v) ** 1.5)]); } return out; };
    const kalyna = (r: number, n = 9): Part[] => { const out: Part[] = []; for (let i = 0; i < n; i++) { const a = i * 2.4, q = r * 0.78 * Math.sqrt((i + 0.3) / n), z = 0.4 + r * 0.45 * (1 - (q / r) ** 2); out.push([egg(r * 0.30, r * 0.30, r * 0.30, 7, 5).translate(Math.cos(a) * q, Math.sin(a) * q, z), (c, _u, _v, p) => { c.set('#a80c14').lerp(C('#ee3a2a'), clamp01(0.5 + (p.z - z) * 1.4)); }, 0.12]); } return out; };
    const bloom = (r: number, tilt = 0): Part[] => { const out: Part[] = []; for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU + tilt; out.push([grid(2, 3, (u, v, o) => { const w = (u - 0.5) * (0.45 + 0.88 * v) + 0.20 * v, q = r * (0.14 + v * (0.86 - 0.20 * Math.max(0, u - 0.4))); o.set(Math.cos(a + w) * q, Math.sin(a + w) * q, 0.10 + 0.10 * r * v + 0.10 * r * Math.sin(u * 3.1) * v); }), (c, u, v) => { c.set('#f2f4ff').lerp(C(PERI), smooth01(v * 3.2 - 0.25)).lerp(C('#3d4fc4'), 0.35 * Math.abs(u - 0.5) * v); }, 0.6]); } out.push([egg(r * 0.24, r * 0.24, 0.1, 5, 3).translate(0, 0, 0.12 + 0.05 * r), (c, _u, _v, _p, n) => { c.set(n.z > 0.9 ? '#ffe89a' : '#f7f9ff'); }, 0.6]); return out; };
    const green = (l: number, w: number, a: number, x = 0, y = 0, z = 0.08): Part => [grid(2, 5, (u, v, o) => { const q = u * 2 - 1, wd = w * Math.sin((v * 0.92 + 0.04) * Math.PI) ** 0.75; o.set(q * wd, v * l, 0.05 + 0.18 * Math.abs(q) * w + 0.10 * l * Math.sin(v * 2.4)); }).rotateZ(a).translate(x, y, z), (c, u, v) => { c.set(Math.abs(u - 0.5) < 0.1 ? '#6d9a4c' : LEAF).multiplyScalar(0.75 + 0.35 * v); }, 0.34];
    const sprig = (r: number, n = 5): Part[] => { const out: Part[] = bloom(r, rnd() * 6).map(([g, ...o]) => [g.translate(0, 0, 0.32 * r), ...o] as Part); for (let i = 0; i < n; i++) out.push(green(r * between(1.55, 1.9), r * 0.36, (i / n) * TAU + rnd() * 0.5, 0, 0, -0.1)); return out; };

    // --- the crust with a slice cut out of it, the plait round its foot, a rope below the top
    const SEEN = 2.35, skin = (a0: number, a1: number, nu: number, nv: number, jn: number) => bag.add(grid(nu, nv, (u, v, o) => { const a = lerp(a0, a1, u), r = domeC(v, 1) * (1 + 0.012 * Math.sin(a * 5 + 1) + 0.010 * Math.sin(a * 3 + v * 6)); o.set(Math.sin(a) * r, domeC(v, 2), Math.cos(a) * r); }), dough((_u, v) => 0.70 + 0.18 * smooth01(v * 1.4 - 0.3) - 0.26 * Math.exp(-((v / 0.13) ** 2)), 3), jn, 0.3);
    skin(SA + SW, SEEN, 13, 14, 0); skin(-SEEN, SA - SW, 28, 14, 0); skin(SA - SW, SA + SW, 9, 14, 1);
    const IN = 2.4, inner = (u: number, jn: number) => (jn ? IN : lerp(8.0, 2.6, u ** 1.25)), wall = (a: number, jn: number) => bag.add(grid(9, 12, (u, v, o) => { const r = lerp(inner(u, jn), domeC(u, 1) - 0.02, v); o.set(Math.sin(a) * r, lerp(lerp(1.2, 7.1, u), domeC(u, 2), v), Math.cos(a) * r); }), crumb, jn, 0.9);
    for (const a of [SA - SW, SA + SW]) { wall(a, 0); wall(a, 1); }
    for (const jn of [0, 1]) bag.add(grid(6, 6, (u, v, o) => { const a = lerp(SA - SW, SA + SW, u); o.set(Math.sin(a) * inner(v, jn), lerp(1.2, 7.1, v), Math.cos(a) * inner(v, jn)); }), (c) => { c.set('#ffffff'); return 2.5; }, jn, 0.9).add(grid(6, 4, (u, v, o) => { const a = lerp(SA - SW, SA + SW, u), r = lerp(inner(0, jn), domeC(0, 1), v); o.set(Math.sin(a) * r, 1.2, Math.cos(a) * r); }), dough(0.62), jn, 0.4);
    bag.add(grid(6, 4, (u, v, o) => { const a = lerp(SA - SW, SA + SW, u), r = lerp(IN, CAP, v); o.set(Math.sin(a) * r, lerp(7.1, CAPY, v), Math.cos(a) * r); }), crumb, 1, 0.9);
    const N3 = 11; for (let q = 0; q < 3; q++) bag.add(wire(Array.from({ length: 113 }, (_, i) => { const a = lerp(-SEEN, SEEN, i / 112), t = a * N3 + (q / 3) * TAU, r = 10.75 + 0.55 * Math.sin(2 * t + 0.6); return V(Math.sin(a) * r, 1.95 + 1.02 * Math.sin(t), Math.cos(a) * r); }), () => 0.98, 7, 1), dough((_u, v, p, n) => { const a = Math.atan2(p.x, p.z), o = n.x * Math.sin(a) + n.z * Math.cos(a), R = Math.hypot(p.x, p.z); return 0.16 + 0.56 * smooth01((R - 10.75) / 1.2) * smooth01(o * 1.2) + 0.42 * smooth01(n.y * 0.8 + 0.1) * smooth01((R - 10) / 1) - 0.12 * smooth01(-n.y); }), 0, 0.3);
    const rope = (a0: number, a1: number, jn: number) => { const n = Math.ceil((a1 - a0) * 16); for (const q of [0, 1]) bag.add(wire(Array.from({ length: n + 1 }, (_, i) => { const a = lerp(a0, a1, i / n), t = a * 13 + q * Math.PI, k = 0.70, r = domeC(k, 1) + 0.18 + 0.30 * Math.cos(t); return V(Math.sin(a) * r, domeC(k, 2) + 0.16 + 0.34 * Math.sin(t), Math.cos(a) * r); }), () => 0.42, 4), dough((_u, _v, _p, m) => 0.05 + 0.40 * smooth01(m.y * 0.9)), jn, 0.3); };
    rope(SA + SW + 0.02, SEEN, 0); rope(-SEEN, SA - SW - 0.02, 0); rope(SA - SW + 0.02, SA + SW - 0.02, 1);

    // figures on its side and shoulder; nothing is made for the back that nobody sees
    for (const [i, a, k, r] of [[0, -0.63, 0.40, 1.95], [1, SA, 0.40, 1.95], [2, -1.92, 0.40, 1.9]]) { const p = V().applyMatrix4(seat(a, k, 0.12)); roses[i].position.copy(p); roses[i].userData = { home: p.clone(), q: new THREE.Quaternion().setFromRotationMatrix(seat(a, k, 0.12)), a }; for (const [g, ink] of roseG(r)) bag.add(g, ink, names['rose' + i], 0.3); for (const s of [0.7, 2.44, 3.9, 5.5]) { const [g, ink] = leafG(1.9, 0.62); set([[g.rotateZ(s - Math.PI / 2).translate(Math.cos(s) * r * 0.62, Math.sin(s) * r * 0.62, -0.05), ink]], seat(a, k), i === 1 ? 1 : 0); } }
    for (const a of [0.0, 1.30, -1.28]) set(sunG(a ? 1.7 : 2.0), seat(a, 0.40, 0.05), 0);
    for (const a of [-0.29, 0.255, 1.0, -0.97, 1.62, -1.60]) set(earG(3.6), seat(a, 0.39, 0, (a > 0 ? 1 : -1) * 0.04), 0);
    const top: [number, string][] = [[0, 'cone'], [-0.40, 'berry'], [0.30, 'leaf'], [SA, 'flower'], [0.98, 'cone'], [1.36, 'berry'], [1.72, 'flower'], [-0.80, 'flower'], [-1.18, 'cone'], [-1.56, 'berry'], [-1.92, 'flower'], [2.1, 'cone'], [-2.3, 'cone']];
    for (const [a, w] of top) { const jn = inSlice(a) ? 1 : 0; if (w === 'cone') set(coneG(0.95), seat(a, 0.84, 0, 0), jn); else if (w === 'berry') { set(kalyna(1.0), seat(a, 0.83, 0.05), jn); set([green(1.7, 0.5, 0.7), green(1.7, 0.5, -0.9), green(1.5, 0.45, 2.6)], seat(a, 0.83, 0.05), jn); } else if (w === 'flower') set(sprig(0.95), seat(a, 0.83, 0.25), jn); else set([leafG(1.8, 0.7)], seat(a, 0.76, 0.05), jn); }
    for (let i = 0; i < 16; i++) { const a = -2.2 + i * 0.29 + 0.13; if (Math.abs(Math.abs(a - SA) - SW) < 0.09) continue; set([green(1.5, 0.42, i % 2 ? 0.9 : -0.9)], seat(a, 0.90, 0.02), inSlice(a) ? 1 : 0); }

    // six flaps of crust that close the top; under them it is warm and fluffy
    for (let i = 0; i < 6; i++) { const w = TAU / 12, at = (u: number, v: number, o: THREE.Vector3, d: number) => { const q = (u - 0.5) * 2 * w * 0.985, r = CAP * (1 - v); return o.set(Math.sin(q) * r, 0.45 * (1 - (1 - v) ** 2) - d, Math.cos(q) * r - CAP); }; bag.add(grid(4, 5, (u, v, o) => at(u, v, o, 0)), dough((u, v) => 0.62 + 0.16 * v - 0.55 * Math.max(0, Math.abs(u * 2 - 1) - 0.82) / 0.18, 3), names['flap' + i], 0.3).add(grid(4, 5, (u, v, o) => at(u, v, o, 0.42 * (1 - v) + 0.12)), crumb, names['flap' + i], 0.9); }
    { const g = grid(18, 5, (u, v, o) => { const a = u * TAU, r = CAP * (1 - v); o.set(Math.sin(a) * r, CAPY - 0.35 - 2.2 * Math.sin(v * 1.57) + 0.25 * Math.sin(a * 5) * v, Math.cos(a) * r); }, true), uv = g.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < uv.count; i++) uv.setXY(i, -1, 0.2); bag.add(g, crumb, 0, 0.9); }

    // --- hiltse: twigs wound with cut strips of dough, periwinkle and berries on them
    [[-7.4, 17.2, -3.4, 0, -3.0], [-3.9, 20.4, -4.0, 0, -1.6], [0.2, 21.8, -4.4, 1, 0], [4.1, 20.2, -4.0, 2, 1.6], [7.6, 17.0, -3.4, 2, 3.0]].forEach(([tx, ty, tz, jt, bx], q) => {
      const b = V(bx, 7.0, -4.2), t = V(tx, ty, tz), at = (k: number) => V(lerp(b.x, t.x, k ** 1.25), lerp(b.y, t.y, k), lerp(b.z, t.z, k) + 0.6 * Math.sin(k * 3)), jn = names['twig' + jt], N = 42, turns = 8, up = V(0, 0, 1);
      bag.add(wire(Array.from({ length: 9 }, (_, i) => at(i / 8)), (k) => 0.2 - 0.06 * k, 5), '#7a4a22', jn, 0.8);
      const strip: THREE.Vector3[] = []; for (let i = 0; i <= N; i++) { const k = 0.05 + 0.9 * (i / N), p = at(k), d = at(k + 0.02).sub(at(k - 0.02)).normalize(), e = V().crossVectors(d, up).normalize(), g = V().crossVectors(e, d), w = (i / N) * turns * TAU; const r = 0.42; strip.push(p.addScaledVector(e, Math.cos(w) * r).addScaledVector(g, Math.sin(w) * r)); if (i % 3 === 1) { D.copy(e).multiplyScalar(Math.cos(w)).addScaledVector(g, Math.sin(w)).addScaledVector(d, 0.5).normalize(); bag.add(new THREE.ConeGeometry(0.15, 0.85, 3).translate(0, 0.3, 0).applyQuaternion(Q.setFromUnitVectors(S.set(0, 1, 0), D)).translate(p.x, p.y, p.z), dough((_u, v) => 0.2 + 0.65 * v), jn, 0.3); } }
      bag.add(wire(strip, () => 0.30, 4, 0.8), dough((_u, _v, _p, n) => 0.24 + 0.45 * smooth01(n.y + 0.2)), jn, 0.3);
      const put = (k: number, parts: Part[], ry = 0, s = 1) => { const p = at(k); set(parts, M.compose(p.add(V(0, 0, 0.35)), Q.setFromEuler(E.set(-0.25, ry, 0)), S.set(s, s, s)).clone(), jn); };
      for (let i = 0; i < 2; i++) put(0.42 + i * 0.3, [green(1.35, 0.36, 1.1), green(1.35, 0.36, -1.1)]); put(1, sprig(1.45, 3), tx * 0.03); if (q % 2 === 0) put(0.62, kalyna(0.85, 7), 0); else put(0.55, bloom(1.05), 0);
    });

    // --- wooden board and a white cloth with a narrow red border
    bag.add(grid(44, 8, (u, v, o) => { const a = u * TAU, r = [0.02, 7, 11.6, 12.0, 12.1, 12.0, 11.6, 9, 9][Math.round(v * 8)], y = [0, 0, 0, 0.1, 0.4, 0.75, 0.85, 0.9, 0.9][Math.round(v * 8)]; o.set(Math.sin(a) * r, y, Math.cos(a) * r); }, true), (c, _u, _v, p) => { c.set('#a56a34').lerp(C('#6b3d1a'), clamp01(0.5 + 0.5 * Math.sin(p.x * 3.1 + 0.8 * noise3(p.x, 0, p.z * 0.3) * 4))); }, names.board, 0.6);

    // --- heart, trumpets, the stick of the flag
    bag.add(plate((s) => { s.moveTo(0, -2.1); s.bezierCurveTo(-0.6, -1.4, -2.6, -0.2, -2.5, 1.0); s.bezierCurveTo(-2.4, 2.2, -0.7, 2.4, 0, 1.1); s.bezierCurveTo(0.7, 2.4, 2.4, 2.2, 2.5, 1.0); s.bezierCurveTo(2.6, -0.2, 0.6, -1.4, 0, -2.1); }, 0.5, 0.42, 7, 3), dough((_u, _v, p, n) => 0.16 + 0.42 * smooth01(1.1 - Math.abs(n.z)) + 0.2 * smooth01(p.y * 0.4)), names.heart, 0.25);
    for (const [g, ink] of bloom(0.8)) bag.add(g.translate(0, 0.35, 0.62), ink, names.heart, 0.5);
    bag.add(wire([V(0, -5, 0), V(0, 0, 0), V(0, 5.2, 0)], () => 0.13, 6), '#d9b27a', names.flag, 0.7).add(egg(0.3, 0.3, 0.3, 8, 6).translate(0, 5.3, 0), RED, names.flag, 0.4);
    for (const i of [0, 1]) { const jn = names['horn' + i], brass: Ink = (c, _u, _v, _p, n) => { c.set('#ffcf5e').lerp(C('#a8660f'), clamp01(0.45 - n.y * 0.5)); }; bag.add(wire([V(0, 0, 0), V(0, 0.8, 0), V(0, 4.2, 0)], (k) => 0.17 + 0.06 * k, 7), brass, jn, 0.2, 0.9).add(new THREE.LatheGeometry([[0.24, 4.1], [0.36, 4.9], [0.68, 5.5], [1.35, 5.95], [1.42, 6.0], [1.30, 5.92], [0.6, 5.35], [0.1, 4.8]].map(([a, b]) => new THREE.Vector2(a, b)), 18), brass, jn, 0.2, 0.9).add(wire(Array.from({ length: 19 }, (_, k) => { const a = (k / 18) * TAU; return V(0.62 + Math.cos(a) * 0.55, 2.3 + Math.sin(a) * 1.35, 0.1); }), () => 0.16, 6), brass, jn, 0.2, 0.9).add(egg(0.32, 0.22, 0.32, 8, 5).translate(0, -0.1, 0), brass, jn, 0.2, 0.9); for (const q of [-1, 0, 1]) bag.add(wire(Array.from({ length: 4 }, (_, k) => V(-0.15 - 0.1 * k, 2.6 + q * 0.12 - k * 0.65, 0.05 + 0.15 * q)), (k) => 0.12 + 0.1 * k, 4, 0.3), q ? RED : '#ffffff', jn, 0.6); }

    // --- the doves: each a plump twist of pale dough, wings and tail snipped with scissors, a peppercorn for an eye
    const birds: THREE.Object3D[] = [], nb = (p: THREE.Object3D, x = 0, y = 0, z = 0) => { const j = joint(x, y, z, p); birds.push(j); return j; }, flock = new Bag(), bi = (j: THREE.Object3D) => birds.indexOf(j);
    const bodyC = curve([[0, -3.2, 2.15, 0.14, 0.32], [0.12, -2.7, 2.1, 0.55, 0.75], [0.35, -1.4, 1.95, 1.22, 1.35], [0.60, 0.1, 1.95, 1.68, 1.68], [0.80, 1.35, 2.35, 1.60, 1.52], [0.93, 2.2, 2.85, 1.08, 1.08], [1, 2.62, 3.1, 0.05, 0.05]]), neckC = curve([[0, -0.55, -0.7, 1.30, 1.22], [0.35, -0.05, 0.3, 1.08, 1.02], [0.7, 0.30, 1.1, 0.86, 0.84], [1, 0.52, 1.75, 0.80, 0.78]]);
    const doves = [0, 1].map((w) => {
      const b = nb(stand), neck = nb(b, 1.55, 2.95, 0), hd = nb(neck, 0.55, 1.75, 0), beak = nb(hd, 0.70, -0.10, 0), lid = [nb(hd, 0.34, 0.50, 0.66), nb(hd, 0.34, 0.50, -0.66)], tail = nb(b, -2.6, 2.15, 0), wings = [nb(b, 0.75, 2.75, 1.25), nb(b, 0.75, 2.75, -1.25)];
      const glaze = dough((_u, _v, _p, n) => 0.07 + 0.42 * smooth01(n.y * 0.9 + 0.05));
      flock.add(grid(16, 16, (u, v, o) => { const a = u * TAU; o.set(bodyC(v, 1), bodyC(v, 2) + Math.cos(a) * bodyC(v, 3), Math.sin(a) * bodyC(v, 4)); }, true), glaze, bi(b), 0.28);
      flock.add(grid(16, 9, (u, v, o) => { const a = u * TAU, r = neckC(v, 3); o.set(neckC(v, 1) + Math.cos(a) * r, neckC(v, 2) - Math.cos(a) * r * 0.25, -Math.sin(a) * neckC(v, 4)); }, true), dough((_u, v, _p, n) => 0.05 + 0.16 * smooth01(n.y) + 0.12 * Math.abs(Math.sin(v * 13))), bi(neck), 0.28);
      flock.add(egg(1.02, 0.95, 0.90, 14, 10), dough((_u, _v, p, n) => 0.06 + 0.42 * smooth01(n.y * 0.9) + 0.42 * Math.exp(-((p.x - 0.35) ** 2 + (p.y + 0.28) ** 2) / 0.09)), bi(hd), 0.28);
      const bk = (g: number): THREE.BufferGeometry => grid(8, 5, (u, v, o) => { const a = u * TAU, r = 0.36 * (1 - v ** 1.4 * 0.94); o.set(v * 1.02 + 0.12, (g > 0 ? Math.max(-0.05, Math.cos(a)) : Math.min(0.05, Math.cos(a))) * r * 0.85 - 0.12 * v * v * g, Math.sin(a) * r); });
      flock.add(bk(1).translate(0.70, -0.02, 0), dough((_u, v) => 0.35 + 0.5 * v), bi(hd), 0.25).add(bk(-1).translate(-0.06, 0, 0).scale(0.9, 1, 0.9), dough((_u, v) => 0.42 + 0.45 * v), bi(beak), 0.25);
      for (const s of [1, -1]) { flock.add(egg(0.30, 0.32, 0.18, 10, 7).translate(0.34, 0.20, s * 0.76), '#120a08', bi(hd), 0.06).add(egg(0.075, 0.085, 0.05, 6, 5).translate(0.42, 0.30, s * 0.915), '#ffffff', bi(hd), 0.1, 0, 5); flock.add(egg(0.37, 0.37, 0.235, 10, 6).translate(0, -0.30, s * 0.10), dough(0.30), bi(lid[s > 0 ? 0 : 1]), 0.3); flock.add(wire(Array.from({ length: 6 }, (_, i) => V(0.10 + i * 0.10, 0.56 + 0.12 * Math.sin((i / 5) * 3.1), s * (0.73 - 0.02 * i))), (k) => 0.055 + 0.05 * Math.sin(k * 3.1), 4), dough(0.7), bi(hd), 0.3); }
      for (let i = 0; i < 7; i++) { const q = (i - 3) / 3, l = 2.7 - 0.35 * Math.abs(q); flock.add(grid(4, 5, (u, v, o) => { const x = u * 2 - 1, wd = (0.20 + 0.26 * v) * (v > 0.94 ? 0.6 : 1); o.set(-v * l, x * wd, 0.17 * (1 - x * x) * (1 - 0.3 * v)); }).rotateZ(-q * 0.52 - 0.62).rotateX(-0.35 - 0.12 * q).translate(0, 0, 0.12 * q), dough((u, v) => 0.10 + 0.75 * v ** 2.2 + 0.25 * Math.abs(u * 2 - 1) ** 4), bi(tail), 0.28); }
      for (const s of [1, -1]) { const n = bi(wings[s > 0 ? 0 : 1]); for (const [row, cnt, l0, y0, a0, da] of [[0, 5, 3.5, 0, 0.30, 0.20], [1, 4, 2.5, 0.12, 0.26, 0.22], [2, 3, 1.55, 0.2, 0.2, 0.28]]) for (let i = 0; i < cnt; i++) { const a = a0 - i * da, l = l0 * (1 - 0.10 * i); flock.add(grid(4, 5, (u, v, o) => { const x = u * 2 - 1, wd = 0.40 * Math.sin((v * 0.80 + 0.20) * Math.PI) ** 0.6 * (1 + 0.1 * row); o.set(-v * l + 0.35, x * wd, s * (0.16 * (1 - x * x) + 0.13 * row + 0.07 * (cnt - i) * 0.4 + 0.14 * v)); }).rotateZ(-a).translate(0.1, y0 - i * 0.26, 0), dough((u, v) => 0.10 + 0.70 * v ** 3 + 0.40 * Math.abs(u * 2 - 1) ** 4), n, 0.28); } flock.add(egg(0.85, 0.8, 0.42, 10, 7).translate(0.35, -0.1, s * 0.05), glaze, n, 0.28); }
      // one wears periwinkle behind the eye, the other two red berries
      const deco: Part[] = w ? [...kalyna(0.66, 3), green(1.0, 0.3, 1.2), green(1.0, 0.3, 2.4)] : [...bloom(0.72), green(1.1, 0.32, 0.9), green(1.1, 0.32, 2.6), green(1.0, 0.3, 4.4)];
      for (const s of [1, -1]) for (const [g, ink, r = 0.5] of deco) flock.add(g, ink, bi(hd), r, 0, 0, M.compose(S.set(-0.42, 0.55, s * 0.66), Q.setFromEuler(E.set(s > 0 ? -0.5 : 0.5, s > 0 ? 0 : Math.PI, 0)), D.set(1, 1, 1)));
      return { b, neck, hd, beak, lid, tail, wings, x: 0, yaw: 0, flap: 0, wing: 0, turnY: 0, shut: 0 };
    });
    // a thread of dough between two beaks that got stuck
    const thread = nb(stand); flock.add(grid(7, 10, (u, v, o) => { const a = u * TAU, r = 0.16 + 0.24 * Math.abs(v * 2 - 1) ** 2.5; o.set(v - 0.5, Math.cos(a) * r, Math.sin(a) * r); }, true), dough(0.12), bi(thread), 0.25);

    // --- the sparrow: grey cap, black bib, no manners
    const sp = nb(stand), spH = nb(sp, 0, 1.35, 0.85), spW = [nb(sp, 0.72, 0.55, 0.3), nb(sp, -0.72, 0.55, 0.3)], loot = nb(spH, 0, -0.12, 1.2);
    { const b0 = C('#8a5a30'), b1 = C('#4a2c16'), pale = C('#e6dccb'), wool: Ink = (c, _u, _v, p, n) => { c.copy(b0).lerp(b1, clamp01(0.4 + 0.7 * Math.sin(p.x * 9) * Math.sin(p.z * 5 + p.y * 3))).lerp(pale, smooth01(-n.y * 1.4 + n.z * 0.45 - 0.35)); };
      flock.add(egg(1.02, 0.98, 1.38, 12, 9).rotateX(-0.45), wool, bi(sp), 0.9).add(egg(0.80, 0.72, 0.80, 12, 9).translate(0, 0.12, 0.05), (c, _u, _v, p, n) => { c.set('#6e665f'); if (n.y < 0.35) c.set(Math.abs(p.x) > 0.36 && p.z > -0.2 ? '#f1ebe0' : '#7a4522'); if (p.y < 0.05 && Math.abs(p.x) < 0.36 && p.z > 0.2) c.set('#1c1512'); if (p.z < -0.25 && n.y < 0.6) c.set('#7a4522'); }, bi(spH), 0.9).add(wire([V(0, 0.05, 0.72), V(0, 0.02, 1.0), V(0, -0.06, 1.34)], (k) => 0.24 * (1.06 - k), 7), '#3a322c', bi(spH), 0.35);
      for (const s of [1, -1]) { flock.add(egg(0.15, 0.17, 0.12, 9, 7).translate(s * 0.55, 0.28, 0.52), '#0b0707', bi(spH), 0.06).add(egg(0.045, 0.05, 0.04, 5, 4).translate(s * 0.60, 0.35, 0.63), '#ffffff', bi(spH), 0.1, 0, 5).add(wire([V(s * 0.35, -0.7, 0.2), V(s * 0.38, -1.15, 0.35), V(s * 0.38, -1.22, 0.8)], () => 0.075, 4), '#b07a5a', bi(sp), 0.6); flock.add(grid(5, 7, (u, v, o) => { const w = (u - 0.4) * 1.9 * Math.sin((0.25 + 0.72 * v) * Math.PI) ** 0.5; o.set(s * (0.10 + 0.2 * Math.sin(u * 3)), 0.15 - 0.45 * v + w * 0.75, -v * 2.5 + 0.2 - w * 0.15); }), (c, u, v) => { c.copy(b0).lerp(b1, Math.sin(u * 19) > 0 ? 0.8 : 0); if (Math.abs(v - 0.32) < 0.08) c.copy(pale); }, bi(spW[s > 0 ? 0 : 1]), 0.9); }
      flock.add(grid(4, 4, (u, v, o) => { const x = u * 2 - 1; o.set(x * (0.28 + 0.16 * v), -0.45 - 0.45 * v + 0.05 * (1 - x * x), -1.1 - 1.5 * v); }), (c, u) => { c.copy(b1).lerp(b0, Math.abs(u - 0.5)); }, bi(sp), 0.9).add(egg(0.34, 0.34, 0.34, 10, 8), (c, _u, _v, _p, n) => { c.set('#a80c14').lerp(C('#f0402e'), clamp01(0.4 + 0.5 * n.y)); }, bi(loot), 0.12); }

    const uPuff = { value: 0 }, uHeat = { value: 0 };
    const breadM = bag.mesh(J, { envMapIntensity: 0.8 }, 0, 'bread', { head: BAKE.head, colour: BAKE.colour, normal: BAKE.normal, light: BAKE.light, vertex: SWELL }, { uPuff, uHeat }), flockM = flock.mesh(birds, { envMapIntensity: 0.8 }, 0, 'flock', { head: BAKE.head, colour: BAKE.colour, normal: BAKE.normal, light: BAKE.light + ' if(vKind>4.5&&vKind<5.5) outgoingLight=vec3(1.0);' }, { uHeat }); head.add(breadM, flockM);

    // --- cloth on the board: white linen, a narrow border in red cross-stitch, lace at the edge
    const linen = canvasTexture(1024, 160, (c, w, h) => {
      c.clearRect(0, 0, w, h); c.fillStyle = '#fbf6ea'; c.fillRect(0, 0, w, 132); for (let i = 0; i < 32; i++) { c.beginPath(); c.arc(16 + i * 32, 132, 17, 0, TAU); c.fill(); } for (let i = 0; i < 700; i++) { c.fillStyle = rnd() < 0.5 ? 'rgba(120,96,60,0.07)' : 'rgba(255,255,255,0.5)'; c.fillRect(rnd() * w, rnd() * 132, rnd() < 0.5 ? 26 : 1, rnd() < 0.5 ? 1 : 20); }
      c.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 32; i++) for (const [dx, dy, r] of [[0, 135, 5], [-8, 128, 2.6], [8, 128, 2.6]]) { c.beginPath(); c.arc(16 + i * 32 + dx, dy, r, 0, TAU); c.fill(); } c.globalCompositeOperation = 'source-over';
      const cell = 4; for (let i = 0; i < w / cell; i++) for (let j = 0; j < 20; j++) { const x = (i % 32) - 16, y = j - 10, d = Math.abs(x) + Math.abs(y), e = Math.abs(Math.abs(x) - 16) + Math.abs(y); let q = 0; if (j === 0 || j === 19) q = 1; else if (d === 8 || d === 7 || d === 4 || d <= 1) q = d === 4 ? 2 : 1; else if (e === 3 || e === 5 || e === 0) q = e === 5 ? 2 : 1; else if (Math.abs(Math.abs(x) - 8) + Math.abs(Math.abs(y) - 7) <= 1) q = 1; if (!q) continue; c.strokeStyle = q === 1 ? '#c1121c' : '#27418f'; c.lineWidth = 1.7; const X0 = i * cell, Y0 = 36 + j * cell; c.beginPath(); c.moveTo(X0 + 0.5, Y0 + 0.5); c.lineTo(X0 + 3.5, Y0 + 3.5); c.moveTo(X0 + 3.5, Y0 + 0.5); c.lineTo(X0 + 0.5, Y0 + 3.5); c.stroke(); }
    }, { repeat: [3, 1] });
    const clothG = grid(120, 8, (u, v, o) => { const a = u * TAU + Math.PI, f = smooth01((v - 0.38) / 0.5), w = 0.42 * f * Math.sin(a * 17 + 0.6 * Math.sin(a * 3)) + 0.18 * f * Math.sin(a * 31 + 2), r = lerp(11.2, 12.45, smooth01(v / 0.42)) + 0.45 * f + w; o.set(Math.sin(a) * r, 0.98 - 0.02 * v - 2.9 * Math.max(0, v - 0.36) / 0.64 - 0.12 * smooth01(v / 0.36), Math.cos(a) * r); }, true); { const uv = clothG.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i) * 0.985); }
    const cloth = new THREE.Mesh(clothG, mat.cloth('#ffffff', { map: linen, alphaTest: 0.5, bumpScale: 0.3 })); cloth.frustumCulled = false; head.add(cloth);

    // --- the paper flag: guests shout this until the couple kisses
    const flagT = canvasTexture(512, 272, (c, w, h) => {
      c.fillStyle = '#fffaf0'; c.fillRect(0, 0, w, h); for (let i = 0; i < 500; i++) { c.fillStyle = `rgba(150,120,80,${rnd() * 0.08})`; c.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 14, 1); } c.strokeStyle = '#c4141c'; c.lineWidth = 12; c.strokeRect(12, 12, w - 24, h - 24); c.strokeStyle = '#4a63d8'; c.lineWidth = 4; c.setLineDash([12, 9]); c.strokeRect(27, 27, w - 54, h - 54); c.setLineDash([]);
      c.fillStyle = '#b30f1a'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '900 124px Unbounded, "Arial Black", "Helvetica Neue", Arial, sans-serif'; const m = c.measureText('Гірко!').width; c.save(); c.translate(w / 2, h / 2 + 6); c.scale(Math.min(1.25, 410 / m), 1.1); c.fillText('Гірко!', 0, 0); c.restore();
    });
    const FW = 8.6, FH = 4.5, flagG = new THREE.PlaneGeometry(FW, FH, 14, 5), flagM = new THREE.Mesh(flagG, mat.std({ map: flagT, roughness: 0.85, side: THREE.DoubleSide, emissive: '#fff4e0', emissiveIntensity: 0.16, emissiveMap: flagT })); flagM.frustumCulled = false; head.add(flagM);

    // --- garland of periwinkle on the shoulders, tied with a bow of dough
    const vine = new Bag(), jVine = joint(), jBow = joint(), hang = (a: number, o: THREE.Vector3, out = 0) => { const k = (1 + Math.cos(a)) / 2; return o.set(Math.sin(a) * (11.4 + out), -13.4 - 9.6 * k ** 1.5 + out * 0.2, -3.8 + Math.cos(a) * (11.2 + out)); };
    vine.add(wire(Array.from({ length: 41 }, (_, i) => hang(lerp(-2.3, 2.3, i / 40), V())), () => 0.32, 4), '#3f6b34', 0, 0.7);
    for (let i = 0; i < 96; i++) { const a = lerp(-2.25, 2.25, (i + rnd()) / 96), s = i % 2 ? 1 : -1; if (Math.abs(a) < 0.12) continue; hang(a, P); hang(a + 0.01, D).sub(P).normalize(); Z.set(Math.sin(a) * 0.8, 0.35, Math.cos(a)).normalize(); X.crossVectors(D, Z).normalize(); Z.crossVectors(X, D).normalize(); const [g, ink] = green(between(2.0, 2.9), between(0.55, 0.78), 0); vine.add(g.applyMatrix4(M.makeBasis(X, D, Z).setPosition(P).multiply(new THREE.Matrix4().makeRotationZ(s * between(0.5, 1.4) + (a > 0 ? 0 : Math.PI))).multiply(new THREE.Matrix4().makeRotationX(-between(0.05, 0.5)))), ink, 0, 0.3); }
    for (let i = 0; i < 20; i++) { const a = lerp(-2.0, 2.0, i / 19) + between(-0.04, 0.04); if (Math.abs(a) < 0.16) continue; hang(a, P, 0.75); P.y += between(-0.9, 0.9); Z.set(Math.sin(a) * 0.7, 0.25 + between(-0.2, 0.2), Math.cos(a)).normalize(); Q.setFromUnitVectors(S.set(0, 0, 1), Z); const r = between(1.05, 1.45); for (const [g, ink] of bloom(r, rnd() * 6)) vine.add(g.applyMatrix4(M.compose(P, Q, S.set(1, 1, 1))), ink, 0, 0.55); }
    for (const s of [1, -1]) { vine.add(wire(Array.from({ length: 20 }, (_, i) => { const k = i / 19; return V(s * 3.7 * Math.sin(Math.PI * k), 1.45 * Math.sin(TAU * k) + 0.7 * Math.sin(Math.PI * k), 0.5 + 0.5 * Math.sin(Math.PI * k)); }), (k) => 0.62 + 0.14 * Math.sin(k * Math.PI), 8, 0.8), dough((_u, _v, _p, n) => 0.10 + 0.50 * smooth01(n.z * 0.7 + n.y * 0.5)), 1, 0.28).add(wire([V(0, 0, 0.3), V(s * 0.9, -1.5, 0.7), V(s * 1.9, -3.2, 0.6), V(s * 2.5, -4.9, 0.2)], (k) => 0.55 + 0.22 * k - 0.3 * smooth01((k - 0.9) * 10), 8, 0.6), dough((_u, v, _p, n) => 0.10 + 0.35 * smooth01(n.z) + 0.4 * smooth01(v * 3 - 2.1)), 1, 0.28); } vine.add(egg(0.95, 1.0, 0.8, 12, 9).translate(0, 0, 0.75), dough((_u, _v, _p, n) => 0.12 + 0.55 * smooth01(n.y * 0.6 + n.z * 0.4)), 1, 0.28);
    const garland = vine.mesh([jVine, jBow], {}, 0, 'vine', { head: BAKE.head, colour: BAKE.colour, normal: BAKE.normal, light: BAKE.light }, { uHeat }); torso.add(garland);

    // --- what flies: grain, coins, sweets, flowers
    const bits = canvasTexture(512, 64, (c) => {
      c.clearRect(0, 0, 512, 64); const cell = (i: number, fn: () => void) => { c.save(); c.translate(i * 64 + 32, 32); fn(); c.restore(); }, round = (r: number, a: string, b: string) => { const g = c.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.1, 0, 0, r); g.addColorStop(0, a); g.addColorStop(1, b); c.fillStyle = g; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill(); };
      cell(0, () => { const g = c.createLinearGradient(-12, 0, 12, 0); g.addColorStop(0, '#fff0b0'); g.addColorStop(0.5, '#eeb244'); g.addColorStop(1, '#a5661a'); c.fillStyle = g; c.beginPath(); c.ellipse(0, 0, 13, 27, 0, 0, TAU); c.fill(); c.strokeStyle = '#94560f'; c.lineWidth = 3; c.beginPath(); c.moveTo(1, -20); c.quadraticCurveTo(-3, 0, 1, 20); c.stroke(); });
      cell(1, () => { round(29, '#fff2b0', '#d8921c'); c.strokeStyle = '#a4640c'; c.lineWidth = 2.5; c.beginPath(); c.arc(0, 0, 23, 0, TAU); c.stroke(); c.fillStyle = '#b06f12'; for (let i = 0; i < 8; i++) { c.save(); c.rotate((i / 8) * TAU); c.beginPath(); c.ellipse(0, -11, 3.4, 8, 0, 0, TAU); c.fill(); c.restore(); } });
      for (const [i, a, b] of [[2, '#ff6a5a', '#c4141c'], [3, '#9fb4ff', '#3d55d0']] as const) cell(i, () => { for (const s of [1, -1]) { c.fillStyle = b; c.beginPath(); c.moveTo(s * 13, 0); c.lineTo(s * 30, -13); c.lineTo(s * 26, 0); c.lineTo(s * 30, 13); c.fill(); } round(17, a, b); c.strokeStyle = 'rgba(255,255,255,0.8)'; c.lineWidth = 4; c.beginPath(); c.arc(4, 4, 11, 3.4, 5.2); c.stroke(); });
      cell(4, () => { for (let i = 0; i < 5; i++) { c.save(); c.rotate((i / 5) * TAU); const g = c.createLinearGradient(0, 0, 0, -30); g.addColorStop(0, '#ffffff'); g.addColorStop(0.35, '#8b9cf2'); g.addColorStop(1, '#5265dc'); c.fillStyle = g; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(-13, -14, -8, -27); c.lineTo(11, -29); c.quadraticCurveTo(11, -12, 0, 0); c.fill(); c.restore(); } c.fillStyle = '#fff0a0'; c.beginPath(); c.arc(0, 0, 4, 0, TAU); c.fill(); });
      cell(5, () => { const g = c.createLinearGradient(0, -24, 0, 26); g.addColorStop(0, '#ffdf9a'); g.addColorStop(1, '#c9731f'); c.fillStyle = g; c.strokeStyle = '#8a3d0f'; c.lineWidth = 3; c.beginPath(); c.moveTo(0, 25); c.bezierCurveTo(-36, -2, -22, -30, 0, -13); c.bezierCurveTo(22, -30, 36, -2, 0, 25); c.fill(); c.stroke(); });
      cell(6, () => { c.fillStyle = c.strokeStyle = '#a4121c'; c.lineWidth = 5; c.beginPath(); c.ellipse(-7, 17, 10, 7.5, -0.35, 0, TAU); c.fill(); c.beginPath(); c.moveTo(1.5, 15); c.lineTo(1.5, -20); c.quadraticCurveTo(4, -8, 16, -6); c.stroke(); });
      cell(7, () => { c.fillStyle = '#f0c980'; c.beginPath(); for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU, r = 15 + 9 * Math.sin(i * 2.3); c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.fill(); c.fillStyle = '#b5651e'; c.beginPath(); c.arc(-5, -6, 6, 0, TAU); c.fill(); });
    });
    const rain = new Particles({ max: 150, map: bits, cols: 8, fadeIn: 0.02, fadeOut: 0.15, update: (p) => { // it bounces off the head and the shoulders
      const dx = p.x / 10.2, dy = (p.y - 1.5) / 12.5, dz = (p.z + 2.5) / 10.6, q = dx * dx + dy * dy + dz * dz; if (p.age < 0.25) return;
      if (q < 1) { const l = Math.sqrt(q) || 1, nx = dx / 10.2, ny = dy / 12.5, nz = dz / 10.6, m = Math.hypot(nx, ny, nz) || 1, d = (p.vx * nx + p.vy * ny + p.vz * nz) / m; p.x = (dx / l) * 10.2; p.y = 1.5 + (dy / l) * 12.5; p.z = -2.5 + (dz / l) * 10.6; if (d < 0) { p.vx -= (1.45 * d * nx) / m; p.vy -= (1.45 * d * ny) / m; p.vz -= (1.45 * d * nz) / m; p.vr = (Math.random() - 0.5) * 16; } }
      else if (p.vy < -4 && Math.abs(p.x) < 19 && p.y < -15.6 - 0.011 * p.x * p.x && p.y > -18 - 0.011 * p.x * p.x && p.z > -12 && p.z < 10) { p.vy *= -0.38; p.vx += (Math.random() - 0.5) * 8; p.vr *= -0.6; }
    } }), notes = new Particles({ max: 30, map: bits, cols: 8, fadeIn: 0.08, fadeOut: 0.35 }), steam = new Particles({ max: 30, fadeIn: 0.35, fadeOut: 0.55 }), dust = new Particles({ max: 36, blending: 'add', fadeIn: 0.3, fadeOut: 0.4 }); air.add(rain.mesh, notes.mesh, steam.mesh, dust.mesh);

    // --- skin: warm light, a smudge of flour on nose and cheek
    const paint = new FacePaint('vec3 extra(vec3 col, vec3 skin, vec2 uv, vec4 make, vec3 n, float amount){ float s=smoothstep(0.05,0.95,n.y*0.6-n.x*0.7); return col+vec3(0.17,0.10,0.02)*s*(0.3+luma(skin))*amount; }');
    paint.shadeTop(0.13, 0.6); for (const [i, s] of [[425, 1], [205, -1]] as const) { const [x, y] = paint.at(i), p = new Path2D(); p.ellipse(x + s * 8, y - 30, 62, 50, 0, 0, TAU); paint.soft(paint.make, p, 'rgba(228,84,58,0.24)', 26); }
    { const m = paint.make, smudge = (x: number, y: number, r: number, n: number) => { for (let i = 0; i < n; i++) { const a = rnd() * TAU, q = r * Math.sqrt(rnd()); m.fillStyle = `rgba(255,250,240,${0.06 + rnd() * 0.18})`; m.beginPath(); m.arc(x + Math.cos(a) * q * 1.3, y + Math.sin(a) * q * 0.8, 0.8 + rnd() * 2.2, 0, TAU); m.fill(); } }; const [nx, ny] = paint.at(4), [cx, cy] = paint.at(425); m.save(); smudge(nx + 6, ny - 10, 22, 60); smudge(cx + 30, cy - 34, 30, 60); m.restore(); }

    // --- picture: late sun, floating dust, a long festive table out of focus
    const feast = canvasTexture(512, 128, (c) => { // drawn at half size: it is all blur anyway
      const w = 1024, h = 256; c.scale(0.5, 0.5); const blob = (x: number, y: number, rx: number, ry: number, s: string, b = 9, a = 1) => { c.save(); c.filter = `blur(${b / 2}px)`; c.globalAlpha = a; c.fillStyle = s; for (const X of [x, x < 130 ? x + w : x > w - 130 ? x - w : -999]) { c.beginPath(); c.ellipse(X, y, rx, ry, 0, 0, TAU); c.fill(); } c.restore(); };
      const g = c.createLinearGradient(0, 118, 0, 160); g.addColorStop(0, 'rgba(255,248,232,0)'); g.addColorStop(1, 'rgba(255,248,232,1)'); c.fillStyle = g; c.fillRect(0, 118, w, h); const g2 = c.createLinearGradient(0, 150, 0, h); g2.addColorStop(0, 'rgba(240,214,170,0)'); g2.addColorStop(1, 'rgba(226,186,130,0.9)'); c.fillStyle = g2; c.fillRect(0, 150, w, h);
      c.save(); c.filter = 'blur(2.5px)'; for (const [y, s, hh] of [[212, '#c4141c', 9], [236, '#3f55c4', 5]] as const) for (let x = 0; x < w; x += 32) { c.fillStyle = s; c.beginPath(); c.moveTo(x + 16, y - hh); c.lineTo(x + 30, y); c.lineTo(x + 16, y + hh); c.lineTo(x + 2, y); c.fill(); } c.restore();
      for (const [x, k] of [[70, 0], [205, 1], [330, 2], [470, 3], [600, 0], [735, 4], [860, 2], [965, 1]] as const) { if (k === 0) { blob(x, 120, 44, 50, '#a4481c'); blob(x, 74, 24, 20, '#c2622a'); blob(x - 14, 108, 10, 24, '#f0b070', 8, 0.8); blob(x, 60, 34, 22, '#4f9a45', 8); for (const [dx, dy, s] of [[-20, -72, '#5f78e6'], [8, -84, '#e23a2c'], [24, -66, '#ffd23f'], [-4, -64, '#ffffff']] as const) blob(x + dx, 126 + dy, 11, 11, s, 5); } else if (k === 1) { blob(x, 146, 74, 18, '#e8d3a4'); for (const [dx, dy, s] of [[-34, 0, '#d2281e'], [0, -14, '#e8482c'], [34, 0, '#c61f1a'], [6, 4, '#f0b43a']] as const) blob(x + dx, 128 + dy, 23, 22, s, 6); } else if (k === 2) { blob(x, 132, 56, 34, '#c9802c'); blob(x, 118, 46, 20, '#f0b85c', 8); blob(x, 150, 72, 12, '#ffffff', 6); } else if (k === 3) { blob(x, 112, 12, 46, '#fff2d2', 5); blob(x, 58, 26, 30, '#ffb53a', 14, 0.9); blob(x, 58, 9, 16, '#fff6d0', 4); } else { blob(x, 140, 62, 24, '#3f6fc4'); blob(x, 122, 48, 20, '#7ab04a', 7); blob(x + 16, 114, 14, 12, '#ffd23f', 6); } }
    }, { linear: true }); feast.wrapS = THREE.RepeatWrapping;
    const gold = new Overlay(`
      float x=uv.x*uAspect, y=uv.y+0.18*(1.0-uAmount); vec2 q=vec2(x+0.06,1.06-uv.y); float r=length(q), an=atan(q.x,q.y); float ray=noise(vec2(an*8.0,uTime*0.09))*0.6+noise(vec2(an*19.0+4.0,uTime*0.14))*0.4;
      lay(col,a,vec3(1.0,0.84,0.48),(exp(-r*3.2)*0.55+smoothstep(0.42,0.80,ray)*exp(-r*1.5)*0.42)*(1.0-0.88*smoothstep(uFaceR*1.9,uFaceR*1.1,length(vec2(p.x,p.y>0.0?p.y*0.36:p.y))))*uAmount*(1.0+0.25*uBeat));
      float far=smoothstep(uFaceR*1.7,uFaceR*2.6,length(vec2(p.x,p.y>0.0?p.y*0.35:p.y))); for(int i=0;i<6;i++){ float k=float(i); vec2 c=vec2((mod(k,2.0)<0.5?0.06:uAspect-0.05)+0.05*sin(k*2.3+uTime*0.11),0.80+0.036*k+0.010*sin(uTime*0.5+k)); float d=length(vec2(x,uv.y)-c), R=0.030+0.016*fract(k*0.37); vec3 bc=k<1.0?vec3(0.95,0.25,0.18):k<2.0?vec3(0.45,0.55,1.0):k<3.0?vec3(1.0,0.80,0.25):k<4.0?vec3(0.95,0.30,0.22):k<5.0?vec3(0.55,0.80,0.40):vec3(1.0,0.86,0.45); lay(col,a,bc,(smoothstep(R,R*0.86,d)*0.22+smoothstep(R*0.16,0.0,abs(d-R*0.9))*0.14)*far*uAmount); }
      float ty=y/0.138; if(ty<1.0){ vec4 k=texture2D(uFeast,vec2(x*1.30+0.18,clamp(ty,0.004,0.996))); a=k.a+a*(1.0-k.a); col=(k.rgb*k.a+col*(a-k.a))/max(a,0.001); }`,
      { uniforms: { uFeast: { value: feast } }, head: 'uniform sampler2D uFeast; void lay(inout vec3 c,inout float a,vec3 k,float m){ m=clamp(m,0.0,1.0); float n=m+a*(1.0-m); c=(k*m+c*a*(1.0-m))/max(n,1e-4); a=n; }' });

    // --- life
    const glowS = new THREE.Sprite(new THREE.SpriteMaterial({ map: canvasTexture(128, 128, (c) => { const g = c.createRadialGradient(64, 78, 0, 64, 70, 62); g.addColorStop(0, 'rgba(255,240,190,1)'); g.addColorStop(0.3, 'rgba(255,196,96,0.55)'); g.addColorStop(1, 'rgba(255,140,40,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); c.globalCompositeOperation = 'lighter'; for (let i = 0; i < 9; i++) { const a = -Math.PI / 2 + (i - 4) * 0.27; c.fillStyle = 'rgba(255,220,140,0.10)'; c.beginPath(); c.moveTo(64, 78); c.arc(64, 78, 62, a - 0.05, a + 0.05); c.fill(); } }), blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); head.add(glowS);
    const wob = new Wobble(1.8, 0.3, 0.8), puffS = new Spring(0, 1.9, 0.42), openS = new Spring(0, 2.8, 0.42), sliceS = new Spring(0, 1.5, 0.75), flagS = new Spring(0, 2.6, 0.34), hornS = new Spring(0, 3.2, 0.34), near = new Spring(0, 3.4, 0.5), squash = new Spring(0, 3.6, 0.3), inv = new THREE.Quaternion();
    const sliceC = V(Math.sin(SA) * 6.4, 5.6, Math.cos(SA) * 6.4), sliceQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.05, Math.PI / 2 - (SA - SW) - 0.12, 0.16, 'YXZ')), FWD = V(0, 0, 1), PIV = V(0, 7.0, -4.2), A = V(), B = V(), T = V(), I = new THREE.Quaternion();
    let was = 0, love = 0, heartT = -1, smiled = 0, bite = 0, blinkAt = 2, mode: 'away' | 'in' | 'sit' | 'out' = 'away', mT = 0, wait = 3.2, stolen = 0, flapT = 0, lastBar = -1, selfKiss = 0, chase = 0, popped = 0, burst = 0;
    const pivot = (j: THREE.Object3D, rx: number, rz: number, s: number, dy: number) => { j.quaternion.setFromEuler(E.set(rx, 0, rz, 'XYZ')); j.scale.set(s, s, s); j.position.copy(PIV).multiplyScalar(s).applyQuaternion(j.quaternion).negate().add(PIV); j.position.y += dy; };
    const toAir = (p: THREE.Vector3, f: { quat: THREE.Quaternion }) => p.applyQuaternion(f.quat);
    return {
      head, torso, air, paint, overlays: [gold],
      grade: { exposure: 1.03, contrast: 1.05, saturation: 1.1, shadows: '#5a2c18', highlights: '#ffeac0', toning: 0.2, vignette: 0.32, vignetteColor: '#4a2408', bloom: 0.32 },
      update(f, dt, t, reveal, beat) {
        const x = f.expr; if (was <= 0.001 && reveal > 0) { love = smiled = bite = stolen = selfKiss = chase = popped = burst = 0; heartT = -1; mode = 'away'; mT = 0; wait = 3.2; lastBar = -1; for (const s of [puffS, openS, sliceS, flagS, hornS, near, squash]) s.x = s.v = 0; for (const d of doves) { d.wing = 0; d.turnY = 0; d.shut = 0; } } was = reveal; dt = Math.min(dt, 0.1);
        wob.step(f, dt); inv.copy(f.quat).invert(); const ready = reveal > 0.97, o = ready ? smooth01((x.mouthOpen - 0.24) / 0.32) : 0, sad = clamp01(Math.max(x.browDown, x.frown) * 1.35 - 0.25) * (1 - o), bar = beat.pos / 3, swing = Math.sin(bar * Math.PI), kiss = ready && x.kiss > 0.45 && o < 0.3;
        // the bread breathes; an open mouth makes it rise until its top bursts
        if (f.on.mouthOpen && ready) { puffS.kick(5); squash.kick(8); } const puff = puffS.step(0.17 + 0.19 * Math.sin(t * 1.5) + 0.05 * beat.pulse + 1.05 * o - 0.42 * sad + 0.5 * x.cheekPuff * (1 - o), dt), op = Math.max(0, openS.step(o, dt)); uPuff.value = Math.max(-0.4, puff); uHeat.value = damp(uHeat.value, o * (1.1 + 0.25 * Math.sin(t * 9)), 7, dt);
        const pB = pop(reveal, 0, 0.32, 1.2), pD = pop(reveal, 0.14, 0.42, 1.5), pT = pop(reveal, 0.42, 0.38, 1.4), sq = squash.step(0, dt) * 0.02, by = Math.max(0.0001, pD * (1 + sq)), bx = lerp(0.72, 1, clamp01(pD)) * (1 - sq * 0.5) * (reveal > 0.14 ? 1 : 0.0001);
        breadM.visible = flockM.visible = cloth.visible = reveal > 0.004; stand.position.set(0, 7.15 + (1 - Math.min(1, pB)) * -1.2, -2.7); stand.rotation.set(-0.10 + wob.rx * 0.10, 0, wob.rz * 0.10 + 0.022 * swing); stand.scale.setScalar(Math.max(0.0001, Math.min(1.06, pB)));
        jBread.scale.set(bx, by, bx); const rise = (p: THREE.Vector3) => { swell(p, uPuff.value); p.x *= bx; p.z *= bx; p.y *= by; return p; };
        flaps.forEach((j, i) => { const a = (i / 6) * TAU + 0.2; rise(j.position.set(Math.sin(a) * CAP, CAPY, Math.cos(a) * CAP)); const r = Math.hypot(j.position.x, j.position.z) / CAP; j.rotation.set(op * (1.75 + 0.18 * Math.sin(i * 2.1)) + 0.05 * o * Math.sin(t * 13 + i), a, 0, 'YXZ'); j.scale.set(r, by, r); });
        const bloomK = clamp01(0.25 + 0.75 * Math.max(x.smile, o)); roses.forEach((j, i) => { const u = j.userData as { home: THREE.Vector3; q: THREE.Quaternion }; if (i === 1) swell(j.position.copy(u.home), uPuff.value); else rise(j.position.copy(u.home)); j.quaternion.copy(u.q).multiply(Q.setFromEuler(E.set(0, 0, 0.12 * Math.sin(t * 0.8 + i) + 0.35 * bloomK))); j.scale.setScalar(Math.max(0.0001, (i === 1 ? 1 : by) * (0.90 + 0.18 * bloomK + 0.04 * beat.pulse))); });
        const up = V(0, 9, 0); rise(up); twigsJ.forEach((j, i) => pivot(j, -wob.rx * 0.22 + 0.02 * Math.sin(t * 1.3 + i), -wob.rz * 0.28 + 0.035 * swing + 0.02 * Math.sin(t * 1.1 + i * 2) + (i - 1) * -0.10 * op, Math.max(0.0001, pT), up.y - 9));

        // --- a slice for whoever smiles: out of the bread, round to the cheek, tip towards the mouth
        if (ready && x.smile > 0.42 && o < 0.4) smiled = 1.5; smiled -= dt; const sl = clamp01(sliceS.step(smiled > 0 ? 1 : 0, dt)), s1 = smooth01(sl / 0.4), s2 = smooth01((sl - 0.28) / 0.72);
        A.copy(sliceC).add(T.set(Math.sin(SA) * 6 * s1, 1.0 * s1, Math.cos(SA) * 6 * s1)); B.set(10.6 + 0.3 * Math.sin(t * 1.7), -9.4 + 0.5 * Math.sin(t * 2.2) + 0.35 * beat.pulse, 8.2); A.lerp(B, s2); A.x += 3.2 * Math.sin(s2 * Math.PI); Q.copy(I).slerp(sliceQ, s2); const ss = lerp(1, 0.68, s2);
        jSlice.quaternion.copy(Q); jSlice.scale.set(bx * ss, by * ss, bx * ss); jSlice.position.copy(sliceC).multiply(jSlice.scale).applyQuaternion(Q).negate().add(A.lerp(T.copy(sliceC).multiply(jSlice.scale), 1 - Math.max(s1, s2)));

        // --- love: every few bars the doves try by themselves, and get stuck; a kiss from you settles it
        const cyc = bar % 8, own = !kiss && o < 0.2 && sad < 0.3 && chase < 0.05 && ready, peck = own && cyc >= 2 && cyc < 2.7, stuck = own && cyc >= 2.7 && cyc < 4.3, tug = stuck ? smooth01((cyc - 2.7) / 1.5) : 0; if (own && cyc >= 4.3 && lastBar >= 0 && lastBar < 4.3) { near.kick(-7); A.set(0, 14.6, 2.6); stand.updateMatrix(); toAir(A.applyMatrix4(stand.matrix), f); for (let i = 0; i < 5; i++) rain.emit({ x: A.x, y: A.y, z: A.z + 1, vx: (Math.random() - 0.5) * 16, vy: 4 + Math.random() * 8, gravity: 40, life: 0.8, s0: 0.5 + Math.random() * 0.5, s1: 0.4, frame: 7, vr: 6 }); } lastBar = cyc;
        const nr = near.step(kiss ? 1.03 : peck ? 1 : stuck ? 0.96 - 0.62 * tug - 0.10 * Math.abs(Math.sin(t * 9)) * tug : 0, dt); love = damp(love, kiss ? 1 : 0, 7, dt);
        const look = clamp01(x.browUp * 1.3 - 0.2) * (1 - o) * (1 - love), shy = own ? smooth01((cyc - 5.2) / 0.4) * smooth01((7.4 - cyc) / 0.4) : 0; flapT += dt * (o > 0.1 ? 34 : 24); blinkAt -= dt; if (blinkAt < -0.14) blinkAt = 1.6 + Math.random() * 3;

        // the sparrow comes for a berry, and is sent away
        mT += dt; if (mode === 'away' && ready && mT > wait && o < 0.1 && !kiss) { mode = 'in'; mT = 0; stolen = 0; } if (mode === 'in' && mT > 0.9) { mode = 'sit'; mT = 0; } if (mode === 'sit' && (mT > 3.0 || o > 0.2)) { mode = 'out'; mT = 0; } if (mode === 'out' && mT > 1.1) { mode = 'away'; mT = 0; wait = 4.5 + Math.random() * 3; }
        const peckS = mode === 'sit' ? smooth01((mT - 1.2) / 0.12) * smooth01((1.75 - mT) / 0.15) : 0; if (mode === 'sit' && mT > 1.5) stolen = 1; chase = damp(chase, (mode === 'sit' && mT > 2.0) || (mode === 'out' && mT < 0.5) ? 1 - o : 0, mode === 'sit' ? 9 : 4, dt);
        rise(T.set(9.3, 7.3, 4.6)); T.y += 0.55; const fk = mode === 'in' ? smooth01(mT / 0.9) : mode === 'sit' ? 1 : mode === 'out' ? 1 - smooth01(mT / 1.0) : 0; A.set(24, 19, 3); sp.position.lerpVectors(A, T, fk); sp.position.y += Math.sin(fk * Math.PI) * (mode === 'in' ? 3 : 1.5) + (mode === 'sit' ? 0.5 * Math.abs(Math.sin(t * 7)) * (mT < 0.7 || mT > 1.9 ? 1 : 0) : 0); const air2 = mode === 'sit' ? 0.25 * chase : 1;
        sp.visible = mode !== 'away'; sp.scale.setScalar(mode === 'away' ? 0.0001 : 1.28 * smooth01(fk * 6)); sp.rotation.set(-0.15 - 0.4 * air2 + 0.75 * peckS, mode === 'out' ? 1.2 : mode === 'in' ? -1.5 : lerp(-0.75, 0.9, smooth01((mT - 1.9) / 0.2)), 0); spH.rotation.set(0.1 + 0.5 * peckS, mode === 'sit' && peckS < 0.1 ? 0.9 * Math.sign(Math.sin(t * 3.1)) * smooth01(Math.abs(Math.sin(t * 3.1)) * 4) : 0, 0.15 * Math.sin(t * 2.3)); spW.forEach((w, i) => { const s = i ? -1 : 1, v = Math.sin(t * 52); w.quaternion.setFromEuler(E.set(0, -s * air2 * 1.4, s * air2 * (0.35 + 0.95 * v), 'ZYX')).multiply(Q.setFromAxisAngle(FWD, -s * air2 * 1.3)); }); loot.scale.setScalar(stolen ? 1 : 0.0001);

        // --- the doves themselves
        doves.forEach((d, w) => {
          const m = w ? -1 : 1, base = pop(reveal, 0.52 + w * 0.08, 0.36, 1.2), land = 1 - smooth01((reveal - 0.52 - w * 0.08) / 0.34), step = Math.max(0, Math.sin((beat.pos + w) * Math.PI)) * 0.22 * (1 - Math.min(1, nr)), after = w && chase > 0.02 ? chase : 0, off = clamp01(sad * 1.2);
          rise(T.set(-m * lerp(5.5, 4.62, nr), 8.5, 1.3)); d.b.position.set(T.x - m * 2.0 * op - m * 7 * land + after * 0.8, T.y - 1.0 * (1 - o * 0.4) + step + 4.5 * op + 0.35 * op * Math.sin(t * 11 + w * 2) + 9 * land * (1 - land * 0.3), T.z + 1.2 * op);
          d.turnY = damp(d.turnY, w * Math.PI + m * (-0.42 + 0.10 * swing) + (after ? 2.35 * after : 0) + m * off * 2.6 + m * shy * 0.55, 9, dt); d.b.rotation.set(0, d.turnY, (0.05 - 0.10 * nr * (stuck ? 0 : 1) + 0.20 * tug * (stuck ? 1 : 0) - 0.18 * after + 0.12 * op) + 0.06 * swing * m, 'YXZ'); const br = 1 + 0.035 * Math.sin(t * 5.2 + w) + 0.05 * beat.pulse; d.b.scale.setScalar(Math.max(0.0001, base * 1.36)); d.b.scale.y *= br;
          const st = stuck ? tug : 0, cam = -m * 1.25; d.neck.rotation.set(0, cam * look * 0.4 + m * shy * 0.35, -0.10 + 0.10 * Math.sin((beat.pos + w * 0.5) * Math.PI * 2 / 3) * (1 - nr) + 0.10 * st - 0.35 * after + 0.30 * op + 0.25 * off); d.hd.rotation.set(0.30 * m * love * Math.sin(t * 2.2) * 0.3 + (w ? 1 : -1) * 0.22 * love, cam * look * 0.75 + m * shy * 0.5 + 0.18 * st * Math.sin(t * 17 + w) + 0.12 * Math.sin(t * 0.9 + w * 2) * (1 - nr), 0.10 - 0.22 * shy - 0.35 * off + 0.06 * beat.pulse + (stuck ? 0.1 * Math.sin(t * 13) : 0));
          const coo = Math.max(0, Math.sin((beat.pos / 3 + w * 0.5) * TAU)) * (1 - nr) * 0.35; d.beak.rotation.z = -(coo + 0.75 * Math.max(op > 0.3 ? 1 : 0, after) * (0.5 + 0.5 * Math.sin(t * 21))) * 0.6; const blink = blinkAt < 0 ? 1 : 0, sh = Math.max(blink, love, peck ? 1 : 0, shy * 0.7, 0.55 * off, 0.12); d.shut = damp(d.shut, sh, 22, dt); d.lid.forEach((l, i) => { const own2 = i === w ? Math.max(d.shut, x.wink) : d.shut; l.scale.set(1, Math.max(0.03, clamp01(own2) * (1 - 0.95 * look)), 1); });
          d.wing = damp(d.wing, Math.max(op > 0.05 || land > 0.02 ? 1 : 0, after * 0.9, love * 0.28, st * 0.55), 12, dt); const fl = Math.sin(flapT + w * 0.8); d.wings.forEach((g, i) => { const s = i ? -1 : 1; g.rotation.set(-s * (0.10 + d.wing * (0.62 + 0.80 * fl)), s * 1.15 * d.wing, 0.10 + 0.06 * beat.pulse + 0.10 * d.wing); g.scale.setScalar(1 + 0.35 * d.wing); }); d.tail.rotation.set(0, 0, -0.12 - 0.12 * beat.pulse - 0.30 * love - 0.2 * st); d.tail.scale.set(1, 1 + 0.35 * love + 0.2 * op, 1 + 0.35 * love);
        });
        stand.updateMatrixWorld(true);

        // a heart of dough goes up, trumpets, the flag
        if (kiss && heartT < 0) heartT = 0; if (heartT >= 0) { heartT += dt; if (heartT > 2.0) { heartT = kiss ? 0 : -1; popped = 0; } } const hk = heartT < 0 ? 0 : heartT, hs = heartT < 0 ? 0 : smooth01(hk / 0.35) * (1 - smooth01((hk - 1.75) / 0.12)); jHeart.position.set(-4.6 * smooth01((hk - 0.25) / 1.1) + 0.25 * Math.sin(hk * 4), rise(T.set(0, CAPY, 0)).y + 5.4 + 5.0 * smooth01(hk / 1.5), 4.4); jHeart.rotation.set(0, 0.45 * Math.sin(hk * 3.2), 0.08 * Math.sin(hk * 5)); jHeart.scale.set(1, 1, 1).multiplyScalar(Math.max(0.0001, hs * (0.45 + 0.08 * beat.pulse + 0.50 * smooth01(hk / 1.2)))); if (hk > 1.78 && !popped) { popped = 1; A.copy(jHeart.position).applyMatrix4(stand.matrix); toAir(A, f); for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; notes.emit({ x: A.x, y: A.y, z: A.z, vx: Math.cos(a) * 11, vy: Math.sin(a) * 11 + 3, life: 0.9, s0: 1.2, s1: 0.8, frame: 5, drag: 1.6, rot: (Math.random() - 0.5) * 0.6 }); } }
        const fs = Math.max(0, flagS.step(kiss || (love > 0.2) ? 1 : 0, dt)), hn = Math.max(0, hornS.step(kiss ? 1 : 0, dt)); jFlag.position.set(0.3, rise(T.set(0, CAPY, 0)).y - 6 + 15.0 * fs, 0.4); jFlag.scale.setScalar(Math.max(0.0001, clamp01(fs * 3))); jFlag.rotation.set(0, 0, 0.05 * Math.sin(t * 5)); horns.forEach((j, i) => { const s = i ? -1 : 1; rise(j.position.set(s * 7.6, 7.2, -2.4)); j.position.y += -2.5 + 3.0 * hn; j.rotation.set(0.25, 0, -s * (0.62 + 0.06 * Math.sin(t * 8 + i))); const to = Math.max(0, Math.sin((beat.pos + i * 0.5) * TAU)); j.scale.set(1, 1 + 0.12 * to, 1).multiplyScalar(Math.max(0.0001, clamp01(hn) * 1.05)); if (kiss && Math.random() < dt * 5) { A.set(0, 6.4, 0).applyMatrix4(j.matrixWorld); toAir(A, f); notes.emit({ x: A.x, y: A.y, z: A.z, vx: s * (4 + Math.random() * 4), vy: 6 + Math.random() * 4, life: 1.1, s0: 1.0, s1: 1.6, frame: 6, sway: 5 }); } });
        stand.updateMatrixWorld(true);
        { const [a, b] = doves.map((d, w) => (w ? B : A).set(1.72, -0.12, 0).applyMatrix4(d.hd.matrixWorld)), len = a.distanceTo(b); const on = stuck && tug > 0.02; thread.visible = on; if (on) { D.copy(b).sub(a).divideScalar(Math.max(1e-3, len)); thread.matrixWorld.compose(T.copy(a).add(b).multiplyScalar(0.5), Q.setFromUnitVectors(S.set(1, 0, 0), D), S.set(len + 0.25, 1.25 / Math.sqrt(0.6 + len), 1.25 / Math.sqrt(0.6 + len))); } else thread.matrixWorld.makeScale(0.0001, 0.0001, 0.0001); }
        flagM.visible = fs > 0.02; if (flagM.visible) { const p = flagG.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) { const u = (i % 15) / 14; p.setZ(i, 0.55 * u * Math.sin(u * 5 - t * 8)); } p.needsUpdate = true; flagG.computeVertexNormals(); flagM.matrixAutoUpdate = false; flagM.matrix.copy(jFlag.matrixWorld).multiply(M.makeTranslation(FW / 2 + 0.05, 2.6, 0)); flagM.matrixWorldNeedsUpdate = true; }
        cloth.position.copy(stand.position); cloth.quaternion.copy(stand.quaternion); cloth.scale.copy(stand.scale); cloth.scale.y *= 1 + 0.05 * beat.pulse;

        glowS.position.copy(rise(T.set(0, CAPY + 2.5, 1))).applyMatrix4(stand.matrix); glowS.scale.setScalar(21 * clamp01(op)); glowS.material.opacity = 0.75 * clamp01(op) * (0.85 + 0.15 * Math.sin(t * 13)); glowS.visible = op > 0.02;

        // --- garland
        const pG = pop(reveal, 0.18, 0.45, 0.9); garland.visible = reveal > 0.1; garland.scale.set(lerp(0.7, 1, clamp01(pG)), Math.max(0.0001, pG), lerp(0.7, 1, clamp01(pG))); garland.position.y = -11 * (1 - garland.scale.y); jVine.rotation.set(wob.rx * 0.08, 0, wob.rz * 0.10 + 0.012 * swing); hang(0, P, 0.9); jBow.position.copy(P); jBow.position.y -= 0.2; jBow.rotation.set(wob.rx * 0.3, 0, wob.rz * 0.4 + 0.07 * swing); jBow.scale.setScalar(1 + 0.05 * beat.pulse); jVine.updateMatrixWorld(true); jBow.updateMatrixWorld(true);

        // --- air: the shower goes up from the burst top, not over the face
        const throwOne = (): Partial<Particle> => { const a = (Math.random() < 0.5 ? 1 : -1) * (0.75 + Math.random() * 1.9), v = 8 + Math.random() * 18, q = Math.random(), k = q < 0.56 ? 0 : q < 0.7 ? 1 : q < 0.79 ? 2 : q < 0.87 ? 3 : 4; A.set((Math.random() - 0.5) * 6, 12.5, (Math.random() - 0.5) * 5 + 1.5).applyMatrix4(stand.matrix); toAir(A, f); return { x: A.x, y: A.y, z: A.z, vx: Math.sin(a) * v, vy: 27 + Math.random() * 20, vz: Math.cos(a) * v * 0.9 + 1, gravity: 68, life: 1.9 + Math.random() * 0.4, s0: k === 0 ? 1.05 + Math.random() * 0.45 : 2.0 + Math.random() * 0.6, s1: k === 0 ? 1.0 : 2.0, frame: k, rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 12, tumble: k === 1 || k === 4 ? 0.8 : 0 }; }; if (f.on.mouthOpen && ready) burst = 46 * detail; if (o > 0.2 && burst > 0) { const n = Math.min(burst, 60 * dt * 5); for (let i = 0; i < n; i++) rain.emit(throwOne()); burst -= n; } if (o > 0.2) rain.stream(80 * detail * o, dt, throwOne);
        rain.opacity = notes.opacity = reveal; rain.update(dt); if (ready && love < 0.1 && own && Math.random() < dt * 0.9) { A.set((Math.random() - 0.5) * 3, 16, 2).applyMatrix4(stand.matrix); toAir(A, f); notes.emit({ x: A.x, y: A.y, z: A.z, vx: Math.random() * 3 - 1.5, vy: 3.5, life: 1.5, s0: 0.7, s1: 1.2, frame: 5, sway: 3 }); } notes.update(dt);
        steam.stream((7 + 26 * o) * detail * reveal, dt, () => { const out = s2 > 0.7 && Math.random() < 0.35; if (out) A.copy(jSlice.position).add(T.set(0, 5, 0)); else A.set((Math.random() - 0.5) * 11, 10.5 + 3 * o, (Math.random() - 0.5) * 9 - 1); toAir(A.applyMatrix4(stand.matrix), f); return { x: A.x, y: A.y, z: A.z, vx: Math.random() * 2 - 1, vy: 4 + Math.random() * 4 + 6 * o, life: 2 + Math.random(), s0: 3, s1: 9, r: 1, g: 0.96, b: 0.88, a: 0.11 + 0.14 * o, sway: 3 }; }); steam.opacity = reveal; steam.update(dt);
        dust.stream(11 * detail, dt, () => ({ x: Math.random() * 50 - 28, y: Math.random() * 44 - 20, z: Math.random() * 24 - 18, vx: 1 + Math.random() * 1.6, vy: -0.6 + Math.random() * 1.4, life: 2.6 + Math.random() * 2, s0: 0.22 + Math.random() * 0.45, s1: 0.2, r: 1, g: 0.84, b: 0.5, a: 0.75, sway: 2.2 })); dust.opacity = reveal; dust.update(dt);
      },
      dispose() { freeAll([head, torso, air]); for (const x of [bits, feast, linen, flagT]) x.dispose(); for (const p of [rain, notes, steam, dust]) p.dispose(); paint.dispose(); gold.dispose(); },
    };
  },
};
export default def;
