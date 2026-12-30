import { THREE, V, mat, onHead, headShell, taperTube, lathe, canvasTexture, patch, Particles, FacePaint, Overlay, Spring, Wobble, mark, pop, clamp01, damp, lerp, smooth01, noise3, TAU, type VibeDef } from '../kit/index.ts';
import { shared } from '../core/glsl.ts';

/** Octopus Stylist: a friendly octopus sits on your head and does your hair and make-up with all eight arms at once. */

const tones = new Map<string, THREE.Color>(), kept = new Map<string, unknown>();
/** A colour made once and shared: never change it in place. */
const C = (s: string) => { let c = tones.get(s); if (!c) tones.set(s, (c = new THREE.Color(s))); return c; };
/** Heavy shapes and pictures are made once and shared by all instances. */
const keep = <T>(id: string, make: () => T): T => { if (!kept.has(id)) kept.set(id, make()); return kept.get(id) as T; };
type Ink = THREE.ColorRepresentation | ((c: THREE.Color, p: THREE.Vector3, n: THREE.Vector3, u: number, v: number) => void);
type Bind = number | ((p: THREE.Vector3, u: number, v: number) => [number, number, number]);
const G3 = (pos: ArrayLike<number>, nor: ArrayLike<number> | null, uv: ArrayLike<number>, idx: number[]) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos as number[], 3)); if (nor) g.setAttribute('normal', new THREE.Float32BufferAttribute(nor as number[], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv as number[], 2)); g.setIndex(idx); if (!nor) g.computeVertexNormals(); return g; };
/** Grid surface at(u, v), both 0..1; `closed` joins u = 0 and u = 1. */
function grid(nu: number, nv: number, at: (u: number, v: number, o: THREE.Vector3) => void, closed = false) {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], p = V();
  for (let i = 0; i <= nv; i++) for (let j = 0; j <= nu; j++) { at(j / nu, i / nv, p); pos.push(p.x, p.y, p.z); uv.push(j / nu, i / nv); }
  for (let i = 0; i < nv; i++) for (let j = 0; j < nu; j++) { const a = i * (nu + 1) + j, b = a + nu + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = G3(pos, null, uv, idx);
  if (closed) { const n = g.attributes.normal, w = V(); for (let i = 0; i <= nv; i++) { const a = i * (nu + 1), b = a + nu; w.set(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize(); n.setXYZ(a, w.x, w.y, w.z); n.setXYZ(b, w.x, w.y, w.z); } }
  return g;
}
type Sdf = (x: number, y: number, z: number) => number;
const el = (x: number, y: number, z: number, a: number, b: number, c: number) => { x /= a; y /= b; z /= c; const k0 = Math.sqrt(x * x + y * y + z * z); x /= a; y /= b; z /= c; const k1 = Math.sqrt(x * x + y * y + z * z); return k1 < 1e-6 ? -Math.min(a, b, c) : (k0 * (k0 - 1)) / k1; };
const smin = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; }, smax = (a: number, b: number, k: number) => -smin(-a, -b, k);
/** A soft body: six squares blown up from the origin onto the surface of a distance function, with true normals and an even uv for fur. */
function soft(sdf: Sdf, n: number, tile = 9) {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [], tan = (i: number) => Math.tan(((i / n) * 2 - 1) * Math.PI * 0.25), d = [0, 0, 0], e = 0.02;
  for (let f = 0; f < 3; f++) for (const end of [-1, 1]) {
    const base = pos.length / 3;
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) {
      d[f] = end; d[(f + 1) % 3] = tan(i); d[(f + 2) % 3] = tan(j); const l = Math.sqrt(d[0] * d[0] + d[1] * d[1] + d[2] * d[2]), x = d[0] / l, y = d[1] / l, z = d[2] / l; let t = 0.2;
      for (let k = 0; k < 48; k++) { const q = sdf(x * t, y * t, z * t); if (q > -0.004) break; t += Math.max(-q * 0.9, 0.012); }
      const X = x * t, Y = y * t, Z = z * t, gx = sdf(X + e, Y, Z) - sdf(X - e, Y, Z), gy = sdf(X, Y + e, Z) - sdf(X, Y - e, Z), gz = sdf(X, Y, Z + e) - sdf(X, Y, Z - e), gl = Math.sqrt(gx * gx + gy * gy + gz * gz) || 1;
      pos.push(X, Y, Z); nor.push(gx / gl, gy / gl, gz / gl); uv.push((Math.atan(tan(i)) * t) / tile + f * 0.37 + end * 0.21, (Math.atan(tan(j)) * t) / tile + f * 0.61);
    }
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const a = base + i * (n + 1) + j, b = a + n + 1; if (end > 0) idx.push(a, b, a + 1, b, b + 1, a + 1); else idx.push(a, a + 1, b, b, a + 1, b + 1); }
  }
  return G3(pos, nor, uv, idx);
}
/** Bones that stand upright at rest; shapes are modelled in place, and each vertex follows one or two bones. */
class Rig {
  readonly root = new THREE.Group(); readonly j: Record<string, THREE.Object3D> = {}; readonly m: THREE.Matrix4[] = []; readonly ids: Record<string, number> = {}; readonly at: Record<string, THREE.Vector3> = {}; private inv: THREE.Matrix4[] = []; private list: THREE.Object3D[] = [];
  add(id: string, x: number, y: number, z: number, parent?: string) {
    const o = new THREE.Object3D(), p = parent ? this.at[parent] : V(); this.at[id] = V(x, y, z); this.ids[id] = this.list.length; this.j[id] = o; o.position.set(x - p.x, y - p.y, z - p.z); o.userData.home = o.position.clone();
    (parent ? this.j[parent] : this.root).add(o); this.list.push(o); this.m.push(new THREE.Matrix4()); this.inv.push(new THREE.Matrix4().makeTranslation(-x, -y, -z)); return this;
  }
  step() { this.root.updateMatrixWorld(true); for (let i = 0; i < this.list.length; i++) this.m[i].multiplyMatrices(this.list[i].matrixWorld, this.inv[i]); }
}
const SKIN = (n: number) => `attribute vec3 aJ; uniform mat4 uJ[${n}];\n`, BONE = 'mat4 jm=uJ[int(aJ.x+0.5)]*(1.0-aJ.z)+uJ[int(aJ.y+0.5)]*aJ.z;';
/** Many small smooth parts in one draw call; each has its own colour, roughness, shine and bone. */
class Bag {
  private pos: number[] = []; private nor: number[] = []; private col: number[] = []; private aj: number[] = []; private rm: number[] = []; private uv: number[] = []; private idx: number[] = [];
  add(g: THREE.BufferGeometry, ink: Ink, bind: Bind = 0, rough = 0.6, metal = 0, cell?: readonly [number, number, number, number]) {
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, base = (this.from = this.pos.length / 3), p = V(), m = V(), c = new THREE.Color(), fn = typeof ink === 'function' ? ink : null; if (!fn) c.set(ink as THREE.ColorRepresentation);
    for (let i = 0; i < P.count; i++) { p.fromBufferAttribute(P, i); m.fromBufferAttribute(N, i); fn?.(c, p, m, U ? U.getX(i) : 0, U ? U.getY(i) : 0); this.pos.push(p.x, p.y, p.z); this.nor.push(m.x, m.y, m.z); this.col.push(c.r, c.g, c.b); const b = typeof bind === 'number' ? [bind, bind, 0] : bind(p, U ? U.getX(i) : 0, U ? U.getY(i) : 0); this.aj.push(b[0], b[1], b[2]); this.rm.push(rough, metal); if (cell && U) this.uv.push(cell[0] + cell[2] * U.getX(i), cell[1] + cell[3] * U.getY(i)); else this.uv.push(0.995, 0.5); }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.idx.push(base + g.index.getX(i)); else for (let i = 0; i < P.count; i++) this.idx.push(base + i); return this;
  }
  private from = 0;
  /** The vertices of the newest part, to bend it further. */
  last() { return { from: this.from, to: this.pos.length / 3, pos: this.pos }; }
  geometry() { const g = new THREE.BufferGeometry(), f = (k: string, a: number[], n: number) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); f('position', this.pos, 3); f('normal', this.nor, 3); f('color', this.col, 3); f('aJ', this.aj, 3); f('aRM', this.rm, 2); f('uv', this.uv, 2); g.setIndex(this.idx); return g; }
}
const bagMaterial = (rig: Rig, o: THREE.MeshStandardMaterialParameters = {}) => patch(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, ...o }), 'rigbag' + rig.m.length, (s) => {
  s.uniforms.uJ = { value: rig.m }; s.vertexShader = SKIN(rig.m.length) + 'attribute vec2 aRM; varying vec2 vRM;\n' + s.vertexShader.replace('#include <beginnormal_vertex>', BONE + ' vec3 objectNormal=mat3(jm)*normal;').replace('#include <begin_vertex>', 'vec3 transformed=(jm*vec4(position,1.0)).xyz; vRM=aRM;');
  s.fragmentShader = 'varying vec2 vRM;\n' + s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor=vRM.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vRM.y;');
});
const loose = (g: THREE.BufferGeometry, m: THREE.Material) => { const x = new THREE.Mesh(g, m); x.frustumCulled = false; return x; };
/** An own geometry object over shared numbers, so that one instance can free it and the others keep theirs. */
const again = (g: THREE.BufferGeometry) => { const out = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(g.attributes)) out.setAttribute(k, new THREE.BufferAttribute(a.array as Float32Array, a.itemSize)); if (g.index) out.setIndex(new THREE.BufferAttribute(g.index.array, 1)); return out; };

