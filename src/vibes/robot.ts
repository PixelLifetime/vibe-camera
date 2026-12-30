import { THREE, V, mat, patch, lathe, put, tint, warp, taperTube, canvasTexture, Particles, FacePaint, Overlay, mark, pop, Spring, Wobble, clamp01, smooth01, damp, lerp, rng, noise3, TAU, type VibeDef } from '../kit/index.ts';

type Geo = THREE.BufferGeometry;
type P2 = [number, number];
type Pen = CanvasRenderingContext2D;
const C = (c: THREE.ColorRepresentation) => new THREE.Color(c);
/** The box in cm: half width, bottom, top, front, back; the opening for the face: half width and upper edge. */
const W = 13.1, BOT = -11.6, TOP = 17.3, FR = 5.3, BK = -13.8, HW = 9.15, HY = 8.0, TH = 0.8;
const PX = 1024 / (TOP - BOT);

/** Joins geometries as they are (position, normal, uv, colour); missing uvs become 0. */
function join(list: Geo[]) {
  const nv = list.reduce((n, g) => n + g.attributes.position.count, 0), ni = list.reduce((n, g) => n + (g.index?.count ?? g.attributes.position.count), 0), idx = new Uint32Array(ni), out = new THREE.BufferGeometry();
  let v = 0, i = 0; for (const g of list) { const n = g.attributes.position.count, x = g.index; if (x) for (let k = 0; k < x.count; k++) idx[i++] = x.getX(k) + v; else for (let k = 0; k < n; k++) idx[i++] = k + v; v += n; }
  for (const [k, w] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]] as const) { const a = new Float32Array(nv * w); let o = 0; for (const g of list) { const s = g.attributes[k]; if (s) a.set(s.array as Float32Array, o); else if (k === 'color') a.fill(1, o, o + g.attributes.position.count * w); o += g.attributes.position.count * w; } out.setAttribute(k, new THREE.BufferAttribute(a, w)); }
  return out.setIndex(new THREE.BufferAttribute(idx, 1));
}
/** Cuts a line as scissors and a kitchen knife do: small steps, never quite straight. */
function snip(p: P2[], amp = 0.09, step = 1.1, seed = 1): P2[] {
  const out: P2[] = [];
  p.forEach((a, i) => { const b = p[(i + 1) % p.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / step)); for (let k = 0; k < n; k++) { const x = lerp(a[0], b[0], k / n), y = lerp(a[1], b[1], k / n); out.push([x + noise3(x * 0.7, y * 0.7, seed) * amp, y + noise3(x * 0.7, y * 0.7, seed + 9) * amp]); } });
  return out;
}
/** A piece of corrugated cardboard: its two faces and its cut edge, which shows the waves. */
function card(p: P2[], uv: (x: number, y: number) => P2, M: THREE.Matrix4, shade: (v: THREE.Vector3, n: THREE.Vector3) => number, th = TH): [Geo, Geo] {
  const s = new THREE.Shape(p.map(([x, y]) => new THREE.Vector2(x, y))), g = new THREE.ExtrudeGeometry(s, { depth: th, bevelEnabled: false }), res: Geo[] = [];
  for (const [n, gr] of g.groups.entries()) {
    const o = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'uv'] as const) { const a = g.attributes[k]; o.setAttribute(k, new THREE.BufferAttribute((a.array as Float32Array).slice(gr.start * a.itemSize, (gr.start + gr.count) * a.itemSize), a.itemSize)); }
    const q = o.attributes.uv as THREE.BufferAttribute, ps = o.attributes.position; for (let i = 0; i < q.count; i++) if (n === 0) q.setXY(i, ...uv(ps.getX(i), ps.getY(i))); else q.setXY(i, q.getX(i) / 0.95, ps.getZ(i) / th);
    o.applyMatrix4(M); tint(o, (v, m) => C(0xffffff).multiplyScalar(shade(v, m))); res.push(o);
  }
  return res as [Geo, Geo];
}
const place = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(1, 1, 1));

