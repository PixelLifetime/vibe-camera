import { THREE, V, mat, ball, put, taperTube, lathe, onHead, canvasTexture, softDot, patch, fuzz, noise3, Particles, FacePaint, Overlay, Spring, Wobble, pop, clamp01, damp, lerp, smooth01, TAU, type VibeDef } from '../kit/index.ts';

/** Tree Topper: a fir hat in three layers, lights that chase the beat, a comet that won't stand straight, and a squirrel who thinks it is all his. */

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
/** Fir twigs, twice: green, and with snow on the tips. Base at the bottom. */
function twigSheet(rnd: () => number) {
  return canvasTexture(512, 512, (c) => {
    c.lineCap = 'round';
    for (let cell = 0; cell < 2; cell++) {
      const cx = cell * 256 + 128, tips: [number, number, number][] = [];
      // bold needles, few enough that the edge stays spiky from an arm's length away
      const twig = (x: number, y: number, a: number, len: number, nl: number, gap: number) => {
        const dx = Math.sin(a), dy = -Math.cos(a); c.strokeStyle = '#4a3018'; c.lineWidth = 8; c.beginPath(); c.moveTo(x, y); c.lineTo(x + dx * len, y + dy * len); c.stroke();
        for (let pass = 0; pass < 3; pass++) for (let q = pass * gap * 0.4; q <= len; q += gap) for (const s of [-1, 1]) {
          const k = q / len, b = a + s * (0.98 - 0.42 * k - pass * 0.24 + (rnd() - 0.5) * 0.22), l = nl * (1 - 0.3 * k) * (0.82 + rnd() * 0.3) * (1 - pass * 0.12), px = x + dx * q, py = y + dy * q, g = pass * 0.27 + rnd() * 0.26 + k * 0.12;
          const e: [number, number] = [px + Math.sin(b) * l, py - Math.cos(b) * l], col = (z: number) => `rgb(${Math.round(lerp(5, 104, z))},${Math.round(lerp(40, 166, z))},${Math.round(lerp(32, 84, z))})`, h = c.createLinearGradient(px, py, ...e); h.addColorStop(0, col(g * 0.6)); h.addColorStop(1, col(Math.min(1, g + 0.22)));
          c.strokeStyle = h; c.lineWidth = 7.4 - pass * 1.4; c.beginPath(); c.moveTo(px, py); c.quadraticCurveTo(px + Math.sin(b + s * 0.12) * l * 0.5, py - Math.cos(b + s * 0.12) * l * 0.5, ...e); c.stroke();
        }
        for (let i = -2; i <= 2; i++) { c.strokeStyle = '#86c46a'; c.lineWidth = 5; c.beginPath(); c.moveTo(x + dx * len, y + dy * len); c.lineTo(x + dx * len + Math.sin(a + i * 0.3) * nl * 0.7, y + dy * len - Math.cos(a + i * 0.3) * nl * 0.7); c.stroke(); }
        tips.push([x + dx * len, y + dy * len, a]);
      };
      twig(cx, 400, 0.62, 118, 52, 17); twig(cx, 430, -0.62, 118, 52, 17); twig(cx, 250, 0.5, 92, 46, 17); twig(cx, 275, -0.5, 92, 46, 17); twig(cx, 508, 0, 420, 66, 17);
      if (cell) for (const [x, y] of tips) { const n = y < 110 ? 9 : 5; for (let i = 0; i < n; i++) { const X = x + (rnd() - 0.5) * 62, Y = y + rnd() * 62 - 26, r = 9 + rnd() * 13; const g = c.createRadialGradient(X - 2, Y - r * 0.4, 1, X, Y, r); g.addColorStop(0, '#ffffff'); g.addColorStop(0.75, '#eef6ff'); g.addColorStop(1, '#bcd3ec'); c.fillStyle = g; c.beginPath(); c.arc(X, Y, r, 0, TAU); c.fill(); } }
    }
  });
}
/** A slice of candied orange. */
const sliceTexture = () => canvasTexture(256, 256, (c) => {
  const g = c.createRadialGradient(128, 128, 20, 128, 128, 128); g.addColorStop(0, '#ffe0a0'); g.addColorStop(0.84, '#ffd58a'); g.addColorStop(0.88, '#f08a1c'); g.addColorStop(1, '#c4560a'); c.fillStyle = g; c.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 10; i++) { c.save(); c.translate(128, 128); c.rotate((i / 10) * TAU); const q = c.createLinearGradient(0, -14, 0, -104); q.addColorStop(0, '#ffb23a'); q.addColorStop(0.6, '#f5780f'); q.addColorStop(1, '#dc4f06'); c.fillStyle = q; c.beginPath(); c.moveTo(0, -12); c.quadraticCurveTo(-34, -70, -26, -100); c.quadraticCurveTo(0, -112, 26, -100); c.quadraticCurveTo(34, -70, 0, -12); c.fill(); c.strokeStyle = 'rgba(255,220,140,0.5)'; c.lineWidth = 2; for (let k = -3; k <= 3; k++) { c.beginPath(); c.moveTo(k * 1.5, -30); c.lineTo(k * 6.5, -96); c.stroke(); } c.restore(); }
});
/** Red knit with a band of diamonds. */
const knitTexture = () => canvasTexture(512, 128, (c) => {
  const W = 64, H = 16, red = [176, 24, 34], cream = [250, 236, 212], green = [30, 92, 62];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const m = Math.abs(((x + 4) % 8) - 4) + Math.abs(y - 8), t = m === 4 || (m === 0) ? cream : m < 4 ? green : y < 2 || y > 14 ? cream : red, s = 0.82 + 0.18 * (((x * 7 + y * 13) % 5) / 4), X = x * 8, Y = y * 8; for (const q of [-1, 1]) { c.fillStyle = `rgb(${t.map((v) => Math.round(v * s * (q > 0 ? 1 : 0.86))).join()})`; c.save(); c.translate(X + 4 + q * 2, Y + 4); c.rotate(q * -0.5); c.beginPath(); c.ellipse(0, 0, 2.7, 5, 0, 0, TAU); c.fill(); c.restore(); } }
});

