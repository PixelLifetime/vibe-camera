import './fonts.css';
import './style.css';
import { T, vibeLine, vibeName } from '../text.ts';
import { UI_ICON, VIBE_ICON } from './icons.ts';
import { Lens } from './lens.ts';
import type { Shot } from '../capture.ts';
import { APPLE, INSTALLED } from '../device.ts';
import type { Problem } from '../camera.ts';

type Kid = Node | string | null | undefined | false;
function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...kids: Kid[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const k in props) {
    const v = props[k]; if (v === undefined || v === false) continue;
    if (k === 'html') e.innerHTML = String(v); else if (k.startsWith('on')) e.addEventListener(k.slice(2), v as EventListener); else if (k === 'class') e.className = String(v); else e.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of kids) if (c) e.append(c);
  return e;
}
export interface Handlers {
  start(): void; retry(): void; photo(): void; clipStart(): boolean; clipStop(): void; flip(): void; mute(): void; light(): void; shuffle(): void;
  pick(id: string | null): void; tap(x: number, y: number): void; share(s: Shot): Promise<boolean>; save(s: Shot): void; closeReview(): void; install(yes: boolean): void; finder(c: Finder): void; listOpen(): void;
}
export const CLIP_MAX = 15;
const HOLD_MS = 260;

export type Finder = 'auto' | 'fast' | 'safe';
const SHARE_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 14.5V3.5M8.2 7 12 3.2 15.8 7M8 10.5H5.5V21h13V10.5H16"/></svg>';

export class UI {
  readonly root = document.getElementById('ui')!;
  private screen: HTMLElement | null = null;
  private live: HTMLElement | null = null;
  private say = h('div', { class: 'sr', role: 'status', 'aria-live': 'polite' });
  private shutterLens = new Lens();
  private noteLens = new Lens();
  private parts: Record<string, HTMLElement> = {};
  private marks = new Map<number, { el: HTMLElement; name: HTMLElement; go: number }>();
  private card: HTMLElement | null = null; private cardTimer = 0;
  private note: HTMLElement | null = null; private tip: HTMLElement | null = null;
  private over: HTMLElement | null = null;
  private idleT = 0; private demo: Lens | null = null; private raf = 0;
  sharing = false;
  vibes: string[] = [];
  colors: (id: string) => [string, string] = () => ['#ff5a36', '#ffe9b0'];
  /** How many vibes are still to come in this round. */
  left: () => number = () => 0;
  /** Address of the license texts. */
  licenses = './licenses/';
  current: string | null = null; pinned = false;
  constructor(private on: Handlers) { this.root.append(this.say); }

