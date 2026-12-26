// The app's own face: a camera lens that copies the expression of the person in view. It is the shutter button,
// the start screen and the icon.
import type { Expr } from '../core/types.ts';

export class Lens {
  readonly el: SVGSVGElement;
  private parts: Record<string, SVGElement> = {};
  constructor(cls = '') {
    const t = document.createElement('template');
    t.innerHTML = `<svg class="lens ${cls}" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
      <circle class="lens-rim" cx="50" cy="50" r="47"/><circle class="lens-face" cx="50" cy="50" r="38"/>
      <circle class="lens-progress" cx="50" cy="50" r="42.500" pathLength="1"/>
      <path data-p="browL" class="lens-line"/><path data-p="browR" class="lens-line"/>
      <g data-p="eyeR"><ellipse class="lens-eye" cx="37" cy="46" rx="6" ry="7.500"/><circle class="lens-glint" cx="39.300" cy="43" r="2"/></g>
      <g data-p="eyeL"><ellipse class="lens-eye" cx="63" cy="46" rx="6" ry="7.500"/><circle class="lens-glint" cx="65.300" cy="43" r="2"/></g>
      <path data-p="mouth" class="lens-mouth"/></svg>`;
    this.el = t.content.firstElementChild as SVGSVGElement;
    this.el.querySelectorAll<SVGElement>('[data-p]').forEach((e) => (this.parts[e.dataset.p!] = e));
    this.set(0.6, 0, 0, 0, 0, 0, 0);
  }
  /** Mirrors a face: smile, open mouth, brows, lids. */
  copy(e: Expr) { this.set(e.smile - e.frown * 0.8 - e.browDown * 0.3 + 0.15, e.mouthOpen, e.browUp - e.browDown, e.browSkew, Math.max(e.blinkL, e.squint * 0.5), Math.max(e.blinkR, e.squint * 0.5), e.kiss); }
  set(smile: number, open: number, brow: number, skew: number, shutL: number, shutR: number, kiss: number) {
    const r = (x: number) => x.toFixed(1), p = this.parts;
    const w = 15 + 4 * smile - 9 * kiss - 4 * open, c = 9 * smile, top = 63 - c * 0.35, dip = 63 + c + open * 17;
    p.mouth.setAttribute('d', `M${r(50 - w)} ${r(top)}Q50 ${r(63 + c - open * 3)} ${r(50 + w)} ${r(top)}Q50 ${r(Math.max(dip, 63 + c + kiss * 9) + 3)} ${r(50 - w)} ${r(top)}Z`);
    const b = (x: number, s: number, k: number) => { const y = 33 - 5 * brow - 4 * k, tilt = Math.max(0, -brow) * 5 - Math.max(0, brow) * 1.5; return `M${r(x - 7 * s)} ${r(y - tilt)}Q${x} ${r(y - 3)} ${r(x + 7 * s)} ${r(y + tilt)}`; };
    p.browR.setAttribute('d', b(37, 1, 0)); p.browL.setAttribute('d', b(63, -1, skew));
    p.eyeR.setAttribute('transform', `translate(0 ${r(46 * shutR * 0.88)}) scale(1 ${r(1 - 0.88 * shutR)})`); p.eyeL.setAttribute('transform', `translate(0 ${r(46 * shutL * 0.88)}) scale(1 ${r(1 - 0.88 * shutL)})`);
  }
  progress(k: number) { this.el.style.setProperty('--k', String(k)); }
}
