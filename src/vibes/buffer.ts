import { THREE, V, mat, patch, lathe, put, tint, canvasTexture, Particles, FacePaint, Overlay, mark, pop, Spring, Wobble, clamp01, smooth01, damp, lerp, noise3, TAU, type VibeDef } from '../kit/index.ts';

type Geo = THREE.BufferGeometry;
type Pen = CanvasRenderingContext2D;
const C = (c: THREE.ColorRepresentation) => new THREE.Color(c);
const INK = '#2a1b4e', PINK = '#ff7ac8', HOT = '#ff4fb0', CYAN = '#54e3f5', VIO = '#8a6bf0', LILAC = '#cfc4f2', PALE = '#efe9ff', MINT = '#7df0c8', SUN = '#ffe08a';

function join(list: Geo[]) {
  const nv = list.reduce((n, g) => n + g.attributes.position.count, 0), idx: number[] = [], out = new THREE.BufferGeometry(); let v = 0;
  for (const g of list) { const n = g.attributes.position.count; if (g.index) for (let k = 0; k < g.index.count; k++) idx.push(g.index.getX(k) + v); else for (let k = 0; k < n; k++) idx.push(k + v); v += n; }
  for (const [k, w] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]] as const) { const a = new Float32Array(nv * w); let o = 0; for (const g of list) { const s = g.attributes[k]; if (s) a.set(s.array as Float32Array, o); else if (k === 'color') a.fill(1, o, o + g.attributes.position.count * w); o += g.attributes.position.count * w; } out.setAttribute(k, new THREE.BufferAttribute(a, w)); }
  return out.setIndex(idx);
}

// ---------------------------------------------------------------- our own window system: tiny letters, frames, pictures
/** Only the letters it needs, five wide at most, seven high, two below the line. */
const FONT: Record<string, string> = {
  T: '11111 00100 00100 00100 00100 00100 00100', h: '1000 1000 1110 1001 1001 1001 1001', i: '1 0 1 1 1 1 1', n: '0000 0000 1110 1001 1001 1001 1001', k: '1000 1000 1001 1010 1100 1010 1001', g: '0000 0000 0111 1001 1001 0111 0001 0001 0110', '.': '0 0 0 0 0 0 1',
  O: '01110 10001 10001 10001 10001 10001 01110', o: '0000 0000 0110 1001 1001 1001 0110', p: '0000 0000 1110 1001 1001 1001 1110 1000 1000', s: '0000 0000 0111 1000 0110 0001 1110', '%': '11001 11010 00010 00100 01000 01011 10011',
  0: '0110 1001 1001 1001 1001 1001 0110', 1: '010 110 010 010 010 010 111', 2: '0110 1001 0001 0010 0100 1000 1111', 3: '1110 0001 0001 0110 0001 0001 1110', 4: '1001 1001 1001 1111 0001 0001 0001', 5: '1111 1000 1110 0001 0001 1001 0110', 6: '0110 1000 1000 1110 1001 1001 0110', 7: '1111 0001 0010 0010 0100 0100 0100', 8: '0110 1001 1001 0110 1001 1001 0110', 9: '0110 1001 1001 0111 0001 0001 0110',
};
function type(c: Pen, s: string, x: number, y: number, col: string, k = 1) { c.fillStyle = col; for (const ch of s) { const rows = FONT[ch].split(' '); rows.forEach((r, j) => [...r].forEach((q, i) => { if (q === '1') c.fillRect(x + i * k, y + j * k, k, k); })); x += (rows[0].length + 1) * k; } return x; }
/** Places of the four windows on their sheet, in pixels. */
const WIN = { think: [0, 0, 58, 38], percent: [60, 0, 58, 38], wave: [120, 0, 58, 38], error: [0, 40, 102, 62] } as const, SW = 180, SH = 104, PXC = 0.235;
/** An empty window: soft corners, a title bar with stripes, three small keys (a drop, a bar, a cross), a sunken field. */
function frame(c: Pen, [x, y, w, h]: readonly number[], bar: [string, string]) {
  c.fillStyle = INK; c.fillRect(x + 1, y, w - 2, h); c.fillRect(x, y + 1, w, h - 2); c.fillStyle = LILAC; c.fillRect(x + 1, y + 1, w - 2, h - 2); c.fillStyle = '#ffffff'; c.fillRect(x + 1, y + 1, w - 3, 1); c.fillRect(x + 1, y + 1, 1, h - 3); c.fillStyle = '#9484cf'; c.fillRect(x + 2, y + h - 2, w - 3, 1); c.fillRect(x + w - 2, y + 2, 1, h - 3);
  const g = c.createLinearGradient(x, 0, x + w, 0); g.addColorStop(0, bar[0]); g.addColorStop(1, bar[1]); c.fillStyle = g; c.fillRect(x + 3, y + 3, w - 6, 8); c.fillStyle = 'rgba(255,255,255,0.35)'; for (let i = 0; i < 3; i++) c.fillRect(x + 14, y + 4 + i * 2, w - 44, 1);
  c.fillStyle = '#fff'; c.fillRect(x + 5, y + 5, 5, 4); c.fillStyle = INK; c.fillRect(x + 7, y + 6, 2, 2); // an eye that watches you
  for (let i = 0; i < 3; i++) { const X = x + w - 27 + i * 8; c.fillStyle = PALE; c.fillRect(X, y + 4, 7, 6); c.fillStyle = INK; if (i === 0) { c.fillRect(X + 3, y + 5, 1, 1); c.fillRect(X + 2, y + 6, 3, 3); } else if (i === 1) c.fillRect(X + 1, y + 7, 5, 1); else for (let k = 0; k < 4; k++) { c.fillRect(X + 1 + k, y + 5 + k, 1, 1); c.fillRect(X + 4 - k, y + 5 + k, 1, 1); } }
  c.fillStyle = '#9484cf'; c.fillRect(x + 4, y + 13, w - 8, h - 17); c.fillStyle = '#fdfbff'; c.fillRect(x + 5, y + 14, w - 9, h - 18);
}
/** A flat picture cut out of small blocks. */
function blocks(rows: string[], key: Record<string, string>, u: number, d: number, ox: number, oy: number): Geo {
  const P: number[] = [], N: number[] = [], K: number[] = [], I: number[] = [], at = (i: number, j: number) => key[rows[j]?.[i] ?? '.'], quad = (v: number[][], n: number[], c: THREE.Color, f = 1) => { const b = P.length / 3; for (const q of v) { P.push(...q); N.push(...n); K.push(c.r * f, c.g * f, c.b * f); } I.push(b, b + 1, b + 2, b, b + 2, b + 3); };
  rows.forEach((r, j) => [...r].forEach((_, i) => { const k = at(i, j); if (!k) return; const c = C(k), x = (i - ox) * u, y = (oy - j) * u, X = x + u, Y = y - u; quad([[x, Y, d], [X, Y, d], [X, y, d], [x, y, d]], [0, 0, 1], c); quad([[X, Y, 0], [x, Y, 0], [x, y, 0], [X, y, 0]], [0, 0, -1], c, 0.7);
    if (!at(i - 1, j)) quad([[x, Y, 0], [x, Y, d], [x, y, d], [x, y, 0]], [-1, 0, 0], c); if (!at(i + 1, j)) quad([[X, Y, d], [X, Y, 0], [X, y, 0], [X, y, d]], [1, 0, 0], c); if (!at(i, j - 1)) quad([[x, y, d], [X, y, d], [X, y, 0], [x, y, 0]], [0, 1, 0], c); if (!at(i, j + 1)) quad([[x, Y, 0], [X, Y, 0], [X, Y, d], [x, Y, d]], [0, -1, 0], c); }));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3)); return g.setIndex(I);
}
const ARROW = ['kk.........', 'kwk........', 'kwwk.......', 'kwwwk......', 'kwwwwk.....', 'kwwwwwk....', 'kwwwwwwk...', 'kwwwwwwwk..', 'kwwwwwwwwk.', 'kwwwwwkkkkk', 'kwwkwwk....', 'kwkskwwk...', 'kk.skwwk...', '....kwwk...', '.....kk....'];

