import { THREE, V, mat, patch, fuzz, canvasTexture, softDot, Particles, FacePaint, Overlay, Ribbon, mark, pop, Spring, Wobble, clamp01, damp, lerp, smooth01, noise3, TAU, type VibeDef } from '../kit/index.ts';

/**
 * Carol Star: your face is the middle of a carolers' star. Paper horns on a wooden hoop turn in clicks round a ring that stays still; three small
 * bundled-up singers wait for you to sing. Then it lights up from inside, throws its rays over the wall, and sweets rain into the sack.
 */

const tones = new Map<string, THREE.Color>();
/** A colour made once and shared: never change it in place. */
const C = (s: string) => { let c = tones.get(s); if (!c) tones.set(s, (c = new THREE.Color(s))); return c; };
const RASP = '#c4124c', GOLD = '#f4b52a', CREAM = '#fff4dc', BLUE = '#1c49ae', GREEN = '#178044', WOOD = '#a8713c';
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
const oval = (x: number, y: number, z: number, w = 12, h = 8) => new THREE.SphereGeometry(1, w, h).scale(x, y, z);
/** Tube straight through the given points; r(k) is its radius. */
function wire(pts: THREE.Vector3[], r: (k: number) => number, sides = 6) {
  const n = pts.length - 1, t = V(), a = V(), b = V(), up = V(0.31, 0.2, 0.93);
  return grid(sides, n, (u, v, o) => { const i = Math.round(v * n), w = u * TAU, R = r(v); t.copy(pts[Math.min(n, i + 1)]).sub(pts[Math.max(0, i - 1)]).normalize(); a.crossVectors(t, up).normalize(); b.crossVectors(a, t); o.copy(pts[i]).addScaledVector(a, Math.cos(w) * R).addScaledVector(b, Math.sin(w) * R); }, true);
}
/** Body of revolution along +y through [radius, y] points. */
const turned = (pts: readonly (readonly [number, number])[], sides = 14, bump?: (a: number, y: number) => number) => grid(sides, pts.length - 1, (u, v, o) => { const p = pts[Math.round(v * (pts.length - 1))], a = u * TAU, r = p[0] * (bump ? 1 + bump(a, p[1]) : 1); o.set(Math.sin(a) * r, p[1], Math.cos(a) * r); }, true);
const ringOf = (r: number, tube: number, y: number, segs = 20, sides = 8, squash = 1) => grid(sides, segs, (u, v, o) => { const a = v * TAU, w = u * TAU, R = r + Math.cos(w) * tube; o.set(Math.sin(a) * R, y + Math.sin(w) * tube * squash, Math.cos(a) * R); }, true);
/** Many small parts in one draw call; each point has its own colour, roughness, metalness, kind (for the shader) and joint. */
class Bag {
  private pos: number[] = []; private nor: number[] = []; private col: number[] = []; private aux: number[] = []; private idx: number[] = [];
  add(g: THREE.BufferGeometry, ink: Ink, joint = 0, rough = 0.8, metal = 0, kind = 0) {
    const P = g.attributes.position.array, N = g.attributes.normal.array, U = g.attributes.uv?.array, I = g.index?.array, base = this.pos.length / 3, n = P.length / 3, p = V(), m = V(), c = new THREE.Color(), fn = typeof ink === 'function' ? ink : null; if (!fn) c.set(ink as THREE.ColorRepresentation);
    for (let i = 0, k = 0; i < n; i++, k += 3) { fn?.(c, U ? U[i * 2] : 0, U ? U[i * 2 + 1] : 0, p.set(P[k], P[k + 1], P[k + 2]), m.set(N[k], N[k + 1], N[k + 2])); this.pos.push(P[k], P[k + 1], P[k + 2]); this.nor.push(N[k], N[k + 1], N[k + 2]); this.col.push(c.r, c.g, c.b); this.aux.push(joint, rough, metal, kind); }
    if (I) for (let i = 0; i < I.length; i++) this.idx.push(base + I[i]); else for (let i = 0; i < n; i++) this.idx.push(base + i); return this;
  }
  mesh(joints: THREE.Object3D[], uniforms: Record<string, THREE.IUniform>, light = '', soft = 0) {
    const g = new THREE.BufferGeometry(), f = (a: number[], n: number) => new THREE.Float32BufferAttribute(a, n); g.setAttribute('position', f(this.pos, 3)); g.setAttribute('normal', f(this.nor, 3)); g.setAttribute('color', f(this.col, 3)); g.setAttribute('aux', f(this.aux, 4)); g.setIndex(this.idx);
    const m = patch(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, envMapIntensity: 0.8 }), 'zirkabag' + joints.length, (s) => {
      s.uniforms.uJ = { value: joints.map((j) => j.matrixWorld) }; Object.assign(s.uniforms, uniforms);
      s.vertexShader = `attribute vec4 aux; varying vec3 vAux; varying vec3 vOb; uniform mat4 uJ[${joints.length}];\n` + s.vertexShader.replace('#include <beginnormal_vertex>', 'mat4 jm=uJ[int(aux.x+0.5)]; vec3 objectNormal=mat3(jm)*normal;').replace('#include <begin_vertex>', 'vec3 transformed=(jm*vec4(position,1.0)).xyz; vAux=aux.yzw; vOb=position;');
      s.fragmentShader = `varying vec3 vAux; varying vec3 vOb; ${Object.keys(uniforms).map((k) => `uniform float ${k};`).join(' ')}\n` + s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor=vAux.x; float vKind=vAux.z;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vAux.y;').replace('#include <opaque_fragment>', light + '\n#include <opaque_fragment>');
    });
    const mesh = new THREE.Mesh(g, soft ? fuzz(m, soft) : m); mesh.frustumCulled = false; return mesh;
  }
}
const joint = (x = 0, y = 0, z = 0, parent?: THREE.Object3D) => { const j = new THREE.Object3D(); j.position.set(x, y, z); parent?.add(j); return j; };

