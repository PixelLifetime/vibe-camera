// Which vibe fits this face right now? Only what the face is doing and what the room looks like count.
// Nothing here guesses who someone is or anything about their body, sex, age or skin: the room is measured outside
// the faces, and every expression is measured against that person's own resting face.
import type { Expr } from './core/types.ts';
import type { LiveFace } from './core/faces.ts';

/** The room around the people, 0..1 each; 0.5 where nothing can be said. */
export interface RoomTraits { bright: number; warm: number; colour: number; contrast: number }
export const PLAIN_ROOM: RoomTraits = { bright: 0.5, warm: 0.5, colour: 0.3, contrast: 0.4 };

const S = 32;
let cv: CanvasRenderingContext2D | null = null;
const pad = () => (cv ??= Object.assign(document.createElement('canvas'), { width: S, height: S }).getContext('2d', { willReadFrequently: true })!);

/** Looks at the picture without the people: heads, hair, necks and the bodies below them are left out. */
export function readRoom(src: CanvasImageSource, faces: { cx: number; cy: number; size: number }[], aspect: number, mirror: boolean): RoomTraits {
  const c = pad(); c.drawImage(src, 0, 0, S, S);
  const d = c.getImageData(0, 0, S, S).data;
  let n = 0, l1 = 0, l2 = 0, r = 0, b = 0, sat = 0;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = (mirror ? S - 0.5 - x : x + 0.5) / S, v = (y + 0.5) / S;
    let person = false;
    for (const f of faces) {
      const dx = (u - f.cx) / f.size, dy = (v - f.cy) / (f.size * aspect);
      if (dx * dx + (dy < 0 ? dy * dy * 0.7 : dy * dy) < 1.1 || (dy > 0.6 && Math.abs(dx) < 1.7)) { person = true; break; }
    }
    if (person) continue;
    const o = (y * S + x) * 4, R = d[o] / 255, G = d[o + 1] / 255, B = d[o + 2] / 255, l = 0.3 * R + 0.59 * G + 0.11 * B;
    n++; l1 += l; l2 += l * l; r += R; b += B; sat += Math.max(R, G, B) - Math.min(R, G, B);
  }
  if (n < S * S * 0.12) return PLAIN_ROOM;
  const m = l1 / n;
  return { bright: clamp(m * 1.25), warm: clamp(0.5 + ((r - b) / n) * 1.8), colour: clamp((sat / n) * 2.8), contrast: clamp(Math.sqrt(Math.max(0, l2 / n - m * m)) * 3.4) };
}
/** A soft hint of glasses: the bridge makes a strong small edge between the eyes. Compared with the same person's forehead. */
export function readGlasses(src: CanvasImageSource, f: LiveFace, w: number, h: number, mirror: boolean): number {
  const c = pad(), sw = f.size * w * 0.2, sh = sw * 0.75;
  const edges = (cy: number) => {
    const cx = (mirror ? 1 - f.cx : f.cx) + (mirror ? 1 : -1) * Math.sin(f.yaw) * -f.size * 0.35;
    c.drawImage(src, cx * w - sw / 2, cy * h - sh / 2, sw, sh, 0, 0, 16, 12);
    const d = c.getImageData(0, 0, 16, 12).data; let e = 0, m = 0;
    const L = (x: number, y: number) => { const o = (y * 16 + x) * 4; return 0.3 * d[o] + 0.59 * d[o + 1] + 0.11 * d[o + 2]; };
    for (let y = 0; y < 11; y++) for (let x = 0; x < 16; x++) { e += Math.abs(L(x, y + 1) - L(x, y)); m += L(x, y); }
    return e / (m + 200);
  };
  const eyeY = f.cy - f.size * (w / h) * 0.13;
  return clamp((edges(eyeY) / (edges(eyeY - f.size * (w / h) * 0.3) + 0.012) - 2.4) / 4);
}

