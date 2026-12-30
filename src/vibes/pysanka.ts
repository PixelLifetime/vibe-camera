import { THREE, V, mat, patch, fuzz, canvasTexture, softDot, Particles, FacePaint, Overlay, mark, pop, Spring, Wobble, clamp01, damp, lerp, smooth01, TAU, type VibeDef } from '../kit/index.ts';

/**
 * Pysanka: just hatched out of an egg that isn't finished yet. A kistka (the wax pen) keeps drawing on it, the egg goes through its dyes from
 * light to dark, the wax melts off, and there is a whole new pattern. Everything on the egg is drawn in egg coordinates: a quarter that repeats four times.
 */

const tones = new Map<string, THREE.Color>();
/** A colour made once and shared: never change it in place. */
const C = (s: string) => { let c = tones.get(s); if (!c) tones.set(s, (c = new THREE.Color(s))); return c; };

// ---------------------------------------------------------------- the egg, in cm: y = 0 is the crack, the blunt end is down
const EQ = -5, UP = 24, DOWN = 22, WIDE = 12.7, Q = Math.PI / 2;
const eggR = (y: number) => { const t = y > EQ ? (y - EQ) / UP : (y - EQ) / DOWN; return WIDE * Math.sqrt(Math.max(0, 1 - t * t)) * (1 - 0.1 * Math.max(0, t)); };
/** Way along the shell from the top (s, cm) against height, in steps. */
const ARC = (() => { const n = 900, ys = new Float32Array(n + 1), ss = new Float32Array(n + 1); let s = 0; for (let i = 0; i <= n; i++) { const k = i / n, y = (EQ + (UP - DOWN) / 2) + ((UP + DOWN) / 2) * Math.cos(k * Math.PI); if (i) s += Math.hypot(y - ys[i - 1], eggR(y) - eggR(ys[i - 1])); ys[i] = y; ss[i] = s; } return { n, ys, ss }; })();
const look = (from: Float32Array, to: Float32Array, x: number, down: boolean) => { let a = 0, b = ARC.n; while (b - a > 1) { const m = (a + b) >> 1; if (down ? from[m] > x : from[m] < x) a = m; else b = m; } const d = from[b] - from[a]; return lerp(to[a], to[b], d ? clamp01((x - from[a]) / d) : 0); };
const yOf = (s: number) => look(ARC.ss, ARC.ys, s, false), sOf = (y: number) => look(ARC.ys, ARC.ss, y, true), SEND = ARC.ss[ARC.n], SC = sOf(0);
/** Height on the drawing (0 top, 1 bottom): the upper half gets more of it. */
const SPLIT = 0.6, vOf = (s: number) => (s < SC ? (SPLIT * s) / SC : SPLIT + ((1 - SPLIT) * (s - SC)) / (SEND - SC));
/** Heights where the bands end, the same in all designs, so that the smile can turn them against each other. */
const CAP = 4.4, B0 = SC - 7.0, B1 = SC - 3.0, L0 = SC + 3.0, L1 = SC + 6.8;

// ---------------------------------------------------------------- the wax pen: lines and fields in cm, laid on the egg without distortion
type Pt = readonly [number, number];
const WHITE = '#fff9ea', YELLOW = '#ffcb1f', ORANGE = '#f97c12', RED = '#c8141f', GREEN = '#45a548', BLACK = '#17100f';
class Wax {
  private map: (x: number, y: number) => Pt = () => [0, 0];
  constructor(readonly c: CanvasRenderingContext2D, readonly w: number, readonly h: number) {}
  private px(a: number, s: number): Pt { return [(a / Q + 0.5) * this.w, vOf(s) * this.h]; }
  /** Drawing space around longitude a (0 = middle of the quarter) and arc s: x to the right, y up. */
  at(a: number, s: number, turn = 0, size = 1) { const co = Math.cos(turn) * size, si = Math.sin(turn) * size; this.sx = this.cm = 1; this.map = (x, y) => { const X = x * co + y * si, S = Math.max(0.05, s - (y * co - x * si)); return this.px(a + X / Math.max(0.2, eggR(yOf(S))), S); }; return this; }
  /** Drawing space along a line of latitude: x runs from 0 to 1 over the quarter, y up in cm. Width in x of one cm is `cm`. */
  belt(s: number) { this.cm = 1 / (eggR(yOf(s)) * Q); this.map = (x, y) => this.px((x - 0.5) * Q, s - y); this.sx = 1 / this.cm; return this; }
  /** Drawing space at the top (or the bottom) of the egg: y runs away from the pole along longitude a. */
  pole(a: number, bottom = false) { this.sx = this.cm = 1; this.map = (x, y) => { const r = Math.hypot(x, y); return this.px(a + Math.atan2(x, y), bottom ? SEND - r : r); }; return this; }
  cm = 1; private sx = 1;
  /** A path straight in longitude (in quarters, -0.5..0.5) and arc, as points for the space at(0, s0). */
  static way(s0: number, list: readonly Pt[], n = 14): Pt[] { const o: Pt[] = []; for (let i = 0; i + 1 < list.length; i++) for (let j = 0; j < n + (i + 2 === list.length ? 1 : 0); j++) { const k = j / n, a = lerp(list[i][0], list[i + 1][0], k), s = lerp(list[i][1], list[i + 1][1], k); o.push([a * Q * eggR(yOf(s)), s0 - s]); } return o; }
  private put(pts: Pt[], wrap = true) {
    const c = this.c; let lo = 1e9, hi = -1e9; const p = pts.map(([x, y]) => { const m = this.map(x, y); if (m[0] < lo) lo = m[0]; if (m[0] > hi) hi = m[0]; return m; });
    for (const d of wrap ? [0, this.w, -this.w] : [0]) { if ((d > 0 && lo > 0) || (d < 0 && hi < this.w)) continue; c.beginPath(); for (let i = 0; i < p.length; i++) c.lineTo(p[i][0] + d, p[i][1]); c.closePath(); c.fill(); }
  }
  /** The same small unsteadiness of the hand for everything at one place, so that fields and their borders still meet. */
  private hand(x: number, y: number): Pt { const X = x * this.sx; return [x + (0.026 * Math.sin(X * 1.1 + y * 1.7 + 1) + 0.010 * Math.sin(y * 4.1 - X * 2.3)) / this.sx, y + 0.026 * Math.sin(y * 1.2 - X * 1.4) + 0.010 * Math.sin(X * 3.7 + y * 2.9)]; }
  private fine(pts: readonly Pt[], closed: boolean, step = 0.55) {
    const out: Pt[] = [], n = pts.length; for (let i = 0; i < (closed ? n : n - 1); i++) { const a = pts[i], b = pts[(i + 1) % n], m = Math.max(1, Math.ceil(Math.hypot((b[0] - a[0]) * this.sx, b[1] - a[1]) / step)); for (let j = 0; j < m; j++) out.push([lerp(a[0], b[0], j / m), lerp(a[1], b[1], j / m)]); } if (!closed) out.push(pts[n - 1]); return out;
  }
  fill(pts: readonly Pt[], color: string, step?: number) { this.c.fillStyle = color; this.put(this.fine(pts, true, step).map(([x, y]) => this.hand(x, y))); return this; }
  /** A line of wax: a little uneven, round at both ends. */
  line(pts: readonly Pt[], width: number, color: string, closed = false) {
    const q = this.fine(closed ? [...pts, pts[0]] : pts, false, 0.45).map(([x, y]) => this.hand(x, y)), n = q.length, L: Pt[] = [], R: Pt[] = [], sx = this.sx; let e: Pt = [1, 0], b: Pt = [1, 0];
    for (let i = 0; i < n; i++) {
      const p = q[i], o = closed && i === 0 ? q[n - 2] : q[Math.max(0, i - 1)], z = closed && i === n - 1 ? q[1] : q[Math.min(n - 1, i + 1)]; let ax = (p[0] - o[0]) * sx, ay = p[1] - o[1], bx = (z[0] - p[0]) * sx, by = z[1] - p[1]; const la = Math.hypot(ax, ay) || 1, lb = Math.hypot(bx, by) || 1; ax /= la; ay /= la; bx /= lb; by /= lb; if (i === 0 && !closed) { ax = bx; ay = by; } if (i === n - 1 && !closed) { bx = ax; by = ay; }
      let tx = ax + bx, ty = ay + by; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l; const w = (width / 2) * (1 + 0.09 * Math.sin(p[0] * sx * 1.7 + p[1] * 2.3)) * Math.min(1.9, 1 / Math.max(0.3, tx * ax + ty * ay)); L.push([p[0] - (ty * w) / sx, p[1] + tx * w]); R.push([p[0] + (ty * w) / sx, p[1] - tx * w]); if (i === 0) b = [tx, ty]; e = [tx, ty];
    }
    const cap = (p: Pt, d: Pt, s: number) => { const o: Pt[] = [], r = width / 2; for (let k = 1; k < 5; k++) { const a = (k / 5) * Math.PI, x = -d[1] * Math.cos(a) + s * d[0] * Math.sin(a), y = d[0] * Math.cos(a) + s * d[1] * Math.sin(a); o.push([p[0] + (x * r) / sx, p[1] + y * r]); } return o; };
    this.c.fillStyle = color; this.put(closed ? [...L, ...R.reverse()] : [...L, ...cap(q[n - 1], e, 1), ...R.reverse(), ...cap(q[0], b, -1).reverse()]); return this;
  }
  dot(x: number, y: number, r: number, color: string, tall = 1) { const p: Pt[] = []; for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; p.push([x + (Math.cos(a) * r) / this.sx, y + Math.sin(a) * r * tall]); } this.c.fillStyle = color; this.put(p); return this; }
  dots(list: readonly Pt[], r: number, color: string) { for (const [x, y] of list) this.dot(x, y, r, color); return this; }
  /** Fields are filled up to their border only. */
  inside(pts: readonly Pt[], draw: () => void) { const c = this.c; c.save(); c.beginPath(); this.fine(pts, true).forEach(([x, y]) => { const h = this.hand(x, y), m = this.map(h[0], h[1]); c.lineTo(m[0], m[1]); }); c.closePath(); c.clip(); draw(); c.restore(); return this; }
  /** Fine net, sitka: two sets of lines. */
  net(pts: readonly Pt[], gap: number, width: number, color: string, turn = Q / 2) {
    const sx = this.sx, xs = pts.map((p) => p[0] * sx), ys = pts.map((p) => p[1]), mx = (Math.min(...xs) + Math.max(...xs)) / 2, my = (Math.min(...ys) + Math.max(...ys)) / 2, R = Math.hypot(Math.max(...xs) - mx, Math.max(...ys) - my);
    return this.inside(pts, () => { for (const t of [turn, -turn]) for (let d = -Math.ceil(R / gap); d * gap <= R; d++) { const ox = -Math.sin(t) * d * gap, oy = Math.cos(t) * d * gap; this.line([[(mx + ox - Math.cos(t) * R) / sx, my + oy - Math.sin(t) * R], [(mx + ox + Math.cos(t) * R) / sx, my + oy + Math.sin(t) * R]], width, color); } });
  }
  /** Lines all round the egg at arc s. */
  rings(list: readonly (readonly [number, number, string])[]) { for (const [s, w, col] of list) { this.belt(s).line([[-0.02, 0], [0.25, 0], [0.5, 0], [0.75, 0], [1.02, 0]], w, col); } return this; }
  band(s0: number, s1: number, color: string) { this.c.fillStyle = color; const a = vOf(s0) * this.h; this.c.fillRect(0, a, this.w, vOf(s1) * this.h - a); return this; }
  /** Pine twig, sosonka: a stem with slanting strokes. */
  twig(x0: number, y0: number, x1: number, y1: number, len: number, n: number, w: number, color: string, tip = color) {
    const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy), ux = dx / l, uy = dy / l; this.line([[x0, y0], [x1, y1]], w, color);
    for (let i = 0; i < n; i++) { const k = (i + 0.4) / n, L = len * (1 - 0.55 * k), px = x0 + dx * k, py = y0 + dy * k; for (const s of [1, -1]) this.line([[px, py], [px + (ux * 0.72 - uy * s * 0.7) * L, py + (uy * 0.72 + ux * s * 0.7) * L]], w, i === n - 1 ? tip : color); } return this;
  }
  /** Comb, hrebinets: a bar with teeth, hanging from a small triangle. */
  comb(x: number, y: number, wide: number, tall: number, n: number, w: number, color: string, handle: string, dir = 1) {
    this.fill([[x - wide / 2, y], [x + wide / 2, y], [x, y + dir * wide * 0.42]], handle).line([[x - wide / 2, y], [x + wide / 2, y], [x, y + dir * wide * 0.42]], w, color, true); for (let i = 0; i < n; i++) { const q = x - wide / 2 + (wide * i) / (n - 1); this.line([[q, y], [q, y - dir * tall]], w, color); } return this;
  }
  /** Eight-pointed star, ruzha: eight rhombs from the middle, each split along its axis into a light and a dark half. */
  star(R: number, one: string, two: string, w: number, edge = WHITE, turn = 0) {
    const r = R / (2 * Math.cos(Math.PI / 8)), P = (a: number, d: number): Pt => [Math.sin(a + turn) * d, Math.cos(a + turn) * d];
    for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4, l = P(a - Math.PI / 8, r), t = P(a, R), q = P(a + Math.PI / 8, r); this.fill([[0, 0], l, t], one).fill([[0, 0], t, q], two); }
    for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; this.line([P(a - Math.PI / 8, r), P(a, R), P(a + Math.PI / 8, r)], w, edge).line([[0, 0], P(a + Math.PI / 8, r)], w, edge).line([[0, 0], P(a, R)], w * 0.8, edge); } return this;
  }
  ring(x: number, y: number, r: number, w: number, color: string, n = 28) { const p: Pt[] = []; for (let i = 0; i < n; i++) { const a = (i / n) * TAU; p.push([x + (Math.cos(a) * r) / this.sx, y + Math.sin(a) * r]); } return this.line(p, w, color, true); }
  /** The band without an end, bezkonechnyk: one line that winds into each curl and out again; below it one colour, above it another. `n` curls to the quarter, `tall` = half height. */
  wave(s: number, tall: number, n: number, below: string | null, w: number, edge: string, depth = 9, turns = 1.12) {
    this.belt(s); const P: Pt[] = [], top = 0.5 * 0.8, half: Pt[] = []; for (let i = 0; i <= 26; i++) { const t = i / 26, r = 0.5 * Math.pow(t, 0.8), a = (1 - t) * turns * TAU; half.push([Math.cos(a) * r, (Math.sin(a) * r * tall) / top]); }
    for (let k = -2; k <= n + 1; k++) { for (let i = 0; i < 26; i++) P.push([(k + half[i][0]) / n, half[i][1]]); for (let i = 26; i > 0; i--) P.push([(k + 1 - half[i][0]) / n, -half[i][1]]); }
    if (below) { this.c.fillStyle = below; this.put(this.fine([...P, [1 + 2.2 / n, -depth], [-2.2 / n, -depth]], true, 2).map(([x, y]) => this.hand(x, y)), false); } return this.line(P, w, edge);
  }
  /** Row of triangles, wolves' teeth. */
  teeth(s: number, tall: number, n: number, color: string, edge?: string, w = 0.14) { this.belt(s); const L: Pt[] = []; for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n; this.fill([[a, 0], [b, 0], [(a + b) / 2, tall]], color); L.push([a, 0], [(a + b) / 2, tall]); } if (edge) this.line([...L, [1, 0], [1 + 0.5 / n, tall]], w, edge); return this; }
  ladder(s0: number, s1: number, a: number, wide: number, n: number, w: number, color: string) { this.at(a, (s0 + s1) / 2); const h = (s1 - s0) / 2; for (const x of [-wide / 2, wide / 2]) this.line([[x, -h], [x, h]], w, color); for (let i = 0; i < n; i++) { const y = -h + (2 * h * (i + 0.5)) / n; this.line([[-wide / 2, y], [wide / 2, y]], w, color); } return this; }
}

