import { THREE, V, mat, patch, fuzz, canvasTexture, Particles, FacePaint, Overlay, mark, pop, Spring, Wobble, clamp01, damp, lerp, smooth01, noise3, TAU, type VibeDef } from '../kit/index.ts';

/** Flying Varenyky: after the old tale of the man so lazy that his dumplings dip themselves in sour cream and fly into his mouth. */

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

const RED = '#c4151c', BLACK = '#1d1216', CREAM = '#fff6e2';
// cross-stitch rose, five petals parted by black: 1 red, 2 black, 0 cloth
const rose = (x: number, y: number) => { const r = Math.hypot(x, y), a = Math.atan2(x, -y), k = Math.abs(Math.cos(a * 2.5)); return r > 3.9 + 3.3 * Math.sqrt(k) ? 0 : r < 1.5 ? 2 : r < 2.3 ? 0 : k < 0.2 + 0.25 / r ? (r < 5 ? 2 : 0) : Math.abs(r - 4.7) < 0.55 && k > 0.86 ? 2 : 1; };
const LEAF = ['.......kk', '....kkkk.', '..kkkrk..', '.kkrkk...', 'kkkk.....'];
const pick = (map: string[], x: number, y: number) => (y >= 0 && y < map.length && x >= 0 && x < map[0].length ? (map[y][x] === 'r' ? 1 : map[y][x] === 'k' ? 2 : 0) : 0);