/** Everything a vibe can ask about, 0..1. */
export type Trait = keyof Expr | 'calm' | 'tilt' | 'turn' | 'chinUp' | 'chinDown' | 'energy' | 'still' | 'dark' | 'bright' | 'warm' | 'cold' | 'colour' | 'grey' | 'contrast' | 'glasses' | 'crowd' | 'newYear';
export type Traits = Record<Trait, number>;

/** Collects a face over the look-over: half the average, half the strongest moment, so a quick grin counts. */
export class Impression {
  private sum: Partial<Record<keyof Expr, number>> = {};
  private max: Partial<Record<keyof Expr, number>> = {};
  private pose = { roll: 0, yaw: 0, pitch: 0, energy: 0 };
  private w = 0;
  glasses = 0;
  add(f: LiveFace, dt: number) {
    this.w += dt;
    for (const k in f.expr) { const key = k as keyof Expr, v = f.expr[key]; this.sum[key] = (this.sum[key] ?? 0) + v * dt; this.max[key] = Math.max(this.max[key] ?? 0, v); }
    this.pose.roll += f.roll * dt; this.pose.yaw += f.yaw * dt; this.pose.pitch += f.pitch * dt; this.pose.energy += f.energy * dt;
  }
  get seconds() { return this.w; }
  traits(room: RoomTraits, people: number, now = new Date()): Traits {
    const w = Math.max(this.w, 1e-3), t = {} as Traits;
    let peak = 0;
    for (const k in this.sum) {
      const key = k as keyof Expr, v = 0.5 * (this.sum[key]! / w) + 0.5 * this.max[key]!;
      t[key] = v;
      if (!key.startsWith('blink')) peak = Math.max(peak, v);
    }
    const p = this.pose, roll = p.roll / w, yaw = p.yaw / w, pitch = p.pitch / w;
    t.calm = 1 - clamp(peak * 1.5);
    t.tilt = clamp((Math.abs(roll) - 0.08) / 0.25); t.turn = clamp((Math.abs(yaw) - 0.15) / 0.45);
    t.chinUp = clamp((-pitch - 0.08) / 0.25); t.chinDown = clamp((pitch - 0.12) / 0.3);
    // Seen from the side, one half of the face reads stronger; that is no raised brow and no wink.
    t.browSkew *= 1 - 0.8 * t.turn; t.wink *= 1 - 0.5 * t.turn;
    // Half-shut lids without a frown or a grin read as sleepy; narrowed eyes under lowered brows as a squint.
    const lids = Math.min(this.sum.blinkL ?? 0, this.sum.blinkR ?? 0) / w;
    t.sleepy = Math.max(t.sleepy, clamp((lids - 0.1) / 0.28) * (1 - t.browDown) * (1 - t.smile) * (1 - t.kiss) * (1 - t.wink));
    t.squint *= (0.35 + 0.65 * t.browDown) * (1 - 0.8 * t.sleepy);
    t.energy = clamp(p.energy / w); t.still = 1 - t.energy;
    t.bright = clamp((room.bright - 0.5) * 2); t.dark = clamp((0.42 - room.bright) * 2.6);
    t.warm = clamp((room.warm - 0.56) * 4); t.cold = clamp((0.46 - room.warm) * 4);
    t.colour = room.colour; t.grey = 1 - clamp(room.colour * 2); t.contrast = room.contrast;
    t.glasses = this.glasses; t.crowd = clamp((people - 1) / 2);
    const mo = now.getMonth(), da = now.getDate();
    t.newYear = (mo === 11 && da >= 27) || (mo === 0 && da <= 2) ? 1 : 0;
    return t;
  }
}

/**
 * The matchmaker's table: how much each trait pulls towards a vibe. Expressions pull hardest (up to about 1),
 * the room only nudges (about 0.25), and `calm` gives a resting face its own shortlist.
 */