// ---------------------------------------------------------------- five finished eggs
interface Egg { ground: string; draw: (w: Wax) => void; /** The path of the pen along the upper belt: waves to the quarter and their height. */ n: number; amp: number }
/** Thin lines that close off each band, light on the outside. */
const borders = (w: Wax, a = WHITE, b = YELLOW) => w.rings([[CAP, 0.26, a], [CAP + 0.55, 0.14, b], [B0 - 0.55, 0.14, b], [B0, 0.26, a], [B1, 0.26, a], [B1 + 0.5, 0.14, b], [L0 - 0.5, 0.14, b], [L0, 0.28, a], [L1, 0.28, a], [L1 + 0.6, 0.15, b]]);
const mid = (B0 + B1) / 2, midL = (L0 + L1) / 2, FS = CAP + (B0 - CAP) * 0.53, FL = L1 + 8.2;
const fourDots = (w: Wax, x: number, y: number, d: number, r: number, col: string) => w.dots([[x - d, y], [x + d, y], [x, y - d], [x, y + d]], r, col);
/** Small animals of straight strokes and flat fields; they look to the left and stand on y = 0. */
function deer(w: Wax, body: string, line: string, horse = false) {
  const p = (l: readonly Pt[], c = body) => w.fill(l, c), l = (q: readonly Pt[], t = 0.2, c = body) => w.line(q, t, c);
  // trunk: a deep chest, a thin waist
  const trunk: Pt[] = [[-1.75, 2.0], [-1.9, 3.3], [-0.9, 3.75], [0.4, 3.3], [1.6, 3.55], [2.15, 3.0], [1.9, 2.0], [0.9, 2.25], [-0.4, 2.3]]; p(trunk);
  const neck: Pt[] = horse ? [[-1.95, 2.9], [-0.65, 3.65], [-1.5, 5.6], [-2.35, 5.75], [-2.75, 4.9]] : [[-1.9, 3.0], [-0.85, 3.7], [-1.75, 5.7], [-2.35, 5.6]]; p(neck);
  p(horse ? [[-1.7, 6.05], [-2.5, 5.95], [-3.95, 4.75], [-3.7, 4.3], [-2.6, 4.85], [-1.75, 5.0]] : [[-1.65, 5.95], [-2.35, 6.05], [-3.75, 5.2], [-3.6, 4.85], [-2.5, 5.05], [-1.7, 5.3]]);
  for (const [a, b] of [[-1.55, -0.35], [-1.0, 0.25], [1.25, 0.35], [1.7, 0.1]]) { const back = a > 0; p([[a - 0.32, 2.35], [a + 0.32, 2.35], [a + b * 0.5 + 0.17, 1.15], [a + b * (back ? 0.2 : 1) + 0.15, 0.12], [a + b * (back ? 0.2 : 1) - 0.2, 0.12], [a + b * 0.5 - 0.15, 1.15]]); l([[a + b * (back ? 0.2 : 1) - 0.32, 0.08], [a + b * (back ? 0.2 : 1) + 0.12, 0.08]], 0.22); }
  if (horse) { l([[-1.95, 6.1], [-1.75, 6.75]], 0.24); for (let i = 0; i < 6; i++) { const k = i / 5; l([[lerp(-1.75, -0.8, k), lerp(5.95, 3.9, k)], [lerp(-0.85, 0.1, k), lerp(6.0, 4.15, k)]], 0.2); } for (let i = 0; i < 4; i++) l([[2.0, 3.3], [2.75 + i * 0.1, 3.05 - i * 0.35], [3.15 - i * 0.12, 1.9 - i * 0.35]], 0.22); }
  else {
    l([[-1.75, 5.85], [-1.05, 6.2]], 0.26); l([[2.05, 3.35], [2.65, 3.75]], 0.3);
    l([[-2.2, 5.95], [-2.75, 6.9], [-2.65, 8.4]], 0.21).line([[-1.85, 5.95], [-0.95, 6.9], [-0.55, 8.4]], 0.21, body); for (const [x, y, d] of [[-2.7, 6.9, -1], [-2.72, 7.6, -1], [-1.1, 6.75, 1], [-0.72, 7.55, 1]] as const) l([[x, y], [x + d * 0.75, y + 0.42], [x + d * 0.85, y + 0.95]], 0.18); for (const [x, y, d] of [[-2.72, 7.3, 1], [-0.85, 7.2, -1]] as const) l([[x, y], [x + d * 0.45, y + 0.75]], 0.17);
  }
  // light seams and dots, as the pen puts them on a dark beast
  l([[-1.45, 2.55], [-0.75, 3.3], [0.35, 2.75], [1.4, 3.1], [1.65, 2.55]], 0.13, line); w.dots([[-1.3, 3.15], [-0.35, 2.75], [0.95, 2.75]], 0.13, line).dot(-2.35, 5.5, 0.12, line).line(horse ? [[-2.3, 5.1], [-1.35, 4.0]] : [[-2.0, 5.0], [-1.45, 3.75]], 0.12, line);
}
const EGGS: Egg[] = [
  // 1. Ruzha: the eight-pointed star between meridian bands, on black
  { ground: BLACK, n: 6, amp: 1.0, draw: (w) => {
    for (const [s0, s1] of [[CAP, B0], [L1, SEND - 3]] as const) { const h = (s1 - s0) / 2, m = (s0 + s1) / 2; w.at(Q / 2, m).fill([[-0.75, -h], [0.75, -h], [0.75, h], [-0.75, h]], RED); for (let i = 0, n = Math.floor(h / 0.95); i < n; i++) { const y = -h + ((i + 0.5) * 2 * h) / n; w.fill([[0, y - 0.7], [0.55, y], [0, y + 0.7], [-0.55, y]], i % 2 ? YELLOW : ORANGE).dot(0, y, 0.17, BLACK); } for (const x of [-0.8, 0.8]) w.line([[x, -h], [x, h]], 0.24, WHITE); for (const x of [-1.25, 1.25]) w.line([[x, -h], [x, h]], 0.12, YELLOW); }
    const field = (s: number, R: number, k: number) => {
      w.at(0, s).star(R, WHITE, RED, 0.2, WHITE); for (let i = 0; i < 8; i++) { const a = (i + 0.5) * (Math.PI / 4), c = Math.sin(a), d = Math.cos(a), q = R * 0.79; w.at(0, s).fill([[c * R * 0.62, d * R * 0.62], [c * q + d * 0.62, d * q - c * 0.62], [c * R * 0.98, d * R * 0.98], [c * q - d * 0.62, d * q + c * 0.62]], i % 2 ? YELLOW : ORANGE); }
      for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4, c = Math.sin(a) * R, d = Math.cos(a) * R; w.at(0, s).dot(c * 1.09, d * 1.09, 0.2, YELLOW); } w.at(0, s).dot(0, 0, 0.42, YELLOW).dot(0, 0, 0.2, BLACK);
      for (const x of [-1, 1]) { w.at(0, s).twig(x * R * 1.12 * k, -R * 1.12, x * R * 0.80 * k, -R * 0.70, 0.95, 3, 0.15, GREEN, YELLOW); }
    };
    field(FS + 0.4, 5.0, 1.02); field(FL + 0.6, 7.0, 1.0); w.at(Q / 2, FS).dot(-2.0, 4.2, 0.18, WHITE).dot(2.0, 4.2, 0.18, WHITE);
    // cap: a small flower of eight
    w.band(0, CAP, RED); for (let i = -1; i <= 1; i++) for (const [a, col] of [[i * Q * 0.5, YELLOW], [i * Q * 0.5 + Q * 0.25, WHITE]] as const) w.pole(a).fill([[0, 0.7], [0.75, 2.2], [0, 3.8], [-0.75, 2.2]], col).line([[0, 1.3], [0, 2.7]], 0.2, RED); w.rings([[0.55, 0.5, WHITE]]);
    // belts: the wave without an end
    w.band(B0, B1, BLACK).wave(mid, 1.25, 6, RED, 0.25, WHITE, 2.0); for (let i = 0; i < 6; i++) w.dot((i + 0.5) / 6, 1.15, 0.19, YELLOW).dot(i / 6, -1.15, 0.19, YELLOW); w.band(L0, L1, BLACK).wave(midL, 1.2, 6, RED, 0.26, WHITE, 1.9);
    w.band(B1, L0, ORANGE).teeth(SC, 2.4, 8, BLACK, WHITE).belt(SC); for (let i = 0; i < 8; i++) w.dot((i + 0.5) / 8, 0.75, 0.24, YELLOW); w.teeth(SC, -2.4, 8, BLACK, WHITE); for (let i = 0; i < 8; i++) w.dot((i + 0.5) / 8, -0.75, 0.24, YELLOW); borders(w);
  } },
  // 2. Sorokoklyn: forty triangles, five on each eighth of the egg, with fine nets
  { ground: BLACK, n: 4, amp: 1.2, draw: (w) => {
    const half = (pole: number, sM: number, sB: number) => {
      const s0 = (sM + sB) / 2, W2 = (l: readonly Pt[]) => Wax.way(s0, l), tri = (a: Pt, b: Pt, c: Pt, k: number): Pt[] => { const m: Pt = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3], f = (p: Pt): Pt => [lerp(p[0], m[0], k), lerp(p[1], m[1], k)]; return W2([f(a), f(b), f(c), f(a)]); };
      const T: [Pt, Pt, Pt, number][] = [[[-0.5, sM], [-0.5, sB], [0, sB], 0], [[0.5, sM], [0, sB], [0.5, sB], 1], [[-0.5, sM], [0, sM], [0, sB], 2], [[0, sM], [0.5, sM], [0, sB], 3], [[-0.5, sM], [0.5, sM], [0, pole], 4]];
      w.at(0, s0); for (const [a, b, c, kind] of T) {
        const out = tri(a, b, c, 0.06), inn = tri(a, b, c, 0.30), mx = (a[0] + b[0] + c[0]) / 3, my = (a[1] + b[1] + c[1]) / 3, cx = mx * Q * eggR(yOf(my)), cy = s0 - my;
        if (kind === 0 || kind === 3) { w.net(out, 0.62, 0.11, WHITE).line(out, 0.2, YELLOW, true); }
        else if (kind === 4) { w.fill(out, RED).line(out, 0.2, YELLOW, true).net(inn, 0.6, 0.11, WHITE).line(inn, 0.17, WHITE, true); }
        else { w.fill(out, kind === 1 ? RED : ORANGE).line(out, 0.2, WHITE, true).fill(inn, kind === 1 ? YELLOW : BLACK).line(inn, 0.16, kind === 1 ? ORANGE : YELLOW, true); w.dot(cx, cy, 0.36, kind === 1 ? RED : WHITE); for (let i = 0; i < 3; i++) { const p = [a, b, c][i], q: Pt = [lerp(p[0], mx, 0.52), lerp(p[1], my, 0.52)]; w.dot(q[0] * Q * eggR(yOf(q[1])), s0 - q[1], 0.17, kind === 1 ? RED : WHITE); } }
      }
      // the edges that make them
      for (const l of [[[-0.5, sM], [0, sB], [0.5, sM]], [[0, sM], [0, sB]], [[-0.5, pole], [-0.5, sB]], [[0.5, pole], [0.5, sB]]] as Pt[][]) w.line(W2(l), 0.27, WHITE); w.rings([[sM, 0.27, WHITE]]).at(0, s0);
    };
    half(0.6, CAP + 4.0, B0 - 0.15); half(SEND - 0.6, L1 + 11, L1 + 0.15); w.rings([[0.4, 0.8, YELLOW]]);
    w.band(B0, B1, BLACK).belt(mid); { const z: Pt[] = []; for (let i = -1; i <= 9; i++) z.push([i / 8, i % 2 ? 1.35 : -1.35]); w.line(z, 0.26, WHITE); for (let i = 0; i <= 8; i++) { const y = i % 2 ? -1 : 1, c = w.cm; w.fill([[i / 8 - 0.95 * c, y * 1.5], [i / 8 + 0.95 * c, y * 1.5], [i / 8, y * -0.15]], y > 0 ? YELLOW : RED); w.dot(i / 8, y * 0.95, 0.2, y > 0 ? RED : WHITE); } }
    w.band(L0, L1, BLACK); for (let i = 0; i < 6; i++) { w.at(((i + 0.5) / 6 - 0.5) * Q, midL + 0.2).comb(0, 0.1, 1.9, 1.05, 5, 0.16, WHITE, i % 2 ? RED : ORANGE); w.at((i / 6 - 0.5) * Q, midL).dot(0, 0, 0.2, YELLOW).dot(0, 0.7, 0.14, YELLOW).dot(0, -0.7, 0.14, YELLOW); }
    w.band(B1, L0, RED).teeth(B1, -2.3, 8, YELLOW, WHITE).teeth(L0, 2.3, 8, YELLOW, WHITE); w.rings([[B0, 0.28, WHITE], [B1, 0.28, WHITE], [L0, 0.28, WHITE], [L1, 0.28, WHITE]]);
  } },
  // 3. Bezkonechnyk: bands of running waves and pine twigs, on red
  { ground: '#a80f1c', n: 6, amp: 1.1, draw: (w) => {
    const G = '#a80f1c', a = CAP + 4.6; w.band(CAP, a, BLACK); w.belt(a); for (let i = 0; i < 6; i++) { const x = (i + 0.5) / 6; w.at((x - 0.5) * Q, a).twig(0, 0.5, 0, 4.1, 1.5, 5, 0.17, i % 2 ? GREEN : WHITE, YELLOW); } for (let i = 0; i <= 6; i++) w.at((i / 6 - 0.5) * Q, a).dot(0, 0.7, 0.2, ORANGE);
    w.band(a, B0, ORANGE).wave((a + B0) / 2, 3.0, 2, G, 0.36, WHITE, 4.4); for (let i = 0; i < 2; i++) w.dot((i + 0.5) / 2, 3.1, 0.3, YELLOW).dot((i + 0.5) / 2 - 0.09, 3.3, 0.2, YELLOW).dot((i + 0.5) / 2 + 0.09, 3.3, 0.2, YELLOW).dot(i / 2, -3.1, 0.3, YELLOW).dot(i / 2 - 0.09, -3.3, 0.2, YELLOW).dot(i / 2 + 0.09, -3.3, 0.2, YELLOW);
    w.band(0, CAP, BLACK); for (let i = -2; i <= 2; i++) { w.pole((i * Q) / 3).fill([[0, 0.5], [0.62, 3.0], [0, 4.0], [-0.62, 3.0]], i % 2 ? ORANGE : YELLOW).line([[0, 1.2], [0, 3.2]], 0.16, G); } w.rings([[0.5, 0.7, WHITE]]);
    w.band(B0, B1, BLACK).belt(mid); { const z: Pt[] = []; for (let i = -4; i <= 100; i++) z.push([i / 96, Math.cos((i / 16) * TAU) * 1.1]); w.line(z, 0.26, WHITE); for (let i = 0; i <= 6; i++) for (const [x, y] of [[i / 6, -0.9], [(i + 0.5) / 6, 0.9]]) w.dot(x, y, 0.42, y > 0 ? YELLOW : ORANGE).dot(x, y, 0.18, RED); }
    w.band(L0, L1, BLACK); for (let i = 0; i < 6; i++) { const x = ((i + 0.5) / 6 - 0.5) * Q; w.at(x, L1).twig(0, 0.45, 0, 3.4, 1.3, 4, 0.18, i % 2 ? WHITE : GREEN, YELLOW); }
    w.band(L1, L1 + 9.5, ORANGE).wave(L1 + 4.75, 3.4, 2, G, 0.42, WHITE, 5); w.band(L1 + 9.5, SEND, BLACK); for (let i = 0; i < 4; i++) w.at(((i + 0.5) / 4 - 0.5) * Q, L1 + 9.5).twig(0, -6.6, 0, -0.9, 1.7, 5, 0.22, i % 2 ? WHITE : GREEN, YELLOW).at((i / 4 - 0.5) * Q, L1 + 9.5).dot(0, -1.2, 0.26, ORANGE).dot(0, -2.2, 0.2, YELLOW);
    w.band(B1, L0, G).belt(SC); for (const [y, d] of [[1.7, 1], [-1.7, -1]]) for (let i = 0; i < 10; i++) w.fill([[(i + 0.5) / 10, y + 0.75], [(i + 0.86) / 10, y], [(i + 0.5) / 10, y - 0.75], [(i + 0.14) / 10, y]], i % 2 ? YELLOW : WHITE).dot((i + 0.5) / 10, y, 0.16, d > 0 ? G : BLACK);
    w.rings([[a, 0.3, WHITE], [a - 0.35, 0.12, YELLOW], [L1 + 9.5, 0.3, WHITE]]); borders(w);
  } },
  // 4. From the mountains: deer under the sun, horses below, on orange, everything edged with fine lines
  { ground: BLACK, n: 6, amp: 0.8, draw: (w) => {
    w.band(CAP, B0, ORANGE).band(L1, SEND, ORANGE); const DARK = BLACK;
    for (const [s0, s1] of [[CAP, B0], [L1, SEND - 3]] as const) { const h = (s1 - s0) / 2, m = (s0 + s1) / 2; w.at(Q / 2, m).fill([[-1.25, -h], [1.25, -h], [1.25, h], [-1.25, h]], BLACK); const n = Math.round(h / 1.0); for (let i = 0; i < n; i++) { const y = -h + (2 * h * i) / n, d = (2 * h) / n; w.fill([[-1.1, y + 0.1], [1.1, y + 0.1], [0, y + d - 0.1]], i % 2 ? RED : YELLOW).line([[-0.5, y + d * 0.2], [0.5, y + d * 0.2], [0, y + d * 0.6], [-0.5, y + d * 0.2]], 0.1, WHITE); } for (const x of [-1.3, 1.3]) w.line([[x, -h], [x, h]], 0.22, WHITE).line([[x * 1.28, -h], [x * 1.28, h]], 0.12, RED); }
    w.at(0.075, B0 - 0.85, 0, 1.24); deer(w, DARK, YELLOW); sun(w.at(0.31, B0 - 9.2, 0, 0.9), 0.95, 12, YELLOW, WHITE, RED); w.at(0, B0 - 0.9).twig(5.1, 0.2, 5.0, 4.9, 1.2, 5, 0.2, GREEN, WHITE).twig(-4.9, 0.2, -4.7, 3.4, 1.0, 4, 0.2, GREEN, WHITE).dots([[-3.6, 1.0], [-3.5, 2.2], [0.75, 1.0], [2.9, 6.1], [1.5, 6.4], [-3.6, 4.6]], 0.2, WHITE);
    w.at(0.02, L1 + 10.6, 0, 1.32); deer(w, DARK, YELLOW, true); sun(w.at(0.30, L1 + 3.3, 0, 1), 1.25, 12, YELLOW, WHITE, RED); w.at(0, L1 + 10.6).twig(5.6, 0.2, 6.3, 5.6, 1.4, 5, 0.22, GREEN, WHITE).dots([[-5.0, 1.0], [-5.2, 3.2], [0.3, 1.2], [-5.0, 9.0], [1.6, 7.6], [-1.0, 9.0]], 0.24, WHITE); w.band(L1 + 11.4, SEND, BLACK).teeth(L1 + 11.4, -1.9, 8, RED, YELLOW, 0.18).rings([[L1 + 11.4, 0.28, WHITE]]);
    w.band(0, CAP, BLACK); sunPole(w, 8);
    w.band(B0, B1, BLACK).teeth(B0 + 0.35, -1.6, 12, YELLOW).teeth(B1 - 0.35, 1.6, 12, RED); w.belt(mid); { const z: Pt[] = []; for (let i = -1; i <= 25; i++) z.push([i / 24, i % 2 ? 0.42 : -0.42]); w.line(z, 0.24, WHITE); }
    w.band(L0, L1, RED).belt(midL); { const net: Pt[] = [[-0.05, -1.8], [1.05, -1.8], [1.05, 1.8], [-0.05, 1.8]]; w.net(net, 0.9, 0.13, YELLOW, 0.85); } for (let i = 0; i < 4; i++) { w.belt(midL).fill([[(i + 0.5) / 4 - 1.5 * w.cm, 0], [(i + 0.5) / 4, 1.7], [(i + 0.5) / 4 + 1.5 * w.cm, 0], [(i + 0.5) / 4, -1.7]], BLACK).line([[(i + 0.5) / 4 - 1.5 * w.cm, 0], [(i + 0.5) / 4, 1.7], [(i + 0.5) / 4 + 1.5 * w.cm, 0], [(i + 0.5) / 4, -1.7]], 0.2, WHITE, true).dot((i + 0.5) / 4, 0, 0.42, YELLOW); fourDots(w.at(((i + 0.5) / 4 - 0.5) * Q, midL), 0, 0, 0.85, 0.13, ORANGE); }
    w.band(B1, L0, BLACK).teeth(SC, 1.5, 12, ORANGE).teeth(SC, -1.5, 12, ORANGE); w.rings([[SC - 1.9, 0.14, YELLOW], [SC + 1.9, 0.14, YELLOW], [SC, 0.22, WHITE]]); borders(w, WHITE, YELLOW);
  } },
  // 5. Sunny: a wheel of the sun with combs, on deep red
  { ground: '#8f0d1b', n: 3, amp: 1.15, draw: (w) => {
    const G = '#8f0d1b'; for (const [s, R, k] of [[FS + 0.2, 4.6, 1], [FL + 0.8, 6.6, 1.35]] as const) {
      w.at(0, s); for (let i = 0; i < 16; i++) { const a = (i * TAU) / 16, d = Math.PI / 16, r0 = R * 0.62, tip = R * (i % 2 ? 0.9 : 1.06); w.fill([[Math.sin(a - d) * r0, Math.cos(a - d) * r0], [Math.sin(a) * tip, Math.cos(a) * tip], [Math.sin(a + d) * r0, Math.cos(a + d) * r0]], i % 2 ? ORANGE : YELLOW).line([[Math.sin(a - d) * r0, Math.cos(a - d) * r0], [Math.sin(a) * tip, Math.cos(a) * tip], [Math.sin(a + d) * r0, Math.cos(a + d) * r0]], 0.14, WHITE); }
      const disc: Pt[] = []; for (let i = 0; i < 40; i++) disc.push([Math.sin((i / 40) * TAU) * R * 0.6, Math.cos((i / 40) * TAU) * R * 0.6]); w.fill(disc, WHITE); w.ring(0, 0, R * 0.52, 0.16, RED); for (let i = 0; i < 8; i++) { const a = (i * TAU) / 8, u: Pt = [Math.sin(a), Math.cos(a)], v: Pt = [u[1], -u[0]], q = R * 0.47; w.fill([[0, 0], [u[0] * q * 0.55 + v[0] * q * 0.2, u[1] * q * 0.55 + v[1] * q * 0.2], [u[0] * q, u[1] * q], [u[0] * q * 0.55 - v[0] * q * 0.2, u[1] * q * 0.55 - v[1] * q * 0.2]], i % 2 ? RED : GREEN); } w.dot(0, 0, R * 0.11, YELLOW);
      for (const x of [-1, 1]) for (const y of [-1, 1]) { w.at(0, s, 0).twig(x * R * 1.28, y * R * 1.12 - (y > 0 ? 0.6 : 0), x * R * 0.86, y * R * 0.80, 0.9 * k, 3, 0.16 * k, GREEN, YELLOW); }
      for (const y of [1, -1]) { w.at(Q / 2, s); w.comb(0, y * 1.5 * k, 2.3 * k, 1.1 * k, 6, 0.16 * k, WHITE, YELLOW, y); } w.at(Q / 2, s).fill([[0, 1.1 * k * 0.3], [0.33 * k, 0], [0, -0.33 * k], [-0.33 * k, 0]], ORANGE); for (const y of [3.5, 4.4, -3.5, -4.4]) w.dot(0, y * k, 0.2 * k, y * y > 15 ? YELLOW : ORANGE);
    }
    w.band(0, CAP, BLACK); sunPole(w, 12); w.band(B0, B1, BLACK).belt(mid); { const z: Pt[] = []; for (let i = -3; i <= 51; i++) z.push([i / 48, -Math.cos((i / 16) * TAU) * 1.3]); for (let i = 0; i < 3; i++) for (const [x, y] of [[(i + 0.5) / 3, 1], [(i + 1) / 3, -1]] as const) { const c = w.cm; w.fill([[x - 1.2 * c, y * 1.6], [x + 1.2 * c, y * 1.6], [x, y * -0.3]], y > 0 ? RED : ORANGE).line([[x - 0.75 * c, y * 1.3], [x + 0.75 * c, y * 1.3], [x, y * 0.05], [x - 0.75 * c, y * 1.3]], 0.13, YELLOW); } w.line(z, 0.26, WHITE); }
    w.band(L0, L1, BLACK).wave(midL, 1.2, 6, RED, 0.26, WHITE, 1.9);
    w.band(B1, L0, G); for (const d of [1, -1]) for (let i = 0; i < 12; i++) w.belt(SC).line([[(i + 0.5) / 12, d * 2.5], [(i + 0.5) / 12, d * 1.0]], 0.2, i % 2 ? YELLOW : WHITE).dot((i + 0.5) / 12, d * 0.55, 0.22, i % 2 ? WHITE : ORANGE); borders(w);
  } },
];
function sun(w: Wax, r: number, n: number, a: string, edge: string, core: string) { for (let i = 0; i < n; i++) { const q = (i / n) * TAU, c = Math.sin(q), d = Math.cos(q); w.line([[c * r * 1.25, d * r * 1.25], [c * r * 1.85, d * r * 1.85]], 0.2, i % 2 ? a : edge); } w.dot(0, 0, r, a).ring(0, 0, r, 0.18, edge).dot(0, 0, r * 0.5, core).dot(0, 0, r * 0.2, edge); }
function sunPole(w: Wax, n: number) { const m = n / 4; for (let i = -1; i <= m; i++) { const a = ((i + 0.5) / m - 0.5) * Q; w.pole(a).fill([[-0.75, 1.75], [0, 3.9], [0.75, 1.75]], i % 2 ? RED : ORANGE).line([[-0.62, 2.0], [0, 3.6], [0.62, 2.0]], 0.14, WHITE); } w.band(0, 1.8, YELLOW).rings([[1.8, 0.24, WHITE], [0.4, 0.8, RED]]); }
const sheets: THREE.Texture[] = [], EW = 768, EH = 1152;
/** Each egg is painted once and shared. */
const sheet = (i: number) => (sheets[i] ??= (() => { const t = canvasTexture(EW, EH, (c, w, h) => { c.fillStyle = EGGS[i].ground; c.fillRect(0, 0, w, h); EGGS[i].draw(new Wax(c, w, h)); }); t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8; return t; })());

