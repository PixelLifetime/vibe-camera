import { THREE, V, fuzz, patch, canvasTexture, headShell, onHead, ball, put, taperTube, lathe, Particles, FacePaint, Overlay, Wobble, Spring, pop, clamp01, damp, lerp, smooth01, noise3, TAU, EYE_L, EYE_R, type VibeDef } from '../kit/index.ts';

/** Fern Flower: the one night of the year when the fern blooms. The flower is shy: it only opens while nobody looks. Two imps try to blow it out; an open mouth brings the full bloom. */

type Ink = THREE.ColorRepresentation | ((c: THREE.Color, u: number, v: number, p: THREE.Vector3, n: THREE.Vector3) => void);
const tones = new Map<string, THREE.Color>();
/** A colour made once and shared: never change it in place. */
const C = (s: string) => { let c = tones.get(s); if (!c) tones.set(s, (c = new THREE.Color(s))); return c; };
const mixTo = (c: THREE.Color, a: string, b: string, k: number) => c.copy(C(a)).lerp(C(b), clamp01(k));
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

/** Grid surface at(u, v), both 0..1; `closed` joins u = 0 and u = 1. */
function grid(nu: number, nv: number, at: (u: number, v: number, o: THREE.Vector3) => void, closed = false) {
  const pos = new Float32Array((nu + 1) * (nv + 1) * 3), uv = new Float32Array((nu + 1) * (nv + 1) * 2), idx: number[] = [], p = V();
  for (let i = 0, k = 0; i <= nv; i++) for (let j = 0; j <= nu; j++, k++) { at(j / nu, i / nv, p); p.toArray(pos, k * 3); uv[k * 2] = j / nu; uv[k * 2 + 1] = i / nv; }
  for (let i = 0; i < nv; i++) for (let j = 0; j < nu; j++) { const a = i * (nu + 1) + j, b = a + nu + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  if (closed) { const n = g.attributes.normal as THREE.BufferAttribute, w = V(); for (let i = 0; i <= nv; i++) { const a = i * (nu + 1), b = a + nu; w.set(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize(); n.setXYZ(a, w.x, w.y, w.z); n.setXYZ(b, w.x, w.y, w.z); } }
  return g;
}
/** What the night does to every surface here: less room light, moon on the rims, the bonfire from below, the flower's own light. */
const NIGHT = { uFlV: { value: V(0, 0, -50) }, uGlow: { value: 0.3 }, uFire: { value: 0.5 }, uNight: { value: 0.6 } };
type Night = typeof NIGHT;
const night = <T extends THREE.Material>(m: T, u: Night, key: string) => patch(m, 'night' + key, (s) => {
  Object.assign(s.uniforms, u); s.fragmentShader = 'uniform vec3 uFlV; uniform float uGlow,uFire,uNight;\n' + s.fragmentShader.replace('#include <opaque_fragment>', `outgoingLight*=mix(vec3(1.0),vec3(0.29,0.35,0.38),uNight); { vec3 nl=uFlV+vViewPosition; float nd=length(nl); outgoingLight+=diffuseColor.rgb*vec3(1.0,0.40,0.09)*uGlow*max(0.0,dot(normal,nl/nd)*0.65+0.35)*80.0/(22.0+nd*nd);
    outgoingLight+=diffuseColor.rgb*vec3(1.0,0.34,0.07)*uFire*pow(max(0.0,dot(normal,normalize(vec3(-0.75,-0.35,0.45)))*0.6+0.4),2.0)*0.9; float rm=pow(1.0-abs(dot(normal,normalize(vViewPosition))),2.6)*clamp(normal.x*0.6+normal.y*0.6+0.25,0.0,1.0); outgoingLight+=(vec3(0.10,0.17,0.40)*0.5+diffuseColor.rgb*vec3(0.7,1.0,1.1))*rm*uNight*0.7; }\n#include <opaque_fragment>`);
});
/** Many small parts in one draw call; each has its own colour, roughness, glow and joint (an Object3D that may move). */
class Bag {
  private pos: number[] = []; private nor: number[] = []; private col: number[] = []; private aux: number[] = []; private idx: number[] = [];
  add(g: THREE.BufferGeometry, ink: Ink, joint = 0, rough = 0.7, glow = 0, metal = 0) {
    const P = g.attributes.position.array, N = g.attributes.normal.array, U = g.attributes.uv?.array, I = g.index?.array, base = this.pos.length / 3, n = P.length / 3, p = V(), m = V(), c = new THREE.Color(), fn = typeof ink === 'function' ? ink : null;
    if (!fn) c.set(ink as THREE.ColorRepresentation);
    for (let i = 0, k = 0; i < n; i++, k += 3) {
      if (fn) fn(c, U ? U[i * 2] : 0, U ? U[i * 2 + 1] : 0, p.set(P[k], P[k + 1], P[k + 2]), m.set(N[k], N[k + 1], N[k + 2]));
      this.pos.push(P[k], P[k + 1], P[k + 2]); this.nor.push(N[k], N[k + 1], N[k + 2]); this.col.push(c.r, c.g, c.b); this.aux.push(joint, rough, glow, metal);
    }
    if (I) for (let i = 0; i < I.length; i++) this.idx.push(base + I[i]); else for (let i = 0; i < n; i++) this.idx.push(base + i);
    return this;
  }
  mesh(joints: THREE.Object3D[], u: Night) {
    const g = new THREE.BufferGeometry(), f = (a: number[], n = 3) => new THREE.Float32BufferAttribute(a, n); g.setAttribute('position', f(this.pos)); g.setAttribute('normal', f(this.nor)); g.setAttribute('color', f(this.col)); g.setAttribute('aux', f(this.aux, 4)); g.setIndex(this.idx);
    const m = patch(night(fuzz(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, envMapIntensity: 0.9 }), 0.3), u, 'bag'), 'kupalabag' + joints.length, (s) => {
      s.uniforms.uJ = { value: joints.map((j) => j.matrixWorld) };
      s.vertexShader = `attribute vec4 aux; varying vec3 vRM; uniform mat4 uJ[${joints.length}];\n` + s.vertexShader.replace('#include <beginnormal_vertex>', 'mat4 jm=uJ[int(aux.x+0.5)]; vec3 objectNormal=mat3(jm)*normal;').replace('#include <begin_vertex>', 'vec3 transformed=(jm*vec4(position,1.0)).xyz; vRM=aux.yzw;');
      s.fragmentShader = 'varying vec3 vRM;\n' + s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor=vRM.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vRM.z;').replace('#include <opaque_fragment>', 'outgoingLight+=diffuseColor.rgb*vRM.y;\n#include <opaque_fragment>');
    });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; return mesh;
  }
}
const frame = (at: THREE.Vector3, along: THREE.Vector3, out: THREE.Vector3) => { const y = along.clone().normalize(), z = out.clone().addScaledVector(y, -out.dot(y)).normalize(); return new THREE.Matrix4().makeBasis(y.clone().cross(z), y, z).setPosition(at); };
/** A small body feather or leaf lying along +y, face to +z. */
const feather = (len: number, wid: number, hook = 0.25, keel = 0.18, nv = 3, tip = 0.8) => grid(2, nv, (u, v, o) => { const x = u * 2 - 1, w = Math.pow(Math.sin(Math.PI * Math.min(1, 0.1 + 0.9 * Math.pow(v, tip))), 0.75) * wid * 0.5; o.set(x * w, len * (v + (Math.abs(x) > 0.5 ? -0.06 * v : 0)), -hook * len * v * v - Math.abs(x) * keel * w); });


/** One leaflet of the fern, twice, as data: red = light and veins, green = distance from its rib, blue = the outline. */
function pinnaSheet(rnd: () => number) {
  const W = 256, H = 256, make = (bg: string) => { const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d')!; c.fillStyle = bg; c.fillRect(0, 0, W, H); c.lineCap = 'round'; return c; };
  const light = make('#808080'), rib = make('#000'), mask = make('#000');
  for (let q = 0; q < 2; q++) {
    const cx = q * 128 + 64, n = 13;
    for (let i = n; i >= 0; i--) for (const s of [-1, 1]) {
      const k = i / n, y = 250 - k * 226 - (s > 0 ? 6 : 0), l = (60 * Math.pow(1 - k, 0.62) + 5) * (k < 0.08 ? 0.72 : 1) * (0.93 + rnd() * 0.12), w = 12.5 * (1 - 0.45 * k), a = 1.18 - 0.42 * k, g = 96 + rnd() * 46;
      for (const c of [light, rib, mask]) { c.save(); c.translate(cx, y); c.rotate(s * a); c.beginPath(); c.moveTo(-w * 0.72, 0); c.bezierCurveTo(-w * 0.95, -l * 0.5, -w * 0.8, -l * 0.95, 0, -l); c.bezierCurveTo(w * 0.85, -l * 0.95, w * 0.95, -l * 0.45, w * 0.8, 0); c.closePath(); }
      const v = light.createLinearGradient(-w, 0, w, 0); v.addColorStop(0, `rgb(${g + 34},${g + 34},${g + 34})`); v.addColorStop(0.5, `rgb(${g},${g},${g})`); v.addColorStop(1, `rgb(${g - 46},${g - 46},${g - 46})`); light.fillStyle = v; light.fill(); light.strokeStyle = 'rgba(20,20,20,0.35)'; light.lineWidth = 1.5; light.stroke();
      light.strokeStyle = 'rgba(235,235,235,0.75)'; light.lineWidth = 2; light.beginPath(); light.moveTo(0, 0); light.lineTo(0, -l * 0.86); light.stroke(); light.lineWidth = 1; light.strokeStyle = 'rgba(225,225,225,0.4)'; for (let e = 1; e < 5; e++) for (const d of [-1, 1]) { light.beginPath(); light.moveTo(0, -l * e * 0.17); light.lineTo(d * w * 0.8, -l * (e * 0.17 + 0.13)); light.stroke(); }
      const r = rib.createLinearGradient(0, 0, 0, -l); r.addColorStop(0, '#fff'); r.addColorStop(1, '#101010'); rib.fillStyle = r; rib.fill(); mask.fillStyle = '#fff'; mask.fill(); for (const c of [light, rib, mask]) c.restore();
    }
    for (const [c, st] of [[light, '#ececec'], [rib, '#fff'], [mask, '#fff']] as const) { c.strokeStyle = st; c.lineWidth = 5; c.beginPath(); c.moveTo(cx, 256); c.lineTo(cx, 18); c.stroke(); }
  }
  const out = make('#000'); out.globalCompositeOperation = 'lighter'; [light, rib, mask].forEach((c, i) => { c.globalCompositeOperation = 'multiply'; c.fillStyle = ['#f00', '#0f0', '#00f'][i]; c.fillRect(0, 0, W, H); out.drawImage(c.canvas, 0, 0); });
  const t = new THREE.CanvasTexture(out.canvas); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; return t;
}
/** A round wreath on the water with a candle in the middle, seen from low above. */
const wreathSheet = (rnd: () => number) => canvasTexture(256, 128, (c) => {
  c.clearRect(0, 0, 256, 128); const cols = ['#d8332c', '#f4e9d2', '#f2b632', '#5a7fe0', '#e86a8a', '#f4e9d2'];
  const bloom = (x: number, y: number, r: number, col: string) => { c.fillStyle = col; for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + x; c.beginPath(); c.ellipse(x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.42, r * 0.5, r * 0.36, a, 0, TAU); c.fill(); } c.fillStyle = '#ffd34a'; c.beginPath(); c.ellipse(x, y, r * 0.3, r * 0.22, 0, 0, TAU); c.fill(); c.fillStyle = 'rgba(0,0,20,0.18)'; c.beginPath(); c.ellipse(x, y + r * 0.5, r * 0.9, r * 0.3, 0, 0, TAU); c.fill(); };
  const part = (from: number, to: number) => { for (let i = 0; i < 70; i++) { const a = lerp(from, to, rnd()), r = 0.86 + rnd() * 0.22, x = 128 + Math.cos(a) * 92 * r, y = 84 + Math.sin(a) * 25 * r; c.strokeStyle = ['#1e4a24', '#2f6a30', '#4f8a3c'][i % 3]; c.lineWidth = 4; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (rnd() - 0.5) * 26, y + (rnd() - 0.7) * 15); c.stroke(); } for (let i = 0; i < 9; i++) { const a = lerp(from, to, (i + 0.5) / 9); bloom(128 + Math.cos(a) * 92, 82 + Math.sin(a) * 25, 12 + 4 * Math.sin(a) + rnd() * 3, cols[(i * 2 + (from > 1 ? 1 : 0)) % 6]); } };
  part(Math.PI, TAU); const w = c.createLinearGradient(116, 0, 140, 0); w.addColorStop(0, '#fff0c8'); w.addColorStop(1, '#d59a58'); c.fillStyle = w; c.fillRect(119, 46, 18, 42); c.fillStyle = '#ffdf9a'; c.beginPath(); c.ellipse(128, 46, 9, 3, 0, 0, TAU); c.fill();
  const f = c.createRadialGradient(128, 34, 2, 128, 28, 20); f.addColorStop(0, '#fffbe0'); f.addColorStop(0.4, '#ffd060'); f.addColorStop(1, '#ff7a18'); c.fillStyle = f; c.beginPath(); c.moveTo(128, 6); c.bezierCurveTo(134, 20, 140, 30, 134, 40); c.quadraticCurveTo(128, 47, 122, 40); c.bezierCurveTo(116, 30, 124, 20, 128, 6); c.fill(); part(0, Math.PI);
});

