import { THREE, V, mat, fuzz, patch, canvasTexture, Particles, FacePaint, Overlay, onHead, mark, pop, Wobble, Spring, clamp01, damp, lerp, smooth01, noise3, TAU, EYE_L, EYE_R, type VibeDef } from '../kit/index.ts';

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
  /** Turns the triangles added since `from` so that they face away from their middle. */
  outward(from: number) {
    const p = this.pos, a = V(), b = V(), c = V(), m = V(); let n = 0, vol = 0;
    for (let i = from; i < this.idx.length; i++, n++) { const q = this.idx[i] * 3; m.x += p[q]; m.y += p[q + 1]; m.z += p[q + 2]; } m.divideScalar(Math.max(1, n));
    const at = (o: THREE.Vector3, i: number) => o.set(p[i * 3] - m.x, p[i * 3 + 1] - m.y, p[i * 3 + 2] - m.z);
    for (let i = from; i < this.idx.length; i += 3) { at(a, this.idx[i]); at(b, this.idx[i + 1]); at(c, this.idx[i + 2]); vol += a.dot(b.cross(c)); }
    if (vol < 0) for (let i = from; i < this.idx.length; i += 3) { const t = this.idx[i]; this.idx[i] = this.idx[i + 1]; this.idx[i + 1] = t; }
    return this;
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

// --- the tower: everything on it is bent by the same rule, here and in the shaders
const Y0 = 9, TALL = 14;
const T = { uLean: { value: new THREE.Vector2() }, uTall: { value: 1 } };
const BEND = `uniform vec2 uLean; uniform float uTall; vec3 bendUp(vec3 p){ float h=max(0.0,(p.y-9.0)/14.0), L=14.0*uTall; float y=p.y>9.0?9.0+(p.y-9.0)*uTall:p.y; float q=pow(h,1.7); return vec3(p.x+uLean.x*L*q,y-0.5*dot(uLean,uLean)*L*q*h,p.z+uLean.y*L*q); }\n`;

/** Powdered Wig: a tower of hair with a ship on top, a bird that sings, shades that drop on the beat, all in a gold frame. */
const def: VibeDef = {
  id: 'wig',
  colors: ['#b98a2f', '#f7e3ff'],
  create({ rnd, detail }) {
    const head = new THREE.Group(), torso = new THREE.Group(), air = new THREE.Group();
    const between = (a: number, b: number) => a + rnd() * (b - a);
    const mixc = (c: C, a: C, b: C, k: number) => c.copy(a).lerp(b, clamp01(k));
    const tower = { uLean: { value: T.uLean.value.clone() }, uTall: { value: 1 } }, uTime = { value: 0 }, uBass = { value: 0 }, uR = { value: 0 };
    /** Makes a material follow the sway of the tower. */
    const leaning = <M extends THREE.Material>(m: M, key: string, extra = '', head_ = '') => patch(m, 'lean' + key, (s) => {
      Object.assign(s.uniforms, tower, { uTime, uBass, uR });
      s.vertexShader = 'uniform float uTime,uBass,uR;\n' + head_ + BEND + s.vertexShader.replace('#include <project_vertex>', `vec4 mvPosition=vec4(transformed,1.0);
        #ifdef USE_INSTANCING
          mvPosition=instanceMatrix*mvPosition;
        #endif
        ${extra} mvPosition.xyz=bendUp(mvPosition.xyz); mvPosition=modelViewMatrix*mvPosition; gl_Position=projectionMatrix*mvPosition;`);
    });

    // --- hair: combed up from the hairline in fat strands, side rolls, waves on top
    const strands = canvasTexture(512, 256, (c, w, h) => { c.fillStyle = '#808080'; c.fillRect(0, 0, w, h); for (let i = 0; i < 700; i++) { const x = rnd() * w, g = 70 + rnd() * 130; c.strokeStyle = `rgba(${g},${g},${g},0.5)`; c.lineWidth = 0.6 + rnd() * 1.8; c.beginPath(); c.moveTo(x, h); c.bezierCurveTo(x + 5, h * 0.6, x - 5, h * 0.3, x + rnd() * 6 - 3, 0); c.stroke(); } }, { linear: true, repeat: [1, 1] });
    const deep = col('#5f4d78'), powder = col('#e6dad4'), lilac = col('#b093d6'), peach = col('#f3ac90'), white = col('#f7efe8');
    const hair = new Build();
    const edge = (a: number) => { const s = Math.abs(a); return s < 0.55 ? 0.42 - 0.03 * Math.cos(s * 5) : s < 1.12 ? lerp(0.45, -0.02, smooth01((s - 0.55) / 0.57)) : lerp(-0.02, -0.5, smooth01((s - 1.12) / 0.7)); };
    const R = [8.6, 10.0, 10.4, 9.9, 9.1, 8.4, 7.9, 6.6, 0.01], tw = V();
    const onTower = (a: number, k: number, out: THREE.Vector3, g = 0) => { const f = clamp01(k) * 8, i = Math.min(7, Math.floor(f)), t = f - i, r = (i === 7 ? lerp(R[7], R[8], 1 - Math.sqrt(1 - t * t)) : lerp(R[i], R[i + 1], smooth01(t))) + g; return out.set(Math.sin(a) * r, 8.4 + 15 * Math.pow(k, 0.92), -2.2 + Math.cos(a) * r * 0.9 + 0.8 * k); };
    const locks = 13;
    hair.grid(104, 32, (u, k, p, c) => {
      const a = u * TAU - Math.PI, w = a * locks + 2.2 * Math.sin(k * 3.2 + a) + k * 3.0, ridge = Math.pow(Math.abs(Math.sin(w * 0.5)), 0.65), fine = noise3(a * 9, k * 4, 1);
      const s = smooth01(k / 0.26), grow = (1.7 * ridge - 1.0) * Math.min(1, k * 7) * (1 - 0.6 * k) + 0.2 * fine;
      onHead(a, edge(a), 0.35 + 1.5 * Math.min(1, k * 14), p); onTower(a, k, tw, grow + 1.0 * Math.exp(-(((k - 0.16) / 0.13) ** 2)) * Math.max(0.2, Math.cos(a))); p.lerp(tw, s);
      mixc(c, deep, powder, 0.05 + 1.0 * Math.pow(ridge, 1.3) + 0.12 * fine); const tint = Math.sin(a * 2.1 + k * 4.2 + 0.7); c.lerp(tint > 0 ? lilac : peach, Math.abs(tint) * 0.55 * (0.5 + 0.5 * ridge)); c.multiplyScalar(0.55 + 0.45 * Math.min(1, k * 9));
    }).outward(0);
    /** A lock rolled up like a scroll, seen from its open end. */
    const roll = (at: THREE.Vector3, axis: THREE.Vector3, r: number, len: number, turn: number, dir: number) => {
      const x = V(0, 1, 0).cross(axis).normalize(), y = V().crossVectors(axis, x);
      const from = hair.idx.length; hair.grid(8, 44, (u, k, p, c) => { const w = u * TAU, th = turn + dir * k * TAU * 2.15, q = 0.26 * r + r * 0.86 * k, out = Math.sin(w) * 0.36 * (0.55 + 0.45 * k) * (k > 0.97 ? 0.35 : 1), l = Math.sign(Math.cos(w)) * Math.pow(Math.abs(Math.cos(w)), 0.6) * len * (0.42 + 0.12 * k) - 0.7 * (1 - k); p.copy(at).addScaledVector(axis, l).addScaledVector(x, Math.cos(th) * (q + out)).addScaledVector(y, Math.sin(th) * (q + out)); mixc(c, deep, powder, -0.1 + k * 0.95 + 0.4 * Math.sin(w)); c.lerp(r > 1.9 ? lilac : peach, 0.35); }).outward(from);
    };
    for (const s of [-1, 1]) { roll(V(s * 10.7, 7.4, 0.2), V(s * 0.3, 0.02, 1).normalize(), 2.15, 6.4, s > 0 ? 2.2 : 0.9, s); roll(V(s * 11.3, 3.2, -0.4), V(s * 0.36, 0, 1).normalize(), 1.95, 6, s > 0 ? 1.6 : 1.5, s); roll(V(s * 11.0, -0.5, -1.0), V(s * 0.4, -0.03, 1).normalize(), 1.7, 5.4, s > 0 ? 2.8 : 0.3, s); }
    // breaking waves around the ship
    for (let i = 0; i < 11; i++) {
      const a = -2.6 + i * 0.52, r = 6.3 - (i % 2) * 1.2, big = 1.0 + 0.22 * Math.sin(i * 2.3), side = a > 0.1 ? 1 : -1, cx = Math.sin(a) * r, cz = -1.4 + Math.cos(a) * r * 0.86, d = V(Math.cos(a) * side, 0, -Math.sin(a) * side * 0.86).normalize();
      const pts = Array.from({ length: 10 }, (_, j) => { const th = -1.9 + j * 0.62, q = big * (1.85 - j * 0.15); return V(cx, 21.0 + big * 1.5 + Math.sin(th) * q, cz).addScaledVector(d, -Math.cos(th) * q); });
      const curve = new THREE.CatmullRomCurve3(pts), fr = curve.computeFrenetFrames(18), P_ = V(), from = hair.idx.length; hair.body(7, 18, (w, k, p, c) => { const j = Math.round(k * 18), rr = 0.92 * big * Math.pow(Math.sin(Math.min(1, 0.22 + k * 0.8) * Math.PI), 0.75) + 0.06; curve.getPointAt(k, P_); p.copy(P_).addScaledVector(fr.normals[j], Math.cos(w) * rr).addScaledVector(fr.binormals[j], Math.sin(w) * rr); mixc(c, i % 3 ? lilac : col('#8fb0e0'), white, 0.05 + k * 0.8 + 0.25 * Math.cos(w)); c.multiplyScalar(0.62 + 0.45 * k); }).outward(from);
    }
    const hairMat = (key: string) => leaning(fuzz(mat.std({ vertexColors: true, roughness: 0.72, bumpMap: strands, bumpScale: 2.2, side: THREE.DoubleSide, envMapIntensity: 0.5 }), 0.3), key);
    const hairM = patch(hairMat('hair'), 'inside', (s) => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'if(!gl_FrontFacing) outgoingLight*=0.22;\n#include <opaque_fragment>'); }), hairMesh = new THREE.Mesh(hair.geo(), hairM); hairMesh.frustumCulled = false; head.add(hairMesh);

    // ringlets: springs of hair on pivots
    const ringlet = new Build();
    for (const [x, z, len, r, ph] of [[0, 0, 15.5, 0.8, 0], [2.3, -1.4, 12, 0.68, 2], [-1.9, -1.8, 13, 0.66, 4]] as const) ringlet.grid(8, 56, (u, k, p, c) => { const w = u * TAU, th = ph + k * TAU * (len / 2.75), rr = r * (0.75 + 0.5 * Math.sin(Math.min(1, k * 1.1 + 0.12) * Math.PI)), cr = (k > 0.98 ? 0.2 : 1) * (0.75 + 0.35 * Math.sin(Math.min(1, k + 0.15) * Math.PI)), q = Math.cos(w) * 0.4 * cr; p.set(x + Math.cos(th) * (rr + q), -k * len + Math.sin(w) * 1.02 * cr, z + Math.sin(th) * (rr + q)); mixc(c, deep, powder, 0.5 + 0.55 * Math.cos(w) - 0.35 * Math.abs(Math.sin(w)) * (Math.cos(w) < 0.2 ? 1 : 0.4)); c.lerp(k > 0.55 ? peach : lilac, 0.32); });
    const curlG = ringlet.geo(), curlM = fuzz(mat.std({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide, envMapIntensity: 0.5 }), 0.3);
    const curls = [1, -1].map((s) => { const m = new THREE.Mesh(curlG, curlM); m.position.set(s * 9.4, -1.4, -3.2); m.scale.x = s; head.add(m); return m; });

    // pearls in swags, single ones between
    const pearl = new Build(); pearl.oval(0, 0, 0, 1, 1, 1, white, 8, 6);
    const pearls: [THREE.Vector3, number][] = [];
    for (const [a0, a1, k0, k1, sag, n] of [[-1.4, 0.35, 0.8, 0.66, 0.2, 20], [0.35, 1.45, 0.66, 0.76, 0.2, 15], [-1.05, 1.05, 0.9, 0.9, 0.1, 20]] as const) for (let i = 0; i <= n; i++) { const t = i / n; pearls.push([onTower(lerp(a0, a1, t), lerp(k0, k1, t) - sag * 4 * t * (1 - t), V(), 0.95), 0.36 + 0.13 * Math.sin(t * Math.PI)]); }
    for (let i = 0; i < 16; i++) { const a = (i % 2 ? 1 : -1) * between(0.1, 1.5), k = Math.abs(a) > 1 ? between(0.2, 0.8) : between(0.6, 0.86); pearls.push([onTower(a, k, V(), 0.75), between(0.28, 0.5)]); }
    const Mx = new THREE.Matrix4(), pearlMesh = new THREE.InstancedMesh(pearl.geo(), leaning(patch(mat.std({ color: '#fff3ea', roughness: 0.16, envMapIntensity: 1.3 }), 'nacre', (s) => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'float fr=1.0-abs(dot(normalize(vViewPosition),normal)); outgoingLight=mix(outgoingLight,outgoingLight*mix(vec3(1.0,0.80,0.88),vec3(0.78,0.95,1.05),fr),0.7);\n#include <opaque_fragment>'); }), 'pearl', 'float id=float(gl_InstanceID); vec3 mid=instanceMatrix[3].xyz; vec2 o=normalize(mid.xz+vec2(0.0,2.2)); float j=uBass*(0.55+0.45*sin(id*1.9)); mvPosition.xz+=o*j*0.9; mvPosition.y+=j*(0.5+0.5*cos(id*2.7));'), pearls.length);
    pearls.forEach(([p, s], i) => pearlMesh.setMatrixAt(i, Mx.makeScale(s, s, s).setPosition(p))); pearlMesh.frustumCulled = false; head.add(pearlMesh);

    // satin bow and silk roses
    const trim = new Build(), rose0 = col('#b83a66'), rose1 = col('#ff9fb4'), silk0 = col('#5f4aa8'), silk1 = col('#a894ee');
    const place = (a: number, k: number, g: number, spin = 0, s = 1) => { const p = onTower(a, k, V(), g), z = V(Math.sin(a), 0.12, Math.cos(a)).normalize(), x = V(0, 1, 0).cross(z).normalize(), y = V().crossVectors(z, x); return new THREE.Matrix4().makeBasis(x, y, z).scale(V(s, s, s)).setPosition(p).multiply(new THREE.Matrix4().makeRotationZ(spin)); };
    const bow = (m: THREE.Matrix4) => {
      for (const s of [-1, 1]) {
        trim.grid(16, 5, (u, k, p, c) => { const w = u * TAU, l = 0.5 - 0.5 * Math.cos(w), h = (k - 0.5) * 2 * (0.45 + 1.15 * l); p.set(s * (0.3 + 3.1 * l), h * 0.95 + 0.7 * l, 0.5 + 0.95 * Math.sin(w) * (0.4 + 0.6 * l) + 0.12 * Math.sin(k * 14)); mixc(c, silk0, silk1, 0.35 + 0.55 * Math.sin(w) + 0.25 * Math.sin(k * 14 + l * 3)); }, m);
        trim.grid(4, 9, (u, k, p, c) => { const x = u - 0.5; p.set(s * (0.3 + k * 1.9) + x * (0.7 + 1.1 * k), -0.3 - 4.4 * k + (k > 0.95 ? Math.abs(x) * -1.1 : 0), 0.5 + 0.35 * Math.sin(k * 9 + s) * k + 0.1 * Math.sin(u * 9)); mixc(c, silk0, silk1, 0.45 + 0.5 * Math.sin(k * 9 + s * 0.8 + u * 2)); }, m);
      }
      trim.oval(0, 0, 0.75, 0.62, 0.72, 0.5, (p, c) => { mixc(c, silk0, silk1, 0.5 + 0.5 * p.y); }, 9, 6, m);
    };
    const rose = (m: THREE.Matrix4, a0: C, b0: C) => { for (let i = 0; i < 12; i++) { const a = i * 2.4, q = i / 11, r = 0.12 + q * 1.15, up = 1.0 - q * 0.75; trim.grid(4, 3, (u, k, p, c) => { const w = a + (u - 0.5) * (2.5 - q * 0.9), rr = r + k * (0.12 + q * 0.62) + 0.06 * Math.sin(u * 9) * k; p.set(Math.cos(w) * rr, Math.sin(w) * rr, up * (0.35 + 0.65 * k) - q * k * 0.35 + 0.25); mixc(c, a0, b0, k * 0.9 + 0.25 * q - 0.05); }, m); } };
    bow(place(0.36, 0.62, 0.9, -0.12, 0.95)); rose(place(-0.36, 0.52, 0.6, 0, 1.3), rose0, rose1); rose(place(-0.7, 0.45, 0.5, 1, 1), col('#c9623a'), col('#ffd2ac')); rose(place(-0.06, 0.45, 0.6, 2, 0.85), col('#c9623a'), col('#ffd2ac')); rose(place(0.95, 0.72, 0.4, 2, 0.9), rose0, rose1);
    const green = col('#3f6e4a'); for (const [a, k, spin] of [[-0.36, 0.52, -0.9], [-0.7, 0.45, 1.0], [-0.36, 0.52, 0.5], [0.95, 0.72, -0.8], [0.95, 0.72, 2.4], [-0.06, 0.45, 3.9]]) trim.grid(2, 4, (u, q, p, c) => { const s = u * 2 - 1; p.set(s * 0.55 * Math.sin(Math.pow(q * 0.96 + 0.03, 0.8) * Math.PI), 1.0 + q * 1.8, 0.35 + 0.15 * Math.abs(s) - 0.4 * q * q); mixc(c, green, col('#a9c98a'), q * 0.6 + (s === 0 ? 0.35 : 0)); }, place(a, k, 0.3, spin, 1));
    const trimM = new THREE.Mesh(trim.geo(), leaning(mat.satin('#ffffff', { vertexColors: true, roughness: 0.42 }), 'trim')); trimM.frustumCulled = false; head.add(trimM);

    // --- the ship: hull, masts and guns in one mesh, sails and flags in another that flutters
    const hull = new Build(), sails = new Build(), wood0 = col('#3b1d10'), wood1 = col('#9a5a2a'), gilt = col('#ffc857'), gilt0 = col('#a8701c'), navy = col('#243a78');
    const deck = (t: number) => 1.15 + 0.55 * t * t + (t < -0.45 ? 1.15 : 0) + (t > 0.7 ? 0.35 : 0), beam = (t: number) => 1.45 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(t > 0 ? t : t * 0.86), 3)), 0.6);
    hull.grid(30, 16, (u, k, p, c) => { const t = k * 2 - 1, w = (u - 0.5) * Math.PI, d = deck(t), y = -Math.cos(w), b = beam(t) * Math.pow(Math.abs(Math.sin(w)), 0.55) * Math.sign(w); p.set(t * 4.4 + (t > 0 ? 0.5 : -0.35) * Math.max(0, y + 1) * Math.abs(t), lerp(-1.5 + 0.55 * t * t, d, y + 1), b); const h = y + 1; mixc(c, wood0, wood1, 0.35 + 0.35 * Math.sin(h * 26) + 0.35 * h); if (h > 0.90) c.copy(gilt); else if (h > 0.46 && h < 0.72) c.copy(navy); else if (h > 0.40 && h < 0.80) c.copy(gilt0); if (h < 0.14) c.copy(wood0); });
    hull.grid(4, 14, (u, k, p, c) => { const t = k * 1.9 - 0.95; p.set(t * 4.5, deck(t) - 0.28, (u - 0.5) * 2 * beam(t) * 0.97); mixc(c, wood1, col('#d79a58'), 0.4 + 0.4 * Math.sin(u * 40)); });
    const guns: THREE.Vector3[] = [];
    for (const s of [1, -1]) for (let i = 0; i < 4; i++) { const x = -2.4 + i * 1.5, z = s * beam(x / 4.4) * 0.96; hull.oval(x, 0.28, z, 0.34, 0.32, 0.12, col('#150a08'), 6, 4); hull.stick(V(x, 0.28, z), V(x, 0.36, z + s * 0.95), 0.17, 0.21, gilt, 7); guns.push(V(x, 0.36, z + s * 1)); }
    for (let i = 0; i < 3; i++) { hull.oval(-4.35 - i * 0.02, 1.75, (i - 1) * 0.62, 0.16, 0.36, 0.24, col('#ffe9a0'), 6, 4); }
    hull.stick(V(4.3, 1.5, 0), V(6.7, 2.7, 0), 0.16, 0.05, wood1, 5); hull.oval(4.75, 1.0, 0, 0.42, 0.5, 0.3, gilt, 8, 6); hull.stick(V(-4.5, 2.6, 0), V(-4.7, 3.7, 0), 0.07, 0.07, gilt0, 4); hull.oval(-4.7, 4.0, 0, 0.3, 0.38, 0.3, col('#ffdf80'), 7, 5);
    const masts = [[2.6, 6.8, 1], [0.1, 8.2, 1.14], [-2.5, 6.4, 0.86]] as const, stripe = [col('#f6e9d2'), col('#c9304f')];
    masts.forEach(([x, h, s], m) => {
      hull.stick(V(x, 0.8, 0), V(x, h, 0), 0.17, 0.08, wood1, 5); hull.oval(x, h, 0, 0.17, 0.2, 0.17, gilt, 6, 4); hull.body(8, 2, (a, k, p, c) => { const r = 0.3 + 0.14 * k; p.set(x + Math.sin(a) * r * (k < 0.4 ? 1.35 : 1), h * 0.66 + 0.25 - k * 0.4, Math.cos(a) * r * (k < 0.4 ? 1.35 : 1)); c.copy(wood0); });
      [[0.30, 0.60, 2.3], [0.63, 0.83, 1.75]].forEach(([lo, hi, w], q) => { const yl = h * lo + 0.35, yh = h * hi + 0.35, W = w * s; hull.stick(V(x + 0.1, yh, -W - 0.2), V(x + 0.1, yh, W + 0.2), 0.08, 0.08, wood0, 4); sails.grid(8, 5, (u, k, p, c) => { const z = (u - 0.5) * 2, b = Math.sin(k * Math.PI * 0.92 + 0.1) * (1 - z * z * 0.75); p.set(x + 0.2 + 1.05 * s * b, lerp(yh, yl - 0.18 * (1 - z * z) * -1, k), z * W * (0.93 + 0.1 * k)); c.copy(stripe[m === 1 ? 1 : 0]); c.multiplyScalar(0.62 + 0.45 * b); }); });
      sails.grid(7, 1, (u, k, p, c) => { p.set(x - u * 2.3, h + 0.1 - k * 0.75 * (1 - 0.35 * u) - (u > 0.99 ? 0 : 0), 0); c.copy([col('#7a5fd0'), col('#e2476f'), col('#ffc23d')][m]); if (k < 0.5 && u > 0.98) p.x += 0.55; });
    });
    sails.grid(4, 4, (u, k, p, c) => { p.set(lerp(6.4, 2.9, u), lerp(2.6, 6.1, u) - k * lerp(0.1, 3.4, u) * 0.92, 0.35 * Math.sin(k * 3) * u); c.copy(stripe[0]); });
    for (const [a, b] of [[V(6.6, 2.7, 0), V(2.6, 6.8, 0)], [V(2.6, 6.8, 0), V(0.1, 8.1, 0)], [V(0.1, 8.1, 0), V(-2.5, 6.4, 0)], [V(-2.5, 6.4, 0), V(-4.6, 2.6, 0)], [V(0.1, 6.4, 0), V(1.0, 1.4, 1.3)], [V(0.1, 6.4, 0), V(-0.9, 1.4, 1.3)], [V(2.6, 5.2, 0), V(3.2, 1.6, 1.0)]]) hull.stick(a, b, 0.035, 0.035, wood0, 3);
    const ship = new THREE.Group(), hullM = new THREE.Mesh(hull.geo(), mat.std({ vertexColors: true, roughness: 0.42, metalness: 0.18, side: THREE.DoubleSide, envMapIntensity: 1.1 }));
    const sailM = fuzz(mat.std({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }), 0.3); patch(sailM, 'sail', (s) => { s.uniforms.uTime = uTime; s.uniforms.uBass = uBass; s.vertexShader = 'uniform float uTime,uBass;\n' + s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed=position; float fl=position.y>6.0&&position.x<2.55?0.5:0.12; transformed.z+=sin(position.x*2.3+uTime*7.0+position.y)*fl*0.5; transformed.x+=0.18*uBass*sin(position.y);'); });
    ship.add(hullM, new THREE.Mesh(sails.geo(), sailM)); head.add(ship);

    // --- gold cage with a small bird that sings along
    const cage = new Build(), dome = (k: number): [number, number] => k < 0.5 ? [1.75, k * 4.4] : [1.75 * Math.cos((k - 0.5) * Math.PI), 2.2 + 1.75 * Math.sin((k - 0.5) * Math.PI)];
    for (let i = 0; i < 12; i++) { if (i === 0) continue; const a = (i / 12) * TAU, w = 0.075; cage.grid(3, 9, (u, k, p, c) => { const [r, y] = dome(k), b = u * TAU; p.set(Math.sin(a) * r + Math.cos(a) * Math.cos(b) * w, y, Math.cos(a) * r - Math.sin(a) * Math.cos(b) * w).add(V(Math.sin(a) * Math.sin(b) * w, 0, Math.cos(a) * Math.sin(b) * w)); mixc(c, gilt0, gilt, 0.6 + 0.4 * Math.sin(b)); }); }
    for (const [y, r, t] of [[0, 1.8, 0.17], [2.2, 1.78, 0.11]]) cage.grid(24, 5, (u, k, p, c) => { const a = u * TAU, b = k * TAU; p.set(Math.sin(a) * (r + Math.cos(b) * t), y + Math.sin(b) * t, Math.cos(a) * (r + Math.cos(b) * t)); mixc(c, gilt0, gilt, 0.6 + 0.4 * Math.sin(b)); });
    cage.body(20, 2, (a, k, p, c) => { p.set(Math.sin(a) * 1.75 * k, -0.05 - 0.02 * k, Math.cos(a) * 1.75 * k); c.copy(gilt0); }); cage.oval(0, 4.15, 0, 0.26, 0.34, 0.26, gilt, 8, 6); cage.stick(V(-1.5, 0.95, 0), V(1.5, 0.95, 0), 0.08, 0.08, gilt0, 5); cage.grid(12, 4, (u, k, p, c) => { const a = u * TAU, b = k * TAU; p.set(Math.sin(a) * 0.45, 4.85 + Math.cos(a) * 0.45 + Math.sin(b) * 0.09, Math.cos(b) * 0.09); c.copy(gilt); });
    const cageG = new THREE.Group(), cageM = new THREE.Mesh(cage.geo(), mat.gold({ color: '#ffffff', vertexColors: true, roughness: 0.28, side: THREE.DoubleSide })); cageM.position.y = -5.3; cageG.add(cageM); head.add(cageG);
    const birdB = new Build(), bl0 = col('#1c6f9e'), bl1 = col('#57c7d8'), chest = col('#ff9a5a');
    birdB.oval(0, 0, 0, 0.78, 0.86, 0.95, (p, c) => { mixc(c, bl0, bl1, 0.5 + 0.5 * p.y); if (p.z > 0.25 && p.y < 0.45) c.lerp(chest, clamp01((p.z - 0.25) * 3)); if (p.y < -0.7) c.copy(white); }, 12, 9); birdB.oval(0, 0.95, 0.35, 0.62, 0.6, 0.62, (p, c) => { mixc(c, bl0, bl1, 0.55 + 0.45 * p.y); if (p.z > 0.35 && p.y < 0.1) c.copy(chest); }, 12, 9);
    for (const s of [-1, 1]) { birdB.oval(s * 0.4, 1.05, 0.78, 0.17, 0.19, 0.12, col('#ffffff'), 8, 6); birdB.oval(s * 0.42, 1.05, 0.86, 0.11, 0.135, 0.08, col('#120c14'), 8, 5); birdB.oval(s * 0.78, 0, -0.15, 0.16, 0.5, 0.72, bl0, 7, 5); birdB.oval(s * 0.5, 0.78, 0.82, 0.12, 0.09, 0.05, col('#ff6f7f'), 6, 4); }
    for (let i = -1; i < 2; i++) birdB.stick(V(0, 1.45, 0.2), V(i * 0.22, 2.1 - Math.abs(i) * 0.12, -0.15), 0.08, 0.03, gilt, 4); birdB.stick(V(0, -0.2, -0.7), V(0, -0.45, -1.9), 0.3, 0.16, bl0, 5);
    const bill = (y: number, d: number) => (a: number, k: number, p: THREE.Vector3, c: C) => { const r = 0.2 * (1 - k); p.set(Math.sin(a) * r, y + d * Math.max(0, d * Math.cos(a)) * r, 0.86 + k * 0.62); mixc(c, col('#e88a12'), gilt, k); };
    birdB.body(6, 3, bill(0.94, 1)); const jawB = new Build(); jawB.body(6, 3, (a, k, p, c) => { bill(0, -1)(a, k, p, c); p.z -= 0.86; });
    const birdM = mat.std({ vertexColors: true, roughness: 0.5, side: THREE.DoubleSide }), bird = new THREE.Mesh(birdB.geo(), birdM), beak = new THREE.Mesh(jawB.geo(), birdM); beak.position.set(0, 0.92, 0.86); bird.add(beak); bird.scale.setScalar(0.92); cageM.add(bird);

    // --- the wink: thin gold shades
    const specs = new THREE.Group(), rim = new Build(), lensB = new Build(), gx = 3.2, shape = (a: number, r: number): [number, number] => { const e = 1 + 0.06 * Math.cos(a * 2 + 0.3) - 0.04 * Math.cos(a * 3); return [Math.cos(a) * r * 1.12 * e, Math.sin(a) * r * 0.98 * e - 0.15]; };
    const bowZ = (x: number) => -0.045 * x * x;
    for (const s of [-1, 1]) {
      rim.grid(6, 44, (u, k, p, c) => { const a = k * TAU, w = u * TAU, [x, y] = shape(a, 2.25 + Math.cos(w) * 0.105); const X = s * (gx + x); p.set(X, y, bowZ(X) + Math.sin(w) * 0.105 + 0.5); mixc(c, gilt0, gilt, 0.7 + 0.3 * Math.cos(w)); });
      rim.stick(V(s * 5.75, 0.55, bowZ(5.75) + 0.5), V(s * 7.7, 0.75, -2.2), 0.13, 0.1, gilt, 6); rim.stick(V(s * 7.7, 0.75, -2.2), V(s * 8.2, 0.4, -7), 0.1, 0.1, gilt, 5); rim.oval(s * 5.85, 0.6, bowZ(5.8) + 0.55, 0.24, 0.24, 0.2, white, 7, 5);
      lensB.body(30, 4, (a, k, p, c) => { const [x, y] = shape(a, 2.25 * k), X = s * (gx + x); p.set(X, y, bowZ(X) + 0.5 + 0.12 * (1 - k * k)); mixc(c, col('#ff9a8a'), col('#5a2a8a'), 0.5 + y * 0.22); });
    }
    rim.grid(5, 12, (u, k, p, c) => { const w = u * TAU, x = (k - 0.5) * 2 * 0.95; p.set(x, 0.62 + 0.32 * (1 - x * x) + Math.cos(w) * 0.1, 0.55 + Math.sin(w) * 0.1); c.copy(gilt); });
    const lensM = new THREE.Mesh(lensB.geo(), mat.glass('#ffffff', { vertexColors: true, opacity: 0.42, rim: 0.35, side: THREE.DoubleSide, envMapIntensity: 1.5 })); lensM.renderOrder = 20; specs.add(new THREE.Mesh(rim.geo(), mat.gold({ color: '#ffffff', vertexColors: true, side: THREE.DoubleSide })), lensM); head.add(specs);

    // --- velvet coat collar with gold embroidery, lace jabot, brooch
    const gold2 = canvasTexture(1024, 256, (c, w, h) => {
      c.fillStyle = '#1b2a6b'; c.fillRect(0, 0, w, h); const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(0,0,20,0.6)'); g.addColorStop(0.5, 'rgba(0,0,20,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h); c.lineCap = 'round';
      const line = (f: () => void, wd: number) => { for (const [k, s] of [[1.7, '#5a3408'], [1, '#d99a2e'], [0.4, '#ffe9a8']] as const) { c.lineWidth = wd * k; c.strokeStyle = s; c.beginPath(); f(); c.stroke(); } };
      const leafy = (x: number, y: number, a: number, l: number) => { c.save(); c.translate(x, y); c.rotate(a); for (const [k, s] of [[1.18, '#5a3408'], [1, '#e0a63a'], [0.5, '#ffe6a0']] as const) { c.fillStyle = s; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(l * 0.5, -l * 0.34 * k, l * (0.9 + 0.1 * k), 0); c.quadraticCurveTo(l * 0.5, l * 0.34 * k, 0, 0); c.fill(); } c.restore(); };
      for (let i = 0; i < 8; i++) { const x = i * 128 + 64, m = i < 4 ? 1 : -1, y = 176;
        line(() => { for (let q = 0; q <= 40; q++) { const th = q * 0.24, r = 46 - q * 1.02; const X = x + m * (Math.cos(th) * r - 10), Y = y + Math.sin(th) * r * 0.9; q ? c.lineTo(X, Y) : c.moveTo(X, Y); } }, 5); line(() => { c.moveTo(x - 64, 214); c.bezierCurveTo(x - 30, 236, x + 20, 190, x + 64, 214); }, 4);
        for (let q = 0; q < 9; q++) { const th = q * 0.72, r = 45 - q * 2.4; leafy(x + m * (Math.cos(th) * r - 10), y + Math.sin(th) * r * 0.9, (m > 0 ? 0 : Math.PI) + m * th + (q % 2 ? 0.5 : -0.5), 25 - q); }
        for (let q = 0; q < 6; q++) leafy(x - 10 * m, y, q * 1.05, 13); c.fillStyle = '#fff6ea'; for (const [X, Y, r] of [[x - 10 * m, y, 6], [x - 60, 120, 4.5], [x, 100, 3.5]]) { c.beginPath(); c.arc(X, Y, r, 0, TAU); c.fill(); }
        leafy(x, 118, -1.57, 20); leafy(x - 60, 138, -1.2, 18); leafy(x - 60, 138, -1.95, 18); }
      line(() => { c.moveTo(0, 246); c.lineTo(w, 246); }, 7); for (let i = 0; i < 64; i++) { c.fillStyle = '#ffe9a8'; c.beginPath(); c.arc(i * 16 + 8, 246, 3, 0, TAU); c.fill(); }
    });
    const coat = new Build();
    coat.grid(100, 14, (u, k, p, c) => { const s = u * 2 - 1, a = Math.PI - s * 2.72, up = clamp01(k / 0.2), q = clamp01((k - 0.2) / 0.8), r = lerp(8.4, 7.1, up) + 12.4 * Math.pow(q, 0.8), f = 0.35 * q * Math.sin(s * 26); p.set(Math.sin(a) * (r + f) * 1.12, lerp(-9.6, -14.6, up) + (1 - up) * -1.6 * Math.max(0, Math.cos(a)) - 8.5 * Math.pow(q, 1.45), -4.6 + Math.cos(a) * ((r + f) * (0.8 - 0.1 * q))); c.setScalar(0.85 + 0.3 * f); });
    for (let i = 0; i < coat.uv.length; i += 2) { coat.uv[i] *= 3; const k = coat.uv[i + 1]; coat.uv[i + 1] = k < 0.2 ? 0.02 + k * 2.2 : 1 - (k - 0.2) * 1.23; }
    gold2.wrapS = THREE.RepeatWrapping; const coatM = new THREE.Mesh(coat.geo(), mat.velvet('#ffffff', { map: gold2, bumpMap: gold2, bumpScale: 2.2, vertexColors: true, roughness: 0.6, metalness: 0.15 })); torso.add(coatM);
    const lace = canvasTexture(512, 256, (c) => {
      c.clearRect(0, 0, 512, 256); c.fillStyle = '#fffaf0'; c.fillRect(0, 0, 512, 206); for (let i = 0; i < 17; i++) { c.beginPath(); c.arc(16 + i * 32, 206, 20, 0, TAU); c.fill(); } c.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < 16; i++) { const x = 16 + i * 32; for (let q = 0; q < 6; q++) { c.beginPath(); c.ellipse(x + Math.cos(q * 1.05) * 8, 200 + Math.sin(q * 1.05) * 8, 4.2, 2.4, q * 1.05, 0, TAU); c.fill(); } for (let q = 0; q < 3; q++) { c.beginPath(); c.arc(x + 16, 176 - q * 15, 3.8 - q * 0.7, 0, TAU); c.fill(); } c.beginPath(); c.arc(x, 162, 3, 0, TAU); c.fill(); }
      c.globalCompositeOperation = 'source-atop'; for (let x = 0; x < 512; x += 3) { c.fillStyle = `rgba(120,96,110,${0.10 + 0.1 * Math.sin(x * 0.14) + 0.05 * Math.sin(x * 0.4)})`; c.fillRect(x, 0, 3, 256); }
    });
    const jabot = new Build();
    [[8.4, 9.2, -20.6, 6.0], [7.2, 7.6, -18.9, 7.4], [6.0, 6.0, -17.2, 8.5], [4.6, 4.2, -15.7, 9.2]].forEach(([w, h, y, z], n) => jabot.grid(26, 6, (u, k, p, c) => { const s = u * 2 - 1, f = Math.sin(s * 13 + n * 1.3); p.set(s * w * (0.36 + 0.55 * k) * (1 + 0.05 * f * k), y + 1.4 - h * k - 0.6 * k * s * s, z + 0.95 * k * f + 1.0 * Math.sin(k * 2.6) - 1.5 * s * s); c.setScalar(0.74 + 0.22 * f * k + 0.1 * k); if (k < 0.2) c.multiplyScalar(0.8); }));
    for (let i = 1; i < jabot.uv.length; i += 2) jabot.uv[i] = 1 - jabot.uv[i];
    torso.add(new THREE.Mesh(jabot.geo(), mat.std({ map: lace, alphaTest: 0.5, vertexColors: true, side: THREE.DoubleSide, roughness: 0.92 })));
    const broo = new Build(); broo.grid(24, 6, (u, k, p, c) => { const a = u * TAU, b = k * TAU; p.set(Math.sin(a) * (1.15 + Math.cos(b) * 0.26), -14.9 + Math.cos(a) * (1.4 + Math.cos(b) * 0.26), 10.6 + Math.sin(b) * 0.26); mixc(c, gilt0, gilt, 0.6 + 0.4 * Math.cos(b)); }); broo.oval(0, -14.9, 10.55, 1.0, 1.25, 0.5, (p, c) => { mixc(c, col('#4b1f8a'), col('#c69bff'), 0.4 + 0.5 * p.y + 0.3 * p.x); }, 14, 9);
    for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; broo.oval(Math.sin(a) * 1.55, -14.9 + Math.cos(a) * 1.85, 10.6, 0.26, 0.26, 0.26, white, 7, 5); } torso.add(new THREE.Mesh(broo.geo(), mat.std({ vertexColors: true, roughness: 0.16, metalness: 0.3, side: THREE.DoubleSide, envMapIntensity: 1.5 })));

    // --- folding fan: stored folded out in the vertex shader
    const fanT = canvasTexture(512, 256, (c) => {
      c.clearRect(0, 0, 512, 256); for (let i = 0; i < 16; i++) { c.fillStyle = i % 2 ? '#e2b04a' : '#fff2d8'; c.fillRect(i * 32 + 9, 118, 14, 138); }
      const g = c.createLinearGradient(0, 20, 0, 150); g.addColorStop(0, '#f7c8d8'); g.addColorStop(0.5, '#fff1e2'); g.addColorStop(1, '#cdbcf0'); c.fillStyle = g; c.fillRect(0, 22, 512, 124); for (let i = 0; i < 32; i++) { c.fillStyle = '#fffaf0'; c.beginPath(); c.arc(i * 16 + 8, 22, 10, 0, TAU); c.fill(); }
      c.strokeStyle = '#c8922c'; c.lineWidth = 4; for (const y of [34, 144]) { c.beginPath(); c.moveTo(0, y); c.lineTo(512, y); c.stroke(); }
      for (let i = 0; i < 9; i++) { const x = 28 + i * 57, y = 88 + Math.sin(i * 1.4) * 20; c.strokeStyle = '#5b8a5c'; c.lineWidth = 3; c.beginPath(); c.moveTo(x - 30, 92); c.quadraticCurveTo(x - 8, y + 24, x, y); c.stroke(); for (let q = 0; q < 3; q++) { c.fillStyle = '#7fae78'; c.beginPath(); c.ellipse(x - 24 + q * 10, y + 14 - q * 5, 8, 4, q - 0.6, 0, TAU); c.fill(); } for (let q = 7; q >= 0; q--) { c.fillStyle = q % 2 ? '#e0587c' : '#ff9ab0'; c.beginPath(); c.arc(x + Math.cos(q * 2.4) * q * 1.1, y + Math.sin(q * 2.4) * q * 1.1, 4 + q * 0.9, 0, TAU); c.fill(); } }
      for (let i = 0; i < 32; i++) { c.fillStyle = i % 2 ? 'rgba(80,40,80,0.20)' : 'rgba(255,255,255,0.12)'; c.globalCompositeOperation = 'source-atop'; c.fillRect(i * 16, 0, 16, 256); }
    });
    const fanB = new Build(); fanB.grid(32, 5, (u, k, p, c) => { const s = u * 2 - 1, a = s * 1.2, r = 1 + k * 9.2; p.set(Math.sin(a) * r, Math.cos(a) * r, (Math.round(u * 32) % 2 ? 0.22 : -0.22) * (0.4 + k)); c.setScalar(1); });
    const uOpen = { value: 0 }, fanM = mat.std({ map: fanT, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.7 }); patch(fanM, 'fan', (s) => { s.uniforms.uOpen = uOpen; s.vertexShader = 'uniform float uOpen;\n' + s.vertexShader.replace('#include <begin_vertex>', 'float fr=length(position.xy), fa=atan(position.x,position.y)*uOpen; vec3 transformed=vec3(sin(fa)*fr,cos(fa)*fr,position.z*(1.6-0.6*uOpen));'); });
    const fan = new THREE.Mesh(fanB.geo(), fanM); fan.frustumCulled = false; torso.add(fan);

    // --- petals, confetti, notes, powder
    const bits = canvasTexture(384, 256, (c) => {
      const cell = (i: number, f: () => void) => { c.save(); c.translate((i % 3) * 128 + 64, Math.floor(i / 3) * 128 + 64); f(); c.restore(); };
      cell(0, () => { const g = c.createLinearGradient(0, 50, 0, -50); g.addColorStop(0, '#fff0e6'); g.addColorStop(0.35, '#ff8fab'); g.addColorStop(1, '#d63a68'); c.fillStyle = g; c.beginPath(); c.moveTo(0, 52); c.bezierCurveTo(-60, 20, -56, -50, -14, -50); c.quadraticCurveTo(0, -38, 14, -50); c.bezierCurveTo(56, -50, 60, 20, 0, 52); c.fill(); });
      cell(1, () => { c.fillStyle = '#fff'; c.fillRect(-20, -34, 40, 68); }); cell(2, () => { c.strokeStyle = '#fff'; c.lineWidth = 11; c.lineCap = 'round'; c.beginPath(); for (let i = 0; i <= 40; i++) { const y = -50 + i * 2.5, x = Math.sin(i * 0.5) * 20; i ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke(); });
      const note = (x: number) => { c.save(); c.translate(x, 30); c.rotate(-0.35); c.beginPath(); c.ellipse(0, 0, 17, 12, 0, 0, TAU); c.fill(); c.restore(); c.fillRect(x + 9, -40, 6, 68); };
      cell(3, () => { c.fillStyle = '#fff'; note(-8); c.beginPath(); c.moveTo(1, -40); c.quadraticCurveTo(12, -20, 30, -12); c.quadraticCurveTo(26, 0, 22, 6); c.quadraticCurveTo(22, -10, 1, -18); c.fill(); }); cell(4, () => { c.fillStyle = '#fff'; note(-30); note(18); c.beginPath(); c.moveTo(-21, -44); c.lineTo(33, -52); c.lineTo(33, -34); c.lineTo(-21, -26); c.fill(); });
      cell(5, () => { for (let i = 0; i < 24; i++) { const a = rnd() * TAU, d = Math.sqrt(rnd()) * 34, x = Math.cos(a) * d, y = Math.sin(a) * d, r = between(12, 26), g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, 'rgba(255,255,255,0.3)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); } });
    });
    const party = new Particles({ max: Math.round(190 * detail), map: bits, cols: 3, rows: 2, fadeIn: 0.03, fadeOut: 0.3, update: (p, dt) => { if (p.frame < 3 && p.y < 11 && p.y > -10 && Math.abs(p.x) < 10) p.x += (p.x < 0 ? -1 : 1) * 34 * dt; } }); air.add(party.mesh);

    // --- paint: round rouge, a heart-shaped beauty mark, gold leaf by the eyes
    const paint = new FacePaint(`vec3 extra(vec3 col, vec3 skin, vec2 uv, vec4 make, vec3 n, float amount){ float g=texture2D(tFx,uv).b; vec2 q=uv*170.0; float tw=fract(sin(dot(floor(q),vec2(12.9898,78.233)))*43758.5453);
      float sp=pow(max(0.0,sin(tw*40.0+uTime*(1.5+tw*2.0)+n.x*9.0)),12.0); col+=vec3(1.0,0.86,0.5)*sp*g*0.75*amount; return col; }`);
    paint.shadeTop(0.2, 0.95); const mk = paint.make;
    for (const [i, s] of [[425, 1], [205, -1]] as const) { const [x, y] = paint.at(i), p = new Path2D(), q = new Path2D(); p.ellipse(x + s * 30, y - 34, 62, 60, 0, 0, TAU); paint.soft(mk, p, 'rgba(222,58,88,0.40)', 16); q.ellipse(x + s * 22, y - 52, 20, 14, s * -0.4, 0, TAU); paint.soft(mk, q, 'rgba(255,214,206,0.30)', 9); }
    { const [x, y] = paint.at(50), p = new Path2D(), s = 13, X = x + 42, Y = y - 62; p.moveTo(X, Y + s); p.bezierCurveTo(X - s * 1.7, Y - s * 0.1, X - s * 0.9, Y - s * 1.25, X, Y - s * 0.4); p.bezierCurveTo(X + s * 0.9, Y - s * 1.25, X + s * 1.7, Y - s * 0.1, X, Y + s); paint.soft(mk, p, 'rgba(28,12,18,0.95)', 0.8); }
    for (const [e, s] of [[EYE_L, 1], [EYE_R, -1]] as const) {
      const [ox, oy] = paint.at(s > 0 ? 263 : 33); paint.soft(mk, paint.path(e, { grow: 1.36, dy: -3 }), 'rgba(196,128,150,0.30)', 10);
      const glint = new Path2D(); for (let i = 0; i < 46; i++) { const a = -s * between(-0.9, 1.1) + (s > 0 ? 0 : Math.PI), d = Math.pow(rnd(), 1.5) * 78, x = ox + s * 10 + Math.cos(a) * d, y = oy + Math.sin(a) * d * 0.8 - 6, r = between(3, 10) * (1 - d / 120), p = new Path2D(); for (let q = 0; q < 5; q++) { const b = (q / 5) * TAU + rnd(), R2 = r * between(0.55, 1.2); q ? p.lineTo(x + Math.cos(b) * R2, y + Math.sin(b) * R2 * 0.8) : p.moveTo(x + Math.cos(b) * R2, y + Math.sin(b) * R2 * 0.8); } p.closePath(); mk.fillStyle = ['#f3bf4a', '#ffd976', '#d9982a'][i % 3]; mk.globalAlpha = 0.92; mk.fill(p); mk.globalAlpha = 1; glint.addPath(p); }
      paint.soft(paint.fx, glint, 'rgb(0,0,150)', 2);
    }

    // --- gold frame in relief, canvas grain, varnish
    const N = 128, relief = canvasTexture(N * 2, N * 2, (c) => {
      const src = document.createElement('canvas'); src.width = src.height = N * 2; const h = src.getContext('2d', { willReadFrequently: true })!; h.fillStyle = '#000'; h.fillRect(0, 0, N * 2, N * 2); h.lineCap = 'round'; h.scale(N / 256, N / 256);
      const cord = (f: () => void, w: number, top = 200) => { for (let q = 0; q < 6; q++) { const g = Math.round(top * Math.sqrt((q + 1) / 6)); h.lineWidth = w * (1 - q / 6.5); h.strokeStyle = `rgb(${g},${g},${g})`; h.beginPath(); f(); h.stroke(); } };
      const lobe = (x: number, y: number, a: number, l: number, w: number, top = 215) => { h.save(); h.translate(x, y); h.rotate(a); for (let q = 0; q < 6; q++) { const g = Math.round(top * Math.sqrt((q + 1) / 6)), k = 1 - q / 6.5; h.fillStyle = `rgb(${g},${g},${g})`; h.beginPath(); h.moveTo(l * 0.1 * q * 0.3, 0); h.bezierCurveTo(l * 0.3, -w * k, l * 0.75, -w * k, l * (0.55 + 0.45 * k), 0); h.bezierCurveTo(l * 0.75, w * k, l * 0.3, w * k, 0, 0); h.fill(); } h.restore(); };
      // upper half: a running scroll with acanthus leaves, repeats every 256
      for (const o of [-256, 0, 256, 512]) for (const [x, m] of [[o + 64, 1], [o + 192, -1]] as const) { const y = 128; cord(() => { for (let q = 0; q <= 44; q++) { const th = -2.4 + q * 0.2, r = 62 - q * 1.15, X = x + Math.cos(th) * r, Y = y + m * Math.sin(th) * r; q ? h.lineTo(X, Y) : h.moveTo(X, Y); } }, 20); for (let q = 0; q < 7; q++) { const th = -2.2 + q * 0.62, r = 60 - q * 3; lobe(x + Math.cos(th) * r, y + m * Math.sin(th) * r, m * (th + 0.35), 44 - q * 3, 13); } lobe(x, y, 0.4, 16, 12, 255); lobe(x, y, 3.5, 16, 12, 255); }
      // lower left: a corner shell, symmetrical about its diagonal
      h.save(); h.beginPath(); h.rect(0, 256, 256, 256); h.clip(); for (let q = 0; q < 9; q++) { const a = (q / 8) * (Math.PI / 2); lobe(26 + Math.cos(a) * 24, 282 + Math.sin(a) * 24, a, 168 - 46 * Math.abs(Math.sin(a * 2 - Math.PI / 2 + Math.PI / 2 - Math.PI / 2)), 25, 235); } for (let q = 0; q < 6; q++) { lobe(120 + q * 16, 300, -0.5 + q * 0.12, 46 - q * 3, 14, 200); lobe(44, 376 + q * 16, 2.07 - q * 0.12, 46 - q * 3, 14, 200); } for (let q = 7; q > 0; q--) { const g = 255 - q * 14; h.fillStyle = `rgb(${g},${g},${g})`; h.beginPath(); h.arc(44, 300, 6 * q, 0, TAU); h.fill(); } h.restore();
      const S2 = N * 2, d = h.getImageData(0, 0, S2, S2).data, out = c.createImageData(S2, S2), O = out.data, m = S2 - 1;
      for (let y = 0; y < S2; y++) { const r0 = y * S2, up = ((y - 1) & m) * S2, dn = ((y + 1) & m) * S2; for (let x = 0; x < S2; x++) { const o = (r0 + x) * 4; O[o] = 128 + (d[(r0 + ((x - 1) & m)) * 4] - d[(r0 + ((x + 1) & m)) * 4]) * 0.55; O[o + 1] = 128 + (d[(up + x) * 4] - d[(dn + x) * 4]) * 0.55; O[o + 2] = d[o]; O[o + 3] = 255; } }
      c.putImageData(out, 0, 0);
    }, { linear: true });
    relief.wrapS = THREE.RepeatWrapping;
    const frame = new Overlay(`vec2 e=vec2(min(uv.x,1.0-uv.x)*uAspect,min(uv.y,1.0-uv.y)); float fw=0.040*min(1.0,0.4+uAspect); float slide=(1.0-smoothstep(0.0,1.0,uAmount))*fw*2.6;
      vec2 sgn=vec2(uv.x<0.5?-1.0:1.0,uv.y<0.5?-1.0:1.0); e+=slide; bool side=e.x<e.y; float d=(side?e.x:e.y)/fw; float s=(side?(uv.y-0.5):(uv.x-0.5)*uAspect)/fw*0.5;
      // the painting: canvas weave, brush streaks, varnish
      vec2 r0=(p-vec2(0.0,uFaceR*0.75))/vec2(uFaceR*2.0,uFaceR*3.5); float far=smoothstep(0.78,1.7,length(r0)); col=vec3(0.085,0.042,0.018); a=far*0.74*uSolo*uAmount;
      vec2 w=uv*vec2(uAspect,1.0)*1150.0; float weave=(sin(w.x)*sin(w.y)); float st=noise(vec2(p.x*46.0+p.y*20.0,p.y*170.0-p.x*30.0))-0.5; float t=weave*0.03+st*0.12; vec3 tc=t>0.0?vec3(1.0,0.93,0.76):vec3(0.10,0.05,0.02); float ta=abs(t)*uAmount; col=mix(col,tc,ta/(a+ta+0.001)); a=a+ta*(1.0-a);
      float sheen=exp(-pow((uv.x*0.8+(1.0-uv.y)*1.15-0.42-0.03*sin(uTime*0.4))*3.4,2.0))*0.12*uAmount; col=mix(col,vec3(1.0,0.88,0.60),sheen/(a+sheen+0.001)); a=a+sheen*(1.0-a);
      // shadow of the frame on the painting
      float sh=smoothstep(2.1,1.0,d)*0.55*uAmount; col=mix(col,vec3(0.03,0.015,0.0),sh/(a+sh+0.001)); a=max(a,sh);
      vec3 rel=vec3(0.5,0.5,0.0); float body=step(d,1.0)*step(0.0,d); float prof=0.0,slope=0.0;
      if(d<1.0){ rel=texture2D(tRel,vec2(s,1.0-0.5*clamp(0.02+d*0.96,0.0,1.0))).rgb; slope=cos(d*3.1416)*0.55+(d>0.84?-1.3:0.0)+(d<0.10?1.2:0.0)+(abs(d-0.80)<0.03?0.9:0.0); prof=sin(d*3.1416)*0.5; }
      vec2 n2=(rel.xy-0.5)*2.0; vec2 nn=side?vec2(-sgn.x*(n2.y+slope),n2.x):vec2(n2.x,-sgn.y*(n2.y+slope)); float ht=rel.z*0.7+prof*0.5;
      vec2 cq=e/(fw*2.35); if(cq.x<1.0&&cq.y<1.0){ vec3 r2=texture2D(tRel,vec2(cq.x*0.5,0.5-cq.y*0.5)).rgb; if(r2.z>0.06){ body=1.0; n2=(r2.xy-0.5)*2.0; nn=vec2(-sgn.x*n2.x,-sgn.y*n2.y)*vec2(-1.0,-1.0)*vec2(-1.0,-1.0); ht=0.25+r2.z; } }
      if(body>0.5){ vec3 nrm=normalize(vec3(nn*1.5,1.0)); vec3 l=normalize(vec3(-0.55+0.12*sin(uTime*0.5),0.70,0.62)); float df=max(0.0,dot(nrm,l)); float spc=pow(max(0.0,dot(nrm,normalize(l+vec3(0.0,0.0,1.0)))),26.0);
        vec3 g=mix(vec3(0.13,0.055,0.012),vec3(0.80,0.52,0.17),df*(0.35+0.75*ht)); g+=vec3(1.0,0.83,0.48)*spc*(0.62+0.25*uBeat); g*=0.80+0.20*noise(uv*vec2(uAspect,1.0)*90.0); g=mix(g,vec3(0.20,0.07,0.03),0.35*smoothstep(0.35,0.0,ht));
        col=g; a=1.0; }`, { uniforms: { tRel: { value: relief }, uSolo: { value: 1 } }, head: 'uniform sampler2D tRel; uniform float uSolo;' });

    // --- life
    const v = V(), P = V(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), E = new THREE.Euler();
    const sway = new Wobble(0.85, 0.13, 1.5), swing = new Wobble(1.7, 0.2, 1), stretch = new Spring(1, 2.6, 0.28), rock = new Spring(0, 1.7, 0.18), drop = new Spring(0, 3.1, 0.42), fanS = new Spring(0, 2.6, 0.45), hop = new Spring(0, 4, 0.25), curl = new Spring(0, 3.2, 0.2);
    let tall = -1, shades = 0, hold = 0, fanT0 = 0, volley = -1, shot = 0, lastBeat = 0, sing = 0, noteT = 0;
    const lean = tower.uLean.value;
    /** Same rule as BEND; also gives the tilt there. */
    const bend = (x: number, y: number, z: number, o: THREE.Vector3, q?: THREE.Quaternion) => { const h = Math.max(0, (y - Y0) / TALL), u = tower.uTall.value, L = TALL * u, k = Math.pow(h, 1.7); o.set(x + lean.x * L * k, (y > Y0 ? Y0 + (y - Y0) * u : y) - 0.5 * lean.lengthSq() * L * k * h, z + lean.y * L * k); if (q) { const a = 1.7 * Math.pow(h, 0.7); q.setFromEuler(E.set(Math.atan(lean.y * a), 0, -Math.atan(lean.x * a))); } return o; };
    const CONF = [[1, 0.78, 0.25], [0.82, 0.72, 1], [1, 0.62, 0.7], [0.62, 0.88, 0.95], [1, 0.97, 0.9]];
    return {
      head, torso, air, paint, overlays: [frame],
      grade: { exposure: 0.88, contrast: 1.16, saturation: 0.94, shadows: '#24130a', highlights: '#ffe4b0', toning: 0.36, vignette: 0.9, vignetteColor: '#120a05', bloom: 0.12 },
      update(f, dt, t, reveal, beat) {
        const e = f.expr, up = pop(reveal, 0.05, 0.7, 1.6); uTime.value = t; uR.value = reveal;
        // the stage softens the vignette when several people share the picture: then the dark background goes, so that nobody vanishes
        frame.material.uniforms.uSolo.value = clamp01((paint.material.uniforms.uVignette.value / 0.9 - 0.64) / 0.3);
        const onBeat = Math.floor(beat.pos) !== lastBeat; lastBeat = Math.floor(beat.pos);
        // as tall as the picture allows: the ship has to stay in view
        const asp = frame.material.uniforms.uAspect.value as number, room = -f.pos.z * (asp > 1 ? 0.345 : 0.613) * 0.91 - f.pos.y, want = clamp((room - 21.2) / TALL, 0.55, 1.4); tall = tall < 0 ? want : damp(tall, want, 1.1, dt);
        tower.uTall.value = Math.max(0.02, tall * up * stretch.step(1 + e.browUp * 0.13 + e.eyesWide * 0.05, dt) * (1 + beat.pulse * 0.018));
        sway.step(f, dt); swing.step(f, dt); lean.set(clamp(-sway.rz * 1.25 + Math.sin(beat.pos * Math.PI * 0.5) * 0.045, -0.5, 0.5), clamp(sway.rx * 0.9, -0.4, 0.45));
        uBass.value = Math.max(0, hop.step(0, dt)); if (onBeat && lastBeat % 2 === 0) hop.kick(17); else if (onBeat) hop.kick(8);
        hairMesh.visible = pearlMesh.visible = trimM.visible = reveal > 0.03; const cap = lerp(0.6, 1, pop(reveal, 0.02, 0.28, 1.2)); hairMesh.scale.setScalar(cap); pearlMesh.scale.setScalar(cap); trimM.scale.setScalar(cap);
        if (onBeat) curl.kick(0.9); const cu = curl.step(0, dt), cs = pop(reveal, 0.3, 0.5, 1.8); curls.forEach((m, i) => { const s = i ? -1 : 1; m.scale.set(s * Math.max(0.001, cs), Math.max(0.001, cs * (1 + cu * 0.9)), Math.max(0.001, cs)); m.rotation.set(clamp(swing.rx * 1.2, -0.5, 0.5), 0, clamp(swing.rz * 1.25 + Math.sin(beat.pos * Math.PI + i) * 0.05 + s * 0.05, -0.7, 0.7)); });

        // the ship rides the waves; its guns answer an open mouth
        if (f.on.mouthOpen && reveal > 0.9) { volley = 0; shot = 0; }
        const rk = rock.step(0, dt), ss = pop(reveal, 0.42, 0.45, 2) * clamp(0.75 + tall * 0.25, 0.8, 1.05); bend(0.2, 24.2, -0.6, ship.position, ship.quaternion); ship.scale.setScalar(Math.max(0.001, ss)); ship.visible = reveal > 0.4;
        ship.position.y += 0.35 * Math.sin(t * 1.9) + 0.25; Q.setFromEuler(E.set(Math.sin(t * 1.5) * 0.06 + rk * 0.35, -0.62, Math.sin(t * 1.9 + 1) * 0.10 + lean.x * -0.35 + rk * 0.2, 'YXZ')); ship.quaternion.multiply(Q);
        if (volley >= 0) { volley += dt; while (shot < guns.length && volley > shot * 0.075) {
          P.copy(guns[(shot * 3) % 8]); const s = P.z > 0 ? 1 : -1; v.set(0.15, 0.55, s).applyQuaternion(ship.quaternion).applyQuaternion(f.quat); P.multiplyScalar(ss).applyQuaternion(ship.quaternion).add(ship.position).applyQuaternion(f.quat); rock.kick(-s * 2.2); shot++;
          v.x += (shot % 2 ? 1 : -1) * 0.75; v.y = Math.max(0.35, v.y); v.z *= 0.35;
          for (let i = 0; i < 3; i++) party.emit({ x: P.x, y: P.y, z: P.z, vx: v.x * between(8, 20), vy: v.y * between(6, 16), vz: v.z * 12, drag: 2.5, gravity: -4, life: between(0.6, 1.1), frame: 5, s0: 1, s1: between(3.4, 5), r: 0.96, g: 0.92, b: 0.86, a: 0.75, rot: rnd() * 6 });
          for (let i = 0, n = Math.round(17 * detail); i < n; i++) { const c = CONF[Math.floor(rnd() * 5)], pet = rnd() < 0.42; party.emit({ x: P.x, y: P.y, z: P.z, vx: v.x * between(18, 52) + between(-10, 10), vy: v.y * between(20, 48) + between(0, 10), vz: v.z * 20 + between(-9, 9), drag: 1.5, gravity: 34, sway: 7, life: between(1.7, 3), frame: pet ? 0 : rnd() < 0.8 ? 1 : 2, s0: pet ? between(1.6, 2.9) : between(1, 1.9), s1: pet ? 1.8 : 1.2, r: pet ? 1 : c[0], g: pet ? 1 : c[1], b: pet ? 1 : c[2], rot: rnd() * 6, vr: between(-6, 6), tumble: 0.85 }); }
        } if (shot >= guns.length) volley = -1; }

        // the bird sings while the mouth is open
        sing = damp(sing, clamp01(e.mouthOpen * 1.4), 12, dt); bend(-9.6, 19.4, 5.2, cageG.position, Q2); cageG.scale.setScalar(pop(reveal, 0.35, 0.45, 1.8)); cageG.visible = reveal > 0.34; cageG.rotation.set(clamp(swing.rx * 1.1, -0.6, 0.6), 0.35, clamp(swing.rz * 1.2 + Math.sin(beat.pos * Math.PI) * 0.08, -0.7, 0.7));
        const trill = Math.abs(Math.sin(t * 21)) * sing; bird.position.set(Math.sin(beat.pos * Math.PI) * 0.35, 1.72 + beat.pulse * 0.12 + trill * 0.1, 0.05); bird.scale.set(0.92 + trill * 0.05, 0.92 - trill * 0.03 + sing * 0.06, 0.92); bird.rotation.set(-0.38 * sing, 0.25 * Math.sin(beat.pos * Math.PI * 0.5) * (1 - sing * 0.6), 0); beak.rotation.x = 0.06 + sing * 0.35 + trill * 0.45;
        noteT -= dt; if (sing > 0.45 && noteT < 0 && reveal > 0.9) { noteT = 0.17; const c = CONF[Math.floor(rnd() * 3)]; P.copy(cageG.position).applyQuaternion(f.quat); party.emit({ x: P.x - 1, y: P.y - 2.6, z: P.z + 2.2, vx: between(-9, -3), vy: between(7, 12), vz: 2, drag: 0.7, sway: 5, life: 1.7, frame: rnd() < 0.5 ? 3 : 4, s0: 1.1, s1: 2.3, r: c[0], g: c[1], b: c[2], rot: between(-0.3, 0.3) }); }

        // shades: perched in the hair, they drop on the beat when the person smiles
        hold = e.smile > 0.5 ? 1.5 : hold - dt; if (onBeat) shades = hold > 0 ? 1 : 0; const dr = drop.step(shades, dt), dk = clamp01(dr); mark(f, v, 6); bend(0, 12.4, 8.4, P); const over = dr > 1 ? (dr - 1) * 3 : 0;
        specs.position.set(lerp(P.x, v.x, dk), lerp(P.y, v.y + 0.1, dk * dk) - over, lerp(P.z + 0.4, v.z + 0.15, dk) + Math.sin(dk * Math.PI) * 2.2); specs.rotation.set(lerp(-0.62, 0.02, dk) + Math.sin(dk * Math.PI) * -0.5, 0, lerp(0.09, 0, dk)); specs.scale.setScalar(pop(reveal, 0.55, 0.4)); specs.scale.z *= lerp(0.3, 1, dk); specs.visible = reveal > 0.54;

        // the coat, the fan
        const pt = pop(reveal, 0.12, 0.5, 0.9); torso.children.forEach((m) => { if (m !== fan) { m.visible = reveal > 0.15; m.scale.set(lerp(0.6, 1, pt), pt, lerp(0.6, 1, pt)); m.position.y = -12 * (1 - pt); } });
        fanT0 = e.kiss > 0.42 || f.on.wink ? 1.7 : fanT0 - dt; const fo = clamp(fanS.step(fanT0 > 0 && reveal > 0.8 ? 1 : 0, dt), 0, 1.25); fan.visible = fo > 0.02; uOpen.value = clamp01(fo * 1.3 - 0.25) * (0.94 + 0.06 * Math.sin(t * 17)); fan.position.set(12.6, -26 + 12.5 * smooth01(fo * 1.4), 7.5); fan.rotation.set(-0.12 + Math.sin(t * 13) * 0.16 * fo, -0.42 + Math.sin(t * 13 + 0.6) * 0.14 * fo, -0.16 + Math.sin(t * 6.5) * 0.05); fan.scale.setScalar(0.98);

        // powder shaken out by quick moves and heavy beats, a few petals always
        const shake = Math.min(1, Math.abs(sway.rz) * 1.6 + Math.abs(sway.rx)); party.stream((shake > 0.25 ? 26 * shake : 0.8) * detail, dt, () => { const a = between(-1.6, 1.6); onTower(a, between(0.1, 0.8), P, 1); bend(P.x, P.y, P.z, P).applyQuaternion(f.quat); return { x: P.x, y: P.y, z: P.z, vx: Math.sin(a) * 4, vy: -1, vz: 1, drag: 1, gravity: 3, life: between(0.9, 1.8), frame: 5, s0: 1, s1: between(2.5, 4.5), r: 1, g: 0.97, b: 0.95, a: 0.32, rot: rnd() * 6 }; });
        if (reveal > 0.9 && rnd() < dt * 1.6 * detail) { const s = rnd() < 0.5 ? -1 : 1; party.emit({ x: s * between(11, 20), y: 22, z: between(-6, 6), vy: -4, gravity: 3, drag: 0.4, sway: 6, life: 4.5, frame: 0, s0: between(1, 1.7), s1: 1.2, rot: rnd() * 6, vr: 1.4, tumble: 0.8 }); }
        party.opacity = reveal; party.update(dt);
      },
    };
  },
};
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
export default def;
