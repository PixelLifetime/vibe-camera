import { THREE, V, mat, ball, plate, put, taperTube, headShell, onHead, canvasTexture, patch, fuzz, noise3, Particles, FacePaint, Overlay, Spring, Wobble, mark, pop, clamp01, damp, lerp, smooth01, TAU, EYE_L, EYE_R, type VibeDef } from '../kit/index.ts';

/** Carnival Float: a fan of long feathers that shakes with the samba, a jewelled sun on the forehead, and one small brown bird that nobody invited. */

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
/** A cut stone, flat facets, face to +z, radius 1. */
const gem = (n = 8, deep = 0.55) => {
  const P: THREE.Vector3[] = [], ring = (r: number, z: number, o: number) => Array.from({ length: n }, (_, i) => V(Math.cos(((i + o) / n) * TAU) * r, Math.sin(((i + o) / n) * TAU) * r, z)), a = ring(1, 0, 0), b = ring(0.78, deep * 0.72, 0.5), c = ring(0.5, deep, 0), m = V(0, 0, deep);
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; P.push(a[i], a[j], b[i], a[j], b[j], b[i], b[i], b[j], c[j], b[i], c[j], c[i], c[i], c[j], m); }
  const g = new THREE.BufferGeometry().setFromPoints(P); g.computeVertexNormals(); return g;
};
/** A small pearl. */
const bead = (r = 1) => new THREE.SphereGeometry(r, 7, 5);
const facet = (a: string, b: string): Ink => (c, _u, _v, _p, n) => { const h = Math.sin(n.x * 37 + n.y * 53) * 0.5 + 0.5; c.copy(C(a)).lerp(C(b), h * 0.75 + 0.1 * n.y); };

/** Long feathers in one draw call. Each has a root, a direction and a face; the shader bends it into an arch and lets it tremble. */
class Plumes {
  readonly mesh: THREE.Mesh; readonly uni = { uShake: { value: 0 }, uT: { value: 0 }, uPos: { value: 0 }, uLag: { value: new THREE.Vector2() }, uGlint: { value: 0 } };
  private root: THREE.InstancedBufferAttribute; private dir: THREE.InstancedBufferAttribute; private face: THREE.InstancedBufferAttribute;
  constructor(sheet: THREE.Texture, list: { cell: number; w: number; a: string; b: string; curl: number; soft: number }[], seg = 9) {
    const n = list.length, q = grid(4, seg, (u, v, o) => o.set(u * 2 - 1, v, 0)), g = new THREE.InstancedBufferGeometry(); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv); g.setAttribute('normal', q.attributes.normal);
    const at = (k: number, f: (i: number, o: number[]) => void) => { const o: number[] = []; for (let i = 0; i < n; i++) f(i, o); return new THREE.InstancedBufferAttribute(new Float32Array(o), k); }, dyn = () => new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
    g.setAttribute('aRoot', (this.root = dyn())); g.setAttribute('aDir', (this.dir = dyn())); g.setAttribute('aFace', (this.face = dyn()));
    g.setAttribute('aA', at(3, (i, o) => { const c = C(list[i].a); o.push(c.r, c.g, c.b); })); g.setAttribute('aB', at(3, (i, o) => { const c = C(list[i].b); o.push(c.r, c.g, c.b); })); g.setAttribute('aK', at(4, (i, o) => o.push(list[i].cell, list[i].w, list[i].curl, list[i].soft)));
    g.instanceCount = n;
    const m = patch(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.8, alphaTest: 0.42, alphaToCoverage: true, envMapIntensity: 0.35 }), 'plumes', (s) => {
      Object.assign(s.uniforms, this.uni, { uSheet: { value: sheet } });
      s.vertexShader = `attribute vec4 aRoot,aDir,aFace,aK; attribute vec3 aA,aB; uniform float uShake,uT,uPos; uniform vec2 uLag; varying vec3 vA,vB; varying vec2 vF; varying float vV;\n` + s.vertexShader
        .replace('#include <beginnormal_vertex>', `float id=float(gl_InstanceID), k=position.y, L=aRoot.w, k2=pow(k,1.6);
          vec3 D=normalize(aDir.xyz), N=normalize(aFace.xyz-D*dot(aFace.xyz,D)), S=cross(D,N);
          float side=(aFace.w+uLag.x)*k2+aK.w*uShake*k2*sin(uPos*12.566+id*2.4)*0.20+0.035*aK.w*k2*sin(uT*1.7+id*1.3);
          float back=(aDir.w+uLag.y)*k2+aK.w*uShake*k2*sin(uPos*12.566+id*1.1+1.0)*0.10;
          float x=position.x*aK.y*0.5, roll=aK.z*x*x;
          vec3 objectNormal=normalize(N+S*position.x*0.45*-1.0-D*back*1.4);`)
        .replace('#include <begin_vertex>', `vec3 transformed=aRoot.xyz+D*L*(k-0.32*(side*side+back*back)*k)+S*(x+L*side)+N*(L*back-abs(x)*0.16-roll);
          vA=aA; vB=aB; vV=k; vF=vec2((aK.x+position.x*0.5+0.5)/4.0,k);`);
      s.fragmentShader = `uniform sampler2D uSheet; uniform float uGlint,uT; varying vec3 vA,vB; varying vec2 vF; varying float vV;\n` + s.fragmentShader
        .replace('#include <map_fragment>', `vec4 tx=texture2D(uSheet,vF); vec3 fc=mix(vA,vB,smoothstep(0.25,0.95,vV+(tx.r-0.5)*0.35)); fc=mix(fc,vec3(1.0,0.62,0.10),tx.g); fc=mix(fc,vec3(0.10,0.02,0.30),tx.b);
          fc*=(0.18+1.0*tx.r)*mix(0.22,1.0,smoothstep(0.05,0.62,vV)); diffuseColor=vec4(fc,tx.a);`)
        .replace('#include <opaque_fragment>', `float fz=pow(1.0-abs(dot(normalize(vViewPosition),normal)),2.0); outgoingLight+=diffuseColor.rgb*(0.06+0.25*fz+uGlint*tx.r*tx.r*0.55*(0.55+0.45*sin(vV*24.0-uT*9.0)));\n#include <opaque_fragment>`);
    });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false;
  }
  /** Root, direction, face, length; `side` and `back` bend it. */
  set(i: number, x: number, y: number, z: number, dx: number, dy: number, dz: number, fx: number, fy: number, fz: number, len: number, side: number, back: number) { this.root.setXYZW(i, x, y, z, len); this.dir.setXYZW(i, dx, dy, dz, back); this.face.setXYZW(i, fx, fy, fz, side); }
  done() { this.root.needsUpdate = this.dir.needsUpdate = this.face.needsUpdate = true; }
}
/** Four feathers side by side: broad and drooping, long with an eye spot, fluffy down, slim. Red = light and dark, green = gold, blue = the dark of the eye. */
function sheetOf(rnd: () => number) {
  return canvasTexture(1024, 512, (c) => {
    c.lineCap = 'round';
    const barb = (cx: number, y: number, s: number, l: number, up: number, g: number, w: number) => { c.strokeStyle = `rgb(${g},0,0)`; c.lineWidth = w; c.beginPath(); c.moveTo(cx, y); c.quadraticCurveTo(cx + s * l * 0.55, y - up * 0.25, cx + s * l, y - up); c.stroke(); };
    const make = (cell: number, prof: (k: number) => number, step: number, up: number, w: number, gap: number, wild: number) => {
      const cx = cell * 256 + 128, holes = Array.from({ length: gap }, () => [rnd() > 0.5 ? 1 : -1, 0.2 + rnd() * 0.7]);
      for (let i = 0, y = 500; y > 66; i++, y -= step) for (const s of [-1, 1]) { const k = (500 - y) / 470; if (holes.some(([h, q]) => h === s && Math.abs(q - k) < 0.007)) continue; const l = prof(k) * 118 * (1 - wild * rnd()); if (l > 2) barb(cx, y, s, l, up * (0.8 + 0.4 * k), 120 + rnd() * 100 + 35 * Math.sin(y * 0.21 + s), w); }
      for (let i = 0; i <= 26; i++) { const a = ((i / 26) * 2 - 1) * 1.05, l = (0.8 + 0.2 * rnd()) * 62 * Math.min(1, prof(0.93) + 0.25) * (1 - 0.18 * Math.abs(a)); c.strokeStyle = `rgb(${130 + rnd() * 90},0,0)`; c.lineWidth = w; c.beginPath(); c.moveTo(cx + Math.sin(a) * 8, 74); c.quadraticCurveTo(cx + Math.sin(a) * l * 0.6, 74 - l * 0.4, cx + Math.sin(a) * l * 0.95, 74 - Math.cos(a * 0.7) * l); c.stroke(); }
      c.strokeStyle = 'rgb(250,0,0)'; c.lineWidth = 5; c.beginPath(); c.moveTo(cx, 512); c.lineTo(cx, 300); c.stroke(); c.lineWidth = 2.6; c.beginPath(); c.moveTo(cx, 310); c.lineTo(cx, 60); c.stroke();
    };
    make(0, (k) => Math.pow(Math.sin(Math.PI * clamp01(0.06 + 0.92 * Math.pow(k, 0.9))), 0.62) * clamp01(k * 5 + 0.25), 1.5, 40, 3.2, 7, 0.10);
    make(1, (k) => (k < 0.62 ? 0.42 * clamp01(k * 4) + 0.06 * Math.sin(k * 30) : 0.42 + 0.55 * Math.sin((Math.PI * (k - 0.62)) / 0.4)) * (k > 0.98 ? 0.4 : 1), 1.5, 36, 3, 4, 0.12);
    make(2, (k) => 0.95 * Math.pow(Math.sin(Math.PI * clamp01(0.12 + 0.85 * k)), 0.5), 2.6, 26, 1.7, 0, 0.45);
    make(3, (k) => 0.42 * Math.pow(Math.sin(Math.PI * clamp01(0.1 + 0.9 * k)), 0.7), 1.6, 34, 3, 3, 0.12);
    // the eye spot
    c.globalCompositeOperation = 'source-atop'; const E = (y: number, rx: number, ry: number, s: string) => { c.fillStyle = s; c.beginPath(); c.ellipse(384, y, rx, ry, 0, 0, TAU); c.fill(); };
    E(108, 74, 82, 'rgba(210,235,0,0.92)'); E(114, 56, 62, 'rgba(230,0,0,0.9)'); E(120, 36, 42, 'rgb(150,0,255)'); E(110, 13, 16, 'rgb(240,235,0)');
    for (let i = 0; i < 60; i++) { c.strokeStyle = 'rgba(40,0,0,0.25)'; c.lineWidth = 1; c.beginPath(); c.moveTo(384, 190 - i * 2.8); c.lineTo(384 + (i % 2 ? 90 : -90), 150 - i * 2.8); c.stroke(); }
  }, { linear: true });
}
/** Overlapping sequins on a smooth surface: each disc is tilted a little its own way, so it flashes when the head moves. */
const sequins = (m: THREE.MeshStandardMaterial, nu: number, nv: number, uT: THREE.IUniform) => patch(m, `seq${nu}x${nv}`, (s) => {
  s.uniforms.uSq = uT; s.vertexShader = 'varying vec2 vSq;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vSq=uv;');
  s.fragmentShader = `varying vec2 vSq; uniform float uSq; vec2 sqId; float sqR; float sqH(vec2 q){ q=fract(q*vec2(123.34,456.21)); q+=dot(q,q+45.32); return fract(q.x*q.y); }\n` + s.fragmentShader
    .replace('#include <color_fragment>', `#include <color_fragment>\n vec2 sq=vSq*vec2(${nu.toFixed(1)},${nv.toFixed(1)}); float ro=floor(sq.y); sq.x+=0.5*mod(ro,2.0); sqId=vec2(floor(sq.x),ro); vec2 sf=vec2(fract(sq.x)-0.5,fract(sq.y)-0.38); sqR=length(sf*vec2(1.0,0.86)); diffuseColor.rgb*=0.72+0.5*sqH(sqId); diffuseColor.rgb*=mix(1.0,0.22,smoothstep(0.42,0.56,sqR))*mix(0.25,1.0,smoothstep(0.03,0.08,sqR));`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n normal=normalize(normal+vec3(sqH(sqId+3.1)-0.5,sqH(sqId+7.7)-0.5,0.0)*0.75);`)
    .replace('#include <opaque_fragment>', `float tw=fract(sqH(sqId+1.3)*7.0+uSq*0.35+normal.x*2.0+normal.y*1.5); outgoingLight+=(diffuseColor.rgb*1.4+0.5)*smoothstep(0.93,0.99,tw)*smoothstep(0.45,0.2,sqR);\n#include <opaque_fragment>`);
});