  private show(el: HTMLElement) { cancelAnimationFrame(this.raf); this.demo = null; this.screen?.remove(); this.screen = el; this.root.prepend(el); }
  /** The start screen's lens goes through the faces that the app reacts to. */
  private act(lens: Lens) {
    this.demo = lens; const moods = [[0.8, 0, 0, 0, 0, 0, 0], [0.5, 1, 1, 0, 0, 0, 0], [0.9, 0, 0.2, 0.6, 1, 0, 0], [-0.4, 0, -1, 0, 0.3, 0.3, 0], [0, 0, 0.5, 0, 0, 0, 1], [0.1, 0, -0.1, 0, 0.75, 0.75, 0]];
    const now = [...moods[0]], t0 = performance.now(), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const step = () => {
      if (this.demo !== lens) return;
      const t = (performance.now() - t0) / 1000, m = [...moods[calm ? 0 : Math.floor(t / 1.7) % moods.length]];
      if (!calm && t % 3.1 < 0.12) { m[4] = 1; m[5] = 1; }
      for (let i = 0; i < 7; i++) now[i] += (m[i] - now[i]) * (i === 4 || i === 5 ? 0.45 : 0.2);
      lens.set(...(now as [number, number, number, number, number, number, number])); if (!calm) this.raf = requestAnimationFrame(step);
    };
    step();
  }
  finder: Finder = 'auto';
  /** The switch between ways to find faces, as one row of three. */
  private finderSwitch() {
    const say = h('p', { class: 'say' }), names = ['auto', 'fast', 'safe'] as Finder[], id = 'finder-' + Math.random().toString(36).slice(2, 7);
    const row = h('div', { class: 'seg', role: 'radiogroup', 'aria-labelledby': id }, ...names.map((n) => h('button', { role: 'radio', 'data-n': n, onclick: () => { this.finder = n; mark(); this.on.finder(n); } }, T.finder[n][0])));
    const mark = () => { for (const b of row.children) b.setAttribute('aria-checked', String((b as HTMLElement).dataset.n === this.finder)); say.textContent = T.finder[this.finder][1]; };
    mark(); return h('div', { class: 'finder' }, h('b', { id }, T.finder.label), row, say);
  }
  start() {
    const lens = new Lens(), spots: [string, number, number, number][] = [['count', -9, 6, 0], ['starlight', 82, -3, 0.5], ['orbit', 88, 60, 0.9], ['frost', -11, 65, 1.3], ['duck', 39, -17, 1.6], ['dragon', 39, 91, 0.3]];
    const face = h('div', { class: 'hero-lens' }, lens.el as unknown as Node);
    spots.forEach(([id, x, y, d], i) => { const [a, b] = COLORS[id]; face.append(h('div', { class: 'pop', style: `left:${x}%;top:${y}%;animation-delay:${-d}s;--a:${a};--b:${b}` }, h('div', { html: VIBE_ICON[id], style: `animation-delay:${0.15 + i * 0.07}s` }))); });
    const s = h('main', { class: 'sheet start' },
      h('div', {}, h('h1', {}, ...T.start.title.map((w) => h('span', {}, w))), h('p', { class: 'lead' }, T.start.lead)),
      h('div', { class: 'stagehand', 'aria-hidden': 'true' }, face),
      h('footer', {}, h('button', { class: 'big', onclick: () => this.on.start() }, T.start.button), h('p', { class: 'under' }, T.start.sound), this.finderSwitch(), h('p', { class: 'privacy' }, T.start.privacy, ' ', h('button', { class: 'link', onclick: () => this.openCredits() }, T.credits.open))));
    this.show(s); this.act(lens);
  }
  loading(text: string, k: number, first = false) {
    let s = this.screen;
    if (!s?.classList.contains('wait')) {
      const lens = new Lens(); s = h('main', { class: 'sheet wait' }, lens.el as unknown as Node, h('h2'), h('div', { class: 'bar', role: 'progressbar', 'aria-label': text }, h('i')), h('p')); this.show(s); this.act(lens);
    }
    s.querySelector('h2')!.textContent = text; s.querySelector('p')!.textContent = first ? T.loading.first : ''; (s.querySelector('i') as HTMLElement).style.setProperty('--k', String(k));
  }
  trouble(p: Problem, details = '') {
    const t = T.problem[p], lens = new Lens(); lens.set(-0.9, 0, 0.5, 0, 0, 0, 0);
    const r = T.problem.refused, steps = p !== 'refused' ? t.steps : APPLE ? (INSTALLED ? r.appleInstalled : r.apple) : INSTALLED ? r.installed : r.steps;
    this.hideLive();
    this.show(h('main', { class: 'sheet trouble', role: 'alert' }, lens.el as unknown as Node, h('h2', {}, t.title), h('p', {}, t.body), steps.length ? h('ol', {}, ...steps.map((x) => h('li', {}, h('span', {}, x)))) : null, p === 'tracker' ? this.finderSwitch() : null, h('button', { class: 'big', onclick: () => this.on.retry() }, T.problem.retry), details ? h('section', { class: 'fine' }, h('h3', {}, T.problem.details), h('pre', {}, details)) : null));
  }
  private hideLive() { this.live?.remove(); this.live = null; this.marks.clear(); this.card = this.note = this.tip = null; this.noteWhy = ''; }