// ---------------------------------------------------------------- paper: patterns cut and glued by us, all on one sheet
const SHEET = 1024;
/** Six-armed snowflake as folded and cut paper; `kind` changes the cuts. */
function flake(c: CanvasRenderingContext2D, x: number, y: number, R: number, kind: number, color: string, arms = 6) {
  c.save(); c.translate(x, y); c.fillStyle = color;
  for (let i = 0; i < arms; i++) { c.save(); c.rotate((i * TAU) / arms); const p = (l: number[][]) => { for (const s of [1, -1]) { c.beginPath(); l.forEach(([a, b], k) => (k ? c.lineTo(s * a * R, -b * R) : c.moveTo(s * a * R, -b * R))); c.closePath(); c.fill(); } };
    p([[0, 0], [0.07, 0.05], [0.055, 0.9], [0, 1]]); if (kind === 0) { p([[0.03, 0.42], [0.30, 0.66], [0.27, 0.76], [0.03, 0.56]]); p([[0.03, 0.68], [0.19, 0.84], [0.15, 0.90], [0.03, 0.79]]); p([[0, 0.12], [0.19, 0.30], [0, 0.46]]); } else if (kind === 1) { p([[0, 0.5], [0.2, 0.74], [0, 1]]); p([[0.04, 0.26], [0.27, 0.42], [0.23, 0.52], [0.04, 0.38]]); } else { p([[0.03, 0.3], [0.36, 0.52], [0.18, 0.60], [0.24, 0.78], [0.03, 0.62]]); p([[0, 0.8], [0.13, 0.9], [0, 1.05]]); } c.restore(); }
  c.beginPath(); c.arc(0, 0, R * 0.17, 0, TAU); c.fill(); c.globalCompositeOperation = 'destination-out'; c.beginPath(); c.arc(0, 0, R * 0.07, 0, TAU); c.fill(); c.restore();
}
/** Paper with fibres, soft folds and a few spots of glue. */
function age(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: () => number, folds = 7) {
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); for (let i = 0; i < (w * h) / 500; i++) { const a = r() * TAU, l = 4 + r() * 12, X = x + r() * w, Y = y + r() * h; c.strokeStyle = r() < 0.5 ? 'rgba(255,255,255,0.10)' : 'rgba(60,20,10,0.09)'; c.lineWidth = 0.8; c.beginPath(); c.moveTo(X, Y); c.lineTo(X + Math.cos(a) * l, Y + Math.sin(a) * l); c.stroke(); }
  for (let i = 0; i < folds; i++) { const X = x + r() * w, Y = y + r() * h, a = r() * Math.PI, l = w * (0.3 + r() * 0.5); for (const [d, s] of [[0, 'rgba(255,255,255,0.30)'], [1.6, 'rgba(50,10,20,0.24)']] as const) { c.strokeStyle = s; c.lineWidth = 1.3; c.beginPath(); c.moveTo(X, Y + d); c.lineTo(X + Math.cos(a) * l, Y + Math.sin(a) * l + d); c.stroke(); } }
  for (let i = 0; i < 4; i++) { const X = x + r() * w, Y = y + r() * h, q = 5 + r() * 9; c.fillStyle = 'rgba(120,70,20,0.13)'; c.beginPath(); c.ellipse(X, Y, q, q * 0.7, r() * 3, 0, TAU); c.fill(); } c.restore();
}
/** Horn papers in four cells of 256 x 512 (base at the bottom), below them the band of the ring, the foil band and plain white. */
function paperSheet(r: () => number) {
  return canvasTexture(SHEET, SHEET, (c) => {
    const cell = (i: number, base: string, draw: () => void, edge: string) => {
      const x = i * 256; c.save(); c.beginPath(); c.rect(x, 0, 256, 512); c.clip(); c.fillStyle = base; c.fillRect(x, 0, 256, 512); c.translate(x + 128, 512); draw(); c.restore(); age(c, x, 0, 256, 512, r);
      // glued strip along both cut sides, and the white of the paper's own edge
      c.save(); c.beginPath(); c.rect(x, 0, 256, 512); c.clip(); c.translate(x + 128, 512); for (const s of [1, -1]) for (const [d, w, col] of [[14, 20, edge], [1, 7, '#fffaf0']] as const) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(s * (128 - d), 4); c.lineTo(s * (4 - d * 0.35), -508); c.stroke(); } c.restore();
    };
    const zig = (y: number, w: number, h: number, n: number, col: string, lw: number) => { c.strokeStyle = col; c.lineWidth = lw; c.lineJoin = 'miter'; c.beginPath(); for (let i = 0; i <= n * 2; i++) c.lineTo(-w + (w * i) / n, y + (i % 2 ? -h : 0)); c.stroke(); }, dia = (y: number, w: number, h: number, col: string) => { c.fillStyle = col; c.beginPath(); c.moveTo(0, y - h); c.lineTo(w, y); c.lineTo(0, y + h); c.lineTo(-w, y); c.fill(); };
    // raspberry: windows cut out, yellow tissue behind them
    cell(0, RASP, () => { zig(-8, 130, 26, 7, CREAM, 9); dia(-120, 50, 74, '#fff0c0'); dia(-120, 38, 58, '#ffcf3f'); dia(-120, 13, 22, RASP); c.fillStyle = CREAM; for (const s of [1, -1]) for (const [x, y, q] of [[66, -78, 8], [58, -158, 7], [78, -118, 6]]) { c.beginPath(); c.arc(s * x, y, q, 0, TAU); c.fill(); } dia(-256, 31, 52, '#fff0c0'); dia(-256, 22, 39, '#ffcf3f'); dia(-256, 7, 14, RASP); dia(-352, 15, 30, '#ffcf3f'); dia(-414, 8, 17, '#fff0c0'); zig(-196, 110, 14, 7, GOLD, 5); }, GOLD);
    // foil, with bands of raspberry
    cell(1, GOLD, () => { const g = c.createLinearGradient(-128, 0, 128, -200); g.addColorStop(0, '#ffe08a'); g.addColorStop(0.35, '#e79a14'); g.addColorStop(0.6, '#ffd964'); g.addColorStop(1, '#d98a10'); c.fillStyle = g; c.fillRect(-128, -512, 256, 512); for (const y of [-30, -128, -222, -306, -380]) { c.fillStyle = RASP; c.fillRect(-128, y - 18, 256, 18); c.fillStyle = CREAM; c.fillRect(-128, y - 22, 256, 4); c.fillRect(-128, y, 256, 4); } c.fillStyle = RASP; for (let i = 0; i < 4; i++) { const y = -78 - i * 91; dia(y, 26 - i * 4.5, 26 - i * 3, RASP); dia(y, 12 - i * 2, 12 - i * 1.5, CREAM); } }, '#ffe9a8');
    // blue tissue with cut snowflakes
    cell(2, BLUE, () => { flake(c, 0, -88, 66, 0, '#fff'); flake(c, 0, -214, 46, 2, '#fff'); flake(c, 0, -306, 30, 1, '#fff'); flake(c, 0, -374, 19, 1, '#fff'); c.fillStyle = '#cfe4ff'; for (const s of [1, -1]) for (const [x, y] of [[92, -22], [82, -150], [58, -262]]) { c.beginPath(); c.arc(s * x, y, 5, 0, TAU); c.fill(); } }, CREAM);
    // white, with a folded-and-cut plant
    cell(3, CREAM, () => { c.fillStyle = GREEN; c.fillRect(-4, -330, 8, 330); for (const [y, l] of [[-40, 66], [-104, 60], [-186, 44], [-246, 34]]) for (const s of [1, -1]) { c.beginPath(); c.moveTo(0, y); c.quadraticCurveTo(s * l * 0.35, y - l * 0.95, s * l, y - l * 0.75); c.quadraticCurveTo(s * l * 0.75, y - l * 0.05, 0, y); c.fill(); } c.fillStyle = RASP; for (const [y, q] of [[-150, 30], [-330, 24]]) for (let i = 0; i < 8; i++) { c.save(); c.translate(0, y); c.rotate((i * TAU) / 8); c.beginPath(); c.ellipse(0, -q * 0.65, q * 0.24, q * 0.5, 0, 0, TAU); c.fill(); c.restore(); } c.fillStyle = GOLD; for (const [y, q] of [[-150, 11], [-330, 9]]) { c.beginPath(); c.arc(0, y, q, 0, TAU); c.fill(); } dia(-398, 9, 22, RASP); }, RASP);
    // band of the still ring: rosettes and small trees between two strips of foil
    c.fillStyle = '#b8144a'; c.fillRect(0, 516, 1024, 160); for (let i = 0; i < 8; i++) { const x = i * 128 + 64; flake(c, x, 596, 45, i % 2 ? 1 : 0, '#fff', i % 2 ? 8 : 6); c.fillStyle = '#ffcf3f'; c.save(); c.translate(x + 64 - (i === 7 ? 1024 : 0), 596); for (const q of [0, 1024]) { c.beginPath(); c.moveTo(q, -36); c.lineTo(q + 15, 0); c.lineTo(q, 36); c.lineTo(q - 15, 0); c.fill(); } c.restore(); } age(c, 0, 516, 1024, 160, r, 14); for (const y of [516, 654]) { const g = c.createLinearGradient(0, y, 0, y + 22); g.addColorStop(0, '#d98a10'); g.addColorStop(0.4, '#ffe79a'); g.addColorStop(1, '#e09a1c'); c.fillStyle = g; c.fillRect(0, y, 1024, 22); }
    // pleated paper for the fans; wood; white
    for (let i = 0; i < 4; i++) { c.fillStyle = [CREAM, GOLD, BLUE, RASP][i]; c.fillRect(i * 256, 700, 256, 128); c.fillStyle = [RASP, CREAM, CREAM, GOLD][i]; c.fillRect(i * 256, 700, 256, 20); c.fillRect(i * 256, 752, 256, 8); for (let k = 0; k < 16; k++) { c.beginPath(); c.arc(i * 256 + 8 + k * 16, 736, 4.5, 0, TAU); c.fill(); } }
    c.fillStyle = WOOD; c.fillRect(0, 840, 512, 100); for (let i = 0; i < 90; i++) { c.strokeStyle = r() < 0.5 ? 'rgba(70,35,12,0.35)' : 'rgba(230,180,120,0.25)'; c.lineWidth = 0.8 + r() * 1.6; const y = 840 + r() * 100; c.beginPath(); c.moveTo(0, y); c.bezierCurveTo(170, y + r() * 8 - 4, 340, y + r() * 8 - 4, 512, y); c.stroke(); }
    c.fillStyle = '#fff'; c.fillRect(540, 840, 484, 184);
  });
}
/** Middle of the plain white part. */
const PLAIN: [number, number] = [0.76, 0.08];

