import { THREE, V, mat, put, tint, taperTube, headShell, onHead, warp, canvasTexture, Particles, FacePaint, Overlay, mark, faceTriangles, pop, Spring, Wobble, fuzz, patch, clamp01, smooth01, damp, lerp, noise3, TAU, LIPS, type VibeDef, type Face } from '../kit/index.ts';

/** Bath Time: a chubby rubber duck in a crown of foam on a shower cap, a foam beard, soap bubbles and steam. */

const pics = new Map<string, THREE.Texture>();
/** Pictures are drawn once and shared by all instances. */
const pic = (id: string, make: () => THREE.Texture) => { let t = pics.get(id); if (!t) pics.set(id, (t = make())); return t; };
const free = (groups: THREE.Group[]) => { for (const g of groups) g.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); (m.material as THREE.Material | undefined)?.dispose(); }); };

// ---------------------------------------------------------------- foam and bubbles
// Each bubble is one square that the shader turns into a round ball with its own depth, so hundreds of them merge into foam in one draw call.
const FOAM_V = `
  attribute vec3 aC; attribute vec4 aB; attribute vec3 aO; varying vec2 vQ; varying vec3 vC; varying vec4 vB; varying vec3 vO,vX,vY,vZ;
  void main(){ vec4 c=modelViewMatrix*vec4(aC,1.0); float r=aB.x*length(modelViewMatrix[0].xyz); vZ=normalize(-c.xyz); vX=normalize(cross(vec3(0.0,1.0,0.0),vZ)); vY=cross(vZ,vX);
    vQ=position.xy*1.02; vC=c.xyz; vB=vec4(r,aB.yzw); vO=normalize((modelViewMatrix*vec4(aO,0.0)).xyz+vec3(0.0,0.0,1e-4)); gl_Position=r<0.004?vec4(2.0,2.0,2.0,1.0):projectionMatrix*vec4(c.xyz+(vX*vQ.x+vY*vQ.y)*r,1.0); }`;
const FOAM_F = `
  struct DirL{ vec3 direction; vec3 color; }; uniform DirL directionalLights[NUM_DIR_LIGHTS]; struct HemiL{ vec3 direction; vec3 skyColor; vec3 groundColor; }; uniform HemiL hemisphereLights[NUM_HEMI_LIGHTS];
  uniform mat4 projectionMatrix; uniform sampler2D uMicro; uniform float uT,uFade; varying vec2 vQ; varying vec3 vC; varying vec4 vB; varying vec3 vO,vX,vY,vZ;
  vec3 light(vec3 n,float wrap){ vec3 l=vec3(0.0); for(int i=0;i<NUM_DIR_LIGHTS;i++){ float d=dot(n,directionalLights[i].direction); l+=directionalLights[i].color*pow(max(0.0,(d+wrap)/(1.0+wrap)),1.5); }
    for(int i=0;i<NUM_HEMI_LIGHTS;i++) l+=mix(hemisphereLights[i].groundColor,hemisphereLights[i].skyColor*1.5,0.5+0.5*dot(n,hemisphereLights[i].direction)); return l*0.318; }
  vec3 srgb(vec3 c){ c=max(c,0.0); return mix(c*12.92,1.055*pow(c,vec3(0.4167))-0.055,step(0.0031308,c)); }
  void main(){ float d=length(vQ),aa=fwidth(d); if(d>1.0) discard; float nz=sqrt(max(0.0,1.0-d*d)); vec3 n=vX*vQ.x+vY*vQ.y+vZ*nz; float seed=vB.w; vec3 col; float a;
    vec4 cp=projectionMatrix*vec4(vC+n*vB.x,1.0); gl_FragDepth=clamp(cp.z/cp.w*0.5+0.5,0.0,1.0);
    float edge=1.0-smoothstep(1.0-1.6*aa,1.0,d);
    if(vB.y<0.5){ // soft white foam: tiny cells on a round ball that leans on its neighbours
      vec2 mu=vQ/(1.0+nz)*clamp(vB.x*0.34,0.05,0.6)+vec2(seed,seed*1.73); vec3 m=texture2D(uMicro,mu).rgb*0.55+texture2D(uMicro,mu*2.3+0.31).rgb*0.45; vec2 t=m.rg*2.0-1.0;
      vec3 N=normalize(mix(n,vO,0.42)+(vX*t.x+vY*t.y)*0.46); float ao=vB.z*(0.74+0.30*m.b)*mix(0.70,1.0,smoothstep(0.0,0.6,nz));
      vec3 L=light(N,0.75)+0.05; col=mix(vec3(0.46,0.70,0.84),vec3(1.0,0.995,0.985),smoothstep(0.15,0.90,ao))*(1.0-exp(-1.9*L*mix(0.55,1.04,ao)));
      col*=1.0+0.07*cos(6.2832*(m.b*1.3+seed*3.0+vec3(0.0,0.33,0.67))); vec3 h=normalize(directionalLights[0].direction+vZ); col+=directionalLights[0].color*pow(max(0.0,dot(N,h)),48.0)*0.10; col=srgb(col); a=edge;
    } else { // a soap film: colours of thin layers at the rim, a long soft highlight at the top, its upside-down picture below
      float f=1.0-nz,fr=pow(f,1.9),th=0.9*vQ.y+0.35*sin(3.0*vQ.x+uT*0.5+seed*9.0)+0.22*sin(5.5*vQ.y-uT*0.7+seed*20.0);
      vec3 ir=0.5+0.5*cos(6.2832*(th*0.62+f*1.25+seed+vec3(0.0,0.33,0.67))); float lum=clamp(dot(light(n,0.6),vec3(0.333))*1.1+0.12,0.0,1.25);
      col=mix(vec3(0.86,0.97,1.0),ir*1.25,0.72)*(fr*1.05+0.07)*lum; a=fr*0.40+0.045; if(vB.z<0.9){ col=mix(vec3(0.93,0.98,1.0),ir,0.42)*(0.30+0.75*fr)*min(1.1,lum+0.15); a=fr*0.50+0.30; }
      float an=atan(vQ.y,vQ.x)-2.25; float win=smoothstep(0.10,0.055,abs(d-0.72)*(1.0+abs(an)*0.9))*smoothstep(0.62,0.50,abs(an))+0.9*smoothstep(0.085,0.05,length(vec2(d-0.70,(an+0.86)*0.72)));
      float low=smoothstep(0.11,0.0,abs(d-0.80))*smoothstep(0.62,1.0,dot(vQ/max(d,1e-3),vec2(0.62,-0.78))); col+=(win*0.92+low*0.45)*min(1.0,lum+0.25)*vec3(1.0,0.99,0.95); a+=win*0.55+low*0.2;
      vec2 s=vQ-vec2(0.30,0.52); col+=smoothstep(0.09,0.0,length(s))*0.7*lum; col*=edge; a*=edge; gl_FragColor=vec4(col,a)*uFade; return; }
    gl_FragColor=vec4(col*a,a)*uFade; }`;