// ---------------------------------------------------------------- eyes
/** Wet eye with a deep iris: a ball that looks along +z. uPupil = half width and half height of the pupil in parts of the iris; uLid = height of the upper lid's edge (-1..1) for its shadow. */
function eyeMaterial(o: { inner: string; outer: string; ring: string; white: string; iris: number; shape: 'slit' | 'bar' | 'round'; glow?: number }) {
  const u = { uPupil: { value: new THREE.Vector2(0.3, 0.8) }, uLid: { value: 1 } }, v3 = (s: string) => { const c = C(s); return `vec3(${c.r.toFixed(4)},${c.g.toFixed(4)},${c.b.toFixed(4)})`; };
  const pupil = { slit: 'float k=clamp(1.0-pow(abs(q.y)/uPupil.y,2.0),0.0,1.0); float pu=smoothstep(-fw,fw,uPupil.x*k-abs(q.x));', bar: 'vec2 b=abs(q-vec2(0.0,-0.10*(1.0-2.0*q.x*q.x)))-uPupil+0.16; float pu=smoothstep(fw,-fw,length(max(b,0.0))+min(max(b.x,b.y),0.0)-0.16);', round: 'float pu=smoothstep(fw,-fw,length(q/uPupil)*uPupil.x-uPupil.x);' }[o.shape];
  const m = patch(new THREE.MeshStandardMaterial({ roughness: 0.07, envMapIntensity: 1.1 }), 'eye' + Object.values(o).join(), (s) => {
    Object.assign(s.uniforms, u); s.vertexShader = 'varying vec3 vE;\n' + s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed=position; vE=normalize(position);');
    s.fragmentShader = 'uniform vec2 uPupil; uniform float uLid; varying vec3 vE;\n' + s.fragmentShader
      .replace('#include <color_fragment>', `vec3 e=normalize(vE); vec2 q=e.xy/${o.iris.toFixed(3)}; float r=length(q)+(e.z<0.0?9.0:0.0), an=atan(q.y,q.x), fw=max(fwidth(q.x)+fwidth(q.y),0.004);
        float fib=0.5+0.25*sin(an*31.0+sin(an*9.0)*2.5)+0.25*sin(an*53.0+r*4.0); vec3 iris=mix(${v3(o.inner)},${v3(o.outer)},smoothstep(0.25,0.95,r+0.16*(fib-0.5))); iris*=0.80+0.35*fib*smoothstep(0.2,0.6,r); iris*=1.0+0.55*smoothstep(0.35,-0.8,q.y)*smoothstep(1.0,0.5,r);
        iris=mix(iris,${v3(o.ring)},smoothstep(0.80,0.97,r)); ${pupil} iris=mix(iris,vec3(0.012,0.008,0.012),pu); vec3 sc=${v3(o.white)}*(1.0-0.35*smoothstep(1.0,2.2,r)); float in1=smoothstep(1.0+fw,1.0-fw,r); diffuseColor.rgb=mix(sc,iris,in1); diffuseColor.rgb*=mix(0.35,1.0,smoothstep(0.02,0.42,uLid-e.y));`)
      .replace('#include <opaque_fragment>', `outgoingLight+=iris*in1*(1.0-pu)*${(o.glow ?? 0.18).toFixed(2)}; vec3 vn=normalize(vNormal); float g1=smoothstep(0.972,0.982,dot(vn,normalize(vec3(-0.34,0.44,0.83)))), g2=smoothstep(0.988,0.994,dot(vn,normalize(vec3(0.34,-0.26,0.9)))); outgoingLight=mix(outgoingLight,vec3(1.0),clamp(g1*0.96+g2*0.6,0.0,1.0));\n#include <opaque_fragment>`);
  });
  return Object.assign(m, { u });
}
/** Lid: part of a ball that turns about its own x axis; its edge lies `deg` below the top. */
const lidShape = (r: number, deg: number, nu = 18, nv = 8) => grid(nu, nv, (u, v, o) => { const a = u * Math.PI, b = (v < 0.999 ? v * 1.08 : 1) * deg * (Math.PI / 180), q = r * (v > 0.999 ? 0.965 : 1); o.set(Math.cos(a) * q, Math.sin(a) * Math.cos(b) * q, Math.sin(a) * Math.sin(b) * q); });

// ---------------------------------------------------------------- skin that changes colour in waves, like a real octopus
/** Base colour, second colour, how much spots and how much stripes. */
const MOODS = {
  coral: ['#ff5f4a', '#ffc2a0', 0.55, 0], teal: ['#12a89c', '#f6e27a', 1, 0], violet: ['#6b45d8', '#ff9fd6', 0, 1], sunny: ['#ffab1f', '#ff5a3c', 0.9, 0], shock: ['#ffd9cf', '#e0523f', 0, 0.55], cross: ['#a8122e', '#3a0a2a', 0, 1], pink: ['#ff6fa3', '#ffe1ee', 1, 0],
} as const;
type Mood = keyof typeof MOODS;
const spots = () => keep('spots', () => canvasTexture(256, 256, (c) => {
  // red: soft round spots of many sizes, green: freckles, blue: slow clouds; repeats without a seam
  const d = c.createImageData(256, 256), pts: number[][] = []; const r = (i: number) => { const q = Math.sin(i * 127.1) * 43758.5453; return q - Math.floor(q); };
  for (let i = 0; i < 900 && pts.length < 60; i++) { const x = r(i) * 256, y = r(i + 7.3) * 256, s = 8 + 15 * r(i + 3.1) ** 1.6; if (pts.every((p) => { const dx = Math.min(Math.abs(p[0] - x), 256 - Math.abs(p[0] - x)), dy = Math.min(Math.abs(p[1] - y), 256 - Math.abs(p[1] - y)); return dx * dx + dy * dy > (p[2] + s + 3) ** 2; })) pts.push([x, y, s]); }
  const m = new Float32Array(65536); for (const p of pts) { const R = Math.ceil(p[2] * 1.48); for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) { const v = 1 - Math.sqrt(x * x + y * y) / (p[2] * 1.48), q = ((Math.round(p[1]) + y + 256) & 255) * 256 + ((Math.round(p[0]) + x + 256) & 255); if (v > m[q]) m[q] = v; } }
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) { const k = (y * 256 + x) * 4; d.data[k] = m[y * 256 + x] * 255; d.data[k + 1] = r(x + y * 256) * 255; d.data[k + 2] = (0.5 + 0.25 * Math.sin((x * 2 + y) * TAU / 256) + 0.25 * Math.sin((y * 3 - x) * TAU / 256)) * 255; d.data[k + 3] = 255; }
  c.putImageData(d, 0, 0);
}, { linear: true, repeat: [1, 1] }));
/** vSk: pattern place (xy, one tile is about 9 cm), distance along the animal (0 top of the mantle, 1 arm tips), pale underside. vSt: place in the stripes. */
function skin(m: THREE.MeshStandardMaterial, key: string, u: Record<string, THREE.IUniform>, solid = false) {
  return patch(m, 'octoskin' + key, (s) => {
    Object.assign(s.uniforms, u);
    s.fragmentShader = `${solid ? 'varying vec3 vOP,vON; ' : ''}varying vec4 vSk; varying float vSt; uniform sampler2D uSpots; uniform vec3 uA0,uB0,uA1,uB1; uniform vec2 uP0,uP1; uniform float uWave,uPuls;
      vec3 mood(vec3 a,vec3 b,vec2 p,vec3 t){ float sp=smoothstep(0.30-uPuls,0.40-uPuls,t.r), ring=smoothstep(0.02,0.16,t.r)*(1.0-sp), st=smoothstep(-0.15,0.15,sin(vSt+(t.b-0.5)*1.6)); vec3 c=mix(a*(1.0-0.22*ring*p.x),b,sp*p.x); return mix(c,b,st*p.y); }\n` + s.fragmentShader
      .replace('#include <color_fragment>', `${solid ? 'vec3 bw=pow(abs(normalize(vON)),vec3(5.0)); bw/=bw.x+bw.y+bw.z; vec3 op=vOP*0.105; vec3 tx=texture2D(uSpots,op.zy+0.13).rgb*bw.x+texture2D(uSpots,op.xz+0.57).rgb*bw.y+texture2D(uSpots,op.xy).rgb*bw.z;' : 'vec3 tx=texture2D(uSpots,vSk.xy).rgb;'} float fr1=uWave*1.35-vSk.z-0.12*tx.b, front=smoothstep(0.0,0.10,fr1); vec3 sk=mix(mood(uA0,uB0,uP0,tx),mood(uA1,uB1,uP1,tx),front); sk+=(uB1*0.7+0.25)*exp(-pow((fr1-0.05)/0.07,2.0))*step(0.001,uWave)*step(uWave,0.999)*0.8;
        sk*=0.90+0.16*tx.g*0.6+0.12*tx.b; vec3 pale=mix(sk,vec3(1.0,0.86,0.78),0.62); diffuseColor.rgb=mix(sk,pale,vSk.w);`)
      .replace('#include <opaque_fragment>', `float rm=pow(1.0-abs(dot(normalize(vViewPosition),normal)),2.4); outgoingLight+=diffuseColor.rgb*(ambientLightColor+hemisphereLights[0].skyColor*0.55)*(0.10+rm*0.75); \n#include <opaque_fragment>`);
  });
}

