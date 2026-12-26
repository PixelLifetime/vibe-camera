import { THREE, V, mat, onHead, HEAD, plate, put, tint, taperTube, ball, canvasTexture, Particles, FacePaint, Overlay, Ribbon, outline, patch, mark, pop, Wobble, Spring, clamp01, damp, lerp, smooth01, TAU, LIPS, type Face, type VibeDef } from '../kit/index.ts';
import { AnimeEyes, blade, sheet, join, wind, windy, type AnimeEyeStyle } from './parts/anime-eyes.ts';

/** Starlight Wand: candy-coloured magic. A comet on a stick has decided that this person is the chosen one. */
const MINT = '#9ff0d6', LILAC = '#c4a4ff', PEACH = '#ffc2a3', PINK = '#ff9fc6', WHITE = '#fffafd', GOLD = '#ffe08a', PLUM = '#6b3a86';

const EYES: AnimeEyeStyle = {
  width: 1.9, up: 1.64, low: 1.28, tilt: 0.04, peak: -0.05, lidP: 2.35, lidE: 0.56, lowP: 2.3, lowE: 0.62,
  ink: '#58306f', white: '#fffcff', whiteShade: '#d9c6f2',
  iris: { rx: 1.18, ry: 1.46, top: '#6a3fc4', mid: '#c06be0', low: '#ffc6d8', ring: '#4a2a92', pupil: '#38196e', pupilSize: 0.36 },
  lash: 0.3, lashLength: 0.7, lashCount: 4, lid: '#c79bf0', lidGlow: '#ffd3e6', lidAmount: 0.8, shock: -0.05, stars: 1,
  brow: { color: '#6d3f86', rim: '#f3d2ff', thick: 0.21, gain: 0.8, lift: 0.75, longer: 0, hide: 0.95 },
};
/** Glossy sweets: flat toon light that never gets grey, and a hard white glint. */
const candy = (o: THREE.MeshToonMaterialParameters = {}, self = 0.34, gloss = 0.7) => patch(mat.toon('#ffffff', o), `candy${self}${gloss}`, (s) => {
  s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb*vec3(1.0,0.92,1.04)*${self.toFixed(2)};`)
    .replace('#include <opaque_fragment>', `float gz=dot(normal,normalize(vec3(-0.42,0.62,0.72))); outgoingLight += (0.25+0.75*ambientLightColor)*${gloss.toFixed(2)}*smoothstep(0.955,0.965,gz);\n#include <opaque_fragment>`);
});
const starPath = (c: { moveTo(x: number, y: number): unknown; quadraticCurveTo(a: number, b: number, x: number, y: number): unknown }, r: number, inner = 0.5, n = 5, round = 0.11) => {
  const P = (i: number) => { const a = (i * Math.PI) / n, q = i % 2 ? r * inner : r; return [Math.sin(a) * q, Math.cos(a) * q]; }, mix = (a: number[], b: number[], k: number) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k)];
  for (let i = 0; i <= n * 2; i++) { const p = P(i), a = mix(p, P(i - 1 + n * 2), round * (i % 2 ? 1 : 1.5)), b = mix(p, P(i + 1), round * (i % 2 ? 1 : 1.5)); if (!i) c.moveTo(b[0], b[1]); else { (c as any).lineTo(a[0], a[1]); c.quadraticCurveTo(p[0], p[1], b[0], b[1]); } }
};
const starG = (r: number, depth = 0.3, bevel = 0.4) => plate((s) => starPath(s, r - bevel * 0.8), depth, bevel, 3, 3);
const tube = taperTube;

/** How far to the side (cm) something may float before it leaves a portrait picture; never closer to the face than `least`. */
const room = (f: Face, side: number, want: number, least = 11.5) => Math.max(least, Math.min(want, 0.29 * -f.pos.z - 2.5 - Math.sign(side) * f.pos.x));

