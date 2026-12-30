// Runs the show: looks each person over, reveals a vibe, holds it, and moves the spotlight.
import type { FaceBook, LiveFace } from './core/faces.ts';
import type { Rig, Stage } from './core/stage.ts';
import type { Beat } from './core/types.ts';
import { drawLuck, Impression, Matchmaker, PLAIN_ROOM, type Luck, type RoomTraits, type Score, type Traits } from './match.ts';
import type { Player } from './music/player.ts';
import { VIBES, type Wardrobe } from './wardrobe.ts';

export interface Person {
  face: LiveFace; rig: Rig;
  state: 'look' | 'dress' | 'show';
  /** Seconds in this state. */
  t: number;
  vibe: string | null;
  /** The one that is leaving while the next is chosen; goes back to the wardrobe. */
  old: string | null;
  mood: Impression;
  /** Chosen by hand: stays until someone asks for another. */
  pinned: boolean;
  /** What the face did when the vibe was chosen, and how long something else has been held. */
  because: string | null; other: string | null; held: number;
  /** Name shown while the names spin. */
  spin: string; spinT: number;
  look: number; next: string | null; gone: boolean;
  /** Luck for this person's coming choice, and what was made ready for it. */
  luck: Luck; early: Set<string>;
}
const LOOK_FIRST = 1.15, LOOK_AGAIN = 0.75, HOLD = 12, HELD = 0.8, TIRED = 40;

export class Director {
  people: Person[] = [];
  lead: Person | null = null;
  room: RoomTraits = PLAIN_ROOM;
  match: Matchmaker;
  scores: Score[] = []; traits: Traits | null = null;
  onReveal: (p: Person, isLead: boolean) => void = () => {};
  /** For the glasses hint; filled in by the app, which has the video. */
  readGlasses: (f: LiveFace) => number = () => 0;
  private idleT = 0;
  constructor(private stage: Stage, private book: FaceBook, private player: Player, private wardrobe: Wardrobe) {
    let store: Storage | null = null; try { store = sessionStorage; } catch { /* blocked */ }
    this.match = new Matchmaker([...VIBES], store);
    book.onNew = (f) => this.enter(f);
    book.onGone = (f) => this.exit(f);
  }
  private enter(f: LiveFace) {
    this.people.push({ face: f, rig: this.stage.addRig(f), state: 'look', t: 0, vibe: null, old: null, mood: new Impression(), pinned: false, because: null, other: null, held: 0, spin: this.any(), spinT: 0, look: LOOK_FIRST, next: null, gone: false, luck: drawLuck(), early: new Set() });
  }
  private exit(f: LiveFace) {
    const p = this.people.find((x) => x.face === f); if (!p) return;
    p.gone = true; this.undress(p); this.stage.removeRig(p.rig);
    this.people = this.people.filter((x) => x !== p); if (this.lead === p) this.lead = null;
  }
  private undress(p: Person) {
    const inst = p.rig.inst, id = p.old ?? p.vibe; p.rig.clearVibe(); p.old = null;
    if (inst && id) this.wardrobe.give(id, inst);
  }
  private any() { return VIBES[Math.floor(Math.random() * VIBES.length)] ?? ''; }