let microT: THREE.Texture | null = null;
/** Small cells of foam: slope in red and green, height in blue. */
function micro() {
  if (microT) return microT;
  const S = 256, H = new Float32Array(S * S);
  for (let i = 0; i < 700; i++) {
    const r = 4 + 11 * Math.random() ** 2.5, cx = Math.random() * S, cy = Math.random() * S, R = Math.ceil(r);
    for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) { const q = 1 - (x * x + y * y) / (r * r); if (q <= 0) continue; const k = (((Math.floor(cy) + y + S) % S) * S) + ((Math.floor(cx) + x + S) % S), h = Math.sqrt(q) * (0.45 + r * 0.035); if (h > H[k]) H[k] = h; }
  }
  const d = new ImageData(S, S); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const k = y * S + x, dx = H[y * S + ((x + 1) % S)] - H[y * S + ((x + S - 1) % S)], dy = H[((y + S - 1) % S) * S + x] - H[((y + 1) % S) * S + x]; d.data.set([128 - dx * 300, 128 - dy * 300, 255 * Math.min(1, H[k]), 255], k * 4); }
  return (microT = canvasTexture(S, S, (c) => c.putImageData(d, 0, 0), { linear: true, repeat: [1, 1] }));
}
class Foam {
  readonly mesh: THREE.Mesh; private g = new THREE.InstancedBufferGeometry(); private c: THREE.InstancedBufferAttribute; private b: THREE.InstancedBufferAttribute; private o: THREE.InstancedBufferAttribute;
  constructor(max: number, m: THREE.Material, order: number) {
    this.raw = new Float32Array(max * 11); this.key = new Float32Array(max);
    const q = new THREE.PlaneGeometry(2, 2); this.g.index = q.index; this.g.setAttribute('position', q.attributes.position); const at = (n: number) => new THREE.InstancedBufferAttribute(new Float32Array(max * n), n).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
    this.g.setAttribute('aC', (this.c = at(3))); this.g.setAttribute('aB', (this.b = at(4))); this.g.setAttribute('aO', (this.o = at(3))); this.g.instanceCount = 0;
    this.mesh = new THREE.Mesh(this.g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = order;
  }
  private raw: Float32Array; private key: Float32Array; private ord: number[] = [];
  set(i: number, x: number, y: number, z: number, r: number, film: number, shade: number, seed: number, ox: number, oy: number, oz: number) { const a = this.raw, k = i * 11; a[k] = x; a[k + 1] = y; a[k + 2] = z; a[k + 3] = r; a[k + 4] = film; a[k + 5] = shade; a[k + 6] = seed; a[k + 7] = ox; a[k + 8] = oy; a[k + 9] = oz; }
  /** Far ones first (m: the parent's matrix), films last, so that the soft edges lie over what is behind them. */
  flush(n: number, m?: THREE.Matrix4) {
    const { raw: a, key, ord } = this, e = m?.elements, ex = e ? e[2] : 0, ey = e ? e[6] : 0, ez = e ? e[10] : 1; ord.length = n;
    for (let i = 0; i < n; i++) { const k = i * 11; ord[i] = i; key[i] = a[k] * ex + a[k + 1] * ey + a[k + 2] * ez + a[k + 4] * 1000; } ord.sort(this.by);
    for (let j = 0; j < n; j++) { const k = ord[j] * 11; this.c.setXYZ(j, a[k], a[k + 1], a[k + 2]); this.b.setXYZW(j, a[k + 3], a[k + 4], a[k + 5], a[k + 6]); this.o.setXYZ(j, a[k + 7], a[k + 8], a[k + 9]); }
    this.g.instanceCount = n; this.c.needsUpdate = this.b.needsUpdate = this.o.needsUpdate = true; this.mesh.visible = n > 0;
  }
  private by = (i: number, j: number) => this.key[i] - this.key[j];
}

// ---------------------------------------------------------------- the duck
/** Round ball of 12 n x n triangles from a blown-up cube: even, seamless and quick to build. */
function blob(r: number, n: number) {
  const ids = new Map<number, number>(), pos: number[] = [], idx: number[] = [], k = n + 1, t = (i: number) => Math.tan(((i / n) * 2 - 1) * Math.PI * 0.25);
  const at = (c: number[]) => { const key = (c[0] * k + c[1]) * k + c[2]; let i = ids.get(key); if (i === undefined) { i = pos.length / 3; ids.set(key, i); const [x, y, z] = c.map(t), l = r / Math.hypot(x, y, z); pos.push(x * l, y * l, z * l); } return i; };
  for (let f = 0; f < 3; f++) for (const end of [0, n]) for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const c = (u: number, v: number) => { const a = [0, 0, 0]; a[f] = end; a[(f + 1) % 3] = u; a[(f + 2) % 3] = v; return at(a); }, [a, b, d, e] = [c(i, j), c(i + 1, j), c(i + 1, j + 1), c(i, j + 1)];
    if (end) idx.push(a, b, d, a, d, e); else idx.push(a, d, b, a, e, d);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const kept = new Map<string, THREE.BufferGeometry>();
/** Builds a shape once and hands each instance its own geometry over the same numbers. */
function keep(id: string, make: () => THREE.BufferGeometry) {
  let g = kept.get(id); if (!g) kept.set(id, (g = make())); const out = new THREE.BufferGeometry();
  for (const [k, a] of Object.entries(g.attributes)) out.setAttribute(k, new THREE.BufferAttribute(a.array as Float32Array, a.itemSize)); if (g.index) out.setIndex(new THREE.BufferAttribute(g.index.array, 1)); return out;
}
interface Part { g: THREE.BufferGeometry; part?: number; piv?: THREE.Vector3 }
/** Like merge(), but remembers for each vertex which moving part it belongs to and where that part turns. */
function join(parts: Part[]) {
  const pos: number[] = [], nor: number[] = [], col: number[] = [], tag: number[] = [], idx: number[] = [];
  for (const { g, part = 0, piv } of parts) {
    const b = pos.length / 3, n = g.attributes.position.count;
    for (let i = 0; i < n; i++) { for (const [a, out] of [[g.attributes.position, pos], [g.attributes.normal, nor], [g.attributes.color, col]] as const) out.push(a.getX(i), a.getY(i), a.getZ(i)); tag.push(piv?.x ?? 0, piv?.y ?? 0, piv?.z ?? 0, part); }
    if (g.index) for (let i = 0; i < g.index.count; i++) idx.push(g.index.getX(i) + b); else for (let i = 0; i < n; i++) idx.push(b + i);
  }
  const g = new THREE.BufferGeometry(), set = (k: string, a: number[], s: number) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, s));
  set('position', pos, 3); set('normal', nor, 3); set('color', col, 3); set('aPart', tag, 4); g.setIndex(idx); return g;
}
const NECK = V(0, 5.5, 0.9);
/** Body, neck and head as one blown-up rubber shape: rays from its middle to the surface of softly joined balls. Stands on y = 0, looks along +z. */
function duckGeometry() {
  const el = (x: number, y: number, z: number, a: number, b: number, c: number) => { const k0 = Math.hypot(x / a, y / b, z / c), k1 = Math.hypot(x / (a * a), y / (b * b), z / (c * c)); return k1 < 1e-6 ? -Math.min(a, b, c) : (k0 * (k0 - 1)) / k1; };
  const smin = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
  const wing = (x: number, y: number, z: number) => { const ax = Math.abs(x) - 4.75 - 0.16 * Math.max(0, -1.3 - z), dy = y - 4.1 - 0.10 * Math.max(0, -1.3 - z), dz = z + 1.3, c = Math.cos(0.42), s = Math.sin(0.42), u = dy * c + dz * s, w = -dy * s + dz * c; return el(ax, u, w, 1.05, 1.65 + 0.32 * clamp01(w / 2.5), 2.85); };
  const sdf = (x: number, y: number, z: number) => { let d = el(x, y - 3.4, z + 0.7, 4.75, 3.75, 5.5); d = smin(d, el(x, y - 3.5, z - 1.9, 3.9, 3.0, 3.3), 1.5); d = smin(d, el(x, y - 8.4, z - 1.7, 3.62, 3.25, 3.4), 1.7); d = smin(d, el(Math.abs(x) - 1.7, y - 7.5, z - 3.2, 1.75, 1.45, 1.6), 1.0); return smin(d, wing(x, y, z), 0.28); };
  const mid = V(0, 5.3, 0.3), d = V(), g = blob(1, 18);
  warp(g, (v) => { d.copy(v).normalize(); let t = 1; for (let i = 0; i < 40; i++) { const f = sdf(mid.x + d.x * t, mid.y + d.y * t, mid.z + d.z * t); t += Math.max(-f * 0.8, 0.012); if (f > -0.004) break; } v.copy(d).multiplyScalar(t).add(mid);
    const wd = wing(v.x, v.y, v.z); if (wd < 0.25) { const k = smooth01((0.25 - wd) / 0.3), q = Math.sin((v.z + 1.3) * 1.9 + (v.y - 4) * 1.25); v.x += Math.sign(v.x) * k * 0.18 * (q > 0 ? q : q * 0.4) * smooth01((0.6 - v.z) / 1.6); } if (v.y < 0.25) v.y = 0.25 - (0.25 - v.y) * 0.12; });
  const yel = new THREE.Color('#ffc80a'), hot = new THREE.Color('#ee7f04'), pale = new THREE.Color('#ffe03c'), blush = new THREE.Color('#ff8a3a');
  tint(g, (v, n) => { const c = yel.clone().lerp(pale, clamp01(n.y * 0.5 + (v.y - 5) * 0.05)).lerp(hot, smooth01((4.4 - v.y) / 4.6) * 0.85); const neck = Math.exp(-(((v.y - 5.75) / 0.7) ** 2)) * clamp01(n.z * 0.5 + 0.7); c.lerp(hot, neck * 0.42); const w = wing(v.x, v.y, v.z); c.lerp(hot, Math.exp(-(((w - 0.16) / 0.24) ** 2)) * 0.8); return c.lerp(blush, Math.exp(-((Math.hypot(Math.abs(v.x) - 2.55, v.y - 7.5) / 0.85) ** 2)) * (v.z > 2 ? 0.6 : 0)); });
  const parts: Part[] = [{ g }];
  const hit = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), ray = new THREE.Raycaster(), on = (x: number, y: number, out = 0) => { ray.set(V(x, y, 20), V(0, 0, -1)); return V(x, y, (ray.intersectObject(hit)[0]?.point.z ?? 4.8) + out); };
  // tail: one thick curl; a cowlick of two
  parts.push({ g: tint(taperTube([V(0, 3.4, -3.8), V(0, 4.9, -5.9), V(0, 6.9, -7.1), V(0, 8.4, -6.7), V(0, 8.7, -5.5), V(0, 7.9, -4.9)], (k) => (k > 0.94 ? Math.sqrt(Math.max(0, 1 - ((k - 0.94) / 0.06) ** 2)) : 1) * lerp(2.3, 0.8, Math.pow(k, 0.7)), 28, 12, 1.15), (v) => yel.clone().lerp(hot, clamp01((5.4 - v.y) / 2.4) * 0.6).lerp(pale, clamp01((v.y - 6) / 3) * 0.6)) });
  for (const [s, h, b] of [[1, 1, 0.9], [-1, 0.72, -0.7]]) parts.push({ g: tint(taperTube([V(s * 0.1, 11.0, 1.4), V(b * 0.35, 11.9 * 1, 1.2), V(b * 0.95, 11.9 + 0.85 * h, 1.1), V(b * 1.75, 11.9 + 0.55 * h, 1.3), V(b * 1.7, 11.75, 1.5)], (k) => (k > 0.9 ? Math.sqrt(Math.max(0, 1 - ((k - 0.9) / 0.1) ** 2)) : 1) * lerp(0.62, 0.26, k), 12, 8), (v) => yel.clone().lerp(hot, clamp01((11.7 - v.y) / 0.8) * 0.5)), part: 1 });
  // bill: a wide scoop with a smile, the lower half hinged
  const o1 = new THREE.Color('#ff6a08'), o2 = new THREE.Color('#d8430a'), o3 = new THREE.Color('#ff9130'), BY = 7.55, BZ = 4.75;
  const up = warp(blob(1, 9), (v) => { const f = Math.max(0, v.z), w = 2.2 + 0.4 * Math.sin(f * 2.4), lipY = v.y < 0 ? 0.2 : 1.05 - 0.4 * f; v.set(v.x * w, v.y * lipY + 0.40 * f * f - 0.1 * f + 0.62 * v.x * v.x * (1 - f * 0.4), v.z * 2.4); });
  parts.push({ g: put(tint(up, (v, n) => o1.clone().lerp(o3, clamp01(n.y * 0.7)).lerp(o2, clamp01(-n.y) * 0.7 + clamp01((0.5 - v.z) / 1.2) * 0.4)), 0, BY, BZ), part: 1 });
  for (const s of [-1, 1]) parts.push({ g: tint(put(blob(0.13, 2), s * 0.5, BY + 0.98, BZ + 1.05, 0.5, 0, 0, [1, 0.6, 1.5]), '#8f2f06'), part: 1 });
  const hinge = V(0, BY + 0.05, BZ + 0.1), low = warp(blob(1, 7), (v) => { const f = Math.max(0, v.z); v.set(v.x * 1.85, v.y * (v.y > 0 ? 0.06 : 0.5) + 0.22 * f * f + 0.55 * v.x * v.x, v.z * 2.0); });
  parts.push({ g: put(tint(low, (_, n) => (n.y > 0.6 ? new THREE.Color('#b02a2f') : o1.clone().lerp(o2, 0.35 + 0.4 * clamp01(-n.y)))), 0, BY - 0.12, BZ), part: 3, piv: hinge }, { g: tint(put(blob(1, 4), 0, BY - 0.1, BZ + 0.85, 0, 0, 0, [0.75, 0.16, 0.8]), '#ff8d86'), part: 3, piv: hinge });
  // eyes: painted white ovals, big pupils that look about, lids of the same rubber
  for (const s of [-1, 1]) {
    const e = on(s * 1.42, 9.35, -0.22), turn = s * 0.36; parts.push({ g: tint(put(blob(1, 6), e.x, e.y, e.z, -0.12, turn, 0, [0.98, 1.2, 0.42]), '#fffdf6'), part: 1 });
    const pp = V(e.x - s * 0.1, e.y - 0.04, e.z + 0.36); parts.push({ g: tint(put(blob(1, 5), pp.x, pp.y, pp.z, -0.1, turn * 0.8, 0, [0.58, 0.74, 0.2]), '#1d1420'), part: 4 }, { g: tint(put(blob(0.2, 3), pp.x + 0.18, pp.y + 0.28, pp.z + 0.15, 0, 0, 0, [1, 1.15, 0.5]), '#ffffff'), part: 4 }, { g: tint(put(blob(0.1, 2), pp.x - 0.18, pp.y - 0.26, pp.z + 0.16, 0, 0, 0, [1, 1, 0.5]), '#ffffff'), part: 4 });
    const lash = taperTube([V(e.x - 0.98, e.y - 0.55, e.z + 0.42), V(e.x - 0.5, e.y - 0.98, e.z + 0.60), V(e.x, e.y - 1.1, e.z + 0.62), V(e.x + 0.5, e.y - 0.98, e.z + 0.60), V(e.x + 0.98, e.y - 0.55, e.z + 0.42)], (k) => 0.05 + 0.08 * Math.sin(k * Math.PI), 10, 5); parts.push({ g: tint(lash, '#5a2206'), part: s > 0 ? 2 : 5, piv: V(e.x, e.y + 1.3, e.z) });
    parts.push({ g: tint(put(blob(1, 6), e.x, e.y, e.z + 0.03, -0.12, turn, 0, [1.08, 1.3, 0.66]), (v) => yel.clone().lerp(hot, clamp01((e.y - 0.4 - v.y) / 0.8) * 0.6)), part: s > 0 ? 2 : 5, piv: V(e.x, e.y + 1.3, e.z) });
  }
  // squeeze valve low on the flank
  ray.set(V(-20, 2.5, 2.3), V(1, 0, 0)); const vh = ray.intersectObject(hit)[0]?.point ?? V(-4, 2.5, 2.3), vn = V(-0.88, -0.1, 0.46).normalize(), vq = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), vn), vm = new THREE.Matrix4().compose(vh.clone().addScaledVector(vn, 0.02), vq, V(1, 1, 1));
  for (const [q, c] of [[new THREE.TorusGeometry(0.62, 0.16, 6, 18), '#ffe9b0'], [new THREE.CylinderGeometry(0.58, 0.58, 0.12, 20).rotateX(Math.PI / 2), '#f3c25e'], [new THREE.CylinderGeometry(0.17, 0.17, 0.18, 12).rotateX(Math.PI / 2).translate(0, 0, 0.03), '#4a2508'], [new THREE.TorusGeometry(0.3, 0.05, 4, 14).translate(0, 0, 0.07), '#c98d2a']] as const) parts.push({ g: tint(q.applyMatrix4(vm), c) });
  return join(parts);
}
const DUCK_GLSL = `attribute vec4 aPart; attribute vec3 aHead; attribute vec4 aState; attribute vec2 aLook; varying vec3 vObj; varying float vRub;
  mat3 turn(vec3 h){ float ca=cos(h.x),sa=sin(h.x),cb=cos(h.y),sb=sin(h.y),cc=cos(h.z),sc=sin(h.z); return mat3(ca,0.0,-sa, 0.0,1.0,0.0, sa,0.0,ca)*mat3(1.0,0.0,0.0, 0.0,cb,sb, 0.0,-sb,cb)*mat3(cc,sc,0.0, -sc,cc,0.0, 0.0,0.0,1.0); }
`;