  startLive() {
    cancelAnimationFrame(this.raf); this.demo = null; this.screen?.remove(); this.screen = null;
    if (this.live) return;
    const p = this.parts, btn = (key: string, cls: string, label: string, icon: string, fn: () => void) => (p[key] = h('button', { class: cls, 'aria-label': label, html: icon, onclick: fn }));
    const shutter = (p.shutter = h('button', { class: 'shutter', 'aria-label': T.live.shutter }, this.shutterLens.el as unknown as Node));
    this.wireShutter(shutter);
    const tap = h('div', { class: 'tap' }); tap.addEventListener('pointerup', (e) => this.on.tap(e.clientX / innerWidth, e.clientY / innerHeight));
    this.live = h('main', { class: 'live' }, tap, (p.marks = h('div', { 'aria-hidden': 'true' })),
      h('div', { class: 'top' }, h('div', {}, btn('mute', 'round', T.live.mute, UI_ICON.sound, () => this.on.mute())), h('div', {}, btn('flip', 'round', T.live.flip, UI_ICON.flip, () => this.on.flip()), btn('light', 'round', T.live.torchOn, UI_ICON.light, () => this.on.light()))),
      h('div', { class: 'dock' }, btn('list', 'round side vibe', T.live.list, UI_ICON.dice, () => this.openList()), shutter, btn('dice', 'round side dice', T.live.shuffle, UI_ICON.dice, () => { this.spinDice(); this.on.shuffle(); })),
      (p.clock = h('div', { class: 'clock', hidden: true, role: 'timer' })), (p.flash = h('div', { class: 'flash' })));
    p.light.hidden = true; p.flip.hidden = true;
    this.root.prepend(this.live); this.setCurrent(null, false);
  }
  private wireShutter(b: HTMLElement) {
    let timer = 0, clip = false, down = false;
    const end = () => { if (!down) return; down = false; clearTimeout(timer); if (clip) { clip = false; this.on.clipStop(); } else this.on.photo(); };
    b.addEventListener('pointerdown', (e) => { if (e.button) return; e.preventDefault(); b.setPointerCapture(e.pointerId); down = true; clip = false; timer = window.setTimeout(() => { if (down) clip = this.on.clipStart(); }, HOLD_MS); });
    b.addEventListener('pointerup', end);
    b.addEventListener('pointercancel', () => { if (clip) this.on.clipStop(); down = clip = false; clearTimeout(timer); });
    b.addEventListener('contextmenu', (e) => e.preventDefault());
    b.addEventListener('click', (e) => { if (e.detail === 0) this.on.photo(); }); // keyboard and screen readers
    this.dropHold = () => { down = clip = false; clearTimeout(timer); };
  }
  /** The clip ended by itself while the finger is still down. */
  dropHold: () => void = () => {};
  spinDice() { const d = this.parts.dice; d.classList.remove('spin'); void d.offsetWidth; d.classList.add('spin'); }
  setCamera(canFlip: boolean, canLight: boolean, light: boolean) { const p = this.parts; if (!p.flip) return; p.flip.hidden = !canFlip; p.light.hidden = !canLight; p.light.setAttribute('aria-pressed', String(light)); p.light.setAttribute('aria-label', light ? T.live.torchOff : T.live.torchOn); }
  setMuted(m: boolean) { const b = this.parts.mute; if (!b) return; b.innerHTML = m ? UI_ICON.muted : UI_ICON.sound; b.setAttribute('aria-label', m ? T.live.unmute : T.live.mute); b.setAttribute('aria-pressed', String(m)); }
  setCurrent(id: string | null, pinned: boolean) {
    if (id === this.current && pinned === this.pinned && id !== null) return;
    this.current = id; this.pinned = pinned; const b = this.parts.list, [a, l] = id ? this.colors(id) : ['#ff5a36', '#ffcb3d'];
    b.innerHTML = VIBE_ICON[id ?? 'mirrorball'] ?? UI_ICON.dice; b.style.setProperty('--a', a); b.style.setProperty('--b', l);
  }
  /** Keeps the shutter's face in step with the person in view. */
  copyFace(e: Parameters<Lens['copy']>[0] | null, t: number) {
    if (e) this.shutterLens.copy(e); else this.shutterLens.set(0.45, 0, 0.15, 0, t % 4 < 0.14 ? 1 : 0, t % 4 < 0.14 ? 1 : 0, 0);
    if (this.note) { const s = Math.sin(t * 1.4); this.noteLens.set(0.1, 0.12, 0.7, s > 0 ? s * 0.8 : 0, t % 3 < 0.13 ? 1 : 0, t % 3 < 0.13 ? 1 : 0, 0); }
  }

  /** The ring and the spinning names around someone. x, y, r in CSS pixels. */
  mark(id: number, x: number, y: number, r: number, k: number, name: string) {
    let m = this.marks.get(id);
    if (!m) {
      const nm = h('b'), el = h('div', { class: 'mark', html: '<svg viewBox="-50 -50 100 100"><g><circle class="r1" r="46" pathLength="1"/><circle class="r2" r="46" pathLength="1"/></g><g class="g3"><circle class="r3" r="46" pathLength="1"/></g></svg>' }); el.append(nm);
      m = { el, name: nm, go: 0 }; this.marks.set(id, m); this.parts.marks.append(el);
    }
    if (m.go) { m.go = 0; m.el.classList.remove('go'); }
    m.el.classList.add('on'); m.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; m.el.style.setProperty('--s', (r / 50).toFixed(3)); m.el.style.setProperty('--k', k.toFixed(3));
    if (m.name.textContent !== name) m.name.textContent = name;
  }
  burst(id: number) { const m = this.marks.get(id); if (!m || m.go) return; m.go = 1; m.el.classList.add('go'); setTimeout(() => { if (m.go) m.el.classList.remove('on', 'go'); }, 520); }
  unmark(ids: Set<number>) { for (const [id, m] of this.marks) if (!ids.has(id)) { m.el.remove(); this.marks.delete(id); } }