export const TASTE: Record<string, Partial<Record<Trait, number>>> = {
  count: { browDown: 0.7, frown: 0.5, chinDown: 0.25, sneer: 0.4, turn: 0.12, dark: 0.25, calm: 0.34, smile: -0.2 },
  hero: { browDown: 0.68, mouthOpen: 0.5, browUp: 0.12, eyesWide: 0.25, energy: 0.45, calm: 0.22, sleepy: -0.4 },
  starlight: { smile: 0.6, eyesWide: 0.45, browUp: 0.42, kiss: 0.5, tilt: 0.25, bright: 0.12, calm: 0.26, browDown: -0.4 },
  frost: { calm: 0.37, sleepy: 0.55, frown: 0.45, cold: 0.25, bright: 0.08, chinUp: 0.3, kiss: 0.2 },
  mirrorball: { smile: 0.72, energy: 0.5, wink: 0.4, colour: 0.15, crowd: 0.2, calm: 0.2, frown: -0.3 },
  neon: { calm: 0.36, sleepy: 0.5, glasses: 0.25, dark: 0.2, turn: 0.22, squint: 0.4 },
  dream: { sleepy: 1.1, calm: 0.28, dark: 0.1, mouthOpen: 0.1, eyesWide: -0.4, energy: -0.3 },
  parrot: { wink: 1.1, smile: 0.5, tilt: 0.4, browSkew: 0.35, calm: 0.28, sneer: 0.3 },
  noon: { squint: 0.55, browDown: 0.35, chinDown: 0.2, warm: 0.15, calm: 0.34, mouthOpen: -0.2 },
  noir: { browSkew: 0.7, wink: 0.6, browDown: 0.35, turn: 0.35, grey: 0.12, dark: 0.15, calm: 0.33, smile: -0.25 },
  vinok: { smile: 0.72, wink: 0.35, bright: 0.12, warm: 0.1, tilt: 0.2, calm: 0.34, browDown: -0.4 },
  dragon: { mouthOpen: 0.78, browDown: 0.6, sneer: 0.6, frown: 0.2, energy: 0.2, calm: 0.22 },
  orbit: { browUp: 0.55, eyesWide: 0.4, mouthOpen: 0.25, cold: 0.1, calm: 0.34, browDown: -0.3 },
  wig: { chinUp: 0.8, kiss: 0.78, browUp: 0.3, sleepy: 0.3, calm: 0.35 },
  countdown: { smile: 0.62, mouthOpen: 0.55, browUp: 0.12, kiss: 0.3, crowd: 0.25, newYear: 0.15, energy: 0.2, calm: 0.25 },
  duck: { kiss: 0.88, cheekPuff: 0.9, smile: 0.25, browUp: 0.12, tilt: 0.12, calm: 0.33 },
  mitten: { eyesWide: 0.35, smile: 0.4, cheekPuff: 0.45, mouthOpen: 0.35, cold: 0.15, calm: 0.32 },
  babusia: { frown: 0.6, cheekPuff: 0.5, sleepy: 0.25, cold: 0.18, chinDown: 0.2, calm: 0.34 },
  marshrutka: { squint: 0.45, browDown: 0.4, frown: 0.3, turn: 0.25, grey: 0.12, calm: 0.34 },
  kozak: { browDown: 0.5, sneer: 0.45, browSkew: 0.4, squint: 0.25, chinUp: 0.2, calm: 0.33 },
  mavka: { tilt: 0.45, sleepy: 0.35, smile: 0.3, bright: 0.1, still: 0.08, calm: 0.36 },
  kupala: { wink: 0.6, eyesWide: 0.4, dark: 0.28, browUp: 0.3, calm: 0.31 },
  pysanka: { browUp: 0.5, smile: 0.4, mouthOpen: 0.3, colour: 0.15, chinUp: 0.2, calm: 0.32 },
  zirka: { mouthOpen: 0.7, chinUp: 0.35, smile: 0.35, newYear: 0.15, calm: 0.28 },
  vertep: { browSkew: 0.55, browUp: 0.35, frown: 0.3, turn: 0.25, contrast: 0.1, calm: 0.32 },
  korovai: { kiss: 0.8, smile: 0.4, tilt: 0.2, warm: 0.14, calm: 0.32 },
  koza: { mouthOpen: 0.55, smile: 0.45, energy: 0.35, sneer: 0.25, newYear: 0.12, calm: 0.26 },
  trembita: { kiss: 0.6, cheekPuff: 0.7, chinUp: 0.35, mouthOpen: 0.3, cold: 0.1, calm: 0.32 },
  varenyky: { mouthOpen: 0.8, smile: 0.35, browUp: 0.25, warm: 0.12, calm: 0.28 },
  khata: { smile: 0.45, tilt: 0.3, browUp: 0.3, bright: 0.15, calm: 0.36, frown: -0.2 },
  cat: { sleepy: 0.7, calm: 0.36, tilt: 0.3, wink: 0.35, squint: 0.2, mouthOpen: 0.15 },
  octopus: { browSkew: 0.7, eyesWide: 0.45, browUp: 0.35, tilt: 0.2, calm: 0.3 },
  hen: { eyesWide: 0.65, browUp: 0.5, mouthOpen: 0.35, turn: 0.15, calm: 0.3 },
  sloth: { sleepy: 0.9, smile: 0.25, calm: 0.36, still: 0.1, tilt: 0.2, energy: -0.3 },
  hive: { smile: 0.45, kiss: 0.45, cheekPuff: 0.35, warm: 0.12, browUp: 0.2, calm: 0.32 },
  cauldron: { sneer: 0.6, browDown: 0.35, eyesWide: 0.4, dark: 0.22, mouthOpen: 0.25, calm: 0.3 },
  knight: { browDown: 0.6, chinDown: 0.3, chinUp: 0.25, squint: 0.3, grey: 0.1, calm: 0.33 },
  pharaoh: { chinUp: 0.65, calm: 0.36, browSkew: 0.4, warm: 0.12, squint: 0.3, turn: 0.15 },
  robot: { eyesWide: 0.45, calm: 0.34, mouthOpen: 0.35, turn: 0.2, browUp: 0.25, grey: 0.1 },
  pixel: { smile: 0.5, browDown: 0.35, eyesWide: 0.35, glasses: 0.12, energy: 0.3, calm: 0.3 },
  buffer: { sleepy: 0.55, browSkew: 0.55, calm: 0.36, glasses: 0.15, frown: 0.25, chinDown: 0.15 },
  ufo: { eyesWide: 0.7, browUp: 0.5, mouthOpen: 0.45, chinUp: 0.3, dark: 0.18, calm: 0.26 },
  sushi: { squint: 0.4, kiss: 0.35, smile: 0.35, cheekPuff: 0.4, calm: 0.34, tilt: 0.12 },
  cloud: { frown: 0.95, browDown: 0.4, sleepy: 0.3, grey: 0.15, cold: 0.12, calm: 0.33 },
  balloon: { cheekPuff: 1.0, kiss: 0.7, browUp: 0.2, colour: 0.12, calm: 0.28 },
  opera: { mouthOpen: 0.85, browUp: 0.4, chinUp: 0.35, contrast: 0.12, calm: 0.26 },
  carnival: { smile: 0.65, energy: 0.5, mouthOpen: 0.25, colour: 0.18, wink: 0.25, calm: 0.22 },
  tree: { smile: 0.5, tilt: 0.45, browUp: 0.25, newYear: 0.18, still: 0.06, calm: 0.32 },
  unicorn: { smile: 0.55, mouthOpen: 0.5, eyesWide: 0.3, bright: 0.12, kiss: 0.25, calm: 0.25, browDown: -0.3 },
  advice: { browSkew: 0.65, sneer: 0.45, wink: 0.5, turn: 0.2, frown: 0.2, calm: 0.32 },
};
/** Expressions strong enough to swap a settled vibe for. */
const LOUD: (keyof Expr)[] = ['smile', 'mouthOpen', 'browUp', 'browDown', 'browSkew', 'squint', 'eyesWide', 'sleepy', 'wink', 'kiss', 'cheekPuff', 'frown', 'sneer'];