// ---------------------------------------------------------------- the star
const R0 = 12.3, N = 12, STEP = TAU / N, RI = 10.5;
/** Paper parts with their place on the sheet. `turn` is the angle on the ring, `id` the horn; `v` runs along the part; kind: 0 paper, 1 tassel, 2 the strip that mends. */
class Paper {
  pos: number[] = []; nor: number[] = []; uv: number[] = []; col: number[] = []; aH: number[] = []; aM: number[] = []; idx: number[] = [];
  /** aM: roughness, metalness, how much of the candle comes through, distance from the middle of a facet to its lath. */
  add(g: THREE.BufferGeometry, o: { turn?: number; id?: number; kind?: number; rough?: number; metal?: number; glow?: number; color?: string; uv?: (u: number, v: number, p: THREE.Vector3) => [number, number]; along?: (u: number, v: number) => number; lath?: (u: number, v: number) => number }) {
    const P = g.attributes.position, Nn = g.attributes.normal, U = g.attributes.uv, base = this.pos.length / 3, c = C(o.color ?? '#ffffff'), p = V();
    for (let i = 0; i < P.count; i++) { p.fromBufferAttribute(P, i); const u = U.getX(i), v = U.getY(i), t = o.uv?.(u, v, p) ?? PLAIN; this.pos.push(p.x, p.y, p.z); this.nor.push(Nn.getX(i), Nn.getY(i), Nn.getZ(i)); this.uv.push(t[0], t[1]); this.col.push(c.r, c.g, c.b); this.aH.push(o.turn ?? 0, o.id ?? -1, o.along?.(u, v) ?? v, o.kind ?? 0); this.aM.push(o.rough ?? 0.85, o.metal ?? 0, o.glow ?? 0, o.lath?.(u, v) ?? 0.5); }
    for (let i = 0; i < g.index!.count; i++) this.idx.push(base + g.index!.getX(i)); return this;
  }
  geometry() { const g = new THREE.BufferGeometry(), f = (k: string, a: number[], n: number) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); f('position', this.pos, 3); f('normal', this.nor, 3); f('uv', this.uv, 2); f('color', this.col, 3); f('aH', this.aH, 4); f('aM', this.aM, 4); g.setIndex(this.idx); return g; }
}
/** A horn folded from paper: two facets that meet in a ridge, a little buckled; its own space has y along the radius. */
function horn(p: Paper, id: number, turn: number, cell: number, wide: number, len: number, z0: number, ridge: number, r: () => number) {
  const seed = r() * 50, foil = cell === 1;
  for (const s of [1, -1]) {
    const col = (s > 0 ? 1 : 0.62) * (0.93 + r() * 0.07), tint = '#' + new THREE.Color(col, col, col).getHexString(); // the fold: one side takes the light, the other lies in shade
    const g = grid(3, 7, (u, v, o) => { const w = (wide / 2) * (1 - v) + 0.09, x = s * u * w, buck = 0.10 * noise3(x * 0.9 + seed, v * 5, s * 3) * (1 - v * 0.6) * Math.min(1, u * 3); o.set(x, R0 - 0.4 + (len + 0.4) * v, z0 + (ridge * (1 - v) + 0.15) * (1 - u) + buck + 0.35 * v); }); if (s < 0) { const I = g.index!; for (let i = 0; i < I.count; i += 3) { const a = I.getX(i + 1); I.setX(i + 1, I.getX(i + 2)); I.setX(i + 2, a); } g.computeVertexNormals(); }
    p.add(g, { turn, id, color: tint, rough: foil ? 0.32 : 0.82, metal: foil ? 0.55 : 0, glow: foil ? 0.5 : 1, uv: (u, v, q) => [(cell + 0.5 + (q.x / (wide + 0.18)) * 0.985) * 0.25, 0.5 + 0.5 * Math.min(0.998, v)], along: (_u, v) => v, lath: (u) => u });
  }
  return p;
}
/** Paper tassel at the end of a horn. */
function tassel(p: Paper, id: number, turn: number, y: number, z: number, cols: string[], r: () => number, L = 2.0, n = 9) {
  for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n - 0.5) * 2.5 + (r() - 0.5) * 0.2, d = 0.25 + 0.55 * Math.abs(Math.sin(i * 2.3)), l = L * (0.8 + r() * 0.4); p.add(grid(1, 3, (u, v, o) => { const w = (u - 0.5) * 0.26, q = v * l; o.set(Math.sin(a) * q + Math.cos(a) * w, y + Math.cos(a) * q * (1 - 0.25 * v) - Math.sin(a) * w, z + d * v - 0.5 * v * v * d); }), { turn, id, kind: 1, color: cols[i % cols.length], glow: 0.25 }); }
  p.add(oval(0.34, 0.34, 0.34, 8, 6).translate(0, y, z + 0.05), { turn, id, kind: 1, color: GOLD, rough: 0.3, metal: 0.7, along: () => 0 });
}
/** Fringe cut from a strip of paper, standing on a circle; dir 1 points outwards. */
function fringe(p: Paper, R: number, n: number, L: number, z: number, lift: number, dir: number, cols: string[], r: () => number, glow = 0.35) {
  for (let i = 0; i < n; i++) { const turn = (i / n) * TAU, l = L * (0.85 + r() * 0.3), w = ((TAU * R) / n) * 0.86, k = lift * (0.6 + r() * 0.8), t = (r() - 0.5) * 0.25; const ca = Math.cos(turn), sa = Math.sin(turn); p.add(grid(1, 3, (u, v, o) => { const x = (u - 0.5) * w * (1 - 0.15 * v) + t * v, y = R + dir * l * v * (1 - 0.18 * v); o.set(x * ca + y * sa, y * ca - x * sa, z + k * v * v); }), { color: cols[i % cols.length], glow }); }
}
/** Pleated fan rosette. */
function fan(p: Paper, x: number, y: number, z: number, R: number, cell: number, n = 14) {
  p.add(grid(n * 2, 2, (u, v, o) => { const i = Math.round(u * n * 2), a = u * TAU, q = lerp(0.25, R, v), f = (i % 2 ? 0.30 : -0.05) * v * R * 0.55; o.set(x + Math.sin(a) * q, y + Math.cos(a) * q, z + 0.35 + f); }), { glow: 0.45, uv: (u, v) => [(cell + 0.02 + 0.96 * u) * 0.25, 1 - (828 - 126 * v) / SHEET] });
  p.add(oval(R * 0.24, R * 0.24, 0.16, 10, 6).translate(x, y, z + 0.5), { color: cell === 1 ? RASP : GOLD, rough: 0.35, metal: cell === 1 ? 0 : 0.7 });
}
const STAR_V = `attribute vec4 aH,aM; uniform float uT,uWave,uRev,uTick; uniform vec4 uBend; varying vec4 vM; varying vec2 vH;\n`;
const STAR_MOVE = `
  vec3 P=position, Nr=normal; float id=aH.y; vH=vec2(aH.z,id);
  if(id>-0.5){
    float g=clamp(uRev*2.1-mod(id,12.0)/12.0,0.0,1.0)-1.0; g=max(0.001,1.0+2.5*g*g*g+1.5*g*g); P.y=${R0.toFixed(2)}+(P.y-${R0.toFixed(2)})*g; P.x*=min(1.0,g+0.1); P.z*=min(1.0,g+0.05);
    if(aH.w>0.5&&aH.w<1.5){ float lead=max(0.0,cos(aH.x-uWave*1.0)); lead=pow(lead,5.0)*uBend.w; float k=aH.z*aH.z; P.x+=k*(0.30*sin(uT*2.6+id*1.7)+0.55*uTick+1.5*lead*sin(uT*21.0+id)); P.y+=aH.z*lead*2.0; P.z+=k*lead*1.6; P.x*=1.0+0.7*lead; }
    float me=1.0-step(0.5,abs(id-uBend.x)); if(aH.w>1.5){ P.xy=mix(vec2(0.0,15.0),P.xy,me*uBend.z); P.z-=(1.0-me*uBend.z)*4.0; }
    else if(me>0.5&&P.y>14.8){ float a=uBend.y*1.75, d=P.y-14.8, x=P.x; P.x=x*cos(a)+d*sin(a); P.y=14.8+d*cos(a)-x*sin(a); P.z+=0.35*abs(uBend.y)*d; }
    float c=cos(aH.x), s=sin(aH.x); P.xy=vec2(P.x*c+P.y*s,P.y*c-P.x*s); Nr.xy=vec2(Nr.x*c+Nr.y*s,Nr.y*c-Nr.x*s);
  }
  vM=aM; vec3 objectNormal=Nr;`;