const pics = new Map<string, THREE.Texture>();
/** Pictures are drawn once and shared by all robots. */
const pic = (id: string, make: () => THREE.Texture) => { let t = pics.get(id); if (!t) pics.set(id, (t = make())); return t; };
// --- pens
/** A felt-tip line through points: slightly wobbly, slightly uneven. */
function felt(c: Pen, pts: P2[], w: number, col: string, r: () => number, closed = false) {
  c.strokeStyle = col; c.lineCap = c.lineJoin = 'round';
  for (let pass = 0; pass < 2; pass++) { c.lineWidth = w * (pass ? 0.72 : 1); c.globalAlpha = pass ? 0.8 : 0.9; c.beginPath(); const j = () => (r() - 0.5) * w * 0.55, n = pts.length + (closed ? 1 : 0); for (let i = 0; i < n; i++) { const p = pts[i % pts.length], x = p[0] + j(), y = p[1] + j(); if (i) c.lineTo(x, y); else c.moveTo(x, y); } c.stroke(); } c.globalAlpha = 1;
}
const round = (x: number, y: number, r: number, n = 18, a0 = 0, a1 = TAU): P2[] => Array.from({ length: n + 1 }, (_, i) => { const a = lerp(a0, a1, i / n); return [x + Math.cos(a) * r, y + Math.sin(a) * r]; });
/** Fills a shape with wax crayon: many strokes in one direction with the paper showing through. */
function crayon(c: Pen, path: Path2D, box: [number, number, number, number], col: string, r: () => number, ang = -0.8, gap = 4.2, alpha = 0.72) {
  c.save(); c.clip(path); const [x, y, w, h] = box, cx = x + w / 2, cy = y + h / 2, R = Math.hypot(w, h) / 2; c.translate(cx, cy); c.rotate(ang); c.strokeStyle = col; c.lineCap = 'round';
  for (let k = -R; k < R; k += gap * (0.7 + r() * 0.6)) { c.globalAlpha = alpha * (0.55 + r() * 0.45); c.lineWidth = gap * (0.9 + r() * 0.8); c.beginPath(); c.moveTo(-R, k + r() * 4); for (let u = -R; u < R; u += 14) c.lineTo(u, k + (r() - 0.5) * 3.4); c.stroke(); }
  c.restore(); c.globalAlpha = 1;
}
const poly = (p: P2[]) => { const q = new Path2D(); p.forEach(([x, y], i) => (i ? q.lineTo(x, y) : q.moveTo(x, y))); q.closePath(); return q; };
const BOLT: P2[] = [[0.18, -1], [-0.62, 0.16], [-0.1, 0.12], [-0.3, 1], [0.62, -0.3], [0.08, -0.22], [0.44, -1]];
const gearP = (x: number, y: number, r: number, n = 8): P2[] => Array.from({ length: n * 4 }, (_, i) => { const a = ((i + 0.5) / (n * 4)) * TAU, q = i % 4 < 2 ? r : r * 0.76; return [x + Math.cos(a) * q, y + Math.sin(a) * q]; });
/** Bare kraft paper with fibres, faint waves and dirt. */
function kraft(c: Pen, x: number, y: number, w: number, h: number, r: () => number, hue = 0) {
  c.fillStyle = hue ? '#c19561' : '#cc9e66'; c.fillRect(x, y, w, h); c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
  for (let i = 0; i < (w * h) / 900; i++) { const q = r(); c.fillStyle = q < 0.5 ? 'rgba(120,78,36,0.07)' : 'rgba(255,226,178,0.09)'; c.beginPath(); c.ellipse(x + r() * w, y + r() * h, 8 + r() * 40, 5 + r() * 22, r() * 3, 0, TAU); c.fill(); }
  for (let u = 0; u < w; u += 7.5) { c.fillStyle = `rgba(110,70,30,${0.05 + r() * 0.05})`; c.fillRect(x + u, y, 2.4, h); c.fillStyle = 'rgba(255,232,190,0.06)'; c.fillRect(x + u + 3.6, y, 2, h); }
  for (let i = 0; i < (w * h) / 170; i++) { c.strokeStyle = r() < 0.55 ? 'rgba(96,58,22,0.22)' : 'rgba(255,238,205,0.26)'; c.lineWidth = 0.7; const a = r() * 6.3, X = x + r() * w, Y = y + r() * h; c.beginPath(); c.moveTo(X, Y); c.lineTo(X + Math.cos(a) * 6, Y + Math.sin(a) * 6); c.stroke(); }
  c.restore();
}
const INK = '#26222c', RED = '#e2412f', BLUE = '#2f78d8', SUN = '#ffc62e', GREEN = '#3aa655';
/** One sheet for the whole box: its front as it is (the opening's place holds the sides, the flap and the paper sign). */
const X0 = 41; // px left of the front's left edge
const fx = (x: number) => X0 + (x + W) * PX, fy = (y: number) => (TOP - y) * PX;
const SIDE = { x: 190, y: 440, w: 330, h: 570 }, SIGN = { x: 530, y: 440, w: 290, h: 330 }, FLAP = { x: 530, y: 790, w: 290, h: 200 };
const sheet = () => pic('sheet', () => canvasTexture(1024, 1024, (c) => {
  const r = rng(11); kraft(c, 0, 0, 1024, 1024, r);
  // seams of drawn metal plates, with rivets
  const L = (p: P2[], w = 5, col = INK) => felt(c, p.map(([x, y]): P2 => [fx(x), fy(y)]), w, col, r), seg = (a: P2, b: P2, n = 9): P2[] => Array.from({ length: n + 1 }, (_, i) => [lerp(a[0], b[0], i / n), lerp(a[1], b[1], i / n)]);
  L(seg([-12.4, 16.5], [12.4, 16.6], 16)); for (const s of [-1, 1]) { L(seg([s * 12.4, 16.5], [s * 12.45, -11], 18)); L(seg([s * 9.9, 7.6], [s * 9.85, -11], 14)); L(seg([s * 9.9, 7.6], [s * 12.4, 7.7], 3)); L(seg([s * 9.8, -7.4], [s * 12.4, -7.3], 3)); }
  for (const s of [-1, 1]) for (const [x, y] of [[11.7, 15.8], [11.7, 8.5], [9.2, 8.7]] as P2[]) { felt(c, round(fx(s * x), fy(y), 9), 3.4, INK, r); felt(c, [[fx(s * x) - 5, fy(y) - 4], [fx(s * x) + 5, fy(y) + 4]], 3, INK, r); }
  // yellow and black stripes at the lower ends
  for (const s of [-1, 1]) { const x = fx(s > 0 ? 9.7 : -12.5), y = fy(-7.6), w = 2.8 * PX, h = 3.7 * PX, q = new Path2D(); q.rect(x, y, w, h); crayon(c, q, [x, y, w, h], SUN, r, -0.75, 4, 0.95); c.save(); c.clip(q); for (let i = -2; i < 6; i++) crayon(c, poly([[x + i * 34 - 20, y + h], [x + i * 34 - 2, y + h], [x + i * 34 + h * 0.8 - 2, y], [x + i * 34 + h * 0.8 - 20, y]]), [x - 90, y, w + 200, h], INK, r, -0.8, 3.6, 0.95); c.restore(); }
  // left strip (her left): a paper dial; right strip: scales round the bottle caps
  { const x = fx(11.15), y = fy(3.4), R = 1.62 * PX; c.fillStyle = 'rgba(70,40,14,0.28)'; c.beginPath(); c.arc(x + 3, y + 5, R + 3, 0, TAU); c.fill(); c.fillStyle = '#fbf5e6'; c.beginPath(); round(x, y, R, 26).forEach(([a, b], i) => c.lineTo(a + (r() - 0.5) * 3, b + (r() - 0.5) * 3 + i * 0)); c.fill();
    for (const [a0, a1, col] of [[Math.PI * 0.95, Math.PI * 1.35, GREEN], [Math.PI * 1.35, Math.PI * 1.7, SUN], [Math.PI * 1.7, Math.PI * 2.05, RED]] as const) { c.strokeStyle = col; c.lineWidth = 11; c.lineCap = 'butt'; c.globalAlpha = 0.9; c.beginPath(); c.arc(x, y, R * 0.68, a0, a1); c.stroke(); c.globalAlpha = 1; }
    felt(c, round(x, y, R * 0.93, 26), 4.4, INK, r); for (let i = 0; i < 7; i++) { const a = Math.PI * (0.95 + (i / 6) * 1.1); felt(c, [[x + Math.cos(a) * R * 0.52, y + Math.sin(a) * R * 0.52], [x + Math.cos(a) * R * 0.84, y + Math.sin(a) * R * 0.84]], 3, INK, r); } }
  for (const [x, y] of CAPS) for (let i = 0; i < 9; i++) { const a = Math.PI * (0.75 + (i / 8) * 1.5), X = fx(x), Y = fy(y); felt(c, [[X + Math.cos(a) * 1.42 * PX, Y + Math.sin(a) * 1.42 * PX], [X + Math.cos(a) * (i % 4 ? 1.62 : 1.78) * PX, Y + Math.sin(a) * (i % 4 ? 1.62 : 1.78) * PX]], 3.6, i > 6 ? RED : INK, r); }
  // a printed "this way up" from the box's first life, half hidden by crayon
  c.fillStyle = 'rgba(70,52,40,0.62)'; for (const d of [0, 1]) { const x = fx(-11.9 + d * 1.35), y = fy(6.9); c.fillRect(x + 13, y + 26, 13, 34); c.beginPath(); c.moveTo(x, y + 28); c.lineTo(x + 19.5, y); c.lineTo(x + 39, y + 28); c.fill(); }
  c.fillRect(fx(-11.9), fy(5.0), 86, 5);
  // --- the sides: a big crayon gear, vents, a heart as the main fuse
  { const { x, y, w, h } = SIDE; kraft(c, x, y, w, h, r, 1); const g1 = gearP(x + 190, y + 170, 88, 9); crayon(c, poly(g1), [x + 90, y + 70, 200, 200], BLUE, r); felt(c, g1, 6, INK, r, true); felt(c, round(x + 190, y + 170, 30), 6, INK, r); const g2 = gearP(x + 90, y + 300, 58, 7); crayon(c, poly(g2), [x + 30, y + 240, 120, 120], RED, r); felt(c, g2, 6, INK, r, true); felt(c, round(x + 90, y + 300, 18), 5, INK, r);
    for (let i = 0; i < 5; i++) felt(c, [[x + 60, y + 420 + i * 30], [x + 150, y + 417 + i * 30], [x + 260, y + 421 + i * 30]], 9, INK, r); felt(c, [[x + 14, y + 16], [x + w - 14, y + 14], [x + w - 16, y + h - 16], [x + 15, y + h - 14]], 5, INK, r, true); }
  // --- the paper sign: a bolt in yellow crayon on white
  { const { x, y, w, h } = SIGN; c.fillStyle = '#fdf8ec'; c.fillRect(x, y, w, h); for (let i = 0; i < 260; i++) { c.fillStyle = `rgba(120,110,90,${r() * 0.1})`; c.fillRect(x + r() * w, y + r() * h, 3, 1); }
    const cx = x + w / 2, cy = y + h / 2; for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU, q = i % 2 ? 0.96 : 0.84; felt(c, [[cx + Math.cos(a) * w * 0.34, cy + Math.sin(a) * h * 0.34], [cx + Math.cos(a) * w * 0.44 * q, cy + Math.sin(a) * h * 0.44 * q]], 7, i % 2 ? RED : BLUE, r); }
    const b = BOLT.map(([u, v]): P2 => [cx + u * w * 0.33, cy + v * h * 0.33]); crayon(c, poly(b), [x, y, w, h], SUN, r, -0.6, 5, 1); crayon(c, poly(b), [x, y, w, h], '#ff9a1f', r, -0.6, 11, 0.45); felt(c, b, 10, INK, r, true); }
  // --- inside of the flap: a grin and a small arrow
  { const { x, y, w, h } = FLAP; kraft(c, x, y, w, h, r, 1); felt(c, [[x + 12, y + 12], [x + w - 12, y + 10], [x + w - 12, y + h - 12], [x + 12, y + h - 10]], 5, INK, r, true); for (const [q, col] of [[0, RED], [1, SUN], [2, BLUE]] as const) felt(c, [[x + 40, y + 60 + q * 34], [x + 100, y + 44 + q * 34], [x + 150, y + 62 + q * 34], [x + 200, y + 46 + q * 34], [x + 250, y + 60 + q * 34]], 12, col, r); }
}));
/** Bottle caps on the box front: x, y, colour. */
const CAPS: [number, number, string][] = [[-11.15, 1.9, '#e23b2e'], [-11.15, -2.0, '#2f78d8'], [-11.15, -5.6, '#ffc62e'], [11.15, -1.2, '#3aa655'], [11.15, -4.9, '#e23b2e']];