// ---------------------------------------------------------------- shapes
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
const ovalG = (x: number, y: number, z: number, w = 12, h = 8) => new THREE.SphereGeometry(1, w, h).scale(x, y, z);
/** Tube straight through the given points; r(k) is its radius. */
function wire(pts: THREE.Vector3[], r: (k: number) => number, sides = 6) {
  const n = pts.length - 1, t = V(), a = V(), b = V(), up = V(0.31, 0.2, 0.93);
  return grid(sides, n, (u, v, o) => { const i = Math.round(v * n), w = u * TAU, R = r(v); t.copy(pts[Math.min(n, i + 1)]).sub(pts[Math.max(0, i - 1)]).normalize(); a.crossVectors(t, up).normalize(); b.crossVectors(a, t); o.copy(pts[i]).addScaledVector(a, Math.cos(w) * R).addScaledVector(b, Math.sin(w) * R); }, true);
}
/** Turned thing along +y through [radius, y] points, with straight edges. */
const turned = (pts: Pt[], sides = 14) => grid(sides, pts.length - 1, (u, v, o) => { const p = pts[Math.round(v * (pts.length - 1))], a = u * TAU; o.set(Math.sin(a) * p[0], p[1], Math.cos(a) * p[0]); }, true);
/** Many small parts in one draw call; each point has its own colour, roughness, metalness, kind (for the shader) and joint. */
class Bag {
  private pos: number[] = []; private nor: number[] = []; private col: number[] = []; private aux: number[] = []; private idx: number[] = [];
  add(g: THREE.BufferGeometry, ink: Ink, joint = 0, rough = 0.6, metal = 0, kind = 0) {
    const P = g.attributes.position.array, N = g.attributes.normal.array, U = g.attributes.uv?.array, I = g.index?.array, base = this.pos.length / 3, n = P.length / 3, p = V(), m = V(), c = new THREE.Color(), fn = typeof ink === 'function' ? ink : null; if (!fn) c.set(ink as THREE.ColorRepresentation);
    for (let i = 0, k = 0; i < n; i++, k += 3) { fn?.(c, U ? U[i * 2] : 0, U ? U[i * 2 + 1] : 0, p.set(P[k], P[k + 1], P[k + 2]), m.set(N[k], N[k + 1], N[k + 2])); this.pos.push(P[k], P[k + 1], P[k + 2]); this.nor.push(N[k], N[k + 1], N[k + 2]); this.col.push(c.r, c.g, c.b); this.aux.push(joint, rough, metal, kind); }
    if (I) for (let i = 0; i < I.length; i++) this.idx.push(base + I[i]); else for (let i = 0; i < n; i++) this.idx.push(base + i); return this;
  }
  mesh(joints: THREE.Object3D[], light = '', o: THREE.MeshStandardMaterialParameters = {}) {
    const g = new THREE.BufferGeometry(), f = (a: number[], n: number) => new THREE.Float32BufferAttribute(a, n); g.setAttribute('position', f(this.pos, 3)); g.setAttribute('normal', f(this.nor, 3)); g.setAttribute('color', f(this.col, 3)); g.setAttribute('aux', f(this.aux, 4)); g.setIndex(this.idx);
    const m = patch(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, ...o }), 'pysbag' + joints.length + light.length, (s) => {
      s.uniforms.uJ = { value: joints.map((j) => j.matrixWorld) };
      s.vertexShader = `attribute vec4 aux; varying vec3 vAux; uniform mat4 uJ[${joints.length}];\n` + s.vertexShader.replace('#include <beginnormal_vertex>', 'mat4 jm=uJ[int(aux.x+0.5)]; vec3 objectNormal=mat3(jm)*normal;').replace('#include <begin_vertex>', 'vec3 transformed=(jm*vec4(position,1.0)).xyz; vAux=aux.yzw;');
      s.fragmentShader = 'varying vec3 vAux;\n' + s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor=vAux.x; float vKind=vAux.z;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vAux.y;').replace('#include <opaque_fragment>', light + '\n#include <opaque_fragment>');
    });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; return mesh;
  }
}
const joint = (x = 0, y = 0, z = 0) => { const j = new THREE.Object3D(); j.position.set(x, y, z); return j; };

