import { THREE, V, mat, fuzz, patch, canvasTexture, Particles, FacePaint, Overlay, Ribbon, onHead, mark, pop, Wobble, Spring, clamp01, damp, lerp, smooth01, noise3, TAU, type VibeDef } from '../kit/index.ts';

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

// --- cross-stitch: our own small motifs on a grid; 0 = cloth, 1 = red, 2 = dark blue, 3 = gold
const star = (x: number, y: number) => { const a = Math.max(Math.abs(x), Math.abs(y)), b = Math.min(Math.abs(x), Math.abs(y)); return b >= 1 && b <= 4 && a > b && a <= b + 4 ? (a + b > 9 ? 2 : 1) : x === 0 && y === 0 ? 3 : 0; };
const rhomb = (x: number, y: number) => { const d = Math.abs(x) + Math.abs(y); return d === 7 || d === 6 ? 1 : d === 4 ? 2 : d <= 1 ? 3 : d === 9 && Math.abs(Math.abs(x) - Math.abs(y)) <= 1 ? 1 : 0; };
const OAK = [1, 1, 3, 2, 4, 2, 4, 3, 4, 2, 3, 1];
const oak = (x: number, y: number) => { const i = 5 - y; if (x === 0 && y >= -8 && y <= 5) return 2; return i >= 0 && i < 12 && Math.abs(x) <= OAK[i] && (x + y) % 5 !== 0 ? 1 : 0; };
/** A band 19 rows high that repeats every 44: star, oak leaf, rhomb, oak leaf, between two edges. */
const band = (i: number, j: number) => {
  if (j === 0 || j === 22) return 1;
  if (j === 1 || j === 21) return i % 2 ? 0 : 2;
  const y = j - 11, x = (((i % 44) + 44) % 44);
  return star(x - 8, y) || oak(x - 20, y) || rhomb(x - 32, y) || (Math.abs(y) === 8 && (x === 14 || x === 26 || x === 38 || x === 1) ? 3 : 0);
};
const THREAD = ['', '#c4121f', '#1d2c5e', '#d99a1c'];
function stitches(c: CanvasRenderingContext2D, x0: number, y0: number, s: number, cols: number, rows: number, at: (i: number, j: number) => number, threads = THREAD) {
  c.lineCap = 'round';
  for (let q = 1; q < threads.length; q++) for (const [w, style] of [[s * 0.42, threads[q]], [s * 0.13, 'rgba(255,255,255,0.34)']] as const) {
    c.lineWidth = w; c.strokeStyle = style; c.beginPath();
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) if (at(i, j) === q) {
      const x = x0 + i * s, y = y0 + j * s, e = s * 0.2;
      if (w > s * 0.3) { c.moveTo(x + e, y + s - e); c.lineTo(x + s - e, y + e); }
      c.moveTo(x + e, y + e); c.lineTo(x + s - e, y + s - e);
    }
    c.stroke();
  }
}

