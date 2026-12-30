import { THREE, V, canvasTexture, patch, fuzz, rng, mark, Particles, FacePaint, Overlay, Spring, Wobble, pop, clamp01, damp, lerp, smooth01, noise3, TAU, type VibeDef } from '../kit/index.ts';

/** The Mitten: a lost winter mitten on your head, and the whole forest moves in. One more squeezes in with every surprise; then the bear has to sneeze. */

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
/** Quick tube straight through the given points; r(k) is its radius. */
function wire(pts: THREE.Vector3[], r: (k: number) => number, sides = 5) {
  const n = pts.length - 1, t = V(), a = V(), b = V(), up = V(0.31, 0.2, 0.93);
  return grid(sides, n, (u, v, o) => { const i = Math.round(v * n), w = u * TAU, R = r(v); t.copy(pts[Math.min(n, i + 1)]).sub(pts[Math.max(0, i - 1)]).normalize(); a.crossVectors(t, up).normalize(); b.crossVectors(a, t); o.copy(pts[i]).addScaledVector(a, Math.cos(w) * R).addScaledVector(b, Math.sin(w) * R); }, true);
}
/** Round thing with half-axes. */
const egg = (x: number, y: number, z: number, w = 10, h = 7) => new THREE.SphereGeometry(1, w, h).scale(x, y, z);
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
class Bones {
  readonly root = new THREE.Group(); readonly j: Record<string, THREE.Object3D> = {}; readonly m: THREE.Matrix4[] = []; readonly ids: Record<string, number> = {}; readonly at: Record<string, THREE.Vector3> = {}; private inv: THREE.Matrix4[] = []; private list: THREE.Object3D[] = [];
  add(id: string, x: number, y: number, z: number, parent?: string) {
    const o = new THREE.Object3D(), p = parent ? this.at[parent] : V(); this.at[id] = V(x, y, z); this.ids[id] = this.list.length; this.j[id] = o; o.position.set(x - p.x, y - p.y, z - p.z); o.userData.home = o.position.clone();
    (parent ? this.j[parent] : this.root).add(o); this.list.push(o); this.m.push(new THREE.Matrix4()); this.inv.push(new THREE.Matrix4().makeTranslation(-x, -y, -z)); return this;
  }
  step() { this.root.updateMatrixWorld(true); for (let i = 0; i < this.list.length; i++) this.m[i].multiplyMatrices(this.list[i].matrixWorld, this.inv[i]); }
}
const SKIN = (n: number) => `attribute vec3 aJ; uniform mat4 uJ[${n}];\n`, BONE = 'mat4 jm=uJ[int(aJ.x+0.5)]*(1.0-aJ.z)+uJ[int(aJ.y+0.5)]*aJ.z;';
/** Kinds of surface in a Bag. */
const PLAIN = 0, FELT = 1, WET = 2, ROUND = 3, SLIT = 4, BAR = 5;
/** Many small smooth parts in one draw call; each has its own colour, roughness, kind and bone. Eyes know their own direction. */
class Bag {
  private pos: number[] = []; private nor: number[] = []; private col: number[] = []; private aj: number[] = []; private rm: number[] = []; private eye: number[] = []; private idx: number[] = [];
  add(g: THREE.BufferGeometry, ink: Ink, bind: Bind = 0, rough = 0.6, kind = PLAIN, at?: THREE.Vector3) {
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, base = this.pos.length / 3, p = V(), m = V(), c = new THREE.Color(), fn = typeof ink === 'function' ? ink : null; if (!fn) c.set(ink as THREE.ColorRepresentation);
    for (let i = 0; i < P.count; i++) {
      p.fromBufferAttribute(P, i); m.fromBufferAttribute(N, i); this.eye.push(p.x, p.y, p.z); if (at) p.add(at); fn?.(c, p, m, U ? U.getX(i) : 0, U ? U.getY(i) : 0); this.pos.push(p.x, p.y, p.z); this.nor.push(m.x, m.y, m.z); this.col.push(c.r, c.g, c.b);
      const b = typeof bind === 'number' ? [bind, bind, 0] : bind(p, U ? U.getX(i) : 0, U ? U.getY(i) : 0); this.aj.push(b[0], b[1], b[2]); this.rm.push(rough, kind);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.idx.push(base + g.index.getX(i)); else for (let i = 0; i < P.count; i++) this.idx.push(base + i); return this;
  }
  /** From here on come the parts that nobody sees while the animal sits in the wool. */
  cut = 0; mark() { this.cut = this.idx.length; return this; }
  geometry() { const g = new THREE.BufferGeometry(), f = (k: string, a: number[], n: number) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); f('position', this.pos, 3); f('normal', this.nor, 3); f('color', this.col, 3); f('aJ', this.aj, 3); f('aRM', this.rm, 2); f('aE', this.eye, 3); g.setIndex(this.idx); g.userData.cut = this.cut; return g; }
}
const bagMaterial = (rig: Bones) => patch(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, envMapIntensity: 0.9 }), 'mitbag' + rig.m.length, (s) => {
  s.uniforms.uJ = { value: rig.m };
  s.vertexShader = SKIN(rig.m.length) + 'attribute vec2 aRM; attribute vec3 aE; varying vec2 vRM; varying vec3 vE;\n' + s.vertexShader.replace('#include <beginnormal_vertex>', BONE + ' vec3 objectNormal=mat3(jm)*normal;').replace('#include <begin_vertex>', 'vec3 transformed=(jm*vec4(position,1.0)).xyz; vRM=aRM; vE=aE;');
  s.fragmentShader = 'varying vec2 vRM; varying vec3 vE;\n' + s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor=vRM.x;')
    .replace('#include <color_fragment>', `#include <color_fragment>
      vec3 lit3=vec3(0.0); float isEye=step(2.5,vRM.y);
      if(isEye>0.5){ vec3 e=normalize(vE); vec2 q=e.xy/0.83; float r=length(q)+(e.z<0.0?9.0:0.0), an=atan(q.y,q.x), fw=max(fwidth(q.x)+fwidth(q.y),0.01); vec3 iris=diffuseColor.rgb; float dark=smoothstep(0.20,0.05,dot(iris,vec3(0.4)));
        iris*=(0.72+0.22*sin(an*23.0+sin(an*7.0)*2.0)*smoothstep(0.3,0.7,r))*(1.0+0.9*(1.0-dark)*smoothstep(0.5,-0.9,q.y)); iris=mix(iris,vec3(0.02,0.012,0.012),smoothstep(0.78,0.98,r));
        float pu=vRM.y<3.5?smoothstep(fw,-fw,r-0.60-0.16*dark):vRM.y<4.5?smoothstep(fw,-fw,abs(q.x)-0.40*sqrt(max(0.0,1.0-q.y*q.y/0.60))):smoothstep(fw,-fw,length(max(abs(q)-vec2(0.44,0.10),0.0))-0.14);
        iris=mix(iris,vec3(0.012,0.008,0.012),pu); float in1=smoothstep(1.0+fw,1.0-fw,r); diffuseColor.rgb=mix(vec3(0.94,0.90,0.84)*(1.0-0.4*smoothstep(1.0,1.6,r)),iris,in1); lit3=iris*in1*(1.0-pu)*0.35; }`)
    .replace('#include <opaque_fragment>', `if(isEye>0.5){ vec3 vn=normalize(vNormal); float g1=smoothstep(0.955,0.970,dot(vn,normalize(vec3(-0.34,0.46,0.83)))), g2=smoothstep(0.984,0.991,dot(vn,normalize(vec3(0.36,-0.30,0.88)))); outgoingLight=mix(outgoingLight+lit3,vec3(1.0),clamp(g1*0.97+g2*0.7,0.0,1.0)); }
      else if(vRM.y<1.5&&vRM.y>0.5) outgoingLight+=(diffuseColor.rgb*0.8+0.04)*pow(1.0-abs(dot(normalize(vViewPosition),normal)),2.2)*0.55*(ambientLightColor+vec3(0.35));
      #include <opaque_fragment>`);
});
const loose = (g: THREE.BufferGeometry, m: THREE.Material) => { const x = new THREE.Mesh(g, m); x.frustumCulled = false; return x; };
/** An own geometry object over shared numbers, so that one instance can free it and the others keep theirs. */
const again = (g: THREE.BufferGeometry) => { const out = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(g.attributes)) out.setAttribute(k, new THREE.BufferAttribute(a.array as Float32Array, a.itemSize)); if (g.index) out.setIndex(new THREE.BufferAttribute(g.index.array, 1)); out.userData.cut = g.userData.cut; return out; };

// ---------------------------------------------------------------- fur: the body drawn many times, each time a little further out; only the hairs that reach that far are left
const LIGHTS = `struct DirL{ vec3 direction; vec3 color; }; uniform DirL directionalLights[NUM_DIR_LIGHTS]; struct HemiL{ vec3 direction; vec3 skyColor; vec3 groundColor; }; uniform HemiL hemisphereLights[NUM_HEMI_LIGHTS];
  vec3 lit(vec3 n,float w){ vec3 l=vec3(0.0); for(int i=0;i<NUM_DIR_LIGHTS;i++) l+=directionalLights[i].color*max(0.0,(dot(n,directionalLights[i].direction)+w)/(1.0+w)); for(int i=0;i<NUM_HEMI_LIGHTS;i++) l+=mix(hemisphereLights[i].groundColor,hemisphereLights[i].skyColor*1.25,0.5+0.5*dot(n,hemisphereLights[i].direction)); return l*0.36; }`;