const def: VibeDef = {
  id: 'carnival',
  colors: ['#d81b78', '#ffd257'],
  create({ rnd, detail }) {
    const head = new THREE.Group(), torso = new THREE.Group(), air = new THREE.Group(), uT = { value: 0 };
    const mixTo = (c: THREE.Color, a: THREE.Color, b: THREE.Color, k: number) => c.copy(a).lerp(b, clamp01(k));
    const GOLD: Ink = (c, _u, _v, p) => { mixTo(c, C('#ffca55'), C('#a85c12'), 0.35 + 0.5 * noise3(p.x * 1.4, p.y * 1.4, p.z * 1.4)); };

    // --- a close cap of sequins, down in front of the ears, with a gold border and drops of pearl
    const edge = (a: number) => { const s = Math.abs(a); return s < 0.5 ? 0.47 + 0.06 * Math.cos(s * 6.283) * -1 : s < 1.15 ? lerp(0.53, 0.02, smooth01((s - 0.5) / 0.65)) : lerp(0.02, -0.5, smooth01((s - 1.15) / 0.6)); };
    const cap = new THREE.Mesh(headShell(edge, (_a, k) => 0.7 + 1.5 * Math.sin(Math.min(1, k * 2) * Math.PI * 0.5), 84, 18), sequins(mat.metal('#d3126e', { roughness: 0.3, metalness: 0.75, side: THREE.DoubleSide, envMapIntensity: 1.2 }), 84, 26, uT)); head.add(cap);

    const J = Object.fromEntries(['hat', 'sun', 'rays', 'dropL', 'dropR'].map((n) => [n, new THREE.Group()])) as Record<string, THREE.Group>, JN = Object.keys(J), id = (n: string) => JN.indexOf(n), jRoot = new THREE.Group(), jw = new Bag();
    jRoot.add(J.hat, J.dropL, J.dropR); J.hat.add(J.sun, J.rays);
    const rimAt = (a: number, up: number, out: number) => onHead(a, edge(a) + up, 0.9 + out);
    jw.add(taperTube(Array.from({ length: 41 }, (_, i) => rimAt(-2.1 + (i / 40) * 4.2, 0.0, 0.05)), () => 0.34, 84, 6), GOLD, 0, 0.26, 1);
    jw.add(taperTube(Array.from({ length: 41 }, (_, i) => rimAt(-2.1 + (i / 40) * 4.2, 0.13, 0.45)), () => 0.2, 84, 4), GOLD, 0, 0.26, 1);
    const cutsA: [string, string][] = [['#0c8f8c', '#58f0dc'], ['#c30d5e', '#ff7fb6'], ['#e2640a', '#ffc04a']];
    for (let i = 0; i < 27; i++) { const a = -1.75 + i * (3.5 / 26), p = rimAt(a, 0.065, 0.3), n = V(Math.sin(a), 0.15, Math.cos(a)); jw.add(gem(6, 0.6).applyMatrix4(frame(p, V(0, 1, 0), n).scale(V(0.4, 0.44, 0.4))), facet(...cutsA[i % 3]), 0, 0.08, 0.1, 0.35); }
    for (let i = 0; i < 15; i++) { const a = -0.77 + i * 0.11, p = rimAt(a, -0.05, 0.1); p.y -= 0.35 + 0.28 * Math.cos((i - 7) * 0.42); jw.add(put(bead(i % 2 ? 0.22 : 0.3), p.x, p.y, p.z, 0, 0, 0, [1, 1.35, 1]), '#fff0e2', 0, 0.15, 0.1, 0.08); }

    // --- the diadem: gold scallops around a sun of sequins
    const crownH = (a: number) => 2.1 + 4.4 * Math.exp(-((a / 0.5) ** 2)) + 1.5 * Math.pow(Math.abs(Math.cos(a * 3.6)), 0.8) * clamp01(1.5 - Math.abs(a));
    const crownAt = (a: number, k: number, off: number, o: THREE.Vector3) => { onHead(a, edge(a) + 0.12, 1.25, o); const h = crownH(a) * k; o.x += Math.sin(a) * (h * 0.22 + off); o.z += Math.cos(a) * (h * 0.10 + off); o.y += h; return o; };
    for (const s of [1, -1]) jw.add(grid(72, 7, (u, k, o) => { crownAt((u * 2 - 1) * 1.32, k, s * 0.12, o); }), (c, u, k) => { const w = Math.abs(Math.cos((u * 2 - 1) * 1.32 * 3.6)); mixTo(c, C('#a3560c'), C('#ffce5c'), 0.35 + 0.4 * k + 0.35 * Math.sin(k * 16 + w * 7) * (1 - k)); }, 0, 0.3, 1);
    jw.add(taperTube(Array.from({ length: 73 }, (_, i) => crownAt(-1.32 + (i / 72) * 2.64, 1, 0, V())), () => 0.21, 110, 5), GOLD, 0, 0.2, 1);
    for (const a of [-1.05, -0.72, 0.72, 1.05]) { const p = crownAt(a, 0.52, 0.22, V()), big = Math.abs(a) < 0.9; jw.add(gem(10, 0.5).applyMatrix4(frame(p, V(Math.sin(a) * 0.22, 1, Math.cos(a) * 0.1), V(Math.sin(a), 0, Math.cos(a))).scale(V(big ? 0.85 : 0.7, big ? 1.15 : 0.95, 0.8))), facet(...(big ? cutsA[0] : cutsA[2])), 0, 0.06, 0.1, 0.4); }
    for (const s of [-1, 1]) for (const [a0, k0, r, dir] of [[0.47, 0.42, 0.95, 1], [0.86, 0.68, 0.62, -1], [0.9, 0.24, 0.5, 1], [1.17, 0.55, 0.42, -1]]) jw.add(taperTube(Array.from({ length: 15 }, (_, i) => { const th = i * 0.62, q = r * (1 - i / 17); return crownAt(s * (a0 + (dir * Math.cos(th) * q) / 11), k0 + (Math.sin(th) * q) / crownH(a0), 0.24, V()); }), (k) => 0.15 - 0.07 * k, 26, 5), GOLD, 0, 0.16, 1);
    for (let i = 0; i < 25; i++) { const a = -1.3 + i * (2.6 / 24), p = crownAt(a, 1, 0, V()); p.y += 0.25; jw.add(put(bead(0.27), p.x, p.y, p.z), '#fff0e2', 0, 0.14, 0.1, 0.08); }
    // the sun itself, on a joint of its own; its rays turn behind it
    J.sun.position.set(0, 12.3, 7.1); J.sun.rotation.x = -0.16; J.rays.position.set(0, 12.3, 6.7); J.rays.rotation.x = -0.16;
    for (let i = 0; i < 18; i++) {
      const L = i % 2 ? 2.1 : 3.1, w = i % 2 ? 0.42 : 0.62, wav = i % 2 ? 0 : 0.32;
      const r = plate((s) => { s.moveTo(-w, 0); s.bezierCurveTo(-w - wav, L * 0.35, wav, L * 0.6, 0.05 + wav * 0.5, L); s.bezierCurveTo(wav + 0.25, L * 0.6, w - wav * 0.4, L * 0.35, w, 0); }, 0.16, 0.09, 5, 1);
      jw.add(put(r, 0, 2.55, 0).applyMatrix4(new THREE.Matrix4().makeRotationZ((i / 18) * TAU)), (c, _u, _v, p) => { const q = Math.hypot(p.x, p.y); mixTo(c, C('#f06a0a'), C('#ffcf50'), (q - 2.4) / 2.6); }, id('rays'), 0.22, 1, 0.12);
    }
    jw.add(grid(40, 7, (u, v, o) => { const a = u * TAU, r = v * 2.95; o.set(Math.cos(a) * r, Math.sin(a) * r, 0.75 * (1 - v * v) + 0.12); }, true), '#c96a10', id('sun'), 0.4, 0.8);
    for (let ring = 0, m = 0; ring < 4; ring++) { const r = 2.72 - ring * 0.42, n = Math.round((TAU * r) / 0.5); for (let i = 0; i < n; i++, m++) { const a = ((i + (ring % 2) * 0.5) / n) * TAU, z = 0.75 * (1 - (r / 2.95) ** 2) + 0.24, d = new THREE.CircleGeometry(0.37, 9); d.applyMatrix4(frame(V(Math.cos(a) * r, Math.sin(a) * r, z), V(Math.cos(a), Math.sin(a), 0.1), V(Math.cos(a) * 0.35 + rnd() * 0.5 - 0.25, Math.sin(a) * 0.35 + rnd() * 0.5 - 0.25, 1))); jw.add(d, ['#ffb21c', '#ff7d1a', '#ffd23f', '#ff5a3c'][ring], id('sun'), 0.2, 0.85, 0.22); } }
    jw.add(put(gem(12, 0.7), 0, 0, 0.62, 0, 0, 0, [1.25, 1.25, 1.1]), facet('#b8075a', '#ff86bd'), id('sun'), 0.05, 0.1, 0.55); jw.add(put(new THREE.TorusGeometry(1.3, 0.16, 6, 26), 0, 0, 0.72), GOLD, id('sun'), 0.18, 1);
    for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU; jw.add(put(bead(0.17), Math.cos(a) * 2.95, Math.sin(a) * 2.95, 0.16), '#fff3e4', id('sun'), 0.14, 0.1, 0.1); }
    // drops that dangle beside the ears
    for (const [n, s] of [['dropL', 1], ['dropR', -1]] as const) {
      J[n].position.set(s * 9.5, 1.4, -0.4); const j = id(n);
      jw.add(taperTube([V(0, 0.3, 0), V(0, -2.8, 0), V(0, -5.2, 0)], () => 0.08, 8, 5), GOLD, j, 0.25, 1);
      [[0, 0.55, 2], [-1.5, 0.72, 0], [-3.5, 1.05, 1]].forEach(([y, r, k]) => { for (const f of [0, Math.PI]) jw.add(put(gem(8, 0.5), 0, y, 0, 0, f, 0, [r * 0.8, r * 1.15, r * 0.7]), facet(...cutsA[k]), j, 0.06, 0.1, 0.42); jw.add(put(new THREE.TorusGeometry(r, 0.09, 5, 18), 0, y, 0, 0, 0, 0, [0.86, 1.2, 1]), GOLD, j, 0.2, 1); });
      jw.add(put(bead(0.34), 0, -5.2, 0, 0, 0, 0, [1, 1.4, 1]), '#fff0e2', j, 0.14, 0.1, 0.1);
    }
    const jewels = jw.mesh(Object.values(J), { envMapIntensity: 1.35 }); head.add(jewels);

    // --- the fan. Rows from front to back; the last row stays folded until the mouth opens
    const sheet = sheetOf(rnd), fan: { a: number; row: number; len: number; z: number; r0: number }[] = [], spec: { cell: number; w: number; a: string; b: string; curl: number; soft: number }[] = [];
    const rows = [
      { n: 17, sp: 1.62, up: 8.4, wide: 7.2, z: -4.6, r0: 7.2, cell: 2, w: 5.0, a: '#f0700c', b: '#ffc62e', soft: 1.2 },
      { n: 15, sp: 1.56, up: 12.0, wide: 9.2, z: -6.0, r0: 6.4, cell: 0, w: 4.6, a: '#8f0550', b: '#f51f86', soft: 1.0 },
      { n: 16, sp: 1.5, up: 15.2, wide: 11.2, z: -7.4, r0: 6.4, cell: 0, w: 4.4, a: '#d23a08', b: '#ff9a1c', soft: 0.9 },
      { n: 13, sp: 1.42, up: 18.6, wide: 12.6, z: -8.6, r0: 6.4, cell: 1, w: 4.5, a: '#075a72', b: '#12c4b2', soft: 0.8 },
      { n: 17, sp: 1.6, up: 32, wide: 18, z: -10.2, r0: 6.4, cell: 1, w: 6.0, a: '#5b17a8', b: '#f0188a', soft: 0.7 },
    ];
    rows.forEach((r, row) => { for (let i = 0; i < r.n; i++) { const u = r.n > 1 ? (i / (r.n - 1)) * 2 - 1 : 0, a = u * r.sp, len = lerp(r.wide, r.up, Math.pow(Math.max(0, Math.cos(a * 0.92)), 1.1)) * (0.95 + rnd() * 0.1); fan.push({ a, row, len, z: r.z - Math.abs(u) * 0.8 + (i % 2) * 0.35, r0: r.r0 }); spec.push({ cell: r.cell, w: r.w * (0.92 + rnd() * 0.16), a: r.a, b: r.b, curl: 0.05, soft: r.soft }); } });
    const plumes = new Plumes(sheet, spec); head.add(plumes.mesh);

    // --- shoulder feathers with a jewelled collar under them
    const boa: { p: THREE.Vector3; d: THREE.Vector3; n: THREE.Vector3; len: number; side: number }[] = [], bspec: typeof spec = [];
    for (let row = 0; row < 3; row++) for (let i = 0; i < 16; i++) {
      const k = Math.abs(i - 7.5) / 7.5, a = lerp(0, 2.5, k) * (i > 7 ? 1 : -1), r = 10.6 + row * 1.0, p = V(Math.sin(a) * r * 1.05, -14.4 - row * 1.5 - 2.6 * Math.max(0, Math.cos(a)), -4.4 + Math.cos(a) * r * 0.78), d = V(Math.sin(a) * 1, 0.55 - row * 0.62 - 0.35 * Math.max(0, Math.cos(a)), Math.cos(a) * 0.55).normalize();
      boa.push({ p, d, n: V(Math.sin(a) * 0.4, 0.9, 0.9 + Math.cos(a) * 0.4), len: (row === 0 ? 7.4 : 8.6) * (0.9 + rnd() * 0.2) * (0.7 + 0.32 * Math.sin((0.2 + 0.8 * k) * Math.PI)), side: (rnd() - 0.5) * 0.25 });
      bspec.push(row === 0 ? { cell: 2, w: 5.4, a: '#f0700c', b: '#ffc62e', curl: 0.03, soft: 0.8 } : row === 1 ? { cell: 2, w: 5.6, a: '#07636f', b: '#18cdb8', curl: 0.04, soft: 0.8 } : { cell: 2, w: 5.6, a: '#8f0550', b: '#f51f86', curl: 0.04, soft: 0.8 });
    }
    const shoulders = new Plumes(sheet, bspec, 6); torso.add(shoulders.mesh);
    const collarAt = (a: number, k: number, o: THREE.Vector3) => { const r = lerp(7.6, 11.6, k); return o.set(Math.sin(a) * r * 1.05, lerp(-12.2, -14.6, k) - 2.9 * Math.max(0, Math.cos(a)) * (0.5 + 0.7 * k), -4.4 + Math.cos(a) * r * 0.8); };
    const cj = new THREE.Group(), cb = new Bag(), o1 = V(), o2 = V();
    const collarG = grid(96, 5, (u, k, o) => { collarAt(u * TAU - Math.PI, k, o); }, true), collar = new THREE.Mesh(collarG, sequins(mat.metal('#0aa79c', { roughness: 0.3, metalness: 0.75, side: THREE.DoubleSide, envMapIntensity: 1.2 }), 120, 10, uT)); torso.add(collar);
    for (const k of [0, 1]) cb.add(taperTube(Array.from({ length: 65 }, (_, i) => collarAt((i / 64) * TAU - Math.PI, k, V())), () => 0.27, 90, 5), GOLD, 0, 0.24, 1);
    for (let i = 0; i < 17; i++) { const a = -1.36 + i * 0.17, big = i % 2 === 0; collarAt(a, 0.5, o1); collarAt(a, 0.3, o2); const up = o2.clone().sub(o1), n = V(Math.sin(a), 0.75, Math.cos(a)); cb.add(gem(8, 0.5).applyMatrix4(frame(o1.addScaledVector(n, 0.15), up, n).scale(V(big ? 0.85 : 0.5, big ? 1.1 : 0.55, 0.7))), facet(...cutsA[big ? 1 : 2]), 0, 0.06, 0.1, 0.42); }
    torso.add(cb.mesh([cj], { envMapIntensity: 1.35 }));

    // --- the bird: small, brown, round, and sure that all this is for him
    const B = Object.fromEntries(['body', 'head', 'jaw', 'lidL', 'lidR', 'wingL', 'wingR', 'tail', 'legL', 'legR'].map((n) => [n, new THREE.Group()])) as Record<string, THREE.Group>, BN = Object.keys(B), bid = (n: string) => BN.indexOf(n), bird = new THREE.Group(), bb = new Bag(), seat = new THREE.Group();
    seat.add(B.body, B.legL, B.legR); B.body.add(B.head, B.wingL, B.wingR, B.tail); B.head.add(B.jaw, B.lidL, B.lidR);
    B.body.position.y = 1.15; B.head.position.set(0, 3.5, 0.35); B.jaw.position.set(0, 0.42, 1.05); B.lidL.position.set(0.66, 0.98, 0.82); B.lidR.position.set(-0.66, 0.98, 0.82); B.wingL.position.set(1.65, 2.6, 0.1); B.wingR.position.set(-1.65, 2.6, 0.1); B.tail.position.set(0, 0.8, -1.3); B.legL.position.set(0.55, 1.2, 0.2); B.legR.position.set(-0.55, 1.2, 0.2);
    const bark = C('#4e2c15'), tan = C('#94602f'), cream = C('#d9ac70'), dark = C('#24120a');
    const coat = (joint: string, c0: THREE.Vector3, r: THREE.Vector3, rowsN: number, len: number, wid: number, col: (c: THREE.Color, a: number, k: number) => void, keep: (a: number, e: number) => boolean) => {
      const n = V(), p = V(), down = V(), c = new THREE.Color(), tip = new THREE.Color();
      for (let i = 0; i < rowsN; i++) { const k = i / (rowsN - 1), e = lerp(1.25, -1.2, k), m = Math.max(4, Math.round((Math.cos(e) * TAU * r.x) / (wid * 0.62)));
        for (let j = 0; j < m; j++) { const a = ((j + (i % 2) * 0.5) / m) * TAU - Math.PI + (rnd() - 0.5) * 0.12; if (!keep(a, e)) continue;
          n.set(Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a)); p.copy(n).multiply(r).add(c0); n.divide(r).normalize(); down.set(Math.sin(e) * Math.sin(a) * r.x, -Math.cos(e) * r.y, Math.sin(e) * Math.cos(a) * r.z).normalize().addScaledVector(n, 0.24);
          col(c, a, k); c.multiplyScalar(0.85 + rnd() * 0.3); tip.copy(c).lerp(C('#ffe9c8'), 0.22); const base = c.clone().multiplyScalar(0.55);
          bb.add(leaf(len * (0.9 + rnd() * 0.25), wid, 0.16, 0.25, 3).applyMatrix4(frame(p, down, n)), (o, u, v) => o.copy(v < 0.5 ? base : c).lerp(v < 0.5 ? c : tip, v < 0.5 ? v * 2 : (v - 0.5) * 2 * (u > 0.1 && u < 0.9 ? 0.5 : 1)), bid(joint), 0.65); } }
    };
    bb.add(put(ball(1, 2), 0, 1.75, 0, 0, 0, 0, [1.75, 1.95, 1.6]), '#8a5a35', bid('body'), 0.8); bb.add(put(ball(1, 2), 0, 0.85, 0, 0, 0, 0, [1.28, 1.22, 1.22]), '#8a5a35', bid('head'), 0.8);
    coat('body', V(0, 1.75, 0.1), V(1.85, 2.0, 1.72), 9, 1.05, 0.8, (c, a, k) => { const f = Math.abs(a); mixTo(c, cream, tan, clamp01((f - 0.75) * 1.6) + (Math.sin(a * 9 + k * 14) > 0.72 && f < 1.1 && k > 0.2 ? 0.8 : 0)); if (f > 1.3) c.lerp(bark, clamp01((f - 1.3) * 1.6)); }, () => true);
    coat('head', V(0, 0.85, 0), V(1.33, 1.27, 1.27), 7, 0.72, 0.6, (c, a, k) => { const f = Math.abs(a); mixTo(c, bark, tan, k * 1.3 - 0.1); if (f < 1.2 && k > 0.62) c.copy(cream); if (f > 0.7 && f < 1.6 && k > 0.35 && k < 0.7) c.copy(dark); }, (a, e) => Math.abs(a) > 0.95 || e > 0.8 || e < -0.3);
    for (const s of [-1, 1]) {
      bb.add(put(ball(0.52, 2), s * 0.62, 0.95, 0.84), '#ffffff', bid('head'), 0.12, 0, 0.12); bb.add(put(ball(0.33, 2), s * 0.7, 0.93, 1.1, 0, 0, 0, [1, 1.1, 0.8]), '#160b06', bid('head'), 0.08); bb.add(put(ball(0.1, 1), s * 0.7 + 0.12, 1.1, 1.36), '#ffffff', bid('head'), 0.1, 0, 0.5);
      bb.add(put(grid(12, 5, (u, v, o) => { const a = u * Math.PI, b = v * Math.PI * 0.52; o.set(Math.cos(a) * 0.57, Math.sin(a) * Math.cos(b) * 0.57, Math.sin(a) * Math.sin(b) * 0.57); }), 0, 0, 0), (c, _u, v) => { c.copy(v > 0.85 ? dark : C('#9a6a40')); }, bid(s > 0 ? 'lidL' : 'lidR'), 0.6);
      for (let i = 0; i < 4; i++) bb.add(put(leaf(1.15 - i * 0.14, 0.42, 0.1, 0.2, 2), s * (0.22 + i * 0.13), 1.5 - i * 0.03, 1.02 - i * 0.06, 0.1, 0, -s * (0.95 + i * 0.14)), i % 2 ? '#2a170c' : '#4a2c18', bid('head'), 0.7);
      // wings on the hips
      for (let i = 0; i < 6; i++) bb.add(put(leaf(2.0 + i * 0.16, 0.85, 0.12, 0.2, 4), 0, 0, 0, 0, s * 1.57, 0).applyMatrix4(new THREE.Matrix4().makeRotationX(Math.PI - 0.12 * i + 0.2)).applyMatrix4(new THREE.Matrix4().makeTranslation(s * i * 0.03, 0, 0.35 - i * 0.12)), (c, _u, v) => { mixTo(c, tan, bark, v * 1.5); if (v > 0.72 && v < 0.95) c.copy(cream); }, bid(s > 0 ? 'wingL' : 'wingR'), 0.6);
      const leg = bid(s > 0 ? 'legL' : 'legR'); bb.add(taperTube([V(0, 0.2, 0), V(0, -0.6, 0.05), V(0, -1.08, 0.05)], () => 0.13, 5, 5), '#e08a3a', leg, 0.5); for (const a of [-0.6, 0, 0.6]) bb.add(taperTube([V(0, -1.05, 0.05), V(Math.sin(a) * 0.45, -1.02, 0.5), V(Math.sin(a) * 0.75, -1.15, 0.85)], (k) => 0.12 - 0.06 * k, 5, 5), '#e08a3a', leg, 0.5);
    }
    bb.add(put(new THREE.ConeGeometry(0.52, 1.35, 8), 0, 0.62, 1.68, Math.PI / 2 - 0.05, 0, 0, [1, 1, 0.75]), (c, _u, v) => { mixTo(c, C('#ffb44a'), C('#c96a16'), v); }, bid('head'), 0.35); bb.add(put(new THREE.ConeGeometry(0.34, 0.85, 8), 0, -0.05, 0.4, Math.PI / 2 + 0.1, 0, 0, [1, 1, 0.6]), '#d07a1e', bid('jaw'), 0.4); bb.add(put(ball(0.27, 1), 0, 0.42, 1.12, 0, 0, 0, [1, 0.7, 0.8]), '#5a1020', bid('head'), 0.6);
    for (let i = 0; i < 5; i++) { const x = (i - 2) / 2; bb.add(put(leaf(3.0 - Math.abs(x) * 0.4, 0.85, 0.05, 0.2, 5, 1.1), 0, 0, -i * 0.02, -0.35, 0, -x * 0.62), (c, _u, v) => { mixTo(c, bark, tan, v); if ((v > 0.55 && v < 0.7) || v > 0.9) c.copy(cream); }, bid('tail'), 0.6); }
    // what he has collected so far: one pink feather, one stone on a string
    bb.add(put(leaf(2.7, 0.8, 0.35, 0.25, 7, 1.2), 0.1, 2.0, -0.15, -0.35, 0, -0.32), (c, _u, v) => { mixTo(c, C('#a30a5c'), C('#ff5fae'), v * 1.2); }, bid('head'), 0.5, 0, 0.15); bb.add(put(gem(8, 0.5), 0.02, 2.05, 1.86, -0.2, 0, 0, [0.44, 0.52, 0.45]), facet(...cutsA[0]), bid('body'), 0.06, 0.1, 0.5); bb.add(taperTube(Array.from({ length: 9 }, (_, i) => { const a = -1.9 + (i / 8) * 3.8; return V(Math.sin(a) * 1.32, 2.65 + 0.6 * (1 - Math.cos(a)) * 0.6 - 0.2, 0.1 + Math.cos(a) * 1.66); }), () => 0.07, 20, 4), GOLD, bid('body'), 0.3, 1);
    const birdM = bb.mesh(Object.values(B), { envMapIntensity: 0.8 }, 0.35); bird.add(birdM); head.add(bird);

    // --- stones on the skin; each keeps to its place on the live face
    const spots: [number, number, string][] = [[9, 0.42, '#ff4aa0'], [151, 0.3, '#ffc13a']]; for (const [r, l, s, c] of [[35, 265, 0.33, '#36e6cc'], [143, 372, 0.42, '#ff4aa0'], [116, 345, 0.34, '#ffc13a'], [117, 346, 0.5, '#36e6cc'], [118, 347, 0.32, '#ff7a2a'], [50, 280, 0.27, '#ff4aa0'], [156, 383, 0.3, '#ffc13a'], [139, 368, 0.24, '#36e6cc']] as const) spots.push([r, s, c], [l, s, c]);
    const stoneM = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.06, metalness: 0.15, envMapIntensity: 1.8, emissive: '#ffffff', emissiveIntensity: 0.0 }), stones = new THREE.InstancedMesh(gem(8, 0.6), patch(stoneM, 'stone', (s) => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight+=diffuseColor.rgb*0.35;\n#include <opaque_fragment>'); }), spots.length); stones.frustumCulled = false; head.add(stones);
    spots.forEach(([, , c], i) => stones.setColorAt(i, C(c)));

    // --- make-up: turquoise and magenta wings, gold lines, glitter
    const paint = new FacePaint(`float gh(vec2 q){ q=fract(q*vec2(123.34,456.21)); q+=dot(q,q+45.32); return fract(q.x*q.y); }
      vec3 extra(vec3 col, vec3 skin, vec2 uv, vec4 make, vec3 n, float amount){ vec2 q=uv*210.0,i=floor(q),f=fract(q)-0.5; float h=gh(i); float s=smoothstep(0.36,0.1,length(f-(vec2(gh(i+3.0),gh(i+5.0))-0.5)*0.4))*smoothstep(0.75,0.98,fract(h*7.0+uTime*0.12+dot(n.xy,vec2(5.0,4.0)*(h-0.5)*2.0)));
        return col+mix(vec3(1.0,0.9,0.6),mix(vec3(0.6,1.0,0.95),vec3(1.0,0.6,0.85),step(0.5,h)),0.7)*s*texture2D(tFx,uv).b*amount*(0.9+0.9*uBeat); }`), m = paint.make;
    paint.shadeTop(0.13, 0.6);
    for (const [e, s] of [[EYE_L, 1], [EYE_R, -1]] as const) {
      const out = paint.at(s > 0 ? 263 : 33), inn = paint.at(s > 0 ? 362 : 133), brow = paint.at(s > 0 ? 334 : 105), wing = (dx: number, dy: number, th: number) => { const p = new Path2D(); p.moveTo(inn[0] - s * 4, inn[1] - 4); p.bezierCurveTo(inn[0] + s * 34, brow[1] + th * 0.5, out[0] - s * 6, brow[1] + th * 0.2, out[0] + s * dx, out[1] - dy); p.bezierCurveTo(out[0] + s * dx * 0.7, out[1] - dy * 0.2, out[0] + s * 24, out[1] + 14, out[0], out[1] + 6); p.closePath(); return p; };
      paint.soft(m, wing(112, 104, 4), 'rgba(236,28,130,0.62)', 11); paint.soft(m, wing(86, 66, 24), 'rgba(8,176,176,0.8)', 7); { const g = new Path2D(); g.ellipse(inn[0] + s * 8, inn[1] - 16, 30, 16, -s * 0.5, 0, TAU); paint.soft(m, g, 'rgba(255,206,80,0.8)', 9); } paint.soft(m, paint.path(e, { grow: 1.12 }), 'rgba(40,6,44,0.6)', 5);
      paint.soft(paint.fx, wing(112, 104, 4), 'rgb(0,0,200)', 12);
      m.save(); m.strokeStyle = '#ffd35c'; m.lineCap = 'round'; m.lineWidth = 5; m.shadowColor = 'rgba(120,50,0,0.7)'; m.shadowBlur = 5; m.beginPath(); m.moveTo(inn[0] - s * 6, inn[1] + 8); m.quadraticCurveTo(out[0] - s * 28, out[1] + 34, out[0] + s * 60, out[1] - 34); m.stroke();
      const ck = paint.at(s > 0 ? 347 : 118); m.lineWidth = 4; m.beginPath(); for (let i = 0; i <= 26; i++) { const th = i * 0.27, r = 21 * (1 - i / 32), x = ck[0] + s * (58 + Math.cos(th) * r), y = ck[1] + 34 + Math.sin(th) * r; i ? m.lineTo(x, y) : m.moveTo(x, y); } m.stroke(); m.beginPath(); m.moveTo(ck[0] + s * 79, ck[1] + 34); m.quadraticCurveTo(ck[0] + s * 70, ck[1] - 10, ck[0] + s * 104, ck[1] - 44); m.stroke();
      m.fillStyle = '#ffffff'; m.shadowBlur = 2; for (let i = 0; i < 6; i++) { const k = i / 5; m.beginPath(); m.arc(lerp(ck[0] - s * 40, ck[0] + s * 34, k), ck[1] + 22 + 12 * Math.sin(k * 3), 3 + 3.4 * k, 0, TAU); m.fill(); } m.restore();
      const p = new Path2D(); p.ellipse(ck[0] + s * 40, ck[1] + 14, 70, 34, -s * 0.4, 0, TAU); paint.soft(m, p, 'rgba(255,90,110,0.24)', 22); paint.soft(paint.fx, p, 'rgb(0,0,120)', 26);
      m.save(); m.globalCompositeOperation = 'destination-out'; paint.soft(m, paint.path(e, { grow: 0.96 }), '#000', 4); m.restore();
    }

    // --- light from the stage: two coloured beams that sweep, warm glow below
    const lights = new Overlay(`float an=sin(uTime*0.9)*0.22; vec2 q=vec2((uv.x-0.5)*uAspect,uv.y); float s=0.0; vec3 c=vec3(0.0);
      for(int i=0;i<2;i++){ float sg=i==0?1.0:-1.0; vec2 o=vec2(sg*(0.5*uAspect+0.05),1.06), d=q-o; float a0=atan(-sg*d.x,-d.y)-0.62-an*sg-sg*0.05; float b=exp(-a0*a0*46.0)*exp(-length(d)*1.5)*(0.55+0.5*uBeat); c+=(i==0?vec3(1.0,0.25,0.62):vec3(0.15,0.95,0.85))*b; }
      float g=smoothstep(0.55,0.0,uv.y)*0.24*(0.7+0.5*uBeat); c+=vec3(1.0,0.45,0.12)*g; float keep=smoothstep(uFaceR*0.6,uFaceR*1.5,length(p)); col=c*mix(0.25,1.0,keep); a=0.75*uAmount;`, { blending: 'add' });

    // --- confetti, streamers
    const bitsT = canvasTexture(256, 64, (c) => { c.fillStyle = '#fff'; c.beginPath(); c.arc(32, 32, 25, 0, TAU); c.arc(32, 32, 5, 0, TAU, true); c.fill(); const g = c.createLinearGradient(8, 8, 56, 56); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.5, 'rgba(0,0,0,0.35)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.beginPath(); c.arc(32, 32, 25, 0, TAU); c.arc(32, 32, 5, 0, TAU, true); c.fill(); c.fillStyle = '#fff'; c.fillRect(76, 18, 40, 24); c.beginPath(); c.moveTo(160, 4); c.lineTo(182, 32); c.lineTo(160, 60); c.lineTo(138, 32); c.fill(); const d = c.createRadialGradient(224, 32, 0, 224, 32, 30); d.addColorStop(0, '#fff'); d.addColorStop(0.2, 'rgba(255,255,255,0.8)'); d.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = d; for (let i = 0; i < 4; i++) { c.save(); c.translate(224, 32); c.rotate(i * Math.PI / 4); c.scale(1, 0.1); c.beginPath(); c.arc(0, 0, i % 2 ? 18 : 30, 0, TAU); c.translate(-224, -32); c.fill(); c.restore(); } });
    const bits = new Particles({ max: Math.round(170 * detail) + 10, map: bitsT, cols: 4, fadeIn: 0.05, fadeOut: 0.25 }), glints = new Particles({ max: 60, map: bitsT, cols: 4, blending: 'add', fadeIn: 0.2, fadeOut: 0.6, renderOrder: 55 }); air.add(bits.mesh, glints.mesh);
    const hues = [[1, 0.29, 0.63], [1, 0.76, 0.22], [0.16, 0.88, 0.8], [1, 0.48, 0.14], [0.62, 0.3, 0.95]];
    const paper = (o: object) => { const h = hues[Math.floor(Math.random() * 5)]; return { r: h[0], g: h[1], b: h[2], frame: Math.floor(Math.random() * 3), tumble: 0.8, rot: Math.random() * 6, vr: Math.random() * 6 - 3, ...o }; };
    const SN = 6, curlB = new Bag().add(grid(1, 70, (u, v, o) => { const a = v * TAU * 5, r = 0.75 + 0.35 * Math.sin(v * 3); o.set(Math.cos(a) * r, -v * 9 + (u - 0.5) * 0.75, Math.sin(a) * r); }), (c, _u, v) => { c.setScalar(0.8 + 0.2 * Math.sin(v * 60)); }), curls = new THREE.InstancedMesh(curlB.mesh([new THREE.Group()]).geometry, mat.satin('#ffffff', { roughness: 0.45, envMapIntensity: 0.8 }), SN); curls.frustumCulled = false; air.add(curls);
    const fall = Array.from({ length: SN }, (_, i) => { curls.setColorAt(i, new THREE.Color(...(hues[i % 5] as [number, number, number])).convertSRGBToLinear()); return { x: (i % 2 ? 1 : -1) * (13 + rnd() * 6), y: rnd(), z: -4 - rnd() * 12, sp: 7 + rnd() * 5, s: 0.55 + rnd() * 0.3, p: rnd() * 9 }; });

    const v = V(), n = V(), P = V(), S = V(), Q = new THREE.Quaternion(), E = new THREE.Euler(), M = new THREE.Matrix4(), Z = V(0, 0, 1);
    const wob = new Wobble(2.1, 0.2, 1), dangle = new Wobble(2.6, 0.13, 1.2), open = new Spring(0, 2.9, 0.36), rise = new Spring(0, 2.4, 0.4), sunK = new Spring(0, 6, 0.16), shake = new Spring(0, 5, 0.6), lean = new Spring(0, 2.6, 0.42), beakS = new Spring(0, 7, 0.5), lids = new Spring(0.55, 6, 0.6), tailS = new Spring(0, 4, 0.35);
    let last = 1e9, peck = 2.4, jab = 0, spin = 0, echo = 0, wink = 0, burst = 0;
    return {
      head, torso, air, paint, overlays: [lights],
      grade: { exposure: 1.02, contrast: 1.08, saturation: 1.16, shadows: '#3a0b3c', highlights: '#fff0cf', toning: 0.2, vignette: 0.5, vignetteColor: '#2b0530', bloom: 0.35 },
      update(f, dt, t, reveal, beat) {
        if (t < last) { peck = 2.4; jab = spin = wink = burst = 0; open.x = open.v = 0; bits.list.length = glints.list.length = 0; } last = t;
        const x = f.expr; uT.value = t; wob.step(f, dt); dangle.step(f, dt); jRoot.updateMatrixWorld();
        // samba: hard on the second beat, a light rattle in between, wild on a smile
        const two = Math.floor(beat.pos) % 2 === 1 ? 1 : 0.45, sh = shake.step(beat.pulse * two + x.smile * 0.75 + open.x * 0.35, dt);
        if (f.on.mouthOpen) { burst = 1; open.kick(5); }
        const o = open.step(x.mouthOpen > 0.28 ? 1 : 0, dt), up = rise.step(x.browUp * 0.8 + x.eyesWide * 0.4, dt), lagX = -wob.rz * 0.42, lagZ = wob.rx * 0.34, nodZ = Math.max(-0.4, Math.min(0.5, -f.pitch * 0.75));
        for (const u of [plumes.uni, shoulders.uni]) { u.uShake.value = Math.max(0, sh); u.uT.value = t; u.uPos.value = beat.pos; u.uGlint.value = clamp01(x.smile * 0.6 + o * 0.8 + beat.bar * 0.25); }
        plumes.uni.uLag.value.set(lagX, lagZ); shoulders.uni.uLag.value.set(lagX * 0.5, lagZ * 0.4 + sh * 0.05);
        for (let i = 0; i < fan.length; i++) {
          const q = fan[i], extra = q.row === 4, at = 0.12 + q.row * 0.1 + Math.abs(q.a) * 0.1, k = pop(reveal, extra ? 0.5 : at, 0.42, 1.5), spread = extra ? clamp01(o * 1.1) : 1, a = q.a * lerp(0.25, 1, extra ? spread : clamp01(k)) * (1 + sh * 0.035 + (extra ? 0 : o * 0.05)) + lagX * 0.18;
          const len = q.len * k * (extra ? lerp(0.45, 1, clamp01(o)) + Math.max(0, o - 1) * 0.4 : 1 + 0.10 * up + 0.035 * sh + 0.05 * o), sn = Math.sin(a), cs = Math.cos(a), cz = Math.max(0, cs);
          // every feather starts on a half ring behind the crown and leans back a little, the tips fall forwards again
          plumes.set(i, sn * q.r0 * 1.08, 5.2 + cs * q.r0 * 0.92, q.z, sn, cs, -0.13 - 0.08 * cz + nodZ, 0, 0.1, 1, Math.max(0.001, len), Math.sign(q.a) * 0.10 * Math.abs(sn), 0.13 + 0.05 * cz);
        }
        plumes.done(); plumes.mesh.visible = reveal > 0.05;
        for (let i = 0; i < boa.length; i++) { const q = boa[i], k = pop(reveal, 0.22 + Math.abs((i % 16) - 7.5) * 0.03, 0.42); shoulders.set(i, q.p.x, q.p.y, q.p.z, q.d.x, q.d.y + 0.25 * o + 0.1 * sh, q.d.z, q.n.x, q.n.y, q.n.z, q.len * k * (1 + 0.12 * o), q.side, -0.22); }
        shoulders.done(); shoulders.mesh.visible = reveal > 0.2; const pc = pop(reveal, 0.2, 0.45, 0.8); collar.scale.setScalar(pc); cj.scale.setScalar(pc); collar.position.y = -13 * (1 - pc); cj.position.y = collar.position.y; cj.updateMatrixWorld(); collar.visible = reveal > 0.15;

        // cap and jewels
        const pj = pop(reveal, 0, 0.4, 1.1); cap.visible = jewels.visible = reveal > 0.01; cap.scale.setScalar(lerp(0.8, 1, clamp01(pj)) + Math.max(0, pj - 1) * 0.15); J.hat.scale.copy(cap.scale);
        const sk = sunK.step(0, dt), sunS = pop(reveal, 0.3, 0.45, 2) * (1 + 0.07 * beat.pulse + 0.12 * o); J.sun.scale.setScalar(sunS); J.sun.rotation.set(-0.16 + sk * 0.12, sk * 0.1, sk * 0.2); J.rays.scale.setScalar(sunS * (1 + 0.10 * beat.pulse)); J.rays.rotation.z = t * 0.35 + sk * 0.3 + (o + up) * 0.5;
        for (const [q, s] of [['dropL', 1], ['dropR', -1]] as const) { J[q].scale.setScalar(pop(reveal, 0.45, 0.4)); J[q].rotation.set(-f.pitch * 0.7 + dangle.rx * 1.2, s * 0.25, -f.roll * 0.85 + dangle.rz * 1.3, 'ZXY'); }
        for (let i = 0; i < spots.length; i++) {
          mark(f, v, spots[i][0]); n.set(v.x * 0.95, (v.y - 2) * 0.35, 7 - Math.abs(v.x) * 0.35).normalize(); if (i > 1) n.set(v.x * 1.1, 0.4, 5.5).normalize(); v.addScaledVector(n, 0.05); Q.setFromUnitVectors(Z, n);
          stones.setMatrixAt(i, M.compose(v, Q, S.setScalar(spots[i][1] * pop(reveal, 0.35 + i * 0.025, 0.25, 2.5) * (1 + 0.12 * beat.pulse))));
        }
        stones.instanceMatrix.needsUpdate = true;

        // the bird. He dances too, only not to this song
        const land = pop(reveal, 0.55, 0.42, 1.8), own = t * 1.37 + 0.4, step = Math.sin(own * TAU), hop = Math.abs(Math.sin(own * Math.PI)); wink = damp(wink, x.wink > 0.4 ? 1 : 0, 14, dt);
        peck -= dt; if (peck < 0 && o < 0.3) { peck = 4.2 + Math.random() * 2.5; jab = 1.35; } jab = Math.max(0, jab - dt); if (x.mouthOpen > 0.25) jab = 0; const busy = jab > 0 && jab < 1.2 ? 1 : 0, l = lean.step(busy, dt), hit = busy && jab < 0.95 && jab > 0.2 ? Math.pow(Math.max(0, Math.sin((0.95 - jab) * 25)), 3) : 0;
        if (hit > 0.9 && sunK.v < 4) { sunK.kick(14); if (Math.random() < 0.6) for (let i = 0; i < 2; i++) glints.emit({ x: 2.6, y: 0, z: 0, vx: Math.random() * 16 - 4, vy: 8 + Math.random() * 14, life: 0.5, s0: 1.8, s1: 0.4, frame: 3, gravity: 30, r: 1, g: 0.8, b: 0.4, ...((): object => { v.set(2.2, 13.4, 8.4).applyQuaternion(f.quat); return { x: v.x, y: v.y, z: v.z }; })() }); }
        echo = damp(echo, x.mouthOpen, 9, dt); if (f.on.smile) spin = 1; spin = Math.max(0, spin - dt * 1.5); const turn = smooth01(1 - spin) * TAU * (spin > 0 ? 1 : 0), sing = beakS.step(clamp01(echo * 1.5), dt), tf = tailS.step(clamp01(0.25 + o * 0.9 + (spin > 0 ? 0.5 : 0)), dt);
        bird.visible = birdM.visible = reveal > 0.55; seat.position.set(5.6 - l * 1.0, 13.5 + (1 - Math.min(1, land)) * 9 + (1 - l) * hop * 0.28, 4.7 + l * 0.9); seat.rotation.set(0.02, 0.05 - l * 0.9 + turn, l * 0.55 + wob.rz * 0.25, 'YXZ'); seat.scale.setScalar(Math.max(0.001, 1.5 * clamp01(land * 1.3)));
        B.body.rotation.set(-0.12 + l * 0.35 + hit * 0.3 - sing * 0.12, 0, (1 - l) * step * 0.11); B.body.scale.set(1 + 0.05 * hop + 0.06 * sing, 1 - 0.05 * hop + 0.03 * sing, 1 + 0.05 * hop + 0.08 * sing);
        B.head.rotation.set(-0.16 + l * 0.35 + hit * 0.45 - sing * 0.4, (1 - l) * 0.35 * Math.sin(own * 1.1), -(1 - l) * step * 0.16 - l * 0.2); B.head.position.z = 0.35 + hit * 0.8; B.jaw.rotation.x = clamp01(sing) * 0.95 + hit * 0.2;
        const lid = lids.step(l > 0.4 ? 0.1 : clamp01(0.52 - up * 0.6 - sing * 0.5), dt), bl = Math.max(0, 1 - Math.abs(((t * 0.31) % 1) - 0.5) * 60); B.lidL.rotation.x = lerp(-1.25, 0.75, clamp01(Math.max(lid, bl, wink))); B.lidR.rotation.x = lerp(-1.25, 0.75, clamp01(Math.max(lid, bl)));
        for (const [q, s] of [['wingL', 1], ['wingR', -1]] as const) B[q].rotation.set(-0.25 - 0.5 * o, 0, s * (0.42 + 0.12 * step * s + o * (1.5 + 0.35 * Math.sin(t * 27)) + l * 0.25), 'ZYX');
        B.tail.scale.set(0.55 + 0.75 * tf, 0.8 + 0.35 * tf, 1); B.tail.rotation.set(-0.45 + 0.75 * tf, 0, step * 0.12); B.legL.rotation.x = Math.max(0, step) * -0.5 * (1 - l); B.legR.rotation.x = Math.max(0, -step) * -0.5 * (1 - l);
        seat.updateMatrixWorld(true);

        // paper and light
        if (burst > 0) { for (let i = 0; i < 70 * detail; i++) { const a = (Math.random() - 0.5) * 2.9, r = 9 + Math.random() * 6, sp = 26 + Math.random() * 40; bits.emit(paper({ x: Math.sin(a) * r, y: 6 + Math.cos(a) * r, z: -5 + Math.random() * 6, vx: Math.sin(a) * sp, vy: Math.cos(a) * sp * 0.9 + 8, vz: Math.random() * 14 - 3, life: 1.6 + Math.random() * 1.4, s0: 0.5 + Math.random() * 0.8, s1: 0.6, gravity: 42, drag: 1.5, sway: 5 })); } for (let i = 0; i < 26; i++) { const a = (Math.random() - 0.5) * 3, r = 12 + Math.random() * 14; glints.emit({ x: Math.sin(a) * r * 0.75, y: 6 + Math.cos(a) * r, z: -3, life: 0.5 + Math.random() * 0.7, s0: 1 + Math.random() * 3.4, s1: 0.5, frame: 3, r: 1, g: 0.85, b: 0.55, rot: Math.random() }); } burst = 0; }
        bits.stream((7 + 34 * x.smile) * detail * (reveal > 0.6 ? 1 : 0), dt, () => { const back = Math.random() < 0.6; return paper({ x: back ? (Math.random() - 0.5) * 42 : (Math.random() < 0.5 ? -1 : 1) * (11 + Math.random() * 7), y: 26 + Math.random() * 6, z: back ? -14 - Math.random() * 8 : Math.random() * 8 - 3, vy: -9 - Math.random() * 8, life: 4, s0: 0.5 + Math.random() * 0.75, s1: 0.6, gravity: 4, drag: 0.4, sway: 9 }); });
        glints.stream((5 + 16 * x.smile) * detail * reveal, dt, () => { const a = (Math.random() - 0.5) * 2.8, r = 8 + Math.random() * 15; return { x: Math.sin(a) * r * 0.75, y: 6 + Math.cos(a) * r, z: 0, life: 0.45 + Math.random() * 0.4, s0: 0.8 + Math.random() * 2.2, s1: 0.3, frame: 3, r: 1, g: 0.88, b: 0.6 }; });
        bits.opacity = glints.opacity = reveal; bits.update(dt); glints.update(dt);
        for (let i = 0; i < SN; i++) { const q = fall[i]; q.y -= (q.sp * dt) / 60; if (q.y < 0) q.y += 1; E.set(Math.sin(t * 0.9 + q.p) * 0.3, t * 2.2 + q.p, Math.sin(t * 1.3 + q.p) * 0.25); curls.setMatrixAt(i, M.compose(P.set(q.x + Math.sin(t * 0.8 + q.p) * 1.6, -24 + q.y * 60, q.z), Q.setFromEuler(E), S.setScalar(Math.max(0.0001, q.s * smooth01(clamp01(reveal * 2 - 0.8)))))); } curls.instanceMatrix.needsUpdate = true;
      },
      dispose() { for (const g of [head, torso, air]) g.traverse((o) => { const q = o as THREE.Mesh; q.geometry?.dispose(); (q.material as THREE.Material | undefined)?.dispose(); }); sheet.dispose(); bitsT.dispose(); paint.dispose(); lights.dispose(); },
    };
  },
};
export default def;