// ---------------------------------------------------------------- arms: the page works out where each ring of an arm is, the graphics chip draws them
const ARMS = 8, NODES = 40, BODY = 21;
const ARM_GLSL = `uniform sampler2D uArms; attribute float aA,aN; vec4 node(float n,float r){ return texelFetch(uArms,ivec2(int(clamp(n,0.0,${NODES - 1}.0)+0.5),int(aA*2.0+r+0.5)),0); }\n`;
function armGeometry(sides = 10) {
  const pos: number[] = [], a: number[] = [], n: number[] = [], idx: number[] = [];
  for (let k = 0; k < ARMS; k++) { const base = pos.length / 3; for (let i = 0; i < NODES; i++) for (let j = 0; j <= sides; j++) { pos.push((j / sides) * TAU, 0, 0); a.push(k); n.push(i); } for (let i = 0; i < NODES - 1; i++) for (let j = 0; j < sides; j++) { const p = base + i * (sides + 1) + j, q = p + sides + 1; idx.push(p, p + 1, q, q, p + 1, q + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length), 3)); g.setAttribute('aA', new THREE.Float32BufferAttribute(a, 1)); g.setAttribute('aN', new THREE.Float32BufferAttribute(n, 1)); g.setIndex(idx); return g;
}
const cupShape = () => new THREE.LatheGeometry([[0.001, 0.0], [0.6, 0.12], [0.88, 0.36], [1.0, 0.12], [0.8, -0.35]].map(([a, b]) => new THREE.Vector2(a, b)), 8);
function cupGeometry() {
  const src = cupShape(), g = new THREE.InstancedBufferGeometry(); g.index = src.index; g.setAttribute('position', src.attributes.position); g.setAttribute('normal', src.attributes.normal);
  const a: number[] = [], n: number[] = [], s: number[] = []; for (let k = 0; k < ARMS; k++) for (let i = 0; i < 12; i++) for (const q of [-1, 1]) { a.push(k); n.push(6 + 30 * Math.pow(i / 11.5, 0.9) + (q > 0 ? 0.8 : 0)); s.push(q); }
  g.setAttribute('aA', new THREE.InstancedBufferAttribute(new Float32Array(a), 1)); g.setAttribute('aN', new THREE.InstancedBufferAttribute(new Float32Array(n), 1)); g.setAttribute('aSide', new THREE.InstancedBufferAttribute(new Float32Array(s), 1)); g.instanceCount = a.length; return g;
}

// ---------------------------------------------------------------- the animal, modelled in head space
const O = V(0, 16.6, 0.8), EYE = V(3.45, 1.95, 3.45), EYE_SIZE = 2.6, SIDES = [['L', 1], ['R', -1]] as const;
/** Where each arm leaves the body (angle, 0 = front, + = the person's left). */
const ANGLES = [-0.42, 0.36, 1.25, -1.3, 1.95, -2.0, 2.65, -2.7];
const skirtEdge = (a: number) => { let e = 0.72; for (const q of ANGLES) { const d = Math.abs(((a - q + Math.PI * 3) % TAU) - Math.PI); e = Math.min(e, 0.46 + 0.28 * smooth01(d / 0.34)); } return e; };
function skeleton() {
  const r = new Rig().add('body', O.x, O.y - 3, O.z).add('mantle', O.x, O.y + 2.6, O.z - 1.5, 'body').add('siphon', O.x, O.y - 1.7, O.z + 4.6, 'body');
  for (const [n, s] of SIDES) r.add('lid' + n, O.x + s * EYE.x, O.y + EYE.y, O.z + EYE.z, 'body').add('low' + n, O.x + s * EYE.x, O.y + EYE.y, O.z + EYE.z, 'body');
  for (const n of ['comb', 'mirror', 'brush', 'hat', 'monocle']) r.add(n, 0, 0, 0); return r;
}
const bodySdf: Sdf = (x, y, z) => {
  const ax = Math.abs(x); let d = el(x - 0.3, y - 5.2, z + 2.6, 6.0, 5.5, 5.8); d = smin(d, el(x - 1.1, y - 8.4, z + 5.1, 3.4, 3.1, 3.4), 4.2); d = smin(d, el(x, y - 0.2, z - 0.7, 5.0, 3.6, 4.4), 2.6);
  d = smin(d, el(ax - 3.45, y - 1.95, z - 2.5, 2.75, 2.75, 2.4), 0.8); d = smin(d, el(x, y + 4.1, z + 0.3, 7.7, 1.9, 7.6), 3.2); return smin(d, el(x, y + 1.75, z - 4.1, 1.5, 1.1, 1.0), 0.9);
};
/** Body, web between the arms, lids, siphon. aK = pattern place, along, underside; aStripe. */
function bodyGeometry(rig: Rig) {
  const id = rig.ids, pos: number[] = [], nor: number[] = [], sk: number[] = [], st: number[] = [], aj: number[] = [], idx: number[] = [];
  const add = (g: THREE.BufferGeometry, at: THREE.Vector3, tag: (p: THREE.Vector3, u: number, v: number) => [number, number, number, number, number], bind: (p: THREE.Vector3) => [number, number, number]) => {
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, base = pos.length / 3, p = V(); for (let i = 0; i < P.count; i++) { p.fromBufferAttribute(P, i); const t = tag(p, U.getX(i), U.getY(i)); p.add(at); pos.push(p.x, p.y, p.z); nor.push(N.getX(i), N.getY(i), N.getZ(i)); sk.push(t[0], t[1], t[2], t[3]); st.push(t[4]); aj.push(...bind(p)); } for (let i = 0; i < g.index!.count; i++) idx.push(base + g.index!.getX(i));
  };
  add(soft(bodySdf, 17, 9), O, (p, u, v) => [u, v, clamp01((10 - p.y) / 32), 0, p.y * 1.35 + p.z * 0.35], (p) => [id.body, id.mantle, smooth01((p.y - O.y - 1.8) / 4.5)]);
  add(headShell(skirtEdge, (a, k) => { let r = 9; for (const q of ANGLES) r = Math.min(r, Math.abs(((a - q + Math.PI * 3) % TAU) - Math.PI)); return 0.55 + 1.3 * Math.exp(-((r / 0.17) ** 2)) * (1 - k * 0.6) + 1.9 * smooth01(k * 1.25); }, 88, 12), V(), (p, u, v) => [u * 5, p.y * 0.12, 0.42 + 0.14 * (1 - v), 0, p.y * 1.35], () => [id.body, id.body, 0]);
  for (const [n, s] of SIDES) { const at = V(O.x + s * EYE.x, O.y + EYE.y, O.z + EYE.z); add(lidShape(EYE_SIZE * 1.06, 100, 20, 7), at, (_p, u, v) => [u * 0.5 + 0.2, v * 0.3, 0.2, v > 0.86 ? 0.55 : 0, 0], () => [id['lid' + n], 0, 0]); add(lidShape(EYE_SIZE * 1.045, 56, 20, 6).rotateZ(Math.PI), at, (_p, u, v) => [u * 0.5, v * 0.3, 0.3, v > 0.86 ? 0.6 : 0.1, 0], () => [id['low' + n], 0, 0]); }
  add(lathe([[1.05, -0.9], [0.86, 0.1], [0.80, 0.7], [0.98, 1.15], [0.84, 1.32], [0.6, 1.0], [0.5, 0.2]], 16, 2).rotateX(Math.PI / 2 - 0.12), V(O.x, O.y - 1.7, O.z + 4.6), (_p, u, v) => [u, v * 0.3, 0.3, v > 0.5 ? 0.7 : 0.1, 0], () => [id.siphon, 0, 0]);
  const g = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', pos, 3], ['normal', nor, 3], ['aK', sk, 4], ['aStripe', st, 1], ['aJ', aj, 3]] as const) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); g.setIndex(idx); return g;
}
/** Comb, hand mirror, powder brush, top hat, monocle; each around its own handle at 0,0,0. */
function toolGeometry(rig: Rig) {
  const id = rig.ids, b = new Bag(), shell: Ink = (c, p) => c.copy(C('#8a4a1c')).lerp(C('#f0b45c'), clamp01(0.5 + 0.9 * noise3(p.x * 0.9, p.y * 0.9, p.z * 0.9)));
  // comb: spine along y, teeth to +x
  b.add(soft((x, y, z) => smax(el(x, y, z, 0.62, 5.2, 0.3), Math.abs(y) - 4.5, 0.5), 8).translate(0, 0.4, 0), shell, id.comb, 0.22); for (let i = 0; i < 17; i++) b.add(new THREE.CylinderGeometry(0.03, 0.10, 2.3 - Math.abs(i - 8) * 0.05, 5).rotateZ(-Math.PI / 2).translate(1.5, -3.0 + i * 0.42, 0), shell, id.comb, 0.22);
  // mirror: handle down, glass at 4.6 above, facing +z
  const pearl: Ink = (c, p) => c.copy(C('#ffe3ea')).lerp(C('#c7f0ec'), clamp01(0.5 + 0.8 * noise3(p.x * 0.5, p.y * 0.5, 3))); b.add(taperTube([V(0, -2.6, 0), V(0, -0.6, 0), V(0, 1.9, 0)], (k) => 0.42 - 0.12 * Math.sin(k * 3.1) + (k < 0.12 ? 0.12 : 0), 14, 9), pearl, id.mirror, 0.2);
  b.add(new THREE.TorusGeometry(2.95, 0.42, 9, 36).translate(0, 4.9, 0), pearl, id.mirror, 0.2); b.add(new THREE.CylinderGeometry(3.0, 3.0, 0.3, 32).rotateX(Math.PI / 2).translate(0, 4.9, -0.2), pearl, id.mirror, 0.3); for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU + 0.35; b.add(new THREE.SphereGeometry(0.27, 7, 5).translate(Math.sin(a) * 3.0, 4.9 + Math.cos(a) * 3.0, 0.4), i % 3 ? '#fff6ec' : '#ff7d6a', id.mirror, 0.1); }
  // brush: handle along -z, soft bristles to +z
  b.add(taperTube([V(0, 0, -5.4), V(0, 0, -3.4), V(0, 0, 0.6)], (k) => (k < 0.05 ? 0.22 : 0.36 + 0.10 * Math.sin(k * 5)), 12, 9), '#2b2440', id.brush, 0.18); b.add(lathe([[0.5, 0], [0.62, 0.25], [0.72, 1.0], [0.68, 1.1]], 14, 2).rotateX(Math.PI / 2).translate(0, 0, 0.4), '#f6c453', id.brush, 0.18, 1);
  b.add(soft((x, y, z) => el(x, y, z, 1.45, 1.45, 1.75), 7).translate(0, 0, 2.7), (c, p) => { const a = Math.atan2(p.y, p.x), f = 0.5 + 0.5 * Math.sin(a * 34 + p.z); c.copy(C('#f7d9c4')).lerp(C('#c98d78'), f * 0.35).lerp(C('#ff86a0'), smooth01((p.z - 3.2) / 1.0) * 0.85); }, id.brush, 0.95);
  // top hat, a little dented, with a coral band
  b.add(lathe([[0.001, 3.9], [1.75, 3.9], [1.98, 3.75], [1.82, 2.4], [1.7, 0.8], [1.72, 0.22], [2.2, 0.05], [3.0, 0.22], [3.15, 0.35], [3.0, 0.08], [1.8, -0.08]], 30, 3), (c, p) => { c.copy(C('#251d33')).lerp(C('#5b4b78'), clamp01(p.x * 0.18 + 0.25)); if (p.y > 0.32 && p.y < 1.15 && Math.hypot(p.x, p.z) < 1.95) c.copy(C('#ff6a55')); }, id.hat, 0.42);
  b.add(new THREE.CircleGeometry(0.66, 14).rotateX(-0.12).translate(O.x, O.y - 1.78, O.z + 5.45), '#3a0a1c', id.siphon, 0.6);
  // monocle: the ring round 0,0,0 and a chain that hangs from its side
  b.add(new THREE.TorusGeometry(1.95, 0.16, 8, 36), '#ffd166', id.monocle, 0.2, 1); b.add(new THREE.SphereGeometry(0.2, 7, 5).translate(1.95, -0.55, 0), '#ffd166', id.monocle, 0.2, 1);
  for (let i = 0; i < 22; i++) { const k = i / 21, p = V(2.0 + k * 3.3, -0.7 - Math.sin(k * 2.6) * 5.4 + k * 1.0, -0.2 - k * 3.4); b.add(new THREE.TorusGeometry(0.17, 0.045, 4, 7).rotateY((i % 2) * 1.5).rotateZ(1.2 - k * 2.2).translate(p.x, p.y, p.z), '#ffd166', id.monocle, 0.25, 1); }
  return b.geometry();
}