const tex4 = (S: number, d: Uint8Array) => { const t = new THREE.DataTexture(d, S, S, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; };
const wave = (x: number, y: number, a: number) => 0.5 + 0.17 * (Math.sin((x * 3 + y) * TAU + a) + Math.sin((y * 4 - x * 2) * TAU + a * 2.3) + Math.sin((x * 5 + y * 5) * TAU + a * 3.1));
/** Heights of single hairs (red), their own tone (green), and slow clouds that part the coat into locks (blue, alpha). With `curl` the hairs are little rolled locks of a lamb. */
const hairs = (curl: boolean) => keep('hairs' + curl, () => {
  const S = 256, d = new Uint8Array(S * S * 4), H = new Float32Array(S * S), T = new Float32Array(S * S), r = rng(curl ? 41 : 77), G = curl ? 15 : 42, c = S / G;
  for (let i = 0; i < G * G; i++) {
    const cx = ((i % G) + 0.12 + r() * 0.76) * c, cy = (Math.floor(i / G) + 0.12 + r() * 0.76) * c, h = curl ? 0.68 + 0.32 * r() : 0.42 + 0.58 * r(), t = r(), R = c * (curl ? 0.92 : 0.62 + 0.3 * r()), n = Math.ceil(R), ph = r() * TAU, dir = r() < 0.5 ? 1 : -1;
    for (let y = -n; y <= n; y++) for (let x = -n; x <= n; x++) { const e = Math.hypot(x, y) / R, q = 1 - e; if (q <= 0) continue; const k = ((Math.floor(cy) + y + S) % S) * S + ((Math.floor(cx) + x + S) % S), v = curl ? h * Math.sqrt(1 - e * e) * (0.80 + 0.20 * Math.cos(e * 13 - dir * Math.atan2(y, x) + ph)) : h * Math.min(1, q * 1.5); if (v > H[k]) { H[k] = v; T[k] = curl ? 0.5 + 0.5 * Math.cos(e * 13 - dir * Math.atan2(y, x) + ph) : t; } }
  }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const k = y * S + x; d.set([H[k] * 255, T[k] * 255, wave(x / S, y / S, 1) * 255, wave(x / S, y / S, 4) * 255], k * 4); }
  return tex4(S, d);
});
interface Coat { /** Place on the painted sheet. */ paint: (p: THREE.Vector3, n: THREE.Vector3) => [number, number]; bind?: Bind; hair: (p: THREE.Vector3, n: THREE.Vector3, u: number, v: number) => number; comb?: (p: THREE.Vector3, n: THREE.Vector3, o: THREE.Vector3) => void }
class Pelt {
  private a: Record<string, number[]> = { position: [], normal: [], uv: [], aPaint: [], aJ: [], aHair: [], aComb: [] }; private idx: number[] = [];
  add(g: THREE.BufferGeometry, o: Coat, uvs = 1) {
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, A = this.a, base = A.position.length / 3, p = V(), n = V(), k = V();
    for (let i = 0; i < P.count; i++) {
      p.fromBufferAttribute(P, i); n.fromBufferAttribute(N, i); const u = U.getX(i), v = U.getY(i), h = o.hair(p, n, u, v), t = o.paint(p, n); k.set(0, -0.3, 0); o.comb?.(p, n, k);
      const b = typeof o.bind === 'function' ? o.bind(p, u, v) : [o.bind ?? 0, o.bind ?? 0, 0]; A.position.push(p.x, p.y, p.z); A.normal.push(n.x, n.y, n.z); A.uv.push(u * uvs, v * uvs); A.aPaint.push(t[0], t[1]); A.aJ.push(b[0], b[1], b[2]); A.aHair.push(h); A.aComb.push(k.x, k.y, k.z);
    }
    for (let i = 0; i < g.index!.count; i++) this.idx.push(base + g.index!.getX(i)); return this;
  }
  cut = 0; mark() { this.cut = this.idx.length; return this; }
  geometry() { const g = new THREE.BufferGeometry(); g.userData.cut = this.cut; for (const k in this.a) g.setAttribute(k, new THREE.Float32BufferAttribute(this.a[k], k === 'uv' || k === 'aPaint' ? 2 : k === 'aHair' ? 1 : 3)); g.setIndex(this.idx); return g; }
}
/** `layers` = how often it is drawn. The outermost goes first, so that what it hides costs little. */
function fur(shape: THREE.BufferGeometry, rig: Bones, layers: number, o: { map: THREE.Texture; curl?: boolean; sway?: { value: THREE.Vector3 }; root?: number; tip?: number }) {
  const src = again(shape), g = new THREE.InstancedBufferGeometry(); g.index = src.index; for (const k in src.attributes) g.setAttribute(k, src.attributes[k]); g.setAttribute('aS', new THREE.InstancedBufferAttribute(Float32Array.from({ length: layers }, (_, i) => 1 - i / (layers - 1)), 1)); g.instanceCount = layers; g.userData.cut = src.userData.cut;
  const m = new THREE.ShaderMaterial({ lights: true, alphaToCoverage: true, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.lights, { uHair: { value: null }, uMap: { value: null }, uTip: { value: new THREE.Vector3(o.root ?? 0.42, o.tip ?? 1.12, o.curl ? 1 : 0) }, uSway: { value: V() }, uFew: { value: 0 }, uJ: { value: [] } }]),
    vertexShader: `${SKIN(rig.m.length)} attribute vec2 aPaint; attribute vec3 aComb; attribute float aS,aHair; uniform vec3 uSway; uniform float uFew; varying vec2 vUv,vPt; varying vec3 vL; varying float vS,vH; ${LIGHTS}
      void main(){ float lay=uFew>0.5?1.0-0.5*float(gl_InstanceID):aS; ${BONE} mat3 r=mat3(jm); float size=length(r[1]); vec3 n=normalize(r*normal), lean=r*aComb/max(size,1e-4)+uSway; vec3 dir=normalize(n+lean*lay); vec3 p=(jm*vec4(position,1.0)).xyz+dir*aHair*lay*size; vec4 mv=modelViewMatrix*vec4(p,1.0);
        vec3 N=normalize(normalMatrix*normalize(n+lean*0.35*lay*min(1.0,aHair*1.2))); float rim=pow(1.0-abs(dot(N,normalize(-mv.xyz))),3.0); vL=lit(N,0.35)*(1.0+rim*0.6*lay); vUv=uv; vPt=aPaint; vH=aHair; vS=lay; gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `uniform sampler2D uHair,uMap; uniform vec3 uTip; varying vec2 vUv,vPt; varying vec3 vL; varying float vS,vH;
      void main(){ vec4 slow=texture2D(uHair,vUv*0.31); vec2 q=vUv+(slow.ba-0.5)*0.05*vS*min(1.5,vH)*(1.0-uTip.z); vec4 h=texture2D(uHair,q,-0.7); float s=vS, on=1.0; if(vH>0.03&&s>0.0){ float w=max(fwidth(h.r),0.02); on=clamp((h.r*1.08-s*(0.93+0.25*(slow.b-0.5)*(1.0-uTip.z)))/w+0.5,0.0,1.0); if(on<0.06) discard; }
        vec3 c=texture2D(uMap,vPt).rgb; float deep=smoothstep(0.05,0.75,vH); c*=mix(mix(0.95,uTip.x,deep),mix(1.03,uTip.y,deep),pow(s,0.8))*(1.0+(h.g-0.5)*0.34*(0.3+0.7*deep)); c=mix(c,c*c*1.3,(1.0-s)*0.35*deep); gl_FragColor=vec4(c*vL,on);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` });
  m.uniforms.uHair.value = hairs(!!o.curl); m.uniforms.uMap.value = o.map; m.uniforms.uJ.value = rig.m; if (o.sway) m.uniforms.uSway = o.sway; return loose(g, m);
}
/** Lid: part of a ball that turns about its own x axis; its edge lies `deg` below the top. */
const lidShape = (r: number, deg: number, nu = 9, nv = 3) => grid(nu, nv, (u, v, o) => { const a = u * Math.PI, b = v * deg * (Math.PI / 180), q = r; o.set(Math.cos(a) * q, Math.sin(a) * Math.cos(b) * q, Math.sin(a) * Math.sin(b) * q); });

// ---------------------------------------------------------------- the seven, in the order of the tale. Each lives in its own space: middle of the head at 0, nose towards +z, cm.
const ORDER = ['mouse', 'frog', 'hare', 'fox', 'wolf', 'boar', 'bear'] as const; type Who = (typeof ORDER)[number];
/** Half the width of the painted square, and the height of its middle. */
const CELL: Record<Who, [number, number]> = { mouse: [3.7, 0.6], frog: [3.5, 0.2], hare: [5.2, 2.7], fox: [4.4, 1.1], wolf: [4.8, 1.1], boar: [4.9, 0.9], bear: [6.8, 1.0] };
const spot = (who: Who, x: number, y: number): [number, number] => { const i = ORDER.indexOf(who), [W, cy] = CELL[who], q = (k: number) => Math.max(-0.97, Math.min(0.97, k)) * 0.5 + 0.5; return [((i % 4) + q(x / W)) / 4, 1 - (Math.floor(i / 4) + 1 - q((y - cy) / W) * 0.94 - 0.06) / 2]; };
/** Back (0) to belly (1): a small ramp under each picture. */
const ramp2 = (who: Who, k: number): [number, number] => { const i = ORDER.indexOf(who); return [((i % 4) + 0.04 + 0.92 * clamp01(k)) / 4, 1 - (Math.floor(i / 4) + 0.98) / 2]; };
/** Their colours, painted from the front: one sheet for all. The eighth square is lambskin. */
const coats = () => keep('mitcoats', () => canvasTexture(1024, 512, (c) => {
  const r = rng(19), S = 256;
  const cell = (who: Who, base: string, belly: string, draw: (blob: (x: number, y: number, rx: number, ry: number, col: string, soft?: number, a?: number, rot?: number) => void, hair: (n: number, x: number, y: number, w: number, h: number, col: string, a: number, len?: number) => void) => void) => {
    const i = ORDER.indexOf(who), [W, cy] = CELL[who], ox = (i % 4) * S, oy = Math.floor(i / 4) * S; c.save(); c.beginPath(); c.rect(ox, oy, S, S); c.clip(); c.fillStyle = base; c.fillRect(ox, oy, S, S);
    c.save(); c.translate(ox + S / 2, oy + S * 0.47); c.scale(S / (2 * W), (-S * 0.94) / (2 * W)); c.translate(0, -cy);
    const blob = (x: number, y: number, rx: number, ry: number, col: string, soft = 0.5, a = 1, rot = 0) => { c.save(); c.translate(x, y); c.rotate(rot); c.scale(rx, ry); const g = c.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, col); g.addColorStop(Math.min(0.98, 1 - soft), col); g.addColorStop(1, col + '00'); c.globalAlpha = a; c.fillStyle = g; c.fillRect(-1, -1, 2, 2); c.restore(); };
    const hair = (n: number, x: number, y: number, w: number, h: number, col: string, a: number, len = 0.5) => { c.strokeStyle = col; c.globalAlpha = a; for (let k = 0; k < n; k++) { const px = x + (r() - 0.5) * 2 * w, py = y + (r() - 0.5) * 2 * h, l = len * (0.5 + r()); c.lineWidth = 0.05 + 0.07 * r(); c.beginPath(); c.moveTo(px, py); c.lineTo(px + px * 0.12 * l, py + l); c.stroke(); } c.globalAlpha = 1; };
    draw(blob, hair); c.restore(); const g = c.createLinearGradient(ox, 0, ox + S, 0); g.addColorStop(0.1, base); g.addColorStop(0.9, belly); c.fillStyle = g; c.fillRect(ox, oy + S * 0.95, S, S * 0.05); c.restore();
  };
  const both = (f: (s: number) => void) => { f(1); f(-1); };
  cell('mouse', '#a08a7c', '#efe2d4', (b, h) => { b(0, 2, 2.4, 1.6, '#836d61', 0.8); h(200, 0, 0.5, 2, 2, '#c4b0a2', 0.35); both((s) => { b(s * 1.9, 1.75, 1.75, 1.75, '#8b7064', 0.15); b(s * 1.95, 1.7, 1.28, 1.3, '#f0a6a4', 0.45); b(s * 1.9, 1.35, 0.7, 0.75, '#d97a80', 0.8); b(s * 0.85, 0.3, 0.75, 0.75, '#efe0d0', 0.5, 0.8); b(s * 1.25, -0.6, 0.8, 0.5, '#f29a92', 0.9, 0.55); }); b(0, -0.85, 1.35, 0.95, '#f3e8dc', 0.5); });
  cell('frog', '#6dbb35', '#f3f0b6', (b) => { b(0, 1.2, 3.4, 1.7, '#4c9a2c', 0.8); for (let i = 0; i < 26; i++) { const x = (r() - 0.5) * 5.6, y = -0.1 + r() * 2.2, q = 0.12 + r() * 0.26; b(x, y, q * 1.2, q, '#2f7626', 0.35, 0.75); b(x - 0.04, y + 0.05, q * 0.6, q * 0.5, '#5aa630', 0.5, 0.8); } both((s) => { b(s * 1.75, -0.25, 0.8, 0.5, '#f4a45a', 0.9, 0.5); b(s * 1.3, 1.75, 1.05, 0.6, '#8ad04a', 0.7); }); b(0, -1.6, 3.6, 1.15, '#eef0a8', 0.25); });
  cell('hare', '#cfc6ba', '#fbf7ef', (b, h) => { b(0, 1.7, 2.0, 1.9, '#a89a8b', 0.7); h(260, 0, 1.2, 2.2, 1.6, '#8b7d70', 0.30); h(160, 0, 1.0, 2.2, 1.8, '#f6efe4', 0.35); both((s) => { b(s * 1.25, 5.0, 1.25, 3.9, '#b7a99a', 0.2, 1, s * -0.08); b(s * 1.25, 4.9, 0.68, 2.9, '#f2b4ae', 0.5, 1, s * -0.08); b(s * 1.55, 7.6, 1.2, 1.0, '#2e2624', 0.35); b(s * 1.35, 0.4, 0.95, 0.95, '#fffaf2', 0.45, 0.95); b(s * 1.0, -0.95, 1.15, 0.85, '#fffdf8', 0.4); b(s * 1.6, -0.45, 0.7, 0.45, '#f5a59c', 0.9, 0.5); }); b(0, -1.7, 1.6, 1.0, '#fffdf8', 0.5); });
  cell('fox', '#ea7420', '#fff3e2', (b, h) => { b(0, 1.6, 2.2, 1.3, '#c9530f', 0.8); h(260, 0, 1.0, 2.6, 1.8, '#ffae55', 0.40); h(120, 0, 1.4, 2.4, 1.4, '#a53c08', 0.35); both((s) => { b(s * 1.95, 3.1, 1.6, 2.1, '#6d2c10', 0.2, 1, s * -0.18); b(s * 1.9, 2.75, 0.95, 1.6, '#fbe3c6', 0.4, 1, s * -0.18); b(s * 1.95, -1.0, 1.5, 1.15, '#fff6ea', 0.22, 1, s * 0.5); b(s * 0.62, 1.05, 0.42, 0.34, '#ffd9a4', 0.6); }); b(0, -1.25, 1.7, 0.95, '#fff6ea', 0.3); b(0, 0.35, 0.5, 1.2, '#d9621a', 0.8); });
  cell('wolf', '#8b919d', '#e8e8e6', (b, h) => { b(0, 1.9, 1.9, 2.1, '#4c525f', 0.7); b(0, 0.55, 0.62, 1.4, '#4c525f', 0.7); h(320, 0, 0.8, 3.0, 2.6, '#c5cad3', 0.38, 0.7); h(200, 0, 1.2, 3.0, 2.2, '#3d434f', 0.38, 0.7); both((s) => { b(s * 2.0, 3.35, 1.35, 1.9, '#3f4450', 0.2, 1, s * -0.12); b(s * 1.95, 2.95, 0.72, 1.35, '#cbb6aa', 0.45, 1, s * -0.12); b(s * 2.3, -0.8, 1.55, 1.35, '#eceae6', 0.35, 1, s * 0.4); b(s * 0.92, 1.45, 0.55, 0.42, '#f0eee9', 0.45); }); b(0, -1.25, 1.75, 1.05, '#f3f1ec', 0.35); b(0, -0.2, 0.7, 0.7, '#6b717d', 0.7); });
  cell('boar', '#6d4a36', '#b58a6c', (b, h) => { b(0, 2.2, 1.6, 1.9, '#33211a', 0.6); h(420, 0, 0.8, 3.2, 2.6, '#a57a58', 0.42, 0.8); h(300, 0, 1.4, 2.6, 2.4, '#241612', 0.45, 0.9); both((s) => { b(s * 3.1, 1.9, 1.7, 1.4, '#4a2f24', 0.2, 1, s * 0.5); b(s * 3.1, 1.75, 1.05, 0.85, '#c98b78', 0.5, 1, s * 0.5); b(s * 2.0, -0.7, 1.1, 0.8, '#c39a78', 0.7, 0.8); b(s * 1.4, 1.3, 0.6, 0.3, '#2a1813', 0.6); }); b(0, -0.8, 1.7, 1.2, '#93654c', 0.5); });
  cell('bear', '#83502c', '#b98350', (b, h) => { b(0, 3.2, 3.4, 2.0, '#6a3c1f', 0.8); h(420, 0, 1.6, 4.4, 3.2, '#b67c48', 0.42, 0.8); h(260, 0, 1.6, 4.4, 3.2, '#4d2a14', 0.40, 0.8); both((s) => { b(s * 3.6, 3.75, 1.95, 1.95, '#6b3f22', 0.15); b(s * 3.6, 3.6, 1.15, 1.15, '#c08a5a', 0.45); b(s * 1.7, 1.2, 1.1, 1.0, '#6a3c1f', 0.8, 0.7); }); b(0, -1.15, 2.75, 2.1, '#ddb27c', 0.28); b(0, -0.2, 1.1, 1.5, '#c79560', 0.8); });
  const w = c.createLinearGradient(768, 256, 768, 512); w.addColorStop(0, '#fffdf6'); w.addColorStop(1, '#efe2ca'); c.fillStyle = w; c.fillRect(768, 256, 256, 256); for (let i = 0; i < 60; i++) { c.globalAlpha = 0.25; c.fillStyle = i % 2 ? '#fff' : '#d9c6a4'; c.beginPath(); c.ellipse(768 + r() * 256, 256 + r() * 256, 10 + r() * 22, 8 + r() * 12, r() * 3, 0, TAU); c.fill(); } c.globalAlpha = 1;
}));
interface Beast { who: Who; rig: Bones; pelt: THREE.BufferGeometry | null; bits: THREE.BufferGeometry; }
interface Spec {
  R: [number, number, number]; sdf: Sdf; n: number; tile?: number; hair: (p: THREE.Vector3, n: THREE.Vector3) => number; comb?: (p: THREE.Vector3, n: THREE.Vector3, o: THREE.Vector3) => void;
  eye: { x: number; y: number; r: number; iris: string; kind?: number; lid: string; slant?: number; out?: number };
  ear?: { x: number; y: number; z: number; rot: [number, number, number]; shape: (u: number, v: number, o: THREE.Vector3) => void; hair: number; nu?: number; nv?: number };
  nose: { y: number; size: [number, number, number]; ink: string }; mouth: { y: number; w: number; h: number; smile: number }; jaw: [number, number, number]; paw: { r: number; ink: string; claw?: string }; body: [number, number, number]; more?: (b: Bag, id: Record<string, number>, on: (x: number, y: number) => number) => void;
}
/** Leaf-shaped ear: L tall, w half as wide, pointed by `p` (9 = round), hollow in front. */
const leaf = (L: number, w: number, p: number, cup = 0.35, bow = 0) => (u: number, v: number, o: THREE.Vector3) => { const a = u * TAU, q = p > 5 ? w * Math.sqrt(Math.max(0, 1 - ((v = 0.10 + 0.90 * Math.sin(v * Math.PI * 0.5)) * 2 - 1) ** 2)) : w * Math.pow(Math.sin(Math.PI * Math.min(1, 0.16 + 0.84 * Math.pow(v, p))), 0.85), f = Math.cos(a) > 0 ? 1 : 0; o.set(Math.sin(a) * q, v * L, Math.cos(a) * 0.24 * Math.min(1, q * 1.4) - f * cup * q * (1 - Math.sin(a) ** 2) + bow * v * v); };
const TOOTH = '#fff4dc', MAW = '#4c0d1c';
const EL = (cx: number, cy: number, cz: number, a: number, b: number, c: number) => (x: number, y: number, z: number) => el(x - cx, y - cy, z - cz, a, b, c);
/** Several round masses melted together, mirrored left and right. */
const melt = (k: number, ...parts: Sdf[]): Sdf => (x, y, z) => { const ax = Math.abs(x); let d = parts[0](ax, y, z); for (let i = 1; i < parts.length; i++) d = smin(d, parts[i](ax, y, z), k); return d; };
const whiskers = (b: Bag, head: number, on: (x: number, y: number) => number, x: number, y: number, L: number, ink: string, r = 0.035) => { for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const z = on(x, y - i * 0.18), d = V(s * 1, 0.22 - i * 0.24, 0.25); b.add(wire([V(s * x, y - i * 0.18, z), V(s * x, y - i * 0.18, z).addScaledVector(d, L * 0.5), V(s * x, y - i * 0.18 - L * 0.08, z).addScaledVector(d, L)], (k) => r * (1.2 - k), 3), ink, head, 0.5); } };
const SPECS: Record<Exclude<Who, 'frog'>, Spec> = {
  mouse: {
    R: [2.0, 1.85, 1.8], n: 5, tile: 7, sdf: melt(0.9, EL(0, 0, 0, 2.0, 1.85, 1.75), EL(0, -0.5, 1.4, 1.0, 0.8, 1.25)), hair: (p) => (p.z > 1.6 ? 0.12 : 0.34), comb: (p, _n, o) => o.set(p.x * 0.15, 0.1, -0.6),
    eye: { x: 0.88, y: 0.3, r: 0.56, iris: '#2a140c', lid: '#a08b7d' }, ear: { x: 1.45, y: 1.15, z: -0.2, rot: [-0.05, -0.25, -0.62], shape: leaf(3.1, 1.6, 9, 0.35), hair: 0.10, nv: 7 },
    nose: { y: -0.28, size: [0.34, 0.27, 0.26], ink: '#f07a86' }, mouth: { y: -1.05, w: 0.62, h: 0.74, smile: 0.16 }, jaw: [0.62, 0.34, 0.7], paw: { r: 0.42, ink: '#f3b3a6' }, body: [1.7, 1.9, 1.5],
    more: (b, id, on) => { whiskers(b, id.head, on, 0.6, -0.42, 2.1, '#fff8ee'); for (const s of [-1, 1]) b.add(egg(0.15, 0.24, 0.08, 6, 5), TOOTH, id.head, 0.25, WET, V(s * 0.15, -0.98, on(0.1, -0.85) + 0.02)); },
  },
  hare: {
    R: [2.35, 2.35, 2.1], n: 6, sdf: melt(1.0, EL(0, 0.2, 0, 2.2, 2.3, 2.05), EL(0.85, -0.9, 0.95, 1.25, 1.0, 1.25), EL(0, -0.35, 1.5, 0.8, 0.7, 0.9)), hair: (p) => (p.z > 1.9 ? 0.2 : 0.52), comb: (p, _n, o) => o.set(p.x * 0.12, 0.15, -0.7),
    eye: { x: 1.22, y: 0.45, r: 0.76, iris: '#a8642a', lid: '#cbbcab' }, ear: { x: 0.95, y: 1.9, z: -0.35, rot: [0, 0, -0.10], shape: leaf(6.0, 1.05, 0.95, 0.5), hair: 0.16, nv: 10 },
    nose: { y: -0.28, size: [0.36, 0.25, 0.2], ink: '#ee8a90' }, mouth: { y: -1.35, w: 0.72, h: 0.96, smile: 0.12 }, jaw: [0.8, 0.42, 0.9], paw: { r: 0.62, ink: '#e6ded2' }, body: [2.2, 2.4, 1.9],
    more: (b, id, on) => { whiskers(b, id.head, on, 0.9, -0.55, 2.2, '#ffffff'); for (const s of [-1, 1]) b.add(egg(0.25, 0.46, 0.10, 8, 6), TOOTH, id.head, 0.2, WET, V(s * 0.25, -1.42, on(0.2, -0.95) + 0.02)); b.add(wire([V(0, -0.45, on(0, -0.45) + 0.02), V(0, -0.75, on(0, -0.75) + 0.02), V(0, -1.05, on(0, -1.05) + 0.03)], () => 0.05, 4), '#8a5a50', id.head); },
  },
  fox: {
    R: [2.6, 2.25, 2.1], n: 6, sdf: melt(1.0, EL(0, 0, 0, 2.55, 2.2, 2.05), EL(1.7, -0.75, 0.25, 1.45, 1.1, 1.2), EL(0, -0.62, 2.1, 0.92, 0.74, 1.75)), hair: (p) => (p.z > 2.4 ? 0.12 : Math.abs(p.x) > 1.9 && p.y < 0.4 ? 0.95 : 0.45), comb: (p, _n, o) => o.set(p.x * 0.38, -0.12, -0.55),
    eye: { x: 1.18, y: 0.42, r: 0.68, iris: '#f0a021', kind: SLIT, lid: '#c4560f', slant: 0.32 }, ear: { x: 1.35, y: 1.35, z: -0.35, rot: [0.02, -0.18, -0.20], shape: leaf(3.4, 1.35, 0.62, 0.55), hair: 0.22, nv: 6 },
    nose: { y: -0.22, size: [0.46, 0.36, 0.34], ink: '#1d1216' }, mouth: { y: -1.05, w: 0.78, h: 0.86, smile: 0.32 }, jaw: [0.68, 0.36, 1.25], paw: { r: 0.62, ink: '#3a1c12' }, body: [2.2, 2.5, 1.9],
    more: (b, id, on) => { whiskers(b, id.head, on, 0.55, -0.6, 1.7, '#3a1c12', 0.03); for (const s of [-1, 1]) b.add(wire([V(s * 0.75, 1.22, on(0.75, 1.22) + 0.35), V(s * 1.25, 1.52, on(1.25, 1.52) + 0.35), V(s * 1.8, 1.32, on(1.8, 1.32) + 0.35)], (k) => 0.12 * Math.sin((0.15 + 0.8 * k) * Math.PI), 4), '#4a1c0a', id['b' + (s > 0 ? 'L' : 'R')], 0.8, FELT); },
  },
  wolf: {
    R: [2.95, 2.6, 2.4], n: 6, sdf: melt(1.1, EL(0, 0.1, 0, 2.8, 2.5, 2.3), EL(1.95, -0.9, 0, 1.6, 1.45, 1.3), EL(0, -0.75, 2.2, 1.18, 0.92, 1.9)), hair: (p) => (p.z > 2.6 ? 0.16 : Math.abs(p.x) > 1.8 && p.y < 0.6 ? 1.35 : p.y > 1.6 ? 0.85 : 0.6), comb: (p, _n, o) => o.set(p.x * 0.42, -0.25, -0.35),
    eye: { x: 1.22, y: 0.52, r: 0.66, iris: '#f7cf3a', lid: '#5b616d', slant: 0.22 }, ear: { x: 1.55, y: 1.75, z: -0.3, rot: [0.02, -0.12, -0.14], shape: leaf(3.1, 1.05, 0.66, 0.5), hair: 0.32, nv: 6 },
    nose: { y: -0.3, size: [0.62, 0.46, 0.4], ink: '#17131a' }, mouth: { y: -1.35, w: 1.0, h: 1.02, smile: 0.10 }, jaw: [0.9, 0.42, 1.4], paw: { r: 0.8, ink: '#7d838f' }, body: [2.6, 2.8, 2.2],
    more: (b, id, on) => { for (const s of [-1, 1]) { b.add(new THREE.ConeGeometry(0.17, 0.62, 6).rotateX(Math.PI), TOOTH, id.head, 0.2, WET, V(s * 0.62, -1.42, on(0.62, -1.05) + 0.04)); b.add(wire([V(s * 0.55, 1.18, on(0.55, 1.18) + 0.55), V(s * 1.15, 1.52, on(1.15, 1.52) + 0.55), V(s * 1.95, 1.42, on(1.95, 1.42) + 0.5)], (k) => 0.19 * Math.sin((0.12 + 0.82 * k) * Math.PI), 4), '#343945', id['b' + (s > 0 ? 'L' : 'R')], 0.8, FELT); } },
  },
  boar: {
    R: [2.95, 2.75, 2.5], n: 6, sdf: melt(1.0, EL(0, 0.1, 0, 2.95, 2.7, 2.45), EL(1.6, -0.9, 0.7, 1.45, 1.2, 1.3), EL(0, -0.7, 2.1, 1.32, 1.12, 1.95)), hair: (p, n) => (p.z > 2.7 ? 0.10 : Math.abs(p.x) < 1.0 && n.y > 0.25 ? 1.15 : 0.62), comb: (p, _n, o) => (Math.abs(p.x) < 1.2 && p.y > 1 ? o.set(p.x * 0.1, 0.8, 0.25) : o.set(p.x * 0.3, -0.35, -0.4)),
    eye: { x: 1.36, y: 0.62, r: 0.56, iris: '#5a2e18', lid: '#4e3427', slant: -0.12 }, ear: { x: 2.1, y: 1.55, z: -0.1, rot: [0.25, -0.2, -0.98], shape: leaf(2.7, 1.1, 0.7, 0.5, 0.5), hair: 0.3, nv: 6 },
    nose: { y: -0.62, size: [0, 0, 0], ink: '#000' }, mouth: { y: -1.75, w: 1.0, h: 0.9, smile: 0.12 }, jaw: [1.0, 0.45, 1.25], paw: { r: 0.72, ink: '#2b1d18' }, body: [2.7, 2.8, 2.3],
    more: (b, id, on) => {
      for (let i = 0; i < 16; i++) { const k = i / 15, an = lerp(1.25, 2.7, k), x = 0.35 * Math.sin(i * 2.4), p = V(x, Math.sin(an) * 2.6 + 0.1, Math.cos(an) * 2.35), n = V(x * 0.5, Math.sin(an), Math.cos(an) * 0.6 + 0.25).normalize(), L = 1.5 + 0.8 * Math.sin(k * 3.0) + 0.3 * Math.sin(i * 3.1); b.add(wire([p, p.clone().addScaledVector(n, L * 0.55), p.clone().addScaledVector(n, L).add(V(0, 0, -0.35))], (q) => 0.17 * (1.06 - q), 4), i % 3 ? '#2b1a13' : '#8d6345', id.head, 0.8, FELT); }
      const z = on(0, -0.62) - 0.10; b.add(new THREE.CylinderGeometry(1.22, 1.32, 0.55, 18, 2).rotateX(Math.PI / 2).scale(1, 0.86, 1), (c, p) => { c.set('#d08a7c').lerp(C('#8a4c44'), clamp01(0.3 - (p.z - z) * 0.9)); }, id.snout, 0.42, WET, V(0, -0.62, z + 0.12)); b.add(new THREE.TorusGeometry(1.12, 0.17, 6, 20).scale(1, 0.86, 1), '#dc9a8a', id.snout, 0.4, WET, V(0, -0.62, z + 0.40)); b.add(egg(1.1, 0.95, 0.14, 14, 6), '#cf887a', id.snout, 0.4, WET, V(0, -0.62, z + 0.40));
      for (const s of [-1, 1]) { b.add(egg(0.25, 0.36, 0.14, 9, 6).rotateZ(s * -0.25), '#3c1714', id.snout, 0.6, PLAIN, V(s * 0.45, -0.6, z + 0.50)); b.add(wire([0, 0.25, 0.5, 0.75, 1].map((k) => V(s * (1.05 + 0.75 * Math.sin(k * 1.5)), -1.55 + 1.75 * k * k + 0.15 * k, on(1.15, -1.3) + 0.35 + 0.35 * Math.sin(k * 2.6))), (k) => 0.25 * Math.pow(1 - k, 0.6) + 0.02, 6), (c, _p, _n, _u, v) => { c.set('#fff6df').lerp(C('#c9a870'), clamp01(1 - v * 2)); }, id.head, 0.22, WET); }
    },
  },
  bear: {
    R: [4.5, 4.1, 3.8], n: 6, sdf: melt(1.4, EL(0, 0.2, 0, 4.4, 4.0, 3.7), EL(1.7, -1.6, 1.4, 1.9, 1.6, 2.0), EL(0, -1.0, 3.1, 2.15, 1.75, 2.2)), hair: (p) => (p.z > 4.0 ? 0.20 : p.z > 2.8 ? 0.45 : 0.85), comb: (p, _n, o) => o.set(p.x * 0.18, -0.2, -0.5),
    eye: { x: 1.72, y: 1.25, r: 0.72, iris: '#6b3a1a', lid: '#744526' }, ear: { x: 2.7, y: 2.75, z: -0.4, rot: [0, -0.25, -0.62], shape: leaf(3.0, 1.7, 9, 0.4), hair: 0.45, nv: 6 },
    nose: { y: 0.02, size: [1.12, 0.78, 0.62], ink: '#1b1114' }, mouth: { y: -1.75, w: 1.35, h: 1.26, smile: 0.25 }, jaw: [1.25, 0.6, 1.6], paw: { r: 1.55, ink: '#7a4826', claw: '#2a1a14' }, body: [4.2, 4.0, 3.4],
    more: (b, id, on) => { for (const s of [-1, 1]) b.add(egg(0.26, 0.2, 0.16, 8, 6), '#050304', id.snout, 0.5, PLAIN, V(s * 0.45, -0.16, on(0, 0.02) + 0.58)); b.add(wire([V(0, -0.55, on(0, -0.55) + 0.08), V(0, -0.95, on(0, -0.95) + 0.06), V(0, -1.3, on(0, -1.3) + 0.05)], () => 0.09, 4), '#3a2014', id.head); },
  },
};
/** Front of an eyeball, looking along +z. */
const ballFront = (r: number) => new THREE.SphereGeometry(r, 12, 5, 0, TAU, 0, Math.PI * 0.6).rotateX(Math.PI / 2);
/** Paw as seen from the front: a round back and three toes, or claws. */
function pawAt(b: Bag, bone: number, at: THREE.Vector3, r: number, ink: string, claw?: string) {
  b.add(egg(r, r * 0.92, r * 0.72, 8, 6), ink, bone, 0.9, FELT, at); const n = claw ? 4 : 3;
  for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * r * (claw ? 0.52 : 0.62); b.add(egg(r * 0.36, r * 0.46, r * 0.42, 5, 4), ink, bone, 0.9, FELT, V(at.x + x, at.y - r * 0.62, at.z + r * 0.38)); if (claw) b.add(wire([V(at.x + x, at.y - r * 0.8, at.z + r * 0.7), V(at.x + x, at.y - r * 1.15, at.z + r * 0.85), V(at.x + x, at.y - r * 1.42, at.z + r * 0.68)], (k) => r * 0.13 * (1.15 - k), 5), claw, bone, 0.3, WET); }
}
function make(who: Exclude<Who, 'frog'>): Beast {
  const s = SPECS[who], [W] = CELL[who], coat = new Pelt(), b = new Bag(), rig = new Bones().add('head', 0, 0, 0), bodyY = -s.R[1] - s.body[1] * 0.45;
  /** Depth of the face at (x, y). */
  const on = (x: number, y: number) => { let z = 9; for (let i = 0; i < 60; i++) { const d = s.sdf(x, y, z); if (d < 0.005) break; z -= Math.max(0.01, d * 0.8); if (z < -3) break; } return z; };
  const ez = on(s.eye.x, s.eye.y) - s.eye.r * (0.52 - (s.eye.out ?? 0)), mz = on(0, s.mouth.y + 0.25), nz = on(0, s.nose.y);
  rig.add('snout', 0, s.nose.y, nz, 'head').add('jaw', 0, s.mouth.y, mz - s.jaw[2] * 0.75, 'head').add('maw', 0, s.mouth.y + 0.12, mz - 0.25, 'head');
  for (const [n, q] of [['L', 1], ['R', -1]] as const) { rig.add('e' + n, q * s.eye.x, s.eye.y, ez, 'head').add('l' + n, q * s.eye.x, s.eye.y, ez, 'head').add('u' + n, q * s.eye.x, s.eye.y, ez, 'head').add('b' + n, q * s.eye.x, s.eye.y + 0.9, ez, 'head').add('a' + n, q * s.ear!.x, s.ear!.y, s.ear!.z, 'head').add('p' + n, 0, 0, 0); }
  rig.add('body', 0, bodyY + 0.4, -0.2, 'head').add('tL', s.ear!.x * 1.3, s.ear!.y + 2.9, s.ear!.z, 'aL').add('tR', -s.ear!.x * 1.3, s.ear!.y + 2.9, s.ear!.z, 'aR'); const id = rig.ids;
  // head, ears and body: one pelt
  const carved: Sdf = (x, y, z) => smax(s.sdf(x, y, z), -el(Math.abs(x) - s.eye.x, y - s.eye.y, z - ez - s.eye.r * 0.75, s.eye.r * 1.02, s.eye.r * 0.98, s.eye.r * 1.1), 0.25);
  coat.add(soft(carved, s.n, s.tile ?? 8), { paint: (p) => spot(who, p.x, p.y), hair: (p, n) => { const e = Math.hypot(Math.abs(p.x) - s.eye.x, p.y - s.eye.y) + (p.z < 0 ? 9 : 0); return Math.min(s.hair(p, n), 0.03 + Math.max(0, e - s.eye.r * 0.9) * 0.6); }, comb: s.comb, bind: id.head });
  for (const [n, q] of [['L', 1], ['R', -1]] as const) {
    const g = grid(8, s.ear!.nv ?? 6, s.ear!.shape, true); const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(s.ear!.rot[0], s.ear!.rot[1], s.ear!.rot[2])).setPosition(s.ear!.x, s.ear!.y, s.ear!.z); g.applyMatrix4(m); if (q < 0) { g.scale(-1, 1, 1); const ix = g.index!; for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i); ix.setX(i, ix.getX(i + 1)); ix.setX(i + 1, a); } g.computeVertexNormals(); }
    coat.add(g, { paint: (p) => spot(who, p.x, p.y), hair: (_p, _n) => s.ear!.hair, comb: (_p, _n, o) => o.set(q * 0.1, 0.5, 0), bind: who === 'hare' ? (p) => [id['a' + n], id['t' + n], smooth01((p.y - s.ear!.y - 1.9) / 2.2)] : id['a' + n] }, 1.4);
  }
  // eyes and lids
  for (const [n, q] of [['L', 1], ['R', -1]] as const) {
    const at = V(q * s.eye.x, s.eye.y, ez), sl = q * (s.eye.slant ?? 0); b.add(ballFront(s.eye.r), s.eye.iris, id['e' + n], 0.08, s.eye.kind ?? ROUND, at);
    const lid: Ink = (c, _p, _n, _u, v) => { c.copy(C(s.eye.lid)); if (v > 0.9) c.lerp(C('#1c100c'), 0.75); }; b.add(lidShape(s.eye.r * 1.09, 100).rotateZ(sl), lid, id['l' + n], 0.9, FELT, at); b.add(lidShape(s.eye.r * 1.07, 60, 8, 2).rotateZ(Math.PI + sl * 0.5), lid, id['u' + n], 0.9, FELT, at);
  }
  // nose, mouth, chin
  if (s.nose.size[0]) b.add(egg(...s.nose.size, 11, 7), (c, _p, n) => { c.set(s.nose.ink); c.lerp(C('#ffffff'), clamp01(n.y - 0.55) * 0.35); }, id.snout, 0.18, WET, V(0, s.nose.y, nz + s.nose.size[2] * 0.25));
  const w = s.mouth.w, line = [-1, -0.66, -0.33, 0, 0.33, 0.66, 1].map((k) => { const x = k * w * 1.05, y = s.mouth.y + 0.28 + s.mouth.smile * (Math.abs(k) ** 1.7) - 0.10 * Math.cos(k * 3.1); return V(x, y, on(Math.abs(x), y) + 0.03); }); b.add(wire(line, (k) => 0.055 + 0.03 * Math.sin(k * Math.PI), 4), '#3a1a16', id.head, 0.7);
  b.add(egg(w * 1.0, s.mouth.h * 0.80, 0.46, 12, 7), (c, p) => { c.set(MAW).multiplyScalar(clamp01(0.55 + (p.z - mz) * 1.1)); }, id.maw, 0.6, PLAIN, V(0, s.mouth.y - s.mouth.h * 0.42, mz - 0.20)); b.add(egg(w * 0.58, s.mouth.h * 0.26, 0.30, 8, 5), '#f0707e', id.maw, 0.35, WET, V(0, s.mouth.y - s.mouth.h * 0.92, mz + 0.02));
  const jy = s.mouth.y - s.jaw[1] * 0.12; coat.add(soft((x, y, z) => el(x, y, z, s.jaw[0], s.jaw[1], s.jaw[2]), 2, 8).translate(0, jy, mz - s.jaw[2] * 0.82), { paint: () => ramp2(who, who === 'boar' ? 0.5 : 0.95), hair: () => 0.14, comb: (_p, _n, o) => o.set(0, -0.3, -0.5), bind: id.jaw });
  s.more?.(b, id, on);
  // paws and feet
  for (const n of ['L', 'R']) pawAt(b, id['p' + n], V(0, 0, 0), s.paw.r, s.paw.ink, s.paw.claw);
  coat.mark(); b.mark(); for (const q of [-1, 1]) b.add(egg(s.paw.r * 0.85, s.paw.r * 0.62, s.paw.r * 1.15, 8, 6), s.paw.ink, id.body, 0.9, FELT, V(q * s.body[0] * 0.5, bodyY - s.body[1] * 0.92, 0.5));
  coat.add(soft((x, y, z) => el(x, y, z, ...s.body), 3, 9).translate(0, bodyY, -0.2), { paint: (p, n) => ramp2(who, clamp01((n.z - 0.35) * 2.2) * clamp01(1.3 - Math.abs(p.x) / (s.body[0] * 0.75))), hair: () => (who === 'mouse' ? 0.35 : 0.6), comb: (_p, _n, o) => o.set(0, -0.7, 0), bind: id.body });
  return { who, rig, pelt: coat.geometry(), bits: b.geometry() };
}
/** The frog is wet, not furry. */
function makeFrog(): Beast {
  const b = new Bag(), rig = new Bones().add('head', 0, 0, 0).add('snout', 0, 0, 2, 'head').add('jaw', 0, -0.55, -1.0, 'head').add('maw', 0, -0.6, 0.6, 'head').add('sac', 0, -1.5, 0.9, 'jaw');
  const skin: Ink = (c, p, n) => { const top = clamp01(n.y * 0.6 + 0.55); c.copy(C('#4c9a2c')).lerp(C('#8ed24a'), 0.35 + 0.4 * noise3(p.x * 0.9, p.y * 0.9, p.z * 0.9)).lerp(C('#e9efa6'), clamp01(0.55 - top * 1.1)); if (noise3(p.x * 1.5 + 5, p.y * 1.5, p.z * 1.5) > 0.38 && n.y > -0.1) c.lerp(C('#2f7626'), 0.8); };
  const EX = 1.42, EY = 1.22, EZ = 0.55, r = 0.92;
  for (const [n, q] of [['L', 1], ['R', -1]] as const) rig.add('e' + n, q * EX, EY, EZ, 'head').add('l' + n, q * EX, EY, EZ, 'head').add('u' + n, q * EX, EY, EZ, 'head').add('b' + n, 0, 0, 0, 'head').add('a' + n, 0, 0, 0, 'head').add('p' + n, 0, 0, 0);
  rig.add('body', 0, -2.2, -0.3, 'head'); const id = rig.ids;
  const top = melt(0.8, EL(0, 0.1, 0, 2.75, 1.35, 2.15), EL(EX, EY - 0.1, EZ - 0.35, 1.02, 0.95, 1.0));
  b.add(soft((x, y, z) => smax(smax(top(x, y, z), -(y + 0.62), 0.15), -el(Math.abs(x) - EX, y - EY, z - EZ - 0.6, 0.93, 0.9, 0.9), 0.15), 8, 9), (c, p, n, u, v) => { skin(c, p, n, u, v); if (n.y < -0.8) c.set('#8a1f30'); }, id.head, 0.26, WET);
  b.add(soft(EL(0, 0, 0, 2.72, 0.95, 2.2), 5, 9).translate(0, -1.0, 0), (c, p, n) => { c.copy(C('#eef0a4')).lerp(C('#7cc23c'), clamp01(p.y * 1.4 + 1.3) * 0.8); if (n.y > 0.75) c.set('#e8737e'); }, id.jaw, 0.3, WET);
  b.add(egg(1.25, 0.8, 1.1, 14, 9), '#f7f5b8', id.sac, 0.2, WET, V(0, -1.35, 0.95)); b.add(egg(1.1, 0.22, 1.2, 10, 6), '#f58f9a', id.maw, 0.25, WET, V(0, -0.72, 0.8));
  { const pts = Array.from({ length: 13 }, (_, i) => { const a = lerp(-1.25, 1.25, i / 12); return V(Math.sin(a) * 2.78, -0.58 + 0.34 * Math.pow(Math.abs(i / 6 - 1), 3), Math.cos(a) * 2.2); }); b.add(wire(pts, () => 0.075, 4), '#2c5a1c', id.head, 0.5, PLAIN); }
  for (const q of [-1, 1]) b.add(egg(0.11, 0.09, 0.06, 6, 5), '#1f4414', id.head, 0.5, PLAIN, V(q * 0.38, 0.28, 2.08));
  for (const [n, q] of [['L', 1], ['R', -1]] as const) {
    const at = V(q * EX, EY, EZ); b.add(ballFront(r), '#f6c22c', id['e' + n], 0.06, BAR, at);
    const lid: Ink = (c, _p, _n, _u, v) => { c.set('#5fae34'); if (v > 0.9) c.set('#2c5a1c'); }; b.add(lidShape(r * 1.08, 100), lid, id['l' + n], 0.3, WET, at); b.add(lidShape(r * 1.06, 60, 8, 2).rotateZ(Math.PI), lid, id['u' + n], 0.3, WET, at);
    // hands: three fingers with round tips
    for (let i = -1; i <= 1; i++) { b.add(wire([V(0, 0.2, 0), V(i * 0.4, -0.2, 0.35), V(i * 0.62, -0.62, 0.42)], () => 0.15, 5), '#74bf3a', id['p' + n], 0.3, WET); b.add(egg(0.23, 0.21, 0.18, 7, 5), '#a9dc60', id['p' + n], 0.3, WET, V(i * 0.66, -0.68, 0.45)); }
    b.add(egg(0.95, 0.75, 1.3, 9, 7), skin, id.body, 0.3, WET, V(q * 1.9, -3.6, 0.2)); b.add(egg(0.62, 0.2, 1.0, 8, 5), '#74bf3a', id.body, 0.3, WET, V(q * 2.0, -4.3, 1.0));
  }
  b.add(egg(2.1, 2.0, 1.7, 14, 10), (c, p, n) => { if (n.z > 0.35) c.copy(C('#eef0a4')); else skin(c, p, n, 0, 0); }, id.body, 0.3, WET, V(0, -2.7, -0.3));
  return { who: 'frog', rig, pelt: null, bits: b.geometry() };
}

// ---------------------------------------------------------------- the mitten: knitted in rows, with a shape for when it is new and one for when it is stretched wide by its guests
const COLS = 72, ROWS = 30, HOLE = V(36, 12.4), BEND_Y = 12;
/** v, width, height, depth. The new one ends in a small hole where the yarn has come undone; the wide one is rolled over at its edge. */
const SHUT = curve([[0, 0.99, 8.8, 1], [0.2, 1.05, 11.9, 1], [0.4, 1.05, 14.9, 0.96], [0.58, 1.0, 17.6, 0.88], [0.74, 0.86, 20.0, 0.80], [0.85, 0.64, 21.7, 0.74], [0.93, 0.41, 22.7, 0.76], [0.97, 0.30, 23.0, 0.84], [1, 0.35, 22.7, 0.9]]);
const WIDE = curve([[0, 1.0, 8.8, 1], [0.2, 1.1, 11.1, 1.04], [0.4, 1.17, 13.3, 1.06], [0.6, 1.18, 15.5, 1.04], [0.72, 1.14, 16.9, 1.0], [0.81, 1.13, 17.8, 1.0], [0.88, 1.18, 18.3, 1.0], [0.94, 1.25, 17.9, 1.0], [1, 1.27, 16.9, 1.0]]);
function wool(a: number, v: number, k: number, o: THREE.Vector3) {
  const r = lerp(SHUT(v, 1), WIDE(v, 1), k), c = Math.cos(a), low = (1 - v) ** 2;
  return o.set(Math.sin(a) * 9.5 * r + 0.35 * Math.sin(v * 5) * (1 - k), lerp(SHUT(v, 2), WIDE(v, 2), k) - (1 - c) * 1.7 * low, -2.2 + c * (c > 0 ? 9.0 : 9.8) * r * lerp(SHUT(v, 3), WIDE(v, 3), k));
}
/** Middle line and radius of the thumb. */
const THUMB = new THREE.CatmullRomCurve3([V(-6.6, 12.4, 0.4), V(-9.8, 12.6, 1.2), V(-12.0, 14.0, 1.8), V(-12.7, 16.4, 1.8), V(-12.6, 18.7, 1.5)], false, 'centripetal');
const TIP = V(-12.6, 18.7, 1.5);
function thumb(u: number, w: number, k: number, o: THREE.Vector3) {
  const c = THUMB.getPointAt(Math.min(1, w * 1.06)), t = THUMB.getTangentAt(Math.min(1, w * 1.06)), a = V().crossVectors(t, V(0, 0, 1)).normalize(), b = V().crossVectors(a, t), an = u * TAU;
  const shut = 2.55 * (w < 0.7 ? 1 : Math.sqrt(Math.max(0.004, 1 - ((w - 0.7) / 0.302) ** 2))), wide = w < 0.75 ? 2.5 : w < 0.92 ? 2.5 - 0.15 * Math.sin(((w - 0.75) / 0.17) * Math.PI) : 2.5 + 0.42 * Math.sin(((w - 0.92) / 0.08) * 2.2), r = lerp(shut, wide, k);
  o.copy(c).addScaledVector(a, Math.cos(an) * r).addScaledVector(b, -Math.sin(an) * r); if (w > 0.94) o.y -= (w - 0.94) * 14 * k; else if (w > 0.7) o.y += (w - 0.7) * 3 * (1 - k); return o;
}
/** Knitting chart: one colour per stitch. 0 red, 1 cream, 2 dark blue. The last 24 columns are for the thumb. */
const chart = () => keep('mitchart', () => {
  const W = 96, d = new Uint8Array(W * 32 * 4), pal = [[178, 22, 46], [250, 238, 212], [28, 42, 98], [120, 10, 30]], r = rng(5);
  for (let y = 0; y < 32; y++) for (let x = 0; x < W; x++) {
    let k = 0; const m = (x - 36 + 720) % 12, dx = Math.min(m, 12 - m), dy = Math.abs(y - 12), e = dx + dy;
    if (x < COLS) { if (y >= 7 && y <= 17) k = e >= 8 ? 0 : e === 7 ? 1 : e === 5 ? 2 : e === 3 || e <= 1 ? 0 : 1; else if (y === 5 || y === 19) k = x % 2 ? 2 : 1; else if (y === 6 || y === 18) k = 2; else if (y === 4 || y === 20) k = 1; else k = y > 21 && y % 4 === 3 && (x + (y % 8 === 3 ? 0 : 3)) % 6 === 0 ? 1 : 0; }
    else k = y === 5 || y === 10 ? 1 : y === 6 || y === 9 ? 2 : y === 7 || y === 8 ? 1 : y % 4 === 2 && (x + y) % 6 === 0 ? 1 : 0;
    if ((y === 7 || y === 8) && x >= COLS) k = (x + y) % 2 ? 0 : 1;
    const f = 0.9 + 0.16 * r(), q = pal[k]; d.set([Math.min(255, q[0] * f), Math.min(255, q[1] * f), Math.min(255, q[2] * f), 255], (y * W + x) * 4);
  }
  const t = new THREE.DataTexture(d, W, 32, THREE.RGBAFormat); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
});
function mittenShape() {
  const pos: number[] = [], open: number[] = [], nor: number[] = [], nor2: number[] = [], st: number[] = [], idx: number[] = [];
  const both = (nu: number, nv: number, at: (u: number, v: number, k: number, o: THREE.Vector3) => void, stitch: (u: number, v: number) => [number, number, number]) => {
    const base = pos.length / 3, A = grid(nu, nv, (u, v, o) => at(u, v, 0, o), true), B = grid(nu, nv, (u, v, o) => at(u, v, 1, o), true), U = A.attributes.uv; pos.push(...(A.attributes.position.array as Float32Array)); open.push(...(B.attributes.position.array as Float32Array)); nor.push(...(A.attributes.normal.array as Float32Array)); nor2.push(...(B.attributes.normal.array as Float32Array));
    for (let i = 0; i < U.count; i++) st.push(...stitch(U.getX(i), U.getY(i))); for (let i = 0; i < A.index!.count; i++) idx.push(base + A.index!.getX(i));
  };
  both(44, 18, (u, v, k, o) => wool(u * TAU - Math.PI, Math.pow(v, 0.92), k, o), (u, v) => [u * COLS, Math.pow(v, 0.92) * ROWS, 0]);
  both(14, 13, (u, v, k, o) => thumb(u, v, k, o), (u, v) => [COLS + u * 20, v * 17, 1]);
  const g = new THREE.BufferGeometry(), f = (k: string, a: number[]) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, 3)); f('position', pos); f('aOpen', open); f('normal', nor); f('aOpenN', nor2); f('aSt', st); g.setIndex(idx); return g;
}
const BULGES = 7;
function mittenMaterial(u: Record<string, THREE.IUniform>) {
  return patch(new THREE.MeshStandardMaterial({ roughness: 0.95, side: THREE.DoubleSide, envMapIntensity: 0.45 }), 'mitten', (s) => {
    Object.assign(s.uniforms, u, { uChart: { value: chart() } });
    s.vertexShader = `attribute vec3 aOpen,aOpenN,aSt; uniform vec2 uOpen,uBend; uniform vec4 uBulge[${BULGES}]; uniform float uFlat,uLow; varying vec3 vSt; varying float vPull; varying vec3 vUp;
      void bend(inout vec3 p,inout vec3 n,float how){ float h=p.y-${BEND_Y.toFixed(1)}; if(h<=0.0) return; float k0=clamp(h/12.0,0.0,1.1), k=k0*sqrt(k0)*how, a=uBend.x*k, b=uBend.y*k, c=cos(a), d=sin(a); p.z=mix(p.z,(p.z+2.2)*(1.0-0.55*uFlat)-2.2,k); p.x*=1.0-0.42*uFlat*k0; h*=1.0-0.12*uFlat*k0; p.xy=vec2(p.x*c+h*d,${BEND_Y.toFixed(1)}-p.x*d+h*c); n.xy=vec2(n.x*c+n.y*d,-n.x*d+n.y*c); h=p.y-${BEND_Y.toFixed(1)}; c=cos(b); d=sin(b); p.yz=vec2(${BEND_Y.toFixed(1)}+h*c-p.z*d,h*d+p.z*c); n.yz=vec2(n.y*c-n.z*d,n.y*d+n.z*c); }
      ` + s.vertexShader.replace('#include <beginnormal_vertex>', `float ok=aSt.z>0.5?uOpen.y:uOpen.x; vec3 transformed=mix(position,aOpen,ok), wn=normalize(mix(normal,aOpenN,ok)); if(aSt.z>0.5) transformed.x-=0.9*uOpen.x*smoothstep(0.0,5.0,aSt.y); transformed.y=mix(transformed.y,9.0+(transformed.y-9.0)*uLow,step(9.0,transformed.y));
        vPull=0.55*ok; vec3 gr=vec3(0.0); float up=0.0; for(int i=0;i<${BULGES};i++){ vec3 d=transformed-uBulge[i].xyz; float g=uBulge[i].w*exp(-dot(d,d)*0.15); up+=g; gr-=d*0.30*g; } transformed+=wn*up; wn=normalize(wn-(gr-wn*dot(gr,wn))); vPull+=abs(up)*0.35;
        transformed.xz+=wn.xz*0.12*sin(transformed.y*1.7+transformed.x*0.6); bend(transformed,wn,aSt.z>0.5?0.12:1.0); vSt=aSt; vUp=wn; vec3 objectNormal=wn;`).replace('#include <begin_vertex>', '');
    s.fragmentShader = `uniform sampler2D uChart; uniform vec3 uHole; uniform float uSnow; varying vec3 vSt; varying float vPull; varying vec3 vUp;
      float h21(vec2 q){ q=fract(q*vec2(123.34,456.21)); q+=dot(q,q+45.32); return fract(q.x*q.y); }
      float nz(vec2 q){ vec2 i=floor(q),f=fract(q); f=f*f*(3.0-2.0*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
      const float SL=0.78;
      // one leg of a stitch: x across it, y along it; the legs of a V lean together
      float yarn(vec2 st,float gap){ float x=fract(st.x)-0.5, ax=abs(x)*2.0, y=st.y-ax*SL, b=fract(y), a=(ax-0.5)*2.0, w=0.98-0.34*gap; float r=max(0.0,1.0-a*a/(w*w)); return sqrt(r)*(0.80+0.20*sin(3.14159*b))*smoothstep(0.0,0.20,b)*smoothstep(1.0,0.84,b)+0.10*sin((b*1.9+a*0.55*sign(x))*12.566)*r; }
      float darn(vec2 d){ vec2 c=floor(d),f=fract(d)-0.5; float o=mod(c.x+c.y,2.0); vec2 q=o<0.5?f:f.yx; return sqrt(max(0.0,1.0-4.4*q.y*q.y))*(0.55+0.45*cos(q.x*3.6)); }
      float relief(vec2 st,float gap,float dk){ return mix(yarn(st,gap),darn((st-vec2(${HOLE.x.toFixed(1)},${HOLE.y.toFixed(1)}))*vec2(1.7,1.05))*1.1,dk); }
      ` + s.fragmentShader
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        vec2 st=vSt.xy; float gap=clamp(vPull,0.0,1.0), sx=fract(st.x)-0.5, sy=st.y-abs(sx)*2.0*SL; vec2 cell=vec2(floor(st.x),floor(sy)), mid=vec2(cell.x+0.5,floor(sy)+0.5+SL*0.5);
        bool body=vSt.z<0.5; vec2 hd=(mid-vec2(${HOLE.x.toFixed(1)},${HOLE.y.toFixed(1)}))*vec2(0.92,0.60); float hr=length(hd)+0.55*(h21(cell)-0.5); if(body&&hr<uHole.x) discard;
        vec2 dq=abs((st-vec2(${HOLE.x.toFixed(1)},${HOLE.y.toFixed(1)}))*vec2(0.92,0.60)); float dk=body?smoothstep(0.06,-0.06,max(max(dq.x,dq.y),(dq.x+dq.y)*0.76)-2.05-0.12*sin(st.x*5.0)*sin(st.y*4.0))*step(uHole.x,0.02):0.0;`)
      .replace('#include <color_fragment>', `
        float fine=smoothstep(0.75,0.28,fwidth(st.x)), hh=relief(st,gap,dk); vec3 col=texture2D(uChart,vec2((cell.x+0.5)/96.0,(clamp(cell.y,0.0,31.0)+0.5)/32.0)).rgb;
        if(dk>0.5){ vec2 q=(st-vec2(${HOLE.x.toFixed(1)},${HOLE.y.toFixed(1)}))*vec2(1.7,1.05); vec2 c=floor(q); col=mod(c.x+c.y,2.0)<0.5?vec3(0.78,0.42,0.07):vec3(0.88,0.56,0.14); col*=0.9+0.2*h21(c); }
        col*=(0.90+0.22*nz(st*vec2(9.0,3.0)))*(0.93+0.14*h21(cell+3.0)); col*=mix(0.80,mix(mix(0.22,0.10,gap),1.10,smoothstep(0.0,0.62,hh)),fine);
        if(!gl_FrontFacing) col*=0.30; if(body&&uHole.x>0.1) col*=mix(0.35,1.0,smoothstep(0.0,0.9,hr-uHole.x));
        float sn=body||true?smoothstep(0.42,0.62,vUp.y+0.35*(nz(st*vec2(0.55,0.4)+7.0)-0.5)+0.12*(nz(st*2.1)-0.5)-(1.0-uSnow)*1.2)*(gl_FrontFacing?1.0:0.0):0.0; col=mix(col,vec3(0.86,0.92,1.0),sn); diffuseColor.rgb=col;`)
      .replace('#include <normal_fragment_maps>', `
        { vec3 sX=dFdx(-vViewPosition), sY=dFdy(-vViewPosition); vec3 R1=cross(sY,normal), R2=cross(normal,sX); float det=dot(sX,R1)*faceDirection; float am=0.30*fine*(1.0-sn);
          vec2 dH=vec2(relief(st+dFdx(st),gap,dk)-hh,relief(st+dFdy(st),gap,dk)-hh)*am+vec2(dFdx(sn),dFdy(sn))*0.35+vec2(nz((st+dFdx(st))*3.0)-nz(st*3.0),nz((st+dFdy(st))*3.0)-nz(st*3.0))*0.25*sn; vec3 g=sign(det)*(dH.x*R1+dH.y*R2); normal=normalize(abs(det)*normal-g); }`)
      .replace('#include <opaque_fragment>', `float fz=pow(1.0-abs(dot(normalize(vViewPosition),normalize(vNormal))),2.4); outgoingLight+=(diffuseColor.rgb*0.85+0.05)*fz*0.55*(1.0-sn)*(ambientLightColor+vec3(0.3)); if(sn>0.5) outgoingLight+=vec3(0.9,0.95,1.0)*step(0.985,h21(floor(st*9.0)))*0.5;\n#include <opaque_fragment>`);
  });
}
/** The same bend as in the shader, for the guests. */
function bend(p: THREE.Vector3, x: number, y: number) {
  const h = p.y - BEND_Y; if (h <= 0) return 0; const k = Math.min(1.1, h / 12) ** 1.5, a = x * k, b = y * k, c = Math.cos(a), d = Math.sin(a), px = p.x; p.x = px * c + h * d; const h2 = -px * d + h * c, z = p.z; p.y = BEND_Y + h2 * Math.cos(b) - z * Math.sin(b); p.z = h2 * Math.sin(b) + z * Math.cos(b); return a;
}
/** Sheepskin round the forehead, frayed stitches round the bear's hole, a loose end of yarn. */
function trimmings() {
  const rig = new Bones().add('cuff', 0, 7, -2).add('hole', 0, 0, 0).add('end', 0, 0, 0), id = rig.ids, coat = new Pelt(), b = new Bag();
  const ring = grid(40, 8, (u, v, o) => { const a = u * TAU - Math.PI, q = v * TAU + Math.PI, c = Math.cos(a), th = 1 + 0.07 * Math.sin(a * 5 + 1) + 0.05 * Math.sin(a * 9); o.set(Math.sin(a) * (9.35 + Math.cos(q) * 1.35 * th), lerp(4.6, 8.6, 0.5 + 0.5 * c) + Math.sin(q) * 1.75 * th, -2.4 + c * ((c > 0 ? 8.9 : 9.9) + Math.cos(q) * 1.35 * th)); }, true), ruv = ring.attributes.uv; for (let i = 0; i < ruv.count; i++) ruv.setXY(i, ruv.getX(i) * 5, ruv.getY(i) * 0.85);
  coat.add(ring, { paint: (p) => [0.77 + 0.2 * (0.5 + 0.5 * Math.sin(p.x * 0.4)), 0.02 + 0.45 * clamp01((p.y - 3) / 9)], hair: () => 1.15, comb: (p, _n, o) => o.set(p.x * 0.02, -0.18, 0.05), bind: id.cuff });
  for (let i = 0; i < 22; i++) { const a = (i / 22) * TAU, q = noise3(i * 1.7, 3, 1), R = 1 + 0.08 * q, d = V(Math.cos(a), Math.sin(a) * 0.96, 0), t = V(-d.y, d.x, 0), at = (r: number, s: number, z: number) => V().addScaledVector(d, r).addScaledVector(t, s).add(V(0, 0, z)); const k = i % 3; b.add(wire([at(R + 0.10, -0.10, -0.03), at(R - 0.04, -0.08, 0.10), at(R - 0.13 - 0.05 * q, 0, 0.13), at(R - 0.04, 0.08, 0.10), at(R + 0.10, 0.10, -0.03)], () => 0.052, 5), k ? '#b4182e' : i % 2 ? '#f6ead0' : '#24346e', id.hole, 0.95, FELT); }
  for (const [a0, l] of [[0.7, 1.0], [2.6, 0.8], [4.4, 1.25], [5.5, 0.7]] as const) b.add(wire(Array.from({ length: 8 }, (_, i) => { const k = i / 7; return V(Math.cos(a0) * (1 + 0.1 * k) + 0.16 * Math.sin(k * 9) * k, Math.sin(a0) - l * 0.5 * k * k + 0.1 * Math.sin(k * 7 + 1), 0.10 + 0.22 * Math.sin(k * 2.4)); }), () => 0.045, 5), '#d08a1e', id.hole, 0.95, FELT);
  // the end of the yarn where the tip came undone: a long curl
  b.add(wire(Array.from({ length: 30 }, (_, i) => { const k = i / 29; return V(0.4 * Math.sin(k * 22) * (0.3 + k), -k * 4.4 + 0.35 * Math.cos(k * 22) * k, 0.4 * Math.cos(k * 22) * (0.3 + k)); }), () => 0.16, 5), '#b4182e', id.end, 0.95, FELT);
  return { rig, cuff: coat.geometry(), bits: b.geometry() };
}