// ---------------------------------------------------------------- the brain
let foldT: THREE.Texture | null = null;
/** Height of the folds at a direction: winding bands of equal width, with a deep cut between the halves. */
const fold = (x: number, y: number, z: number) => { const s = x < 0 ? 7.3 : 0, a = Math.abs(x), w = noise3(a * 2.3 + s, y * 2.3, z * 2.3) * 0.8, q = noise3(a * 2.2 + w + s, y * 2.2 - w, z * 2.2 + w * 0.6 + s) * 3.1 + z * 1.3 + a * 0.9 - y * 0.5, b = Math.abs(Math.sin(q * Math.PI)); return Math.min(1, Math.pow(b, 0.8) * 1.15) * smooth01((a - 0.015) / 0.10); };
const foldMap = () => (foldT ??= canvasTexture(288, 144, (c, w, h) => { const d = c.createImageData(w, h); for (let j = 0; j < h; j++) { const e = (j + 0.5) / h * Math.PI, sy = Math.cos(e), r = Math.sin(e); for (let i = 0; i < w; i++) { const a = ((i + 0.5) / w) * TAU, v = fold(-Math.cos(a) * r, sy, Math.sin(a) * r) * 255; d.data.set([v, v, v, 255], (j * w + i) * 4); } } c.putImageData(d, 0, 0); }, { linear: true }));