  /** Someone else, please: for one person, or for the one in the spotlight. */
  reroll(p: Person | null = this.lead, choice: string | null = null) {
    if (!p || p.state === 'dress' || (p.state === 'look' && p.t < 0.3)) return false;
    if (choice && choice === p.vibe && p.state === 'show') { p.pinned = true; return true; }
    if (p.state === 'show') { p.old = p.vibe; p.rig.leaving = true; }
    p.vibe = null; p.state = 'look'; p.t = 0; p.early.clear(); p.mood = new Impression(); p.next = choice; p.look = choice ? 0.4 : LOOK_AGAIN;
    if (choice) void this.wardrobe.ready(choice);
    if (p === this.lead) this.player.sweep(true);
    return true;
  }
  /** Back to surprises. */
  free() { for (const p of this.people) p.pinned = false; }
  /** Who is at this place of the screen (0..1, y down)? */
  at(x: number, y: number): Person | null {
    let best: Person | null = null, bd = 1;
    for (const p of this.people) {
      const [cx, cy] = this.stage.toCanvas(p.face.cx, p.face.cy), [rx] = this.stage.toCanvas(p.face.cx + p.face.size / 2, 0), w = Math.max(0.09, (rx - cx) * 1.5);
      const asp = this.stage.renderer.domElement.width / this.stage.renderer.domElement.height, d = Math.hypot((x - cx) / w, (y - cy) / (w * asp * 1.35));
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  }

  update(dt: number) {
    this.spotlight();
    const n = this.people.length;
    // The one in the spotlight goes first when several people wait for their vibe.
    for (const p of [...this.people].sort((a, b) => Number(b === this.lead) - Number(a === this.lead))) {
      p.t += dt;
      if (p.old && p.rig.reveal <= 0) this.undress(p);
      if (p.state === 'look') this.lookOver(p, dt, n);
      else if (p.state === 'show') this.hold(p, dt);
    }
    this.stage.lead = this.lead?.rig ?? null;
    // Get the next likely vibes ready while nothing else is going on. The luck is drawn already, so these seldom change.
    this.idleT += dt;
    if (this.idleT > 1.2 && this.lead?.state === 'show' && this.lead.t > 2) {
      this.idleT = 0;
      const likely = this.rank(this.lead, n).slice(0, 2);
      const go = likely.find((s) => !this.wardrobe.has(s.id) && !this.wardrobe.broken.has(s.id));
      if (go) void this.wardrobe.ready(go.id); else void this.player.prepare(likely.map((s) => s.id));
    }
  }
  /** The largest face leads, but hands over only to a clearly larger one. */
  private spotlight() {
    const seen = this.people.filter((p) => p.face.gone < 0.5);
    if (!seen.length) return;
    const big = seen.reduce((a, b) => (b.face.size > a.face.size ? b : a));
    const l = this.lead;
    if (l && seen.includes(l) && big.face.size < l.face.size * 1.35) return;
    if (l === big) return;
    this.lead = big;
    if (big.state === 'show' && big.vibe) void this.player.play(big.vibe, false);
  }
  private lookOver(p: Person, dt: number, n: number) {
    if (p.face.gone < 0.1) p.mood.add(p.face, dt);
    // The names spin: fast at first, then slower.
    p.spinT -= dt;
    if (p.spinT <= 0) { p.spinT = 0.055 + 0.13 * Math.min(1, p.t / p.look) ** 2; let s = this.any(); if (s === p.spin) s = this.any(); p.spin = s; if (p === this.lead) this.player.tick(Math.min(1, p.t / p.look)); }
    if (!p.next && p.mood.seconds > 0.3) {
      if (!p.mood.glasses) p.mood.glasses = this.readGlasses(p.face) || 1e-6;
      // Two guesses at most: each one is built after the other, and the real choice would have to wait for them.
      if (p.t < p.look * 0.7 && p.early.size < 2) { const id = this.rank(p, n)[0]?.id; if (id && !p.early.has(id)) { p.early.add(id); void this.wardrobe.ready(id); if (p === this.lead) void this.player.prepare([id]); } }
    }
    if (p.t < p.look || p.face.gone > 0.2 || p.old) return;
    const list = p.next ? [{ id: p.next, fit: 0, total: 0 }] : this.rank(p, n);
    if (!list.length) return;
    let pick = list[0];
    // Between two close ones, take the one that is ready to wear.
    if (!p.next) pick = list.slice(0, 3).find((s) => this.wardrobe.has(s.id) && s.total > list[0].total - 0.1) ?? pick;
    void this.dress(p, pick.id, !!p.next);
  }
  private rank(p: Person, n: number) {
    const t = p.mood.traits(this.room, n), taken = this.people.filter((q) => q !== p && q.vibe).map((q) => q.vibe!);
    this.match.ids = VIBES.filter((id) => !this.wardrobe.broken.has(id));
    const r = this.match.rank(t, [...taken, ...(p.vibe ? [p.vibe] : [])], this.last.get(p), p.luck); if (p === this.lead || !this.traits) { this.traits = t; this.scores = r; }
    return r;
  }
  private last = new WeakMap<Person, string>();
  private async dress(p: Person, id: string, pinned: boolean) {
    p.state = 'dress'; p.t = 0; p.vibe = id; p.spin = id;
    const inst = await this.wardrobe.take(id);
    if (!inst) { p.state = 'look'; p.vibe = null; p.next = null; p.t = 0; return; }
    if (p.gone) { this.wardrobe.give(id, inst); return; }
    p.rig.setVibe(inst); p.state = 'show'; p.t = 0; p.pinned = pinned; p.next = null; p.spin = id; p.held = 0; p.other = null;
    p.because = this.match.loud(p.face.expr); this.last.set(p, id); this.match.shown(id); p.luck = drawLuck();
    if (p === this.lead) void this.player.play(id);
    this.onReveal(p, p === this.lead);
  }
  private hold(p: Person, dt: number) {
    if (p.face.gone > 0.2) return;
    if (p === this.lead && p.face.on.mouthOpen && p.vibe) this.player.react(p.vibe);
    if (p.pinned || p.t < HOLD) return;
    // Its time is up when the face clearly does something else and keeps doing it.
    const now = this.match.loud(p.face.expr);
    if (now && now !== p.because && now === p.other) p.held += dt; else p.held = 0;
    p.other = now;
    if (p.held > HELD || (p.t > TIRED && !this.busy)) this.reroll(p);
  }
  /** Set while a clip is recorded, so a vibe doesn't change by itself in the middle. */
  busy = false;
  beat(): Beat { return this.player.beat(this.lead?.state === 'show' ? this.lead.vibe : this.player.playing); }
}