// ---------------------------------------------------------------- who sits where: x, height over the edge, z, lean. One row for each number of guests
type Seat = [number, number, number, number];
const SEATS: Partial<Record<Who, Seat>>[] = [
  { mouse: [0, 1.2, -2.0, 0] },
  { mouse: [0, 1.2, -2.0, 0] },
  { mouse: [-2.5, 1.1, -1.4, 0.14], frog: [2.4, 1.3, -1.6, -0.10] },
  { mouse: [-4.4, 1.0, 1.4, 0.18], hare: [-0.3, 2.9, -3.4, 0.02], frog: [4.0, 1.1, 1.0, -0.14] },
  { mouse: [4.2, 7.5, 0.6, -0.16], hare: [-3.8, 2.9, -0.8, 0.12], fox: [3.9, 2.5, 0.4, -0.10] },
  { mouse: [-5.7, 8.3, 0.6, 0.18], hare: [-0.2, 2.9, 1.6, 0.02], fox: [5.7, 2.4, 0.4, -0.12], wolf: [-5.9, 2.9, -0.6, 0.10] },
  { mouse: [7.0, 8.9, 0.6, -0.14], hare: [-2.1, 7.6, -3.0, 0.05], fox: [2.2, 2.4, 2.4, -0.03], wolf: [-6.3, 3.0, -0.6, 0.12], boar: [7.2, 3.2, -0.8, -0.10] },
  { mouse: [7.4, 9.2, 0.6, -0.24], hare: [-2.0, 8.1, -3.0, -0.04], fox: [2.4, 2.6, 2.6, -0.08], wolf: [-6.6, 3.5, -0.6, 0.18], boar: [7.5, 3.5, -0.8, -0.16], bear: [0, -5.2, 0, 0] },
];
/** How far the mitten is stretched for each number of guests. */
const OPEN = [0, 0, 0.34, 0.56, 0.68, 0.82, 0.93, 1.02];
const SIZE: Record<Who, number> = { mouse: 1.2, frog: 1.15, hare: 1.25, fox: 1.32, wolf: 1.32, boar: 1.3, bear: 1 };
interface Guest { b: Beast; who: Who; mesh: THREE.Mesh[]; mode: 'out' | 'hop' | 'in' | 'fly' | 'duck'; q: number; side: number; p: THREE.Vector3; from: THREE.Vector3; v: THREE.Vector3; s: Spring[]; lean: Spring; sq: Spring; ear: Spring[]; spin: number; blinkAt: number; look: THREE.Vector2; to: THREE.Vector2; lookAt: number; jaw: number; pawK: number }

