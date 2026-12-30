import { THREE, V, mat, patch, canvasTexture, Particles, FacePaint, Overlay, mark, pop, Spring, clamp01, damp, lerp, TAU, type VibeDef } from '../kit/index.ts';

type Geo = THREE.BufferGeometry;
/** Our sixteen colours; everything in this vibe is made of them. */
const PAL = ['#1b1430', '#3b2a78', '#7048d8', '#48b4ff', '#38e0a4', '#17905f', '#ffe34a', '#ffa41f', '#ff5a48', '#d22a68', '#ff8cc8', '#fff2d2', '#e3a765', '#87452c', '#8f8fb8', '#ffffff'];
const [INK, DEEP, VIO, SKY, MINT, , LEMON, AMBER, CORAL, BERRY, PINK, CREAM, , BROWN, GREY, WHITE] = PAL.keys();
const LIN = PAL.map((c) => new THREE.Color(c));

/** A thing made of small cubes. Later cubes replace earlier ones; colour -1 takes a cube away. */
class Vox {
  private m = new Map<number, [number, number]>();
  private k = (x: number, y: number, z: number) => (x + 64) * 16384 + (y + 64) * 128 + (z + 64);
  set(x: number, y: number, z: number, c: number, glow = 0) { if (c < 0) this.m.delete(this.k(x, y, z)); else this.m.set(this.k(x, y, z), [c, glow]); return this; }
  box(x: number, y: number, z: number, w: number, h: number, d: number, c: number, glow = 0) { for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) for (let l = 0; l < d; l++) this.set(x + i, y + j, z + l, c, glow); return this; }
  /** Rows of a picture, top row first; the key gives a colour for each letter. */
  art(rows: string[], key: Record<string, number>, x: number, y: number, z: number, d = 1, glow = 0) { rows.forEach((r, j) => [...r].forEach((q, i) => { if (key[q] !== undefined) this.box(x + i, y + rows.length - 1 - j, z, 1, 1, d, key[q], glow); })); return this; }
  /** Only the faces that can be seen, with soft shade in the corners. uv runs over each single face: the shader rounds the edges with it. */
  build(u: number, ox = 0, oy = 0, oz = 0): Geo {
    const P: number[] = [], N: number[] = [], U: number[] = [], K: number[] = [], G: number[] = [], I: number[] = [], has = (x: number, y: number, z: number) => this.m.has(this.k(x, y, z)), AO = [0.5, 0.7, 0.86, 1];
    for (const [key, [c, glow]] of this.m) {
      const p = [Math.floor(key / 16384) - 64, (Math.floor(key / 128) % 128) - 64, (key % 128) - 64];
      for (let ax = 0; ax < 3; ax++) for (const s of [1, -1]) {
        const n = [0, 0, 0]; n[ax] = s; if (has(p[0] + n[0], p[1] + n[1], p[2] + n[2])) continue;
        const a = (ax + 1) % 3, b = (ax + 2) % 3, i0 = P.length / 3, sh: number[] = [];
        for (const [i, j] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
          const v = [p[0], p[1], p[2]]; v[ax] += s > 0 ? 1 : 0; v[a] += i; v[b] += j; P.push(v[0] * u + ox, v[1] * u + oy, v[2] * u + oz); N.push(...n); U.push(i, j);
          const e = [p[0] + n[0], p[1] + n[1], p[2] + n[2]], q = [...e], r = [...e], w = [...e]; q[a] += i ? 1 : -1; r[b] += j ? 1 : -1; w[a] += i ? 1 : -1; w[b] += j ? 1 : -1;
          const A = has(q[0], q[1], q[2]), B = has(r[0], r[1], r[2]), o = A && B ? 0 : 3 - +A - +B - +has(w[0], w[1], w[2]); sh.push(o); const l = LIN[c], f = AO[o]; K.push(l.r * f, l.g * f, l.b * f); G.push(glow);
        }
        const t = sh[0] + sh[2] > sh[1] + sh[3] ? [0, 1, 2, 0, 2, 3] : [1, 2, 3, 1, 3, 0]; if (s < 0) t.reverse(); for (const q of t) I.push(i0 + q);
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3)); g.setAttribute('aGlow', new THREE.Float32BufferAttribute(G, 1)); g.setIndex(I); return g;
  }
}
/** Enamelled cubes: rounded edges by light alone, a little light of their own, and gems that beat. */
const voxM = (uPulse: { value: number }, o: THREE.MeshStandardMaterialParameters = {}) => patch(mat.std({ vertexColors: true, roughness: 0.34, metalness: 0, envMapIntensity: 0.9, defines: { USE_UV: '' }, ...o } as THREE.MeshStandardMaterialParameters), 'vox', (s) => {
  s.uniforms.uPulse = uPulse; s.vertexShader = 'attribute float aGlow; varying float vGlow;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow=aGlow;');
  s.fragmentShader = 'varying float vGlow; uniform float uPulse;\n' + s.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
    vec2 bq=(vUv-0.5)*2.0, dx=dFdx(vUv), dy=dFdy(vUv); float fw=max(length(dx),length(dy)); vec2 be=smoothstep(0.70,1.0,abs(bq))*sign(bq)*smoothstep(0.45,0.12,fw);
    vec3 px=-dFdx(vViewPosition), py=-dFdy(vViewPosition); float dt=dx.x*dy.y-dy.x*dx.y; vec3 T=(px*dy.y-py*dx.y)*sign(dt), B=(py*dx.x-px*dy.x)*sign(dt); T/=max(length(T),1e-6); B/=max(length(B),1e-6);
    normal=normalize(normal+(T*be.x+B*be.y)*0.85); float groove=max(smoothstep(0.90,1.0,abs(bq.x)),smoothstep(0.90,1.0,abs(bq.y)))*smoothstep(0.4,0.1,fw);`)
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ndiffuseColor.rgb*=1.0-0.38*groove; totalEmissiveRadiance+=vColor.rgb*(0.10+vGlow*(0.35+1.1*uPulse));');
});

// --- flat pictures, one letter per pixel
const HEART = ['.oo.oo.', 'orrorro', 'orwrrro', 'orrrrro', '.orrro.', '..oro..', '...o...'];
const DIGIT = ['0110 1001 1001 1001 1001 0110', '0010 0110 0010 0010 0010 0111', '1110 0001 0010 0100 1000 1111', '1111 0001 0110 0001 1001 0110', '1001 1001 1001 1111 0001 0001', '1111 1000 1110 0001 1001 0110', '0110 1000 1110 1001 1001 0110', '1111 0001 0010 0010 0100 0100', '0110 1001 0110 1001 1001 0110', '0110 1001 1001 0111 0001 0110'].map((d) => d.split(' '));
const COIN = ['..oooo..', '.oyyyyo.', 'oyoyyoyo', 'oyyyyyyo', 'oyoyyoyo', 'oyyooyyo', '.oyyyyo.', '..oooo..'];
const nearest = (t: THREE.CanvasTexture) => { t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; return t; };
const blit = (c: CanvasRenderingContext2D, rows: string[], key: Record<string, number>, x: number, y: number) => rows.forEach((r, j) => [...r].forEach((q, i) => { if (key[q] !== undefined) { c.fillStyle = PAL[key[q]]; c.fillRect(x + i, y + j, 1, 1); } }));
let spriteT: THREE.Texture | null = null;
/** Eight sprites of 16 x 16: heart, spark, cube, bolt, arrow, drop, ring, half heart. */
const sprites = () => (spriteT ??= nearest(canvasTexture(64, 32, (c) => {
  const at = (i: number) => [(i % 4) * 16, (i >> 2) * 16];
  let [x, y] = at(0); c.save(); blit(c, HEART, { o: INK, r: CORAL, w: WHITE }, x + 4, y + 4); c.restore();
  [x, y] = at(1); for (const [a, b, w, h, q] of [[7, 2, 2, 12, WHITE], [2, 7, 12, 2, WHITE], [6, 6, 4, 4, LEMON], [5, 5, 1, 1, AMBER], [10, 5, 1, 1, AMBER], [5, 10, 1, 1, AMBER], [10, 10, 1, 1, AMBER]]) { c.fillStyle = PAL[q]; c.fillRect(x + a, y + b, w, h); }
  [x, y] = at(2); c.fillStyle = '#ffffff'; c.fillRect(x + 4, y + 4, 8, 8); c.fillStyle = '#d8d8e8'; c.fillRect(x + 4, y + 10, 8, 2); c.fillRect(x + 10, y + 4, 2, 8);
  [x, y] = at(3); blit(c, ['...ooooo', '..oyyyo.', '..oyyo..', '.oyyo...', '.oyyyooo', 'ooooyyo.', '..oyyo..', '..oyo...', '.oyo....', '.oo.....'], { o: INK, y: LEMON }, x + 4, y + 3);
  [x, y] = at(4); blit(c, ['....oo....', '...ommo...', '..ommmmo..', '.ommmmmmo.', 'ooommmmooo', '..ommmmo..', '..ommmmo..', '..oooooo..'], { o: INK, m: MINT }, x + 3, y + 4);
  [x, y] = at(5); c.fillStyle = PAL[SKY]; c.fillRect(x + 7, y + 3, 2, 10); c.fillStyle = PAL[WHITE]; c.fillRect(x + 7, y + 3, 2, 2);
  [x, y] = at(6); blit(c, COIN, { o: BROWN, y: LEMON }, x + 4, y + 4);
  [x, y] = at(7); blit(c, ['.oooooo.', 'oppppppo', 'opwppppo', 'oppppppo', 'oppppppo', '.oooooo.'], { o: INK, p: PINK, w: WHITE }, x + 4, y + 5);
})));

/** Player One: a voxel crown with a square fox that never stops running, coins for smiles, sunglasses for winks. */
const def: VibeDef = {
  id: 'pixel',
  colors: ['#7048d8', '#ffe34a'],
  create({ rnd, detail }) {
    const head = new THREE.Group(), air = new THREE.Group(), uPulse = { value: 0 }, vm = voxM(uPulse), PEAKS = 8;

    // --- the crown: a round wall of gold with stepped points, a violet band and gems that beat
    const crown = new THREE.Group(), CU = 1.12, CR = 8.5; crown.position.set(0, 8.1, -2.7); crown.rotation.x = 0.02; head.add(crown);
    const cv = new Vox(), topAt = (a: number) => { const q = ((((a / TAU) * PEAKS + 0.5) % 1) + 1) % 1; return Math.round(3.4 * Math.max(0, 1 - Math.abs(q - 0.5) * 2.6)); };
    for (let x = -10; x <= 9; x++) for (let z = -10; z <= 9; z++) {
      const X = x + 0.5, Z = z + 0.5, r = Math.hypot(X, Z), a = Math.atan2(X, Z); if (r > CR + 0.25) continue;
      if (r < CR - 1.1) { if (z < 7) cv.set(x, 1, z, (x + z) & 1 ? DEEP : VIO); continue; }
      cv.set(x, 0, z, AMBER); cv.set(x, 1, z, VIO); cv.set(x, 2, z, VIO); cv.set(x, 3, z, LEMON); const h = topAt(a); for (let j = 0; j < h; j++) cv.set(x, 4 + j, z, j === h - 1 && h > 2 ? CREAM : j ? LEMON : AMBER);
    }
    for (let i = 0; i < PEAKS; i++) { const a = (i / PEAKS) * TAU, xs = i % 4 === 0 ? [-1, 0] : [0]; for (const d of xs) { const x = i % 4 === 0 && i % 8 === 0 ? d : Math.floor(Math.sin(a) * (CR - 0.4)), z = Math.floor(Math.cos(a) * (CR - 0.4)); cv.box(x, 4 + topAt(Math.atan2(x + 0.5, z + 0.5)), z, 1, 1, 1, [BERRY, MINT, CORAL, SKY][i % 4], 1); } }
    const crownMesh = new THREE.Mesh(cv.build(CU), vm); crown.add(crownMesh); const RIM = 7.9 * CU, RAD = (CR - 0.6) * CU;

    // five lives, set in the band like stones; a lost one goes dark
    const hv = new Vox(), HB = ['.oo.oo.', 'orrorro', 'orwrrro', 'orrrrro', '.orrro.', '..oro..', '...o...']; hv.art(HB, { o: GREY, r: GREY, w: GREY }, -3, -3, -2, 2); hv.art(HB.map((r) => r.replace(/o/g, '.')), { r: WHITE, w: WHITE }, -3, -3, 0, 1, 0.12);
    const livesG = hv.build(0.47, -0.235, 0, 0), lc = livesG.attributes.color as THREE.BufferAttribute; for (let i = 0; i < lc.count; i++) if (lc.getX(i) < 0.4) lc.setXYZ(i, 0.09, 0.05, 0.12);
    const lives = new THREE.InstancedMesh(livesG, vm, 5); lives.frustumCulled = false; crown.add(lives);

    // --- the square fox, three pictures of it: stretch, gather, sit
    const FU = 0.5, foxV = (kind: 0 | 1 | 2) => {
      const v = new Vox(), o = AMBER, c = CORAL;
      v.box(-4, 3, -2, 7, 4, 4, c).box(-4, 3, -2, 7, 1, 4, CREAM).box(-3, 6, -1, 5, 1, 2, o);
      if (kind === 0) v.box(2, 1, -2, 1, 2, 1, BROWN).box(3, 0, -2, 1, 2, 1, INK).box(3, 1, 1, 1, 2, 1, BROWN).box(4, 1, 1, 1, 1, 1, INK).box(-5, 1, -2, 1, 2, 1, BROWN).box(-6, 0, -2, 1, 2, 1, INK).box(-4, 1, 1, 1, 2, 1, BROWN).box(-5, 0, 1, 1, 1, 1, INK);
      else if (kind === 1) for (const [x, z] of [[1, -2], [2, 1], [-4, 1], [-3, -2]]) v.box(x, 1, z, 1, 2, 1, BROWN).box(x, 0, z, 1, 1, 1, INK);
      else for (const [x, z] of [[2, -2], [2, 1], [-3, -2], [-3, 1]]) v.box(x, 1, z, 1, 2, 1, BROWN).box(x, 0, z, 1, 1, 1, INK);
      // tail: a big brush, up or straight back
      if (kind === 0) v.box(-7, 5, -1, 3, 3, 3, c).box(-9, 5, -2, 3, 4, 4, o).box(-11, 6, -1, 2, 3, 3, CREAM); else v.box(-6, 5, -1, 2, 3, 3, c).box(-8, 6, -2, 3, 5, 4, o).box(-8, 11, -1, 3, 2, 3, CREAM);
      // the head is a cube, of course
      v.box(2, 5, -3, 5, 6, 6, c).box(2, 5, -3, 5, 2, 6, CREAM).box(2, 10, -3, 5, 1, 6, o); for (const z of [-3, 2]) v.box(3, 11, z, 2, 2, 1, c).box(3, 13, z, 1, 1, 1, INK).box(4, 11, z, 1, 1, 1, PINK);
      v.box(7, 5, -1, 2, 2, 2, CREAM).box(9, 6, -1, 1, 1, 2, INK).box(7, 7, -1, 1, 1, 2, o); return v.build(FU, 0, 0, 0);
    };
    const fox = new THREE.Group(), frames = ([0, 1, 2] as const).map((k) => { const m = new THREE.Mesh(foxV(k), vm); fox.add(m); return m; }); crown.add(fox);
    const ev = new Vox(); for (const z of [-4, 3]) { ev.box(4, 0, z, 2, 2, 1, INK).set(5, 1, z, WHITE); } for (const z of [-3, 2]) ev.box(7, 0, z, 1, 2, 1, INK).set(7, 1, z, WHITE);
    const foxEyes = new THREE.Mesh(ev.build(FU, 0, -FU, 0), vm); foxEyes.position.y = 8 * FU + FU; foxEyes.scale.z = 0.92; fox.add(foxEyes);

    // --- coins with our own smile on them
    const kv = new Vox(), D = 9; for (let x = 0; x < D; x++) for (let y = 0; y < D; y++) { const r = Math.hypot(x - 4, y - 4); if (r > 4.4) continue; kv.box(x, y, 0, 1, 1, 2, r > 3.3 ? AMBER : LEMON, 0.25); if (r > 3.3) for (const z of [-1, 2]) kv.set(x, y, z, r > 3.3 ? AMBER : LEMON, 0.25); }
    for (const z of [0, 1]) { for (const [x, y] of [[3, 5], [5, 5], [2, 3], [3, 2], [4, 2], [5, 2], [6, 3]]) kv.set(x, y, z, BROWN); } kv.set(3, 6, 0, BROWN).set(5, 6, 0, BROWN).set(3, 6, 1, BROWN).set(5, 6, 1, BROWN);
    const NC = 9, coins = new THREE.InstancedMesh(kv.build(0.4, -1.8, -1.8, -0.4), vm, NC); coins.frustumCulled = false; air.add(coins);
    const coin = Array.from({ length: NC }, () => ({ on: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, a: 0 })); let nextCoin = 0;

    // --- sunglasses: they drop in for a wink
    const gv = new Vox(), LENS = ['ffffffffff', 'fabbbbbbcf', 'faabbwbbcf', '.faabbwcf.', '..fffffff.'];
    for (const s of [0, 1]) { const rows = s ? LENS : LENS.map((r) => [...r].reverse().join('')); gv.art(rows, { f: INK, a: s ? DEEP : BERRY, b: s ? VIO : VIO, c: s ? BERRY : DEEP, w: WHITE }, s ? 1 : -11, 0, 0); } gv.box(-1, 3, 0, 2, 2, 1, INK).box(-12, 4, 0, 1, 1, 1, INK).box(11, 4, 0, 1, 1, 1, INK).box(-13, 4, -13, 1, 1, 14, INK).box(12, 4, -13, 1, 1, 14, INK);
    const shades = new THREE.Group(); shades.add(new THREE.Mesh(gv.build(0.66, 0, -2.0, -0.33), voxM(uPulse, { roughness: 0.12, envMapIntensity: 1.4 }))); head.add(shades);

    // --- the storm for bad moods
    const sv = new Vox(); for (const [x, y, z, w, h, d] of [[-7, 0, -3, 14, 3, 6], [-5, 3, -2, 5, 2, 5], [0, 3, -3, 5, 3, 5], [-9, 0, -2, 2, 2, 4], [7, 0, -2, 2, 2, 4], [-2, 5, -1, 3, 1, 3]]) sv.box(x, y, z, w, h, d, GREY); sv.box(-7, 0, -3, 14, 1, 6, DEEP).box(-9, 0, -2, 2, 1, 4, DEEP).box(7, 0, -2, 2, 1, 4, DEEP); for (const x of [-4, 2]) sv.box(x, 1, 3, 2, 1, 1, INK).box(x < 0 ? x : x + 1, 2, 3, 1, 1, 1, INK); sv.box(-1, 0, 3, 2, 1, 1, INK);
    const storm = new THREE.Mesh(sv.build(0.98, 0, 0, 0), vm); air.add(storm);

    // --- the ring of pixels for the next level
    const NR = 26, ring = new THREE.InstancedMesh(new Vox().set(0, 0, 0, WHITE, 1).build(1.5, -0.75, -0.75, -0.75), vm, NR); ring.frustumCulled = false; air.add(ring); for (let i = 0; i < NR; i++) ring.setColorAt(i, LIN[[MINT, LEMON, PINK, SKY][i % 4]]);

    // --- hearts and score
    const HW = 46, HH = 10, hcv = document.createElement('canvas'); hcv.width = HW; hcv.height = HH; const hc = hcv.getContext('2d')!, hudT = nearest(new THREE.CanvasTexture(hcv)); hudT.colorSpace = THREE.SRGBColorSpace;
    const hudM = new THREE.MeshBasicMaterial({ map: hudT, transparent: true, alphaTest: 0.5, toneMapped: false, depthWrite: false }), hud = new THREE.Mesh(new THREE.PlaneGeometry(HW * 0.38, HH * 0.38), hudM); hud.renderOrder = 48; air.add(hud);
    let shown = '', score = 0, target = 0, hearts = 5, flashN = 0;
    const drawHud = () => {
      const key = `${score}|${flashN > 0 ? Math.floor(flashN * 12) % 2 : 0}`; if (key === shown) return; shown = key; hc.clearRect(0, 0, HW, HH);
            const s = String(score % 100000).padStart(5, '0'), hot = key.endsWith('1'); blit(hc, COIN, { o: INK, y: LEMON }, 1, 1);
      hc.fillStyle = PAL[INK]; for (let i = 0; i < 5; i++) DIGIT[+s[i]].forEach((r, j) => [...r].forEach((q, k) => { if (q === '1') hc.fillRect(13 + i * 6 + k - 1, 2 + j - 1, 3, 3 + (j === 5 ? 1 : 0)); }));
      for (let i = 0; i < 5; i++) DIGIT[+s[i]].forEach((r, j) => [...r].forEach((q, k) => { if (q === '1') { hc.fillStyle = PAL[hot ? MINT : j > 3 ? LEMON : WHITE]; hc.fillRect(13 + i * 6 + k, 2 + j, 1, 1); } })); hudT.needsUpdate = true;
    };

    // --- loose pixels
    const bits = new Particles({ max: Math.round(150 * detail), map: sprites(), cols: 4, rows: 2, fadeIn: 0.02, fadeOut: 0.12, renderOrder: 46 }); air.add(bits.mesh);
    const rgb = PAL.map((h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)), cube = (c: number) => ({ frame: 2, r: rgb[c][0], g: rgb[c][1], b: rgb[c][2] });

    // --- skin: blocky blush, three square freckles, shade under the crown
    const paint = new FacePaint(); paint.shadeTop(0.1, 0.32); const m = paint.make, px = 20;
    for (const [i, s] of [[425, 1], [205, -1]] as const) { const [cx, cy] = paint.at(i), x0 = cx + s * 34, y0 = cy - 34; ['.xxxx.', 'xXXXXx', 'xXXXXx', '.xxxx.'].forEach((r, j) => [...r].forEach((q, k) => { if (q === '.') return; const X = x0 + (k - 3) * px, Y = y0 + (j - 2) * px; m.fillStyle = q === 'X' ? 'rgba(255,82,120,0.62)' : 'rgba(255,120,150,0.42)'; m.fillRect(X, Y, px + 0.5, px + 0.5); })); m.fillStyle = 'rgba(255,240,235,0.75)'; m.fillRect(x0 + (s > 0 ? 0 : -2) * px, y0 - px, px, px); }
    for (const [i, s] of [[425, 1], [205, -1]] as const) { const [cx, cy] = paint.at(i); for (const [a, b] of [[-0.6, 1.4], [1.2, 2.2], [2.7, 1.3]]) { m.fillStyle = PAL[b > 2 ? MINT : LEMON]; m.fillRect(cx + s * (34 + a * 17) - 5, cy + b * 15 - 24, 10, 10); } }

    // --- the picture falls apart into pixels towards its edges; low hills and clouds of the same pixels. It lies behind the props.
    const cu = paint.material.uniforms, uLevel = { value: 0 }, uGloom = { value: 0 };
    const world = new Overlay(`const float N=62.0; vec2 c=floor(vec2(uv.x*uAspect,uv.y)*N), m=(c+0.5)/vec2(uAspect*N,N); vec2 cp=(m-uFace)*vec2(uAspect,1.0); float d=length(vec2(cp.x,cp.y>0.0?cp.y*0.72:cp.y*0.80))/max(uFaceR,0.115), by=B4(c);
      float k=smoothstep(1.95,3.3,d); float on=step(by*0.98+0.01,k);
      vec2 v=uCrop.xy+m*uCrop.zw; if(uFlip>0.5) v.x=1.0-v.x; vec3 q=texture2D(uVideo,clamp(v,0.002,0.998)).rgb; float l=dot(q,vec3(0.3,0.59,0.11)); q=mix(vec3(l),q,1.35)*vec3(1.06,0.95,1.14)+vec3(0.02,0.0,0.05); q=floor(q*5.0+by*0.9)/5.0; q=mix(q,q*vec3(0.55,0.5,0.8),uGloom); col=q; a=on;
      // hills in three steps, scrolling at their own speeds
      float s1=c.x+floor(uTime*5.0), s2=c.x+floor(uTime*2.5)+40.0, s3=c.x+floor(uTime*1.0)+90.0; float h3=floor(7.0+2.6*sin(s3*0.13)+1.6*sin(s3*0.31)), h2=floor(5.0+2.0*sin(s2*0.19+1.0)+1.3*sin(s2*0.43)), h1=floor(2.6+1.2*sin(s1*0.27)+0.9*sin(s1*0.61+2.0));
      if(c.y<h3){ col=c.y>=h3-1.0?vec3(0.55,0.42,0.95):vec3(0.44,0.28,0.85); a=0.92; }
      if(c.y<h2){ col=c.y>=h2-1.0?vec3(0.22,0.88,0.64):vec3(0.09,0.56,0.44); if(c.y<h2-2.0&&mod(s2+c.y*2.0,5.0)<1.0) col=vec3(0.07,0.46,0.40); a=1.0; }
      if(c.y<h1){ col=c.y>=h1-1.0?vec3(1.0,0.89,0.29):vec3(1.0,0.64,0.12); if(mod(s1+c.y*3.0,6.0)<1.0) col=vec3(0.88,0.45,0.10); a=1.0; }
      float fl=hash21(vec2(s2,7.0)); if(fl>0.86&&c.y==h2){ col=fl>0.93?vec3(1.0,0.55,0.78):vec3(1.0,0.95,0.82); a=1.0; }
      // clouds near the top
      float cx=c.x+floor(uTime*1.6), row=floor(N-1.0-c.y); float cl=noise(vec2(cx*0.115,2.0))*7.0+noise(vec2(cx*0.31,8.0))*2.5-4.2; if(row<cl){ col=row>=cl-1.0?vec3(0.78,0.74,0.98):vec3(1.0,0.97,0.90); col=mix(col,col*vec3(0.45,0.42,0.62),uGloom); a=0.95; }
      // scan lines, and a flash of colour bars for a new level
      float sc=step(0.5,fract(uv.y*N*2.0)); col*=1.0-0.10*sc*step(0.5,a); if(a<0.5){ col=vec3(0.10,0.05,0.25); a=0.055*sc*smoothstep(1.0,1.7,d); }
      if(uLevel>0.01){ float w=floor(d*5.0-uTime*16.0); float bar=step(0.55,uLevel*smoothstep(1.5,2.4,d)*(0.75+0.5*by)); vec3 t=mod(w,3.0)<1.0?vec3(1.0,0.89,0.29):mod(w,3.0)<2.0?vec3(0.22,0.88,0.64):vec3(1.0,0.55,0.78); col=mix(col,t,bar*0.72); a=max(a,bar*0.72); } a*=step(by*0.9+0.05,uAmount);`,
      { uniforms: { uVideo: cu.uVideo, uCrop: cu.uCrop, uFlip: cu.uFlip, uLevel, uGloom }, head: 'uniform sampler2D uVideo; uniform vec4 uCrop; uniform float uFlip,uLevel,uGloom; float B2(vec2 a){ a=floor(a); return fract(a.x/2.0+a.y*a.y*0.75); } float B4(vec2 a){ return B2(0.5*a)*0.25+B2(a); }' });
    // Drawn right after the camera picture, and only where nobody's head is: other faces in a group stay clean too.
    world.material.transparent = false; world.material.depthTest = true; world.mesh.renderOrder = -70; world.material.vertexShader = 'varying vec2 uv_; void main(){ uv_=position.xy*0.5+0.5; gl_Position=vec4(position.xy,0.9998,1.0); }';

    // --- the game itself
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = V(), P = V(), v = V(), drop = new Spring(0, 3.2, 0.42), hop = new Spring(0, 4.2, 0.35), lag = { x: 0, y: 0 };
    let cool = 0, from = 0, to = 0, beatN = -1, big = 0, bigFor = 0, gloom = 0, cloudY = 0, lvl = 9, coinT = 0, boltT = 0, foxA = 0, rowT = 0, worn = false;
    const heartOn = new THREE.Color('#ff2440'), heartOff = LIN[DEEP];
    const spin = (a: number, b: number, k: number) => a + (((((b - a + Math.PI) % TAU) + TAU) % TAU) - Math.PI) * k;
    const pay = () => { const c = coin[nextCoin++ % NC], a = rnd() * TAU; c.on = 1.25; c.x = Math.sin(a) * 4; c.y = 17; c.z = Math.cos(a) * 3 - 1; c.vx = Math.sin(a) * (9 + rnd() * 9) + (rnd() - 0.5) * 6; c.vy = 34 + rnd() * 9; c.a = rnd() * 6; target += 10; for (let i = 0; i < 3 * detail; i++) bits.emit({ x: c.x, y: 18, z: c.z + 2, vx: rnd() * 20 - 10, vy: 12 + rnd() * 14, life: 0.45, s0: 2.6, s1: 1.6, frame: 1, gravity: 20 }); };
    return {
      head, air, paint, overlays: [world],
      grade: { exposure: 1.02, contrast: 1.06, saturation: 1.18, shadows: '#2a1660', highlights: '#fff0d8', toning: 0.16, vignette: 0.25, vignetteColor: '#1b1040' },
      update(f, dt, t, reveal, beat) {
        const e = f.expr; if (t < 0.05) { score = target = 0; hearts = 5; bits.list.length = 0; coin.forEach((c) => (c.on = 0)); cool = 0; worn = false; bigFor = big = 0; lvl = 9; drop.x = drop.v = 0; gloom = 0; beatN = Math.floor(beat.pos); from = -3; to = -2; }
        uPulse.value = beat.pulse * 0.8 + (lvl < 1 ? 0.8 : 0); if (!worn && reveal > 0.8) { worn = true; cool = 1.4; }
        // --- the crown lands cube by cube: it grows in steps, like everything here
        const st = (x: number, n = 8) => Math.round(x * n) / n, pc = pop(reveal, 0.02, 0.4, 1.2); hop.step(0, dt); if (f.on.browUp) hop.kick(38); if (f.on.nod) hop.kick(24);
        crown.visible = reveal > 0.02; crown.scale.setScalar(Math.max(0.001, st(pc, 12))); crown.position.y = 8.1 + (1 - clamp01(reveal / 0.4)) * 12 + Math.max(0, st(hop.x, 4)) * 1.1 + (beat.phase < 0.25 ? 0.28 : 0);
        // --- the fox jumps from point to point, one a beat; for a new level it turns round and swells
        if (f.on.mouthOpen) { bigFor = 1.4; lvl = 0; target += 500; hearts = 5; flashN = 1.2; from = foxA / (TAU / PEAKS); to = Math.round(from / PEAKS) * PEAKS; for (let i = 0; i < 30 * detail; i++) { const a = (i / 30) * TAU, c = [MINT, LEMON, PINK, SKY, CORAL][i % 5]; bits.emit({ x: Math.sin(a) * 9, y: 12 + rnd() * 5, z: Math.cos(a) * 7 - 2, vx: Math.sin(a) * (20 + rnd() * 22), vy: 14 + rnd() * 26, vz: Math.cos(a) * 8, life: 0.8 + rnd() * 0.5, s0: 2.2 + rnd() * 2, s1: 1.4, gravity: 46, ...cube(c) }); } for (const s of [-1, 1]) for (let i = 0; i < 4; i++) bits.emit({ x: s * (12.5 + rnd() * 2), y: -10 + i * 5, z: 1, vy: 13, life: 1.1, s0: 5, s1: 5, frame: 4 }); }
        if (e.mouthOpen > 0.45) bigFor = Math.max(bigFor, 0.35); bigFor -= dt; big = damp(big, bigFor > 0 ? 1 : 0, 9, dt);
        const bn = Math.floor(beat.pos); if (bn !== beatN) { beatN = bn; if (bigFor <= 0) { from = Math.round(to); to = from + 1; } else from = to; }
        const u = clamp01(beat.phase * 1.45), ease = u * u * (3 - 2 * u), a = lerp(from, to, ease) * (TAU / PEAKS); foxA = a; const jump = from === to ? Math.abs(Math.sin(beat.pos * Math.PI)) * 0.7 : Math.sin(u * Math.PI) * 2.4 + gloom * -0.6;
        const fr = from === to ? 2 : u > 0.12 && u < 0.88 ? 0 : 1; frames.forEach((q, i) => (q.visible = i === fr)); const fs = pop(reveal, 0.4, 0.3) * lerp(1, 1.5, st(big * (1 - gloom), 5)) * (1 - 0.22 * gloom);
        fox.position.set(Math.sin(a) * RAD, RIM + 0.05 + st(jump, 3) + e.browUp * 1.5 * (1 - big), Math.cos(a) * RAD); fox.rotation.y = spin(a, -Math.PI / 2 + 0.55 + 0.3 * Math.sin(t * 5), big); fox.scale.set(fs, fs * (fr === 1 ? 0.93 : 1) * (1 - 0.3 * gloom), fs); foxEyes.scale.y = Math.max(0.12, 1 - Math.max(e.blinkL * e.blinkR, e.sleepy, (t % 3.1) < 0.12 ? 1 : 0) * 0.9) * (1 + e.eyesWide * 0.25); foxEyes.position.y = 8 * FU + FU * 0.95;
        // --- lives
        for (let i = 0; i < 5; i++) { const an = (i - 2) * 0.43, on = i < hearts, q = on ? 1 + (beat.phase < 0.18 ? 0.12 : 0) : 0.86; P.set(Math.sin(an) * (CR + 0.62) * CU, 1.98 * CU, Math.cos(an) * (CR + 0.62) * CU); E.set(0, an, 0); Q.setFromEuler(E); M.compose(P, Q, S.setScalar(q * Math.max(0.001, st(pop(reveal, 0.35 + i * 0.07, 0.2), 6)))); lives.setMatrixAt(i, M); lives.setColorAt(i, on ? heartOn : heartOff); } lives.instanceMatrix.needsUpdate = true; lives.instanceColor!.needsUpdate = true;
        // --- coins for smiles
        coinT -= dt; if (f.on.smile) { for (let i = 0; i < 4; i++) pay(); coinT = 0.5; hearts = Math.min(5, hearts + 1); } else if (e.smile > 0.5 && coinT < 0) { pay(); coinT = 0.36; }
        coin.forEach((c, i) => { if (c.on > 0) { c.on -= dt; c.vy -= 78 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.a += dt * 11; } const s = c.on > 0 ? Math.min(1, c.on * 8) * reveal : 0; P.set(c.x, c.y, c.z); E.set(0, st(c.a / TAU, 16) * TAU, 0); Q.setFromEuler(E); M.compose(P, Q, S.setScalar(Math.max(0.0001, s * 1.15))); coins.setMatrixAt(i, M); }); coins.instanceMatrix.needsUpdate = true; coins.visible = coin.some((c) => c.on > 0);
        // --- sunglasses: down for a wink (and once when it all begins), up again after a while
        if (f.on.wink) { cool = 2.4; for (let i = 0; i < 5 * detail; i++) bits.emit({ x: rnd() * 16 - 8, y: 3 + rnd() * 3, z: 9, vx: rnd() * 8 - 4, vy: 6 + rnd() * 6, life: 0.6, s0: 2.8, s1: 1.4, frame: 1 }); }
        if (f.on.mouthOpen) cool = Math.min(cool, 0.25); cool -= dt; drop.step(cool > 0 ? 1 : 0, dt); const dn = drop.x; mark(f, v, 168); shades.visible = dn > 0.02 && reveal > 0.3; shades.position.set(0, v.y - 0.35 + st(1 - Math.min(dn, 1.03), 10) * 21, Math.max(5.9, v.z + 0.45) + (1 - clamp01(dn)) * 3); shades.scale.setScalar(clamp01(dn * 5) * clamp01((reveal - 0.3) * 4)); shades.rotation.z = (1 - clamp01(dn)) * 0.5;
        // --- a storm for lowered brows
        const sad = e.browDown > 0.5 || e.frown > 0.65; gloom = damp(gloom, sad ? 1 : 0, sad ? 7 : 4, dt); uGloom.value = gloom * 0.8; cloudY = st(gloom, 8); storm.visible = gloom > 0.06 && reveal > 0.4; storm.scale.setScalar(Math.max(0.001, cloudY * reveal)); storm.position.set(st(Math.sin(t * 1.3), 4) * 1.2, 20.6 + (beat.phase < 0.2 ? 0.3 : 0), 5);
        if (gloom > 0.5) { bits.stream(34 * detail, dt, () => ({ x: rnd() < 0.5 ? rnd() * 17 - 8.5 : (rnd() < 0.5 ? -1 : 1) * (8.6 + rnd() * 2), y: 20, z: -4 - rnd() * 4, vy: -44, life: 0.75, s0: 3.4, s1: 3.4, frame: 5, a: 0.95 })); boltT -= dt; if (boltT < 0) { boltT = 0.55 + rnd() * 0.4; hearts = Math.max(1, hearts - 1); for (const s of [-1, 1]) bits.emit({ x: s * (4.5 + rnd() * 4.5), y: 17.5, z: 7, vy: -14, life: 0.32, s0: 7, s1: 7, frame: 3 }); } } else boltT = 0.25;
        // --- hearts for kisses
        rowT -= dt; if (e.kiss > 0.45 && rowT < 0) { rowT = 0.16; hearts = 5; mark(f, v, 13, 14); v.applyQuaternion(f.quat); const s = rnd() < 0.5 ? -1 : 1; bits.emit({ x: v.x + s * 4.5, y: v.y, z: v.z, vx: s * (13 + rnd() * 8), vy: 5 + rnd() * 9, life: 1.2, s0: 3.4, s1: 5, frame: 0, drag: 1.2, gravity: -10 }); }
        // --- the ring of a new level climbs round the person
        lvl += dt; const rk = lvl / 0.95, live = rk < 1; ring.visible = live && reveal > 0.3; if (live) { const ry = lerp(-15, 21, st(rk, 18)), rr = 13.5 + Math.sin(rk * Math.PI) * 2.5; for (let i = 0; i < NR; i++) { const an = (i / NR) * TAU + t * 1.6; P.set(Math.sin(an) * rr, ry + (i % 2) * 1.5, Math.cos(an) * rr * 0.85 - 3); M.compose(P, Q.identity(), S.setScalar(ry > -9 && ry < 9 && Math.cos(an) > 0.35 ? 0.001 : Math.max(0.001, Math.min(1, (1 - rk) * 4)))); ring.setMatrixAt(i, M); } ring.instanceMatrix.needsUpdate = true; }
        uLevel.value = Math.max(0, 1 - lvl / 0.9);
        // --- score and hearts float above, a little late
        if (score < target) score = Math.min(target, score + Math.max(1, Math.ceil((target - score) * dt * 9))); flashN = Math.max(0, flashN - dt); drawHud();
        lag.x = damp(lag.x, f.vel.x * -0.03, 7, dt); lag.y = damp(lag.y, f.vel.y * -0.03, 7, dt); const up = 26.4 + big * 2.6 + gloom * 2.2; hud.position.set(Math.max(-4, Math.min(4, lag.x)) - f.roll * 14, damp(hud.position.y || up, up, 8, dt) + (beat.phase < 0.2 ? 0.3 : 0), -3); hud.scale.set(Math.max(0.001, st(pop(reveal, 0.6, 0.25), 6)), Math.max(0.001, st(clamp01((reveal - 0.55) / 0.2), 6)), 1); hud.visible = reveal > 0.55;
        bits.stream(5 * detail, dt, () => { const s = rnd() < 0.5 ? -1 : 1; return { x: s * (13 + rnd() * 9), y: -14 + rnd() * 8, z: -8 + rnd() * 8, vy: 7 + rnd() * 6, life: 2.2, s0: 1 + rnd() * 1.5, s1: 0.8, ...cube([MINT, LEMON, PINK, SKY][Math.floor(rnd() * 4)]) }; });
        bits.opacity = reveal > 0.15 ? 1 : 0; bits.update(dt);
      },
      dispose() { for (const g of [head, air]) g.traverse((o) => { const q = o as THREE.Mesh; q.geometry?.dispose(); (q.material as THREE.Material | undefined)?.dispose(); }); hudT.dispose(); bits.dispose(); paint.dispose(); world.dispose(); },
    };
  },
};
export default def;