export interface Score { id: string; fit: number; total: number }
/** Luck for each vibe, 0..1. Drawn once per choice, so that the likely winner can be made ready ahead of time. */
export type Luck = (id: string) => number;
export function drawLuck(random = Math.random): Luck { const m = new Map<string, number>(); return (id) => { let v = m.get(id); if (v === undefined) m.set(id, (v = random())); return v; }; }

const KEPT = 'seen-this-run', RUN = 30 * 60_000;
/**
 * Finds the vibe for a face, and keeps the evening varied: a vibe that was seen in this run of the app comes back by
 * itself only when all the others have been seen too. Then a new round begins, and the last ones shown wait a little longer.
 */
export class Matchmaker {
  private seen = new Set<string>();
  /** Everything shown in this run, latest first. */
  private order: string[] = [];
  /** @param store keeps the round when the page has to load again; it forgets when the app is closed. */
  constructor(public ids: string[], private store: Pick<Storage, 'getItem' | 'setItem'> | null = null) {
    try { const k = JSON.parse(store?.getItem(KEPT) ?? 'null'); if (k && Date.now() - k.at < RUN) { this.seen = new Set(k.seen); this.order = k.order; } } catch { /* start fresh */ }
  }
  /** How many are still to come in this round. */
  get left() { return this.ids.filter((id) => !this.seen.has(id)).length; }
  isNew(id: string) { return !this.seen.has(id); }
  fit(id: string, t: Traits) {
    let s = 0; const w = TASTE[id] ?? { calm: 0.25 };
    for (const k in w) s += (w as Record<string, number>)[k] * (t as Record<string, number>)[k];
    return s;
  }
  /** The vibes to choose from now. `taken`: worn by others in view; `not`: the one to get away from. */
  pool(taken: string[] = [], not?: string): string[] {
    const rest = this.order.slice(0, Math.min(10, Math.floor(this.ids.length / 4)));
    const free = this.ids.filter((id) => !taken.includes(id) && id !== not), fresh = free.filter((id) => !rest.includes(id));
    for (const p of [fresh.filter((id) => !this.seen.has(id)), free.filter((id) => !this.seen.has(id)), fresh, free, this.ids]) if (p.length) return p;
    return [];
  }
  /**
   * Best first, only from the pool. The dozen that suit the face best (fewer near the end of a round) go first, and among
   * those it is mostly luck, so the same smile doesn't always get the same few vibes.
   */
  rank(t: Traits, taken: string[] = [], not?: string, luck: Luck = drawLuck()): Score[] {
    const list = this.pool(taken, not).map((id) => ({ id, fit: this.fit(id, t), total: 0 })).sort((a, b) => b.fit - a.fit);
    const some = Math.min(list.length, Math.max(4, Math.ceil(list.length * 0.3))), low = list[some - 1]?.fit ?? 0;
    list.forEach((s, i) => { s.total = luck(s.id) + (i < some ? Math.min(0.3, 0.5 * (s.fit - low)) : s.fit - low - 1); });
    return list.sort((a, b) => b.total - a.total);
  }
  /** Someone wears it now, picked by the app or by hand. */
  shown(id: string) {
    this.order = [id, ...this.order.filter((x) => x !== id)]; this.seen.add(id);
    if (this.ids.every((x) => this.seen.has(x))) this.seen.clear();
    try { this.store?.setItem(KEPT, JSON.stringify({ at: Date.now(), seen: [...this.seen], order: this.order })); } catch { /* private mode */ }
  }
  /** The strongest clear expression right now, or null. */
  loud(e: Expr): keyof Expr | null {
    let best: keyof Expr | null = null, v = 0.62;
    for (const k of LOUD) if (e[k] > v) { v = e[k]; best = k; }
    return best;
  }
}
const clamp = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