  reveal(id: string, lead: boolean) {
    this.say.textContent = vibeName(id); if (!lead || !this.live) return;
    this.card?.remove(); clearTimeout(this.cardTimer); this.setTip(null);
    const [a, b] = this.colors(id), c = (this.card = h('div', { class: 'card', style: `--a:${a};--b:${b};--on-a:${inkOn(a)}`, 'aria-hidden': 'true' }, h('b', {}, vibeName(id)), h('i', {}, vibeLine(id))));
    this.live.append(c);
    this.cardTimer = window.setTimeout(() => { c.classList.add('off'); setTimeout(() => c.remove(), 300); if (this.card === c) this.card = null; }, 3200);
  }
  get cardUp() { return !!this.card; }
  private noteWhy = '';
  /** Nobody in view, or the face finder is being restarted. */
  nobody(on: boolean, mending = false) {
    const why = on ? (mending ? 'mending' : 'nobody') : ''; if (why === this.noteWhy || !this.live) return;
    this.noteWhy = why; this.note?.remove(); this.note = null; if (!on) return;
    this.card?.remove(); this.card = null; this.setTip(null);
    this.note = h('div', { class: 'note', role: 'status' }, this.noteLens.el as unknown as Node, h('b', {}, mending ? T.live.mending : T.live.nobody), h('span', {}, mending ? T.live.mendingMore : T.live.nobodyMore)); this.live.append(this.note);
  }
  setTip(text: string | null) { this.tip?.remove(); this.tip = null; if (text && this.live && !this.note) { this.tip = h('div', { class: 'tip', role: 'status' }, text); this.live.append(this.tip); } }
  recording(sec: number | null) {
    this.live?.classList.toggle('rec', sec !== null); this.parts.clock.hidden = sec === null; this.shutterLens.progress(sec === null ? 0 : Math.min(1, sec / CLIP_MAX));
    if (sec !== null) { const s = `0:${String(Math.floor(sec)).padStart(2, '0')}`; if (this.parts.clock.textContent !== s) this.parts.clock.textContent = s; this.setTip(null); this.card?.remove(); this.card = null; }
  }
  flash() { const f = this.parts.flash; f.classList.remove('go'); void f.offsetWidth; f.classList.add('go'); }

