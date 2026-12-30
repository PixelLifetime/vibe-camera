import { THREE, V, mat, ball, put, canvasTexture, patch, Particles, FacePaint, Overlay, Spring, Wobble, mark, pop, clamp01, damp, lerp, smooth01, TAU, type VibeDef } from '../kit/index.ts';

/** One More Breath: a balloon artist's crown with a nervous balloon dog on top, and a balloon at your lips that grows with every breath. */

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
/** Tube round a path: `path(k, o)` for k = 0..1, radius(k); used for every long balloon. `up` steers the frame. */
const tube = (path: (k: number, o: THREE.Vector3) => void, radius: (k: number) => number, nu: number, nv: number, up = V(0, 1, 0)) => {
  const c = V(), q = V(), T = V(), A = V(), B = V(); let last = -1;
  return grid(nv, nu, (u, w, o) => { if (w !== last) { last = w; path(Math.min(1, w + 0.004), q); path(Math.max(0, w - 0.004), T); T.subVectors(q, T).normalize(); path(w, c); A.crossVectors(up, T).normalize(); B.crossVectors(T, A); } const a = u * TAU, r = radius(w); o.copy(c).addScaledVector(A, Math.cos(a) * r).addScaledVector(B, Math.sin(a) * r); }, true);
};
/** How a blown-up segment swells between two twists. */
const swell = (k: number, r: number, end = 0.16) => { const t = Math.abs(k * 2 - 1); return r * Math.max(end, Math.pow(Math.max(0, 1 - Math.pow(t, 3.4)), 0.5)); };
/** Many balloons in one draw call: colour, roughness, how thin the rubber is, and a joint that may move. */
class Bag {
  private pos: number[] = []; private nor: number[] = []; private col: number[] = []; private aux: number[] = []; private idx: number[] = [];
  add(g: THREE.BufferGeometry, ink: Ink, joint = 0, rough = 0.12, thin = 1) {
    const P = g.attributes.position.array, N = g.attributes.normal.array, U = g.attributes.uv?.array, I = g.index?.array, base = this.pos.length / 3, n = P.length / 3, p = V(), m = V(), c = new THREE.Color(), fn = typeof ink === 'function' ? ink : null;
    if (!fn) c.set(ink as THREE.ColorRepresentation);
    for (let i = 0, k = 0; i < n; i++, k += 3) {
      if (fn) fn(c, U ? U[i * 2] : 0, U ? U[i * 2 + 1] : 0, p.set(P[k], P[k + 1], P[k + 2]), m.set(N[k], N[k + 1], N[k + 2]));
      this.pos.push(P[k], P[k + 1], P[k + 2]); this.nor.push(N[k], N[k + 1], N[k + 2]); this.col.push(c.r, c.g, c.b); this.aux.push(joint, rough, thin);
    }
    if (I) for (let i = 0; i < I.length; i++) this.idx.push(base + I[i]); else for (let i = 0; i < n; i++) this.idx.push(base + i);
    g.dispose(); return this;
  }
  mesh(joints: THREE.Object3D[]) {
    const g = new THREE.BufferGeometry(), f = (a: number[]) => new THREE.Float32BufferAttribute(a, 3);
    g.setAttribute('position', f(this.pos)); g.setAttribute('normal', f(this.nor)); g.setAttribute('color', f(this.col)); g.setAttribute('aux', f(this.aux)); g.setIndex(this.idx);
    const m = patch(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: true, envMapIntensity: 1.35 }), 'latex' + joints.length, (s) => {
      s.uniforms.uJ = { value: joints.map((j) => j.matrixWorld) };
      s.vertexShader = `attribute vec3 aux; varying vec2 vRM; uniform mat4 uJ[${joints.length}];\n` + s.vertexShader.replace('#include <beginnormal_vertex>', 'mat4 jm=uJ[int(aux.x+0.5)]; vec3 objectNormal=mat3(jm)*normal;').replace('#include <begin_vertex>', 'vec3 transformed=(jm*vec4(position,1.0)).xyz; vRM=aux.yz;');
      s.fragmentShader = 'varying vec2 vRM;\n' + s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor=vRM.x;').replace('#include <opaque_fragment>', LATEX('vRM.y', 'mix(0.74,0.93,smoothstep(0.45,0.8,diffuseColor.g))') + '\n#include <opaque_fragment>');
    });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; return mesh;
  }
}
/** Blown-up rubber: thin and light in the middle, deep in colour at the edge, and a glow where the light leaves it again. */
const LATEX = (thin: string, clear: string) => `float th=${thin}; float nv=abs(dot(normalize(vViewPosition),normal)),fr=pow(1.0-nv,1.7); vec3 skyc=hemisphereLights[0].skyColor;
  float out1=pow(clamp(dot(normal,normalize(vec3(0.30,-0.72,0.62))),0.0,1.0),4.0); float gl2=smoothstep(0.90,0.985,dot(normal,normalize(vec3(0.42,-0.50,0.76))));
  outgoingLight=mix(outgoingLight,outgoingLight*mix(vec3(1.0),diffuseColor.rgb*0.9+0.12,fr*0.75)+diffuseColor.rgb*skyc*(0.12+0.42*out1)+(diffuseColor.rgb*0.6+0.4)*skyc*gl2*0.20,th);
  diffuseColor.a=mix(1.0,clamp(mix(${clear},1.0,smoothstep(0.02,0.75,fr))+luminance(totalSpecular)*1.2,0.0,1.0),th);`;