const def: VibeDef = {
  id: 'starlight',
  colors: [LILAC, '#fff0f8'],
  create({ rnd, detail }) {
    const head = new THREE.Group(), air = new THREE.Group(), jit = (x: number) => (rnd() - 0.5) * 2 * x;
    const col = (g: THREE.BufferGeometry, c: Parameters<typeof tint>[1]) => tint(g, c), C = (h: string) => new THREE.Color(h);

    // --- front locks: long waves that swing beside the face
    const lockMap = canvasTexture(512, 512, (c, w, h) => {
      const sets = [[LILAC, PINK, PEACH, '#ffe9d2'], ['#b9a2ff', '#a9c8ff', MINT, '#e2fff2'], [PINK, PEACH, GOLD, WHITE], [WHITE, '#e9d8ff', LILAC, PINK]];
      sets.forEach((s, i) => {
        const x = (i * w) / 4, W = w / 4, g = c.createLinearGradient(0, h, 0, 0); s.forEach((q, k) => g.addColorStop([0, 0.4, 0.75, 1][k], q)); c.fillStyle = g; c.fillRect(x, 0, W, h);
        for (const x0 of [x, x + W / 2]) { // front and back of a blade
          const H = W / 2, wedge = (u: number, a: number, b: number, d: number, col: string) => { c.fillStyle = col; c.beginPath(); c.moveTo(x0 + u * H, (1 - a) * h); c.quadraticCurveTo(x0 + (u + d) * H, (1 - (a + b) / 2) * h, x0 + (u + 0.05) * H, (1 - b) * h); c.quadraticCurveTo(x0 + (u - d * 0.3) * H, (1 - (a + b) / 2) * h, x0 + u * H, (1 - a) * h); c.fill(); };
          wedge(0.14, 0, 0.55, 0.22, 'rgba(120,70,190,0.30)'); wedge(0.8, 0.3, 0.95, 0.2, 'rgba(120,70,190,0.24)'); wedge(0.42, 0.08, 0.45, 0.16, 'rgba(255,255,255,0.75)'); wedge(0.55, 0.5, 0.86, 0.12, 'rgba(255,255,255,0.7)');
          c.strokeStyle = 'rgba(107,58,134,0.45)'; c.lineWidth = 2; for (const u of [0.3, 0.68]) { c.beginPath(); c.moveTo(x0 + u * H, h); c.quadraticCurveTo(x0 + (u + 0.08) * H, h * 0.6, x0 + (0.5 + (u - 0.5) * 0.4) * H, h * 0.22); c.stroke(); }
        }
      });
    });
    const locks: THREE.BufferGeometry[] = [];
    for (const s of [-1, 1]) for (const [x, y, z, len, w, wave, ph, c, turns] of [[7.7, 11.2, 0.6, 27, 1.75, 1.35, 0.2, 0, 2.3], [8.7, 9.4, -0.6, 24, 1.5, 1.6, 1.5, 1, 2.1], [7.0, 11.0, 2.4, 19, 1.05, 1.1, 2.6, 2, 1.9], [8.9, 8.0, -2.2, 21, 1.2, 1.5, 3.6, 3, 2.0]]) {
      const pts: THREE.Vector3[] = [], q = ph + (s > 0 ? 0.6 : 0);
      for (let i = 0; i <= 12; i++) { const k = i / 12, a = k * turns * TAU + q, am = wave * smooth01(k * 2.2) * (1 - 0.25 * k); pts.push(V(s * (x + 1.6 * Math.sin(Math.min(1, k * 1.6) * Math.PI * 0.5) + 0.7 * k) + Math.sin(a) * am * s, y - k * len, z + 1.5 * k + Math.cos(a) * am * 0.8 + 1.6 * Math.sin(k * Math.PI))); }
      locks.push(blade(pts, V(s * 0.35, 0.1, 1).normalize(), w, w * 0.55, { phase: rnd(), flex: 1, segs: 30, sides: 7, col: [c / 4 + 0.004, c / 4 + 0.246], profile: (k) => Math.min(1, 0.7 + k * 2) * Math.pow(1 - Math.pow(k, 2.4), 0.85) * (0.86 + 0.14 * Math.sin(k * 20 + ph)) + 0.01 }));
    }
    const W0 = wind(), lockG = join(locks), hair = new THREE.Group();
    const lockMesh = new THREE.Mesh(lockG, windy(candy({ map: lockMap }, 0.34, 0.0), W0, true, 0.35, 1.35)), lockLine = outline(lockG, 0.1, PLUM); windy(lockLine.material as THREE.Material, W0, false, 0.35, 1.35);
    lockMesh.frustumCulled = lockLine.frustumCulled = false; hair.add(lockMesh, lockLine); head.add(hair);

    // --- satin band over the head, the big bow, the star-comet clips: one drawing, one mesh
    const parts: THREE.BufferGeometry[] = [];
    const bandAt = (a: number, v: number, o: THREE.Vector3) => { // a: from ear to ear over the top
      const e = Math.PI / 2 - Math.abs(a), side = a < 0 ? -Math.PI / 2 : Math.PI / 2, R = HEAD.radii, g = 1.5 + 0.35 * Math.sin(v * Math.PI); void side;
      return o.set(Math.sin(a) * (R.x + g), HEAD.center.y + Math.sin(e) * (R.y + g + 0.3), HEAD.center.z + 2.4 + (v - 0.5) * 2.1);
    };
    parts.push(col(sheet(48, 4, (u, v, o) => bandAt(lerp(-1.42, 1.42, 1 - u), v, o)), (v) => C(Math.abs(v.z - HEAD.center.z - 2.4) > 0.8 ? WHITE : LILAC)));
    const loop = (s: number, L: number, H: number, B: number, c0: string, c1: string) => {
      const half = (x: number) => H * (0.24 + 0.76 * Math.pow(Math.sin(Math.min(1, x * 1.12 + 0.02) * Math.PI * 0.62), 1.5)) * Math.pow(Math.max(0, 1 - Math.pow(x, 7)), 0.5);
      const panel = (dir: number) => { // front and back of a stuffed loop, folds run out of the knot
        const g = sheet(22, 14, (u, v, o) => { const x = dir * s > 0 ? u : 1 - u, y = (v - 0.5) * 2, h = half(x), b = Math.pow(Math.max(0, 1 - y * y), 0.6) * (0.35 + 0.65 * Math.sin(Math.min(1, x * 1.05) * Math.PI)), f = Math.sin(y * 7.5 + Math.sin(y * 3)) * 0.34 * Math.pow(1 - x, 1.2) * Math.min(1, x * 5); return o.set(s * (0.5 + x * L), y * h + 0.9 * x * x - 0.5 * x, dir * (b * B + f)); });
        const U = g.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < U.count; i++) U.setXY(i, 0.5 * (dir * s > 0 ? U.getX(i) : 1 - U.getX(i)), U.getY(i)); return col(g, (v) => { const x = clamp01((Math.abs(v.x) - 0.5) / L), h = half(x) + 0.01, y = Math.abs(v.y - (0.9 * x * x - 0.5 * x)) / h; return y > 0.86 || x > 0.95 ? C(WHITE) : C(c0).lerp(C(c1), clamp01(1 - x * 2.4)); });
      };
      return [panel(1), panel(-1)];
    };
    const bow: THREE.BufferGeometry[] = [];
    for (const s of [-1, 1]) { bow.push(...loop(s, 8.6, 4.1, 1.7, PINK, '#e06aa8').map((g) => put(g, 0, 0, 0, 0, 0, s * 0.16))); bow.push(...loop(s, 6.2, 2.7, 1.1, MINT, '#58c9b4').map((g) => put(g, 0, -1.4, -1.1, 0, 0, -s * 0.42))); }
    const loops = bow.length; bow.push(col(put(ball(1.55, 2), 0, 0, 0.5, 0, 0, 0, [1, 1.12, 0.85]), '#ff86b8'));
    bow.push(col(put(starG(1.75, 0.2, 0.36), 0, 0.05, 1.95, 0, 0, 0.12), GOLD));
    bow.forEach((g, i) => { if (i >= loops) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2).fill(0.75), 2)); });
    for (const g of bow) parts.push(put(g, 2.6, 16.4, 0.6, -0.12, 0.1, -0.2));
    // clips: a star with three comet stripes
    for (const s of [-1, 1]) {
      const clip: THREE.BufferGeometry[] = [col(starG(2.7, 0.3, 0.34), GOLD), col(put(starG(1.35, 0.1, 0.2), 0, 0, 0.42), WHITE)];
      [[PINK, 0.42, 6.2, 0.72], [WHITE, 0.0, 8.2, 0.66], [MINT, -0.42, 6.6, 0.72]].forEach(([c, a, l, r]) => { const A = a as number, L = l as number; clip.push(col(tube([V(0.4, A * 2.2, -0.2), V(L * 0.35, A * 5.2 + 0.7, -0.5), V(L * 0.7, A * 7 + 0.6, -1.3), V(L, A * 7.5 - 0.5, -2.6)], (k) => (r as number) * Math.pow(1 - k, 0.7) + 0.03, 12, 6, 0.6), c as string)); });
for (const g of clip) parts.push(put(g, s * 7.9, 9.0, 5.4, 0, s * 0.45 + (s < 0 ? Math.PI * 0 : 0), s > 0 ? -1.15 : Math.PI + 1.15));
    }
    // folds and sheen of the bow; everything else looks at the plain white half of the drawing
    const bowMap = canvasTexture(512, 256, (c, w, h) => {
      c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); const W = w / 2; c.lineCap = 'round';
      const wedge = (y0: number, x1: number, y1: number, d: number, q: string) => { c.fillStyle = q; c.beginPath(); c.moveTo(0, h * y0); c.quadraticCurveTo(x1 * W * 0.5, h * lerp(y0, y1, 0.4), x1 * W, h * y1); c.quadraticCurveTo(x1 * W * 0.5, h * lerp(y0, y1, 0.4) + d, 0, h * y0 + d * 0.5); c.fill(); };
      wedge(0.34, 0.72, 0.17, 26, 'rgba(176,60,130,0.42)'); wedge(0.60, 0.80, 0.80, 28, 'rgba(176,60,130,0.42)'); wedge(0.48, 0.58, 0.52, 22, 'rgba(176,60,130,0.42)'); wedge(0.40, 0.42, 0.34, 12, 'rgba(120,40,120,0.6)'); wedge(0.54, 0.46, 0.68, 12, 'rgba(120,40,120,0.6)');
    });
    for (const g of parts) if (!bow.includes(g)) { const n = g.attributes.position.count, a = new Float32Array(n * 2).fill(0.75); g.setAttribute('uv', new THREE.BufferAttribute(a, 2)); }
    const topG = join(parts), top = new THREE.Group(); top.add(new THREE.Mesh(topG, candy({ vertexColors: true, map: bowMap, side: THREE.DoubleSide })), outline(topG, 0.1, PLUM)); head.add(top);
    const satin = canvasTexture(64, 256, (c, w, h) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#e06aa8'); g.addColorStop(0.25, PINK); g.addColorStop(1, '#ffc4dc'); c.fillStyle = g; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(255,255,255,0.8)'; c.fillRect(26, 30, 7, h); c.fillStyle = WHITE; c.fillRect(5, 0, 7, h); c.fillRect(w - 12, 0, 7, h); c.fillStyle = PLUM; c.fillRect(0, 0, 4, h); c.fillRect(w - 4, 0, 4, h); c.clearRect(0, h - 26, w, 26); c.fillStyle = PLUM; c.beginPath(); c.moveTo(0, h - 27); c.lineTo(w, h - 27); c.lineTo(w, h); c.lineTo(w / 2, h - 20); c.lineTo(0, h); c.fill(); });
    const satinM = candy({ map: satin, side: THREE.DoubleSide, alphaTest: 0.4 }, 0.34, 0);
    const tails = [new Ribbon(V(7.0, 14.6, -3.4), V(0.6, 0.1, 0.8), satinM, { length: 19, width: 2.7, points: 13, stiffness: 0.1, damping: 2.2, taper: 1.25, collide: 12.4 }), new Ribbon(V(-3.6, 15.6, -4.4), V(-0.6, 0.1, 0.8), satinM, { length: 17, width: 2.5, points: 12, stiffness: 0.1, damping: 2.2, taper: 1.2, collide: 12.4 })];
    for (const r of tails) head.add(r.mesh);

    // --- the wand: a comet whose tail has been twisted into a handle
    const wand = new THREE.Group(), spin = new THREE.Group(), wp: THREE.BufferGeometry[] = [];
    { const cols = [LILAC, WHITE, MINT];
      for (let i = 0; i < 3; i++) { // three streams, open at the head, wound together below
        const from = [V(-1.94, -1.15, 0), V(0, -1.2, 0.9), V(1.94, -1.15, 0)][i], pts = Array.from({ length: 16 }, (_, j) => { const k = j / 15, a = (i / 3) * TAU + k * 10.5, r = 0.52 * (1 - k * 0.45), m = smooth01(k / 0.30); return V(lerp(from.x, Math.sin(a) * r + 0.5 * Math.sin(k * 3.3), m), from.y - k * 13.9, lerp(from.z, Math.cos(a) * r, m)); });
        wp.push(col(tube(pts, (k) => 0.52 * (1 - 0.45 * k), 44, 7), cols[i]));
      }
      wp.push(col(put(ball(0.62, 2), 0.02, -15.2, 0), GOLD));
      const ring = new THREE.TorusGeometry(3.3, 0.36, 8, 40, TAU * 0.80); wp.push(col(put(ring, 0, 1.5, 0, 0, 0, -Math.PI * 0.30), PEACH));
      for (const a of [-0.30 * Math.PI, 0.5 * Math.PI, 1.30 * Math.PI]) wp.push(col(put(ball(0.62, 2), Math.cos(a) * 3.3, 1.5 + Math.sin(a) * 3.3, 0), a === 0.5 * Math.PI ? GOLD : MINT)); }
    const wandG = join(wp); wand.add(new THREE.Mesh(wandG, candy({ vertexColors: true })), outline(wandG, 0.11, PLUM));
    const coreG = col(starG(2.45, 0.4, 0.32), GOLD); spin.add(new THREE.Mesh(coreG, candy({ vertexColors: true }, 0.75, 0.9)), outline(coreG, 0.11, '#c9762f')); spin.position.y = 1.5; wand.add(spin); air.add(wand);
    const streamer = new Ribbon(V(), V(0.92, 0.2, 0.3), satinM, { length: 12, width: 1.9, points: 12, stiffness: 0.04, damping: 3, taper: 0.8, collide: 12 }); streamer.gravity = 240; air.add(streamer.mesh);
    // its trail of light
    const TN = 26, trailG = new THREE.BufferGeometry(), tp = new Float32Array(TN * 6), tuv: number[] = [], ti: number[] = [], path = Array.from({ length: TN }, () => V());
    for (let i = 0; i < TN; i++) { tuv.push(i / (TN - 1), 0, i / (TN - 1), 1); if (i < TN - 1) { const a = i * 2; ti.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } }
    trailG.setAttribute('position', new THREE.BufferAttribute(tp, 3).setUsage(THREE.DynamicDrawUsage)); trailG.setAttribute('uv', new THREE.Float32BufferAttribute(tuv, 2)); trailG.setIndex(ti);
    const uTr = { uA: { value: 0 }, uT: W0.uT };
    const trail = new THREE.Mesh(trailG, new THREE.ShaderMaterial({ uniforms: uTr, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: `uniform float uA,uT; varying vec2 vUv; void main(){ float k=vUv.x, y=abs(vUv.y-0.5)*2.0; vec3 c=vUv.y<0.34?vec3(1.0,0.72,0.86):vUv.y<0.67?vec3(1.0,0.97,0.86):vec3(0.62,0.95,0.86); float a=(1.0-smoothstep(0.75,1.0,y))*pow(1.0-k,1.5)*0.85; gl_FragColor=vec4(c,a*uA); }` }));
    trail.frustumCulled = false; trail.renderOrder = 6; air.add(trail);

    // --- the big one: a star of light behind the head, with rays and a ring that runs outwards
    const uH = { uOpen: { value: 0 }, uRing: { value: 1 }, uT: W0.uT, uPulse: { value: 0 } };
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(92, 92), new THREE.ShaderMaterial({ uniforms: uH, transparent: true, depthWrite: false, toneMapped: false, vertexShader: 'varying vec2 p; void main(){ p=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: `uniform float uOpen,uRing,uT,uPulse; varying vec2 p;
        float star(vec2 q,float r){ float k=0.6283185, a=atan(q.x,q.y); a=mod(a+k,2.0*k)-k; vec2 s=length(q)*vec2(cos(a),abs(sin(a))); vec2 A=vec2(r,0.0),B=vec2(cos(k),sin(k))*r*0.60,e=B-A,w=s-A; vec2 b=w-e*clamp(dot(w,e)/dot(e,e),0.0,1.0); return -length(b)*sign(e.x*w.y-e.y*w.x); }
        void main(){ float t=uT*0.35, r=length(p); vec2 q=mat2(cos(t),sin(t),-sin(t),cos(t))*p; float R=27.0*uOpen*(1.0+0.05*uPulse);
          float d=star(q,R)-1.6; vec4 o=vec4(0.0); float aa=max(fwidth(d),0.02);
          #define LAY(c,a) o=vec4((c)*(a),(a))+o*(1.0-(a))
          float an=atan(p.y,p.x); float ray=smoothstep(0.35,0.5,abs(fract(an*14.0/6.28318-uT*0.12)-0.5)*2.0*0.62+0.1); LAY(vec3(1.0,0.95,0.99),ray*0.55*smoothstep(R*1.75,R*0.8,r)*step(0.01,uOpen));
          LAY(vec3(1.0,1.0,1.0),1.0-smoothstep(-aa,aa,d-2.4)); LAY(vec3(1.0,0.66,0.80),1.0-smoothstep(-aa,aa,d-1.3)); LAY(vec3(1.0,0.93,0.72),1.0-smoothstep(-aa,aa,d)); LAY(vec3(0.72,0.95,0.87),1.0-smoothstep(-aa,aa,d+3.4)); LAY(vec3(0.83,0.72,1.0),1.0-smoothstep(-aa,aa,d+6.4));
          float g=1.0-smoothstep(0.0,0.9,abs(r-uRing*44.0)/(0.5+2.6*(1.0-uRing))); LAY(vec3(1.0,0.98,0.90),g*(1.0-uRing));
          float cut=smoothstep(-15.0,-7.0,p.y); float al=o.a*cut; if(al<0.004) discard; gl_FragColor=vec4(o.rgb*cut,al); }`, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
    halo.position.set(0, 4, -13); halo.renderOrder = -20; air.add(halo);

    // --- the star that jumps out of a wink
    const jump = new THREE.Group(), jumpG = col(starG(2.2, 0.4, 0.3), GOLD); jump.add(new THREE.Mesh(jumpG, candy({ vertexColors: true }, 0.6, 0.9)), outline(jumpG, 0.13, PLUM)); jump.visible = false; air.add(jump); const jp = V(), jv = V(); let jt = 9;

    // --- the sulk: a very small storm, with a star that would rather not
    const storm = new THREE.Group(), puffs: THREE.BufferGeometry[] = [];
    for (const [x, y, z, r] of [[-3.1, 0, 0, 1.9], [-1.0, 1.0, -0.3, 2.5], [1.5, 0.8, 0, 2.2], [3.3, -0.1, 0.1, 1.7], [0.3, -0.5, 0.7, 2.0], [-1.7, -0.5, 0.6, 1.6]]) puffs.push(col(put(ball(r, 3), x, y, z, 0, 0, 0, [1, 0.86, 0.8]), (v) => C('#8d86c9').lerp(C('#d8d0f7'), smooth01((v.y + 1.8) / 4))));
    puffs.push(col(put(plate((s) => { s.moveTo(0.2, 0); s.lineTo(-1.0, -2.3); s.lineTo(-0.1, -2.2); s.lineTo(-0.7, -4.4); s.lineTo(1.4, -1.5); s.lineTo(0.5, -1.6); s.lineTo(1.2, 0); s.closePath(); }, 0.25, 0.12, 4, 2), 2.4, -1.2, 0.2), '#ffe36e'));
    const stormG = join(puffs.map((g) => { if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); return g; }));
    storm.add(new THREE.Mesh(stormG, candy({ vertexColors: true }, 0.3, 0)), outline(stormG, 0.12, '#40306e'));
    const sulk = new THREE.Group(), sulkG = col(starG(3.1, 0.7, 0.7), '#ffd76a'); sulk.add(new THREE.Mesh(sulkG, candy({ vertexColors: true }, 0.4, 0.6)), outline(sulkG, 0.13, '#8a4a2a'));
    const faceMap = canvasTexture(512, 256, (c) => { for (const shut of [0, 1]) { c.save(); c.translate(128 + shut * 256, 128); c.lineCap = c.lineJoin = 'round'; c.strokeStyle = c.fillStyle = '#4a2350';
      for (const s of [-1, 1]) { c.lineWidth = 11; c.beginPath(); c.moveTo(s * 22, -34); c.lineTo(s * 66, -54); c.stroke(); if (shut) { c.lineWidth = 9; c.beginPath(); c.moveTo(s * 28, -4); c.quadraticCurveTo(s * 44, 6, s * 60, -4); c.stroke(); } else { c.beginPath(); c.ellipse(s * 43, -4, 13, 18, 0, 0, TAU); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(s * 43 - 4, -10, 6, 0, TAU); c.fill(); c.fillStyle = '#4a2350'; }
        c.fillStyle = 'rgba(255,110,120,0.75)'; c.beginPath(); c.ellipse(s * 72, 26, 17, 11, 0, 0, TAU); c.fill(); c.fillStyle = '#4a2350'; }
      c.lineWidth = 9; c.beginPath(); c.moveTo(-17, 44); c.quadraticCurveTo(-9, 28, 0, 36); c.quadraticCurveTo(9, 28, 17, 44); c.stroke(); c.restore(); } });
    faceMap.repeat.set(0.5, 1); const pout = new THREE.Mesh(new THREE.PlaneGeometry(4.3, 4.3), mat.glow('#ffffff', { map: faceMap, transparent: true, depthWrite: false })); pout.position.set(0, -0.35, 1.12); pout.renderOrder = 8; sulk.add(pout); sulk.position.set(-0.3, 2.4, 1.6); storm.add(sulk); storm.visible = false; air.add(storm);

    // --- hearts, stars, bubbles
    const fx = new Particles({ max: 170, cols: 4, rows: 3, fadeIn: 0.1, fadeOut: 0.3, map: canvasTexture(512, 384, (c) => {
      const cell = (i: number, f: () => void) => { c.save(); c.beginPath(); c.rect((i % 4) * 128, Math.floor(i / 4) * 128, 128, 128); c.clip(); c.translate((i % 4) * 128 + 64, Math.floor(i / 4) * 128 + 64); c.lineJoin = 'round'; f(); c.restore(); };
      const shape = (draw: () => void, a: string, b: string, line = WHITE) => { c.beginPath(); draw(); c.closePath(); c.strokeStyle = line; c.lineWidth = 11; c.stroke(); const g = c.createLinearGradient(0, -48, 0, 48); g.addColorStop(0, a); g.addColorStop(1, b); c.fillStyle = g; c.fill(); };
      const heart = () => { c.moveTo(0, 44); c.bezierCurveTo(-64, 4, -50, -46, -20, -42); c.bezierCurveTo(-6, -40, 0, -28, 0, -20); c.bezierCurveTo(0, -28, 6, -40, 20, -42); c.bezierCurveTo(50, -46, 64, 4, 0, 44); }, st = () => starPath({ moveTo: (x: number, y: number) => c.moveTo(x, -y), quadraticCurveTo: (a: number, b: number, x: number, y: number) => c.quadraticCurveTo(a, -b, x, -y), lineTo: (x: number, y: number) => c.lineTo(x, -y) } as never, 50, 0.54);
      const shine = (x: number, y: number) => { c.fillStyle = 'rgba(255,255,255,0.9)'; c.beginPath(); c.ellipse(x, y, 11, 7, -0.6, 0, TAU); c.fill(); };
      cell(0, () => { shape(heart, '#ff9cc4', '#ff6fa6'); shine(-24, -20); }); cell(1, () => { shape(heart, '#dcbcff', '#a987f5'); shine(-24, -20); });
      cell(2, () => { shape(st, '#fff2b0', '#ffc861'); shine(-10, -18); }); cell(3, () => { shape(st, '#c9ffec', '#7fe3c8'); shine(-10, -18); });
      const spark = (r: number, w: number) => { for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4, q = i % 2 ? r * w : r; c.lineTo(Math.sin(a) * q, -Math.cos(a) * q); } };
      cell(4, () => { c.shadowColor = '#ffd0ea'; c.shadowBlur = 14; c.fillStyle = '#fff'; c.beginPath(); spark(58, 0.13); c.fill(); });
      cell(5, () => { const g = c.createRadialGradient(-6, -8, 10, 0, 0, 52); g.addColorStop(0, 'rgba(255,255,255,0.04)'); g.addColorStop(0.7, 'rgba(220,200,255,0.16)'); g.addColorStop(0.92, 'rgba(255,190,225,0.6)'); g.addColorStop(1, 'rgba(180,255,235,0.85)'); c.fillStyle = g; c.beginPath(); c.arc(0, 0, 52, 0, TAU); c.fill(); c.strokeStyle = 'rgba(255,255,255,0.95)'; c.lineWidth = 7; c.lineCap = 'round'; c.beginPath(); c.arc(0, 0, 38, 3.5, 4.5); c.stroke(); c.beginPath(); c.arc(0, 0, 38, 4.8, 4.95); c.stroke(); c.lineWidth = 2.5; c.strokeStyle = 'rgba(170,140,230,0.7)'; c.beginPath(); c.arc(0, 0, 52, 0, TAU); c.stroke(); });
      cell(6, () => { c.strokeStyle = '#fff6d8'; c.lineWidth = 8; c.beginPath(); c.arc(0, 0, 50, 0, TAU); c.stroke(); }); cell(7, () => { shape(st, '#ffd9c2', '#ff9fb4'); shine(-10, -18); });
      cell(8, () => { const g = c.createLinearGradient(0, -40, 0, 40); g.addColorStop(0, '#dff3ff'); g.addColorStop(1, '#7fb6f5'); c.fillStyle = g; c.strokeStyle = '#5a63b8'; c.lineWidth = 6; c.beginPath(); c.moveTo(0, -46); c.bezierCurveTo(10, -14, 26, 4, 26, 20); c.arc(0, 20, 26, 0, Math.PI); c.bezierCurveTo(-26, 4, -10, -14, 0, -46); c.fill(); c.stroke(); });
      cell(9, () => { const g = c.createRadialGradient(0, 0, 0, 0, 0, 60); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(255,225,245,0.6)'); g.addColorStop(1, 'rgba(255,200,235,0)'); c.fillStyle = g; c.fillRect(-64, -64, 128, 128); });
    }) });
    air.add(fx.mesh);

    // --- make-up: round glossy blush, tiny stars under the eyes, a gleam on nose and lips
    const paint = new FacePaint();
    { const c = paint.make, g = paint.fx, glow = (f: (k: CanvasRenderingContext2D) => void, b = 170) => { f(c); g.save(); g.fillStyle = g.strokeStyle = `rgb(0,0,${b})`; const fs = c.fillStyle; void fs; f(g); g.restore(); };
      for (const [ids, s] of [[[50, 205, 101, 118], -1], [[280, 425, 330, 347], 1]] as [number[], number][]) {
        const [x, y] = paint.mid(...ids), p = new Path2D(); p.ellipse(x + s * 10, y + 8, 66, 44, 0, 0, TAU); paint.soft(c, p, '#ff5f93', 20, 0.5); paint.soft(g, p, 'rgb(0,0,60)', 20);
        const shine = (k: CanvasRenderingContext2D) => { if (k === c) k.fillStyle = 'rgba(255,255,255,0.9)'; k.beginPath(); k.ellipse(x + 26 + s * 10, y - 12, 13, 7, 0.5, 0, TAU); k.fill(); k.beginPath(); k.ellipse(x + 42 + s * 10, y + 4, 5, 4, 0.5, 0, TAU); k.fill(); }; glow(shine);
        ([[s * -8, 44, 14, '#ffe79a'], [s * 26, 56, 11, '#b9fbe6']] as [number, number, number, string][]).forEach(([dx, dy, r, q]) => glow((k) => { if (k === c) k.fillStyle = q; k.save(); k.translate(x + dx, y + dy); k.beginPath(); for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5, R = i % 2 ? r * 0.48 : r; k.lineTo(Math.sin(a) * R, -Math.cos(a) * R); } k.closePath(); k.fill(); k.restore(); }));
      }
      paint.soft(c, paint.path(LIPS), '#ff6f8f', 5, 0.42); const [lx, ly] = paint.mid(17, 14); const sh = new Path2D(); sh.ellipse(lx - 14, ly + 2, 17, 4.5, 0, 0, TAU); paint.soft(c, sh, '#fff', 3, 0.6); paint.soft(g, sh, 'rgb(0,0,120)', 3);
      const [nx, ny] = paint.at(4), ns = new Path2D(); ns.ellipse(nx - 5, ny - 10, 6, 9, 0, 0, TAU); paint.soft(c, ns, '#fff', 4, 0.55);
    }
    const leak = new Overlay(`vec2 q=vec2(uv.x*uAspect,uv.y); float far=smoothstep(uFaceR*1.0,uFaceR*3.4,length(p*vec2(1.15,0.9)));
      float l1=smoothstep(0.85,0.0,length((uv-vec2(0.0,1.0))*vec2(0.9,1.0)+0.05*sin(uTime*0.5))), l2=smoothstep(0.8,0.0,length((uv-vec2(1.05,0.12))*vec2(0.9,1.1)+0.04*cos(uTime*0.4))), l3=smoothstep(0.6,0.0,length(uv-vec2(1.0,0.95)));
      col=vec3(1.0,0.74,0.70)*l1+vec3(0.60,0.95,0.84)*l2+vec3(0.80,0.70,1.0)*l3; float s=l1+l2+l3; col=col/max(s,0.001)*1.2; a=clamp(s,0.0,1.0)*0.40;
      for(int i=0;i<2;i++){ float n=i==0?5.0:9.0; vec2 g=q*n+vec2(float(i)*3.7,uTime*(0.10+0.06*float(i))); vec2 id=floor(g), o=vec2(hash21(id+1.3),hash21(id+7.7))*0.5+0.25; float h=hash21(id+float(i)*11.0), r=0.10+0.16*h, d=length(fract(g)-o);
        float b=(1.0-smoothstep(r-0.03,r,d))*(0.55+0.45*smoothstep(r*0.55,r,d))*step(0.45,h)*(0.5+0.5*sin(uTime*(0.6+h)+h*40.0)); b*=0.62*far; vec3 c=h<0.63?vec3(1.0,0.86,0.92):(h<0.8?vec3(0.80,1.0,0.94):vec3(1.0,0.96,0.80)); col=mix(col,c,b/max(a+b*(1.0-a),0.001)); a=a+b*(1.0-a); }
      a*=uAmount*mix(0.35,1.0,far);`);

    const eyes = new AnimeEyes(EYES); head.add(eyes.mesh);
    const sw = new Wobble(1.7, 0.2, 1), bowW = new Wobble(3, 0.25, 0.6), burst = new Spring(0, 2.4, 0.42), tap = new Spring(0, 5, 0.3), sulkS = new Spring(0, 3, 0.4), q = new THREE.Quaternion(), M = new THREE.Matrix4();
    const v = V(), g = V(), tip = V(), last = V(), d = V(); let beatN = -1, ring = 1, side = 1, first = true, hearts = 0, trailAcc = 0, lastAn = 0, dir = 0, stormSide = -1;
    const bang = (n: number, sp: number) => { for (let i = 0; i < n; i++) { const a = Math.random() * TAU, u = Math.random() * 2 - 1, s = sp * (0.5 + Math.random() * 0.7), big = Math.random(); fx.emit({ x: tip.x, y: tip.y, z: tip.z, vx: Math.cos(a) * s, vy: Math.sin(a) * s + 5, vz: -8 - Math.abs(u) * s * 0.7, drag: 1.7, gravity: 9, life: 1 + Math.random() * 0.8, s0: 1.6 + big * 3, s1: 0.6 + big * 1.4, rot: Math.random() * 6, vr: Math.random() * 6 - 3, frame: [2, 3, 7, 4, 0, 1][Math.floor(Math.random() * 6)] }); } };
    return {
      head, air, paint, warps: eyes.warps, overlays: [leak],
      grade: { exposure: 1.03, contrast: 0.98, saturation: 1.1, shadows: '#4a3580', highlights: '#fff0f7', toning: 0.16, bloom: 0.3 },
      update(f, dt, t, reveal, beat) {
        const e = f.expr, open = Math.max(0, burst.step(e.mouthOpen > 0.3 ? 0.75 + e.mouthOpen * 0.25 : 0, dt)), grow = clamp01(reveal * 1.4);
        eyes.update(f, dt, t, reveal, beat, { scale: 1 + 0.04 * open, sparkle: clamp01(e.smile * 0.6 + open), iris: 1 + 0.03 * beat.pulse });
        // locks: they hang down whatever the head does, and swing
        sw.step(f, dt); g.set(0, -1, 0).applyQuaternion(q.copy(f.quat).invert());
        W0.uT.value = t; W0.uGust.value = 1; W0.uLag.value.set(g.x * 15 + sw.rz * 13, 1.2 * beat.pulse * (beat.pos % 2 < 1 ? 1 : 0.4), Math.max(-1.5, g.z * 12 + sw.rx * 9)); W0.uSurge.value = open * 1.4;
        const lk = pop(reveal, 0.25, 0.5, 1.0); hair.scale.set(lerp(0.9, 1, lk), lk, lerp(0.9, 1, lk)); hair.position.y = 10.5 * (1 - lk); hair.visible = reveal > 0.25;
        bowW.step(f, dt); const bk = pop(reveal, 0.05, 0.5, 2.2); top.scale.setScalar(lerp(0.55, 1, bk) * (1 + 0.012 * beat.pulse)); top.position.y = 4 * (1 - bk); top.rotation.z = bowW.rz * 0.05; top.visible = reveal > 0.06;
        tails.forEach((r, i) => { r.wind.set((i ? -230 : 200) + 90 * Math.sin(t * 1.3 + i), 40 * Math.sin(t * 1.9 + i * 2) + open * 500, -190); r.update(f.matrix, dt, pop(reveal, 0.35, 0.4, 0.6)); r.mesh.visible = reveal > 0.35; });

        // --- the wand sweeps from side to side over the head, eight beats each way, and taps on each beat
        const n = Math.floor(beat.pos), ph = beat.pos / 16, tri = Math.abs((((ph % 1) + 1) % 1) * 2 - 1), sweep = smooth01(tri), an = lerp(0.10, Math.PI - 0.10, sweep);
        const on = clamp01((reveal - 0.4) * 2.2), back = 1 - Math.min(1, open);
        v.set(Math.cos(an) * room(f, Math.cos(an), 15.6), 1 + Math.sin(an) * 22, 5 + 1.5 * Math.cos(an * 2)); v.y += 0.7 * Math.sin(t * 1.9);
        if (n !== beatN) { if (!first && on > 0.9) { tap.kick(9); fx.emit({ x: tip.x, y: tip.y, z: tip.z, life: 0.3, s0: 2, s1: 7, frame: 6, a: 0.7 }); for (let i = 0; i < 5; i++) { const a = Math.random() * TAU; fx.emit({ x: tip.x, y: tip.y, z: tip.z, vx: Math.cos(a) * 13, vy: Math.sin(a) * 13, vz: 3, drag: 2, gravity: 14, life: 0.9, s0: 1.8, s1: 0.8, vr: 4, frame: [4, 2, 3, 4, 7][i] }); } } beatN = n; first = false; }
        // over the head it flies like a comet, handle behind; at the sides it stands upright, so that it never lies across the face
        const tp0 = tap.step(0, dt), go = clamp01(Math.abs(an - lastAn) / Math.max(dt, 0.004) / 1.1) * Math.sign(an - lastAn); lastAn = an; dir = damp(dir, go, 5, dt);
        const up = dir * 1.25 * smooth01((Math.sin(an) - 0.8) / 0.17), ax = -Math.sin(an) * up - Math.cos(an) * 0.12, ay = Math.cos(an) * up + 0.62 + Math.sin(an) * 0.2, lean = Math.atan2(-ax, Math.max(0.12, ay));
        wand.position.copy(v); wand.rotation.set(0.15 * Math.sin(t * 1.4), 0.5 * Math.sin(t * 0.9), lean + (Math.cos(an) > 0 ? 0.9 : -0.9) * tp0 + 0.08 * Math.sin(t * 2.2));
        wand.scale.setScalar(Math.max(0.001, pop(reveal, 0.45, 0.45, 1.6) * 1.0 * lerp(0.25, 1, back) * (1 + 0.06 * beat.pulse))); wand.visible = reveal > 0.45; spin.rotation.set(0, 0.75 * Math.sin(t * 2.1), -t * 2.2); spin.scale.setScalar(1 + 0.18 * beat.pulse + open * 2.2);
        wand.updateMatrix(); tip.set(0, 1.5, 0).applyMatrix4(wand.matrix); d.set(0, -1.6, 0).applyMatrix4(wand.matrix);
        streamer.anchor.copy(d); streamer.wind.set(Math.cos(an) * 90 + Math.max(-60, Math.min(60, (last.x - tip.x) / Math.max(dt, 0.005) * 2)), 60 * Math.sin(t * 3), 0); streamer.update(M.makeTranslation(f.pos.x, f.pos.y, f.pos.z), dt, Math.max(0.05, wand.scale.x)); streamer.mesh.visible = wand.visible && back > 0.5;
        // trail
        trailAcc += dt; if (trailAcc > 0.022 || t < 0.1) { trailAcc = 0; for (let i = TN - 1; i > 0; i--) path[i].copy(path[i - 1]); } path[0].copy(tip); if (on === 0) for (const p of path) p.copy(tip);
        for (let i = 0; i < TN; i++) { const a = path[Math.max(0, i - 1)], b = path[Math.min(TN - 1, i + 1)]; d.copy(b).sub(a); const l = Math.hypot(d.x, d.y) || 1, w = 1.5 * (1 - i / TN) + 0.1, nx = (-d.y / l) * w, ny = (d.x / l) * w, p = path[i]; tp[i * 6] = p.x + nx; tp[i * 6 + 1] = p.y + ny; tp[i * 6 + 2] = p.z - 0.6; tp[i * 6 + 3] = p.x - nx; tp[i * 6 + 4] = p.y - ny; tp[i * 6 + 5] = p.z - 0.6; }
        trailG.attributes.position.needsUpdate = true; uTr.uA.value = on * back;
        fx.stream((16 + 10 * beat.level) * detail * on * back, dt, () => ({ x: tip.x + jit(0.8), y: tip.y + jit(0.8), z: tip.z - 0.5, vx: Math.random() * 4 - 2, vy: Math.random() * 3 - 3, life: 0.8 + Math.random() * 0.8, s0: 0.8 + Math.random() * 1.4, s1: 0.3, vr: 3, frame: [4, 9, 2, 4, 3][Math.floor(Math.random() * 5)], gravity: 4 })); last.copy(tip);

        // --- open mouth: the wand goes off
        if (f.on.mouthOpen) { ring = 0; bang(Math.round(34 * detail), 40); tip.set(0, 6, -9); bang(Math.round(20 * detail), 52); }
        ring = Math.min(1, ring + dt * 1.25); uH.uOpen.value = open * grow; uH.uRing.value = 1 - (1 - ring) ** 2; uH.uPulse.value = beat.pulse; halo.visible = grow > 0.02 && (open > 0.02 || ring < 0.99);

        // --- smile: hearts from the cheeks
        if (f.on.smile) hearts = 2; const rate = e.smile > 0.5 ? 7 : 0; hearts += rate * dt;
        while (hearts >= 1) { hearts -= 1; side = -side; mark(f, v, side > 0 ? 280 : 50); v.x += side * 1.6; v.z += 1.2; v.applyQuaternion(f.quat); d.set(side, 0.25, 0.2).applyQuaternion(f.quat); const s = 2 + Math.random() * 2.6; fx.emit({ x: v.x, y: v.y, z: v.z, vx: d.x * (9 + Math.random() * 7), vy: 7 + Math.random() * 7, vz: d.z * 6 + 2, drag: 1.1, gravity: -6, sway: 3, life: 1.5 + Math.random() * 0.7, s0: s * 0.45, s1: s * 1.35, rot: -side * 0.25, vr: Math.random() * 0.8 - 0.4, frame: Math.random() < 0.68 ? 0 : 1 }); }

        // --- wink: a star jumps out of the eye
        if (eyes.wink) { const i = eyes.winkSide; jt = 0; jp.copy(eyes.center[i]); jp.x += i ? 2.6 : -2.6; jp.y += 1.3; jp.z += 2; jp.applyQuaternion(f.quat); jv.set(i ? 15 : -15, 15, 9); fx.emit({ x: jp.x, y: jp.y, z: jp.z, life: 0.4, s0: 3, s1: 10, rot: 0.2, vr: 1.5, frame: 4 }); for (let k = 0; k < 9; k++) { const a = Math.random() * TAU; fx.emit({ x: jp.x, y: jp.y, z: jp.z, vx: Math.cos(a) * 15 + jv.x * 0.4, vy: Math.sin(a) * 15 + 5, vz: 4, drag: 2, gravity: 10, life: 0.9, s0: 1.9, s1: 0.6, vr: 5, frame: [4, 2, 7, 4, 3][k % 5] }); } }
        if (jt < 1.5) { jt += dt; jv.y -= 17 * dt; jp.addScaledVector(jv, dt); jump.position.copy(jp); jump.rotation.set(0.3, t * 5, t * 3); jump.scale.setScalar(Math.max(0.001, Math.min(1, jt * 5) * (0.6 + jt * 0.75) * clamp01((1.5 - jt) * 4) * reveal)); if (Math.random() < dt * 30) fx.emit({ x: jp.x, y: jp.y, z: jp.z - 0.5, vx: jit(3), vy: jit(3), life: 0.7, s0: 1.6, s1: 0.4, vr: 4, frame: 4 }); } jump.visible = jt < 1.5;

        // --- brows down: the sulk
        const sk = Math.max(0, sulkS.step(e.browDown > 0.45 ? 1 : 0, dt)) * grow; if (!storm.visible) stormSide = f.pos.x < 0 ? 1 : -1; storm.visible = sk > 0.02;
        if (storm.visible) { storm.position.set(stormSide * room(f, stormSide, stormSide > 0 ? 13 : 10, 10) + 0.6 * Math.sin(t * 1.1), (stormSide > 0 ? 19.5 : 17.2) + 0.5 * Math.sin(t * 1.7) - (1 - Math.min(1, sk)) * 5, 5); storm.scale.setScalar(sk * 0.92); storm.rotation.z = 0.05 * Math.sin(t * 2.3); sulk.rotation.set(0, f.yaw * 0.6, 0.10 * Math.sin(t * 2.3 + 1) - f.roll * 0.4); sulk.position.y = 2.4 + 0.25 * Math.abs(Math.sin(t * 4)); faceMap.offset.x = t % 2.7 < 0.13 ? 0.5 : 0; if (sk > 0.7) fx.stream(9, dt, () => ({ x: storm.position.x + jit(3.2), y: storm.position.y - 2, z: storm.position.z + jit(1), vy: -11, gravity: 26, life: 0.42, s0: 1.3, s1: 1.2, frame: 8 })); }

        // --- things that float up around the person, big ones far to the side
        if (Math.random() < dt * 7 * detail && reveal > 0.3) { const s = Math.random() < 0.5 ? -1 : 1, near = Math.random() < 0.25, bub = Math.random() < 0.5, sz = bub ? 1.6 + Math.random() * 3.4 : 1.1 + Math.random() * 1.9; fx.emit({ x: s * (near ? 13 + Math.random() * 6 : 9 + Math.random() * 15), y: -20 + Math.random() * 26, z: near ? 8 + Math.random() * 6 : -8 - Math.random() * 14, vx: Math.random() * 2 - 1, vy: 4 + Math.random() * 5, sway: 2.4, life: 3 + Math.random() * 2, s0: sz * 0.7, s1: sz * 1.1, rot: Math.random() * 0.8 - 0.4, vr: Math.random() - 0.5, a: 0.95, frame: bub ? 5 : [0, 1, 2, 3, 7][Math.floor(Math.random() * 5)] }); }
        fx.opacity = grow; fx.update(dt);
      },
      dispose() { eyes.dispose(); paint.dispose(); leak.dispose(); fx.dispose(); trailG.dispose(); for (const r of [...tails, streamer]) r.dispose(); },
    };
  },
};
export default def;
