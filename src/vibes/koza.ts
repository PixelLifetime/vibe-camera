import { THREE, V, HEAD, mat, patch, fuzz, canvasTexture, Particles, FacePaint, Overlay, Ribbon, headShell, onHead, pop, Spring, Wobble, clamp01, damp, lerp, smooth01, noise3, TAU, type VibeDef } from '../kit/index.ts';

/** Malanka Goat: the carved wooden goat of the New Year masquerade. He snaps his jaw to the music, bleats when you do, and drops dead for effect. */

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
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  if (closed) { const n = g.attributes.normal as THREE.BufferAttribute, w = V(); for (let i = 0; i <= nv; i++) { const a = i * (nu + 1), b = a + nu; w.set(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize(); n.setXYZ(a, w.x, w.y, w.z); n.setXYZ(b, w.x, w.y, w.z); } }
  return g;
}
/** Round thing with half-axes. */
const egg = (x: number, y: number, z: number, w = 12, h = 8) => new THREE.SphereGeometry(1, w, h).scale(x, y, z);
/** Quick tube straight through the given points; r(k) is its radius. */
function wire(pts: THREE.Vector3[], r: (k: number) => number, sides = 5, flat = 1) {
  const n = pts.length - 1, t = V(), a = V(), b = V(), up = V(0.31, 0.2, 0.93);
  return grid(sides, n, (u, v, o) => {
    const i = Math.round(v * n), w = u * TAU, R = r(v); t.copy(pts[Math.min(n, i + 1)]).sub(pts[Math.max(0, i - 1)]).normalize();
    a.crossVectors(t, up).normalize(); b.crossVectors(a, t); o.copy(pts[i]).addScaledVector(a, Math.cos(w) * R).addScaledVector(b, Math.sin(w) * R * flat);
  }, true);
}
/** Many small parts in one draw call; each point has its own colour, roughness, metalness, kind and joint (an Object3D that may move). */
class Bag {
  private pos: number[] = []; private nor: number[] = []; private uvs: number[] = []; private col: number[] = []; private aux: number[] = []; private idx: number[] = [];
  add(g: THREE.BufferGeometry, ink: Ink, joint = 0, rough = 0.6, metal = 0, kind = 0) {
    const P = g.attributes.position.array, N = g.attributes.normal.array, U = g.attributes.uv?.array, I = g.index?.array, base = this.pos.length / 3, n = P.length / 3, p = V(), m = V(), c = new THREE.Color(), fn = typeof ink === 'function' ? ink : null;
    if (!fn) c.set(ink as THREE.ColorRepresentation);
    for (let i = 0, k = 0; i < n; i++, k += 3) {
      let q = kind; const u = U ? U[i * 2] : 0, v = U ? U[i * 2 + 1] : 0;
      if (fn) { const r = fn(c, u, v, p.set(P[k], P[k + 1], P[k + 2]), m.set(N[k], N[k + 1], N[k + 2])); if (typeof r === 'number') q = r; }
      this.pos.push(P[k], P[k + 1], P[k + 2]); this.nor.push(N[k], N[k + 1], N[k + 2]); this.uvs.push(u, v); this.col.push(c.r, c.g, c.b); this.aux.push(joint, rough, metal, q);
    }
    if (I) for (let i = 0; i < I.length; i++) this.idx.push(base + I[i]); else for (let i = 0; i < n; i++) this.idx.push(base + i);
    return this;
  }
  /** `key` and `chunk`: extra shader code after the colour is known (vKind, vObj, diffuseColor, roughnessFactor at hand). */
  mesh(joints: THREE.Object3D[], o: THREE.MeshStandardMaterialParameters = {}, soft = 0, key = '', code: { colour?: string; normal?: string; light?: string } = {}, uniforms: Record<string, THREE.IUniform> = {}) {
    const g = new THREE.BufferGeometry(), f = (a: number[], n: number) => new THREE.Float32BufferAttribute(a, n);
    g.setAttribute('position', f(this.pos, 3)); g.setAttribute('normal', f(this.nor, 3)); g.setAttribute('uv', f(this.uvs, 2)); g.setAttribute('color', f(this.col, 3)); g.setAttribute('aux', f(this.aux, 4)); g.setIndex(this.idx);
    const m = patch(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, ...o }), 'ukr' + key + joints.length, (s) => {
      s.uniforms.uJ = { value: joints.map((j) => j.matrixWorld) }; Object.assign(s.uniforms, uniforms);
      s.vertexShader = `attribute vec4 aux; varying vec3 vAux; varying vec3 vObj; varying vec2 vTex; uniform mat4 uJ[${joints.length}];\n` + s.vertexShader.replace('#include <beginnormal_vertex>', 'mat4 jm=uJ[int(aux.x+0.5)]; vec3 objectNormal=mat3(jm)*normal;').replace('#include <begin_vertex>', 'vec3 transformed=(jm*vec4(position,1.0)).xyz; vAux=aux.yzw; vObj=position; vTex=uv;');
      s.fragmentShader = `varying vec3 vAux; varying vec3 vObj; varying vec2 vTex; ${Object.keys(uniforms).map((k) => `uniform ${uniforms[k].value?.isTexture ? 'sampler2D' : typeof uniforms[k].value === 'number' ? 'float' : 'vec4'} ${k};`).join(' ')}\n` + s.fragmentShader
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=vAux.x; float vKind=vAux.z;' + (code.colour ?? '')).replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vAux.y;')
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

const RED = '#c4161c', GREEN = '#1f7a3a', GOLD = '#f2b21c', BLUE = '#1f4fae', CREAM = '#f6ead2';

// ---------------------------------------------------------------- the goat's head, carved
// Its own space: z runs along the muzzle, y up. At rest the muzzle dips by TILT, so `seen` turns a direction as we see it into its space.
const TILT = 0.5, seen = (x: number, y: number, z: number) => V(x, y, z).applyAxisAngle(V(1, 0, 0), -TILT);
const skullC = curve([[-4.4, 0.9, 0.9, -1.2], [-3.4, 3.1, 2.9, -2.4], [-1.6, 4.2, 3.7, -2.9], [0.4, 4.5, 3.9, -2.6], [2.3, 3.8, 3.2, -1.9], [4.4, 2.6, 2.5, -1.7], [7, 2.0, 2.15, -1.65], [9.3, 2.1, 2.05, -1.6], [10.6, 1.75, 1.35, -1.35], [11.2, 0.9, 0.4, -0.9]]);
const jawC = curve([[-0.6, 1.6, -1.7, -3.2], [1.4, 2.7, -1.7, -3.7], [4, 2.1, -1.75, -3.35], [7, 1.7, -1.7, -3.0], [9.2, 1.75, -1.62, -3.0], [10.3, 1.35, -1.6, -2.7], [10.7, 0.6, -1.7, -2.2]]);
const box = (c: (x: number, i: number) => number, z: number, a: number, o: THREE.Vector3, e = 0.74) => {
  const w = c(z, 1), t = c(z, 2), b = c(z, 3), m = (t * 0.45 + b * 0.55), s = Math.sin(a), k = Math.cos(a), q = (x: number) => Math.sign(x) * Math.abs(x) ** e;
  return o.set(w * q(s) * (k > 0 ? 1 - 0.12 * k : 1) + 0.16 * Math.sin(z * 0.45 + 0.6), m + (k > 0 ? t - m : m - b) * q(k), z);
};
/** Place on the carved head (a = 0 on top) with its normal. */
const onGoat = (z: number, a: number) => { const p = box(skullC, z, a, V()), du = box(skullC, z, a + 0.05, V()).sub(p), dv = box(skullC, z + 0.05, a, V()).sub(p); return { p, n: V().crossVectors(dv, du).normalize() }; };

const def: VibeDef = {
  id: 'koza',
  colors: ['#c4161c', '#ffd98a'],
  create({ rnd, detail }) {
    const head = new THREE.Group(), torso = new THREE.Group(), air = new THREE.Group();
    const between = (a: number, b: number) => a + rnd() * (b - a);

    // --- shaggy wool, turned outside: one card full of crimped strands, planted many times
    const lockG = grid(2, 4, (u, k, o) => { const x = u * 2 - 1; o.set(x * 0.5 * (1 - 0.25 * k), -k, 0.17 * Math.sin(k * 2.7) - 0.16 * x * x); });
    const uSwing = { value: new THREE.Vector4() }, strands = canvasTexture(384, 256, (c) => {
      c.clearRect(0, 0, 384, 256); c.lineCap = 'round';
      for (let q = 0; q < 3; q++) for (let i = 0; i < 74; i++) {
        const back = i < 40, x = q * 128 + 64 + (rnd() - 0.5) * 92, end = q * 128 + 64 + (x - q * 128 - 64) * (0.55 + rnd() * 0.65), L = 256 * (1 - 0.5 * rnd() ** 1.6 - 0.25 * (Math.abs(x - q * 128 - 64) / 46) ** 2) - 6, ph = rnd() * 6, wave = 3 + rnd() * 4, g = back ? 120 + rnd() * 60 : 185 + rnd() * 70, n = 14;
        for (let k = 0; k < n; k++) { const at = (m: number): [number, number] => [lerp(x, end, m) + Math.sin(m * 15 + ph) * wave * (0.3 + m), m * L], a = at(k / n), b = at((k + 1) / n), h = at((k + 0.5) / n); c.strokeStyle = `rgb(${g},${g},${g})`; c.lineWidth = lerp(back ? 7 : 5, 1.3, k / n); c.beginPath(); c.moveTo(...a); c.quadraticCurveTo(h[0] * 2 - (a[0] + b[0]) / 2, h[1], b[0], b[1]); c.stroke(); }
      }
    });
    const woolM = patch(new THREE.MeshStandardMaterial({ map: strands, alphaTest: 0.42, roughness: 1, side: THREE.DoubleSide, envMapIntensity: 0.55 }), 'kozawool', (s) => {
      s.uniforms.uSwing = uSwing;
      s.vertexShader = 'uniform vec4 uSwing; varying float vK;\n' + s.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 objectNormal=normalize(vec3(position.x*1.8,0.35,1.0));').replace('#include <begin_vertex>', `vec3 transformed=position; float k=-position.y, id=float(gl_InstanceID); vK=k; vMapUv=vec2((vMapUv.x+mod(id,3.0))/3.0,k*0.985+0.0); vMapUv.y=1.0-vMapUv.y;
        transformed.x+=k*k*(uSwing.x*0.9+0.05*sin(uSwing.w*1.9+id)); transformed.z+=k*k*(uSwing.y*0.9+0.05*sin(uSwing.w*1.3+id*1.7)+uSwing.z*0.14);`);
      s.fragmentShader = 'varying float vK;\n' + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb*=mix(vec3(0.30,0.21,0.15),vec3(1.0,0.97,0.91),smoothstep(-0.05,0.8,vK));').replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal*=faceDirection;');
    });
    const M = new THREE.Matrix4(), S = V(), X = V(), Y = V(), Z = V(), P = V(), Q = new THREE.Quaternion();
    const plant = (n: number, seat: (i: number, p: THREE.Vector3, down: THREE.Vector3, out: THREE.Vector3) => number) => {
      const im = new THREE.InstancedMesh(lockG, woolM, n), tone = [C('#f4ead3'), C('#e6d6b8'), C('#fbf5e6'), C('#cdb28a')], c = new THREE.Color();
      for (let i = 0; i < n; i++) {
        const len = seat(i, P, Y, Z); Y.normalize().negate(); X.crossVectors(Y, Z).normalize(); Z.crossVectors(X, Y).normalize();
        const w = len * between(0.42, 0.56) + 0.6; M.makeBasis(X, Y, Z).scale(S.set(w, len, w)).setPosition(P); im.setMatrixAt(i, M);
        c.copy(tone[Math.floor(rnd() * 3.3)]).multiplyScalar(between(0.82, 1.06)); im.setColorAt(i, c);
      }
      im.frustumCulled = false; return im;
    };

    // cap of wool, low over the ears
    const cap = new THREE.Group(); head.add(cap);
    const edge = (a: number) => { const s = Math.abs(a); return lerp(0.55, -0.02, smooth01((s - 0.45) / 0.75)) - 0.42 * smooth01((s - 1.7) / 0.9); };
    const baseM = mat.std({ color: '#8d7355', roughness: 1 }); cap.add(new THREE.Mesh(headShell((a) => edge(a) + 0.07, (_a, k) => 0.5 + 1.0 * Math.sin(k * Math.PI * 0.5), 40, 8), baseM));
    const nCap = Math.round(290 * (0.55 + 0.45 * detail));
    cap.add(plant(nCap, (i, p, down, out) => {
      const rim = i < 88, f = rim ? 0 : (i - 87.5) / (nCap - 88), a = (rim ? (i / 88) * TAU : (i * 2.39996) % TAU) - Math.PI, e0 = edge(a), e = lerp(e0 + (rim ? 0.03 : 0.08), 1.38, Math.pow(f, 1.2)); onHead(a, e, rim ? 1.0 + 0.35 * (i % 2) : 1.1 + f * 0.7, p);
      out.copy(p).sub(HEAD.center).normalize(); down.set(Math.sin(a) * Math.sin(e), -Math.cos(e), Math.cos(a) * Math.sin(e)).addScaledVector(out, rim ? 0.10 : 0.36); down.x += between(-0.25, 0.25); down.z += between(-0.2, 0.2);
      return between(3.8, 5.6) * (Math.abs(a) < 0.7 ? 0.62 : 1) * (rim ? 0.85 : 1);
    }));

    // the sheepskin coat's collar on the shoulders
    const coat = new THREE.Group(); torso.add(coat);
    const onCoat = (a: number, k: number, o: THREE.Vector3) => { const r = lerp(7.2, 18.2, k); return o.set(Math.sin(a) * r * 1.08, -12.8 - 6.4 * Math.pow(k, 1.35) - 3.6 * k * Math.max(0, Math.cos(a)), -4.4 + Math.cos(a) * r * 0.76 + 1.6 * Math.max(0, Math.cos(a))); };
    coat.add(new THREE.Mesh(grid(40, 6, (u, k, o) => { onCoat(u * TAU - Math.PI, k, o); o.y -= 0.3; }, true), baseM));
    const nCoat = Math.round(400 * (0.55 + 0.45 * detail));
    coat.add(plant(nCoat, (i, p, down, out) => {
      const f = Math.sqrt((i + 0.5) / nCoat), a = (i * 2.39996) % TAU - Math.PI, k = f; onCoat(a, k, p);
      down.set(Math.sin(a) * 0.62, -0.72, Math.cos(a) * 0.5).multiplyScalar(1); down.x += between(-0.3, 0.3); out.set(Math.sin(a) * 0.6, 0.75, Math.cos(a) * 0.7).normalize(); p.addScaledVector(out, 0.2);
      return between(6.2, 9.2) * lerp(0.7, 1, k);
    }));

    // --- the wooden goat
    const root = joint(0, 0, 0), neck = joint(0, 15.0, -0.6, root), skull = joint(0, 3.0, 0.4, neck), jaw = joint(0, -1.7, 0.2, skull), beard = joint(0, -2.7, 9.0, jaw), tongue = joint(0, -1.5, 5.5, jaw), tongue2 = joint(0, 0, 3.6, tongue);
    const eyes = [1, -1].map((s) => joint(s * 3.15 + 0.1, 2.45, 1.0, skull)), balls = eyes.map((e) => joint(0, 0, 0, e)), lids = eyes.map((e) => joint(0, 0, 0, e)), lows = eyes.map((e) => joint(0, 0, 0, e)), ears = [1, -1].map((s) => joint(s * 3.9, 2.3, -1.7, skull));
    eyes.forEach((e, i) => { e.rotation.set(-TILT, (i ? -1 : 1) * 0.2, 0, 'YXZ'); });
    const J = [root, neck, skull, jaw, beard, tongue, tongue2, ...balls, ...lids, ...lows, ...ears], id = (j: THREE.Object3D) => J.indexOf(j), sk = id(skull);
    const bag = new Bag(), wood = C('#c58a4a'), dark = C('#7c4a22'), pale = C('#e0ad69'), red = C(RED), mouthRed = C('#a50f16');
    bag.add(grid(18, 20, (u, v, o) => { box(skullC, -4.4 + 15.6 * v, u * TAU, o); const br = Math.exp(-(((o.z - 0.2) / 1.0) ** 2)); if (o.y > 1) o.y += 0.35 * br * Math.abs(o.x) * 0.3; }, true), (c, u, v, p) => {
      const z = p.z, a = Math.abs(u < 0.5 ? u : 1 - u) * 2; c.copy(wood).lerp(pale, clamp01(0.5 + 0.5 * noise3(p.x * 0.5, p.y * 0.5, z * 0.25)) * 0.5).lerp(dark, clamp01(a * 1.25 - 0.55) * 0.55 + 0.3 * Math.exp(-(((Math.abs(p.x) - 3.4) / 1.2) ** 2) - ((z - 1.4) / 2) ** 2));
      if (a > 0.8 && z > 0.6) { c.copy(mouthRed); return 2; } if (z > 9.9) { c.lerp(C('#4a2415'), 0.75); return 2; } return 1;
    }, sk, 0.62);
    // brows, nostrils, a carved six-petal rosette, chisel marks and dots in old paint
    const stamp = (g: THREE.BufferGeometry, z: number, a: number, spin: number, ink: Ink, lift = 0.04, kind = 2) => { const { p, n } = onGoat(z, a), q = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), n).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), spin)); bag.add(g.applyMatrix4(new THREE.Matrix4().compose(p.addScaledVector(n, lift), q, V(1, 1, 1))), ink, sk, 0.6, 0, kind); };
    const RZ = 3.1; stamp(egg(1.32, 1.32, 0.13, 26, 6), RZ, 0, 0, CREAM, 0.0); stamp(new THREE.TorusGeometry(1.36, 0.11, 5, 30), RZ, 0, 0, BLUE, 0.1);
    for (let i = 0; i < 6; i++) stamp(egg(0.25, 0.60, 0.12, 8, 6).translate(0, 0.62, 0.12), RZ, 0, (i / 6) * TAU, RED); stamp(egg(0.2, 0.2, 0.14, 8, 6).translate(0, 0, 0.16), RZ, 0, 0, GOLD);
    for (let i = 0; i < 6; i++) stamp(egg(0.12, 0.12, 0.1, 6, 5).translate(0, 0.98, 0.1), RZ, 0, ((i + 0.5) / 6) * TAU, GREEN);
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { stamp(egg(0.62, 0.115, 0.1, 8, 5).translate(s * 0.42, 0, 0), 5.3 + i * 0.95, 0, s * 0.62, [RED, GREEN, RED, BLUE][i]); stamp(egg(0.17, 0.17, 0.1, 7, 5), 4.8 + i * 1.15, s * 0.95, 0, [CREAM, GOLD, CREAM, GOLD][i]); }
    for (const s of [-1, 1]) {
      stamp(egg(0.52, 0.27, 0.2, 10, 6), 10.35, s * 0.62, s * 0.7, '#2a0f0c', 0.0); stamp(new THREE.TorusGeometry(0.5, 0.12, 5, 14).scale(1.05, 0.62, 1), 10.35, s * 0.62, s * 0.7, RED, 0.08);
      for (let i = 0; i < 6; i++) stamp(egg(0.15, 0.15, 0.09, 6, 5), 2.6 + 0.5 * Math.sin(i * 1.05), s * (1.5 + 0.12 * i), 0, i % 2 ? RED : CREAM);
    }
    bag.add(egg(2.3, 1.9, 2.2, 12, 8).translate(0.1, -1.9, 0.9), '#7a0a10', sk, 0.9, 0, 4);
    // jaw, pegs for teeth, a felt tongue
    bag.add(grid(16, 14, (u, v, o) => { box(jawC, -0.6 + 11.3 * v, u * TAU, o, 0.7); o.y += 1.7; o.z -= 0.2; }, true), (c, u, _v, p) => { const a = Math.abs(u < 0.5 ? u : 1 - u) * 2; c.copy(wood).lerp(dark, 0.18 + 0.4 * a); if (a < 0.36) { c.copy(mouthRed); return 2; } if (a < 0.46) { c.copy(red); return 2; } return 1; }, id(jaw), 0.62);
    for (let i = 0; i < 6; i++) { const a = (i - 2.5) * 0.3; bag.add(put3(new THREE.BoxGeometry(0.5, 0.95, 0.34), Math.sin(a) * 1.4, 0.42 + 0.05 * (i % 2), 8.0 + Math.cos(a) * 1.75, 0, a, (i % 3 - 1) * 0.08), (c, _u, _v, p) => { c.set('#f3e2b8'); if (p.y < 0.2) c.multiplyScalar(0.7); }, id(jaw), 0.5, 0, 2); }
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) bag.add(put3(new THREE.BoxGeometry(0.34, 0.7, 0.62), s * (1.72 - i * 0.02) + 0.1, -1.75, 5.2 + i * 1.25, 0, 0, 0), '#ecd9ab', sk, 0.5, 0, 2);
    bag.add(egg(1.15, 0.32, 2.3, 12, 8).translate(0, 0.1, 1.8), (c, _u, _v, p) => { c.set('#e0424a').lerp(mouthRed, clamp01(0.6 - p.z * 0.2)); if (Math.abs(p.x) < 0.16) c.multiplyScalar(0.8); }, id(tongue), 0.75, 0, 4);
    bag.add(egg(1.2, 0.34, 2.1, 12, 8).translate(0, 0, 1.4), (c, _u, _v, p) => { c.set('#ea5058'); if (Math.abs(p.x) < 0.14) c.multiplyScalar(0.82); }, id(tongue2), 0.75, 0, 4);
    // eyes: turned wooden balls, amber, with the bar pupils of a goat
    // a patch on the ball, `e` 2 = round, higher = like a rounded bar
    const R = 1.82, cap3 = (r: number, w: number, h: number, nx = 18, ny = 4, e = 2) => grid(nx, ny, (u, v, o) => { const a = u * TAU, cs = Math.cos(a), sn = Math.sin(a), q = v / Math.pow(Math.abs(cs) ** e + Math.abs(sn) ** e, 1 / e); o.set(Math.sin(cs * q * w), Math.sin(sn * q * h), 0); o.z = Math.sqrt(Math.max(0, 1 - o.x * o.x - o.y * o.y)); o.multiplyScalar(r); }, true);
    eyes.forEach((_, i) => {
      const b = id(balls[i]), s = i ? -1 : 1;
      bag.add(egg(R, R, R, 22, 14), '#fdf6e4', b, 0.16); bag.add(cap3(R * 1.012, 0.58, 0.58, 26, 6), (c, _u, v) => { c.set('#ffb524').lerp(C('#7a3006'), smooth01((v - 0.62) / 0.38)); }, b, 0.12);
      bag.add(cap3(R * 1.03, 0.40, 0.19, 20, 4, 5), '#140c10', b, 0.08); bag.add(cap3(R * 1.055, 0.12, 0.12, 8, 2).rotateX(-0.34).rotateY(0.30), '#ffffff', b, 0.1, 0, 5); bag.add(cap3(R * 1.055, 0.06, 0.06, 6, 1).rotateX(0.25).rotateY(-0.32), '#fff4d8', b, 0.1, 0, 5);
      const lid = grid(20, 6, (u, v, o) => { const a = u * TAU, e = v * Math.PI * 0.5; o.set(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)).multiplyScalar(R * 1.10); if (v === 0) o.multiplyScalar(0.94); }, true);
      bag.add(lid.clone(), (c, _u, v) => { if (v < 0.2) { c.set('#2b1410'); return 2; } c.copy(v < 0.42 ? C(BLUE) : wood); return v < 0.42 ? 2 : 1; }, id(lids[i]), 0.6);
      bag.add(lid.clone().rotateX(Math.PI), (c, _u, v) => { if (v < 0.2) { c.set('#2b1410'); return 2; } c.copy(wood).lerp(dark, 0.25); return 1; }, id(lows[i]), 0.6);
      for (let k = 0; k < 5; k++) { const a = Math.PI / 2 + (k - 2) * 0.36; bag.add(wire([V(Math.cos(a) * R * 1.08, 0.05, Math.sin(a) * R * 1.08), V(Math.cos(a) * R * 1.3, 0.12, Math.sin(a) * R * 1.34), V(Math.cos(a) * R * 1.45, 0.42, Math.sin(a) * R * 1.46)], (q) => 0.085 * (1.1 - q), 4), '#1c0e0c', id(lids[i]), 0.6); }
      // bushy carved brow
      bag.add(wire([0, 0.25, 0.5, 0.75, 1].map((q) => seen(s * (1.0 + q * 3.4), 4.1 + Math.sin(q * Math.PI * 0.8) * 0.85 - q * 0.3, 3.4 - q * 1.5)), (q) => 0.42 * Math.sin((q * 0.8 + 0.12) * Math.PI) + 0.06, 6, 0.7), (c, _u, v) => { c.set(Math.floor(v * 8) % 2 ? '#3a1d10' : '#542b16'); return 2; }, sk, 0.6);
      // ear: sheepskin outside, red felt inside
      const er = id(ears[i]), ear = (off: number, k: number) => grid(8, 10, (v, u, o) => { const w = 1.72 * k * Math.sin(Math.pow(u * 0.95 + 0.05, 0.6) * Math.PI) ** 0.8, x = v * 2 - 1; o.set(s * u * 6.4 * (0.94 + 0.06 * k), x * w - 1.1 * u * u + 0.4 * u, -0.7 * x * x * w * 0.5 + off * Math.sin(u * Math.PI) - 0.5 * u); });
      bag.add(ear(-0.2, 1), (c, _u, v, p) => { c.set('#c9a679').lerp(C('#7a5636'), clamp01(0.5 + 0.7 * noise3(p.x * 1.4, p.y * 4, 3)) * 0.6 * (0.4 + v)); }, er, 0.95, 0, 4); bag.add(ear(0.12, 0.72), (c, _u, v) => { c.set('#c9343a').lerp(C('#7a1016'), 1 - v); }, er, 0.95, 0, 4);
    });
    // horns: ridged, wound with ribbon
    for (const s of [-1, 1]) {
      const pts = [[1.6, 2.9, 0.3], [2.3, 5.4, 0.2], [3.7, 7.8, -0.7], [6.0, 9.4, -2.0], [8.5, 9.6, -3.1], [10.2, 8.5, -3.6]].map(([x, y, z]) => seen(s * x + (s > 0 ? 0.1 : 0), y + (s > 0 ? 0.35 : 0), z)), cv = new THREE.CatmullRomCurve3(pts).getPoints(46);
      bag.add(wire(cv, (k) => (1.28 * Math.pow(1 - k, 0.72) + 0.09) * (1 + 0.09 * Math.sin(k * 74)), 10), (c, u, v) => { const t = (v * 6.2 + u * s + 9) % 1; if (v > 0.1 && v < 0.86 && t < 0.34) { c.set(Math.abs(t - 0.17) < 0.045 ? GOLD : RED); if (t < 0.03 || t > 0.31) c.multiplyScalar(0.6); return 4; } c.set('#a9804f').lerp(C('#4a2f1c'), clamp01(v * 1.1 - 0.1)).multiplyScalar(0.9 + 0.2 * Math.sin(v * 74)); return 1; }, sk, 0.55);
      bag.add(egg(0.62, 0.62, 0.62, 10, 8).applyMatrix4(new THREE.Matrix4().setPosition(cv[46])), GOLD, sk, 0.22, 1);
    }
    // between the horns: loops of ribbon, rye and straw
    const tuft = seen(0, 3.7, 1.0), cols = [RED, GREEN, GOLD, BLUE];
    for (let i = 0; i < 11; i++) { const a = (i / 11) * TAU + 0.2, L = i % 2 ? 2.5 : 1.95, dir = seen(Math.cos(a), Math.sin(a) * 0.8 + 0.18, 0.55 + 0.3 * (i % 2)).normalize(), side = V().crossVectors(dir, seen(0, 0, 1)).normalize(), up = V().crossVectors(side, dir); bag.add(grid(2, 12, (u, v, o) => { const t = v * TAU; o.copy(tuft).addScaledVector(dir, (1 - Math.cos(t)) * 0.5 * L).addScaledVector(up, Math.sin(t) * 0.62 * Math.sin(v * Math.PI)).addScaledVector(side, (u - 0.5) * 1.15 * (0.45 + 0.75 * Math.sin(v * Math.PI))); }), cols[i % 4], sk, 0.42, 0, 4); }
    bag.add(egg(0.72, 0.72, 0.72, 12, 9).translate(tuft.x, tuft.y, tuft.z).translate(...seen(0, 0.1, 0.9).toArray()), GOLD, sk, 0.25, 1);
    const straw = C('#eac25e'), straw2 = C('#b98429');
    for (let i = 0; i < 13; i++) {
      const f = i / 12, a = (f - 0.5) * 2.0 + between(-0.08, 0.08), len = between(4.6, 6.4) * (1 - 0.22 * Math.abs(f - 0.5) * 2), dir = seen(Math.sin(a), Math.cos(a), between(-0.35, 0.1)).normalize(), side = V().crossVectors(dir, seen(0, 0, 1)).normalize(), fw = V().crossVectors(side, dir), at = (k: number, x = 0, z = 0) => V().copy(tuft).addScaledVector(dir, k * len).addScaledVector(side, x + 0.5 * Math.sin(a) * k * k).addScaledVector(fw, z);
      bag.add(wire([at(0), at(0.45), at(1)], () => 0.075, 4), straw, sk, 0.6, 0, 4);
      for (let j = 0; j < 9; j++) { const k = 0.6 + j * 0.062, s = j % 2 ? 1 : -1; bag.add(wire([at(k), at(k + 0.055, s * 0.2, 0.12), at(k + 0.13, s * 0.16, 0.1)], (q) => 0.02 + 0.17 * Math.sin((q * 0.8 + 0.1) * Math.PI), 4), j % 3 ? straw : straw2, sk, 0.55, 0, 4); if (j > 2) bag.add(wire([at(k + 0.1, s * 0.16), at(k + 0.36, s * 0.55, 0.1)], (q) => 0.028 * (1.2 - q), 3), '#ffe39a', sk, 0.6, 0, 4); }
    }
    for (let i = 0; i < 16; i++) { const a = between(-1.5, 1.5), l = between(2.2, 4.4), d = seen(Math.sin(a), Math.cos(a) * 0.8, between(0.2, 0.8)).normalize(); bag.add(wire([V().copy(tuft), V().copy(tuft).addScaledVector(d, l * 0.6), V().copy(tuft).addScaledVector(d, l).add(seen(Math.sign(a) * 0.5, -0.5, 0.2))], () => 0.06, 3), i % 3 ? straw : straw2, sk, 0.6, 0, 4); }
    // beard of flax
    for (let i = 0; i < 28; i++) { const a = (i / 28) * TAU, r = 0.35 + 0.75 * rnd(), x = Math.cos(a) * r * 1.35, z = Math.sin(a) * r, L = between(3.9, 5.4) * (1.15 - 0.4 * Math.abs(x)); bag.add(wire(Array.from({ length: 8 }, (_, k) => V(x * (1 + 0.5 * Math.sin(k * 0.45)) * (1 - 0.35 * (k / 7) ** 2) + 0.12 * Math.sin(k * 1.7 + i), 0.5 - (k / 7) * L, z + 0.3 * Math.sin(k * 0.7) + 0.1 * Math.cos(k * 1.9 + i))), (k) => 0.27 * Math.sin((k * 0.86 + 0.14) * Math.PI) + 0.03, 4), (c, _u, v) => { c.set(i % 3 ? '#ead9a6' : '#cbb27a').multiplyScalar(0.72 + 0.4 * v); }, id(beard), 0.7, 0, 4); }
    bag.add(wire(Array.from({ length: 13 }, (_, k) => { const a = (k / 12) * TAU; return V(Math.cos(a) * 1.3, 0.05, Math.sin(a) * 1.05); }), () => 0.2, 5), RED, id(beard), 0.5, 0, 4);
    // a carved neck, and a rope of straw that ties it to the cap
    bag.add(wire([V(0, -2.4, -0.4), V(0, 0, -0.3), V(0, 1.6, -0.2), V(0, 3, 0)], (k) => 3.0 - 0.5 * Math.sin(k * Math.PI), 12), (c, _u, v) => { c.copy(dark).lerp(wood, v * 0.7); return 1; }, id(neck), 0.65);
    const rope = (r: number, y: number, z: number, thick: number, jn: number) => { for (const ph of [0, Math.PI]) bag.add(wire(Array.from({ length: 61 }, (_, k) => { const a = (k / 60) * TAU, t = a * 11 + ph; return V(Math.sin(a) * (r + Math.cos(t) * thick * 0.7), y + Math.sin(t) * thick * 0.7 + 0.5 * Math.cos(a) * -1, z + Math.cos(a) * (r * 1.02 + Math.cos(t) * thick * 0.7)); }), () => thick, 6), (c, u) => { c.set('#d9a945').lerp(C('#a87420'), 0.5 + 0.5 * Math.sin(u * TAU * 4)); }, jn, 0.6, 0, 4); };
    rope(5.0, 15.5, -1.2, 0.5, 0);
    for (let i = 0; i < 9; i++) { const a = i * 0.7 + 0.2; bag.add(wire([V(Math.sin(a) * 5, 15.4, -1.2 + Math.cos(a) * 5), V(Math.sin(a) * 6.3, 15.8 + between(-0.6, 0.9), -1.2 + Math.cos(a) * 6.4), V(Math.sin(a) * 7.3, 15.2 + between(-0.8, 0.9), -1.2 + Math.cos(a) * 7.5)], () => 0.06, 3), straw, 0, 0.6, 0, 4); }

    // brass sleigh bells: on the rope, and on a red strap over the coat
    const bell = (r: number) => { const g = egg(r, r, r, 13, 8), rim = new THREE.TorusGeometry(r * 1.02, r * 0.09, 4, 14).rotateX(Math.PI / 2), loop = new THREE.TorusGeometry(r * 0.26, r * 0.08, 3, 8).translate(0, r * 1.18, 0); return [g, rim, loop]; };
    const brass: Ink = (c, _u, _v, p, n) => { c.set('#f0b646').lerp(C('#8a5514'), clamp01(0.35 - n.y * 0.6)); };
    const bells = Array.from({ length: 5 }, (_, i) => { const a = (i - 2) * 0.46, j = joint(Math.sin(a) * 5.5, 14.75 - 0.4 * Math.cos(a), -1.2 + Math.cos(a) * 5.7, root); J.push(j); for (const g of bell(0.72)) bag.add(g.translate(0, -0.85, 0), brass, J.length - 1, 0.24, 1); bag.add(new THREE.BoxGeometry(0.9, 0.13, 0.13).translate(0, -1.42, 0.42), '#2a1606', J.length - 1, 0.7); return j; });
    const goat = bag.mesh(J, { envMapIntensity: 0.9 }, 0.12, 'koza', {
      colour: `float woody=step(0.5,vKind)*step(vKind,2.5);
        if(woody>0.5){ vec3 q=vObj; float wn=sin(q.x*1.1+q.z*0.4)+sin(q.y*1.6-q.z*0.55+1.3); float rr=length(vec2(q.x*0.8+1.9,q.y+3.4))+wn*0.16; float ring=0.5+0.5*sin(rr*13.0+sin(q.z*0.7)*1.4), fib=0.5+0.5*sin((q.x*3.1+q.y*2.3)*9.0+sin(q.z*1.7)*3.0);
          float g=ring*ring*0.5+fib*0.16; float w=vKind<1.5?1.0:0.4; diffuseColor.rgb*=1.0-w*g*vec3(0.40,0.54,0.66); roughnessFactor+=0.12*g; }`,
      normal: 'vec3 facet=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition))); if(woody>0.5){ if(dot(facet,normal)<0.0) facet=-facet; normal=normalize(mix(normal,facet,0.5)); }',
      light: 'if(vKind>4.5) outgoingLight=diffuseColor.rgb;',
    });
    head.add(goat);
    // the coat's bells
    const cbJ = [joint()], cb = new Bag(), strapAt = (u: number, o: THREE.Vector3) => { const a = (u - 0.5) * 2.5; onCoat(a, 0.42 + 0.1 * Math.cos(a), o); o.y += 1.1; o.z += 1.7 * Math.cos(a) + 0.3; o.x *= 1.04; return o; };
    cb.add(grid(30, 2, (u, v, o) => { strapAt(u, o); o.y += (v - 0.5) * 0.95; o.z -= (v - 0.5) * 0.4; }), (c, u, v) => { c.set(Math.abs(v - 0.5) > 0.4 ? '#7e0c10' : RED); }, 0, 0.5);
    const coatBells = Array.from({ length: 7 }, (_, i) => { const p = strapAt((i + 0.5) / 7, V()), j = joint(p.x, p.y, p.z + 0.3, cbJ[0]); cbJ.push(j); for (const g of bell(1.0)) cb.add(g.translate(0, -1.1, 0), brass, cbJ.length - 1, 0.22, 1); cb.add(new THREE.BoxGeometry(1.25, 0.17, 0.16).translate(0, -1.9, 0.62), '#2a1606', cbJ.length - 1, 0.7); return j; });
    coat.add(cb.mesh(cbJ, {}, 0.1, 'kozab'));

    // --- the star on its pole: paper on a frame, a light inside
    const star = joint(), starG = new THREE.Group(), pole = joint(), sb = new Bag(); air.add(starG);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU, big = i % 2 === 0, R1 = big ? 11.2 : 9.4, r0 = 4.9, hw = Math.PI / 8, mid = V(0, 0, 0.9), tip = V(Math.sin(a) * R1, Math.cos(a) * R1, 0.2), rot = big ? [RED, '#8f0d14'] : i % 4 === 1 ? [BLUE, '#143a86'] : [GREEN, '#12552a'];
      for (const s of [-1, 1]) { const n = V(Math.sin(a + s * hw) * r0, Math.cos(a + s * hw) * r0, 0); sb.add(grid(2, 14, (u, v, o) => { const e = V().lerpVectors(n, tip, v), m = V().lerpVectors(V(Math.sin(a) * r0 * 0.6, Math.cos(a) * r0 * 0.6, 1.3).add(mid.clone().multiplyScalar(0.2)), tip, v); o.lerpVectors(m, e, u); }), (c, u, v) => { c.set(rot[s > 0 ? 0 : 1]); if (v > 0.28 && v < 0.36) c.set(GOLD); else if (v > 0.44 && v < 0.5) c.set(CREAM); else if (v > 0.62 && v < 0.67) c.set(GOLD); if (u > 0.8) c.set('#e8b53a'); }, 0, 0.7, 0, 6); sb.add(wire([n, V().lerpVectors(n, tip, 0.5), tip], () => 0.13, 4), GOLD, 0, 0.3, 0.8); }
      for (let k = 0; k < 7; k++) { const b = a + (k - 3) * 0.42, d = V(Math.sin(b), Math.cos(b), 0); sb.add(wire([tip, tip.clone().addScaledVector(d, 0.8).add(V(0, 0, 0.3)), tip.clone().addScaledVector(d, 1.5)], (q) => 0.13 * (1.2 - q), 3), k % 2 ? GOLD : big ? CREAM : RED, 0, 0.7, 0, 6); }
    }
    for (const [n, r, l, c, z] of [[24, 4.0, 1.9, CREAM, 1.5], [18, 2.9, 1.7, RED, 1.9], [12, 1.7, 1.6, GOLD, 2.3]] as const) for (let i = 0; i < n; i++) { const a = (i / n) * TAU, d = V(Math.sin(a), Math.cos(a), 0); sb.add(egg(0.42, l * 0.62, 0.12, 6, 5).applyMatrix4(new THREE.Matrix4().makeRotationZ(-a).setPosition(d.x * r, d.y * r, z)), c, 0, 0.7, 0, 6); }
    sb.add(egg(1.7, 1.7, 0.7, 18, 10).translate(0, 0, 2.5), '#fff1c0', 0, 0.5, 0, 5);
    sb.add(wire([V(0, 0, -0.6), V(0.2, -20, -0.8), V(0, -44, -1)], () => 0.42, 7), (c, u, v) => { c.set((v * 14 + u) % 1 < 0.4 ? RED : '#e9d5a8'); }, 1, 0.6);
    const starM = sb.mesh([star, pole], { emissive: '#000000' }, 0, 'kozas', { light: 'if(vKind>5.5) outgoingLight+=diffuseColor.rgb*(0.30+0.55*exp(-dot(vObj.xy,vObj.xy)*0.018)); else if(vKind>4.5) outgoingLight=vec3(1.0,0.86,0.55);' });
    starG.add(starM);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ color: '#ffb245', opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, map: canvasTexture(64, 64, (c) => { const g = c.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,220,150,1)'); g.addColorStop(0.4, 'rgba(255,190,90,0.35)'); g.addColorStop(1, 'rgba(255,150,40,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); }) })); glow.position.z = -1.2; starG.add(glow);

    // --- long ribbons from the horns
    const satin = cols.map((c) => mat.satin(c, { roughness: 0.42 })), roots = [[6.6, 1], [-6.6, 0], [7.6, 3], [-7.6, 2], [-5.4, 3], [5.4, 0]] as const;
    const hang = roots.map(([x]) => seen(x, Math.abs(x) < 6 ? 8.6 : Math.abs(x) < 7 ? 9.0 : 9.2, Math.abs(x) < 6 ? -3.2 : -3.4));
    const tails = roots.map(([x, c], i) => { const r = new Ribbon(V(), V(1, 0, 0.35 * Math.sign(-x)), satin[c], { length: 19 + (i % 3) * 2.6, width: 1.25, points: 12, stiffness: 0.14, damping: 1.7, collide: 12.4 }); r.gravity = 330 + 30 * (i % 3); head.add(r.mesh); return r; });

    // --- snow, straw and grain
    const bits = canvasTexture(192, 64, (c) => {
      c.clearRect(0, 0, 192, 64); c.lineCap = 'round'; c.strokeStyle = '#b57f22'; c.lineWidth = 9; c.beginPath(); c.moveTo(8, 36); c.quadraticCurveTo(32, 26, 56, 32); c.stroke(); c.strokeStyle = '#ffd977'; c.lineWidth = 5; c.stroke();
      c.fillStyle = '#a8701c'; c.beginPath(); c.ellipse(96, 32, 13, 22, 0, 0, TAU); c.fill(); c.fillStyle = '#f0b848'; c.beginPath(); c.ellipse(94, 31, 9, 18, 0, 0, TAU); c.fill(); c.strokeStyle = '#8a5510'; c.lineWidth = 3; c.beginPath(); c.moveTo(97, 14); c.lineTo(97, 50); c.stroke();
      const g = c.createRadialGradient(160, 32, 0, 160, 32, 26); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.45, 'rgba(255,255,255,0.8)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(128, 0, 64, 64);
    });
    const chaff = new Particles({ max: 90, map: bits, cols: 3, fadeIn: 0.03, fadeOut: 0.25 }), snow = new Particles({ max: 90, map: bits, cols: 3, fadeIn: 0.15, fadeOut: 0.2 }); air.add(chaff.mesh, snow.mesh);
    const fling = (n: number, from: THREE.Vector3, power: number) => { for (let i = 0; i < n; i++) { const a = Math.random() * TAU, u = 0.35 + Math.random() * 0.8, st = Math.random() < 0.6; chaff.emit({ x: from.x + Math.cos(a) * 2, y: from.y + Math.random() * 2, z: from.z - 1, vx: Math.cos(a) * 26 * power * (0.4 + Math.random() * 0.6), vy: 30 * u * power, vz: -(5 + Math.random() * 13) * power, life: 1 + Math.random() * 0.8, s0: st ? 2.6 + Math.random() * 1.4 : 0.85, s1: st ? 2.4 : 0.8, rot: Math.random() * 6, vr: Math.random() * 10 - 5, gravity: 62, drag: 0.9, frame: st ? 0 : 1, tumble: st ? 0.4 : 0.2 }); } };

    // --- frost and firelight on the face
    const paint = new FacePaint(`vec3 extra(vec3 col, vec3 skin, vec2 uv, vec4 make, vec3 n, float amount){
        float s=smoothstep(0.15,0.9,n.x), b=smoothstep(0.2,0.95,-n.x); float l=0.3+luma(skin); return col+(vec3(0.31,0.15,0.03)*s*(0.85+0.15*sin(uTime*7.0+sin(uTime*3.1)*2.0))+vec3(0.03,0.09,0.26)*b)*l*amount; }`);
    paint.shadeTop(0.13, 0.55);
    for (const [i, s] of [[425, 1], [205, -1]] as const) { const [x, y] = paint.at(i), p = new Path2D(); p.ellipse(x + s * 6, y - 26, 62, 50, 0, 0, TAU); paint.soft(paint.make, p, 'rgba(214,40,48,0.30)', 26); }
    { const [x, y] = paint.at(4), p = new Path2D(); p.ellipse(x, y - 4, 34, 26, 0, 0, TAU); paint.soft(paint.make, p, 'rgba(214,48,56,0.22)', 16); }

    const night = new Overlay(`
      vec2 q=vec2(uv.x*uAspect,uv.y+0.20*(1.0-uAmount)); float ed=length((uv-vec2(0.5,0.56))*vec2(1.25*min(uAspect*1.7,1.0),1.0));
      col=vec3(0.035,0.06,0.19); a=smoothstep(0.36,0.85,ed)*0.62*uAmount;
      float hB=0.118+0.016*sin(q.x*9.0+1.0)+0.008*sin(q.x*23.0), hA=0.062+0.018*sin(q.x*6.0+3.2);
      lay(col,a,mix(vec3(0.10,0.15,0.34),vec3(0.42,0.52,0.80),smoothstep(-0.10,0.0,q.y-hB)),smoothstep(0.004,-0.002,q.y-hB));
      for(int i=0;i<3;i++){ float cx=uAspect*(i==0?0.12:i==1?0.66:0.93), s=i==1?0.62:0.86; vec2 h=(q-vec2(cx,0.112+0.016*sin(cx*9.0+1.0)+0.008*sin(cx*23.0)))/s;
        float smoke=noise(vec2(h.x*70.0+sin(h.y*50.0+uTime)*1.5,h.y*40.0-uTime*0.8))*smoothstep(0.016,0.0,abs(h.x-0.022-0.10*max(0.0,h.y-0.07)))*smoothstep(0.17,0.07,h.y)*step(0.06,h.y); lay(col,a,vec3(0.62,0.68,0.86),smoke*0.6);
        lay(col,a,vec3(0.50,0.44,0.52),step(abs(h.x-0.022),0.0055)*step(0.03,h.y)*step(h.y,0.072)); lay(col,a,vec3(0.93,0.96,1.0),step(abs(h.x-0.022),0.0068)*step(0.069,h.y)*step(h.y,0.074));
        lay(col,a,mix(vec3(0.44,0.50,0.74),vec3(0.70,0.74,0.92),smoothstep(-0.01,0.028,h.y)),step(abs(h.x),0.036)*step(-0.03,h.y)*step(h.y,0.027));
        for(int j=0;j<2;j++){ vec2 w=h-vec2(j==0?-0.017:0.017,0.011); lay(col,a,vec3(0.16,0.30,0.62),step(abs(w.x),0.0092)*step(abs(w.y),0.0098)); lay(col,a,vec3(1.0,0.76,0.34),step(abs(w.x),0.0070)*step(abs(w.y),0.0078)*step(0.0009,abs(w.x))*step(0.0009,abs(w.y-0.002))); lit+=exp(-dot(w,w)*2600.0); }
        float rx=abs(h.x)*0.86, ry=h.y-0.024, eave=0.0035*sin(h.x*190.0); lay(col,a,vec3(0.42,0.31,0.27),smoothstep(0.002,-0.001,max(rx+ry-0.043,-0.004-ry))); lay(col,a,mix(vec3(0.60,0.69,0.94),vec3(0.95,0.97,1.0),smoothstep(0.0,0.03,ry+eave)),smoothstep(0.002,-0.001,max(rx+ry-0.046,0.003-ry+eave))); }
      lay(col,a,mix(vec3(0.10,0.15,0.36),vec3(0.46,0.56,0.84),smoothstep(-0.09,0.0,q.y-hB+0.014)),smoothstep(0.004,-0.002,q.y-hB+0.014+0.004*sin(q.x*40.0)));
      lay(col,a,vec3(1.0,0.66,0.24),min(0.55,lit*0.42)*(0.85+0.15*uBeat));
      float d=q.y-hA; lay(col,a,mix(vec3(0.24,0.32,0.62),vec3(0.84,0.90,1.0),smoothstep(-0.07,0.004,d)+0.10*noise(q*vec2(60.0,120.0))-0.05)+vec3(0.5,0.6,0.7)*step(0.94,hash21(floor(q*110.0)))*smoothstep(0.16,0.05,length(fract(q*110.0)-0.5))*(0.5+0.5*sin(uTime*2.0+q.x*90.0)),smoothstep(0.003,-0.002,d));
      float warm=exp(-3.0*length((uv-vec2(1.02,0.10))*vec2(uAspect,0.8))/0.55)*0.5*uAmount; lay(col,a,vec3(1.0,0.58,0.20),warm*0.55);`,
      { head: 'float lit=0.0; void lay(inout vec3 c,inout float a,vec3 k,float m){ float n=m+a*(1.0-m); c=(k*m+c*a*(1.0-m))/max(n,1e-4); a=n; }' });

    // --- life
    const wob = new Wobble(1.7, 0.3, 0.8), jawS = new Spring(0, 9, 0.5), fall = new Spring(0, 1.5, 0.36), hop = new Spring(0, 3.2, 0.3), nodS = new Spring(0, 3, 0.35), earS = [new Spring(0, 3.4, 0.25), new Spring(0, 3.4, 0.25)], beardZ = new Spring(0, 2.2, 0.25), beardX = new Spring(0, 2.2, 0.25);
    let limp = 0, sad = 0, calm = 0, downFor = 0, side = 1, bleat = 0, lookT = 0, lookX = 0, lookY = 0, blinkAt = 2, asleep = false, snowOwed = 0, was = 0;
    const H = V(), wq = new THREE.Quaternion(), e2 = new THREE.Euler();
    return {
      head, torso, air, paint, overlays: [night],
      grade: { exposure: 0.76, contrast: 1.1, saturation: 1.0, shadows: '#0b1a52', highlights: '#ffeccc', toning: 0.36, vignette: 0.6, vignetteColor: '#060b22', bloom: 0.25 },
      update(f, dt, t, reveal, beat) {
        const x = f.expr;
        if (was <= 0.001 && reveal > 0) { limp = sad = calm = downFor = bleat = 0; asleep = false; fall.x = fall.v = hop.x = hop.v = 0; } was = reveal;
        wob.step(f, dt); uSwing.value.set(wob.rz * 1.1, -wob.rx, beat.pulse, t);
        const pCap = pop(reveal, 0, 0.42, 1.1), pGoat = pop(reveal, 0.2, 0.5, 1.6), pStar = pop(reveal, 0.42, 0.5, 1.2), pCoat = pop(reveal, 0.05, 0.45, 0.9);
        cap.visible = reveal > 0.005; cap.scale.setScalar(lerp(0.72, 1, clamp01(pCap)) + Math.max(0, pCap - 1) * 0.5); cap.position.y = (1 - Math.min(1, pCap)) * 3; coat.visible = reveal > 0.02; coat.scale.set(lerp(0.5, 1, clamp01(pCoat)), Math.max(0.02, pCoat), lerp(0.5, 1, clamp01(pCoat))); coat.position.y = -13 * (1 - coat.scale.y);
        coatBells.forEach((b, i) => { b.rotation.set(wob.rx * 1.4, 0, wob.rz * 1.5 + 0.22 * Math.sin(beat.pos * Math.PI + i) * beat.pulse); }); cbJ[0].updateMatrixWorld(true);

        // he drops dead when you frown or shut both eyes, and peeks to see whether you noticed
        const gloom = Math.max(x.browDown * 1.05, x.frown * 0.9, Math.min(x.blinkL, x.blinkR) * 1.2, x.sleepy * 1.2); sad = gloom > 0.52 ? sad + dt : Math.max(0, sad - dt * 3); calm = gloom < 0.36 ? calm + dt : 0;
        if (!asleep && sad > 0.22 && reveal > 0.85 && x.mouthOpen < 0.4) { asleep = true; downFor = 0; side = 1; fling(8, H, 0.5); }
        if (asleep) { downFor += dt; if ((downFor > 0.75 && calm > 0.2) || downFor > 5 || x.mouthOpen > 0.55) { asleep = false; sad = 0; hop.kick(30); fall.kick(-9); earS.forEach((s) => s.kick(9)); fling(34, H, 1.05); } }
        limp = damp(limp, asleep ? 1 : 0, asleep ? 7 : 13, dt); const lie = fall.step(asleep ? 1 : 0, dt), jump = Math.max(-0.4, hop.step(0, dt)), peek = asleep && downFor > 1.3 ? smooth01(Math.sin((downFor - 1.3) * 2.2) * 2 - 0.6) : 0;

        // jaw: opens before the beat, claps shut on it; bleats with you
        if (f.on.mouthOpen) { bleat = 1; fling(26, H, 1); hop.kick(12); } bleat = damp(bleat, 0, 1.2, dt); const yell = smooth01(x.mouthOpen * 1.25) * (1 - limp * 0.3);
        if (yell > 0.5) snowOwed += dt * 26 * detail; while (snowOwed > 1) { snowOwed--; fling(1, H, 0.95); }
        const ph = beat.phase, snap = smooth01((ph - 0.42) / 0.36) * (1 - smooth01((ph - 0.93) / 0.07)) * (0.32 + 0.14 * (Math.floor(beat.pos) % 2)), open = jawS.step(Math.max(yell * (0.86 + 0.13 * Math.sin(t * 46)), snap * (1 - limp) * reveal, limp * 0.6), dt);
        jaw.rotation.x = Math.max(-0.02, open) * 0.72;
        // the head: looks about, sways, throws itself back for a bleat, hangs over the side when dead
        lookT -= dt; if (lookT < 0) { lookT = 0.9 + Math.random() * 1.9; lookX = Math.random() < 0.4 ? 0 : (Math.random() - 0.5) * 0.62; lookY = (Math.random() - 0.6) * 0.3; }
        if (f.on.nod) nodS.kick(6); const bow = nodS.step(x.browUp * -0.12 + x.smile * 0.10, dt), alive = 1 - limp, sway = Math.sin(beat.pos * Math.PI) * (0.6 + 0.4 * beat.pulse);
        root.scale.setScalar(Math.max(0.0001, pGoat)); root.position.set(0, (1 - Math.min(1, pGoat)) * 14, 0); const up = Math.max(0, pGoat - 1) * 8;
        neck.position.y = 15.0 + up + Math.max(0, jump) * 0.9 + 0.35 * beat.pulse * alive + 0.9 * limp + 2.0 * yell;
        neck.rotation.set(wob.rx * 0.35 * alive + 0.16 * lie, 0, -side * lie * 1.18 + wob.rz * 0.4 + sway * 0.085 * alive - f.roll * 0.25 * alive * -1);
        skull.rotation.set(TILT + bow - yell * 0.52 + 0.05 * Math.sin(t * 46) * yell * 0.5 + 0.26 * lie + (lookY + 0.05 * sway) * alive * (1 - yell), damp(skull.rotation.y, (lookX - f.yaw * 0.35) * alive * (1 - yell * 0.8), 7, dt), 0.05 * sway * alive + side * lie * 0.2, 'YXZ');
        // eyes
        blinkAt -= dt; if (blinkAt < -0.16) blinkAt = 1.4 + Math.random() * 2.6; const blink = blinkAt < 0 ? Math.sin((-blinkAt / 0.16) * Math.PI) : 0, wide = clamp01(x.browUp + x.eyesWide * 0.6 + yell * 0.7);
        for (let i = 0; i < 2; i++) {
          const s = i ? -1 : 1, wink = x.wink * (s * (x.blinkL - x.blinkR) > 0 ? 1 : 0), shut = clamp01(Math.max(blink, wink * 1.3, limp * (1 - (i === 0 ? peek * 0.62 : 0))));
          lids[i].rotation.set(lerp(-0.72 - wide * 0.4 + x.smile * 0.22, 1.05, shut), 0, s * (-0.10 - 0.12 * limp + 0.12 * wide)); lows[i].rotation.set(lerp(0.75, 0.3, Math.max(shut, x.smile * 0.6)), 0, 0);
          balls[i].rotation.set((asleep ? 0 : -lookY * 0.8) + 0.12 - wide * 0.05, clamp(lookX * 0.55 - f.yaw * 0.2 + s * -0.16, -0.4, 0.4), 0);
          const er = earS[i].step(-0.10 + 0.32 * wide + 0.16 * beat.pulse * (Math.floor(beat.pos) % 2 === i ? 1 : 0) - 0.75 * limp + (x.smile > 0.4 ? 0.16 * Math.sin(t * 19 + i * 2) : 0) + wob.rx * -0.8, dt); ears[i].rotation.set(-TILT, s * 0.28, s * er, 'XYZ');
        }
        tongue.position.z = 5.5 + 2.2 * limp + 0.9 * yell; tongue.rotation.set(-0.10 - 0.12 * yell + 0.1 * limp, side * 0.35 * limp, 0); tongue2.rotation.set(0.15 + 1.25 * limp - 0.25 * yell + 0.1 * Math.sin(t * 40) * yell, side * 0.3 * limp, 0); tongue2.scale.setScalar(0.6 + 0.4 * Math.max(yell, limp)); tongue2.position.set(0, 0, 3.6);
        root.updateMatrixWorld(true);
        // a dead goat's tongue hangs out of the corner of its mouth, over the wool
        if (limp > 0.02) { P.set(0.5, -1.4, 9.8).applyMatrix4(skull.matrixWorld); P.z += 1.7; P.y -= 0.3; P.applyMatrix4(M.copy(tongue.matrixWorld).invert()); tongue2.position.lerp(P, limp); tongue.getWorldQuaternion(wq).invert(); tongue2.quaternion.slerp(wq.multiply(Q.setFromEuler(e2.set(1.42 + 0.06 * Math.sin(t * 3), 0, f.roll * 0.6 + wob.rz + 0.1 * Math.sin(beat.pos * Math.PI)))), limp); }
        // the beard always hangs down
        beardZ.step(wob.rz * 1.4 + sway * 0.1, dt); beardX.step(wob.rx * 1.2, dt); beard.parent!.getWorldQuaternion(wq).invert(); beard.quaternion.copy(wq).multiply(Q.setFromEuler(e2.set(-0.12 + beardX.x - f.pitch * 0.5, 0, beardZ.x + f.roll * 0.6)));
        bells.forEach((b, i) => { b.rotation.set(wob.rx * 1.6 - 0.15, 0, wob.rz * 1.7 + 0.35 * Math.sin(beat.pos * TAU + i * 1.3) * beat.pulse + 0.25 * Math.sin(t * 38 + i) * bleat); }); root.updateMatrixWorld(true);
        goat.visible = reveal > 0.2;
        H.set(0, 5, 2).applyMatrix4(skull.matrixWorld).applyQuaternion(f.quat);
        // ribbons hang from the horns
        tails.forEach((r, i) => { r.anchor.copy(P.copy(hang[i]).applyMatrix4(skull.matrixWorld)); r.mesh.visible = reveal > 0.3; r.wind.set(60 * Math.sin(t * 1.7 + i) + 90 * sway * beat.pulse + side * 380 * limp, 0, -190 - 160 * limp); r.update(f.matrix, dt, clamp01((reveal - 0.3) * 2.2) * (1 - (roots[i][0] * side < 0 ? 0.62 : 0.3) * limp)); });

        // the star turns a notch on every beat
        const turn = (Math.floor(beat.pos) + smooth01(ph * 2.4)) * (TAU / 16); starG.visible = reveal > 0.42; starG.scale.setScalar(Math.max(0.0001, pStar)); starG.position.set(-13 + wob.rz * 4, 24.5 - (1 - Math.min(1, pStar)) * 30 + 0.4 * Math.sin(t * 1.1), -12); starG.rotation.z = 0.10 + f.roll * 0.45 + 0.05 * Math.sin(t * 0.8) + wob.rz * 0.12; star.rotation.z = -turn; star.updateMatrixWorld(true);
        glow.scale.setScalar(26 + 6 * beat.pulse + 8 * yell); glow.material.opacity = (0.34 + 0.2 * beat.pulse) * clamp01(pStar);

        snow.stream(26 * detail * reveal, dt, () => { const near = Math.random() < 0.22, s = near ? (Math.random() < 0.5 ? -1 : 1) * (11 + Math.random() * 8) : (Math.random() - 0.5) * 56; return { x: s, y: 30 + Math.random() * 6, z: near ? 8 + Math.random() * 8 : -10 - Math.random() * 22, vx: -2, vy: -9 - Math.random() * 7, life: 4.5 + Math.random() * 2, s0: near ? 0.9 + Math.random() * 0.8 : 0.6 + Math.random() * 1.0, s1: 0.7, frame: 2, sway: 5, a: near ? 0.7 : 0.95 }; });
        snow.opacity = reveal; chaff.opacity = clamp01(reveal * 1.5); snow.update(dt); chaff.update(dt);
      },
      dispose() { freeAll([head, torso, air]); strands.dispose(); bits.dispose(); chaff.dispose(); snow.dispose(); paint.dispose(); night.dispose(); },
    };
  },
};
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
/** Turns and places a shape. */
function put3(g: THREE.BufferGeometry, x: number, y: number, z: number, rx: number, ry: number, rz: number) { return g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z)); }
export default def;