/** Cardboard Robot: a box, tape, bottle caps, two springs, an egg carton and a lot of felt pen. */
const def: VibeDef = {
  id: 'robot',
  colors: ['#d9914a', '#ffd84d'],
  create({ rnd, detail }) {
    const head = new THREE.Group(), air = new THREE.Group(), box = new THREE.Group(); head.add(box);

    // --- the box
    const inside = V(0, 3, -4), dark = (v: THREE.Vector3, n: THREE.Vector3) => (n.dot(inside.clone().sub(v)) > 0.5 && Math.abs(n.z) + Math.abs(n.x) + Math.abs(n.y) > 0 ? lerp(0.16, 0.46, clamp01((v.z - BK) / (FR - BK))) : 1);
    const uvF = (x: number, y: number): P2 => [fx(x) / 1024, 1 - fy(y) / 1024], uvR = (q: typeof SIDE, w: number, h: number) => (x: number, y: number): P2 => [(q.x + 3 + (x / w) * (q.w - 6)) / 1024, 1 - (q.y + 3 + (1 - y / h) * (q.h - 6)) / 1024];
    const arch: P2[] = [[-W, BOT], [-HW, BOT], ...Array.from({ length: 6 }, (_, i): P2 => { const a = Math.PI - (i / 5) * Math.PI / 2; return [-HW + 3 + Math.cos(a) * 3, HY - 3 + Math.sin(a) * 3]; }), ...Array.from({ length: 6 }, (_, i): P2 => { const a = Math.PI / 2 - (i / 5) * Math.PI / 2; return [HW - 3 + Math.cos(a) * 3, HY - 3 + Math.sin(a) * 3]; }), [HW, BOT - 0.5], [W, BOT - 0.3], [W, TOP], [-W, TOP]];
    const D = FR - BK - 0.2, H = TOP - BOT, uS = uvR(SIDE, D, H), rect = (w: number, h: number): P2[] => [[0, 0], [w, 0], [w, h], [0, h]];
    const pieces = [
      card(snip(arch, 0.13), uvF, place(0, 0, FR - TH), dark),
      card(snip(rect(D, H), 0.08, 2), uS, place(-W + TH, BOT, BK, 0, -Math.PI / 2, 0), dark), card(snip(rect(D, H), 0.08, 2), uS, place(W, BOT, BK, 0, -Math.PI / 2, 0), dark),
      card(snip(rect(2 * W - 1.6, H - 3), 0.05, 3), uvR(SIDE, 2 * W, H), place(-W + 0.8, BOT + 3, BK), dark),
      // the lid: a frame of three pieces round the flap
      card(snip([[-W, 0], [W, 0], [W, D], [6.4, D], [6.4, 9.6], [-6.4, 9.6], [-6.4, D], [-W, D]], 0.05, 2.5), uvR(SIDE, 2 * W * 1.6, D * 3), place(0, TOP - 0.05, BK, Math.PI / 2, 0, 0), dark),
    ];
    const wear = pic('dents', () => canvasTexture(512, 512, (c) => {
      const r = rng(5); c.fillStyle = '#909090'; c.fillRect(0, 0, 512, 512); for (let x = 0; x < 512; x += 3.8) { c.fillStyle = 'rgba(60,60,60,0.22)'; c.fillRect(x, 0, 1.6, 512); }
      for (let i = 0; i < 46; i++) { const x = r() * 512, y = r() * 512, q = 5 + r() * 26, g = c.createRadialGradient(x, y, 0, x, y, q), d = r() < 0.6; g.addColorStop(0, d ? 'rgba(40,40,40,0.5)' : 'rgba(215,215,215,0.4)'); g.addColorStop(1, 'rgba(128,128,128,0)'); c.fillStyle = g; c.fillRect(x - q, y - q, q * 2, q * 2); }
      for (let i = 0; i < 16; i++) { c.strokeStyle = 'rgba(30,30,30,0.4)'; c.lineWidth = 1.5; const x = r() * 512, y = r() * 512, a = r() * 3; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + Math.cos(a) * 30, y + Math.sin(a) * 30, x + Math.cos(a) * 60 + r() * 14, y + Math.sin(a) * 60); c.stroke(); }
    }, { linear: true, repeat: [1, 1] }));
    const cardM = mat.std({ map: sheet(), vertexColors: true, roughness: 0.94, bumpMap: wear, bumpScale: 1.6, envMapIntensity: 0.55 });
    const waves = pic('waves', () => canvasTexture(64, 64, (c) => {
      c.fillStyle = '#6b441f'; c.fillRect(0, 0, 64, 64); c.strokeStyle = '#e2b67c'; c.lineWidth = 8.5; c.beginPath(); for (let x = -4; x <= 68; x += 2) c.lineTo(x, 32 + Math.sin((x / 64) * TAU) * 18); c.stroke(); c.fillStyle = '#ecc48d'; c.fillRect(0, 0, 64, 11); c.fillRect(0, 53, 64, 11);
    }, { repeat: [1, 1] }));
    const edgeM = mat.std({ map: waves, vertexColors: true, roughness: 1, envMapIntensity: 0.5 });
    box.add(new THREE.Mesh(join(pieces.map((p) => p[0])), cardM), new THREE.Mesh(join(pieces.map((p) => p[1])), edgeM));

    // --- the robot's own face: two paper plates and a paper strip, drawn over by the shader in felt pen and crayon
    const EX = 5.0, EY = 13.35, MY = 9.75;
    const eyeU = { uGaze: { value: new THREE.Vector2() }, uShut: { value: new THREE.Vector2() }, uBoil: { value: 0 }, uMad: { value: 0 }, uWide: { value: 0 }, uHeart: { value: 0 }, uDizzy: { value: 0 }, uPos: { value: 0 }, uLevel: { value: 0 }, uGrin: { value: 0 }, uGape: { value: 0 }, uDraw: { value: 0 } };
    const plateG = (s: number) => put(warp(lathe([[0.01, 0.05], [1.4, 0.02], [2.45, 0.05], [2.85, 0.4], [3.3, 0.62], [3.42, 0.55], [3.3, 0.4]], 60, 3), (v) => { const r = Math.hypot(v.x, v.z), a = Math.atan2(v.z, v.x); v.y += Math.sin(a * 26) * 0.07 * smooth01((r - 2.5) / 0.7); }), s * EX, EY, FR + 0.02, Math.PI / 2, 0, 0);
    const stripG = warp(put(new THREE.PlaneGeometry(13.4, 2.7, 26, 2), 0, MY, FR + 0.85), (v) => { v.z += 0.1 * Math.sin(v.x * 1.1) + 0.05 * Math.abs(v.y - MY) * Math.sin(v.x * 0.6 + 1); v.y += 0.05 * Math.sin(v.x * 2.3); });
    const faceM = patch(mat.std({ color: '#fbf6ea', roughness: 0.85, envMapIntensity: 0.6, side: THREE.DoubleSide }), 'robotface', (s) => {
      Object.assign(s.uniforms, eyeU); s.vertexShader = 'varying vec3 vPo;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvPo=position;');
      s.fragmentShader = `varying vec3 vPo; uniform vec2 uGaze,uShut; uniform float uBoil,uMad,uWide,uHeart,uDizzy,uPos,uLevel,uGrin,uGape,uDraw; vec3 lampy;
        float h1(vec2 q){ q=fract(q*vec2(123.34,456.21)); q+=dot(q,q+45.32); return fract(q.x*q.y); }
        float n1(vec2 q){ vec2 i=floor(q),f=fract(q); f=f*f*(3.0-2.0*f); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y); }
        float wax(vec2 q,float a){ vec2 d=vec2(cos(a),sin(a)); float u=dot(q,vec2(-d.y,d.x)); return smoothstep(0.16,0.42,n1(vec2(u*9.0+uBoil*3.0,dot(q,d)*0.9)))*(0.8+0.2*n1(q*14.0)); }
        vec3 lin(vec3 c){ return pow(c,vec3(2.2)); }\n` + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        lampy=vec3(0.0); vec2 q=vPo.xy; q+=0.14*(vec2(n1(q*1.4+uBoil*17.0),n1(q*1.4+uBoil*31.0+40.0))-0.5); float aa=max(fwidth(vPo.x),fwidth(vPo.y)); vec3 ink=lin(vec3(0.13,0.12,0.16)), k=diffuseColor.rgb;
        if(q.y>${(MY + 1.6).toFixed(2)}){
          float sd=q.x<0.0?-1.0:1.0; vec2 e=q-vec2(sd*${EX.toFixed(2)},${EY.toFixed(2)}); float r=length(e), sh=sd>0.0?uShut.x:uShut.y;
          #define LINE(d,w) smoothstep((w)+aa,(w)-aa,abs(d))
          #define FILL(d) smoothstep(aa,-aa,d)
          vec2 g=e-uGaze; float rg=length(g), R=1.42+0.22*uWide, P=0.72+0.2*uWide;
          k=mix(k,lin(vec3(0.20,0.52,0.90)),FILL(rg-R)*wax(e,-0.7)*0.95); k=mix(k,ink,LINE(rg-R,0.10));
          vec2 hp=vec2(abs(g.x),g.y+0.25); float hd=hp.x+hp.y>1.0?length(hp-vec2(0.52,0.62))-0.72:max(length(max(hp-vec2(0.0),0.0))*0.0+(hp.x*0.72-hp.y*0.70-0.72),hp.y-1.2);
          float pu=mix(FILL(rg-P),0.0,max(uHeart,uDizzy)); k=mix(k,ink,pu); k=mix(k,lin(vec3(0.90,0.16,0.22)),FILL(hd)*uHeart);
          float sa=atan(g.y,g.x), sp=fract(rg*0.95-sa/6.2832-uBoil*0.27); k=mix(k,mix(vec3(0.95),ink,smoothstep(0.30,0.38,abs(sp-0.5)*1.0)),uDizzy*FILL(rg-R-0.25));
          k=mix(k,vec3(1.0),FILL(length(g-vec2(-0.30,0.34))-0.24)*(1.0-uDizzy));
          float slant=-sd*e.x*0.42*uMad, lid=mix(2.75,-0.75,sh)-1.15*uMad*(1.0-sh)+slant*(1.0-sh)+0.10*e.x*e.x*mix(-1.0,1.0,sh);
          k=mix(k,mix(vec3(0.95,0.92,0.86),lin(vec3(0.93,0.62,0.27)),wax(e*1.1,0.5)),FILL(lid-e.y)*FILL(r-2.42));
          k=mix(k,ink,LINE(e.y-lid,0.13)*FILL(r-2.42)*smoothstep(0.0,0.12,sh+uMad*0.6));
          float la=0.0; for(int i=0;i<3;i++){ vec2 b=vec2((float(i)-1.0)*1.1,0.0); b.y=lid-0.08; vec2 d2=normalize(vec2((float(i)-1.0)*0.45,-1.0)); vec2 w=e-b; float t=clamp(dot(w,d2),0.0,0.65); la=max(la,smoothstep(0.10+aa,0.10-aa,length(w-d2*t))); } k=mix(k,ink,la*smoothstep(0.75,0.95,sh));
          k=mix(k,ink,LINE(r-2.42,0.13)); k=mix(k,diffuseColor.rgb,step(uDraw,fract(atan(e.y,e.x)/6.2832+0.75)*0.98+0.01)*step(uDraw,0.99));
          k*=1.0-0.16*smoothstep(2.4,2.75,r)*smoothstep(3.1,2.8,r);
        } else {
          vec2 m=q-vec2(0.0,${MY.toFixed(2)}); m.y-=uGrin*(m.x*m.x*0.020-0.42); float u=m.x/1.13+0.5, c=floor(u), f=abs(fract(u)-0.5)*1.13; float id=abs(c);
          float hh=clamp(uLevel*(0.30+0.85*abs(sin(id*1.9+uPos*2.6)*sin(id*0.8+uPos*1.7+1.0)))*(1.0-0.09*id)+uGape*0.8,0.10,1.0);
          float y=abs(m.y), sg=floor(y/0.30), on=step(sg*0.30/1.08,hh)*step(id,5.0), cell=smoothstep(0.42+aa,0.42-aa,f)*smoothstep(0.13+aa,0.13-aa,abs(fract(y/0.30)-0.5)*0.30)*step(y,1.18)*step(id,5.5);
          vec3 col=mix(lin(vec3(0.16,0.75,0.40)),lin(vec3(1.0,0.78,0.10)),smoothstep(0.25,0.55,y)); col=mix(col,lin(vec3(0.95,0.22,0.16)),smoothstep(0.75,0.9,y)); float wx=wax(m*1.3,0.9);
          float dr=step(c/11.0+0.5,uDraw*1.1), inb=step(abs(q.y-9.75),1.16); k=mix(k,lin(vec3(0.17,0.15,0.24)),dr*step(abs(m.x),6.3)*inb*(0.35+0.6*wx)); k=mix(k,mix(col*0.22+0.02,col,on),cell*inb*dr*(0.78+0.22*wx)); lampy+=col*on*cell*inb*(0.55+0.35*wx)*dr;
          float bx=max(abs(m.x)-6.3,abs(q.y-${MY.toFixed(2)})-1.18); k=mix(k,ink,smoothstep(0.09+aa,0.09-aa,abs(bx))*step(q.x/13.0+0.5,uDraw*1.1));
        }
        diffuseColor.rgb=k;`).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=lampy;');
    });
    box.add(new THREE.Mesh(join([plateG(-1), plateG(1), stripG]), faceM));
    // brows of pipe cleaner
    const browG = warp(taperTube([V(-2.3, -0.35, 0), V(-1.2, 0.2, 0.1), V(0.4, 0.42, 0.1), V(2.3, 0.1, 0)], () => 0.42, 46, 9), (v, i) => { const n = 1 + 0.55 * noise3(i * 1.7, i * 0.9, 2); v.y += (n - 1) * 0.4; v.z += 0.3 * noise3(i * 2.1, 3, i); });
    const brows = new THREE.InstancedMesh(browG, mat.felt('#7a3fb4', { side: THREE.FrontSide }), 2); brows.frustumCulled = false; box.add(brows);

    // --- everything small and still: tape, wire, egg cartons, a stick for the dish
    const tapeG = (w: number, bend: number, seed: number) => { // a strip of silver tape folded over an edge, torn at both ends
      const n = 14, m = 5, pos: number[] = [], uv: number[] = [], idx: number[] = []; for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const u = i / n, end = i === 0 || i === n ? (j % 2 ? 0.16 : -0.12) : 0, l = (u - 0.5) * 5.4 + end, x = (j / m - 0.5) * w, b = 0.03 + 0.05 * noise3(l * 1.7 + seed, x * 1.4, seed); if (l < 0) pos.push(x, bend ? b : -0.0 + b, l); else if (bend) pos.push(x, -l, b); else pos.push(x, b, l); uv.push(j / m, u * 2); }
      for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const p = i * (m + 1) + j, q = p + m + 1; idx.push(p, q, p + 1, q, q + 1, p + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g; };
    const tapes = [put(tapeG(2.6, 1, 1), -9.6, TOP + 0.05, FR + 0.06, 0, 0, 0.12), put(tapeG(2.4, 1, 4), 9.9, TOP + 0.05, FR + 0.06, 0, 0, -0.16)];
    for (const [y, r, s, q] of [[6.4, 0.1, 1, 7], [-8.9, -0.14, 1, 2], [10.6, -0.12, -1, 3], [-4.6, 0.1, -1, 8]]) tapes.push(put(tapeG(2.2, 1, q), s * (W + 0.05), y, FR + 0.06, 0, 0, -s * Math.PI / 2 + r));
    const tapeM = mat.std({ color: '#b4bac2', metalness: 0.75, roughness: 0.42, side: THREE.DoubleSide, envMapIntensity: 1.1, bumpMap: wear, bumpScale: 0.8 }); box.add(new THREE.Mesh(join(tapes), tapeM));
    // egg cartons as ears: 2 x 3 cups of grey pulp
    const pulp = C('#a9a398'), pulpD = C('#6f6a62'), parts: Geo[] = [];
    for (const s of [-1, 1]) {
      const cup = () => lathe([[1.62, 0], [1.5, 0.25], [1.15, 1.35], [0.85, 1.9], [0.45, 2.05], [0.01, 2.0]], 12, 2), g: Geo[] = [];
      for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) g.push(put(cup(), i * 2.9 - 1.45, 0, j * 2.9 - 2.9)); g.push(put(new THREE.BoxGeometry(6.6, 0.45, 9.6, 1, 1, 1), 0, 0.05, 0));
      for (const x of [-1.45, 1.45]) for (const z of [-1.45, 1.45]) if (x > 0 || z) g.push(put(new THREE.ConeGeometry(0.5, 1.0, 8), 0, 0.7, z));
      const ear = tint(join(g), (v) => pulp.clone().lerp(pulpD, clamp01(0.62 - v.y * 0.32 + 0.3 * noise3(v.x * 1.7, v.y * 1.7, v.z * 1.7)))); ear.applyMatrix4(place(s * (W + 0.05), 0.6, -2.6, 0, 0, -s * Math.PI / 2)); ear.applyMatrix4(place(0, 0, 0, s * 0.0, 0, 0)); parts.push(ear);
    }
    // fairy lights: a green wire in loops along the upper edge and down both sides
    const hang: THREE.Vector3[] = [], lampsAt: THREE.Vector3[] = [], wireR = 0.13;
    const ends: P2[] = [[-W - 0.35, -9.5], [-W - 0.35, 5.5], [-W - 0.2, TOP + 0.35], [-4.6, TOP + 0.5], [4.6, TOP + 0.45], [W + 0.2, TOP + 0.35], [W + 0.35, 5.2], [W + 0.35, -9.8]];
    ends.forEach((a, i) => { const b = ends[i + 1]; if (!b) return; const n = 12, vert = Math.abs(a[0] - b[0]) < 1; for (let k = 0; k < n; k++) { const u = k / n, sag = Math.sin(u * Math.PI); hang.push(V(lerp(a[0], b[0], u) + (vert ? Math.sign(a[0]) * -1.5 * sag : 0), lerp(a[1], b[1], u) - (vert ? 0 : 1.7 * sag), FR + 0.35 + 0.35 * sag)); if (vert ? k === 3 || k === 9 : k === 2 || k === 6 || k === 10) lampsAt.push(hang[hang.length - 1].clone()); } });
    parts.push(tint(taperTube(hang, () => wireR, 150, 6), '#1f5b36'));
    for (const l of lampsAt) parts.push(tint(put(new THREE.CylinderGeometry(0.3, 0.26, 0.5, 9), l.x, l.y - 0.12, l.z + 0.06), '#17472a'));
    parts.push(tint(put(taperTube([V(0, 0, 0), V(0.15, 2.3, 0), V(0, 4.6, 0)], (k) => 0.24 - 0.05 * k, 10, 8), 3.4, TOP - 0.2, -9.4, 0, 0, -0.03), '#d8b37c')); // chopstick for the dish
    const stuffM = mat.std({ vertexColors: true, roughness: 0.92, envMapIntensity: 0.6 }); box.add(new THREE.Mesh(join(parts), stuffM));
    const LC = ['#ff4a3a', '#ffc21f', '#36c95a', '#3b8dff', '#ff63b6'].map(C), nL = lampsAt.length;
    const bulbM = mat.std({ color: '#ffffff', roughness: 0.25, emissive: '#000000' }); patch(bulbM, 'robotbulb', (s) => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'float hot=max(vColor.r,max(vColor.g,vColor.b)); vec3 hue=vColor.rgb/max(hot,0.01); float fk=pow(max(dot(normal,normalize(vViewPosition)),0.0),2.5), lt=smoothstep(0.5,1.5,hot); outgoingLight+=hue*lt*0.75+vec3(1.0,0.95,0.85)*fk*lt*0.75;\n#include <opaque_fragment>'); });
    const bulbs = new THREE.InstancedMesh(lathe([[0.26, 0.1], [0.46, -0.3], [0.5, -0.75], [0.3, -1.3], [0.01, -1.55]], 14, 3), bulbM, nL); bulbs.frustumCulled = false; box.add(bulbs);
    const halo = new Particles({ max: nL + 2, fadeIn: 0, fadeOut: 0, renderOrder: 40 }); lampsAt.forEach((l, i) => { const c = LC[i % 5]; halo.emit({ x: l.x, y: l.y - 0.7, z: l.z + 0.5, life: 1e9, s0: 4, r: c.r, g: c.g, b: c.b }); }); box.add(halo.mesh);

    // --- crown caps as knobs
    const capG = join([tint(warp(lathe([[1.28, 0], [1.24, 0.12], [1.12, 0.42], [0.98, 0.62], [0.8, 0.68], [0.01, 0.7]], 42, 1), (v) => { const r = Math.hypot(v.x, v.z), a = Math.atan2(v.z, v.x), k = 1 + 0.055 * Math.cos(a * 14) * clamp01((r - 0.9) * 4); v.x *= k; v.z *= k; }), '#ffffff'), tint(put(new THREE.BoxGeometry(0.2, 0.1, 0.72), 0, 0.72, -0.42), '#1d1a22')].map((g) => put(g, 0, 0, 0, Math.PI / 2, 0, 0)));
    const caps = new THREE.InstancedMesh(capG, mat.std({ vertexColors: true, metalness: 0.55, roughness: 0.32, envMapIntensity: 1.2 }), CAPS.length); caps.frustumCulled = false; CAPS.forEach((c, i) => caps.setColorAt(i, C(c[2]))); box.add(caps);
    const needle = new THREE.Mesh(join([tint(put(new THREE.ConeGeometry(0.13, 1.35, 6), 0, 0.6, 0), '#d5281c'), tint(put(new THREE.SphereGeometry(0.26, 10, 8), 0, 0, 0.05), '#e7b84a')]), mat.std({ vertexColors: true, roughness: 0.4, metalness: 0.3 })); needle.position.set(11.15, 3.4, FR + 0.22); box.add(needle);

    // --- antennas: springs that really bend, with table tennis balls
    const coil = (turns: number, h: number, r: number, w: number, segs: number, y0 = 0) => taperTube(Array.from({ length: turns * 10 + 1 }, (_, i) => { const a = (i / 10) * TAU; return V(Math.cos(a) * r, y0 + (i / (turns * 10)) * h, Math.sin(a) * r); }), () => w, segs, 5);
    const bends = { uB0: { value: new THREE.Vector3() }, uB1: { value: new THREE.Vector3() }, uHot: { value: new THREE.Vector2() } }, AH = 6.6;
    const antM = patch(mat.std({ vertexColors: true, metalness: 0.0, roughness: 0.36, envMapIntensity: 1 }), 'robotant', (s) => {
      Object.assign(s.uniforms, bends); s.vertexShader = 'uniform vec3 uB0,uB1; uniform vec2 uHot; varying float vHot,vH;\n' + s.vertexShader.replace('#include <begin_vertex>', `vec3 B=gl_InstanceID==0?uB0:uB1; float ky=min(position.y,${AH.toFixed(2)})/${AH.toFixed(2)}; vec3 transformed=position; transformed.y+=B.z*ky; vec2 of=B.xy*ky*ky*${AH.toFixed(2)}*0.8; transformed.xz+=of; transformed.y-=dot(B.xy,B.xy)*ky*ky*1.6; vHot=(gl_InstanceID==0?uHot.x:uHot.y); vH=position.y;`);
      s.fragmentShader = 'varying float vHot,vH;\n' + s.fragmentShader.replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\nif(vH<${(AH - 0.05).toFixed(2)}){ metalnessFactor=0.95; roughnessFactor=0.3; }`).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\nif(vH>${(AH - 0.05).toFixed(2)}) totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.0,0.55,0.18)*vHot;`);
    });
    const ballG = tint(put(new THREE.SphereGeometry(1.65, 24, 18), 0, AH + 1.5, 0), (v) => { const y = v.y - AH - 1.5; return Math.abs(y + 0.1) < 0.28 ? C('#e2412f') : C('#fdfaf0'); });
    const ants = new THREE.InstancedMesh(join([tint(coil(7, AH, 0.62, 0.15, 150), '#cfd4dc'), tint(lathe([[1.15, -0.1], [1.1, 0.25], [0.7, 0.5], [0.01, 0.55]], 18, 2), '#cfd4dc'), ballG]), antM, 2); ants.frustumCulled = false; box.add(ants);

    // --- a dish of crumpled kitchen foil
    const dish = new THREE.Group(), foil = warp(lathe([[0.01, 0], [1.3, 0.12], [2.6, 0.75], [3.6, 1.9], [3.75, 1.95], [3.6, 1.65], [2.6, 0.5], [1.3, -0.12], [0.01, -0.25]], 44, 3), (v) => { const n = noise3(v.x * 1.3, v.y * 1.8, v.z * 1.3) * 0.26 + noise3(v.x * 4.7, v.y * 3, v.z * 4.7) * 0.10; v.x += n; v.y += n * 0.7; v.z -= n * 0.6; });
    dish.add(new THREE.Mesh(join([put(foil, 0, 0, 0, Math.PI / 2 - 0.25, 0, 0), put(taperTube([V(0, 0, 0), V(0, 0.2, 2.6)], () => 0.1, 4, 6), 0, 0, 0), put(warp(new THREE.IcosahedronGeometry(0.62, 3), (v) => v.multiplyScalar(1 + 0.16 * noise3(v.x * 4, v.y * 4, v.z * 4))), 0, 0.2, 2.8)]), mat.metal('#d9dde4', { flatShading: true, roughness: 0.24, side: THREE.DoubleSide }))); dish.position.set(3.4, TOP + 4.6, -9.4); box.add(dish);

    // --- the flap in the lid, and what is under it
    const flap = new THREE.Group(), FW = 12.4, FD = 8.7; flap.position.set(0, TOP, FR - 0.2 - FD); const lit = (v: THREE.Vector3, n: THREE.Vector3) => (n.y < -0.5 ? 0.92 : 1);
    { const [a, b] = card(snip(rect(FW, FD), 0.1, 1.4, 5).map(([x, y]): P2 => [x, y]), uvR(FLAP, FW, FD), place(-FW / 2, 0.8, 0, Math.PI / 2, 0, 0), lit); flap.add(new THREE.Mesh(a, cardM), new THREE.Mesh(b, edgeM)); } box.add(flap);
    const jack = new THREE.Group(); jack.position.set(0, TOP - 4, -1.2); box.add(jack);
    const star: P2[] = Array.from({ length: 28 }, (_, i) => { const a = (i / 28) * TAU + 0.05, q = i % 2 ? 1 : 0.84 + rnd() * 0.05; return [Math.cos(a) * 4.3 * q, Math.sin(a) * 4.7 * q]; });
    const [signA, signB] = card(star, (x, y) => [(SIGN.x + SIGN.w * (0.5 + x / 8.8)) / 1024, 1 - (SIGN.y + SIGN.h * (0.5 - y / 9.6)) / 1024], place(0, 0, -0.1), () => 1, 0.2);
    const paperM = mat.std({ map: sheet(), roughness: 0.9, envMapIntensity: 0.6, vertexColors: true, emissive: '#ffffff', emissiveMap: sheet(), emissiveIntensity: 0.12 }), sign = new THREE.Mesh(join([signA, tint(signB, '#d8cfbb')]), paperM);
    const springM = mat.metal('#c6ccd6', { roughness: 0.28 }), spring = new THREE.Mesh(coil(6, 7, 0.95, 0.17, 100), springM); jack.add(spring, sign);
    for (let i = 0; i < 2; i++) { const s = new THREE.Mesh(spring.geometry, springM); s.userData.i = i; jack.add(s); }

    // --- smoke of cotton wool, and small things drawn on paper that fly out
    const wool = pic('wool', () => canvasTexture(128, 128, (c) => { const r = rng(8); for (let i = 0; i < 46; i++) { const a = r() * TAU, d = r() * 34, x = 64 + Math.cos(a) * d, y = 66 + Math.sin(a) * d * 0.85, q = 11 + r() * 11, g = c.createRadialGradient(x - 4, y - 6, 1, x, y, q), l = 236 - (y - 40) * 0.55; g.addColorStop(0, `rgba(255,253,248,0.95)`); g.addColorStop(0.6, `rgba(${l},${l - 3},${l - 8},0.75)`); g.addColorStop(1, `rgba(${l - 20},${l - 24},${l - 30},0)`); c.fillStyle = g; c.beginPath(); c.arc(x, y, q, 0, TAU); c.fill(); } for (let i = 0; i < 120; i++) { c.strokeStyle = 'rgba(255,255,255,0.4)'; c.lineWidth = 0.8; const a = r() * TAU, d = 30 + r() * 18; c.beginPath(); c.arc(64 + Math.cos(a) * d * 0.7, 64 + Math.sin(a) * d * 0.7, 6 + r() * 9, a, a + 1.6); c.stroke(); } }));
    const smoke = new Particles({ max: Math.round(46 * detail), map: wool, fadeIn: 0.08, fadeOut: 0.5, renderOrder: 45 }); air.add(smoke.mesh);
    const bitsT = pic('bits', () => canvasTexture(256, 256, (c) => {
      const r = rng(3), cell = (i: number, f: (x: number, y: number) => void) => f((i % 2) * 128 + 64, (i >> 1) * 128 + 64);
      const cut = (p: P2[], col: string) => { c.save(); c.shadowColor = 'rgba(0,0,0,0)'; c.lineJoin = 'round'; c.strokeStyle = '#fffaf0'; c.lineWidth = 17; c.stroke(poly(p)); c.fillStyle = '#fffaf0'; c.fill(poly(p)); crayon(c, poly(p), [p[0][0] - 60, p[0][1] - 60, 130, 130], col, r, -0.7, 4, 1); c.restore(); felt(c, p, 6, INK, r, true); };
      cell(0, (x, y) => cut(BOLT.map(([u, v]): P2 => [x + u * 44, y + v * 44]), SUN)); cell(1, (x, y) => { cut(gearP(x, y, 42, 8), BLUE); c.fillStyle = '#fffaf0'; c.beginPath(); c.arc(x, y, 14, 0, TAU); c.fill(); felt(c, round(x, y, 14), 6, INK, r); });
      cell(2, (x, y) => { cut([[x - 40, y - 12], [x - 14, y - 12], [x - 14, y - 34], [x + 14, y - 34], [x + 14, y - 12], [x + 40, y - 12], [x + 40, y + 12], [x + 14, y + 12], [x + 14, y + 34], [x - 14, y + 34], [x - 14, y + 12], [x - 40, y + 12]], RED); });
      cell(3, (x, y) => { felt(c, Array.from({ length: 40 }, (_, i) => { const a = i * 0.42, q = 4 + i * 1.02; return [x + Math.cos(a) * q, y + Math.sin(a) * q] as P2; }), 13, '#fffaf0', r); felt(c, Array.from({ length: 40 }, (_, i) => { const a = i * 0.42, q = 4 + i * 1.02; return [x + Math.cos(a) * q, y + Math.sin(a) * q] as P2; }), 7, INK, r); });
    }));
    const bits = new Particles({ max: Math.round(40 * detail), map: bitsT, cols: 2, rows: 2, fadeIn: 0.05, fadeOut: 0.25, renderOrder: 46 }); air.add(bits.mesh);

    // --- skin: the box's shade, silver rivets and a drawn jaw
    const paint = new FacePaint(); paint.shadeTop(0.13, 0.55); const m = paint.make, r2 = rng(4);
    for (const s of [-1, 1]) { const [x] = paint.at(s > 0 ? 454 : 234), g = paint.fx.createLinearGradient(x, 0, x - s * 170, 0); g.addColorStop(0, 'rgb(0,150,0)'); g.addColorStop(1, 'rgb(0,0,0)'); paint.fx.fillStyle = g; paint.fx.fillRect(s > 0 ? x - 170 : x - 40, 0, 210, 1024); }
    const foilC = (x: number, y: number, r: number) => { const g = m.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.1, x, y, r); g.addColorStop(0, '#ffffff'); g.addColorStop(0.5, '#c3cad4'); g.addColorStop(1, '#7d8794'); m.fillStyle = g; m.beginPath(); m.arc(x, y, r, 0, TAU); m.fill(); felt(m, round(x, y, r + 1, 14), 3, 'rgba(38,34,44,0.85)', r2); };
    for (const [i, s] of [[425, 1], [205, -1]] as const) { const [x, y] = paint.at(i); for (let k = 0; k < 3; k++) foilC(x + s * (26 + k * 34), y - 26 - k * 17, 14); }
    { const [ax, ay] = paint.at(61), [bx, by] = paint.at(291), [, cy] = paint.at(152); for (const [x, y, s] of [[ax, ay, -1], [bx, by, 1]] as const) { const p: P2[] = Array.from({ length: 9 }, (_, i) => [x + s * (10 + i * 1.2), lerp(y + 16, cy - 26, i / 8)]); felt(m, p, 30, 'rgba(166,168,172,0.95)', r2); felt(m, p, 18, 'rgba(222,222,224,0.7)', r2); felt(m, p, 6, 'rgba(38,34,44,0.9)', r2); } }

    // --- the picture's edge: wax crayon doodles that never stand still, and warm kitchen light
    const doodle = pic('doodle', () => canvasTexture(512, 512, (c) => {
      const r = rng(21), cols = [RED, SUN, BLUE, GREEN, '#ff63b6', '#ffffff'], pen = (p: P2[], w: number, col: string, cl = false) => felt(c, p, w, col, r, cl);
      pen(gearP(120, 120, 82, 9), 9, SUN, true); pen(round(120, 120, 30), 9, SUN); pen(gearP(268, 74, 46, 7), 8, BLUE, true); pen(round(268, 74, 14), 7, BLUE); pen(BOLT.map(([u, v]): P2 => [70 + u * 48, 292 + v * 60]), 9, RED, true);
      pen(Array.from({ length: 46 }, (_, i) => { const a = i * 0.45, q = 3 + i * 1.05; return [196 + Math.cos(a) * q, 260 + Math.sin(a) * q] as P2; }), 7, GREEN); pen([[46, 400], [70, 380], [94, 402], [118, 380], [142, 402], [166, 380]], 8, cols[4]); pen([[360, 42], [392, 42], [392, 26], [424, 52], [392, 78], [392, 62], [360, 62]], 7, cols[5], true);
      for (let i = 0; i < 12; i++) { const x = 40 + r() * 420, y = 40 + r() * 420; if (x + y > 620 || x < 210 && y < 460) continue; pen([[x - 9, y], [x + 9, y]], 5, cols[i % 6]); pen([[x, y - 9], [x, y + 9]], 5, cols[i % 6]); }
    }));
    const kitchen = new Overlay(`float bo=floor(uTime*5.0); vec2 j=(vec2(hash21(vec2(bo,1.0)),hash21(vec2(bo,2.0)))-0.5)*0.006; float near=smoothstep(uFaceR*1.9,uFaceR*2.7,length(p*vec2(1.0,0.8)-vec2(0.0,uFaceR*0.35)));
      vec2 q=vec2(uv.x*uAspect,uv.y); vec2 c1=vec2(q.x,1.0-q.y)/0.30, c2=vec2(uAspect-q.x,q.y)/0.30; q+=0.004*vec2(noise(q*22.0+bo*3.0),noise(q*22.0+bo*5.0+9.0)); vec4 d=vec4(0.0);
      if(c1.x<1.0&&c1.y<1.0) d=texture2D(uDoodle,vec2(c1.x,1.0-c1.y)+j); if(c2.x<1.0&&c2.y<1.0) d=texture2D(uDoodle,vec2(c2.x,1.0-c2.y)-j);
      float wx=smoothstep(0.12,0.42,noise(uv*vec2(uAspect,1.0)*230.0)); a=d.a*wx*near*0.92; col=pow(d.rgb,vec3(0.4545)); 
      float w=smoothstep(0.35,0.0,uv.x)*smoothstep(0.35,1.0,uv.y)*0.24; col=mix(col,vec3(1.0,0.82,0.50),w*(1.0-a)); a=max(a,w); a*=uAmount;`, { uniforms: { uDoodle: { value: doodle } }, head: 'uniform sampler2D uDoodle;' });

    // --- moving parts
    const v = V(), w2 = V(), w3 = V(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = V(), P = V(), col = C('#fff');
    const wob = [new Wobble(2.1, 0.13, 1.5), new Wobble(2.5, 0.13, 1.5)], open = new Spring(0, 2.6, 0.3), rise = new Spring(0, 2.9, 0.26), hop = new Spring(0, 4, 0.35), dialS = new Spring(0, 3, 0.3), turn = new Spring(0, 4, 0.4), ext = new Spring(0, 3.2, 0.3);
    let gx = 0, gy = 0, mad = 0, wide = 0, heart = 0, dizzy = 0, grin = 0, puff = 0, step = 0, flash = 0, capA = 0;
    const cough = (s: number, n: number, hot = 1) => { for (let i = 0; i < n * detail; i++) smoke.emit({ x: s * (W + 1.5 + rnd()), y: 1 + rnd() * 4, z: -2 + rnd() * 3, vx: s * (9 + rnd() * 16) * hot, vy: 5 + rnd() * 10, vz: rnd() * 4, life: 0.9 + rnd() * 0.9, s0: 1.6 + rnd() * 1.4, s1: 5 + rnd() * 3, rot: rnd() * 6, vr: rnd() * 2 - 1, drag: 2.2, gravity: -5, a: 0.92 }); };
    return {
      head, air, paint, overlays: [kitchen],
      grade: { exposure: 1.02, contrast: 1.06, saturation: 1.1, shadows: '#4a2a18', highlights: '#fff0cf', toning: 0.2, vignette: 0.42, vignetteColor: '#3a2010' },
      update(f, dt, t, reveal, beat) {
        const e = f.expr, on = reveal > 0.004; if (t < 0.05) { smoke.list.length = 0; bits.list.length = 0; open.x = rise.x = open.v = rise.v = 0; flash = 0; }
        // --- arrival: the box drops on the head, lids and lights follow
        const pb = pop(reveal, 0, 0.42, 0.9), arrive = clamp01(reveal / 0.42); box.visible = on; hop.step(0, dt); if (f.on.nod) hop.kick(26);
        box.scale.set(lerp(0.75, 1, pb), Math.max(0.0001, pb), lerp(0.75, 1, pb)); box.position.set(0, (1 - arrive) * (1 - arrive) * 16 + Math.max(-0.2, hop.x * 0.35) + beat.pulse * 0.14 + 4 * (1 - pb), 0);
        const boil = Math.floor(t * 7); eyeU.uBoil.value = boil % 5; eyeU.uDraw.value = clamp01((reveal - 0.42) / 0.4);
        // --- the drawn eyes do what the real ones do
        mark(f, v, 468, 473); mark(f, w2, 33, 263); mark(f, w3, 133, 362); const lim = (x: number) => Math.max(-1, Math.min(1, x));
        gx = damp(gx, lim((v.x - (w2.x + w3.x) / 2) * 1.5) * 0.85, 14, dt); gy = damp(gy, lim((v.y - (w2.y + w3.y) / 2) * 1.6 - 0.1) * 0.6, 14, dt); eyeU.uGaze.value.set(gx, gy); eyeU.uShut.value.set(smooth01(e.blinkL * 1.15), smooth01(e.blinkR * 1.15));
        mad = damp(mad, clamp01(e.browDown * 1.2), 12, dt); wide = damp(wide, clamp01(Math.max(e.eyesWide, e.browUp)), 12, dt); heart = damp(heart, e.kiss > 0.4 ? 1 : 0, 18, dt); dizzy = damp(dizzy, e.mouthOpen > 0.5 ? 1 : 0, 18, dt); grin = damp(grin, clamp01(e.smile * 1.2) - e.frown * 0.9 - mad * 0.4, 10, dt);
        eyeU.uMad.value = mad; eyeU.uWide.value = wide; eyeU.uHeart.value = heart; eyeU.uDizzy.value = dizzy; eyeU.uGrin.value = grin * 1.25; eyeU.uGape.value = e.mouthOpen; eyeU.uLevel.value = beat.level; eyeU.uPos.value = beat.pos;
        for (const s of [1, -1]) { const lift = e.browUp * 1.3 + e.eyesWide * 0.5 - mad * 1.5 + (s > 0 ? 1 : -1) * e.browSkew * 0.4; P.set(s * EX, EY + 2.95 + lift * 0.62 + beat.pulse * 0.12, FR + 0.95); E.set(0, 0, s * (mad * 0.42 - e.browUp * 0.18 - e.frown * 0.16)); Q.setFromEuler(E); M.compose(P, Q, S.set(s, 1, 1).multiplyScalar(pop(reveal, 0.55, 0.3))); brows.setMatrixAt(s > 0 ? 0 : 1, M); } brows.instanceMatrix.needsUpdate = true;
        // --- knobs click round on the beat, the needle shows the mood
        const b = Math.floor(beat.pos); if (b !== step) { step = b; capA += (b % 2 ? 0.8 : -0.5) + e.smile * 1.4; } turn.step(capA, dt);
        CAPS.forEach((c, i) => { P.set(c[0], c[1], FR + 0.02); E.set(0, 0, turn.x * (i % 2 ? 1 : -1) + i); Q.setFromEuler(E); M.compose(P, Q, S.setScalar(pop(reveal, 0.45 + i * 0.05, 0.3))); caps.setMatrixAt(i, M); }); caps.instanceMatrix.needsUpdate = true;
        needle.rotation.z = lerp(1.6, -1.6, clamp01(0.12 + 0.75 * Math.max(e.smile, e.mouthOpen, e.browUp * 0.7) + 0.16 * beat.pulse)) + dialS.step(0, dt) * 0.2;
        // --- antennas
        ext.step(e.browUp * 2.2 + e.eyesWide * 1.0 - mad * 2.2, dt); if (f.on.mouthOpen) dialS.kick(20);
        for (const [i, s] of [[0, 1], [1, -1]] as const) { const wb = wob[i], shut = s > 0 ? e.blinkL : e.blinkR, U = i ? bends.uB1.value : bends.uB0.value; wb.step(f, dt); U.set(Math.max(-0.95, Math.min(0.95, s * (0.13 + e.wink * shut * 0.55) - wb.rz * 1.5 + 0.09 * Math.sin(beat.pos * Math.PI + i * 2))), Math.max(-0.8, Math.min(0.8, wb.rx * 1.4)), ext.x + beat.pulse * 0.3); P.set(s * 9.3, TOP + 0.15, 0.6); M.compose(P, Q.identity(), S.setScalar(pop(reveal, 0.5 + i * 0.08, 0.35))); ants.setMatrixAt(i, M); const hot = Math.max(0.1, (b + i) % 2 ? 0 : beat.pulse * 0.75, flash, e.wink * shut); if (i) bends.uHot.value.y = hot; else bends.uHot.value.x = hot; } ants.instanceMatrix.needsUpdate = true;
        // --- the dish looks for signals in small jerks
        dish.rotation.y = damp(dish.rotation.y, -0.35 + Math.round(Math.sin(beat.pos * 0.4) * 4) * 0.22 - f.yaw * 0.5, 16, dt); dish.rotation.x = -0.12 + 0.1 * Math.sin(t * 9) * beat.pulse; dish.scale.setScalar(pop(reveal, 0.62, 0.3));
        // --- open mouth: the lid flies up, the sign jumps out, cotton wool smoke
        if (f.on.mouthOpen) { flash = 1; rise.kick(12); open.kick(8); hop.kick(20); puff = 0.5; for (const s of [-1, 1]) cough(s, 5); for (let i = 0; i < 12 * detail; i++) { const a = (i / 12) * Math.PI; bits.emit({ x: Math.cos(a) * 5, y: TOP + 1, z: -1, vx: Math.cos(a) * (18 + rnd() * 12), vy: 22 + rnd() * 20, vz: rnd() * 8, life: 1.1 + rnd() * 0.5, s0: 2.6 + rnd() * 1.2, s1: 2.2, rot: rnd() * 6, vr: rnd() * 8 - 4, frame: i % 4, gravity: 48, drag: 0.7 }); } }
        const want = e.mouthOpen > 0.4 ? 1 : 0; open.step(want + (want ? 0 : beat.bar * 0.03), dt); rise.step(want, dt); flash = damp(flash, want * 0.25, 3, dt);
        flap.rotation.x = -Math.max(0, open.x) * 1.72 - 0.02; flap.visible = reveal > 0.1; const up = Math.max(0, rise.x); jack.visible = up > 0.02 && on; sign.position.set(0.5 * Math.sin(t * 9) * (1 - want) + wob[0].rz * 2, 0.4 + up * 9.2, 0.3); sign.rotation.set(0.05, 0.10 * Math.sin(t * 7), 0.09 * Math.sin(t * 6.3) - wob[0].rz * 0.5); sign.scale.setScalar(Math.max(0.001, lerp(0.55, 1, clamp01(up)))); spring.scale.set(1, Math.max(0.05, 0.05 + up * 1.05), 1); spring.rotation.z = -sign.position.x * 0.06;
        jack.children.forEach((c) => { const i = c.userData.i; if (i === undefined) return; const s = i ? 1 : -1, k = Math.max(0.03, up * (0.92 + 0.14 * Math.sin(t * 11 + i * 2))); c.scale.set(0.8, k, 0.8); c.position.set(s * 4.4, 2, 0.9); c.rotation.z = -s * (0.28 + 0.14 * Math.sin(t * 8 + i)); });
        puff -= dt; if (mad > 0.5 || (want && puff < 0)) { if (puff < 0) { puff = mad > 0.5 ? 0.42 : 0.6; for (const s of [-1, 1]) cough(s, 2, 0.8); } }
        // --- fairy lights chase on the beat; all of them flash with an open mouth
        for (let i = 0; i < nL; i++) { const l = lampsAt[i], lampOn = e.smile > 0.5 ? (i + Math.floor(beat.pos * 4)) % 3 === 0 : (i + b) % 2 === 0, k = Math.max(lampOn ? 0.72 + 0.5 * beat.pulse : 0.08, flash * 1.2, wide * 0.5) * clamp01((reveal - 0.6) / 0.3), c = LC[i % 5]; M.makeTranslation(l.x, l.y - 0.25, l.z + 0.06); if (reveal < 0.95) M.scale(S.setScalar(pop(reveal, 0.4 + (i / nL) * 0.3, 0.25))); bulbs.setMatrixAt(i, M); col.copy(c).multiplyScalar(0.35 + 1.25 * k); bulbs.setColorAt(i, col); const h = halo.list[i]; h.a = 0.95 * k; h.s0 = h.s1 = 3 + 4 * k; }
        bulbs.instanceMatrix.needsUpdate = true; bulbs.instanceColor!.needsUpdate = true; halo.opacity = reveal; halo.update(0);
        smoke.opacity = reveal; smoke.update(dt); bits.opacity = reveal; bits.update(dt);
      },
      dispose() { for (const g of [head, air]) g.traverse((o) => { const q = o as THREE.Mesh; q.geometry?.dispose(); (q.material as THREE.Material | undefined)?.dispose(); }); for (const p of [smoke, bits, halo]) p.dispose(); paint.dispose(); kitchen.dispose(); },
    };
  },
};
export default def;
