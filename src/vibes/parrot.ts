import { THREE, V, mat, ball, plate, put, taperTube, noise3, canvasTexture, patch, fuzz, Particles, FacePaint, Overlay, Ribbon, Spring, Wobble, mark, pop, clamp01, damp, lerp, smooth01, TAU, type VibeDef } from '../kit/index.ts';

/** Captain Parrot: a weathered tricorn with a big plume, and a very loud parrot that repeats whatever your mouth does. */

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
/** Many small parts in one draw call; each has its own colour, roughness, metalness and joint (an Object3D that may move). */
class Bag {
  private pos: number[] = []; private nor: number[] = []; private col: number[] = []; private aux: number[] = []; private idx: number[] = [];
  add(g: THREE.BufferGeometry, ink: Ink, joint = 0, rough = 0.6, metal = 0) {
    const P = g.attributes.position.array, N = g.attributes.normal.array, U = g.attributes.uv?.array, I = g.index?.array, base = this.pos.length / 3, n = P.length / 3, p = V(), m = V(), c = new THREE.Color(), fn = typeof ink === 'function' ? ink : null;
    if (!fn) c.set(ink as THREE.ColorRepresentation);
    for (let i = 0, k = 0; i < n; i++, k += 3) {
      if (fn) fn(c, U ? U[i * 2] : 0, U ? U[i * 2 + 1] : 0, p.set(P[k], P[k + 1], P[k + 2]), m.set(N[k], N[k + 1], N[k + 2]));
      this.pos.push(P[k], P[k + 1], P[k + 2]); this.nor.push(N[k], N[k + 1], N[k + 2]); this.col.push(c.r, c.g, c.b); this.aux.push(joint, rough, metal);
    }
    if (I) for (let i = 0; i < I.length; i++) this.idx.push(base + I[i]); else for (let i = 0; i < n; i++) this.idx.push(base + i);
    return this;
  }
  mesh(joints: THREE.Object3D[], o: THREE.MeshStandardMaterialParameters = {}, soft = 0) {
    const g = new THREE.BufferGeometry(), f = (a: number[]) => new THREE.Float32BufferAttribute(a, 3);
    g.setAttribute('position', f(this.pos)); g.setAttribute('normal', f(this.nor)); g.setAttribute('color', f(this.col)); g.setAttribute('aux', f(this.aux)); g.setIndex(this.idx);
    const m = patch(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, ...o }), 'bag' + joints.length, (s) => {
      s.uniforms.uJ = { value: joints.map((j) => j.matrixWorld) };
      s.vertexShader = `attribute vec3 aux; varying vec2 vRM; uniform mat4 uJ[${joints.length}];\n` + s.vertexShader.replace('#include <beginnormal_vertex>', 'mat4 jm=uJ[int(aux.x+0.5)]; vec3 objectNormal=mat3(jm)*normal;').replace('#include <begin_vertex>', 'vec3 transformed=(jm*vec4(position,1.0)).xyz; vRM=aux.yz;');
      s.fragmentShader = 'varying vec2 vRM;\n' + s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor=vRM.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vRM.y;');
    });
    const mesh = new THREE.Mesh(g, soft ? fuzz(m, soft) : m); mesh.frustumCulled = false; return mesh;
  }
}
/** A feather lying along +y, face to +z: `hook` bends the tip back, `keel` folds it along the middle. */
const leaf = (len: number, wid: number, hook = 0.25, keel = 0.18, nv = 4, tip = 0.8) => grid(2, nv, (u, v, o) => { const x = u * 2 - 1, w = Math.pow(Math.sin(Math.PI * Math.min(1, 0.1 + 0.9 * Math.pow(v, tip))), 0.75) * wid * 0.5; o.set(x * w, len * (v + (Math.abs(x) > 0.5 ? -0.06 * v : 0)), -hook * len * v * v - Math.abs(x) * keel * w); });
const basis = (g: THREE.BufferGeometry, at: THREE.Vector3, along: THREE.Vector3, out: THREE.Vector3) => {
  const y = along.clone().normalize(), z = out.clone().addScaledVector(y, -out.dot(y)).normalize(), x = y.clone().cross(z); return g.applyMatrix4(new THREE.Matrix4().makeBasis(x, y, z).setPosition(at));
};

