import { THREE, V, HEAD, mat, onHead, headShell, canvasTexture, Particles, FacePaint, Overlay, Ribbon, outline, pop, Wobble, Spring, clamp01, damp, lerp, smooth01, TAU, LIPS, type VibeDef } from '../kit/index.ts';
import { AnimeEyes, blade, sheet, join, wind, windy, type AnimeEyeStyle } from './parts/anime-eyes.ts';

/** Big Finale: the lead of a battle anime in the middle of the last speech. Wind from nowhere, ink lines, far too much hair. */
const INDIGO = '#4a3f9e', NIGHT = '#2a2160', CORAL = '#ff6a55', PEACH = '#ffb48c', TEAL = '#17a69c', DEEP = '#0c6a70', CREAM = '#fff0d4', SUN = '#ffc648', INK = '#1a1030';

const EYES: AnimeEyeStyle = {
  width: 1.86, up: 1.38, low: 1.16, tilt: 0.13, peak: -0.12, lidP: 2.7, lidE: 0.62, lowP: 2.6, lowE: 0.72,
  ink: INK, white: '#fffdfa', whiteShade: '#b9b4dc',
  iris: { rx: 1.0, ry: 1.28, top: '#0b3f55', mid: '#0f9aa0', low: '#8ff5d2', ring: '#07202f', pupil: '#04121c', pupilSize: 0.42 },
  lash: 0.38, lashLength: 0.74, lashCount: 2, lid: '#d9a0a0', lidGlow: '#ffe0d0', lidAmount: 0.22, shock: 0.13, stars: 0,
  brow: { color: '#1f1646', rim: '#ff9a7c', thick: 0.4, gain: 1.2, lift: 0.35, longer: 0.4, hide: 0.96 },
};
/** Where the wind goes: to the right of the picture, up and a little back. */
const WIND = V(0.86, 0.44, -0.24).normalize();

