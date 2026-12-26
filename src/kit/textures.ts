import * as THREE from 'three';

/** Draws a texture once. Colour maps by default; pass linear for bump, roughness and mask maps. */
export function canvasTexture(w: number, h: number, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void, opts: { linear?: boolean; repeat?: [number, number] } = {}) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  draw(cv.getContext('2d')!, w, h);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = opts.linear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  if (opts.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...opts.repeat); }
  t.anisotropy = 4;
  return t;
}
const cache = new Map<string, THREE.Texture>();
const once = (k: string, f: () => THREE.Texture) => { let t = cache.get(k); if (!t) cache.set(k, (t = f())); return t; };
/** Shared bump maps, tileable enough: woven cloth, felt, leather, brushed metal, grain. Clone one before changing its repeat. */
export const bump = {
  cloth: () => once('cloth', () => canvasTexture(128, 128, (c) => {
    const d = c.createImageData(128, 128);
    for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
      const over = ((x >> 2) + (y >> 2)) % 2, fx = (x % 4) / 3 - 0.5, fy = (y % 4) / 3 - 0.5;
      const v = 150 + 90 * (over ? 1 - 4 * fy * fy : 0.7 - 2.8 * fx * fx) - 60 + Math.random() * 24;
      d.data.set([v, v, v, 255], (y * 128 + x) * 4);
    }
    c.putImageData(d, 0, 0);
  }, { linear: true, repeat: [8, 8] })),
  felt: () => once('felt', () => canvasTexture(256, 256, (c) => {
    c.fillStyle = '#808080'; c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 9000; i++) {
      const g = 90 + Math.random() * 90, x = Math.random() * 256, y = Math.random() * 256, a = Math.random() * 6.3;
      c.strokeStyle = `rgba(${g},${g},${g},0.35)`; c.lineWidth = 0.8; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + Math.cos(a) * 4, y + Math.sin(a) * 4, x + Math.cos(a + 0.8) * 8, y + Math.sin(a + 0.8) * 8); c.stroke();
    }
  }, { linear: true, repeat: [3, 3] })),
  leather: () => once('leather', () => canvasTexture(256, 256, (c) => {
    c.fillStyle = '#b0b0b0'; c.fillRect(0, 0, 256, 256);
    const pts = Array.from({ length: 420 }, () => [Math.random() * 256, Math.random() * 256]);
    const d = c.createImageData(256, 256);
    for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
      let a = 1e9, b = 1e9;
      for (const [px, py] of pts) { let dx = Math.abs(px - x), dy = Math.abs(py - y); if (dx > 128) dx = 256 - dx; if (dy > 128) dy = 256 - dy; const q = dx * dx + dy * dy; if (q < a) { b = a; a = q; } else if (q < b) b = q; }
      const v = Math.min(210, 70 + (Math.sqrt(b) - Math.sqrt(a)) * 45); d.data.set([v, v, v, 255], (y * 256 + x) * 4);
    }
    c.putImageData(d, 0, 0);
  }, { linear: true, repeat: [2, 2] })),
  brushed: () => once('brushed', () => canvasTexture(256, 256, (c) => {
    c.fillStyle = '#888'; c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 1600; i++) { const g = 100 + Math.random() * 80; c.fillStyle = `rgba(${g},${g},${g},0.3)`; c.fillRect(Math.random() * 256 - 40, Math.random() * 256, 40 + Math.random() * 160, 1); }
  }, { linear: true, repeat: [1, 1] })),
};
/** Round soft dot, for glows and dust. */
export const softDot = () => once('dot', () => canvasTexture(64, 64, (c) => {
  const g = c.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,0.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g; c.fillRect(0, 0, 64, 64);
}));
