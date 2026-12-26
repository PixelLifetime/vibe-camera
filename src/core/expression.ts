import type { Expr, Face } from './types.ts';
import { damp, ramp } from './smooth.ts';

const KEYS = ['smile', 'mouthOpen', 'browUp', 'browDown', 'browSkew', 'squint', 'eyesWide', 'blinkL', 'blinkR', 'sleepy', 'wink', 'kiss', 'cheekPuff', 'frown', 'sneer'] as const;
export const emptyExpr = () => Object.fromEntries(KEYS.map((k) => [k, 0])) as unknown as Expr;

/**
 * Turns the 52 raw scores into a few meaningful ones. Raw scores differ between people and light (a resting face can
 * read "brows down 0.4"), so each one is measured against that person's own resting level, learned as they are watched.
 */
export class ExpressionReader {
  private rest: Record<string, number> = {};
  private seen = 0;
  private closed = 0;
  private pitchFast = 0;
  private pitchSlow = 0;
  private nodCool = 0;
  read(bs: Record<string, number>, local: Float32Array, pitch: number, dt: number, out: Expr, on: Face['on']) {
    this.seen += dt;
    const b = (k: string) => bs[k] ?? 0;
    const both = (k: string) => (b(k + 'Left') + b(k + 'Right')) / 2;
    // Resting level: falls quickly to any lower value, creeps up slowly.
    const rel = (key: string, v: number, cap: number) => {
      const r = this.rest[key] ?? Math.min(v, cap);
      const rate = v < r ? 4 : this.seen < 1.5 ? 0.5 : 0.05;
      this.rest[key] = Math.min(cap, damp(r, v, rate, dt));
      return Math.max(0, v - this.rest[key]);
    };
    const dist = (i: number, j: number) => Math.hypot(local[i * 3] - local[j * 3], local[i * 3 + 1] - local[j * 3 + 1], local[i * 3 + 2] - local[j * 3 + 2]);
    // The lips' own distance is steadier than jawOpen when the mouth is dark inside.
    const lipGap = dist(13, 14);
    // The person's left eye is at +x: 386/374 lids, 362/263 corners; right eye 159/145, 133/33.
    const lidL = dist(386, 374) / dist(362, 263), lidR = dist(159, 145) / dist(133, 33);
    this.rest.lid = Math.max(this.rest.lid ?? 0.26, Math.min(0.42, damp(this.rest.lid ?? 0.26, Math.max(lidL, lidR), 1.2, dt)));
    const open = this.rest.lid;
    const shutL = Math.max(ramp(b('eyeBlinkLeft'), 0.3, 0.65), 1 - ramp(lidL / open, 0.32, 0.72));
    const shutR = Math.max(ramp(b('eyeBlinkRight'), 0.3, 0.65), 1 - ramp(lidR / open, 0.32, 0.72));
    this.closed = damp(this.closed, Math.min(shutL, shutR), 2.2, dt);
    const smile = both('mouthSmile');
    const browUp = Math.max(b('browInnerUp') * 0.9, (b('browOuterUpLeft') + b('browOuterUpRight')) / 2);
    const target: Expr = {
      smile: ramp(rel('smile', smile, 0.25), 0.12, 0.62),
      mouthOpen: Math.max(ramp(lipGap, 0.7, 2.6), ramp(b('jawOpen'), 0.12, 0.55)),
      browUp: ramp(rel('browUp', browUp, 0.35), 0.12, 0.6),
      browDown: ramp(rel('browDown', both('browDown'), 0.35), 0.14, 0.5),
      browSkew: ramp(Math.abs(b('browOuterUpLeft') - b('browOuterUpRight')) + 0.5 * Math.abs(b('browDownLeft') - b('browDownRight')), 0.14, 0.42),
      squint: ramp(rel('squint', both('eyeSquint'), 0.45), 0.1, 0.45),
      eyesWide: Math.max(ramp(both('eyeWide'), 0.06, 0.35), ramp(Math.min(lidL, lidR) / open, 1.12, 1.35)),
      blinkL: shutL,
      blinkR: shutR,
      sleepy: ramp(this.closed, 0.35, 0.8),
      wink: ramp(Math.abs(shutL - shutR), 0.24, 0.62) * (1 - ramp(Math.min(shutL, shutR), 0.4, 0.8)),
      kiss: ramp(rel('kiss', Math.max(b('mouthPucker'), b('mouthFunnel') * 0.8), 0.35), 0.18, 0.6),
      cheekPuff: ramp(b('cheekPuff'), 0.15, 0.5),
      frown: ramp(rel('frown', both('mouthFrown') + 0.5 * b('mouthShrugLower'), 0.3), 0.1, 0.5),
      sneer: ramp(both('noseSneer'), 0.1, 0.45),
    };
    const was = { ...out };
    for (const k of KEYS) {
      const fast = k === 'blinkL' || k === 'blinkR' || k === 'mouthOpen';
      out[k] = damp(out[k], target[k], fast ? 28 : 13, dt);
    }
    this.pitchFast = damp(this.pitchFast, pitch, 14, dt);
    this.pitchSlow = damp(this.pitchSlow, pitch, 2.5, dt);
    this.nodCool -= dt;
    on.mouthOpen = was.mouthOpen < 0.45 && out.mouthOpen >= 0.45;
    on.blink = Math.min(was.blinkL, was.blinkR) < 0.6 && Math.min(out.blinkL, out.blinkR) >= 0.6;
    on.wink = was.wink < 0.6 && out.wink >= 0.6;
    on.browUp = was.browUp < 0.5 && out.browUp >= 0.5;
    on.smile = was.smile < 0.5 && out.smile >= 0.5;
    on.nod = this.nodCool < 0 && this.pitchFast - this.pitchSlow > 0.16;
    if (on.nod) this.nodCool = 0.6;
  }
}