const def: VibeDef = {
  id: 'hero',
  colors: [CORAL, '#8ff5e6'],
  create({ rnd, detail }) {
    const head = new THREE.Group(), torso = new THREE.Group(), air = new THREE.Group();

    // --- hair: thick pointed locks, each a curved blade. colour attribute: r = phase, g = how far it moves (cm), b = shade
    const lock = (pts: THREE.Vector3[], out: THREE.Vector3, w: number, h: number, flex: number, shade = 1) => blade(pts, out, w, h, { phase: rnd(), flex, shade });
    /** A lock that leaves the scalp at (a, e) and is taken by the wind; curl > 0 lifts the tip. */
    const flow = (a: number, e: number, len: number, curl: number, w: number, start = 0.9, room = 3) => {
      const p = onHead(a, e, 1.4), c = HEAD.center, R = HEAD.radii, n = V((p.x - c.x) / R.x ** 2, (p.y - c.y) / R.y ** 2, (p.z - c.z) / R.z ** 2).normalize();
      const d = n.clone().multiplyScalar(start).addScaledVector(WIND, 0.45).normalize(), pts = [p.clone().addScaledVector(n, -1.2)], tg = V(), q = V(), N = 7;
      for (let i = 1; i <= N; i++) {
        const s = i / N, th = curl * 1.5 * (s * s * 1.7 - 0.45); tg.set(WIND.x * Math.cos(th) - WIND.y * Math.sin(th), WIND.x * Math.sin(th) + WIND.y * Math.cos(th), WIND.z);
        d.lerp(tg, 0.42).normalize(); p.addScaledVector(d, len / N);
        q.set((p.x - c.x) / (R.x + room), (p.y - c.y) / (R.y + room), (p.z - c.z) / (R.z + room)); const l = q.length(); if (l < 1) { q.multiplyScalar(1 / l); p.set(c.x + q.x * (R.x + room), c.y + q.y * (R.y + room), c.z + q.z * (R.z + room)); }
        pts.push(p.clone());
      }
      return lock(pts, n, w * 1.22, w * 0.6, 0.5 + len * 0.075, 0.86 + rnd() * 0.14);
    };
    const parts: THREE.BufferGeometry[] = [];
    const jit = (x: number) => (rnd() - 0.5) * 2 * x;
    // the crest over the crown
    for (const [a, e, len, curl, w] of [
      [-0.5, 1.12, 15, 1.15, 3.3], [0.35, 1.18, 19, 1.0, 3.5], [1.0, 1.02, 14, 1.2, 3.0], [-1.1, 1.0, 14, 1.3, 3.1], [2.2, 1.15, 20, 0.6, 3.5], [-2.3, 1.1, 17, 1.2, 3.3], [3.1, 1.0, 17, 1.5, 3.4],
      [0.7, 0.86, 16, 0.3, 2.9], [-1.8, 0.95, 15, 0.9, 2.8],
    ]) parts.push(flow(a + jit(0.08), e + jit(0.03), len + jit(1.2), curl + jit(0.12), w, 1.1));
    // the lee side: streams away to the right, some locks up, some down
    for (const [a, e, len, curl, w] of [
      [1.35, 0.68, 12, 1.7, 2.7], [1.5, 0.36, 17, -0.9, 2.9], [1.7, 0.02, 11, 1.3, 2.3], [2.2, 0.72, 20, -0.7, 3.2], [2.3, 0.3, 14, 1.5, 2.7], [2.5, -0.05, 16, -1.2, 2.6], [2.8, -0.3, 11, 0.9, 2.2],
    ]) parts.push(flow(a + jit(0.06), e + jit(0.03), len + jit(1), curl + jit(0.1), w, 0.75));
    // the windward side: pressed on, tips flicking out
    for (const [a, e, y, w, len] of [[-1.25, 0.78, 6, 2.5, 10], [-1.45, 0.5, 3, 2.4, 10], [-1.55, 0.22, 0, 2.2, 9.5], [-1.85, 0.62, 5, 2.6, 11], [-1.95, 0.3, 1, 2.4, 11], [-2.05, 0.02, -3, 2.1, 10], [-2.6, 0.3, 0, 2.4, 11]]) {
      const p = onHead(a, e, 2.2), n = p.clone().sub(HEAD.center).normalize(), o = V(n.x, 0, n.z).normalize();
      parts.push(lock([p.clone().addScaledVector(n, -1), p.clone().addScaledVector(n, 1.4).add(V(0, 1.2, -0.4)), V(p.x + o.x * 3.2, lerp(p.y, y, 0.45), p.z + o.z * 1.5 - 1), V(p.x + o.x * 3.6 - 0.4, y - 0.5, p.z - 2.2), V(p.x + o.x * 5.2 - 1.6 - rnd(), y - len * 0.16, p.z - 3.4)], n, w, w * 0.5, 0.9, 0.84 + rnd() * 0.14));
    }
    // fringe over the headband: parted, so that the mark and the eyes stay free
    const F = (pts: number[][], w: number, flex = 0.55) => parts.push(lock(pts.map((q) => V(q[0], q[1], q[2])), V(pts[1][0] * 0.07, 0.25, 1).normalize(), w, w * 0.42, flex, 0.95 + rnd() * 0.05));
    F([[-2.6, 14.6, 1.5], [-4.8, 13.2, 6.2], [-6.0, 9.6, 7.4], [-5.6, 6.6, 7.1], [-3.9, 4.9, 6.9]], 1.75);
    F([[-3.8, 14.0, 0.8], [-6.6, 12.4, 4.8], [-8.2, 8.4, 5.1], [-8.3, 4.2, 4.2], [-7.4, 0.9, 3.9]], 1.75);
    F([[-0.8, 14.8, 2.2], [-2.6, 14.2, 7.2], [-3.4, 11.2, 8.4], [-2.9, 9.2, 8.0], [-1.7, 8.2, 7.6]], 1.35);
    F([[0.6, 14.8, 2.4], [2.0, 14.2, 7.4], [4.2, 11.4, 8.0], [5.9, 8.4, 7.3], [8.0, 6.7, 6.3]], 1.8);
    F([[2.6, 14.4, 1.6], [5.4, 13.4, 5.8], [7.9, 9.8, 5.5], [8.8, 5.6, 4.4], [9.9, 2.4, 3.6]], 1.75);
    F([[1.6, 15.0, 2.0], [3.8, 15.0, 6.8], [6.8, 12.8, 7.0], [9.6, 11.0, 5.6], [12.4, 10.8, 4.6]], 1.6, 0.9);
    // in front of the ears
    F([[-7.6, 8.0, 1.2], [-9.4, 5.0, 2.2], [-9.4, 0.5, 2.4], [-8.7, -3.2, 2.6], [-7.0, -6.2, 3.4]], 1.45, 0.9);
    F([[7.6, 8.0, 1.2], [9.5, 5.2, 2.0], [9.8, 1.2, 2.0], [10.2, -2.2, 1.6], [12.0, -5.0, 1.2]], 1.45, 1.1);
    // the mass under it
    const shell = headShell((a) => { const s = Math.abs(a); return s < 0.62 ? 0.62 - 0.1 * s : s < 1.15 ? lerp(0.56, -0.06, smooth01((s - 0.62) / 0.53)) : lerp(-0.06, -0.5, clamp01((s - 1.15) / 0.7)); },
      (a, k) => 0.7 + (3.7 + 0.9 * k) * Math.sin(Math.min(1, k * 2.4) * Math.PI * 0.5) + 0.35 * Math.sin(a * 11) * Math.min(1, k * 5) * (1 - k), 64, 14);
    { const u = shell.attributes.uv as THREE.BufferAttribute, c = new Float32Array(u.count * 3); for (let i = 0; i < u.count; i++) { const k = u.getY(i); c[i * 3] = 0.2; c[i * 3 + 1] = 0; c[i * 3 + 2] = 0.62 + 0.2 * k; u.setXY(i, (u.getX(i) * 9) % 1, 0.02 + 0.5 * k); } shell.setAttribute('color', new THREE.BufferAttribute(c, 3)); }
    parts.push(shell);
    const hairG = join(parts);
    const hairMap = canvasTexture(256, 512, (c, w, h) => {
      const Y = (v: number) => (1 - v) * h; // v = 0 at the root (bottom of the canvas)
      const g = c.createLinearGradient(0, Y(0), 0, Y(0.65)); g.addColorStop(0, NIGHT); g.addColorStop(0.35, INDIGO); g.addColorStop(1, '#5b4bb4'); c.fillStyle = g; c.fillRect(0, 0, w, h);
      // both faces of a blade get the same drawing
      for (const x0 of [0, w / 2]) {
        const W = w / 2, blade = (u: number, v0: number, v1: number, wd: number, col: string) => { c.fillStyle = col; c.beginPath(); c.moveTo(x0 + u * W, Y(v0)); c.quadraticCurveTo(x0 + (u + wd) * W, Y((v0 + v1) / 2), x0 + (u + (0.5 - u) * 0.25) * W, Y(v1)); c.quadraticCurveTo(x0 + (u - wd * 0.4) * W, Y((v0 + v1) / 2), x0 + u * W, Y(v0)); c.fill(); };
        // broad soft light on one side, dark on the other: long wedges that follow the lock
        blade(0.16, 0.0, 0.62, 0.20, NIGHT); blade(0.40, 0.10, 0.52, 0.13, '#7a69cf'); blade(0.55, 0.20, 0.60, 0.06, '#a596ee'); blade(0.86, 0.0, 0.55, 0.12, NIGHT);
        // dyed tips: few deep strands of each colour reach into the other
        const tip = (v: number, col: string, pts: [number, number][]) => { c.fillStyle = col; c.beginPath(); c.moveTo(x0, 0); c.lineTo(x0, Y(v)); for (const [u, d] of pts) c.lineTo(x0 + u * W, Y(v + d)); c.lineTo(x0 + W, Y(v)); c.lineTo(x0 + W, 0); c.fill(); };
        const cut: [number, number][] = [[0.18, 0.10], [0.34, -0.13], [0.47, 0.08], [0.60, -0.05], [0.72, 0.13], [0.88, -0.09]];
        tip(0.66, '#8a2c74', cut.map(([u, d]) => [u, d - 0.022])); tip(0.66, CORAL, cut); blade(0.52, 0.72, 1.0, 0.12, PEACH);
        c.strokeStyle = 'rgba(22,14,60,0.7)'; for (const [q, l0, l1, lw] of [[0.28, 0.02, 0.60, 2.4], [0.70, 0.0, 0.46, 2.2]]) { c.lineWidth = lw; c.beginPath(); c.moveTo(x0 + W * q, Y(l0)); c.quadraticCurveTo(x0 + W * (q + 0.05), Y((l0 + l1) / 2), x0 + W * (q + (0.5 - q) * 0.3), Y(l1)); c.stroke(); }
      }
    });
    const uHair = wind();
    const hair = new THREE.Group(), hairM = windy(mat.toon('#ffffff', { map: hairMap, emissive: '#ffffff', emissiveMap: hairMap, emissiveIntensity: 0.12 }), uHair, true);
    const hairLine = outline(hairG, 0.13, INK); windy(hairLine.material as THREE.Material, uHair, false);
    const hairMesh = new THREE.Mesh(hairG, hairM); hairMesh.frustumCulled = hairLine.frustumCulled = false; hair.add(hairMesh, hairLine); head.add(hair);

    // --- headband: wide cloth with our sunburst, brushed on
    const bandMap = canvasTexture(1024, 256, (c, w, h) => {
      c.fillStyle = TEAL; c.fillRect(0, 0, w, h);
      c.fillStyle = DEEP; for (let i = 0; i < 26; i++) { const x = rnd() * w, y = h * (0.2 + rnd() * 0.6), l = 40 + rnd() * 90; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + l * 0.5, y - 7 - rnd() * 6, x + l, y + 4); c.quadraticCurveTo(x + l * 0.5, y + 1, x, y); c.fill(); }
      c.fillStyle = DEEP; c.fillRect(0, h * 0.86, w, h * 0.14);
      c.strokeStyle = CREAM; c.lineWidth = 5; c.setLineDash([22, 14]); for (const y of [0.11, 0.80]) { c.beginPath(); c.moveTo(0, h * y); c.lineTo(w, h * y); c.stroke(); } c.setLineDash([]);
      c.strokeStyle = INK; c.lineWidth = 9; c.strokeRect(-20, 4, w + 40, h - 8);
      sunburst(c, w / 2, h * 0.47, 98);
    });
    const bandAt = (a: number, v: number, o: THREE.Vector3) => { // a around, v 0..1 over the width
      const y = 5.85 + v * 3.55 + 0.25 * Math.cos(a) + 0.10 * Math.sin(a * 9 + v * 2);
      return onHead(a, Math.asin((y - HEAD.center.y) / HEAD.radii.y), 0.42 + 0.30 * Math.sin(v * Math.PI) + 0.07 * Math.sin(a * 13 + v * 5), o);
    };
    const bandG = sheet(80, 6, (u, v, o) => bandAt((u - 0.5) * TAU, v, o), (u) => { const x = (u - 0.5) * 2, s = Math.sign(x), m = Math.abs(x); return 0.5 + s * (m < 0.2 ? m * 1.9 : 0.38 + (m - 0.2) * 0.15); });
    const band = new THREE.Group(), bandMesh = new THREE.Mesh(bandG, mat.toon('#ffffff', { map: bandMap, side: THREE.DoubleSide, emissive: '#ffffff', emissiveMap: bandMap, emissiveIntensity: 0.12 }));
    band.add(bandMesh, outline(bandG, 0.11, INK)); head.add(band);
    // its two long tails
    const tailMap = canvasTexture(128, 512, (c, w, h) => {
      c.fillStyle = INK; c.beginPath(); c.moveTo(0, 0); c.lineTo(w, 0); c.lineTo(w, h * 0.99); c.lineTo(w * 0.72, h * 0.93); c.lineTo(w * 0.55, h); c.lineTo(w * 0.3, h * 0.92); c.lineTo(0, h * 0.97); c.fill();
      c.globalCompositeOperation = 'source-atop'; c.fillStyle = TEAL; c.beginPath(); c.moveTo(9, 0); c.lineTo(w - 9, 0); c.lineTo(w - 9, h * 0.965); c.lineTo(w * 0.72, h * 0.905); c.lineTo(w * 0.55, h * 0.975); c.lineTo(w * 0.3, h * 0.895); c.lineTo(9, h * 0.945); c.fill();
      c.fillStyle = DEEP; for (let y = 0; y < h; y += 90) { c.beginPath(); c.moveTo(9, y); c.quadraticCurveTo(w * 0.6, y + 34, w * 0.8, y + 80); c.quadraticCurveTo(w * 0.4, y + 52, 9, y + 26); c.fill(); }
      c.fillStyle = CORAL; c.fillRect(9, h * 0.80, w - 18, 16); c.fillStyle = CREAM; c.fillRect(9, h * 0.84, w - 18, 9);
    });
    const tailM = mat.toon('#ffffff', { map: tailMap, side: THREE.DoubleSide, alphaTest: 0.5, emissive: '#ffffff', emissiveMap: tailMap, emissiveIntensity: 0.18 });
    const tails = [new Ribbon(V(8.6, 5.4, -5.5), V(0, 1, 0.25), tailM, { length: 25, width: 2.7, points: 15, stiffness: 0.05, damping: 2.6, taper: 1.25 }), new Ribbon(V(8.4, 4.0, -6.5), V(0, 1, 0.1), tailM, { length: 20, width: 2.4, points: 13, stiffness: 0.05, damping: 2.6, taper: 1.2 })];
    for (const r of tails) head.add(r.mesh);

    // --- the scarf: two thick wraps with a torn upper edge, and one long end
    const scarfMap = canvasTexture(1024, 256, (c, w, h) => { // v: 0.5 = outside, 0.75 = top, 0.25 = below; the canvas is upside down
      c.fillStyle = SUN; c.fillRect(0, 0, w, h);
      c.fillStyle = CORAL; c.fillRect(0, h * 0.345, w, h * 0.085); c.fillStyle = CREAM; c.fillRect(0, h * 0.445, w, h * 0.03);
      c.lineCap = 'round';
      const wave = (x: number, y: number, k: number) => y + 9 * Math.sin((x / w) * TAU * 2 + k) + 5 * Math.sin((x / w) * TAU * 5 + k * 2.3);
      for (let k = 0; k < 9; k++) {
        const y = h * (0.10 + 0.8 * (k / 8)); let x = rnd() * 60;
        while (x < w - 20) { // folds run along the cloth: a dark wedge with an ink line on top
          const l = 70 + rnd() * 190, x1 = Math.min(w - 4, x + l), d = 8 + rnd() * 9; c.fillStyle = 'rgba(190,84,40,0.42)'; c.beginPath(); c.moveTo(x, wave(x, y, k)); for (let q = 0; q <= 8; q++) { const X = lerp(x, x1, q / 8); c.lineTo(X, wave(X, y, k)); } for (let q = 8; q >= 0; q--) { const X = lerp(x, x1, q / 8); c.lineTo(X, wave(X, y, k) + d * Math.sin((q / 8) * Math.PI)); } c.fill();
          c.strokeStyle = INK; for (let q = 0; q < 10; q++) { const X = lerp(x, x1, q / 10), X2 = lerp(x, x1, (q + 1) / 10); c.lineWidth = 0.8 + 3.4 * Math.sin(((q + 0.5) / 10) * Math.PI); c.beginPath(); c.moveTo(X, wave(X, y, k)); c.lineTo(X2, wave(X2, y, k)); c.stroke(); }
          x = x1 + 30 + rnd() * 110;
        }
      }
    });
    const wrap = (y0: number, rx: number, rz: number, hy: number, th: number, lean: number, front: number, ph: number, tear: number) => sheet(88, 20, (u, v, o) => {
      const a = u * TAU, b = (v - 0.5) * TAU, groove = Math.abs(Math.sin(b * 3 + 0.9 * Math.sin(a * 2 + ph) + 0.5 * Math.sin(a * 3 - ph))), pinch = 0.86 + 0.14 * Math.sin(a * 3 + ph * 1.7), k = (0.84 + 0.22 * Math.pow(groove, 0.6)) * pinch;
      const fr = Math.pow(0.5 + 0.5 * Math.cos(a), 2), up = Math.max(0, Math.sin(b)), tri = Math.abs(((((a * 2.7 + Math.sin(a * 4 + ph)) % 1) + 1) % 1) * 2 - 1), out = th * Math.cos(b) * k + up * 0.7;
      return o.set(Math.sin(a) * (rx + out), y0 + lean * Math.sin(a + 0.4) - front * fr + hy * Math.sin(b) * k + Math.pow(up, 5) * tear * (tri - 0.3), -3.6 + Math.cos(a) * (rz + out) + fr * 0.8);
    }, (u) => u);
    const scarfG = join([wrap(-13.9, 7.7, 7.6, 2.7, 1.7, 1.1, 1.5, 0.4, 0.9), wrap(-17.0, 9.6, 9.2, 2.9, 2.1, -1.3, 2.4, 2.1, 0)].map((g) => { g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3)); return g; }));
    const scarfM = mat.toon('#ffffff', { map: scarfMap, side: THREE.DoubleSide, emissive: '#ffffff', emissiveMap: scarfMap, emissiveIntensity: 0.1 });
    const scarf = new THREE.Group(); scarf.add(new THREE.Mesh(scarfG, scarfM), outline(scarfG, 0.12, INK)); torso.add(scarf);
    const endMap = canvasTexture(128, 512, (c, w, h) => {
      const edge = (d: number) => { c.beginPath(); c.moveTo(d, 0); c.lineTo(w - d, 0); c.lineTo(w - d * 1.4, h * 0.62); c.lineTo(w * 0.84 - d, h * 0.66); c.lineTo(w - d, h * 0.70); c.lineTo(w * 0.93 - d, h - d * 2); c.lineTo(w * 0.7, h * 0.88 - d); c.lineTo(w * 0.55, h - d * 2.5); c.lineTo(w * 0.36, h * 0.84 - d); c.lineTo(w * 0.16 + d, h * 0.95 - d); c.lineTo(d, h * 0.8); c.fill(); };
      c.fillStyle = INK; edge(0); c.globalCompositeOperation = 'source-atop'; c.fillStyle = SUN; edge(6);
      c.fillStyle = '#e8923c'; for (let y = 10; y < h; y += 74) { c.beginPath(); c.moveTo(20, y); c.quadraticCurveTo(w * 0.5, y + 40, w * 0.62, y + 66); c.quadraticCurveTo(w * 0.35, y + 46, 20, y); c.fill(); }
      c.fillStyle = CORAL; c.fillRect(6, h * 0.70, w - 12, 20); c.fillStyle = CREAM; c.fillRect(6, h * 0.76, w - 12, 9);
    });
    const end = new Ribbon(V(8.6, -14.5, -8.5), V(0, 1, 0.3), mat.toon('#ffffff', { map: endMap, side: THREE.DoubleSide, alphaTest: 0.5, emissive: '#ffffff', emissiveMap: endMap, emissiveIntensity: 0.12, opacity: 1 }), { length: 23, width: 5.2, points: 13, stiffness: 0.08, damping: 2.4, taper: 1.2 });
    torso.add(end.mesh);

    // --- brush strokes of energy behind the head
    const brush = canvasTexture(512, 128, (c, w, h) => {
      const edge = (k: number) => Math.pow(Math.sin(Math.min(1, k * 1.25 + 0.02) * Math.PI * 0.5), 0.8); c.lineCap = 'round';
      for (let i = 0; i < 150; i++) { // hairs of a wide brush: together at the start, running dry at the end
        const y = (rnd() * 2 - 1), m = 1 - Math.abs(y) ** 3 * 0.5, x1 = w * (0.45 + 0.53 * Math.pow(rnd(), 0.6)) * m, g = 205 + rnd() * 50; c.strokeStyle = `rgb(${g},${g},${g})`; c.lineWidth = 2 + rnd() * 4;
        c.beginPath(); for (let q = 0; q <= 10; q++) { const X = 5 + (x1 - 5) * (q / 10); c.lineTo(X, h / 2 + y * h * 0.44 * edge(X / w) + Math.sin(X * 0.02 + i) * 1.5); } c.stroke();
      }
    });
    // They run in arcs with the wind: up from the left, over the head and away to the right.
    const D = Math.PI / 180, swirl: THREE.BufferGeometry[] = [], arcs: [number, number, number, number, number, string, number][] = [ // radius, from, to (degrees), width, spread, colour, delay
      [20.5, 208, 44, 6.4, 12, CORAL, 0], [17.0, 190, 20, 3.4, 9, TEAL, 0.12], [26.5, 160, 24, 1.5, 4, '#ffe3bd', 0.3], [25.5, 134, -14, 7.2, 13, '#25c4b4', 0.22], [21.0, 198, 86, 1.1, 14, INK, 0.05], [22.0, 72, -30, 4.0, 5, '#ff8f6e', 0.4], [31.0, 176, 96, 2.8, 5, TEAL, 0.34], [24.0, 104, -4, 1.0, 9, INK, 0.45],
    ];
    arcs.forEach(([r, a0, a1, w, sp, col, d], i) => {
      const g = sheet(30, 1, (u, v, o) => { const a = lerp(a0, a1, u) * D, R = r + sp * u * u + (v - 0.5) * w * Math.pow(Math.sin(Math.min(1, 0.12 + u * 1.9) * Math.PI * 0.5), 0.7) * (1 - 0.35 * u); return o.set(Math.cos(a) * R * 0.96, Math.sin(a) * R, -11 - i * 0.6 - 3 * u); });
      const c = new THREE.Color(col).convertLinearToSRGB(), arr = new Float32Array(g.attributes.position.count * 3); for (let k = 0; k < arr.length; k += 3) { arr[k] = c.r; arr[k + 1] = c.g; arr[k + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
      const n = g.attributes.normal as THREE.BufferAttribute; for (let k = 0; k < n.count; k++) n.setXYZ(k, d, i * 0.37, 0); swirl.push(g);
    });
    const uSw = { map: { value: brush }, uHead: { value: 0 }, uTail: { value: 0 }, uT: uHair.uT };
    const strokes = new THREE.Mesh(join(swirl), new THREE.ShaderMaterial({ uniforms: uSw, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
      vertexShader: `attribute vec3 color; uniform float uT; varying vec2 vUv; varying vec3 vC; varying vec2 vD; void main(){ vUv=uv; vC=color; vD=normal.xy; float a=0.05*sin(uT*3.0+normal.y*9.0)+0.03*sin(uT*17.0+normal.y*20.0)*uv.x; vec3 p=position; p.xy=mat2(cos(a),sin(a),-sin(a),cos(a))*p.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0); }`,
      fragmentShader: `uniform sampler2D map; uniform float uHead,uTail; varying vec2 vUv; varying vec3 vC; varying vec2 vD;
        void main(){ vec4 t=texture2D(map,vec2(vUv.x*0.97,fract(vUv.y*0.96+0.02))); float rag=texture2D(map,vec2(0.62,vUv.y)).r*0.10+0.05*sin(vUv.y*40.0+vD.y*30.0);
          float hd=uHead-vD.x, tl=uTail-vD.x; float on=step(vUv.x+rag,hd*1.15)*step(tl*1.15,vUv.x-rag*0.6+0.03); if(t.a*on<0.4) discard; gl_FragColor=vec4(vC*(0.72+0.34*pow(t.r,0.4545)),1.0); }` }));
    strokes.frustumCulled = false; strokes.renderOrder = -20; strokes.position.y = 2; air.add(strokes);

    // --- temper mark and nervous drop
    const veinMap = canvasTexture(256, 256, (c) => {
      c.translate(128, 128); c.lineJoin = 'round';
      for (const [col, lw] of [[INK, 40], [CREAM, 24], ['#ff2f4e', 0]] as [string, number][]) for (let i = 0; i < 4; i++) {
        c.save(); c.rotate((i * Math.PI) / 2 + 0.12); c.beginPath(); c.moveTo(18, 92); c.quadraticCurveTo(26, 26, 92, 18); c.quadraticCurveTo(98, 34, 90, 42); c.quadraticCurveTo(52, 52, 42, 90); c.quadraticCurveTo(32, 98, 18, 92); c.closePath(); c.fillStyle = c.strokeStyle = col; c.fill(); if (lw) { c.lineWidth = lw; c.stroke(); } c.restore();
      }
    });
    const mark2 = (g: THREE.BufferGeometry, m: THREE.Material, w: number, line = INK) => { const o = new THREE.Group(); o.add(new THREE.Mesh(g, m), outline(g, w, line)); head.add(o); return o; };
    const vein = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), mat.glow('#ffffff', { map: veinMap, transparent: true, depthWrite: false })); vein.renderOrder = 30; head.add(vein); vein.position.set(4.9, 12.0, 10.2);
    const dropG = new THREE.LatheGeometry([[0.001, -1.15], [0.55, -1.0], [0.86, -0.55], [0.86, -0.15], [0.62, 0.45], [0.3, 1.1], [0.09, 1.65], [0.001, 1.95]].map(([x, y]) => new THREE.Vector2(x, y)), 18);
    const drop = mark2(dropG, mat.toon('#8fd8ff', { emissive: '#63bdf5', emissiveIntensity: 0.45 }), 0.12);
    const gl = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), mat.glow('#ffffff')); gl.scale.set(1, 1.7, 0.5); gl.position.set(-0.35, -0.2, 0.78); drop.add(gl);

    // --- wind-blown leaves, paper, and sparkles
    const bits = new Particles({ max: 90, cols: 4, rows: 2, fadeIn: 0.08, fadeOut: 0.25, map: canvasTexture(512, 256, (c) => {
      const cell = (i: number, f: () => void) => { c.save(); c.translate((i % 4) * 128 + 64, Math.floor(i / 4) * 128 + 64); c.lineJoin = 'round'; c.strokeStyle = INK; c.lineWidth = 7; f(); c.restore(); };
      const leaf = (a: string, b: string) => { c.fillStyle = a; c.beginPath(); c.moveTo(-50, 10); c.quadraticCurveTo(-14, -42, 50, -14); c.quadraticCurveTo(12, 42, -50, 10); c.fill(); c.stroke(); c.fillStyle = b; c.beginPath(); c.moveTo(-44, 9); c.quadraticCurveTo(0, 4, 46, -12); c.quadraticCurveTo(10, 34, -44, 9); c.fill(); c.lineWidth = 4; c.beginPath(); c.moveTo(-50, 10); c.quadraticCurveTo(0, 2, 44, -12); c.stroke(); };
      cell(0, () => leaf('#35c9a6', '#1c9b8c')); cell(1, () => leaf('#ff8a5e', '#e2553f'));
      cell(2, () => { c.fillStyle = '#fff6e2'; c.beginPath(); c.moveTo(-42, -30); c.lineTo(30, -44); c.lineTo(46, 20); c.lineTo(22, 14); c.lineTo(8, 40); c.lineTo(-34, 32); c.lineTo(-26, 6); c.closePath(); c.fill(); c.stroke(); c.lineWidth = 3; for (const y of [-16, -2, 12]) { c.beginPath(); c.moveTo(-24, y); c.lineTo(24, y - 9); c.stroke(); } });
      cell(3, () => { c.fillStyle = '#ffe9c4'; c.beginPath(); c.moveTo(-30, -22); c.lineTo(38, -30); c.lineTo(20, 30); c.lineTo(-8, 12); c.lineTo(-40, 26); c.closePath(); c.fill(); c.stroke(); });
      cell(4, () => { c.fillStyle = '#fff'; star4(c, 56, 0.16); c.fill(); }); cell(5, () => { c.fillStyle = '#ffe07a'; star4(c, 46, 0.3); c.fill(); c.lineWidth = 5; c.stroke(); });
      cell(6, () => { c.fillStyle = '#fff'; c.beginPath(); c.ellipse(0, 0, 58, 5, 0, 0, TAU); c.fill(); });
    }) });
    air.add(bits.mesh);

    // --- skin: hatching on the cheeks, the hard shadow of band and fringe
    const paint = new FacePaint();
    { const c = paint.make; c.lineCap = 'round';
      for (const [ids, s] of [[[50, 205, 101, 118], -1], [[280, 425, 330, 347], 1]] as [number[], number][]) {
        const [x, y] = paint.mid(...ids), p = new Path2D(); p.ellipse(x + s * 8, y + 4, 62, 36, 0, 0, TAU); paint.soft(c, p, '#ff5b4d', 22, 0.38);
        c.strokeStyle = '#f0443a'; for (let i = 0; i < 4; i++) { c.globalAlpha = 0.9; c.lineWidth = 7; const q = x + s * 8 + (i - 1.5) * 25; c.beginPath(); c.moveTo(q + 8, y - 17 + Math.abs(i - 1.5) * 3); c.lineTo(q - 8, y + 21 - Math.abs(i - 1.5) * 3); c.stroke(); const g = paint.fx; g.strokeStyle = 'rgb(0,0,150)'; g.lineWidth = 9; g.lineCap = 'round'; g.beginPath(); g.moveTo(q + 8, y - 17); g.lineTo(q - 8, y + 21); g.stroke(); } c.globalAlpha = 1;
      }
      paint.shadeTop(0.13, 0.75);
      const lip = paint.path(LIPS); paint.soft(c, lip, '#c2453f', 6, 0.16);
    }

    const uS = { uSurge: { value: 0 } };
    const lines = new Overlay(`vec2 q=p/vec2(uAspect,1.0), m=uv-vec2(0.5,0.53); float r=length(m*vec2(0.94,1.0)), clear=smoothstep(uFaceR*1.25,uFaceR*2.1,length(p)); float an=atan(q.y,q.x)/6.28318+0.5; float tk=floor(uTime*12.0);
      float sg=clamp(uSurge,0.0,1.0);
      for(int L=0;L<2;L++){ float N=L==0?84.0:150.0, id=floor(an*N), h=hash21(vec2(id,tk+float(L)*31.0)), h2=hash21(vec2(id+7.0,tk*1.7+3.0)), f=abs(fract(an*N)-0.5);
        float st=mix(0.50,0.33,sg)+h2*mix(0.22,0.2,sg), on=step(h,mix(0.34,0.72,sg)), w=0.5*smoothstep(st,st+0.42,r)*(0.35+0.65*h2), aa=0.0002*N/max(length(q),0.05);
        float ln=on*(1.0-smoothstep(w-aa,w+aa,f))*step(st,r);
        vec3 c=h2>0.74?vec3(1.0,0.96,0.88):(h2<0.2*sg?vec3(1.0,0.42,0.33):vec3(0.10,0.06,0.19)); col=mix(col,c,ln); a=max(a,ln*0.94); }
      // printed dots in the corners
      vec2 g=mat2(0.7071,-0.7071,0.7071,0.7071)*vec2(uv.x*uAspect,uv.y)*74.0; float d=length(fract(g)-0.5), k=smoothstep(0.46,0.90,r)*0.70; float dt=1.0-smoothstep(k-0.09,k+0.03,d+0.06);
      vec3 dc=mix(vec3(0.09,0.62,0.60),vec3(1.0,0.42,0.33),step(0.0,m.x)); float da=dt*0.55*(1.0-a); col=(col*a+dc*da)/max(a+da,0.001); a=a+da; a*=uAmount*clear;`, { uniforms: uS, head: 'uniform float uSurge;' });

    const eyes = new AnimeEyes(EYES); head.add(eyes.mesh);
    const lag = new Wobble(2.2, 0.3, 1), surge = new Spring(0, 2.6, 0.45), vs = new Spring(0, 4, 0.35), ds = new Spring(0, 3.2, 0.4);
    const v = V(), W = V(); let slide = 0, head01 = 0, tail01 = 0;
    return {
      head, torso, air, paint, warps: eyes.warps, overlays: [lines],
      grade: { contrast: 1.1, saturation: 1.22, shadows: '#1c1550', highlights: '#fff2dc', toning: 0.14 },
      update(f, dt, t, reveal, beat) {
        const e = f.expr, open = e.mouthOpen, step = Math.min(dt, 0.04);
        eyes.update(f, dt, t, reveal, beat);
        lag.step(f, dt); const sg = Math.max(0, surge.step(open, dt));
        // hair: the gusts follow the music, and the speech
        uHair.uT.value = t; uHair.uGust.value = 0.8 + 0.35 * beat.pulse + sg * 0.9; uHair.uLag.value.set(lag.rz * 6 + 0.3 * Math.sin(t * 1.7), lag.rx * 5 + 0.25 * beat.pulse, 0); uHair.uSurge.value = sg;
        const k = pop(reveal, 0.05, 0.6, 1.2); hair.scale.setScalar(lerp(0.6, 1, k)); hair.visible = reveal > 0.06;
        const b = pop(reveal, 0.3, 0.45, 1.6); band.scale.setScalar(lerp(1.25, 1, b)); band.visible = reveal > 0.3;
        tails.forEach((r, i) => {
          const g = 1 + 0.35 * Math.sin(t * 2.3 + i * 2) + 0.2 * Math.sin(t * 5.1 + i) + sg * 0.9; r.wind.set(1500 * g, 560 + 330 * Math.sin(t * 3.1 + i * 1.4) + sg * 300, -160);
          for (let n = 1; n < r.pts.length; n++) { const a = Math.sin(t * 15 - n * 0.85 + i * 2) * 2600 * (0.4 + n / r.pts.length) * step * step; r.pts[n].y += a; r.pts[n].z += a * 0.45; }
          r.update(f.matrix, dt, pop(reveal, 0.4 + i * 0.08, 0.45, 0.6)); r.mesh.visible = reveal > 0.4;
        });
        // scarf
        const sk = pop(reveal, 0.15, 0.5, 1.1); scarf.scale.set(lerp(1.3, 1, sk), sk, lerp(1.3, 1, sk)); scarf.position.y = -15 * (1 - sk); scarf.visible = reveal > 0.15;
        torso.updateWorldMatrix(true, false); end.wind.set(1500 + 420 * Math.sin(t * 2.7) + sg * 900, 460 + 260 * Math.sin(t * 3.7 + 1), -120);
        for (let n = 1; n < end.pts.length; n++) end.pts[n].y += Math.sin(t * 11 - n * 0.8) * 1500 * step * step;
        end.update(torso.matrixWorld, dt, pop(reveal, 0.35, 0.5, 0.6)); end.mesh.visible = reveal > 0.35;
        // strokes sweep over the head while the mouth is open (and once on arrival), then run out to the right
        const blow = open > 0.42 || (reveal > 0.05 && reveal < 0.6 && t < 1);
        if (blow) { head01 = Math.min(1.6, head01 + dt * 4.2); if (tail01 > 0.3) { tail01 = 0; head01 = 0; } } else if (head01 > 0) { tail01 += dt * 2.9; if (tail01 > 1.6) head01 = tail01 = 0; else head01 = Math.min(1.6, head01 + dt * 4.2); }
        uSw.uHead.value = head01; uSw.uTail.value = tail01; strokes.visible = head01 > 0 && reveal > 0.02; strokes.scale.setScalar(1 + sg * 0.06);
        // marks
        const an = vs.step(e.browDown > 0.45 ? 1 : 0, dt), vk = Math.max(0, an) * (0.92 + 0.22 * beat.pulse + 0.06 * Math.sin(t * 22)); vein.visible = vk > 0.03 && reveal > 0.3; vein.scale.setScalar(Math.max(0.001, vk * 1.35 * reveal)); vein.rotation.z = 0.05 + 0.08 * Math.sin(t * 3);
        const worry = Math.max(clamp01((e.browSkew - 0.35) * 3) * (1 - e.wink), clamp01((e.kiss - 0.35) * 3)); const dk = Math.max(0, ds.step(worry > 0.4 ? 1 : 0, dt)); slide = worry > 0.4 ? damp(slide, 1, 0.9, dt) : 0;
        drop.visible = dk > 0.03; drop.scale.setScalar(Math.max(0.001, dk * 1.5 * reveal)); drop.position.set(8.0 + slide * 0.35, 5.6 - slide * 5.2, 6.3 - slide * 0.5); drop.rotation.z = -0.12 + lag.rz * 0.8;
        // things in the wind
        bits.stream((6 + sg * 26) * detail, dt, () => { const paper = Math.random() < 0.42, front = Math.random() < 0.2; const y = Math.random() * 44 - 18; return { x: -26 - Math.random() * 6, y, z: front ? 13 + Math.random() * 5 : -7 - Math.random() * 14, vx: 34 + Math.random() * 26 + sg * 34, vy: 4 + Math.random() * 9, life: 1.5 + Math.random() * 0.6, s0: (front ? 1.7 : 2.4) + Math.random() * 1.3, s1: 2.2, rot: Math.random() * 6, vr: 3 + Math.random() * 6, frame: paper ? 2 + (Math.random() < 0.5 ? 1 : 0) : Math.random() < 0.6 ? 0 : 1, sway: 9, gravity: -2, tumble: 0.75 }; });
        if (eyes.wink) {
          const i = eyes.winkSide; v.copy(eyes.center[i]); v.x += i ? 3.1 : -3.1; v.y += 1.7; v.z += 2; v.applyQuaternion(f.quat);
          bits.emit({ x: v.x, y: v.y, z: v.z, vx: (i ? 1 : -1) * 6, vy: 8, life: 0.6, s0: 2.5, s1: 7.5, rot: -0.2, vr: 0.9, frame: 5 });
          for (let n = 0; n < 7; n++) { W.set(Math.random() * 2 - 1, Math.random() * 2 - 0.6, 0.3).normalize(); bits.emit({ x: v.x, y: v.y, z: v.z, vx: W.x * 17, vy: W.y * 17, vz: 3, drag: 2.4, gravity: 12, life: 0.7 + Math.random() * 0.4, s0: 1.7, s1: 0.4, vr: 4, frame: n % 2 ? 4 : 5 }); }
        }
        if (f.on.mouthOpen) for (let n = 0; n < 16 * detail; n++) { const a = rnd() * TAU; bits.emit({ x: Math.cos(a) * 13, y: 2 + Math.sin(a) * 13, z: -9, vx: Math.cos(a) * 46 + 14, vy: Math.sin(a) * 42 + 8, drag: 1.1, life: 1.2, s0: 3, s1: 2.4, rot: a, vr: 7, frame: n % 4, tumble: 0.75 }); }
        bits.opacity = clamp01(reveal * 1.4); bits.update(dt);
        uS.uSurge.value = clamp01(sg * 1.05 + (1 - smooth01((reveal - 0.35) * 2)) * 0.8);
      },
      dispose() { eyes.dispose(); paint.dispose(); lines.dispose(); bits.dispose(); for (const r of [...tails, end]) r.dispose(); },
    };
  },
};

