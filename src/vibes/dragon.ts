import { THREE, V, mat, patch, canvasTexture, Particles, FacePaint, Overlay, onHead, mark, pop, Wobble, Spring, clamp01, damp, lerp, smooth01, noise3, TAU, EYE_L, EYE_R, BROW_L, BROW_R, type VibeDef } from '../kit/index.ts';

type C = THREE.Color;
const col = (s: string) => new THREE.Color(s);

/** Collects many small coloured surfaces into one geometry. */
class Build {
  pos: number[] = []; col: number[] = []; uv: number[] = []; idx: number[] = []; private seams: [number, number, number][] = [];
  private p = V(); private c = new THREE.Color();
  private same(a: number, b: number) { const p = this.pos; return Math.abs(p[a * 3] - p[b * 3]) + Math.abs(p[a * 3 + 1] - p[b * 3 + 1]) + Math.abs(p[a * 3 + 2] - p[b * 3 + 2]) < 1e-5; }
  /** A patch of nu x nv cells; `at` gets u and k from 0 to 1 and sets place and colour. */
  grid(nu: number, nv: number, at: (u: number, k: number, p: THREE.Vector3, c: C, i: number) => void, m?: THREE.Matrix4) {
    const o = this.pos.length / 3, { p, c } = this;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      at(i / nu, j / nv, p, c, i); if (m) p.applyMatrix4(m);
      this.pos.push(p.x, p.y, p.z); this.col.push(c.r, c.g, c.b); this.uv.push(i / nu, j / nv);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = o + j * (nu + 1) + i, b = a + nu + 1; if (!this.same(a, a + 1)) this.idx.push(a, b, a + 1); if (!this.same(b, b + 1)) this.idx.push(b, b + 1, a + 1); }
    return this;
  }
  /** Closed round body: `r(k, a)` radius and `y(k)` height from k = 0 (top) to 1 (bottom). */
  body(sides: number, rings: number, at: (a: number, k: number, p: THREE.Vector3, c: C) => void, m?: THREE.Matrix4) { this.seams.push([this.pos.length / 3, sides, rings]); return this.grid(sides, rings, (u, k, p, c) => at(u * TAU, k, p, c), m); }
  oval(x: number, y: number, z: number, rx: number, ry: number, rz: number, color: C | ((p: THREE.Vector3, c: C) => void), sides = 10, rings = 7, m?: THREE.Matrix4) {
    return this.body(sides, rings, (a, k, p, c) => {
      const s = Math.sin(k * Math.PI); p.set(Math.sin(a) * s, Math.cos(k * Math.PI), Math.cos(a) * s);
      if (typeof color === 'function') color(p, c); else c.copy(color);
      p.set(x + p.x * rx, y + p.y * ry, z + p.z * rz);
    }, m);
  }
  stick(a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, color: C, sides = 4) {
    const d = V().subVectors(b, a).normalize(), s = V(d.y, d.z, d.x).cross(d).normalize(), t = V().crossVectors(d, s);
    return this.grid(sides, 1, (u, k, p, c) => { const w = u * TAU, r = lerp(r0, r1, k); p.lerpVectors(a, b, k).addScaledVector(s, Math.cos(w) * r).addScaledVector(t, Math.sin(w) * r); c.copy(color); });
  }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setIndex(this.idx); g.computeVertexNormals();
    const n = g.attributes.normal as THREE.BufferAttribute, v = this.p;
    for (const [o, sides, rings] of this.seams) for (let j = 0; j <= rings; j++) {
      const a = o + j * (sides + 1), b = a + sides;
      if (this.same(a, a + 1)) { v.set(0, 0, 0); for (let i = a; i <= b; i++) { v.x += n.getX(i); v.y += n.getY(i); v.z += n.getZ(i); } v.normalize(); for (let i = a; i <= b; i++) n.setXYZ(i, v.x, v.y, v.z); }
      else { v.set(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize(); n.setXYZ(a, v.x, v.y, v.z); n.setXYZ(b, v.x, v.y, v.z); }
    }
    return g;
  }
}

/** Round body along a curve; radius and colour may change along (k) and around (a). Heat for the glowing grooves goes into uv.x. */
function sweep(b: Build, pts: THREE.Vector3[], radius: (k: number, a: number) => number, color: (k: number, a: number, c: C) => void, segs = 12, sides = 8, heat?: (k: number, a: number) => number, m?: THREE.Matrix4) {
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), fr = curve.computeFrenetFrames(segs, false), at = Array.from({ length: segs + 1 }, (_, i) => curve.getPointAt(i / segs)), o = b.uv.length;
  b.body(sides, segs, (a, k, p, c) => { const i = Math.round(k * segs), r = radius(k, a); p.copy(at[i]).addScaledVector(fr.normals[i], Math.cos(a) * r).addScaledVector(fr.binormals[i], Math.sin(a) * r); color(k, a, c); }, m);
  for (let i = o, n = 0; i < b.uv.length; i += 2, n++) b.uv[i] = heat ? heat(Math.floor(n / (sides + 1)) / segs, ((n % (sides + 1)) / sides) * TAU) : 0;
}