const def: VibeDef = {
  id: 'tree',
  colors: ['#1f7a4d', '#ffd98a'],
  create({ rnd, detail }) {
    const head = new THREE.Group(), torso = new THREE.Group(), air = new THREE.Group(), uT = { value: 0 }, uPos = { value: 0 }, uAll = { value: 0 }, uOn = { value: 0 }, uBob = { value: 0 }, uFire = { value: 0 };
    const mixTo = (c: THREE.Color, a: THREE.Color, b: THREE.Color, k: number) => c.copy(a).lerp(b, clamp01(k)), GOLD: Ink = (c, _u, _v, p) => { mixTo(c, C('#ffd36a'), C('#a86a14'), 0.3 + 0.5 * noise3(p.x * 1.3, p.y * 1.3, p.z * 1.3)); };
    const hat = new THREE.Group(); hat.position.set(0, 9.0, -2.6); head.add(hat); // the hat's own space starts at the hairline
    // Each layer: top and bottom of its slope, seen from the side as [radius, height].
    const TIER = [{ r0: 0.6, y0: 14.0, r1: 6.9, y1: 8.4 }, { r0: 2.4, y0: 9.8, r1: 10.4, y1: 3.3 }, { r0: 5.4, y0: 5.0, r1: 13.6, y1: -2.0 }], M4 = new THREE.Matrix4();
    const tierAt = (t: number, a: number, k: number, up: number, o: THREE.Vector3) => { const q = TIER[t], dy = q.y1 - q.y0, dr = q.r1 - q.r0, l = Math.hypot(dy, dr), r = lerp(q.r0, q.r1, k) + (-dy / l) * up; return o.set(Math.sin(a) * r, lerp(q.y0, q.y1, k) + (dr / l) * up - 0.5 * Math.max(0, k - 0.75), Math.cos(a) * r * (Math.cos(a) > 0 ? 0.93 : 1)); };

    // --- twigs
    const sheet = twigSheet(rnd), twigG = grid(2, 3, (u, v, o) => { const x = u * 2 - 1; o.set(x * 0.5, v, 0.10 * Math.sin(v * 3) - 0.16 * v * v + 0.10 * Math.pow(v, 6) - Math.abs(x) * 0.10); });
    const twigM = patch(new THREE.MeshStandardMaterial({ map: sheet, alphaTest: 0.4, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.75, envMapIntensity: 0.5 }), 'twig', (s) => {
      s.uniforms.uBob = uBob; s.uniforms.uT = uT; s.uniforms.uAll = uAll; s.vertexShader = 'uniform float uBob,uT; varying float vK;\n' + s.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n vMapUv.x=(vMapUv.x+(mod(float(gl_InstanceID),5.0)<1.0?1.0:0.0))*0.5; vK=uv.y;')
        .replace('#include <begin_vertex>', 'vec3 transformed=position; float id=float(gl_InstanceID); transformed.z+=position.y*position.y*(uBob*(0.07+0.03*sin(id*2.1))+0.012*sin(uT*1.4+id));');
      s.fragmentShader = 'varying float vK; uniform float uAll;\n' + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb*=mix(0.16,1.12,smoothstep(0.0,0.85,vK));').replace('#include <opaque_fragment>', 'outgoingLight+=diffuseColor.rgb*vec3(1.0,0.75,0.4)*uAll*0.18;\n#include <opaque_fragment>');
    });
    const twigs: THREE.Matrix4[] = [], shade: THREE.Color[] = [], p = V(), q = V(), up = V();
    const along = (t: number, a: number, k0: number, len: number, wid: number, lift: number) => { tierAt(t, a, k0, 0.1, p); tierAt(t, a, k0 + 0.1, 0.1, q).sub(p).normalize(); up.set(Math.sin(a) * 0.8, 1, Math.cos(a) * 0.8).normalize(); q.addScaledVector(up, lift + (rnd() - 0.5) * 0.16).normalize(); up.x += (rnd() - 0.5) * 0.7; up.z += (rnd() - 0.5) * 0.7; twigs.push(frame(p, q, up).scale(V(wid, len, len))); const g = lerp(0.34, 1.0, smooth01((k0 + 0.02) / 0.42)) * (0.85 + rnd() * 0.3); shade.push(new THREE.Color(g * 0.9, g, g * (0.86 + rnd() * 0.25))); };
    for (const [t, k0, n, len, wid, lift] of [[2, 0.52, 34, 6.2, 4.4, 0.0], [2, 0.36, 31, 6.0, 4.4, 0.14], [2, 0.18, 27, 5.8, 4.2, 0.24], [2, 0.0, 22, 5.2, 4.0, 0.3], [1, 0.5, 27, 5.8, 4.2, 0.0], [1, 0.32, 24, 5.6, 4.2, 0.14], [1, 0.12, 19, 5.4, 4.0, 0.24], [1, -0.06, 14, 5.0, 3.8, 0.3], [0, 0.48, 20, 5.0, 3.8, 0.0], [0, 0.26, 16, 5.0, 3.7, 0.12], [0, 0.04, 11, 5.0, 3.5, 0.2], [0, -0.1, 6, 4.8, 3.2, 0.12]] as const) for (let i = 0; i < n; i++) along(t, ((i + rnd() * 0.5) / n) * TAU + k0 * 7, k0, len * (0.88 + rnd() * 0.3), wid * (0.9 + rnd() * 0.2), lift);
    // from below: a second ring of twigs closes the lowest layer
    for (let i = 0; i < 20; i++) { const a = (i / 20) * TAU; tierAt(2, a, 0.42, -1.1, p); q.set(Math.sin(a), -0.62, Math.cos(a)); twigs.push(frame(p, q, up.set(Math.sin(a), 1.2, Math.cos(a))).scale(V(5, 5.4, 5.4))); shade.push(new THREE.Color(0.4, 0.45, 0.45)); }
    const fir = new THREE.InstancedMesh(twigG, twigM, twigs.length); twigs.forEach((m, i) => { fir.setMatrixAt(i, m); fir.setColorAt(i, shade[i]); }); fir.frustumCulled = false; hat.add(fir);
    const SH: THREE.Matrix4[] = []; for (const s of [-1, 1]) for (let i = 0; i < 27; i++) { const row = i % 3, k = Math.floor(i / 3) / 8, a = s * lerp(0.62, 2.5, k); p.set(Math.sin(a) * (7.2 + row * 1.9), -12.6 - row * 0.5 - 2.6 * Math.max(0, Math.cos(a)), -4.4 + Math.cos(a) * (7.2 + row * 0.8)); q.set(Math.sin(a), -0.42 + row * 0.22 + rnd() * 0.12, Math.cos(a) * 0.75).normalize(); SH.push(frame(p, q, V(0.1 * s + (rnd() - 0.5) * 0.5, 1, 0.75)).scale(V(5.0, (8.6 - row * 0.4) * (0.75 + 0.3 * Math.sin(k * 3)), 7))); }
    const boughs = new THREE.InstancedMesh(twigG, twigM, SH.length); boughs.frustumCulled = false; torso.add(boughs);
    // the dark inside
    const core = new THREE.Mesh(merge3(TIER.map((_, t) => grid(28, 2, (u, k, o) => { tierAt(t, u * TAU, 0.06 + k * 0.68, -1.0, o); }, true))), new THREE.MeshStandardMaterial({ color: '#06170f', roughness: 1, side: THREE.DoubleSide, envMapIntensity: 0.1 })); hat.add(core);

    // --- the knitted band that holds it on
    const knit = knitTexture(); knit.wrapS = THREE.RepeatWrapping; knit.repeat.set(3, 1);
    const bandLow = (a: number) => { const s = Math.abs(a); return s < 0.6 ? 0.45 : lerp(0.45, 0.02, smooth01((s - 0.6) / 1.1)); };
    const band = new THREE.Mesh(grid(84, 9, (u, v, o) => { const a = (u * 2 - 1) * Math.PI, w = Math.sin(v * Math.PI), e = bandLow(a) + v * 0.27; onHead(a, e, 0.35 + 1.05 * Math.pow(w, 0.5), o); }, true), fuzz(mat.std({ map: knit, bumpMap: knit, bumpScale: 2.5, roughness: 1, side: THREE.DoubleSide, envMapIntensity: 0.4 }), 0.5)); head.add(band);

    // --- fairy lights: a wire and little bulbs, lit in turn
    const wire: THREE.Vector3[] = [], bulbs: THREE.Vector3[] = [], LN = 46; const LOOP: [number, number, number, number][] = [[2, 0.86, 21, 0.5], [1, 0.84, 15, 0.45], [0, 0.8, 10, 0.4]];
    const lightC = ['#ffb347', '#ff4d5e', '#4fd0ff', '#7dff8a', '#ff7ad1'].map(C), bag = new Bag(), still = new THREE.Group();
    for (const [t, k, n, sag] of LOOP) { wire.length = 0; for (let i = 0; i <= n * 4; i++) { const a = (i / (n * 4)) * TAU + t; tierAt(t, a, k + 0.05 * Math.sin(a * 5), 0.95 - sag * Math.abs(Math.sin((i / 4) * Math.PI)), p); wire.push(p.clone()); if (i % 4 === 0 && i < n * 4) bulbs.push(p.clone()); } bag.add(taperTube(wire, () => 0.06, n * 5, 4), '#0c2417', 0, 0.6); }
    const bulbG = lathe([[0.001, 0.75], [0.2, 0.55], [0.3, 0.2], [0.25, -0.05], [0.16, -0.2]], 7, 2), glowC = `uniform float uPos,uAll,uOn; float lamp(float id){ float g=mod(id,4.0); float s=mod(uPos*2.0-g,4.0); float c=exp(-s*1.15); float all=0.75+0.25*cos(uPos*6.2832); return uOn*mix(0.24+1.0*c,0.95*all,uAll); }\n`;
    const bulbM = patch(new THREE.MeshStandardMaterial({ roughness: 0.15, envMapIntensity: 0.8 }), 'bulb', (s) => { Object.assign(s.uniforms, { uPos, uAll, uOn }); s.vertexShader = glowC + 'varying float vL;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vL=lamp(float(gl_InstanceID));'); s.fragmentShader = 'varying float vL;\n' + s.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight=outgoingLight*0.5+diffuseColor.rgb*(0.1+2.0*vL)+vec3(1.0,0.9,0.75)*pow(max(0.0,dot(normalize(vViewPosition),normal)),3.0)*vL*0.9;\n#include <opaque_fragment>'); });
    const lamps = new THREE.InstancedMesh(bulbG, bulbM, LN); lamps.frustumCulled = false; hat.add(lamps);
    const haloG = new THREE.InstancedBufferGeometry(), hq = new THREE.PlaneGeometry(1, 1); haloG.index = hq.index; haloG.setAttribute('position', hq.attributes.position); haloG.setAttribute('uv', hq.attributes.uv);
    const hp: number[] = [], hc: number[] = []; for (let i = 0; i < LN; i++) { const b = bulbs[i], a = Math.atan2(b.x, b.z), tilt = (rnd() - 0.5) * 0.9; q.set(Math.sin(a) * 0.6, 1, Math.cos(a) * 0.6); lamps.setMatrixAt(i, frame(b, q.applyAxisAngle(V(Math.cos(a), 0, -Math.sin(a)), tilt), V(Math.sin(a), 0, Math.cos(a))).scale(V(1.5, 1.45, 1.5))); const c = lightC[i % 5]; lamps.setColorAt(i, c); hp.push(b.x * 1.03, b.y + 0.35, b.z * 1.03); hc.push(c.r, c.g, c.b); }
    haloG.setAttribute('aP', new THREE.InstancedBufferAttribute(new Float32Array(hp), 3)); haloG.setAttribute('aC', new THREE.InstancedBufferAttribute(new Float32Array(hc), 3)); haloG.instanceCount = LN;
    const halo = new THREE.Mesh(haloG, new THREE.ShaderMaterial({ uniforms: { uPos, uAll, uOn, map: { value: softDot() } }, vertexShader: glowC + 'attribute vec3 aP,aC; varying vec2 vU; varying vec3 vC; void main(){ vU=uv; float l=lamp(float(gl_InstanceID)); vC=aC*l; vec4 mv=modelViewMatrix*vec4(aP,1.0); mv.xy+=position.xy*(2.2+3.6*l); mv.z+=0.8; gl_Position=projectionMatrix*mv; }', fragmentShader: 'uniform sampler2D map; varying vec2 vU; varying vec3 vC; void main(){ float a=texture2D(map,vU).a; gl_FragColor=vec4(sqrt(vC)*a*0.55,1.0); }', transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, toneMapped: false })); halo.frustumCulled = false; halo.renderOrder = 40; hat.add(halo);

    // --- glass baubles: one is a mirror and shows the room, and you in it
    const paint = new FacePaint(`uniform float uFire; float gh(vec2 q){ q=fract(q*vec2(123.34,456.21)); q+=dot(q,q+45.32); return fract(q.x*q.y); }
      vec3 extra(vec3 col, vec3 skin, vec2 uv, vec4 make, vec3 n, float amount){ float g=texture2D(tFx,uv).b; float fl=0.85+0.10*sin(uTime*11.0)+0.07*sin(uTime*17.3+1.0); float low=smoothstep(0.35,-0.5,n.y);
        col+=vec3(1.0,0.42,0.10)*(0.35+luma(skin))*(g*0.30+low*0.20)*uFire*fl*amount;
        vec2 q=uv*170.0,i=floor(q),f=fract(q)-0.5; float h=gh(i); float s=smoothstep(0.30,0.08,length(f-(vec2(gh(i+3.0),gh(i+5.0))-0.5)*0.4))*smoothstep(0.90,0.99,fract(h*7.0+uTime*0.10+n.x*(h-0.5)*5.0)); return col+vec3(1.0,0.93,0.75)*s*g*amount*0.8; }`, { uFire });
    const cu = paint.material.uniforms, BA: { t: number; a: number; k: number; r: number; c: string }[] = [{ t: 2, a: -0.44, k: 0.52, r: 2.1, c: '#f4f6fb' }, { t: 2, a: 0.2, k: 0.62, r: 1.45, c: '#d3122a' }, { t: 2, a: 1.12, k: 0.8, r: 1.7, c: '#f0a01e' }, { t: 2, a: -1.24, k: 0.82, r: 1.6, c: '#0f8f8a' }, { t: 1, a: 0.42, k: 0.78, r: 1.45, c: '#12867f' }, { t: 1, a: -0.2, k: 0.86, r: 1.2, c: '#f0a01e' }, { t: 1, a: -1.02, k: 0.86, r: 1.4, c: '#d3122a' }, { t: 1, a: 1.25, k: 0.88, r: 1.25, c: '#c43a86' }, { t: 0, a: 0.1, k: 0.85, r: 1.15, c: '#d3122a' }, { t: 0, a: -0.95, k: 0.86, r: 1.0, c: '#c43a86' }, { t: 0, a: 1.0, k: 0.9, r: 1.0, c: '#f0a01e' }, { t: 2, a: 2.6, k: 0.9, r: 1.6, c: '#d3122a' }];
    const glassM = patch(new THREE.MeshStandardMaterial({ roughness: 0.07, metalness: 0.85, envMapIntensity: 1.9 }), 'bauble', (s) => {
      Object.assign(s.uniforms, { uVid: cu.uVideo, uCrp: cu.uCrop, uFlp: cu.uFlip }); s.vertexShader = 'varying vec3 vO; varying float vI;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vO=position; vI=float(gl_InstanceID);');
      s.fragmentShader = `uniform sampler2D uVid; uniform vec4 uCrp; uniform float uFlp; varying vec3 vO; varying float vI; float bh(vec2 q){ q=fract(q*vec2(123.34,456.21)); q+=dot(q,q+45.32); return fract(q.x*q.y); }\n` + s.fragmentShader
        .replace('#include <roughnessmap_fragment>', `float roughnessFactor=roughness; float kind=mod(vI,3.0); float an=atan(vO.x,vO.z); float bandy=kind<0.5?smoothstep(0.20,0.17,abs(vO.y))+step(0.24,abs(vO.y))*step(abs(vO.y),0.29):kind<1.5?smoothstep(0.02,0.0,abs(abs(vO.y-0.12*sign(sin(an*7.0))*abs(sin(an*3.5)))-0.10)-0.05):0.0; if(vI<0.5) bandy=0.0; float grit=bh(floor(vec2(an*26.0,vO.y*34.0))); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.0,0.86,0.55)*(0.45+0.8*grit),bandy); roughnessFactor=mix(roughnessFactor,0.5,bandy);`)
        .replace('#include <opaque_fragment>', `vec3 V2=normalize(vViewPosition); float fr=pow(1.0-abs(dot(V2,normal)),3.0); outgoingLight+=vec3(0.9,0.95,1.0)*fr*0.35+diffuseColor.rgb*0.10;
          if(vI<0.5){ vec2 u=0.5+vec2(-normal.x,normal.y*0.8)*0.47*(1.0-0.25*fr); vec2 w=uCrp.xy+u*uCrp.zw; if(uFlp>0.5) w.x=1.0-w.x; vec3 cam=pow(texture2D(uVid,clamp(w,0.002,0.998)).rgb,vec3(2.0)); outgoingLight=mix(cam*1.25+0.02,outgoingLight,0.16+0.75*fr); }
          vec2 hl=(normal.xy-vec2(-0.42,0.46))*mat2(0.8,0.6,-0.6,0.8); vec2 pane=abs(fract(hl*vec2(5.0,4.0)+0.5)-0.5); float win=smoothstep(0.20,0.17,abs(hl.x))*smoothstep(0.25,0.22,abs(hl.y))*smoothstep(0.03,0.07,min(pane.x,pane.y)); outgoingLight+=vec3(1.0,0.96,0.88)*win*0.85;\n#include <opaque_fragment>`); });
    const glass = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 18, 11), glassM, BA.length); glass.frustumCulled = false; hat.add(glass); BA.forEach((b, i) => glass.setColorAt(i, C(b.c)));
    const capB = new Bag().add(put(lathe([[0.34, 0], [0.36, 0.3], [0.2, 0.36], [0.001, 0.36]], 10, 2), 0, 0.94, 0), '#ffffff').add(put(new THREE.TorusGeometry(0.2, 0.045, 4, 10), 0, 1.45, 0), '#ffffff'), caps = new THREE.InstancedMesh(capB.mesh([new THREE.Group()]).geometry, mat.gold(), BA.length); caps.frustumCulled = false; hat.add(caps);
    const hang = BA.map((b) => { const o = V(); tierAt(b.t, b.a, b.k, 0.5, o); return o; });

    // --- candied orange, a paper chain, bows, cinnamon
    const sliceT = sliceTexture(), SL: [number, number, number, number][] = [[2, 0.62, 0.8, 1.75], [1, -0.62, 0.86, 1.6], [2, -0.9, 0.9, 1.5], [0, 0.52, 0.86, 1.25], [1, 0.95, 0.8, 1.45]], slices = new THREE.InstancedMesh(put(new THREE.CylinderGeometry(1, 1, 0.16, 22), 0, -1, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ map: sliceT, emissiveMap: sliceT, emissive: '#ffffff', emissiveIntensity: 0.28, roughness: 0.22, envMapIntensity: 1.2 }), SL.length); slices.frustumCulled = false; hat.add(slices);
    const link = grid(10, 1, (u, v, o) => { const a = u * TAU; o.set(Math.cos(a) * 0.85, Math.sin(a) * 0.66, (v - 0.5) * 0.7); }), chainP: THREE.Matrix4[] = [], paperC = ['#d81f36', '#ffe9c4', '#d81f36', '#f2a32c'].map(C);
    for (const [t, k, n, waves] of [[2, 0.42, 46, 7]] as const) for (let i = 0; i < n; i++) { const f = (x: number, o: THREE.Vector3) => { const a = (x / n) * TAU + t * 2, s = Math.abs(Math.sin((a * waves) / 2)); return tierAt(t, a, k + 0.27 * Math.pow(s, 0.8), 1.35, o); }; f(i, p); f(i + 0.5, q).sub(p).normalize(); const out = V(p.x, 5, p.z).normalize(); chainP.push(frame(p, out, V().crossVectors(q, out)).multiply(M4.makeRotationY(Math.PI / 2)).multiply(new THREE.Matrix4().makeRotationX(i % 2 ? 0.5 : -0.6)).scale(V(1, 1, 1))); }
    const chain = new THREE.InstancedMesh(link, new THREE.MeshStandardMaterial({ roughness: 0.8, side: THREE.DoubleSide, envMapIntensity: 0.5 }), chainP.length); chainP.forEach((m, i) => { chain.setMatrixAt(i, m); chain.setColorAt(i, paperC[i % 4]); }); chain.frustumCulled = false; hat.add(chain);
    const bowOn = (bag: Bag, m: THREE.Matrix4, s: number, col: string) => { for (const d of [-1, 1]) { bag.add(grid(14, 4, (u, v, o) => { const w = u * TAU, l = 0.5 - 0.5 * Math.cos(w), h = (v - 0.5) * 2 * (0.35 + 0.95 * l); o.set(d * (0.15 + 1.75 * l) * s, (h * 0.62 + 0.35 * l) * s, (0.25 + 0.55 * Math.sin(w) * (0.4 + 0.6 * l)) * s); }).applyMatrix4(m), (c, u) => { c.copy(C(col)).multiplyScalar(0.72 + 0.4 * Math.sin(u * TAU)); }, 0, 0.42); bag.add(grid(2, 6, (u, v, o) => o.set((d * (0.15 + v * 0.9) + (u - 0.5) * (0.55 + 0.5 * v)) * s, (-0.2 - 2.4 * v + (v > 0.95 ? Math.abs(u - 0.5) * -0.7 : 0)) * s, (0.3 + 0.16 * Math.sin(v * 7)) * s)).applyMatrix4(m), (c, _u, v) => { c.copy(C(col)).multiplyScalar(0.8 + 0.25 * Math.sin(v * 7)); }, 0, 0.42); } bag.add(put(ball(0.34 * s, 1), 0, 0, 0.5 * s).applyMatrix4(m), col, 0, 0.4); }; const bow = (m: THREE.Matrix4, s: number, col: string) => bowOn(bag, m, s, col);
    for (const [t, a, k, s] of [[2, 0.88, 0.62, 1], [1, -0.02, 0.6, 0.85], [2, -0.2, 0.56, 0.9]] as const) { tierAt(t, a, k, 1.2, p); bow(frame(p, V(0, 1, 0), V(Math.sin(a), 0.35, Math.cos(a))), s, '#cf1230'); }
    for (const [t, a, k, tw] of [[1, 0.72, 0.62, 0.7], [2, -1.05, 0.55, -0.6], [0, -0.42, 0.72, 0.8]] as const) { tierAt(t, a, k, 1.0, p); const m = frame(p, V(0, 1, 0), V(Math.sin(a), 0.3, Math.cos(a))).multiply(new THREE.Matrix4().makeRotationZ(tw)); for (const x of [-0.24, 0.24]) bag.add(put(taperTube([V(0, -1.3, 0), V(0, 0, 0), V(0, 1.3, 0)], () => 0.24, 6, 7), x, x, 0).applyMatrix4(m), (c, u, v) => { mixTo(c, C('#6e3513'), C('#a85c28'), 0.5 + 0.5 * Math.sin(u * 25 + v * 4)); }, 0, 0.8); bag.add(put(new THREE.TorusGeometry(0.5, 0.09, 5, 12), 0, 0, 0, Math.PI / 2, 0, 0, [1.15, 0.75, 1]).applyMatrix4(m), '#f3e3c4', 0, 0.8); }
    const body = new THREE.Group(), pin = new Bag(); for (const s of [-1, 1]) { const at = V(s * 10.2, -14.2, 4.0), mm = frame(at, V(-s * 0.15, 1, -0.3), V(s * 0.35, 0.45, 1)); bowOn(pin, mm, 1.5, '#cf1230'); for (const [x, y, r, col] of [[-1.5, -2.2, 1.15, '#f0a01e'], [1.3, -2.6, 1.3, '#0f8f8a'], [0, -3.6, 1.0, '#d3122a']] as const) { pin.add(put(new THREE.SphereGeometry(r, 14, 9), x, y, 0.5).applyMatrix4(mm), col, 0, 0.1, 0.8, 0.08); pin.add(put(new THREE.CylinderGeometry(0.28, 0.28, 0.35, 8), x, y + r, 0.5).applyMatrix4(mm), GOLD, 0, 0.25, 1); } }
    const pins = pin.mesh([body], { envMapIntensity: 1.4 }); torso.add(pins); body.matrixWorld.identity();
    const trim = bag.mesh([still], { envMapIntensity: 0.9 }); hat.add(trim); still.matrixWorld.identity();

    // --- snow that sits on the twigs until somebody shouts
    const DN = 34, lumpG = new THREE.SphereGeometry(1, 9, 6); { const a = lumpG.attributes.position; for (let i = 0; i < a.count; i++) { p.fromBufferAttribute(a, i); const s = 1 + 0.42 * noise3(p.x * 1.7 + 3, p.y * 1.7, p.z * 1.7); a.setXYZ(i, p.x * s, p.y * s * (p.y < 0 ? 0.4 : 0.95), p.z * s); } lumpG.computeVertexNormals(); }
    const lumps = new THREE.InstancedMesh(lumpG, patch(new THREE.MeshStandardMaterial({ color: '#f2f8ff', roughness: 0.65, envMapIntensity: 0.7, emissive: '#9fc0e8', emissiveIntensity: 0.16 }), 'snowy', (s) => { s.vertexShader = 'varying vec3 vO;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vO=position*7.0+float(gl_InstanceID);'); s.fragmentShader = 'varying vec3 vO;\n' + s.fragmentShader.replace('#include <opaque_fragment>', 'vec3 sc=floor(vO*2.2); float sh=fract(sin(dot(sc,vec3(12.98,78.2,37.7)))*43758.5+normal.x*2.0+normal.y); outgoingLight+=vec3(0.9)*smoothstep(0.96,1.0,sh);\n#include <opaque_fragment>'); }), DN); lumps.frustumCulled = false; hat.add(lumps);
    const drift = Array.from({ length: DN }, (_, i) => { const t = i < 16 ? 2 : i < 27 ? 1 : 0, n = [7, 11, 16][t], j = i - [27, 16, 0][t], a = ((j + rnd() * 0.6) / n) * TAU; const at = tierAt(t, a, 0.8 + rnd() * 0.16, 0.75, V()); return { at, a, s: 0.62 + rnd() * 0.5, y: 0, v: 0, back: 1, wait: 0, spin: rnd() * 6 }; });

    // --- the comet on top: hammered gold, a bit bent, on a spring
    const J = Object.fromEntries(['top', 'coil', 'body', 'head', 'tail', 'tail2', 'armL', 'armR', 'legL', 'legR', 'eyes', 'mouth', 'nut', 'spare', 'stickL', 'stickR'].map((n) => [n, new THREE.Group()])) as Record<string, THREE.Group>, JN = Object.keys(J), id = (n: string) => JN.indexOf(n), jr = new THREE.Group(), jb = new Bag(), sq = new THREE.Group();
    jr.add(J.coil, J.top, sq, J.spare, J.stickL, J.stickR); sq.add(J.body, J.legL, J.legR); J.body.add(J.head, J.tail, J.armL, J.armR, J.nut); J.tail.add(J.tail2); J.head.add(J.eyes, J.mouth);
    jb.add(taperTube(Array.from({ length: 40 }, (_, i) => { const k = i / 39, a = k * TAU * 4; return V(Math.cos(a) * 0.42, k, Math.sin(a) * 0.42); }), () => 0.1, 60, 4), '#d9dde2', id('coil'), 0.25, 1);
    for (const f of [0, Math.PI]) jb.add(put(grid(24, 5, (u, v, o) => { const a = u * TAU + 0.12, R = [2.7, 2.2, 2.55, 2.1, 2.5, 2.3], seg = ((u * 6) % 6 + 6) % 6, i = Math.floor(seg), w = Math.abs(seg - i - 0.5) * 2, tip = seg - i < 0.5 ? R[i] : R[(i + 1) % 6], r = lerp(1.35, tip, Math.pow(w, 1.35)) * v; o.set(Math.sin(a) * r, Math.cos(a) * r, 0.95 * Math.pow(1 - v, 0.8) * (0.75 + 0.5 * w * v) + 0.12); }, true), 0, 2.2, 0, 0, f, 0), (c, u, v) => { const w = Math.abs(((u * 12) % 2) - 1); mixTo(c, C('#ffcf54'), C('#e08a14'), 0.55 * w + 0.2 * Math.sin(v * 9 + u * 40)); }, id('top'), 0.2, 1, 0.12);
    [[0, 1.0, 7.4, 1.15], [1.0, 0.45, 5.6, 0.85], [-0.9, 1.6, 6.0, 0.8]].forEach(([o0, bend, L, w], i) => jb.add(grid(3, 12, (u, v, o) => { const x = (u * 2 - 1) * w * (1 - v * 0.88) * (0.8 + 0.4 * Math.sin(v * 3)), s = v * L, a = 0.95 + bend * 0.5 * v + o0 * 0.15; o.set(0.9 + Math.sin(a) * s * 0.92 - Math.cos(a) * x, 2.4 + o0 * 0.5 + Math.cos(a) * s * 0.75 + Math.sin(a) * x + 0.35 * Math.sin(v * 7 + i), -0.25 - i * 0.12 - 0.5 * v * v + 0.18 * (1 - Math.abs(u * 2 - 1))); }), (c, u, v) => { mixTo(c, C('#ffd76a'), C('#ff9f1e'), v * 0.9 + 0.3 * Math.abs(u - 0.5)); }, id('top'), 0.24, 0.95, 0.14));
    for (const [x, y] of [[-0.55, 2.45], [0.6, 2.35]]) { jb.add(put(ball(0.2, 1), x, y, 0.98, 0, 0, 0, [1, 1.35, 0.6]), '#3a1c06', id('top'), 0.2); } jb.add(taperTube([V(-0.4, 1.85, 0.98), V(0.02, 1.62, 1.06), V(0.42, 1.75, 1.0)], () => 0.07, 8, 5), '#3a1c06', id('top'), 0.3);

    // --- sparklers
    for (const [n, s] of [['stickL', 1], ['stickR', -1]] as const) { jb.add(taperTube([V(0, -2, 0), V(0.05 * s, 2, 0), V(0, 6.4, 0)], () => 0.075, 10, 5), '#d8dbe2', id(n), 0.3, 1); jb.add(taperTube([V(0.03 * s, 2.0, 0), V(0.03 * s, 4.2, 0), V(0, 6.4, 0)], (k) => 0.17 + 0.03 * Math.sin(k * 40), 16, 6), '#8e8a92', id(n), 0.7, 0.4); tierAt(1, s * 1.3, 0.8, 0.6, J[n].position); J[n].rotation.set(0.25, 0, -s * 0.5); }

    // --- the squirrel
    const fur = C('#b5521c'), furL = C('#e2853a'), furD = C('#6d2c0e'), belly = C('#fbe6c4');
    const coat = (joint: string, c0: THREE.Vector3, r: THREE.Vector3, rows: number, len: number, wid: number, col: (c: THREE.Color, a: number, k: number) => void, keep: (a: number, e: number) => boolean) => {
      const n = V(), at = V(), down = V(), c = new THREE.Color(), tip = new THREE.Color();
      for (let i = 0; i < rows; i++) { const k = i / (rows - 1), e = lerp(1.25, -1.2, k), m = Math.max(4, Math.round((Math.cos(e) * TAU * r.x) / (wid * 0.72)));
        for (let j = 0; j < m; j++) { const a = ((j + (i % 2) * 0.5) / m) * TAU - Math.PI + (rnd() - 0.5) * 0.12; if (!keep(a, e)) continue;
          n.set(Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a)); at.copy(n).multiply(r).add(c0); n.divide(r).normalize(); down.set(Math.sin(e) * Math.sin(a) * r.x, -Math.cos(e) * r.y, Math.sin(e) * Math.cos(a) * r.z).normalize().addScaledVector(n, 0.3);
          col(c, a, k); c.multiplyScalar(0.86 + rnd() * 0.28); tip.copy(c).lerp(C('#ffd9a0'), 0.3); const base = c.clone().multiplyScalar(c.b > 0.35 ? 0.86 : 0.55);
          jb.add(leaf(len * (0.9 + rnd() * 0.3), wid, 0.1, 0.2, 2, 0.6).applyMatrix4(frame(at, down, n)), (o, _u, v) => o.copy(v < 0.3 ? base : c).lerp(tip, v > 0.8 ? 0.8 : 0), id(joint), 0.8); } }
    };
    J.body.position.y = 0.9; J.head.position.set(0, 2.75, 0.3); J.tail.position.set(0, 0.1, -1.0); J.tail2.position.set(0, 3.1, -1.25); J.armL.position.set(0.95, 1.75, 0.65); J.armR.position.set(-0.95, 1.75, 0.65); J.legL.position.set(0.9, 0.8, 0.1); J.legR.position.set(-0.9, 0.8, 0.1); J.eyes.position.set(0, 0.82, 0.62); J.mouth.position.set(0, 0.22, 1.42); J.nut.position.set(0, 1.25, 1.75);
    jb.add(put(ball(1, 2), 0, 1.1, 0, 0, 0, 0, [1.28, 1.72, 1.18]), (c, _u, _v, a) => c.copy(a.z > 0.35 && Math.abs(a.x) < 0.95 ? belly : C('#8f4216')), id('body'), 0.9); coat('body', V(0, 1.1, 0), V(1.34, 1.78, 1.24), 7, 0.95, 0.72, (c, a, k) => { mixTo(c, fur, furL, 0.35 * k); if (Math.abs(a) < 0.72) c.copy(belly); else if (Math.abs(a) > 2.2) c.lerp(furD, 0.35); }, () => true);
    jb.add(put(ball(1, 2), 0, 0.72, 0.1, 0, 0, 0, [1.16, 1.05, 1.08]), '#a34a18', id('head'), 0.9); jb.add(put(ball(0.62, 2), 0, 0.38, 0.86, 0, 0, 0, [1, 0.78, 0.95]), belly, id('head'), 0.85);
    for (const s of [-1, 1]) {
      jb.add(put(ball(0.5, 1), s * 0.62, 0.42, 0.66, 0, 0, 0, [1, 0.9, 0.8]), (c) => c.copy(belly).lerp(furL, 0.35), id('head'), 0.85); jb.add(put(ball(0.36, 2), s * 0.56, 0, 0.32, 0, 0, 0, [0.95, 1.12, 0.75]), '#140a06', id('eyes'), 0.06); jb.add(put(ball(0.12, 1), s * 0.56 + 0.1, 0.16, 0.6), '#ffffff', id('eyes'), 0.1, 0, 0.7); jb.add(put(ball(0.06, 1), s * 0.56 - 0.12, -0.14, 0.62), '#ffffff', id('eyes'), 0.1, 0, 0.5); jb.add(put(ball(0.45, 2), s * 0.55, 0, 0.17, 0, 0, 0, [0.98, 1.14, 0.75]), '#ffe9cb', id('eyes'), 0.8);
      jb.add(put(leaf(1.35, 0.95, -0.1, 0.3, 4, 0.9), s * 0.66, 1.42, -0.05, 0, s * 0.4, -s * 0.32), (c, u, v) => { mixTo(c, C('#ffb79a'), fur, Math.abs(u - 0.5) * 2 + v * 0.6); }, id('head'), 0.8); for (let i = 0; i < 4; i++) jb.add(put(leaf(1.0, 0.2, 0.1, 0.1, 2), s * (0.95 + i * 0.05), 2.35 - i * 0.08, -0.08 + i * 0.05, 0.1, 0, -s * (0.1 + i * 0.16)), furD, id('head'), 0.9);
      jb.add(taperTube([V(0, 0, 0), V(s * 0.12, -0.45, 0.45), V(-s * 0.3, -0.5, 0.95)], (k) => 0.33 - 0.1 * k, 7, 7), (c, _u, v) => { mixTo(c, fur, belly, v * 1.1 - 0.35); }, id(s > 0 ? 'armL' : 'armR'), 0.9); jb.add(put(ball(0.26, 1), -s * 0.32, -0.48, 1.02), furD, id(s > 0 ? 'armL' : 'armR'), 0.8);
      const L = id(s > 0 ? 'legL' : 'legR'); jb.add(put(ball(0.78, 2), 0, 0, 0.1, 0.3, 0, 0, [0.7, 1.05, 1.0]), (c, _u, _v, a) => { mixTo(c, furD, furL, 0.5 + a.y * 0.6); }, L, 0.9); jb.add(put(ball(0.36, 1), s * 0.06, -0.62, 0.85, 0, 0, 0, [0.85, 0.5, 1.7]), furD, L, 0.8);
      for (let i = -1; i < 2; i++) jb.add(taperTube([V(s * 0.35, 0.36, 1.25), V(s * 1.1, 0.42 + i * 0.16, 1.25), V(s * 1.75, 0.4 + i * 0.34, 1.05)], () => 0.018, 4, 3), '#fff6e6', id('head'), 0.6);
    }
    jb.add(put(ball(0.2, 1), 0, 0.66, 1.42, 0, 0, 0, [1.15, 0.8, 0.8]), '#3a1410', id('head'), 0.2); jb.add(put(ball(0.3, 1), 0, 0, 0, 0, 0, 0, [0.85, 1, 0.4]), '#5a1218', id('mouth'), 0.6); jb.add(put(new THREE.BoxGeometry(0.24, 0.26, 0.06), 0, 0.2, 0.12), '#fffbe8', id('mouth'), 0.3); coat('head', V(0, 0.72, 0.1), V(1.2, 1.08, 1.1), 6, 0.6, 0.55, (c, a, k) => { mixTo(c, fur, furL, k); void a; }, (a, e) => Math.abs(a) > 1.0 || e > 0.75);
    // the tail: two joints, a big soft question mark
    const brush = (joint: string, pts: THREE.Vector3[], r: (k: number) => number, n: number) => { const cv = new THREE.CatmullRomCurve3(pts), fr = cv.computeFrenetFrames(n, false); for (let i = 0; i <= n; i++) { const k = i / n, at = cv.getPointAt(k), m = 9; for (let j = 0; j < m; j++) { const a = ((j + (i % 2) * 0.5) / m) * TAU, o = V().addScaledVector(fr.normals[i], Math.cos(a)).addScaledVector(fr.binormals[i], Math.sin(a)), d = fr.tangents[i].clone().addScaledVector(o, 0.62), c = furD.clone().lerp(rnd() > 0.4 ? fur : furL, 0.55 + rnd() * 0.45); jb.add(leaf(r(k) * (1.25 + rnd() * 0.35) + 0.5, 0.95, 0.12, 0.25, 3, 0.6).applyMatrix4(frame(at.clone().addScaledVector(o, r(k) * 0.35), d, o)), (q0, _u, v) => { q0.copy(c).multiplyScalar(0.55 + 0.45 * v); if (v > 0.7) q0.lerp(C('#ffc98a'), 0.55); }, id(joint), 0.85); } } jb.add(taperTube(pts, (k) => r(k) * 0.55, n + 4, 7), furD, id(joint), 0.9); };
    brush('tail', [V(0, 0, 0), V(0, 0.5, -1.0), V(0, 1.9, -1.5), V(0, 3.1, -1.25)], (k) => 0.7 + 0.6 * k, 7); brush('tail2', [V(0, 0, 0), V(0, 1.1, 0.2), V(0, 1.9, -0.5), V(0, 1.7, -1.5)], (k) => 1.3 - 0.45 * k, 5);
    for (const n of ['nut', 'spare']) { jb.add(put(roughNut(), 0, 0, 0, 0, 0, 0, n === 'nut' ? 0.62 : 0.85), (c, _u, _v, a) => { mixTo(c, C('#ffd27a'), C('#b5741e'), 0.5 + 0.5 * noise3(a.x * 4, a.y * 4, a.z * 4)); }, id(n), 0.3, 0.85); jb.add(put(new THREE.ConeGeometry(0.16, 0.4, 6), 0, n === 'nut' ? 0.72 : 0.98, 0), '#7a4a18', id(n), 0.7); }
    const crew = jb.mesh(Object.values(J), { envMapIntensity: 1.0 }, 0.3); hat.add(crew);

    // --- cheeks
    const m = paint.make; paint.shadeTop(0.18, 0.75);
    for (const [ck, s] of [[425, 1], [205, -1]] as const) { const [x, y] = paint.at(ck), e = new Path2D(); e.ellipse(x + s * 34, y - 62, 78, 58, -s * 0.35, 0, TAU); paint.soft(m, e, 'rgba(226,58,58,0.24)', 28); paint.soft(paint.fx, e, 'rgb(0,0,230)', 34); m.save(); m.fillStyle = 'rgba(255,240,214,0.95)'; for (const [dx, dy, r] of [[-14, -20, 5], [16, -34, 6.5], [44, -26, 5], [30, -4, 4], [4, 2, 3.6]]) { const X = x + s * (34 + dx), Y = y - 62 + dy; m.beginPath(); for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU - Math.PI / 2, R = i % 2 ? r * 0.45 : r * 1.3; m.lineTo(X + Math.cos(a) * R, Y + Math.sin(a) * R); } m.fill(); } m.restore(); }
    { const [x, y] = paint.at(4), e = new Path2D(); e.ellipse(x, y, 34, 26, 0, 0, TAU); paint.soft(m, e, 'rgba(232,62,52,0.26)', 14); }

    // --- the room: firelight from below, soft lights far away
    const room = new Overlay(`float fl=0.8+0.12*sin(uTime*7.0)+0.08*sin(uTime*13.0+1.0); vec3 c=vec3(1.0,0.42,0.10)*(smoothstep(0.55,-0.1,uv.y)*0.20+smoothstep(0.75,0.0,length((uv-vec2(0.0,0.0))*vec2(uAspect,1.0)))*0.22)*fl*(0.6+0.7*uFire);
      for(int k=0;k<2;k++){ float s=k==0?5.0:8.0; vec2 q=vec2(uv.x*uAspect,uv.y)*s+vec2(float(k)*3.7,uTime*(k==0?0.35:0.22)); vec2 i=floor(q),f=fract(q)-0.5; float h=hash21(i+float(k)*9.0); vec2 o=(vec2(hash21(i+2.0),hash21(i+5.0))-0.5)*0.5; float d=length(f-o); float r=0.10+0.10*hash21(i+7.0); float b=smoothstep(r,r-0.03,d)*(0.55+0.45*smoothstep(r*0.5,r,d))*step(0.62,h); float keep=smoothstep(uFaceR*1.5,uFaceR*2.6,length(p)); c+=b*keep*mix(vec3(0.9,0.95,1.0),vec3(1.0,0.75,0.4),step(0.82,h))*0.24*smoothstep(0.2,0.6,uv.y); }
      col=c; a=uAmount;`, { blending: 'add', uniforms: { uFire }, head: 'uniform float uFire;' });

    const flakeT = canvasTexture(128, 64, (c) => { const g = c.createRadialGradient(32, 32, 0, 32, 32, 30); g.addColorStop(0, '#fff'); g.addColorStop(0.5, 'rgba(255,255,255,0.9)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); c.fillStyle = '#fff'; for (let i = 0; i < 4; i++) { c.save(); c.translate(96, 32); c.rotate((i * Math.PI) / 4); c.scale(1, 0.09); c.beginPath(); c.arc(0, 0, i % 2 ? 18 : 30, 0, TAU); c.fill(); c.restore(); } });
    const snow = new Particles({ max: Math.round(130 * detail) + 10, map: flakeT, cols: 2, fadeIn: 0.1, fadeOut: 0.3 }), sparks = new Particles({ max: Math.round(110 * detail) + 10, map: flakeT, cols: 2, blending: 'add', fadeIn: 0.02, fadeOut: 0.5, renderOrder: 56 }); air.add(snow.mesh, sparks.mesh);

    const P = V(), S = V(), Q = new THREE.Quaternion(), E = new THREE.Euler(), M = new THREE.Matrix4(), W = V();
    const wob = new Wobble(1.9, 0.24, 1), swing = new Wobble(2.5, 0.12, 1.3), topZ = new Spring(0, 1.9, 0.2), topX = new Spring(0, 2.2, 0.25), jump = new Spring(0, 3.4, 0.22), startle = new Spring(0, 5, 0.32), sit = new Spring(0, 4.5, 0.7), tier = new Spring(2, 1.7, 0.8);
    let last = 1e9, ang = -2.4, stay = 0, passed = false, goal = 2, stolen = 0, nutBack = 1, fire = 0, all = 0, flop = 0, fear = 0;
    const NUTA = 0.36, nutHome = tierAt(1, NUTA + 0.36, 0.95, 0.4, V());
    return {
      head, torso, air, paint, overlays: [room],
      grade: { exposure: 0.84, contrast: 1.08, saturation: 1.08, shadows: '#12223a', highlights: '#ffe6bd', toning: 0.24, vignette: 0.55, vignetteColor: '#081c2c', bloom: 0.3 },
      update(f, dt, t, reveal, beat) {
        if (t < last) { ang = -2.4; stay = 0; passed = false; goal = 2; tier.x = 2; stolen = 0; nutBack = 1; fire = all = flop = fear = 0; for (const d of drift) { d.y = d.v = d.wait = 0; d.back = 1; } snow.list.length = sparks.list.length = 0; } last = t;
        const x = f.expr; uT.value = t; uPos.value = beat.pos; wob.step(f, dt); swing.step(f, dt);
        const open = x.mouthOpen > 0.28, shout = f.on.mouthOpen; all = damp(all, open ? 1 : 0, open ? 14 : 4, dt); uAll.value = all; uOn.value = pop(reveal, 0.45, 0.5, 0.6); fire = damp(fire, clamp01(x.smile * 1.25), 6, dt); uFire.value = (0.35 + 0.65 * fire + 0.4 * all) * reveal;
        if (shout) { startle.kick(9); jump.kick(16); fear = 1.4; } if (f.on.nod) jump.kick(9);
        // the hat drops on, layer by layer in the squash
        const ph = pop(reveal, 0, 0.55, 1.6), hop = jump.step(0, dt); hat.visible = band.visible = reveal > 0.01; const sy = lerp(0.25, 1, Math.min(1.25, ph)) * (1 - 0.018 * beat.pulse + 0.02 * hop), sx = lerp(0.6, 1, clamp01(ph * 1.2)) * (1 + 0.012 * beat.pulse - 0.012 * hop); hat.scale.set(sx, sy, sx); hat.position.y = 9.0 + (1 - Math.min(1, ph)) * 9 + Math.max(0, hop) * 0.5; hat.rotation.set(-0.05 + wob.rx * 0.08, 0, wob.rz * 0.10);
        band.scale.setScalar(lerp(0.85, 1, clamp01(ph))); uBob.value = beat.pulse * 0.5 - hop * 0.5 - wob.rx * 1.2;
        for (let i = 0; i < SH.length; i++) { const k = pop(reveal, 0.3 + (i % 7) * 0.04, 0.45); boughs.setMatrixAt(i, M.copy(SH[i]).scale(S.setScalar(k))); } boughs.instanceMatrix.needsUpdate = true; boughs.visible = reveal > 0.25; body.scale.setScalar(pop(reveal, 0.45, 0.4)); body.position.set(0, -14 * (1 - body.scale.x), 0); body.updateMatrixWorld(); pins.visible = reveal > 0.45;

        // baubles and oranges hang from their twigs
        for (let i = 0; i < BA.length; i++) { const b = BA[i], k = pop(reveal, 0.38 + (i % 6) * 0.05, 0.35, 2.2), h = hang[i]; E.set(-f.pitch * 0.55 + swing.rx * (0.9 + 0.2 * (i % 3)) + 0.03 * Math.sin(t * 2 + i), 0, -f.roll * 0.75 + swing.rz * (0.9 + 0.2 * (i % 3)) + 0.05 * Math.sin(t * 1.7 + i * 2)); Q.setFromEuler(E); const r = b.r * k; P.set(0, -r * 1.5, 0).applyQuaternion(Q).add(h); P.x += Math.sin(b.a) * r * 0.75; P.z += Math.cos(b.a) * r * 0.75; M.compose(P, Q, S.setScalar(r)); glass.setMatrixAt(i, M); caps.setMatrixAt(i, M); }
        glass.instanceMatrix.needsUpdate = caps.instanceMatrix.needsUpdate = true;
        for (let i = 0; i < SL.length; i++) { const [tr, a, k, r] = SL[i]; tierAt(tr, a, k, 1.1, P); E.set(-0.1 + swing.rx, a * 0.75 + 0.35 * Math.sin(t * 0.9 + i * 2), -f.roll * 0.6 + swing.rz + 0.07 * Math.sin(t * 1.9 + i), 'YXZ'); slices.setMatrixAt(i, M.compose(P, Q.setFromEuler(E), S.setScalar(r * pop(reveal, 0.42 + i * 0.05, 0.35, 2)))); } slices.instanceMatrix.needsUpdate = true;
        chain.visible = trim.visible = reveal > 0.2;

        // snow slides off when somebody shouts, and grows back
        if (shout) for (const d of drift) if (d.back > 0.5) { d.v = -2 - Math.random() * 9; d.wait = 1.6 + Math.random() * 1.4; }
        for (let i = 0; i < DN; i++) { const d = drift[i]; if (d.wait > 0) { d.wait -= dt; d.v -= 95 * dt; d.y += d.v * dt; if (d.wait <= 0) { d.y = d.v = 0; d.back = 0; } } else d.back = damp(d.back, 1, 1.4, dt); const fall = d.wait > 0 ? clamp01(-d.y / (Math.cos(d.a) > 0.55 ? 3.5 : 34)) : 0, s = d.s * d.back * pop(reveal, 0.3 + (i % 9) * 0.03, 0.4) * (1 - fall); E.set(0.62 + d.y * 0.15, d.a, 0.2 * Math.sin(d.spin), 'YXZ'); P.copy(d.at); P.y += d.y; P.x += Math.sin(d.a) * -d.y * 0.12; P.z += Math.cos(d.a) * -d.y * 0.12; lumps.setMatrixAt(i, M.compose(P, Q.setFromEuler(E), S.set(1.45 * s + 1e-4, 0.8 * s + 1e-4, 1.1 * s + 1e-4))); } lumps.instanceMatrix.needsUpdate = true;

        // the comet leans with the head, gives up, hops back
        flop = f.roll > 0.13 ? 1 : f.roll < -0.13 ? -1 : Math.abs(f.roll) < 0.07 ? 0 : flop; const tz = topZ.step(flop * 1.15 + f.roll * 0.4 + wob.rz * 0.5 - 0.12, dt), tx = topX.step(wob.rx * 0.5 - f.pitch * 0.2, dt), pt = pop(reveal, 0.55, 0.42, 2.4), lift = Math.max(0, hop) * 0.6 + (1 - Math.min(1, Math.abs(tz) * 0.6)) * beat.pulse * 0.3;
        J.coil.position.set(0, 13.4, 0); J.coil.scale.set(pt, (1.5 + lift) * Math.min(1, pt), pt); J.coil.rotation.set(tx * 0.5, 0, tz * 0.5); W.set(0, (1.5 + lift) * Math.min(1, pt), 0).applyEuler(J.coil.rotation); J.top.position.copy(J.coil.position).add(W); J.top.rotation.set(tx, 0.16 * Math.sin(t * 1.3), tz); J.top.scale.setScalar(pt * 1.22 * (1 + 0.05 * beat.pulse));

        // the squirrel: round and round; stops in front to show off, and right now if there is noise
        fear = Math.max(0, fear - dt); const scared = open || fear > 0.4, off = Math.atan2(Math.sin(ang), Math.cos(ang)), front = Math.abs(off - 0.28) < 0.14;
        let sp = 3.0; if (scared) { sp = clamp01((0.36 - off) * 2 + 0.5) === 0.5 ? 0 : Math.max(-9, Math.min(9, (0.3 - off) * 9)); stay = Math.max(stay, 0.5); passed = true; } else if (stay > 0) { stay -= dt; sp = (0.28 - off) * 5; if (stay <= 0 && Math.random() < 0.7) goal = goal === 2 ? 1 : 2; } else if (front && !passed) { stay = 1.7 + Math.random() * 1.2; passed = true; if (goal === 1 && nutBack > 0.5) { stolen = 1; nutBack = 0; } } if (Math.abs(off) > 2) passed = false; if (goal === 2 && Math.abs(off) > 2.4 && stolen) { stolen = 0; }
        if (stolen === 0) nutBack = damp(nutBack, 1, 0.7, dt); ang += sp * dt; const idle = stay > 0 || scared, sk = sit.step(idle ? 1 : 0, dt), run = 1 - clamp01(sk), g = tier.step(goal, dt), sc = startle.step(scared ? 1 : 0, dt), hopR = Math.abs(Math.sin(t * 13)) * run, pq = pop(reveal, 0.6, 0.4);
        const k = clamp01(g - 1); sq.position.set(Math.sin(ang) * lerp(9.8, 12.2, k), lerp(5.2, 0.4, k) + hopR * 0.9 + Math.max(0, sc - 1) * 1.6, Math.cos(ang) * lerp(9.4, 11.6, k)); sq.rotation.set(0, ang + run * 1.45 * Math.sign(sp || 1) + (1 - run) * (0.5 - off * 0.6), 0, 'YXZ'); sq.scale.setScalar(Math.max(0.001, pq * 1.42));
        J.body.rotation.set(run * 1.15 + run * 0.25 * Math.sin(t * 26), 0, 0); J.body.position.set(0, 0.9 + run * 0.25, run * -0.5); J.body.scale.set(1 + 0.04 * sc, 1 + 0.02 * Math.sin(t * 3.1) + 0.05 * sc, 1);
        const nib = (1 - run) * (1 - clamp01(sc)); J.head.rotation.set(-run * 1.05 - sc * 0.12 + nib * 0.10 * Math.sin(t * 21) * (Math.sin(t * 1.7) > 0 ? 1 : 0), (1 - run) * -0.42 + nib * 0.4 * Math.sin(t * 1.3) + clamp01(sc) * f.yaw * 0.4, nib * 0.12 * Math.sin(t * 0.9)); J.eyes.scale.set(1 + 0.32 * sc, (1 + 0.4 * sc) * (1 - 0.92 * Math.max(0, 1 - Math.abs(((t * 0.37) % 1) - 0.5) * 50) * (1 - clamp01(sc))), 1); J.mouth.scale.set(0.5 + 0.7 * clamp01(sc) * x.mouthOpen + 0.2 * sc, 0.35 + 1.1 * clamp01(sc) * (0.4 + 0.6 * x.mouthOpen), 1);
        for (const [n, s] of [['armL', 1], ['armR', -1]] as const) J[n].rotation.set(lerp(-0.1 + nib * 0.12 * Math.sin(t * 21), -1.35, clamp01(sc)) + run * 0.9 * Math.sin(t * 26 + (s > 0 ? 0 : 0.7)), 0, s * clamp01(sc) * 0.55); for (const [n, s] of [['legL', 1], ['legR', -1]] as const) J[n].rotation.x = run * (0.5 + 0.9 * Math.sin(t * 26 + 2.4 + s * 0.3));
        J.tail.rotation.set(run * 0.15 + 0.10 * Math.sin(t * 2.2) - 0.18 * sc, 0, -0.62 * (1 - run) + 0.10 * Math.sin(t * 1.6) + 0.1 * (Math.floor(beat.pos) % 2 ? 1 : -1) * beat.pulse); J.tail2.rotation.set(0.22 * Math.sin(t * 2.2 - 0.8) + run * 0.35 - sc * 0.35, 0, -0.3 * (1 - run) + 0.14 * Math.sin(t * 1.6 - 0.7)); J.tail.scale.setScalar(1 + 0.22 * clamp01(sc)); J.nut.scale.setScalar(stolen && !scared ? 1 : stolen ? 0.9 : 0.001); J.nut.position.set(0, 1.25 - clamp01(sc) * 0.6, 1.75);
        J.spare.position.copy(nutHome); J.spare.position.y -= 0.9; J.spare.rotation.set(swing.rx, 0, -f.roll * 0.6 + swing.rz); J.spare.scale.setScalar(Math.max(0.001, nutBack * pq)); J.stickL.scale.setScalar(0.85 * pop(reveal, 0.5, 0.4)); J.stickR.scale.copy(J.stickL.scale);
        jr.updateMatrixWorld(true);

        // snow in the air, sparks on a smile
        snow.stream(20 * detail * (reveal > 0.3 ? 1 : 0), dt, () => { const back = Math.random() < 0.72; return { x: back ? (Math.random() - 0.5) * 48 : (Math.random() < 0.5 ? -1 : 1) * (12 + Math.random() * 6), y: 27 + Math.random() * 6, z: back ? -10 - Math.random() * 14 : Math.random() * 10 - 2, vy: -7 - Math.random() * 5, life: 5.5, s0: 0.35 + Math.random() * 0.65, s1: 0.5, sway: 5, r: 0.97, g: 0.985, b: 1, a: 0.95 }; });
        if (shout) for (let i = 0; i < 46 * detail; i++) { const a = Math.random() * TAU, r = 10 + Math.random() * 4; P.set(Math.sin(a) * r, 5 + Math.random() * 10, Math.cos(a) * r - 2.6).applyQuaternion(f.quat); snow.emit({ x: P.x, y: P.y, z: P.z, vx: Math.sin(a) * (4 + Math.random() * 9), vy: Math.random() * 6, vz: Math.cos(a) * 6, life: 0.9 + Math.random() * 0.9, s0: 0.5 + Math.random() * 1.7, s1: 0.5, gravity: 34, drag: 0.8, r: 0.97, g: 0.985, b: 1, a: 0.85 }); }
        const lit = fire * reveal; for (const n of ['stickL', 'stickR']) { W.set(0, 6.4 - 1.2 * ((t * 0.12) % 1), 0).applyMatrix4(J[n].matrixWorld).multiply(hat.scale).applyEuler(hat.rotation).add(hat.position).applyQuaternion(f.quat); const X = W.x, Y = W.y, Z = W.z; if (lit > 0.25) { const n1 = Math.random() < 58 * dt * detail * lit ? 2 : 1; for (let i = 0; i < n1; i++) { const a = Math.random() * TAU, v = 14 + Math.random() * 30; sparks.emit({ x: X, y: Y, z: Z, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: Math.random() * 10 - 5, life: 0.22 + Math.random() * 0.4, s0: 0.7 + Math.random() * 1.7, s1: 0.2, frame: 1, gravity: 30, drag: 2.5, r: 1, g: 0.8 + Math.random() * 0.2, b: 0.5, rot: Math.random() * 6 }); } sparks.emit({ x: X, y: Y, z: Z + 0.3, life: 0.09, s0: (4.5 + Math.random() * 2.5) * lit, s1: 3, r: 1, g: 0.82, b: 0.5, a: 0.8 }); } else if (reveal > 0.8 && Math.random() < dt * 5) sparks.emit({ x: X, y: Y, z: Z, vy: -4, life: 0.5, s0: 0.8, s1: 0.2, frame: 1, r: 1, g: 0.6, b: 0.25, gravity: 20 }); }
        if (Math.random() < dt * 7 * reveal) { W.set((Math.random() - 0.5) * 7 + 2, 24.5 + Math.random() * 4, -1.5).applyQuaternion(f.quat); sparks.emit({ x: W.x, y: W.y, z: W.z, life: 0.6, s0: 0.6 + Math.random() * 1.8, s1: 0.2, frame: 1, r: 1, g: 0.88, b: 0.55, a: 0.9 }); }
        snow.opacity = sparks.opacity = reveal; snow.update(dt); sparks.update(dt);
      },
      dispose() { for (const g of [head, torso, air]) g.traverse((o) => { const w = o as THREE.Mesh; w.geometry?.dispose(); (w.material as THREE.Material | undefined)?.dispose(); }); for (const x of [sheet, sliceT, knit, flakeT]) x.dispose(); paint.dispose(); room.dispose(); },
    };
  },
};
/** A walnut: two halves, a seam, wrinkles. */
function roughNut() { const g = ball(1, 3), a = g.attributes.position, v = V(); for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i); const s = 1 + 0.10 * noise3(v.x * 3.1, v.y * 3.1, v.z * 3.1) + 0.08 * Math.exp(-((v.x / 0.10) ** 2)); a.setXYZ(i, v.x * s * 0.92, v.y * s * 1.08, v.z * s * 0.92); } g.computeVertexNormals(); return g; }
/** Joins plain grids (position, normal, uv) into one. */
function merge3(list: THREE.BufferGeometry[]) {
  const g = new THREE.BufferGeometry(), idx: number[] = []; let base = 0; for (const x of list) { for (const i of x.index!.array) idx.push(base + i); base += x.attributes.position.count; }
  for (const [k, n] of [['position', 3], ['normal', 3]] as const) g.setAttribute(k, new THREE.Float32BufferAttribute(list.flatMap((x) => Array.from(x.attributes[k].array)), n)); g.setIndex(idx); return g;
}
export default def;
