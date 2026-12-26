import { THREE, V, mat, ball, plate, put, taperTube, noise3, canvasTexture, patch, fuzz, Particles, FacePaint, Overlay, Spring, Wobble, mark, pop, clamp01, damp, lerp, smooth01, TAU, type VibeDef } from '../kit/index.ts';

/** Case File: black and white, rain, blinds, one red paper flower, and a detective snail on the brim that inspects everything. */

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

/** Window blinds: 1 in the light, 0 behind a slat. `n` (view-space normal) bends the stripes over the face. */
const BLIND = `uniform float uPer,uFlash; uniform vec2 uAt;
  float blind(vec2 s, vec2 n){ float c=(s.y-uAt.y)/uPer+(s.x-uAt.x)*uAspect*2.6+0.5+n.y*0.40+n.x*0.22; float f=abs(fract(c)-0.5); return smoothstep(0.39,0.23,f); }
  /** Brightness at a place of the picture: striped inside the patch of window light, dim outside. */
  float lamp(vec2 s, vec2 n, float deep){ float b=blind(s,n), qx=(s.x-uAt.x)*uAspect+0.16*(s.y-uAt.y); b*=1.0-0.75*smoothstep(0.005,0.002,abs(abs(qx-0.03)-0.155))*step(length(n),0.001);
    float win=smoothstep(0.36,0.17,abs(qx))*smoothstep(0.46,0.20,abs(s.y-uAt.y-0.03)); return mix(0.50-0.16*abs(s.y-0.55),mix(deep,1.08,b),win); }`;