  get covered() { return !!this.over; }
  private cover(el: HTMLElement, close: () => void) {
    this.over?.remove(); this.over = el; this.root.insertBefore(el, this.say); this.live?.setAttribute('inert', '');
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); }; document.addEventListener('keydown', key);
    history.pushState({ over: 1 }, ''); const back = () => close(); addEventListener('popstate', back, { once: true });
    this.uncover = () => { document.removeEventListener('keydown', key); removeEventListener('popstate', back); el.remove(); this.over = null; this.live?.removeAttribute('inert'); if (history.state?.over) history.back(); };
    (el.querySelector('button') as HTMLElement | null)?.focus({ preventScroll: true });
  }
  private uncover: () => void = () => {};
  /** A vibe's own colours arrive with its file, maybe after the list was opened. */
  tint(id: string) { const t = this.over?.querySelector<HTMLElement>(`[data-id='${id}']`), [a, b] = this.colors(id); t?.style.setProperty('--a', a); t?.style.setProperty('--b', b); }
  openCredits() {
    const back = document.activeElement as HTMLElement | null, close = () => { this.uncover(); back?.focus(); };
    const part = ([name, what, files]: [string, string, Record<string, string>]) => h('section', {}, h('h3', {}, name), h('p', {}, what), ...Object.entries(files).map(([label, file]) => {
      const text = h('pre', {}), d = h('details', {}, h('summary', {}, label), text) as HTMLDetailsElement;
      d.addEventListener('toggle', async () => {
        if (!d.open || text.textContent) return;
        try { const r = await fetch(`${this.licenses}${file}.txt`); if (!r.ok) throw 0; text.textContent = await r.text(); } catch { d.open = false; this.say.textContent = T.credits.failed; }
      });
      return d;
    }));
    const el = h('div', { class: 'credits', role: 'dialog', 'aria-modal': 'true', 'aria-label': T.credits.title },
      h('header', {}, h('h2', {}, T.credits.title), h('button', { class: 'round', 'aria-label': T.credits.close, html: UI_ICON.close, onclick: close })),
      h('p', {}, T.credits.own), ...T.credits.parts.map(part));
    this.cover(el, close);
  }
  openList() {
    this.on.listOpen(); const close = () => this.uncover(), pick = (id: string | null) => { close(); this.on.pick(id); };
    const el = h('div', {}, h('div', { class: 'veil', onclick: close }), h('div', { class: 'drawer', role: 'dialog', 'aria-modal': 'true', 'aria-label': T.list.title },
      h('header', {}, h('h2', {}, T.list.title), h('button', { class: 'round', 'aria-label': T.list.close, html: UI_ICON.close, onclick: close })),
      h('button', { class: 'auto', onclick: () => pick(null) }, h('div', { html: UI_ICON.dice }), h('div', {}, h('b', {}, T.list.auto), h('span', {}, T.list.autoMore(this.left())))),
      h('div', { class: 'grid' }, ...this.vibes.map((id) => { const [a, b] = this.colors(id); return h('button', { class: 'tile', 'data-id': id, 'aria-pressed': String(id === this.current), style: `--a:${a};--b:${b}`, onclick: () => pick(id) }, h('span', { html: VIBE_ICON[id] ?? UI_ICON.dice }), vibeName(id)); }))));
    this.cover(el, close);
  }
  review(s: Shot, vibe: string | null, shareable: boolean) {
    const url = URL.createObjectURL(s.blob), close = () => { this.uncover(); URL.revokeObjectURL(url); this.on.closeReview(); };
    const media = s.kind === 'photo' ? h('img', { src: url, alt: T.review.photo }) : h('video', { src: url, autoplay: true, loop: true, playsinline: true, controls: false, 'aria-label': T.review.clip });
    const saveBtn = h('button', { class: 'act', onclick: () => { this.on.save(s); saveBtn.lastElementChild!.textContent = T.review.saved; } }, h('span', { html: UI_ICON.save, style: 'display:grid' }), h('span', {}, T.review.save));
    const shareBtn = shareable && h('button', { class: 'act main', onclick: async () => { const ok = await this.on.share(s); if (!ok) this.say.textContent = T.review.failed; } }, h('span', { html: UI_ICON.share, style: 'display:grid' }), h('span', {}, T.review.share));
    if (!shareable) saveBtn.classList.add('main');
    const el = h('div', { class: 'review', role: 'dialog', 'aria-modal': 'true', 'aria-label': s.kind === 'photo' ? T.review.photo : T.review.clip },
      h('div', { class: 'print' }, media, h('p', {}, vibe ? vibeName(vibe) : T.app, h('span', {}, new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'long' })))),
      h('div', { class: 'acts' + (shareable ? '' : ' two') }, shareBtn, saveBtn, h('button', { class: 'act', 'aria-label': T.review.close, html: UI_ICON.close, onclick: close })));
    this.cover(el, close);
    if (media instanceof HTMLVideoElement) media.play().catch(() => { media.muted = true; void media.play().catch(() => {}); });
  }
  install(on: boolean, byHand = false) {
    this.parts.install?.remove(); if (!on || !this.live) return;
    const done = (y: boolean) => { this.parts.install?.remove(); this.on.install(y); };
    this.live.append((this.parts.install = h('div', { class: 'install', role: 'dialog', 'aria-label': T.install.title }, h('div', {}, h('b', {}, T.install.title), h('p', {}, T.install.body), byHand ? h('p', { class: 'by-hand' }, h('i', { html: SHARE_ICON, 'aria-hidden': 'true' }), T.install.apple) : null), byHand ? null : h('button', { onclick: () => done(false) }, T.install.no), h('button', { class: byHand ? 'yes one' : 'yes', onclick: () => done(true) }, byHand ? T.install.ok : T.install.yes))));
  }
  debug(text: string) { let d = this.parts.debug; if (!d) { d = this.parts.debug = h('div', { class: 'debug', 'aria-hidden': 'true' }); this.root.append(d); } d.textContent = text; }
}
/** Colours for the pictures on the start screen, before the vibes themselves are loaded. */
const COLORS: Record<string, [string, string]> = { count: ['#b3122e', '#ffd9a0'], starlight: ['#ff8fc4', '#fff0a8'], orbit: ['#ff8a3c', '#bfe6ff'], frost: ['#69b8f0', '#e2f6ff'], duck: ['#ffc928', '#a9e4ff'], dragon: ['#4fb56a', '#ffb347'] };
function inkOn(hex: string) { const n = parseInt(hex.slice(1), 16), f = (v: number) => { v /= 255; return v <= 0.04 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(n >> 16) + 0.7152 * f((n >> 8) & 255) + 0.0722 * f(n & 255) > 0.2 ? '#17130f' : '#fff6e0'; }