// --- the two halves of the shell; they share the crack
const COLS = 132, THICK = 0.55;
const CRACK = (() => { const at: number[] = [0], hs: number[] = [], r = (i: number) => { const q = Math.sin(i * 91.17 + 4.2) * 43758.5; return q - Math.floor(q); }; while (at[at.length - 1] < COLS - 7) at.push(at[at.length - 1] + 3 + Math.floor(r(at.length) * 4)); if (at.length % 2) at.pop(); for (let i = 0; i < at.length; i++) hs.push((i % 2 ? 1 : -1) * (0.75 + 1.05 * r(i + 40))); at.push(COLS); hs.push(hs[0]);
  const e = new Float32Array(COLS + 1); for (let i = 0; i + 1 < at.length; i++) for (let j = at[i]; j <= at[i + 1]; j++) e[j] = lerp(hs[i], hs[i + 1], (j - at[i]) / (at[i + 1] - at[i])); return e; })();
/** Point on the shell at longitude a (0 front, + to the person's left) and arc s, `out` cm above it; n gets the normal. */
function onEgg(a: number, s: number, out: number, o: THREE.Vector3, n: THREE.Vector3) { const y = yOf(s), r = eggR(y), d = (eggR(y + 0.05) - eggR(y - 0.05)) / 0.1, l = Math.hypot(1, d); n.set(Math.sin(a) / l, -d / l, Math.cos(a) / l); if (r < 0.05) n.set(0, y > EQ ? 1 : -1, 0); return o.set(Math.sin(a) * r, y, Math.cos(a) * r).addScaledVector(n, out); }
function halfShell(up: boolean) {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], egg: number[] = [], idx: number[] = [], p = V(), n = V(), rows = up ? 22 : 13, end = up ? 0.02 : SEND - 7, C1 = COLS + 1;
  const layer = (nv: number, inn: boolean) => { const base = pos.length / 3; for (let i = 0; i <= nv; i++) for (let j = 0; j <= COLS; j++) { const a = (j / COLS) * TAU - Math.PI, k = i / nv, s = lerp(SC + CRACK[j], end, k); onEgg(a, s, inn ? -THICK : 0, p, n); if (inn) n.negate(); pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); uv.push((j / COLS) * 30, s / 2.6); egg.push(a, vOf(s), inn ? 1 : 0); }
    for (let i = 0; i < nv; i++) for (let j = 0; j < COLS; j++) { const a = base + i * C1 + j, b = a + C1; if (up !== inn) idx.push(a, a + 1, b, b, a + 1, b + 1); else idx.push(a, b, a + 1, b, b + 1, a + 1); } };
  layer(rows, false); layer(up ? 9 : 7, true);
  // the broken edge, bright and a little rough
  const base = pos.length / 3; for (const q of [0, 1]) for (let j = 0; j <= COLS; j++) { const a = (j / COLS) * TAU - Math.PI, s = SC + CRACK[j]; onEgg(a, s, q ? -THICK : 0, p, n); pos.push(p.x, p.y, p.z); nor.push(0, up ? -1 : 1, 0.15); uv.push(j, q * 0.3); egg.push(a, vOf(s), 2); } for (let j = 0; j < COLS; j++) { const a = base + j, b = a + C1; if (up) idx.push(a, b, a + 1, b, b + 1, a + 1); else idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(), f = (k: string, v: number[], c: number) => g.setAttribute(k, new THREE.Float32BufferAttribute(v, c)); f('position', pos, 3); f('normal', nor, 3); f('uv', uv, 2); f('aEgg', egg, 3); g.setIndex(idx); return g;
}
const v3 = (s: string) => { const c = C(s); return `vec3(${c.r.toFixed(4)},${c.g.toFixed(4)},${c.b.toFixed(4)})`; }, F = (x: number) => x.toFixed(5);
/** Shell with its pattern: what has been drawn so far, the turning bands, the baths of dye and the melting wax. */
const SHELL = `
  uniform sampler2D uOld,uNew; uniform vec3 uGround; uniform float uLast,uDip,uTurn,uT,uShine; uniform vec4 uPen,uSlip; varying vec3 vEgg;
  
  // which bath a colour belongs to, by hue, so that the soft edge of a line counts as the line: 0 white, 1 yellow, 2 orange and green, 3 red, 4 black
  float bath(vec3 c){ float m=max(c.r,max(c.g,c.b)); return m<0.022?4.0:c.b/m>0.36&&c.g/m>0.36?0.0:c.g>c.r?2.0:c.g/m>0.42?1.0:c.g/m>0.07?2.0:3.0; }
  float full(vec3 c){ return smoothstep(0.02,0.35,max(c.r,max(c.g,c.b))); }
  vec3 drawing(sampler2D t,float slip){ vec2 e=vEgg.xy; float z=e.y<${F(vOf(CAP))}?1.0:e.y<${F(vOf(B0))}?-0.7:e.y<${F(vOf(B1))}?1.0:e.y<${F(vOf(L0))}?0.0:e.y<${F(vOf(L1))}?-1.0:0.7; return textureGrad(t,vec2((e.x+uTurn*z)*${F(1 / Q)}+0.5,1.0-e.y-slip),dFdx(e)*vec2(${F(1 / Q)},-1.0),dFdy(e)*vec2(${F(1 / Q)},-1.0)).rgb; }`;