/** Vinok: a lush flower wreath with ribbons, embroidery, corals, a fat bumblebee and a stork who claps along. */
const def: VibeDef = {
  id: 'vinok',
  colors: ['#d2232a', '#ffd34d'],
  create({ rnd, detail }) {
    const head = new THREE.Group(), torso = new THREE.Group(), air = new THREE.Group();
    const between = (a: number, b: number) => a + rnd() * (b - a);

    // --- flowers: every kind is one shape with its axis along +y, planted many times; the shader opens, grows and nods them
    const U = { uR: { value: 0 }, uTime: { value: 0 }, uBeatA: { value: 0 }, uBeatB: { value: 0 }, uLean: { value: new THREE.Vector2() } };
    const veins = canvasTexture(128, 128, (c) => {
      c.fillStyle = '#f4f4f4'; c.fillRect(0, 0, 128, 128);
      for (let i = 0; i < 90; i++) { const x = rnd() * 128, g = rnd() < 0.6 ? 0 : 255; c.strokeStyle = `rgba(${g},${g},${g},${0.05 + rnd() * 0.16})`; c.lineWidth = 0.5 + rnd() * 1.6; c.beginPath(); c.moveTo(lerp(64, x, 0.45), 128); c.quadraticCurveTo(x, 70, x + rnd() * 6 - 3, rnd() * 30); c.stroke(); }
    });
    const flora = (size: number, open: { value: number }, o: THREE.MeshStandardMaterialParameters = {}, glow = 0.3) => patch(fuzz(new THREE.MeshStandardMaterial({ vertexColors: true, map: veins, roughness: 0.72, side: THREE.DoubleSide, envMapIntensity: 0.7, ...o }), glow), 'flora' + size, (s) => {
      Object.assign(s.uniforms, U, { uOpen: open });
      s.vertexShader = 'attribute float aAt; uniform float uR,uTime,uBeatA,uBeatB,uOpen; uniform vec2 uLean;\n' + s.vertexShader.replace('#include <begin_vertex>', `
        vec3 transformed=position; float id=float(gl_InstanceID), ph=id*2.4;
        float q=clamp((uR-aAt*0.55)/0.42,0.0,1.0)-1.0, grow=max(0.0,1.0+2.9*q*q*q+1.9*q*q);
        float rr=length(position.xz), an=(1.0-uOpen+0.05*sin(uTime*1.4+ph))*1.15*smoothstep(0.12,1.0,rr/${size.toFixed(2)});
        transformed.xz*=cos(an); transformed.y+=rr*sin(an);
        transformed*=grow*(1.0+0.085*(mod(id,2.0)<0.5?uBeatA:uBeatB));
        transformed.x+=transformed.y*(uLean.x+0.05*sin(uTime*1.1+ph)); transformed.z+=transformed.y*(uLean.y+0.05*cos(uTime*0.9+ph));`);
    });
    /** A ring of petals. */
    const ring = (b: Build, n: number, o: { r0: number; len: number; w: number; nu?: number; nv?: number; turn?: number; vary?: number; shape: (k: number) => number; y: (k: number, u: number, i: number) => number; tip?: (u: number, i: number, ui: number) => number; color: (k: number, u: number, i: number, c: C) => void }) => {
      const { nu = 2, nv = 4, turn = 0, vary = 0.1 } = o;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + turn + (rnd() - 0.5) * vary * (TAU / n) * 2, L = o.len * (1 + (rnd() - 0.5) * vary * 2), ca = Math.cos(a), sa = Math.sin(a);
        b.grid(nu, nv, (u, k, p, c, ui) => { const s = u * 2 - 1, x = s * o.w * o.shape(k), r = o.r0 + L * k * (1 + (o.tip?.(s, i, ui) ?? 0) * k); p.set(ca * r - sa * x, o.y(k, s, i), sa * r + ca * x); o.color(k, s, i, c); });
      }
    };
    const mixc = (c: C, a: C, b: C, k: number) => c.copy(a).lerp(b, clamp01(k));

    // poppy: crinkled petals, dark blotches, a green seed head in a ring of dark stamens
    const poppy = new Build(), red0 = col('#6d0210'), red1 = col('#cf0f14'), red2 = col('#f2381f'), ink = col('#1c0a14');
    for (const [n, len, w, up, turn] of [[4, 2.75, 2.05, 0.55, 0], [4, 2.25, 1.75, 1.05, 0.8]] as const) ring(poppy, n, {
      r0: 0.12, len, w, nu: 6, nv: 4, turn, vary: 0.14, shape: (k) => Math.pow(Math.sin(Math.min(1, k * 0.86 + 0.06) * Math.PI * 0.62), 0.8),
      y: (k, u, i) => up * (k * 0.35 + k * k * 0.8) + u * u * 0.5 * k + 0.13 * k * k * Math.sin(u * 8 + i * 2) + 0.05 * Math.sin(u * 19 + i) * k,
      tip: (u, i) => -0.1 * u * u - 0.2 * u * u * u * u + 0.035 * Math.sin(u * 11 + i * 3),
      color: (k, u, i, c) => { mixc(c, red0, red1, k * 1.7 + 0.1 * Math.sin(u * 13 + i)); c.lerp(red2, clamp01((k - 0.62) * 1.4)); const blot = clamp01((0.36 - k + 0.07 * Math.cos(u * 3)) * 9); c.lerp(ink, blot); },
    });
    ring(poppy, 26, { r0: 0.35, len: 0.62, w: 0.05, nu: 1, nv: 2, vary: 0.3, shape: (k) => (k > 0.9 ? 2.2 : 0.8), y: (k, _u, i) => 0.35 + k * (0.45 + 0.25 * Math.sin(i * 5)), color: (k, _u, _i, c) => { mixc(c, ink, col('#6b5a68'), k > 0.9 ? 1 : 0); } });
    poppy.body(12, 5, (a, k, p, c) => { const r = [0.02, 0.44, 0.47, 0.36, 0.3, 0.2][Math.round(k * 5)]; p.set(Math.sin(a) * r, 0.95 - k * 0.75 + (k === 0 ? 0.03 : 0), Math.cos(a) * r); c.set(k < 0.3 ? (Math.round((a / TAU) * 12) % 2 ? '#4d3d2a' : '#b9b56a') : '#7f9a4c'); });

    // sunflower: two rows of flame-shaped petals around a disc of real seeds in a spiral
    const sun = new Build(), y0 = col('#d97a06'), y1 = col('#ffb80f'), y2 = col('#ffdf4a');
    for (const [n, len, up, turn] of [[17, 1.85, 0.1, 0], [15, 1.6, 0.42, 0.2]] as const) ring(sun, n, {
      r0: 1.05, len, w: 0.42, nu: 2, nv: 3, turn, vary: 0.22, shape: (k) => Math.sin(Math.pow(k * 0.93 + 0.07, 0.72) * Math.PI) * 0.95 + 0.06 * (1 - k),
      y: (k, u, i) => 0.05 + up * (k + 0.4) - 0.16 * (1 - u * u) * Math.sin(k * 3) + 0.14 * k * k * Math.sin(i * 2.3), color: (k, u, i, c) => { mixc(c, y0, y1, k * 2.4 - 0.1); c.lerp(y2, clamp01(k - 0.35) * (1 - Math.abs(u)) * 1.2); c.multiplyScalar(up > 0.3 ? 1 : 0.86 + 0.06 * Math.sin(i * 7)); },
    });
    const seed0 = col('#2a130a'), seed1 = col('#7a4214'), seed2 = col('#c98a22');
    sun.body(18, 4, (a, k, p, c) => { const r = 1.22 * (1 - k); p.set(Math.sin(a) * r, 0.42 + 0.22 * Math.sin((1 - r / 1.22) * 1.2), Math.cos(a) * r); c.copy(seed0); });
    for (let i = 0; i < 74; i++) {
      const a = i * 2.39996, r = 1.2 * Math.sqrt((i + 0.6) / 74), x = Math.cos(a) * r, z = Math.sin(a) * r, h = 0.42 + 0.22 * Math.sin((1 - r / 1.22) * 1.2), s = 0.13, tall = r > 0.72 ? 0.24 : 0.13;
      sun.grid(4, 1, (u, k, p, c) => { const w = u * TAU, q = (1 - k) * s; p.set(x * (1 + 0.1 * k) + Math.cos(w) * q, h + k * tall, z * (1 + 0.1 * k) + Math.sin(w) * q); c.copy(k ? (r > 0.72 ? seed2 : seed1) : seed0); });
    }
    // chamomile daisy
    const daisy = new Build(), w0 = col('#c9cfbd'), w1 = col('#fffdf4');
    for (const [n, len, up, turn] of [[13, 1.25, 0.02, 0], [11, 1.08, 0.22, 0.25]] as const) ring(daisy, n, { r0: 0.35, len, w: 0.225, nu: 2, nv: 2, turn, vary: 0.2, shape: (k) => (k < 0.1 ? 0.45 : k > 0.95 ? 0.6 : 1), y: (k, u, i) => 0.08 + up * (0.4 + k) - 0.07 * (1 - u * u) + 0.1 * k * Math.sin(i * 1.9), tip: (u) => -0.09 * u * u, color: (k, _u, _i, c) => { mixc(c, w0, w1, k * 2.2); } });
    daisy.body(11, 4, (a, k, p, c) => { const s = Math.sin(k * 1.65) * 0.5; p.set(Math.sin(a) * s, 0.08 + 0.4 * Math.cos(k * 1.65), Math.cos(a) * s); mixc(c, col('#ffc21a'), col('#b86a08'), k * k + 0.18 * Math.sin(a * 5 + k * 9)); });
    // cornflower: toothed blue trumpets around violet threads
    const corn = new Build(), b0 = col('#3a1f94'), b1 = col('#2a55e8'), b2 = col('#7d9dff');
    ring(corn, 9, { r0: 0.2, len: 1.55, w: 0.52, nu: 6, nv: 2, vary: 0.2, shape: (k) => 0.12 + k * k * 0.95, y: (k, u, i) => 0.55 * k + 0.35 * u * u * k + 0.12 * Math.sin(i * 2.1) * k, tip: (_u, _i, ui) => (ui % 2 ? 0.02 : -0.2), color: (k, u, i, c) => { mixc(c, b0, b1, k * 1.5); c.lerp(b2, clamp01(k - 0.6) * (0.7 + 0.3 * Math.sin(i * 3 + u * 6))); } });
    ring(corn, 9, { r0: 0.1, len: 0.95, w: 0.3, nu: 4, nv: 1, turn: 0.35, vary: 0.25, shape: (k) => 0.15 + k * 0.9, y: (k) => 0.3 + 0.75 * k, tip: (_u, _i, ui) => (ui % 2 ? 0.05 : -0.22), color: (k, _u, _i, c) => { mixc(c, b0, b1, k * 1.2); } });
    ring(corn, 15, { r0: 0.04, len: 0.42, w: 0.05, nu: 1, nv: 1, vary: 0.4, shape: (k) => 1 - 0.4 * k, y: (k, _u, i) => 0.3 + k * (0.75 + 0.2 * Math.sin(i * 4)), color: (k, _u, _i, c) => { mixc(c, col('#4a1470'), col('#d9b4ff'), k * k); } });
    // guelder rose (kalyna): glossy berries that hang on red-green stalks
    const kalyna = new Build(), k0 = col('#7e0009'), k1 = col('#e80f1c'), stalk = col('#7c5a2c');
    for (let i = 0; i < 14; i++) {
      const a = i * 2.4, r = 1.25 * Math.sqrt((i + 0.3) / 14), x = Math.cos(a) * r, z = Math.sin(a) * r, y = 1.6 + 0.55 * Math.cos(r) + between(-0.2, 0.2), s = between(0.46, 0.56);
      kalyna.oval(x, y, z, s, s * 1.06, s, (p, c) => { mixc(c, k0, k1, 0.55 + 0.5 * p.y); if (p.y > 0.98) c.set('#2a0806'); }, 7, 5); kalyna.stick(V(0, 0, 0), V(x, y - 0.35, z), 0.07, 0.05, stalk, 3);
    }
    // periwinkle leaf, folded along a pale midrib
    const leaf = new Build(), g0 = col('#0e3417'), g1 = col('#2f7a2c'), g2 = col('#a9c973');
    leaf.grid(4, 4, (u, k, p, c) => { const s = u * 2 - 1, w = 0.92 * Math.sin(Math.pow(k * 0.97 + 0.02, 0.8) * Math.PI); p.set(s * w, k * 3.3, 0.32 * Math.abs(s) * w + 0.85 * k * k); mixc(c, g0, g1, 0.25 + 0.75 * k); if (Math.abs(s) < 0.1) c.lerp(g2, 0.55); });
    // wheat ear with awns
    const wheat = new Build(), h0 = col('#a86a16'), h1 = col('#f2bf4c'), h2 = col('#ffe7a0');
    wheat.stick(V(0, -1.5, 0), V(0, 3, 0), 0.09, 0.07, h1, 4);
    for (let i = 0; i < 17; i++) {
      const s = i % 2 ? 1 : -1, y = 2.6 + i * 0.25, sc = i === 16 ? 0.8 : 1 - 0.018 * i, x = i === 16 ? 0 : s * 0.24, tilt = i === 16 ? 0 : s * 0.42;
      const m = new THREE.Matrix4().makeRotationZ(-tilt).setPosition(x, y, i % 4 < 2 ? 0.1 : -0.1);
      wheat.grid(4, 3, (u, k, p, c) => { const w = u * TAU, r = 0.225 * sc * Math.sin(Math.pow(k, 0.8) * Math.PI); p.set(Math.cos(w) * r, k * 0.95 * sc, Math.sin(w) * r); mixc(c, h0, h1, k * 1.6 + 0.2 * Math.cos(w)); }, m);
      { const A = V(0, 0.8, 0).applyMatrix4(m), B = V(s * 0.25, 3.1 - i * 0.05, (i % 3) * 0.12 - 0.12).applyMatrix4(m); wheat.grid(1, 1, (u, k, p, c) => { p.lerpVectors(A, B, k); p.x += (u - 0.5) * 0.075 * (1 - k * 0.7); c.copy(h2); }); }
    }

    // planting: `a` around the head, `s` around the thickness of the wreath (0 = outwards, + = up)
    const open = { value: 1 }, openPoppy = { value: 0.62 }, stiff = { value: 1 };
    const core = (a: number, out = V()) => { const b = (1 - Math.cos(a)) / 2; return onHead(a, lerp(0.585, 0.3, Math.pow(b, 0.8)), 1.35, out); };
    const Mx = new THREE.Matrix4(), Qx = new THREE.Quaternion(), Up = V(0, 1, 0);
    type Seat = { a: number; s: number; r?: number; size?: number; lift?: number; dir?: THREE.Vector3 };
    const spots: THREE.Vector3[] = [];
    const plant = (g: Build, m: THREE.Material, seats: Seat[], shade = (_: Seat) => 1) => {
      const im = new THREE.InstancedMesh(g.geo(), m, seats.length), at = new Float32Array(seats.length); im.frustumCulled = false;
      seats.forEach((t, i) => {
        const c = core(t.a), out = V(Math.sin(t.a), 0, Math.cos(t.a)), d = t.dir ?? V().addScaledVector(out, Math.cos(t.s)).addScaledVector(Up, Math.sin(t.s)).normalize();
        const n = V().addScaledVector(out, Math.cos(t.s)).addScaledVector(Up, Math.sin(t.s)); c.addScaledVector(n, t.r ?? 1.3); c.y += t.lift ?? 0;
        Qx.setFromUnitVectors(Up, d).multiply(new THREE.Quaternion().setFromAxisAngle(Up, rnd() * TAU));
        im.setMatrixAt(i, Mx.compose(c, Qx, V(1, 1, 1).multiplyScalar(t.size ?? 1))); at[i] = Math.abs(t.a) / Math.PI;
        const k = shade(t), j = 0.93 + rnd() * 0.12; im.setColorAt(i, new THREE.Color(k * j, k * (0.94 + rnd() * 0.1), k * j));
      });
      im.geometry.setAttribute('aAt', new THREE.InstancedBufferAttribute(at, 1)); head.add(im); return im;
    };
    const face = (a: number, up: number, side = 0) => V(Math.sin(a) + side, up, Math.cos(a)).normalize(); // most flowers look at us a little
    const D = Math.PI / 180;
    const poppies: Seat[] = [[-13, 0.3, 1.18, 1.6], [47, 0.25, 1.02, 0.5], [-62, 0.2, 1.0, 0.3], [19, 1.2, 0.86, 2.5], [92, 0.3, 0.95, 0], [-104, 0.3, 0.95, 0], [165, 0.3, 0.9, 0]].map(([d, s, size, lift]) => ({ a: d * D, s, size: size * 1.06, lift: lift * 0.6, dir: face(d * D * 0.8, 0.35 + s * 0.3), r: 2.0 }));
    const suns: Seat[] = [[18, 0.1, 1.05, 0.5], [-39, 0.45, 0.98, 1.3], [72, 0.3, 0.88, 0.2], [-84, 0.35, 0.85, 0.1], [124, 0.3, 0.85, 0], [-130, 0.3, 0.85, 0]].map(([d, s, size, lift]) => ({ a: d * D, s, size, lift: lift * 0.6, dir: face(d * D * 0.85, 0.28 + s * 0.35, 0.1), r: 2.2 }));
    const daisies: Seat[] = [[3, -0.5, 1.08], [-13, -0.85, 0.85], [22, -0.95, 0.8], [-27, -0.5, 1], [33, -0.6, 0.9], [-50, -0.55, 0.95], [60, -0.5, 0.95], [-2, 1.25, 1], [-24, 1.4, 0.95], [36, 1.1, 0.95], [82, -0.5, 0.9], [-74, -0.6, 0.9], [-94, -0.4, 0.95], [108, 0.8, 0.9], [-118, 0.9, 0.9], [140, 0, 0.9], [-143, 0, 0.9]].map(([d, s, size]) => ({ a: d * D, s, size, dir: face(d * D * 0.8, s * 0.55 + 0.1), r: 2.35 + rnd() * 0.5 }));
    const corns: Seat[] = [[-20, -0.7, 1], [12, -0.7, 0.92], [-5, -1.0, 0.82], [44, -0.85, 0.85], [-57, 1.05, 1], [57, 1.05, 1], [-38, -0.8, 0.9], [8, 1.5, 1.05], [-71, -0.1, 0.9], [83, 0.95, 0.95], [-93, 0.95, 0.95], [102, -0.2, 0.95], [-117, 0, 0.95], [165, 0.5, 1]].map(([d, s, size]) => ({ a: d * D, s, size, dir: face(d * D * 0.85, s * 0.5 + 0.1), r: 2.4 + rnd() * 0.4 }));
    const berries: Seat[] = [[31, -0.75, 0.85], [-49, -0.95, 0.9], [66, -0.95, 0.95], [-31, 1.2, 0.8], [-80, -1.0, 0.95], [98, -0.8, 0.9]].map(([d, s, size]) => ({ a: d * D, s, size, r: 1.2, dir: V(Math.sin(d * D) * 1.2, s < 0 ? -0.75 : 0.9, Math.cos(d * D) * 1.1).normalize() }));
    const big = [...poppies, ...suns].map((t) => core(t.a).addScaledVector(V(Math.sin(t.a) * Math.cos(t.s), Math.sin(t.s), Math.cos(t.a) * Math.cos(t.s)), t.r!).addScaledVector(t.dir!, 1).add(V(0, t.lift!, 0)));
    const leafAt = (i: number): Seat => { const x = ((i + 0.5) / 104) * 2 - 1, a = Math.sign(x) * Math.pow(Math.abs(x), 1.25) * Math.PI + between(-0.06, 0.06), s = [-1.2, 1.35, -0.7, 1.0, -0.95, -0.35][i % 6] + between(-0.3, 0.3), t = (i % 2 ? 1 : -1) * between(0.3, 1.5); return { a, s, r: 1.1, size: between(0.8, 1.12), dir: V(Math.sin(a) * Math.cos(s) + Math.cos(a) * t, Math.sin(s) * 0.95, Math.cos(a) * Math.cos(s) - Math.sin(a) * t).normalize() }; };
    const leaves: Seat[] = Array.from({ length: 104 }, (_, i) => { let best = leafAt(i), far = -1; for (let q = 0; q < 7; q++) { const t = leafAt(i), n = V(Math.sin(t.a) * Math.cos(t.s), Math.sin(t.s), Math.cos(t.a) * Math.cos(t.s)), tip = core(t.a).addScaledVector(n, 1.1).addScaledVector(t.dir!, 2.6 * t.size!); let d = 99; for (const b of big) d = Math.min(d, b.distanceTo(tip)); if (d > far) { far = d; best = t; } } return best; });
    const ears: Seat[] = [-66, -47, -30, -16, -4, 10, 27, 40, 55, 71, -88, 95].map((d, i) => ({ a: d * D, s: 1.2, r: 1.2, size: between(0.8, 1.02), lift: 0.4, dir: V(Math.sin(d * D * 0.95) * 0.95, 1.15 + (i % 3) * 0.12, -0.12 + 0.3 * Math.cos(i * 2)).normalize() }));
    plant(leaf, flora(9, stiff, { roughness: 0.42, envMapIntensity: 1 }, 0.2), leaves, (t) => (Math.abs(t.s) > 0.8 ? 1 : 0.7));
    plant(wheat, flora(9.01, stiff, { roughness: 0.6 }, 0.4), ears);
    plant(kalyna, flora(9.02, stiff, { roughness: 0.14, envMapIntensity: 1.5, emissive: '#240003', map: null }, 0.5), berries);
    plant(corn, flora(1.5, open), corns); plant(daisy, flora(1.4, open), daisies); plant(sun, flora(2.8, open, { envMapIntensity: 0.45, color: '#e2e2e2' }, 0.22), suns); plant(poppy, flora(2.6, openPoppy, { roughness: 0.8, envMapIntensity: 0.3, color: '#c9c9c9' }, 0.16), poppies);
    for (const t of [suns[0], poppies[0], suns[1], poppies[1], poppies[2], suns[2]]) spots.push(core(t.a).addScaledVector(t.dir!, 4.6).add(V(0, 1.4 + (t.lift ?? 0), 0)));
    // green twigs inside, so that no gap shows
    const twigs = new Build(); twigs.grid(56, 6, (u, k, p, c) => { const a = u * TAU - Math.PI, w = k * TAU, r = 1.35 + 0.2 * Math.sin(a * 23 + w); core(a, p); p.x += Math.sin(a) * Math.cos(w) * r; p.z += Math.cos(a) * Math.cos(w) * r; p.y += Math.sin(w) * r; c.set('#16351a').multiplyScalar(0.55 + 0.35 * Math.sin(a * 41 + w * 3)); });
    const twigM = new THREE.Mesh(twigs.geo(), mat.std({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide })); head.add(twigM);

    // --- long satin ribbons, all in one mesh: column by column in one picture, some embroidered
    const colours = ['#d3202c', '#f4c21f', '#2456c9', '#fbf4e6', '#2f9a4d', '#7d4bb8', '#f08a24', '#f7a8c4'];
    const cloth = canvasTexture(1024, 1024, (c) => {
      c.clearRect(0, 0, 1024, 1024);
      colours.forEach((s, i) => {
        const x = i * 128; c.fillStyle = s; c.beginPath(); c.moveTo(x + 5, 0); c.lineTo(x + 123, 0); c.lineTo(x + 123, 1020); c.lineTo(x + 64, 958); c.lineTo(x + 5, 1020); c.fill();
        c.globalCompositeOperation = 'source-atop';
        const g = c.createLinearGradient(x, 0, x + 128, 0); g.addColorStop(0, 'rgba(0,0,0,0.25)'); g.addColorStop(0.12, 'rgba(255,255,255,0.12)'); g.addColorStop(0.5, 'rgba(255,255,255,0)'); g.addColorStop(0.88, 'rgba(255,255,255,0.12)'); g.addColorStop(1, 'rgba(0,0,0,0.25)'); c.fillStyle = g; c.fillRect(x, 0, 128, 1024);
        const T = i === 3 ? THREAD : i === 0 ? ['', '#fff6e2', '#ffd34d', '#fff6e2'] : i === 2 ? ['', '#ffffff', '#ffd34d', '#ffd34d'] : null;
        if (T) stitches(c, x + 8, i === 3 ? 60 : 420, 5.6, 20, i === 3 ? 150 : 88, (p, q) => { const X = p - 10, Y = (q % 40); return p === 0 || p === 19 ? (q % 3 ? 1 : 0) : Y < 19 ? star(X, Y - 9) : i === 3 ? oak(X, Y - 29) : rhomb(X, Y - 29); }, T);
        c.globalCompositeOperation = 'source-over';
      });
    });
    const ribbonM = mat.satin('#ffffff', { map: cloth, alphaTest: 0.5, roughness: 0.34, metalness: 0.05 });
    const seats: [number, number, number][] = [[80, 0, 25], [-80, 3, 26], [98, 1, 31], [-98, 2, 30], [116, 4, 27], [-116, 0, 32], [136, 6, 33], [-136, 5, 28], [152, 7, 30], [-152, 1, 33]];
    const NP = 14, ribbons = seats.map(([d, , len], i) => { const p = core(d * D); p.y -= 1.2; const r = new Ribbon(p, V(Math.cos(d * D * 0.5), 0, -Math.sin(d * D * 0.5)), ribbonM, { length: len, width: 2.1, points: NP, stiffness: 0.16, damping: 1.5, collide: 10.4 }); r.gravity = 330 + (i % 3) * 30; return r; });
    const rg = new THREE.BufferGeometry(), RN = ribbons.length * NP * 3, rp = new THREE.BufferAttribute(new Float32Array(RN * 3), 3).setUsage(THREE.DynamicDrawUsage), rn = new THREE.BufferAttribute(new Float32Array(RN * 3), 3).setUsage(THREE.DynamicDrawUsage);
    { const uv: number[] = [], idx: number[] = []; seats.forEach(([, c], r) => { for (let i = 0; i < NP; i++) { for (let j = 0; j < 3; j++) uv.push((c + j / 2) / 8, 1 - i / (NP - 1)); if (i < NP - 1) for (let j = 0; j < 2; j++) { const a = (r * NP + i) * 3 + j; idx.push(a, a + 3, a + 1, a + 1, a + 3, a + 4); } } });
      rg.setAttribute('position', rp); rg.setAttribute('normal', rn); rg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); rg.setIndex(idx); }
    const ribbonMesh = new THREE.Mesh(rg, ribbonM); ribbonMesh.frustumCulled = false; head.add(ribbonMesh);

    // --- linen yoke with cross-stitch, corals and a coin
    const linen = canvasTexture(1024, 512, (c, w, h) => {
      c.fillStyle = '#f3ead6'; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 1500; i++) { const v = rnd() < 0.5; c.fillStyle = rnd() < 0.5 ? 'rgba(120,96,60,0.10)' : 'rgba(255,255,255,0.22)'; const x = rnd() * w, y = rnd() * h; c.fillRect(x, y, v ? 1 : 60, v ? 40 : 1); }
      for (let x = 0; x < w; x += 4) { c.fillStyle = `rgba(90,70,60,${0.09 + 0.09 * Math.sin(x * 0.18 + Math.sin(x * 0.05) * 2)})`; c.fillRect(x, 0, 4, h); }
      const s = 1024 / 220; stitches(c, 0, h - 23 * s - 26, s, 220, 23, band); stitches(c, 0, 6, s, 220, 11, (i, j) => (j === 0 || j === 10 ? 1 : Math.abs(((i + 200) % 10) - 5) + Math.abs(j - 5) === 3 ? 1 : Math.abs(((i + 200) % 10) - 5) + Math.abs(j - 5) === 1 ? 2 : 0));
      c.fillStyle = '#c4121f'; c.fillRect(0, h - 14, w, 5);
      const g = c.createLinearGradient(0, 0, 0, h * 0.5); g.addColorStop(0, 'rgba(70,40,40,0.42)'); g.addColorStop(1, 'rgba(70,40,40,0)'); c.fillStyle = g; c.fillRect(0, 56, w, h * 0.5);
    });
    linen.wrapS = THREE.RepeatWrapping;
    const yoke = new Build();
    yoke.grid(84, 11, (u, k, p, c) => {
      const a = u * TAU - Math.PI, up = clamp01(k / 0.13), q = clamp01((k - 0.13) / 0.87), f = q * (0.2 + q * 0.75) * Math.sin(a * 17 + Math.sin(a * 5) * 1.5), r = 6.9 - 0.2 * up + 10.8 * Math.pow(q, 0.82) + f;
      p.set(Math.sin(a) * r * 1.13, -13.4 - 1.7 * up - 7.6 * Math.pow(q, 1.35) - 1.9 * q * Math.max(0, Math.cos(a)), -4.1 + Math.cos(a) * (r * (0.8 - 0.1 * q)) + 1.7 * (1 - q) * Math.max(0, Math.cos(a))); c.setScalar(1 + 0.18 * f);
    });
    for (let i = 0; i < yoke.uv.length; i += 2) yoke.uv[i + 1] = 1 - yoke.uv[i + 1];
    torso.add(new THREE.Mesh(yoke.geo(), mat.cloth('#ebe5da', { map: linen, vertexColors: true, bumpScale: 0.35 })));
    const bead = new Build(); bead.oval(0, 0, 0, 0.5, 0.46, 0.5, (p, c) => { mixc(c, col('#7d0a08'), col('#e2301f'), 0.55 + 0.45 * p.y + 0.15 * noise3(p.x * 3, p.y * 3, p.z * 3)); }, 8, 5);
    const strands = [[7.5, 2.6, 25, 0.95], [8.4, 5.4, 27, 1.12], [9.4, 8.6, 30, 1.3]] as const, nb = strands.reduce((s, x) => s + x[2], 0);
    const corals = new THREE.InstancedMesh(bead.geo(), mat.std({ vertexColors: true, roughness: 0.3, envMapIntensity: 1.2 }), nb); { let n = 0; for (const [r, drop, count, size] of strands) for (let i = 0; i < count; i++) {
      const u = (i / (count - 1)) * 2 - 1, a = u * 1.5, c = Math.cos(a), hang = Math.pow(Math.max(0, c), 1.5), s = size * lerp(0.8, 1.2, Math.pow(1 - Math.abs(u), 0.7)) * between(0.92, 1.08);
      Mx.compose(V(Math.sin(a) * r * 1.12, -14.6 - drop * hang, -3.9 + c * r * 0.96 + hang * (1.9 + drop * 0.36)), Qx.setFromEuler(new THREE.Euler(rnd(), rnd(), rnd())), V(s, s * between(0.9, 1.15), s)); corals.setMatrixAt(n++, Mx);
    } }
    corals.frustumCulled = false; torso.add(corals);
    const coin = new Build(), au0 = col('#8a5a14'), au1 = col('#ffd772');
    coin.body(28, 9, (a, k, p, c) => { const r = 1.55 * k, petal = Math.cos(a * 4), h = k > 0.82 ? 0.16 : k < 0.72 && k > 0.05 ? 0.16 * clamp01(petal * 1.8 + 0.9 - k) : 0; p.set(Math.sin(a) * r, Math.cos(a) * r, h); mixc(c, au0, au1, 0.2 + h * 5); });
    coin.oval(0, 0, 0.12, 0.3, 0.3, 0.2, col('#d01020'), 8, 5); coin.oval(0, 1.75, 0, 0.3, 0.32, 0.12, au1, 8, 5);
    const coinM = new THREE.Mesh(coin.geo(), mat.metal('#ffffff', { vertexColors: true, roughness: 0.32, side: THREE.DoubleSide })); const coinP = new THREE.Group(); coinP.position.set(0, -23.6, 10.6); coinM.position.y = -1.9; coinP.add(coinM); torso.add(coinP);

    // --- the bumblebee: fat, furry, pleased, with pollen socks
    const beeB = new Build(), bk = col('#231a22'), by = col('#ffb716'), bw = col('#fff3dc');
    const stripe = (z: number, c: C) => c.copy(z > 0.62 ? bk : z > 0.12 ? by : z > -0.3 ? bk : z > -0.62 ? by : bw);
    beeB.oval(0, 0, 0, 1.12, 1.05, 1.42, (p, c) => { stripe(p.z, c); c.multiplyScalar(0.72 + 0.35 * p.y * 0.5 + 0.15); }, 16, 12);
    const hr = V(), hc = new THREE.Color();
    for (let i = 0; i < 330; i++) { // fur
      const y = 1 - ((i + 0.5) / 330) * 2, s = Math.sqrt(1 - y * y), a = i * 2.39996; hr.set(Math.cos(a) * s, y, Math.sin(a) * s); stripe(hr.z, hc); hc.multiplyScalar(0.85 + rnd() * 0.4);
      const o = V(hr.x * 1.08, hr.y * 1.02, hr.z * 1.38), t = V(-hr.z, 0.3, hr.x).normalize().multiplyScalar(0.1), e = o.clone().addScaledVector(hr, 0.3 + rnd() * 0.16).add(V(0, -0.05, -0.12));
      beeB.grid(1, 1, (u, k, p, c) => { p.copy(o).addScaledVector(t, (u - 0.5) * 2); if (k) p.copy(e); c.copy(hc); if (!k) c.multiplyScalar(0.7); });
    }
    beeB.oval(0, 0.12, 1.45, 0.86, 0.8, 0.66, (p, c) => { c.copy(bk).lerp(by, clamp01((p.y - 0.62) * 4)); }, 12, 9);
    beeB.oval(0, -0.1, 1.75, 0.62, 0.5, 0.42, (_p, c) => { c.set('#ffd98a'); }, 10, 7);
    for (const s of [-1, 1]) {
      beeB.stick(V(s * 0.3, 0.75, 1.65), V(s * 0.52, 1.5, 1.95), 0.05, 0.04, bk); beeB.oval(s * 0.55, 1.58, 1.98, 0.14, 0.14, 0.14, by, 7, 5);
      beeB.oval(s * 0.42, -0.3, 2.05, 0.15, 0.1, 0.07, col('#ff8f7c'), 7, 4);
      for (const z of [0.7, 0, -0.6]) { beeB.stick(V(s * 0.5, -0.75, z), V(s * 0.72, -1.25, z + 0.1), 0.11, 0.08, bk, 5); if (z <= 0) beeB.oval(s * 0.73, -1.2, z + 0.1, 0.24, 0.27, 0.24, col('#ff9d1a'), 7, 5); }
    }
    for (let i = 0; i < 7; i++) { const a = -0.75 + i * 0.25; beeB.oval(Math.sin(a) * 0.3, -0.16 - Math.cos(a) * 0.2, 2.14 - Math.abs(a) * 0.06, 0.055, 0.045, 0.05, bk, 5, 4); }
    const bee = new THREE.Group(), beeBody = new THREE.Mesh(beeB.geo(), fuzz(mat.std({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }), 0.7));
    const eyeB = new Build(); for (const s of [-1, 1]) { eyeB.oval(s * 0.36, 0, 0, 0.25, 0.32, 0.18, col('#120c16'), 12, 8); eyeB.oval(s * 0.36 + 0.09, 0.13, 0.14, 0.085, 0.1, 0.06, col('#ffffff'), 7, 5); eyeB.oval(s * 0.36 - 0.07, -0.12, 0.15, 0.04, 0.045, 0.04, col('#bcd4ff'), 6, 4); }
    const beeEyes = new THREE.Mesh(eyeB.geo(), mat.std({ vertexColors: true, roughness: 0.08, envMapIntensity: 1.4 })); beeEyes.position.set(0, 0.24, 1.98);
    const wingT = canvasTexture(128, 256, (c) => { c.clearRect(0, 0, 128, 256); const g = c.createRadialGradient(64, 90, 10, 64, 110, 130); g.addColorStop(0, 'rgba(235,246,255,0.5)'); g.addColorStop(1, 'rgba(255,255,255,0.85)'); c.fillStyle = g; c.beginPath(); c.moveTo(64, 252); c.bezierCurveTo(-30, 150, 10, 4, 70, 4); c.bezierCurveTo(130, 10, 140, 140, 64, 252); c.fill(); c.strokeStyle = 'rgba(120,130,160,0.7)'; c.lineWidth = 3; c.stroke(); for (const x of [30, 62, 96]) { c.beginPath(); c.moveTo(64, 248); c.quadraticCurveTo(x, 150, x, 50); c.stroke(); } });
    const wingG = new THREE.PlaneGeometry(1.35, 2.5); wingG.translate(0, 1.25, 0);
    const wingM = new THREE.MeshBasicMaterial({ map: wingT, transparent: true, side: THREE.DoubleSide, depthWrite: false, opacity: 0.8 });
    const wings = new THREE.InstancedMesh(wingG, wingM, 4); wings.frustumCulled = false; bee.add(beeBody, beeEyes, wings); air.add(bee);

    // --- butterflies: a drawn wing pair, folded in the middle by the shader
    const flyT = canvasTexture(256, 256, (c) => {
      c.clearRect(0, 0, 256, 256);
      for (const s of [-1, 1]) {
        c.save(); c.translate(128, 128); c.scale(s, 1);
        const wing = (d: () => void, a: string, b: string) => { c.beginPath(); d(); c.closePath(); const g = c.createRadialGradient(10, 0, 6, 30, -10, 120); g.addColorStop(0, b); g.addColorStop(0.55, a); g.addColorStop(1, a); c.fillStyle = g; c.fill(); c.strokeStyle = '#2b1a2a'; c.lineWidth = 9; c.stroke(); };
        wing(() => { c.moveTo(5, 4); c.bezierCurveTo(14, 66, 40, 104, 70, 96); c.bezierCurveTo(100, 84, 92, 30, 5, 4); }, '#ff9d14', '#ffe48a');
        wing(() => { c.moveTo(5, 2); c.bezierCurveTo(20, -70, 70, -118, 112, -104); c.bezierCurveTo(130, -60, 96, 6, 5, 2); }, '#ffffff', '#ffe9a0');
        c.strokeStyle = 'rgba(43,26,42,0.55)'; c.lineWidth = 3; for (const [x, y] of [[96, -86], [104, -52], [86, -20], [70, 74], [50, 82]]) { c.beginPath(); c.moveTo(8, 0); c.quadraticCurveTo(x * 0.5, y * 0.35, x, y); c.stroke(); }
        for (const [x, y, r, f] of [[82, -70, 11, '#2b1a2a'], [82, -70, 5, '#7fd0ff'], [58, 62, 9, '#d3202c'], [100, -30, 5, '#2b1a2a'], [66, -92, 5, '#2b1a2a']] as const) { c.fillStyle = f; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }
        c.restore();
      }
      c.fillStyle = '#2b1a2a'; c.beginPath(); c.ellipse(128, 134, 7, 38, 0, 0, TAU); c.fill(); c.strokeStyle = '#2b1a2a'; c.lineWidth = 3; for (const s of [-1, 1]) { c.beginPath(); c.moveTo(128, 100); c.quadraticCurveTo(128 + s * 6, 74, 128 + s * 24, 62); c.stroke(); }
    });
    const flyM = mat.std({ map: flyT, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.8, emissive: '#ffffff', emissiveMap: flyT, emissiveIntensity: 0.1 }), flap = { value: new THREE.Vector4() };
    patch(flyM, 'fly', (s) => { s.uniforms.uFlap = flap; s.vertexShader = 'uniform vec4 uFlap;\n' + s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed=position; float an=gl_InstanceID==0?uFlap.x:gl_InstanceID==1?uFlap.y:uFlap.z; transformed.x=position.x*cos(an); transformed.z+=abs(position.x)*sin(an);'); });
    const flies = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1, 2, 1), flyM, 3); flies.frustumCulled = false; ['#ffffff', '#7fb8ff', '#ff9fc0'].forEach((s, i) => flies.setColorAt(i, col(s))); air.add(flies);

    // --- a stork in its nest rises out of the flowers on a big smile
    const nest = new Build(), storkB = new Build(), wh = col('#fdfaf2'), grey = col('#c9c6c4'), beak0 = col('#c22a12'), beak1 = col('#ff6a2c');
    for (let i = 0; i < 46; i++) { const a = rnd() * TAU, y = between(-1.2, 0.9), r = 2.7 + y * 0.4 + rnd() * 0.5, b = a + between(0.7, 1.3); nest.stick(V(Math.sin(a) * r, y, Math.cos(a) * r), V(Math.sin(b) * r * 1.08, y + between(-0.4, 0.5), Math.cos(b) * r * 1.08), 0.13, 0.06, col(['#7a5a34', '#a07c48', '#5b4026', '#c39c5c'][i % 4]), 3); }
    nest.oval(0, -0.6, 0, 2.7, 1.2, 2.7, col('#4a3520'), 12, 6);
    storkB.oval(0, 0.9, -0.5, 1.7, 1.55, 2.0, (p, c) => { c.copy(wh).lerp(grey, clamp01(-p.y)); if (p.z < -0.35 && p.y > -0.4) c.set('#241f26'); }, 14, 10);
    const neck = [[1.6, 0.7, 1.0], [2.8, 1.25, 0.62], [4.0, 0.95, 0.5], [5.2, 0.45, 0.5], [6.0, 0.5, 0.62]];
    storkB.body(10, 12, (a, k, p, c) => { const f = k * 4, i = Math.min(3, Math.floor(f)), t = smooth01(f - i), n = (j: number) => lerp(neck[i][j], neck[i + 1][j], t), r = n(2); p.set(Math.sin(a) * r, n(0), n(1) + Math.cos(a) * r); c.copy(wh).lerp(grey, 0.35 * clamp01(-Math.cos(a))); if (k < 0.35) c.multiplyScalar(0.95 + 0.07 * Math.sin(a * 6)); });
    const headB = new Build(); headB.oval(0, 0.35, 0.2, 0.78, 0.74, 0.92, (p, c) => { c.copy(wh); if (p.z > 0.82) c.copy(beak0); }, 12, 9);
    for (const s of [-1, 1]) { headB.oval(s * 0.62, 0.5, 0.52, 0.2, 0.17, 0.24, bk, 8, 6); headB.oval(s * 0.74, 0.52, 0.6, 0.11, 0.13, 0.12, col('#ffffff'), 7, 5); headB.oval(s * 0.81, 0.52, 0.65, 0.055, 0.075, 0.06, col('#000000'), 6, 4); }
    const bill = (b: Build, y: number, dir: number) => b.body(8, 6, (a, k, p, c) => { const r = 0.3 * (1 - k * 0.9); p.set(Math.sin(a) * r, y + (dir * Math.max(0, dir * Math.cos(a)) - 0) * r * 1.1, 0.75 + k * 4.4); mixc(c, beak0, beak1, k + 0.3 * Math.cos(a)); });
    bill(headB, 0.28, 1); const jawB = new Build(); bill(jawB, 0.24, -1);
    const stork = new THREE.Group(), storkM = mat.std({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide }), storkBody = new THREE.Mesh(storkB.geo(), storkM), storkHead = new THREE.Mesh(headB.geo(), storkM), storkJaw = new THREE.Mesh(jawB.geo(), storkM), nestM = new THREE.Mesh(nest.geo(), storkM);
    storkHead.position.set(0, 6.0, 0.5); storkHead.add(storkJaw); storkBody.add(storkHead); stork.add(nestM, storkBody); stork.position.set(6.2, 13.6, -1.2); stork.rotation.set(0, -0.95, -0.14); head.add(stork);

    // --- petals, grains, pollen
    const bits = canvasTexture(256, 256, (c) => {
      const cell = (i: number, f: () => void) => { c.save(); c.translate((i % 2) * 128 + 64, (i >> 1) * 128 + 64); f(); c.restore(); };
      const petalShape = (a: string, b: string, w: number) => { const g = c.createLinearGradient(0, 50, 0, -56); g.addColorStop(0, b); g.addColorStop(0.5, a); g.addColorStop(1, a); c.fillStyle = g; c.beginPath(); c.moveTo(0, 54); c.bezierCurveTo(-w, 30, -w * 1.1, -40, -10, -54); c.quadraticCurveTo(0, -44, 12, -52); c.bezierCurveTo(w * 1.1, -36, w, 34, 0, 54); c.fill(); c.strokeStyle = 'rgba(0,0,0,0.12)'; c.lineWidth = 2; for (const x of [-18, 0, 18]) { c.beginPath(); c.moveTo(0, 50); c.quadraticCurveTo(x, 0, x * 1.3, -40); c.stroke(); } };
      cell(0, () => petalShape('#f02a20', '#5e0410', 56)); cell(1, () => petalShape('#fffdf2', '#d9d9b8', 26)); cell(2, () => petalShape('#ffc21c', '#d97a06', 26));
      cell(3, () => { c.fillStyle = '#e9b44a'; c.beginPath(); c.ellipse(0, 6, 17, 40, 0, 0, TAU); c.fill(); c.strokeStyle = '#a86a16'; c.lineWidth = 4; c.beginPath(); c.moveTo(0, -28); c.lineTo(0, 40); c.stroke(); c.strokeStyle = '#ffe7a0'; c.lineWidth = 3; for (const s of [-1, 0, 1]) { c.beginPath(); c.moveTo(s * 6, -28); c.lineTo(s * 12, -62); c.stroke(); } });
    });
    const petals = new Particles({ max: 120, map: bits, cols: 2, rows: 2, fadeIn: 0.03, fadeOut: 0.25, update: (p, dt) => { if (p.y < 11 && p.y > -10 && Math.abs(p.x) < 10) p.x += (p.x < 0 ? -1 : 1) * 34 * dt; } }), pollen = new Particles({ max: 70, blending: 'add', fadeIn: 0.3, fadeOut: 0.5 }); air.add(petals.mesh, pollen.mesh);
    const TINTS = [[1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [0.45, 0.62, 1]];
    const petal = (o: object) => { const i = Math.floor(rnd() * 5), t = TINTS[i]; petals.emit({ frame: i === 4 ? 1 : i, r: t[0], g: t[1], b: t[2], s0: between(1.3, 2.7), s1: 1.6, rot: rnd() * TAU, vr: between(-3, 3), tumble: 0.8, sway: 5, ...o }); };

    // --- paint: a warm flush, light through leaves on the forehead
    const paint = new FacePaint('vec3 extra(vec3 col, vec3 skin, vec2 uv, vec4 make, vec3 n, float amount){ float w=smoothstep(0.35,1.0,n.x*0.55+n.y*0.6+0.25); col+=skin*vec3(0.17,0.08,-0.02)*w*amount; return col; }');
    paint.shadeTop(0.1, 0.55);
    for (const [i, s] of [[425, 1], [205, -1]] as const) { const [x, y] = paint.at(i), p = new Path2D(); p.ellipse(x + s * 26, y - 40, 74, 58, s * -0.35, 0, TAU); paint.soft(paint.make, p, 'rgba(226,58,48,0.30)', 34); const q = new Path2D(); q.ellipse(x + s * 34, y - 56, 34, 22, s * -0.4, 0, TAU); paint.soft(paint.make, q, 'rgba(255,214,150,0.20)', 16); }
    { const [x, y] = paint.at(4), p = new Path2D(); p.ellipse(x, y, 34, 26, 0, 0, TAU); paint.soft(paint.make, p, 'rgba(226,70,54,0.16)', 18); }

    // --- evening sun, pollen and the cross-stitched border
    const cells = canvasTexture(44, 23, (c) => { for (let j = 0; j < 23; j++) for (let i = 0; i < 44; i++) { const q = band(i, j); c.fillStyle = ['#000000', '#ff0000', '#00ff00', '#0000ff'][q]; c.fillRect(i, j, 1, 1); } }, { linear: true });
    cells.wrapS = THREE.RepeatWrapping; cells.magFilter = cells.minFilter = THREE.NearestFilter; cells.generateMipmaps = false;
    const light = new Overlay(`vec2 s=vec2((uv.x+0.10)*uAspect,1.08-uv.y); float r=length(s), an=atan(s.y,s.x);
      float ray=noise(vec2(an*9.0+uTime*0.10,2.0))*noise(vec2(an*23.0-uTime*0.16,7.0+r*1.2));
      float keep=1.0-0.75*smoothstep(uFaceR*1.9,uFaceR*0.9,length(p));
      float sun=exp(-r*r*7.0)*0.62+smoothstep(0.14,0.62,ray)*exp(-r*1.9)*0.55*keep; sun*=uAmount*(1.0+uBeat*0.10);
      vec2 g=vec2(uv.x*uAspect,uv.y)*5.0+vec2(uTime*0.03,-uTime*0.05); vec2 id=floor(g); float h=hash21(id); vec2 o=vec2(hash21(id+3.1),hash21(id+7.7))*0.5+0.25;
      float disc=smoothstep(0.17,0.13,length(fract(g)-o)*(0.8+h)); sun+=disc*step(0.62,h)*smoothstep(0.55,1.0,uv.y+0.25*(1.0-uv.x))*0.22*uAmount*keep;
      col=mix(vec3(1.0,0.62,0.22),vec3(1.0,0.90,0.62),clamp(sun*1.2,0.0,1.0)); a=clamp(sun,0.0,0.85);
      float n=44.0*max(3.0,floor(uAspect*6.6+0.5)), px=uAspect/n; vec2 q=vec2((uv.x-0.5)*uAspect,uv.y-0.004)/px+vec2(8.5,0.0); vec2 c=floor(q), f=fract(q)-0.5;
      if(c.y>=0.0&&c.y<23.0){ vec4 t=texture2D(tCells,vec2((c.x+0.5)/44.0,(c.y+0.5)/23.0)); float on=max(t.r,max(t.g,t.b));
        float x=min(abs(f.x-f.y),abs(f.x+f.y))*0.7071; float st=smoothstep(0.24,0.14,x)*step(max(abs(f.x),abs(f.y)),0.46);
        float gone=smoothstep(0.0,0.06,uAmount*1.25-0.15-abs(uv.x-0.5)*1.9-0.05*hash21(c));
        vec3 th=t.r>0.5?vec3(0.78,0.07,0.11):t.g>0.5?vec3(0.10,0.16,0.40):vec3(0.95,0.66,0.12); th*=0.78+0.5*smoothstep(0.2,0.0,x)+0.22*uBeat*step(0.5,hash21(c+floor(uTime*2.0)));
        vec3 bg=vec3(0.97,0.92,0.82)*(0.93+0.07*step(0.5,fract(q.x*2.0+floor(q.y*2.0)*0.5)));
        vec3 m=mix(bg,th,st*on); col=mix(col,m,gone); a=mix(a,mix(0.9,1.0,st*on),gone); }`, { uniforms: { tCells: { value: cells } }, head: 'uniform sampler2D tCells;' });

    // --- life
    const v = V(), P = V(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = V(), T = V();
    const swing = new Wobble(1.9, 0.3, 0.6), wide = new Spring(1, 3.4, 0.3), pops = new Spring(0.62, 3.2, 0.28), rise = new Spring(0, 2.3, 0.42), land = new Spring(0, 5, 0.3);
    const beeP = V(-14, 12, 4), beeV = V(); let nose = 0, spot = 0, stay = 0, wingT0 = 0, beeYaw = 0, burst = 0, clap = 0, tb = 0, started = false;
    return {
      head, torso, air, paint, overlays: [light],
      grade: { exposure: 0.96, contrast: 1.1, saturation: 1.1, shadows: '#17264f', highlights: '#ffdf9c', toning: 0.24, vignette: 0.36, vignetteColor: '#1a1a3c', bloom: 0.35 },
      update(f, dt, t, reveal, beat) {
        const e = f.expr;
        swing.step(f, dt);
        U.uR.value = reveal; U.uTime.value = t; U.uLean.value.set(-swing.rz * 0.55, swing.rx * 0.55);
        const ph = beat.pos % 2; U.uBeatA.value = beat.pulse * (ph < 1 ? 1 : 0.15); U.uBeatB.value = beat.pulse * (ph < 1 ? 0.15 : 1);
        if (f.on.mouthOpen) { wide.kick(5); burst = 0.45; }
        if (f.on.browUp) pops.kick(7);
        open.value = clamp(wide.step(0.93 + e.mouthOpen * 0.3, dt), 0.3, 1.45);
        openPoppy.value = clamp(pops.step(0.66 + Math.max(e.browUp, e.mouthOpen) * 0.5, dt), 0.2, 1.4);
        twigM.visible = reveal > 0.02; twigM.scale.setScalar(lerp(0.7, 1, pop(reveal, 0.04, 0.3, 1)));

        // ribbons: the kit swings them, here they become one mesh with a soft bend across
        const rs = clamp01((reveal - 0.25) / 0.5), pa = rp.array as Float32Array, na = rn.array as Float32Array; ribbonMesh.visible = rs > 0.01;
        for (let i = 0, o = 0; i < ribbons.length; i++) {
          const r = ribbons[i]; r.wind.set(Math.sin(t * 1.3 + i) * 34 + Math.sin(beat.pos * Math.PI) * 26, 0, Math.cos(t * 0.9 + i * 2) * 26); r.update(f.matrix, dt, Math.max(0.01, rs));
          const A = r.mesh.geometry.attributes.position.array, N = r.mesh.geometry.attributes.normal.array;
          for (let j = 0; j < NP; j++) { const q = j * 6, bend = 0.26 * Math.sin(j * 0.8 + i + t * 1.5); for (let c = 0; c < 3; c++, o += 3) for (let x = 0; x < 3; x++) { const w = c / 2; pa[o + x] = A[q + x] * (1 - w) + A[q + 3 + x] * w + (c === 1 ? N[q + x] * bend : 0); na[o + x] = N[q + x] + (A[q + 3 + x] - A[q + x]) * (c - 1) * 0.3 * Math.sign(bend); } }
        }
        rp.needsUpdate = rn.needsUpdate = true;

        const pt = pop(reveal, 0.15, 0.45, 0.8); torso.children[0].visible = reveal > 0.18; torso.children[0].scale.set(lerp(0.55, 1, pt), pt, lerp(0.55, 1, pt)); torso.children[0].position.y = -13.4 * (1 - pt);
        const pc = pop(reveal, 0.4, 0.4); corals.scale.setScalar(Math.max(0.001, pc)); corals.position.y = -15 * (1 - pc) - beat.pulse * 0.12; coinP.scale.setScalar(pop(reveal, 0.55, 0.35)); coinP.rotation.set(swing.rx * 0.8, 0, swing.rz * 1.2 + Math.sin(beat.pos * Math.PI) * 0.07);

        // the stork: up on a big smile, throws the head back and claps its bill in time
        const up = clamp(rise.step(e.smile > 0.45 ? 1 : 0, dt), 0, 1.2) * clamp01(reveal * 1.5 - 0.5); stork.visible = up > 0.02; stork.scale.setScalar(0.4 + 0.75 * clamp01(up * 1.5)); stork.position.y = 8.2 + 6 * up + swing.rx * 2; storkBody.scale.y = 0.4 + 0.6 * up;
        clap = damp(clap, up > 0.7 ? 1 : 0, 5, dt); const th = clap * smooth01(Math.sin(beat.pos * Math.PI * 0.5) * 1.6); storkHead.rotation.set(0.32 - th * 1.05, Math.sin(t * 1.1) * 0.25 * (1 - th), swing.rz * 0.6); storkJaw.rotation.x = clap * (0.05 + 0.28 * Math.abs(Math.sin(t * 24)) * (0.35 + 0.65 * th));

        // the bee: from flower to flower; a kiss calls it to the nose
        if (!started) { started = true; beeP.set(-20, 14, 6).applyQuaternion(f.quat); }
        nose = e.kiss > 0.42 ? 1.3 : nose - dt; const onNose = nose > 0; stay -= dt;
        if (stay < 0) { stay = 2.6 + rnd() * 1.6; spot = (spot + 1 + Math.floor(rnd() * (spots.length - 2))) % spots.length; }
        const bump = beat.pulse;
        if (onNose) { mark(f, T, 4); T.y += 1.0; T.z += 0.45; } else { T.copy(spots[spot]); T.x += Math.sin(t * 1.9) * 1.1; T.y += Math.sin(t * 2.7) * 0.7 + 0.5 - bump * 0.9; T.z += Math.cos(t * 1.4) * 0.8; }
        T.applyQuaternion(f.quat); v.copy(T).sub(beeP); const dist = v.length(), rate = onNose ? 7.5 : dist > 5 ? 5 : 2.6; beeV.copy(v);
        beeP.addScaledVector(v, 1 - Math.exp(-rate * dt)); const near = onNose && dist < 1.2;
        // keep out of the face on the way: fly in front of it
        if (!near) { P.set(0, 1, 0); const z = beeP.z, d = Math.hypot(beeP.x, beeP.y - 1); if (d < 9 && z < 13) beeP.z = damp(z, 13, 6, dt); if (!onNose && d < 9) beeP.y += 26 * dt; }
        const sq = land.step(near ? 1 : 0, dt); wingT0 += dt * (near ? 14 : 62);
        beeYaw = damp(beeYaw, near ? 0 : clamp(beeV.x * 0.25, -1.1, 1.1) + Math.sin(t * 0.9) * 0.35, 6, dt);
        bee.position.copy(beeP); if (near) { bee.quaternion.copy(f.quat); Q.setFromEuler(E.set(-0.12, 0, Math.sin(beat.pos * Math.PI) * 0.13)); bee.quaternion.multiply(Q); } else bee.quaternion.setFromEuler(E.set(0.12 + clamp(-beeV.y * 0.03, -0.4, 0.4), beeYaw, clamp(-beeV.x * 0.05, -0.5, 0.5)));
        const bs = pop(reveal, 0.5, 0.35) * (near ? 0.86 : 1.02); bee.scale.set(bs * (1 + bump * 0.09 + sq * 0.05), bs * (1 - bump * 0.1 - sq * 0.06), bs);
        const shut = Math.max(e.kiss > 0.42 && near ? 0.75 : 0, (t % 3.1) < 0.12 ? 1 : 0); beeEyes.scale.y = 1 - 0.9 * shut;
        for (let i = 0; i < 4; i++) { const s = i % 2 ? 1 : -1, a = Math.sin(wingT0 * 2 + (i > 1 ? 0.6 : 0)) * (near ? 0.12 : 0.75); Q.setFromEuler(E.set(-0.95 - (i > 1 ? 0.35 : 0), 0, -s * (0.95 + a), 'YXZ')); wings.setMatrixAt(i, Mx.compose(P.set(s * 0.35, 0.85, i > 1 ? -0.25 : 0.25), Q, S.setScalar(i > 1 ? 0.72 : 1))); }
        wings.instanceMatrix.needsUpdate = true;

        // butterflies: two in the air, one resting on the flowers
        tb += dt * (1 + e.mouthOpen * 2.2);
        for (let i = 0; i < 3; i++) {
          const a = tb * (0.5 + i * 0.12) + i * 2.2;
          if (i === 2 && e.mouthOpen < 0.4) { P.copy(spots[2]).add(v.set(-1.6, 1.1, 0.4)).applyQuaternion(f.quat); E.set(-0.55, 0.5, 0.25 + Math.sin(t) * 0.1); }
          else { const s = i % 2 ? 1 : -1; P.set(s * (15.5 + 4 * Math.sin(a)) + (i === 2 ? 0 : 0), 8 + 7 * Math.sin(a * 0.73 + i) + e.mouthOpen * 4, 1 + Math.cos(a) * 5); E.set(-0.75, Math.cos(a) * -0.8, Math.sin(a * 2) * 0.5); }
          flap.value.setComponent(i, 0.35 + 0.95 * Math.abs(Math.sin(t * (i === 2 && e.mouthOpen < 0.4 ? 2.1 : 8.5) + i)));
          flies.setMatrixAt(i, Mx.compose(P, Q.setFromEuler(E), S.setScalar([5.6, 4.9, 5][i] * pop(reveal, 0.45 + i * 0.1, 0.4))));
        }
        flies.instanceMatrix.needsUpdate = true;

        // petals: a slow fall always, a fountain when the mouth opens
        petals.stream(2.2 * detail, dt, () => { const a = between(-2.4, 2.4), r = 13 + rnd() * 6; return { x: Math.sin(a) * r, y: 15 + rnd() * 5, z: Math.cos(a) * 5 - 5, vy: -4, gravity: 3, drag: 0.4, life: 5, frame: Math.floor(rnd() * 3), s0: between(0.7, 1.4), s1: 1, rot: rnd() * 6, vr: 1.5, tumble: 0.8, sway: 6 }; });
        if (burst > 0) { burst -= dt; const n = Math.min(14, Math.ceil(200 * dt * detail)); for (let i = 0; i < n; i++) { const a = between(-1.75, 1.75); core(a, P).applyQuaternion(f.quat); const sp = between(26, 62); petal({ x: P.x, y: P.y + 2, z: P.z + 1, vx: Math.sin(a) * sp + between(-8, 8), vy: between(34, 66), vz: Math.cos(a) * between(-14, 14), gravity: 62, drag: 0.9, life: between(1.7, 2.9) }); } }
        petals.opacity = reveal; petals.update(dt);
        pollen.stream(11 * detail, dt, () => ({ x: between(-24, 24), y: between(-16, 20), z: between(-10, 14), vx: between(-1, 1.5), vy: between(0.4, 1.8), life: 3 + rnd() * 2, s0: between(0.22, 0.6), s1: 0.3, r: 1, g: 0.86, b: 0.48, a: 0.75, sway: 2 }));
        pollen.opacity = reveal; pollen.update(dt);
      },
    };
  },
};
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
export default def;