/** Confetti, a puff of air, curved squeak lines, a drop of sweat. */
const airPic = () => canvasTexture(256, 256, (c) => {
  c.fillStyle = '#fff'; c.beginPath(); c.roundRect(20, 34, 88, 60, 8); c.fill(); c.fillStyle = 'rgba(0,0,0,0.12)'; c.fillRect(20, 66, 88, 28);
  const puff = (x: number, y: number, r: number, a: number) => { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(255,255,255,${a})`); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); };
  for (let i = 0; i < 18; i++) { const a = i * 2.4, r = 32 * Math.sqrt(i / 18); puff(192 + Math.cos(a) * r, 64 + Math.sin(a) * r, 26, 0.4); }
  c.lineCap = 'round'; for (const [w, s] of [[17, 'rgba(40,20,60,0.75)'], [8, '#ffffff']] as const) { c.strokeStyle = s; c.lineWidth = w; for (const r of [26, 48, 70]) { c.beginPath(); c.arc(16, 192, r, -0.62, 0.62); c.stroke(); } }
  const g = c.createLinearGradient(0, 140, 0, 244); g.addColorStop(0, '#e8f7ff'); g.addColorStop(1, '#5fb2ea'); c.fillStyle = g; c.beginPath(); c.moveTo(192, 138); c.bezierCurveTo(202, 168, 226, 184, 226, 208); c.arc(192, 208, 34, 0, Math.PI); c.bezierCurveTo(158, 184, 182, 168, 192, 138); c.fill(); c.fillStyle = 'rgba(255,255,255,0.9)'; c.beginPath(); c.ellipse(178, 206, 6, 13, 0.3, 0, TAU); c.fill();
});
/** Printed on the big balloon: dots and little stripes that stretch as it grows. */
const printPic = () => canvasTexture(512, 512, (c, w, h) => {
  c.clearRect(0, 0, w, h);
  const cols = ['#ffe14a', '#48c8ff', '#7be26a', '#ffffff']; let k = 0;
  for (let y = 0; y < 6; y++) for (let x = 0; x < 7; x++) { const X = ((x + (y % 2) * 0.5 + 0.25) / 7) * w, Y = ((y + 0.6) / 6.4) * h; c.save(); c.translate(X, Y); c.rotate((k * 1.7) % 3); c.fillStyle = cols[k % 4]; c.beginPath(); if (k % 3 === 2) c.roundRect(-19, -6, 38, 12, 6); else c.ellipse(0, 0, k % 3 ? 10 : 15, k % 3 ? 11 : 17, 0, 0, TAU); c.fill(); c.restore(); k++; }
});

const def: VibeDef = {
  id: 'balloon',
  colors: ['#f2414f', '#ffd94a'],
  create({ rnd, detail }) {
    const head = new THREE.Group(), air = new THREE.Group(), v = V(), q = V(), P = V(), S = V(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler();
    const names = ['hat', 'loop0', 'loop1', 'loop2', 'loop3', 'loop4', 'loop5', 'loop6', 'dog', 'body', 'neck', 'face', 'earL', 'earR', 'eyeL', 'eyeR', 'lidL', 'lidR', 'pawL', 'pawR', 'legL', 'legR', 'tail'];
    const J = Object.fromEntries(names.map((n) => [n, new THREE.Group()])) as Record<string, THREE.Group>, id = (n: string) => names.indexOf(n), rootJ = new THREE.Group();
    rootJ.add(J.hat); J.hat.add(...names.slice(1, 9).map((n) => J[n])); J.dog.add(J.body, J.legL, J.legR); J.body.add(J.neck, J.pawL, J.pawR, J.tail); J.neck.add(J.face); J.face.add(J.earL, J.earR, J.eyeL, J.eyeR, J.lidL, J.lidR);
    const bag = new Bag(), red = C('#f5313f'), sun = C('#ffd422'), blue = C('#1d8bff'), green = C('#3fcf4a'), pink = C('#ff5fa8'), violet = C('#8a4bf0'), orange = C('#ff7a1a');
    /** Rubber is thicker, so darker, close to a twist or knot. */
    const rubber = (c0: THREE.Color): Ink => (c, _u, w) => { const e = Math.min(w, 1 - w); c.copy(c0).multiplyScalar(lerp(0.62, 1, smooth01(e / 0.10))); };
    const link = (a: THREE.Vector3, b: THREE.Vector3, r: number, col: THREE.Color, joint: number, nu = 10, nv = 11, bend?: THREE.Vector3) => bag.add(tube((k, o) => { o.lerpVectors(a, b, k); if (bend) o.addScaledVector(bend, Math.sin(k * Math.PI)); }, (k) => swell(k, r), nu, nv, Math.abs(b.y - a.y) > Math.hypot(b.x - a.x, b.z - a.z) ? V(0, 0, 1) : V(0, 1, 0)), rubber(col), joint);

    // --- headband: two long balloons wound round each other
    const bandY = (a: number) => lerp(3.9, 7.9, 0.5 + 0.5 * Math.cos(a)), ring = (a: number, out: number, up: number, o: THREE.Vector3) => { const z = Math.cos(a); return o.set(Math.sin(a) * (10.0 + out), bandY(a) + up, z * ((z > 0 ? 8.7 : 11.4) + out) - 3); };
    for (const [s, col] of [[0, red], [1, sun]] as const) bag.add(tube((k, o) => { const a = k * TAU - Math.PI, f = a * 8 + s * Math.PI; ring(a, Math.cos(f) * 1.02, Math.sin(f) * 1.02, o); }, () => 1.16, 104, 10), (c, u, w) => { c.copy(col).multiplyScalar(0.86 + 0.14 * Math.cos((w * 8 + s * 0.5) * TAU)); void u; }, 0);
    // --- crown: seven upright loops
    const loops = [[0, 5.0, 2.2], [0.80, 6.6, 2.5], [-0.80, 6.6, 2.5], [1.62, 7.8, 2.8], [-1.62, 7.8, 2.8], [2.5, 8.4, 3.0], [-2.5, 8.4, 3.0]], lc = [blue, green, pink, orange, violet, pink, green];
    loops.forEach(([a, h, w], i) => {
      ring(a, -0.2, 1.2, P); const j = J['loop' + i]; j.position.copy(P); j.rotation.set(0, a, 0);
      bag.add(tube((k, o) => { const f = k * TAU, t = (1 - Math.cos(f)) / 2; o.set(w * Math.sin(f) * Math.pow(t, 0.28) * 0.98, h * Math.pow(t, 0.9), 0.42 * Math.sin(f) + h * 0.10 * t); }, (k) => lerp(0.42, 0.98, Math.pow(Math.sin(Math.PI * clamp01(k)), 0.45)), 24, 9, V(0, 0, 1)), rubber(lc[i]), id('loop' + i));
      bag.add(put(ball(0.55, 2), P.x, P.y - 0.2, P.z), lc[i], 0);
    });
    // --- a bridge over the crown of the head for the dog to stand on: two arcs of three bubbles each
    for (const [a0, col] of [[1.75, blue], [0.1, sun]] as const) for (let i = 0; i < 4; i++) {
      const at = (k: number, o: THREE.Vector3) => { const t = (k * 2 - 1) * 1.36, r = Math.sin(t); ring(a0, 0, 0, P); return o.set(P.x * r * 0.97, 5.6 + 9.6 * Math.cos(t) ** 0.8, (P.z + 3) * r * 0.97 - 3); };
      bag.add(tube((k, o) => at((i + k) / 4, o), (k) => swell(k, 1.12, 0.3), 9, 8, V(a0 > 1 ? 0 : 1, 0, a0 > 1 ? 1 : 0)), rubber(col), 0);
    }

    // --- the dog. It looks along +z of its own frame; feet at y = 0
    const dc = orange, d2 = C('#ff9a3c'); J.body.position.set(0, 3.5, -2.5);
    link(V(0, 0, 0), V(0, 0.15, 5.4), 1.42, dc, id('body'), 16, 14); J.neck.position.set(0, 0.35, 5.4); link(V(0, 0, 0), V(0, 2.7, 0.75), 1.0, dc, id('neck'), 12, 12); J.face.position.set(0, 2.7, 0.75);
    link(V(0, 0, 0), V(0, 0.05, 3.5), 1.18, d2, id('face'), 14, 13); bag.add(put(ball(1, 3), 0, 0.42, 3.42, 0, 0, 0, [0.58, 0.46, 0.44]), '#2b1530', id('face'), 0.08, 0).add(put(ball(0.14, 1), 0.18, 0.66, 3.72), '#ffffff', id('face'), 0.1, 0);
    for (const [n, s] of [['L', 1], ['R', -1]] as const) {
      J['ear' + n].position.set(s * 0.45, 0.75, -0.1); link(V(0, 0, 0), V(s * 1.05, 2.9, -0.5), 0.82, dc, id('ear' + n), 12, 11, V(s * 0.3, 0, 0));
      // big eyes, like stickers on the rubber, with lids that can close
      J['eye' + n].position.set(s * 0.74, 1.28, 1.05); J['lid' + n].position.copy(J['eye' + n].position);
      bag.add(put(ball(1, 4), 0, 0, 0, 0, 0, 0, [0.92, 0.96, 0.84]), '#ffffff', id('eye' + n), 0.12, 0).add(put(ball(1, 3), 0, 0, 0.70, 0, 0, 0, [0.48, 0.54, 0.2]), '#22122c', id('eye' + n), 0.06, 0).add(put(ball(0.16, 1), 0.17, 0.24, 0.87), '#ffffff', id('eye' + n), 0.1, 0);
      bag.add(grid(14, 6, (u, w, o) => { const a = u * Math.PI, b = w * Math.PI * 0.5; o.set(Math.cos(a) * 1.02, Math.sin(a) * Math.cos(b) * 1.06, Math.sin(a) * Math.sin(b) * 1.04); }), (c, _u, w) => { c.copy(dc).multiplyScalar(w > 0.85 ? 0.45 : 0.95); }, id('lid' + n), 0.2, 0);
      J['paw' + n].position.set(s * 0.62, -0.25, 5.0); link(V(0, 0, 0), V(s * 0.25, -3.25, 0.1), 0.98, dc, id('paw' + n), 12, 11); J['leg' + n].position.set(s * 0.62, 3.3, -2.4); link(V(0, 0, 0), V(s * 0.25, -3.25, -0.1), 1.02, dc, id('leg' + n), 12, 11);
    }
    J.tail.position.set(0, 0.35, -0.1); link(V(0, 0, 0), V(0, 3.6, -1.7), 0.72, dc, id('tail'), 14, 10, V(0, -0.1, -0.7)); bag.add(put(ball(1, 2), 0, 3.95, -1.86, -0.4, 0, 0, [0.24, 0.5, 0.24]), '#c94f08', id('tail'), 0.3, 0);
    // a small bow round its neck
    for (const s of [-1, 1]) bag.add(put(ball(1, 3), s * 0.95, 0.55, 1.05, 0.2, 0, s * 0.35, [0.85, 0.55, 0.4]), blue, id('neck'), 0.15); bag.add(put(ball(0.36, 2), 0, 0.5, 1.25), blue, id('neck'), 0.15);
    const hat = bag.mesh(names.map((n) => J[n])); hat.renderOrder = 6; head.add(hat);

    // --- the big one: unit balloon with its lips at the origin, growing along +y
    const print = pic('print', printPic), prof = (k: number) => { const t = k * Math.PI; return [Math.sin(t) * (1 + 0.13 * Math.cos(t)) * lerp(1, 1, k) * (k < 0.16 ? lerp(0.22, 1, smooth01(k / 0.16)) : 1), 1.06 - Math.cos(t) * 1.06 + (k < 0.16 ? -0.06 * (1 - k / 0.16) : 0)] as const; };
    const bigG = grid(34, 26, (u, w, o) => { const a = -u * TAU, [r, y] = prof(w); o.set(Math.sin(a) * r, y, Math.cos(a) * r); }, true), uWob = { value: new THREE.Vector4() }, uThin = { value: 0 };
    const bigM = patch(new THREE.MeshStandardMaterial({ color: '#ff2438', map: print, roughness: 0.07, envMapIntensity: 1.6, side: THREE.DoubleSide, transparent: true }), 'bigone', (s) => {
      Object.assign(s.uniforms, { uWob, uThin }); s.vertexShader = 'uniform vec4 uWob; varying float vY;\n' + s.vertexShader.replace('#include <begin_vertex>', `vec3 transformed=position; vY=position.y*0.47; float an=atan(position.x,position.z); float bell=sin(clamp(vY,0.0,1.0)*3.1416); transformed.xz*=1.0+uWob.x*bell+uWob.y*0.035*sin(an*3.0+uWob.z*38.0)*bell+uWob.y*0.02*sin(position.y*9.0-uWob.z*46.0); transformed.y*=1.0-uWob.x*0.8; transformed.x+=uWob.w*vY*vY;`);
      s.fragmentShader = 'uniform float uThin; varying float vY;\n' + s.fragmentShader
        .replace('#include <map_fragment>', `vec4 pr=texture2D(map,vMapUv); float ink=smoothstep(0.35,0.75,pr.a); pr.rgb/=max(pr.a,0.02); vec3 base=mix(diffuseColor.rgb,vec3(1.0,0.22,0.30),uThin*0.4); base*=mix(0.5,1.0,smoothstep(0.0,0.14,vY)); diffuseColor.rgb=mix(base,pr.rgb,ink*0.92);`)
        .replace('#include <opaque_fragment>', LATEX('1.0', 'mix(0.84,0.58,uThin)') + '\ndiffuseColor.a=max(diffuseColor.a,ink*0.94);\n#include <opaque_fragment>');
    });
    const big = new THREE.Group(), bigMesh = new THREE.Mesh(bigG, bigM); bigMesh.frustumCulled = false; bigMesh.renderOrder = 30; big.add(bigMesh); air.add(big);
    // the rolled lip and the short neck keep their size
    const neckB = new Bag().add(grid(16, 8, (u, w, o) => { const a = -u * TAU, r = [0.62, 0.78, 0.62, 0.44, 0.40, 0.42, 0.50, 0.62, 0.80][Math.round(w * 8)], y = [0, 0.05, 0.22, 0.3, 0.6, 0.9, 1.1, 1.3, 1.5][Math.round(w * 8)]; o.set(Math.sin(a) * r, y, Math.cos(a) * r); }, true), (c, _u, w) => { c.copy(C('#d3152a')).lerp(C('#8f0c1c'), w < 0.3 ? 0.35 : 0); }, 0, 0.2, 0.4), nj = new THREE.Group(), neckM = neckB.mesh([nj]); neckM.renderOrder = 29; big.add(neckM);

    // --- three balloons on strings behind the person, paper streamers from above
    const farC = [blue, sun, green, violet, pink], FN = 5, far = new THREE.InstancedMesh(grid(16, 11, (u, w, o) => { const a = -u * TAU, [r, y] = prof(w); o.set(Math.sin(a) * r, y, Math.cos(a) * r); }, true), patch(new THREE.MeshStandardMaterial({ roughness: 0.1, envMapIntensity: 1.4 }), 'farlatex', (s) => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', LATEX('1.0', '1.0') + '\n#include <opaque_fragment>'); }), FN), strings = new THREE.InstancedMesh(tube((k, o) => o.set(0.5 * Math.sin(k * 9) * k, -k * 26, 0), () => 0.055, 16, 3, V(0, 0, 1)), mat.std({ color: '#fff4dc', roughness: 0.7 }), FN); far.frustumCulled = strings.frustumCulled = false; for (let i = 0; i < FN; i++) far.setColorAt(i, farC[i]); air.add(far, strings);
    const uStr = { value: V() }, paperM = patch(mat.std({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide }), 'streamer', (s) => { s.uniforms.uStr = uStr; s.vertexShader = 'uniform vec3 uStr;\n' + s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed=position; float dn=-position.y; transformed.y*=uStr.y; transformed.x+=sin(uStr.x*1.4+dn*0.16+position.z)*dn*0.035+uStr.z*dn*0.03; transformed.z+=sin(uStr.x*1.1+dn*0.2)*dn*0.02;'); });
    const papers: THREE.Mesh[] = []; for (const s of [-1, 1]) { const g = [0, 1].map((i) => { const turns = 6 + i * 2, len = 15 + i * 5, r = 1.0 - i * 0.2, col = [[pink, sun], [blue, green]][s > 0 ? 1 : 0][i], x0 = i * 3.3 * -s; const b = grid(1, 84, (u, w, o) => { const a = w * turns * TAU + i * 2; o.set(x0 + Math.sin(a) * r * (0.5 + 0.8 * w), -w * len + (u - 0.5) * 0.95, Math.cos(a) * r * (0.5 + 0.8 * w)); }); const n = b.attributes.position.count, c = new Float32Array(n * 3); for (let k = 0; k < n; k++) { const sh = 0.8 + 0.25 * Math.sin((Math.floor(k / 2) / 84) * turns * TAU + i * 2); c.set([col.r * sh, col.g * sh, col.b * sh], k * 3); } b.setAttribute('color', new THREE.BufferAttribute(c, 3)); return b; });
      for (const b of g) { const m = new THREE.Mesh(b, paperM); m.frustumCulled = false; m.userData = { s }; papers.push(m); air.add(m); } }

    const party = new Particles({ max: 170, map: pic('air', airPic), cols: 2, rows: 2, fadeIn: 0.05, fadeOut: 0.25, renderOrder: 55 }); air.add(party.mesh);
    const paperCol = [[1, 0.28, 0.33], [1, 0.82, 0.2], [0.2, 0.62, 1], [0.35, 0.85, 0.4], [1, 0.45, 0.72], [0.6, 0.38, 0.98]], conf = () => { const c = paperCol[Math.floor(Math.random() * 6)]; return { r: c[0], g: c[1], b: c[2] }; };

    // --- cheeks: a warm flush and a sprinkle of painted confetti
    const paint = new FacePaint(), mk = paint.make; { const y1 = paint.at(10)[1], y0 = paint.at(9)[1], yc = lerp(y0, y1, 0.42), g = paint.fx.createLinearGradient(0, yc - 60, 0, yc + 95); g.addColorStop(0, 'rgb(0,0,0)'); g.addColorStop(0.35, 'rgb(0,120,0)'); g.addColorStop(1, 'rgb(0,0,0)'); paint.fx.fillStyle = g; paint.fx.fillRect(0, yc - 60, 1024, 155); }
    for (const [i, s] of [[425, 1], [205, -1]] as const) { const [x, y] = paint.at(i), p = new Path2D(); p.ellipse(x + s * 24, y - 34, 62, 46, s * -0.3, 0, TAU); paint.soft(mk, p, 'rgba(245,96,96,0.30)', 32);
      const dots = [[58, -66, 12, 0], [88, -92, 9, 2], [96, -52, 8, 1], [66, -112, 7, 3], [118, -78, 6, 4], [40, -92, 6, 5], [84, -20, 6, 2], [112, -118, 5, 0]]; for (const [dx, dy, r, c] of dots) { const X = x + s * dx, Y = y + dy, k = paperCol[c]; mk.save(); mk.translate(X, Y); mk.rotate(dx); mk.fillStyle = `rgba(${k.map((z) => Math.round(z * 255)).join(',')},0.94)`; mk.beginPath(); if (c % 2) mk.roundRect(-r * 1.3, -r * 0.6, r * 2.6, r * 1.2, r * 0.4); else mk.arc(0, 0, r, 0, TAU); mk.fill(); mk.restore(); } }

    // --- birthday light: big soft spots of colour, warm from above
    const uPop = { value: 0 }, glow = new Overlay(`float near=0.35+0.65*smoothstep(0.075,0.125,uFaceR); float farf=smoothstep(uFaceR*0.95,uFaceR*3.1,length(p*vec2(1.1,0.82))); vec2 q=vec2(uv.x*uAspect,uv.y); vec3 L=vec3(0.0);
      for(int i=0;i<2;i++){ float k=float(i); vec2 g=q*(3.0+k*2.4)+vec2(uTime*0.03*(k-0.5),-uTime*0.05*(k+1.0)); vec2 c=floor(g),r=fract(g)-0.5; float h=hash21(c+k*13.0),h2=fract(h*37.7); vec2 o=(vec2(h2,fract(h*19.1))-0.5)*0.4; float R=0.14+0.16*fract(h*5.3),d=length(r-o); vec3 cc=0.55+0.45*cos(6.2832*(h2+vec3(0.0,0.33,0.67))); L+=mix(cc,vec3(1.0,0.86,0.6),0.35)*smoothstep(R,R-0.06,d)*step(0.45,h)*(0.24+0.13*sin(uTime*(0.7+h)+h*30.0)+0.14*uBeat); }
      L*=farf*near*smoothstep(-uFaceR,uFaceR*0.8,p.y); L+=vec3(1.0,0.66,0.34)*0.12*farf*smoothstep(0.3,1.1,uv.y)*near+vec3(1.0,0.95,0.85)*uPop*0.5;
      float dk=0.46*farf*near*mix(0.45,1.0,smoothstep(-uFaceR*2.0,uFaceR,p.y)); a=max(dk,0.02)*uAmount; col=(vec3(0.17,0.07,0.24)*dk+L)*uAmount/a;`, { uniforms: { uPop }, head: 'uniform float uPop;' });
    glow.material.transparent = false; glow.mesh.renderOrder = -70; const aspect = glow.material.uniforms.uAspect as THREE.IUniform<number>;

    const sway = new Wobble(1.7, 0.28, 0.9), size = new Spring(0.2, 3.4, 0.32), bulge = new Spring(0, 4.2, 0.2), hang = new Spring(0, 1.4, 0.3), wag = new Spring(0, 3, 0.4), leap = new Spring(0, 2.6, 0.3), sit = new Spring(0, 1.9, 0.5), up = V(0, 1, 0), dir = V(0.80, -0.60, 0.16).normalize(), vel = V(), was = V(), Q2 = new THREE.Quaternion(), flightQ = new THREE.Quaternion();
    let fill = 0.32, mode = 0, clock = 0, last = -1, hold = 0, R0 = 1, thrill = 0, blinkAt = 2, lookX = 0, lookY = 0, blow = 0, pops = 0; const from = V(), at = V();
    /** The way round the head that a let-go balloon takes: two big loops with small curls. */
    const route = (k: number, o: THREE.Vector3) => { const a = -0.5 + k * TAU * 1.75, curl = k * TAU * 6.5, r = lerp(11, 13.6, k), c = 3.4 * Math.sin(Math.min(1, k * 2.2) * Math.PI * 0.5); o.set(Math.cos(a) * r + Math.cos(curl) * c * 0.8, 5 + Math.sin(a) * 13.5 + Math.sin(curl) * c, 3.5 - 7 * Math.sin(a * 0.5) ** 2 + 2.5 * Math.sin(curl)); return o.lerp(from, Math.pow(1 - clamp01(k * 5), 2)); };
    return {
      head, air, paint, overlays: [glow],
      grade: { exposure: 0.96, contrast: 1.05, saturation: 1.12, shadows: '#3a1c50', highlights: '#fff0cc', toning: 0.2, vignette: 0.35, vignetteColor: '#2a1030', bloom: 0.25 },
      update(f, dt, t, reveal, beat) {
        const x = f.expr; if (t <= dt * 1.5) { fill = 0.32; size.x = 0; size.v = 0; mode = 0; clock = hold = thrill = 0; last = -1; party.list.length = 0; }
        sway.step(f, dt); clock += dt; const nb = Math.floor(beat.pos), hit = nb !== last; last = nb; const d = Math.max(20, -f.pos.z), hw = 0.6128 * d * Math.min(1, aspect.value), topY = (0.6128 * d) / Math.max(1, aspect.value) - f.pos.y;
        mark(f, v, 13, 14); v.z += 0.15; const lips = P.copy(v).applyQuaternion(f.quat).clone();

        // --- breath by breath
        const puff = Math.max(x.kiss, x.cheekPuff * 1.2); blow = damp(blow, mode === 0 && puff > 0.32 && x.mouthOpen < 0.45 ? 1 : 0, 12, dt);
        if (mode === 0 && reveal > 0.95) {
          if (hit) { const b = blow > 0.5 ? 0.17 : fill < 0.55 ? 0.03 : 0; if (b && fill < 1.04) { fill += b; bulge.kick(b > 0.1 ? 3.4 : 1.2); if (b > 0.1) { leap.kick(4); q.copy(dir).applyQuaternion(f.quat); const r = lerp(1.5, 6.2, Math.pow(clamp01(fill), 0.75)); for (const s of [0, 1]) party.emit({ x: lips.x + q.x * r + r * (s ? 1.15 : -0.2), y: lips.y + q.y * r + r * (s ? 0.2 : -1.25), z: lips.z + 4, vx: s ? 5 : -1, vy: s ? 1 : -5, life: 0.4, s0: 2.6, s1: 3.6, frame: 2, rot: s ? 0 : 1.75 }); } } }
          if (blow > 0.5) fill = Math.min(1.05, fill + dt * 0.10); hold = fill > 1 && blow > 0.5 ? hold + dt : Math.max(0, hold - dt);
          const go = x.mouthOpen > 0.5, burst = (go && fill > 0.93) || hold > 1.5;
          if (go || burst) { q.copy(dir).applyQuaternion(f.quat); R0 = lerp(1.5, 6.2, Math.pow(clamp01(fill), 0.75)); from.copy(lips).addScaledVector(q, 0.5); clock = 0; hold = 0;
            if (burst) { mode = 2; pops = 1; leap.kick(26); from.copy(lips).addScaledVector(q, R0 + 1); for (let i = 0; i < 90 * detail; i++) { const a = Math.random() * TAU, e = Math.random() * 2 - 1, c = Math.sqrt(1 - e * e), sp = 16 + Math.random() * 44, big2 = i % 9 === 0; const k = big2 ? { r: 1, g: 0.2, b: 0.26 } : conf(); party.emit({ x: from.x + Math.cos(a) * c * R0 * 0.8, y: from.y + e * R0 * 0.8, z: from.z + Math.sin(a) * c * R0 * 0.6, vx: Math.cos(a) * c * sp, vy: e * sp + 16, vz: Math.sin(a) * c * sp * 0.4, gravity: 34, drag: 1.5, sway: 8, tumble: 0.9, life: 1.5 + Math.random() * 1.3, s0: big2 ? 2.8 : 1.1 + Math.random() * 0.9, frame: 0, rot: Math.random() * 6, vr: Math.random() * 10 - 5, ...k }); } }
            else { mode = 1; leap.kick(12); } }
        }
        if (mode && clock > (mode === 1 ? 1.95 : 1.1)) { mode = 0; fill = 0.16; size.x = 0; size.v = 0; bulge.kick(2); }
        pops = damp(pops, 0, 8, dt); uPop.value = pops;

        // --- where the big one is
        const near = smooth01((fill - 0.62) / 0.32), R = lerp(1.5, 6.2, Math.pow(clamp01(fill), 0.75)), bg = pop(reveal, 0.55, 0.4, 1.6);
        if (mode === 0) {
          const r = size.step(R * (1 + 0.012 * Math.sin(t * 2.2)), dt), b = bulge.step(0, dt), h = hang.step(-f.vel.x * 0.006 - f.yaw * 0.15, dt); q.copy(dir); q.y -= 0.35 * (1 - clamp01(fill * 2)); q.applyQuaternion(Q.identity().slerp(f.quat, 0.8)); q.x += h; q.normalize(); big.position.copy(lips); big.quaternion.setFromUnitVectors(up, q);
          neckM.scale.setScalar(Math.max(0.0001, bg)); bigMesh.position.set(0, 0.9 * bg, 0); bigMesh.scale.setScalar(Math.max(0.0001, r * bg)); uWob.value.set(Math.max(-0.2, Math.min(0.2, b * 0.05)) - 0.10 * (1 - clamp01(fill * 2.2)), near * (0.6 + 0.6 * blow) + clamp01(Math.abs(b) * 0.12), t % 50, 0); was.copy(lips); big.visible = reveal > 0.5;
        } else if (mode === 1) {
          const k = clamp01(clock / 1.85), e = 1 - Math.pow(1 - k, 1.35); route(e, at); vel.subVectors(at, was); if (vel.lengthSq() > 1e-5) { flightQ.setFromUnitVectors(up, vel.normalize()); big.quaternion.slerp(flightQ, 1 - Math.exp(-22 * dt)); } was.copy(at); big.position.copy(at);
          const r = R0 * Math.max(0, Math.pow(1 - k, 0.62)) * (1 - 0.35 * k); neckM.scale.setScalar(1); bigMesh.position.set(0, 0.9, 0); bigMesh.scale.set(r, r * (1 + 0.25 * k), r).addScalar(0.25); uWob.value.set(-0.10, 1.6 * (1 - k * 0.5), t % 50, 0.6 * Math.sin(t * 40)); big.visible = k < 0.995 && reveal > 0.3; size.x = 0;
          if (k < 0.95) party.stream(46 * detail, dt, () => ({ x: at.x - vel.x * 1.2 + Math.random() - 0.5, y: at.y - vel.y * 1.2 + Math.random() - 0.5, z: at.z - 1, vx: -vel.x * 14, vy: -vel.y * 14, drag: 2, life: 0.55 + Math.random() * 0.25, s0: 1.2, s1: 3.6, frame: 1, a: 0.55, rot: Math.random() * 6 })); if (f.on.mouthOpen || Math.random() < dt * 14) party.emit({ x: at.x, y: at.y, z: at.z, vx: (Math.random() - 0.5) * 14, vy: 6, gravity: 30, life: 1.5, s0: 1.3, frame: 0, tumble: 0.9, rot: Math.random() * 6, vr: 5, ...conf() });
        } else big.visible = false;
        if (reveal < 0.99 && mode) big.scale.setScalar(Math.max(0.0001, reveal)); else big.scale.setScalar(1);
        uThin.value = clamp01((fill - 0.2) / 0.8) * (mode === 0 ? 1 : 0.4);

        // --- the crown is wound on: band, loops one by one, the dog last
        const ph = pop(reveal, 0, 0.35, 1.2); hat.visible = reveal > 0.004; J.hat.scale.set(lerp(0.75, 1, clamp01(ph)) + Math.max(0, ph - 1) * 0.3, clamp01(ph), lerp(0.75, 1, clamp01(ph))); J.hat.position.y = (1 - clamp01(ph)) * 7; J.hat.rotation.set(sway.rx * 0.04, 0, sway.rz * 0.04);
        loops.forEach(([a], i) => { const g = J['loop' + i], k = pop(reveal, 0.16 + i * 0.05, 0.34, 2.2), b = beat.pulse * 0.05; g.scale.set(k * (1 - b * 0.5), k * (1 + b), k); g.rotation.set(sway.rx * 0.8 * Math.cos(a) + sway.rz * 0.8 * Math.sin(a) + 0.05 * Math.sin(t * 1.7 + i * 1.3) + pops * 0.2 * Math.sin(t * 60 + i), a, sway.rz * 0.5 * Math.cos(a)); });

        // --- the dog: the fuller the balloon, the less it wants to see
        thrill = damp(thrill, mode === 0 ? smooth01((fill - 0.45) / 0.42) : mode === 1 ? 0.25 : 0.9, 5, dt); const scared = smooth01((thrill - 0.55) / 0.4), si = sit.step(Math.max(scared, x.frown * 0.6 + x.browDown * 0.4 > 0.6 ? 0.8 : 0), dt), le = leap.step(0, dt), wg = wag.step(clamp01(x.smile * 1.4 - 0.2) * (1 - scared * 0.7) + 0.12, dt), shiver = thrill * thrill * 0.05, dogK = pop(reveal, 0.52, 0.42, 1.8), bob = beat.pulse * (1 - scared) * 0.35;
        J.dog.scale.setScalar(lerp(1.0, 1.24, clamp01((topY - 25) / 5)) * Math.max(0.0001, dogK)); J.dog.position.set(-1.7 + shiver * 3 * Math.sin(t * 71), 15.0 + Math.max(0, le) * 0.9 + (1 - clamp01(dogK)) * 6 + sway.rx * -1.5, -3.6); J.dog.rotation.set(shiver * Math.sin(t * 57), 0.40 + 0.10 * Math.sin(t * 0.7) + 0.25 * (mode === 1 ? Math.sin(t * 3) : 0), sway.rz * 0.35);
        J.body.rotation.set(-0.92 * si + 0.03 * Math.sin(t * 2.4), 0, 0); J.body.position.y = 3.5 - 2.0 * si - bob * 0.5; for (const [n, s] of [['L', 1], ['R', -1]] as const) { J['leg' + n].rotation.set(-1.25 * si, 0, s * (0.10 + 0.25 * si)); J['leg' + n].position.y = 3.3 - 2.1 * si - bob * 0.5; J['leg' + n].scale.y = 1 - bob * 0.14 * (1 - si); J['paw' + n].scale.y = 1 - bob * 0.14 * (1 - si); }
        // paws go up over the eyes; now and then one of them peeks
        const peek = Math.max(0, Math.sin(t * 0.9)) ** 6 * 0.5; for (const [n, s] of [['L', 1], ['R', -1]] as const) { const c = clamp01(si * 1.15 - 0.1) * (s > 0 ? 1 : 1 - peek); J['paw' + n].rotation.set(lerp(0, -1.72, c), 0, s * lerp(0.06, 0.04, c)); J['paw' + n].position.set(s * lerp(0.62, 0.86, c), lerp(-0.25, -0.5, c), lerp(5.0, 6.5, c)); J['paw' + n].scale.y *= lerp(1, 1.42, c); }
        q.copy(big.position).sub(lips); lookX = damp(lookX, mode === 1 ? clamp01(0.5 + at.x / 26) * 2 - 1 : lerp(-0.75, 0.6, Math.max(blow, thrill, smooth01(Math.sin(t * 0.8) * 2 - 0.8))), 7, dt); lookY = damp(lookY, mode === 1 ? clamp01(0.5 + (at.y - 18) / 26) * 2 - 1 : lerp(-0.15, -0.8, Math.max(blow, thrill)), 7, dt);
        J.neck.rotation.set(0.75 * si + 0.10 * Math.sin(beat.pos * Math.PI) * (1 - si) - 0.15 * x.browUp, 0.30 * lookX * (1 - si), 0); J.face.rotation.set(-lookY * 0.32 * (1 - si * 0.6) + 0.16 * si - 0.25 * x.mouthOpen * (1 - si), 0.38 * lookX * (1 - si) - 0.22 * si, 0.12 * Math.sin(t * 1.1) + (mode === 1 ? 0.2 * Math.sin(t * 9) : 0));
        blinkAt -= dt; if (blinkAt < -0.14) blinkAt = 1.2 + Math.random() * 2.4; const bl = blinkAt < 0 ? Math.sin((-blinkAt / 0.14) * Math.PI) : 0;
        for (const [n, s] of [['L', 1], ['R', -1]] as const) { const wk = x.wink > 0.4 && (x.blinkL > x.blinkR ? 1 : -1) === s ? 1 : 0; J['eye' + n].rotation.set(-lookY * 0.25, lookX * 0.3, 0); J['eye' + n].scale.setScalar(1 + 0.22 * Math.max(thrill * (1 - scared * 0.3), x.browUp, mode ? 1 : 0)); J['lid' + n].rotation.set(lerp(-0.75 - 0.4 * thrill, 1.25, Math.max(bl, wk, x.sleepy * 0.8)), 0, s * 0.25 * thrill); J['lid' + n].scale.copy(J['eye' + n].scale); J['ear' + n].rotation.set(0.25 * thrill - 0.35 * x.browUp + 0.12 * beat.pulse, 0, s * (-0.15 - 0.75 * thrill + 0.5 * x.browUp + sway.rz * 0.4 + 0.2 * wg * Math.sin(t * 13 + s))); }
        J.tail.rotation.set(0.35 * thrill, 0, Math.sin(t * lerp(6, 21, clamp01(wg))) * lerp(0.12, 0.75, clamp01(wg)) * (1 - scared * 0.8)); rootJ.updateMatrixWorld(true);
        if (thrill > 0.5 && reveal > 0.9) party.stream(5 * thrill * detail, dt, () => { q.setFromMatrixPosition(J.face.matrixWorld).applyQuaternion(f.quat); const s = Math.random() < 0.5 ? -1 : 1; return { x: q.x + s * 2, y: q.y + 1.6, z: q.z + 1, vx: s * (7 + Math.random() * 6), vy: 9 + Math.random() * 5, gravity: 52, life: 0.6, s0: 1.0, s1: 0.8, frame: 3, rot: -s * 0.7 }; });

        // --- the party behind
        for (let i = 0; i < FN; i++) { const s = i % 2 ? 1 : -1, z = -13 - i * 3.5, w = hw * ((d - z) / d), k = pop(reveal, 0.25 + i * 0.08, 0.45, 0.8), r = 3.6 + (i % 3) * 0.5; P.set(s > 0 ? w - f.pos.x - 3.4 - (i >> 1) * 3.6 : -w - f.pos.x + 3.2 + (i >> 1) * 3.4, Math.min(topY * ((d - z) / d), 40) - 14 - (i >> 1) * 5.5 - (i % 2) * 2.5 + Math.sin(t * 0.8 + i * 2) * 0.9 - 30 * (1 - Math.min(1, k)) + beat.pulse * 0.25, z); E.set(0, i, 0.10 * Math.sin(t * 0.9 + i * 1.7)); Q2.setFromEuler(E); M.compose(P, Q2, S.setScalar(r * (k > 0.01 ? 1 : 0.0001))); far.setMatrixAt(i, M); M.compose(P, Q2, S.setScalar(k > 0.01 ? 1 : 0.0001)); strings.setMatrixAt(i, M); }
        far.instanceMatrix.needsUpdate = strings.instanceMatrix.needsUpdate = true; far.visible = strings.visible = reveal > 0.22;
        uStr.value.set(t % 200, clamp01(pop(reveal, 0.2, 0.5, 0.6)), sway.rz); papers.forEach((m) => { const s = m.userData.s, z = -6, w = hw * ((d - z) / d); m.position.set(s * (w - 1.6) - f.pos.x, Math.min(topY * ((d - z) / d), 70) + 1.2, z); m.visible = reveal > 0.18; });
        if (reveal > 0.9) party.stream(5 * detail, dt, () => ({ x: (Math.random() - 0.5) * 44, y: Math.min(topY, 32) + 2, z: -12 + Math.random() * 6, vy: -7 - Math.random() * 5, life: 5, s0: 0.8 + Math.random() * 0.5, frame: 0, tumble: 0.9, sway: 6, rot: Math.random() * 6, vr: Math.random() * 6 - 3, ...conf() }));
        if (f.on.smile) for (let i = 0; i < 12 * detail; i++) { const s = i % 2 ? 1 : -1; party.emit({ x: s * 9, y: 10, z: -2, vx: s * (8 + Math.random() * 16), vy: 22 + Math.random() * 16, gravity: 40, drag: 0.8, life: 1.7, s0: 1 + Math.random() * 0.6, frame: 0, tumble: 0.9, rot: Math.random() * 6, vr: 8, ...conf() }); }
        party.opacity = clamp01(reveal * 1.5 - 0.2); party.update(dt);
      },
      dispose() { for (const g of [head, air]) g.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); (m.material as THREE.Material | undefined)?.dispose(); }); party.dispose(); paint.dispose(); glow.dispose(); },
    };
  },
};
export default def;