const SHELL_COLOUR = `
  float hot=0.0,wet=0.0,melt=0.0; vec2 e=vEgg.xy; float h=1.0-e.y, belt=step(${F(vOf(B0) + 0.006)},e.y)*step(e.y,${F(vOf(B1) - 0.006)});
  if(vEgg.z<0.5){
    // the pen lays the light lines first, then what is yellow, then orange, green and red
    float slip=belt*uSlip.y*0.016*sin(e.x*31.0)*exp(-pow((e.x-uSlip.x)*3.2,2.0)); vec3 c=drawing(uOld,slip); float k=min(2.0,bath(c)), now=1.0-step(0.5,abs(k-uPen.y)), done=step(k+0.5,uPen.y), run=now*step(e.x,uPen.x);
    c=mix(c,${v3(BLACK)},belt*(1.0-max(done,run))); hot=belt*run*uPen.z*(exp((e.x-uPen.x)*4.5)+0.25*exp((e.x-uPen.x)*1.2))*full(c);
    if(uDip>0.0){
      vec3 fin=drawing(uNew,0.0); float kf=bath(fin), ff=full(fin), rip=0.011*sin(e.x*5.0+uT*5.0)+0.006*sin(e.x*11.0-uT*8.0);
      for(int i=0;i<4;i++){ float f=(uDip-float(i)*0.27)/0.75; if(f<=0.0) break; float lv=mix(0.12,1.06,min(f,1.0))+rip-h, on=smoothstep(-0.004,0.004,lv), last=min(float(i),uLast); vec3 dye=i==0?${v3(YELLOW)}:i==1?${v3(ORANGE)}:i==2?${v3(RED)}:uGround;
        c=mix(c,mix(dye,vec3(0.20,0.085,0.018),step(kf,last+0.5)*(i==3&&uLast<2.5?1.0:ff)),on); float edge=exp(-pow(lv/0.013,2.0))*step(f,0.98); c+=(dye+0.12)*edge*0.7; wet=max(wet,on); }
      // over the candle the wax runs off from the top
      float f=(uDip-1.62)/0.8; if(f>0.0){ float lv=f*1.22-0.06+0.05*abs(sin(e.x*9.0+1.3*sin(e.x*4.0)))*smoothstep(0.0,0.2,f)-(1.0-h), on=smoothstep(-0.004,0.004,lv); c=mix(c,mix(fin,${v3(BLACK)},belt),on); wet=mix(wet,0.6,on); melt=exp(-abs(lv)/0.022)*step(f,0.999); }
    }
    diffuseColor.rgb=c; diffuseColor.rgb*=0.80+0.07*smoothstep(0.0,0.10,abs(e.y-${F(SPLIT)}));
  } else diffuseColor.rgb=vEgg.z>1.5?vec3(0.95,0.88,0.76):vec3(0.80,0.66,0.44);`;