/** Brain Buffering: a candy brain that never finishes loading, a waiting ring, windows that leave trails, and a pointer with one goal. */
const def: VibeDef = {
  id: 'buffer',
  colors: ['#ff7ac8', '#8ff0f5'],
  create({ rnd, detail }) {
    const head = new THREE.Group(), air = new THREE.Group(), torso = new THREE.Group(), world = new THREE.Group();
    const uClock = { value: 0 }, uLoad = { value: 0.4 }, uPulse = { value: 0 }, uGl = { value: 0 };

    // --- the brain: solid as far as it has loaded, a wire frame where it hasn't
    const brain = new THREE.Group(); brain.position.set(0, 9.2, -2.4); head.add(brain);
    const bg = new THREE.SphereGeometry(1, 92, 50), bp = bg.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < bp.count; i++) { const x = bp.getX(i), y = bp.getY(i), z = bp.getZ(i), h = fold(x, y, z), a = Math.abs(x), r = 1 + (h - 0.6) * 0.075 - 0.10 * Math.exp(-((x / 0.09) ** 2)) * clamp01(y + 0.6), under = y < -0.15 ? 1 - 0.55 * clamp01((-0.15 - y) * 1.2) : 1; bp.setXYZ(i, (x * 9.6 + Math.sign(x) * 0.12) * r * (1 - 0.10 * clamp01(z) * a), y * 8.7 * r * under + (y < 0 ? 0 : 0.5 * (1 - z * z)), z * 10.0 * r); }
    bg.computeVertexNormals(); { const n = bg.attributes.normal as THREE.BufferAttribute, w = 93; for (let j = 0; j <= 50; j++) { const p = j * w, q = p + 92, v = V(n.getX(p) + n.getX(q), n.getY(p) + n.getY(q), n.getZ(p) + n.getZ(q)).normalize(); n.setXYZ(p, v.x, v.y, v.z); n.setXYZ(q, v.x, v.y, v.z); } }
    const brainM = patch(mat.std({ color: '#ffffff', roughness: 0.26, envMapIntensity: 1.0, bumpMap: foldMap(), bumpScale: 5, side: THREE.DoubleSide, defines: { USE_UV: '' } } as THREE.MeshStandardMaterialParameters), 'brain', (s) => {
      Object.assign(s.uniforms, { uLoad, uClock, uPulse, uFold: { value: foldMap() } }); s.vertexShader = 'varying vec3 vPo;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvPo=position;');
      s.fragmentShader = `varying vec3 vPo; uniform float uLoad,uClock,uPulse; uniform sampler2D uFold; float edgeK; float h1(vec2 q){ q=fract(q*vec2(123.34,456.21)); q+=dot(q,q+45.32); return fract(q.x*q.y); }\n` + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        vec2 gr=vUv*vec2(40.0,22.0), id=floor(gr), f=abs(fract(gr)-0.5); float lat=(vPo.y+4.0)/13.0, cellY=(cos((id.y+0.5)/22.0*3.14159)*-8.7+4.0)/13.0; float ord=cellY*0.80+0.20*h1(id)+0.0*lat; float on=step(ord,uLoad*1.04-0.02); edgeK=0.0;
        float fo=texture2D(uFold,vUv).r; vec3 deep=vec3(0.42,0.06,0.36), top=mix(vec3(1.0,0.30,0.58),vec3(0.62,0.34,0.95),smoothstep(-3.0,9.0,vPo.y+vPo.x*0.35)); top=mix(top,vec3(0.25,0.72,0.95),smoothstep(3.0,10.5,vPo.x+vPo.y*0.4)*0.55); vec3 solid=mix(deep*top,top,smoothstep(0.08,0.72,fo));
        vec2 fw=fwidth(gr); float wire=max(smoothstep(0.5-0.045-fw.x,0.5-0.02,f.x),smoothstep(0.5-0.035-fw.y,0.5-0.02,f.y)); float fresh=on*smoothstep(0.10,0.0,uLoad*1.04-0.02-ord);
        if(on<0.5&&wire<0.35) discard; if(on>0.5&&!gl_FrontFacing) solid*=0.35; diffuseColor.rgb=on>0.5?solid:vec3(0.05,0.35,0.50); edgeK=on>0.5?-fresh:1.0;`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\nif(edgeK>0.5) totalEmissiveRadiance+=(gl_FrontFacing?vec3(0.10,0.75,0.95):vec3(0.30,0.20,0.75))*0.9; else totalEmissiveRadiance+=diffuseColor.rgb*(0.16+0.10*uPulse)+vec3(0.55,0.95,1.0)*(-edgeK)*0.85;`);
    });
    const brainMesh = new THREE.Mesh(bg, brainM); brain.add(brainMesh);

    // --- the waiting ring: twelve glossy dots, tilted so that it reads from the front
    const NB = 12, ring = new THREE.Group(), dotG = new THREE.SphereGeometry(1.12, 18, 14), dotM = patch(mat.std({ color: '#ffffff', roughness: 0.16, envMapIntensity: 1.1 }), 'bufdot', (s) => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vColor.rgb*0.42;'); });
    const dots = new THREE.InstancedMesh(dotG, dotM, NB); dots.frustumCulled = false; ring.add(dots); head.add(ring);

    // --- the windows
    const cv = document.createElement('canvas'); cv.width = SW; cv.height = SH; const c = cv.getContext('2d')!, sheetT = new THREE.CanvasTexture(cv); sheetT.minFilter = THREE.LinearFilter; sheetT.magFilter = THREE.NearestFilter; sheetT.generateMipmaps = false; sheetT.colorSpace = THREE.SRGBColorSpace;
    frame(c, WIN.think, [VIO, PINK]); frame(c, WIN.percent, [HOT, SUN]); frame(c, WIN.wave, ['#3aa8e8', MINT]); frame(c, WIN.error, ['#e0408c', VIO]);
    type(c, 'Thinking', 8, 19, INK); { const [x, y] = [WIN.error[0], WIN.error[1]]; type(c, 'Oops', x + 48, y + 19, INK, 2); for (const [i, col] of [[0, PINK], [1, LILAC]] as const) { const X = x + 47 + i * 25; c.fillStyle = INK; c.fillRect(X, y + 41, 22, 12); c.fillStyle = col; c.fillRect(X + 1, y + 42, 20, 10); c.fillStyle = '#fff'; c.fillRect(X + 1, y + 42, 20, 1); c.fillStyle = INK; if (i) { for (let k = 0; k < 5; k++) { c.fillRect(X + 8 + k, y + 45 + k, 2, 1); c.fillRect(X + 12 - k, y + 45 + k, 2, 1); } } else { c.fillRect(X + 8, y + 45, 6, 1); c.fillRect(X + 7, y + 46, 1, 3); c.fillRect(X + 8, y + 49, 6, 1); c.fillRect(X + 14, y + 47, 1, 2); c.fillRect(X + 13, y + 46, 3, 1); c.fillRect(X + 14, y + 45, 1, 1); } } }
    const slab = ([x, y, w, h]: readonly number[]) => { const W = w * PXC, H = h * PXC, D = 0.55, g = new THREE.BoxGeometry(W, H, D), u = g.attributes.uv as THREE.BufferAttribute, col = new Float32Array(24 * 3).fill(1); for (let i = 0; i < 24; i++) { const face = i >> 2; if (face === 4) u.setXY(i, (x + u.getX(i) * w) / SW, 1 - (y + (1 - u.getY(i)) * h) / SH); else { u.setXY(i, (x + 1.5) / SW, 1 - (y + h / 2) / SH); const k = face === 2 ? C('#ffffff') : face === 5 ? C('#8f7fd0') : C('#b7a6ee'); col.set([k.r, k.g, k.b], i * 3); } } g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g; };
    const winM = mat.std({ map: sheetT, vertexColors: true, roughness: 0.45, envMapIntensity: 0.7, emissive: '#ffffff', emissiveMap: sheetT, emissiveIntensity: 0.34 });
    const TR = 5, spots = [{ k: 'think', a: V(15.3, 13.4, -5), rz: -0.05, at: 0.42 }, { k: 'percent', a: V(-15.0, 3.6, -4), rz: 0.05, at: 0.52 }, { k: 'wave', a: V(15.2, -3.6, -3), rz: 0.04, at: 0.62 }].map((s, i) => { const m = new THREE.InstancedMesh(slab(WIN[s.k as 'think']), winM, TR); m.frustumCulled = false; world.add(m); return { ...s, m, pos: V(), trail: Array.from({ length: TR }, () => ({ p: V(), age: 9 })), next: 0, pop: new Spring(0, 3.4, 0.38), hold: i * 0.04, live: false }; });
    const errG = slab(WIN.error), errs = new THREE.InstancedMesh(errG, winM, 4); errs.frustumCulled = false; torso.add(errs); const errPop = new Spring(0, 3.6, 0.36);
    // --- the pointer: its tip is the origin
    const arrow = new THREE.Mesh(blocks(ARROW, { k: INK, w: '#ffffff', s: INK }, 0.46, 0.75, 0.6, 0.6), mat.std({ vertexColors: true, roughness: 0.35, emissive: '#ffffff', emissiveIntensity: 0.06 })); air.add(arrow);

    // --- the hourglass
    const hour = new THREE.Group(); head.add(hour);
    const capsG = join([...[-1, 1].map((s) => tint(put(lathe([[0.01, -0.3], [2.0, -0.3], [2.25, 0], [2.0, 0.3], [0.01, 0.34]], 28, 2), 0, s * 3.1, 0), PINK)), ...[0, 1, 2].map((i) => { const a = (i / 3) * TAU + 0.5; return tint(put(lathe([[0.2, -2.9], [0.3, -1.6], [0.17, 0], [0.3, 1.6], [0.2, 2.9]], 10, 3), Math.cos(a) * 1.85, 0, Math.sin(a) * 1.85), CYAN); })]);
    const bulbY: [number, number][] = [[1.5, -2.8], [1.62, -2.1], [1.2, -1.0], [0.3, -0.12], [0.3, 0.12], [1.2, 1.0], [1.62, 2.1], [1.5, 2.8]]; hour.add(new THREE.Mesh(capsG, mat.std({ vertexColors: true, roughness: 0.25, emissive: '#ffffff', emissiveIntensity: 0.04 })));
    const sandM = mat.std({ color: SUN, roughness: 0.8, emissive: '#ff9f50', emissiveIntensity: 0.25 }), sandTop = new THREE.Mesh(lathe([[0.01, 0], [0.24, 0.05], [1.05, 0.95], [1.42, 1.75], [0.01, 1.8]], 20, 3), sandM), sandLow = new THREE.Mesh(lathe([[1.42, 0], [1.4, 0.2], [0.8, 0.8], [0.01, 1.35]], 20, 3), sandM), stream = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 2.6, 6), sandM); hour.add(sandTop, sandLow, stream);
    const hourGlass = new THREE.Mesh(lathe(bulbY, 28, 5), mat.glass('#e8dcff', { opacity: 0.12, rim: 0.7 })); hourGlass.renderOrder = 12; hour.add(hourGlass);

    // --- loose pixels and click marks
    const sq = canvasTexture(64, 32, (g) => { g.fillStyle = '#fff'; g.fillRect(6, 6, 20, 20); g.fillStyle = '#c9c9d8'; g.fillRect(6, 22, 20, 4); g.strokeStyle = '#fff'; g.lineWidth = 3.4; g.lineCap = 'round'; for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU; g.beginPath(); g.moveTo(48 + Math.cos(a) * 7, 16 + Math.sin(a) * 7); g.lineTo(48 + Math.cos(a) * 13, 16 + Math.sin(a) * 13); g.stroke(); } });
    const bits = new Particles({ max: Math.round(120 * detail), map: sq, cols: 2, rows: 1, fadeIn: 0.03, fadeOut: 0.2, renderOrder: 44 }); air.add(bits.mesh);
    const tone = (h: string) => { const n = parseInt(h.slice(1), 16); return { r: (n >> 16) / 255, g: ((n >> 8) & 255) / 255, b: (n & 255) / 255 }; }, TONES = [PINK, CYAN, VIO, SUN, MINT].map(tone);

    // --- skin: a stepped blush from pink to blue; colour strips slip sideways when it crashes, never over the eyes
    const paint = new FacePaint(`uniform float uGl; uniform float uEyeY; float hq(vec2 q){ q=fract(q*vec2(123.34,456.21)); q+=dot(q,q+45.32); return fract(q.x*q.y); }
      vec3 extra(vec3 col, vec3 skin, vec2 uv, vec4 make, vec3 n, float amount){ float edge=smoothstep(0.55,0.95,length((uv-0.5)*vec2(2.0,1.9))); vec3 rim=mix(vec3(1.0,0.45,0.80),vec3(0.35,0.85,1.0),smoothstep(-0.5,0.5,n.x)); float l=luma(skin); col=mix(col,col*0.72+rim*(0.12+0.50*l),edge*0.42*amount);
        if(uGl>0.02){ float tm=floor(uTime*9.0), b=floor(uv.y*26.0), h=hq(vec2(b,tm)); float away=smoothstep(0.055,0.10,abs(uv.y-uEyeY)); if(h>1.0-0.55*uGl&&away>0.5){ float s=(hq(vec2(b+7.0,tm))-0.5)*0.05*uGl; vec2 q=gl_FragCoord.xy/uRes; vec3 g=vec3(cameraColor(q+vec2(s,0.0)).r,col.g,cameraColor(q-vec2(s,0.0)).b); col=mix(col,g,0.9*amount); } } return col; }`, { uGl, uEyeY: { value: 0.6 } });
    paint.material.uniforms.uEyeY.value = 1 - (paint.at(33)[1] + paint.at(263)[1]) / 2048; paint.shadeTop(0.07, 0.35); const m = paint.make;
    for (const [i, s] of [[425, 1], [205, -1]] as const) { const [x, y] = paint.at(i); for (let j = 0; j < 5; j++) for (let k = 0; k < 7; k++) { const e = Math.hypot((k - 3) / 3.4, (j - 2) / 2.5), a = clamp01(1.05 - e) * ((k + j) % 2 ? 1 : 0.62); if (a < 0.12) continue; const q = k / 6; m.fillStyle = `rgba(${Math.round(lerp(255, 120, q))},${Math.round(lerp(96, 190, q))},${Math.round(lerp(178, 255, q))},${(a * 0.62).toFixed(2)})`; m.fillRect(x + s * (34 + (k - 3) * 17) - 8.5, y - 36 + (j - 2) * 17, 17.5, 17.5); } }

    // --- the room turns into a pale screen saver: sky at the edges, a tiled floor, strips of split colour in a crash. Behind the props.
    const cu = paint.material.uniforms, uSad = { value: 0 };
    const room = new Overlay(`vec2 pc=p*vec2(1.0,0.72); float d=length(pc)/max(uFaceR,0.11), away=smoothstep(1.7,3.4,d); float N=150.0; vec2 cell=floor(vec2(uv.x*uAspect,uv.y)*N); float by=B4(cell);
      vec3 sky=mix(vec3(1.0,0.72,0.88),vec3(0.62,0.86,1.0),smoothstep(0.25,1.0,uv.y+0.12*sin(uv.x*4.0+uClock*0.25))); sky=mix(sky,vec3(0.80,0.70,1.0),smoothstep(0.5,1.0,abs(uv.x-0.5)*2.0)*0.6); col=sky; a=away*(0.34+0.22*uSad);
      // thin loading stripes that run across the sky in blocks
      float row=floor(uv.y*26.0), sp=hash21(vec2(row,3.0)); float run=fract(uv.x*0.55-uClock*(0.05+0.10*sp)+sp*5.0); float st=step(0.72,sp)*step(run,0.16+0.2*sp)*step(abs(fract(uv.y*26.0)-0.5),0.14); col=mix(col,sp>0.86?vec3(1.0,0.45,0.78):vec3(0.35,0.88,0.96),st*away); a=max(a,st*away*0.75);
      // the floor
      float hz=0.175, fd=hz-uv.y; if(fd>0.0){ float z=0.05/(fd+0.004); vec2 g=vec2((uv.x-0.5)*uAspect*z*17.0,z*4.6+uClock*0.9); vec2 w=fwidth(g); float chk=mod(floor(g.x)+floor(g.y),2.0); float far=smoothstep(0.0,0.05,fd); vec2 e=abs(fract(g)-0.5); float ln=max(smoothstep(0.5-0.035-w.x*1.3,0.5-0.01,e.x),smoothstep(0.5-0.035-w.y*1.3,0.5-0.01,e.y))*far;
        vec3 ta=mix(vec3(1.0,0.80,0.93),vec3(0.93,0.62,0.90),fd*5.0), tb=mix(vec3(0.74,0.93,0.98),vec3(0.45,0.80,0.94),fd*5.0); chk=mix(0.5,chk,far); col=mix(mix(ta,tb,chk),vec3(1.0),ln*0.85); float sheen=exp(-pow((uv.x-0.5)*3.0,2.0))*0.22; col+=sheen*far; a=0.94; }
      a=max(a,exp(-abs(fd)*160.0)*0.9); col=mix(col,vec3(1.0,0.97,1.0),exp(-abs(fd)*160.0));
      if(uGl>0.02&&fd<0.0){ float tm=floor(uTime*9.0), b=floor(uv.y*34.0), h=hash21(vec2(b,tm)); float side=smoothstep(1.25,1.8,length(p)/max(uFaceR,0.09)); if(h>1.0-0.62*uGl&&side>0.5){ float s=(hash21(vec2(b+3.0,tm))-0.5)*0.16*uGl; vec2 v=uCrop.xy+uv*uCrop.zw; float fl=uFlip>0.5?-1.0:1.0; if(uFlip>0.5) v.x=1.0-v.x; vec2 o=vec2(s*fl,0.0); vec3 g=vec3(texture2D(uVideo,clamp(v+o*1.6,0.002,0.998)).r,texture2D(uVideo,clamp(v+o,0.002,0.998)).g,texture2D(uVideo,clamp(v+o*0.4,0.002,0.998)).b); col=g*vec3(1.08,0.95,1.12)+vec3(0.05,0.0,0.07); a=0.95; } }
      a*=step(by*0.92+0.04,uAmount);`,
      { uniforms: { uVideo: cu.uVideo, uCrop: cu.uCrop, uFlip: cu.uFlip, uClock, uGl, uSad }, head: 'uniform sampler2D uVideo; uniform vec4 uCrop; uniform float uFlip,uClock,uGl,uSad; float B2(vec2 a){ a=floor(a); return fract(a.x/2.0+a.y*a.y*0.75); } float B4(vec2 a){ return B2(0.5*a)*0.25+B2(a); }' });
    room.material.transparent = false; room.material.depthTest = true; room.mesh.renderOrder = -70; room.material.vertexShader = 'varying vec2 uv_; void main(){ uv_=position.xy*0.5+0.5; gl_Position=vec4(position.xy,0.9998,1.0); }';

    // --- how it runs: everything keeps its own clock, and the clock hangs now and then
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), E = new THREE.Euler(), S = V(), P = V(), v = V(), nose = V(), tc = C('#fff'), lead = C(HOT), mid = C(CYAN), tail = C('#d8d0f4');
    const wob = new Wobble(2.3, 0.25, 0.8), jig = new Spring(0, 3.4, 0.22), turnS = new Spring(0, 1.7, 0.42);
    let clock = 0, hang = 0, owed = 0, nextHang = 3, load = 0.05, goal = 0.45, hold = 0, crash = 0, sad = 0, seen = '', clickT = 0, clicked = false, ax = 12, ay = -12, flips = 0, stepN = 0, waveX = 0; const waveY = new Float32Array(48);
    /** Redraws only what changed in the live windows. */
    const live = (face: { l: number; r: number; o: number; b: number }, t: number) => {
      const n = Math.round(load * 100), dotsN = Math.floor(clock * 3) % 4, key = `${n}|${dotsN}|${Math.floor(waveX)}|${Math.round(face.l * 3)}${Math.round(face.r * 3)}${Math.round(face.o * 5)}${Math.round(face.b * 2)}`; if (key === seen) return; seen = key;
      { const [x, y] = WIN.think; c.fillStyle = '#fdfbff'; c.fillRect(x + 44, y + 19, 9, 9); for (let i = 0; i < dotsN; i++) { c.fillStyle = INK; c.fillRect(x + 45 + i * 3, y + 25, 2, 1.0); c.fillRect(x + 45 + i * 3, y + 24, 2, 1); } c.fillStyle = PALE; c.fillRect(x + 9, y + 30, 40, 2); c.fillStyle = HOT; const q = (clock * 26) % 52 - 12; for (let i = 0; i < 12; i++) { const X = Math.floor(q + i); if (X >= 0 && X < 40) c.fillRect(x + 9 + X, y + 30, 1, 2); } }
      { const [x, y] = WIN.percent; c.fillStyle = '#fdfbff'; c.fillRect(x + 5, y + 14, 49, 20); type(c, n + '%', x + (n > 9 ? 13 : 18), y + 14, n > 90 ? HOT : INK, 2); c.fillStyle = INK; c.fillRect(x + 7, y + 29, 44, 5); c.fillStyle = PALE; c.fillRect(x + 8, y + 30, 42, 3); for (let i = 0; i < Math.round(load * 14); i++) { c.fillStyle = i % 2 ? PINK : HOT; c.fillRect(x + 8 + i * 3, y + 30, 2, 3); } }
      { const [x, y] = WIN.wave; c.fillStyle = '#2b1d55'; c.fillRect(x + 5, y + 14, 49, 20); c.fillStyle = '#4a3a86'; for (let i = 0; i < 7; i++) c.fillRect(x + 5 + i * 8, y + 14, 1, 20); c.fillRect(x + 5, y + 24, 49, 1); c.fillStyle = MINT; let last = 0; for (let i = 0; i < 48; i++) { const h = Math.round(waveY[(Math.floor(waveX) + i) % 48] * 8), a = Math.min(h, last), b = Math.max(h, last); c.fillRect(x + 5 + i, y + 24 - b, 1, b - a + 1); last = h; } }
      { const [x, y] = WIN.error, X = x + 9, Y = y + 17; c.fillStyle = '#fdfbff'; c.fillRect(X - 2, Y - 2, 36, 40); c.fillStyle = INK; c.fillRect(X + 1, Y, 30, 34); c.fillRect(X, Y + 1, 32, 32); c.fillStyle = LILAC; c.fillRect(X + 1, Y + 1, 30, 32); c.fillStyle = '#ffffff'; c.fillRect(X + 2, Y + 2, 28, 1); c.fillStyle = '#ab9ade'; c.fillRect(X + 2, Y + 30, 28, 2); // a square with feelings: it copies lids, brows and mouth
        for (const [q, shut] of [[7, face.r], [20, face.l]] as const) { const h = Math.max(1, Math.round(7 * (1 - shut))); c.fillStyle = INK; c.fillRect(X + q, Y + 9 + Math.round((7 - h) / 2), 5, h); if (h > 4) { c.fillStyle = '#fff'; c.fillRect(X + q + 1, Y + 10, 2, 2); } c.fillStyle = INK; const s = q < 12 ? 1 : -1; for (let k = 0; k < 6; k++) c.fillRect(X + q + k, Y + 6 - Math.round((s > 0 ? k : 5 - k) * 0.6 * (1 - face.b)) + Math.round((s > 0 ? k : 5 - k) * 0.6 * face.b), 1, 1); }
        const o = Math.round(face.o * 8); c.fillStyle = INK; if (o > 1) { c.fillRect(X + 11, Y + 20, 10, o + 1); c.fillRect(X + 12, Y + 19, 8, o + 3); c.fillStyle = HOT; if (o > 4) c.fillRect(X + 13, Y + 19 + o - 1, 6, 2); } else for (let k = 0; k < 12; k++) c.fillRect(X + 10 + k, Y + 24 - Math.round(Math.sin((k / 11) * Math.PI) * 3), 1, 2);
        c.fillStyle = CYAN; const tr = Math.floor(t * 7) % 12; c.fillRect(X + 26, Y + 17 + tr, 2, 3); }
      sheetT.needsUpdate = true;
    };
    return {
      head, torso, air, world, paint, overlays: [room],
      grade: { exposure: 1.03, contrast: 1.02, saturation: 1.04, shadows: '#5b3fa8', highlights: '#ffe6f6', toning: 0.26, vignette: 0.22, vignetteColor: '#7a4fc0', bloom: 0.15 },
      update(f, dt, t, reveal, beat) {
        const e = f.expr, on = reveal > 0.004; if (t < 0.05) { bits.list.length = 0; load = 0.03; goal = 0.4; hang = owed = 0; nextHang = 2.6; crash = 0; hold = 0; clickT = 0; clicked = false; errPop.x = errPop.v = 0; for (const s of spots) { s.live = false; s.trail.forEach((q) => (q.age = 9)); s.pop.x = s.pop.v = 0; } seen = ''; }
        uPulse.value = beat.pulse; const crashNow = e.mouthOpen > 0.45;
        // the clock hangs for half a second, then catches up in one jump
        nextHang -= dt; if (nextHang < 0 && hang <= 0) { hang = 0.4 + rnd() * 0.3; nextHang = 2.4 + rnd() * 2.4; } if (hang > 0) { hang -= dt; owed += dt; if (hang <= 0) { clock += owed; owed = 0; jig.kick(7); } } else clock += dt * (1 + e.browUp * 1.4); if (crashNow) clock -= dt * 0.75; uClock.value = clock;
        // --- how far it has got: creeps, races to 99 for a smile, and always falls back
        if (f.on.smile) { goal = 0.99; hold = 1.5; } if (e.smile > 0.5) hold = Math.max(hold, 0.25); if (f.on.mouthOpen) { goal = 0.03; hold = 0; if (hang > 0) { hang = 0; clock += owed; owed = 0; } nextHang = Math.max(nextHang, 1.6); }
        if (hold > 0) { hold -= dt; load = damp(load, goal, 7, dt); if (hold <= 0) { goal = 0.03; for (let i = 0; i < 26 * detail; i++) { const a = rnd() * TAU, h = rnd(), col = TONES[i % 3]; bits.emit({ x: Math.sin(a) * 9 * Math.sqrt(1 - h * h), y: 10 + h * 8, z: -2.4 + Math.cos(a) * 9 * Math.sqrt(1 - h * h), vx: Math.sin(a) * (8 + rnd() * 14), vy: 5 + rnd() * 16, vz: Math.cos(a) * 9, life: 0.9 + rnd() * 0.5, s0: 1.4 + rnd(), s1: 1, gravity: 55, ...col }); } } }
        else if (hang <= 0) { if (load > goal + 0.02 && goal < 0.1) load = damp(load, goal, 9, dt); else { goal = 0.62 + 0.2 * Math.sin(t * 0.37); load += (goal - load) * dt * 0.42; } }
        uLoad.value = Math.round(load * 60) / 60 * clamp01((reveal - 0.2) * 2);
        // --- the brain wobbles like jelly
        wob.step(f, dt); jig.step(0, dt); if (f.on.nod || f.on.browUp) jig.kick(12); if (Math.floor(beat.pos) !== stepN) { stepN = Math.floor(beat.pos); jig.kick(2.6); }
        const pb = pop(reveal, 0, 0.4, 1.3), sq2 = jig.x * 0.09; brain.visible = on; brain.scale.set(pb * (1 + sq2), pb * (1 - sq2 * 1.2), pb * (1 + sq2)); brain.rotation.set(wob.rx * 0.22, 0, wob.rz * 0.22 + (crashNow ? Math.sin(t * 60) * 0.012 : 0));
        // --- the ring counts round in steps
        const spinN = clock * 9, lead0 = Math.floor(spinN); ring.position.set(wob.rz * -3, 21.6 + jig.x * 0.5, -2.2); ring.rotation.set(0.50 + wob.rx * 0.4, 0, wob.rz * 0.5); ring.visible = reveal > 0.15;
        for (let i = 0; i < NB; i++) { const k = (((lead0 - i) % NB) + NB) % NB, q = 1 - k / NB, a = (i / NB) * TAU, s = (0.50 + 0.66 * q * q + (k === 0 ? 0.12 : 0)) * pop(reveal, 0.18 + i * 0.025, 0.3) * (crash > 0.1 ? 0.75 : 1); P.set(Math.sin(a) * 8.6, crash * Math.sin(i * 7.1) * 2.2, Math.cos(a) * 8.6); M.compose(P, Q.identity(), S.setScalar(Math.max(0.001, s))); dots.setMatrixAt(i, M); tc.copy(tail).lerp(mid, smooth01(q * 1.5)).lerp(lead, smooth01(q * 2.4 - 1.35)); if (crash > 0.1) tc.lerp(lead, 0.7); dots.setColorAt(i, tc); } dots.instanceMatrix.needsUpdate = true; dots.instanceColor!.needsUpdate = true;
        // --- windows: they follow late and leave copies behind
        Q2.copy(f.quat).slerp(Q.identity(), 0.72);
        spots.forEach((s, i) => {
          if (!s.live) { s.live = true; s.pos.copy(s.a).applyQuaternion(Q2).add(f.pos); } const hit = i === 0 ? f.on.browUp : i === 1 ? f.on.smile : f.on.wink || f.on.blink; if (hit) s.pop.kick(i === 2 ? 3 : 6);
          v.copy(s.a).applyQuaternion(Q2).add(f.pos); v.y += Math.sin(clock * 1.3 + i * 2) * 0.5; if (hang <= 0) { const far = v.distanceTo(s.pos); s.hold -= dt; if (s.hold <= 0 && far > 0.9) { s.hold = 0.085; s.next = (s.next + 1) % TR; if (s.next === 0) s.next = 1; const q = s.trail[s.next]; q.p.copy(s.pos); q.age = 0; s.pos.lerp(v, 0.55); } else if (far > 40) s.pos.copy(v); else s.pos.lerp(v, 1 - Math.exp(-2.2 * dt)); }
          s.pop.step(0, dt); const ps = pop(reveal, s.at, 0.28, 1.5) * (1 + s.pop.x * 0.10); E.set(0, -s.a.x * 0.012, s.rz + (crashNow ? Math.sin(t * 40 + i) * 0.03 : 0)); Q.setFromEuler(E);
          for (let k = 0; k < TR; k++) { const q = s.trail[k]; if (k) q.age += dt; const old = k ? q.age : 0, gone = k && old > 0.75 ? 0.0001 : 1; if (k) P.copy(q.p); else P.copy(s.pos); if (k) P.z -= 0.35 + old * 1.2; else P.z += 0.2; M.compose(P, Q, S.setScalar(Math.max(0.0001, ps * gone))); s.m.setMatrixAt(k, M); }
          s.m.instanceMatrix.needsUpdate = true; s.m.visible = reveal > s.at; });
        // --- the crash
        if (f.on.mouthOpen) { uGl.value = 1; jig.kick(16); errPop.kick(6); for (let i = 0; i < 24 * detail; i++) { const s = rnd() < 0.5 ? -1 : 1; bits.emit({ x: s * (9 + rnd() * 5), y: 4 + rnd() * 12, z: -2, vx: s * (12 + rnd() * 24), vy: 6 + rnd() * 22, life: 0.8 + rnd() * 0.5, s0: 1.2 + rnd() * 1.4, s1: 1, gravity: 40, ...TONES[i % 5] }); } }
        uGl.value = Math.max(crashNow ? 0.32 + 0.3 * beat.pulse : 0, damp(uGl.value, 0, 2.4, dt)); if (uGl.value < 0.04) uGl.value = 0; crash = damp(crash, crashNow ? 1 : 0, 9, dt); sad = damp(sad, clamp01(e.browDown + e.frown), 6, dt); uSad.value = Math.max(sad, crash);
        errPop.step(crashNow ? 1 : 0, dt); const eo = errPop.x; errs.visible = eo > 0.03 && on; for (let k = 0; k < 4; k++) { const q = clamp01(eo * 1.6 - k * 0.22); P.set(1.4 - k * 1.7, -20.5 - k * -1.5 + (1 - Math.min(1, eo)) * -5, 9 - k * 1.1); E.set(-0.05, 0, Math.sin(t * 46) * 0.03 * uGl.value); Q.setFromEuler(E); M.compose(P, Q, S.setScalar(Math.max(0.0001, q * (k ? 1 : Math.max(0.2, eo))))); errs.setMatrixAt(k, M); } errs.instanceMatrix.needsUpdate = true;
        // --- the pointer: sneaks up on the nose, clicks, runs off
        mark(f, nose, 4); nose.applyQuaternion(f.quat); if (hang <= 0) clickT += dt * (e.wink > 0.5 ? 2.2 : 1); const per = 3.4, ph = (clickT % per) / per, near = smooth01((ph - 0.36) / 0.2) * (1 - smooth01((ph - 0.63) / 0.14)) * (1 - crash), jitter = Math.sin(clock * 5) * 0.6 * (1 - near); if (ph < 0.2) clicked = false;
        const hx = 12.5 + 2.5 * Math.sin(clock * 0.9), hy = -9.5 + 2.6 * Math.cos(clock * 1.1), tx = lerp(hx, nose.x + 0.7, near) + jitter, ty = lerp(hy, nose.y - 0.9, near); ax = damp(ax, tx, 14, dt); ay = damp(ay, ty, 14, dt); const press = near > 0.97 && ph > 0.555 && ph < 0.64; if (press && !clicked) { clicked = true; jig.kick(8); for (const k of [0, 1]) bits.emit({ x: nose.x, y: nose.y, z: nose.z + 1.4 + k * 0.2, life: 0.38 + k * 0.1, s0: 2.5 + k * 2, s1: 6.5 + k * 2, frame: 1, rot: k * 0.4, ...TONES[k] }); }
        arrow.position.set(ax, ay, lerp(9, nose.z + 1.6, near) + (press ? -0.4 : 0.6)); const as = pop(reveal, 0.7, 0.25) * (press ? 0.86 : 1); arrow.scale.setScalar(as); arrow.visible = reveal > 0.7; arrow.rotation.set(0.12, -0.25, 0.10 + 0.05 * Math.sin(clock * 3));
        // --- the hourglass turns over every eight beats, sooner if one brow asks
        const turnN = Math.floor(clock * beat.bpm / 60 / 8) + (e.browSkew > 0.6 ? 1 : 0); if (turnN !== flips) { flips = turnN; } turnS.step(flips * Math.PI, dt); const hp = (clock * beat.bpm / 60 / 8) % 1, down = Math.cos(turnS.x) > 0 ? 1 : -1; hour.position.set(-14.4, 16.2 + 0.5 * Math.sin(clock * 1.7), -4); hour.rotation.set(0.12, 0.3, turnS.x + 0.12 + wob.rz * 0.8); hour.scale.setScalar(pop(reveal, 0.55, 0.3) * 0.86); hour.visible = reveal > 0.55;
        sandTop.scale.set(1 - hp * 0.75, Math.max(0.02, 1 - hp), 1 - hp * 0.75).multiplyScalar(1); sandTop.scale.y *= down; sandTop.position.y = down * 0.12; sandLow.scale.set(1, Math.max(0.04, hp) * down, 1); sandLow.position.y = -2.78 * down; stream.position.y = -1.3 * down; stream.visible = hp < 0.95 && hang <= 0;
        // --- brain waves: nearly flat, a small hill now and then
        if (hang <= 0) { const w0 = Math.floor(waveX); waveX += dt * 20; for (let k = w0; k < Math.floor(waveX); k++) { const b = beat.phase; waveY[k % 48] = (b < 0.12 ? 0.75 : b < 0.24 ? -0.45 : 0) * (0.35 + 0.65 * Math.max(e.smile, e.browUp, e.mouthOpen)) + (crashNow ? rnd() * 1.6 - 0.8 : 0); } }
        live({ l: e.blinkL, r: e.blinkR, o: e.mouthOpen, b: e.browDown }, t);
        bits.stream(4 * detail, dt, () => { const s = rnd() < 0.5 ? -1 : 1; return { x: s * (11 + rnd() * 10), y: -10 + rnd() * 10, z: -8 + rnd() * 8, vy: 3 + rnd() * 5, life: 2.2, s0: 0.5 + rnd() * 0.9, s1: 0.4, ...TONES[Math.floor(rnd() * 5)] }; });
        bits.opacity = reveal; bits.update(dt);
      },
      dispose() { for (const g of [head, air, torso, world]) g.traverse((o) => { const q = o as THREE.Mesh; q.geometry?.dispose(); (q.material as THREE.Material | undefined)?.dispose(); }); sheetT.dispose(); sq.dispose(); bits.dispose(); paint.dispose(); room.dispose(); },
    };
  },
};
export default def;