const def: VibeDef = {
  id: 'octopus',
  colors: ['#ff6a55', '#bff4ea'],
  create({ rnd, detail }) {
    const head = new THREE.Group(), air = new THREE.Group(), rig = skeleton(), shapes = keep('octo', () => ({ body: bodyGeometry(rig), tools: toolGeometry(rig), arms: armGeometry(), cups: cupGeometry() }));
    const data = new Float32Array(NODES * ARMS * 2 * 4), armT = new THREE.DataTexture(data, NODES, ARMS * 2, THREE.RGBAFormat, THREE.FloatType); armT.needsUpdate = true;
    const col = (m: Mood, i: 0 | 1) => C(MOODS[m][i]).clone(), pat = (m: Mood) => new THREE.Vector2(MOODS[m][2], MOODS[m][3]);
    const U = { uSpots: { value: spots() }, uA0: { value: col('coral', 0) }, uB0: { value: col('coral', 1) }, uA1: { value: col('coral', 0) }, uB1: { value: col('coral', 1) }, uP0: { value: pat('coral') }, uP1: { value: pat('coral') }, uWave: { value: 1 }, uPuls: { value: 0 } };
    const wet = () => new THREE.MeshStandardMaterial({ roughness: 0.34, envMapIntensity: 1.05 });
    const bodyM = skin(patch(wet(), 'octobody', (s) => { s.uniforms.uJ = { value: rig.m }; s.vertexShader = SKIN(rig.m.length) + 'attribute vec4 aK; attribute float aStripe; varying vec3 vOP,vON; varying vec4 vSk; varying float vSt;\n' + s.vertexShader.replace('#include <beginnormal_vertex>', BONE + ' vec3 objectNormal=mat3(jm)*normal;').replace('#include <begin_vertex>', 'vec3 transformed=(jm*vec4(position,1.0)).xyz; vSk=aK; vSt=aStripe; vOP=position; vON=normal;'); }), 'b', U, true);
    const armM = skin(patch(wet(), 'octoarm', (s) => { s.uniforms.uArms = { value: armT }; s.vertexShader = ARM_GLSL + 'varying vec4 vSk; varying float vSt;\n' + s.vertexShader
      .replace('#include <beginnormal_vertex>', `vec4 P=node(aN,0.0), W=node(aN,1.0); vec3 T=normalize(node(aN+1.0,0.0).xyz-node(aN-1.0,0.0).xyz), Nn=normalize(W.xyz-T*dot(W.xyz,T)), Bn=cross(T,Nn); float ca=cos(position.x), sa=sin(position.x); vec3 objectNormal=normalize(Nn*ca+Bn*sa+T*0.05);`)
      .replace('#include <begin_vertex>', `float flat1=1.0-0.16*smoothstep(0.3,1.0,ca); vec3 transformed=P.xyz+(Nn*ca*flat1+Bn*sa)*P.w; vSk=vec4(position.x*0.12,W.w*0.10,0.50+0.5*aN/${NODES}.0,smoothstep(0.15,0.75,ca)); vSt=W.w*1.7;`); }), 'a', U);
    const cupM = skin(patch(wet(), 'octocup', (s) => { s.uniforms.uArms = { value: armT }; s.vertexShader = ARM_GLSL + 'attribute float aSide; varying vec4 vSk; varying float vSt;\n' + s.vertexShader
      .replace('#include <beginnormal_vertex>', `float n0=floor(aN), nf=aN-n0; vec4 P=mix(node(n0,0.0),node(n0+1.0,0.0),nf), W=mix(node(n0,1.0),node(n0+1.0,1.0),nf); vec3 T=normalize(node(n0+1.0,0.0).xyz-node(n0,0.0).xyz), Nn=normalize(W.xyz-T*dot(W.xyz,T)), Bn=cross(T,Nn), up=normalize(Nn+Bn*aSide*0.62), si=normalize(cross(up,T)); mat3 K=mat3(si,up,T); vec3 objectNormal=K*normal;`)
      .replace('#include <begin_vertex>', `float cr=P.w*0.50; vec3 transformed=P.xyz+up*P.w*0.90+K*(position*cr); vSk=vec4(0.0,0.0,0.50+0.5*aN/${NODES}.0,1.25-0.95*smoothstep(0.72,0.25,length(position.xz))); vSt=W.w*1.7;`); }), 'c', U);
    const cupsG = new THREE.InstancedBufferGeometry(); { const c = shapes.cups; cupsG.index = new THREE.BufferAttribute(c.index!.array, 1); for (const [k, a] of Object.entries(c.attributes)) cupsG.setAttribute(k, (a as THREE.InstancedBufferAttribute).isInstancedBufferAttribute ? new THREE.InstancedBufferAttribute(a.array as Float32Array, a.itemSize) : new THREE.BufferAttribute(a.array as Float32Array, a.itemSize)); cupsG.instanceCount = c.instanceCount; }
    const body = loose(again(shapes.body), bodyM), arms = loose(again(shapes.arms), armM), cups = loose(cupsG, cupM), tools = loose(again(shapes.tools), bagMaterial(rig, { envMapIntensity: 1.1 })); head.add(body, arms, cups, tools);
    const eyeM = eyeMaterial({ inner: '#ffe06a', outer: '#f59a1e', ring: '#5a1c12', white: '#ffe9d6', iris: 0.86, shape: 'bar', glow: 0.25 }), eyeG = new THREE.SphereGeometry(EYE_SIZE, 26, 18), eyes = SIDES.map(([, s]) => { const m = loose(eyeG, eyeM); m.matrixAutoUpdate = false; m.userData = { s }; head.add(m); return m; });
    // the hand mirror shows the real face, as the camera sees it
    const glassM = patch(new THREE.MeshBasicMaterial({ toneMapped: false }), 'octomirror', (s) => {
      Object.assign(s.uniforms, { uVideo: shared.uVideo, uCrop: shared.uCrop, uFlip: shared.uFlip, uHeadM: { value: headAt }, uAsp: shared.uAspect });
      s.vertexShader = 'uniform vec3 uHeadM; varying vec2 vC; varying vec2 vP; varying float vR;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvec4 hc=projectionMatrix*viewMatrix*vec4(uHeadM,1.0), he=projectionMatrix*(viewMatrix*vec4(uHeadM,1.0)+vec4(0.0,12.5,0.0,0.0)); vC=hc.xy/hc.w*0.5+0.5; vR=(he.y/he.w-hc.y/hc.w)*0.5; vP=uv*2.0-1.0;');
      s.fragmentShader = 'uniform sampler2D uVideo; uniform vec4 uCrop; uniform float uFlip,uAsp; varying vec2 vC; varying vec2 vP; varying float vR;\n' + s.fragmentShader.replace('#include <opaque_fragment>', `vec2 q=vP; float bend=1.0+0.16*dot(q,q); vec2 cv=vC+vec2(-q.x/uAsp,q.y)*vR*bend; vec2 v=uCrop.xy+cv*uCrop.zw; if(uFlip>0.5) v.x=1.0-v.x; vec3 cam=texture2D(uVideo,clamp(v,0.002,0.998)).rgb; float sh=smoothstep(0.06,0.0,abs(q.x+q.y*0.7-0.55))+0.6*smoothstep(0.03,0.0,abs(q.x+q.y*0.7-0.78)); cam=cam*vec3(0.98,1.03,1.03)*1.06+sh*0.24+0.04; cam*=1.0-0.4*smoothstep(0.75,1.0,length(q)); outgoingLight=pow(max(cam,0.0),vec3(2.2)); \n#include <opaque_fragment>`);
    });
    const headAt = new THREE.Vector3(), glass = loose(new THREE.CircleGeometry(2.72, 32), glassM); glass.matrixAutoUpdate = false; head.add(glass);
    const lens = loose(new THREE.SphereGeometry(4.2, 18, 6, 0, TAU, 0, 0.46).rotateX(Math.PI / 2).translate(0, 0, -3.75), mat.glass('#dff6ff', { opacity: 0.10, rim: 0.4 })); lens.matrixAutoUpdate = false; lens.renderOrder = 20; head.add(lens);

    // --- ink: a heart that billows up behind the animal
    const inkU = { uK: { value: 0 }, uFade: { value: 0 }, uT: { value: 0 } }, ink = new THREE.Mesh(new THREE.PlaneGeometry(40, 38), new THREE.ShaderMaterial({ uniforms: inkU, transparent: true, depthWrite: false, toneMapped: false, vertexShader: 'varying vec2 u; void main(){ u=(uv-0.5)*vec2(2.5,2.4); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: `varying vec2 u; uniform float uK,uFade,uT; float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); } float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        void main(){ vec2 q=u; float w1=n(q*3.0+vec2(0.0,-uT*0.7)), w2=n(q*7.0+vec2(4.0,-uT*1.1)+w1*2.0); q+=(vec2(w1,w2)-0.5)*0.16; q/=max(uK,0.02); q.y+=0.08; float x=abs(q.x); float d=q.x*q.x*0.92+pow(q.y-0.62*sqrt(x+0.0005)*(1.0-0.18*x),2.0)-0.60; float body=smoothstep(0.10,-0.10,d); float cl=0.5*w1+0.5*w2; float rim=exp(-pow((d+0.05)/0.10,2.0));
          vec3 c=mix(vec3(0.16,0.07,0.36),vec3(0.48,0.22,0.74),cl)+vec3(0.80,0.50,1.0)*rim*(0.25+0.6*cl); float a=body*(0.80+0.18*cl)*uFade; gl_FragColor=vec4(c,a); }` })); ink.renderOrder = 45; ink.frustumCulled = false; air.add(ink);
    // --- fish that hurry by, bubbles
    const fishU = { value: 0 }, FN = 6, fishG = keep('fish', () => { const b = new Bag(); b.add(soft((x, y, z) => el(x, y, z, 1.5, 0.78, 0.42), 6), (c, p) => { c.copy(C('#ffd23f')).lerp(C('#ff8a2a'), clamp01(p.y * 0.9 + 0.3)); if (Math.abs(p.x - 0.35) < 0.17 || Math.abs(p.x + 0.55) < 0.14) c.copy(C('#fff8ea')); }); const fin = (g: THREE.BufferGeometry, c: string) => b.add(g, c); const tri = (pts: number[][]) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts.flatMap((p) => [p[0], p[1], 0]), 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pts.flatMap(() => [0, 0, 1]), 3)); return g; };
      fin(tri([[-1.2, 0, 0], [-2.4, 0.95, 0], [-2.05, 0, 0], [-1.2, 0, 0], [-2.05, 0, 0], [-2.4, -0.95, 0]]), '#ff6a3c'); fin(tri([[0.6, 0.6, 0], [-0.7, 0.55, 0], [-0.5, 1.25, 0]]), '#ff6a3c'); fin(tri([[0.3, -0.6, 0], [-0.4, -0.55, 0], [-0.5, -1.05, 0]]), '#ff6a3c'); for (const s of [-1, 1]) { b.add(new THREE.SphereGeometry(0.21, 7, 5).translate(0.98, 0.14, s * 0.24), '#ffffff'); b.add(new THREE.SphereGeometry(0.12, 6, 4).translate(1.06, 0.15, s * 0.37), '#15101c'); } const g = b.geometry(); g.deleteAttribute('aJ'); g.deleteAttribute('aRM'); return g; });
    const fish = new THREE.InstancedMesh(again(fishG), patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, side: THREE.DoubleSide }), 'octofish', (s) => { s.uniforms.uFt = fishU; s.vertexShader = 'uniform float uFt;\n' + s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed=position; float bk=smoothstep(0.9,-2.2,position.x); transformed.z+=sin(uFt*22.0+position.x*1.4+float(gl_InstanceID)*2.0)*0.75*bk;'); }), FN); fish.frustumCulled = false; air.add(fish);
    const school = Array.from({ length: FN }, (_, i) => ({ d: i * 2.9 + rnd() * 2, y: (rnd() - 0.5) * 6, z: (rnd() - 0.5) * 5, s: 0.62 + rnd() * 0.35, p: rnd() * 9 }));
    const bubT = keep('octobub', () => canvasTexture(192, 64, (c) => { const g = c.createRadialGradient(32, 32, 14, 32, 32, 30); g.addColorStop(0, 'rgba(190,250,255,0.10)'); g.addColorStop(0.8, 'rgba(200,250,255,0.38)'); g.addColorStop(0.93, 'rgba(255,255,255,0.95)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); c.fillStyle = '#fff'; c.beginPath(); c.ellipse(22, 21, 6, 4, -0.7, 0, TAU); c.fill();
      const p = c.createRadialGradient(96, 32, 0, 96, 32, 30); p.addColorStop(0, 'rgba(255,255,255,0.9)'); p.addColorStop(0.5, 'rgba(255,255,255,0.35)'); p.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = p; c.fillRect(64, 0, 64, 64); c.strokeStyle = '#fff'; c.lineWidth = 6; c.lineCap = 'round'; for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI; c.beginPath(); c.moveTo(160 - Math.cos(a) * 24, 32 - Math.sin(a) * 24); c.lineTo(160 + Math.cos(a) * 24, 32 + Math.sin(a) * 24); c.stroke(); } }));
    const bub = new Particles({ max: Math.round(80 * detail) + 10, map: bubT, cols: 3, rows: 1, fadeIn: 0.08, fadeOut: 0.12 }), puff = new Particles({ max: 50, map: bubT, cols: 3, rows: 1, fadeIn: 0.1, fadeOut: 0.6 }); air.add(bub.mesh); head.add(puff.mesh);

    // --- skin: sucker kisses, sea shimmer on the cheekbones, powder on the side of the brush
    const paint = new FacePaint(`uniform float uGl; vec3 extra(vec3 col, vec3 skin, vec2 uv, vec4 make, vec3 n, float amount){ vec2 q=uv*150.0; vec2 i=floor(q); float r=fract(sin(dot(i,vec2(12.9898,78.233)))*43758.5453); float tw=pow(0.5+0.5*sin(uTime*3.0+r*40.0),6.0); vec2 f=fract(q)-0.5; float zone=exp(-pow((uv.y-0.60)/0.055,2.0))*(smoothstep(0.24,0.12,abs(uv.x-0.23))+smoothstep(0.24,0.12,abs(uv.x-0.77)));
        float cy=0.35+0.65*luma(skin); col+=vec3(0.35,0.95,0.90)*step(0.80,r)*smoothstep(0.42,0.1,length(f))*tw*zone*amount*cy*0.8; float side=smoothstep(0.35,1.0,1.0-abs(n.z)); return col+vec3(0.02,0.22,0.24)*side*amount*cy; }`, { uGl: { value: 0 } }), m = paint.make; paint.shadeTop(0.10, 0.55);
    for (const [i, s] of [[425, 1], [205, -1]] as const) { const [x, y] = paint.at(i), o = new Path2D(); o.ellipse(x + s * 40, y - 62, 74, 46, s * -0.35, 0, TAU); paint.soft(m, o, s < 0 ? 'rgba(255,84,112,0.36)' : 'rgba(255,96,104,0.22)', 26); }
    for (const [e, s] of [[[33, 246, 161, 160, 159, 158, 157, 173], -1], [[263, 466, 388, 387, 386, 385, 384, 398], 1]] as [number[], number][]) paint.soft(m, paint.path(e, { grow: 1.35, dy: -16, dx: s * 6 }), 'rgba(20,168,160,0.42)', 13);
    { const ring = (x: number, y: number, r: number, a = 0.5) => { m.save(); m.filter = 'blur(1.5px)'; m.strokeStyle = `rgba(236,44,84,${a})`; m.lineWidth = r * 0.34; m.beginPath(); m.arc(x, y, r, 0, TAU); m.stroke(); m.fillStyle = `rgba(236,44,84,${a * 0.3})`; m.fill(); m.restore(); }; const [x, y] = paint.at(330); [[60, 62, 15], [92, 44, 13], [120, 20, 11], [140, -8, 9], [150, -36, 7]].forEach(([dx, dy, r]) => ring(x + dx * 0.8 - 30, y + dy + 26, r)); }

    const water = new Overlay(`vec2 q=vec2((uv.x-0.5)*uAspect,uv.y); float far=smoothstep(0.12,0.50,length(p*vec2(1.0,0.82)));
      vec2 c=vec2(q.x*8.0,(1.0-q.y)*10.0)+vec2(uTime*0.10,uTime*0.16), k=c; float w=0.0; for(int i=0;i<3;i++){ float t=uTime*0.6*(1.0-0.30/float(i+1)); k=c+vec2(cos(t-k.x)+sin(t+k.y),sin(t-k.y)+cos(t+k.x)); w+=1.0/length(vec2(c.x/(sin(k.x+t)/0.022),c.y/(cos(k.y+t)/0.022))); } w=pow(clamp(1.17-pow(max(w*0.333,0.001),1.4),0.0,1.4),8.0);
      float rays=0.0; for(int i=0;i<4;i++){ float f=float(i); float x=q.x+0.10*sin(f*2.3)+(f-1.5)*0.17+(1.0-uv.y)*0.16*(f-1.2)*0.5+0.02*sin(uTime*0.4+f); rays+=smoothstep(0.055+0.02*f*0.5,0.0,abs(x))*(0.6+0.4*sin(uTime*0.7+f*1.9)); }
      vec3 light=vec3(0.55,1.0,0.93)*(rays*smoothstep(0.15,1.0,uv.y)*0.20*(0.35+0.65*far)+min(w,1.0)*0.15*(0.4+0.6*far)*smoothstep(-0.2,0.8,uv.y)*(1.0+0.3*uBeat));
      float tintA=0.02+0.36*far*smoothstep(1.1,0.0,uv.y); vec3 deep=mix(vec3(0.01,0.27,0.36),vec3(0.04,0.52,0.56),uv.y);
      // weed in the lower corners
      float weed=0.0; vec3 wc=vec3(0.0); for(int i=0;i<6;i++){ float f=float(i), s=f<3.0?-1.0:1.0, j=mod(f,3.0); float h=0.30-0.06*j+0.03*sin(f*5.0); float y=uv.y/h; if(y<1.0){ float cx=s*(0.5*uAspect-0.025-0.055*j)+(0.028*y*sin(uTime*1.1+y*3.5+f*1.7)+0.012*sin(y*17.0+f)*(1.0-y)); float wd=0.019*(1.0-y*y)*(1.0+0.25*sin(y*26.0+f*2.0)); float a1=smoothstep(wd,wd-0.004,abs(q.x-cx)); vec3 g=mix(vec3(0.03,0.30,0.28),vec3(0.20,0.62,0.42),y)*(0.75+0.5*smoothstep(0.012,0.0,abs(q.x-cx))); wc=mix(wc,g,a1); weed=max(weed,a1); } }
      a=clamp(tintA*(1.0-weed)+weed*0.92,0.0,1.0)*uAmount; col=(mix(deep*tintA,wc,weed)+light*(1.0-weed*0.6))*uAmount/max(a,0.001);`);

    // --- arms: what each one does
    interface Arm { b: THREE.Vector3; d: THREE.Vector3; /** Middle of the curl, axis of the curl, where it starts, turns, radius at its start and end, rise. */ g: THREE.Vector3; h: THREE.Vector3; f0: number; turns: number; r0: number; r1: number; rise: number; l1: number; l2: number; thick: number }
    const mk = (i: number, o: Partial<Arm>): Arm => { const a = ANGLES[i], b = onHead(a, 0.92, 0.5), d = onHead(a, 0.42, 1.5).sub(b).normalize(); return { b, d, g: V(), h: V(0, 0, 1), f0: 0, turns: 1, r0: 1.6, r1: 0.5, rise: 0, l1: 5, l2: 4, thick: 1.8, ...o }; };
    const A = [mk(0, { g: V(-4.4, 8.6, 6.6), h: V(0.25, 0.1, -1), f0: 0.3, turns: 1.35, r0: 1.9, r1: 0.45, l1: 2.4, l2: 1.6, thick: 1.5 }), mk(1, { g: V(4.3, 9.2, 6.5), h: V(0.25, -0.1, 1), f0: 2.6, turns: 1.3, r0: 1.7, r1: 0.4, l1: 2.2, l2: 1.4, thick: 1.45 }), mk(2, { l1: 7, l2: 5, r0: 1.0, r1: 0.62, turns: 1.7, rise: 1.7 }), mk(3, { l1: 6, l2: 5, r0: 1.0, r1: 0.65, turns: 1.6, rise: 1.6 }),
      mk(4, { g: V(9.7, 0.2, -0.6), h: V(-0.35, 0, -1), f0: 2.6, turns: 1.3, r0: 1.7, r1: 0.45, l1: 6, l2: 3, thick: 1.65 }), mk(5, { l1: 8, l2: 6, r0: 0.95, r1: 0.6, turns: 1.6, rise: 1.8 }), mk(6, { l1: 10, l2: 8, r0: 1.3, r1: 0.7, turns: 1.2, rise: 1.0 }), mk(7, { g: V(-10.6, 19.4, -1), h: V(0.1, 0, 1), f0: 3.1, turns: 1.55, r0: 2.4, r1: 0.5, l1: 9, l2: 8 })];
    const e1 = V(), e2 = V(), h = V(), P = V(), Pq = V(), N = V(), T = V(), E0 = V(), Et = V(), c1 = V(), c2 = V(), mid = V(0, 5, -2.5), sh = V(), out = V(), last = V(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), E = new THREE.Euler(), M = new THREE.Matrix4(), M2 = new THREE.Matrix4(), S = V();
    /** Fills one arm's rows. `shock` stretches it out straight, `grow` 0..1 for the reveal. */
    const lay = (i: number, a: Arm, t: number, shock: number, grow: number, lagX: number, lagZ: number, wild: number) => {
      h.copy(a.h).normalize(); e1.set(0, 1, 0).addScaledVector(h, -h.y); if (e1.lengthSq() < 0.05) e1.set(1, 0, 0).addScaledVector(h, -h.x); e1.normalize(); e2.crossVectors(h, e1); const c0 = Math.cos(a.f0), s0 = Math.sin(a.f0);
      E0.copy(a.g).addScaledVector(e1, c0 * a.r0).addScaledVector(e2, s0 * a.r0); Et.copy(e1).multiplyScalar(-s0).addScaledVector(e2, c0);
      c1.copy(a.b).addScaledVector(a.d, a.l1); c2.copy(E0).addScaledVector(Et, -a.l2); out.copy(a.b).sub(mid).setY(0).normalize(); let along = 0;
      for (let n = 0; n < NODES; n++) {
        const k = n / (NODES - 1), g = Math.min(k, 1) * lerp(0.12, 1, grow);
        if (n < BODY) { const s = n / BODY, u = 1 - s; P.copy(a.b).multiplyScalar(u * u * u).addScaledVector(c1, 3 * u * u * s).addScaledVector(c2, 3 * u * s * s).addScaledVector(E0, s * s * s); }
        else { const s = (n - BODY) / (NODES - 1 - BODY), f = a.f0 + a.turns * TAU * s * lerp(1, 0.9, s), r = lerp(a.r0, a.r1, Math.pow(s, 0.8)); P.copy(a.g).addScaledVector(e1, Math.cos(f) * r).addScaledVector(e2, Math.sin(f) * r).addScaledVector(h, a.rise * (s - 0.4)); }
        if (shock > 0.001) { const L = 17.5 * k, w = 1 - Math.exp(-k * 5), up = [8, 10, 2, 5, -9, -8, 13, 15][i]; sh.copy(a.b).addScaledVector(a.d, 3 * w); sh.x += out.x * L * 0.86 + (i < 2 ? (i ? 7 : -7) * k : 0); sh.z += out.z * L * 0.5 + 3 * k; sh.y += up * k * 1.2 - 3 * k * k + 0.5 * Math.sin(t * 34 + n * 0.7 + i) * k; P.lerp(sh, shock); }
        const q = k * k; P.x += (lagZ * 5 + 0.55 * wild * Math.sin(t * 1.7 + i * 1.3 - k * 4)) * q; P.z += lagX * 4 * q; P.y += 0.35 * wild * Math.sin(t * 2.1 + i * 2.1 - k * 4) * q; if (grow < 1) P.lerpVectors(a.b, P, Math.min(1, grow * 1.2 + (1 - k) * 0.2)); void g;
        if (n) { T.copy(P).sub(last); along += T.length(); T.normalize(); } else T.copy(a.d);
        // the suckers look at the head, or into the curl
        if (n < BODY) { Pq.copy(mid).sub(P).normalize(); Pq.z += i > 5 ? 0.9 : 0.35; } else Pq.copy(a.g).sub(P).normalize(); if (shock > 0.5) Pq.set(0, -0.8, 0.6); if (!n) N.copy(Pq); else N.lerp(Pq, 0.3); N.addScaledVector(T, -N.dot(T)).normalize();
        const o = i * 2 * NODES * 4 + n * 4, o2 = o + NODES * 4, rad = lerp(a.thick, 0.2, Math.pow(k, 0.78)) * (n === NODES - 1 ? 0.25 : 1) * Math.min(1, 0.05 + 0.75 * n) * lerp(0.3, 1, Math.min(1, grow * 1.5)) * (1 + 0.10 * Math.exp(-(((k * 6 - ((t * 1.3 + i * 0.37) % 3) * 3) / 0.5) ** 2)));
        data[o] = P.x; data[o + 1] = P.y; data[o + 2] = P.z; data[o + 3] = grow < 0.01 ? 0 : rad; data[o2] = N.x; data[o2 + 1] = N.y; data[o2 + 2] = N.z; data[o2 + 3] = along; last.copy(P);
      }
    };
    /** Where the middle of an arm's curl is now (for what it holds). */
    const hold = (i: number, o: THREE.Vector3) => { o.set(0, 0, 0); const a = i * 2 * NODES * 4; let c = 0; for (let n = BODY + 1; n < NODES - 2; n++) { o.x += data[a + n * 4]; o.y += data[a + n * 4 + 1]; o.z += data[a + n * 4 + 2]; c++; } return o.divideScalar(c); };

    const sway = new Wobble(1.7, 0.22, 1), bounce = new Spring(0, 3, 0.28), shockS = new Spring(0, 4.5, 0.5), wide = new Spring(0, 4, 0.5), eyeS = new Spring(0, 3, 0.6), mono = new Spring(0, 3.2, 0.45), monoY = new Spring(0, 2.6, 0.4), tipHat = new Spring(0, 2.4, 0.4), j = rig.j;
    let now: Mood = 'coral', waveT = 1, blinkAt = 1.8, inkT = 9, monoT = 0, side = 1, wasMono = false, fishT = 3.2, beatN = 0, gx = 0, gy = 0, squint = 0, held = 0;
    const setMood = (m: Mood) => { U.uA0.value.copy(U.uA1.value); U.uB0.value.copy(U.uB1.value); U.uP0.value.copy(U.uP1.value); U.uA1.value.copy(C(MOODS[m][0])); U.uB1.value.copy(C(MOODS[m][1])); U.uP1.value.set(MOODS[m][2], MOODS[m][3]); waveT = 0; now = m; };
    return {
      head, air, paint, overlays: [water],
      grade: { exposure: 1.0, contrast: 1.07, saturation: 1.12, shadows: '#063a4a', highlights: '#fff6e6', toning: 0.16, vignette: 0.40, vignetteColor: '#04303c' },
      update(f, dt, t, reveal, beat) {
        const x = f.expr; if (reveal < 0.03) { inkT = 9; monoT = 0; fishT = 3.2; held = 0; }
        sway.step(f, dt); inkU.uT.value = t; fishU.value = t;
        // shock: arms out, ink
        const open = clamp01(x.mouthOpen * 1.35); if (f.on.mouthOpen && reveal > 0.6) { inkT = 0; bounce.kick(20); for (let i = 0; i < 26 * detail; i++) { const a = rnd() * TAU, v = 14 + rnd() * 26; bub.emit({ x: Math.cos(a) * 6, y: 17 + Math.sin(a) * 6, z: 2 + rnd() * 8, vx: Math.cos(a) * v, vy: Math.sin(a) * v + 6, vz: 4, drag: 2.2, gravity: -9, life: 1.2 + rnd() * 1.2, s0: 0.5 + rnd() * 1.4 }); } }
        const sk = clamp01(shockS.step(open > 0.3 ? open : 0, dt)), w = clamp01(wide.step(clamp01(Math.max(x.eyesWide, x.browUp, open) * 1.2), dt)), frown = clamp01(Math.max(x.browDown, x.frown * 0.7) * 1.2);
        inkT += dt; { const k = clamp01(inkT / 0.55), e = 1 - (1 - k) ** 3, on = inkT < 3.2; ink.visible = on && reveal > 0.05; inkU.uK.value = e * (1 + 0.12 * inkT * 0.4) * 0.98; inkU.uFade.value = (1 - smooth01((inkT - 1.7) / 1.3)) * reveal; S.set(-1, 14.5, 7).applyQuaternion(f.quat); ink.position.set(lerp(S.x, -12.6, e), lerp(S.y, 23.6 + inkT * 0.9, e), lerp(S.z, 2, e)); ink.scale.setScalar(0.52); ink.rotation.z = 0.16 - 0.05 * Math.sin(t * 2); }
        // colour: follows the face, else the music, one change every four bars
        const cycle = (['coral', 'teal', 'violet', 'pink'] as Mood[])[Math.floor(beat.pos / 12) % 4], want: Mood = open > 0.4 ? 'shock' : frown > 0.5 ? 'cross' : x.smile > 0.45 ? 'sunny' : cycle; held = want === now ? 0 : held + dt; if (held > 0.12 && waveT >= 1) { setMood(want); held = 0; }
        waveT = Math.min(1, waveT + dt / 0.65); U.uWave.value = waveT; U.uPuls.value = 0.11 * beat.pulse + 0.05 * Math.sin(t * 1.3);

        // body: breathes, bobs, squashes
        const bo = bounce.step(0, dt), side2 = Math.floor(beat.pos) % 2 ? 1 : -1, pb = pop(reveal, 0.05, 0.45, 1.1), breathe = Math.sin(t * 1.7); body.visible = reveal > 0.05; for (const o of eyes) o.visible = reveal > 0.05; arms.visible = cups.visible = tools.visible = reveal > 0.12;
        const z = Math.max(0.001, pb); rig.root.scale.setScalar(z); rig.root.position.set(0, 12.5 * (1 - z), 0);
        j.body.scale.set(1 - bo * 0.012 + 0.015 * beat.pulse, 1 + bo * 0.02 - 0.035 * beat.pulse, 1 - bo * 0.012 + 0.015 * beat.pulse); j.body.rotation.set(sway.rx * 0.16, -f.yaw * 0.12, sway.rz * 0.2 + side2 * 0.022 * beat.pulse);
        j.mantle.rotation.set(sway.rx * 0.45 - 0.05 * bo * 0.3 + 0.03 * breathe, 0, sway.rz * 0.55 + side2 * 0.06 * Math.sin(beat.phase * Math.PI) + 0.02 * Math.sin(t * 0.8)); j.mantle.scale.set(1 + 0.03 * breathe + bo * 0.01, 1 - 0.025 * breathe - bo * 0.006 + 0.05 * sk, 1 + 0.03 * breathe);
        const pout = clamp01(0.25 + x.kiss * 0.9 + 0.3 * beat.bar); j.siphon.scale.set(0.95 + 0.75 * sk + 0.12 * pout - 0.18 * clamp01(x.smile), 0.95 + 0.95 * sk + 0.12 * pout - 0.25 * clamp01(x.smile), 0.7 + 0.7 * pout + 0.3 * sk);

        // eyes: look where you look
        const l = f.local, look = (i: number, a: number, b: number) => { const mx = (l[a * 3] + l[b * 3]) / 2, hw = Math.abs(l[a * 3] - l[b * 3]) / 2; return Math.max(-1, Math.min(1, ((l[i * 3] - mx) / Math.max(0.5, hw)) * 1.8)); };
        gx = damp(gx, (look(473, 263, 362) + look(468, 33, 133)) / 2 * 0.42 + f.yaw * 0.35, 12, dt); gy = damp(gy, -0.06 + f.pitch * 0.4 - 0.05 * w + (Math.sin(t * 0.7) > 0.86 ? 0.22 : 0), 9, dt);
        blinkAt -= dt; if (blinkAt < -0.17) blinkAt = 1.8 + rnd() * 3; const own = blinkAt < 0 ? Math.sin((-blinkAt / 0.17) * Math.PI) : 0; squint = damp(squint, Math.max(x.smile * 0.8, x.squint * 0.6), 6, dt); const ew = eyeS.step(w, dt); eyeM.u.uPupil.value.set(lerp(0.62, 0.70, ew) - 0.06 * frown, lerp(0.25, 0.50, clamp01(ew)) + 0.02 * beat.pulse);
        let edge = 0; SIDES.forEach(([n, s]) => { const mine = s > 0 ? x.blinkL : x.blinkR, shut = clamp01(Math.max(own, mine * 1.1 - 0.05)); edge = lerp(lerp(30, 62, clamp01(ew)) - 24 * frown, -32, shut); j['lid' + n].rotation.set((-(edge + 10) * Math.PI) / 180, 0, s * (0.10 - 0.42 * frown + 0.16 * w), 'ZXY'); j['low' + n].rotation.set(0.10 - 0.62 * clamp01(squint) - 0.2 * shut + 0.1 * w, 0, s * 0.1, 'ZXY'); }); eyeM.u.uLid.value = Math.sin((edge * Math.PI) / 180);

        // what the arms hold
        const st = (beat.pos % 4) / 4, stroke = st < 0.7 ? smooth01(st / 0.7) : 1 - smooth01((st - 0.7) / 0.3), away = st > 0.7 ? Math.sin(((st - 0.7) / 0.3) * Math.PI) : 0, dab = Math.pow(Math.max(0, Math.sin(beat.pos * Math.PI)), 3), tip = tipHat.step(beat.pos % 8 < 1 || w > 0.6 ? 1 : 0, dt);
        A[3].g.set(-11.4 - 2.4 * away, 9.6 - 7.2 * stroke, 3.2 + 1.2 * away); A[3].h.set(0.1, 1, 0.15); A[3].f0 = 4.2;
        A[2].g.set(13.1, 0.6 + 0.4 * Math.sin(t * 1.1), 6.2); A[2].h.set(0.16 * Math.sin(t * 0.9) - 0.1, 1, 0); A[2].f0 = 1.2;
        const cheek = mark(f, S, 205); cheek.x -= 1.5; T.set(-0.80, -0.34, 0.50).normalize(); P.copy(cheek).addScaledVector(T, 6.2 + 2.6 * (1 - dab)); A[5].g.copy(P); A[5].h.copy(T).negate(); A[5].f0 = 2.4; const brushAt = P.clone(), brushTo = T.clone().negate();
        A[6].g.set(10.8 + 0.5 * Math.sin(t), 18.6 + 1.6 * tip, 0.5); A[6].h.set(0.3 - tip * 0.6, 1, 0.1); A[6].f0 = 4.6; A[7].f0 = 3.1 + 0.4 * Math.sin(beat.pos * Math.PI) * (0.5 + 0.5 * beat.level); A[7].turns = 1.4 + 0.35 * Math.sin(t * 0.9) + 0.2 * beat.pulse; A[7].g.y = 19.4 + 0.8 * Math.sin(beat.pos * Math.PI * 0.5);
        A[0].turns = 1.35 + 0.12 * beat.pulse - 0.5 * w * (1 - sk); A[4].turns = 1.3 + 0.10 * Math.sin(t * 1.4);
        // one brow up: the front arm fetches a monocle
        const skew = x.browSkew > (wasMono ? 0.25 : 0.42); if (skew && !wasMono) { side = l[334 * 3 + 1] - l[386 * 3 + 1] > l[105 * 3 + 1] - l[159 * 3 + 1] ? 1 : -1; } wasMono = skew; if (skew && reveal > 0.8) monoT = 3.2; monoT -= dt; if (open > 0.5 && monoT > 0.1) monoT = 0.1; const mo = clamp01(mono.step(monoT > 0 ? 1 : 0, dt)), my = monoY.step(monoT > 0 ? 1 : 0, dt), F = side > 0 ? 1 : 0, fetch = monoT > 2.2 ? smooth01((3.2 - monoT) / 0.35) * (1 - smooth01((2.75 - monoT) / 0.5)) : 0;
        const eyeAt = mark(f, c2, ...(side > 0 ? [473] : [468])).clone(); A[0].g.set(-4.4, 8.6, 6.6); A[1].g.set(4.3, 9.2, 6.5); if (fetch > 0.01) A[F].g.lerp(P.set(eyeAt.x + side * 2.9, eyeAt.y + 1.4, eyeAt.z + 1.4), fetch);
        for (let i = 0; i < ARMS; i++) lay(i, A[i], t, sk * (i === 4 ? 0.85 : 1), pop(reveal, 0.22 + i * 0.05, 0.42, 0.9), sway.rx, sway.rz, 1 - sk * 0.7); armT.needsUpdate = true;
        // put the things into the hands
        const place = (n: string, p: THREE.Vector3, q: THREE.Quaternion, s: number) => { const o = j[n]; o.position.copy(p); o.quaternion.copy(q); o.scale.setScalar(Math.max(0.0001, s)); }, loosen = sk * Math.sin(t * 21) * 0.12;
        hold(3, P); place('comb', P, Q.setFromEuler(E.set(0.12, 0.25, -0.10 + 0.5 * away + 1.1 * sk + loosen)), pop(reveal, 0.45, 0.35)); hold(2, P); place('mirror', P, Q.setFromEuler(E.set(-0.08, -0.38 - 0.3 * sk, 0.12 + 0.05 * Math.sin(t * 1.3) - 0.9 * sk + loosen)), pop(reveal, 0.5, 0.35));
        hold(5, P); Q.setFromUnitVectors(S.set(0, 0, 1), brushTo); if (sk > 0.01) Q.slerp(Q2.setFromEuler(E.set(-0.6, -1.4, 0)), sk); place('brush', sk > 0.3 ? P : P.lerp(brushAt, 0.6), Q, pop(reveal, 0.55, 0.35)); hold(6, P); P.y += 0.35; place('hat', P, Q.setFromEuler(E.set(0.12, 0.2, -0.22 - 0.35 * tip + 0.3 * sk + loosen)), pop(reveal, 0.6, 0.35) * 0.92);
        P.set(eyeAt.x, eyeAt.y + (1 - my) * 6.5, eyeAt.z + 1.15 + (1 - my) * 2); place('monocle', P, Q.setFromEuler(E.set(-0.05, side * 0.16, side * 0.06)), mo * reveal); j.monocle.scale.x *= side;
        rig.step(); lens.visible = mo > 0.05; lens.matrix.compose(P, Q, S.setScalar(Math.max(0.001, mo * reveal * 0.98))); lens.matrixWorldNeedsUpdate = true; tools.visible = reveal > 0.3;
        glass.matrix.copy(rig.m[rig.ids.mirror]).multiply(M.makeTranslation(0, 4.9, 0.06)); glass.matrixWorldNeedsUpdate = true; glass.visible = tools.visible; headAt.set(0, 0.6, 2).applyMatrix4(f.matrix);
        eyes.forEach((o) => { const s = o.userData.s; M2.makeRotationFromEuler(E.set(gy, gx - s * 0.03, 0, 'YXZ')); E.order = 'XYZ'; M.makeTranslation(O.x + s * EYE.x, O.y + EYE.y, O.z + EYE.z).multiply(M2); o.matrix.multiplyMatrices(rig.m[rig.ids.body], M); o.matrixWorldNeedsUpdate = true; });

        // powder on the beat, a sparkle in the mirror
        if (Math.floor(beat.pos + 0.5) !== beatN) { beatN = Math.floor(beat.pos + 0.5); if (beatN % 2 && reveal > 0.9 && sk < 0.2) { mark(f, P, 205); for (let i = 0; i < 7; i++) puff.emit({ x: P.x - 1.6, y: P.y + 0.3, z: P.z + 1, vx: -3 - rnd() * 7, vy: rnd() * 7 - 1, vz: 2 + rnd() * 3, drag: 2.5, gravity: 1, life: 0.7 + rnd() * 0.6, s0: 0.8, s1: 2.6, frame: 1, r: 1, g: 0.66, b: 0.74, a: 0.4 }); } if (beatN % 4 === 0 && reveal > 0.9) { hold(2, P); puff.emit({ x: P.x + 1.6, y: P.y + 6.6, z: P.z + 0.8, life: 0.45, s0: 2.6, s1: 0.8, frame: 2, vr: 2, a: 0.95 }); } }
        puff.opacity = reveal; puff.update(dt);
        // a school of fish in a hurry
        fishT += dt; const go = fishT % 7.5, dir = Math.floor(fishT / 7.5) % 2 ? 1 : -1; for (let i = 0; i < FN; i++) { const q = school[i], px = dir * (-34 + go * 31 - q.d), wob = Math.sin(t * 3 + q.p); P.set(px, 5 + q.y + (dir > 0 ? 9 : -14) + wob * 0.8 + 3 * Math.sin(px * 0.09), (dir > 0 ? -15 : 9) + q.z); Q.setFromEuler(E.set(0, dir > 0 ? 0.25 : Math.PI - 0.25, 0.16 * Math.cos(t * 3 + q.p))); M.compose(P, Q, S.setScalar(q.s * reveal * (Math.abs(px) < 36 ? 1 : 0.0001) + 0.0001)); fish.setMatrixAt(i, M); } fish.instanceMatrix.needsUpdate = true;
        bub.stream((9 + 14 * beat.bar) * detail, dt, () => { const near = rnd() < 0.22, s = rnd() < 0.5 ? -1 : 1; return { x: near ? s * (12 + rnd() * 5) : (rnd() - 0.5) * 42, y: -24 + rnd() * 10, z: near ? 8 + rnd() * 5 : -8 - rnd() * 12, vy: 9 + rnd() * 9, sway: 3.5, life: 3 + rnd() * 2, s0: 0.4 + rnd() ** 2 * 1.7, s1: 0.7 + rnd() * 1.4 }; });
        if (x.kiss > 0.4 && reveal > 0.8) bub.stream(8 * detail, dt, () => ({ x: O.x + rnd(), y: O.y - 1.7, z: 8, vx: (rnd() - 0.5) * 9, vy: 6, vz: 5, life: 1.8, s0: 0.5, s1: 1.6, gravity: -8, drag: 1 }));
        bub.opacity = reveal; bub.update(dt);
      },
      dispose() { for (const g of [head, air]) g.traverse((o) => { const q = o as THREE.Mesh; q.geometry?.dispose(); (q.material as THREE.Material | undefined)?.dispose(); }); armT.dispose(); fish.dispose(); bub.dispose(); puff.dispose(); paint.dispose(); water.dispose(); },
    };
  },
};
export default def;
