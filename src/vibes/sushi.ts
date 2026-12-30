import { THREE, V, mat, ball, plate, put, taperTube, noise3, onHead, canvasTexture, patch, Particles, FacePaint, Overlay, Spring, Wobble, mark, pop, clamp01, damp, lerp, smooth01, softDot, TAU, type VibeDef } from '../kit/index.ts';

/** Sushi Night: the head is a piece of nigiri under a glossy slice of salmon, and two giant chopsticks keep trying to pick it up. */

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
  mesh(joints: THREE.Object3D[], o: THREE.MeshStandardMaterialParameters = {}) {
    const g = new THREE.BufferGeometry(), f = (a: number[], n = 3) => new THREE.Float32BufferAttribute(a, n);
    g.setAttribute('position', f(this.pos)); g.setAttribute('normal', f(this.nor)); g.setAttribute('color', f(this.col)); g.setAttribute('aux', f(this.aux, 4)); g.setIndex(this.idx);
    const m = patch(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, ...o }), 'bagg' + joints.length, (s) => {
      s.uniforms.uJ = { value: joints.map((j) => j.matrixWorld) };
      s.vertexShader = `attribute vec4 aux; varying vec3 vRM; uniform mat4 uJ[${joints.length}];\n` + s.vertexShader.replace('#include <beginnormal_vertex>', 'mat4 jm=uJ[int(aux.x+0.5)]; vec3 objectNormal=mat3(jm)*normal;').replace('#include <begin_vertex>', 'vec3 transformed=(jm*vec4(position,1.0)).xyz; vRM=aux.yzw;');
      s.fragmentShader = 'varying vec3 vRM;\n' + s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor=vRM.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vRM.y;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=diffuseColor.rgb*vRM.z;');
    });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; return mesh;
  }
}