/** A small towel wound into a turban: a thick roll round the head, a twisted top that leans back. Sits on the duck's crown. */
function turbanGeometry() {
  const a = new THREE.Color('#fff1ee'), b = new THREE.Color('#ff9d98'), sh = new THREE.Color('#e08a8c'), TW = 1.5;
  const top = warp(blob(1, 13), (v) => { const an = Math.atan2(v.x, v.z), h = (v.y + 1) / 2, f = Math.abs(Math.sin(an * TW + h * 5.2)), rad = (3.25 * Math.pow(Math.max(0, 1 - h * h), 0.55) + 0.25 * (1 - h)) * (0.88 + 0.2 * Math.sqrt(f)), l = Math.hypot(v.x, v.z) || 1, k = Math.min(1, l * 1.4); v.set((v.x / l) * rad * k, h * 4.6 - 0.2, (v.z / l) * rad * k - 1.5 * h * h); });
  tint(top, (v) => { const h = clamp01((v.y + 0.2) / 4.6), an = Math.atan2(v.x, v.z + 1.5 * h * h), f = Math.abs(Math.sin(an * TW + h * 5.2)); return b.clone().lerp(a, smooth01(f * 1.5 - 0.35)).lerp(sh, (1 - smooth01(f * 3)) * 0.7 + (1 - smooth01(v.y / 1.2)) * 0.25); });
  const roll = new THREE.TorusGeometry(3.05, 1.0, 12, 54).rotateX(Math.PI / 2), wind = (an: number, t: number) => Math.abs(Math.sin(an * 3.5 + t * 0.5));
  const ang = (v: THREE.Vector3) => { const an = Math.atan2(v.x, v.z); return [an, Math.atan2(v.y, Math.hypot(v.x, v.z) - 3.05)] as const; }, tone: number[] = [];
  warp(roll, (v) => { const [an, t] = ang(v), f = wind(an, t), r = 0.80 + 0.30 * Math.sqrt(f), q = 3.05 + Math.cos(t) * r; tone.push(f); v.set(Math.sin(an) * q * 1.04, Math.sin(t) * r * 1.05 + 0.35 * Math.cos(an) + 0.1, Math.cos(an) * q); }); let i = 0;
  tint(roll, (_, n) => a.clone().lerp(b, 0.12 + 0.3 * clamp01(-n.y)).lerp(sh, (1 - smooth01(tone[i++] * 2.8)) * 0.6));
  return join([{ g: top }, { g: roll }]);
}