const def: VibeDef = {
  id: 'pysanka',
  colors: ['#b3131f', '#ffcf3a'],
  create({ rnd, detail, seed }) {
    const head = new THREE.Group(), torso = new THREE.Group(), air = new THREE.Group(), between = (a: number, b: number) => a + (b - a) * rnd();

    // --- shell
    const poreT = canvasTexture(128, 128, (c) => { c.fillStyle = '#909090'; c.fillRect(0, 0, 128, 128); for (let i = 0; i < 260; i++) { const x = rnd() * 128, y = rnd() * 128, r = 0.5 + rnd() * 1.1; c.fillStyle = `rgba(30,30,30,${0.15 + rnd() * 0.35})`; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); } }, { linear: true, repeat: [1, 1] });
    const U = { uOld: { value: sheet(0) }, uNew: { value: sheet(1) }, uGround: { value: C(BLACK) }, uLast: { value: 3 }, uDip: { value: 0 }, uTurn: { value: 0 }, uT: { value: 0 }, uShine: { value: -9 }, uPen: { value: new THREE.Vector4(-1.4, 0, 1, 0) }, uSlip: { value: new THREE.Vector4() } };
    const shellM = patch(new THREE.MeshStandardMaterial({ roughness: 0.33, bumpMap: poreT, bumpScale: 0.5, envMapIntensity: 0.62, side: THREE.DoubleSide }), 'pysanka', (s) => {
      Object.assign(s.uniforms, U); s.vertexShader = 'attribute vec3 aEgg; varying vec3 vEgg;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vEgg=aEgg;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + SHELL).replace('#include <color_fragment>', SHELL_COLOUR).replace('#include <roughnessmap_fragment>', 'float roughnessFactor=vEgg.z>0.5?0.85:mix(roughness,0.10,wet);')
        .replace('#include <opaque_fragment>', `if(vEgg.z<0.5){ outgoingLight+=vec3(2.2,1.25,0.42)*hot+vec3(1.5,0.75,0.2)*melt; float sw=(e.x*0.35+h*2.2-uShine)*5.0; outgoingLight+=vec3(0.55,0.5,0.4)*exp(-sw*sw); }\n#include <opaque_fragment>`);
    });
    // so that the app can load the other patterns before they are needed
    EGGS.forEach((_, i) => { (shellM as unknown as Record<string, THREE.Texture>)['egg' + i] = sheet(i); });
    const lid = new THREE.Group(), cup = new THREE.Group(), lidMesh = new THREE.Mesh(halfShell(true), shellM), cupMesh = new THREE.Mesh(halfShell(false), shellM); lid.add(lidMesh); cup.add(cupMesh); head.add(lid); torso.add(cup);

    // --- down: soft tufts, roots deep yellow, tips pale
    const downT = canvasTexture(128, 128, (c) => { c.fillStyle = 'rgba(255,200,70,0.004)'; c.fillRect(0, 0, 128, 128); c.lineCap = 'round'; const b = c.createRadialGradient(64, 122, 4, 64, 96, 46); b.addColorStop(0, 'rgba(236,160,28,0.95)'); b.addColorStop(0.55, 'rgba(250,184,40,0.55)'); b.addColorStop(1, 'rgba(255,214,90,0)'); c.fillStyle = b; c.fillRect(0, 0, 128, 128);
      for (let i = 0; i < 150; i++) { const a = (rnd() + rnd() - 1) * 1.35, L = (66 + rnd() * 52) * (1 - 0.30 * Math.abs(a)), x0 = 64 + a * 12, x1 = 64 + Math.sin(a) * L * 0.60 + (rnd() - 0.5) * 12, y1 = 124 - Math.cos(a * 0.8) * L, g = c.createLinearGradient(0, 126, 0, 6); g.addColorStop(0, 'rgba(226,146,20,0.95)'); g.addColorStop(0.4, 'rgba(253,190,42,0.9)'); g.addColorStop(0.75, 'rgba(255,220,96,0.85)'); g.addColorStop(1, 'rgba(255,244,190,0.6)'); c.strokeStyle = g; c.lineWidth = 0.9 + 1.5 * rnd(); c.beginPath(); c.moveTo(x0, 126); c.bezierCurveTo(x0 + a * 8, 90, x1 - a * 14 + (rnd() - 0.5) * 16, 60, x1, y1); c.stroke(); } });
    const tuftG = grid(2, 3, (u, v, o) => { const x = u * 2 - 1; o.set(x * 0.62, v, -0.16 * v * v - 0.16 * Math.abs(x) + 0.12 * v); }), DU = { uPuff: { value: 0 }, uT: U.uT }; { const nn = tuftG.attributes.normal as THREE.BufferAttribute; for (let i = 0; i < nn.count; i++) nn.setXYZ(i, 0, 0.35, 0.94); }
    const downM = patch(fuzz(new THREE.MeshStandardMaterial({ map: downT, emissiveMap: downT, emissive: '#ffa51e', emissiveIntensity: 0.26, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 1, envMapIntensity: 0.6 }), 0.2), 'down', (s) => { Object.assign(s.uniforms, DU); s.fragmentShader = s.fragmentShader.replace('#include <alphatest_fragment>', 'if(diffuseColor.a<0.10) discard; diffuseColor.a=min(1.0,diffuseColor.a*1.25);').replace('#include <normal_fragment_maps>', 'normal=normalize(vNormal);'); s.vertexShader = 'uniform float uPuff,uT;\n' + s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed=position; float id=float(gl_InstanceID); transformed.y*=1.0+0.45*uPuff; transformed.x*=1.0+0.25*uPuff; transformed.z+=(0.07+0.10*uPuff)*sin(uT*(2.0+mod(id,3.0))+id*1.7)*position.y;'); });
    const basis = (at: THREE.Vector3, along: THREE.Vector3, out: THREE.Vector3, len: number, wid: number) => { const y = along.clone().normalize(), z = out.clone().addScaledVector(y, -out.dot(y)).normalize(), x = y.clone().cross(z); return new THREE.Matrix4().makeBasis(x.multiplyScalar(wid), y.multiplyScalar(len), z.multiplyScalar(wid)).setPosition(at); };
    const fluff = (list: THREE.Matrix4[]) => { const m = new THREE.InstancedMesh(tuftG, downM, list.length), c = new THREE.Color(); list.forEach((x, i) => { m.setMatrixAt(i, x); m.setColorAt(i, c.setHSL(0.115 + rnd() * 0.02, 0.8, 0.80 + rnd() * 0.18)); }); m.frustumCulled = false; return m; };
    const p = V(), n = V(), q = V(), hair: THREE.Matrix4[] = [], ruff: THREE.Matrix4[] = [];
    // under the lid: short over the forehead, longer at the temples
    const low = (a: number) => { const s = Math.abs(a); return s < 0.75 ? lerp(0.40, 0.34, s / 0.75) : lerp(0.34, -0.10, smooth01((s - 0.75) / 0.5)); };
    const skull = (a: number, e: number, grow: number, o: THREE.Vector3) => { const c = Math.cos(e), z = c * Math.cos(a); return o.set(c * Math.sin(a) * (8.7 + grow), 3.2 + Math.sin(e) * (10.9 + grow), z * ((z > 0 ? 8.5 : 10.4) + grow) - 3); };
    for (let row = 0; row < 4; row++) { const m = [62, 54, 44, 30][row]; for (let i = 0; i < m; i++) { const a = ((i + (row % 2) * 0.5 + (rnd() - 0.5) * 0.9) / m) * TAU - Math.PI, side = smooth01((Math.abs(a) - 0.6) / 0.6), e = low(a) + row * 0.15 + between(-0.03, 0.05), tw = (rnd() - 0.5) * 1.3; skull(a, e, 0.7 + row * 0.3, p); n.set(Math.sin(a + tw), 0.25, Math.cos(a + tw)); q.set(Math.sin(a) * 0.7 + (rnd() - 0.5) * 0.9, -1, Math.cos(a) * 0.7); hair.push(basis(p, q, n, lerp(1.5, 3.3, side) * between(0.7, 1.35) * (row ? 1.15 : 1), between(1.5, 2.3))); } }
    const cap = new THREE.Mesh(grid(40, 8, (u, v, o) => { const a = (u * 2 - 1) * Math.PI, e = lerp(low(a) + 0.03, 1.5, v); skull(a, e, 0.8 + 0.5 * Math.sin(Math.min(1, v * 4) * 1.57), o); }, true), mat.felt('#f3ae20', { bumpScale: 2, emissive: '#7a4306', emissiveIntensity: 0.6 })), hairM = fluff(hair); head.add(cap, hairM);
    // round the neck
    for (let row = 0; row < 5; row++) { const m = [30, 40, 50, 58, 62][row]; for (let i = 0; i < m; i++) { const a = ((i + (row % 2) * 0.5 + (rnd() - 0.5) * 0.8) / m) * TAU, R = [6.6, 8.6, 10.8, 12.8, 14.3][row], tw = (rnd() - 0.5) * 1.2; if (Math.cos(a) < -0.35 && row > 2) continue; p.set(Math.sin(a) * R * 1.04, -13.4 + [0.6, 0.7, 0.3, -0.3, -1.0][row] - 0.5 * Math.max(0, Math.cos(a)), Math.cos(a) * R - 4); q.set(Math.sin(a) + (rnd() - 0.5) * 0.9, [1.4, 1.2, 1.1, 1.2, 1.7][row], Math.cos(a) + (rnd() - 0.5) * 0.9); n.set(Math.sin(a + tw), 0.5, Math.cos(a + tw)); ruff.push(basis(p, q, n, between(2.6, 4.0), between(2.2, 3.2))); } }
    const ruffBase = new THREE.Mesh(grid(40, 7, (u, v, o) => { const a = u * TAU, R = lerp(5.6, 15.2, v); o.set(Math.sin(a) * R * 1.04, -13.5 + 1.1 * Math.sin(v * Math.PI) - 1.8 * v - 0.5 * Math.max(0, Math.cos(a)), Math.cos(a) * R - 4); }, true), cap.material), ruffM = fluff(ruff), nest = new THREE.Group(); nest.add(ruffBase, ruffM); torso.add(nest);
    // stubby wings
    const fingM = fuzz(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, envMapIntensity: 0.6, emissive: '#7a4306', emissiveIntensity: 0.6 }), 0.4);
    const wingL: THREE.Matrix4[] = [], fing = new Bag(); for (let r = 0; r < 4; r++) { const m = [9, 8, 7, 6][r]; for (let i = 0; i < m; i++) for (const f of [1, -1]) { const k = i / (m - 1), tw = (rnd() - 0.5) * 0.9; p.set(-0.3 + k * (4.6 - r * 0.25), 1.35 * Math.sin(k * 2.4 + 0.35) - r * 0.85 - 0.2, f * (0.85 - 0.3 * k + 0.1 * r)); q.set(0.35 + k * 0.75, -1 + k * 0.35, f * 0.22); n.set(-0.2 + tw, 0.35, f); wingL.push(basis(p, q, n, between(1.7, 2.4), between(1.7, 2.3))); } }
    for (let i = 0; i < 3; i++) fing.add(ovalG(0.72, 1.75, 0.3, 9, 7).translate(0, -1.2, 0).rotateZ(1.12 - i * 0.42).translate(4.3 - i * 0.75, 0.15 - i * 0.6, 0.05 * i), (c, _u, _v, p0) => { c.set('#f6b21e').lerp(C('#ffe98f'), clamp01((p0.x - 3.6) / 3)); }, 0, 0.95);
    const wings = [1, -1].map((s) => { const g = new THREE.Group(), m = fluff(wingL), b = new THREE.Mesh(ovalG(2.6, 1.5, 0.75, 12, 8).translate(2.1, -0.6, 0), cap.material); g.add(m, b); g.position.set(15.4, -11.6, 1.5); const o = new THREE.Group(); o.scale.x = s; o.add(g); torso.add(o); const fm = new THREE.Mesh(fing.mesh([joint()]).geometry, fingM); g.add(fm); return g; });

    // --- kistka, candle and willow, all in one draw call for each group
    const pen = joint(), brass: Ink = (c, _u, v) => { c.set('#d9a03a').lerp(C('#5a3210'), clamp01(0.85 - v * 1.6)); };
    const bagH = new Bag().add(turned([[0.05, 0], [0.08, 0.1], [0.11, 0.7], [0.17, 1.0], [0.62, 2.35], [0.74, 2.62], [0.79, 2.68], [0.70, 2.70], [0.60, 2.4]], 16), brass, 0, 0.28, 1).add(ovalG(0.64, 0.16, 0.64, 14, 6).translate(0, 2.5, 0), '#e08a1c', 0, 0.1);
    const D = V(0.90, 0.43, 0), S0 = V(-0.35, 1.45, 0), along = (k: number, o = V()) => o.copy(S0).addScaledVector(D, k);
    { const g = turned([[0.02, 0.1], [0.30, 0.2], [0.40, 0.6], [0.42, 1.6], [0.36, 1.75], [0.47, 1.95], [0.36, 2.15], [0.40, 3], [0.50, 5], [0.46, 7], [0.30, 7.5], [0.42, 7.9], [0.30, 8.3], [0.02, 8.4]], 12), a = Math.atan2(-D.x, D.y); g.rotateZ(a).translate(S0.x, S0.y, S0.z - 0.0); bagH.add(g, (c, u, v) => { c.set('#c98d4e').lerp(C('#8a5426'), 0.5 + 0.5 * Math.sin(u * 40 + v * 9)); if (v < 0.12) c.lerp(C('#3a2010'), 0.7); if (Math.abs(v - 0.385) < 0.05 || Math.abs(v - 0.85) < 0.05) c.set('#b3131f'); }, 0, 0.5); }
    for (let i = 0; i < 4; i++) { const c0 = along(0.42 + i * 0.13); const pts: THREE.Vector3[] = []; for (let k = 0; k <= 12; k++) { const a = (k / 12) * TAU, sx = Math.cos(a) * 0.47, z = Math.sin(a) * 0.47; pts.push(V(c0.x - D.y * sx, c0.y + D.x * sx, z)); } bagH.add(wire(pts, () => 0.06, 5), '#d98a3a', 0, 0.25, 1); }
    const penM = bagH.mesh([pen]); head.add(penM);
    const stand = joint(), twigs = [0, 1, 2, 3].map(() => joint()), bagT = new Bag(), CAN = V(Math.sin(-0.98) * 15.7, -12.4, Math.cos(-0.98) * 15.7 - 4);
    bagT.add(grid(14, 6, (u, v, o) => { const a = u * TAU, r = [0.02, 1.55, 1.75, 1.2, 0.86, 0.82, 0.8][Math.round(v * 6)], y = [-0.35, -0.3, -0.05, 0.15, 0.4, 2.4, 4.6][Math.round(v * 6)]; o.set(Math.sin(a) * r * (v < 0.6 && v > 0.1 ? 1 + 0.16 * Math.sin(a * 3 + 1) : 1), y, Math.cos(a) * r); }, true), (c, _u, v) => { c.set('#d99426').lerp(C('#ffc55e'), v); }, 0, 0.45, 0, 1).add(ovalG(0.78, 0.16, 0.78, 12, 6).translate(0, 4.6, 0), '#ffd98a', 0, 0.2, 0, 1).add(wire([V(0, 4.6, 0), V(0.03, 5.0, 0), V(0.1, 5.3, 0)], () => 0.06, 5), '#2a160c', 0);
    for (const [a, L] of [[0.4, 2.6], [2.2, 1.5], [4.1, 3.2]]) bagT.add(wire([V(Math.sin(a) * 0.72, 4.65, Math.cos(a) * 0.72), V(Math.sin(a) * 0.88, 4.4, Math.cos(a) * 0.88), V(Math.sin(a) * 0.9, 4.6 - L, Math.cos(a) * 0.9)], (k) => 0.13 + 0.09 * k, 6), '#ffce74', 0, 0.35, 0, 1); // drips
    // willow with its soft grey catkins; some have opened and are yellow with pollen
    const WIL: [number, number, number, number, number, number][] = [[1, 13.0, 27, 4.5, -0.6, 6], [1, 17.0, 20, 6.0, 0.5, 5], [-1, 13.5, 28, 4.0, 0.4, 6], [-1, 17.5, 19, 5.5, -0.5, 5]];
    WIL.forEach(([s, x, L, bend, tw, m], i) => { twigs[i].position.set(s * x, -17, -9 - i); const pt = (k: number) => V(s * (bend * k * k * 0.9 + 0.5 * Math.sin(k * 5 + tw)), L * k, 1.2 * Math.sin(k * 4 + tw * 3)), pts: THREE.Vector3[] = []; for (let j = 0; j <= 12; j++) pts.push(pt(j / 12)); bagT.add(wire(pts, (k) => 0.34 - 0.22 * k, 6), (c, _u, v) => { c.set('#6a2a1a').lerp(C('#a8602c'), v); }, i + 1, 0.5);
      for (let j = 0; j < m; j++) { const k = lerp(0.42, 0.98, j / (m - 1)), side = j === m - 1 ? 0 : j % 2 ? 1 : -1, at = pt(k), dir = V(side * 0.75, 0.75, 0.25 * side).normalize(), Z = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir), open = (j + i) % 4 === 1, sz = between(0.95, 1.2);
        const kit = (g: THREE.BufferGeometry) => g.scale(sz, sz, sz).applyQuaternion(Z).translate(at.x, at.y, at.z); bagT.add(kit(ovalG(0.52, 0.98, 0.52, 10, 8).translate(0, 1.0, 0)), (c, _u, _v, _p, nn) => { c.set(open ? '#e8d878' : '#c9ccd0').lerp(C(open ? '#fff3a0' : '#ffffff'), 0.5 + 0.4 * nn.y); }, i + 1, 1, 0, 2).add(kit(ovalG(0.42, 0.42, 0.42, 8, 5).translate(0, 0.18, 0)), '#7a3a1c', i + 1, 0.4);
        if (open) for (let z = 0; z < 16; z++) { const a = z * 2.4, y = 0.35 + (z / 16) * 1.5, r = 0.62 * Math.sin((y / 2.1) * Math.PI) + 0.28, d0 = V(Math.sin(a) * r, y + 0.12, Math.cos(a) * r); bagT.add(kit(ovalG(0.13, 0.13, 0.13, 5, 4).translate(d0.x, d0.y, d0.z)), '#ffd21f', i + 1, 0.8); } } });
    const lightT = `if(vKind>1.5){ float rim=pow(1.0-abs(dot(normalize(vViewPosition),normal)),1.6); outgoingLight+=vec3(0.75,0.76,0.74)*rim*0.6; } else if(vKind>0.5) outgoingLight+=diffuseColor.rgb*vec3(0.62,0.40,0.16);`;
    const thingsM = bagT.mesh([stand, ...twigs], lightT); stand.position.copy(CAN); torso.add(thingsM);
    const flameT = canvasTexture(64, 128, (c) => { const g = c.createRadialGradient(32, 88, 2, 32, 74, 52); g.addColorStop(0, '#fffbe8'); g.addColorStop(0.35, '#ffd878'); g.addColorStop(0.7, 'rgba(255,130,24,0.55)'); g.addColorStop(1, 'rgba(255,60,0,0)'); c.fillStyle = g; c.beginPath(); c.moveTo(32, 2); c.bezierCurveTo(40, 40, 58, 62, 51, 96); c.bezierCurveTo(46, 122, 18, 122, 13, 96); c.bezierCurveTo(6, 62, 26, 44, 32, 2); c.fill(); });
    const glowS = (color: string, map: THREE.Texture) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ color, map, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); return s; };
    const flame = glowS('#ffffff', flameT), halo = glowS('#ff9a3c', softDot()), tip = glowS('#ffc26a', softDot()); flame.material.blending = THREE.NormalBlending; flame.center.set(0.5, 0.2); flame.position.copy(CAN).add(V(0.1, 5.1, 0)); halo.position.copy(flame.position).add(V(0, 1, 0)); torso.add(flame, halo); head.add(tip); tip.renderOrder = 55;

    // --- bits in the air: drops of dye, splinters of shell, stars, petals, a cross scribble, down
    const bitT = canvasTexture(384, 64, (c) => { c.clearRect(0, 0, 384, 64); c.fillStyle = '#fff'; c.beginPath(); c.moveTo(32, 5); c.bezierCurveTo(40, 26, 50, 32, 50, 43); c.arc(32, 43, 18, 0, Math.PI); c.bezierCurveTo(14, 32, 24, 26, 32, 5); c.fill(); c.fillStyle = 'rgba(120,120,120,0.6)'; c.beginPath(); c.ellipse(25, 44, 4, 8, 0.4, 0, TAU); c.fill();
      c.fillStyle = '#fff'; c.beginPath(); c.moveTo(70, 40); c.lineTo(84, 12); c.lineTo(100, 20); c.lineTo(122, 14); c.lineTo(114, 48); c.lineTo(92, 54); c.fill(); c.save(); c.translate(160, 32); for (let i = 0; i < 4; i++) { c.rotate(Math.PI / 2); c.beginPath(); c.moveTo(-4, 0); c.quadraticCurveTo(0, -8, 0, -29); c.quadraticCurveTo(0, -8, 4, 0); c.fill(); } c.restore();
      const g = c.createLinearGradient(200, 60, 250, 6); g.addColorStop(0, '#ffb6c4'); g.addColorStop(1, '#fff'); c.fillStyle = g; c.beginPath(); c.moveTo(224, 60); c.bezierCurveTo(194, 40, 200, 10, 222, 14); c.lineTo(225, 20); c.lineTo(230, 13); c.bezierCurveTo(252, 12, 252, 42, 224, 60); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 5; c.lineCap = c.lineJoin = 'round'; c.beginPath(); for (let i = 0; i < 60; i++) { const a = i * 0.42, r = 9 + 13 * Math.abs(Math.sin(i * 1.7)); c.lineTo(288 + Math.cos(a) * r * 1.2, 32 + Math.sin(a * 1.3) * r); } c.stroke();
      c.lineWidth = 1.6; for (let i = 0; i < 40; i++) { const a = (i / 39 - 0.5) * 2.1; c.beginPath(); c.moveTo(352, 58); c.quadraticCurveTo(352 + a * 6, 34, 352 + Math.sin(a) * 26, 58 - Math.cos(a * 0.8) * 50); c.stroke(); } });
    const bits = new Particles({ max: Math.round(110 * detail) + 20, map: bitT, cols: 6, fadeIn: 0.04, fadeOut: 0.3 }); air.add(bits.mesh);

    // --- the star on the cheek, drawn while you watch; warm cheeks
    const paint = new FacePaint(`uniform vec4 uStar; vec3 extra(vec3 col, vec3 skin, vec2 uv, vec4 make, vec3 n, float amount){ vec2 d=uv-uStar.xy; float r=length(d), an=fract(atan(d.x,d.y)/6.28318+1.0), here=step(r,0.108); col=mix(col,skin*(1.0-texture2D(tFx,uv).g*0.75*amount),here*step(uStar.z,an)); col+=vec3(1.0,0.6,0.2)*here*make.a*step(an,uStar.z)*exp((an-uStar.z)*14.0)*uStar.w*amount;
        vec2 a=(uv-uStar.xy)*vec2(1.0,1.15), b=vec2(1.0-uv.x-uStar.x,(uv.y-uStar.y)*1.15); float bl=exp(-dot(a,a)*70.0)+exp(-dot(b,b)*70.0); col*=mix(vec3(1.0),vec3(1.10,0.86,0.80),bl*0.75*amount*(1.0-make.a*here)); return col+vec3(0.10,0.055,0.012)*smoothstep(0.1,-0.8,n.x)*(0.3+luma(skin))*amount; }`, { uStar: { value: new THREE.Vector4(0.5, 0.5, 0, 0) } });
    const star = paint.material.uniforms.uStar.value as THREE.Vector4; { const [cx, cy] = paint.at(425), x = cx + 24, y = cy - 6, m = paint.make; star.set(x / 1024, 1 - y / 1024, 0, 0); paint.shadeTop(0.17, 0.75);
      m.save(); m.translate(x, y); m.lineJoin = 'round'; const R = 72, r = R / (2 * Math.cos(Math.PI / 8)), P = (a: number, d: number) => [Math.sin(a) * d, -Math.cos(a) * d] as const; for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4, l = P(a - Math.PI / 8, r), t = P(a, R), z = P(a + Math.PI / 8, r); for (const [u, w, col] of [[l, t, '#ffcb1f'], [t, z, '#d2152a']] as const) { m.fillStyle = col; m.beginPath(); m.moveTo(0, 0); m.lineTo(u[0], u[1]); m.lineTo(w[0], w[1]); m.fill(); } m.strokeStyle = '#fff9ea'; m.lineWidth = 5; m.beginPath(); m.moveTo(0, 0); m.lineTo(l[0], l[1]); m.lineTo(t[0], t[1]); m.lineTo(z[0], z[1]); m.closePath(); m.stroke(); m.fillStyle = i % 2 ? '#2f9a45' : '#f97c12'; const d = P(a + Math.PI / 8, R * 1.12); m.beginPath(); m.arc(d[0], d[1], 6.5, 0, TAU); m.fill(); } m.restore(); }

    const spring = new Overlay(`vec2 q=vec2(uv.x*uAspect,uv.y); vec2 s=q-vec2(uAspect*0.06,1.03); float r=length(s), an=atan(s.y,s.x); float ray=noise(vec2(an*7.0,uTime*0.10))*noise(vec2(an*15.0+4.0,uTime*0.16)); col=vec3(1.0,0.93,0.62)*(exp(-r*4.0)*0.2+smoothstep(0.12,0.7,ray)*exp(-r*2.2)*0.17);
      float edge=smoothstep(uFaceR*1.7,uFaceR*3.2,length(p)); for(int k=0;k<2;k++){ float z=k==0?4.5:7.0; vec2 g=q*z+vec2(float(k)*3.7+uTime*0.07,-uTime*0.10), i=floor(g), f=fract(g)-0.5; float h=hash21(i+float(k)*7.0); vec2 o=(vec2(hash21(i+2.0),hash21(i+5.0))-0.5)*0.5; float d=length(f-o), R=0.16+0.12*hash21(i+7.0); col+=smoothstep(R,R-0.04,d)*(0.5+0.5*smoothstep(R*0.4,R,d))*step(0.55,h)*edge*mix(vec3(0.55,0.85,0.25),vec3(1.0,0.85,0.4),hash21(i+9.0))*0.09*smoothstep(0.25,0.6,uv.y); }
      col+=vec3(1.0,0.5,0.12)*uWarm*exp(-length(p-uCan)*7.0)*0.30; a=uAmount;`, { blending: 'add', uniforms: { uWarm: { value: 0.4 }, uCan: { value: new THREE.Vector2(-0.12, -0.1) } }, head: 'uniform float uWarm; uniform vec2 uCan;' });

    // --- life
    const wob = new Wobble(1.8, 0.35, 0.8), lift = new Spring(0, 2.6, 0.3), crook = new Spring(0, 2.8, 0.28), hop = new Spring(0, 3.6, 0.3), puff = new Spring(0, 3.2, 0.3), flap = new Spring(0, 4, 0.35), flameLean = new Spring(0, 3, 0.35);
    const M = new THREE.Matrix4(), O = V(), T = V(), X = V(), Y = V(), Z = V(), want = new THREE.Quaternion(), penP = V(10, 16, 8), aim = V(), DYES = [YELLOW, ORANGE, RED, '#3a2a26'].map(C);
    let egg = 0, next = 1, was = 0, mode = 'draw', mt = 0, pass = 0, lon = -1.4, dip = 0, turn = 0, angry = 0, slip = 0, crookTo = 0, crookT = 0, held = 0, cracked = false, drops = 0, lit = 1, lastYaw = 0, tired = 0, round = 0, waveL = 0, waveR = 0, order = seed;
    const go = (m: string) => { mode = m; mt = 0; };
    const setEgg = (i: number) => { egg = i; next = (i + 1) % EGGS.length; U.uOld.value = sheet(i); U.uNew.value = sheet(next); U.uGround.value = C(EGGS[next].ground); U.uLast.value = EGGS[next].ground === BLACK ? 3 : 2; };
    const toAir = (v: THREE.Vector3, f: { quat: THREE.Quaternion }) => v.applyQuaternion(f.quat);
    return {
      head, torso, air, paint, overlays: [spring],
      grade: { exposure: 0.85, contrast: 1.08, saturation: 1.12, shadows: '#2c4228', highlights: '#ffeec0', toning: 0.13, vignette: 0.34, vignetteColor: '#3a2408', bloom: 0.12 },
      update(f, dt, t, reveal, beat) {
        const x = f.expr; if (was <= 0.001 && reveal > 0) { setEgg(order++ % EGGS.length); pass = 0; lon = -1.05; dip = turn = angry = slip = held = tired = 0; star.z = 0; cracked = false; lit = 1; go('draw'); bits.list.length = 0; crookTo = 0; penP.set(12, 18, 6); lastYaw = f.yaw; U.uShine.value = -9; go('cheek'); }
        const rising = reveal > was; was = reveal; wob.step(f, dt); U.uT.value = t; mt += dt; tired += dt;
        const shell = pop(reveal, 0, 0.24, 1.1), op = pop(reveal, 0.42, 0.44, 1.5), opened = clamp01(op), shake = reveal > 0.2 && reveal < 0.44 ? Math.sin(t * 58) * 0.06 : 0, soft = pop(reveal, 0.46, 0.4, 1.6), alive = reveal > 0.97;
        if (rising && reveal > 0.42 && !cracked) { cracked = true; for (let i = 0; i < 16; i++) { const a = Math.random() * TAU, z = Math.cos(a); toAir(O.set(Math.sin(a) * 12, -2.5, z * 12 - 3), f); bits.emit({ x: O.x, y: O.y, z: O.z, vx: Math.sin(a) * (10 + Math.random() * 14), vy: 8 + Math.random() * 18, vz: z * 8, gravity: 60, life: 0.9 + Math.random() * 0.4, s0: 0.9 + Math.random() * 1.3, s1: 0.8, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 14, tumble: 0.7, frame: i % 3 ? 1 : 5, r: 1, g: i % 3 ? 0.96 : 0.82, b: i % 3 ? 0.88 : 0.35 }); } }

        // --- dip: the baths from light to dark, then the wax melts off
        held = x.mouthOpen > 0.45 ? held + dt : 0; if (alive && dip === 0 && (f.on.mouthOpen || (held > 1.6 && mt > 1.2 && mode !== 'dip') || (mode === 'proud' && mt > 5))) { dip = 0.001; if (mode !== 'cheek') go('dip'); hop.kick(9); puff.kick(6); drops = 0; }
        if (dip > 0) { dip += dt * 1.05; const k = Math.floor(dip / 0.27); if (k > drops && drops < 4) { const c = DYES[Math.min(3, drops++)]; for (let i = 0; i < 9 * detail; i++) { const a = (Math.random() - 0.5) * 3.4; toAir(O.set(Math.sin(a) * 13.5, 7 + Math.random() * 9, Math.cos(a) * 13 - 3), f); bits.emit({ x: O.x, y: O.y, z: O.z, vx: Math.sin(a) * (8 + Math.random() * 12), vy: 10 + Math.random() * 16, vz: 4, gravity: 62, life: 0.9 + Math.random() * 0.4, s0: 0.7 + Math.random() * 1.0, s1: 0.5, frame: 0, rot: (Math.random() - 0.5) * 0.8, r: Math.sqrt(c.r), g: Math.sqrt(c.g), b: Math.sqrt(c.b) }); } hop.kick(4); }
          if (dip > 2.44) { dip = 0; setEgg(next); pass = 0; lon = -1.05; U.uShine.value = -0.6; if (mode !== 'cheek') go('heat'); hop.kick(6); for (let i = 0; i < 10 * detail; i++) { const a = (Math.random() - 0.5) * 2.6; toAir(O.set(Math.sin(a) * 13.5, 8 + Math.random() * 15, Math.cos(a) * 12), f); bits.emit({ x: O.x, y: O.y, z: O.z, vy: 1.5, life: 0.5 + Math.random() * 0.6, s0: 0.4, s1: 2.2 + Math.random(), frame: 2, rot: Math.random(), vr: 1, r: 1, g: 0.95, b: 0.7 }); } } }
        U.uDip.value = dip; U.uShine.value = U.uShine.value > 4 ? -9 : U.uShine.value + dt * 3.4;

        // --- smile: the bands turn against each other, and settle on a quarter again
        const sm = clamp01((x.smile - 0.3) * 1.8) * (alive ? 1 : 0); if (sm > 0.02) turn += sm * dt * 1.5 * (0.6 + 0.8 * beat.pulse); else { const home = Math.round(turn / Q) * Q; turn = damp(turn, home, 5, dt); if (Math.abs(turn - home) < 0.002) turn = 0; } U.uTurn.value = turn;

        // --- lid and cup
        if (f.on.nod) hop.kick(8); if (f.on.browUp) { puff.kick(9); crookT = 0; } const up = lift.step(alive ? clamp01(x.browUp * 1.1) : 0, dt), hp = hop.step(0, dt); if (x.browUp > 0.5) crookTo = (f.roll >= 0 ? -1 : 1) * 0.15; else { crookT += dt; if (crookT > 2.4) crookTo = 0; } const cr = crook.step(x.browUp > 0.5 ? crookTo * 0.4 : crookTo, dt);
        const s0 = Math.max(0.0001, shell); lid.visible = cup.visible = reveal > 0.003; lid.scale.setScalar(s0); lid.position.set(-cr * 5, lerp(-2.6, 7.4, op) + Math.max(-0.5, up) * 3.3 + 0.22 * beat.pulse * opened + hp * 0.35, -2.6); lid.rotation.set(-0.07 * opened + wob.rx * 0.18 - Math.max(0, up) * 0.10, 0, wob.rz * 0.16 + cr + shake + 0.015 * Math.sin(beat.pos * Math.PI));
        cup.scale.setScalar(s0 * lerp(1, 1.3, opened)); cup.position.set(0, lerp(-2.6, -12.9, op) - 0.12 * beat.pulse, lerp(-2.6, -4, opened)); cup.rotation.set(0.05 * opened, 0, shake + 0.012 * Math.sin(beat.pos * Math.PI + 1));
        const pf = puff.step(x.browUp * 0.7, dt); DU.uPuff.value = Math.max(-0.3, pf) + 0.12 * beat.pulse; const sf = Math.max(0.0001, soft); cap.visible = hairM.visible = nest.visible = reveal > 0.44; cap.scale.setScalar(lerp(0.9, 1, clamp01(sf))); hairM.scale.setScalar(lerp(0.85, 1, sf)); hairM.position.y = 0.4 * Math.max(0, up); const nf = Math.min(1, sf); nest.scale.setScalar(nf); nest.position.y = -13 * (1 - nf) + 1.2 * Math.max(0, sf - 1) * 6;
        // --- wings: on the beat; a wink waves with that side
        waveL = damp(waveL, x.blinkL > 0.6 && x.wink > 0.4 ? 1 : 0, 6, dt); waveR = damp(waveR, x.blinkR > 0.6 && x.wink > 0.4 ? 1 : 0, 6, dt); const fl = flap.step(beat.phase < 0.4 ? 1 : 0, dt), pw = pop(reveal, 0.62, 0.36, 1.8), excited = clamp01(x.browUp + x.mouthOpen * 0.8);
        wings.forEach((g, i) => { const wv = i ? waveR : waveL; g.scale.setScalar(pw); g.visible = reveal > 0.6; g.rotation.set(0.1, -0.35, lerp(-0.55 + 0.75 * fl + 0.35 * excited * Math.sin(t * 34), 0.85 + 0.4 * Math.sin(t * 15), wv)); });

        // --- candle and willow
        lit = damp(lit, x.kiss > 0.45 ? 0.12 : 1, x.kiss > 0.45 ? 9 : 3, dt); const heat = dip > 1.5 ? 1 : 0, fk = (1 + 0.10 * Math.sin(t * 17) + 0.07 * Math.sin(t * 29) + 0.2 * beat.pulse) * (1 + 0.8 * heat) * lit, pc = pop(reveal, 0.66, 0.3), ln = flameLean.step(clamp01(x.kiss) * -0.9 - wob.rz * 0.8, dt); stand.scale.setScalar(pc); flame.material.rotation = -ln; flame.scale.set(2.0 * (0.6 + 0.4 * fk) * pc, 3.9 * fk * pc, 1); flame.visible = halo.visible = reveal > 0.66; halo.scale.setScalar((9 + 5 * fk) * pc); halo.material.opacity = 0.34 * fk;
        twigs.forEach((j, i) => { const s = WIL[i][0], k = pop(reveal, 0.5 + i * 0.06, 0.4, 1.3); j.scale.setScalar(k); j.rotation.set(wob.rx * 0.2, 0, wob.rz * 0.3 + 0.03 * Math.sin(t * 1.1 + i * 2) + 0.03 * s * Math.sin(beat.pos * Math.PI + i)); }); thingsM.visible = reveal > 0.5; stand.updateMatrixWorld(); twigs.forEach((j) => j.updateMatrixWorld());
        const ou = spring.material.uniforms; ou.uWarm.value = 0.5 * fk + 0.8 * heat; ou.uCan.value.set(-0.13, -0.05);

        // --- the kistka
        const jerk = Math.abs(f.yaw - lastYaw) / Math.max(dt, 0.005) * 7 + f.vel.length(); lastYaw = f.yaw; angry = Math.max(0, angry - dt); slip = damp(slip, angry > 0 ? 1 : 0, angry > 0 ? 20 : 4, dt);
        if (alive && mode === 'draw' && jerk > 26 && angry <= 0 && tired > 1.6) { angry = 0.75; tired = 0; U.uSlip.value.x = lon - 0.1; toAir(O.copy(penP).add(T.set(3, 5, 1)), f); bits.emit({ x: O.x, y: O.y, z: O.z, vy: 3, life: 0.65, s0: 1.6, s1: 2.6, frame: 4, vr: 2, r: 0.35, g: 0.17, b: 0.1 }); }
        U.uSlip.value.y = slip; let rate = 9; lid.updateMatrix(); const E = EGGS[egg], onShell = (a: number, s: number, o: number) => { onEgg(a, s, o, T, Z); T.applyMatrix4(lid.matrix); Z.transformDirection(lid.matrix); };
        if (mode === 'draw') { const still = angry > 0 || sm > 0.3; if (!still && alive) lon += dt * (pass ? 1.3 : 1.05) * (0.75 + 0.5 * beat.pulse); const w = Math.cos(((lon / Q + 0.5) * E.n) * TAU) * E.amp; onShell(lon, mid - (pass ? Math.sign(w) * E.amp * 0.8 : w), 0.08 + (pass ? 0.9 * Math.abs(Math.sin(((lon / Q + 0.5) * E.n) * TAU)) : 0) + (still ? 1.6 : 0)); rate = still ? 9 : lon < -0.95 ? 16 : 34; if (round > 0) { round -= dt; T.set(10.5, 13.5, 9); rate = 14; lon = -1.05; } if (lon > 1.25) { pass++; lon = pass < 3 ? -1.05 : 1.4; go(star.z < 1 ? 'cheek' : pass < 3 ? 'heat' : 'proud'); } }
        else if (mode === 'heat') { M.copy(f.matrix).invert().multiply(torso.matrixWorld); T.copy(flame.position).add(O.set(0, 1.4, 0.6)).applyMatrix4(M); if (T.length() > 40) T.set(-12, -6, 6); if (mt < 0.35) T.set(-15.5, 10, 8); Z.set(-0.1, 0.9, 0.4); if (mt > 1.05) go('draw'); }
        else if (mode === 'cheek') { mark(f, T, 425); const a = star.z * TAU, r = 0.95 + 0.2 * Math.cos(a * 8); T.x += 0.35 + Math.sin(a) * r; T.y += 0.1 + Math.cos(a) * r; T.z += 0.25; Z.set(0.45, 0.25, 0.85); if (mt < 0.9 && !alive) mt = 0; if (mt > 0.3) star.z = Math.min(1, star.z + dt / 1.35); rate = mt > 0.3 ? 30 : 11; if (star.z >= 1) { go(dip > 0 ? 'dip' : 'draw'); round = 0.3; hop.kick(3); } }
        else { onShell(0.85, mid - 5, mode === 'dip' ? 3.4 : 3); T.y += 0.6 * Math.sin(t * 2.2); }
        star.w = mode === 'cheek' ? 1 : damp(star.w, 0, 3, dt); U.uPen.value.set(lon, pass, mode === 'draw' ? 1 : damp(U.uPen.value.z, 0, 2, dt), 0);
        // it flies in an arc, a little late, and shakes when it is cross
        aim.copy(T); const far = penP.distanceTo(aim); aim.addScaledVector(Z, Math.min(4, Math.max(0, far - 0.8) * 0.45)); penP.lerp(aim, 1 - Math.exp(-rate * dt)); const pp = pop(reveal, 0.72, 0.28, 1.6), a2 = angry > 0 ? 1 : 0;
        Y.copy(Z).multiplyScalar(0.72).add(O.set(-0.15, 0.55, 0.12)).normalize(); X.set(0.93, mode === 'cheek' ? -0.38 : 0.30, 0.28); X.addScaledVector(Y, -X.dot(Y)).normalize(); Z.crossVectors(X, Y); M.makeBasis(X, Y, Z); want.setFromRotationMatrix(M); pen.quaternion.slerp(want, 1 - Math.exp(-10 * dt)); pen.position.copy(penP).addScaledVector(Y, 0.02); pen.scale.setScalar(pp * 1.3); penM.visible = reveal > 0.72;
        if (a2) { pen.position.x += Math.sin(t * 70) * 0.22; pen.position.y += Math.cos(t * 83) * 0.18; } if (mode === 'proud' || mode === 'dip') { want.setFromAxisAngle(O.set(0, 0, 1), 0.22 * Math.sin(t * (mode === 'dip' ? 9 : 3))); pen.quaternion.premultiply(want); } pen.updateMatrixWorld();
        const glow = (mode === 'draw' || mode === 'cheek' ? 1 : mode === 'heat' ? clamp01(mt * 2) : 0.25) * (reveal > 0.9 ? 1 : 0); tip.visible = glow > 0.02; tip.position.copy(penP).add(O.set(0, 0, 0.4)); tip.scale.setScalar(2.6 + 0.9 * beat.pulse); tip.material.opacity = 0.85 * glow;

        // --- air
        bits.stream((2.2 + 3 * excited) * detail * (alive ? 1 : 0), dt, () => { const d = Math.random() < 0.35 + 0.5 * x.browUp; return { x: (Math.random() - 0.5) * 40, y: d ? -8 + Math.random() * 14 : 16 + Math.random() * 8, z: -6 - Math.random() * 12 + (Math.random() < 0.15 ? 18 : 0), vx: -1 - Math.random() * 2, vy: d ? 2 + Math.random() * 2 : -3 - Math.random() * 2, life: 4 + Math.random() * 2, s0: 0.9 + Math.random() * 0.8, s1: 1.1, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 2, sway: 3, tumble: d ? 0.3 : 0.6, frame: d ? 5 : 3, r: 1, g: d ? 0.86 : 0.95, b: d ? 0.42 : 0.96, a: 0.95 }; });
        bits.opacity = reveal; bits.update(dt);
      },
      dispose() { for (const g of [head, torso, air]) g.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); if (m.material) for (const a of [m.material].flat()) a.dispose(); }); for (const x of [poreT, downT, flameT, bitT]) x.dispose(); bits.dispose(); paint.dispose(); spring.dispose(); },
    };
  },
};
export default def;