const NP = 26;
interface Frond { b: THREE.Vector3; e1: THREE.Vector3; e2: THREE.Vector3; lat: THREE.Vector3; L: number; th: number; bend: number; un: number; full: number; wide: number; at: number; pairs: number; torso: boolean; tone: number }
const STRAND = `uniform sampler2D tP; uniform float uT; uniform vec3 uDown;
  vec4 pt(int i,int r){ return texelFetch(tP,ivec2(clamp(i,0,${NP - 1}),r),0); }
  float strand(float row,float u,out vec3 p,out vec3 t){ int r=int(row+0.5); float x=clamp(u,0.0,0.9999)*${(NP - 1).toFixed(1)}; int i=int(x); float f=x-float(i); vec4 a=pt(i-1,r),b=pt(i,r),c=pt(i+1,r),d=pt(i+2,r);
    p=(0.5*(2.0*b+(c-a)*f+(2.0*a-5.0*b+4.0*c-d)*f*f+(3.0*b-a-3.0*c+d)*f*f*f)).xyz; t=normalize(((c-a)*(1.0-f)+(d-b)*f).xyz+vec3(0.0,1e-4,0.0)); return mix(b.w,c.w,f); }\n`;

const def: VibeDef = {
  id: 'kupala',
  colors: ['#ff5a2a', '#16245c'],
  create({ rnd, detail }) {
    const head = new THREE.Group(), torso = new THREE.Group(), air = new THREE.Group(), between = (a: number, b: number) => a + rnd() * (b - a), D2 = Math.PI / 180;
    const N: Night = { uFlV: { value: V(0, 0, -50) }, uGlow: { value: 0.3 }, uFire: { value: 0.5 }, uNight: { value: 1 } }, uT = { value: 0 }, uDown = { value: V(0, -1, 0) }, uSweep = { value: -9 }, uOp = { value: [0, 0, 0, 0, 0] };
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = V(), v = V(), n = V(), E = new THREE.Euler();

    /** Drawn after the night picture, which would dull it. */
    const over = <T extends THREE.Mesh>(m: T, order = 910) => { const w = m.material as THREE.Material; w.transparent = true; w.forceSinglePass = true; m.renderOrder = order; m.frustumCulled = false; return m; };

    // --- the ferns: each frond is a curve in its own plane that can roll up like the neck of a violin
    const fronds: Frond[] = [], add = (b: THREE.Vector3, e1: THREE.Vector3, e2: THREE.Vector3, L: number, th: number, bend: number, un: number, full: number, wide: number, at: number, pairs: number, inTorso = false) => { e1.normalize(); e2.addScaledVector(e1, -e2.dot(e1)).normalize(); fronds.push({ b, e1, e2, lat: V().crossVectors(e1, e2), L, th, bend, un, full, wide, at, pairs, torso: inTorso, tone: rnd() }); };
    const crown = (deg: number, L: number, th: number, bend: number, un: number, full: number, wide: number, e = 0.72) => { const a = deg * D2, b = onHead(a, e, 0.9), out = V(Math.sin(a), 0, Math.cos(a) * 0.8); add(b, V(Math.sin(a) * 0.12, 1, -0.05), out, L, th, bend, un, full, wide, 0.05 + Math.abs(deg) / 180 * 0.3, Math.round(L * 0.95) + 3); };
    for (const s of [1, -1]) { crown(s * 152, 25, 0.10, 1.35, 0.97, 1, 0.23); crown(s * 122, 26, 0.30, 1.75, 0.96, 1, 0.22); crown(s * 98, 24, 0.55, 2.0, 0.97, 1, 0.21, 0.6); crown(s * 78, 21, 0.75, 2.05, 0.95, 1, 0.21, 0.52); crown(s * 60, 16, 0.80, 2.0, 0.93, 1, 0.21, 0.55); crown(s * 40, 11, 0.75, 1.5, 0.9, 1, 0.24, 0.66); }
    crown(180, 24, -0.1, 0.9, 0.95, 1, 0.24, 0.9);
    // still rolled up: they open with the flower
    for (const [deg, L, th, un] of [[27, 12, 0.28, 0.42], [-31, 14, 0.30, 0.46], [66, 15, 0.42, 0.5], [-72, 13, 0.45, 0.44], [112, 17, 0.35, 0.52], [-108, 18, 0.3, 0.5]] as const) crown(deg, L, th, 1.0, un, 1, 0.2, 0.8);
    // small ones lie along the hairline, from the middle to both sides
    for (const s of [1, -1]) for (const [deg, L] of [[3, 7.5], [26, 7.5], [50, 7.2], [74, 7]] as const) { const a = s * deg * D2, b = onHead(a, 0.60, 1.0), out = V(Math.sin(a), 0.1, Math.cos(a)); add(b, V(Math.cos(a) * s, 0.10, -Math.sin(a) * s), out, L, 0.18, 0.5, 1, 1, 0.24, 0.02 + deg / 400, 12); }
    // and a collar on the shoulders
    for (const s of [1, -1]) for (const [deg, L, th, y0] of [[2, 11, 1.25, 0], [22, 12.5, 1.2, 0], [42, 14, 1.15, 0], [62, 15.5, 1.05, 0], [82, 16, 1.0, 0], [104, 15, 0.95, 0], [128, 14, 0.9, 0], [13, 7.5, 0.95, 0.7], [33, 8, 0.9, 0.7], [54, 8.5, 0.85, 0.7], [76, 9, 0.8, 0.7]] as const) { const a = s * deg * D2, r = 7.2, out = V(Math.sin(a), 0, Math.cos(a) * 0.8), b = V(Math.sin(a) * r * 1.1, -14.4 + y0 - 2.2 * Math.max(0, Math.cos(a)), -3.6 + Math.cos(a) * r * 0.98); add(b, V(Math.sin(a) * 0.1, 1, 0), out, L, th, 0.9, 0.97, 1, y0 ? 0.32 : 0.29, 0.25 + deg / 500, y0 ? 10 : 13, true); }
    const NF = fronds.length, data = new Float32Array(NF * NP * 4), tex = new THREE.DataTexture(data, NP, NF, THREE.RGBAFormat, THREE.FloatType), tP = { value: tex }; tex.needsUpdate = true;
    const sheet = pinnaSheet(rnd), blade = grid(2, 3, (u, k, o) => { const x = u - 0.5; o.set(x, k, 0.22 * Math.abs(x) - 0.24 * k * k + 0.07 * Math.sin(k * 3.1)); });
    const pinnaM = patch(night(fuzz(new THREE.MeshStandardMaterial({ map: sheet, alphaTest: 0.42, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.55, envMapIntensity: 0.6 }), 0.2), N, 'p'), 'kupalapinna', (s) => {
      Object.assign(s.uniforms, { tP, uT, uDown, uSweep });
      s.vertexShader = STRAND + 'attribute vec4 aA,aB; attribute vec3 aN; varying vec4 vPn; varying float vDk;\n' + s.vertexShader.replace('#include <beginnormal_vertex>', `vec3 sp,st; float rl=strand(aA.x,aA.y,sp,st); vec3 lat=normalize(aN), nn=normalize(cross(st,lat)); float ph=aB.x*6.2832;
        vMapUv=vec2((aB.z+0.02+0.96*uv.x)*0.5,0.004+0.992*uv.y); vec3 Y=normalize(lat*aA.z*(1.0-0.55*rl)+st*mix(0.42,0.75,aA.y)+nn*(0.10+0.9*rl+0.07*sin(uT*1.6+ph))+uDown*0.16); vec3 Z=normalize(nn-Y*dot(nn,Y)); mat3 B=mat3(cross(Y,Z),Y,Z); vec3 objectNormal=B*normal; vPn=vec4(aB.x,aA.y,rl,uv.y); vDk=mix(0.50,1.0,smoothstep(-13.0,3.0,sp.z))*(sp.y<-9.0?0.72:1.0);`)
        .replace('#include <begin_vertex>', 'float len=aA.w*(1.0-0.80*rl); vec3 transformed=sp+B*(position*vec3(len*aB.w,len,len));');
      s.fragmentShader = 'varying vec4 vPn; varying float vDk; uniform float uSweep;\n' + s.fragmentShader.replace('#include <map_fragment>', `vec4 T=texture2D(map,vMapUv); diffuseColor.a=T.b; vec3 gr=mix(vec3(0.014,0.085,0.030),vec3(0.055,0.23,0.045),vPn.x); gr=mix(gr,vec3(0.24,0.50,0.08),smoothstep(0.55,1.0,vPn.y)*0.40+vPn.z*0.6); gr=mix(gr,gr*vec3(1.5,1.25,0.8)+vec3(0.01,0.02,0.0),1.0-T.g); diffuseColor.rgb=gr*(0.18+1.45*T.r)*mix(0.35,1.05,smoothstep(0.0,0.40,vPn.w))*vDk;`)
        .replace('#include <opaque_fragment>', `float sd=length(uFlV+vViewPosition)-uSweep; outgoingLight+=(diffuseColor.rgb*2.4+0.05)*vec3(1.0,0.62,0.20)*exp(-sd*sd*0.10);\n#include <opaque_fragment>`);
    });
    const stemM = patch(night(new THREE.MeshStandardMaterial({ roughness: 0.8, envMapIntensity: 0.5 }), N, 's'), 'kupalastem', (s) => {
      Object.assign(s.uniforms, { tP, uT, uDown }); s.vertexShader = STRAND + 'attribute vec2 aR; varying vec2 vSt;\n' + s.vertexShader.replace('#include <beginnormal_vertex>', `float u=position.y, an=position.x*6.28318; vec3 sp,st; float rl=strand(aR.x,u,sp,st); vec3 so=normalize(cross(st,vec3(0.31,0.22,0.92))), ss=cross(st,so); vec3 objectNormal=so*cos(an)+ss*sin(an); vSt=vec2(u,rl);`).replace('#include <begin_vertex>', 'vec3 transformed=sp+objectNormal*aR.y*mix(1.0,0.28,u)*(1.0+0.9*rl);');
      s.fragmentShader = 'varying vec2 vSt;\n' + s.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb=mix(mix(vec3(0.16,0.085,0.03),vec3(0.13,0.26,0.05),smoothstep(0.05,0.35,vSt.x)),mix(vec3(0.42,0.62,0.12),vec3(0.55,0.27,0.08),step(0.6,fract(vSt.x*47.0))),vSt.y);');
    });
    for (const inTorso of [false, true]) {
      const A: number[] = [], B: number[] = [], L: number[] = [], R: number[] = [];
      fronds.forEach((f, row) => { if (f.torso !== inTorso) return; R.push(row, 0.0105 * f.L + 0.05); for (let i = 0; i < f.pairs; i++) for (const s of [-1, 1]) { const k = (i + 0.3 + (s > 0 ? 0.35 : 0)) / f.pairs, u = (f.torso ? 0.02 : 0.10) + (f.torso ? 0.98 : 0.9) * k, l = f.L * f.wide * Math.pow(Math.sin(Math.PI * Math.pow(k * 0.94 + 0.05, 0.62)), 0.9) + 0.35; A.push(row, u, s, l * between(0.92, 1.08)); B.push(clamp01(f.tone * 0.6 + rnd() * 0.4), rnd(), rnd() < 0.5 ? 0 : 1, between(0.34, 0.42) * lerp(1.15, 0.95, k)); L.push(f.lat.x, f.lat.y, f.lat.z); } });
      const g = new THREE.InstancedBufferGeometry(); g.index = blade.index; for (const k of ['position', 'normal', 'uv']) g.setAttribute(k, blade.attributes[k]); g.setAttribute('aA', new THREE.InstancedBufferAttribute(new Float32Array(A), 4)); g.setAttribute('aB', new THREE.InstancedBufferAttribute(new Float32Array(B), 4)); g.setAttribute('aN', new THREE.InstancedBufferAttribute(new Float32Array(L), 3)); g.instanceCount = A.length / 4;
      const tube = grid(4, 22, (u, k, o) => o.set(u, k, 0)), h = new THREE.InstancedBufferGeometry(); h.index = tube.index; for (const k of ['position', 'normal']) h.setAttribute(k, tube.attributes[k]); h.setAttribute('aR', new THREE.InstancedBufferAttribute(new Float32Array(R), 2)); h.instanceCount = R.length / 2;
      (inTorso ? torso : head).add(over(new THREE.Mesh(h, stemM), 905), over(new THREE.Mesh(g, pinnaM), 906));
    }
    const ruff = new THREE.Mesh(grid(64, 6, (u, k, o) => { const a = u * TAU, w = k * TAU, r = 1.25 + 0.35 * noise3(Math.sin(a) * 6, Math.cos(a) * 6, w); o.set(Math.sin(a) * (7.7 + Math.cos(w) * r) * 1.08, -14.5 - 2.2 * Math.max(0, Math.cos(a)) + Math.sin(w) * r * 0.9, -3.6 + Math.cos(a) * (7.6 + Math.cos(w) * r)); }, true), night(fuzz(new THREE.MeshStandardMaterial({ color: '#2a4a1c', roughness: 1, side: THREE.DoubleSide, envMapIntensity: 0.3 }), 0.9), N, 'm')); torso.add(over(ruff, 904));
    // moss on the skull, where the ferns come from
    const shell = new THREE.Mesh(headShell((a) => lerp(0.80, 0.62, smooth01((Math.abs(a) - 0.5) / 1.2)), (a, k) => 0.35 + 1.0 * Math.sin(Math.min(1, k * 2 + 0.2) * Math.PI * 0.5) + 0.35 * noise3(a * 6, k * 9, 3), 44, 9), night(fuzz(new THREE.MeshStandardMaterial({ color: '#1d3a1c', roughness: 1, side: THREE.DoubleSide, envMapIntensity: 0.3 }), 0.8), N, 'm')); head.add(over(shell, 904));
    // dew
    const DW = 44, dewL = Array.from({ length: DW }, () => ({ f: Math.floor(rnd() * (NF - 18)), u: between(0.25, 0.95), s: between(-1, 1), p: rnd() * 9, r: between(0.12, 0.24) }));
    const dew = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 6, 4), night(patch(new THREE.MeshStandardMaterial({ color: '#cfe4ff', roughness: 0.02, envMapIntensity: 1.6, transparent: true, opacity: 0.6 }), 'kupaladew', (s) => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'float hl=smoothstep(0.86,0.96,dot(normal,normalize(vec3(0.45,0.55,0.7)))); outgoingLight+=vec3(0.9,1.1,1.5)*hl; diffuseColor.a=clamp(0.25+pow(1.0-abs(normal.z),2.0)*0.6+hl,0.0,1.0);\n#include <opaque_fragment>'); }), N, 'd'), DW); head.add(over(dew, 912));

    // --- the flower: five rings of petals round a small golden heart that has eyes
    const flower = new THREE.Group(); head.add(flower); const LAY = [6, 8, 9, 10, 11], petalL: number[] = [];
    LAY.forEach((c, l) => { for (let i = 0; i < c; i++) petalL.push((i + (l % 2) * 0.5) / c * TAU + between(-0.09, 0.09), l, rnd(), (3.7 + l * 0.42) * between(0.92, 1.08)); });
    const petalB = grid(4, 7, (u, k, o) => o.set(u - 0.5, k, 0)), petalG = new THREE.InstancedBufferGeometry(); petalG.index = petalB.index; for (const k of ['position', 'normal', 'uv']) petalG.setAttribute(k, petalB.attributes[k]); petalG.setAttribute('aP', new THREE.InstancedBufferAttribute(new Float32Array(petalL), 4)); petalG.instanceCount = petalL.length / 4;
    const petalM = patch(new THREE.MeshStandardMaterial({ roughness: 0.75, side: THREE.DoubleSide, envMapIntensity: 0.25 }), 'kupalapetal', (s) => {
      Object.assign(s.uniforms, { uOp, uT, uGlow: N.uGlow });
      s.vertexShader = 'attribute vec4 aP; uniform float uOp[5]; uniform float uT; varying vec4 vPt;\n' + s.vertexShader.replace('#include <beginnormal_vertex>', `int ly=int(aP.y+0.5); float op=uOp[ly], lf=aP.y*0.25, k=position.y, sx=position.x, ph=aP.z*6.2832; float A=mix(0.98,mix(0.22,1.02,lf),op), B=mix(-1.92,mix(0.62,0.72,lf)+0.25*sin(ph),op); if(abs(B)<0.02) B=0.02;
        float L=aP.w*mix(0.94,1.06,op), an=A+B*k, r=0.25+0.25*lf+L*(cos(A)-cos(an))/B, y=L*(sin(an)-sin(A))/B; float w=pow(sin(3.1416*pow(k*0.96+0.03,0.80)),0.72)*(1.62+0.35*lf)*mix(0.92,1.06,op); float x=sx*w; float cup=mix(0.30,0.16,op);
        vec3 rd=vec3(sin(aP.x),0.0,cos(aP.x)), tg=vec3(cos(aP.x),0.0,-sin(aP.x)); vec3 nn=-rd*cos(an)+vec3(0.0,sin(an),0.0); float ruf=op*k*k*(0.17*sin(sx*13.0+ph)+0.10*sin(sx*23.0+k*7.0+ph*2.0)+0.05*sin(uT*2.0+ph));
        vec3 objectNormal=normalize(nn-tg*x*cup*2.0-tg*op*k*k*0.55*cos(sx*13.0+ph)); vPt=vec4(sx*2.0,k,lf,aP.z);`)
        .replace('#include <begin_vertex>', 'vec3 transformed=rd*r+tg*x+vec3(0.0,y,0.0)+nn*(x*x*cup+ruf);');
      s.fragmentShader = 'varying vec4 vPt; uniform float uGlow,uT;\n' + s.fragmentShader.replace('#include <color_fragment>', `float k=vPt.y, ax=abs(vPt.x); vec3 pc=mix(vec3(1.0,0.66,0.09),vec3(1.0,0.20,0.008),smoothstep(0.10,0.62,k+0.34*vPt.z-0.04)); pc=mix(pc,vec3(0.68,0.008,0.012),smoothstep(0.42,1.0,k*0.85+0.16*ax*ax+0.36*vPt.z)); float vein=0.5+0.5*cos(vPt.x*17.0*(1.0-0.45*k)+sin(k*8.0+vPt.w*6.0)*0.7); pc*=0.80+0.28*vein; float edge=smoothstep(0.80,0.98,max(ax,k)); pc=mix(pc,vec3(1.0,0.42,0.04),edge*0.42); diffuseColor.rgb=pc;`)
        .replace('#include <opaque_fragment>', `float thr=pow(1.0-abs(dot(normal,normalize(vViewPosition))),1.5); float inner=exp(-k*2.3); outgoingLight=outgoingLight*0.30+pc*(0.10+uGlow*(0.36+0.95*inner+0.25*thr+0.20*edge)); outgoingLight*=mix(0.60,1.0,smoothstep(0.0,0.75,ax+0.35*k+uGlow*0.35));\n#include <opaque_fragment>`);
    });
    const petals = over(new THREE.Mesh(petalG, petalM)); flower.add(petals);
    const glowT = canvasTexture(256, 256, (c) => { const g = c.createRadialGradient(128, 128, 0, 128, 128, 128); g.addColorStop(0, 'rgba(255,236,180,0.95)'); g.addColorStop(0.12, 'rgba(255,190,90,0.62)'); g.addColorStop(0.38, 'rgba(255,110,30,0.22)'); g.addColorStop(1, 'rgba(255,60,10,0)'); c.fillStyle = g; c.fillRect(0, 0, 256, 256); c.globalCompositeOperation = 'lighter'; c.translate(128, 128); for (let i = 0; i < 26; i++) { c.save(); c.rotate(i / 26 * TAU + rnd() * 0.2); const l = 60 + rnd() * 64, h = c.createLinearGradient(0, 0, 0, -l); h.addColorStop(0, 'rgba(255,180,80,0.20)'); h.addColorStop(1, 'rgba(255,120,30,0)'); c.fillStyle = h; c.beginPath(); c.moveTo(0, 0); c.lineTo(-5, -l); c.lineTo(5, -l); c.fill(); c.restore(); } });
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowT, color: '#ff9a50', blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); halo.renderOrder = 903; head.add(halo);

    // --- everybody with eyes, in one mesh
    const names = ['stem', 'heart', 'heyes', 'hmouth', 'handL', 'handR', ...[0, 1].flatMap((i) => ['imp', 'body', 'eyes', 'pup', 'mouth', 'armL', 'armR', 'legL', 'legR'].map((k) => k + i))], J = Object.fromEntries(names.map((k) => [k, new THREE.Group()])) as Record<string, THREE.Group>, id = (k: string) => names.indexOf(k), jr = new THREE.Group(), bag = new Bag();
    jr.add(J.stem, J.heart, J.handL, J.handR); J.heart.add(J.heyes, J.hmouth);
    bag.add(taperTube([V(0, -4.4, -1.6), V(0, -2.4, -0.4), V(0, -0.6, 0)], (k) => 0.36 + 0.1 * k, 8, 7), (c, _u, k) => { mixTo(c, '#4a2c12', '#6f8f2c', k); }, id('stem'), 0.7);
    bag.add(put(lathe([[0.3, -0.5], [0.95, -0.1], [1.15, 0.45], [0.85, 0.9]], 10, 2), 0, 0, 0), (c, u, k) => { mixTo(c, '#3f6a20', '#8fae3a', k + 0.2 * Math.sin(u * 63)); }, id('stem'), 0.6);
    // the heart
    bag.add(put(ball(1, 3), 0, 0, 0, 0, 0, 0, [1.28, 1.18, 1.1]), (c, _u, _v, p) => { mixTo(c, '#f08a08', '#ffc83c', 0.5 + p.y * 0.45 + 0.15 * noise3(p.x * 5, p.y * 5, p.z * 5)); }, id('heart'), 0.5, 0.28);
    for (let i = 0; i < 13; i++) { const a = i / 13 * TAU, b = a + between(-0.1, 0.1), t = V(Math.cos(b) * 0.85, 1.75 + between(-0.2, 0.25), Math.sin(b) * 0.85); bag.add(taperTube([V(Math.cos(a) * 0.6, 0.7, Math.sin(a) * 0.6), V(Math.cos(b) * 0.95, 1.3, Math.sin(b) * 0.95), t], () => 0.055, 4, 3), '#ffce4a', id('heart'), 0.5, 0.6); bag.add(put(ball(0.15, 0), t.x, t.y, t.z, 0, 0, 0, [1, 0.8, 1]), '#ff7a1c', id('heart'), 0.6, 0.8); }
    for (const s of [-1, 1]) { bag.add(put(ball(0.27, 2), s * 0.46, 0, 0, 0, 0, 0, [0.9, 1.25, 0.6]), '#35100a', id('heyes'), 0.08, 0); bag.add(put(ball(0.10, 1), s * 0.46 + 0.07, 0.13, 0.15), '#ffffff', id('heyes'), 0.1, 1); bag.add(put(ball(0.24, 1), s * 0.82, -0.32, 0.72, 0, 0, 0, [1, 0.65, 0.4]), '#ff6a3a', id('heart'), 0.7, 0.6); }
    J.heyes.position.set(0, 0.12, 0.98); J.hmouth.position.set(0, -0.34, 1.02); bag.add(put(ball(0.2, 1), 0, 0, 0, 0, 0, 0, [1, 1, 0.5]), '#7a1c0c', id('hmouth'), 0.6);
    // its two hands are leaves
    for (const [k, s] of [['handL', 1], ['handR', -1]] as const) { bag.add(taperTube([V(0, 0, 0), V(s * 0.3, 0.5, 0.2), V(s * 0.35, 1.0, 0.25)], () => 0.16, 5, 5), '#6f8f2c', id(k), 0.6); bag.add(grid(6, 8, (u, q, o) => { const x = u * 2 - 1, w = 1.75 * Math.pow(Math.sin(Math.PI * Math.pow(q * 0.97 + 0.02, 0.8)), 0.75) * (1 + 0.04 * Math.sin(q * 50)); o.set(s * 0.35 + x * w, 0.9 + q * 4.6, 0.25 + 0.3 * x * x * w + 0.55 * Math.sin(q * 2.6) - 0.5 * q * q); }), (c, u, q) => { const x = Math.abs(u * 2 - 1); mixTo(c, '#2c6a24', '#5f9a34', 0.4 + 0.5 * Math.sin(q * 26 - x * 6)); if (x < 0.1) c.set('#b9cf74'); }, id(k), 0.5); }
    // the imps: soot, moss and big ember eyes; one wears an acorn cup, one a burdock leaf
    for (const i of [0, 1]) {
      const I = J['imp' + i], B = J['body' + i], bd = id('body' + i), dark = i ? '#2b2350' : '#3a2348', lite = i ? '#6f66b8' : '#8a5aa0'; jr.add(I); I.add(B, J['legL' + i], J['legR' + i]); B.position.y = 1.9; B.add(J['eyes' + i], J['mouth' + i], J['armL' + i], J['armR' + i]); J['eyes' + i].add(J['pup' + i]);
      bag.add(put(ball(1, 2), 0, 0, 0, 0, 0, 0, [1.72, 1.6, 1.5]), dark, bd, 0.95);
      for (let q = 0; q < 118; q++) { const y = 1 - (q + 0.5) / 118 * 2, r = Math.sqrt(1 - y * y), a = q * 2.39996; n.set(Math.cos(a) * r, y, Math.sin(a) * r); if (n.z > 0.62 && n.y > -0.5 && n.y < 0.62) continue; const moss = noise3(n.x * 2.2 + i * 5, n.y * 2.2, n.z * 2.2) > 0.32 && n.y > 0, tone = rnd(); bag.add(feather(between(0.75, 1.15), 0.5, 0.2, 0.2, 2, 0.6).applyMatrix4(frame(n.clone().multiply(v.set(1.66, 1.54, 1.44)), n.clone().add(V(between(-0.3, 0.3), -0.55 + between(-0.3, 0.3), between(-0.2, 0.2))), n)), (c, _u, k) => { if (moss) mixTo(c, '#1f3a1c', '#7fae4a', k); else mixTo(c, dark, lite, k * k * (0.5 + 0.5 * tone)); }, bd, 0.9); }
      bag.add(put(ball(1, 2), 0, 0.05, 1.02, 0, 0, 0, [1.18, 0.98, 0.52]), (c, _u, _v, p) => { mixTo(c, lite, dark, Math.hypot(p.x, p.y) * 0.8); }, bd, 0.9);
      J['eyes' + i].position.set(0, 0.28, 1.42); J['mouth' + i].position.set(0, -0.52, 1.5);
      for (const s of [-1, 1]) {
        bag.add(put(ball(0.52, 2), s * 0.52, 0, 0, 0, 0, 0, [1, 1.12, 0.5]), (c, _u, _v, p) => { mixTo(c, '#ffae00', '#e02c00', Math.hypot(p.x - s * 0.52, p.y) * 1.9 - 0.1); }, id('eyes' + i), 0.25, 0.42); bag.add(put(ball(0.27, 1), s * 0.52, 0, 0.2, 0, 0, 0, [1, 1.1, 0.5]), '#1a0a10', id('pup' + i), 0.1, 0); bag.add(put(ball(0.09, 0), s * 0.52 + 0.1, 0.14, 0.34), '#ffffff', id('pup' + i), 0.2, 1); bag.add(put(ball(0.26, 1), s * 1.0, -0.42, 1.28, 0, 0, 0, [1, 0.75, 0.5]), '#a8486c', bd, 0.9, 0);
        const arm = id((s > 0 ? 'armL' : 'armR') + i), leg = id((s > 0 ? 'legL' : 'legR') + i); J[(s > 0 ? 'armL' : 'armR') + i].position.set(s * 1.5, -0.1, 0.35); J[(s > 0 ? 'legL' : 'legR') + i].position.set(s * 0.7, 0.75, 0.1);
        bag.add(taperTube([V(0, 0, 0), V(s * 0.55, -0.35, 0.25), V(s * 0.75, -0.95, 0.5)], (k) => 0.23 - 0.05 * k, 6, 6), dark, arm, 0.9); for (let q = -1; q < 2; q++) bag.add(put(ball(0.19, 1), s * 0.78 + q * 0.2, -1.15 + Math.abs(q) * 0.08, 0.6, 0, 0, 0, [0.8, 1.2, 0.8]), lite, arm, 0.8);
        bag.add(taperTube([V(0, 0, 0), V(0, -0.4, 0.05), V(0, -0.62, 0.12)], () => 0.22, 4, 6), dark, leg, 0.9); bag.add(put(ball(0.36, 1), s * 0.08, -0.6, 0.32, 0, 0, 0, [0.95, 0.5, 1.5]), lite, leg, 0.85);
      }
      bag.add(put(ball(0.27, 1), 0, 0, 0, 0, 0, 0, [1, 1, 0.45]), '#12060e', id('mouth' + i), 0.6); bag.add(put(new THREE.BoxGeometry(0.15, 0.17, 0.06), 0.1, 0.17, 0.12), '#fff6da', id('mouth' + i), 0.4, 0.2);
      if (!i) { bag.add(put(lathe([[1.42, 0], [1.46, 0.32], [1.1, 0.95], [0.4, 1.32], [0.02, 1.38]], 16, 3), 0.1, 1.05, -0.05, 0.05, 0, -0.16), (c, u, k) => { mixTo(c, '#5a3a18', '#b98a4a', 0.5 + 0.5 * Math.sin(u * TAU * 11 + (Math.floor(k * 9) % 2) * Math.PI) * Math.sin(k * 28)); }, bd, 0.8); bag.add(put(taperTube([V(0, 0, 0), V(0.05, 0.4, 0), V(0.3, 0.8, 0)], (k) => 0.17 - 0.04 * k, 5, 5), 0.3, 2.35, -0.05), '#6a4620', bd, 0.8); }
      else { bag.add(grid(8, 8, (u, k, o) => { const x = u * 2 - 1, w = 2.3 * Math.pow(Math.sin(Math.PI * Math.pow(k * 0.95 + 0.04, 0.6)), 0.7); o.set(x * w, 1.75 + 0.5 * Math.sin(k * 3.1) - 0.32 * x * x * w - 0.75 * k * k + 0.1 * Math.sin(k * 20) * x * x, -1.5 + k * 4.1); }), (c, u, k) => { const x = Math.abs(u * 2 - 1); mixTo(c, '#2f6428', '#6fa040', 0.45 + 0.45 * Math.sin(k * 22 - x * 7)); if (x < 0.13) c.set('#c4d88a'); }, bd, 0.6); bag.add(taperTube([V(0, 1.75, -1.5), V(0.1, 2.0, -2.2), V(0.4, 2.7, -2.5)], () => 0.12, 5, 5), '#8aa84a', bd, 0.7); }
    }
    const crew = over(bag.mesh(names.map((k) => J[k]), N)); head.add(crew);

    // --- the treasure under the ground
    const CJ = [new THREE.Group(), new THREE.Group()], cr = new THREE.Group(), cb = new Bag(), wood = (c: THREE.Color, p: THREE.Vector3) => { mixTo(c, '#4a2812', '#9a5e2a', 0.5 + 0.35 * Math.sin(p.x * 0.7 + Math.sin(p.y * 9) * 0.4) + 0.3 * noise3(p.x * 1.2, p.y * 7, p.z * 1.2)); if (Math.abs((p.y * 1.1 + 40) % 1 - 0.5) > 0.44) c.multiplyScalar(0.45); };
    cr.add(CJ[0]); CJ[0].add(CJ[1]); CJ[1].position.set(0, 3.4, -2.1); const iron = (c: THREE.Color, p: THREE.Vector3) => { mixTo(c, '#5b4a34', '#c99a4a', 0.5 + 0.5 * noise3(p.x * 2, p.y * 2, p.z * 2)); };
    cb.add(put(new THREE.BoxGeometry(8, 3.4, 4.2, 8, 5, 2), 0, 1.7, 0), (c, _u, _v, p) => wood(c, p), 0, 0.75); cb.add(put(new THREE.BoxGeometry(7.4, 0.1, 3.6), 0, 3.38, 0), '#3a1c08', 0, 0.8);
    cb.add(grid(10, 6, (u, k, o) => { const a = k * Math.PI; o.set((u - 0.5) * 8, Math.sin(a) * 1.7, 2.1 - Math.cos(a) * 2.15); }), (c, _u, _v, p) => wood(c, V(p.x, p.z, p.y)), 1, 0.7); for (const s of [-1, 1]) cb.add(grid(8, 1, (u, k, o) => { const a = u * Math.PI; o.set(s * 4, Math.sin(a) * 1.7 * k, 2.1 - Math.cos(a) * 2.15 * (k * 0.999 + 0.001)); }), '#6d3f1a', 1, 0.7);
    for (const x of [-3.1, 0, 3.1]) { cb.add(put(new THREE.BoxGeometry(0.75, 3.5, 4.4), x, 1.7, 0), (c, _u, _v, p) => iron(c, p), 0, 0.4, 0, 0.8); cb.add(grid(1, 10, (u, k, o) => { const a = k * Math.PI; o.set(x + (u - 0.5) * 0.8, Math.sin(a) * 1.82, 2.1 - Math.cos(a) * 2.27); }), (c, _u, _v, p) => iron(c, p), 1, 0.4, 0, 0.8); for (const y of [0.6, 1.7, 2.8]) cb.add(put(ball(0.2, 1), x, y, 2.25, 0, 0, 0, [1, 1, 0.6]), '#e8b85a', 0, 0.3, 0, 0.9); }
    cb.add(put(lathe([[0.02, 0.35], [0.7, 0.3], [0.95, 0], [0.9, -0.2]], 14, 2), 0, 2.7, 2.3, Math.PI / 2), '#f0c050', 0, 0.3, 0.1, 0.9); cb.add(put(ball(0.2, 1), 0, 2.7, 2.62, 0, 0, 0, [0.8, 1.4, 0.5]), '#1a0c04', 0, 0.8);
    const coinShape = (b: Bag, m: THREE.Matrix4, j: number, glow: number) => b.add(put(new THREE.CylinderGeometry(0.85, 0.85, 0.16, 10), 0, 0, 0).applyMatrix4(m), '#ffc53a', j, 0.25, glow, 0.9); for (let i = 0; i < 26; i++) { const a = i * 2.4, r = Math.sqrt(i / 26); coinShape(cb, new THREE.Matrix4().compose(V(Math.cos(a) * r * 3, 3.4 + 0.75 * (1 - r * r), Math.sin(a) * r * 1.4), new THREE.Quaternion().setFromEuler(new THREE.Euler(between(-0.7, 0.7), rnd() * 3, between(-0.7, 0.7))), V(1, 1, 1)), 0, 0.42); }
    const chest = over(cb.mesh(CJ, N)); torso.add(chest);
    const CN = 16, coinB = new Bag(); coinB.add(new THREE.CylinderGeometry(0.95, 0.95, 0.18, 14), '#ffc53a', 0, 0.22, 0.35, 0.9); for (const s of [-1, 1]) { coinB.add(put(new THREE.TorusGeometry(0.78, 0.07, 3, 10), 0, s * 0.09, 0, Math.PI / 2), '#ffe08a', 0, 0.3, 0.3, 0.9); for (let i = 0; i < 3; i++) coinB.add(put(new THREE.BoxGeometry(1.1, 0.06, 0.13), 0, s * 0.09, 0, 0, i / 6 * TAU, 0), '#ffe08a', 0, 0.3, 0.3, 0.9); }
    const coinSrc = coinB.mesh([new THREE.Group()], N), coins = new THREE.InstancedMesh(coinSrc.geometry, night(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.9, roughness: 0.24, envMapIntensity: 1.6, emissive: '#6a3a00', emissiveIntensity: 0.8 }), N, 'c'), CN), toss = Array.from({ length: CN }, (_, i) => ({ d: i * 0.055, x: between(-3, 3), vx: between(-15, 15), vy: between(34, 52), vz: between(3, 9), sp: between(6, 13), a: rnd() * 6 })); (coinSrc.material as THREE.Material).dispose(); over(coins); torso.add(coins);

    // --- sparks, fireflies, puffs, notes and stars
    const bits = canvasTexture(512, 128, (c) => {
      const cell = (i: number, f: () => void) => { c.save(); c.translate(i * 128 + 64, 64); f(); c.restore(); }; cell(0, () => { const g = c.createRadialGradient(0, 0, 0, 0, 0, 60); g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(0.6, 'rgba(255,255,255,0.35)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(-64, -64, 128, 128); });
      cell(1, () => { c.fillStyle = c.strokeStyle = '#fff'; c.lineWidth = 9; c.lineCap = 'round'; c.beginPath(); c.ellipse(-14, 32, 19, 14, -0.4, 0, TAU); c.fill(); c.beginPath(); c.moveTo(3, 28); c.lineTo(3, -44); c.quadraticCurveTo(14, -26, 34, -18); c.stroke(); });
      cell(2, () => { c.fillStyle = '#fff'; c.beginPath(); for (let i = 0; i < 10; i++) { const a = i / 10 * TAU - Math.PI / 2, r = i % 2 ? 24 : 56; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.fill(); });
      cell(3, () => { const g = c.createLinearGradient(0, 50, 0, -50); g.addColorStop(0, '#ffd060'); g.addColorStop(1, '#d8200c'); c.fillStyle = g; c.beginPath(); c.moveTo(0, 54); c.bezierCurveTo(-44, 20, -34, -40, 0, -54); c.bezierCurveTo(34, -40, 44, 20, 0, 54); c.fill(); });
    });
    const away = (p: { x: number; y: number }, dt: number) => { if (p.y < 10 && p.y > -11 && Math.abs(p.x) < 10) p.x += (p.x < 0 ? -1 : 1) * 32 * dt; };
    const spark = new Particles({ max: Math.round(130 * detail) + 10, blending: 'add', fadeIn: 0.06, fadeOut: 0.55, update: away, renderOrder: 950 }), soft = new Particles({ max: Math.round(60 * detail) + 10, map: bits, cols: 4, fadeIn: 0.1, fadeOut: 0.4, renderOrder: 951 }); air.add(spark.mesh, soft.mesh);

    // --- on the skin: firelight from below, the flower from above, the moon on the other side; a small gold fern at each temple
    const skinU = { uFire: N.uFire, uGlow: N.uGlow };
    const paint = new FacePaint(`uniform float uFire,uGlow; vec3 extra(vec3 col, vec3 skin, vec2 uv, vec4 make, vec3 n, float amount){ float l=luma(skin); vec3 base=skin*0.75+0.10;
        float fl=pow(max(0.0,dot(n,normalize(vec3(-0.80,-0.28,0.45)))),1.5); float room=clamp(1.15-l*1.15,0.0,1.0); col+=skin*vec3(0.95,0.72,0.52)*0.34*room*amount; col+=base*vec3(1.0,0.36,0.05)*fl*uFire*0.55*amount*room; float top=smoothstep(0.42,1.0,uv.y)*max(0.0,n.z*0.7+n.y*0.6); col=mix(col,col*vec3(1.12,0.86,0.58)+vec3(0.10,0.035,0.0)*room,clamp(top*uGlow*0.62,0.0,0.72)*amount);
        float mn=pow(1.0-abs(n.z),2.0)*max(0.0,n.x); col=mix(col,col*vec3(0.55,0.68,1.15)+vec3(0.02,0.05,0.14),mn*0.7*amount); float g=texture2D(tFx,uv).b; col+=vec3(1.0,0.42,0.06)*g*(0.04+uGlow*0.30)*amount; return col; }`, skinU);
    paint.skin = { tint: new THREE.Color(0.95, 0.97, 1.04), amount: 0.5, desaturate: 0.06, lift: 0, contrast: 1.05 }; paint.maskSkin(); paint.shadeTop(0.10, 0.5); const mk = paint.make;
    for (const [e, s] of [[EYE_L, 1], [EYE_R, -1]] as const) {
      paint.soft(mk, paint.path(e, { grow: 1.55, dy: -7 }), 'rgba(255,140,40,0.22)', 14); const [ox, oy] = paint.at(e[0]);
      for (const c of [mk, paint.fx]) { c.save(); c.translate(ox + s * 34, oy + 12); c.scale(s * 1.25, 1.25); c.lineCap = 'round'; const on = c === mk ? 'rgba(214,112,34,0.72)' : 'rgb(0,0,150)'; c.strokeStyle = c.fillStyle = on; c.lineWidth = 2.2; const at = (k: number): [number, number] => [18 * Math.sin(k * 2.2) + 8 * k, 58 - 128 * k]; c.beginPath(); c.moveTo(...at(0)); for (let i = 1; i <= 16; i++) c.lineTo(...at(i / 16)); c.stroke(); for (let i = 1; i < 14; i++) { const k = i / 14, [x, y] = at(k), l = 26 * Math.sin(Math.PI * Math.pow(k * 0.9 + 0.1, 0.8)) + 3; for (const d of [-1, 1]) { c.save(); c.translate(x, y); c.rotate(d * 1.05 + 0.15); c.beginPath(); c.ellipse(0, -l * 0.5, 2.3, l * 0.5, 0, 0, TAU); c.fill(); c.restore(); } } c.restore(); }
    }

    // --- the night round it: moon, bonfire, mist, and the river with its wreaths
    const wreathT = wreathSheet(rnd); wreathT.generateMipmaps = false; wreathT.minFilter = THREE.LinearFilter; const oU = { tW: { value: wreathT }, uFire: N.uFire, uGlow: N.uGlow, uRing: { value: 9 }, uGold: { value: 0 }, uFlo: { value: new THREE.Vector2(0, 1) } };
    const dark = new Overlay(`vec2 q=vec2(uv.x*uAspect,uv.y); float d0=length(p*vec2(1.0,0.82)+vec2(0.0,0.03*uFaceR))/uFaceR, far=smoothstep(0.66,1.02,d0); vec3 C=vec3(0.0); float A=0.0;
      float na=far*(0.56+0.18*uv.y)*mix(0.42,1.0,smoothstep(0.078,0.125,uFaceR)); na*=1.0-0.45*exp(-pow(p.y/(uFaceR*1.7),2.0))*smoothstep(1.7,2.7,abs(p.x)/uFaceR); // friends beside the lead face stay readable
      C=mix(C,vec3(0.020,0.050,0.19),na); A=mix(A,1.0,na);
      float warm=smoothstep(0.58,0.72,d0)*smoothstep(1.25,0.74,d0)*(0.50+0.10*uFire); C=mix(C,vec3(0.50,0.17,0.05),warm*(1.0-0.35*A)); A=mix(A,1.0,warm*(1.0-A)); // fire glow on whatever is right behind the head
      vec2 sq=q*34.0,si=floor(sq); float sh=hash21(si); float st=smoothstep(0.13,0.0,length(fract(sq)-0.5-(vec2(hash21(si+4.0),hash21(si+8.0))-0.5)*0.6))*step(0.90,sh)*smoothstep(0.62,0.95,uv.y)*far*(0.5+0.5*sin(uTime*2.0+sh*90.0)); C+=vec3(0.75,0.85,1.0)*st*0.8;
      vec2 mo=q-vec2(uAspect-0.095,0.925); float md=length(mo), disc=smoothstep(0.0375,0.0345,md); vec2 m1=mo-vec2(-0.012,0.010),m2=mo-vec2(0.001,0.016),m3=mo-vec2(-0.004,-0.003),m4=mo-vec2(0.016,0.004),m5=mo-vec2(0.007,-0.018); float sea=0.22*smoothstep(0.25,0.75,exp(-dot(m1,m1)*9000.0)+exp(-dot(m2,m2)*14000.0)+exp(-dot(m3,m3)*22000.0)+0.8*exp(-dot(m4,m4)*24000.0)+0.7*exp(-dot(m5,m5)*20000.0))+smoothstep(0.015,0.040,md)*0.13; C=mix(C,vec3(0.99,0.96,0.82)*(1.0-sea),disc*0.95); A=mix(A,1.0,disc*0.95); C+=vec3(0.36,0.48,0.90)*exp(-md*10.0)*0.40*(1.0-disc);
      vec2 fo=q-vec2(0.035,0.135); float fg=exp(-length(fo*vec2(1.25,1.0))*4.6)*(0.55+0.45*uFire); C+=vec3(1.0,0.32,0.04)*fg*0.85; vec2 ch=p/uFaceR-vec2(-0.55,-2.0); C+=vec3(1.0,0.55,0.12)*exp(-dot(ch,ch)*1.1)*uGold*0.30;
      float sway=(noise(vec2(q.y*7.0-uTime*2.1,3.0))-0.5)*0.09*clamp(fo.y*7.0,0.0,1.0); float fx=fo.x+sway; float fn=noise(vec2(fx*34.0,q.y*11.0-uTime*3.4)); float tall=0.185*(0.70+0.45*uFire)*exp(-fx*fx*260.0)+0.095*exp(-pow((fx-0.050)*30.0,2.0))+0.075*exp(-pow((fx+0.045)*30.0,2.0)); float fh=tall*(0.55+0.85*fn)-fo.y; float fb=smoothstep(0.0,0.060,fh)*smoothstep(-0.02,0.015,fo.y); float hot=fh-0.05+0.05*(fn-0.5)-fx*fx*9.0; vec3 fc=mix(vec3(0.85,0.09,0.01),vec3(1.0,0.36,0.02),smoothstep(0.0,0.07,fh)); fc=mix(fc,vec3(1.0,0.66,0.13),smoothstep(0.02,0.075,hot)); fc=mix(fc,vec3(1.0,0.92,0.58),smoothstep(0.075,0.135,hot)); C=mix(C,fc,fb*0.90); A=mix(A,1.0,fb*0.90);
      float lg=min(abs(fo.y-0.012-(fo.x+0.01)*0.32),abs(fo.y-0.018+(fo.x-0.02)*0.36)); float lb=smoothstep(0.0095,0.0065,lg)*smoothstep(0.105,0.098,abs(fo.x-0.005)); C=mix(C,vec3(0.10,0.035,0.015)+vec3(0.55,0.14,0.01)*smoothstep(0.004,0.0085,lg),lb); A=mix(A,1.0,lb);
      float H=0.150+0.006*sin(q.x*9.0+1.0); float mist=noise(vec2(q.x*4.0-uTime*0.10,q.y*13.0+uTime*0.05)); float mb=exp(-pow((uv.y-H-0.035)*13.0,2.0))*(0.25+0.75*mist)*0.50; C=mix(C,vec3(0.32,0.42,0.72)+vec3(0.45,0.14,0.0)*fg,mb); A=mix(A,1.0,mb);
      float rx=q.x*46.0+0.35*sin(q.x*31.0), r2=q.x*95.0; float reed=H+0.010+0.010*sin(q.x*17.0)+max(0.034*pow(hash21(vec2(floor(rx),3.0)),3.0)*(1.0-pow(abs(fract(rx)-0.5)*2.0,0.8)),0.022*hash21(vec2(floor(r2),5.0))*(1.0-abs(fract(r2)-0.5)*2.0)); float rb=smoothstep(0.004,-0.002,uv.y-reed); C=mix(C,vec3(0.010,0.030,0.045)+vec3(0.35,0.10,0.01)*fg,rb*0.96); A=mix(A,1.0,rb*0.96);
      if(uv.y<H){ float t=1.0-uv.y/H; float rn=noise(vec2(q.x*(9.0-4.0*t),uv.y*(420.0-250.0*t)+uTime*0.9)); vec3 w=mix(vec3(0.045,0.095,0.27),vec3(0.012,0.028,0.11),t); w+=vec3(0.16,0.24,0.48)*smoothstep(0.60,0.92,rn)*0.45; w+=vec3(1.0,0.38,0.06)*exp(-abs(q.x-0.05)*6.5)*(0.25+0.9*smoothstep(0.40,0.75,rn))*(0.4+0.6*uFire); w+=vec3(0.80,0.82,0.72)*exp(-abs(q.x-uAspect+0.105)*24.0)*smoothstep(0.48,0.75,rn)*0.75; w+=vec3(1.0,0.45,0.10)*uGlow*0.10*smoothstep(0.5,0.9,rn);
        C=w; A=1.0;
        for(int j=0;j<2;j++){ float fj=float(j), sz=j==0?0.105:0.170, y0=j==0?0.098:0.034, sp=j==0?0.36:0.52; float X=q.x+uTime*(j==0?0.012:0.020)+fj*0.21+0.1; float ci=floor(X/sp), lx=(fract(X/sp)-0.5)*sp+(hash21(vec2(ci,fj))-0.5)*0.12; float bob=0.003*sin(uTime*1.3+ci*2.0+fj); float ly=uv.y-y0-bob; float gl=exp(-(lx*lx*1.4+pow(ly-sz*0.30,2.0))/(sz*sz*0.10)); 
          vec2 ru=vec2((lx+(rn-0.5)*0.010)/sz+0.5,0.30-ly/(sz*0.55)); if(ly<0.0&&ru.x>0.0&&ru.x<1.0&&ru.y<1.0){ vec4 r=texture2D(tW,ru); C=mix(C,r.rgb*vec3(0.55,0.50,0.70),r.a*0.55*smoothstep(1.0,0.3,ru.y)); }
          vec2 wu=vec2(lx/sz+0.5,ly/(sz*0.5)+0.16); if(wu.x>0.0&&wu.x<1.0&&wu.y>0.0&&wu.y<1.0){ vec4 r=texture2D(tW,wu); C=mix(C,r.rgb*(0.72+0.5*gl),r.a); } C+=vec3(1.0,0.52,0.14)*gl*(0.32+0.08*sin(uTime*11.0+ci*5.0))+vec3(1.0,0.5,0.12)*exp(-abs(lx)*60.0)*step(ly,0.0)*smoothstep(0.45,0.8,rn)*0.35; } }
      float dl=length(p-uFlo*uFaceR)/uFaceR; C+=vec3(1.0,0.40,0.09)*exp(-dl*1.4)*uGlow*0.13; float rg=exp(-pow((dl-uRing)*2.2,2.0))*smoothstep(7.0,1.0,uRing); C+=vec3(1.0,0.60,0.22)*rg*(0.10+0.32*far);
      a=max(A,0.004)*uAmount; col=C/max(A,0.004);`, { uniforms: oU, head: 'uniform sampler2D tW; uniform float uFire,uGlow,uRing,uGold; uniform vec2 uFlo;' });
    const grade = { exposure: 0.8, contrast: 1.1, saturation: 1.0, shadows: '#0a1750', highlights: '#ffd6a0', toning: 0.36, vignette: 0.6, vignetteColor: '#060c2c', bloom: 0.3 };

    // --- life
    const F0 = V(0, 12.3, 5.2), wob = new Wobble(1.7, 0.28, 0.7), ops = LAY.map((_, l) => new Spring(0, 4.6 - l * 0.35, 0.42)), rise = new Spring(0, 3.2, 0.42), hands = new Spring(0, 4.2, 0.5), lean = new Spring(0, 2.6, 0.45), tilt = new Spring(0, 3, 0.45), boxS = new Spring(0, 2.6, 0.36), imps = [0, 1].map(() => ({ x: new Spring(1, 2.4, 0.5), fall: new Spring(0, 3, 0.35), hop: new Spring(0, 3.6, 0.3), sq: new Spring(0, 5, 0.3) })), P = V(), qi = new THREE.Quaternion();
    let last = 1e9, gone = true, shy = 0, peep = 0, bloom = 0, tb = -1, unr = 0, ring = 9, plot = 2.2, bumped = false, dazed = 0, whistle = 0, glow = 0, flick = 1, blinkT = 0, sweepD = -9, used = 0;
    return {
      head, torso, air, paint, grade, overlays: [dark],
      update(f, dt, t, reveal, beat) {
        if (t < last || gone) { shy = peep = bloom = unr = dazed = glow = used = 0; tb = -1; ring = 9; sweepD = -9; plot = 2.2; bumped = false; spark.list.length = soft.list.length = 0; for (const s of [...ops, rise, hands, lean, tilt, boxS]) s.x = s.v = 0; for (const i of imps) { i.x.x = 1; i.x.v = 0; for (const s of [i.fall, i.hop, i.sq]) s.x = s.v = 0; } } last = t; gone = reveal <= 0.001;
        const e = f.expr, R = Math.random; wob.step(f, dt); qi.copy(f.quat).invert(); uT.value = t; uDown.value.set(0, -1, 0).applyQuaternion(qi);

        // is anybody looking? it opens for a blink, hides from a stare, and forgets itself when the mouth falls open
        const shut = Math.max(e.blinkL, e.blinkR, e.wink * 1.2), stare = Math.max(e.browUp * 1.25, e.eyesWide * 1.15), wide = e.mouthOpen > 0.33 && reveal > 0.6;
        if (shut > 0.52 || f.on.blink || f.on.wink) peep = 0.55; else peep -= dt; if (stare < 0.45) used = 0; if (stare > 0.55 && used < 3.6) { shy = 1.3; used += dt; } else shy -= dt; // after a while it gets used to being stared at
        if (f.on.mouthOpen && reveal > 0.6) { ring = 0; tb = 0; sweepD = 0; for (const i of imps) i.fall.kick(6); } if (wide && tb < 0) { tb = 0; ring = 0; sweepD = 0; } if (!wide && bloom < 0.05) tb = -1; if (tb >= 0) tb += dt; ring += dt * 5.5; sweepD += dt * 34;
        bloom = damp(bloom, wide ? 1 : 0, wide ? 7 : 2.4, dt); const open = bloom > 0.3, hid = !open && peep <= 0 && shy > 0, want = open ? 1.06 : peep > 0 ? 0.84 : hid ? -0.02 : 0.20 + 0.04 * Math.sin(t * 1.3) + 0.04 * beat.pulse;
        ops.forEach((s, l) => { const late = open ? clamp01((tb - (4 - l) * 0.07) * 9) : 1; uOp.value[l] = clamp(s.step(lerp(0.2, want, late), dt), -0.04, 1.3); });
        const op = ops[2].x, h = hands.step(hid ? 1 : 0, dt), blowing = plot > 3.1 && plot < 4.9 && !open;
        flick = damp(flick, 0.86 + 0.28 * (Math.sin(t * 13.1) * 0.35 + Math.sin(t * 21.7 + 1) * 0.3 + Math.sin(t * 7.3) * 0.35), 18, dt); N.uFire.value = clamp01(0.42 + 0.22 * flick + 0.34 * beat.pulse) * reveal; glow = damp(glow, open ? 1.25 : peep > 0 ? 0.95 : hid ? 0.16 : blowing ? 0.32 + 0.2 * Math.sin(t * 30) : 0.5, open || peep > 0 ? 14 : 5, dt); N.uGlow.value = glow * (1 + 0.15 * beat.pulse) * reveal; uSweep.value = sweepD < 60 ? sweepD : -99;
        grade.exposure = 0.80 + 0.08 * bloom; oU.uRing.value = ring; oU.uGold.value = clamp01(boxS.x) * bloom;

        // ferns
        unr = damp(unr, open ? 1 : 0, open ? 3.2 : 1.1, dt); const sx = clamp(wob.rz, -0.6, 0.6), sz = clamp(wob.rx, -0.6, 0.6);
        for (let r = 0, k = 0; r < NF; r++) {
          const q = fronds[r], g = clamp01((reveal * 1.15 - q.at * 0.6) / 0.62), un = lerp(0.05, lerp(q.un, q.full, clamp01(unr * 1.3 - q.at * 0.5)), smooth01(g)), L = q.L * lerp(0.25, 1, g) * (g > 0 ? 1 : 0), T = Math.min(1, (1 - un) * 2.3) * 1.7 * TAU, seg = L / (NP - 1), nod = 0.05 * Math.sin(t * 0.9 + r * 1.7) + (r % 2 ? 1 : -1) * 0.05 * Math.sin(beat.pos * Math.PI) - 0.05 * bloom;
          let x = q.b.x, y = q.b.y, z = q.b.z; const ge = g <= 0.001 ? 0 : 1;
          for (let i = 0; i < NP; i++, k += 4) {
            const s = i / (NP - 1), rr = un < 1 ? Math.max(0, (s - un) / (1 - un + 1e-4)) : 0, th = q.th + (q.bend + nod * 2) * Math.pow(s, 1.3) - T * (0.35 * rr + 0.65 * rr * rr), si = Math.sin(th), co = Math.cos(th), w = q.L * 0.30 * s * s * ge;
            data[k] = x + (q.torso ? 0 : sx * w); data[k + 1] = y; data[k + 2] = z + (q.torso ? 0 : sz * w); data[k + 3] = un < 0.995 ? Math.min(1, rr * 5) : 0; if (g < 0.02) data[k + 3] = 1;
            x += (q.e1.x * co + q.e2.x * si) * seg; y += (q.e1.y * co + q.e2.y * si) * seg; z += (q.e1.z * co + q.e2.z * si) * seg;
          }
        }
        tex.needsUpdate = true; const on = reveal > 0.006; for (const o of head.children) o.visible = on; torso.children[0].visible = torso.children[1].visible = reveal > 0.2; ruff.visible = reveal > 0.15; { const q = pop(reveal, 0.15, 0.4, 0.8); ruff.scale.set(lerp(0.7, 1, q), q, lerp(0.7, 1, q)); ruff.position.y = -14.5 * (1 - q); } shell.visible = reveal > 0.03; shell.scale.setScalar(lerp(0.8, 1, clamp01(reveal * 3))); shell.position.y = 3.2 * (1 - shell.scale.x);
        for (let i = 0; i < DW; i++) { const d = dewL[i], q = fronds[d.f], x = d.u * (NP - 1), j = Math.min(NP - 2, Math.floor(x)), a = (d.f * NP + j) * 4, m = x - j, off = d.s * q.L * q.wide * 0.5, c = (t * 0.07 + d.p) % 1; P.set(lerp(data[a], data[a + 4], m), lerp(data[a + 1], data[a + 5], m), lerp(data[a + 2], data[a + 6], m)).addScaledVector(q.lat, off).addScaledVector(uDown.value, 0.35 + c * c); P.z += 0.35; const s = d.r * clamp01(c * 6) * pop(reveal, 0.65, 0.3) * (data[a + 3] > 0.3 ? 0 : 1) + 1e-4; dew.setMatrixAt(i, M.compose(P, qi, S.set(s, s * 1.15, s))); } dew.instanceMatrix.needsUpdate = true;

        // the flower: up and forward in bloom, down behind its hands when shy
        const pf = pop(reveal, 0.42, 0.45, 1.8), up = rise.step(open ? 1 : hid ? -0.55 : peep > 0 ? 0.35 : 0, dt), ti = tilt.step(open ? 1 : peep > 0 ? 0.42 : hid ? -0.25 : 0, dt), wh = hid && h > 0.6 ? 1 : 0, side = lean.step(wh * Math.sin(beat.pos * Math.PI) * 0.22 + (blowing ? 0.22 * Math.sin(plot * 5) : 0), dt);
        P.copy(F0); P.y += up * 1.7; P.z += ti * 0.7; flower.position.copy(P); flower.rotation.set(0.42 + ti * 0.72 + wob.rx * 0.4, 0, side + wob.rz * 0.5, 'ZYX'); const size = (1.0 + 0.36 * clamp01(up) + 0.03 * beat.pulse) * pf; flower.scale.setScalar(size);
        J.stem.position.copy(P); J.stem.quaternion.copy(flower.quaternion); J.stem.scale.setScalar(size); v.set(0, 1, 0).applyQuaternion(flower.quaternion);
        const spy = wh * smooth01(Math.sin(beat.pos * Math.PI * 0.25) * 3 - 0.6), hy = open ? lerp(1.5, 1.9, clamp01(bloom)) : hid ? lerp(1.25, 6.1, spy) : peep > 0 ? 2.1 : 3.7 + 1.9 * smooth01(Math.sin(t * 1.15 - 0.4) * 1.4 + 0.75); J.heart.userData.y = damp(J.heart.userData.y ?? 1.5, hy, open || hid || peep > 0 ? 16 : 3, dt); J.heart.position.copy(P).addScaledVector(v, J.heart.userData.y * size); J.heart.rotation.set(0.1 + ti * 0.15, open || hid ? 0 : 0.5 * Math.sin(t * 0.9) * smooth01(Math.sin(t * 0.45) + 0.6), side * 0.6); J.heart.scale.setScalar(size * 0.92 * lerp(1, 1.12, bloom));
        blinkT = blinkT <= 0 ? (R() < dt * 0.4 ? 0.13 : 0) : blinkT - dt; J.heyes.scale.set(1, open ? 1.15 : blinkT > 0 ? 0.1 : hid ? 0.72 : 1, 1); J.heyes.position.x = open ? 0 : hid ? 0.2 : 0.14 * Math.sin(t * 0.9); J.heyes.position.y = hid ? 0.24 : 0.12; J.hmouth.scale.set(open ? 1.5 : hid ? 0.9 : 0.7, open ? 1.3 * (0.5 + 0.5 * e.mouthOpen) : hid ? 0.9 + 0.3 * beat.pulse : 0.45, 1);
        for (const [k, s] of [['handL', 1], ['handR', -1]] as const) { const j = J[k]; j.position.copy(P).addScaledVector(v, -0.2 * size); j.position.x += s * lerp(1.0, 1.35, clamp01(h)) * size; j.position.z += lerp(0.3, 1.5, clamp01(h)) * size; j.rotation.set(lerp(0.75, 0.34, h) + (h > 0.5 ? 0 : 0.08 * Math.sin(t * 1.7 + s)), 0, -s * lerp(1.25 + 0.3 * bloom, -0.17 + 0.05 * Math.sin(beat.pos * Math.PI), h)); j.scale.setScalar(size * lerp(0.86, 1.08, clamp01(h))); }
        N.uFlV.value.copy(P).addScaledVector(v, 2.6).applyMatrix4(f.matrix); halo.position.copy(P).addScaledVector(v, 2.4 * size); halo.position.z += -1.5; halo.scale.setScalar(pf * (10 + 12 * glow + 22 * bloom)); (halo.material as THREE.SpriteMaterial).opacity = clamp01(0.16 + 0.36 * glow) * reveal; halo.material.rotation = t * 0.05;
        n.copy(F0); n.y -= 1; oU.uFlo.value.set(n.applyQuaternion(f.quat).x / 10, n.y / 10);

        // the imps: creep up, blow, jump for it both at once, and bump
        if (!open) plot += dt; if (plot > 9.2) { plot = 0; bumped = false; } if (open) { plot = 6.4; bumped = true; dazed = 1; } else dazed = damp(dazed, 0, 0.8, dt); const near = plot < 1.2 ? 1 : plot < 2.9 ? lerp(1, 0.60, (plot - 1.2) / 1.7) : plot < 4.9 ? 0.60 : plot < 5.25 ? 0.2 : 1; if (plot > 5.16 && !bumped) { bumped = true; dazed = 1; for (const i of imps) { i.x.kick(9); i.hop.kick(13); i.sq.kick(12); } for (let i = 0; i < 7; i++) { const a = R() * TAU; P.set(Math.cos(a) * 2, 16.5 + Math.sin(a) * 1.5, 8).applyQuaternion(f.quat); soft.emit({ x: P.x, y: P.y, z: P.z, vx: Math.cos(a) * 13, vy: Math.sin(a) * 13 + 4, gravity: 16, life: 0.75, s0: 1.7, s1: 0.8, frame: 2, r: 1, g: 0.86, b: 0.4, vr: 5 }); } }
        imps.forEach((m, i) => {
          const s = i ? 1 : -1, xk = m.x.step(near, dt), fl = clamp(m.fall.step(open ? 1 : 0, dt), -0.15, 1.15), hop = m.hop.step(0, dt), sq = m.sq.step(0, dt), a = s * (0.30 + xk * 0.60 + bloom * 0.16), jump = plot > 4.9 && plot < 5.3 ? Math.sin((plot - 4.9) / 0.4 * Math.PI) * 2.6 : 0, step = near < 1 && plot < 2.9 ? Math.abs(Math.sin(beat.pos * TAU)) * 0.5 : 0, puff = blowing && Math.sin(plot * 5 + i * Math.PI) > -0.2 ? 1 : 0, sc = pop(reveal, 0.58 + i * 0.08, 0.36, 2) * 1.16;
          onHead(a, 0.82 - 0.06 * xk, 2.4, P); P.y += jump + step + Math.max(-0.4, hop) * 0.7 - fl * 0.2 + beat.pulse * 0.1; P.z += 1.7 + (plot > 4.9 && plot < 5.3 ? 1.6 : 0); const j = J['imp' + i]; j.position.copy(P); j.rotation.set(-0.12 + fl * -0.35, -s * (0.55 - fl * 0.4) * (1 - dazed * 0.6), s * (-fl * 1.15) - s * (puff ? 0.18 : 0) + wob.rz * 0.3 + dazed * 0.12 * Math.sin(t * 5 + i), 'ZYX'); j.scale.set(sc * (1 - sq * 0.05), sc * (1 + sq * 0.05 + beat.pulse * 0.03), sc);
          const B = J['body' + i]; B.scale.set(1 + 0.12 * puff, 1 - 0.03 * puff, 1 + 0.05 * puff); B.position.y = 1.9 + 0.05 * Math.sin(t * 3 + i * 2); const lid = open ? 1.2 : dazed > 0.35 ? 0.55 : puff ? 0.55 : (t * 0.31 + i * 0.4) % 1 < 0.035 ? 0.1 : 0.95; J['eyes' + i].scale.set(open ? 1.15 : 1, damp(J['eyes' + i].scale.y, lid, 18, dt), 1); J['pup' + i].position.set(open || dazed > 0.4 ? 0.09 * Math.sin(t * 7 + i * 2) : -s * 0.14, open || dazed > 0.4 ? 0.09 * Math.cos(t * 7 + i * 2) : 0.02, 0);
          J['mouth' + i].scale.set(puff ? 0.8 : open ? 1.5 : 0.9, puff ? 0.9 : open ? 1.5 : dazed > 0.4 ? 0.8 : 0.32, 1); const w = open ? Math.sin(t * 17 + i) * 0.4 : 0; J['armL' + i].rotation.set(-0.3 - near * 0.1 - fl * 0.8, 0, (plot > 4.9 && plot < 5.3 ? 1.4 : 0.15) + fl * 1.3 + w); J['armR' + i].rotation.set(-0.3 - fl * 0.8, 0, -((plot > 4.9 && plot < 5.3 ? 1.4 : 0.15) + fl * 1.3 - w)); const wk = step > 0.02 ? Math.sin(beat.pos * TAU) * 0.6 : 0; J['legL' + i].rotation.x = wk - fl * 0.9 + w * 0.8; J['legR' + i].rotation.x = -wk - fl * 0.9 - w * 0.8;
          if (puff && R() < dt * 15 * detail) { n.set(P.x - s * 2.2, P.y + 1.5, P.z + 1.2).applyQuaternion(f.quat); soft.emit({ x: n.x, y: n.y, z: n.z, vx: -s * 13, vy: 1 + R() * 2, drag: 1.6, life: 0.6, s0: 0.7, s1: 2.6, r: 0.72, g: 0.82, b: 1, a: 0.5 }); }
          if (dazed > 0.5 && !open && R() < dt * 5) { n.set(P.x + (R() - 0.5) * 3, P.y + 4.4, P.z + 1).applyQuaternion(f.quat); soft.emit({ x: n.x, y: n.y, z: n.z, vy: 2.5, life: 0.8, s0: 0.9, s1: 0.6, frame: 2, r: 1, g: 0.85, b: 0.4, vr: 4 }); }
        });
        jr.updateMatrixWorld(true);
        // it whistles, as if nothing had happened
        whistle -= dt; if (wh && whistle <= 0) { whistle = 60 / beat.bpm; n.set((R() - 0.5) * 2, 18.5, 6).applyQuaternion(f.quat); soft.emit({ x: n.x, y: n.y, z: n.z, vx: (R() < 0.5 ? -1 : 1) * (2 + R() * 3), vy: 7, sway: 7, drag: 0.5, life: 1.4, s0: 2.6, s1: 3.2, frame: 1, r: 1, g: 0.86, b: 0.52, rot: R() * 0.5 - 0.25 }); }

        // the treasure rises
        const bx = boxS.step(open ? 1 : 0, dt), bs = clamp(bx, 0, 1.15); chest.visible = coins.visible = bs > 0.02; CJ[0].position.set(-5.2, -30 + 8.7 * bs, 12.4); CJ[0].rotation.set(0.10, 0.28, 0.06 + 0.03 * Math.sin(beat.pos * TAU) * bloom); CJ[0].scale.setScalar(0.4 + 0.62 * clamp01(bs)); CJ[1].rotation.x = -1.5 * clamp01(tb * 2.4 - 0.5) * clamp01(bs) + 0.05 * Math.sin(t * 9) * bloom; cr.updateMatrixWorld(true);
        for (let i = 0; i < CN; i++) { const c = toss[i], a = ((tb - 0.32 - c.d) % 1.35 + 1.35) % 1.35, go = tb > 0.32 + c.d && open ? 1 : 0, s = go * clamp01(a * 9) * clamp01((1.35 - a) * 5) * 0.98; P.set(-5.2 + c.x * 0.9 + c.vx * a, -18.2 + c.vy * a * 0.62 - 46 * a * a, 13.2 + c.vz * a * 0.5); coins.setMatrixAt(i, M.compose(P, Q.setFromEuler(E.set(c.a + a * c.sp, c.a, a * c.sp * 0.6)), S.setScalar(Math.max(1e-4, s)))); } coins.instanceMatrix.needsUpdate = true;

        // sparks from the bonfire, fireflies, and the fountain
        spark.stream((13 + 14 * beat.pulse) * detail * reveal, dt, () => { const a = R(); return { x: -25 + a * 13, y: -27 + R() * 5, z: -4 + R() * 12, vx: 1 + R() * 3, vy: 11 + R() * 15, sway: 8, drag: 0.15, life: 1.6 + R() * 1.8, s0: 0.35 + R() * 0.65, s1: 0.12, r: 1, g: 0.55 + R() * 0.3, b: 0.15, a: 1 }; });
        if (R() < dt * 5 * detail * reveal) spark.emit({ x: (R() < 0.5 ? -1 : 1) * (9 + R() * 13), y: -14 + R() * 34, z: -8 + R() * 14, vx: R() * 3 - 1.5, vy: R() * 2 - 0.6, sway: 7, life: 2.4 + R() * 1.8, s0: 1.9, s1: 1.8, r: 0.72, g: 1, b: 0.30, a: 0.9 });
        if (bloom > 0.35) { let k = Math.ceil((tb < 0.5 ? 170 : 42) * dt * detail); while (k-- > 0) { const a = R() * TAU, r = R() * 3; n.set(Math.cos(a) * r, 15.5 + Math.sin(a) * r, 7.5).applyQuaternion(f.quat); spark.emit({ x: n.x, y: n.y, z: n.z, vx: Math.cos(a) * (6 + R() * 13), vy: 14 + R() * 26, vz: R() * 6, gravity: 11, drag: 0.6, sway: 5, life: 1 + R() * 1.1, s0: 0.45 + R() * 0.9, s1: 0.1, r: 1, g: 0.62 + R() * 0.3, b: 0.2 }); } if (R() < dt * 12 * detail) { n.set((R() - 0.5) * 6, 16, 8).applyQuaternion(f.quat); soft.emit({ x: n.x, y: n.y, z: n.z, vx: (R() - 0.5) * 26, vy: 12 + R() * 8, gravity: 13, drag: 0.7, life: 2, s0: 0.9 + R() * 0.7, s1: 0.8, frame: 3, rot: R() * 6, vr: 3, tumble: 0.7, sway: 5 }); } }
        for (const p of spark.list) if (p.g === 1) p.a = Math.max(0, Math.sin(p.age * 3.1 + p.seed)) * 0.95; spark.opacity = soft.opacity = reveal; spark.update(dt); soft.update(dt);
      },
      dispose() { for (const g of [head, torso, air]) g.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); (m.material as THREE.Material | undefined)?.dispose(); }); for (const x of [sheet, tex, glowT, bits, wreathT]) x.dispose(); paint.dispose(); dark.dispose(); },
    };
  },
};
export default def;