const def: VibeDef = {
  id: 'parrot',
  colors: ['#0f8f93', '#ffd36b'],
  create({ rnd, detail }) {
    const head = new THREE.Group(), torso = new THREE.Group(), air = new THREE.Group();
    const K = { umber: C('#8f5a2c'), ivory: C('#ffeccb'), coral: C('#f2502f'), wine: C('#a3123a'), gold: C('#f2b640'), oldGold: C('#6d4a1c') }, mixTo = (c: THREE.Color, a: THREE.Color, b: THREE.Color, k: number) => c.copy(a).lerp(b, clamp01(k));

    // --- the tricorn. One closed skin: inside the brim, over its rim, back to the crown and up to the top.
    const hat = new THREE.Group(); hat.position.set(0, 8.1, -3); head.add(hat);
    const CORNER = 1.42;
    /** How far the brim is folded up at angle a (0 front): 1 in the middle of each side, 0 at the three corners. */
    const cock = (a: number) => { const s = Math.abs(a), t = s < CORNER ? 0.5 + s / CORNER / 2 : (s - CORNER) / (Math.PI - CORNER); return Math.pow(Math.max(0, Math.sin(Math.PI * t)), s < CORNER ? 1.75 : 0.8); };
    /** Point on the brim: s = 0 at the crown, 1 at the rim; `off` = cm out of the skin on the side that faces the viewer. */
    const brim = (a: number, s: number, off: number, o: THREE.Vector3) => {
      const c = cock(a), front = Math.abs(a) < CORNER ? 1 : 0, L = lerp(9.4, 8.9 + front * 0.7 + 0.5 * noise3(a * 2.3, 4, 1), c) + 1.7 * Math.exp(-((a / 0.5) ** 2)), th = lerp(0.6, 1.5 + front * 0.08, c) + 0.05 * noise3(a * 3.1, 1, 2);
      let r = 0, y = 0, ph = 0; const n = 10, ds = (L * s) / n;
      for (let i = 0; i < n; i++) { const q = ((i + 0.5) / n) * s; ph = lerp(-0.12, th, smooth01(q / lerp(0.75, 0.4, c))) - front * 0.24 * c * clamp01((q - 0.55) / 0.45); r += Math.cos(ph) * ds; y += Math.sin(ph) * ds; }
      r += Math.sin(ph) * off; y -= Math.cos(ph) * off;
      const x = Math.sin(a), z = Math.cos(a); return o.set(x * (9.7 + r), y, z * ((z > 0 ? 9.3 : 11) + r));
    };
    const N1 = 13, N2 = 24;
    const hatG = grid(112, 36, (u, v, o) => {
      const a = (u * 2 - 1) * Math.PI, i = Math.round(v * 36);
      if (i <= N1) brim(a, i / N1, 0.16 * Math.sqrt(Math.max(0, 1 - (i / N1) ** 8)) + 0.02, o);
      else if (i <= N2) { const s = 1 - (i - N1) / (N2 - N1); brim(a, s, -0.16 * Math.sqrt(Math.max(0, 1 - s ** 8)) - 0.02, o); }
      else { const k = (i - N2) / (36 - N2), t = k * Math.PI * 0.5, r = Math.pow(Math.cos(t), 0.5), y = 8.6 * Math.pow(Math.sin(t), 0.85); const x = Math.sin(a), z = Math.cos(a); o.set(x * 9.7 * r, y + 0.35 * noise3(x * 2, z * 2, k * 3) * k, z * (z > 0 ? 9.3 : 11) * r); }
    }, true);
    { // weather: dark in the folds, rubbed pale along the rim, salt stains
      const p = hatG.attributes.position, n = p.count, col = new Float32Array(n * 3), dark = C('#24140d'), mid = C('#5b3823'), worn = C('#b98d62'), salt = C('#c9bda6'), c = new THREE.Color();
      for (let k = 0; k < n; k++) {
        const i = Math.floor(k / 113), x = p.getX(k), y = p.getY(k), z = p.getZ(k), s = i <= N1 ? i / N1 : i <= N2 ? 1 - (i - N1) / (N2 - N1) : 0, m = noise3(x * 0.35, y * 0.35, z * 0.35) * 0.5 + noise3(x * 0.9, y * 0.9, z * 0.9) * 0.3;
        mixTo(c, dark, mid, i <= N2 ? 0.25 + s * 0.75 + m * 0.4 : 0.35 + clamp01(y / 6) * 0.8 + m * 0.4);
        c.lerp(worn, clamp01(Math.pow(s, 7) * 0.75 + (m > 0.24 ? (m - 0.24) * 1.4 : 0)));
        const tide = Math.exp(-(((s - 0.33 - 0.07 * noise3(x * 0.3, 7, z * 0.3)) / 0.035) ** 2)); if (i <= N1) c.lerp(salt, tide * 0.28);
        c.toArray(col, k * 3);
      }
      hatG.setAttribute('color', new THREE.BufferAttribute(col, 3));
    }
    const grain = hide(rnd);
    hat.add(new THREE.Mesh(hatG, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, bumpMap: grain, bumpScale: 0.75, side: THREE.DoubleSide, envMapIntensity: 0.9 })));

    // --- everything of metal and thread on the hat, plus the eyepatch and the earring: one draw call
    const jHat = new THREE.Group(), jPatch = new THREE.Group(), jRing = new THREE.Group(), jBand = new THREE.Group(), jDeco = [jHat, jPatch, jRing, jBand], deco = new Bag(), decoRoot = new THREE.Group(); decoRoot.add(jHat, jPatch, jRing, jBand); jHat.position.copy(hat.position);
    const gold = (dull = 0.5): Ink => (c, _u, _v, p) => { const m = noise3(p.x * 1.3, p.y * 1.3, p.z * 1.3); mixTo(c, K.gold, K.oldGold, dull * (0.5 + m)); };
    const q = V(), q2 = V(), T = V(), B = V(), NN = V();
    // twisted cord on the rim, rubbed thin here and there
    deco.add(grid(230, 5, (u, v, o) => {
      const a = (u * 2 - 1) * Math.PI, b = v * TAU; brim(a, 1, 0, q); brim(a + 0.01, 1, 0, q2); T.copy(q2).sub(q).normalize(); brim(a, 0.95, 0, q2); B.copy(q).sub(q2).normalize(); NN.crossVectors(T, B);
      const r = 0.36 * (1 + 0.22 * Math.sin(b * 2 + u * 380)) * (1 - 0.35 * clamp01(noise3(a * 3, 9, 2) * 2 - 0.7)); o.copy(q).addScaledVector(B, Math.cos(b) * r).addScaledVector(NN, Math.sin(b) * r);
    }, true), gold(0.75), 0, 0.34, 1);
    // stitches along the rim, on the side that shows
    for (let i = 0; i < 96; i++) { const a = -Math.PI + ((i + 0.5) / 96) * TAU; brim(a, 0.885, 0.2, q); brim(a + 0.026, 0.885, 0.2, q2); T.copy(q2).sub(q).normalize(); brim(a, 0.93, 0.2, q2); B.copy(q2).sub(q).normalize(); NN.crossVectors(T, B); deco.add(basis(new THREE.BoxGeometry(0.13, 0.78, 0.12), q, T, NN), '#e8c98e', 0, 0.8); }
    // emblem: a fish that thinks it is an anchor, over two crossed spoons
    const em = new THREE.Matrix4(); { brim(0, 0.47, 0.3, q); brim(0, 0.8, 0.3, q2); T.copy(q2).sub(q).normalize(); const y = T.clone(), x = V(1, 0, 0), z = x.clone().cross(y); em.makeBasis(x, y, z).setPosition(q.clone().lerp(q2, 0.42)); }
    em.scale(V(1.02, 1.02, 1.05)); const badge = (g: THREE.BufferGeometry, rough = 0.28) => deco.add(g.applyMatrix4(em), gold(0.3), 0, rough, 1);
    for (const s of [-1, 1]) {
      badge(put(taperTube([V(0, -3.1, 0), V(0.05, -0.8, 0.12), V(0, 2.0, 0.05)], (k) => 0.25 - 0.08 * Math.sin(k * 3), 10, 6, 0.6), 0, -0.1, 0.12 + s * 0.09, 0, 0, s * 0.98));
      badge(put(grid(14, 6, (u, v, o) => { const a = u * TAU; o.set(Math.sin(a) * v * 0.95, Math.cos(a) * v * 1.3, -0.32 + 0.34 * v * v + (v > 0.9 ? 0.06 : 0)); }, true), -s * 2.5, 1.58, 0.42 + s * 0.09, 0, 0, s * 0.98));
    }
    badge(put(plate((s) => { // head up, tail fin split into two flukes
      s.moveTo(0, 3.15); s.bezierCurveTo(0.95, 2.95, 1.2, 1.8, 0.82, 0.75); s.quadraticCurveTo(1.35, 0.7, 1.6, 0.2); s.quadraticCurveTo(1.05, -0.05, 0.52, 0.05); s.quadraticCurveTo(0.3, -0.7, 0.3, -1.35);
      s.quadraticCurveTo(1.25, -1.35, 1.75, -0.35); s.lineTo(1.35, -0.3); s.lineTo(2.25, 0.35); s.lineTo(2.5, -0.75); s.lineTo(2.12, -0.52); s.quadraticCurveTo(1.6, -2.15, 0, -2.55);
      s.quadraticCurveTo(-1.6, -2.15, -2.12, -0.52); s.lineTo(-2.5, -0.75); s.lineTo(-2.25, 0.35); s.lineTo(-1.35, -0.3); s.lineTo(-1.75, -0.35); s.quadraticCurveTo(-1.25, -1.35, -0.3, -1.35);
      s.quadraticCurveTo(-0.3, -0.7, -0.52, 0.05); s.quadraticCurveTo(-1.05, -0.05, -1.6, 0.2); s.quadraticCurveTo(-1.35, 0.7, -0.82, 0.75); s.bezierCurveTo(-1.2, 1.8, -0.95, 2.95, 0, 3.15);
    }, 0.22, 0.12, 6, 2), 0, 0.35, 0.72));
    deco.add(put(new THREE.SphereGeometry(0.3, 10, 8), 0, 2.2, 0.86, 0, 0, 0, [1, 1, 0.5]).applyMatrix4(em), '#fff2cf', 0, 0.3).add(put(new THREE.SphereGeometry(0.17, 8, 6), 0.03, 2.2, 0.99, 0, 0, 0, [1, 1, 0.5]).applyMatrix4(em), '#1c0f08', 0, 0.2);
    for (let i = 0; i < 3; i++) deco.add(put(new THREE.TorusGeometry(0.3 - i * 0.04, 0.045, 4, 8, Math.PI), 0, 1.4 - i * 0.44, 0.98, 0, 0, Math.PI).applyMatrix4(em), '#6a4312', 0, 0.4, 0.6);
    // eyepatch: hangs from its joint; the strap stays on the bandana
    deco.add(grid(26, 6, (u, v, o) => { const a = u * TAU, x = Math.sin(a) * v, y = Math.cos(a) * v; o.set(x * 2.35 * (1 - 0.12 * y), -2.3 + y * (y > 0 ? 1.95 : 2.35), 0.55 * (1 - v * v) + 0.1); }, true), (c, _u, v, p) => { c.copy(C('#1b1513')).lerp(C('#5a4638'), v > 0.9 ? 0.7 : 0.18 + 0.16 * noise3(p.x * 2, p.y * 2, 1)); }, 1, 0.5);
    deco.add(grid(26, 1, (u, v, o) => { const a = u * TAU, x = Math.sin(a), y = Math.cos(a), k = 1 - v * 0.04; o.set(x * 2.35 * k * (1 - 0.12 * y), -2.3 + y * (y > 0 ? 1.95 : 2.35) * k, 0.1 - v * 0.24); }, true), '#0d0a09', 1, 0.6);
    for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU, x = Math.sin(a) * 0.84, y = Math.cos(a) * 0.84; deco.add(put(new THREE.BoxGeometry(0.42, 0.11, 0.1), x * 2.35 * (1 - 0.12 * y), -2.3 + y * (y > 0 ? 1.95 : 2.35), 0.3, 0, 0, -a), '#d9b98a', 1, 0.8); }
    const strapAt = (a: number, o: THREE.Vector3) => { const y = 6.15 + 1.1 * (1 - Math.cos(a)) + 0.4 * Math.sin(a), k = Math.cos(Math.asin((y - 3.2) / 12.4)), x = Math.sin(a), z = Math.cos(a); return o.set(x * (8.7 * k + 0.6), y, z * ((z > 0 ? 8.5 : 10.4) * k + 0.8) - 3); };
    deco.add(taperTube(Array.from({ length: 17 }, (_, i) => strapAt(-2 + i * 0.25, V())), () => 0.17, 44, 5), '#17110f', 1 + 2, 0.55);
    // hoop
    deco.add(put(grid(40, 8, (u, v, o) => { const a = u * TAU, b = v * TAU, r = 0.13 + 0.15 * (0.5 - 0.5 * Math.cos(a)); o.set(Math.sin(a) * (1.75 + Math.cos(b) * r), -1.8 + Math.cos(a) * (1.75 + Math.cos(b) * r), Math.sin(b) * r); }, true)), gold(0.1), 2, 0.18, 1);
    deco.add(put(ball(0.34, 2), 0, 0.05, 0.05), gold(0), 2, 0.2, 1);
    const decoM = deco.mesh(jDeco, { envMapIntensity: 1.35 }); head.add(decoM);

    // --- bandana under the hat, with two flying ends
    const cloth = canvasTexture(512, 256, (c, w, h) => {
      c.fillStyle = '#b3202c'; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 260; i++) { c.fillStyle = `rgba(${rnd() > 0.5 ? '255,150,110' : '50,0,20'},${0.03 + rnd() * 0.05})`; c.beginPath(); c.arc(rnd() * w, rnd() * h, 10 + rnd() * 40, 0, TAU); c.fill(); }
      c.strokeStyle = c.fillStyle = '#ffeccb'; c.lineWidth = 3; c.lineCap = 'round';
      for (let y = 0; y < 4; y++) for (let x = 0; x < 8; x++) {
        c.save(); c.translate(x * 64 + (y % 2 ? 32 : 0) + 16, y * 64 + 32); c.rotate((x * 7 + y * 3) % 5 * 0.5 - 1);
        if ((x + y) % 2) { c.beginPath(); c.ellipse(0, -6, 5, 7, 0, 0, TAU); c.fill(); c.beginPath(); c.moveTo(0, 0); c.lineTo(0, 15); c.stroke(); } // spoon
        else { c.beginPath(); c.ellipse(0, 0, 11, 6, 0, 0, TAU); c.fill(); c.beginPath(); c.moveTo(9, 0); c.lineTo(18, -7); c.lineTo(18, 7); c.fill(); c.fillStyle = '#b3202c'; c.beginPath(); c.arc(-5, -1, 1.6, 0, TAU); c.fill(); c.fillStyle = '#ffeccb'; } // fish
        c.restore(); for (const [dx, dy] of [[0, 0], [32, 32]]) { c.beginPath(); c.arc((x * 64 + dx + (y % 2 ? 32 : 0) + 48) % w, y * 64 + dy, 2.6, 0, TAU); c.fill(); }
      }
    }, { repeat: [1, 1] });
    const bandM = mat.cloth('#ffffff', { map: cloth, bumpScale: 0.35 });
    const bandG = grid(72, 9, (u, v, o) => {
      const a = (u * 2 - 1) * Math.PI, x = Math.sin(a), z = Math.cos(a), low = lerp(1.6, 5.9, 0.5 + 0.5 * z) + 0.35 * x, y = lerp(low, 10.2, v), wr = 0.16 * Math.sin(v * 16 + 2.4 * x + 3 * z) * Math.min(1, v * 5) + 0.1 * noise3(x * 4, v * 6, z * 4), e = Math.asin(clamp01((y - 3.2) / 12.4)), k = Math.cos(e), curl = v < 0.05 ? -0.55 : 0.1;
      o.set(x * (8.7 * k + 0.5 + wr + curl), y, z * ((z > 0 ? 8.5 : 10.4) * k + 0.75 + wr + curl) - 3);
    }, true);
    { const uv = bandG.attributes.uv; const col = new Float32Array(uv.count * 3); for (let i = 0; i < uv.count; i++) { const y = bandG.attributes.position.getY(i); col.fill(lerp(1, 0.28, smooth01((y - 6.2) / 2.6)), i * 3, i * 3 + 3); uv.setXY(i, uv.getX(i) * 3.4, uv.getY(i) * 0.75); } bandG.setAttribute('color', new THREE.BufferAttribute(col, 3)); }
    const band = new THREE.Mesh(bandG, mat.cloth('#ffffff', { map: cloth, bumpScale: 0.35, vertexColors: true })); head.add(band);
    const knot = new THREE.Mesh(put(grid(20, 12, (u, v, o) => { const a = u * TAU, b = v * Math.PI, r = 1.15 * (1 + 0.16 * Math.sin(a * 3 + v * 5)); o.set(Math.sin(a) * Math.sin(b) * r, Math.cos(b) * r * 0.85, Math.cos(a) * Math.sin(b) * r); }, true), -9.6, 4.4, -3.6), bandM); head.add(knot);
    const tails = [new Ribbon(V(-10, 4.0, -3.6), V(0.8, -0.6, 0.25).normalize(), bandM, { length: 13, width: 2.9, taper: 1.35, points: 11, stiffness: 0.22 }), new Ribbon(V(-10.1, 4.5, -4.2), V(0.7, -0.5, -0.5).normalize(), bandM, { length: 10, width: 2.3, taper: 1.3, points: 10, stiffness: 0.24 })];
    for (const r of tails) { r.gravity = 260; head.add(r.mesh); const uv = r.mesh.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.18 + 0.3, uv.getY(i) * 1.5); }

    // --- ostrich plume: a spine with a few hundred drooping barbs
    const fringe = canvasTexture(128, 128, (c) => {
      c.fillStyle = 'rgba(255,255,255,0.012)'; c.fillRect(0, 0, 128, 128); c.lineCap = 'round';
      for (let i = 0; i < 76; i++) { const y = 126 - i * 1.6, s = i % 2 ? 1 : -1, l = 14 + 44 * Math.sin(Math.min(1, (i + 4) / 70) * Math.PI) * (0.6 + rnd() * 0.5), g = 205 + rnd() * 50; c.strokeStyle = `rgba(${g},${g},${g},1)`; c.lineWidth = 2.6; c.beginPath(); c.moveTo(64, y); c.quadraticCurveTo(64 + s * l * 0.6, y - 4, 64 + s * l, y - 13 - rnd() * 6); c.stroke(); }
      c.strokeStyle = '#fff'; c.lineWidth = 9; c.beginPath(); c.moveTo(64, 128); c.lineTo(64, 14); c.stroke();
    });
    const plume = new THREE.Group(); plume.position.set(-9.2, 4.6, 3.2); hat.add(plume);
    const spine = new THREE.CatmullRomCurve3([V(1.8, -2.4, 0), V(-0.6, 2.2, 0.2), V(-2.0, 7.0, -0.4), V(-4.6, 11.4, -1.2), V(-8.4, 12.8, -1.6), V(-11.2, 10.6, -1.4), V(-11.8, 7.8, -1.0)]);
    const barbs: THREE.BufferGeometry[] = [], BN = 120;
    for (let i = 0; i < BN; i++) for (const s of [-1, 1]) {
      const k = 0.13 + 0.87 * Math.pow((i + rnd() * 0.9) / BN, 0.95), p = spine.getPointAt(Math.min(1, k)), t = spine.getTangentAt(Math.min(1, k)), nn = V(-t.y, t.x, 0).normalize().multiplyScalar(s);
      const len = (2.0 + 3.0 * Math.sin(Math.min(1, k * 1.05) * Math.PI * 0.9 + 0.15)) * (0.8 + rnd() * 0.4), dir = nn.clone().multiplyScalar(0.95).addScaledVector(t, 0.55).add(V(0, 0, (rnd() - 0.45) * 1.1)).normalize(), droop = 0.55 + rnd() * 0.5, w = 0.62 + rnd() * 0.3, side = t.clone().addScaledVector(dir, -t.dot(dir)).normalize().add(V(0, 0, rnd() * 0.8 - 0.4)).normalize(), pt = p.clone(), d = dir.clone();
      const line = Array.from({ length: 6 }, (_, j) => { const r = pt.clone(); d.add(V(0, -droop * 0.26 * (j / 2), 0.05)).normalize(); pt.addScaledVector(d, len / 5); return r; });
      const g = grid(1, 5, (u, v, o) => o.copy(line[Math.round(v * 5)]).addScaledVector(side, (u - 0.5) * 2 * w * (1 - 0.45 * v))), n = g.attributes.position.count, col = new Float32Array(n * 3), c = new THREE.Color(), shade = 0.62 + rnd() * 0.38;
      for (let j = 0; j < n; j++) { const v = Math.floor(j / 2) / 5; mixTo(c, K.umber, K.ivory, 0.25 + v * 0.9 + k * 0.3).lerp(K.coral, clamp01(v * 1.5 - 0.35) * (0.45 + 0.55 * k)).lerp(K.wine, clamp01(v * 2.4 - 1.5) * k).multiplyScalar(shade); c.toArray(col, j * 3); }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3)); barbs.push(g);
    }
    const flutter = { value: 0 };
    const plumeM = patch(new THREE.MeshStandardMaterial({ vertexColors: true, map: fringe, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.85, envMapIntensity: 0.7, emissive: '#3a1a12', emissiveIntensity: 0.4 }), 'plume', (s) => { s.uniforms.uF = flutter; s.vertexShader = 'uniform float uF;\n' + s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed=position; float fl=uv.y*uv.y*0.35+length(position)*0.012; transformed+=fl*vec3(sin(uF*3.1+position.y*0.9),sin(uF*2.3+position.x*0.8)*0.8,sin(uF*2.7+position.y));'); });
    plume.add(new THREE.Mesh(join(barbs), plumeM));
    const quill = new Bag().add(taperTube(spine.getPoints(14), (k) => 0.24 * (1 - k * 0.85), 30, 5), '#f3dcb2', 0, 0.5);
    { const j = new THREE.Group(); plume.add(quill.mesh([j])); }

    // --- the parrot
    const J = Object.fromEntries(['body', 'head', 'jaw', 'eyeL', 'eyeR', 'lidL', 'lidR', 'crest', 'wingL', 'tipL', 'wingR', 'tipR', 'tail', 'patch', 'shout'].map((n) => [n, new THREE.Group()])) as Record<string, THREE.Group>, JN = Object.keys(J), id = (n: string) => JN.indexOf(n);
    const bird = new THREE.Group(), pb = new Bag(), rootJ = new THREE.Group(); rootJ.add(J.body);
    J.body.add(J.head, J.wingL, J.wingR, J.tail); J.head.add(J.jaw, J.eyeL, J.eyeR, J.lidL, J.lidR, J.crest, J.patch, J.shout); J.wingL.add(J.tipL); J.wingR.add(J.tipR);
    J.head.position.set(0, 7.5, 0.35); J.jaw.position.set(0, 0.75, 1.5); J.eyeL.position.set(1.42, 2.4, 1.7); J.eyeR.position.set(-1.42, 2.4, 1.7); J.lidL.position.copy(J.eyeL.position); J.lidR.position.copy(J.eyeR.position);
    J.crest.position.set(0, 3.7, 0.2); J.wingL.position.set(2.45, 6.1, 0); J.wingR.position.set(-2.45, 6.1, 0); J.tipL.position.set(0.5, -2.7, 0); J.tipR.position.set(-0.5, -2.7, 0); J.tail.position.set(0, 1.3, 0.9); J.patch.position.set(-1.55, 3.6, 2.35); J.shout.position.set(0, 0.9, 5);
    const teal = C('#0fae9f'), lime = C('#9be04b'), sun = C('#ffce2e'), tang = C('#ff8a1f'), cob = C('#1f55d6'), pink = C('#ff3f74'), plum = C('#7a2bd0'), jade = C('#0a7d7a');
    // coats of feathers in rows, each one a little different
    const coat = (joint: string, c0: THREE.Vector3, r: THREE.Vector3, rows: number, e0: number, e1: number, len: number, wid: number, lift: number, col: (c: THREE.Color, a: number, k: number) => void, keep: (a: number, e: number) => boolean) => {
      const n = V(), p = V(), down = V(), c = new THREE.Color(), tip = new THREE.Color();
      for (let i = 0; i < rows; i++) {
        const k = i / (rows - 1), e = lerp(e0, e1, k), m = Math.max(4, Math.round((Math.cos(e) * TAU * r.x) / (wid * 0.62)));
        for (let j = 0; j < m; j++) {
          const a = ((j + (i % 2) * 0.5) / m) * TAU - Math.PI + (rnd() - 0.5) * 0.1; if (!keep(a, e)) continue;
          n.set(Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a)); p.copy(n).multiply(r).add(c0); n.divide(r).normalize();
          down.set(Math.sin(e) * Math.sin(a) * r.x, -Math.cos(e) * r.y, Math.sin(e) * Math.cos(a) * r.z).normalize().addScaledVector(n, lift);
          col(c, a, k); c.multiplyScalar(0.86 + rnd() * 0.26); tip.copy(c).lerp(C('#ffffff'), 0.22); const base = c.clone().multiplyScalar(0.5);
          pb.add(basis(leaf(len * (0.9 + rnd() * 0.25), wid, 0.16, 0.25, 3), p, down, n), (o, u, v) => o.copy(v < 0.5 ? base : c).lerp(v < 0.5 ? c : tip, v < 0.5 ? v * 2 : (v - 0.5) * 2 * (u > 0.1 && u < 0.9 ? 0.6 : 1)), id(joint), 0.55);
        }
      }
    };
    pb.add(put(ball(1, 2), 0, 4.1, 0, 0, 0, 0, [2.35, 3.85, 2.15]), '#0b6f6b', id('body'), 0.8);
    coat('body', V(0, 4.1, 0), V(2.45, 4.0, 2.25), 10, 1.15, -1.25, 1.75, 1.15, 0.2, (c, a, k) => { const f = Math.abs(a); mixTo(c, sun, tang, k * 1.1 - 0.1); if (f > 0.75) c.lerp(k < 0.45 ? lime : teal, clamp01((f - 0.75) * 3)); if (f > 1.35) c.lerp(k > 0.6 ? cob : teal, clamp01((f - 1.35) * 2)); }, () => true);
    pb.add(put(ball(1, 3), 0, 1.9, 0.1, 0, 0, 0, [2.42, 2.35, 2.3]), (c, _u, _v, p) => { c.copy(C('#f4e9ff')); const f = Math.atan2(Math.abs(p.x), p.z); c.lerp(pink, clamp01((f - 0.95) * 5)); if (p.y > 2.9) c.lerp(pink, clamp01((p.y - 2.9) * 1.8)); }, id('head'), 0.65);
    coat('head', V(0, 1.9, 0.1), V(2.4, 2.35, 2.28), 8, 1.3, -1.1, 1.25, 0.95, 0.24, (c, a, k) => { mixTo(c, pink, plum, k * 1.15 - 0.35 + 0.1 * Math.abs(a)); if (k > 0.72) c.lerp(sun, (k - 0.72) * 3); }, (a, e) => Math.abs(a) > 1.02 || e > 0.86 || e < -0.62);
    // fine lines of tiny feathers on the pale cheeks
    for (const s of [-1, 1]) for (let r = 0; r < 3; r++) for (let i = 0; i < 5; i++) { const a = s * (0.62 + r * 0.17 + i * 0.03), e = 0.02 - i * 0.13 - r * 0.02, n = V(Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a)); pb.add(basis(leaf(0.42, 0.2, 0.1, 0.1, 2), n.clone().multiply(V(2.46, 2.39, 2.34)).add(V(0, 1.9, 0.1)), V(0, -1, 0).addScaledVector(n, 0.2), n), r % 2 ? '#7a2bd0' : '#e0356e', id('head'), 0.6); }
    // beak: a big hooked top and a hinged lower half with a tongue
    const horn: Ink = (c, u, v) => { c.copy(C('#ffb21f')).lerp(C('#fff0c4'), 0.5 * Math.pow(Math.max(0, Math.cos((u - 0.25) * TAU)), 3)).lerp(C('#e06a12'), 0.5 * v).lerp(C('#2a2233'), smooth01((v - 0.8) * 6)); };
    pb.add(taperTube([V(0, 1.6, 1.7), V(0, 1.72, 2.8), V(0, 1.3, 3.75), V(0, 0.4, 4.2), V(0, -0.35, 4.0)], (k) => 1.12 * Math.pow(1 - k, 0.62) * (0.85 + 0.3 * Math.sin(k * 3)) + 0.03, 22, 14, 0.82), horn, id('head'), 0.25);
    for (const s of [-1, 1]) pb.add(put(new THREE.SphereGeometry(0.13, 6, 5), s * 0.4, 2.3, 2.75), '#6b3b12', id('head'), 0.5);
    pb.add(taperTube([V(0, -0.35, -0.2), V(0, -0.55, 1.0), V(0, -0.4, 1.95), V(0, 0.02, 2.45)], (k) => 1.0 * Math.pow(1 - k, 0.5) + 0.05, 14, 12, 0.6), (c, _u, v) => { c.copy(C('#3b2f45')).lerp(C('#ffb62e'), clamp01(0.75 - v * 1.4)); }, id('jaw'), 0.3);
    pb.add(put(ball(1, 2), 0, 0.12, 0.9, -0.2, 0, 0, [0.55, 0.3, 1.0]), '#ff6f86', id('jaw'), 0.35);
    pb.add(put(ball(1, 2), 0, 0.95, 1.65, 0, 0, 0, [0.95, 0.85, 0.7]), '#3a0d20', id('head'), 0.8);
    // eyes: rings with hard edges, a glint that stays put, and real lids
    const RING: [number, string][] = [[0, '#0b0710'], [0.3, '#0b0710'], [0.52, '#0b0710'], [0.521, '#7a3a00'], [0.66, '#ffae14'], [0.86, '#ffd95a'], [0.861, '#6d3200'], [0.93, '#6d3200'], [0.931, '#fffdf4'], [1.3, '#ffffff'], [1.9, '#e9dff0'], [3.1, '#cdbfe0']];
    const eyeG = () => grid(18, RING.length - 1, (u, v, o) => { const t = RING[Math.round(v * (RING.length - 1))][0], a = u * TAU; o.set(Math.sin(t) * Math.sin(a), Math.sin(t) * Math.cos(a), Math.cos(t)); }, true);
    const lidG = (r: number) => grid(16, 7, (u, v, o) => { const a = u * Math.PI, b = v * Math.PI * 0.56; o.set(Math.cos(a) * r, Math.sin(a) * Math.cos(b) * r, Math.sin(a) * Math.sin(b) * r); });
    for (const [n, s] of [['L', 1], ['R', -1]] as const) {
      pb.add(put(eyeG(), 0, 0, 0, 0, 0, 0, 1.36), (c, _u, v) => { c.set(RING[Math.round(v * (RING.length - 1))][1]); }, id('eye' + n), 0.06);
      pb.add(put(ball(0.32, 1), J['eye' + n].position.x + 0.42, 3.0, 2.84), '#ffffff', id('head'), 0.1);
      pb.add(put(ball(0.12, 1), J['eye' + n].position.x - 0.34, 2.0, 2.98), '#ffffff', id('head'), 0.1);
      pb.add(lidG(1.45), (c, _u, v) => { c.copy(plum).lerp(pink, 0.35 + v * 0.3); if (v > 0.9) c.copy(C('#2b1037')); }, id('lid' + n), 0.5);
      pb.add(put(new THREE.TorusGeometry(1.38, 0.17, 6, 22), s * 1.42, 2.4, 1.66, 0, s * 0.12, 0), '#5b1fa6', id('head'), 0.5);
    }
    // crest
    for (let i = 0; i < 7; i++) { const x = (i - 3) / 3, L = 3.7 - Math.abs(x) * 1.1; pb.add(put(leaf(L, 0.95, 0.42, 0.25, 6, 1.15), x * 0.55, -0.25, -0.2 - Math.abs(x) * 0.3, 0.12, 0, -x * 0.72), (c, _u, v) => { c.copy(plum).lerp(pink, clamp01(v * 2)).lerp(sun, clamp01(v * 2.4 - 1.25)); }, id('crest'), 0.5); }
    // wings: short feathers over long ones; the outer part folds on its own joint
    for (const [n, s] of [['L', 1], ['R', -1]] as const) {
      const quills = (joint: string, m: number, L0: number, L1: number, w: number, y: number, z: number, x: number, fan: number, col: (c: THREE.Color, v: number, k: number) => void) => { for (let i = 0; i < m; i++) { const k = m > 1 ? i / (m - 1) : 0; pb.add(put(leaf(lerp(L0, L1, k), w, 0.08, 0.2, 5, 0.95), 0, 0, 0, 0, s * (Math.PI / 2), 0).applyMatrix4(new THREE.Matrix4().makeRotationX(Math.PI - fan * (k - 0.35))).applyMatrix4(new THREE.Matrix4().makeTranslation(s * (x + i * 0.035), y, z + (0.5 - k) * 2.0)), (c, _u, v) => { col(c, v, k); c.multiplyScalar(0.88 + 0.2 * ((i * 7) % 5) / 5); }, id(joint), 0.5); } };
      quills('tip' + n, 7, 3.6, 5.6, 1.35, 0, -0.1, 0, 0.62, (c, v) => c.copy(cob).lerp(plum, clamp01(v * 1.6 - 0.9)).lerp(C('#0c1c50'), clamp01(v * 3 - 2.35)));
      quills('wing' + n, 6, 3.6, 4.4, 1.35, -1.2, 0, 0.22, 0.5, (c, v) => c.copy(teal).lerp(cob, clamp01(v * 1.7 - 0.5)));
      quills('wing' + n, 6, 2.5, 3.0, 1.25, -0.3, 0.05, 0.42, 0.42, (c, v) => c.copy(sun).lerp(tang, v).lerp(lime, clamp01(0.7 - v * 2)));
      quills('wing' + n, 5, 1.7, 1.9, 1.25, 0.55, 0.05, 0.62, 0.35, (c, v) => c.copy(jade).lerp(teal, v * 1.2));
    }
    for (let i = 0; i < 6; i++) { const x = (i - 2.5) / 2.5; pb.add(put(leaf(9.4 - Math.abs(x) * 2.8, 1.25, 0.03, 0.2, 5, 0.9), x * 0.55, 0, (i % 2) * 0.12, Math.PI - 0.16, 0, x * 0.13), (c, _u, v) => { c.copy(i % 2 ? pink : cob).lerp(i % 2 ? tang : teal, v * 1.1).lerp(sun, clamp01(v * 4 - 3.2)); }, id('tail'), 0.5); }
    for (const s of [-1, 1]) for (const a of [-0.45, 0, 0.45]) pb.add(taperTube([V(s * 1.0, 0.55, 0.3), V(s * 1.0 + Math.sin(a) * 0.9, 0.42, 1.0), V(s * 1.0 + Math.sin(a) * 1.35, -0.1, 1.45), V(s * 1.0 + Math.sin(a) * 1.35, -0.75, 1.3)], (k) => 0.3 - 0.2 * k, 9, 6), (c, _u, v) => { c.copy(C('#8a7f92')).lerp(C('#2b2530'), v > 0.75 ? 1 : 0); }, id('body'), 0.6);
    // its own eyepatch, on a joint above the eye
    pb.add(put(grid(14, 5, (u, v, o) => { const a = u * TAU; const X = Math.sin(a), Y = Math.cos(a); o.set(X * v * 1.4 * (1 + 0.12 * Y), -1.12 + v * (Y > 0 ? Math.min(Y * 1.5, 0.95) : Y * 1.62), 0.26 * (1 - v * v) + 0.74 - 0.34 * v * v * Math.abs(X)); }, true), 0, 0, 0, 0, -0.12, 0), (c, _u, v) => { c.set(v > 0.9 ? '#8a5a34' : '#4a2616').multiplyScalar(1 - 0.25 * v); }, id('patch'), 0.45);
    pb.add(taperTube(Array.from({ length: 13 }, (_, i) => { const a = -1.15 + (i / 12) * 3.6, e = 0.5 + 0.3 * Math.cos(a); return V(Math.sin(a) * Math.cos(e) * 2.72, 1.9 + Math.sin(e) * 2.75, 0.1 + Math.cos(a) * Math.cos(e) * 2.72); }), () => 0.13, 30, 5), '#2e170d', id('head'), 0.6);
    // squawk marks
    for (let i = 0; i < 5; i++) { const a = -0.9 + i * 0.45; pb.add(put(taperTube([V(0, 1.6, 0), V(0, 2.4, 0), V(0, 3.6, 0)], (k) => 0.1 + 0.2 * k * (1.2 - k), 8, 5), 0, 0, 0, 0.5, 0, a), '#ffe04a', id('shout'), 0.4); }
    const birdM = pb.mesh(Object.values(J), { envMapIntensity: 0.9, emissive: '#ffffff', emissiveIntensity: 0 }, 0.35); bird.add(birdM); torso.add(bird);
    // it sits on the left shoulder, right beside the mouth that it copies; a soft shadow holds it down
    const perch = V(14.2, -13.6, -2.5), shadeS = new THREE.Sprite(new THREE.SpriteMaterial({ map: canvasTexture(64, 64, (c) => { const g = c.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(10,20,26,0.5)'); g.addColorStop(1, 'rgba(10,20,26,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); }), depthWrite: false })); shadeS.position.copy(perch).add(V(0, -0.6, -0.8)); shadeS.renderOrder = -1; torso.add(shadeS);

    // --- gulls, coins, spray
    const flap = { value: 0 }, GN = 5;
    const gullG = grid(12, 4, (u, v, o) => { const x = u * 2 - 1, s = Math.abs(x), w = 0.9 * (1 - s * 0.72) + 0.12; o.set(x * 4.4, 0.35 * Math.sin(s * 3.1), -s * s * 1.5 + (0.5 - v) * 2 * w); });
    const gullB = new Bag().add(gullG, (c, u, v) => { const s = Math.abs(u * 2 - 1); c.copy(C('#f7fbff')).lerp(C('#9fb2bd'), v < 0.4 ? 0.1 : 0.6).lerp(C('#20262c'), s > 0.86 ? 1 : 0); }).add(put(ball(1, 2), 0, -0.05, 0.2, 0, 0, 0, [0.62, 0.55, 1.75]), '#ffffff').add(put(ball(0.5, 1), 0, 0.2, 1.85), '#ffffff').add(put(new THREE.ConeGeometry(0.17, 0.8, 6), 0, 0.12, 2.6, Math.PI / 2), '#f7a52b');
    const gulls = new THREE.InstancedMesh(gullB.mesh([new THREE.Group()]).geometry, patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide, emissive: '#5b6a70', emissiveIntensity: 0.6 }), 'gull', (s) => { s.uniforms.uFlap = flap; s.vertexShader = 'uniform float uFlap;\n' + s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed=position; float w=max(0.0,abs(position.x)-0.4); float an=sin(uFlap+float(gl_InstanceID)*2.1)*(0.35+0.35*sin(uFlap*0.13+float(gl_InstanceID)))+0.18; float an2=an*(1.0+w*0.12); transformed.x=sign(position.x)*(min(abs(position.x),0.4)+w*cos(an2)); transformed.y+=w*sin(an2);'); }), GN); gulls.frustumCulled = false; air.add(gulls);
    const CN = 26, coinB = new Bag().add(grid(14, 7, (u, v, o) => { const P = [[0, 0.1], [0.78, 0.1], [0.86, 0.2], [1.12, 0.2], [1.12, -0.2], [0.86, -0.2], [0.78, -0.1], [0, -0.1]][Math.round(v * 7)], a = u * TAU; o.set(Math.sin(a) * P[0], Math.cos(a) * P[0], P[1]); }, true), '#ffc23d');
    for (const s of [1, -1]) coinB.add(put(new THREE.SphereGeometry(0.3, 6, 4), 0, 0.22, s * 0.1, 0, 0, 0, [0.8, 1.2, 0.35]), '#ffd873').add(put(new THREE.BoxGeometry(0.1, 0.7, 0.08), 0, -0.3, s * 0.13), '#ffd873');
    const coinG = coinB.mesh([new THREE.Group()]).geometry; coinG.computeVertexNormals();
    const coins = new THREE.InstancedMesh(coinG, mat.gold({ vertexColors: true, color: '#ffffff', roughness: 0.26, envMapIntensity: 1.8 }), CN); coins.frustumCulled = false; air.add(coins);
    const cash = Array.from({ length: CN }, () => ({ on: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, a: rnd() * 6, b: rnd() * 6, wa: 0, wb: 0, s: 1 })); let next = 0, owed = 0, cheer = 0;
    const spray = new Particles({ max: 110, fadeIn: 0.08, fadeOut: 0.5 }), mist = new Particles({ max: 26, fadeIn: 0.35, fadeOut: 0.5, renderOrder: 40 }); air.add(spray.mesh, mist.mesh);
    const fluff = new Particles({ max: 16, fadeIn: 0.05, fadeOut: 0.4, map: fringe }); torso.add(fluff.mesh);

    // --- skin: a day in the sun, and a scar that is plainly face paint
    const paint = new FacePaint(); const m = paint.make;
    { const blob = (i: number, dx: number, dy: number, rx: number, ry: number, col: string, blur: number) => { const [x, y] = paint.at(i), p = new Path2D(); p.ellipse(x + dx, y + dy, rx, ry, 0, 0, TAU); paint.soft(m, p, col, blur); };
      blob(5, 0, 4, 52, 62, 'rgba(228,74,44,0.40)', 24); blob(280, 0, 6, 88, 50, 'rgba(228,78,48,0.34)', 30); blob(50, 0, 6, 88, 50, 'rgba(228,78,48,0.34)', 30); blob(9, 0, -90, 150, 34, 'rgba(228,96,48,0.16)', 30);
      const [sx, sy] = paint.at(280); m.save(); m.lineCap = 'round'; m.filter = 'blur(0.6px)';
      const draw = (col: string, w: number, d: number) => { m.strokeStyle = col; m.lineWidth = w; m.beginPath(); m.moveTo(sx - 40 + d, sy + 6 + d); m.bezierCurveTo(sx - 4 + d, sy + 34 + d, sx + 4 + d, sy + 72 + d, sx + 50 + d, sy + 104 + d); m.stroke(); for (let i = 0; i < 4; i++) { const k = 0.14 + i * 0.24, x = sx - 40 + 90 * k + d, y = sy + 6 + 98 * k + d; m.beginPath(); m.moveTo(x - 18, y + 12 + (i % 2) * 4); m.lineTo(x + 18 - (i % 3) * 3, y - 12); m.stroke(); } };
      draw('rgba(255,236,214,0.6)', 12, 3); draw('rgba(134,20,50,0.96)', 6.5, 0); m.restore(); }
    paint.shadeTop(0.14, 0.75);

    // --- light: sun on moving water, a flare from the side, the sea at the bottom edge of the picture
    const sea = new Overlay(`
      float roll=sin(uTime*0.62)*0.055+sin(uTime*0.37+1.0)*0.03; vec2 q=vec2((uv.x-0.5)*uAspect,uv.y-0.5); q=mat2(cos(roll),-sin(roll),sin(roll),cos(roll))*q;
      float edge=smoothstep(0.16,0.62,length(p*vec2(1.0,0.8)));
      // caustics
      vec2 c=vec2(q.x*7.0,q.y*9.0)+vec2(uTime*0.12,-uTime*0.2), k=c; float w=0.0; for(int i=0;i<4;i++){ float t=uTime*0.55*(1.0-0.32/float(i+1)); k=c+vec2(cos(t-k.x)+sin(t+k.y),sin(t-k.y)+cos(t+k.x)); w+=1.0/length(vec2(c.x/(sin(k.x+t)/0.022),c.y/(cos(k.y+t)/0.022))); }
      w=pow(clamp(1.17-pow(max(w*0.25*1.0,0.001),1.4),0.0,1.4),8.0); w=min(w,1.2);
      vec3 light=vec3(1.0,0.93,0.68)*w*(0.10+0.32*smoothstep(0.1,-0.45,q.y))*edge;
      // horizon glow that sways with the ship
      light+=vec3(1.0,0.80,0.46)*exp(-pow((q.y-0.10)/0.16,2.0))*0.11*edge;
      // sun and flare
      vec2 S=vec2(-0.5*uAspect+0.02,0.33+roll*0.6), d=q-S; float r=length(d), an=atan(d.y,d.x);
      light+=vec3(1.0,0.86,0.58)*(0.012/(r*r*9.0+0.012)+0.13*exp(-r*4.0)*(0.75+0.25*sin(an*11.0+uTime*0.3)*sin(an*7.0-uTime*0.2)))*(0.9+0.25*uBeat);
      light+=vec3(0.55,0.95,1.0)*0.22*exp(-abs(d.y)*70.0)*exp(-r*2.6);
      for(int i=1;i<5;i++){ float fi=float(i); vec2 g=q-S*(1.0-fi*0.47); float R=0.018+0.021*mod(fi*1.7,2.3); float l=length(g); light+=mix(vec3(0.3,1.0,0.85),vec3(1.0,0.6,0.25),mod(fi,2.0))*(smoothstep(R,R*0.82,l)*(0.35+0.65*l/R))*0.13*smoothstep(0.1,0.3,length(p)); }
      // the sea slaps against the lens
      float lvl=-0.445+0.012*sin(q.x*14.0+uTime*1.9)+0.009*sin(q.x*23.0-uTime*2.7)+0.02*sin(uTime*0.9)+0.012*uBeat-(1.0-uAmount)*0.2; float dep=lvl-q.y;
      float cover=smoothstep(0.0,0.004,dep)*(0.50+0.35*smoothstep(0.0,0.10,dep)); float fn=noise(vec2(q.x*34.0+uTime*0.6,uTime*1.4-q.y*60.0)), fm=noise(vec2(q.x*90.0-uTime,q.y*110.0)); float foam=smoothstep(0.004+0.016*fn,0.0,abs(dep-0.006*fn))*(0.65+0.35*fm)+smoothstep(0.055,0.01,dep)*step(0.0,dep)*smoothstep(0.52,0.8,fn*0.6+fm*0.5)*0.75; foam=min(foam,0.95);
      vec3 water=mix(vec3(0.30,0.80,0.74),vec3(0.02,0.30,0.36),smoothstep(0.0,0.12,dep))+vec3(0.9,1.0,0.85)*w*0.28;
      cover=max(cover,foam*step(-0.01,dep)); vec3 wc=mix(water,vec3(1.0),foam);
      a=clamp(cover+0.02,0.0,1.0)*uAmount; col=(wc*cover*uAmount+light*uAmount*(1.0-cover*0.6))/max(a,0.0001);`);

    // --- life
    const v = V(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = V(), P = V();
    const wob = new Wobble(1.7, 0.2, 1), hoop = new Wobble(2.1, 0.14, 1.5), tilt = new Spring(0, 1.8, 0.35), hop = new Spring(0, 3.2, 0.35), flip = new Spring(1, 2.6, 0.42), slide = new Spring(1, 3, 0.7), birdY = new Spring(0, 3, 0.3), birdRoll = new Spring(0, 2.4, 0.5), jaw = new Spring(0, 7, 0.5), wing = new Spring(0, 3, 0.6), pFlip = new Spring(0, 3, 0.35);
    const LAG = 64, log = new Float32Array(LAG * 5); let li = 0, blinkAt = 1.4, side = 1, hold = 0, flapT = 0, echo = 0, was = 0, look = 0, lookAt = 0, chat = 0, winked = false, winkT = 0;
    /** What the face did `ago` seconds earlier. */
    const past = (now: number, ago: number, k: number) => { let best = 0, bd = 1e9; for (let i = 0; i < LAG; i++) { const d = Math.abs(log[i * 5] - (now - ago)); if (d < bd) { bd = d; best = i; } } return log[best * 5 + k]; };
    return {
      head, torso, air, paint, overlays: [sea],
      grade: { exposure: 1.05, contrast: 1.07, saturation: 1.02, shadows: '#0a4a52', highlights: '#ffe7ab', toning: 0.34, vignette: 0.32, vignetteColor: '#06343c' },
      update(f, dt, t, reveal, beat) {
        const x = f.expr, i5 = (li++ % LAG) * 5; log[i5] = t; log[i5 + 1] = x.mouthOpen; log[i5 + 2] = f.roll; log[i5 + 3] = x.smile; log[i5 + 4] = Math.min(x.blinkL, x.blinkR);
        wob.step(f, dt); flutter.value = t;
        // hat: falls on, bounces, follows the sway of the ship
        const ph = pop(reveal, 0.12, 0.5, 1.2); if (f.on.mouthOpen) hop.kick(26); const h = hop.step(0, dt), sway = Math.sin(t * 0.62) * 0.02;
        hat.visible = decoM.visible = reveal > 0.1; hat.scale.setScalar(lerp(0.5, 1, clamp01(ph))); hat.position.set(0, 8.1 + (1 - Math.min(1, ph)) * 12 + h * 0.6 + Math.max(0, ph - 1) * 6, -3);
        hat.rotation.set(-0.07 + wob.rx * 0.10 - h * 0.012, 0.05, -0.045 + wob.rz * 0.10 + sway + tilt.step(f.on.nod ? 0.3 : 0, dt));
        jHat.position.copy(hat.position); jHat.quaternion.copy(hat.quaternion); jHat.scale.copy(hat.scale);
        plume.scale.setScalar(pop(reveal, 0.35, 0.5)); plume.rotation.set(wob.rx * 0.55 + Math.sin(t * 1.3) * 0.03, 0, wob.rz * 0.75 + Math.sin(t * 0.9) * 0.05 + beat.pulse * 0.035 + h * 0.03);
        const pb0 = pop(reveal, 0, 0.35, 0.6); band.visible = knot.visible = reveal > 0.01; band.scale.set(1, lerp(0.7, 1, pb0), 1); band.position.y = (1 - pb0) * 3; knot.scale.setScalar(1); 
        tails.forEach((r, i) => { r.mesh.visible = reveal > 0.05; r.wind.set(-190 - 90 * Math.sin(t * 2.1 + i) - 60 * Math.sin(t * 5.3 + i * 2), 40 + 60 * Math.sin(t * 3.1 + i * 1.7), 70); r.update(f.matrix, dt, clamp01(reveal * 1.6)); });
        // eyepatch: up on the forehead; drops over the winking eye and flips back
        // one eye clearly more closed than the other for a moment: also catches soft winks
        winkT = Math.min(x.blinkL, x.blinkR) < 0.16 && Math.abs(x.blinkL - x.blinkR) > (winked ? 0.16 : 0.26) ? winkT + dt : 0; const wasW = winked; winked = winkT > 0.07 || x.wink > (winked ? 0.25 : 0.42);
        if (winked && !wasW) { side = x.blinkL > x.blinkR ? 1 : -1; hold = 0.35; } if (winked) hold = Math.max(hold, 0.12); hold -= dt;
        const fl = flip.step(hold > 0 ? 0 : 1, dt), sx = slide.step(side, dt); mark(f, v, ...(sx > 0 ? [473, 334] : [468, 105]));
        jPatch.position.set(sx * 3.15, 5.35, 7.05 - Math.abs(sx) * 0.55); jPatch.rotation.set(-fl * 2.42 + 0.1, sx * 0.24, 0, 'YXZ'); jPatch.scale.setScalar(pop(reveal, 0.4, 0.4) * (1.12 - 0.12 * clamp01(fl)));
        hoop.step(f, dt); jRing.position.set(-8.55, -1.5, -2.6); jRing.rotation.set(-f.pitch * 0.6 + hoop.rx * 1.2, -0.75, -f.roll * 0.85 + hoop.rz * 1.2, 'ZXY'); jRing.scale.setScalar(pop(reveal, 0.5, 0.35));
        decoRoot.updateMatrixWorld(true);

        // the parrot: flies in, then repeats everything a moment later
        const land = pop(reveal, 0.42, 0.5, 0.9), fly = 1 - clamp01(land), openNow = past(t, 0.17, 1);
        if (openNow > 0.45 && was <= 0.45) { birdY.kick(24); echo = 1; } was = openNow; echo = damp(echo, 0, 1.6, dt);
        chat -= dt; if (chat < -3.2) chat = 0.34; const idle = chat > 0 ? Math.abs(Math.sin(chat * 28)) * 0.35 : 0;
        const open = jaw.step(clamp01(Math.max(openNow * (0.86 + 0.14 * Math.sin(t * 31)), past(t, 0.17, 3) * 0.3, idle * reveal)), dt), by = birdY.step(0, dt);
        const wantWing = Math.max(openNow, fly, clamp01(by * 0.5)), w = wing.step(wantWing, dt); flapT += dt * (7 + 19 * wantWing);
        bird.visible = reveal > 0.42; bird.position.copy(perch).add(P.set(fly * 16, 0.5 + fly * 22 + Math.max(0, by), fly * 4)); shadeS.scale.set(9, 4.2, 1).multiplyScalar(clamp01(land)); shadeS.material.opacity = clamp01(land) * (1 - clamp01(by * 0.25)); bird.scale.setScalar(1.1 * lerp(0.35, 1, clamp01(land * 1.4)));
        bird.rotation.set(0.08 - by * 0.02, -0.16, birdRoll.step(wob.rz * 0.4 - 0.03 + sway * 1.5, dt));
        const bob = Math.exp(-beat.phase * 4) * (1 - w * 0.7), nodSide = Math.floor(beat.pos) % 2 ? 1 : -1;
        J.body.rotation.set(-0.12 + bob * 0.05, 0, nodSide * bob * 0.05); J.body.scale.set(1 + bob * 0.03, 1 - bob * 0.045, 1 + bob * 0.03);
        lookAt -= dt; if (lookAt < 0) { lookAt = 0.8 + Math.random() * 1.8; look = Math.random() < 0.55 ? -0.3 : (Math.random() - 0.4) * 0.6; }
        J.head.rotation.set(0.05 + bob * 0.2 - open * 0.34, damp(J.head.rotation.y, look, 11, dt), damp(J.head.rotation.z, past(t, 0.2, 2) * 1.5 + 0.1 * Math.sin(t * 0.8), 10, dt)); J.head.position.y = 7.5 - bob * 0.35 + open * 0.25;
        J.jaw.rotation.x = open * 1.05; J.crest.rotation.x = 0.35 - 0.62 * clamp01(x.browUp + x.eyesWide * 0.6 + open * 0.5) - bob * 0.08; J.crest.scale.set(1 + open * 0.25, 1 + 0.18 * open, 1);
        blinkAt -= dt; if (blinkAt < -0.16) blinkAt = 1.5 + Math.random() * 2.6; const blink = Math.max(blinkAt < 0 ? Math.sin((-blinkAt / 0.16) * Math.PI) : 0, past(t, 0.12, 4)), lid = lerp(-1.2 - open * 0.25, 0.62, blink) + 0.18 * past(t, 0.2, 3);
        J.lidL.rotation.x = J.lidR.rotation.x = lid; J.eyeL.rotation.set(0.05, 0.12 - J.head.rotation.y * 0.35, 0); J.eyeR.rotation.set(0.05, -0.12 - J.head.rotation.y * 0.35, 0);
        const beatWing = Math.sin(flapT); for (const [n, s] of [['L', 1], ['R', -1]] as const) { J['wing' + n].rotation.set(0.12 * w, -s * w * 1.2, s * (0.10 + w * (1.35 + 0.75 * beatWing)), 'ZYX'); J['tip' + n].rotation.set(0, 0, s * w * (0.25 + 0.55 * Math.cos(flapT))); J['tip' + n].scale.set(1, 0.72 + 0.5 * w, 1 + 0.7 * w); }
        J.tail.rotation.set(wob.rx * 0.3 + 0.1 * bob - 0.35 * w, 0, wob.rz * 0.5); J.patch.rotation.x = -2.5 * clamp01(pFlip.step(hold > 0 ? 1 : 0, dt)); J.shout.scale.setScalar(Math.max(0.001, clamp01(open * 1.6 - 0.5) * (0.85 + 0.25 * Math.sin(t * 26)))); J.shout.rotation.z = Math.sin(t * 17) * 0.05;
        rootJ.updateMatrixWorld(true);
        if (echo > 0.8) fluff.stream(26 * detail, dt, () => ({ x: perch.x + (Math.random() - 0.5) * 7, y: 6 + perch.y + Math.random() * 6, z: perch.z + 1 + Math.random() * 3, vx: (Math.random() - 0.3) * 18, vy: 6 + Math.random() * 14, life: 1.4 + Math.random(), s0: 1.7, s1: 1.4, gravity: 13, drag: 1.4, sway: 8, tumble: 0.7, rot: Math.random() * 6, vr: Math.random() * 3 - 1.5, ...[{ r: 0.1, g: 0.8, b: 0.72 }, { r: 1, g: 0.8, b: 0.2 }, { r: 1, g: 0.3, b: 0.5 }][Math.floor(Math.random() * 3)] }));
        fluff.opacity = reveal; fluff.update(dt);

        // gulls far behind
        flap.value += dt * 7.5;
        for (let i = 0; i < GN; i++) { const a = t * (0.16 + 0.03 * i) + i * 1.9, r = 16 + i * 2.6; P.set(Math.sin(a) * r, 15 + i * 2.6 + Math.sin(t * 0.7 + i) * 1.6, -14 - i * 3 + Math.cos(a) * 4); E.set(0.85, Math.cos(a) * 0.6, -0.35 * Math.cos(a), 'YXZ'); Q.setFromEuler(E); M.compose(P, Q, S.setScalar((0.95 + 0.1 * i) * pop(reveal, 0.3 + i * 0.06, 0.4))); gulls.setMatrixAt(i, M); }
        gulls.instanceMatrix.needsUpdate = true;
        // a smile pays out
        cheer = damp(cheer, x.smile > 0.5 ? 1 : 0, x.smile > 0.5 ? 9 : 3, dt); owed += dt * 17 * detail * (cheer > 0.4 && reveal > 0.8 ? cheer : 0) + (f.on.smile ? 5 : 0);
        while (owed >= 1) { owed--; const c = cash[next++ % CN]; if (c.on) continue; const back = Math.random() < 0.55; c.on = 1; c.z = back ? -13 - Math.random() * 9 : Math.random() * 7 - 1; c.x = back ? (Math.random() - 0.5) * 46 : (Math.random() < 0.5 ? -1 : 1) * (12.5 + Math.random() * 7); c.y = 27 + Math.random() * 9; c.vx = (Math.random() - 0.5) * 6; c.vy = -8 - Math.random() * 14; c.wa = 4 + Math.random() * 8; c.wb = 3 + Math.random() * 5; c.s = 0.85 + Math.random() * 0.45; }
        for (let i = 0; i < CN; i++) { const c = cash[i]; if (c.on) { c.vy -= 85 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.a += c.wa * dt; c.b += c.wb * dt; if (c.y < -34) c.on = 0; } E.set(c.a, c.b, 0); Q.setFromEuler(E); M.compose(P.set(c.x, c.y, c.z), Q, S.setScalar(c.on ? c.s * Math.max(0.001, reveal) : 0.0001)); coins.setMatrixAt(i, M); }
        coins.instanceMatrix.needsUpdate = true;
        // spray flies up on the first beat of each bar
        spray.stream((26 + beat.bar * 90) * detail, dt, () => { const s = Math.random() < 0.6 ? -1 : 1, b = beat.bar; return { x: s * (17 + Math.random() * 7), y: -19 - Math.random() * 6, z: Math.random() * 16 - 8, vx: -s * (3 + Math.random() * 16), vy: 22 + Math.random() * (18 + 34 * b), life: 0.9 + Math.random() * 0.9, s0: 0.22 + Math.random() * 0.5, s1: 0.12, gravity: 46, r: 0.93, g: 1, b: 1, a: 0.85 }; });
        mist.stream(4 * detail, dt, () => { const s = Math.random() < 0.5 ? -1 : 1; return { x: s * (15 + Math.random() * 9), y: -20 + Math.random() * 8, z: -6 - Math.random() * 10, vx: 4, vy: 3 + Math.random() * 3, life: 3 + Math.random() * 2, s0: 7, s1: 13, r: 0.85, g: 0.97, b: 0.96, a: 0.16 }; });
        spray.opacity = mist.opacity = reveal; spray.update(dt); mist.update(dt);
      },
      dispose() { for (const g of [head, torso, air]) g.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); for (const a of m.material ? [m.material].flat() : []) { (a as THREE.MeshStandardMaterial).map?.dispose(); a.dispose(); } }); paint.dispose(); sea.dispose(); },
    };
  },
};
/** Joins small coloured grids without welding (fast). */
function join(list: THREE.BufferGeometry[]) {
  const names = ['position', 'normal', 'uv', 'color'], g = new THREE.BufferGeometry(), idx: number[] = []; let n = 0;
  for (const a of list) { for (let i = 0; i < a.index!.count; i++) idx.push(n + a.index!.getX(i)); n += a.attributes.position.count; }
  for (const k of names) { const size = k === 'uv' ? 2 : 3, out = new Float32Array(n * size); let o = 0; for (const a of list) { out.set(a.attributes[k].array as Float32Array, o); o += a.attributes[k].array.length; } g.setAttribute(k, new THREE.BufferAttribute(out, size)); }
  g.setIndex(idx); return g;
}
/** Fine leather grain: cells with cracks between them, tiling. */
function hide(rnd: () => number) {
  const N = 256, G = 18, cx = new Float32Array(G * G), cy = new Float32Array(G * G); for (let i = 0; i < G * G; i++) { cx[i] = rnd(); cy[i] = rnd(); }
  const t = canvasTexture(N, N, (c) => {
    const d = c.createImageData(N, N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const gx = (x / N) * G, gy = (y / N) * G, ix = Math.floor(gx), iy = Math.floor(gy); let a = 9, b = 9;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const k = ((iy + j + G) % G) * G + ((ix + i + G) % G), dx = ix + i + cx[k] - gx, dy = iy + j + cy[k] - gy, q = dx * dx + dy * dy; if (q < a) { b = a; a = q; } else if (q < b) b = q; }
      const v = Math.min(210, 80 + (Math.sqrt(b) - Math.sqrt(a)) * 330) - 14 * ((x * 7 + y * 13) % 5) / 5, o = (y * N + x) * 4; d.data[o] = d.data[o + 1] = d.data[o + 2] = v; d.data[o + 3] = 255;
    }
    c.putImageData(d, 0, 0);
  }, { linear: true, repeat: [17, 8] });
  return t;
}
export default def;
