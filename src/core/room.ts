import type { RoomLight } from './stage.ts';

export interface RoomLook extends RoomLight {
  /** Brightness of the lead face itself, 0..1. */
  face: number;
  /** 0 cold .. 1 warm, 0.5 neutral. */
  warm: number;
  /** 0 grey .. 1 very colourful. */
  colour: number;
  /** 0 flat .. 1 strong light and dark. */
  contrast: number;
}
const S = 24;
let ctx: CanvasRenderingContext2D | null = null;

/** Looks at a tiny copy of the camera picture: how bright, what colour, and from which side the light comes. */
export function measureRoom(src: CanvasImageSource, face?: { cx: number; cy: number; size: number }, aspect = 0.5625): RoomLook {
  if (!ctx) { const c = document.createElement('canvas'); c.width = c.height = S; ctx = c.getContext('2d', { willReadFrequently: true })!; }
  ctx.drawImage(src, 0, 0, S, S);
  const d = ctx.getImageData(0, 0, S, S).data;
  let r = 0, g = 0, b = 0, l2 = 0, l1 = 0, sat = 0, left = 0, right = 0, up = 0, down = 0, nl = 0, nr = 0, nu = 0, nd = 0;
  const fx = (face?.cx ?? 0.5) * S, fy = (face?.cy ?? 0.4) * S, fw = (face?.size ?? 0.4) * S * 0.5, fh = fw * aspect * 1.4;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const o = (y * S + x) * 4, R = d[o] / 255, G = d[o + 1] / 255, B = d[o + 2] / 255, l = 0.3 * R + 0.59 * G + 0.11 * B;
    r += R; g += G; b += B; l1 += l; l2 += l * l; sat += Math.max(R, G, B) - Math.min(R, G, B);
    // On the face itself the light side is easiest to see.
    const dx = (x + 0.5 - fx) / fw, dy = (y + 0.5 - fy) / fh;
    if (dx * dx + dy * dy < 1) { if (dx < 0) { left += l; nl++; } else { right += l; nr++; } if (dy < 0) { up += l; nu++; } else { down += l; nd++; } }
  }
  const n = S * S; r /= n; g /= n; b /= n; const m = l1 / n, max = Math.max(r, g, b, 0.02);
  const L = left / Math.max(1, nl), R = right / Math.max(1, nr), U = up / Math.max(1, nu), D = down / Math.max(1, nd);
  const soft = (v: number) => 1 + (v / max - 1) * 0.55;
  return {
    level: m, r: soft(r), g: soft(g), b: soft(b),
    side: Math.max(-1, Math.min(1, ((R - L) / Math.max(0.05, L + R)) * 3)), top: Math.max(-1, Math.min(1, ((U - D) / Math.max(0.05, U + D)) * 3)),
    face: nl + nr ? (left + right) / (nl + nr) : m,
    warm: Math.max(0, Math.min(1, 0.5 + (r - b) * 1.6)), colour: Math.min(1, (sat / n) * 2.6), contrast: Math.min(1, Math.sqrt(Math.max(0, l2 / n - m * m)) * 3.6),
  };
}