const def: VibeDef = {
  id: 'duck',
  colors: ['#19a9c4', '#ffe27a'],
  create({ rnd, detail }) {
    const head = new THREE.Group(), air = new THREE.Group();

    // --- shower cap: thin see-through film with dots, gathered by an elastic
    const edge = (a: number) => 0.44 - 0.42 * (1 - Math.cos(a)), capPuff = (a: number, k: number) => { const q = Math.min(1, k * 4.2), full = Math.sin(q * Math.PI * 0.5); return 0.5 + 2.5 * full - 1.1 * smooth01((k - 0.72) / 0.28) + (0.34 * Math.cos(a * 34 + Math.sin(a * 5) * 1.6) + 0.18 * Math.cos(a * 17 + 2)) * Math.exp(-k * 5.5) * Math.min(1, k * 9) + 0.22 * noise3(Math.sin(a) * 2.4, k * 4, Math.cos(a) * 2.4); };
    const filmG = headShell(edge, capPuff, 120, 15), fu = filmG.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < fu.count; i++) { const a = fu.getX(i) * TAU, r = 0.48 * Math.pow(1 - fu.getY(i), 0.85); fu.setXY(i, 0.5 + Math.sin(a) * r, 0.5 + Math.cos(a) * r); }
    const dots = pic('dots', () => canvasTexture(1024, 1024, (c) => {
      c.clearRect(0, 0, 1024, 1024); c.fillStyle = 'rgba(120,214,228,0.46)'; c.fillRect(0, 0, 1024, 1024); let k = 0;
      for (let y = 0; y < 15; y++) for (let x = 0; x < 15; x++) { const px = x * 74 + (y % 2) * 37 - 8, py = y * 74 - 6, d = Math.hypot(px - 512, py - 512); if (d > 520) continue; k++; c.save(); c.translate(px, py); c.rotate(-Math.atan2(px - 512, py - 512)); c.beginPath(); c.ellipse(0, 0, 20, lerp(20, 11, d / 520), 0, 0, TAU); c.globalCompositeOperation = 'destination-out'; c.fill(); c.globalCompositeOperation = 'source-over'; c.fillStyle = k % 3 ? 'rgba(255,255,255,0.93)' : 'rgba(255,133,120,0.93)'; c.fill(); c.restore(); }
    }));
    const filmM = new THREE.MeshStandardMaterial({ map: dots, transparent: true, roughness: 0.16, envMapIntensity: 1.5, side: THREE.FrontSide });
    patch(filmM, 'showercap', (s) => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `float fr=pow(1.0-abs(dot(normalize(vViewPosition),normal)),1.7); diffuseColor.a=clamp(diffuseColor.a+fr*0.55*(1.0-diffuseColor.a)+luminance(totalSpecular)*1.1,0.0,1.0); outgoingLight=mix(outgoingLight,outgoingLight*0.6+vec3(0.55,0.85,0.92)*0.4,fr*0.6);\n#include <opaque_fragment>`); });
    const film = new THREE.Mesh(filmG, filmM); film.renderOrder = 5;
    const ring = (cols: number, rows: number, at: (a: number, k: number, o: THREE.Vector3) => void, shade: (a: number, k: number) => THREE.Color) => {
      const pos: number[] = [], col: number[] = [], idx: number[] = [], v = V(); for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) { const a = (j / cols) * TAU - Math.PI; at(a, i / rows, v); pos.push(v.x, v.y, v.z); const c = shade(a, i / rows); col.push(c.r, c.g, c.b); }
      for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) { const p = i * (cols + 1) + j, q = p + cols + 1; idx.push(p, q, p + 1, q, q + 1, p + 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
    };
    const wave = (a: number) => Math.cos(a * 38 + Math.sin(a * 7) * 1.5), coral = new THREE.Color('#ff8579'), pinkD = new THREE.Color('#c2434c'), cream = new THREE.Color('#fff3e6');
    const frillG = ring(228, 4, (a, k, o) => { onHead(a, edge(a) - 0.02 - k * 0.135, 0.75 + Math.sin(k * 1.9) * 1.15 + wave(a) * 0.5 * Math.pow(k, 0.8), o); o.y += 0.12 * Math.cos(a * 19) * k; }, (a, k) => coral.clone().lerp(pinkD, clamp01(0.5 - 0.5 * wave(a)) * 0.6 * (1 - k * 0.3) + 0.45 * (1 - k) ** 3).lerp(cream, k > 0.85 ? 0.85 : 0));
    const bandG = ring(152, 5, (a, k, o) => { const t = k * TAU; onHead(a, edge(a) + 0.006 + Math.sin(t) * 0.036, 0.72 + Math.cos(t) * 0.34 + 0.09 * Math.cos(a * 76), o); }, (a) => cream.clone().lerp(coral, 0.25 + 0.3 * Math.cos(a * 76)));
    const frill = new THREE.Mesh(join([{ g: frillG }, { g: bandG }]), fuzz(mat.std({ vertexColors: true, roughness: 0.45, side: THREE.DoubleSide, envMapIntensity: 0.9 }), 0.3)); const cap = new THREE.Group(); cap.add(film, frill); head.add(cap);

    // --- the duck and its little brother, one draw call
    const duckG = keep('duck', duckGeometry), inst = (n: number) => new THREE.InstancedBufferAttribute(new Float32Array(2 * n), n).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute, aHead = inst(3), aState = inst(4), aLook = inst(2);
    duckG.setAttribute('aHead', aHead); duckG.setAttribute('aState', aState); duckG.setAttribute('aLook', aLook);
    const rubber = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.15, metalness: 0, envMapIntensity: 1.35 });
    patch(rubber, 'rubberduck', (s) => {
      s.vertexShader = DUCK_GLSL + s.vertexShader
        .replace('#include <beginnormal_vertex>', `float pt=aPart.w; float hw=pt>0.5?1.0:smoothstep(4.7,7.0,position.y)*step(-4.0,position.z); mat3 hR=turn(aHead*hw); vec3 sp=position; vec3 nn=normal; vObj=position; vRub=pt<0.5?1.0:0.0;
          if(pt>1.5&&pt<2.5||pt>4.5){ float b=clamp(pt>4.5?aState.z:aState.y,0.0,1.0); sp.y=aPart.y+(sp.y-aPart.y)*b; sp.z-=(1.0-b)*0.55; if(b<0.04) sp=aPart.xyz-vec3(0.0,0.6,2.0); }
          else if(pt>2.5&&pt<3.5){ float a=aState.x*0.78; float c=cos(a),q=sin(a); mat3 J=mat3(1.0,0.0,0.0, 0.0,c,q, 0.0,-q,c); sp=aPart.xyz+J*(sp-aPart.xyz); nn=J*nn; }
          else if(pt>3.5&&pt<4.5){ sp.xy+=aLook*vec2(0.24,0.30); sp.z-=0.05*dot(aLook,aLook); }
          vec3 objectNormal=hR*nn;`)
        .replace('#include <begin_vertex>', `vec3 np=vec3(${NECK.toArray().map((x) => x.toFixed(2)).join(',')}); vec3 transformed=np+hR*(sp-np);`);
      s.fragmentShader = 'varying vec3 vObj; varying float vRub;\n' + s.fragmentShader
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          float seam=vRub*smoothstep(0.085,0.0,abs(vObj.x+0.02*sin(vObj.y*3.0)))*step(0.4,vObj.y); normal=normalize(normal+dFdx(seam)*vec3(0.35,0.0,0.0)+dFdy(seam)*vec3(0.0,0.35,0.0));`)
        // light travels inside soft vinyl: shadows stay warm, the rim glows
        .replace('#include <opaque_fragment>', `float yl=luminance(outgoingLight); vec3 sky=hemisphereLights[0].skyColor*0.8; float rimv=pow(1.0-abs(dot(normalize(vViewPosition),normal)),2.6);
          outgoingLight+=diffuseColor.rgb*vec3(1.0,0.62,0.30)*sky*0.20*(1.0-smoothstep(0.05,0.6,yl)); outgoingLight+=vec3(1.0,0.66,0.16)*sky*rimv*0.26*vRub; outgoingLight*=1.0-0.16*seam;\n#include <opaque_fragment>`);
    });
    const ducks = new THREE.InstancedMesh(duckG, rubber, 2); ducks.frustumCulled = false; air.add(ducks);
    const turban = new THREE.Mesh(keep('turban', turbanGeometry), mat.std({ vertexColors: true, roughness: 1, envMapIntensity: 0.5 })); fuzz(turban.material as THREE.MeshStandardMaterial, 0.6); patch(turban.material as THREE.MeshStandardMaterial, 'terry', (s) => { s.vertexShader = 'varying vec3 vTow;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvTow=position;'); s.fragmentShader = 'varying vec3 vTow;\n' + s.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nvec3 tq=vTow*7.0; normal=normalize(normal+0.13*vec3(sin(tq.x*2.1+sin(tq.y*3.0)*1.3),sin(tq.y*2.3+sin(tq.z*2.7)*1.4),0.0));'); }); turban.matrixAutoUpdate = false; turban.visible = false; air.add(turban);

    // --- foam
    const foamM = new THREE.ShaderMaterial({ uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.lights, { uMicro: { value: null }, uT: { value: 0 }, uFade: { value: 1 } }]), vertexShader: FOAM_V, fragmentShader: FOAM_F, lights: true, transparent: true, depthWrite: true, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
    foamM.uniforms.uMicro.value = micro();
    // crown: a heap round the duck, running down the cap in a few places
    interface Dab { x: number; y: number; z: number; r: number; film: number; shade: number; seed: number; ox: number; oy: number; oz: number; at: number }
    const crown: Dab[] = [], p = V(), q = V(), c0 = V(0, 12, -3), runs = [[-0.75, 0.42], [0.35, 0.30], [1.3, 0.48], [-2, 0.35], [2.5, 0.3]];
    for (let i = 0; i < 150; i++) {
      const a = (i / 150) * TAU * 3 + rnd() * 0.5, layer = i % 3; let e = 0.92 + rnd() * 0.42; for (const [ra, rl] of runs) { let d = Math.abs(((a - ra + Math.PI * 7) % TAU) - Math.PI); if (d < 0.24 && layer < 2) e -= rl * rnd() * (1 - d / 0.24); }
      const up = 2.2 + layer * 1.15 * (0.6 + rnd() * 0.7) * smooth01((e - 0.6) / 0.35); onHead(a, e, up, p); q.copy(p).sub(c0).normalize(); crown.push({ x: p.x, y: p.y, z: p.z, r: (0.85 + 0.85 * rnd()) * (e < 0.8 ? 0.72 : 1), film: 0, shade: 0.70 + 0.13 * layer + 0.05 * rnd(), seed: rnd(), ox: q.x, oy: q.y, oz: q.z, at: rnd() });
    }
    for (let i = 0; i < 26; i++) { const a = rnd() * TAU, e = 0.88 + rnd() * 0.34; onHead(a, e, 4.0 + rnd() * 0.7, p); crown.push({ x: p.x, y: p.y, z: p.z, r: 0.55 + 0.95 * rnd() ** 1.5, film: 1, shade: 0.5, seed: rnd(), ox: 0, oy: 1, oz: 0, at: rnd() }); }
    // slow phones get fewer and larger bubbles
    const thin = <D extends { r: number }>(l: D[]) => (detail > 0.75 ? l : l.filter((o, i) => i % 5 < 3 && (o.r *= 1.24)));
    const crownL = thin(crown), crownF = new Foam(crownL.length, foamM, 10); head.add(crownF.mesh);

    // --- beard: points spread over the lower face on the flat map, carried by the live landmarks
    const paint = new FacePaint(), tri = faceTriangles({ eyes: true }), map2 = (i: number) => paint.at(i);
    const outline2 = [132, 58, 172, 136, 150, 149, 176, 148, 152, 377, 400, 378, 379, 365, 397, 288, 361, 435, 416, 434, 432, 410, 322, 391, 393, 164, 167, 165, 92, 186, 212, 214, 192, 215];
    const beardP = paint.path(outline2, { grow: 1.03 }), lipP = paint.path(LIPS, { grow: 1.0 }), [lx, ly] = paint.mid(...LIPS), lipPts = LIPS.map(map2);
    interface Hair { a: number; b: number; c: number; u: number; v: number; w: number; out: number; r: number; film: number; shade: number; seed: number; dx: number; dy: number; dz: number; sag: number }
    const beard: Hair[] = [], ctx = paint.make, flat = tri.flatMap(map2), find = (x: number, y: number) => { for (let i = 0; i < tri.length; i += 3) { const o = i * 2, ax = flat[o], ay = flat[o + 1], bx = flat[o + 2], by = flat[o + 3], cx = flat[o + 4], cy = flat[o + 5]; if ((x < ax && x < bx && x < cx) || (y < ay && y < by && y < cy) || (x > ax && x > bx && x > cx)) continue; const D = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy); if (Math.abs(D) < 1e-6) continue; const u = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / D, v = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / D; if (u >= -0.001 && v >= -0.001 && u + v <= 1.001) return [tri[i], tri[i + 1], tri[i + 2], u, v, 1 - u - v]; } return null; };
    const spread: [number, number][] = [], tryPoint = (min: number) => { for (let n = 0; n < 60; n++) { const x = 90 + rnd() * 844, y = 520 + rnd() * 500; if (!ctx.isPointInPath(beardP, x, y) || ctx.isPointInPath(lipP, x, y)) continue; if (spread.some(([a, b]) => Math.hypot(a - x, b - y) < min)) continue; spread.push([x, y]); return [x, y] as const; } return null; };
    const N1 = 170; for (let i = 0; i < N1; i++) {
      const s = tryPoint(lerp(34, 14, i / N1)); if (!s) continue; const h = find(s[0], s[1]); if (!h) continue; const lip = Math.min(...lipPts.map(([a, b]) => Math.hypot(a - s[0], b - s[1]))), far = smooth01((lip - 14) / 120), chin = smooth01((s[1] - 800) / 150), film = i > N1 * 0.86 && lip > 40 ? 1 : 0, r = lerp(0.42, 1.12, far) * (0.8 + 0.45 * rnd()) * (film ? 0.8 : 1);
      if (lip < r * 26) continue; beard.push({ a: h[0], b: h[1], c: h[2], u: h[3], v: h[4], w: h[5], out: lerp(0.12, 0.75, far) * (0.4 + rnd()) + (film ? 0.8 : 0) + chin * 0.4, r, film, shade: film ? 0.5 : 0.80 + 0.2 * rnd(), seed: rnd(), dx: 0, dy: 0, dz: 0, sag: 0.3 + chin * 0.5 });
    }
    for (const [s, ids] of [[1, [164, 393, 391, 322, 410, 432]], [-1, [164, 167, 165, 92, 186, 212]]] as [number, number[]][]) for (let i = 0; i < 19; i++) {
      const k = (i + 0.5) / 19 * 4.4, j = Math.floor(k), r = 0.40 + 0.34 * Math.sin(Math.min(1, k / 4.4 + 0.12) * Math.PI) * (0.7 + 0.6 * rnd()), film = i % 8 === 7 ? 1 : 0;
      beard.push({ a: ids[j], b: ids[j + 1], c: ids[j + 1], u: 1 - (k - j), v: k - j, w: 0, out: 0.22 + 0.4 * rnd() + film * 0.3, r, film, shade: film ? 0.5 : 0.84 + 0.16 * rnd(), seed: rnd(), dx: s * 0.1, dy: (rnd() - 0.5) * 0.5 + 0.12, dz: 0, sag: 0.25 });
    }
    // the part that hangs from the chin, and a dab on the nose
    for (let i = 0; i < 74; i++) { const k = Math.sqrt((i + 0.5) / 74), y = -k * 5.4 + 1.2, wd = 5.6 * Math.pow(1 - k * 0.82, 0.75), x = (rnd() * 2 - 1) * wd, film = i % 9 === 8 ? 1 : 0, front = 1 - (x / 6) ** 2; beard.push({ a: 152, b: x > 0 ? 377 : 148, c: 200, u: 0.6, v: 0.3, w: 0.1, out: 0, r: (0.75 + 0.6 * rnd()) * (1 - 0.35 * k) * (film ? 0.85 : 1), film, shade: film ? 0.5 : 0.76 + 0.24 * rnd() - 0.1 * (1 - front), seed: rnd(), dx: x, dy: y - 0.4, dz: 0.8 * front - 1.4 * k + rnd() * 1.1 + (film ? 0.6 : 0), sag: 0.6 + 0.9 * k }); }
    for (let i = 0; i < 13; i++) { const a = i * 2.4, r = i < 10 ? 0.62 * Math.sqrt(i / 10) : 0.7, film = i >= 10 ? 1 : 0; beard.push({ a: 4, b: 4, c: 1, u: 0.5, v: 0.3, w: 0.2, out: 0, r: film ? 0.24 + rnd() * 0.2 : 0.56 - 0.14 * Math.sqrt(i / 10) + 0.1 * rnd(), film, shade: film ? 0.5 : 0.86 + 0.14 * rnd(), seed: rnd(), dx: Math.cos(a) * r, dy: 0.12 + Math.sin(a) * r * 0.85, dz: 0.08 + 0.3 * (1 - r) + film * 0.25, sag: 0.1 }); }
    const beardL = thin(beard), beardF = new Foam(beardL.length, foamM, 11); head.add(beardF.mesh);

    // --- in the air: soap bubbles and bits of foam that fly off
    interface Bub { x: number; y: number; z: number; vx: number; vy: number; vz: number; r: number; age: number; life: number; seed: number; film: number }
    const NB = Math.round(34 * detail + 6), NF = Math.round(36 * detail), bubs: Bub[] = [], floc: Bub[] = [], airF = new Foam(NB + NF, foamM, 12); air.add(airF.mesh);
    const drops = new Particles({ max: Math.round(110 * detail) + 20, map: pic('drops', () => canvasTexture(256, 256, (c) => {
      const cell = (x: number, y: number, f: () => void) => { c.save(); c.translate(x + 64, y + 64); f(); c.restore(); };
      cell(0, 0, () => { const g = c.createLinearGradient(0, -52, 0, 46); g.addColorStop(0, 'rgba(150,215,235,0.55)'); g.addColorStop(0.55, 'rgba(190,238,250,0.38)'); g.addColorStop(1, 'rgba(255,255,255,0.95)'); c.fillStyle = g; c.beginPath(); c.moveTo(0, -54); c.bezierCurveTo(8, -24, 32, -4, 32, 18); c.arc(0, 18, 32, 0, Math.PI); c.bezierCurveTo(-32, -4, -8, -24, 0, -54); c.fill(); c.strokeStyle = 'rgba(40,120,150,0.55)'; c.lineWidth = 3; c.stroke(); c.fillStyle = '#fff'; c.beginPath(); c.ellipse(-12, 8, 6, 12, 0.35, 0, TAU); c.fill(); });
      cell(128, 0, () => { const g = c.createRadialGradient(0, 8, 4, 0, 0, 42); g.addColorStop(0, 'rgba(210,244,252,0.35)'); g.addColorStop(0.75, 'rgba(150,215,235,0.5)'); g.addColorStop(1, 'rgba(60,140,170,0.75)'); c.fillStyle = g; c.beginPath(); c.arc(0, 0, 42, 0, TAU); c.fill(); c.fillStyle = 'rgba(255,255,255,0.95)'; c.beginPath(); c.ellipse(-14, -16, 11, 8, -0.6, 0, TAU); c.fill(); c.strokeStyle = 'rgba(255,255,255,0.8)'; c.lineWidth = 5; c.beginPath(); c.arc(0, 0, 31, 0.3, 1.5); c.stroke(); });
      cell(0, 128, () => { c.lineWidth = 4; for (let i = 0; i < 6; i++) { c.strokeStyle = `hsla(${i * 60},90%,82%,0.9)`; c.beginPath(); c.arc(0, 0, 50, i * 1.047 + 0.12, i * 1.047 + 0.78); c.stroke(); } });
      cell(128, 128, () => { c.lineCap = 'round'; for (const [w, s] of [[13, 'rgba(20,110,140,0.55)'], [8, '#fff']] as const) { c.strokeStyle = s; c.lineWidth = w; for (const r of [20, 38]) { c.beginPath(); c.arc(-24, 0, r, -0.75, 0.75); c.stroke(); } } });
    })), cols: 2, rows: 2, fadeIn: 0.03, fadeOut: 0.3, renderOrder: 50 }); air.add(drops.mesh);
    const spray = (x: number, y: number, z: number, vx: number, vy: number, vz: number, s: number, life = 0.9) => drops.emit({ x, y, z, vx, vy, vz, gravity: 95, drag: 0.5, life, s0: s, s1: s * 0.7, rot: Math.atan2(vx, -vy) * -1 + Math.PI, frame: Math.random() < 0.5 ? 1 : 0, a: 0.95 });
    const burst = (b: Bub) => { drops.emit({ x: b.x, y: b.y, z: b.z, life: 0.22, s0: b.r * 2, s1: b.r * 3.1, frame: 2, rot: b.seed * 6, a: 0.8 }); const n = Math.min(8, 3 + Math.round(b.r * 3)); for (let i = 0; i < n; i++) { const a = (i / n) * TAU + b.seed * 6; drops.emit({ x: b.x + Math.cos(a) * b.r, y: b.y + Math.sin(a) * b.r, z: b.z, vx: Math.cos(a) * 7, vy: Math.sin(a) * 7 + 2, gravity: 45, life: 0.45 + 0.2 * Math.random(), s0: 0.28 + 0.12 * b.r, s1: 0.12, frame: 1, a: 0.9 }); } };

    // --- rings on the water that carries the little duck
    const wakeM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, uniforms: { uT: { value: 0 }, uA: { value: 0 } }, vertexShader: 'varying vec2 u; void main(){ u=uv*2.0-1.0; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: 'uniform float uT,uA; varying vec2 u; void main(){ float r=length(u); if(r>1.0) discard; float w=0.5+0.5*sin(r*21.0-uT*7.0); float a=smoothstep(1.0,0.35,r)*smoothstep(0.22,0.45,r)*(0.16+0.62*pow(w,5.0)); gl_FragColor=vec4(mix(vec3(0.45,0.85,0.93),vec3(1.0),pow(w,4.0)),a*uA); }' });
    const wake = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), wakeM); wake.renderOrder = 6; air.add(wake);

    // --- skin: fresh cheeks, a soft shade where the cap and the foam touch
    paint.shadeTop(0.05, 0.4); paint.skin.amount = 0;
    { const f = paint.fx; f.save(); f.filter = 'blur(9px)'; f.strokeStyle = 'rgb(0,74,0)'; f.lineWidth = 58; f.stroke(beardP); f.restore(); f.save(); f.globalCompositeOperation = 'multiply'; paint.soft(f, paint.path(LIPS, { grow: 1.0 }), 'rgb(255,60,255)', 8); f.restore(); }
    for (const [i, s] of [[425, 1], [205, -1]] as const) { const [x, y] = paint.at(i), o = new Path2D(); o.ellipse(x + s * 30, y - 48, 62, 44, s * -0.35, 0, TAU); paint.soft(paint.make, o, 'rgba(255,120,110,0.22)', 30); const g = new Path2D(); g.ellipse(x + s * 44, y - 78, 34, 13, s * -0.5, 0, TAU); paint.soft(paint.make, g, 'rgba(255,255,255,0.20)', 9); }
    { const [x, y] = paint.at(4), o = new Path2D(); o.ellipse(x, y + 6, 52, 44, 0, 0, TAU); paint.soft(paint.fx, o, 'rgb(0,70,0)', 14); }

    // --- steam from below, drops on the lens
    const steam = new Overlay(`vec2 q=vec2(uv.x*uAspect,uv.y); float n1=noise(vec2(q.x*4.2+sin(uv.y*3.0+uTime*0.3)*0.6,q.y*3.2-uTime*0.42)); float n2=noise(vec2(q.x*8.5-uTime*0.12+n1*1.6,q.y*6.0-uTime*0.75)); float n3=noise(vec2(q.x*2.2+uTime*0.07+4.0,q.y*1.8-uTime*0.22));
      float low=smoothstep(0.52,-0.05,uv.y), sides=smoothstep(0.22,0.52,abs(uv.x-0.5))*smoothstep(0.95,0.15,uv.y); float s=smoothstep(0.38,1.05,n1*0.55+n2*0.35+n3*0.45); a=s*(low*0.80+sides*0.32)*uAmount; col=mix(vec3(0.86,0.96,0.99),vec3(1.0,0.99,0.95),n2);
      // water on the glass: dark at the top edge, bright at the bottom, as a drop turns the picture upside down
      for(int i=0;i<9;i++){ float k=float(i),h=hash21(vec2(k,3.1)),g=hash21(vec2(k,7.7)),r=0.010+0.017*g*g; float run=i<3?fract(uTime*0.035*(1.0+h)+h)*1.15:0.0; vec2 c=vec2((mod(k,2.0)<0.5?0.03+0.13*h:0.97-0.13*h)*uAspect, i<3?1.05-run:0.04+0.92*fract(g*7.3+k*0.37));
        vec2 d=(q-c)/r; d.x*=1.0+0.12*sin(k*4.0); d.y*=d.y>0.0?0.78:1.0; float R=length(d); if(R<1.0){ float z=sqrt(1.0-R*R),in1=smoothstep(1.0,0.86,R); float sh=clamp(0.5+0.62*d.y,0.0,1.0); vec3 w=mix(vec3(0.97,1.0,1.0),vec3(0.34,0.60,0.70),sh); float rim=smoothstep(0.55,1.0,R); float e=(0.16+0.42*rim)*in1; float sp=smoothstep(0.26,0.10,length(d-vec2(-0.36,0.40)))+0.7*smoothstep(0.20,0.0,abs(R-0.70))*smoothstep(0.55,1.0,dot(d/max(R,1e-3),vec2(0.4,-0.9)));
          col=mix(col,w,clamp(e+0.4,0.0,1.0)); a=max(a*(1.0-in1),e*uAmount); col=mix(col,vec3(1.0),clamp(sp,0.0,1.0)); a=max(a,clamp(sp,0.0,1.0)*0.95*in1*uAmount); } }`);
    const aspect = steam.material.uniforms.uAspect as THREE.IUniform<number>;

    const M = new THREE.Matrix4(), H = new THREE.Matrix4(), T = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), E = new THREE.Euler(), S = V(), P = V(), v = V(), w = V(), n = V(), A = V(), B = V(), C = V();
    const squash = new Spring(1, 3.1, 0.2), lean = new Wobble(2.1, 0.24, 0.9), jig = new Wobble(2.8, 0.2, 1), turnS = new Spring(0, 2.2, 0.5), tw = new Spring(0, 2.4, 0.42), towel = new Spring(0, 2.6, 0.4), sail = new Spring(0, 1.4, 0.7);
    let blinkIn = 2, blink = 0, towelT = 0, sailT = 0, phi = -1.9, ambient = 0, kissT = 0, flyT = 0, first = true, honk = 0;
    const gaze = (f: Face, iris: number, a: number, b: number) => { const l = f.local, mx = (l[a * 3] + l[b * 3]) / 2, hw = Math.abs(l[a * 3] - l[b * 3]) / 2; return clamp01(0.5 + ((l[iris * 3] - mx) / Math.max(0.5, hw)) * 0.9) * 2 - 1; };
    return {
      head, air, paint, overlays: [steam],
      grade: { exposure: 0.93, contrast: 1.05, saturation: 1.06, shadows: '#10708f', highlights: '#fdf3d6', toning: 0.22, vignette: 0.34, vignetteColor: '#a9e0ec', bloom: 0.15 },
      update(f, dt, t, reveal, beat) {
        const x = f.expr, on = f.on, d = Math.max(20, -f.pos.z), hh = (0.6128 * d) / Math.max(1, aspect.value), hw = Math.min(hh * aspect.value, 26), top = hh - f.pos.y;
        foamM.uniforms.uT.value = t; lean.step(f, dt); jig.step(f, dt);
        // --- cap
        const pc = pop(reveal, 0, 0.5, 1.3); cap.scale.setScalar(pc); cap.position.set(0, 8 * (1 - pc), -3 * (1 - pc)); cap.visible = reveal > 0.004;

        // --- big duck
        if (on.mouthOpen) { squash.kick(-9); honk = 1; } honk = damp(honk, 0, 3, dt); const press = clamp01(x.mouthOpen), sq = Math.max(0.62, Math.min(1.45, squash.step(1 - 0.13 * press, dt) * (1 + 0.055 * (beat.pulse - 0.25))));
        const gx = (gaze(f, 473, 263, 362) + gaze(f, 468, 33, 133)) / 2, side = Math.floor(beat.pos) % 2 ? 1 : -1;
        blinkIn -= dt; if (blinkIn < 0) blinkIn = 1.6 + rnd() * 3; blink = damp(blink, blinkIn < 0.13 ? 1 : 0, 30, dt);
        const tk0 = towel.x, look = turnS.step(f.yaw * 0.55 + gx * 0.5, dt), nod = tw.step(0.15 - f.pitch * 0.45 - 0.04 * press, dt), size = Math.max(0.56, Math.min(1.12, (top - 17) / (13.2 + 2.6 * clamp01(tk0)))), drop = 1 - Math.min(1, pop(reveal, 0.3, 0.45, 0)), pd = clamp01((reveal - 0.28) * 9), sy = sq * lerp(1.22, 1, clamp01((reveal - 0.62) * 6));
        E.set(lean.rx * 0.5 - 0.02, 0.5 + 0.10 * Math.sin(t * 0.7) + 0.25 * look, lean.rz * 0.8 + side * 0.035 * beat.pulse); Q.setFromEuler(E); P.set(0, 15.5 + drop * 22 + 0.35 * beat.pulse * (1 - press), -1.9); S.set((size * pd) / Math.sqrt(sy), size * pd * sy, (size * pd) / Math.sqrt(sy));
        M.compose(P, Q, S); H.makeRotationFromQuaternion(f.quat); M.premultiply(H); ducks.setMatrixAt(0, M);
        const hy = -0.42 + look * 0.8, hr = f.roll * 0.5 + 0.06 * side * beat.pulse + lean.rz * 0.4, hp = nod + 0.05 * Math.sin(t * 1.1) - 0.05 * press; aHead.setXYZ(0, hy, hp, hr); aState.setXYZW(0, clamp01(press * 1.15 + honk * 0.3), Math.max(blink, smooth01((x.blinkL - 0.4) / 0.35)), Math.max(blink, smooth01((x.blinkR - 0.4) / 0.35)), 0); aLook.setXY(0, Math.max(-0.8, Math.min(0.8, gx * 0.8 + f.yaw * 0.6)), Math.max(-0.6, Math.min(0.5, -f.pitch * 1.2)));
        if (on.mouthOpen) { for (const s of [-1, 1]) for (let i = 0; i < 2; i++) { v.set(s * 8.5, 27 - i * 6, 2).applyQuaternion(f.quat); drops.emit({ x: v.x, y: v.y, z: v.z, vx: s * 9, vy: 3 - i * 4, life: 0.7, s0: 3.2, s1: 5.6, drag: 2, frame: 3, rot: s > 0 ? -i * 0.35 + 0.2 : Math.PI + i * 0.35 - 0.2 }); } for (let i = 0; i < 10; i++) fling(rnd() * TAU, 10 + rnd() * 9); }
        // towel after a wink
        if (on.wink || x.wink > 0.7) towelT = 4.5; towelT -= dt; const tk = towel.step(towelT > 0 && reveal > 0.5 ? 1 : 0, dt) * clamp01(reveal * 3); turban.visible = tk > 0.02;
        if (turban.visible) { E.set(hp, hy, hr, 'YXZ'); T.makeRotationFromEuler(E); E.order = 'XYZ'; T.setPosition(NECK); turban.matrix.copy(M).multiply(T); T.makeTranslation(-NECK.x, 10.75 - NECK.y + 3 * (1 - tk), 1.0 - NECK.z).scale(S.setScalar(Math.max(0.001, tk * 0.92))); turban.matrix.multiply(T); }

        // --- little duck sails round while they smile, and for a while after
        if (x.smile > 0.45) sailT = 5; sailT -= dt; const sk = clamp01(sail.step(sailT > 0 && reveal > 0.6 ? 1 : 0, dt)) * clamp01(reveal * 3); phi += dt * (0.95 + 0.25 * beat.pulse); const s0 = Math.sin(phi), c1 = Math.cos(phi), rx = Math.min(16.5, hw - 1.5);
        P.set(s0 * rx, -4.5 - 9.5 * c1 + 0.55 * Math.sin(t * 3.1) + 0.4 * beat.pulse, -3 + c1 * 13); E.set(0.12 * Math.sin(t * 3.1 + 1), phi + Math.PI / 2, 0.10 * Math.sin(t * 2.3)); Q.setFromEuler(E); const ss = 0.40 * sk; M.compose(P, Q, S.setScalar(Math.max(0.0001, ss))); ducks.setMatrixAt(1, M); ducks.count = sk > 0.01 ? 2 : 1;
        aHead.setXYZ(1, -0.75 * (c1 > 0 ? 1 : -0.4) + 0.2 * Math.sin(t), 0, 0.12 * Math.sin(t * 2.3)); aState.setXYZW(1, clamp01(x.mouthOpen * 1.1), blink, blink, 0); aLook.setXY(1, 0, 0);
        ducks.instanceMatrix.needsUpdate = aHead.needsUpdate = aState.needsUpdate = aLook.needsUpdate = true;
        wake.position.set(P.x, P.y + 0.7 * ss, P.z); wake.rotation.set(-1.18, 0, 0); wake.scale.setScalar(12.5 * sk + 0.001); wake.visible = sk > 0.02; wakeM.uniforms.uT.value = t; wakeM.uniforms.uA.value = sk * 0.85;

        // --- foam crown and beard
        for (let i = 0; i < crownL.length; i++) { const c = crownL[i], k = pop(reveal, 0.14 + c.at * 0.3, 0.3, 1.6), wob = 1 + 0.045 * Math.sin(t * 2 + c.seed * 40) + 0.05 * beat.pulse, push = (1 / Math.sqrt(sq) - 1) * 0.8; crownF.set(i, c.x * (1 + push), c.y - Math.abs(push) * 0.6, c.z * (1 + push), c.r * k * wob, c.film, c.shade, c.seed, c.ox, c.oy, c.oz); } crownF.flush(reveal > 0.1 ? crownL.length : 0, f.matrix);
        for (let i = 0; i < beardL.length; i++) {
          const b = beardL[i]; mark(f, A, b.a); mark(f, B, b.b); mark(f, C, b.c); w.copy(A).multiplyScalar(b.u).addScaledVector(B, b.v).addScaledVector(C, b.w); n.set(w.x * 0.75, (w.y + 3.5) * 0.55, w.z + 3.2).normalize();
          const k = pop(reveal, 0.34 + b.seed * 0.3, 0.32, 1.4) * (1 + 0.04 * Math.sin(t * 2.1 + b.seed * 50)), sx = Math.sin(jig.rz) * b.sag * 1.8, syy = Math.sin(jig.rx) * b.sag * 1.2;
          beardF.set(i, w.x + n.x * b.out + b.dx + sx, w.y + n.y * b.out + b.dy - 0.10 * b.sag * beat.pulse, w.z + n.z * b.out + b.dz - syy, b.r * k, b.film, b.shade, b.seed, n.x + b.dx * 0.08, n.y + 0.25 + b.dy * 0.05, n.z);
        } beardF.flush(reveal > 0.3 ? beardL.length : 0, f.matrix);

        // --- air: bubbles drift up and pop, foam flies off when the head moves fast
        const born = (o: Partial<Bub>) => { if (bubs.length < NB) bubs.push({ x: 0, y: 0, z: 0, vx: 0, vy: 3, vz: 0, r: 1, age: 0, life: 6, seed: rnd(), film: 1, ...o }); };
        const drift = (young: boolean) => { const s = rnd() < 0.5 ? -1 : 1, near = rnd() < 0.25; born({ x: s * (near ? 13 + rnd() * 5 : 10 + rnd() * 9), y: young ? -hh * 0.75 + rnd() * 6 : -14 + rnd() * 40, z: near ? 8 + rnd() * 5 : -14 + rnd() * 12, vx: (rnd() - 0.5) * 1.5, vy: 2.6 + rnd() * 3.2, r: near ? 0.7 + rnd() * 1.1 : 0.7 + 2.3 * rnd() ** 2, life: 5 + rnd() * 6 }); };
        if (first && reveal > 0.35) { first = false; for (let i = 0; i < 13 * detail; i++) drift(false); }
        ambient -= dt; if (ambient < 0 && !first && reveal > 0.9) { ambient = 0.42 / detail; if (bubs.length < NB - 14) drift(true); }
        kissT -= dt; if (x.kiss > 0.35 && kissT < 0 && reveal > 0.5) { kissT = 0.085 / detail; mark(f, v, 13, 14); v.z += 1.2; v.applyQuaternion(f.quat); w.set((rnd() - 0.5) * 7, 1.5 + rnd() * 3, 15).applyQuaternion(f.quat); born({ x: v.x, y: v.y, z: v.z, vx: w.x + (rnd() - 0.5) * 6 + (f.yaw >= 0 ? 10 : -10), vy: w.y - 1, vz: w.z * 0.6, r: 0.45 + 1.15 * rnd() ** 1.5, life: 2.4 + rnd() * 2.4 }); }
        const speed = f.vel.length(); flyT -= dt; if (speed > 34 && flyT < 0 && reveal > 0.8) { flyT = 0.05 / detail; fling(rnd() * TAU, 0); }
        const back = Math.min(1, 40 / Math.max(1, speed)) * 0.7 * dt; let m = 0;
        for (let j = 0; j < 2; j++) { const list = j ? bubs : floc; let k = 0; for (let i = 0; i < list.length; i++) {
          const b = list[i]; b.age += dt; if (j) { b.vx = damp(b.vx, Math.sin(t * 0.8 + b.seed * 20) * 1.6, 1.1, dt); b.vz = damp(b.vz, 0, 1.4, dt); b.vy = damp(b.vy, 3.4 + 2 * b.seed, 1.0, dt); if (b.z > -3 && Math.abs(b.x) < 11 && b.y > -8 && b.y < 11) b.vx += (b.x < 0 ? -1 : 1) * 42 * dt; } else { b.vy -= 34 * dt; const q0 = Math.exp(-1.6 * dt); b.vx *= q0; b.vz *= q0; b.vy *= q0; }
          b.x += b.vx * dt - f.vel.x * back; b.y += b.vy * dt - f.vel.y * back; b.z += b.vz * dt; if (b.age > b.life || b.y > top + 4 || b.y < -hh - f.pos.y - 5) { if (j && b.y < top) burst(b); continue; } list[k++] = b;
          const g = Math.min(1, b.age * (j ? 3.5 : 9)) * (j ? 1 : 1 - clamp01((b.age - b.life + 0.5) * 2)) * clamp01(reveal * 1.6), wob = j ? 1 + 0.03 * Math.sin(t * 5 + b.seed * 30) : 1; airF.set(m++, b.x, b.y, b.z, b.r * g * wob, b.film, 0.95, b.seed, 0, 0.6, 0.8);
        } list.length = k; } airF.flush(m);
        if (reveal < 0.02) bubs.length = floc.length = 0;

        // --- brows up: splash
        if (on.browUp && reveal > 0.5) for (let i = 0; i < 46 * detail; i++) { const a = rnd() * TAU, up = 28 + rnd() * 30, sx = Math.sin(a); v.set(sx * 9.5, 9 + rnd() * 7, Math.cos(a) * 7 - 3).applyQuaternion(f.quat); spray(v.x, v.y, v.z, sx * (14 + rnd() * 20), up * 0.9, Math.cos(a) * 10, 1.1 + rnd() * 2.1, 0.9 + rnd() * 0.5); }
        drops.opacity = clamp01(reveal * 1.5); drops.update(dt);

        function fling(a: number, up: number) { if (floc.length >= NF) return; const chin = up === 0 && rnd() < 0.55; if (chin) { mark(f, v, rnd() < 0.5 ? 365 : 136); v.y -= rnd() * 3; } else onHead(a, 0.9, 4, v); v.applyQuaternion(f.quat); w.set(Math.sin(a), 0, Math.cos(a)).applyQuaternion(f.quat); floc.push({ x: v.x, y: v.y, z: v.z, vx: w.x * (6 + up) - f.vel.x * 0.25, vy: 9 + up + rnd() * 6 - f.vel.y * 0.2, vz: w.z * 6, r: 0.3 + 0.6 * rnd(), age: 0, life: 1.3 + rnd() * 0.9, seed: rnd(), film: 0 }); }
      },
      dispose() { free([head, air]); paint.dispose(); steam.dispose(); },
    };
  },
};
export default def;