const def: VibeDef = {
  id: 'noir',
  colors: ['#8e1f24', '#e9e6df'],
  create({ rnd, detail }) {
    const head = new THREE.Group(), torso = new THREE.Group(), air = new THREE.Group();
    const q = V(), q2 = V(), T = V(), B = V(), NN = V();
    const flash = { value: 0 }, per = { value: 0.06 }, at = { value: new THREE.Vector2(0.5, 0.5) };
    // --- skin: a silver print, with the light of the blinds bent over it
    const on = { value: 1 }, paint = new FacePaint(`${BLIND} uniform float uOn; vec3 extra(vec3 col, vec3 skin, vec2 uv, vec4 make, vec3 n, float amount){
        float b=blind(gl_FragCoord.xy/uRes,n.xy), l0=luma(col), l=mix(l0,pow(max(l0,0.0),0.86),amount); l*=mix(1.0,mix(0.46,1.10,b),amount*uOn); l+=0.03*b*amount*uOn;
        l+=pow(max(0.0,1.0-abs(n.z)),2.0)*step(0.0,-n.x)*0.16*amount;
        float hard=smoothstep(-0.04,0.16,dot(n,normalize(vec3(-0.78,0.34,0.42)))); l=mix(l,l*mix(0.30,1.35,hard)+0.10*hard,uFlash*amount); return mix(vec3(l),col*(l/max(l0,0.02)),clamp(uSat,0.0,1.0)); }`, { uPer: per, uFlash: flash, uAt: at, uOn: on });
    paint.skin = { tint: new THREE.Color(1, 1, 1), amount: 0.7, desaturate: 0, lift: 0.0, contrast: 1.06 }; paint.maskSkin();
    { const p = new Path2D(), [, by] = paint.at(105); p.ellipse(470, by - 66, 330, 190, 0.1, 0, TAU); paint.soft(paint.fx, p, 'rgb(0,120,0)', 60); }
    const PU = paint.material.uniforms;
    /** Silver print: no colour from the room, only its brightness; red ink stays red; lightning hits from the left. */
    const silver = <M extends THREE.MeshStandardMaterial>(m: M, red = false): M => patch(m, 'silver' + red, (s) => {
      Object.assign(s.uniforms, { uFlash: flash, uPer: per, uAt: at, uRes: PU.uRes, uAspect: PU.uAspect, uOn: on });
      s.fragmentShader = `uniform vec2 uRes; uniform float uAspect,uOn; ${BLIND}\n` + s.fragmentShader.replace('#include <opaque_fragment>', `float sl=dot(outgoingLight,vec3(0.299,0.587,0.114)); float hit=smoothstep(-0.05,0.35,dot(normal,normalize(vec3(-0.75,0.45,0.4)))); float dl=dot(diffuseColor.rgb,vec3(0.333)); vec2 sn=normal.xy; float lm=mix(0.8,lamp(gl_FragCoord.xy/uRes+vec2(0.0,(vViewPosition.z-46.0)*0.0022*uAt.y),sn*0.9+0.002,0.44)*1.1,uOn); outgoingLight*=lm; sl*=lm; sl=mix(sl,sl*0.45+hit*(dl*2.4+0.10),uFlash);
        ${red ? 'vec3 hue=vColor.rgb/max(vColor.r,0.001); float ink=step(0.3,vColor.r-vColor.g*1.6); outgoingLight=mix(vec3(sl),hue*max(outgoingLight.r,sl)*1.15,ink);' : 'outgoingLight=vec3(sl);'}\n#include <opaque_fragment>`);
    });

    // --- fedora: snapped brim, pinched crown
    const HB = V(0, 7.35, -3), RX = 9.6, RF = 9.1, RB = 11, H = 11.6, hat = new THREE.Group(); head.add(hat);
    const brim = (a: number, s: number, off: number, o: THREE.Vector3) => {
      const z = Math.cos(a), x = Math.sin(a), f = 0.5 + 0.5 * z, L = lerp(6.0, 7.2, f ** 1.2) + 0.2 * noise3(a * 1.6, 3, 1), end = lerp(0.95, -0.36, smooth01(f * 1.15 - 0.05)) + 0.05 * noise3(a * 2.4, 5, 5), n = 9, ds = (L * s) / n; let r = 0, y = 0, ph = 0;
      for (let i = 0; i < n; i++) { const k = ((i + 0.5) / n) * s; ph = end * Math.sin(Math.min(1, k * 1.25) * 1.57) + 0.55 * f * smooth01((k - 0.82) / 0.18); r += Math.cos(ph) * ds; y += Math.sin(ph) * ds; }
      r += Math.sin(ph) * off; y -= Math.cos(ph) * off; return o.set(x * (RX + r), y, z * ((z > 0 ? RF : RB) + r));
    };
    const crown = (a: number, k: number, o: THREE.Vector3) => {
      const x = Math.sin(a), z = Math.cos(a), wall = Math.min(1, k / 0.7), top = clamp01((k - 0.7) / 0.3), t = top * Math.PI * 0.5, rr = (1 - 0.27 * wall ** 1.25) * (top > 0 ? 0.6 + 0.4 * Math.cos(t) - 0.6 * top ** 2.1 : 1);
      o.set(x * RX * Math.max(0, rr), H * (0.87 * wall + 0.13 * Math.sin(t)), z * (z > 0 ? RF : RB) * Math.max(0, rr));
      const up = smooth01((o.y - H * 0.55) / (H * 0.45)), tear = Math.exp(-((o.x / lerp(1.5, 3.4, clamp01((4 - o.z) / 10))) ** 2)) * smooth01((o.z + 9) / 4); o.y -= 2.1 * up * tear; o.y += 0.09 * up * (o.z + 2);
      for (const s of [-1, 1]) { const dx = o.x - s * 5.2, dy = o.y - H * 0.72, dz = o.z - 4.6, g = Math.exp(-(dx * dx / 8 + dy * dy / 11 + dz * dz / 10)); o.x -= s * 2.6 * g; o.z -= 1.2 * g; }
      return o;
    };
    const N1 = 9, N2 = 18, NV = 36, NU = 100;
    const hatG = grid(NU, NV, (u, v, o) => { const a = (u * 2 - 1) * Math.PI, i = Math.round(v * NV); if (i <= N1) brim(a, i / N1, 0.15 * Math.sqrt(Math.max(0, 1 - (i / N1) ** 8)) + 0.07, o); else if (i <= N2) { const s = 1 - (i - N1) / (N2 - N1); brim(a, s, -0.15 * Math.sqrt(Math.max(0, 1 - s ** 8)) - 0.07, o); } else crown(a, (i - N2) / (NV - N2), o); }, true);
    { const p = hatG.attributes.position, col = new Float32Array(p.count * 3); for (let k = 0; k < p.count; k++) { const i = Math.floor(k / (NU + 1)), x = p.getX(k), y = p.getY(k), z = p.getZ(k), m = noise3(x * 0.4, y * 0.4, z * 0.4) * 0.5 + noise3(x * 1.1, y * 1.1, z * 1.1) * 0.3; let l: number;
        if (i <= N2) { const s = i <= N1 ? i / N1 : 1 - (i - N1) / (N2 - N1); l = (i <= N1 ? 0.02 : 0.034) + 0.045 * s + 0.018 * m + 0.075 * s ** 8; } else { const kk = (i - N2) / (NV - N2), dent = Math.exp(-((x / 2) ** 2)) * smooth01((y - 6.5) / 3); l = 0.036 + 0.062 * kk + 0.022 * m - 0.032 * dent; }
        l = Math.max(0.01, l); col[k * 3] = col[k * 3 + 1] = col[k * 3 + 2] = l; } hatG.setAttribute('color', new THREE.BufferAttribute(col, 3)); }
    hat.add(new THREE.Mesh(hatG, silver(mat.felt('#ffffff', { vertexColors: true, bumpScale: 0.7 }))));

    // --- band, bow, red flower, snail, magnifying glass: one draw call with joints
    const NAMES = ['hat', 'snail', 'foot', 'neck', 'stalkL', 'stalkR', 'eyeL', 'eyeR', 'lidL', 'lidR', 'shell', 'cap', 'lens', 'flower', 'mag', 'thread', 'drop'] as const; type Name = (typeof NAMES)[number];
    const J = Object.fromEntries(NAMES.map((n) => [n, new THREE.Group()])) as Record<Name, THREE.Group>, id = (n: Name) => NAMES.indexOf(n), root = new THREE.Group(), bag = new Bag();
    root.add(J.hat, J.mag); J.hat.add(J.snail, J.flower, J.thread, J.drop); J.snail.add(J.foot, J.shell, J.cap); J.foot.add(J.neck); J.neck.add(J.stalkL, J.stalkR, J.lens); J.stalkL.add(J.eyeL, J.lidL); J.stalkR.add(J.eyeR, J.lidR); J.snail.matrixAutoUpdate = false;
    const g = (l: number) => new THREE.Color(l, l, l), wall = (a: number, y: number, off: number, o: THREE.Vector3) => { crown(a, (y / (H * 0.87)) * 0.7, o); o.x += Math.sin(a) * off; o.z += Math.cos(a) * off; return o; };
    bag.add(grid(150, 6, (u, v, o) => { const a = (u * 2 - 1) * Math.PI; wall(a, 0.1 + v * 3.3, 0.1 + 0.14 * Math.sqrt(Math.max(0, 1 - (v * 2 - 1) ** 6)) + 0.05 * Math.sin(v * 9 + Math.sin(a * 2) * 2), o); }, true), (c, _u, v) => { c.setScalar(0.012 + 0.02 * (Math.round(v * 6) % 2)); }, 0, 0.26, 0.1);
    { const a = 1.18; wall(a, 1.75, 0.5, q); const m = new THREE.Matrix4().makeRotationY(a).setPosition(q); // flat bow at the side
      for (const s of [-1, 1]) bag.add(grid(14, 8, (u, v, o) => { const w = 1.15 + 0.35 * u; o.set(s * (0.3 + u * 2.7), (v - 0.5) * 2 * w + 0.1 * Math.sin(u * 5), 0.55 * Math.sin(Math.min(1, u * 1.15) * 2.7) + 0.14 * Math.cos((v - 0.5) * 9) * (1 - u)); }).applyMatrix4(m), (c, u, v) => { c.setScalar(0.014 + 0.035 * Math.abs(Math.sin(v * 12)) * (1 - u * 0.6)); }, 0, 0.25, 0.1);
      bag.add(put(ball(1, 2), 0, 0, 0.35, 0, 0, 0, [0.62, 1.35, 0.45]).applyMatrix4(m), g(0.03), 0, 0.3); }
    // the one thing in colour: a crumpled paper flower, tied on with red thread
    { wall(0.52, 2.5, 0.75, q); J.flower.position.copy(q); J.flower.rotation.set(-0.12, 0.42, 0.2); const red = new THREE.Color('#d3121f'), deep = new THREE.Color('#6d0410'), pale = new THREE.Color('#ff4b42');
      for (let r = 0; r < 4; r++) { const n = 9 - r, L = 3.0 - r * 0.56; for (let i = 0; i < n; i++) { const w = (i / n) * TAU + r * 0.37, j = rnd();
        bag.add(put(grid(6, 5, (u, v, o) => { const x = (u * 2 - 1), wd = L * 0.42 * Math.pow(Math.sin(Math.min(1, 0.12 + v * 0.9) * Math.PI * 0.72), 0.7); o.set(x * wd, v * L, (0.22 + r * 0.1) * L * v * v + 0.16 * Math.sin(x * 7 + v * 6 + i) * v + 0.22 * x * x * v); if (v > 0.99) o.y -= 0.22 * Math.abs(Math.sin(x * 6 + j * 5)); }), 0, 0, r * 0.32, 0.22 + r * 0.2, 0, 0).applyMatrix4(new THREE.Matrix4().makeRotationZ(w)), (c, u, v) => { c.copy(deep).lerp(red, clamp01(0.15 + v * 1.1)).lerp(pale, clamp01(v - 0.72) * (0.6 + 0.8 * j)).multiplyScalar(0.85 + 0.25 * Math.abs(Math.sin((u * 2 - 1) * 7 + v * 6 + i))); }, id('flower'), 0.85); } }
      for (let i = 0; i < 16; i++) { const w = i * 2.4, r = 0.1 + 0.06 * i; bag.add(put(new THREE.SphereGeometry(0.15, 5, 4), Math.cos(w) * r * 0.7, Math.sin(w) * r * 0.7, 1.55 + 0.1 * (i % 3)), g(0.02), id('flower'), 0.5); }
      brim(0.98, 0.97, 0, q); J.thread.position.copy(q); J.drop.position.copy(q).add(V(0, 0.16, 0.2));
      bag.add(taperTube([J.flower.position.clone().sub(q).add(V(1.1, -1.2, 0.4)), J.flower.position.clone().sub(q).multiplyScalar(0.55).add(V(0.4, -0.9, 0.5)), V(-0.8, 0.35, 0.3), V(0, 0.16, 0.2)], () => 0.075, 20, 5), red, id('thread'), 0.7).add(taperTube([V(0, 0, 0), V(0.16, -1.2, 0), V(-0.05, -3.2, 0), V(0, -4.6, 0)], () => 0.075, 14, 5), red, id('drop'), 0.7); }

    // the snail. Forwards is +x, up is +y
    const slime = (l0: number, l1: number): Ink => (c, _u, _v, p) => { const n = noise3(p.x * 2.4, p.y * 2.4, p.z * 2.4); c.setScalar(lerp(l0, l1, clamp01(0.5 + p.y * 0.28)) * (0.85 + 0.3 * n)); };
    bag.add(put(grid(28, 14, (u, v, o) => { const x = lerp(-3.9, 2.5, u), a = v * TAU, k = clamp01((x + 3.9) / 1.9), w = 0.98 * Math.pow(k, 0.7) * (1 - 0.18 * clamp01((x - 1.4) / 1.1)), h = 0.86 * Math.pow(k, 0.8); o.set(x, Math.max(0, h * 0.5 + Math.cos(a) * h * 0.62), Math.sin(a) * w * (Math.cos(a) < -0.3 ? 1.22 + 0.06 * Math.sin(x * 6) : 1)); }), 0, 0, 0), slime(0.22, 0.44), id('foot'), 0.22);
    J.neck.position.set(2.0, 0.55, 0);
    bag.add(taperTube([V(-0.9, 0.05, 0), V(0.25, 0.35, 0), V(0.95, 1.25, 0), V(1.12, 2.3, 0), V(1.1, 3.0, 0)], (k) => 0.92 * (1 - 0.18 * Math.sin(k * 3)) * (k > 0.8 ? Math.sqrt(Math.max(0.0, 1 - ((k - 0.8) / 0.2) ** 2)) : 1), 22, 16), slime(0.3, 0.42), id('neck'), 0.22);
    bag.add(taperTube([V(1.72, 1.55, 0.55), V(1.98, 1.4, 0.3), V(2.04, 1.38, 0), V(1.98, 1.4, -0.3), V(1.72, 1.55, -0.55)], () => 0.07, 12, 5), g(0.03), id('neck'), 0.5);
    for (const s of [-1, 1]) bag.add(taperTube([V(1.5, 1.35, s * 0.35), V(2.15, 1.05, s * 0.62), V(2.6, 0.95, s * 0.7)], (k) => 0.17 * (1 - k * 0.35), 8, 6), g(0.36), id('neck'), 0.25);
    const RING: [number, number][] = [[0, 0.004], [0.36, 0.004], [0.55, 0.004], [0.551, 0.16], [0.74, 0.3], [0.78, 0.05], [0.781, 0.92], [1.3, 0.95], [2, 0.8], [3.1, 0.6]];
    for (const [n, s] of [['L', 1], ['R', -1]] as const) {
      const st = J[`stalk${n}`]; st.position.set(1.15, 2.15, s * 0.5);
      bag.add(taperTube([V(0, -0.2, 0), V(0.35, 0.9, s * 0.2), V(0.55, 1.9, s * 0.32), V(0.55, 2.45, s * 0.34)], (k) => 0.3 - 0.08 * k, 12, 9), slime(0.32, 0.4), id(`stalk${n}`), 0.22);
      J[`eye${n}`].position.set(0.6, 3.0, s * 0.4); J[`lid${n}`].position.copy(J[`eye${n}`].position);
      bag.add(put(grid(18, RING.length - 1, (u, v, o) => { const t = RING[Math.round(v * (RING.length - 1))][0], a = u * TAU; o.set(Math.sin(t) * Math.sin(a), Math.sin(t) * Math.cos(a), Math.cos(t)).multiplyScalar(0.82); }, true), 0, 0, 0), (c, _u, v) => { c.setScalar(RING[Math.round(v * (RING.length - 1))][1]); }, id(`eye${n}`), 0.05);
      bag.add(put(ball(0.18, 1), 0.24, 0.3, 0.72), g(1), id(`eye${n}`), 0.1);
      bag.add(grid(14, 6, (u, v, o) => { const a = u * Math.PI, b = v * Math.PI * 0.56; o.set(Math.cos(a), Math.sin(a) * Math.cos(b), Math.sin(a) * Math.sin(b)).multiplyScalar(0.9); }), (c, _u, v) => { c.setScalar(v > 0.9 ? 0.05 : 0.3); }, id(`lid${n}`), 0.3);
    }
    { // shell: a growing coil, banded and glossy
      J.shell.position.set(-0.9, 0.75, 0); const pts: THREE.Vector3[] = [], turns = 2.7; for (let i = 0; i <= 64; i++) { const k = i / 64, w = -k * turns * TAU + 5.3, r = 0.12 + 1.62 * k ** 1.35; pts.push(V(Math.cos(w) * r, 2.05 + Math.sin(w) * r, 0.5 * (1 - k) * 1.3)); }
      bag.add(taperTube(pts, (k) => 0.2 + 1.02 * k ** 1.25, 110, 14, 1.0), (c, u, v, p) => { const band = Math.sin(u * TAU * 2 + 0.6) * 0.5 + 0.5, grow = Math.sin(v * 260) * 0.5 + 0.5; c.setScalar(lerp(0.08, 0.6, smooth01(band * 1.5 - 0.25)) * (0.82 + 0.18 * grow) * (0.85 + 0.3 * noise3(p.x * 2, p.y * 2, p.z * 2)) * lerp(0.7, 1, v)); }, id('shell'), 0.16);
    }
    // its own fedora
    bag.add(grid(34, 12, (u, v, o) => { const a = u * TAU, x = Math.cos(a), z = Math.sin(a), P = [[0.95, 0.06], [1.75, -0.02], [1.95, 0.06], [1.75, 0.12], [1.05, 0.14], [1.0, 0.3], [0.98, 0.62], [0.9, 1.0], [0.8, 1.3], [0.62, 1.44], [0.35, 1.4], [0.1, 1.28], [0, 1.25]][Math.round(v * 12)]; o.set(x * P[0], P[1] - (P[0] > 1.5 ? 0.22 * x : 0), z * P[0] * 0.92); if (o.y > 0.9) o.y -= 0.32 * Math.exp(-((z / 0.3) ** 2)); if (o.y > 0.5 && x > 0) o.z *= 1 - 0.35 * x * x * clamp01(o.y - 0.5); }, true), (c, _u, v) => { const i = Math.round(v * 12); c.setScalar(i === 5 || i === 6 ? 0.012 : i > 6 ? 0.2 : 0.15); }, id('cap'), 0.8);
    // its magnifying glass
    const loupe = (R: number, hl: number, joint: Name) => {
      bag.add(grid(44, 8, (u, v, o) => { const a = u * TAU, b = v * TAU, r = R * 0.1; o.set(Math.sin(a) * (R + Math.cos(b) * r), Math.cos(a) * (R + Math.cos(b) * r), Math.sin(b) * r * 1.7); }, true), (c, u) => { c.setScalar(0.62 + 0.2 * Math.sin(u * TAU * 40)); }, id(joint), 0.2, 1);
      bag.add(put(new THREE.CylinderGeometry(R * 0.085, R * 0.085, R * 0.3, 12), 0, -R * 1.2, 0), g(0.8), id(joint), 0.2, 1).add(put(new THREE.CylinderGeometry(R * 0.15, R * 0.13, R * 0.2, 14), 0, -R * 1.42, 0), g(0.75), id(joint), 0.22, 1);
      bag.add(put(new THREE.LatheGeometry([[0, 0], [0.6, 0.02], [0.8, 0.12], [0.78, 0.35], [1.0, 0.7], [0.95, 0.95], [0.72, 1.0]].map(([x, y]) => new THREE.Vector2(x * R * 0.17, y * hl)), 16), 0, -R * 1.5 - hl, 0), (c, _u, _v, p) => { c.setScalar(0.025 + 0.03 * Math.abs(noise3(p.x * 3, p.y * 0.6, p.z * 3))); }, id(joint), 0.22);
    };
    J.lens.position.set(2.6, 1.0, 0.75); loupe(0.98, 1.5, 'lens'); loupe(3.35, 7.2, 'mag');
    const bits = bag.mesh([...NAMES.map((n) => J[n])], { envMapIntensity: 1.15 }, 0.12); silver(bits.material as THREE.MeshStandardMaterial, true); head.add(bits);
    const glassM = silver(mat.glass('#e8eef2', { opacity: 0.1, rim: 0.35, roughness: 0.03 })), glassG = grid(28, 6, (u, v, o) => { const a = u * TAU, r = v * 3.3; o.set(Math.sin(a) * r, Math.cos(a) * r, 0.55 * (1 - v * v)); }, true), glass = new THREE.Mesh(glassG, glassM); glass.matrixAutoUpdate = false; glass.renderOrder = 58; head.add(glass);
    const sheen = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 6.4), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, map: canvasTexture(128, 128, (c) => { c.lineCap = 'round'; c.filter = 'blur(2px)'; c.strokeStyle = 'rgba(255,255,255,0.75)'; c.lineWidth = 7; c.beginPath(); c.arc(64, 64, 50, 3.5, 4.5); c.stroke(); c.lineWidth = 4; c.beginPath(); c.arc(64, 64, 50, 4.75, 4.95); c.stroke(); c.strokeStyle = 'rgba(255,255,255,0.3)'; c.beginPath(); c.arc(64, 64, 52, 0.5, 1.3); c.stroke(); }) })); sheen.matrixAutoUpdate = false; sheen.renderOrder = 59; head.add(sheen);
    // evidence tag on the red thread: a thumb print
    const tag = new THREE.Mesh(put(plate((s) => { s.moveTo(-1.5, -4.6); s.lineTo(1.5, -4.6); s.lineTo(1.5, -0.7); s.lineTo(0.75, 0.2); s.lineTo(-0.75, 0.2); s.lineTo(-1.5, -0.7); s.closePath(); const h = new THREE.Path(); h.absellipse(0, -0.45, 0.24, 0.24, 0, TAU, true, 0); s.holes.push(h); }, 0.06, 0.02, 10, 1), 0, -4.1, 0), silver(mat.std({ roughness: 0.9, side: THREE.DoubleSide, map: canvasTexture(256, 384, (c, w, h) => {
      c.fillStyle = '#d8d4ca'; c.fillRect(0, 0, w, h); for (let i = 0; i < 700; i++) { c.fillStyle = `rgba(60,50,40,${rnd() * 0.07})`; c.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 6, 1 + rnd() * 2); }
      c.strokeStyle = '#8b867c'; c.lineWidth = 4; c.strokeRect(14, 108, w - 28, h - 124); c.save(); c.translate(w / 2, 232); c.rotate(0.2); c.strokeStyle = '#1b1a19'; c.lineWidth = 5; c.lineCap = 'round';
      for (let r = 1; r < 11; r++) { c.beginPath(); for (let i = 0; i <= 60; i++) { const a = (i / 60) * TAU, R = r * 7.6 + 2.4 * Math.sin(a * 2 + r * 0.8) + 2 * Math.sin(a * 5 + r), x = Math.cos(a) * R * 0.76, y = Math.sin(a) * R + r * 1.6; if ((i * 7 + r * 13) % 41 < 3) c.moveTo(x, y); else c.lineTo(x, y); } c.stroke(); } c.restore();
    }) }))); { const uv = tag.geometry.attributes.uv, p = tag.geometry.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / 3.1 + 0.5, (p.getY(i) + 8.75) / 4.85); } tag.matrixAutoUpdate = false; head.add(tag);
    // what the snail leaves behind: a strip on the brim that shines where it has just been
    const TN = 72, A0 = -1.35, A1 = 0.42, wet = new Float32Array(TN + 1), trailG = grid(TN, 3, (u, v, o) => { brim(lerp(A0, A1, u), 0.52 + v * 0.26, -0.24, o); }), wetA = new THREE.BufferAttribute(new Float32Array((TN + 1) * 4), 1).setUsage(THREE.DynamicDrawUsage); trailG.setAttribute('wet', wetA);
    const trail = new THREE.Mesh(trailG, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: { uR: { value: 1 } },
      vertexShader: 'attribute float wet; varying vec2 vUv; varying float vW; varying vec3 vN,vP; void main(){ vUv=uv; vW=wet; vN=normalize(normalMatrix*normal); vec4 p=modelViewMatrix*vec4(position,1.0); vP=p.xyz; gl_Position=projectionMatrix*p; }',
      fragmentShader: 'varying vec2 vUv; varying float vW; varying vec3 vN,vP; uniform float uR; void main(){ float e=vUv.y+0.10*sin(vUv.x*70.0)+0.05*sin(vUv.x*173.0); float a=smoothstep(0.02,0.28,e)*smoothstep(0.98,0.72,e)*vW*uR; float s=pow(0.5+0.5*sin(vUv.x*160.0+vP.x*1.7+sin(e*9.0)*1.6),6.0)*0.8+0.16; gl_FragColor=vec4(vec3(a*s*0.75),0.0); }' })); trail.renderOrder = 20; hat.add(trail);

    // --- trench coat with the collar up
    const cloth: THREE.BufferGeometry[] = [], tone = (geo: THREE.BufferGeometry, fn: (u: number, v: number, p: THREE.Vector3) => number) => { const p = geo.attributes.position as THREE.BufferAttribute, uv = geo.attributes.uv, col = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { q.fromBufferAttribute(p, i); const l = fn(uv.getX(i), uv.getY(i), q); col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = l; } geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); cloth.push(geo); return geo; };
    const collarAt = (u: number, k: number, o: THREE.Vector3) => { const a = Math.PI - u * 2.42, s = Math.abs(u), tall = 7.6 + 2.4 * smooth01((s - 0.35) / 0.45) + 2.6 * smooth01((s - 0.84) / 0.12) - 5 * smooth01((s - 0.955) / 0.045), fl = 8.1 + k * (2.4 + 3.4 * s * s) + 1.3 * k * k, w = 0.22 * k * Math.sin(u * 15 + 1), wing = smooth01((s - 0.6) / 0.4); return o.set(Math.sin(a) * (fl + w) * 1.05 + Math.sign(u) * wing * (0.8 + 4.6 * k), -15.4 + tall * k, -4.3 + Math.cos(a) * ((fl + w) * 0.9 + 0.6 * s) - wing * 1.5 * k); };
    for (const d of [0, 1]) { const geo = grid(84, 9, (u, v, o) => { const w = u * 2 - 1; collarAt(w, v, o); if (d) { collarAt(w, Math.max(0, v - 0.02), o); o.x *= 1.045; o.z = (o.z + 4.3) * 1.045 - 4.3; } }); if (d) geo.index!.array.reverse(), geo.computeVertexNormals();
      tone(geo, (u, v) => { const row = Math.abs(((v * 7) % 1) - 0.5) < 0.12 && !d ? 0.05 : 0; const edge = v > 0.88 || u < 0.02 || u > 0.98 ? 0.05 : 0; return (d ? 0.25 : 0.17) * lerp(0.35, 1, smooth01(v * 1.5)) + (row + edge) * 0.8; }); }
    { const rim: THREE.Vector3[] = []; for (let i = 0; i <= 90; i++) rim.push(collarAt((i / 90) * 2 - 1, 1, V()).multiply(V(1.02, 1, 1.02))); tone(taperTube(rim, () => 0.17, 150, 6), () => 0.24); }
    const bodyAt = (s: number, a: number, v: number, o: THREE.Vector3) => { const sp = smooth01(v / 0.34), rx = lerp(6.4, 20.5, sp ** 0.85), rz = lerp(6.4, 10.4, sp), side = Math.sin(a), y = -14.0 - lerp(5.8, 4.6, side) * sp ** 1.3 - 46 * Math.max(0, v - 0.24) / 0.76, waist = 1 - 0.09 * Math.exp(-(((y + 42) / 8) ** 2)) + 0.12 * smooth01((-46 - y) / 20), fold = (0.18 + 0.5 * v) * Math.sin(a * 11 + v * 3) * sp * 0.7; return o.set(s * side * (rx + fold) * waist, y, Math.cos(a) * (rz + fold) * waist - 4 + 0.8 * sp); };
    const gap = (v: number) => lerp(3.4, 6.2, smooth01(v / 0.22)) * (1 - smooth01((v - 0.17) / 0.35)) - 0.9 * smooth01((v - 0.36) / 0.3);
    for (const s of [-1, 1]) {
      tone(grid(34, 32, (u, v, o) => { const sp = smooth01(v / 0.34), rx = lerp(6.4, 20.5, sp ** 0.85), a0 = Math.asin(Math.max(-0.4, Math.min(0.95, gap(v) / rx))), a = lerp(a0, 2.2, u ** 1.15); bodyAt(s, a, v, o); if (s > 0) o.z += 0.35 * (1 - u) * smooth01((v - 0.6) / 0.2); }), (u, v, p) => 0.19 * lerp(0.35, 1, smooth01(v * 3.2)) * (0.86 + 0.2 * Math.sin(u * 22 + v * 3)) * (0.92 + 0.16 * noise3(p.x * 0.3, p.y * 0.3, p.z)) * (Math.abs(u - 0.022) < 0.012 ? 1.25 : 1));
      // lapel, with its notch
      tone(grid(12, 26, (u, v, o) => { const vv = lerp(0.015, 0.5, v), W = (v < 0.3 ? lerp(4.6, 8.6, smooth01(v / 0.3)) : lerp(8.6, 0.9, ((v - 0.3) / 0.7) ** 0.85)) - (v > 0.17 && v < 0.24 ? 2.3 * u : 0), sp = smooth01(vv / 0.34), rx = lerp(6.4, 20.5, sp ** 0.85), x = gap(vv) + u * W, a = Math.asin(Math.max(-0.4, Math.min(0.97, x / rx))); bodyAt(s, a, vv, o); const lift = 0.35 + 0.75 * Math.sin(Math.min(1, u * 1.1) * 2.4) + 0.25 * u; o.z += lift; o.y += 0.25 * lift; }), (u, v) => (0.27 - 0.06 * (1 - u)) * lerp(0.55, 1, smooth01(v * 3)) * (u > 0.8 && u < 0.88 ? 0.72 : 1) * (u > 0.95 ? 1.15 : 1));
    }
    const twill = canvasTexture(64, 64, (c) => { const d = c.createImageData(64, 64); for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { const l = 128 + 70 * Math.sin(((x + y) / 8) * TAU) + ((x * 31 + y * 17) % 13) * 3; d.data.set([l, l, l, 255], (y * 64 + x) * 4); } c.putImageData(d, 0, 0); }, { linear: true, repeat: [10, 7] });
    const coat = new THREE.Group(); coat.add(new THREE.Mesh(join(cloth), silver(mat.cloth('#ffffff', { vertexColors: true, bumpMap: twill, bumpScale: 0.16 })))); torso.add(coat);
    const trim = new Bag(); for (const [x, y] of [[4.6, 0.43], [-4.9, 0.43], [4.4, 0.55], [-4.7, 0.55], [4.4, 0.72], [-4.7, 0.72]]) { bodyAt(Math.sign(x), Math.asin(Math.abs(x) / 20.5), y, q); trim.add(put(grid(22, 6, (u, v, o) => { const P = [[0, 0.16], [0.5, 0.14], [0.68, 0.3], [0.92, 0.34], [1.06, 0.18], [1.0, 0], [0.8, -0.05]][Math.round(v * 6)], a = u * TAU; o.set(Math.sin(a) * P[0], Math.cos(a) * P[0], P[1]); }, true), q.x, q.y, q.z + 0.55, -0.1), (c, _u, v) => { c.setScalar(0.03 + 0.05 * v); }, 0, 0.2); }
    trim.add(grid(64, 5, (u, v, o) => { const w = (u * 2 - 1) * 1.9; bodyAt(w < 0 ? -1 : 1, Math.abs(w), 0.612 + (v - 0.5) * 0.062, o); o.x *= 1.03; o.z += 0.75 + 0.18 * Math.sin(v * Math.PI); }), (c, _u, v) => { c.setScalar(Math.abs(v - 0.5) > 0.28 ? 0.1 : 0.15); }, 0, 0.75);
    bodyAt(1, 0, 0.612, q); trim.add(grid(40, 6, (u, v, o) => { const a = u * TAU, b = v * TAU, k = 1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))) ** 0.82; o.set(q.x + 0.4 + Math.cos(a) * k * 2.3 + Math.cos(a) * Math.cos(b) * 0.3, q.y + Math.sin(a) * k * 2.5 + Math.sin(a) * Math.cos(b) * 0.3, q.z + 1.25 + Math.sin(b) * 0.3); }, true), (c) => { c.setScalar(0.6); }, 0, 0.25, 1);
    for (const s of [-1, 1]) { trim.add(grid(8, 12, (u, v, o) => { bodyAt(s, 1.42, 0.09 + v * 0.2, o); o.z += (u - 0.5) * 3.2; o.y += 0.2 + 0.12 * Math.sin(u * 3.1); if (v < 0.1) o.z -= (u - 0.5) * 1.6; }), (c, u) => { c.setScalar(Math.abs(u - 0.5) > 0.36 ? 0.2 : 0.15); }, 0, 0.8); bodyAt(s, 1.42, 0.115, q); trim.add(put(ball(1, 2), q.x, q.y + 0.6, q.z, 0, 0, 0, [0.62, 0.25, 0.62]), g(0.04), 0, 0.2); }
    coat.add(silver2(trim.mesh([new THREE.Group()], {}, 0.1), silver));

    // --- steam from the street
    const cloud = canvasTexture(128, 128, (c) => { for (let i = 0; i < 26; i++) { const a = rnd() * TAU, r = rnd() * 34, x = 64 + Math.cos(a) * r, y = 64 + Math.sin(a) * r, s = 12 + rnd() * 18, gr = c.createRadialGradient(x, y, 0, x, y, s); gr.addColorStop(0, 'rgba(255,255,255,0.2)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = gr; c.fillRect(0, 0, 128, 128); } });
    const steam = new Particles({ max: 42, map: cloud, fadeIn: 0.35, fadeOut: 0.55, renderOrder: 45 }); air.add(steam.mesh);

    // the same light on the room: drawn over the bare picture, before skin and props get theirs
    const room = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { uPer: per, uFlash: flash, uAt: at, uAspect: PU.uAspect, uK: { value: 0 } }, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor,
      vertexShader: 'varying vec2 vS; void main(){ vS=position.xy*0.5+0.5; gl_Position=vec4(position.xy,0.0,1.0); }', fragmentShader: `uniform float uAspect,uK; varying vec2 vS; ${BLIND} void main(){ gl_FragColor=vec4(vec3(mix(1.0,min(1.0,lamp(vS,vec2(0.0),0.40)),uK)),1.0); }` })); room.renderOrder = -950; room.frustumCulled = false; air.add(room);
    const under = brimShade(); head.add(under.mesh);

    // --- the film itself
    const film = new Overlay(`
      float R=uFaceR; vec2 e=(p+vec2(0.0,0.10*R))/vec2(R*0.80,R*1.06); float face=smoothstep(1.12,0.86,length(e));
      float tick=floor(uTime*14.0), h1=hash21(vec2(tick,1.7)), h2=hash21(vec2(tick,8.3));
      float dark=0.0; vec3 light=vec3(0.0);
      // rain in front of the lens
      for(int i=0;i<2;i++){ float fi=float(i), k=38.0+fi*34.0; vec2 r=vec2(uv.x*uAspect+uv.y*0.05,uv.y); float cx=floor(r.x*k), s=hash21(vec2(cx,fi+3.0)); float y=fract(r.y*(0.9+fi*0.5)+uTime*(2.1+s*1.1)+s*9.0); light+=smoothstep(0.42,0.0,abs(fract(r.x*k)-0.5))*smoothstep(0.80,0.97,y)*smoothstep(1.0,0.985,y)*step(0.55,s)*(0.26-0.08*fi)*(1.0-0.7*face); }
      // drops on the glass: each shows the room upside down
      float drop=0.0; vec3 dc=vec3(0.0); { vec2 k=vec2(uv.x*uAspect,uv.y)*9.0; vec2 c=floor(k); float s=hash21(c+7.0), s2=hash21(c+31.0); float run=fract(uTime*(0.05+0.07*s2)+s*7.0); vec2 o=vec2(0.3+0.4*s2+0.05*sin(run*20.0),0.85-0.7*run*step(0.6,s)-0.35*step(s,0.6)); vec2 d=fract(k)-o; float rr=0.045+0.085*s2*s2; d.x*=1.0+0.55*smoothstep(-0.2,1.0,d.y/rr); d.y*=0.86; float q=length(d)/rr; drop=smoothstep(1.0,0.86,q)*step(0.52,s)*smoothstep(1.0*R,1.7*R,length(p))*smoothstep(0.0,0.06,run)*smoothstep(1.0,0.9,run);
        vec2 sv=uv-d*vec2(1.0/uAspect,1.0)*0.42; sv=uCrop.xy+sv*uCrop.zw; if(uFlip>0.5) sv.x=1.0-sv.x; float cam=dot(texture2D(uVideo,clamp(sv,0.01,0.99)).rgb,vec3(0.3,0.59,0.11)); dc=vec3(cam*mix(0.85,0.18,smoothstep(-0.7,0.9,d.y/rr))+0.75*smoothstep(0.34,0.12,length(d/rr-vec2(-0.30,0.36)))+0.30*smoothstep(0.55,0.95,q)*smoothstep(0.1,-0.7,d.y/rr)); }
      // lightning
      light+=uFlash*(0.06+0.16*uv.y)*(1.0-0.7*face);
      // scratches, dust, grain, a nervous lamp
      float w=(h1-0.5)*0.003; float sx=hash21(vec2(floor(uTime*1.7),4.0))+w; light+=smoothstep(0.0011,0.0,abs(uv.x-sx-0.002*sin(uv.y*9.0)))*step(0.45,hash21(vec2(floor(uTime*1.7),2.0)))*0.24*step(0.25,h2);
      vec2 dq=vec2(uv.x*uAspect,uv.y)*5.0; vec2 dcx=floor(dq); float ds=hash21(dcx+tick*1.31); vec2 dp=fract(dq)-vec2(0.3+0.4*h1,0.3+0.4*h2); float speck=step(0.965,ds)*smoothstep(0.024,0.010,length(dp*vec2(0.6+h2,0.5+h1))+0.006*sin(dp.x*160.0+h1*9.0)*sin(dp.y*130.0)); dark=max(dark,speck*0.7);
      vec2 gc=gl_FragCoord.xy+fract(uTime*7.7)*431.0; float g=hash21(vec2(hash21(gc*0.0137),hash21(gc.yx*0.0171)))-0.5; dark+=max(0.0,-g)*0.16+0.05*h1; light+=max(0.0,g)*0.10;
      // the gate, trembling a little
      vec2 gq=abs(uv-0.5+vec2(w,(h2-0.5)*0.004)); float gate=smoothstep(0.482,0.5,gq.y+0.0)+smoothstep(0.47,0.5,gq.x); dark=max(dark,clamp(gate,0.0,1.0)*0.75);
      // iris: closes for a blink of an eye, then opens on the face
      float k2=uAmount<0.2?1.0-uAmount*5.0:smoothstep(0.0,1.0,(uAmount-0.32)/0.68); float ir=mix(0.03,1.35,k2*k2); float black=smoothstep(ir,ir+0.012+0.05*k2,length(p));
      float soft=min(1.0,uAmount*5.0); dark*=soft; light*=soft; drop*=soft;
      vec3 under=mix(vec3(0.0),dc,drop); float cover=max(max(dark*(1.0-drop),drop),black); light*=(1.0-black)*(1.0-drop);
      a=clamp(cover+0.02*soft,0.0,1.0); col=(under*drop*(1.0-black)+light)/max(a,0.0001);`,
      { uniforms: { uFlash: flash, uVideo: PU.uVideo, uCrop: PU.uCrop, uFlip: PU.uFlip }, head: `uniform sampler2D uVideo; uniform vec4 uCrop; uniform float uFlip,uFlash;` });

    // --- life
    const v = V(), v2 = V(), inv = new THREE.Matrix4(), M = new THREE.Matrix4(), X = V(), Y = V(), Z = V(), S = V(1, 1, 1), Q = new THREE.Quaternion();
    const warp = { at: 473, radius: 3.4, strength: 0 }, wob = new Wobble(1.9, 0.3, 0.8), dang = new Wobble(1.5, 0.12, 1.5), tip = new Spring(0, 2.6, 0.45), mag = new Spring(0, 2.6, 0.72), hop = new Spring(0, 4, 0.35), hide = new Spring(0, 4.2, 0.5), look = new Spring(0, 3, 0.5);
    const grade = { exposure: 0.84, contrast: 1.2, saturation: 0, shadows: '#0a0b0d', highlights: '#f4f4f0', toning: 0.1, vignette: 0.8, vignetteColor: '#000000', bloom: 0.2 };
    let bolt = 9, next = 11, sa = -0.9, dir = 1, walk = 3.5, study = 0, fear = 0, tipT = 0, magT = 0, first = true, winked = false, winkT = 0;
    return {
      head, torso, air, paint, overlays: [film], warps: [warp], grade,
      update(f, dt, t, reveal, beat) {
        const x = f.expr, fu = film.material.uniforms; wob.step(f, dt); dang.step(f, dt);
        // blinds: they hang still in the room and slowly find the eyes again
        const R = Math.max(0.04, fu.uFaceR.value), fx = fu.uFace.value.x, fy = fu.uFace.value.y + 0.165 * R, lead = film.mesh.parent !== null && film.mesh.visible;
        if (first && t > 0.05) { at.value.set(fx, fy); per.value = R * 0.44; first = false; } at.value.x = damp(at.value.x, fx, 1.6, dt); at.value.y = damp(at.value.y, fy, 2.2, dt); per.value = damp(per.value, Math.min(0.11, Math.max(0.03, R * 0.44)), 1.5, dt); on.value = damp(on.value, lead ? 1 : 0.25, 12, dt); room.visible = lead; (room.material as THREE.ShaderMaterial).uniforms.uK.value = clamp01(reveal * 2.2 - 0.3);
        // lightning on a dropped jaw, and now and then by itself
        next -= dt; if ((f.on.mouthOpen && reveal > 0.6) || next < 0) { bolt = 0; next = 12 + Math.random() * 9; if (f.on.mouthOpen) hop.kick(16); fear = Math.max(fear, f.on.mouthOpen ? 1.1 : 0.7); } bolt += dt;
        flash.value = reveal * clamp01(Math.exp(-bolt * 7) + 0.85 * Math.exp(-(((bolt - 0.2) / 0.05) ** 2)) + 0.4 * Math.exp(-(((bolt - 0.36) / 0.04) ** 2))); grade.exposure = 0.84 + 0.34 * flash.value + 0.015 * Math.sin(t * 37) * Math.sin(t * 11);
        // hat: lands on the head; tips itself on a wink
        // one eye clearly more closed than the other for a moment: also catches soft winks
        winkT = Math.min(x.blinkL, x.blinkR) < 0.16 && Math.abs(x.blinkL - x.blinkR) > (winked ? 0.16 : 0.26) ? winkT + dt : 0; const wasW = winked; winked = winkT > 0.07 || x.wink > (winked ? 0.25 : 0.42);
        if (winked && !wasW) tipT = 0.75; tipT -= dt; const ph = pop(reveal, 0.22, 0.45, 1.1), tp = tip.step(tipT > 0 ? 1 : 0, dt), hp = hop.step(0, dt), up = (1 - Math.min(1, ph)) * 13 + tp * 3.6 + Math.max(-0.3, hp * 0.35);
        hat.visible = bits.visible = tag.visible = reveal > 0.2; hat.position.set(0, HB.y + up, HB.z + tp * 1.2); hat.rotation.set(-0.03 - 0.7 * Math.max(0, Math.min(0.35, f.pitch - 0.14)) + wob.rx * 0.08 + tp * 0.13 + x.browDown * 0.03, 0.06, 0.095 + wob.rz * 0.09 - tp * 0.12); hat.scale.setScalar(lerp(0.6, 1, clamp01(ph)));
        under.amount.value = 0.62 * clamp01(reveal * 3 - 1) * clamp01(1 - up / 9); (trail.material as THREE.ShaderMaterial).uniforms.uR.value = reveal;
        J.hat.position.copy(hat.position); J.hat.quaternion.copy(hat.quaternion); J.hat.scale.copy(hat.scale);
        J.flower.scale.setScalar(pop(reveal, 0.55, 0.4, 1.8) * (1 + 0.05 * beat.pulse)); J.flower.rotation.z = 0.2 + wob.rz * 0.2 + 0.03 * Math.sin(t * 1.7); J.thread.scale.setScalar(pop(reveal, 0.6, 0.35)); J.drop.scale.copy(J.thread.scale); J.drop.rotation.set(-f.pitch * 0.8 - hat.rotation.x + dang.rx * 0.6, 0.25 * Math.sin(t * 0.9), -f.roll * 0.9 - hat.rotation.z + dang.rz * 0.6 + 0.03 * Math.sin(t * 1.4), 'ZXY');
        // the snail
        fear -= dt; if (x.mouthOpen > 0.4) fear = Math.max(fear, 0.55); const hid = clamp01(hide.step(fear > 0 || reveal < 0.75 ? 1 : 0, dt)), out = 1 - hid;
        if (study > 0) { study -= dt; if (study <= 0) { walk = 2.6 + Math.random() * 3; if (Math.random() < 0.3) dir = -dir; } } else if (out > 0.8) { walk -= dt; const pace = (0.075 + 0.06 * Math.max(0, Math.sin(beat.pos * Math.PI))); sa += dir * pace * dt; if (sa > 0.2) { sa = 0.2; dir = -1; } if (sa < -1.12) { sa = -1.12; dir = 1; } if (walk < 0) study = 2.2 + Math.random() * 1.2; }
        const st = look.step(study > 0 && out > 0.7 ? 1 : 0, dt), inch = Math.sin(beat.pos * Math.PI * 2) * (study > 0 ? 0 : 1) * out;
        brim(sa, 0.56, -0.2, q); brim(sa + 0.03 * dir, 0.56, -0.2, q2); X.copy(q2).sub(q).normalize(); brim(sa, 0.72, -0.2, q2); Z.copy(q2).sub(q).normalize(); Y.crossVectors(Z, X).multiplyScalar(dir).normalize(); Y.add(v.set(0, 0.9, 0.0)).normalize(); Z.crossVectors(X, Y).normalize(); Y.crossVectors(Z, X); J.snail.matrix.makeBasis(X, Y, Z).setPosition(q); J.snail.matrix.scale(S.setScalar(1.06 * pop(reveal, 0.62, 0.36, 1.6)));
        // turned a little towards us, whichever way it goes
        J.foot.scale.set(lerp(0.12, 1 + 0.05 * inch, out), lerp(0.3, 1 - 0.05 * inch, out), lerp(0.4, 1, out)); J.foot.position.set(-0.9 * hid, 0, 0); J.neck.scale.setScalar(lerp(0.05, 1, smooth01(out * 1.2))); J.neck.rotation.set(0, dir > 0 ? -0.5 : 0.5, -0.05 + 0.24 * st + 0.05 * inch - 0.9 * hid);
        J.shell.position.y = 0.75 - 0.62 * hid + 0.06 * inch; J.shell.rotation.set(0, 0, 0.05 * inch + 0.12 * Math.sin(t * 40) * clamp01(fear) * hid); J.shell.scale.setScalar(1 + 0.05 * beat.pulse * hid);
        const wide = 1 + 0.22 * clamp01(x.eyesWide + x.browUp); for (const [n, s, shut] of [['L', 1, x.blinkL], ['R', -1, x.blinkR]] as const) { const w = Math.sin(t * 1.3 + s) * 0.09; J[`stalk${n}`].rotation.set(s * 0.14 + w * 0.4, 0, -0.06 + w - 0.16 * st * (s * dir > 0 ? 1 : 0.3)); const big = wide * (1 + 0.5 * st * (s * dir > 0 ? 1 : 0)); J[`eye${n}`].scale.setScalar(big); J[`lid${n}`].scale.setScalar(big); J[`eye${n}`].rotation.set(0.12 * st, (dir > 0 ? 0.75 : Math.PI - 0.75) + 0.3 * Math.sin(t * 0.8), 0); J[`lid${n}`].rotation.set(lerp(-1.0, 0.6, Math.max(shut, x.sleepy, x.browDown * 0.5)), J[`eye${n}`].rotation.y, 0, 'YXZ'); }
        J.lens.position.set(lerp(2.75, 1.75, st), lerp(1.7, 5.15, st), dir * lerp(0.9, 1.6, st)); J.lens.rotation.set(0, dir > 0 ? 0.5 : -0.5, lerp(-0.45, 0.1, st) * dir + 0.06 * inch);
        // its hat rides on the head, or drops on the shell
        J.foot.updateMatrix(); J.neck.updateMatrix(); v.set(1.06, 2.82, 0).applyMatrix4(J.neck.matrix).applyMatrix4(J.foot.matrix); J.cap.position.set(lerp(v.x, -0.95, hid), lerp(v.y, 3.75, smooth01(hid)) + Math.sin(hid * Math.PI) * 1.1, lerp(v.z, 0, hid)); J.cap.rotation.set(0, dir > 0 ? -0.5 : 0.5, lerp(-0.1 + 0.2 * st, 0.22, hid)); J.cap.scale.setScalar(1.12);
        for (let i = 0; i <= TN; i++) { const a = lerp(A0, A1, i / TN), d = (sa - a) * dir; if (d > 0 && d < 0.09 && out > 0.5) wet[i] = 1; wet[i] *= Math.exp(-dt / 9); for (let j = 0; j < 4; j++) (wetA.array as Float32Array)[j * (TN + 1) + i] = wet[i]; } wetA.needsUpdate = true;
        // the big magnifying glass swings in front of the left eye, on the line between eye and camera
        if (x.browUp * (1 - 0.7 * x.kiss) > 0.45 && reveal > 0.8) magT = 0.45; magT -= dt; const mk = mag.step(magT > 0 ? 1 : 0, dt), m1 = clamp01(mk); mark(f, v, 473); inv.copy(f.matrix).invert(); v2.set(0, 0, 0).applyMatrix4(inv).sub(v); const D = v2.length(); v2.divideScalar(D); const off = 11;
        X.copy(v).addScaledVector(v2, off); J.mag.position.copy(X).add(Y.set((1 - mk) * 30, (1 - mk) * -26, 4 * (1 - mk))); Q.setFromUnitVectors(Z.set(0, 0, 1), v2); J.mag.quaternion.copy(Q).multiply(new THREE.Quaternion().setFromAxisAngle(Z.set(0, 0, 1), 0.72 - (1 - mk) * 1.3 + 0.03 * Math.sin(t * 2.2))); J.mag.scale.setScalar(m1 < 0.02 ? 0.0001 : (D - off) / D); warp.strength = 0.56 * smooth01(m1 * 1.6 - 0.6);
        root.updateMatrixWorld(true); glass.matrix.copy(J.mag.matrixWorld); glass.visible = sheen.visible = m1 > 0.02; sheen.matrix.compose(J.mag.position, Q, J.mag.scale);
        // the tag swings under the brim
        tag.matrix.copy(J.drop.matrixWorld);
        const pc = pop(reveal, 0.18, 0.5, 0.7); coat.visible = reveal > 0.18; coat.scale.set(lerp(0.8, 1, pc), Math.max(0.001, pc), lerp(0.8, 1, pc)); coat.position.y = -16 * (1 - coat.scale.y); coat.rotation.set(wob.rx * 0.08, 0, wob.rz * 0.08);
        steam.stream(6 * detail, dt, () => { const s = Math.random() < 0.65 ? 1 : -1; return { x: s * (13 + Math.random() * 13), y: -27 + Math.random() * 8, z: -10 + Math.random() * 14, vx: -s * Math.random() * 2, vy: 5 + Math.random() * 5, life: 3.4 + Math.random() * 2, s0: 6, s1: 17, r: 0.86, g: 0.86, b: 0.86, a: 0.3, rot: Math.random() * 6, vr: Math.random() * 0.6 - 0.3, sway: 2 }; });
        steam.opacity = reveal * (1 + 0.6 * flash.value); steam.update(dt);
      },
      dispose() { for (const g of [head, torso, air]) g.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); for (const a of m.material ? [m.material].flat() : []) { (a as THREE.MeshStandardMaterial).map?.dispose(); a.dispose(); } }); paint.dispose(); film.dispose(); },
    };
  },
};
const silver2 = (m: THREE.Mesh, silver: (m: THREE.MeshStandardMaterial) => THREE.MeshStandardMaterial) => { silver(m.material as THREE.MeshStandardMaterial); return m; };
/** Joins coloured grids and tubes without welding (fast). */
function join(list: THREE.BufferGeometry[]) {
  const g = new THREE.BufferGeometry(), idx: number[] = []; let n = 0;
  for (const a of list) { for (let i = 0; i < a.index!.count; i++) idx.push(n + a.index!.getX(i)); n += a.attributes.position.count; }
  for (const k of ['position', 'normal', 'uv', 'color']) { const size = k === 'uv' ? 2 : 3, out = new Float32Array(n * size); let o = 0; for (const a of list) { out.set(a.attributes[k].array as Float32Array, o); o += a.attributes[k].array.length; } g.setAttribute(k, new THREE.BufferAttribute(out, size)); }
  g.setIndex(idx); return g;
}
/** A soft shadow from a hat all around the head: drawn over the picture before any prop. */
function brimShade() {
  const amount = { value: 0 };
  const g = grid(48, 8, (u, v, o) => { const a = (u * 2 - 1) * Math.PI, y = lerp(2.4, 11.5, v), k = Math.cos(Math.asin(clamp01((y - 3.2) / 11.6))), x = Math.sin(a), z = Math.cos(a); o.set(x * (8.5 * k + 0.1), y, z * ((z > 0 ? 8.7 : 10.4) * k) - 3); }, true);
  const m = new THREE.ShaderMaterial({ uniforms: { uA: amount }, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor,
    vertexShader: 'varying float vK,vF; void main(){ vec4 p=modelViewMatrix*vec4(position,1.0); vF=dot(normalize(normalMatrix*normal),normalize(-p.xyz)); vK=uv.y; gl_Position=projectionMatrix*p; }',
    fragmentShader: 'varying float vK,vF; uniform float uA; void main(){ float a=uA*smoothstep(0.0,0.62,vK)*smoothstep(0.02,0.5,vF); gl_FragColor=vec4(mix(vec3(1.0),vec3(0.05),a),1.0); }' });
  const mesh = new THREE.Mesh(g, m); mesh.renderOrder = -70; mesh.frustumCulled = false; return { mesh, amount };
}
export default def;