/** Dragon Mood: ridged horns with glowing grooves, iridescent scales, real fire, and a baby dragon who tries its best. */
const def: VibeDef = {
  id: 'dragon',
  colors: ['#e2571b', '#ffc98a'],
  create({ rnd, detail }) {
    const head = new THREE.Group(), air = new THREE.Group(), world = new THREE.Group();
    const between = (a: number, b: number) => a + rnd() * (b - a);
    const mixc = (c: C, a: C, b: C, k: number) => c.copy(a).lerp(b, clamp01(k));
    const uHeat = { value: 0 }, uFire = { value: 0 }, uBristle = { value: 0 }, uTime = { value: 0 }, uR = { value: 0 };

    // --- horns and crest: one mesh, grooves that glow like embers
    const horns = new Build(), dark = col('#17191c'), brown = col('#4a2f24'), bone = col('#d8b98a'), pale = col('#fff0cf');
    const ringAt = (k: number, n: number) => { const x = Math.pow(k, 0.82) * n; return x - Math.floor(x); };
    const hornPart = (pts: THREE.Vector3[], r0: number, r1: number, rings: number, segs: number, sides: number, broken = false, seed = 0) => sweep(horns, pts, (k, a) => {
      const f = ringAt(k, rings), body = lerp(r0, r1, Math.pow(k, 0.8)) * (1 + 0.16 * Math.pow(1 - f, 2) * (1 - k * 0.5) - 0.07 * (f > 0.86 ? 1 : 0));
      const chip = noise3(Math.cos(a) * 1.7 + seed, k * 17, Math.sin(a) * 1.7), end = broken ? (k > 0.995 ? 0 : 1) : k > 0.99 ? 0.05 : 1;
      const split = broken && k > 0.86 ? 1 - clamp01((k - 0.86 - 0.05 * noise3(Math.cos(a) * 2, 3, Math.sin(a) * 2)) / 0.14) * (0.35 + 0.55 * clamp01(noise3(Math.cos(a) * 1.4 + 5, 1, Math.sin(a) * 1.4) + 0.5)) : 1; return split * body * (1 + 0.06 * chip - (chip > 0.5 ? 0.14 * (chip - 0.5) * 2 : 0) + 0.05 * Math.cos(a * 3 + k * 5)) * end;
    }, (k, a, c) => {
      const f = ringAt(k, rings), streak = 0.5 + 0.5 * noise3(Math.cos(a) * 5 + seed, k * 3, Math.sin(a) * 5); mixc(c, dark, brown, k * 2.2); c.lerp(bone, clamp01((k - 0.38) * 1.7)); c.multiplyScalar(0.72 + 0.4 * streak);
      c.lerp(pale, 0.42 * Math.pow(1 - f, 6) + (broken && k > 0.9 ? 0.6 : 0)); if (f > 0.82) c.multiplyScalar(0.42);
    }, segs, sides, (k) => { const f = ringAt(k, rings); return (f > 0.84 || f < 0.03 ? 1 : 0) * clamp01(1.05 - k * 1.1); });
    const L = [V(4.6, 8.2, 2.6), V(6.6, 11.6, 2.2), V(9.6, 15.2, 0.4), V(12.0, 19.2, -0.8), V(12.2, 23.6, 0.2), V(10.2, 27.0, 2.4)], R = L.slice(0, 5).map((p) => V(-p.x, p.y, p.z)); R[4] = V(-12.4, 22.6, -0.2);
    hornPart(L, 2.35, 0.2, 15, 96, 14); hornPart(R, 2.35, 0.85, 12, 78, 14, true, 9);
    for (const [a, e, tall, lean] of [[0, 0.68, 6.8, 0], [0.25, 0.72, 5.4, 0.4], [-0.25, 0.72, 5.7, -0.4], [0.46, 0.86, 4.2, 0.8], [-0.46, 0.86, 3.8, -0.8], [0, 1.0, 8.2, 0], [0, 1.32, 7.4, 0], [0.55, 1.15, 6, 0.6], [-0.55, 1.15, 6.2, -0.6]] as const) {
      const p = onHead(a, e, 0.4), t = V(lean * 0.55, 1, 0.42 - e * 0.55).normalize(), q = V(lean * 0.4, 0.85, -0.85).normalize();
      hornPart([p, p.clone().addScaledVector(t, tall * 0.55), p.clone().addScaledVector(t, tall * 0.8).addScaledVector(q, tall * 0.34)], 0.72 + tall * 0.05, 0.05, 5, 14, 8, false, a * 9 + e);
    }
    const hornM = patch(mat.std({ vertexColors: true, roughness: 0.46, side: THREE.DoubleSide, envMapIntensity: 0.9 }), 'horn', (s) => {
      s.uniforms.uHeat = uHeat; s.uniforms.uT = uTime; s.vertexShader = 'varying vec2 vHeat;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vHeat=uv;');
      s.fragmentShader = 'varying vec2 vHeat; uniform float uHeat,uT;\n' + s.fragmentShader.replace('#include <emissivemap_fragment>', 'float gl=pow(clamp(vHeat.x,0.0,1.0),1.5); totalEmissiveRadiance+=mix(vec3(0.9,0.10,0.01),vec3(1.9,0.75,0.16),uHeat*0.8)*gl*uHeat*(0.8+0.35*sin(vHeat.y*26.0-uT*5.0));');
    });
    if (!hornM.defines) hornM.defines = {}; hornM.defines.USE_UV = '';
    const hornMesh = new THREE.Mesh(horns.geo(), hornM); head.add(hornMesh);

    // --- iridescent plates: a cap between the horns, collars around their roots
    const plate = new Build(), rimC = col('#ffffff'), midC = col('#8d8d8d');
    plate.grid(4, 4, (u, k, p, c) => { const s = u * 2 - 1, w = 0.78 * Math.pow(Math.sin(Math.min(1, 0.2 + k * 0.82) * Math.PI), 0.55) * (k > 0.98 ? 0.12 : 1); p.set(s * w, -k * 1.75, 0.3 * (1 - s * s) * (0.5 + k) + k * k * 0.16 + (Math.abs(s) < 0.1 ? 0.08 : 0)); mixc(c, midC, rimC, k * 0.9 + 0.35 * Math.abs(s)); c.multiplyScalar(k < 0.3 ? 0.2 : k < 0.55 ? 0.7 : 1); });
    const seats: { p: THREE.Vector3; n: THREE.Vector3; d: THREE.Vector3; s: number; o: number }[] = [];
    for (let row = 0; row < 11; row++) {
      const e = 0.5 + row * 0.105, half = row < 1 ? 0.12 : Math.min(0.62, 0.2 + row * 0.13) / Math.max(0.32, Math.cos(e) * 1.12), step = 0.142 / Math.max(0.3, Math.cos(e));
      for (let j = -Math.floor(half / step); j <= Math.floor(half / step); j++) { const a = (j + (row % 2 ? 0.5 : 0)) * step; if (Math.abs(a) > half + 0.02) continue; const g = 0.7 + row * 0.13, p = onHead(a, e, g), n = p.clone().sub(onHead(a, e, g - 1)).normalize(), d = onHead(a, e - 0.05, g).sub(p).normalize().addScaledVector(n, 0.12).normalize(); seats.push({ p, n, d, s: between(0.95, 1.14) * (0.9 + row * 0.03), o: row / 11 }); }
    }
    for (const side of [-1, 1]) for (let row = 0; row < 3; row++) for (let j = 0; j < 11; j++) {
      const a = ((j + (row % 2) * 0.5) / 11) * TAU, ax = V(side * 0.5, 0.86, -0.05).normalize(), u = V(1, 0, 0).cross(ax).normalize(), w = V().crossVectors(ax, u), n = V().addScaledVector(u, Math.cos(a)).addScaledVector(w, Math.sin(a));
      seats.push({ p: V(side * 5.0, 8.7, 2.5).addScaledVector(ax, 0.1 + row * 0.95).addScaledVector(n, 2.72 - row * 0.2), n, d: ax.clone().negate().addScaledVector(n, 0.42).normalize(), s: 0.94 - row * 0.1, o: 0.15 + row * 0.1 });
    }
    const plateM = patch(mat.std({ vertexColors: true, roughness: 0.3, metalness: 0.55, side: THREE.DoubleSide, envMapIntensity: 1.1 }), 'plate', (s) => {
      Object.assign(s.uniforms, { uBristle, uT: uTime, uR });
      s.vertexShader = 'uniform float uBristle,uT,uR; attribute float aAt; varying float vId;\n' + s.vertexShader.replace('#include <begin_vertex>', `vec3 transformed=position; vId=float(gl_InstanceID);
        float an=uBristle*(0.55+0.45*sin(vId*1.7+uT*9.0))*0.6, yy=transformed.y; transformed.z+=-yy*sin(an); transformed.y=yy*cos(an);
        float q=clamp((uR-aAt*0.4)/0.4,0.0,1.0)-1.0; transformed*=max(0.0,1.0+2.9*q*q*q+1.9*q*q);`);
      s.fragmentShader = 'uniform float uT; varying float vId;\n' + s.fragmentShader.replace('#include <opaque_fragment>', `float fr=1.0-abs(dot(normalize(vViewPosition),normal)); float h=smoothstep(0.35,0.95,0.5+0.5*sin(fr*4.0+vId*0.37+uT*0.8));
        vec3 ir=mix(vec3(0.02,0.75,0.42),vec3(1.0,0.42,0.12),h); outgoingLight=mix(outgoingLight,outgoingLight*0.55+ir*(0.03+0.34*luminance(outgoingLight)),0.7)+ir*pow(fr,3.0)*0.22;\n#include <opaque_fragment>`);
    });
    const Mx = new THREE.Matrix4(), plates = new THREE.InstancedMesh(plate.geo(), plateM, seats.length), pa = new Float32Array(seats.length); plates.frustumCulled = false;
    seats.forEach((t, i) => { const y = t.d.clone().negate(), x = V().crossVectors(y, t.n).normalize(), z = V().crossVectors(x, y); Mx.makeBasis(x, y, z).scale(V(t.s, t.s, t.s)).setPosition(t.p); plates.setMatrixAt(i, Mx); plates.setColorAt(i, mixc(new THREE.Color(), col('#0a6b4c'), col('#b34a1c'), t.o < 0.1 ? 0.75 : Math.pow(rnd(), 2.6)).multiplyScalar(between(0.6, 1.05))); pa[i] = t.o; });
    plates.geometry.setAttribute('aAt', new THREE.InstancedBufferAttribute(pa, 1)); head.add(plates);

    // --- ear fins: rays with skin between them
    const fin = new Build(), f0 = col('#0c3f36'), f1 = col('#1f9a72'), f2 = col('#ff8a35'), rays = [[-0.62, 4.6], [-0.2, 6.6], [0.22, 7.6], [0.66, 7.2], [1.1, 5.4]];
    const rayAt = (i: number, k: number, o: THREE.Vector3) => { const [a, l] = rays[i], b = a + 0.16 * k * k; return o.set(Math.cos(b) * l * k, Math.sin(b) * l * k, 0.9 * Math.sin(k * 2.4) - 0.5 * k); };
    const A = V(), B = V();
    for (let i = 0; i < 5; i++) sweep(fin, [0, 0.33, 0.66, 1].map((k) => rayAt(i, k, V())), (k) => 0.36 * (1 - k * 0.86), (k, _a, c) => { mixc(c, dark, brown, k); c.lerp(bone, k * k); }, 7, 5);
    for (let i = 0; i < 4; i++) fin.grid(5, 6, (u, k, p, c) => { const kk = k * (0.95 - 0.26 * Math.sin(u * Math.PI)); rayAt(i, kk, A); rayAt(i + 1, kk, B); p.lerpVectors(A, B, u); p.z += -0.34 * Math.sin(u * Math.PI) * k; mixc(c, f0, f1, k * 1.7); c.lerp(f2, clamp01((k - 0.45) * 1.8)); c.multiplyScalar(0.72 + 0.28 * Math.abs(Math.sin(u * 9 + k * 5))); });
    const finM = patch(mat.std({ vertexColors: true, roughness: 0.4, side: THREE.DoubleSide, emissive: '#ffffff' }), 'fin', (s) => { s.uniforms.uHeat = uHeat; s.fragmentShader = 'uniform float uHeat;\n' + s.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance=diffuseColor.rgb*(0.10+0.35*uHeat);'); });
    const finG = fin.geo(), fins = [1, -1].map((s) => { const g = new THREE.Group(), m = new THREE.Mesh(finG, finM); m.scale.set(s, 1, 1); g.add(m); g.position.set(s * 8.3, 1.8, -1.4); head.add(g); return g; });

    // --- the baby: hangs on by its paws, swings, copies every face
    const skinA = col('#f2743c'), skinB = col('#ffb067'), cream = col('#ffe9c4'), teal = col('#13806c'), ink = col('#1a1014'), claw = col('#fff6e0');
    const bodyB = new Build(), headB = new Build(), jawB = new Build(), eyeB = new Build();
    const skin = (p: THREE.Vector3, c: C) => { mixc(c, skinA, skinB, 0.45 + 0.5 * p.y); };
    bodyB.oval(0, -5.5, 0, 1.75, 2.15, 1.55, (p, c) => { skin(p, c); if (p.z > 0.42 && Math.abs(p.x) < 0.62) { c.copy(cream); if (Math.sin(p.y * 13) > 0.55) c.multiplyScalar(0.8); } }, 16, 14);
    for (const s of [-1, 1]) {
      sweep(bodyB, [V(s * 1.0, -4.5, 0.4), V(s * 1.75, -3.0, 0.5), V(s * 1.5, -1.4, 0.3), V(s * 0.95, -0.2, 0)], (k) => 0.62 - 0.17 * k, (k, _a, c) => { mixc(c, skinA, skinB, 1 - k); }, 8, 8);
      bodyB.oval(s * 0.95, 0.1, 0.1, 0.55, 0.5, 0.72, skin, 9, 6); for (let i = 0; i < 3; i++) bodyB.stick(V(s * 0.95 + (i - 1) * 0.34, 0.25, 0.55), V(s * 0.95 + (i - 1) * 0.36, -0.2, 0.98), 0.15, 0.02, claw, 5);
      bodyB.oval(s * 1.1, -7.0, 0.45, 0.82, 1.0, 0.9, skin, 10, 7); bodyB.oval(s * 1.3, -8.0, 1.0, 0.62, 0.48, 0.92, skin, 10, 6); for (let i = 0; i < 3; i++) bodyB.oval(s * 1.3 + (i - 1) * 0.36, -8.05, 1.85, 0.15, 0.15, 0.2, claw, 6, 4);
      headB.oval(s * 0.52, 1.28, 2.42, 0.13, 0.1, 0.1, ink, 7, 4); headB.oval(s * 1.35, 0.62, 1.42, 0.36, 0.24, 0.16, col('#ff5a4a'), 8, 5);
      sweep(headB, [V(s * 0.8, 2.5, 0.1), V(s * 1.15, 3.5, -0.1), V(s * 1.0, s > 0 ? 4.5 : 3.9, 0.15)], (k) => 0.36 * (1 - k * (s > 0 ? 0.92 : 0.5)), (k, _a, c) => { mixc(c, dark, bone, k * 1.3 + 0.1); if (Math.sin(k * 24) > 0.5) c.multiplyScalar(0.7); }, 8, 7);
      headB.grid(3, 4, (u, k, p, c) => { const w = Math.sin(k * 2.7 + 0.35) * 0.62; p.set(s * (1.45 + k * 1.9), 1.7 + k * 0.75 + (u - 0.5) * 2 * w, -0.25 + 0.25 * Math.cos(u * 6)); mixc(c, teal, f2, k); });
      for (const [x, y, z, r] of [[0.62, 2.52, 1.35, 0.15], [1.25, 2.1, 1.15, 0.12], [0.25, 2.72, 1.2, 0.1]]) headB.oval(s * x, y, z, r, r, r * 0.6, teal, 6, 4);
      eyeB.oval(s * 0.74, 0, 0, 0.62, 0.68, 0.42, (p, c) => { c.set(p.z > 0.55 ? '#ffcf3a' : '#fffbe8'); }, 14, 10); eyeB.oval(s * 0.70, 0, 0.35, 0.24, 0.42, 0.16, ink, 9, 7); eyeB.oval(s * 0.70 + 0.14, 0.2, 0.5, 0.12, 0.13, 0.06, col('#ffffff'), 7, 5);
    }
    sweep(bodyB, [V(0, -6.6, -0.9), V(0.5, -8.4, -1.1), V(2.0, -9.6, -0.4), V(3.5, -8.9, 0.3), V(3.7, -7.3, 0.5)], (k) => 0.95 - 0.8 * k, (k, _a, c) => { mixc(c, skinA, skinB, Math.sin(k * 20) * 0.5 + 0.5); }, 16, 8);
    bodyB.grid(4, 4, (u, k, p, c) => { const s = u * 2 - 1; p.set(3.72 + s * 0.85 * Math.sin(Math.pow(k, 0.6) * Math.PI) + 0.05, -7.5 + k * 1.9, 0.5 + 0.12 * (1 - s * s)); mixc(c, teal, f2, k); });
    headB.oval(0, 1.45, 0.4, 1.9, 1.6, 1.62, skin, 16, 12); headB.oval(0, 0.88, 1.62, 1.28, 0.72, 0.98, (p, c) => { mixc(c, skinB, cream, 0.35 + p.z * 0.5); }, 14, 9);
    headB.oval(0, 0.35, 1.25, 0.98, 0.42, 0.98, col('#3a0c12'), 10, 6); headB.oval(0, 2.85, 0.2, 0.2, 0.6, 0.35, teal, 7, 5); headB.oval(0, 2.6, -0.6, 0.2, 0.75, 0.35, teal, 7, 5);
    jawB.oval(0, -0.22, 0.95, 1.06, 0.42, 1.0, (p, c) => { c.copy(p.y > 0.35 ? col('#ff7f8a') : cream); }, 14, 8);
    for (const s of [-1, 1]) jawB.stick(V(s * 0.62, 0.05, 1.55), V(s * 0.62, 0.42, 1.62), 0.12, 0.02, claw, 5);
    const babyM = mat.std({ vertexColors: true, roughness: 0.48, side: THREE.DoubleSide, envMapIntensity: 0.9 });
    const baby = new THREE.Group(), bBody = new THREE.Mesh(bodyB.geo(), babyM), bHead = new THREE.Mesh(headB.geo(), babyM), bJaw = new THREE.Mesh(jawB.geo(), babyM), bEyes = new THREE.Mesh(eyeB.geo(), mat.std({ vertexColors: true, roughness: 0.08, envMapIntensity: 1.3 }));
    const browB = new Build(); sweep(browB, [V(-0.62, -0.06, 0), V(0, 0.12, 0.08), V(0.62, -0.06, 0)], (k) => 0.17 * Math.sin(k * 2.9 + 0.15) + 0.03, (_k, _a, c) => c.copy(teal), 6, 6);
    const brows = new THREE.InstancedMesh(browB.geo(), babyM, 2); brows.frustumCulled = false;
    const wingB = new Build(); wingB.grid(6, 4, (u, k, p, c) => { const reach = 3.6 * u; p.set(reach, 1.5 * Math.sin(u * 2.2) + 0.6 * u - k * (2.4 * (1 - u * 0.55)) * (1 - 0.22 * Math.abs(Math.sin(u * 9.4))), -0.5 * u + 0.2 * Math.sin(u * 9.4) * k); mixc(c, teal, f2, k * 0.9); if (k < 0.1) c.copy(skinA); });
    const bWings = new THREE.InstancedMesh(wingB.geo(), finM, 2); bWings.frustumCulled = false;
    bHead.position.set(0, -3.9, 0.75); bJaw.position.set(0, 0.42, 0.75); bEyes.position.set(0, 1.85, 1.62); bHead.add(bJaw, bEyes, brows); bBody.add(bHead, bWings); baby.add(bBody); baby.position.set(11.3, 16.9, 2.5); head.add(baby);

    // --- eyes: amber with a slit, cut by the real lids
    const lidU = [0, 1].map(() => ({ uC: { value: new THREE.Vector4() }, uLid: { value: new THREE.Vector4() }, uSlit: { value: 0.2 }, uGlow: { value: 0 }, uT: uTime }));
    const eyeMs = lidU.map((u) => new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, depthTest: true, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'varying vec2 q; void main(){ q=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      // uC: corners xy xy, uLid: upper xy, lower xy, in cm from the iris
      fragmentShader: `varying vec2 q; uniform vec4 uC,uLid; uniform float uSlit,uGlow,uT;
        float lid(vec2 m){ float w=max(0.2,(uC.z-uC.x)*0.5), c=(uC.x+uC.z)*0.5, t=clamp((q.x-c)/w,-1.0,1.0); float base=mix(uC.y,uC.w,t*0.5+0.5); return base+(m.y-mix(uC.y,uC.w,(m.x-c)/w*0.5+0.5))*(1.0-t*t); }
        void main(){ float up=lid(uLid.xy), lo=lid(uLid.zw), in_=smoothstep(0.0,0.07,up-0.03-q.y)*smoothstep(0.0,0.06,q.y-lo)*step(uC.x,q.x)*step(q.x,uC.z);
          float r=length(q)/0.66, an=atan(q.y,q.x); float fib=0.75+0.25*sin(an*34.0+3.0*sin(an*7.0));
          vec3 iris=mix(vec3(1.0,0.80,0.20),vec3(0.95,0.28,0.03),smoothstep(0.25,0.95,r))*fib*1.12; iris=mix(iris,vec3(0.30,0.95,0.45),0.35*smoothstep(0.5,0.2,r)); iris*=1.0-0.75*smoothstep(0.86,1.0,r);
          float w=uSlit*(1.0-pow(abs(q.y)/0.62,1.6)); float slit=smoothstep(0.0,0.05,w-abs(q.x)); iris=mix(iris*(0.75+uGlow*0.55),vec3(0.02,0.0,0.01),slit);
          float shine=smoothstep(0.11,0.05,length(q-vec2(0.2,0.24))); iris+=shine*0.9; float a=in_*smoothstep(1.03,0.95,r);
          float halo=exp(-dot(q*vec2(0.8,1.2),q*vec2(0.8,1.2))*1.1)*uGlow*0.42*(0.35+0.65*smoothstep(0.02,0.25,up-lo)); vec3 g=vec3(1.0,0.38,0.06)*halo;
          gl_FragColor=vec4(iris*a+g*(1.0-a*0.6),a); }` }));
    const eyes = eyeMs.map((m) => { const e = new THREE.Mesh(new THREE.PlaneGeometry(5, 4), m); e.renderOrder = 5; head.add(e); return e; });

    // --- wing shadows behind the person
    const wingT = canvasTexture(256, 256, (c) => {
      c.clearRect(0, 0, 256, 256); c.filter = 'blur(3px)'; c.fillStyle = '#0b2f33'; c.beginPath(); c.moveTo(4, 196); c.bezierCurveTo(30, 120, 70, 60, 128, 14); c.bezierCurveTo(170, 30, 220, 70, 250, 128); c.quadraticCurveTo(214, 122, 196, 160); c.quadraticCurveTo(160, 140, 138, 188); c.quadraticCurveTo(104, 164, 80, 214); c.quadraticCurveTo(50, 196, 4, 236); c.fill();
      c.globalCompositeOperation = 'source-atop'; c.lineWidth = 4; c.strokeStyle = 'rgba(205,92,40,0.8)'; for (const [x, y] of [[250, 128], [196, 160], [138, 188], [80, 214]]) { c.beginPath(); c.moveTo(128, 18); c.quadraticCurveTo((128 + x) / 2 + 8, (18 + y) / 2 - 12, x, y); c.stroke(); }
    });
    const wingM = new THREE.MeshBasicMaterial({ map: wingT, transparent: true, depthWrite: false, side: THREE.DoubleSide, opacity: 0 }), wingG = new THREE.PlaneGeometry(1, 1); wingG.translate(0.5, 0, 0);
    const wings = [1, -1].map((s) => { const m = new THREE.Mesh(wingG, wingM); m.position.set(s * 2, 7, -15); m.renderOrder = -40; air.add(m); return m; });

    // --- fire, embers, smoke: in camera space, they stay where they were breathed
    const flameT = canvasTexture(256, 256, (c) => {
      for (let q = 0; q < 4; q++) { c.save(); c.beginPath(); c.rect((q % 2) * 128, (q >> 1) * 128, 128, 128); c.clip(); c.translate((q % 2) * 128 + 64, (q >> 1) * 128 + 64); c.globalCompositeOperation = 'lighter';
        { const g = c.createRadialGradient(0, 0, 4, 0, 0, 60); g.addColorStop(0, 'rgba(255,255,255,0.75)'); g.addColorStop(0.5, 'rgba(255,255,255,0.32)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(-64, -64, 128, 128); }
        for (let i = 0; i < 18; i++) { const a = rnd() * TAU, d = Math.sqrt(rnd()) * 36, x = Math.cos(a) * d, y = Math.sin(a) * d, r = between(9, 25) * (1 - d / 70), g = c.createRadialGradient(x, y, 0, x, y, r), k = 0.2 * (1 - d / 52); g.addColorStop(0, `rgba(255,255,255,${k})`); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.beginPath(); c.ellipse(x, y, r, r * 0.75, a, 0, TAU); c.fill(); }
        c.restore(); }
    });
    const smokeT = canvasTexture(384, 256, (c) => {
      const cell = (i: number, f: () => void) => { c.save(); c.beginPath(); c.rect((i % 3) * 128, Math.floor(i / 3) * 128, 128, 128); c.clip(); c.translate((i % 3) * 128 + 64, Math.floor(i / 3) * 128 + 64); f(); c.restore(); };
      const blob = (x: number, y: number, r: number, k: number) => { const g = c.createRadialGradient(x, y, 0, x, y, r), l = Math.round(205 + 50 * clamp01(0.5 - (y / 64) * 0.7)); g.addColorStop(0, `rgba(${l},${l},${l},${k})`); g.addColorStop(1, `rgba(${l},${l},${l},0)`); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); };
      for (let q = 0; q < 3; q++) cell(q, () => { for (let i = 0; i < 30; i++) { const a = rnd() * TAU, d = Math.sqrt(rnd()) * 34; blob(Math.cos(a) * d, Math.sin(a) * d, between(12, 26), 0.3); } });
      cell(3, () => { for (let i = 0; i < 54; i++) { const a = (i / 54) * TAU; blob(Math.cos(a) * 42, Math.sin(a) * 42, between(9, 15), 0.42); } });
      cell(4, () => { for (let i = 0; i < 70; i++) { const a = (i / 70) * TAU, x = 16 * Math.pow(Math.sin(a), 3), y = -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)); blob(x * 2.7, y * 2.7, between(8, 13), 0.5); } });
      cell(5, () => { c.fillStyle = '#ddd'; c.beginPath(); c.moveTo(-30, 6); c.lineTo(-10, -24); c.lineTo(16, -16); c.lineTo(34, 4); c.lineTo(8, 14); c.lineTo(-4, 28); c.fill(); });
    });
    const fire = new Particles({ max: Math.round(150 * detail), map: flameT, cols: 2, rows: 2, blending: 'add', fadeIn: 0.12, fadeOut: 0.55, renderOrder: 55, update: (p) => {
      const q = p.age / p.life; p.r = 1; p.g = q < 0.25 ? lerp(0.93, 0.62, q * 4) : lerp(0.62, 0.12, (q - 0.25) / 0.75); p.b = q < 0.3 ? lerp(0.62, 0.12, q / 0.3) : 0.03;
    } });
    const body = new Particles({ max: Math.round(130 * detail), map: flameT, cols: 2, rows: 2, fadeIn: 0.1, fadeOut: 0.6, renderOrder: 54, update: (p) => { const q = p.age / p.life; p.r = 1 - 0.35 * q * q; p.g = q < 0.3 ? lerp(0.8, 0.45, q / 0.3) : lerp(0.45, 0.06, (q - 0.3) / 0.7); p.b = q < 0.3 ? lerp(0.25, 0.04, q / 0.3) : 0.02; } });
    const jetU = { uP: { value: V() }, uD: { value: V() }, uS: { value: V() }, uFire, uT: uTime };
    const jetM = new THREE.ShaderMaterial({ uniforms: jetU, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'uniform vec3 uP,uD,uS; uniform float uFire,uT; varying vec2 q; void main(){ q=vec2(position.x*2.0,position.y+0.5); float w=mix(1.5,9.5,pow(q.y,0.8))*(0.55+0.5*uFire); vec3 p=uP+uD*q.y+uS*(q.x*w+sin(q.y*7.0-uT*11.0)*q.y*1.3); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.0); }',
      fragmentShader: `varying vec2 q; uniform float uFire,uT;
        float h2(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
        float ns(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
        void main(){ float w=mix(1.0,4.2,q.y); vec2 p=vec2(q.x*w,q.y*5.0-uT*6.5); float n=ns(p*1.1)*0.55+ns(p*2.3+7.0)*0.3+ns(p*5.1-uT)*0.15; float ax=abs(q.x);
          float e=(1.0-ax*1.05)*1.15+(n-0.5)*(0.9+1.4*q.y)-q.y*q.y*1.05-0.12; e*=smoothstep(0.0,0.05,q.y)*0.4+0.6; float a=smoothstep(0.05,0.42,e)*smoothstep(0.02,0.2,uFire)*smoothstep(1.0,0.85,q.y)*smoothstep(1.0,0.8,ax)*smoothstep(0.0,0.09,q.y-0.07*ax*ax);
          vec3 c=mix(vec3(0.62,0.05,0.0),vec3(1.0,0.36,0.03),smoothstep(0.1,0.45,e)); c=mix(c,vec3(1.0,0.74,0.18),smoothstep(0.4,0.75,e)); c=mix(c,vec3(1.0,0.97,0.78),smoothstep(0.72,1.05,e-q.y*0.35)); gl_FragColor=vec4(c*a,a*0.93); }` });
    const jet = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 8, 14), jetM); jet.frustumCulled = false; jet.renderOrder = 53;
    const embers = new Particles({ max: Math.round(90 * detail), blending: 'add', fadeIn: 0.05, fadeOut: 0.4, renderOrder: 56 }), smoke = new Particles({ max: Math.round(70 * detail), map: smokeT, cols: 3, rows: 2, fadeIn: 0.18, fadeOut: 0.7, renderOrder: 52 });
    world.add(smoke.mesh, jet, body.mesh, fire.mesh, embers.mesh);

    // --- paint: scales that shimmer between emerald and copper; the face mask says where
    const uMouth = { value: new THREE.Vector2(0.5, 0.3) };
    const paint = new FacePaint(`uniform float uFire,uAnger; uniform vec2 uMouth;
      float hash1(vec2 q){ return fract(sin(dot(q,vec2(127.1,311.7)))*43758.5453); }
      vec3 extra(vec3 col, vec3 skin, vec2 uv, vec4 make, vec3 n, float amount){
        float m=texture2D(tFx,uv).r, l=luma(skin);
        vec2 g=vec2((uv.x-0.5)*(1.0+0.35*(1.0-uv.y))*27.0,uv.y*25.0); float k=floor(g.y*2.0)+1.0; vec2 c=vec2(0.0); float d=9.0; vec2 id=vec2(0.0);
        for(int i=0;i<3;i++){ float o=mod(k,2.0)*0.5; vec2 e=vec2(fract(g.x+o)-0.5,g.y-k*0.5); float r=length(e); if(r<0.5&&d>1.0){ d=r; c=e; id=vec2(floor(g.x+o),k); } k-=1.0; }
        float h=hash1(id); float on=smoothstep(0.0,0.16,m*(1.12+0.25*uAnger)-0.12-h*0.55);
        float turn=n.x*0.9+n.y*0.8; float hue=0.5+0.5*sin(turn*3.0+h*2.6+uv.y*9.0+uTime*0.8);
        vec3 sc=mix(vec3(0.02,0.52,0.34),vec3(0.86,0.36,0.12),smoothstep(0.25,0.8,hue)); sc=mix(sc,vec3(0.10,0.42,0.62),0.45*smoothstep(0.75,1.0,h));
        float edge=smoothstep(0.36,0.5,d), dome=clamp(0.62-c.y*1.1+c.x*0.35,0.0,1.4);
        float lit=(0.20+l*1.25)*dome*(1.0-0.62*edge); vec3 v=sc*lit*1.25;
        float sweep=pow(max(0.0,sin((uv.x*0.7+uv.y)*8.0-uTime*1.7+h*0.5)),18.0); v+=(sc*0.7+0.3)*(sweep*0.55+0.35*pow(clamp(dome-0.55,0.0,1.0),3.0))*(0.25+l)*(1.0-edge);
        v+=vec3(1.0,0.32,0.05)*edge*(uFire*0.55+uAnger*0.22+uBeat*0.10);
        col=mix(col,v,on*0.86*amount); col*=1.0-0.25*smoothstep(0.02,0.2,m)*(1.0-on)*edge*amount;
        vec2 q=(uv-uMouth)*vec2(1.0,0.85); float glow=exp(-dot(q,q)*9.0)*uFire; col+=(skin*0.9+0.12)*vec3(1.0,0.42,0.08)*glow*amount*(0.62+0.12*sin(uTime*31.0));
        return col; }`, { uFire, uMouth, uAnger: { value: 0 } });
    const uAnger = paint.material.uniforms.uAnger; { const [x, y] = paint.mid(13, 14); uMouth.value.set(x / 1024, 1 - y / 1024); }
    const spot = (x: number, y: number, rx: number, ry: number, rot: number, k: number, blur: number) => { const p = new Path2D(); p.ellipse(x, y, rx, ry, rot, 0, TAU); paint.soft(paint.fx, p, `rgb(${Math.round(255 * k)},0,0)`, blur); };
    for (const [temple, cheek, s] of [[251, 425, 1], [21, 205, -1]] as const) {
      const [tx, ty] = paint.at(temple), [cx, cy] = paint.at(cheek);
      spot(tx + s * 6, ty + 40, 66, 170, s * -0.12, 1, 34); spot(cx + s * 96, cy - 84, 92, 34, s * -0.5, 0.95, 24);
    }
    { const [x, y] = paint.at(168), [x2, y2] = paint.at(10); spot(x, y + 6, 24, 96, 0, 0.95, 16); spot(x2, y2 + 16, 250, 52, 0, 1, 34); spot(x2, y2 + 70, 60, 84, 0, 0.75, 28); }
    for (const [b, s] of [[BROW_L, 1], [BROW_R, -1]] as const) { const [x, y] = paint.mid(...b); spot(x + s * 4, y - 14, 98, 20, s * 0.1, 0.8, 14); }
    paint.shadeTop(0.08, 0.6);
    for (const e of [EYE_L, EYE_R]) { paint.soft(paint.make, paint.path(e, { grow: 1.5, dy: 2 }), 'rgba(40,14,8,0.42)', 16); paint.soft(paint.make, paint.path(e, { grow: 1.16 }), 'rgba(16,6,6,0.66)', 6); }

    const heatO = new Overlay(`float n=fbm(vec2(p.x*4.2+sin(uv.y*9.0+uTime)*0.12,uv.y*3.2-uTime*0.85)); float y=uv.y+(n-0.5)*0.34;
      float g=smoothstep(0.42+0.16*uFire,-0.06,y); float line=pow(0.5+0.5*sin((uv.y+0.02*sin(p.x*22.0+uTime*3.0))*85.0-uTime*7.0),6.0)*smoothstep(0.5,0.1,uv.y)*0.10;
      float edge=smoothstep(0.18,0.5,abs(uv.x-0.5)); col=mix(vec3(0.75,0.07,0.01),vec3(1.0,0.48,0.12),g*n*1.5); a=(g*(0.24+0.36*edge)+line*g*n)*(0.8+uFire*0.9+uBeat*0.22)*uAmount;
      float r=length(p-vec2(0.0,-uFaceR*0.7)); a+=uFire*exp(-r*r*16.0)*0.10*uAmount;`, { blending: 'add', uniforms: { uFire }, head: 'uniform float uFire;' });

    // --- life
    const v = V(), M3 = V(), dir = V(), P = V(), S = V(), Q = new THREE.Quaternion(), E = new THREE.Euler(), last = V(), cam = V(), inv = new THREE.Matrix4();
    const swing = new Wobble(1.25, 0.16, 1.5), perk = new Spring(0, 3.2, 0.32), hang = new Spring(0, 3.4, 0.22), copy = { open: 0, brow: 0, smile: 0, blink: 0 };
    let blast = 0, hic = 2.6, answer = -1, puffT = 0, wingP = 0, slit = 0.2, heartT = 0, seen = false;
    const puff = (x: number, y: number, z: number, o: object) => { v.set(x, y, z).applyMatrix4(Mx); smoke.emit({ x: v.x, y: v.y, z: v.z, r: 0.82, g: 0.84, b: 0.86, a: 0.6, frame: Math.floor(rnd() * 3), rot: rnd() * 6, vr: between(-0.6, 0.6), drag: 1.4, gravity: -7, life: 1.3, s0: 0.8, s1: 3, ...o }); };
    return {
      head, air, world, paint, overlays: [heatO],
      grade: { exposure: 0.78, contrast: 1.22, saturation: 1, shadows: '#043038', highlights: '#ffb878', toning: 0.42, vignette: 0.8, vignetteColor: '#03191e', bloom: 0.4 },
      update(f, dt, t, reveal, beat) {
        const e = f.expr, grow = pop(reveal, 0.08, 0.6, 1.1), angry = Math.max(e.browDown, e.frown * 0.7);
        uTime.value = t; uR.value = reveal;
        blast = damp(blast, e.mouthOpen > 0.3 ? clamp01((e.mouthOpen - 0.2) * 1.35) : 0, e.mouthOpen > 0.3 ? 9 : 7, dt) * (reveal > 0.6 ? 1 : 0);
        uFire.value = blast * (0.86 + 0.14 * Math.sin(t * 27) * Math.sin(t * 17)); uAnger.value = angry * reveal;
        uHeat.value = clamp01(0.32 + beat.pulse * 0.35 + angry * 0.5 + blast * 0.9) * reveal; uBristle.value = damp(uBristle.value, clamp01(angry * 0.45 + e.eyesWide * 0.3) + beat.pulse * 0.12, 9, dt);
        hornMesh.scale.set(lerp(0.75, 1, grow), Math.max(0.001, grow), lerp(0.75, 1, grow)); hornMesh.position.y = 8 * (1 - grow); hornMesh.visible = reveal > 0.08;
        // fins: up when surprised, flat when cross
        const pk = perk.step(e.browUp * 0.9 + e.eyesWide * 0.3 - angry * 1.0 + beat.pulse * 0.08, dt), fg = pop(reveal, 0.35, 0.45);
        fins.forEach((g, i) => { const s = i ? -1 : 1, back = clamp01(-pk) * 1.05, up = Math.max(0, pk); g.rotation.set(0, s * (0.18 + back - up * 0.3), s * (0.12 + up * 0.62 - back * 0.45) + Math.sin(t * 2.1 + i) * 0.03 + swing.rz * 0.12, 'ZYX'); g.scale.setScalar(fg); });
        for (const w of wings) { const s = w === wings[0] ? 1 : -1; wingP += dt * (0.5 + blast * 2); const fl = Math.sin(wingP * 1.6), sp = 0.85 + blast * 0.35; w.scale.set(s * 25 * sp * (0.9 + 0.1 * fl), 27 * (0.92 + 0.12 * fl), 1); w.rotation.set(0, 0, s * (0.12 + fl * 0.09 + blast * 0.12)); }
        wingM.opacity = 0.62 * smooth01((reveal - 0.3) * 1.6) * (0.8 + blast * 0.5);

        // slit eyes sit on the real irises, between the real lids
        slit = damp(slit, 0.05 + 0.13 * clamp01(e.eyesWide * 0.8 + e.browUp * 0.6) + 0.06 * (1 - angry), 9, dt); const show = clamp01(reveal * 2 - 0.7);
        cam.set(0, 0, 0).applyMatrix4(inv.copy(f.matrix).invert());
        eyes.forEach((m, i) => {
          const [ir, a, b, up, lo] = i ? [468, 33, 133, 159, 145] : [473, 362, 263, 386, 374], u = lidU[i], zp = (f.local[up * 3 + 2] + f.local[lo * 3 + 2]) / 2 + 0.6;
          // the tracker's own depth of the iris jumps when the head turns, so all is laid on one plane along the line of sight
          const flat = (id: number, o: THREE.Vector3) => { mark(f, o, id); return o.sub(cam).multiplyScalar((zp - cam.z) / (o.z - cam.z)).add(cam); };
          flat(ir, v); m.position.copy(v); m.visible = show > 0.01;
          flat(a, P); u.uC.value.set(P.x - v.x, P.y - v.y, 0, 0); flat(b, P); u.uC.value.z = P.x - v.x; u.uC.value.w = P.y - v.y; flat(up, P); u.uLid.value.set(P.x - v.x, P.y - v.y, 0, 0); flat(lo, P); u.uLid.value.z = P.x - v.x; u.uLid.value.w = P.y - v.y;
          u.uSlit.value = slit; u.uGlow.value = (0.35 + angry * 0.75 + blast * 0.5 + beat.pulse * 0.1) * show; 
        });

        // the baby copies, a little late
        swing.step(f, dt); const late = 1 - Math.exp(-6 * dt); copy.open += (e.mouthOpen - copy.open) * late; copy.brow += (e.browUp - angry - copy.brow) * late; copy.smile += (e.smile - copy.smile) * late; copy.blink += (Math.min(e.blinkL, e.blinkR) - copy.blink) * (1 - Math.exp(-16 * dt));
        hic -= dt; if (f.on.mouthOpen) answer = 0.32;
        const hup = hang.step(0, dt), bg = pop(reveal, 0.5, 0.45);
        baby.visible = reveal > 0.5; baby.scale.setScalar(bg * 0.92); baby.position.y = 16.9 + hup * 0.5; baby.rotation.set(swing.rx * 0.9, -0.28, 0.08 + clamp(swing.rz * 1.2 + Math.sin(beat.pos * Math.PI) * 0.12, -0.2, 0.75));
        bBody.scale.set(1 - hup * 0.05, 1 + hup * 0.07, 1); bHead.rotation.set(-copy.open * 0.35 - hup * 0.12 + angry * 0.12, 0.1 + Math.sin(t * 0.7) * 0.15, f.roll * 0.6 - swing.rz * 0.5);
        const jaw = Math.max(copy.open, clamp01(hup * 0.8), answer > 0 ? 0.6 : 0); bJaw.rotation.x = 0.04 + jaw * 0.62; bEyes.scale.y = Math.max(0.1, (1 - copy.blink * 0.9) * (1 + copy.brow * 0.12) * (1 - copy.smile * 0.28)); bEyes.position.y = 1.85 + copy.brow * 0.05;
        for (let i = 0; i < 2; i++) { const s = i ? -1 : 1; brows.setMatrixAt(i, Mx.compose(P.set(s * 0.78, 2.66 + copy.brow * 0.42 - (copy.brow < 0 ? 0.12 : 0), 1.95), Q.setFromEuler(E.set(0, s * 0.35, s * (0.12 - copy.brow * (copy.brow < 0 ? -0.62 : 0.25)))), S.set(1, 1, 1)));
          bWings.setMatrixAt(i, Mx.compose(P.set(s * 0.9, -4.4, -0.9), Q.setFromEuler(E.set(0, s * (0.25 + 0.55 * Math.sin(t * (4 + Math.abs(hup) * 14) + 1)), s * (0.25 + 0.2 * beat.pulse))), S.set(s, 1, 1))); }
        brows.instanceMatrix.needsUpdate = bWings.instanceMatrix.needsUpdate = true;
        // hiccup on the beat, or its own try at fire: a small puff
        baby.updateMatrix(); Mx.multiplyMatrices(f.matrix, baby.matrix);
        const ready = reveal > 0.95;
        if (ready && hic < 0 && beat.phase < 0.2 && blast < 0.2) { hic = between(3.2, 6); hang.kick(9); puff(0, -3.1, 3.4, { frame: 3, s0: 0.7, s1: 3.4, vy: 3, vz: 5, life: 1.2, a: 0.9, vr: 0, rot: 0 }); embers.emit({ x: v.x, y: v.y, z: v.z + 0.5, vx: between(-4, 4), vy: 9, vz: 4, gravity: 14, life: 0.7, s0: 0.35, s1: 0.1, r: 1, g: 0.6, b: 0.2 }); }
        if (answer > 0) { answer -= dt; if (answer <= 0 && ready) { hang.kick(-6); for (let i = 0; i < 5; i++) puff(between(-0.4, 0.4), -3.2, 3.2, { vx: between(-3, 3), vy: between(-1, 3), vz: between(3, 10), s0: 0.6, s1: between(2, 3.6), life: between(0.7, 1.3) }); } }

        // fire from the mouth, where the head points; straight at the camera it bends down, so the face stays clear
        Mx.copy(f.matrix); mark(f, M3, 13, 14); M3.z += 1.0; M3.y -= 0.3; P.copy(M3).applyMatrix4(f.matrix); if (!seen) { last.copy(P); seen = true; }
        S.set(0, -0.12, 1).applyQuaternion(f.quat); const front = smooth01((S.z - 0.72) / 0.28); S.y -= front * 0.95; S.x += clamp(S.x * 1.4, -0.2, 0.2) * front; dir.lerp(S.normalize(), 1 - Math.exp(-14 * dt)).normalize();
        jet.visible = uFire.value > 0.03; if (jet.visible) { jetU.uP.value.copy(P); jetU.uD.value.copy(dir).multiplyScalar(13 + 15 * blast); jetU.uS.value.crossVectors(dir, P).normalize(); }
        const flame = (hot: boolean) => {
          const q = rnd(), sp = between(44, 78) * (0.5 + 0.6 * blast), w = 0.16 + 0.12 * blast, k = hot ? 0.6 : 1, vx = (dir.x + between(-w, w) * k) * sp, vy = (dir.y + between(-w, w) * k) * sp, vz = (dir.z + between(-w, w) * k) * sp * 0.8, h = q * dt + between(0, 0.05);
          return { x: lerp(P.x, last.x, q) + vx * h, y: lerp(P.y, last.y, q) + vy * h, z: lerp(P.z, last.z, q) + vz * h, vx, vy, vz, drag: 1.6, gravity: -60 * (1 - front), life: between(0.36, 0.72) * (0.7 + 0.45 * blast) * (hot ? 0.7 : 1), s0: between(1.6, 2.6), s1: between(8, 13) * (0.5 + 0.6 * blast) * k, rot: rnd() * 6, vr: between(-4, 4), frame: Math.floor(rnd() * 4), a: hot ? 0.34 : 0.6 };
        };
        if (blast > 0.04) { body.stream(120 * blast * detail, dt, () => flame(false)); fire.stream(70 * blast * detail, dt, () => flame(true)); }
        else if (e.smile > 0.5 && ready) fire.stream(26, dt, () => { mark(f, v, 291); v.x += 0.35; v.y += 0.2; v.z += 1; v.applyMatrix4(f.matrix); return { x: v.x + between(-0.12, 0.12), y: v.y, z: v.z, vx: 2.4, vy: 8, life: between(0.25, 0.42), s0: 1.7, s1: 0.4, rot: rnd() * 6, vr: 2, frame: Math.floor(rnd() * 4), a: 0.9 }; });
        if (blast > 0.25 && rnd() < dt * 46 * detail) embers.emit({ x: P.x, y: P.y, z: P.z, vx: dir.x * 60 + between(-16, 16), vy: dir.y * 60 + between(-10, 18), vz: dir.z * 50, drag: 1.3, gravity: -26, sway: 9, life: between(0.8, 1.7), s0: between(0.2, 0.5), s1: 0.08, r: 1, g: 0.66, b: 0.25 });
        if (blast > 0.3 && rnd() < dt * 9) smoke.emit({ x: P.x + dir.x * 14, y: P.y + dir.y * 14, z: P.z + dir.z * 12, vx: dir.x * 10, vy: 8, r: 0.16, g: 0.14, b: 0.15, a: 0.42, frame: Math.floor(rnd() * 3), rot: rnd() * 6, vr: 0.5, drag: 0.8, gravity: -16, life: 1.5, s0: 3, s1: 8 });
        last.copy(P);
        // nostrils: thin smoke, more when cross
        puffT -= dt; if (ready && puffT < 0) { puffT = lerp(0.5, 0.12, angry); for (const i of [97, 326]) { mark(f, v, i); const s = i === 326 ? 1 : -1; puff(v.x + s * 0.35, v.y - 0.1, v.z + 0.7, { vx: s * between(4, 7) * (0.6 + angry), vy: -4 - angry * 5, drag: 2.4, gravity: -14, life: between(0.6, 1.1), s0: 0.4, s1: 1.6 + angry * 1.4, a: 0.28 + angry * 0.24 }); } }
        // a smile only makes a heart of smoke
        heartT -= dt; if (ready && e.smile > 0.5 && heartT < 0) { heartT = 2.4; puff(-1, M3.y + 0.2, M3.z + 1.5, { frame: 4, vx: -21, vy: 12, vz: 2, drag: 1.1, gravity: -5, life: 2.4, s0: 1.4, s1: 8.5, rot: 0.15, vr: 0, a: 1, r: 1, g: 0.5, b: 0.42 }); }
        // air: embers rise, ash sinks
        embers.stream(13 * detail, dt, () => ({ x: f.pos.x + between(-24, 24), y: f.pos.y + between(-30, 4), z: f.pos.z + between(-16, 12), vx: between(-2, 2), vy: between(7, 17), sway: 7, life: between(1.6, 3), s0: between(0.18, 0.5), s1: 0.1, r: 1, g: between(0.35, 0.7), b: 0.14, a: 0.9 }));
        smoke.stream(2.4 * detail, dt, () => ({ x: f.pos.x + between(-22, 22), y: f.pos.y + between(12, 26), z: f.pos.z + between(-14, 8), vy: -3.5, sway: 5, life: 5, s0: between(0.25, 0.55), s1: 0.35, frame: 5, r: 0.5, g: 0.5, b: 0.52, a: 0.75, rot: rnd() * 6, vr: 1.2, tumble: 0.8 }));
        fire.opacity = embers.opacity = smoke.opacity = clamp01(reveal * 1.4); body.opacity = fire.opacity; body.update(dt); fire.update(dt); embers.update(dt); smoke.update(dt);
      },
    };
  },
};
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
export default def;