const def: VibeDef = {
  id: 'mitten',
  colors: ['#b8173a', '#fbeed2'],
  create({ rnd, detail }) {
    const head = new THREE.Group(), air = new THREE.Group(), hat = new THREE.Group(); head.add(hat);
    const beasts = keep('beasts', () => Object.fromEntries(ORDER.map((w) => [w, w === 'frog' ? makeFrog() : make(w)])) as Record<Who, Beast>), trim = keep('trim', trimmings), map = coats(), sway = { value: V() }, layers = (n: number) => Math.max(4, Math.round(n * (detail > 0.75 ? 1 : 0.7)));
    // --- the mitten
    const bulge = Array.from({ length: BULGES }, () => new THREE.Vector4(0, 0, 0, 0)), uni = { uOpen: { value: new THREE.Vector2() }, uBend: { value: new THREE.Vector2() }, uBulge: { value: bulge }, uFlat: { value: 0 }, uLow: { value: 1 }, uHole: { value: V() }, uSnow: { value: 1 } };
    const mitten = loose(again(keep('mitshape', mittenShape)), mittenMaterial(uni)); hat.add(mitten);
    /** Every instance has its own bones over the shared shapes. */
    const own = (r: Bones) => { const o = new Bones(); for (const k of Object.keys(r.ids)) { const par = Object.entries(r.j).find(([, x]) => x === r.j[k].parent)?.[0], a = r.at[k]; o.add(k, a.x, a.y, a.z, par); } return o; };
    const tr = own(trim.rig), cuff = fur(trim.cuff, tr, layers(6), { map, curl: true, root: 0.52, tip: 1.10 }), bits = loose(again(trim.bits), bagMaterial(tr)); hat.add(cuff, bits);
    // --- the guests
    const guests: Guest[] = ORDER.map((who) => {
      const src = beasts[who], b = { ...src, rig: own(src.rig) }, mesh: THREE.Mesh[] = [loose(again(src.bits), bagMaterial(b.rig))]; if (src.pelt) mesh.push(fur(src.pelt, b.rig, layers(who === 'bear' ? 6 : 5), { map, sway })); hat.add(...mesh);
      return { b, who, mesh, mode: 'out', q: 0, side: 1, p: V(), from: V(), v: V(), s: [new Spring(0, 2.6, 0.42), new Spring(0, 3.2, 0.36), new Spring(0, 3, 0.5)], lean: new Spring(0, 2.6, 0.4), sq: new Spring(0, 4.2, 0.28), ear: [new Spring(0, 3.2, 0.25), new Spring(0, 3.2, 0.25)], spin: 0, blinkAt: 1 + rnd() * 3, look: new THREE.Vector2(), to: new THREE.Vector2(), lookAt: rnd(), jaw: 0, pawK: 0 };
    });

    // --- snow, bits of yarn, tufts of fur, breath
    const sheet = keep('mitbits', () => canvasTexture(256, 64, (c) => {
      const soft = (x: number, a: string, b: string) => { const g = c.createRadialGradient(x, 32, 0, x, 32, 30); g.addColorStop(0, a); g.addColorStop(0.45, b); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(x - 32, 0, 64, 64); };
      soft(32, 'rgba(255,255,255,1)', 'rgba(255,255,255,0.75)'); c.lineCap = 'round'; c.strokeStyle = '#fff'; c.lineWidth = 7; c.beginPath(); c.moveTo(74, 40); c.bezierCurveTo(84, 6, 100, 60, 118, 24); c.stroke();
      c.lineWidth = 2; for (let i = 0; i < 16; i++) { const a = -0.9 + (i / 15) * 1.8; c.beginPath(); c.moveTo(160, 54); c.quadraticCurveTo(160 + Math.sin(a) * 14, 34, 160 + Math.sin(a) * 26, 54 - Math.cos(a) * 44); c.stroke(); } soft(224, 'rgba(255,255,255,0.55)', 'rgba(255,255,255,0.22)');
    }));
    const snow = new Particles({ max: 80, map: sheet, cols: 4, fadeIn: 0.12, fadeOut: 0.2 }), burst = new Particles({ max: 150, map: sheet, cols: 4, fadeIn: 0.02, fadeOut: 0.4 }); air.add(snow.mesh, burst.mesh);
    const P = V(), Q = V(), H = V(), F = V(), E = new THREE.Euler();
    /** Throws things from a place on the head. */
    const throwAt = (at: THREE.Vector3, n: number, frame: number, col: THREE.Color, power: number, size: number, f: { quat: THREE.Quaternion }, dir?: THREE.Vector3) => { H.copy(at).applyQuaternion(f.quat); for (let i = 0; i < n * (0.4 + 0.6 * detail); i++) { const a = Math.random() * TAU, w = 0.4 + Math.random() * 0.8; burst.emit({ x: H.x + Math.cos(a) * 1.5, y: H.y + Math.random(), z: H.z + Math.sin(a) * 1.5, vx: Math.cos(a) * 18 * w * power + (dir?.x ?? 0) * w, vy: 16 * Math.random() * power + (dir?.y ?? 4) * w, vz: Math.sin(a) * 12 * w * power + (dir?.z ?? 0) * w, life: 0.7 + Math.random() * 0.8, s0: size * (0.6 + Math.random() * 0.8), s1: frame === 3 ? size * 3 : size * 0.7, rot: Math.random() * 6, vr: Math.random() * 8 - 4, gravity: frame === 3 ? -2 : 40, drag: 1.4, frame, r: col.r, g: col.g, b: col.b, tumble: frame === 0 || frame === 3 ? 0 : 0.5 }); } };
    const WHITE = new THREE.Color(1, 1, 1), YARN = new THREE.Color(0.82, 0.14, 0.24), OCHRE = new THREE.Color(0.9, 0.6, 0.15);

    // --- cold cheeks, the cuff's shadow
    const paint = new FacePaint(`vec3 extra(vec3 col, vec3 skin, vec2 uv, vec4 make, vec3 n, float amount){ float up=smoothstep(0.1,0.9,n.y), s=smoothstep(0.35,1.0,1.0-abs(n.z)); return col+(vec3(0.10,0.15,0.24)*s+vec3(0.05,0.07,0.10)*up)*(0.25+luma(skin))*amount; }`);
    paint.shadeTop(0.12, 0.6);
    for (const [i, s] of [[425, 1], [205, -1]] as const) { const [x, y] = paint.at(i), o = new Path2D(); o.ellipse(x + s * 14, y - 28, 66, 50, 0, 0, TAU); paint.soft(paint.make, o, 'rgba(226,60,66,0.20)', 26); }
    { const [x, y] = paint.at(4), o = new Path2D(); o.ellipse(x, y - 6, 36, 28, 0, 0, TAU); paint.soft(paint.make, o, 'rgba(226,60,66,0.20)', 16); }

    // --- the forest: snow on the ground with a track for each guest, pale trunks at the edges
    const tale = { uCount: { value: 0 }, uPuff: { value: 0 }, uDark: { value: 0 } };
    const forest = new Overlay(`vec2 q=vec2((uv.x-0.5)*uAspect,uv.y); float ha=0.5*uAspect, rise=1.0-uAmount;
      float edge=smoothstep(0.30,0.62,length((uv-vec2(0.5,0.52))*vec2(min(uAspect*1.7,1.0),0.85))); col=vec3(0.62,0.74,0.92); a=edge*0.30*uAmount;
      for(int i=0;i<2;i++){ float k=float(i), s=k<0.5?-1.0:1.0, c=s*(ha+0.012)+0.012*sin(q.y*3.0+k*2.0), w=(0.044-0.014*q.y)*mix(0.5,1.0,smoothstep(0.08,0.14,uFaceR)); vec2 d=vec2((q.x-c)*s,q.y); float m=smoothstep(w+0.003,w-0.001,abs(d.x)); float lit=clamp(0.5-d.x/w*0.6,0.0,1.0);
        float ridge=noise(vec2(d.x*150.0+3.0*noise(vec2(d.x*20.0,q.y*9.0)),q.y*11.0+k*9.0)); vec3 t=mix(vec3(0.13,0.11,0.17),vec3(0.46,0.36,0.36),lit)*(0.55+0.75*ridge); float sn=smoothstep(0.50,0.62,noise(vec2(q.y*9.0+k*5.0,d.x*30.0))*0.55+0.42*lit); t=mix(t,mix(vec3(0.55,0.65,0.90),vec3(0.88,0.93,1.0),lit),sn); lay(col,a,t,m*smoothstep(0.0,0.4,uAmount-0.25)); }
      for(int i=0;i<2;i++){ float k=float(i), s=k<0.5?-1.0:1.0, L=(k<0.5?0.15:0.13)*smoothstep(0.1,0.9,uAmount); vec2 d=(q-vec2(s*(ha+0.01),(k<0.5?0.965:0.935)))*vec2(-s,1.0); d.y+=0.8*d.x*d.x-0.05*d.x+0.004*sin(uTime*0.9+k)*d.x*8.0; float u=clamp(d.x/max(L,0.001),0.0,1.0), on=step(-0.02,d.x)*step(d.x,L);
        for(int m=0;m<3;m++){ float n=float(m), u0=0.28+0.27*n; vec2 e=d; u=clamp(d.x/max(L,0.001),0.0,1.0); on=step(-0.02,d.x)*step(d.x,L); float th=0.0052*(1.0-u)+0.0006; if(m>0){ e=d-vec2(L*u0,0.0); e=vec2(e.x*0.86+e.y*0.5*(m==1?1.0:-1.0),e.y*0.86-e.x*0.5*(m==1?1.0:-1.0)); float v=e.x/(L*0.30); if(v<0.0||v>1.0) continue; on=1.0; u=u0; th=0.0030*(1.0-v)+0.0005; }
          lay(col,a,vec3(0.20,0.15,0.20),smoothstep(th+0.0012,th-0.0006,abs(e.y))*on*uAmount); float top=(th*1.6+0.0035*(1.0-u))*(0.55+0.45*sin(d.x*130.0+k*4.0+n)*sin(d.x*57.0)); lay(col,a,mix(vec3(0.70,0.80,0.98),vec3(1.0),smoothstep(0.0,0.008,e.y)),smoothstep(th*0.2,th*0.6,e.y)*smoothstep(th+top+0.0012,th+top-0.0006,e.y)*on*uAmount); } }
      float hB=0.138+0.014*sin(q.x*8.0+1.3)+0.006*sin(q.x*21.0)-0.22*rise, hA=0.050+0.012*sin(q.x*6.0+3.6)-0.22*rise;
      lay(col,a,mix(vec3(0.46,0.56,0.84),vec3(0.88,0.93,1.0),smoothstep(-0.10,0.0,q.y-hB)),smoothstep(0.004,-0.002,q.y-hB));
      // every guest leaves its own track on the way in
      for(int i=0;i<7;i++){ float k=float(i); if(k<uCount){ float s=mod(k,2.0)<0.5?-1.0:1.0, sp=0.034+0.0075*k, big=0.0030+0.0012*k, far=(ha+0.02)*(1.0-smoothstep(0.0,1.0,uCount-k)); float x=q.x*s+0.01*k, cell=floor(x/sp), side=mod(cell,2.0)-0.5; vec2 e=vec2((fract(x/sp)-0.5)*sp,q.y-(hB-0.020-0.0105*mod(k*3.0,7.0)-side*big*1.5)); float in1=step(max(0.03,far),(cell+0.5)*sp);
        float pd=length(e/vec2(big,big*0.62)), toe=min(length((e+vec2(big*1.25,-big*0.42))/(big*0.34)),min(length((e+vec2(big*1.45,0.0))/(big*0.36)),length((e+vec2(big*1.25,big*0.42))/(big*0.34)))); float pr=max(smoothstep(1.15,0.75,pd),k>1.5?smoothstep(1.2,0.7,toe):0.0)*in1; lay(col,a,vec3(0.32,0.42,0.72),pr*0.62); lay(col,a,vec3(1.0),smoothstep(0.5,0.0,abs(pd-1.25))*step(0.0,-e.y)*0.30*in1); } }
      float g=q.y-hA; lay(col,a,mix(vec3(0.46,0.56,0.86),vec3(0.97,0.98,1.0),smoothstep(-0.07,0.003,g))+vec3(0.4,0.45,0.5)*step(0.955,hash21(floor(q*130.0)))*smoothstep(0.16,0.05,length(fract(q*130.0)-0.5))*(0.5+0.5*sin(uTime*2.2+q.x*80.0)),smoothstep(0.003,-0.002,g));
      lay(col,a,vec3(1.0,0.80,0.62),0.16*uAmount*exp(-4.0*length((uv-vec2(0.98,0.95))*vec2(uAspect,1.0))));
      float pf=uPuff; if(pf>0.01){ float r=length(p-vec2(0.0,uFaceR*1.1)); float n=fbm(p*7.0+vec2(uTime*0.6,-uTime)); lay(col,a,vec3(0.96,0.98,1.0),pf*smoothstep(0.85,0.2,abs(r-(1.0-pf)*0.55)/0.30+0.9*(1.0-n)*1.1)*smoothstep(uFaceR*0.55,uFaceR*1.25,length(p*vec2(1.0,0.82)))*0.95); }`,
      { uniforms: tale, head: 'uniform float uCount,uPuff,uDark; void lay(inout vec3 c,inout float a,vec3 k,float m){ float n=m+a*(1.0-m); c=(k*m+c*a*(1.0-m))/max(n,1e-4); a=n; }' });

    // --- the tale
    const wob = new Wobble(1.7, 0.3, 0.7), open = new Spring(0, 2.6, 0.34), hole = new Spring(0, 3.0, 0.35), flop = new Spring(0, 1.3, 0.34), fat = new Spring(0, 3.6, 0.3), thumbS = new Spring(0, 3.2, 0.32), hopS = new Spring(0, 3.4, 0.3), snout = new Spring(0, 5, 0.4), kick = Array.from({ length: BULGES }, () => new Spring(0, 3.2, 0.25));
    /** 1 when the faces are small, so people stand side by side: guests then drop in from above, not across the neighbour's face. */
    let group = 0, high = 20; let snug = 1, coming = 0, inside = 0, wait = 0, cool = 0, want = 0, full = 0, held = 0, sniff = -1, after = -1, was = 0, gx = 0, gy = 0, warm = 0;
    const reset = () => { coming = inside = 0; wait = 0.55; cool = want = full = held = 0; sniff = after = -1; for (const g of guests) { g.mode = 'out'; g.spin = 0; } for (const s of [open, hole, flop, fat, thumbS, hopS, snout, ...kick]) s.x = s.v = 0; };
    const seatOf = (who: Who, n: number): Seat => SEATS[Math.min(7, n)][who] ?? [0, 0, 0, 0];
    /** Close to the camera there is little room above: the mitten sits lower. */
    const lowY = (y: number) => (y > 9 ? 9 + (y - 9) * uni.uLow.value : y);
    /** Height and half-axes of the mitten's edge. */
    const rim = V(), rimAt = () => { const k = open.x; return rim.set(lerp(SHUT(0.95, 1), WIDE(0.88, 1), k) * 9.5, lowY(lerp(22.9, 18.2, k)), lerp(SHUT(0.95, 1) * SHUT(0.95, 3), WIDE(0.88, 1), k) * 9.0); };
    const enter = (pop0 = false) => { const g = guests[coming]; g.mode = pop0 ? 'in' : 'hop'; g.q = 0; g.side = coming % 2 ? 1 : -1; g.v.set(0, 0, 0); g.spin = 0; g.pawK = 0; coming++; const t = seatOf(g.who, coming); if (pop0) { g.s[0].x = t[0]; g.s[1].x = t[1] - 5; g.s[2].x = t[2]; g.s.forEach((s) => (s.v = 0)); inside = coming; } g.from.set(g.side * lerp(27, 8, group), lerp(g.who === 'bear' ? 16 : 7, 46, group), lerp(-3, -8, group)); };
    const land = (g: Guest, f: { quat: THREE.Quaternion }) => {
      const t = seatOf(g.who, coming); rimAt(); g.mode = 'in'; g.s[0].x = g.p.x; g.s[1].x = g.p.y - rim.y; g.s[2].x = g.p.z; g.s[0].v = (t[0] - g.p.x) * 4; g.s[1].v = -26; g.s[2].v = 0; g.sq.v = -7; inside = coming; const big = 0.5 + 0.13 * inside;
      for (const o of guests) if (o !== g && o.mode === 'in') { o.s[1].kick(7 + 7 * big * rnd()); o.s[0].kick(Math.sign(o.s[0].x - t[0] || 1) * 9 * big); o.sq.kick(4); o.lean.kick((rnd() - 0.5) * 5); o.ear.forEach((e) => e.kick(5)); }
      fat.kick(2.4 * big); hopS.kick(-7 * big); kick.forEach((s) => s.kick((rnd() - 0.2) * 16 * big)); throwAt(P.set(g.p.x, rim.y, 4), 10 + 2 * inside, 0, WHITE, 0.8, 0.9, f); if (g.who === 'frog') void 0;
    };
    const boom = (f: { quat: THREE.Quaternion }) => {
      rimAt(); guests.forEach((g, i) => { if (g.mode === 'out') return; const a = [-0.55, -1.25, 0.08, 1.15, -0.95, 0.7, 0.25][i]; if (g.who === 'bear') g.p.set(0, rim.y + 1, -2); g.v.set(Math.sin(a) * 44, Math.min(34 + 24 * Math.cos(a) + (g.who === 'bear' ? 12 : 0), Math.sqrt(124 * Math.max(5, high - Math.max(0, g.p.y - rim.y) + 1 + 2 * Math.cos(a)))), [26, 14, -8, 12, 6, 2, -6][i]); g.mode = 'fly'; g.q = 0; g.side = i % 2 ? 1 : -1; });
      P.set(0, rim.y, 2); throwAt(P, 46, 0, WHITE, 2.0, 1.5, f, Q.set(0, 26, 8)); throwAt(P, 12, 3, WHITE, 1.1, 4.5, f, Q.set(0, 12, 4)); throwAt(P, 14, 1, YARN, 1.7, 1.7, f, Q.set(0, 20, 6)); throwAt(P, 8, 2, OCHRE, 1.6, 1.6, f, Q.set(0, 20, 6)); P.set(0, 14.5, 9); throwAt(P, 12, 0, WHITE, 1.2, 1.2, f, Q.set(0, -6, 26));
      tale.uPuff.value = 1; after = 0; sniff = -1; full = 0; coming = inside = 0; fat.x = 0.5; fat.v = -9; flop.kick(9); hopS.kick(-16); kick.forEach((s) => { s.x = 0; s.v = 0; });
    };

    return {
      head, air, paint, overlays: [forest],
      grade: { exposure: 0.98, contrast: 1.08, saturation: 1.05, shadows: '#1b2a5c', highlights: '#fff4e6', toning: 0.20, vignette: 0.30, vignetteColor: '#6f86b8', bloom: 0.25 },
      update(f, dt, t, reveal, beat) {
        const x = f.expr; if (was <= 0.001 || reveal <= 0.001) reset(); was = reveal; wob.step(f, dt);
        const arrive = pop(reveal, 0, 0.5, 1.5), live = reveal > 0.55; hat.visible = reveal > 0.004;
        // who comes next: one with every surprise, one by itself every few beats, all at once when the mouth stays open
        if (live) {
          cool -= dt; wait -= dt; held = x.mouthOpen > 0.45 ? held + dt : 0; if (after < 0 && inside > 0) { if (f.on.mouthOpen || f.on.browUp || f.on.wink || f.on.smile) want = Math.min(2, want + 1); }
          if (after >= 0) { after += dt; if (after > 1.35) { after = -1; wait = 0; } }
          else if (coming < 7) { const rush = held > 0.8; if (coming === 0 ? wait < 0 : cool < 0 && (want > 0 || rush || wait < 0)) { enter(coming === 0); want = Math.max(0, want - 1); cool = rush ? 0.2 : 0.42; wait = 1.75; if (coming === 1) { flop.kick(-3); } } }
          else if (inside === 7) { full += dt; if (sniff < 0 && full > 0.5 && (x.mouthOpen > 0.45 || full > 9)) sniff = 0; if (sniff >= 0) { sniff += dt; if (sniff > 0.5) boom(f); } }
        }
        { const room = 0.6128 * -f.pos.z - f.pos.y, asp = (forest.material.uniforms.uAspect as THREE.IUniform<number>).value, half = (0.6128 * -f.pos.z * Math.min(asp, 1.78)) / Math.max(1, asp / 1.78); group = smooth01((0.6128 * -f.pos.z - 42) / 10) * (half > 60 ? 0 : 1); high = room - rimAt().y; const fast = t < 0.3 ? 40 : 4; uni.uLow.value = damp(uni.uLow.value, Math.max(0.72, Math.min(1, (room - 9) / 23)), fast, dt); snug = damp(snug, Math.max(0.6, Math.min(1, (room - lowY(18.4)) / 14.4)), fast, dt); }
        const near = sniff >= 0 ? smooth01(sniff / 0.45) : 0, crowd = inside / 7;
        // the wool gives way
        const flat = after >= 0 && after < 1.3 ? 1 : 0; open.step(flat ? 0.10 : OPEN[inside], dt); fat.step(near * 0.75, dt); flop.step(flat, dt); hopS.step(0, dt); thumbS.step(inside >= 4 ? 1 : 0, dt); const bearIn = guests[6].mode === 'in'; if (bearIn) guests[6].q += dt; hole.step(bearIn && guests[6].q > 0.16 ? 1 : 0, dt);
        const bx = wob.rz * 0.55 + 0.05 * Math.sin(beat.pos * Math.PI) * (1 - 0.4 * crowd) - f.roll * 0.10 + flop.x * 1.4, by = -wob.rx * 0.4 + flop.x * 0.25; uni.uBend.value.set(bx, by); uni.uFlat.value = clamp01(flop.x); uni.uOpen.value.set(clamp01(open.x * 0.985) + Math.max(0, open.x - 1) * 0.3, clamp01(thumbS.x)); uni.uSnow.value = damp(uni.uSnow.value, 1 - 0.75 * crowd, 3, dt);
        hat.scale.set(lerp(0.75, 1, clamp01(arrive)) + 0.018 * fat.x - 0.012 * hopS.x, clamp01(arrive * 1.0) * (1 + 0.02 * hopS.x + 0.012 * beat.pulse) + Math.max(0, arrive - 1) * 0.5, lerp(0.75, 1, clamp01(arrive)) + 0.018 * fat.x); hat.position.y = 6 * (1 - hat.scale.y) + (1 - clamp01(arrive)) * 9; const swell = 0.10 * fat.x;
        // elbows, knees and noses push from inside, on the beat
        for (let i = 0; i < BULGES; i++) { const k = kick[i], a = [-0.95, 0.9, -0.42, 0.5, -1.5, 1.45, 0.1][i], v = [0.36, 0.45, 0.55, 0.28, 0.5, 0.62, 0.7][i], on = Math.floor(beat.pos + i * 0.5) % 4 === i % 4 && beat.phase < 0.12; if (on && inside > 1) k.kick((2.0 + 7 * crowd) * (0.5 + 0.5 * Math.random()) * dt * 60 * 0.35); k.step(inside > 1 ? 0.30 * crowd : 0, dt); wool(a, v, clamp01(open.x), P); bulge[i].set(P.x, lowY(P.y), P.z, Math.max(-0.5, Math.min(2.1, k.x * 1.25 + swell * 6 * (i % 2 ? 1 : 0.6))) * (flat ? 0 : 1)); }

        // where the person looks: from the irises inside the lids
        mark(f, P, 473); mark(f, Q, 263, 362); let lx = (P.x - Q.x) / 1.4; let ly = P.y - Q.y; mark(f, P, 468); mark(f, Q, 33, 133); lx = (lx + (P.x - Q.x) / 1.4) / 2; ly = (ly + P.y - Q.y) / 2; if (!Number.isFinite(lx + ly)) lx = ly = 0; gx = damp(gx, Math.max(-1, Math.min(1, lx * 1.6)), 10, dt); gy = damp(gy, Math.max(-1, Math.min(1, ly * 2)), 10, dt);
        sway.value.set(wob.rz * 0.6, 0, -wob.rx * 0.3); rimAt(); const slide = Math.max(-1, Math.min(1, -f.roll * 1.6)) * 1.5;
        guests.forEach((g, i) => {
          const on = g.mode !== 'out' && reveal > 0.02; for (const m of g.mesh) { m.visible = on; const cut = m.geometry.userData.cut as number; m.geometry.setDrawRange(0, g.mode === 'in' && cut && g.who !== 'hare' ? cut : Infinity); const ig = m.geometry as THREE.InstancedBufferGeometry; if (ig.isInstancedBufferGeometry) { ig.instanceCount = g.mode === 'fly' ? 3 : ig.attributes.aS.count; (m.material as THREE.ShaderMaterial).uniforms.uFew.value = g.mode === 'fly' ? 1 : 0; } } if (!on) return;
          const j = g.b.rig.j, hd = j.head, seat = seatOf(g.who, g.mode === 'hop' ? coming : inside), bear = g.who === 'bear', inThumb = g.who === 'frog' && inside >= 4, sg = lerp(1, snug, smooth01((crowd - 0.5) * 3)); let size = SIZE[g.who] * (bear ? 1 : sg), tilt = 0, wide = clamp01(x.browUp * 0.9 + x.eyesWide * 0.6 + near * 0.9), yell = 0, bodyK = 1;
          if (g.mode === 'hop') {
            // in from the side, over the edge
            const T = bear ? 0.86 : 0.62; g.q += dt / T; const q = Math.min(1, g.q), ty = rim.y + seat[1] + (bear ? 9 : 4.5); g.p.set(lerp(g.from.x, seat[0], smooth01(q * 0.9) / smooth01(0.9)), lerp(g.from.y, ty, q) + (bear ? 11 : 9) * 4 * q * (1 - q) * 0.62, lerp(g.from.z, seat[2], q)); tilt = -g.side * (1 - q) * 2.2; yell = 1; wide = 1; g.lean.x = tilt; g.lean.v = 0; size *= lerp(0.75, 1, smooth01(q * 2)); if (g.q >= 1) land(g, f);
          } else if (g.mode === 'fly') {
            g.q += dt; g.v.y -= 62 * dt; g.p.addScaledVector(g.v, dt); g.spin += g.side * dt * 9; tilt = g.spin; yell = 1; wide = 1; size *= smooth01((1.25 - g.q) / 0.3); if (g.q > 1.25) { g.mode = 'out'; for (const m of g.mesh) m.visible = false; return; }
          } else {
            const hop = Math.sin(beat.pos * Math.PI + i * 2.2), up = Math.max(0, hop) * (0.35 + 0.35 * beat.pulse) * (1 - near), lay = (0.4 + 0.6 * crowd) * slide;
            if (inThumb) { g.q += dt; } else g.q = bear ? g.q : 0;
            g.p.set(g.s[0].step(seat[0] * (0.5 + 0.5 * sg) + lay + 0.35 * hop * (0.5 + crowd), dt), g.s[1].step(seat[1] * sg + up + near * 0.8, dt), g.s[2].step(seat[2], dt)); tilt = g.lean.step(seat[3] + hop * 0.07 - lay * 0.10, dt);
            if (bear) { wool(0, HOLE.y / ROWS, clamp01(open.x), P); P.y = lowY(P.y); snout.step(clamp01(hole.x) + near * 0.35 + 0.05 * beat.pulse, dt); g.p.set(0.25 * hop + slide * 0.2, P.y + 0.75 + near * 0.25, P.z - 9.4 + 4.4 * Math.min(1.5, snout.x)); tilt = 0.05 * hop - 0.03; bodyK = 0.4; if (near > 0) yell = near * (0.5 + 0.5 * Math.sin(sniff * 40)) * 0.5; }
            else if (inThumb) { const k = g.q; if (k < 0.24) { g.p.set(lerp(seatOf('frog', 3)[0], -4, k / 0.24), rim.y - k * 26, 0.5); size *= 1 - k * 1.5; } else { const u = pop((k - 0.24) / 0.5, 0, 1, 2.6); g.p.set(TIP.x - 0.9 * open.x + 0.12 * hop, lowY(TIP.y) - 3.4 + u * 4.5 + up * 0.7, TIP.z - 0.8); if (k - dt < 0.24) { thumbS.kick(8); throwAt(P.set(TIP.x, lowY(TIP.y), TIP.z + 1), 7, 0, WHITE, 0.7, 0.9, f); } if (k < 0.6) wide = yell = 1; } tilt = 0.12 + hop * 0.08 - wob.rz * 0.3; bodyK = 0.55; size *= 0.92; }
            else g.p.y += rim.y;
            if (!inThumb && !bear) tilt -= bend(g.p, bx, by); else if (inThumb) { const a = bx * 0.12; g.p.x += (g.p.y - BEND_Y) * a * 0.5; }
          }
          // face: they do what you do, each a little later than the one before
          g.jaw = damp(g.jaw, Math.max(yell, x.mouthOpen * (bear ? 0.8 : 1), (0.5 + 0.5 * x.smile) * 0.30 * beat.pulse * (Math.floor(beat.pos) % 3 === i % 3 ? 1 : 0)), 26 - i * 2.2, dt); const jw = clamp01(g.jaw), frog = g.who === 'frog';
          g.lookAt -= dt; if (g.lookAt < 0) { g.lookAt = 0.8 + Math.random() * 2; g.to.set((Math.random() - 0.5) * 0.9, (Math.random() - 0.5) * 0.4); } const newcomer = guests[coming - 1]; if (newcomer && newcomer !== g && newcomer.mode === 'hop') g.to.set(Math.max(-1, Math.min(1, (newcomer.p.x - g.p.x) * 0.09)), Math.max(-0.3, Math.min(0.9, (newcomer.p.y - g.p.y) * 0.07))); else if (near > 0) g.to.set(-g.p.x * 0.06, -0.8);
          const follow = near > 0 ? 0 : 0.8; g.look.x = damp(g.look.x, g.to.x * 0.55 + gx * follow, 9, dt); g.look.y = damp(g.look.y, g.to.y * 0.55 + gy * follow, 9, dt);
          const sq = g.sq.step(g.mode === 'in' && !bear ? -0.5 * crowd : 0, dt) * 0.10 - 0.035 * beat.pulse; hd.position.copy(g.p); hd.scale.set(size * (1 + sq * 0.8), size * (1 - sq), size); hd.rotation.set(-g.look.y * 0.22 + (g.mode === 'in' ? 0.05 - f.pitch * 0.25 - 0.10 * jw : 0) - (bear ? 0.05 + near * 0.32 : 0), g.look.x * 0.42 + f.yaw * 0.10 - (bear ? 0 : g.p.x * 0.018), tilt, 'ZYX');
          j.body.scale.setScalar(bodyK); g.blinkAt -= dt; if (g.blinkAt < -0.15) g.blinkAt = 1.2 + Math.random() * 3; const own1 = g.blinkAt < 0 ? Math.sin((-g.blinkAt / 0.15) * Math.PI) : 0, happy = clamp01(x.smile * 0.9 + x.kiss * 0.3), cross = clamp01(x.browDown + x.frown * 0.6);
          for (const [n, s] of [['L', 1], ['R', -1]] as const) {
            const mine = s > 0 ? x.blinkL : x.blinkR, tight = bear && near > 0.3 ? 1 : 0, shut = clamp01(Math.max(own1, smooth01(mine * 1.25), tight)), base = g.who === 'fox' ? 34 : g.who === 'wolf' ? 36 : g.who === 'mouse' ? 54 : 46, e = lerp(base + 34 * wide - 20 * cross - 10 * happy, -26, shut);
            j['l' + n].rotation.set((-(e + 10) * Math.PI) / 180, 0, s * (-0.30 * cross + 0.12 * wide), 'ZXY'); j['u' + n].rotation.set(-0.45 * happy * (1 - shut) - 0.05, 0, 0); j['e' + n].rotation.set(-g.look.y * 0.30, g.look.x * 0.50, 0, 'YXZ'); if (g.b.rig.ids['b' + n] !== undefined && !frog) { j['b' + n].position.y = j['b' + n].userData.home.y + 0.42 * wide * SPECS[g.who as Exclude<Who, 'frog'>].eye.r - 0.18 * cross; j['b' + n].rotation.z = s * (0.35 * cross - 0.15 * wide); }
            const er = g.ear[s > 0 ? 0 : 1].step(0.18 * wide - 0.5 * cross - (g.mode === 'hop' ? 0.5 : 0) + 0.12 * beat.pulse * (Math.floor(beat.pos + (s > 0 ? 0 : 1)) % 2 ? 1 : -0.4) + (g.who === 'hare' && s > 0 ? -0.22 : 0), dt); j['a' + n].rotation.set(wob.rx * 0.5 - 0.1 * er, 0, -s * (g.who === 'hare' ? 0.10 - er * 0.35 : -er * 0.55) + wob.rz * 0.5);
            if (g.who === 'hare') j['t' + n].rotation.set(0.10 + 0.25 * cross + (s > 0 ? 0.95 - 0.9 * wide : 0.10) + 0.55 * crowd * (1 - wide) + wob.rx, 0, wob.rz * 0.9 - s * (s > 0 ? 0.35 : 0.1) * (1 - wide));
            // paws hold on to the edge
            const pw = j['p' + n]; if (g.mode === 'in') g.pawK = damp(g.pawK, 1, 5, dt); else g.pawK = 0;
            if (g.mode !== 'in') { pw.position.set(s * (SPECS[(frog ? 'fox' : g.who) as Exclude<Who, 'frog'>].body[0] * 1.15), -SPECS[(frog ? 'fox' : g.who) as Exclude<Who, 'frog'>].R[1] * 1.15, 1.2).applyEuler(hd.rotation).multiplyScalar(size).add(g.p); pw.rotation.set(-1.2, 0, tilt + s * (1.6 + 0.5 * Math.sin(t * 24 + i))); pw.scale.setScalar(size); }
            else if (bear) { const k = smooth01((g.q - 0.5) / 0.16), over = pop((g.q - 0.5) / 0.4, 0, 1, 2); if (s > 0) { P.set(-2.5, rim.y + 0.35 + 3 * (1 - k), 0); P.z = -2.2 + rim.z * Math.sqrt(Math.max(0, 1 - (P.x / rim.x) ** 2)) * 1.02 + 0.6; bend(P, bx, by); pw.position.copy(P); pw.rotation.set(0.25 - (1 - k) * 1.2, -0.15, 0.08 + 0.06 * hopWave(beat.pos, i)); pw.scale.setScalar(Math.max(0.0001, over)); if (g.q > 0.62 && g.q - dt <= 0.62) { hopS.kick(-6); fat.kick(2); } } else pw.scale.setScalar(0.0001); }
            else if (inThumb) { pw.position.set(TIP.x - 0.9 * open.x + s * 1.35, lowY(TIP.y) - 0.1, TIP.z + 2.0); pw.rotation.set(0.15, s * 0.3, 0.1 * s); pw.scale.setScalar(g.q > 0.5 ? 0.9 : 0.0001); }
            else if ((inside > 3 && g.who === 'mouse') || (inside > 5 && g.who === 'hare')) { const mo = g.who === 'mouse' ? 1 : 0; pw.position.set(s * (mo ? 1.15 : 2.5), mo ? -1.75 : -2.5, mo ? 1.5 : 1.7).multiplyScalar(size).applyEuler(E.set(0, 0, tilt)).add(g.p); pw.rotation.set(0.5, 0, tilt + s * 0.2); pw.scale.setScalar(size * g.pawK); }
            else { const reach = SPECS[(frog ? 'fox' : g.who) as Exclude<Who, 'frog'>].R[0] * (g.who === 'mouse' ? 0.75 : 0.72); P.set(g.s[0].x + s * reach, 0, 0); const d = Math.sqrt(Math.max(0, 1 - (P.x / rim.x) ** 2)), front = -2.2 + rim.z * d; P.y = rim.y + 0.15; P.z = front + 0.25; const okay = d > 0.05 && (g.who !== 'hare' || inside === 5) && front - g.s[2].x < 9.5 ? 1 : 0; bend(P, bx, by); pw.position.copy(P); pw.rotation.set(0.35, P.x * 0.06, tilt * 0.4); pw.scale.setScalar(Math.max(0.0001, okay * g.pawK * size * (g.who === 'mouse' ? 1.15 : 1))); }
          }
          // mouths
          if (frog) { j.jaw.rotation.x = 0.55 * jw; j.maw.rotation.x = 0.30 * jw; const puff = Math.max(0, Math.sin(beat.pos * Math.PI * 0.5 + 0.4)) ** 3; j.sac.scale.set(1 + 0.35 * puff * (1 - jw), 1 + 0.5 * puff * (1 - jw), 1 + 0.35 * puff * (1 - jw)); }
          else { const mo = SPECS[g.who as Exclude<Who, 'frog'>].mouth; j.maw.scale.set(0.55 + 0.45 * jw, Math.max(0.02, jw), 0.6 + 0.4 * jw); j.jaw.position.y = j.jaw.userData.home.y - jw * mo.h * 0.92; j.jaw.position.z = j.jaw.userData.home.z - jw * 0.12; j.jaw.rotation.x = 0.25 * jw; const tw = bear ? near * 0.12 * Math.sin(t * 60) + 0.05 * Math.sin(t * 9) : g.who === 'mouse' || g.who === 'hare' ? 0.10 * Math.sin(t * 22 + i) * (Math.sin(t * 1.3 + i) > 0 ? 1 : 0) : 0; j.snout.scale.set(1 + tw * 0.6 + (bear ? near * 0.18 : 0), 1 + tw, 1); j.snout.position.y = j.snout.userData.home.y + tw * 0.4 + (g.who === 'boar' ? 0.10 * beat.pulse : 0); }
          g.b.rig.step();
        });

        // cuff, frayed edge of the bear's hole, loose end
        wool(0, HOLE.y / ROWS, clamp01(open.x), P); P.y = lowY(P.y); const hr = Math.max(0, hole.x) * 2.75; uni.uHole.value.set(hr > 0.05 ? hr : 0, 0, 0); tr.j.hole.position.set(P.x, P.y, P.z + 0.10 + 0.4 * fat.x); tr.j.hole.scale.set(Math.max(0.0001, hr * 1.10), Math.max(0.0001, hr * 1.02 * lerp(1, uni.uLow.value, 0.7)), hr > 0.05 ? 2.4 : 0.0001); if (hole.x > 0.35 && hole.v > 0 && warm < 0.5) { warm = 1; throwAt(P.set(0, 14.6, 9.5), 16, 1, OCHRE, 1.2, 1.5, f, Q.set(0, 6, 14)); } if (hole.x < 0.1) warm = 0;
        P.set(lerp(0.2, 9.4, open.x), lowY(lerp(22.9, 17.6, open.x)), lerp(0.2, 4.4, open.x)); bend(P, bx, by); tr.j.end.position.copy(P); tr.j.end.rotation.set(-0.35 + wob.rx * 1.4, 0, lerp(0.75, 0.10, clamp01(open.x)) + wob.rz * 1.8 + 0.10 * Math.sin(t * 2.1)); tr.j.end.scale.setScalar(lerp(0.55, 1, clamp01(open.x))); tr.j.cuff.scale.set(1 + 0.02 * beat.pulse, 1, 1 + 0.02 * beat.pulse); tr.step();

        tale.uCount.value = damp(tale.uCount.value, coming, 6, dt); tale.uPuff.value = Math.max(0, tale.uPuff.value - dt * 1.7);
        snow.stream(20 * detail * reveal, dt, () => { const close = Math.random() < 0.2, sx = close ? (Math.random() < 0.5 ? -1 : 1) * (12 + Math.random() * 7) : (Math.random() - 0.5) * 60; return { x: sx, y: 30 + Math.random() * 6, z: close ? 8 + Math.random() * 6 : -10 - Math.random() * 22, vy: -7 - Math.random() * 6, life: 5 + Math.random() * 2, s0: close ? 1 + Math.random() * 0.8 : 0.7 + Math.random(), s1: 0.8, frame: 0, sway: 5, a: close ? 0.8 : 0.95 }; });
        snow.opacity = reveal; burst.opacity = clamp01(reveal * 1.5); snow.update(dt); burst.update(dt);
      },
      dispose() { for (const g of [head, air]) g.traverse((o) => { const q = o as THREE.Mesh; q.geometry?.dispose(); (q.material as THREE.Material | undefined)?.dispose(); }); snow.dispose(); burst.dispose(); paint.dispose(); forest.dispose(); },
    };
  },
};
const hopWave = (pos: number, i: number) => Math.sin(pos * Math.PI + i * 2.2);
export default def;