const def: VibeDef = {
  id: 'varenyky',
  colors: ['#b8451c', '#ffe9b8'],
  create({ rnd, detail }) {
    const head = new THREE.Group(), torso = new THREE.Group(), air = new THREE.Group();
    const between = (a: number, b: number) => a + rnd() * (b - a);
    const M = new THREE.Matrix4(), S = V(), P = V(), D = V(), Q = new THREE.Quaternion(), E = new THREE.Euler(), X = V(), Y = V(), Z = V();

    // --- makitra: a wide clay bowl under brown glaze, painted with cream and green slip
    const pot = new THREE.Group(); head.add(pot);
    const slip = canvasTexture(1024, 384, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#5a220c'); g.addColorStop(0.14, '#93441a'); g.addColorStop(0.6, '#7c3412'); g.addColorStop(1, '#4a1c0a'); c.fillStyle = g; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 260; i++) { c.fillStyle = `rgba(${rnd() < 0.5 ? '40,12,2' : '210,120,50'},${0.05 + rnd() * 0.08})`; c.beginPath(); c.ellipse(rnd() * w, rnd() * h, 3 + rnd() * 26, 2 + rnd() * 7, 0, 0, TAU); c.fill(); }
      c.lineCap = 'round'; const cream = '#f6e3b4', green = '#3f9148', light = '#8cc05a';
      const drop = (x: number, y: number, a: number, L: number, W2: number, s: string) => { c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = 'rgba(20,6,0,0.35)'; c.beginPath(); c.ellipse(L * 0.5, 3, L * 0.55, W2 + 1, 0, 0, TAU); c.fill(); c.fillStyle = s; c.beginPath(); c.moveTo(L, 0); c.bezierCurveTo(L * 0.6, -W2 * 1.3, 0, -W2 * 1.4, -W2 * 0.4, 0); c.bezierCurveTo(0, W2 * 1.4, L * 0.6, W2 * 1.3, L, 0); c.fill(); c.fillStyle = 'rgba(255,255,255,0.28)'; c.beginPath(); c.ellipse(L * 0.25, -W2 * 0.4, L * 0.22, W2 * 0.22, 0, 0, TAU); c.fill(); c.restore(); };
      const line = (y: number, lw: number, s: string, f: (x: number) => number = () => 0) => { c.strokeStyle = s; c.lineWidth = lw; c.beginPath(); for (let x = -6; x <= w + 6; x += 6) c.lineTo(x, y + f(x)); c.stroke(); };
      line(52, 8, cream); line(74, 13, green, (x) => 9 * Math.sin((x / w) * TAU * 16)); line(74, 4, cream, (x) => 9 * Math.sin((x / w) * TAU * 16)); line(98, 6, cream);
      for (let i = 0; i < 4; i++) { // a sprig: curling stem, flower of slip drops, leaves and buds
        const x0 = i * 256 + 128, up = i % 2 ? 1 : -1, cy = 205; c.strokeStyle = light; c.lineWidth = 7; c.beginPath(); c.moveTo(x0 - 118, cy + up * 34); c.bezierCurveTo(x0 - 70, cy - up * 70, x0 - 40, cy + up * 60, x0, cy); c.bezierCurveTo(x0 + 40, cy - up * 60, x0 + 74, cy + up * 66, x0 + 138, cy - up * 34); c.stroke();
        for (let k = 0; k < 10; k++) drop(x0 + Math.cos((k / 10) * TAU) * 14, cy + Math.sin((k / 10) * TAU) * 14, (k / 10) * TAU, 38, 10, k % 2 ? cream : '#f0a83c'); c.fillStyle = green; c.beginPath(); c.arc(x0, cy, 15, 0, TAU); c.fill(); for (let k = 0; k < 6; k++) { c.fillStyle = cream; c.beginPath(); c.arc(x0 + Math.cos(k * 1.05) * 8, cy + Math.sin(k * 1.05) * 8, 3, 0, TAU); c.fill(); } c.beginPath(); c.arc(x0, cy, 4, 0, TAU); c.fill();
        for (const [dx, dy, a] of [[-84, -8, -2.2], [-64, 16, 1.9], [-96, 18, 2.6], [78, -6, -0.9], [66, 20, 1.2], [100, 14, 0.5], [92, -24, -1.5], [-78, -30, -1.3]]) { drop(x0 + dx, cy + dy * up, a * up, 34, 9, dy > 10 ? light : green); } for (let k = 0; k < 5; k++) { c.fillStyle = cream; c.beginPath(); c.arc(x0 + 128 + Math.cos(k * 1.256) * 11, cy + Math.sin(k * 1.256) * 11, 6.5, 0, TAU); c.fill(); }
      }
      line(300, 6, cream); for (let i = 0; i < 32; i++) drop(i * 32 + 8, 330, -Math.PI / 2 + 0.35, 22, 7, i % 2 ? cream : light); line(350, 9, green);
    }, { repeat: [2, 1] });
    const bowlC = curve([[0, 6.3, 0], [0.06, 6.7, 0.25], [0.14, 6.9, 0.8], [0.4, 9.4, 3.4], [0.62, 11.0, 5.8], [0.68, 11.35, 6.5], [0.72, 12.0, 6.9], [0.76, 12.25, 7.3], [0.80, 11.85, 7.65], [0.84, 11.2, 7.35], [0.9, 10.4, 5.9], [1, 6, 2.6]]);
    const bowlG = grid(42, 24, (u, v, o) => { const a = u * TAU - Math.PI, r = bowlC(v, 1) * (1 + 0.008 * Math.sin(a * 3 + 1) + 0.004 * Math.sin(v * 90)); o.set(Math.sin(a) * r, bowlC(v, 2) + 0.12 * Math.sin(a * 2), Math.cos(a) * r); }, true);
    { const uv = bowlG.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < uv.count; i++) uv.setY(i, clamp01((uv.getY(i) - 0.06) / 0.62)); }
    pot.add(new THREE.Mesh(bowlG, mat.std({ map: slip, roughness: 0.2, envMapIntensity: 1.15, side: THREE.DoubleSide })));

    // --- a varenyk: a half-moon of thin dough with a full belly, its edge pinched into a plait
    const PL = 15, dough = new Bag();
    { const body = new THREE.SphereGeometry(1, 14, 8).rotateZ(Math.PI / 2), p = body.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), e = y > 0 ? 1 - 0.42 * y * y : 1; p.setXYZ(i, x * 2.45, y > 0 ? y * 1.75 : y * 0.42 - 0.10 * (1 - x * x), z * 1.02 * e * (1 - 0.18 * x * x)); } body.computeVertexNormals();
      dough.add(body, (c, _u, _v, q) => { c.set('#f3dcab').lerp(C('#fbeccb'), clamp01(q.y * 0.6)).multiplyScalar(0.80 + 0.2 * clamp01(Math.abs(q.z) * 1.6)); });
      const edge = grid(PL * 3, 5, (u, v, o) => { const a = lerp(-0.13, Math.PI + 0.13, u), w = v * TAU, tw = Math.sin(a * PL * 1.0 + w), fade = Math.sin(clamp01(u * 8) * Math.PI * 0.5) * Math.sin(clamp01((1 - u) * 8) * Math.PI * 0.5), r = 0.30 + (0.36 + 0.10 * tw) * Math.cos(w) * fade, zz = (0.17 + 0.09 * tw) * Math.sin(w) + 0.12 * Math.sin(a * PL + 0.6) * fade; o.set(Math.cos(a) * (2.38 + r), Math.sin(a) * (1.72 + r), zz); });
      dough.add(edge, (c, u, v) => { const a = lerp(-0.13, Math.PI + 0.13, u), t = Math.sin(a * PL + v * TAU); c.set('#fdeecb').lerp(C('#b98a48'), clamp01(-t * 0.95 + 0.05)); }); }
    const uV = { value: new THREE.Vector4() }, doughG = (dough.mesh([joint()]).geometry as THREE.BufferGeometry), doughM = (key: string) => patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.27, side: THREE.DoubleSide, envMapIntensity: 0.95 }), 'varenyk' + key, (s) => {
      s.uniforms.uV = uV;
      s.vertexShader = 'attribute vec4 aFx; uniform vec4 uV; varying vec4 vFx; varying vec3 vP;\n' + s.vertexShader.replace('#include <begin_vertex>', `vec3 transformed=position; vP=position; vFx=aFx; float id=float(gl_InstanceID);
        transformed.z+=aFx.w*(position.x*position.x*0.20-0.30); float q=clamp((uV.x-aFx.y)/0.26,0.0,1.0)-1.0; float grow=aFx.y<0.0?1.0:max(0.0,1.0+2.9*q*q*q+1.9*q*q); transformed*=grow; if(aFx.y>=0.0) transformed.z+=(1.0-min(1.0,grow))*6.0+uV.y*(0.10+0.32*fract(id*0.618));`);
      s.fragmentShader = 'varying vec4 vFx; varying vec3 vP;\n' + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
          float belly=exp(-dot(vP.xy-vec2(0.0,0.42),(vP.xy-vec2(0.0,0.42))*vec2(0.36,1.15)))*smoothstep(0.1,0.7,abs(vP.z)); float mot=0.5+0.5*sin(vP.x*3.1+vFx.y*40.0)*sin(vP.y*4.3+1.0+vFx.y*17.0);
          diffuseColor.rgb*=mix(vec3(1.0),mix(vec3(1.0,0.90,0.62),vec3(0.82,0.46,0.56),vFx.x),belly*(0.55+0.4*mot));
          float cr=smoothstep(0.02,0.10,vFx.z*3.6-1.9+vP.x*0.7+0.22*sin(vP.y*5.0+vP.x*2.0)+0.15*sin(vP.z*7.0)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.0,0.985,0.95),cr*step(0.01,vFx.z));`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=roughness+0.14*sin(vP.x*2.7+vP.z*3.0)*sin(vP.y*3.4)-0.10*cr;')
        // light goes a little way into the dough
        .replace('#include <opaque_fragment>', 'float dl=luminance(outgoingLight); outgoingLight+=diffuseColor.rgb*vec3(1.0,0.80,0.52)*hemisphereLights[0].skyColor*0.17*(1.0-smoothstep(0.1,0.9,dl)); outgoingLight+=diffuseColor.rgb*pow(1.0-abs(dot(normalize(vViewPosition),normal)),2.4)*0.20*hemisphereLights[0].skyColor;\n#include <opaque_fragment>');
    });
    const swarm = (n: number, key: string) => { const g = doughG.clone(), fx = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); g.setAttribute('aFx', fx); const m = new THREE.InstancedMesh(g, doughM(key), n); m.frustumCulled = false; return { m, fx }; };
    // the heap: rings that lean on each other, pleats outwards
    const ringsN: [number, number, number, number][] = [[12, 9.7, 8.0, 1.22], [10, 7.9, 11.2, 0.98], [7, 5.1, 13.7, 0.66], [3, 2.0, 15.4, 0.3]], NH = ringsN.reduce((s, r) => s + r[0], 0), heap = swarm(NH, 'h'); pot.add(heap.m);
    { let i = 0; ringsN.forEach(([n, r, y, lean], k) => { for (let j = 0; j < n; j++, i++) { const a = ((j + (k % 2) * 0.5) / n) * TAU + between(-0.1, 0.1), rr = r + between(-0.35, 0.35); Z.set(Math.sin(a) * Math.sin(lean), Math.cos(lean), Math.cos(a) * Math.sin(lean)); Z.x += between(-0.22, 0.22); Z.y += between(-0.15, 0.15); Z.normalize(); const t = between(-0.65, 0.65); X.set(Math.cos(a), 0, -Math.sin(a)); Y.crossVectors(Z, X).normalize(); X.crossVectors(Y, Z); P.copy(X).multiplyScalar(Math.cos(t)).addScaledVector(Y, Math.sin(t)); D.crossVectors(Z, P); const s = between(1.02, 1.16), sh = between(0.86, 1.0) * (k === 0 ? 0.94 : 1); heap.m.setColorAt(i, tone.setRGB(sh, sh * 0.985, sh * 0.95)); M.makeBasis(P, D, Z).scale(S.setScalar(s)).setPosition(Math.sin(a) * rr, y + between(-0.2, 0.3), Math.cos(a) * rr); heap.m.setMatrixAt(i, M); heap.fx.setXYZW(i, rnd() < 0.34 ? 1 : 0, 0.2 + 0.42 * (i / NH), 0, 0); } }); }

    // --- what lies on and round the heap
    const jPot = joint(), jug = joint(), spoon = joint(0, 4.2, 0, jug), J = [jPot, jug, spoon], bag = new Bag();
    bag.add(new THREE.SphereGeometry(1, 16, 4, 0, TAU, 0, Math.PI / 2).scale(9.5, 8.4, 9.5).translate(0, 5.8, 0), '#d9b77c', 0, 0.6);
    const onHeap = (a: number, r: number, up = 0) => V(Math.sin(a) * r, 17.3 - r * r * 0.088 + up, Math.cos(a) * r);
    for (let i = 0; i < 30; i++) { // fried onion and crackling
      const a = between(-1.7, 1.7) + (i % 5 === 0 ? Math.PI : 0), r = between(0.5, 9.2), c0 = onHeap(a, r, 0.15), R = between(0.7, 1.35), st = rnd() * TAU, len = between(1.6, 3.6), tx = V(Math.cos(a), 0, -Math.sin(a)), ty = V(-Math.sin(a) * 0.55, 1 - r * 0.05, -Math.cos(a) * 0.55 + 0.3).normalize();
      if (i % 5 === 4) { bag.add(egg(0.55, 0.42, 0.5, 7, 5).applyMatrix4(M.makeRotationFromEuler(E.set(rnd() * 3, rnd() * 3, 0)).setPosition(c0)), (c, _u, _v, p) => { c.set('#c9762a').lerp(C('#7a3a10'), clamp01(0.5 + noise3(p.x * 3, p.y * 3, p.z * 3))); }, 0, 0.35); continue; }
      bag.add(wire(Array.from({ length: 9 }, (_, k) => { const w = st + (k / 8) * len; return V().copy(c0).addScaledVector(tx, Math.cos(w) * R).addScaledVector(ty, Math.sin(w) * R * 0.8).add(V(0, 0.12 * Math.sin(k * 2), 0.25 + 0.15 * Math.sin(k))); }), (k) => 0.17 * Math.sin((k * 0.8 + 0.1) * Math.PI) + 0.03, 5, 0.45), (c, _u, v) => { c.set('#eeb14c').lerp(C('#8a4310'), Math.abs(v - 0.5) * 1.7); }, 0, 0.25);
    }
    // butter, half melted
    bag.add(egg(1, 1, 1, 14, 8).scale(1.55, 0.62, 1.2).rotateZ(-0.12).translate(0.4, 18.0, 0.6), (c, _u, _v, _p, n) => { c.set('#ffe07a').lerp(C('#fff2b4'), clamp01(n.y)); }, 0, 0.12); bag.add(egg(2.5, 0.22, 2.0, 16, 6).rotateX(0.2).translate(0.6, 17.4, 1.6), '#ffd45a', 0, 0.08);
    // dill
    const sprig = (o: THREE.Vector3, dir: THREE.Vector3, L: number, jn: number) => { const side = V().crossVectors(dir, V(0.2, 0.3, 1)).normalize(), fw = V().crossVectors(side, dir), at = (k: number) => V().copy(o).addScaledVector(dir, L * k).addScaledVector(side, 0.5 * k * k); bag.add(wire([at(0), at(0.5), at(1)], (k) => 0.075 * (1.2 - k), 4), '#4f9a35', jn, 0.5); for (let i = 0; i < 13; i++) { const k = 0.2 + i * 0.062, s = i % 2 ? 1 : -1, q = at(k), l = 1.15 * (1.2 - k); for (const b of [0.5, 1.1]) bag.add(wire([q, V().copy(q).addScaledVector(side, s * l * 0.55 * b).addScaledVector(dir, l * 0.45).addScaledVector(fw, 0.15 * b), V().copy(q).addScaledVector(side, s * l * b).addScaledVector(dir, l * (1.1 - b * 0.5))], () => 0.035, 3), i % 3 ? '#4aa032' : '#79c04a', jn, 0.5); } };
    for (const [a, r, dx, dy, L] of [[-0.5, 4, -0.7, 0.8, 3.6], [0.9, 5, 0.9, 0.5, 3.2], [-1.2, 8, -0.9, 0.25, 3.0], [0.25, 8.4, 0.5, -0.3, 2.8], [2.6, 5, 0.3, 0.9, 3.4]]) sprig(onHeap(a, r, 0.6), V(dx, dy, 0.5).normalize(), L, 0);
    // cherries, with a run of juice over the rim
    for (const [a, r, s] of [[0.78, 9.6, 0.95], [0.98, 9.0, 0.9], [0.88, 7.7, 0.88], [-0.92, 9.9, 0.9]]) { const p = onHeap(a, r, 0.7); bag.add(egg(s, s * 0.95, s, 12, 9).translate(p.x, p.y, p.z), (c, _u, _v, _q, n) => { c.set('#7d0716').lerp(C('#c8122a'), clamp01(n.y * 0.5 + 0.5)); }, 0, 0.07); bag.add(wire([V(p.x, p.y + s * 0.85, p.z), V(p.x + 0.2, p.y + 2.0, p.z - 0.2), V(p.x + 0.9, p.y + 2.9, p.z - 0.5)], () => 0.06, 4), '#6d8a2c', 0, 0.5); }
    for (const [a, L] of [[0.80, 3.4], [0.93, 2.0], [-0.95, 1.6]]) bag.add(wire(Array.from({ length: 7 }, (_, k) => { const v = 0.795 - (k / 6) * 0.05 * L, r = bowlC(v, 1) + 0.12; return V(Math.sin(a + 0.01 * k) * r, bowlC(v, 2), Math.cos(a + 0.01 * k) * r); }), (k) => 0.24 + 0.16 * smooth01(k * 1.3 - 0.4) - 0.2 * smooth01((k - 0.85) / 0.15), 6, 0.6), '#a00a22', 0, 0.08);
    // a twisted towel between bowl and head
    for (let q = 0; q < 3; q++) bag.add(wire(Array.from({ length: 67 }, (_, k) => { const a = (k / 66) * TAU + Math.PI, w = a * 9 + (q / 3) * TAU, R = 7.55 + Math.cos(w) * 0.72; return V(Math.sin(a) * R, -0.35 - 0.9 * (0.5 - 0.5 * Math.cos(a)) + Math.sin(w) * 0.72, Math.cos(a) * R * 1.07); }), () => 0.92, 7), (c, u) => { c.set(q === 2 ? RED : '#fbf3e2').multiplyScalar(0.86 + 0.14 * Math.cos(u * TAU * 2)); }, 0, 0.95);
    // --- the pot of smetana, with a painted wooden spoon
    const jugC = curve([[0, 1.5, -2.3], [0.1, 1.75, -2.15], [0.35, 2.75, -0.5], [0.5, 2.85, 0.6], [0.66, 2.35, 1.75], [0.74, 2.2, 2.15], [0.84, 2.55, 2.65], [0.9, 2.42, 2.8], [1, 2.05, 2.2]]);
    bag.add(grid(26, 24, (u, v, o) => { const a = u * TAU, r = jugC(v, 1); o.set(Math.sin(a) * r, jugC(v, 2), Math.cos(a) * r); }, true), (c, u, v) => { c.set('#8d4119').lerp(C('#4f1f0a'), clamp01(0.5 - v) * 0.9); const y = jugC(v, 2); if (Math.abs(y - 1.75) < 0.16) c.set('#f6e3b4'); else if (Math.abs(y - 1.25) < 0.14) c.set('#3f9148'); else if (Math.abs(y + 0.75) < 0.14) c.set('#f6e3b4'); }, 1, 0.18);
    for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; for (const [k, s] of [[0, CREAM], [0.17, '#8cc05a'], [-0.17, '#8cc05a']] as const) bag.add(egg(0.17, 0.5, 0.1, 6, 6).rotateZ(k * 4).translate(0, 0.12 - Math.abs(k) * 1.2, 2.86).rotateY(a + k * 1.0), s, 1, 0.2); }
    bag.add(grid(24, 7, (u, v, o) => { const a = u * TAU, r = 2.35 * v; o.set(Math.sin(a) * r, 2.45 + 0.75 * (1 - v * v) + 0.12 * Math.sin(a * 2 + v * 6) * v + (v > 0.95 ? -0.3 : 0), Math.cos(a) * r); }, true), '#fffdf4', 1, 0.16);
    for (const [a, l] of [[0.35, 1.7], [-0.55, 1.0]]) bag.add(wire(Array.from({ length: 11 }, (_, k) => { const y = 2.75 - (k / 10) * l, r = y > 2.2 ? 2.62 : 2.42 + Math.max(0, 1.75 - y) * 0.35; return V(Math.sin(a) * r, y, Math.cos(a) * r); }), (k) => (0.25 + 0.12 * k) * (k > 0.9 ? 0.35 : 1), 8), '#fffdf4', 1, 0.16);
    bag.add(wire([V(0.2, -2.6, 0), V(0, 0.5, 0.1), V(-0.1, 3.2, 0), V(-0.25, 5.4, -0.15)], (k) => 0.22 + 0.13 * k, 7, 0.7), (c, _u, v) => { c.set(v > 0.94 ? RED : v > 0.86 ? BLACK : v > 0.8 ? '#e9a92c' : '#d8a566'); }, 2, 0.4);
    const things = bag.mesh(J, { envMapIntensity: 1.05 }, 0.06, 'miska');
    head.add(things);

    // --- rushnyk: a long white towel over the shoulders, red and black cross-stitch
    const NX = 44, NY = 176, CELL = 256 / NX, LONG = 39, linen = canvasTexture(256, 1024, (c) => {
      c.fillStyle = '#f8f1e2'; c.fillRect(0, 0, 256, 1024); for (let i = 0; i < 900; i++) { const v = rnd() < 0.5; c.fillStyle = rnd() < 0.5 ? 'rgba(130,104,70,0.09)' : 'rgba(255,255,255,0.35)'; c.fillRect(rnd() * 256, rnd() * 1024, v ? 1 : 40, v ? 40 : 1); }
      const W = NX - 8, zig = (x: number, y: number, p: number, h: number) => { const t = x % p, q = Math.round((t < p / 2 ? t : p - t) * (h / (p / 2))); return q === y || q === y + 1; };
      const star = (x: number, y: number) => { const a = Math.max(Math.abs(x), Math.abs(y)), b = Math.min(Math.abs(x), Math.abs(y)); return b >= 1 && b <= 3 && a > b && a <= b + 3 ? (a + b > 7 ? 2 : 1) : a === 0 ? 2 : 0; };
      // rows are counted from the hem upwards
      const cell = (x: number, r: number): number => {
        if (r > NY - 5) return 0;
        if (x === 1 || x === NX - 2) return 1; if (x === 2 || x === NX - 3) return r % 2 ? 2 : 0; const px = x - 4; if (px < 0 || px >= W) return 0;
        for (const b of [3, 38, 58, 96]) { if (r === b || r === b + 10 || r === b + 12) return 1; if (r > b && r < b + 10) { const q = Math.abs((px % 9) - 4) + Math.abs(r - b - 5); return q <= 1 ? 2 : q === 3 || q === 4 ? 1 : 0; } }
        for (const [y0, x0] of [[20, 1], [20, 22], [79, 11], [114, 1], [114, 22], [131, 11], [152, 2], [152, 21]]) { const q = rose(px - x0 - 6.5, y0 + 6.5 - r); if (q) return q; }
        for (const [y0, x0, m] of [[17, 14, 0], [32, 13, 1], [77, 1, 0], [77, 26, 1], [87, 1, 0], [87, 26, 1], [129, 1, 0], [129, 26, 1], [140, 1, 0], [140, 26, 1], [150, 14, 0], [166, 6, 0], [166, 22, 1]]) { const lx = px - x0, q = pick(LEAF, m ? 8 - lx : lx, y0 + 4 - r); if (q) return q; }
        if (r >= 52 && r < 57) return zig(px, r - 52, 8, 4) ? 1 : 0; for (const [y0, x0] of [[85, 4], [85, 31], [172, 17]]) { const q = star(px - x0, r - y0); if (q && Math.abs(px - x0) < 5) return q; }
        return 0;
      };
      const at = new Uint8Array(NX * NY); for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) at[y * NX + x] = cell(x, NY - 1 - y);
      c.lineCap = 'round'; for (const [q, s] of [[1, '#c0131b'], [2, '#241419']] as const) for (const [lw, st] of [[2.5, s], [0.8, 'rgba(255,255,255,0.3)']] as const) { c.strokeStyle = st; c.lineWidth = lw; c.beginPath(); for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) if (at[y * NX + x] === q) { const X0 = x * CELL + 1.1, Y0 = y * CELL + 1.1, e = CELL - 2.2; if (lw > 2) { c.moveTo(X0, Y0 + e); c.lineTo(X0 + e, Y0); } c.moveTo(X0, Y0); c.lineTo(X0 + e, Y0 + e); } c.stroke(); }
    });
    const cloth = new THREE.Group(); torso.add(cloth);
    const inn = curve([[0, 0.0, -11.6, -9.0], [0.14, 5.2, -11.9, -6.8], [0.27, 6.5, -13.0, -0.6], [0.38, 5.6, -16.4, 5.4], [0.55, 4.4, -23, 9.2], [1, 4.4, -44, 10.2]]), out = curve([[0, 0.0, -15.5, -12], [0.14, 9.6, -15.6, -10], [0.27, 14.6, -16.6, -3], [0.38, 14.9, -19.6, 3.0], [0.55, 14.2, -25, 6.4], [1, 14.0, -44, 7.6]]);
    for (const s of [1, -1]) { const g = grid(14, 34, (u, v, o) => { const f = smooth01((v - 0.2) / 0.3), fold = Math.sin(u * 13 + v * 3 + s) * 0.42 * f + Math.sin(u * Math.PI) * 1.0; o.set(s * lerp(inn(v, 1), out(v, 1), u), lerp(inn(v, 2), out(v, 2), u) + 0.3 * Math.sin(u * Math.PI), lerp(inn(v, 3), out(v, 3), u) + fold); }), uv = g.attributes.uv as THREE.BufferAttribute; const run = [0]; for (let k = 34; k > 0; k--) { const e = (v: number, c: number) => (inn(v, c) + out(v, c)) / 2, a = k / 34, b = (k - 1) / 34; run.push(run[run.length - 1] + Math.hypot(e(a, 1) - e(b, 1), e(a, 2) - e(b, 2), e(a, 3) - e(b, 3))); } for (let i = 0; i < uv.count; i++) uv.setY(i, Math.min(0.9985, run[34 - Math.round(uv.getY(i) * 34)] / LONG)); cloth.add(new THREE.Mesh(g, clothM())); }
    function clothM() { return mat.cloth('#fffaf0', { map: linen, bumpScale: 0.4 }); }

    // --- the ones that fly
    const NF = 7, fly = swarm(NF, 'f'); air.add(fly.m);
    interface Flier { mode: 'orbit' | 'line' | 'dive' | 'bump' | 'gone' | 'born'; t: number; p: THREE.Vector3; from: THREE.Vector3; a: number; sp: number; h: number; cream: number; s: number; rz: number; ry: number; ph: number }
    const fliers: Flier[] = Array.from({ length: NF }, (_, i) => ({ mode: i < 3 ? 'line' : 'orbit', t: 0, p: V(), from: V(), a: (i / 4) * TAU, sp: 0.85 + 0.1 * (i % 3), h: 11.5 + (i % 2) * 3.6, cream: 0, s: 1, rz: 0, ry: 0, ph: rnd() * 9 })); fliers.forEach((_, i) => fly.fx.setXYZW(i, i % 3 === 1 ? 1 : 0, -1, 0, 0)); let line = [0, 1, 2];
    // sour cream that stays on the lip and the nose for a moment
    const dabG = new Bag(); for (const [x, y, z, a, b] of [[0, 0, 0, 0.62, 0.3], [0.62, 0.05, -0.1, 0.42, 0.25], [-0.55, 0.02, -0.08, 0.38, 0.22], [1.0, 0.0, -0.28, 0.2, 0.16]]) dabG.add(egg(a, b, 0.2, 10, 7).translate(x, y, z), '#fffdf4', 0, 0.12); dabG.add(egg(0.42, 0.34, 0.22, 10, 7), '#fffdf4', 1, 0.12);
    const jLip = joint(), jNose = joint(), dabs = dabG.mesh([jLip, jNose], {}, 0, 'dab'); head.add(dabs);

    const dropT = canvasTexture(64, 64, (c) => { const g = c.createRadialGradient(26, 24, 2, 32, 32, 27); g.addColorStop(0, '#ffffff'); g.addColorStop(0.7, '#fff8e8'); g.addColorStop(1, '#dcd0b8'); c.fillStyle = g; c.beginPath(); c.arc(32, 32, 26, 0, TAU); c.fill(); });
    const splash = new Particles({ max: 60, map: dropT, fadeIn: 0.02, fadeOut: 0.2 }), steam = new Particles({ max: 46, fadeIn: 0.35, fadeOut: 0.55 }), shine = new Particles({ max: 24, blending: 'add', fadeIn: 0.3, fadeOut: 0.6, depthTest: false }); air.add(splash.mesh, steam.mesh, shine.mesh);
    const splat = (p: THREE.Vector3, n: number, v: number) => { for (let i = 0; i < n; i++) { const a = Math.random() * TAU, u = Math.random(); splash.emit({ x: p.x + Math.cos(a) * 1.7, y: p.y + Math.sin(a) * 1.1, z: p.z + 0.4, vx: Math.cos(a) * v * (0.3 + u), vy: Math.sin(a) * v * 0.7 + v * 0.7, vz: Math.random() * v * 0.7, life: 0.45 + Math.random() * 0.35, s0: 0.35 + Math.random() * 0.6, s1: 0.25, gravity: 75 }); } };

    const paint = new FacePaint(`vec3 extra(vec3 col, vec3 skin, vec2 uv, vec4 make, vec3 n, float amount){ float s=smoothstep(0.1,0.95,n.y*0.8+abs(n.x)*0.5); return col+vec3(0.12,0.06,0.01)*s*(0.3+luma(skin))*amount; }`);
    paint.shadeTop(0.08, 0.35); for (const [i, s] of [[425, 1], [205, -1]] as const) { const [x, y] = paint.at(i), p = new Path2D(); p.ellipse(x + s * 6, y - 24, 60, 48, 0, 0, TAU); paint.soft(paint.make, p, 'rgba(226,74,52,0.26)', 26); }
    const warps = [{ at: 205, radius: 4.4, strength: 0 }, { at: 425, radius: 4.4, strength: 0 }];

    // --- a warm kitchen: steam along the sides, oven glow, a floured table with a rolling pin
    const kitchen = new Overlay(`
      float x=uv.x*uAspect, y=uv.y+0.16*(1.0-uAmount); float side=smoothstep(0.24,0.52,abs(uv.x-0.5)); a=0.0; col=vec3(0.0);
      float st=fbm(vec2(x*5.0+0.5*sin(y*6.0+uTime*0.7),y*3.2-uTime*0.24)); lay(col,a,vec3(1.0,0.95,0.86),side*smoothstep(0.46,0.82,st)*0.46*uAmount);
      float gl=exp(-4.6*length(vec2(x+0.04,uv.y-0.10)))*1.1+exp(-6.0*length(vec2(x-uAspect-0.04,uv.y-0.30)))*0.5; lay(col,a,vec3(1.0,0.52,0.16),0.5*smoothstep(uFaceR*1.0,uFaceR*2.2,length(p))*gl*(0.85+0.15*sin(uTime*5.0+sin(uTime*2.3)*2.0))*uAmount);
      float top=0.066, d=y-top; float gr=noise(vec2(x*9.0,y*120.0)); vec3 wood=mix(vec3(0.42,0.22,0.09),vec3(0.66,0.40,0.18),gr*0.7+0.3*noise(vec2(x*2.0,y*36.0))); lay(col,a,mix(wood,wood*1.35+0.08,smoothstep(-0.012,0.0,d)),smoothstep(0.0015,-0.0015,d));
      lay(col,a,vec3(1.0,0.97,0.92),smoothstep(0.0,-0.02,d)*smoothstep(0.30,0.95,noise(vec2(x*5.0+4.0,y*16.0)))*(0.35+0.65*hash21(floor(vec2(x,y)*420.0)))*0.62); lay(col,a,vec3(0.16,0.07,0.02),0.5*smoothstep(0.006,0.0,abs(d+0.016)));`,
      { head: 'void lay(inout vec3 c,inout float a,vec3 k,float m){ m=clamp(m,0.0,1.0); float n=m+a*(1.0-m); c=(k*m+c*a*(1.0-m))/max(n,1e-4); a=n; }' });

    // --- life
    const wob = new Wobble(1.8, 0.3, 0.8), hop = new Spring(0, 3.1, 0.3), spoonS = new Spring(0, 4, 0.2), gulp = new Spring(0, 4.5, 0.35), jugP = V(), mouthP = V(), jugY = new Spring(0, 2.6, 0.35), inv = new THREE.Quaternion();
    let was = 0, next = 0, hold = 0, clock = 0, stain = 0, noseStain = 0, kissed = 0, side = 0;
    const B = V(), T = V(), hover = (k: number, o: THREE.Vector3, t: number) => o.set(jugP.x + [-0.2, 2.2, 0.6][k], jugP.y + [6.2, 10.0, 14.0][k] + 0.35 * Math.sin(t * 2.1 + k * 1.4), jugP.z + [0.6, -1.5, -3.5][k]);
    return {
      head, torso, air, paint, warps, overlays: [kitchen],
      grade: { exposure: 1.02, contrast: 1.05, saturation: 1.08, shadows: '#4a1f0c', highlights: '#fff0d2', toning: 0.2, vignette: 0.38, vignetteColor: '#2a1006', bloom: 0.25 },
      update(f, dt, t, reveal, beat) {
        const x = f.expr; if (was <= 0.001 && reveal > 0) { stain = noseStain = hold = next = kissed = 0; line = [0, 1, 2]; fliers.forEach((v, i) => { v.mode = i < 3 ? 'line' : 'orbit'; v.t = 0; v.cream = 0; v.p.set(0, 20, 0); }); } was = reveal;
        wob.step(f, dt); inv.copy(f.quat).invert(); const pBowl = pop(reveal, 0, 0.4, 1.2), pCloth = pop(reveal, 0.08, 0.42, 0.8), pJug = pop(reveal, 0.38, 0.4, 1.4), h = hop.step(0, dt);
        uV.value.set(reveal, beat.pulse + Math.max(0, h) * 0.8, t, 0);
        pot.visible = things.visible = reveal > 0.004; pot.scale.setScalar(Math.max(0.0001, lerp(0.45, 1, clamp01(pBowl)))); pot.position.set(0, 9.5 + (1 - Math.min(1, pBowl)) * 14 + Math.max(0, h) * 0.5, -2.6); pot.rotation.set(-0.06 + wob.rx * 0.14, 0.25, wob.rz * 0.14 + 0.02 * Math.sin(beat.pos * Math.PI)); jPot.position.copy(pot.position); jPot.quaternion.copy(pot.quaternion); jPot.scale.copy(pot.scale); jPot.updateMatrixWorld(true);
        cloth.visible = reveal > 0.05; cloth.scale.set(lerp(0.75, 1, clamp01(pCloth)), Math.max(0.02, pCloth), lerp(0.75, 1, clamp01(pCloth))); cloth.position.y = -13 * (1 - cloth.scale.y);

        // the little pot floats beside the cheek, on the side the head turns away from less
        side = damp(side, clamp01(f.yaw * 1.2), 3, dt); jugP.set(12.4 + side * 1.6 + 0.25 * Math.sin(t * 0.9), -3.6 + 0.45 * Math.sin(t * 1.4) + jugY.step(0, dt) * 0.4 + beat.pulse * 0.25, 5.4 - side * 2);
        jug.position.copy(jugP).applyQuaternion(inv); jug.quaternion.copy(inv).multiply(Q.setFromEuler(E.set(0.30, -0.2, 0.06 * Math.sin(t * 1.1) - wob.rz * 0.25))); jug.scale.setScalar(Math.max(0.0001, pJug) * 1.05); spoon.rotation.set(0.12, 0.3 * Math.sin(t * 0.7), -0.42 + spoonS.step(0, dt) * 0.12 + 0.05 * Math.sin(beat.pos * Math.PI)); jug.updateMatrixWorld(true);
        mark(f, mouthP, 13, 14).applyQuaternion(f.quat);

        // brows up: everything stops in the air and waits
        hold = damp(hold, x.browUp > 0.45 && x.mouthOpen < 0.35 ? 1 : 0, 9, dt); const go = 1 - 0.97 * hold; clock += dt * go; next -= dt;
        const open = x.mouthOpen > 0.38 && reveal > 0.85; if (f.on.mouthOpen) { next = Math.min(next, 0); hop.kick(14); }
        const kiss = x.kiss > 0.5 && kissed <= 0 && reveal > 0.85; kissed = Math.max(0, kissed - dt); if (kiss) kissed = 2.2;
        if ((open && next <= 0) || kiss) { const i = line.shift()!; const v = fliers[i]; v.mode = 'dive'; v.t = 0; v.from.copy(v.p); let j = -1, best = 1e9; fliers.forEach((w, k) => { if (w.mode === 'orbit') { const d = w.p.distanceTo(hover(2, T, clock)); if (d < best) { best = d; j = k; } } }); if (j < 0) j = fliers.findIndex((w, k) => k !== i && !line.includes(k)); fliers[j].mode = 'line'; line.push(j); next = 0.40; }
        fliers.forEach((v, i) => {
          const fx = fly.fx; let s = 1, rz = 0, ry = 0.25 * Math.sin(clock * 1.7 + v.ph), rate = 7, flap = Math.sin(clock * 15 + v.ph * 3) * go; v.t += dt; v.a += dt * v.sp * go * (1 + 0.5 * beat.pulse);
          if (v.mode === 'orbit') { const c = Math.cos(v.a), n = Math.sin(v.a); T.set(n * 14.6, v.h + 1.3 * Math.sin(v.a * 2 + v.ph) + 0.5 * beat.pulse, c * 13 - 2.5); if (T.z > 4) T.y += (T.z - 4) * 0.35; rz = -0.35 * Math.cos(v.a * 2 + v.ph) + 0.1; ry = c > 0 ? -0.5 * n : Math.PI + 0.5 * n; }
          else if (v.mode === 'line') { const k = line.indexOf(i); hover(Math.max(0, k), T, clock); if (k === 0) T.y -= 1.1 * Math.max(0, Math.sin(beat.pos * Math.PI)) * go; rz = 0.12 * Math.sin(clock * 2 + k) - (k === 0 ? 0.35 : 0); }
          else if (v.mode === 'gone') { s = 0; T.copy(v.p); if (v.t > 0.7) { v.mode = 'born'; v.t = 0; v.cream = 0; v.p.set(0, 25, -2).applyQuaternion(f.quat); v.a = Math.random() * 6; } }
          else if (v.mode === 'born') { const k = v.t / 0.7; s = smooth01(k * 1.6); T.set(Math.sin(v.a) * 14 * k, 25 + 4 * Math.sin(k * Math.PI) - 9 * k * k, Math.cos(v.a) * 12 * k - 2); rate = 14; if (k >= 1) v.mode = 'orbit'; }
          if (v.mode === 'dive') { // down into the cream, then an arc to the mouth
            const k = v.t / 0.5, dip = P.copy(jugP).add(D.set(0, 3.1, 0.3)); rate = 0;
            if (k < 0.30) { const q = k / 0.30; v.p.lerpVectors(v.from, dip, q * q); v.p.y += Math.sin(q * Math.PI) * 1.2; v.rz = lerp(0, -1.2, q); }
            else { if (v.cream < 0.5) { splat(dip, 9, 13); jugY.kick(-16); spoonS.kick(9); } v.cream = 1; const q = clamp01((k - 0.30) / 0.70); B.copy(dip).lerp(mouthP, 0.4); B.y += 1.6; B.z += 9; const u = 1 - q; v.p.copy(dip).multiplyScalar(u * u).addScaledVector(B, 2 * u * q).addScaledVector(mouthP, q * q); v.rz = lerp(1.1, -0.75, q) + Math.PI; s = lerp(1, 0.62, smooth01(q * 1.2 - 0.2));
              if (q >= 1) { if (x.mouthOpen > 0.25) { v.mode = 'gone'; v.t = 0; s = 0; stain = 1; splat(mouthP, 12, 15); gulp.kick(20); hop.kick(5); } else { v.mode = 'bump'; v.t = 0; v.from.copy(v.p); stain = 1; noseStain = 1; splat(mouthP, 7, 10); } } }
            v.ry = 0.2; flap *= 0.4;
          } else if (v.mode === 'bump') { const k = v.t / 0.55; rate = 0; v.p.lerpVectors(v.from, T.set(-15, 2, 5), k); v.p.y += Math.sin(k * Math.PI) * -2; v.p.z = lerp(v.from.z + 1, 6, k) + 3 * Math.sin(k * Math.PI); v.rz += dt * 14; v.cream = 1 - k * 0.6; s = lerp(0.62, 1, k); if (k >= 1) { v.mode = 'orbit'; v.a = -1.4; } }
          else { v.cream = damp(v.cream, 0, 2, dt); if (hold > 0.5) { T.copy(v.p); T.x += Math.sin(t * 60 + i) * 0.03; rz = 0; ry = 0; } v.p.set(damp(v.p.x, T.x, rate, dt), damp(v.p.y, T.y, rate, dt), damp(v.p.z, T.z, rate, dt)); v.rz = damp(v.rz % TAU, rz, 8, dt); v.ry = damp(v.ry, ry, 8, dt); }
          v.s = v.mode === 'dive' || v.mode === 'bump' || v.mode === 'gone' ? s : damp(v.s, s, 14, dt);
          fly.m.setMatrixAt(i, M.compose(v.p, Q.setFromEuler(E.set(0.12, v.ry, v.rz, 'YXZ')), S.setScalar(Math.max(0.0001, v.s * 1.08 * pop(reveal, 0.45 + i * 0.04, 0.35) * (1 + 0.06 * hold * Math.sin(t * 9)))))); fx.setZ(i, v.cream); fx.setW(i, 0.75 * flap);
        });
        fly.m.instanceMatrix.needsUpdate = fly.fx.needsUpdate = true; fly.m.visible = reveal > 0.4;

        // cheeks fill for a moment, cream stays behind, then the tongue gets it
        const g = clamp01(gulp.step(0, dt) * 0.55); warps[0].strength = 0.26 * g * (0.5 + 0.5 * Math.sin(t * 13)); warps[1].strength = 0.26 * g * (0.5 - 0.5 * Math.sin(t * 13));
        stain = Math.max(0, stain - dt / 3.4); noseStain = Math.max(0, noseStain - dt / 2.6); mark(f, P, 0); jLip.position.set(P.x + 0.5, P.y + 0.42, P.z + 0.12); jLip.scale.setScalar(Math.max(0.0001, smooth01(stain * 5) * reveal)); mark(f, P, 4); jNose.position.set(P.x, P.y + 0.25, P.z + 0.1); jNose.scale.setScalar(Math.max(0.0001, smooth01(noseStain * 5) * reveal)); jLip.updateMatrixWorld(true); jNose.updateMatrixWorld(true); dabs.visible = stain + noseStain > 0;

        steam.stream(9 * detail * reveal, dt, () => { P.set((Math.random() - 0.5) * 17, 23 + Math.random() * 3, (Math.random() - 0.5) * 14 - 2).applyQuaternion(f.quat); return { x: P.x, y: P.y, z: P.z, vx: Math.random() * 2 - 1, vy: 5 + Math.random() * 4, life: 2.2 + Math.random() * 1.2, s0: 3.5, s1: 9.5, r: 1, g: 0.97, b: 0.92, a: 0.26, sway: 4 }; }); steam.opacity = reveal; steam.update(dt);
        // a smile makes the butter shine
        shine.stream((1.5 + 24 * x.smile + 5 * beat.pulse) * detail * (reveal > 0.8 ? 1 : 0), dt, () => { const a = (Math.random() - 0.5) * 2.6; P.copy(onHeap(a, 1 + Math.random() * 8.5, 0.9)).applyMatrix4(jPot.matrixWorld).applyQuaternion(f.quat); return { x: P.x, y: P.y, z: P.z, life: 0.4 + Math.random() * 0.4, s0: 0.5, s1: 1.4 + 1.6 * x.smile, r: 1, g: 0.88, b: 0.55 }; }); shine.opacity = reveal; shine.update(dt); splash.opacity = reveal; splash.update(dt);
      },
      dispose() { freeAll([head, torso, air]); for (const x of [slip, linen, dropT]) x.dispose(); splash.dispose(); steam.dispose(); shine.dispose(); paint.dispose(); kitchen.dispose(); },
    };
  },
};
const tone = new THREE.Color();
export default def;