const def: VibeDef = {
  id: 'zirka',
  colors: ['#f4b52a', '#d01c58'],
  create({ rnd, detail }) {
    const head = new THREE.Group(), torso = new THREE.Group(), air = new THREE.Group();
    const U = { uT: { value: 0 }, uWave: { value: 0 }, uRev: { value: 0 }, uTick: { value: 0 }, uGlow: { value: 0.3 }, uBend: { value: new THREE.Vector4(-9, 0, 0, 0) } };

    // --- paper, wood and glue
    const sheet = paperSheet(rnd), crease = canvasTexture(256, 256, (c) => { c.fillStyle = '#808080'; c.fillRect(0, 0, 256, 256); for (let i = 0; i < 46; i++) { const x = rnd() * 256, y = rnd() * 256, a = rnd() * TAU, l = 20 + rnd() * 90, g = c.createLinearGradient(x, y, x - Math.sin(a) * 16, y + Math.cos(a) * 16); g.addColorStop(0, `rgba(${rnd() < 0.5 ? '255,255,255' : '0,0,0'},0.35)`); g.addColorStop(1, 'rgba(128,128,128,0)'); c.fillStyle = g; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); c.lineTo(x + Math.cos(a) * l - Math.sin(a) * 16, y + Math.sin(a) * l + Math.cos(a) * 16); c.lineTo(x - Math.sin(a) * 16, y + Math.cos(a) * 16); c.fill(); } }, { linear: true, repeat: [5, 5] });
    const paperM = patch(new THREE.MeshStandardMaterial({ map: sheet, bumpMap: crease, bumpScale: 1.6, vertexColors: true, side: THREE.DoubleSide, envMapIntensity: 0.55 }), 'zirkapaper', (s) => {
      Object.assign(s.uniforms, U); s.vertexShader = STAR_V + s.vertexShader.replace('#include <beginnormal_vertex>', STAR_MOVE).replace('#include <begin_vertex>', 'vec3 transformed=P;');
      s.fragmentShader = 'uniform float uGlow,uT; varying vec4 vM; varying vec2 vH;\n' + s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor=vM.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vM.y; diffuseColor.rgb*=0.70;')
        .replace('#include <opaque_fragment>', `float fl=0.88+0.08*sin(uT*9.0+vH.y*1.9)+0.06*sin(uT*17.0+vH.y); float body=vH.y>-0.5?mix(1.95,0.22,smoothstep(0.0,0.95,vH.x))*(0.45+0.95*sin(3.1416*min(1.0,vM.w+0.12))):0.7; float lath=1.0-0.6*smoothstep(0.82,0.97,vM.w)-0.5*smoothstep(0.09,0.0,vM.w)*step(0.0,vH.y); if(vH.y>-0.5&&vM.z>0.4) lath*=1.0-0.42*exp(-pow((vH.x-0.34)*42.0,2.0))-0.36*exp(-pow((vH.x-0.64)*48.0,2.0)); outgoingLight*=mix(1.0,0.62+0.38*lath,min(1.0,uGlow*0.8)*step(0.4,vM.z)); vec3 thr=pow(diffuseColor.rgb,vec3(1.12))*vec3(2.0,0.98,0.36); outgoingLight+=thr*vM.z*uGlow*fl*body*lath;\n#include <opaque_fragment>`);
    });
    // --- what turns: twelve horns in front, twelve behind, tassels, fringe, the hoop
    const star = new THREE.Group(), spin = new THREE.Group(), P = new Paper(); star.position.set(0, 0.7, 2.2); head.add(star); star.add(spin);
    for (let i = 0; i < N; i++) { const a = (i + 0.5) * STEP; horn(P, i + N, a, i % 2 ? 2 : 3, 6.0, 8.0, -1.4, 1.3, rnd); tassel(P, i + N, a, R0 + 8.0, -1.0, i % 2 ? [CREAM, '#8fb8ff'] : [RASP, CREAM], rnd, 1.3, 7); }
    for (let i = 0; i < N; i++) { const a = i * STEP, L = i % 2 ? 6.4 : 7.6; horn(P, i, a, i % 2, 6.6, L, 0.2, 2.1, rnd); tassel(P, i, a, R0 + L, 0.75, i % 2 ? [RASP, GOLD, CREAM] : [GOLD, CREAM, '#ff7aa2'], rnd, 1.6, 9); P.add(grid(3, 1, (u, v, o) => { const x = (u - 0.5) * 4.5; o.set(x, 14.25 + v * 1.05 + 0.16 * x + 0.05 * Math.sin(x * 5), 2.05 - Math.abs(x) * 0.62); }), { turn: a, id: i, kind: 2, color: '#efe2c4', glow: 0.35 }); }
    P.add(grid(72, 6, (u, v, o) => { const a = u * TAU, w = v * TAU; o.set(Math.sin(a) * (R0 + 0.15 + 0.42 * Math.cos(w)), Math.cos(a) * (R0 + 0.15 + 0.42 * Math.cos(w)), 0.3 + 0.8 * Math.sin(w)); }), { uv: (u, v) => [((u * 6) % 1) * 0.49, 0.09 + v * 0.08] });
    fringe(P, R0 + 0.1, 104, 1.5, 1.7, 0.75, 1, [CREAM, CREAM, '#ffd34d', '#ff8fb2'], rnd);
    const starM = new THREE.Mesh(P.geometry(), paperM); starM.frustumCulled = false; spin.add(starM);
    // --- what stays: the bent slat, the band round the face, fans of pleated paper
    const S = new Paper(), hold = new THREE.Group(); star.add(hold);
    S.add(grid(72, 3, (u, v, o) => { const a = u * TAU; o.set(Math.sin(a) * RI, Math.cos(a) * RI, lerp(-1.6, 1.7, v)); }), { uv: (u, v) => [((u * 5) % 1) * 0.49, 0.085 + v * 0.09] });
    S.add(grid(96, 3, (u, v, o) => { const a = u * TAU, q = lerp(RI - 0.12, R0 + 0.55, v); o.set(Math.sin(a) * q, Math.cos(a) * q, 1.75 + 0.35 * Math.sin(v * Math.PI) + 0.05 * Math.sin(a * 23)); }), { glow: 0.5, uv: (u, v) => [u * 3, 1 - lerp(675, 517, v) / SHEET] });
    fringe(S, RI + 0.1, 92, 1.0, 1.95, 0.7, -1, [CREAM, '#ffd34d', CREAM, '#ff8fb2'], rnd, 0.3);
    for (const [deg, q, cell] of [[0, 1.75, 1], [38, 1.3, 0], [-38, 1.3, 0], [74, 1.5, 3], [-74, 1.5, 3], [108, 1.3, 2], [-108, 1.3, 2]] as const) { const a = (deg * Math.PI) / 180; fan(S, Math.sin(a) * 11.7, Math.cos(a) * 11.7, 2.0, q, cell, deg ? 13 : 16); }
    sheet.wrapS = THREE.RepeatWrapping; const holdM = new THREE.Mesh(S.geometry(), paperM); holdM.frustumCulled = false; hold.add(holdM);

    // --- light on the wall behind, in rays that turn with the horns
    const rays = new THREE.Mesh(new THREE.PlaneGeometry(110, 110), new THREE.ShaderMaterial({ depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, toneMapped: false, uniforms: { ...U, uRot: { value: 0 } },
      vertexShader: 'varying vec2 vP; void main(){ vP=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); gl_Position.z=gl_Position.w*0.9985; }',
      fragmentShader: `uniform float uGlow,uRot,uRev,uT; varying vec2 vP; void main(){ float r=length(vP), a=atan(vP.x,vP.y)-uRot; float w=0.5+0.5*cos(a*12.0), w2=0.5+0.5*cos(a*6.0); float ray=mix(smoothstep(0.35,1.0,w),smoothstep(0.55,0.95,w2),0.35); float f=exp(-(r-14.0)*0.055)*smoothstep(9.0,15.0,r)*(1.0-smoothstep(38.0,54.0,r)); vec3 c=mix(vec3(1.0,0.66,0.26),mix(vec3(1.0,0.34,0.42),vec3(0.45,0.62,1.0),step(0.0,sin(a*6.0+0.4))),smoothstep(18.0,46.0,r)*0.55); float halo=exp(-abs(r-16.0)*0.12)*0.35*smoothstep(10.0,12.5,r); float dark=smoothstep(10.4,18.0,r)*(1.0-smoothstep(44.0,55.0,r))*0.56*uRev; gl_FragColor=vec4(c*(ray*f*0.85+halo)*uGlow*uRev+vec3(0.030,0.060,0.165)*dark,dark); }` })); rays.position.z = 1; rays.frustumCulled = false; rays.renderOrder = -85; star.add(rays);
    // it belongs to the picture behind everyone: far away in depth and drawn before all props, so that it spares other heads; the glow in the gap round the head comes later and lies behind the head
    const gap = new THREE.Mesh(new THREE.CircleGeometry(15, 40), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, toneMapped: false, uniforms: { ...U, uRot: (rays.material as THREE.ShaderMaterial).uniforms.uRot }, vertexShader: 'varying vec2 vP; void main(){ vP=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: 'uniform float uGlow,uRot,uRev; varying vec2 vP; void main(){ float r=length(vP), a=atan(vP.x,vP.y)-uRot; gl_FragColor=vec4(vec3(1.0,0.62,0.24)*(0.16+0.42*smoothstep(0.35,1.0,0.5+0.5*cos(a*12.0)))*(1.0-smoothstep(11.5,15.0,r))*uGlow*uRev,1.0); }' })); gap.position.z = -9; gap.renderOrder = -20; star.add(gap);

    // --- bells and ribbons on the ring
    const bellJ = [joint(), joint(), joint(), joint()], bellB = new Bag(), bellAt = [128, 146, -128, -146].map((d) => { const a = (d * Math.PI) / 180; return V(Math.sin(a) * 12.0, Math.cos(a) * 12.0, 2.7); });
    const bell = (b: Bag, j: number, k: number, y = 0) => { const s = (g: THREE.BufferGeometry) => g.scale(k, k, k).translate(0, y, 0); b.add(s(turned([[0.02, 0], [0.32, -0.02], [0.46, -0.2], [0.55, -0.7], [0.78, -1.15], [1.0, -1.35], [0.98, -1.45], [0.75, -1.3], [0.4, -0.6]], 16)), '#ffc64a', j, 0.2, 1).add(s(oval(0.2, 0.26, 0.2, 8, 6).translate(0, -1.45, 0)), '#8a5a1a', j, 0.3, 1).add(s(ringOf(0.2, 0.07, 0, 10, 5).rotateX(Math.PI / 2).translate(0, 0.15, 0)), '#ffc64a', j, 0.25, 1); };
    bellJ.forEach((_, i) => bell(bellB, i, 1.05, -0.35)); const bellsM = bellB.mesh(bellJ, {}); star.add(bellsM);
    const weave = canvasTexture(64, 512, (c) => { c.fillStyle = '#fff'; c.fillRect(0, 0, 64, 512); c.fillStyle = '#ffd98a'; c.fillRect(4, 0, 6, 512); c.fillRect(54, 0, 6, 512); for (let i = 0; i < 16; i++) { c.save(); c.translate(32, 16 + i * 32); c.rotate(Math.PI / 4); c.fillRect(-7, -7, 14, 14); c.restore(); } c.globalCompositeOperation = 'destination-out'; c.beginPath(); c.moveTo(0, 512); c.lineTo(32, 484); c.lineTo(64, 512); c.fill(); }), satin = (c: string) => mat.satin(c, { map: weave, alphaTest: 0.5, emissive: c, emissiveIntensity: 0.10 }), ribbons = [[-12.4, -4.6, RASP, 20], [-11.4, -6.2, GOLD, 17], [12.4, -4.6, BLUE, 20], [11.4, -6.2, GREEN, 17]].map(([x, y, col, L]) => { const r = new Ribbon(V(x as number, (y as number) + 0.7, -0.6), V(1, 0, 0), satin(col as string), { length: L as number, width: 1.5, points: 10, stiffness: 0.10, damping: 2.2 }); head.add(r.mesh); return r; });

    // --- the choir: three small figures of felt, wrapped up to the nose, on a snowy bench
    const bag = new Bag(), J: THREE.Object3D[] = [], nj = (x = 0, y = 0, z = 0, p?: THREE.Object3D) => { const j = joint(x, y, z, p); J.push(j); return j; }, id = (j: THREE.Object3D) => J.indexOf(j), root = nj();
    const WOOL = (a: string, b: string): Ink => (c, _u, _v, p) => { c.set(a).lerp(C(b), clamp01(0.5 + 0.5 * noise3(p.x * 5, p.y * 5, p.z * 5))); }, FUR: Ink = (c, _u, _v, p, n) => { c.set('#fff8ea').lerp(C('#cbbfae'), clamp01(0.35 - n.y * 0.4 + 0.5 * noise3(p.x * 6, p.y * 6, p.z * 6))); };
    const lump = (r: number, tube: number, y: number, k = 0.22) => { const g = ringOf(r, tube, y, 22, 7), a = g.attributes.position as THREE.BufferAttribute; for (let i = 0; i < a.count; i++) { const x = a.getX(i), Y = a.getY(i), z = a.getZ(i), s = 1 + (k * noise3(x * 2.6, Y * 2.6, z * 2.6) * tube) / r; a.setXYZ(i, x * s, Y + k * 0.5 * noise3(x * 3 + 9, Y, z * 3), z * s); } g.computeVertexNormals(); return g; };
    const BY = -19.4; bag.add(wire([V(-13.4, 0, 0), V(-6, 0.08, 0), V(0, -0.05, 0), V(6, 0.1, 0), V(13.4, 0, 0)].map((q) => q.add(V(0, BY - 0.55, 5.6))), () => 0.75, 10), (c, u, v) => { c.set('#7a4c28').lerp(C('#b07c48'), 0.5 + 0.5 * Math.sin(u * 33 + v * 5)); }, 0, 0.8);
    bag.add(grid(40, 8, (u, v, o) => { const x = lerp(-13.3, 13.3, u), w = v * TAU, end = Math.sin(Math.min(1, Math.min(u, 1 - u) * 9) * 1.57), h = (0.42 + 0.25 * noise3(x * 0.6, 3, 1)) * end; o.set(x, BY - 0.12 + Math.sin(w) * h * (Math.sin(w) < 0 ? 1.1 + 0.8 * noise3(x * 1.4, 1, 5) : 1), 5.6 + Math.cos(w) * 1.25 * end); }, true), (c, _u, _v, _p, n) => { c.set('#f4f9ff').lerp(C('#8fb0e6'), clamp01(0.35 - n.y * 0.6)); }, 0, 0.7);
    interface Singer { j: THREE.Object3D; h: THREE.Object3D; m: THREE.Object3D; e: THREE.Object3D; a: THREE.Object3D[]; s: number; x: number; end: THREE.Object3D }
    const CAST = [{ x: -8.7, s: 1.34, coat: '#1f5fae', trim: GOLD, scarf: [RASP, CREAM], face: ['#e9b98c', '#d99a68'], hat: 0 }, { x: -1.5, s: 1.24, coat: '#c21d4e', trim: CREAM, scarf: [GREEN, GOLD], face: ['#b97a4c', '#a0653a'], hat: 1 }, { x: 5.1, s: 1.02, coat: '#1f8a4c', trim: '#ff9ab8', scarf: [GOLD, '#e0661c'], face: ['#f3cfa6', '#e2b183'], hat: 2 }];
    const choir: Singer[] = CAST.map((k, i) => {
      const j = nj(k.x, BY + 0.2, 5.9), jb = id(j), h = nj(0, 3.0, 0.15, j), jh = id(h), m = nj(0, 0.72, 1.40, h), jm = id(m), e = nj(0, 1.32, 1.36, h), je = id(e), coat = C(k.coat), a = [1, -1].map((s) => nj(s * 1.5, 2.45, 0.35, j)); j.scale.setScalar(k.s);
      bag.add(turned([[0.1, 0], [2.0, 0], [2.42, 0.2], [2.45, 0.55], [2.38, 0.85], [2.28, 1.15], [2.15, 1.5], [1.95, 2.1], [1.7, 2.7], [1.2, 3.15], [0.5, 3.35]], 28), (c, u, v, p) => { c.copy(coat).multiplyScalar(0.86 + 0.18 * noise3(p.x * 4, p.y * 4, p.z * 4)); if (v > 0.35 && v < 0.55) { if (Math.round(u * 28) % 2) c.set(k.trim); } }, jb, 0.9).add(lump(2.32, 0.40, 0.25), FUR, jb, 1);
      bag.add(wire([V(0, 0.4, 2.42), V(0.03, 1.3, 2.32), V(0, 2.2, 1.98), V(0, 2.9, 1.5)], () => 0.27, 6), FUR, jb, 1); for (const y of [1.0, 1.75]) bag.add(oval(0.17, 0.17, 0.1, 8, 5).translate(0.55, y, 2.42 - y * 0.14), GOLD, jb, 0.3, 0.8);
      // scarf, twice round, with an end that swings
      const stripe: Ink = (c, _u, v) => { c.copy(C(k.scarf[Math.floor(v * 12) % 2])); }; bag.add(ringOf(1.36, 0.46, 3.0, 24, 8, 0.85), stripe, jb, 0.95).add(ringOf(1.24, 0.42, 3.5, 24, 8, 0.8), stripe, jb, 0.95); const end = nj(i === 2 ? 0.9 : -0.9, 3.0, 1.55, j); bag.add(grid(3, 8, (u, v, o) => o.set((u - 0.5) * (0.95 + 0.15 * v), -2.1 * v, 0.35 + 0.75 * Math.sin(v * 1.4) + 0.06 * Math.sin(u * 9))), (c, _u, v) => { c.copy(C(k.scarf[Math.floor(v * 7.9) % 2])); }, id(end), 0.95); for (let q = 0; q < 5; q++) bag.add(wire([V((q / 4 - 0.5) * 1.0, -2.1, 1.08), V((q / 4 - 0.5) * 1.1, -2.6, 1.1)], () => 0.06, 4), k.scarf[1], id(end), 0.95);
      // face of felt: round, two beads, rosy cheeks
      bag.add(oval(1.62, 1.5, 1.45, 18, 12).translate(0, 1.15, 0), WOOL(k.face[0], k.face[1]), jh, 0.95).add(oval(0.24, 0.2, 0.2, 8, 6).translate(0, 1.02, 1.5), '#e8604c', jh, 0.8); for (const s of [1, -1]) bag.add(oval(0.36, 0.28, 0.12, 9, 6).rotateY(s * 0.75).translate(s * 0.98, 0.82, 1.07), '#ee6a62', jh, 0.95).add(oval(0.23, 0.29, 0.14, 10, 8).translate(s * 0.58, 0, 0.0), '#1a0f12', je, 0.08).add(oval(0.075, 0.09, 0.05, 6, 4).translate(s * 0.58 + 0.07, 0.11, 0.115), '#ffffff', je, 0.1, 0, 3).add(wire([V(s * 0.38, 1.70, 1.36), V(s * 0.62, 1.78, 1.28), V(s * 0.86, 1.68, 1.12)], () => 0.075, 4), '#5a3420', jh, 0.95);
      bag.add(oval(0.60, 0.60, 0.22, 14, 8).translate(0, 0, 0.0), '#4a0a14', jm, 0.6).add(oval(0.36, 0.22, 0.12, 9, 6).translate(0, -0.30, 0.15), '#e2566a', jm, 0.5);
      // hats: curly lambskin, knitted with a bobble, and one with ear flaps that is much too big
      if (k.hat === 0) bag.add(turned([[1.62, 1.75], [1.80, 1.85], [1.86, 2.3], [1.84, 2.8], [1.78, 3.4], [1.72, 3.75], [1.4, 3.95], [0.1, 3.9]], 26, (a2, y) => 0.055 * Math.sin(a2 * 13 + Math.sin(y * 7) * 2) * Math.sin(y * 9 + a2 * 5)), (c, _u, _v, p) => { c.set('#4a4752').lerp(C('#a8a4b0'), clamp01(0.45 + 0.75 * noise3(p.x * 3.4, p.y * 3.4, p.z * 3.4))); }, jh, 1).add(oval(1.3, 0.35, 1.3, 14, 6).translate(0, 3.85, 0), RASP, jh, 0.9);
      else if (k.hat === 1) { bag.add(turned([[1.68, 1.7], [1.84, 1.85], [1.86, 2.15], [1.74, 2.35], [1.66, 2.36], [1.62, 2.7], [1.42, 3.2], [0.95, 3.65], [0.1, 3.8]], 36, (a2) => 0.025 * Math.cos(a2 * 18)), (c, u, v) => { c.set(v < 0.42 ? CREAM : v > 0.6 && v < 0.72 ? GOLD : BLUE); if (Math.round(u * 36) % 2) c.multiplyScalar(0.8); }, jh, 1); for (let q = 0; q < 46; q++) { const y = 1 - ((q + 0.5) / 46) * 2, a2 = q * 2.4, r2 = Math.sqrt(1 - y * y), d = V(Math.cos(a2) * r2, y, Math.sin(a2) * r2); bag.add(wire([d.clone().multiplyScalar(0.2), d.clone().multiplyScalar(0.92)].map((w) => w.add(V(0, 4.15, 0))), (z) => 0.11 + 0.13 * z, 4), q % 3 ? CREAM : '#ff8fb2', jh, 1); } }
      else { bag.add(turned([[1.86, 1.55], [2.02, 1.8], [2.08, 2.3], [1.98, 2.9], [1.6, 3.45], [0.9, 3.75], [0.1, 3.82]], 22), (c, u) => { c.set('#8a5530').lerp(C('#6a3c1e'), 0.5 + 0.5 * Math.sin(u * TAU * 4)); }, jh, 0.7).add(lump(1.86, 0.42, 1.95, 0.3), FUR, jh, 1); for (const s of [1, -1]) bag.add(grid(4, 5, (u, v, o) => { const w = (u - 0.5) * 1.5 * (1 - 0.45 * v * v); o.set(s * (1.86 + 0.35 * v), 1.7 - v * 1.7, w - 0.1); }), (c, _u, v) => { c.set(v > 0.8 ? '#fff4e0' : '#8a5530'); }, jh, 0.9).add(wire([V(s * 2.2, 0, -0.1), V(s * 2.3, -0.8, 0), V(s * 2.15, -1.5, 0.1)], () => 0.06, 4), CREAM, jh, 0.9); }
      a.forEach((q, w) => { const s = w ? -1 : 1; bag.add(wire([V(0, 0, 0), V(s * 0.6, -0.5, 0.35), V(s * 0.75, -0.75, 1.15)], (z) => 0.62 - 0.1 * z, 9), (c) => c.copy(coat), id(q), 0.9).add(lump(0.46, 0.2, 0).rotateX(1.35).translate(s * 0.75, -0.76, 1.2), FUR, id(q), 1).add(oval(0.5, 0.46, 0.58, 10, 7).translate(s * 0.75, -0.76, 1.65), k.scarf[0], id(q), 0.95).add(oval(0.18, 0.3, 0.2, 7, 5).translate(s * 0.42, -0.42, 1.65), k.scarf[0], id(q), 0.95); });
      return { j, h, m, e, a, s: k.s, x: k.x, end };
    });
    // a hand bell for the first, a lantern for the second
    { const g = nj(-0.75, -0.55, 1.75, choir[0].a[1]); bag.add(wire([V(0, 0, 0), V(0, 1.3, 0)], () => 0.17, 7), '#8a4a20', id(g), 0.5); bell(bag, id(g), 1.0, -0.05); }
    const lamp = nj(0.75, -0.95, 1.85, choir[1].a[0]); { const L = id(lamp); bag.add(ringOf(0.42, 0.06, 0, 12, 5).rotateX(Math.PI / 2).translate(0, 0.1, 0), '#caa050', L, 0.3, 1).add(turned([[0.12, -0.28], [0.9, -0.72], [0.92, -0.8], [0.6, -0.82]], 4), '#b8862c', L, 0.35, 0.9).add(turned([[0.62, -0.82], [0.66, -2.05]], 4), '#ffdf90', L, 0.4, 0, 2).add(turned([[0.78, -2.05], [0.8, -2.2], [0.02, -2.22]], 4), '#b8862c', L, 0.35, 0.9); for (let q = 0; q < 4; q++) { const a2 = (q * Math.PI) / 2; bag.add(wire([V(Math.sin(a2) * 0.68, -0.8, Math.cos(a2) * 0.68), V(Math.sin(a2) * 0.72, -2.1, Math.cos(a2) * 0.72)], () => 0.075, 5), '#b8862c', L, 0.35, 0.9); } }

    // --- sweets: wrapped candy, gilded walnut, apple, honey cake, mandarin
    const sweet = (kind: number, jn: number, s: number, at?: THREE.Matrix4) => {
      const put = (g: THREE.BufferGeometry) => { g.scale(s, s, s); if (at) g.applyMatrix4(at); return g; };
      if (kind === 0) { bag.add(put(oval(0.85, 0.55, 0.55, 12, 8)), (c, _u, _v, p) => { c.set(Math.floor(p.x * 3.2 + 20 + p.y * 1.4) % 2 ? RASP : CREAM); }, jn, 0.3); for (const d of [1, -1]) bag.add(put(grid(10, 2, (u, v, o) => { const w = u * TAU, r = 0.14 + 0.52 * v; o.set(d * (0.75 + 0.62 * v + (Math.round(u * 10) % 2 ? 0.1 : 0)), Math.cos(w) * r, Math.sin(w) * r); })), (c, u) => { c.set(Math.round(u * 10) % 2 ? '#ff9ab8' : RASP); }, jn, 0.3); }
      else if (kind === 1) { const g = oval(0.72, 0.85, 0.72, 14, 10), p = g.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + 0.10 * noise3(x * 5, y * 4, z * 5) + 0.07 * Math.exp(-((x / 0.12) ** 2)); p.setXYZ(i, x * k, y * k, z * k); } g.computeVertexNormals(); bag.add(put(g), '#ffc23a', jn, 0.28, 0.9); }
      else if (kind === 2) bag.add(put(oval(0.88, 0.8, 0.88, 14, 10)), (c, _u, _v, p) => { c.set('#d4202c').lerp(C('#ffc04a'), clamp01(p.y * 0.8 + 0.25 * noise3(p.x * 3, p.y * 2, p.z * 3) - 0.1)); }, jn, 0.25).add(put(wire([V(0, 0.65, 0), V(0.08, 1.15, 0)], () => 0.07, 5)), '#5a3418', jn).add(put(oval(0.36, 0.05, 0.18, 7, 4).rotateZ(0.5).translate(0.38, 1.05, 0)), '#4aa83c', jn, 0.5);
      else if (kind === 3) { bag.add(put(turned([[0.02, -0.2], [0.9, -0.2], [1.02, 0], [0.9, 0.2], [0.02, 0.24]], 24, (a) => 0.07 * Math.cos(a * 8)).rotateX(Math.PI / 2)), (c, _u, v) => { c.set('#a85a22').lerp(C('#c97a34'), v); }, jn, 0.7); for (let q = 0; q < 8; q++) { const a = (q / 8) * TAU; bag.add(put(oval(0.11, 0.11, 0.07, 6, 4).translate(Math.sin(a) * 0.72, Math.cos(a) * 0.72, 0.26)), '#ffffff', jn, 0.5); } bag.add(put(ringOf(0.36, 0.07, 0, 12, 4).rotateX(Math.PI / 2).translate(0, 0, 0.27)), '#ff8fb2', jn, 0.5).add(put(oval(0.14, 0.14, 0.08, 6, 4).translate(0, 0, 0.27)), '#ffffff', jn, 0.5); }
      else bag.add(put(oval(0.85, 0.72, 0.85, 14, 9)), '#ff8a14', jn, 0.45).add(put(oval(0.42, 0.05, 0.2, 7, 4).rotateZ(0.35).translate(0.32, 0.76, 0)), '#2f8a3a', jn, 0.45);
    };
    const sack = nj(10.3, BY + 0.1, 6.6), heap = nj(0, 2.6, 0, sack); bag.add(turned([[0.1, 0], [1.75, 0.02], [2.15, 0.5], [2.2, 1.2], [1.95, 2.0], [1.55, 2.55], [1.72, 2.85], [1.95, 3.2], [1.82, 3.18], [1.45, 2.8], [1.35, 2.3]], 24, (a, y) => 0.045 * Math.sin(a * 7 + y * 2) + 0.07 * Math.max(0, y - 2.3) * Math.sin(a * 11)), (c, u, _v, p) => { c.set('#c8a06a').lerp(C('#8e6a3c'), clamp01(0.35 + 0.35 * Math.sin(p.y * 26) * Math.sin(u * TAU * 26) + 0.4 * noise3(p.x * 2, p.y * 2, p.z * 2))); }, id(sack), 1).add(ringOf(1.56, 0.13, 2.55, 20, 6), RASP, id(sack), 0.8).add(grid(4, 4, (u, v, o) => { const a = -0.35 + (u - 0.5) * 0.65, y = 0.75 + v * 1.05; o.set(Math.sin(a) * 2.25, y, Math.cos(a) * 2.25); }), (c, u, v) => { c.set(Math.min(u, v, 1 - u, 1 - v) < 0.1 ? CREAM : BLUE); }, id(sack), 0.95);
    [[-0.7, 0, 0.5, 2], [0.65, 0.1, 0.45, 0], [0, 0.2, -0.5, 4], [0, 0.5, 0.35, 3], [-0.55, 0.65, -0.1, 1], [0.6, 0.7, -0.1, 4]].forEach(([x, y, z, k], i) => sweet(k, id(heap), 0.82, new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(i, i * 2, i * 0.7)).setPosition(x, y, z)));
    const FLY = 10, flying = Array.from({ length: FLY }, (_, i) => { const j = nj(); sweet(i % 5, id(j), 1.25); return { j, k: 2, d: 1, a: V(), b: V(), r: V(), to: 0 }; }), snack = nj(0, 0, 0, choir[2].a[1]); sweet(3, id(snack), 0.62); snack.position.set(-0.8, -0.35, 2.15);
    const choirM = bag.mesh(J, { uGlow: U.uGlow, uT: U.uT }, `if(vKind>2.5) outgoingLight=vec3(1.0); else if(vKind>1.5) outgoingLight+=vec3(1.5,0.95,0.38)*(0.75+0.5*uGlow+0.08*sin(uT*13.0)); outgoingLight+=diffuseColor.rgb*vec3(0.55,0.33,0.13)*uGlow*0.75*smoothstep(-0.2,0.9,normal.y+0.25);`, 0.3); torso.add(choirM);

    // --- in the air: notes and stars cut from paper, breath, snow
    const bitT = canvasTexture(384, 64, (c) => { c.clearRect(0, 0, 384, 64); const note = (x: number, two: boolean) => { for (const [w, col] of [[9, '#ffffff'], [0, '#8a8a8a']] as const) { c.fillStyle = c.strokeStyle = col; c.lineJoin = 'round'; c.lineWidth = w || 1; const e = (X: number, Y: number) => { c.beginPath(); c.ellipse(X, Y, 8.5, 6.5, -0.4, 0, TAU); c.fill(); if (w) c.stroke(); }; const bar = (l: number[][]) => { c.beginPath(); l.forEach(([a, b], i) => (i ? c.lineTo(a, b) : c.moveTo(a, b))); c.closePath(); c.fill(); if (w) c.stroke(); }; if (two) { e(x - 13, 48); e(x + 13, 43); bar([[x - 8, 47], [x - 8, 14], [x + 21, 9], [x + 21, 42], [x + 17, 42], [x + 17, 21], [x - 4, 25], [x - 4, 47]]); } else { e(x - 6, 48); bar([[x - 1, 47], [x - 1, 9], [x + 4, 9], [x + 15, 22], [x + 14, 34], [x + 3, 23], [x + 3, 47]]); } } }; note(32, false); note(96, true);
      c.fillStyle = '#fff'; c.beginPath(); for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU, r = i % 2 ? 11 : 28; c.lineTo(160 + Math.sin(a) * r, 32 - Math.cos(a) * r); } c.fill(); flake(c, 224, 32, 28, 0, '#fff'); const g = c.createRadialGradient(288, 32, 0, 288, 32, 31); g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(0.5, 'rgba(255,255,255,0.4)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(256, 0, 64, 64); const g2 = c.createRadialGradient(352, 32, 0, 352, 32, 22); g2.addColorStop(0, '#fff'); g2.addColorStop(0.6, 'rgba(255,255,255,0.9)'); g2.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g2; c.fillRect(320, 0, 64, 64); });
    const bits = new Particles({ max: Math.round(150 * detail) + 10, map: bitT, cols: 6, fadeIn: 0.08, fadeOut: 0.35 }), sparks = new Particles({ max: Math.round(50 * detail) + 6, map: softDot(), blending: 'add', fadeIn: 0.05, fadeOut: 0.6 }); air.add(bits.mesh, sparks.mesh);

    // --- the face: turning light from the ring, cold rosy cheeks, three foil stars on each cheekbone
    const paint = new FacePaint(`uniform float uGlow,uRot; vec3 extra(vec3 col, vec3 skin, vec2 uv, vec4 make, vec3 n, float amount){ vec2 d=(uv-vec2(0.5,0.5))*vec2(1.0,1.0); float r=length(d), a=atan(d.x,d.y), m0=texture2D(tFx,uv).r; float w=smoothstep(0.25,0.95,0.5+0.5*cos((a-uRot)*6.0)); float e=smoothstep(0.16,0.50,r); vec3 lamp=vec3(1.0,0.60,0.22)*(0.22+0.9*w)*e; lamp*=m0;
        col*=mix(vec3(1.0),vec3(1.07,1.01,0.95),amount*m0); col+=lamp*(0.10+luma(skin)*1.1)*uGlow*0.95*amount; float g=texture2D(tFx,uv).b; col+=vec3(1.0,0.85,0.45)*g*(0.25+0.75*pow(0.5+0.5*sin(uTime*3.0+uv.x*40.0+n.x*12.0),3.0))*amount*0.55; return col; }`, { uGlow: U.uGlow, uRot: (rays.material as THREE.ShaderMaterial).uniforms.uRot });
    const mk = paint.make; paint.maskSkin({ eyes: false, lips: false, edge: 70 }); paint.shadeTop(0.10, 0.45); for (const [i, s] of [[425, 1], [205, -1]] as const) { const [x, y] = paint.at(i), e = new Path2D(); e.ellipse(x + s * 6, y - 26, 62, 50, 0, 0, TAU); paint.soft(mk, e, 'rgba(226,56,70,0.27)', 26); for (const [dx, dy, r] of [[34, -92, 15], [70, -62, 11], [2, -84, 8.5]]) { const X = x + s * dx, Y = y + dy, q = new Path2D(); for (let k = 0; k < 16; k++) { const a = (k / 16) * TAU, R = k % 2 ? r * 0.48 : r * 1.25; q.lineTo(X + Math.sin(a) * R, Y - Math.cos(a) * R); } q.closePath(); mk.fillStyle = '#f7b52c'; mk.strokeStyle = '#fff3cc'; mk.lineWidth = 2; mk.fill(q); mk.stroke(q); paint.soft(paint.fx, q, 'rgb(0,0,200)', 3); } } { const [x, y] = paint.at(4), e = new Path2D(); e.ellipse(x, y, 34, 26, 0, 0, TAU); paint.soft(mk, e, 'rgba(230,60,60,0.24)', 14); }

    // --- a blue evening; one window with its light on
    const night = new Overlay(`vec2 q=vec2(uv.x*uAspect,uv.y); vec2 c=vec2(uAspect-0.083,0.922), d=(q-c)*1.22; float far=smoothstep(uFaceR*2.6,uFaceR*3.6,length(p)), here=smoothstep(uFaceR*2.3,uFaceR*2.5,length(p-(q-c)));
      // dusk comes down from the top; snow far away
      col=vec3(0.035,0.075,0.24); a=smoothstep(0.50,1.05,uv.y)*0.55*mix(0.2,1.0,far); for(int k=0;k<2;k++){ float z=k==0?13.0:21.0; vec2 g=q*z+vec2(sin(uTime*0.5+q.y*6.0)*0.35+float(k)*4.3,uTime*(k==0?1.05:0.8)), i=floor(g), f=fract(g)-0.5; float h=hash21(i+float(k)*7.0); vec2 o=(vec2(hash21(i+2.0),hash21(i+5.0))-0.5)*0.6; float s=smoothstep(0.13,0.02,length(f-o))*step(0.62,h)*(k==0?0.75:0.45)*far; col=mix(col,vec3(0.86,0.92,1.0),s); a=max(a,s); }
      d.x+=d.y*0.05; vec2 h=vec2(0.054,0.064), b=abs(d)-h; float box=max(b.x,b.y), glow=exp(-max(0.0,length(max(b,0.0)))*15.0)*here; col=mix(col,vec3(1.0,0.60,0.20),glow*0.8); a=max(a,glow*0.62);
      float in1=smoothstep(0.002,-0.002,box)*here; vec2 g=d/h; float bars=min(abs(g.x),abs(g.y+0.15))*0.058; float pane=smoothstep(0.0035,0.0055,bars), cur=smoothstep(0.02,0.0,abs(g.x)-0.42-0.32*smoothstep(-0.7,1.0,-g.y)); vec3 warm=mix(vec3(1.0,0.50,0.12),vec3(1.0,0.86,0.48),smoothstep(1.3,0.0,length(g-vec2(0.1,-0.3)))); warm=mix(vec3(0.70,0.17,0.17)+0.08*sin(g.x*34.0),warm,cur);
      float frost=smoothstep(0.6,1.05,max(abs(g.x),abs(g.y))+0.35*noise(d*90.0)); warm=mix(warm,vec3(0.70,0.78,0.95),frost*0.45); vec3 win=mix(vec3(0.09,0.13,0.28),warm,pane); col=mix(col,win,in1); a=max(a,in1); float fr=smoothstep(0.0115,0.0095,box)*(1.0-smoothstep(0.002,-0.002,box))*here; col=mix(col,vec3(0.16,0.23,0.46),fr); a=max(a,fr);
      vec2 s=(d-vec2(0.0,-0.082))/vec2(0.080,0.015*(1.0+0.35*noise(q*40.0))); float sn=smoothstep(1.0,0.86,length(s))*here; col=mix(col,mix(vec3(0.50,0.62,0.92),vec3(1.0,0.95,0.90),smoothstep(-0.3,0.7,s.y)),sn); a=max(a,sn); a=clamp(a,0.0,1.0)*uAmount;`);

    // --- life
    const wob = new Wobble(1.7, 0.3, 0.9), swing = new Wobble(2.4, 0.14, 1.4), rot = new Spring(0, 3.2, 0.34), kick = new Spring(0, 3.4, 0.28), bend = new Spring(0, 2.2, 0.22), sackS = new Spring(0.95, 3, 0.3), hops = [0, 1, 2].map(() => new Spring(0, 3.6, 0.3)), LAG = 24, past = new Float32Array(LAG * 2), O = V(), T = V();
    let was = 0, goal = 0, lastBeat = -1, sing = 0, glow = 0.3, waveT = 0, bentId = -9, bentT = 0, strip = 0, full = 0, next = 0, slot = 0, li = 0, idle = 0, cough = 0, cougher = 0, blink = [2, 3, 1.4], eat = 0, eatT = 3, lastRot = 0;
    const heard = (now: number, d: number) => { let b = 0; for (let i = 0; i < LAG; i++) if (past[i * 2] <= now - d && past[i * 2] > now - d - 0.13) b = Math.max(b, past[i * 2 + 1]); return b; };
    return {
      head, torso, air, paint, overlays: [night],
      grade: { exposure: 0.76, contrast: 1.12, saturation: 0.95, shadows: '#0e2160', highlights: '#e6d6d0', toning: 0.26, vignette: 0.55, vignetteColor: '#060e2c', bloom: 0.22 },
      update(f, dt, t, reveal, beat) {
        const x = f.expr; if (was <= 0.001 && reveal > 0) { goal = rot.x = rot.v = 0; lastBeat = -1; sing = 0; glow = 0.3; bentId = -9; bentT = strip = full = next = idle = cough = eat = 0; eatT = 3; bend.x = bend.v = 0; sackS.x = 0.95; past.fill(0); flying.forEach((s) => { s.k = 2; }); bits.list.length = sparks.list.length = 0; } was = reveal;
        wob.step(f, dt); swing.step(f, dt); U.uT.value = t; const i2 = (li++ % LAG) * 2; past[i2] = t; past[i2 + 1] = x.mouthOpen; const loud = x.mouthOpen > 0.3 && reveal > 0.9 ? 1 : 0; sing = damp(sing, loud, loud ? 11 : 3.5, dt); idle = loud ? 0 : idle + dt; if (f.on.mouthOpen) { kick.kick(9); hops.forEach((h) => h.kick(6)); }

        // --- the hoop: one click a beat, twice as many and further while you sing
        const div = sing > 0.5 ? 2 : 1, bi = Math.floor(beat.pos * div); if (bi !== lastBeat) { if (lastBeat >= 0) goal += STEP * (sing > 0.5 ? 1 : 1); lastBeat = bi; } const r1 = rot.step(goal, dt); spin.rotation.z = -r1; (rays.material as THREE.ShaderMaterial).uniforms.uRot.value = r1; U.uTick.value = clamp01(Math.abs(r1 - lastRot) / Math.max(dt, 0.005) * 0.4) * -1; lastRot = r1;
        const k = kick.step(0, dt), pr = pop(reveal, 0, 0.4, 1.3); star.visible = reveal > 0.004; star.scale.setScalar(Math.max(0.0001, pr) * (1 + 0.012 * beat.pulse + 0.012 * k)); star.rotation.set(-0.03 + wob.rx * 0.18, -wob.rz * 0.1, wob.rz * 0.16 + (1 - clamp01(pr)) * -1.2); U.uRev.value = clamp01((reveal - 0.12) / 0.8);
        glow = damp(glow, 0.30 + 0.10 * beat.pulse + 0.10 * x.smile + sing * (0.95 + 0.35 * beat.pulse), 9, dt); U.uGlow.value = glow * smooth01(reveal * 1.4) * (1 + 0.05 * Math.sin(t * 13) + 0.04 * Math.sin(t * 23));
        waveT += dt * 4.6; U.uWave.value = waveT + r1; U.uBend.value.w = damp(U.uBend.value.w, clamp01(x.smile * 1.3) * (1 - sing * 0.5), 7, dt);
        // --- a frown bends a horn; a strip of paper mends it
        if (Math.max(x.browDown, x.frown) > 0.5 && bentId < 0) { bentId = ((Math.round((-0.72 - r1) / STEP) % N) + N) % N; bentT = 0; strip = 0; } if (bentId >= 0) { bentT += dt; const down = bentT < 1.5; bend.step(down ? -1 : 0, dt); if (bentT > 1.25) strip = Math.min(1, strip + dt * 5); if (bentT > 7) { strip = Math.max(0, strip - dt * 10); if (strip <= 0) bentId = -9; } } U.uBend.value.x = bentId; U.uBend.value.y = bend.x; U.uBend.value.z = strip;

        // --- bells, ribbons
        bellJ.forEach((j, i) => { j.position.copy(bellAt[i]); j.rotation.set(swing.rx * 0.8, 0, -f.roll * 0.8 + swing.rz + (0.16 * beat.pulse + 0.42 * sing) * Math.sin(t * (sing > 0.3 ? 19 : 8) + i * 1.7)); j.scale.setScalar(pop(reveal, 0.55 + i * 0.05, 0.3)); j.updateMatrixWorld(); }); const rs = clamp01((reveal - 0.35) / 0.4); ribbons.forEach((r, i) => { r.wind.set(Math.sin(t * 1.4 + i) * 40 + (i < 2 ? -45 : 45), 0, -50); r.update(f.matrix, dt, Math.max(0.001, rs)); r.mesh.visible = reveal > 0.35; });

        // --- the choir
        cough -= dt; if (idle > 1.6 && cough < -1.8) { cough = 0.55; cougher = Math.floor(Math.random() * 3); hops[cougher].kick(5); T.set(choir[cougher].x, BY + 4.4, 8).applyQuaternion(torso.quaternion); for (let i = 0; i < 4; i++) bits.emit({ x: T.x, y: T.y, z: T.z + 1, vx: (Math.random() - 0.5) * 5, vy: 1 + Math.random() * 2, vz: 6, drag: 2, life: 0.9, s0: 0.8, s1: 2.6, frame: 4, r: 0.86, g: 0.92, b: 1, a: 0.6 }); }
        eatT -= dt; if (!loud && eatT < 0 && full > 0.05) { eat = 1.9; eatT = 5 + Math.random() * 3; } if (loud) eat = 0; eat = Math.max(0, eat - dt);
        choir.forEach((s, i) => {
          const o = clamp01(heard(t, 0.07 + 0.08 * i) * 1.25), hum = !loud && idle < 60 ? 0.16 + 0.10 * Math.max(0, Math.sin(beat.pos * Math.PI + i * 2.1)) : 0, c = cough > 0 && cougher === i ? 1 : 0, chew = i === 2 && eat > 0 ? 1 : 0, mo = Math.max(o * (0.82 + 0.25 * Math.sin(t * 11 + i * 2)), hum, c * 0.7 * Math.abs(Math.sin(t * 16)), chew * 0.35 * Math.abs(Math.sin(t * 13)));
          s.m.scale.set(lerp(0.34, 1.0, mo), Math.max(0.20, mo * 1.45), 1); blink[i] -= dt; if (blink[i] < -0.13) blink[i] = 1.5 + Math.random() * 3; s.e.scale.y = blink[i] < 0 || c ? 0.12 : lerp(1, 0.45, Math.max(o * 0.8, x.smile * 0.6));
          const hp = hops[i].step(0, dt), pc = pop(reveal, 0.42 + i * 0.09, 0.36, 1.7), b2 = Math.abs(Math.sin(beat.pos * Math.PI * (sing > 0.5 ? 1 : 0.5) + (i % 2) * 1.57)); s.j.scale.set(s.s * pc, s.s * pc * (1 + 0.05 * hp + 0.03 * b2), s.s * pc); s.j.position.y = BY + 0.15 + Math.max(0, hp) * 0.35 + 0.22 * b2 * (0.4 + 0.6 * sing); s.j.rotation.set(-0.08 * o, 0, 0.07 * Math.sin(beat.pos * Math.PI + i * 0.9) * (0.5 + sing));
          // silent: they look at each other and at you
          const gl = Math.sin(t * 0.9 + 1), aside = [0.75, gl > 0 ? 0.7 : -0.7, -0.75][i] * smooth01((idle - 1.0) * 1.2) * (0.55 + 0.45 * Math.sin(t * 0.7 + i)), want = eat > 0 && i !== 2 ? (i ? 0.75 : 0.65) * (eat < 0.9 ? 1 : 0) : aside; s.h.rotation.set(damp(s.h.rotation.x, -0.42 * o + c * 0.35 - 0.10 + (chew ? 0.15 : 0), 14, dt), damp(s.h.rotation.y, o > 0.2 ? 0 : want, 6, dt), damp(s.h.rotation.z, 0.12 * Math.sin(beat.pos * Math.PI * 0.5 + i), 8, dt)); s.end.rotation.set(-0.15 - hp * 0.1, 0, 0.18 * Math.sin(t * 2.1 + i) - wob.rz * 0.5);
          const lift = 0.35 * o + 0.12 * b2; s.a[0].rotation.set(-lift - (i === 1 ? 0.25 : 0), i === 0 ? 0.3 : 0, (i === 1 ? 0.5 : 0.1) + 0.25 * o); s.a[1].rotation.set(-lift * (i ? 1 : 1.6) - (i ? 0 : 0.35), 0, i ? -0.1 - 0.25 * o : -0.45 - (0.25 + 0.5 * o) * Math.sin(t * (6 + 14 * o)));
          if (i === 2) { s.a[0].rotation.set(-0.35, 0.35, 0.35); if (chew) s.a[1].rotation.set(-1.25, 0.95, 0.15 + 0.08 * Math.sin(t * 13)); }
        });
        lamp.rotation.set(-choir[1].a[0].rotation.x, 0, -choir[1].a[0].rotation.z + 0.22 * Math.sin(beat.pos * Math.PI) + swing.rz * 0.6); snack.scale.setScalar(eat > 0 ? clamp01(eat * 0.9) : 0.0001);

        // --- sweets
        if (loud && (next -= dt) < 0) { next = 0.125; const s = flying[slot++ % FLY]; if (s.k > 1) { s.k = 0; s.d = 0.95 + Math.random() * 0.35; const left = Math.random() < 0.3; s.a.set(left ? -4 - Math.random() * 8 : 2 + Math.random() * 14, 23 + Math.random() * 4, 7 + Math.random() * 4); s.b.set(left ? 16 : 17 + Math.random() * 5, left ? 19 : 6 + Math.random() * 6, 12); s.r.set(Math.random() * 6, Math.random() * 6, (Math.random() - 0.5) * 12); } }
        flying.forEach((s) => { if (s.k <= 1) { s.k += dt / s.d; const q = Math.min(1, s.k), u = 1 - q; O.set(sack.position.x, BY + 3.4 * sackS.x, 7); s.j.position.set(u * u * s.a.x + 2 * u * q * s.b.x + q * q * O.x, u * u * s.a.y + 2 * u * q * s.b.y + q * q * O.y, u * u * s.a.z + 2 * u * q * s.b.z + q * q * O.z); s.j.rotation.set(s.r.x + t * 5, s.r.y + t * 3, s.r.z * q); s.j.scale.setScalar(Math.min(1, q * 8) * (q > 0.94 ? 0.6 : 1)); if (s.k > 1) { full = Math.min(1, full + 0.055); sackS.kick(3.2); hops[2].kick(1.5); } } else s.j.scale.setScalar(0.0001); });
        if (!loud) full = Math.max(0, full - dt * 0.012); const ss = sackS.step(0.95 + 0.42 * full, dt) * pop(reveal, 0.62, 0.32, 1.6), wd = ss * (1 + 0.16 * full); sack.scale.set(wd, ss, wd); sack.rotation.set(0, -0.15, 0.03 * Math.sin(beat.pos * Math.PI)); heap.position.y = lerp(0.9, 2.55, smooth01(full * 1.8)); heap.scale.setScalar(lerp(0.7, 1.05, full)); root.scale.setScalar(pop(reveal, 0.36, 0.3, 0.9)); root.position.y = BY * (1 - root.scale.y); choirM.visible = reveal > 0.36; for (const j of J) if (!j.parent) j.updateMatrixWorld();

        // --- air
        const T0 = (vx: number, y: number, z: number) => T.set(vx, y, z).applyQuaternion(torso.quaternion); if (loud) bits.stream(9 * detail, dt, () => { const side = Math.random() < 0.5 ? -1 : 1, st = Math.random() < 0.3; T0(side * (9 + Math.random() * 6), BY + 5 + Math.random() * 6, 8); const c = C([RASP, GOLD, CREAM, '#59a0ff', '#4cc774'][Math.floor(Math.random() * 5)]); return { x: T.x, y: T.y, z: T.z, vx: side * (2 + Math.random() * 5), vy: 9 + Math.random() * 8, vz: 1, sway: 5, life: 1.9 + Math.random() * 0.8, s0: 1.6 + Math.random() * 0.6, s1: 2.5, rot: (Math.random() - 0.5) * 0.7, vr: (Math.random() - 0.5) * 0.9, frame: st ? 2 : Math.random() < 0.5 ? 0 : 1, r: Math.sqrt(c.r) * 1.15, g: Math.sqrt(c.g) * 1.15, b: Math.sqrt(c.b) * 1.15 }; });
        else bits.stream(9 * detail * (reveal > 0.7 ? 1 : 0), dt, () => { const near = Math.random() < 0.2; return { x: (Math.random() - 0.5) * 56, y: 26 + Math.random() * 6, z: near ? 12 : -14 - Math.random() * 14, vx: 1.5, vy: -5 - Math.random() * 4, life: 7, s0: 0.45 + Math.random() * 0.7, s1: 0.6, sway: 3, frame: Math.random() < 0.25 ? 3 : 5, vr: Math.random() - 0.5, r: 0.92, g: 0.96, b: 1, a: 0.9 }; });
        if (loud && Math.random() < dt * 7) { mark(f, O, 13, 14); O.applyQuaternion(f.quat); bits.emit({ x: O.x, y: O.y - 1.2, z: O.z + 2, vx: (Math.random() - 0.5) * 7, vy: -3 - Math.random() * 3, vz: 9, drag: 1.6, life: 1.1, s0: 0.7, s1: 3.8, frame: 4, r: 0.9, g: 0.94, b: 1, a: 0.26 }); }
        sparks.stream((2 + 20 * sing) * detail, dt, () => { const a = Math.random() * TAU, r = 12 + Math.random() * 6; O.set(Math.sin(a) * r, 0.7 + Math.cos(a) * r, 4).applyQuaternion(f.quat); return { x: O.x, y: O.y, z: O.z, vx: Math.sin(a) * (3 + 6 * sing), vy: Math.cos(a) * (3 + 6 * sing) + 2, vz: 2, life: 0.7 + Math.random() * 0.8, s0: 0.35 + Math.random() * 0.45, s1: 0.1, r: 1, g: 0.75, b: 0.35 }; }); bits.opacity = sparks.opacity = reveal; bits.update(dt); sparks.update(dt);
      },
      dispose() { for (const g of [head, torso, air]) g.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); if (m.material) for (const a of [m.material].flat()) a.dispose(); }); for (const x of [sheet, crease, bitT, weave]) x.dispose(); ribbons.forEach((r) => r.dispose()); bits.dispose(); sparks.dispose(); paint.dispose(); night.dispose(); },
    };
  },
};
export default def;