// ---------------------------------------------------------------- the slice of salmon
const T0 = 2.9;
/** Point of the slab: a = angle to the side (0 top, +-1.45 the ends), b = -1 back .. 1 front, h = cm above its middle layer. */
function slab(a: number, b: number, h: number, o: THREE.Vector3) {
  const s = Math.sin(a), c = Math.cos(a), sx = Math.sign(s) * Math.pow(Math.abs(s), 0.92), cy = Math.pow(Math.max(0, c), 0.72), wave = 0.32 * noise3(a * 1.6, b * 1.3, 4) + 0.22 * Math.sin(a * 5 + 1) * b;
  const bend = Math.abs(b) ** 2.6, y = 3.4 + 12.4 * cy + wave - 3.5 * bend * (0.45 + 0.55 * cy), z = -2.7 + b * 9.9 * (0.86 + 0.14 * cy);
  // outwards: up in the middle, to the side at the ends, over the front edge at b = 1
  const nx = s * 0.95, ny = c * (1 - 0.35 * bend) + 0.05, nz = b * 0.55 * bend + b * 0.18, l = Math.hypot(nx, ny, nz);
  return o.set(sx * 13.6 + (nx / l) * h, y + (ny / l) * h, z + (nz / l) * h);
}
function slabGeometry() {
  const nu = 32, nv = 56;
  const g = grid(nu, nv, (u, v, o) => {
    const w = v * 2 - 1, aa = Math.abs(w), a = Math.sign(w) * 1.43 * (1 - Math.pow(1 - aa, 1.25)) * (1 + 0.02 * Math.sin(w * 9)), q = u * TAU, cs = Math.cos(q), sn = Math.sin(q);
    const plan = Math.pow(Math.max(0, 1 - Math.pow(aa, 7)), 0.42), th = T0 * (0.5 - 0.17 * aa) * Math.pow(Math.max(0, 1 - Math.pow(aa, 18)), 0.5);
    slab(a, Math.sign(cs) * Math.pow(Math.abs(cs), 0.42) * lerp(0.52, 1, plan), Math.sign(sn) * Math.pow(Math.abs(sn), 0.55) * th, o);
  }, true);
  const uv = g.attributes.uv; for (let i = 0; i <= nv; i++) for (let j = 0; j <= nu; j++) { const k = i * (nu + 1) + j, q = (j / nu) * TAU, cs = Math.cos(q); uv.setXY(k, i / nv, 0.5 + 0.47 * Math.sign(cs) * Math.pow(Math.abs(cs), 0.42) * (Math.sin(q) < -0.2 ? 0.9 : 1)); }
  return g;
}
const salmonPic = () => canvasTexture(1024, 512, (c, w, h) => {
  const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#ee4d18'); g.addColorStop(0.45, '#fb6426'); g.addColorStop(1, '#ff7a34'); c.fillStyle = g; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 90; i++) { c.fillStyle = i % 2 ? 'rgba(255,150,96,0.10)' : 'rgba(214,58,22,0.09)'; c.beginPath(); c.ellipse(Math.random() * w, Math.random() * h, 20 + Math.random() * 60, 12 + Math.random() * 26, Math.random() * 3, 0, TAU); c.fill(); }
  c.lineCap = 'round'; let x = -90;
  // bands of fat: soft nested bows, each a little different, with thin side lines
  while (x < w + 140) {
    const j = Math.sin(x * 0.7) * 10, lw = 9 + 9 * Math.abs(Math.sin(x * 1.31)), bow = 86 + 20 * Math.sin(x * 0.37);
    for (const [ww, col, bl] of [[lw * 2.7, 'rgba(255,190,150,0.42)', 7], [lw, 'rgba(255,240,226,0.97)', 1.6]] as const) { c.filter = `blur(${bl}px)`; c.strokeStyle = col; c.lineWidth = ww; c.beginPath(); c.moveTo(x + j - 26, -20); c.bezierCurveTo(x + bow, h * 0.24, x + bow + j, h * 0.62, x - 40, h + 24); c.stroke(); }
    c.filter = 'blur(1px)'; c.strokeStyle = 'rgba(255,226,206,0.5)'; for (let i = 0; i < 3; i++) { const d = 18 + i * 12, y0 = h * (0.1 + 0.27 * i) + j; c.lineWidth = 2.4 - i * 0.4; c.beginPath(); c.moveTo(x + bow * 0.55 + d, y0); c.quadraticCurveTo(x + bow * 0.95 + d, y0 + 60, x + bow * 0.7 + d, y0 + 130); c.stroke(); }
    x += 76 + 24 * Math.sin(x * 0.53 + 1);
  }
  c.filter = 'none';
});
const noriPic = () => canvasTexture(256, 256, (c, w, h) => {
  c.fillStyle = '#16261c'; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 1500; i++) { const a = Math.random() * TAU, x = Math.random() * w, y = Math.random() * h, l = 3 + Math.random() * 12; c.strokeStyle = ['rgba(62,98,62,0.35)', 'rgba(4,12,9,0.5)', 'rgba(96,128,74,0.24)'][i % 3]; c.lineWidth = 0.8 + Math.random() * 1.6; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke(); }
}, { repeat: [1, 1] });
/** Small pictures for the air: soft steam, a heart of steam, a drop of soy, a glint. */
const airPic = () => canvasTexture(256, 256, (c) => {
  const puff = (x: number, y: number, r: number, a: number) => { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(255,255,255,${a})`); g.addColorStop(0.55, `rgba(255,255,255,${a * 0.5})`); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); };
  for (let i = 0; i < 26; i++) { const a = i * 2.4, r = 34 * Math.sqrt(i / 26); puff(64 + Math.cos(a) * r, 64 + Math.sin(a) * r, 24 - i * 0.3, 0.34); }

  for (let i = 0; i < 46; i++) { const t = (i / 46) * TAU, x = 16 * Math.sin(t) ** 3, y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t); for (const k of [0.98, 0.72, 0.46, 0.2]) puff(192 + x * 2.9 * k, 60 - y * 2.9 * k, k > 0.9 ? 10 : 15, k > 0.9 ? 0.75 : 0.5); }
  c.fillStyle = '#3b1608'; c.beginPath(); c.moveTo(64, 142); c.bezierCurveTo(74, 172, 98, 186, 98, 208); c.arc(64, 208, 34, 0, Math.PI); c.bezierCurveTo(30, 186, 54, 172, 64, 142); c.fill(); c.fillStyle = 'rgba(255,200,150,0.85)'; c.beginPath(); c.ellipse(50, 206, 7, 14, 0.3, 0, TAU); c.fill();
  c.fillStyle = '#fff'; c.beginPath(); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, r = i % 2 ? 9 : 52; c[i ? 'lineTo' : 'moveTo'](192 + Math.sin(a) * r, 192 + Math.cos(a) * r); } c.fill();
});
const lanternPic = () => canvasTexture(512, 256, (c, w, h) => {
  c.fillStyle = '#ffd896'; c.fillRect(0, 0, w, h); const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(226,96,30,0.75)'); g.addColorStop(0.5, 'rgba(255,240,196,0.6)'); g.addColorStop(1, 'rgba(226,96,30,0.75)'); c.fillStyle = g; c.fillRect(0, 0, w, h);
  // two brush fishes chasing each other round the paper
  for (const x of [128, 384]) { c.save(); c.translate(x, 128); c.rotate(-0.12); c.fillStyle = 'rgba(196,34,18,0.92)'; c.beginPath(); c.moveTo(-56, 2); c.bezierCurveTo(-34, -36, 18, -38, 38, -2); c.lineTo(66, -28); c.quadraticCurveTo(56, 2, 68, 30); c.lineTo(38, 6); c.bezierCurveTo(14, 38, -36, 34, -56, 2); c.fill(); c.strokeStyle = 'rgba(255,226,170,0.95)'; c.lineWidth = 5; for (const k of [-12, 6]) { c.beginPath(); c.arc(k - 14, 0, 20, -0.9, 0.9); c.stroke(); } c.fillStyle = '#ffd9a0'; c.beginPath(); c.arc(-36, -5, 5, 0, TAU); c.fill(); c.restore(); }
  for (let y = 0; y < h; y += 21) { c.fillStyle = 'rgba(150,60,16,0.42)'; c.fillRect(0, y, w, 3); c.fillStyle = 'rgba(255,250,220,0.35)'; c.fillRect(0, y + 3, w, 3); }
});

const def: VibeDef = {
  id: 'sushi',
  colors: ['#ff6f3c', '#fff1dc'],
  create({ rnd, detail }) {
    const head = new THREE.Group(), air = new THREE.Group(), hat = new THREE.Group(); head.add(hat);

    // --- salmon: wet, soft, light travels inside it; it stretches when it is pinched, and takes a glaze of soy
    const uPinch = { value: 0 }, uSoy = { value: 0 }, uJig = { value: 0 }, uTm = { value: 0 };
    const fishM = patch(new THREE.MeshStandardMaterial({ map: pic('salmon', salmonPic), color: '#e8dcd6', roughness: 0.2, envMapIntensity: 1.25, side: THREE.DoubleSide }), 'salmon', (s) => {
      Object.assign(s.uniforms, { uPinch, uSoy, uJig, uTm });
      s.vertexShader = 'uniform float uPinch,uJig,uTm; varying vec3 vO;\n' + s.vertexShader.replace('#include <begin_vertex>', `vec3 transformed=position; vO=position; float g1=exp(-position.x*position.x/38.0); transformed.y+=uPinch*2.6*g1; transformed.x*=1.0-uPinch*0.10*(1.0-g1); float end=smoothstep(8.0,14.0,abs(position.x)); transformed.y+=uJig*end*1.5; transformed.x+=sign(position.x)*uJig*end*0.55; transformed.y+=0.10*uJig*sin(position.x*0.9+uTm*22.0);`);
      s.fragmentShader = 'uniform float uSoy,uTm; varying vec3 vO;\n' + s.fragmentShader
        .replace('#include <map_fragment>', `#include <map_fragment>
          float rn=0.5+0.5*sin(vO.x*1.7+sin(vO.x*0.6)*2.0); float soy=smoothstep(0.0,1.2,uSoy*(7.5+6.0*rn)-distance(vO.xz,vec2(-5.4,2.4))*0.9-max(0.0,14.5-vO.y)*(1.7-rn)); diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(0.42,0.20,0.10)+vec3(0.02,0.006,0.0),soy*0.85);`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,0.07,soy);')
        .replace('#include <opaque_fragment>', `float fr=pow(1.0-abs(dot(normalize(vViewPosition),normal)),2.4); vec3 amb=hemisphereLights[0].skyColor; outgoingLight+=diffuseColor.rgb*vec3(1.0,0.55,0.38)*amb*(0.09+0.36*fr);\n#include <opaque_fragment>`);
    });
    hat.add(new THREE.Mesh(slabGeometry(), fishM));

    // --- nori: a headband, and a belt over the top
    const J = Object.fromEntries(['hat', 'belt', 'wasabi', 'eyeL', 'eyeR', 'browL', 'browR', 'smile', 'oh', 'blush', 'leaf', 'r0', 'r1', 'r2', 'r3', 'r4'].map((n) => [n, new THREE.Group()])) as Record<string, THREE.Group>, JN = Object.keys(J), id = (n: string) => JN.indexOf(n), rootJ = new THREE.Group();
    rootJ.add(J.hat); J.hat.add(J.belt, J.wasabi, J.leaf, J.r0, J.r1, J.r2, J.r3, J.r4); J.wasabi.add(J.eyeL, J.eyeR, J.browL, J.browR, J.smile, J.oh, J.blush);
    const nori = pic('nori', noriPic); nori.wrapS = nori.wrapT = THREE.RepeatWrapping;
    const low = (a: number) => 0.30 - 0.33 * (1 - Math.cos(a)) * 0.5 - 0.10 * (1 - Math.cos(a)), noriM = mat.std({ map: nori, bumpMap: nori, bumpScale: 1.6, roughness: 0.5, envMapIntensity: 0.55, side: THREE.DoubleSide });
    const bandG = grid(110, 6, (u, v, o) => { const a = u * TAU - Math.PI, k = Math.abs(v * 2 - 1); onHead(a, low(a) + v * 0.24, 0.75 + 0.75 * v - 0.3 * k ** 4 + 0.09 * Math.sin(a * 31 + v * 4) + 0.12 * noise3(a * 5, v * 2, 1), o); }, true);
    { const uv = bandG.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 9, uv.getY(i) * 0.6); }
    // The belt goes up over the rice, over the slab and down behind.
    const beltG = grid(7, 40, (u, v, o) => {
      const x = (u * 2 - 1) * 2.75, a = Math.asin(x / 14.5), w = 0.06 * Math.sin(v * 40 + x) + 0.16 * noise3(x * 0.6, v * 9, 2);
      if (v < 0.2) { const k = v / 0.2; slab(a, 1, 1.05, o); o.y = lerp(6.9, o.y, k); o.z = lerp(6.9, o.z + 0.35, Math.pow(k, 0.7)) + w; } else slab(a, lerp(1.0, -1.05, (v - 0.2) / 0.8), T0 / 2 + 0.16 + w, o);
    });
    { const uv = beltG.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.8, uv.getY(i) * 4); }
    const belt = new THREE.Mesh(beltG, patch(noriM.clone(), 'belt', (s) => { s.uniforms.uPinch = uPinch; s.vertexShader = 'uniform float uPinch;\n' + s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed=position; transformed.y+=uPinch*2.6*exp(-position.x*position.x/38.0)*smoothstep(8.0,12.0,position.y);'); }));
    hat.add(new THREE.Mesh(bandG, noriM), belt);

    // --- rice: a soft white block and a few hundred giant grains
    const riceIn = grid(64, 7, (u, v, o) => { const a = u * TAU - Math.PI; onHead(a, low(a) + 0.17 + v * 0.42, 0.9 + 0.85 * Math.sin(Math.min(1, v * 1.4) * 1.57), o); }, true);
    const grainG = grid(6, 5, (u, v, o) => { const a = u * TAU, t = -Math.cos(v * Math.PI), r = 0.45 * Math.pow(Math.max(0, 1 - t * t), 0.42) * (1 - 0.12 * t); o.set(Math.sin(a) * r, t * 1.02, Math.cos(a) * r * 0.9 + 0.10 * t * t); }, true);
    const N = 262, rice = new THREE.InstancedMesh(grainG, patch(mat.std({ color: '#fffaf0', roughness: 0.34, envMapIntensity: 0.9 }), 'rice', (s) => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'float fr=1.0-abs(dot(normalize(vViewPosition),normal)); outgoingLight+=diffuseColor.rgb*hemisphereLights[0].skyColor*vec3(1.0,0.95,0.86)*(0.10+0.20*fr*fr);\n#include <opaque_fragment>'); }), N);
    rice.frustumCulled = false; const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = V(), P = V(), q = V(), v = V(), tone = new THREE.Color();
    // rows between the band and the fish; then loose ones that hang out below the band at the temples
    const spots: { p: THREE.Vector3; q: THREE.Quaternion; s: number; k: number }[] = [];
    for (let i = 0; i < N; i++) {
      const loose = i >= N - 44, side = i % 2 ? 1 : -1, a = loose ? side * (1.05 + rnd() * 0.95) : side * (0.14 + 1.75 * ((i * 0.618034) % 1)), k = Math.pow(rnd(), 1.25), e = loose ? low(a) - 0.03 - 0.36 * Math.pow(k, 1.35) * (1 - Math.abs(Math.abs(a) - 1.5) * 0.9) : low(a) + 0.21 + 0.36 * k;
      const g = loose ? 0.7 + rnd() * 0.8 : 1.6 + 1.05 * Math.sin(Math.min(1, k * 1.7) * 1.57) + rnd() * 0.35; onHead(a, e, g, P);
      q.copy(P).sub(V(0, 3.2, -3)).normalize(); Q.setFromUnitVectors(V(0, 0, 1), q); const spin = new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), rnd() * Math.PI), tip = new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), (rnd() - 0.5) * 0.9);
      spots.push({ p: P.clone(), q: Q.clone().multiply(spin).multiply(tip), s: (loose ? 0.88 : 1.0) * (0.88 + rnd() * 0.24), k: loose ? 0.4 + rnd() * 0.45 : 0.1 + rnd() * 0.25 });
      const sh = (loose ? 0.9 : 0.66 + 0.34 * clamp01((g - 1.75) / 1.1) - 0.22 * smooth01((k - 0.6) / 0.4)) * (0.92 + rnd() * 0.1); rice.setColorAt(i, tone.setRGB(sh, sh * 0.975, sh * 0.92));
    }
    hat.add(new THREE.Mesh(riceIn, mat.std({ color: '#e2d5bb', roughness: 0.9, side: THREE.DoubleSide })), rice);
    const cheek = new THREE.Mesh(grainG, rice.material); head.add(cheek);

    // --- wasabi with a face, a shiso leaf, the roe family: one draw call
    const bag = new Bag(), top = slab(0.05, 0.12, T0 / 2, V());
    const dabAt = (an: number, h: number, o: THREE.Vector3, out = 0) => {
      const sw = an + h * 4.4, front = Math.max(0, Math.cos(an)), r = 3.3 * Math.pow(Math.max(0, 1 - Math.pow(h, 1.8)), 0.7) * (1 + (1 - 0.75 * front) * (0.09 * Math.sin(sw * 3) + 0.05 * noise3(Math.sin(an) * 2.2, h * 6, Math.cos(an) * 2.2))) + (h < 0.06 ? -0.35 + h * 6 : 0) + out;
      return o.set(Math.sin(an) * r + 0.9 * h * h * h * h, h * 5.8 - 0.35 + 0.12 * Math.sin(an * 2 + h * 5), Math.cos(an) * r * 0.94 - 0.2 * h);
    };
    const dab = grid(30, 20, (u, w, o) => dabAt(u * TAU + Math.PI, w, o), true);
    const g0 = C('#a8cf45'), g1 = C('#6f9a26'), g2 = C('#d8ec86');
    bag.add(dab, (c, u, w, p) => { const f = Math.sin((u * TAU + Math.PI + w * 4.4) * 3); c.copy(g0).lerp(f < 0 ? g1 : g2, (Math.abs(f) * 0.42 + 0.1) * (p.z > 1.6 && w < 0.7 ? 0.4 : 1)).lerp(g2, clamp01(w - 0.4) * 0.6).lerp(g1, 0.5 * clamp01(1 - w * 7) + 0.25 * clamp01(0.4 + noise3(p.x * 2.4, p.y * 2.4, p.z * 2.4))); }, id('wasabi'), 0.62);
    const fz = (y: number) => dabAt(0, (y + 0.35) / 5.8, q).z + 0.08;
    for (const [n, s] of [['L', 1], ['R', -1]] as const) {
      J['eye' + n].position.set(s * 1.12, 1.95, fz(1.95) - 0.28); J['brow' + n].position.set(s * 1.12, 3.05, fz(3.05) - 0.18);
      bag.add(put(ball(1, 3), 0, 0, 0, 0, s * 0.3, 0, [0.52, 0.66, 0.3]), '#1c140f', id('eye' + n), 0.08).add(put(ball(0.18, 1), 0.16, 0.24, 0.27), '#ffffff', id('eye' + n), 0.1, 0, 0.8).add(put(ball(0.09, 1), -0.17, -0.22, 0.28), '#ffffff', id('eye' + n), 0.1, 0, 0.8);
      bag.add(taperTube([V(-0.55, -0.08, -0.1), V(0, 0.14, 0.12), V(0.55, -0.08, -0.1)], (k) => 0.05 + 0.13 * Math.sin(k * Math.PI), 8, 6), '#4c6b14', id('brow' + n), 0.7);
      dabAt(s * 0.72, 0.235, q, -0.02); bag.add(put(ball(1, 2), q.x, q.y, q.z, -0.1, s * 0.75, 0, [0.62, 0.42, 0.16]), '#ff8d86', id('blush'), 0.7, 0, 0.12);
    }
    J.smile.position.set(0, 1.12, fz(1.1) + 0.06); J.oh.position.set(0, 0.95, fz(1.0) - 0.02);
    bag.add(taperTube([V(-0.55, 0.16, -0.06), V(-0.25, -0.14, 0.04), V(0, -0.02, 0.06), V(0.25, -0.14, 0.04), V(0.55, 0.16, -0.06)], () => 0.085, 16, 6), '#3a2610', id('smile'), 0.6);
    bag.add(put(ball(1, 3), 0, 0, 0, 0, 0, 0, [0.62, 0.72, 0.2]), '#5b1420', id('oh'), 0.5).add(put(ball(1, 2), 0, -0.36, 0.1, 0, 0, 0, [0.4, 0.28, 0.16]), '#ff7d86', id('oh'), 0.4);
    // shiso: a frilly, saw-toothed leaf that stands up behind the wasabi
    // the rows of the grid run along the veins, so a vein is simply every third row
    const LR = 33, leafG = (len: number, wid: number) => grid(10, LR, (u, w, o) => { const x = u * 2 - 1, ax = Math.abs(x), k = Math.pow(w, 0.85), row = Math.round(w * LR), W = wid * Math.pow(Math.sin(Math.PI * Math.min(1, 0.06 + 0.94 * k)), 0.78), saw = ax > 0.94 ? (row % 3 === 1 ? 1.13 : row % 3 === 2 ? 0.98 : 0.95) : 1, up = ax * W * 0.42 * (1 - w * 0.6); o.set(x * W * saw, w * len + up, (row % 3 === 0 ? -0.10 : 0.07) * (1 - ax) * (ax > 0.05 ? 1 : 0) + 0.45 * Math.sin(w * 11 + 1) * x * x - 0.9 * w * w + 0.35 * ax); });
    const lf: Ink = (c, u, w) => { const x = Math.abs(u * 2 - 1), row = Math.round(w * LR) % 3 === 0, vein = x < 0.05 ? 1 : row ? 0.62 * (1 - x * 0.55) : 0; c.copy(C('#2f8f3a')).lerp(C('#12562c'), (row ? 0 : 0.45) + x * 0.3).lerp(C('#c2ea84'), vein * 0.8).lerp(C('#86cf58'), clamp01((x - 0.86) * 5) * 0.8); };
    bag.add(put(leafG(9.6, 4.5), 0, 0, 0, -0.1, 0, 0), lf, id('leaf'), 0.55, 0, 0.1).add(put(leafG(7.4, 3.6), 2.4, 0.2, -0.7, -0.05, -0.25, -0.72), lf, id('leaf'), 0.55, 0, 0.1);
    // roe: five round heads, big to small
    const roe = [[-0.62, 0.46, 1.85], [-0.79, 0.12, 1.55], [-0.86, 0.58, 1.3], [-0.45, 0.72, 1.02], [-0.99, 0.30, 1.0]] as const, roeAt = roe.map(([a, b, r]) => slab(a, b, T0 / 2 + r * 0.86, V()));
    roe.forEach(([, , r], i) => {
      const j = id('r' + i); J['r' + i].position.copy(roeAt[i]);
      bag.add(put(ball(1, 4), 0, 0, 0, 0, 0, 0, r), (c, _u, _v, _p, n) => { const nuc = Math.exp(-((Math.hypot(n.x - 0.36, n.y - 0.62) / 0.30) ** 2)); c.copy(C('#f0350a')).lerp(C('#ff7a18'), smooth01(0.30 - n.y * 0.7) * 0.8).lerp(C('#a51400'), nuc * 0.6); }, j, 0.05, 0, 0.34);
      for (const s of [-1, 1]) { const d = V(s * 0.33, 0.12, 1).normalize(); bag.add(put(ball(1, 2), d.x * r, d.y * r, d.z * r, 0, s * 0.3, 0, [0.15 * r, 0.2 * r, 0.07 * r]), '#240804', j, 0.1).add(put(ball(0.055 * r, 1), d.x * r + 0.05 * r, d.y * r + 0.08 * r, d.z * r + 0.07 * r), '#ffffff', j, 0.1, 0, 0.8); }
      const m = (x: number, y: number) => V(x, y, 1).normalize().multiplyScalar(r * 1.01); bag.add(taperTube([m(-0.16, -0.14), m(0, -0.25), m(0.16, -0.14)], () => 0.042 * r, 8, 5), '#5a1206', j, 0.5);
    });
    // the smallest wears a bow of nori, the eldest a sesame moustache
    { const j = id('r3'), r = roe[3][2]; for (const s of [-1, 1]) bag.add(put(ball(1, 2), 0.42 + s * 0.42, r * 0.92 - s * 0.2, 0.3, 0, 0, s * 0.45 - 0.45, [0.46, 0.3, 0.18]), '#fff3df', j, 0.5); bag.add(put(ball(0.17, 1), 0.42, r * 0.93, 0.42), '#ff8d86', j, 0.5); const a = roe[0][2]; for (const s of [-1, 1]) bag.add(put(ball(1, 2), s * 0.3, -0.12 * a + 0.05, a * 1.0, 0, s * 0.3, s * -0.35, [0.34, 0.13, 0.12]), '#fff0c8', id('r0'), 0.5); }
    const bagM = bag.mesh(JN.map((n) => J[n]), { envMapIntensity: 1.2 }); hat.add(bagM);

    // --- giant chopsticks: lacquer, gold rings, thin wave of mother-of-pearl
    const sticks = new Bag(), K = [new THREE.Group(), new THREE.Group(), new THREE.Group()], rootK = new THREE.Group(); rootK.add(...K);
    const SR = 56; for (const j of [0, 1]) sticks.add(grid(10, SR, (u, w, o) => { const a = u * TAU, r = 0.44 + 0.72 * Math.pow(w, 0.9), sq = lerp(1, 0.78, smooth01((w - 0.35) * 3)), c = Math.cos(a), s = Math.sin(a), e = Math.pow(Math.abs(c) ** (2 / sq) + Math.abs(s) ** (2 / sq), -sq / 2), cap = w < 0.02 ? 0.5 : 1; o.set(c * r * e * cap, w * 40, s * r * e * cap); }, true),
      (c, u, w) => { const i = Math.round(w * SR); c.copy(w < 0.13 ? C('#1b0f12') : C('#d0141c')); if (i === 9 || i === 10 || i === 13) c.copy(C('#ffb93a')); if (i > 15 && Math.round(u * 10) % 10 === (i >> 1) % 10) c.copy(C('#ffc75a')); }, j, 0.14);
    // the fish-shaped bottle: soft clear plastic, soy inside, a red cap
    const prof = (k: number) => 2.05 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.12 + 0.80 * k)), 0.85);
    for (const part of [0, 1]) sticks.add(grid(20, 18, (u, w, o) => { const a = u * TAU, r = prof(w) * (w > 0.93 ? 0.8 : 1), y = Math.cos(a) * r * 1.12; o.set(-3.2 + w * 7.0, part ? Math.max(0.42, y) : Math.min(0.42, y), Math.sin(a) * r * 0.72); }, true), (c, _u, w, p) => { if (part) c.copy(C('#eef3ea')).lerp(C('#bfcfc4'), 0.5 * (0.5 + 0.5 * Math.sin(w * 40))); else c.copy(C('#2c0d04')).lerp(C('#9a4218'), clamp01((p.y + 0.5) * 0.8) * 0.7 + 0.35 * clamp01(-p.y / 2 - 0.4)); }, 2, 0.08);
    for (const s of [-1, 1]) sticks.add(put(plate((h) => { h.moveTo(0, 0); h.quadraticCurveTo(1.6, 0.4, 2.7, 1.9); h.quadraticCurveTo(2.2, 0.5, 2.0, -0.2); h.quadraticCurveTo(1, -0.7, 0, -0.5); }, 0.25, 0.1, 6, 1), 3.4, s * 0.2, 0, s < 0 ? Math.PI : 0, 0, 0), '#dfe9dc', 2, 0.15);
    sticks.add(put(plate((h) => { h.moveTo(-1.2, 0); h.quadraticCurveTo(0.2, 1.7, 1.9, 1.5); h.quadraticCurveTo(1.3, 0.8, 1.4, 0); }, 0.2, 0.1, 6, 1), 0, 1.95, 0), '#dfe9dc', 2, 0.15);
    for (const s of [-1, 1]) sticks.add(put(ball(0.42, 2), -1.9, 0.55, s * 1.13, 0, 0, 0, [1, 1, 0.5]), '#ffffff', 2, 0.2, 0, 0.2).add(put(ball(0.22, 2), -1.98, 0.5, s * 1.33, 0, 0, 0, [1, 1, 0.5]), '#1b0f12', 2, 0.1);
    sticks.add(put(new THREE.CylinderGeometry(0.72, 0.82, 1.3, 14), -3.55, 0, 0, 0, 0, Math.PI / 2), (c, u) => { c.copy(C('#e2222a')).multiplyScalar(0.82 + 0.25 * Math.abs(Math.sin(u * TAU * 7))); }, 2, 0.3).add(put(new THREE.CylinderGeometry(0.2, 0.34, 0.7, 10), -4.45, 0, 0, 0, 0, Math.PI / 2), '#e2222a', 2, 0.3);
    const sticksM = sticks.mesh(K, { envMapIntensity: 1.3 }); air.add(sticksM);

    // --- the arc of soy: a thin tube bent by the shader, shown between its tail and its tip
    const uA = { value: V() }, uB = { value: V() }, uH = { value: V(0, 0, 0) };
    const arc = new THREE.Mesh(grid(7, 56, (u, w, o) => o.set(Math.sin(u * TAU), Math.cos(u * TAU), w), true), patch(mat.std({ color: '#4a1a08', roughness: 0.16, envMapIntensity: 0.8 }), 'soyarc', (s) => {
      Object.assign(s.uniforms, { uA, uB, uH, uTm }); const at = `vec3 at(float k){ vec3 p=mix(uA,uB,vec3(pow(k,1.12),k,k)); p.y=mix(uA.y,uB.y,k)+uH.z*4.0*k*(1.0-k); p.x+=0.12*sin(k*26.0-uTm*30.0); return p; }`;
      s.vertexShader = `uniform vec3 uA,uB,uH; uniform float uTm;\n${at}\n` + s.vertexShader.replace('#include <beginnormal_vertex>', `float k=mix(uH.x,uH.y,position.z); vec3 ap=at(k),ad=normalize(at(k+0.01)-ap); vec3 as=normalize(cross(ad,vec3(0.0,0.0,1.0))),au=cross(as,ad); vec3 objectNormal=as*position.x+au*position.y;`)
        .replace('#include <begin_vertex>', `float ends=pow(max(0.0,sin(3.14159*clamp(position.z,0.0,1.0))),0.35); float ar=(0.36+0.10*sin(k*34.0-uTm*36.0)+0.16*k)*ends*step(0.02,uH.y-uH.x); vec3 transformed=ap+objectNormal*ar;`);
    })); arc.frustumCulled = false; air.add(arc);

    // --- lanterns far behind, with their light
    const lampM = new THREE.MeshBasicMaterial({ map: pic('lantern', lanternPic), toneMapped: false }), lampG = grid(18, 9, (u, w, o) => { const a = u * TAU, r = 3.9 * Math.pow(Math.sin(Math.PI * lerp(0.16, 0.84, w)), 0.6) * (1 + 0.018 * Math.cos(w * TAU * 12)); o.set(Math.sin(a) * r, (w - 0.5) * 8.6, Math.cos(a) * r); }, true);
    const lampN = 4, lamps = new THREE.InstancedMesh(lampG, lampM, lampN), capB = new Bag().add(put(new THREE.CylinderGeometry(1.9, 1.9, 0.7, 18), 0, 4.45, 0), '#1a0d0c', 0, 0.4).add(put(new THREE.CylinderGeometry(1.9, 1.9, 0.7, 18), 0, -4.45, 0), '#1a0d0c', 0, 0.4).add(put(new THREE.CylinderGeometry(0.07, 0.07, 26, 4), 0, 17.6, 0), '#2a1614', 0, 0.8).add(taperTube([V(0, -4.8, 0), V(0, -7.2, 0)], (k) => 0.12 + 0.34 * k, 6, 8), '#e2b04a', 0, 0.7);
    const capG = capB.mesh([new THREE.Group()]).geometry, caps = new THREE.InstancedMesh(capG, mat.std({ vertexColors: true, roughness: 0.6 }), lampN); lamps.frustumCulled = caps.frustumCulled = false;
    const halo = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: softDot(), color: '#ff8a3a', transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), lampN); halo.frustumCulled = false; halo.renderOrder = -5; air.add(lamps, caps, halo);

    const steam = new Particles({ max: 110, map: pic('air', airPic), cols: 2, rows: 2, fadeIn: 0.12, fadeOut: 0.55, renderOrder: 55 }); air.add(steam.mesh);

    // --- skin: shadow of the hat, lantern light on one cheek, heat when the wasabi hits
    const uHot = { value: 0 };
    const paint = new FacePaint(`uniform float uHot; uniform vec2 uCk[2]; vec3 extra(vec3 col, vec3 skin, vec2 uv, vec4 make, vec3 n, float amount){ float r=smoothstep(0.25,0.95,n.x)*0.8+smoothstep(0.35,1.0,-n.x)*0.55; col+=vec3(0.20,0.075,0.02)*r*amount*(0.25+luma(skin)); float b=0.0; for(int i=0;i<2;i++){ vec2 q=(uv-uCk[i])/vec2(0.125,0.080); b+=exp(-dot(q,q)*1.3); } col=mix(col,col*vec3(1.08,0.66,0.60)+vec3(0.04,0.0,0.0),b*uHot*amount*0.55); return col; }`, { uHot, uCk: { value: [new THREE.Vector2(), new THREE.Vector2()] } });
    [425, 205].forEach((i, k) => { const [px, py] = paint.at(i); (paint.material.uniforms.uCk.value as THREE.Vector2[])[k].set((px + (k ? -22 : 22)) / 1024, 1 - (py - 36) / 1024); });
    paint.shadeTop(0.12, 0.62); for (const [i, s] of [[425, 1], [205, -1]] as const) { const [x, y] = paint.at(i), p = new Path2D(); p.ellipse(x + s * 24, y - 34, 62, 44, s * -0.3, 0, TAU); paint.soft(paint.make, p, 'rgba(240,96,70,0.24)', 34); }

    // --- the street at night: soft lights, a warm haze from below
    const night = new Overlay(`vec2 q=vec2(uv.x*uAspect,uv.y); float far=smoothstep(uFaceR*0.95,uFaceR*3.1,length(p*vec2(1.1,0.82))); vec3 L=vec3(0.0);
      for(int i=0;i<2;i++){ float k=float(i); vec2 g=q*(4.2+k*3.4)+vec2(k*3.7,-uTime*0.035*(k+1.0)); vec2 c=floor(g),r=fract(g)-0.5; float h=hash21(c+k*9.0),h2=fract(h*41.7); vec2 o=(vec2(h2,fract(h*17.3))-0.5)*0.45; float R=0.16+0.20*fract(h*7.7); float d=length(r-o); float disc=smoothstep(R,R-0.05,d)*(0.55+0.45*smoothstep(R-0.12,R,d)); vec3 cc=mix(vec3(1.0,0.42,0.14),h2>0.62?vec3(0.25,0.72,0.78):vec3(1.0,0.74,0.36),step(0.4,h2)); L+=cc*disc*step(0.52,h)*(0.30+0.18*sin(uTime*(0.6+h)+h*40.0)+0.18*uBeat*step(0.8,h)); }
      float haze=fbm(vec2(q.x*2.6+uTime*0.05,q.y*2.4-uTime*0.16))*smoothstep(0.42,-0.05,uv.y); float near=0.25+0.75*smoothstep(0.075,0.125,uFaceR); L=L*far*mix(smoothstep(uFaceR*1.5,uFaceR*2.4,p.y),smoothstep(-uFaceR*1.1,uFaceR*0.4,p.y),near)*1.05+vec3(1.0,0.46,0.20)*(haze*0.34+0.07*smoothstep(0.7,0.0,uv.y));
      float dk=0.66*near*far*mix(0.52,1.0,smoothstep(-uFaceR*2.4,uFaceR*0.6,p.y))+0.06*smoothstep(0.5,0.0,uv.y); float glow=smoothstep(0.55,0.0,length(vec2(min(uv.x,1.0-uv.x)*uAspect*1.3,uv.y-0.80)))*far; L+=vec3(1.0,0.50,0.18)*glow*(0.24+0.06*uBeat);
      a=clamp(dk,0.0,1.0)*uAmount; col=(vec3(0.075,0.045,0.13)*dk+L)*uAmount/max(a,0.02); a=max(a,0.02*uAmount);`);
    night.material.transparent = false; night.mesh.renderOrder = -70;
    const aspect = night.material.uniforms.uAspect as THREE.IUniform<number>;

    const sway = new Wobble(1.9, 0.3, 0.7), pinch = new Spring(0, 5, 0.3), jig = new Spring(0, 4.2, 0.14), gap = new Spring(1, 6, 0.55), rise = new Spring(1, 2.6, 0.6), squash = new Spring(0, 3.6, 0.25), hops = roe.map((_, i) => new Spring(0, 3 + i * 0.25, 0.3)), squeeze = new Spring(0, 5, 0.4);
    let cyc = -1, squirt = 9, soy = 0, hot = 0, heartAt = 0, blinkAt = 2, lastBeat = -1, slipped = false, ears = 0, wideE = 0;
    return {
      head, air, paint, overlays: [night],
      grade: { exposure: 0.88, contrast: 1.08, saturation: 1.05, shadows: '#1d1238', highlights: '#ffdcae', toning: 0.36, vignette: 0.72, vignetteColor: '#0d0618' },
      update(f, dt, t, reveal, beat) {
        const x = f.expr; uTm.value = t % 100; paint.amount = smooth01((reveal - 0.2) / 0.35);
        if (t <= dt * 1.5) { cyc = -1; squirt = 9; soy = hot = heartAt = 0; lastBeat = -1; slipped = false; steam.list.length = 0; }
        const d = Math.max(20, -f.pos.z), edgeX = (z: number) => (0.6128 * (d - z)) / Math.max(1, aspect.value) * aspect.value, topY = (0.6128 * d) / Math.max(1, aspect.value) - f.pos.y, right = edgeX(3) - f.pos.x, left = -edgeX(3) - f.pos.x;
        sway.step(f, dt); const nb = Math.floor(beat.pos), hit = nb !== lastBeat; lastBeat = nb;

        // --- chopsticks: eight beats of trying. 0-4 click, 4-5 come down, 5-7 lift, 7-8 slip
        const p = ((beat.pos % 8) + 8) % 8, c8 = Math.floor(beat.pos / 8); if (c8 !== cyc) { cyc = c8; slipped = false; }
        const flee = clamp01(x.browUp * 1.4 - 0.4), grab = p > 4.55 && p < 6.95 && flee < 0.5 && reveal > 0.95 ? smooth01((p - 4.8) / 0.35) : 0, pull = grab * smooth01((p - 5.3) / 1.5);
        if (p >= 6.95 && !slipped && reveal > 0.95) { slipped = true; if (flee < 0.5) { jig.kick(-26); squash.kick(-9); hops.forEach((h, i) => h.kick(17 + i * 3)); rise.kick(16); gap.kick(-16);
          for (let i = 0; i < 6; i++) { const s = i % 2 ? 1 : -1; q.set(s * (4 + i * 0.4), 17.5, 2).applyQuaternion(f.quat); steam.emit({ x: q.x, y: q.y, z: q.z, vx: s * (8 + i * 3), vy: 10 + i * 2, life: 0.5, s0: 1.9, s1: 0.3, frame: 3, r: 1, g: 0.86, b: 0.6, drag: 3, rot: i }); } } }
        const lift = pinch.step(pull * (1 + 0.10 * Math.sin(t * 46) * grab), dt); uPinch.value = Math.max(-0.4, lift);
        const click = p < 4.2 || p > 7.4 ? Math.exp(-beat.phase * 7) : 0, open = gap.step(grab ? 0.42 : p > 4 && p < 4.9 ? 1.05 : 0.75 - 0.95 * click + 0.7 * flee, dt), up = rise.step(clamp01((grab ? 0 : p > 4 && p < 5 ? 0.35 : 1) + flee * 0.8), dt);
        const in0 = pop(reveal, 0.45, 0.5, 0.8), lean = Math.sin(t * 0.9) * 0.6;
        for (const [i, s] of [[0, -1], [1, 1]] as const) {
          q.set(s * (3.1 + open * 3.0) + (1 - grab) * lean, 15.4 + lift * 2.4 + up * 5.2 + click * -0.8 + (s < 0 ? 0 : 0.3), 2.2).applyQuaternion(f.quat); q.y += 26 * (1 - Math.min(1, in0)) + Math.max(0, in0 - 1) * -4;
          P.set(q.x * 0.35 + 4.4 + s * (1.4 + 0.25 * open), Math.max(44, q.y + 24), q.z - 1); K[i].position.copy(q); K[i].quaternion.setFromUnitVectors(v.set(0, 1, 0), P.sub(q).normalize()); K[i].scale.setScalar(reveal > 0.42 ? 1 : 0.0001); if (reveal > 0.42) K[i].scale.y = Math.max(1, (topY + 14 - q.y) / 40);
        }

        // --- the hat arrives in layers: band, rice grain by grain, fish with a slap, then the guests
        const pb = pop(reveal, 0, 0.3, 0.7), pf = clamp01((reveal - 0.26) / 0.24), land = pop(reveal, 0.26, 0.42, 1.5); hat.visible = reveal > 0.004;
        hat.position.y = 0.35 * lift; hat.rotation.set(sway.rx * 0.05, 0, sway.rz * 0.05);
        const [bandO, beltO] = [hat.children[1], hat.children[2]]; bandO.scale.set(lerp(0.9, 1, pb), clamp01(pb), lerp(0.9, 1, pb)); beltO.visible = reveal > 0.55; beltO.scale.y = clamp01(pop(reveal, 0.55, 0.22, 0.2)); beltO.position.y = 6.9 * (1 - beltO.scale.y);
        const slabO = hat.children[0]; slabO.visible = reveal > 0.26; slabO.position.y = 16 * (1 - pf) * (1 - pf) + (land - 1) * -2.2 * (pf >= 1 ? 1 : 0); slabO.scale.set(1, Math.max(0.05, pf >= 1 ? 1 - (land - 1) * 0.5 : 1), 1).multiplyScalar(clamp01(pf * 3 + 0.2));
        uJig.value = jig.step((1 - pf) * 0.8 + beat.pulse * 0.12 - sway.rx * 1.2, dt);
        for (let i = 0; i < N; i++) { const g = spots[i], k = pop(reveal, g.k, 0.22, 1.8); M.compose(P.copy(g.p), g.q, S.setScalar(g.s * Math.min(1.25, k))); rice.setMatrixAt(i, M); if (reveal >= 1 && i === 0 && rice.userData.done) break; }
        if (!(reveal >= 1 && rice.userData.done)) rice.instanceMatrix.needsUpdate = true; rice.userData.done = reveal >= 1; hat.children[3].visible = reveal > 0.14; hat.children[3].scale.setScalar(lerp(0.9, 1, clamp01((reveal - 0.14) * 4)));

        // --- the mouth: soy in a neat arc, wasabi steam out of the ears
        if (f.on.mouthOpen && reveal > 0.8) { squirt = 0; squeeze.kick(20); ears = 1; squash.kick(8); }
        squirt += dt; const sq = Math.max(10.2, Math.min(right - 4.5, 13.2)), fishY = -8.6 + Math.sin(t * 1.4) * 0.5, on = clamp01(1 - squirt / 1.1), pk = pop(reveal, 0.6, 0.4), body = squeeze.step(on * 0.8, dt);
        K[2].position.set(sq + 14 * (1 - clamp01(pk)), fishY + body * 0.7, 3.5); K[2].rotation.set(0.12, -0.25, -0.62 - 0.5 * Math.max(on, clamp01(body)) + Math.sin(t * 1.1) * 0.06); K[2].scale.set(0.92, 0.92 * (1 - 0.22 * clamp01(body)), 0.92).multiplyScalar(Math.max(0.0001, Math.min(1.1, pk)));
        rootK.updateMatrixWorld(true);
        uA.value.set(-4.8, 0, 0).applyMatrix4(K[2].matrix); uB.value.set(-5.4, 16.4, 2.4).applyQuaternion(f.quat); uH.value.set(clamp01((squirt - 0.95) / 0.45), clamp01(squirt / 0.42), Math.max(6, Math.min(topY - 4, 27) - (uA.value.y + uB.value.y) / 2)); arc.visible = squirt < 1.45 && reveal > 0.5;
        if (squirt > 0.4 && squirt < 1.35) { soy = Math.min(1, soy + dt * 1.1); steam.stream(26 * detail, dt, () => ({ x: uB.value.x + Math.random() * 2 - 1, y: uB.value.y + 0.6, z: uB.value.z + 1, vx: (Math.random() - 0.5) * 22, vy: 8 + Math.random() * 12, gravity: 70, life: 0.45 + Math.random() * 0.3, s0: 0.9 + Math.random() * 0.5, s1: 0.5, frame: 2 })); } else soy = damp(soy, 0, 0.28, dt);
        uSoy.value = soy * reveal;
        hot = damp(hot, ears > 0.02 || x.mouthOpen > 0.5 ? 1 : 0, ears > 0.02 ? 6 : 2, dt); uHot.value = hot; ears = damp(ears, x.mouthOpen > 0.45 ? 0.55 : 0, 1.7, dt);
        if (ears > 0.1 && reveal > 0.5) steam.stream(58 * detail * ears, dt, () => { const s = Math.random() < 0.5 ? -1 : 1; q.set(s * 9.4, 1.2, -2.6).applyQuaternion(f.quat); v.set(s, 0.16 + Math.random() * 0.12, 0.1).applyQuaternion(f.quat); const sp = 30 + Math.random() * 16; return { x: q.x, y: q.y, z: q.z, vx: v.x * sp, vy: v.y * sp, vz: 3, drag: 3.4, gravity: -9, life: 0.7 + Math.random() * 0.5, s0: 2.2, s1: 8.5, rot: Math.random() * 6, vr: Math.random() * 2 - 1, frame: 0, r: 0.90, g: 1, b: 0.80, a: 0.62 }; });

        // --- wasabi and family
        const wo = damp(J.oh.scale.x, x.mouthOpen, 18, dt), kiss = clamp01(x.kiss * 1.5 - 0.35) * (1 - x.mouthOpen); wideE = damp(wideE, Math.max(x.browUp, x.mouthOpen, grab), 14, dt); blinkAt -= dt; if (blinkAt < -0.15) blinkAt = 1.4 + Math.random() * 2.6; const bl = Math.max(blinkAt < 0 ? Math.sin((-blinkAt / 0.15) * Math.PI) : 0, clamp01(x.smile * 1.3 - 0.5) * 0.0, kiss * 0.75, Math.min(x.blinkL, x.blinkR));
        const sqh = squash.step(0, dt), pw = pop(reveal, 0.55, 0.4, 2), bob = beat.pulse * 0.07; J.wasabi.position.copy(top).add(P.set(0, lift * 2.6 + Math.max(0, sqh) * 0.35, 0.4)); J.wasabi.scale.set((1 + bob * 0.7 - sqh * 0.02) * pw, (1 - bob + sqh * 0.035) * pw, (1 + bob * 0.7 - sqh * 0.02) * pw); J.wasabi.rotation.set(sway.rx * 0.35, Math.sin(t * 0.6) * 0.12 - f.yaw * 0.25, sway.rz * 0.4 + 0.05 * Math.sin(beat.pos * Math.PI));
        for (const [n, s] of [['L', 1], ['R', -1]] as const) { J['eye' + n].scale.set(1 + 0.18 * wideE, Math.max(0.1, (1 - bl) * (1 + 0.22 * wideE) * (1 - 0.25 * x.browDown)), 1); J['brow' + n].position.y = 2.95 + 0.42 * wideE - 0.38 * x.browDown; J['brow' + n].rotation.z = s * (0.18 + 0.5 * x.browDown - 0.35 * wideE - 0.35 * x.frown); }
        J.oh.scale.set(Math.max(0.001, wo), Math.max(0.001, Math.max(wo, 0)), wo > 0.05 ? 1 : 0.001); J.smile.scale.set(1 + 0.6 * x.smile - 0.55 * kiss, (1 + 0.8 * x.smile - 0.5 * kiss) * (x.frown > 0.4 ? -1 : 1), wo > 0.25 ? 0.001 : 1).multiplyScalar(wo > 0.25 ? 0.001 : 1);
        J.blush.scale.setScalar(1); J.blush.position.set(0, 0, 0); const bs = 0.62 + 0.55 * kiss + 0.25 * x.smile; J.blush.scale.set(lerp(0.92, 1, bs), 1, lerp(0.9, 1.06, bs));
        heartAt -= dt; if (kiss > 0.4 && heartAt < 0 && reveal > 0.9) { heartAt = 0.75; q.copy(J.wasabi.position).add(P.set(1.2, 2.2, 4)).applyQuaternion(f.quat); steam.emit({ x: q.x, y: q.y, z: q.z, vx: 5, vy: 5.5, vz: 1, life: 2.1, s0: 2.2, s1: 7.6, frame: 1, r: 1, g: 0.62, b: 0.66, a: 0.95, sway: 3, rot: -0.15, vr: 0.15 }); }
        const pl = pop(reveal, 0.62, 0.38, 1.6); slab(0.02, -0.12, T0 / 2 - 0.3, J.leaf.position); J.leaf.position.y += lift * 2.6; J.leaf.scale.set(pl, pl, pl); J.leaf.rotation.set(-0.12 + sway.rx * 0.5, 0.1, -0.16 + sway.rz * 0.7 + 0.05 * Math.sin(t * 1.3) + beat.pulse * 0.03);
        roe.forEach((_, i) => { if (hit && (nb + i) % 2 === 0 && reveal > 0.95) hops[i].kick(i === 0 ? 4 : 8 + 14 * x.smile); const h = hops[i].step(0, dt), k = pop(reveal, 0.58 + i * 0.06, 0.3, 2.2), g = J['r' + i], up2 = Math.max(0, h); g.position.copy(roeAt[i]).add(P.set(0, up2 * 0.75 + lift * 0.35, 0)); const sy = 1 + Math.max(-0.22, Math.min(0.2, h * 0.09)); g.scale.set(k / Math.sqrt(sy), k * sy, k / Math.sqrt(sy)); g.rotation.set(-0.12 - 0.1 * up2, 0.18 + 0.35 * Math.sin(t * 0.8 + i * 2) - f.yaw * 0.4, 0.14 * Math.sin(beat.pos * Math.PI + i)); });
        J.belt.scale.setScalar(1); rootJ.updateMatrixWorld(true);

        mark(f, v, 425); cheek.position.set(v.x + 1.4, v.y + 0.5, v.z + 0.12); cheek.rotation.set(0.2, 0.7, 0.9); cheek.scale.setScalar(0.82 * pop(reveal, 0.8, 0.2, 2));

        // --- lanterns
        for (let i = 0; i < lampN; i++) { const s = i % 2 ? 1 : -1, z = -15 - (i >> 1) * 13, k = pop(reveal, 0.3 + i * 0.1, 0.45, 0.9), ex = edgeX(z), big = i < 2 ? 1 : 0.85; P.set(s > 0 ? ex - f.pos.x - 5 - (i >> 1) * 5 : -ex - f.pos.x + 4.8 + (i >> 1) * 6, Math.min(topY + (z * -0.6), i < 2 ? 24 : 34) - 5.5 - i * 1.7 + (s < 0 ? 3.6 : 0) + 26 * (1 - Math.min(1, k)), z); E.set(0, t * 0.12 * s + i * 1.3, 0.07 * Math.sin(t * 1.1 + i * 1.8)); M.compose(P, Q.setFromEuler(E), S.setScalar(big * (k > 0.01 ? 1 : 0.0001))); lamps.setMatrixAt(i, M); caps.setMatrixAt(i, M); P.z -= 3; M.compose(P, Q.identity(), S.setScalar((24 + beat.pulse * 3 + 1.5 * Math.sin(t * 2.1 + i)) * clamp01(k))); halo.setMatrixAt(i, M); }
        lamps.instanceMatrix.needsUpdate = caps.instanceMatrix.needsUpdate = halo.instanceMatrix.needsUpdate = true; lamps.visible = caps.visible = halo.visible = reveal > 0.25; lampM.color.setScalar(1.02 + 0.14 * beat.pulse);
        // a little warm steam rises from the rice
        if (reveal > 0.9) steam.stream(3.2 * detail, dt, () => { const s = Math.random() < 0.5 ? -1 : 1; q.set(s * (8 + Math.random() * 4), 10 + Math.random() * 4, 3).applyQuaternion(f.quat); return { x: q.x, y: q.y, z: q.z, vy: 4 + Math.random() * 3, life: 1.8 + Math.random(), s0: 2, s1: 6.5, frame: 0, a: 0.22, r: 1, g: 0.95, b: 0.88, sway: 3, rot: Math.random() * 6, vr: 0.4 }; });
        steam.opacity = clamp01(reveal * 1.5 - 0.2); steam.update(dt); sticksM.visible = reveal > 0.4;
      },
      dispose() { for (const g of [head, air]) g.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); (m.material as THREE.Material | undefined)?.dispose(); }); capG.dispose(); steam.dispose(); paint.dispose(); night.dispose(); },
    };
  },
};
export default def;