function star4(c: CanvasRenderingContext2D, r: number, waist: number) { c.beginPath(); for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4, q = i % 2 ? r * waist : r; c.lineTo(Math.sin(a) * q, -Math.cos(a) * q); } c.closePath(); }
/** Our mark: a sun drawn in one brush spiral, rays of uneven length leaning with the wind, cut by two gusts. */
function sunburst(c: CanvasRenderingContext2D, x: number, y: number, r: number) {
  c.save(); c.translate(x, y); c.lineCap = c.lineJoin = 'round';
  c.fillStyle = CREAM; c.strokeStyle = INK;
  for (let pass = 0; pass < 2; pass++) for (let i = 0; i < 11; i++) {
    const a = (i / 11) * TAU - 0.2, l = r * [1.12, 0.86, 1.0, 0.8, 1.16, 0.9, 1.04, 0.82, 1.1, 0.88, 0.98][i], n = a + 0.17, w = 0.13;
    c.beginPath(); c.moveTo(Math.cos(a - w) * r * 0.60, Math.sin(a - w) * r * 0.60); c.quadraticCurveTo(Math.cos(a) * l * 0.86, Math.sin(a) * l * 0.86, Math.cos(n) * l, Math.sin(n) * l); c.quadraticCurveTo(Math.cos(a + w * 2) * l * 0.72, Math.sin(a + w * 2) * l * 0.72, Math.cos(a + w) * r * 0.60, Math.sin(a + w) * r * 0.60); c.closePath();
    if (pass) { c.fillStyle = i % 2 ? '#ffd27a' : CREAM; c.fill(); } else { c.lineWidth = 11; c.stroke(); }
  }
  const spiral = () => { c.beginPath(); for (let i = 0; i <= 60; i++) { const k = i / 60, a = k * TAU * 1.85 + 0.6, q = r * 0.47 * Math.pow(k, 0.85); c.lineTo(Math.cos(a) * q, Math.sin(a) * q); } c.stroke(); };
  c.strokeStyle = INK; c.lineWidth = r * 0.30; spiral(); c.strokeStyle = CREAM; c.lineWidth = r * 0.17; spiral();
  c.restore();
}
export default def;
