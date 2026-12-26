import { THREE, V, HEAD, mat, patch, lathe, put, merge, tint, taperTube, canvasTexture, Particles, FacePaint, Overlay, mark, pop, Spring, Wobble, clamp01, damp, lerp, TAU, EYE_L, EYE_R, LIPS, type VibeDef } from '../kit/index.ts';

type P2 = [number, number];
/** Half the height of a digit's centre line, half the width, half the stroke. */
const HH = 3.35, HW = 2.35, INK = 0.76;
const arc = (cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, n = 14): P2[] => Array.from({ length: n + 1 }, (_, i) => { const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180; return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]; });
const UP = HH - 2.1; // middle of the upper bowl
/** Our own digits: strokes, and the place in each one that an eye looks through. */
const DIGITS: { s: P2[][]; eye: P2 }[] = [
  { s: [arc(0, 0, HW, HH, 90, 450, 30)], eye: [0, 0.25] },
  { s: [[[-1.0, 2.0], [0.2, 2.6], [1.15, HH], [1.15, -HH]], [[-0.7, -HH], [2.7, -HH]]], eye: [-1.2, -0.35] },
  { s: [[...arc(0, UP, HW, 2.1, 172, -38, 16), [-0.6, -1.9], [-HW, -HH], [HW + 0.15, -HH]]], eye: [-0.1, UP - 0.05] },
  { s: [arc(-0.15, UP, HW, 2.1, 155, -90, 16), arc(-0.15, -2.1, HW + 0.1, 1.25, 90, -160, 14)], eye: [-0.2, UP] },
  { s: [[[1.35, -HH], [1.35, HH], [-2.9, -1.35], [2.75, -1.35]]], eye: [-0.5, 0.55] },
  { s: [[[HW - 0.1, HH], [-1.75, HH], [-1.95, 0.75], ...arc(0, -HH + 2.1, HW, 2.1, 128, -150, 18)]], eye: [-0.1, -HH + 2.05] },
  { s: [[[1.7, HH], [0.2, HH - 0.35], [-1.35, 1.7], ...arc(0, -HH + 2.1, HW, 2.1, 160, 520, 26)]], eye: [0, -HH + 2.1] },
  { s: [[[-HW - 0.1, HH], [HW, HH], [1.15, 0.6], [0.2, -HH]]], eye: [-1.0, 0.55] },
  { s: [arc(0, UP, HW - 0.05, 2.1, 90, 450, 26), arc(0, -2.1, HW + 0.1, 1.25, 90, 450, 24)], eye: [0, UP] },
  { s: [[[-1.7, -HH], [-0.2, -HH + 0.35], [1.35, -1.7], ...arc(0, UP, HW, 2.1, -20, 340, 26)]], eye: [0, UP] },
];
/** Outline loops of field < 0 on a grid (marching squares), inside to the left. */
function outlines(f: (x: number, y: number) => number, x0: number, y0: number, x1: number, y1: number, h: number) {
  const nx = Math.ceil((x1 - x0) / h), ny = Math.ceil((y1 - y0) / h), g = new Float32Array((nx + 1) * (ny + 1));
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) g[j * (nx + 1) + i] = f(x0 + i * h, y0 + j * h) || 1e-6;
  const next = new Map<number, number>(), pt = new Map<number, THREE.Vector2>(), W = nx + 1;
  const hor = (i: number, j: number) => { const k = (j * W + i) * 2; if (!pt.has(k)) { const a = g[j * W + i], b = g[j * W + i + 1]; pt.set(k, new THREE.Vector2(x0 + (i + a / (a - b)) * h, y0 + j * h)); } return k; };
  const ver = (i: number, j: number) => { const k = (j * W + i) * 2 + 1; if (!pt.has(k)) { const a = g[j * W + i], b = g[(j + 1) * W + i]; pt.set(k, new THREE.Vector2(x0 + i * h, y0 + (j + a / (a - b)) * h)); } return k; };
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const c = (g[j * W + i] < 0 ? 1 : 0) | (g[j * W + i + 1] < 0 ? 2 : 0) | (g[(j + 1) * W + i + 1] < 0 ? 4 : 0) | (g[(j + 1) * W + i] < 0 ? 8 : 0); if (!c || c === 15) continue;
    const B = () => hor(i, j), T = () => hor(i, j + 1), L = () => ver(i, j), R = () => ver(i + 1, j), go = (a: number, b: number) => next.set(a, b);
    switch (c) { case 1: go(B(), L()); break; case 2: go(R(), B()); break; case 3: go(R(), L()); break; case 4: go(T(), R()); break; case 5: go(B(), L()); go(T(), R()); break; case 6: go(T(), B()); break; case 7: go(T(), L()); break; case 8: go(L(), T()); break; case 9: go(B(), T()); break; case 10: go(L(), T()); go(R(), B()); break; case 11: go(R(), T()); break; case 12: go(L(), R()); break; case 13: go(B(), R()); break; case 14: go(L(), B()); break; }
  }
  const loops: THREE.Vector2[][] = [];
  while (next.size) { const s = next.keys().next().value as number; let k = s; const l: THREE.Vector2[] = []; while (next.has(k)) { l.push(pt.get(k)!); const n = next.get(k)!; next.delete(k); k = n; } 
    const thin: THREE.Vector2[] = []; for (let i = 0; i < l.length; i++) { const a = thin.length ? thin[thin.length - 1] : l[l.length - 1], b = l[i], c = l[(i + 1) % l.length]; const d = a.distanceTo(b); if (d < h * 0.45) continue; const cr = Math.abs((b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x)) / (d * b.distanceTo(c) + 1e-6); if (cr < 0.035 && d < 1.1) continue; thin.push(b); } if (thin.length > 4) loops.push(thin); }
  return loops;
}
/** From September on the party is for the year to come. */
export function partyYear(d = new Date()) { return d.getMonth() >= 8 ? d.getFullYear() + 1 : d.getFullYear(); }

const HOP = 'uniform vec4 uHop; attribute float aD; float hopOf(){ return aD<-0.5?0.0:aD<0.5?uHop.x:aD<1.5?uHop.y:aD<2.5?uHop.z:uHop.w; }\n';
/** Glitter: each grain is a tiny mirror with its own tilt. */
function glitter<T extends THREE.MeshStandardMaterial>(m: T, scale: number, uT: THREE.IUniform, hop?: THREE.IUniform) {
  return patch(m, 'glit' + scale + (hop ? 'h' : ''), (s) => {
    s.uniforms.uT = uT; if (hop) s.uniforms.uHop = hop;
    s.vertexShader = (hop ? HOP : '') + 'varying vec3 vO;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\nvO=position; ${hop ? 'transformed.y+=hopOf();' : ''}`);
    s.fragmentShader = `varying vec3 vO; uniform float uT; vec3 h33(vec3 p){ p=fract(p*vec3(0.1031,0.1030,0.0973)); p+=dot(p,p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx); }\n` + s.fragmentShader
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec3 gq=vO*${scale.toFixed(1)}; float gw=length(fwidth(gq)); float ga=1.0-smoothstep(0.7,2.2,gw); vec3 gc=h33(floor(gq)+17.0), g2=h33(floor(gq*0.43)+5.0); gc=mix(g2,gc,ga);
        normal=normalize(normal+(gc-0.5)*vec3(1.15,1.15,0.4)); float gs=fract(gc.x*7.0+dot(normal,vec3(2.3,1.7,0.0))+uT*0.11*(gc.y-0.5));`)
      .replace('#include <opaque_fragment>', `outgoingLight*=0.55+0.75*gc.z; outgoingLight+=smoothstep(0.90,1.0,gs)*(diffuseColor.rgb*0.6+0.55)*1.15;\n#include <opaque_fragment>`);
  });
}

/** Countdown: the coming year as a pair of light-bulb glasses, a party hat with a clock on it, and a blower that unrolls. */
const def: VibeDef = {
  id: 'countdown',
  colors: ['#ffb52e', '#fff1c4'],
  create({ rnd, detail }) {
    const head = new THREE.Group(), torso = new THREE.Group(), air = new THREE.Group();
    const uT = { value: 0 }, uHop = { value: new THREE.Vector4() }, uP = { value: 0 }, uStep = { value: 0 }, uAll = { value: 0 }, uOn = { value: 0 };
    const quadG = (n: number, m: number, at: (u: number, k: number, o: THREE.Vector3) => void) => {
      const pos: number[] = [], uv: number[] = [], idx: number[] = [], v = V();
      for (let i = 0; i <= m; i++) for (let j = 0; j <= n; j++) { at(j / n, i / m, v); pos.push(v.x, v.y, v.z); uv.push(j / n, i / m); }
      for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) { const p = i * (n + 1) + j, q = p + n + 1; idx.push(p, p + 1, q, q, p + 1, q + 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
    };

    // --- the year glasses
    const year = String(partyYear()).padStart(4, '0').slice(-4).split('').map(Number), BEND = 19, EX = 3.25, EY = 2.8;
    const specs = new THREE.Group(), digitG: THREE.BufferGeometry[] = [], bulbs: { p: THREE.Vector3; n: THREE.Vector3; d: number; i: number }[] = [];
    const segDist = (x: number, y: number, a: P2, b: P2) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = clamp01(((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1)); return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t); };
    // Inner digits stand so that an eye looks through each; the outer ones stand beside them.
    const extent = (d: number, k: number) => { let a = 9, b = -9; for (const s of DIGITS[d].s) for (const p of s) { a = Math.min(a, p[0]); b = Math.max(b, p[0]); } return [(a - INK) * k, (b + INK) * k]; };
    const x1 = -EX - DIGITS[year[1]].eye[0], x2 = EX - DIGITS[year[2]].eye[0], K = 0.94;
    const x0 = x1 + extent(year[1], 1)[0] - 0.12 - extent(year[0], K)[1], x3 = x2 + extent(year[2], 1)[1] + 0.12 - extent(year[3], K)[0];
    const place = [[x0, EY - 0.25, K, 0.09], [x1, EY - DIGITS[year[1]].eye[1], 1, 0], [x2, EY - DIGITS[year[2]].eye[1], 1, 0], [x3, EY - 0.25, K, -0.09]];
    const front = new THREE.Color('#ffc247'), edge = new THREE.Color('#d3122f'), rimC = new THREE.Color('#ffe7a6'), ankles: THREE.Vector3[] = [];
    let bi = 0;
    year.forEach((d, i) => {
      const { s, eye } = DIGITS[d], inner = i === 1 || i === 2, [px, py, k, tilt] = place[i];
      const f = (x: number, y: number) => { let m = 99; for (const l of s) for (let q = 1; q < l.length; q++) m = Math.min(m, segDist(x, y, l[q - 1], l[q])); m -= INK - 0.2; return inner ? Math.max(m, 1 - Math.hypot((x - eye[0]) / 1.82, (y - eye[1]) / 1.6)) : m; };
      const loops = outlines(f, -4.4, -4.6, 4.4, 4.6, 0.24), area = (l: THREE.Vector2[]) => THREE.ShapeUtils.area(l);
      const solid = loops.filter((l) => area(l) > 0.3).sort((a, b) => area(b) - area(a)).map((l) => new THREE.Shape(l)); for (const h of loops) if (area(h) < -0.2) solid[0].holes.push(new THREE.Path(h));
      const g = new THREE.ExtrudeGeometry(solid, { depth: 0.85, bevelEnabled: true, bevelSize: 0.2, bevelThickness: 0.2, bevelSegments: 2, curveSegments: 4 });
      tint(g, (_v, n) => (n.z > 0.85 ? front : n.z > 0.2 ? rimC : edge));
      const phi = px / BEND, M = new THREE.Matrix4().compose(V(Math.sin(phi) * BEND, py, Math.cos(phi) * BEND - BEND + 6.15), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, phi, tilt)), V(k, k, 1)), N = V(0, 0, 1).transformDirection(M);
      g.applyMatrix4(M); g.setAttribute('aD', new THREE.Float32BufferAttribute(new Array(g.attributes.position.count).fill(i), 1)); g.deleteAttribute('uv'); digitG.push(g);
      const got: P2[] = [];
      for (const l of s) { let run = 0; const c = new THREE.CurvePath<THREE.Vector2>(); for (let q = 1; q < l.length; q++) c.add(new THREE.LineCurve(new THREE.Vector2(...l[q - 1]), new THREE.Vector2(...l[q]))); const L = c.getLength(), n = Math.max(2, Math.round(L / 1.22)); for (; run <= n; run++) { const q = c.getPointAt(Math.min(0.9999, run / n)); if (got.some((o) => Math.hypot(o[0] - q.x, o[1] - q.y) < 0.95)) continue; if (inner && Math.hypot(q.x - eye[0], q.y - eye[1]) < 1.95) continue; got.push([q.x, q.y]); bulbs.push({ p: V(q.x, q.y, 1.02).applyMatrix4(M), n: N, d: i, i: bi++ }); } }
      if (!inner) ankles.push(V(Math.sign(px) * 2.2, 1.3, 0.2).applyMatrix4(M));
    });
    const flat = (g: THREE.BufferGeometry, d: number) => { const h = g.index ? g.toNonIndexed() : g; h.deleteAttribute('uv'); h.setAttribute('aD', new THREE.Float32BufferAttribute(new Array(h.attributes.position.count).fill(d), 1)); return h; };
    const cat = (list: THREE.BufferGeometry[], keys: string[]) => { const g = new THREE.BufferGeometry(); for (const k of keys) { const n = list[0].attributes[k].itemSize, a = new Float32Array(list.reduce((q, h) => q + h.attributes[k].count * n, 0)); let o = 0; for (const h of list) { a.set(h.attributes[k].array as Float32Array, o); o += h.attributes[k].count * n; } g.setAttribute(k, new THREE.BufferAttribute(a, n)); } return g; };
    digitG.push(flat(tint(taperTube([V(-1.5, EY + 1.1, 6.5), V(-0.6, EY + 1.65, 6.7), V(0.6, EY + 1.65, 6.7), V(1.5, EY + 1.1, 6.5)], () => 0.34, 10, 8), rimC), -1));
    ankles.forEach((p) => { const s = Math.sign(p.x); digitG.push(flat(tint(taperTube([p, V(s * 10.4, 3.2, 0.5), V(s * 9.6, 2.6, -3.6), V(s * 9.1, 0.4, -5)], (k) => 0.34 - 0.1 * k, 16, 7), edge), -1)); });
    const goldGlit = glitter(mat.std({ vertexColors: true, roughness: 0.3, metalness: 0.75, envMapIntensity: 1.5 }), 7.5, uT, uHop);
    specs.add(new THREE.Mesh(cat(digitG, ['position', 'normal', 'color', 'aD']), goldGlit));
    // bulbs and their halos: one mesh each
    const nb = bulbs.length, dome = new THREE.SphereGeometry(0.36, 9, 6, 0, TAU, 0, Math.PI * 0.62).rotateX(Math.PI / 2).toNonIndexed(), dn = dome.attributes.position.count;
    const bp = new Float32Array(nb * dn * 3), bno = new Float32Array(nb * dn * 3), bd = new Float32Array(nb * dn), bx = new Float32Array(nb * dn), hc = new Float32Array(nb * 18), ho = new Float32Array(nb * 12), hd = new Float32Array(nb * 6), hx = new Float32Array(nb * 6), q0 = new THREE.Quaternion(), tv = V(), corner = [-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1];
    bulbs.forEach((b, i) => {
      q0.setFromUnitVectors(V(0, 0, 1), b.n);
      for (let j = 0; j < dn; j++) { const o = (i * dn + j) * 3; tv.fromBufferAttribute(dome.attributes.position as THREE.BufferAttribute, j).applyQuaternion(q0).add(b.p); tv.toArray(bp, o); tv.fromBufferAttribute(dome.attributes.normal as THREE.BufferAttribute, j).applyQuaternion(q0).toArray(bno, o); bd[i * dn + j] = b.d; bx[i * dn + j] = b.i; }
      for (let j = 0; j < 6; j++) { b.p.toArray(hc, (i * 6 + j) * 3); ho[(i * 6 + j) * 2] = corner[j * 2]; ho[(i * 6 + j) * 2 + 1] = corner[j * 2 + 1]; hd[i * 6 + j] = b.d; hx[i * 6 + j] = b.i; }
    });
    const LIT = 'uniform float uStep,uP,uAll,uOn; float litOf(float i){ float c=mod(i-uStep,3.0); float on=c<0.5?1.0:0.16; return uOn*clamp(max(on*(0.62+0.5*uP),uAll),0.0,1.4); }\n';
    const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.BufferAttribute(bp, 3)); bg.setAttribute('normal', new THREE.BufferAttribute(bno, 3)); bg.setAttribute('aD', new THREE.BufferAttribute(bd, 1)); bg.setAttribute('aI', new THREE.BufferAttribute(bx, 1));
    const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.BufferAttribute(hc, 3)); hg.setAttribute('aO', new THREE.BufferAttribute(ho, 2)); hg.setAttribute('aD', new THREE.BufferAttribute(hd, 1)); hg.setAttribute('aI', new THREE.BufferAttribute(hx, 1));
    const bulbU = { uHop, uStep, uP, uAll, uOn };
    specs.add(new THREE.Mesh(bg, new THREE.ShaderMaterial({ uniforms: bulbU, toneMapped: false, vertexShader: HOP + LIT + 'attribute float aI; varying float vL; varying vec3 vN,vP; void main(){ vL=litOf(aI); vec3 p=position; p.y+=hopOf(); vec4 m=modelViewMatrix*vec4(p,1.0); vP=m.xyz; vN=normalMatrix*normal; gl_Position=projectionMatrix*m; }',
      fragmentShader: 'varying float vL; varying vec3 vN,vP; void main(){ vec3 n=normalize(vN),e=normalize(-vP); float d=max(dot(n,e),0.0); float sp=pow(max(dot(n,normalize(e+vec3(-0.4,0.9,0.4))),0.0),50.0); vec3 off=vec3(1.0,0.80,0.50)*(0.50+0.42*d); vec3 on=mix(vec3(1.0,0.72,0.30),vec3(1.0,0.98,0.88),pow(d,1.5)); gl_FragColor=vec4(mix(off,on,clamp(vL,0.0,1.0))+sp*0.5,1.0); }' })));
    const halo = new THREE.Mesh(hg, new THREE.ShaderMaterial({ uniforms: bulbU, toneMapped: false, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, vertexShader: HOP + LIT + 'attribute float aI; attribute vec2 aO; varying float vL; varying vec2 vO; void main(){ vL=litOf(aI); vO=aO; vec3 p=position; p.y+=hopOf(); vec4 m=modelViewMatrix*vec4(p,1.0); m.xy+=aO*(0.75+0.75*vL); m.z+=0.3; gl_Position=projectionMatrix*m; }',
      fragmentShader: 'varying float vL; varying vec2 vO; void main(){ float r=length(vO); float g=exp(-r*r*5.0)*smoothstep(1.0,0.6,r); gl_FragColor=vec4(vec3(1.0,0.66,0.26)*g*max(vL-0.17,0.0)*0.5,1.0); }' })); halo.renderOrder = 40; specs.add(halo); head.add(specs);

    // --- party hat: midnight foil with gold swirls, a ruffle, a tinsel pompom, a clock
    const hatP = new THREE.Group(), hat = new THREE.Group(), CR = 6.1, CH = 14.2;
    const foilT = canvasTexture(1024, 512, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#2a3fc4'); g.addColorStop(0.5, '#1a2487'); g.addColorStop(1, '#131a63'); c.fillStyle = g; c.fillRect(0, 0, w, h);
      for (let i = -3; i < 9; i++) { const y = (i * h) / 5; c.fillStyle = '#ffc94f'; c.beginPath(); c.moveTo(0, y); c.lineTo(w, y + h * 0.4); c.lineTo(w, y + h * 0.4 + 26); c.lineTo(0, y + 26); c.fill(); c.fillStyle = '#fff3cf'; c.beginPath(); c.moveTo(0, y + 36); c.lineTo(w, y + h * 0.4 + 36); c.lineTo(w, y + h * 0.4 + 42); c.lineTo(0, y + 42); c.fill(); }
      for (let i = -3; i < 9; i++) for (let k = 0; k < 9; k++) { const x = (k + 0.5 + (i % 2) * 0.5) * (w / 9), y = (i * h) / 5 + (x / w) * h * 0.4 + 73, r = 15 + rnd() * 5; c.fillStyle = k % 3 ? '#ffd873' : '#ff8fae'; c.beginPath(); for (let q = 0; q < 10; q++) { const a = -Math.PI / 2 + (q * Math.PI) / 5 + rnd() * 0.02, R = q % 2 ? r * 0.45 : r; c.lineTo(x + Math.cos(a) * R, y + Math.sin(a) * R * 0.8); } c.fill(); }
    });
    const coneG = quadG(56, 12, (u, k, o) => { const a = (u - 0.5) * TAU + Math.PI, r = lerp(CR, 0.42, k) + 0.35 * Math.sin(k * Math.PI) + 0.05 * Math.sin(a * 7 + k * 9) * (1 - k); o.set(Math.sin(a) * r, k * CH, Math.cos(a) * r); });
    hat.add(new THREE.Mesh(coneG, mat.std({ map: foilT, roughness: 0.26, metalness: 0.62, envMapIntensity: 1.7, side: THREE.DoubleSide })));
    const tulle = canvasTexture(64, 64, (c) => { const g = c.createLinearGradient(0, 64, 0, 0); g.addColorStop(0, '#8d0a22'); g.addColorStop(0.62, '#e0193c'); g.addColorStop(0.72, '#ffcf6a'); g.addColorStop(1, '#ffe9b0'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); });
    const ruff = (r: number, w: number, y: number, n: number, ph: number) => quadG(200, 4, (u, k, o) => { const a = u * TAU, f = Math.sin(a * n + ph) * (0.15 + k); o.set(Math.sin(a) * (r + w * k + 0.18 * Math.cos(a * n * 2)), y + f * 0.85 - 0.75 * k * k + 0.3 * k, Math.cos(a) * (r + w * k)); });
    hat.add(new THREE.Mesh(merge([ruff(CR - 0.1, 2.0, 0.1, 21, 0), ruff(CR - 0.25, 1.35, 0.85, 17, 1)]), mat.satin('#ffffff', { map: tulle, emissive: '#300408' })));
    // tinsel strips, used by the pompom and the garland
    const strip = quadG(1, 4, (u, k, o) => { const w = 0.17 * (1 - 0.7 * k); o.set((u - 0.5) * 2 * w * Math.cos(k * 2.2), k, 0.16 * Math.sin(k * 3) + (u - 0.5) * 2 * w * Math.sin(k * 2.2)); });
    const tinselM = patch(mat.metal('#ffffff', { roughness: 0.2, side: THREE.DoubleSide, envMapIntensity: 1.7 }), 'tinsel', (s) => {
      Object.assign(s.uniforms, { uT, uP }); s.vertexShader = 'uniform float uT; varying float vI,vK;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvI=float(gl_InstanceID); vK=position.y; transformed.z+=position.y*position.y*0.14*sin(uT*2.6+vI*1.3);');
      s.fragmentShader = 'uniform float uT,uP; varying float vI,vK;\n' + s.fragmentShader.replace('#include <opaque_fragment>', `float ti=fract(sin(floor(vI+0.5)*12.9898)*43758.5); outgoingLight*=0.55+0.85*vK; outgoingLight+=diffuseColor.rgb*(0.10+0.24*vK); outgoingLight+=smoothstep(0.90,1.0,fract(ti*5.0+dot(normal.xy,vec2(1.9,1.3))+uT*0.17))*vec3(1.0,0.95,0.8)*(0.7+0.7*uP);\n#include <opaque_fragment>`);
    });
    const tinsel = (n: number, at: (i: number, p: THREE.Vector3, d: THREE.Vector3) => number, cols: string[]) => {
      const me = new THREE.InstancedMesh(strip, tinselM, n), M = new THREE.Matrix4(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), p = V(), d = V(), c = new THREE.Color(), up = V(0, 1, 0);
      for (let i = 0; i < n; i++) { const l = at(i, p, d); q.setFromUnitVectors(up, d.normalize()).multiply(q2.setFromAxisAngle(up, rnd() * TAU)); me.setMatrixAt(i, M.compose(p, q, V(1 + rnd() * 0.6, l, 1))); me.setColorAt(i, c.set(cols[Math.floor(rnd() * cols.length)])); }
      me.frustumCulled = false; return me;
    };
    const pomP = new THREE.Group(); pomP.position.y = CH - 0.4;
    pomP.add(tinsel(170, (_i, p, d) => { const a = rnd() * TAU, z = rnd() * 2 - 1, r = Math.sqrt(1 - z * z); d.set(Math.cos(a) * r, z, Math.sin(a) * r); p.copy(d).multiplyScalar(0.5); p.y += 1.0; return 1.7 + rnd() * 0.7; }, ['#ffd15c', '#fff2cf', '#ffd15c', '#ff6f91']));
    hat.add(pomP);
    // the clock
    const clock = new THREE.Group(), faceT = canvasTexture(256, 256, (c) => {
      const g = c.createRadialGradient(128, 110, 10, 128, 128, 128); g.addColorStop(0, '#fffdf4'); g.addColorStop(0.8, '#fbeecb'); g.addColorStop(1, '#d9b56a'); c.fillStyle = g; c.fillRect(0, 0, 256, 256); c.translate(128, 128);
      for (let i = 0; i < 60; i++) { c.save(); c.rotate((i / 60) * TAU); c.fillStyle = '#1a2487'; if (i % 5 === 0) c.fillRect(i ? -4 : -9, -108, i ? 8 : 18, i % 15 ? 20 : 30); else c.fillRect(-1.5, -106, 3, 8); c.restore(); }
      c.strokeStyle = '#d3122f'; c.lineWidth = 3; c.beginPath(); c.arc(0, 0, 56, 0, TAU); c.stroke();
    });
    const goldM = mat.gold(), R = 2.75;
    clock.add(new THREE.Mesh(new THREE.CircleGeometry(R, 36), mat.std({ map: faceT, roughness: 0.35, emissive: '#ffffff', emissiveMap: faceT, emissiveIntensity: 0.22 })));
    const bezel = new THREE.TorusGeometry(R + 0.1, 0.38, 10, 44), crown = lathe([[0.32, 0], [0.55, 0.2], [0.55, 0.7], [0.2, 0.95], [0.01, 1]], 12, 3); clock.add(new THREE.Mesh(merge([bezel, put(crown, 0, R + 0.35, 0), put(new THREE.SphereGeometry(0.3, 12, 8), 0, 0, 0.32)]), goldM));
    const handG = (l: number, w: number) => { const s = new THREE.Shape(); s.moveTo(-w * 0.6, -0.35); s.lineTo(-w, l * 0.62); s.lineTo(0, l); s.lineTo(w, l * 0.62); s.lineTo(w * 0.6, -0.35); return new THREE.ShapeGeometry(s); };
    const handM = mat.std({ color: '#16205f', roughness: 0.4 }), hourH = new THREE.Mesh(handG(1.45, 0.27), handM), minH = new THREE.Mesh(handG(2.2, 0.19), mat.std({ color: '#d3122f', roughness: 0.4, emissive: '#50000c' })); hourH.position.z = 0.12; minH.position.z = 0.22; clock.add(hourH, minH);
    const ck = 0.27, cr = lerp(CR, 0.42, ck) + 0.6; clock.position.set(-Math.sin(0.12) * cr, ck * CH, Math.cos(0.12) * cr); clock.rotation.set(-0.30, -0.12, 0.05); hat.add(clock);
    hatP.position.set(2.1, 11.9, -2.7); hatP.add(hat); head.add(hatP);
    // the elastic under the chin; its lower part follows the jaw
    const uJaw = { value: 0 }, el: THREE.Vector3[] = []; for (let i = 0; i <= 24; i++) { const a = ((i / 24) * 2 - 1) * Math.PI * 0.86, r = Math.cos(a / 2); el.push(V(Math.sin(a) * (8.9 - 2.2 * r * r), 1.0 - Math.cos(a) * 11.5, -1.5 + 4.2 * r * r)); }
    const elastic = new THREE.Mesh(taperTube(el, () => 0.11, 60, 5), patch(mat.std({ color: '#fff6e2', roughness: 0.6 }), 'jaw', (s) => { s.uniforms.uJaw = uJaw; s.vertexShader = 'uniform float uJaw;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.y+=uJaw*smoothstep(-2.0,-10.0,position.y);'); })); head.add(elastic);

    // --- the blower: a paper tube rolled up by the vertex shader
    const BL = 21, uU = { value: 1 }, uSag = { value: new THREE.Vector2() }, blowP = new THREE.Group(), sides = 10, ns = 110;
    const bpos: number[] = [], buv: number[] = [], bidx: number[] = [];
    for (let i = 0; i <= ns; i++) for (let j = 0; j <= sides; j++) { const a = (j / sides) * TAU; bpos.push(Math.cos(a), Math.sin(a), i / ns); buv.push(j / sides, i / ns); }
    for (let i = 0; i < ns; i++) for (let j = 0; j < sides; j++) { const p = i * (sides + 1) + j, q = p + sides + 1; bidx.push(p, p + 1, q, q, p + 1, q + 1); }
    const rollG = new THREE.BufferGeometry(); rollG.setAttribute('position', new THREE.Float32BufferAttribute(bpos, 3)); rollG.setAttribute('normal', new THREE.Float32BufferAttribute(bpos, 3)); rollG.setAttribute('uv', new THREE.Float32BufferAttribute(buv, 2)); rollG.setIndex(bidx);
    const paperT = canvasTexture(64, 512, (c) => { for (let i = 0; i < 22; i++) { c.fillStyle = ['#ff3d6e', '#ffd15c', '#2f46d8', '#fff3d6'][i % 4]; c.beginPath(); c.moveTo(0, i * 26 - 20); c.lineTo(64, i * 26 + 8); c.lineTo(64, i * 26 + 36); c.lineTo(0, i * 26 + 8); c.fill(); } for (let y = 0; y < 512; y += 7) { c.fillStyle = 'rgba(0,0,0,0.07)'; c.fillRect(0, y, 64, 2); } });
    const paperM = patch(mat.std({ map: paperT, roughness: 0.36, metalness: 0.25, side: THREE.DoubleSide, envMapIntensity: 1.2 }), 'roll', (s) => {
      Object.assign(s.uniforms, { uU, uSag }); const L = BL.toFixed(1);
      s.vertexShader = `uniform float uU; uniform vec2 uSag; vec3 bP;
        void rollUp(vec3 q, out vec3 pos, out vec3 nor){ float s=q.z*${L}, U=uU, b=0.075; vec2 P; float an, r0=0.42; float fl=smoothstep(U+0.5,U-2.0,s);
          if(s<U){ P=vec2(s,0.0); an=0.0; } else { float R=sqrt(r0*r0+2.0*b*(${L}-U)), t=s-U, r=sqrt(max(R*R-2.0*b*t,r0*r0*0.5)); an=(R-r)/b; P=vec2(U,-R)+r*vec2(sin(an),cos(an)); }
          vec2 T=vec2(cos(an),-sin(an)), N=vec2(sin(an),cos(an)); float w=mix(0.95,0.80,fl)*smoothstep(-0.2,1.2,s+0.35), h=mix(0.07,0.58,fl)*(1.0+0.10*sin(s*3.6))*smoothstep(-0.5,1.6,s);
          float k=min(s,U)/${L}; vec3 bend=vec3(uSag.x*k*k,uSag.y*k*k,0.0);
          pos=vec3(q.x*w,P.y+N.y*q.y*h,P.x+N.x*q.y*h)+bend; nor=normalize(vec3(q.x*h,N.y*q.y*w,N.x*q.y*w)+1e-4); }\n` + s.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 objectNormal; rollUp(position,bP,objectNormal);').replace('#include <begin_vertex>', 'vec3 transformed=bP;');
    });
    const roll = new THREE.Mesh(rollG, paperM); roll.frustumCulled = false; roll.position.z = 2.5;
    const piece = lathe([[0.36, 0], [0.42, 0.3], [0.5, 1.2], [0.62, 2.1], [0.86, 2.6], [0.88, 2.9], [0.7, 2.95]], 20, 4).rotateX(Math.PI / 2); blowP.add(roll, new THREE.Mesh(piece, mat.plastic('#ffc531', { emissive: '#3a2000' })));
    head.add(blowP);

    // --- tinsel garland round the neck, both ends hanging down
    const gar = new THREE.CatmullRomCurve3([V(5.0, -33, 9.5), V(5.8, -27, 9.6), V(7.8, -20.5, 7.4), V(9.6, -15.8, 1.8), V(7.8, -13.0, -6.5), V(0, -12.2, -11.5), V(-7.8, -13.0, -6.5), V(-9.6, -15.8, 1.8), V(-7.4, -20.5, 7.4), V(-4.8, -25.5, 9.8), V(-3.9, -29.5, 9.8)], false, 'centripetal');
    const garP = Array.from({ length: 121 }, (_, i) => gar.getPointAt(i / 120)), garT = Array.from({ length: 121 }, (_, i) => gar.getTangentAt(i / 120)), nT = Math.round(1050 * lerp(0.7, 1, detail)), side = V(), side2 = V();
    const boa = new THREE.Group(); boa.add(tinsel(nT, (i, p, d) => { const k = Math.round((i / nT) * 120), a = i * 2.4 + rnd() * 0.8; p.copy(garP[k]); side.set(0, 1, 0).cross(garT[k]).normalize(); side2.copy(garT[k]).cross(side); d.copy(side).multiplyScalar(Math.cos(a)).addScaledVector(side2, Math.sin(a)).addScaledVector(garT[k], (rnd() - 0.5) * 1.2); return 2.3 + rnd() * 1.3; }, ['#ffcf55', '#ffcf55', '#fff0c8', '#ffb02e', '#e8243f']));
    boa.add(new THREE.Mesh(taperTube(garP.filter((_, i) => i % 5 === 0), () => 1.05, 70, 8), glitter(mat.std({ color: '#d99a2a', roughness: 0.35, metalness: 0.7, envMapIntensity: 1.3 }), 4, uT))); torso.add(boa);

    // --- fireworks: each spark is a streak that the vertex shader flies along its own path
    const NB = 5, per = Math.round(84 * lerp(0.6, 1, detail)), fw = new THREE.InstancedBufferGeometry(), fq = new THREE.PlaneGeometry(1, 1); fw.index = fq.index; fw.setAttribute('position', fq.attributes.position);
    const aDir = new Float32Array(NB * per * 4), aB = new Float32Array(NB * per * 2); for (let i = 0; i < NB * per; i++) { const j = i % per, z = 1 - (2 * (j + 0.5)) / per, a = j * 2.39996, r = Math.sqrt(1 - z * z), sp = j % 4 === 0 ? 0.55 : 0.92 + rnd() * 0.16; aDir.set([Math.cos(a) * r * sp, Math.sin(a) * r * sp, z * sp, rnd()], i * 4); aB.set([Math.floor(i / per), j % 4 === 0 ? 1 : 0], i * 2); }
    fw.setAttribute('aDir', new THREE.InstancedBufferAttribute(aDir, 4)); fw.setAttribute('aB', new THREE.InstancedBufferAttribute(aB, 2)); fw.instanceCount = NB * per;
    const bursts = Array.from({ length: NB }, () => new THREE.Vector4(0, 0, 0, 99)), bSize = new Float32Array(NB), bCol = Array.from({ length: NB }, () => new THREE.Color('#fff')), bCol2 = Array.from({ length: NB }, () => new THREE.Color('#fff'));
    const works = new THREE.Mesh(fw, new THREE.ShaderMaterial({ uniforms: { uB: { value: bursts }, uS: { value: bSize }, uC: { value: bCol }, uD: { value: bCol2 }, uOn }, transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending,
      vertexShader: `uniform vec4 uB[${NB}]; uniform float uS[${NB}]; uniform vec3 uC[${NB}],uD[${NB}]; attribute vec4 aDir; attribute vec2 aB; varying vec3 vC; varying vec2 vQ;
        vec3 at(float t,float s){ float k=1.0-exp(-2.9*t); return aDir.xyz*s*k-vec3(0.0,1.0,0.0)*t*t*s*0.13; }
        void main(){ int i=int(aB.x+0.5); float t=uB[i].w, life=(1.25+0.55*aDir.w)*(0.75+uS[i]*0.012); vQ=position.xy*2.0; float f=clamp(1.0-t/life,0.0,1.0);
          if(f<=0.0||t<=0.0){ gl_Position=vec4(2.0,2.0,2.0,1.0); return; }
          vec4 a=modelViewMatrix*vec4(uB[i].xyz+at(t,uS[i]),1.0), b=modelViewMatrix*vec4(uB[i].xyz+at(max(0.0,t-0.17-0.10*t),uS[i]),1.0); vec2 d=a.xy-b.xy; float L=length(d)+1e-3; d/=L; float w=0.34+0.010*uS[i];
          vec4 p=mix(b,a,position.y+0.5); p.xy+=vec2(d.y,-d.x)*position.x*w*2.0+d*(position.y)*w;
          float tw=f<0.45?0.35+0.95*step(0.45,fract(aDir.w*17.0+t*9.0)):1.0; vC=mix(uC[i],uD[i],aB.y)*pow(f,0.7)*tw*1.25; vC+=vec3(1.0,0.9,0.7)*exp(-t*9.0)*0.35; vC*=smoothstep(-13.0,1.0,uB[i].y+at(t,uS[i]).y); gl_Position=projectionMatrix*p; }`,
      fragmentShader: 'uniform float uOn; varying vec3 vC; varying vec2 vQ; void main(){ float e=1.0-vQ.x*vQ.x; float k=0.5+0.5*vQ.y; float g=max(e,0.0)*k*k*smoothstep(1.0,0.75,vQ.y); gl_FragColor=vec4((vC*g+vec3(1.0,0.95,0.85)*pow(max(e,0.0),4.0)*pow(k,5.0)*g*length(vC)*0.5)*uOn,1.0); }' }));
    works.frustumCulled = false; works.renderOrder = -10; air.add(works);

    // --- paper in the air: confetti at three depths, curled streamers
    const confT = canvasTexture(256, 64, (c) => { const g = (x: number) => { const l = c.createLinearGradient(x, 0, x + 64, 64); l.addColorStop(0, '#fff'); l.addColorStop(0.5, '#cfcfcf'); l.addColorStop(1, '#f4f4f4'); return l; }; c.fillStyle = g(0); c.fillRect(12, 16, 40, 32); c.fillStyle = g(64); c.fillRect(64 + 24, 5, 15, 54); c.fillStyle = g(128); c.beginPath(); c.arc(160, 32, 20, 0, TAU); c.fill(); c.strokeStyle = g(192); c.lineWidth = 9; c.beginPath(); c.moveTo(200, 14); c.bezierCurveTo(250, 6, 190, 42, 246, 52); c.stroke(); });
    const conf = new Particles({ max: Math.round(170 * detail), map: confT, cols: 4, rows: 1, fadeIn: 0.05, fadeOut: 0.2 }); air.add(conf.mesh);
    const PC = [[1, 0.80, 0.32], [1, 0.94, 0.76], [0.94, 0.20, 0.32], [0.30, 0.42, 0.95], [1, 0.56, 0.68], [1, 0.72, 0.2]];
    const NS = 8, curlG = quadG(1, 44, (u, k, o) => { const a = k * TAU * 3.4, r = 1.15 * (1 - 0.35 * k); o.set(Math.cos(a) * r, -k * 9 + (u - 0.5) * 1.15, Math.sin(a) * r); }), curls = new THREE.InstancedMesh(curlG, mat.std({ roughness: 0.4, metalness: 0.35, side: THREE.DoubleSide, envMapIntensity: 1.3 }), NS); curls.frustumCulled = false; air.add(curls);
    const cs = Array.from({ length: NS }, (_, i) => { curls.setColorAt(i, new THREE.Color(['#ffcf55', '#e8243f', '#3a55e8', '#fff0c8'][i % 4])); const s = i % 2 ? 1 : -1; return { x: s * (13 + rnd() * 13), y: -30 + rnd() * 66, z: -16 + rnd() * 16, v: 7 + rnd() * 5, r: rnd() * TAU, w: (0.8 + rnd()) * s, s: 0.75 + rnd() * 0.6 }; });

    // --- champagne light: discs that rise like bubbles, and a glow when the sky lights up
    const uFl = { value: 0 }, uFc = { value: new THREE.Color('#ffc24a') };
    const champagne = new Overlay(`
      vec3 L=vec3(0.0); float face=exp(-dot(p,p)/(uFaceR*uFaceR*1.5));
      for(int i=0;i<3;i++){ float k=float(i), N=3.2+k*2.1; vec2 q=vec2(uv.x*uAspect+0.03*sin(uTime*0.5+uv.y*5.0+k),uv.y-uTime*(0.020+0.014*k))*N+k*3.7; vec2 c=floor(q), f=fract(q)-0.5; float h=hash21(c+k*11.0), h2=hash21(c+5.0+k);
        float r=0.13+0.20*h2; vec2 o=(vec2(h,h2)-0.5)*(0.9-2.0*r); float d=length(f-o)/r; float disc=smoothstep(1.0,0.86,d)*(0.55+0.45*smoothstep(0.35,1.0,d)); float tw=0.55+0.45*sin(uTime*(0.7+h)+h*40.0);
        L+=mix(vec3(1.0,0.66,0.22),mix(vec3(1.0,0.88,0.62),vec3(1.0,0.45,0.42),step(0.85,h2)),step(0.5,h))*disc*tw*step(0.42,h)*(0.34-0.07*k); }
      L*=(1.0-0.94*face)*(0.9+0.35*uBeat);
      L+=vec3(1.0,0.60,0.20)*0.16*smoothstep(0.30,-0.05,uv.y)+uFc*uFl*(0.10+0.34*smoothstep(0.35,1.05,uv.y))*(1.0-0.5*face);
      col=L*uAmount; a=1.0;`, { blending: 'add', uniforms: { uFl, uFc }, head: 'uniform float uFl; uniform vec3 uFc;' });

    // --- skin: rosy cheeks, gold glitter on the lids
    const paint = new FacePaint(`
      float gh(vec2 q){ q=fract(q*vec2(123.34,456.21)); q+=dot(q,q+45.32); return fract(q.x*q.y); }
      float grains(vec2 uv, float n, vec3 nn){ vec2 q=uv*n, i=floor(q), f=fract(q)-0.5; float h=gh(i), g=gh(i+7.7), k=gh(i+3.1); return smoothstep(0.42,0.18,length(f-(vec2(h,g)-0.5)*0.35))*smoothstep(0.72,0.98,fract(h*9.0+dot(nn,vec3(g*8.0-4.0,k*8.0-4.0,0.0))+uTime*0.08*(k-0.5)))*step(0.3,k); }
      vec3 extra(vec3 col, vec3 skin, vec2 uv, vec4 make, vec3 n, float amount){ float g=texture2D(tFx,uv).b; if(g<0.02) return col;
        float s=grains(uv,190.0,n)*0.8+grains(uv+0.3,110.0,n); return col+mix(vec3(1.0,0.74,0.26),vec3(1.0,0.95,0.8),gh(floor(uv*110.0)))*s*g*amount*(1.0+0.5*uBeat); }`);
    const m = paint.make; 
    for (const [e, s, ch] of [[EYE_L, 1, 425], [EYE_R, -1, 205]] as const) {
      paint.soft(m, paint.path(e, { grow: 1.75, dy: -14 }), 'rgba(226,150,30,0.42)', 14); paint.soft(m, paint.path(e, { grow: 1.16 }), 'rgba(60,24,8,0.45)', 6); paint.soft(paint.fx, paint.path(e, { grow: 1.8, dy: -16 }), 'rgb(0,0,230)', 14);
      const [x, y] = paint.at(ch), p = new Path2D(); p.ellipse(x + s * 34, y - 18, 66, 54, 0, 0, TAU); paint.soft(m, p, 'rgba(255,58,72,0.33)', 34); paint.soft(paint.fx, p, 'rgb(0,0,60)', 26);
    }
    for (const e of [EYE_L, EYE_R]) { // the eyes themselves stay bare
      m.save(); m.globalCompositeOperation = 'destination-out'; paint.soft(m, paint.path(e, { grow: 0.98 }), '#000', 4); m.restore();
      paint.fx.save(); paint.fx.globalCompositeOperation = 'multiply'; paint.soft(paint.fx, paint.path(e, { grow: 1.04 }), 'rgb(255,255,0)', 4); paint.fx.restore();
    }
    paint.soft(m, paint.path(LIPS), 'rgba(205,20,50,0.30)', 5);

    const v = V(), M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = V(), dir = V(0.80, -0.16, 0.60).normalize(), Z = V(0, 0, 1), tip = V();
    const wob = new Wobble(2.6, 0.2, 1), sway = new Wobble(1.6, 0.3, 0.6), lift = new Spring(0, 3.4, 0.24), un = new Spring(0, 2.7, 0.3), minute = new Spring(0, 5, 0.35), hops = [0, 1, 2, 3].map(() => new Spring(0, 4, 0.3)), blowSway = new Spring(0, 3, 0.18);
    let beatN = -1, barN = -1, slot = 0, ipd = 1, blown = 0; const HUES = [['#ffc24a', '#fff0c0'], ['#ff5470', '#ffd27a'], ['#6d86ff', '#fff0c0'], ['#ff8a3c', '#ff5c8a'], ['#5fe0c0', '#ffe9a8']];
    const shoot = (x: number, y: number, z: number, size: number, hue: number) => { const i = slot++ % NB; bursts[i].set(x, y, z, 0); bSize[i] = size; const h = HUES[hue % HUES.length]; bCol[i].set(h[0]).convertLinearToSRGB(); bCol2[i].set(h[1]).convertLinearToSRGB(); uFc.value.copy(bCol[i]); uFl.value = Math.max(uFl.value, size > 40 ? 1 : 0.38); };
    const burst = (n: number, x: number, y: number, z: number, sp: number, d: THREE.Vector3) => { for (let i = 0; i < n; i++) { const c = PC[Math.floor(rnd() * PC.length)], k = sp * (0.35 + rnd() * 0.8), b = 0.8 + rnd() * 1.2; conf.emit({ x, y, z, vx: d.x * k + (rnd() - 0.5) * sp * 0.75, vy: d.y * k + (rnd() - 0.35) * sp * 0.6, vz: d.z * k * 0.5 + (rnd() - 0.6) * sp * 0.4, life: 2 + rnd() * 1.5, s0: b, s1: b, rot: rnd() * 6, vr: rnd() * 8 - 4, r: c[0], g: c[1], b: c[2], frame: Math.floor(rnd() * 4), gravity: 34, drag: 1.7, sway: 8, tumble: 0.95 }); } };
    return {
      head, torso, air, paint, overlays: [champagne],
      grade: { exposure: 0.97, contrast: 1.07, saturation: 1.1, shadows: '#2a1030', highlights: '#ffe3ad', toning: 0.24, vignette: 0.62, vignetteColor: '#1a0716', bloom: 0.12 },
      update(f, dt, t, reveal, beat) {
        const e = f.expr, bn = Math.floor(beat.pos), bar = Math.floor(beat.pos / 4), onBeat = bn !== beatN, onBar = bar !== barN; beatN = bn; barN = bar;
        uT.value = t; uP.value = beat.pulse; uStep.value = ((bn % 3) + 3) % 3; uOn.value = clamp01((reveal - 0.55) / 0.3);
        uAll.value = damp(uAll.value, e.mouthOpen > 0.45 ? 1.15 : e.smile > 0.5 && Math.sin(t * 14) > 0 ? 0.9 : 0, 14, dt); uFl.value = damp(uFl.value, 0, 2.4, dt);
        wob.step(f, dt); sway.step(f, dt);
        // glasses: fitted to the distance between the eyes; the digits hop one after another, a wink flicks its own side
        mark(f, v, 473); const xl = v.x, yl = v.y; mark(f, v, 468); ipd = damp(ipd, Math.max(0.88, Math.min(1.14, (xl - v.x) / (2 * HEAD.eyeL.x))), 2, dt);
        const ps = pop(reveal, 0.25, 0.45, 1.3); specs.scale.set(ps * ipd, ps, ps); specs.position.set((xl + v.x) / 2, (1 - ps) * 3 + ((yl + v.y) / 2 - HEAD.eyeL.y) * 0.8 + e.browUp * 0.35, 0);
        if (onBeat) hops[((bn % 4) + 4) % 4].kick(13); if (f.on.wink) { const l = e.blinkL > e.blinkR ? 2 : 0; hops[l].kick(24); hops[l + 1].kick(24); } if (f.on.mouthOpen) hops.forEach((h, i) => h.kick(14 + i * 5));
        uHop.value.set(hops[0].step(0, dt), hops[1].step(0, dt) * 0.6, hops[2].step(0, dt) * 0.6, hops[3].step(0, dt));
        // hat: jumps up on its elastic when the brows go up
        if (f.on.browUp) lift.kick(16); if (f.on.mouthOpen) lift.kick(26); if (onBeat) lift.kick(1.6); lift.step(e.browUp * 1.2, dt);
        const ph = pop(reveal, 0.02, 0.5, 1.5); hatP.scale.setScalar(ph); hatP.position.y = 11.9 + Math.max(-0.4, lift.x) + (1 - clamp01(reveal * 2)) * 6; hatP.rotation.set(-0.10 + wob.rx * 0.12, 0, -0.25 + wob.rz * 0.16 + lift.x * 0.03); pomP.rotation.set(wob.rx * 0.8, 0, wob.rz * 0.8); pomP.scale.setScalar(1 + beat.pulse * 0.10);
        mark(f, v, 152); uJaw.value = damp(uJaw.value, Math.max(-4, Math.min(2, v.y + 0.15 - (HEAD.chin.y - 0.2))) - 0.6, 20, dt);
        elastic.visible = reveal > 0.25; elastic.scale.setScalar(lerp(1.25, 1, clamp01((reveal - 0.25) / 0.2)));
        // clock: the minute hand jumps on each beat and reaches twelve at the end of three bars
        minute.step(bn, dt); minH.rotation.z = -(minute.x / 12) * TAU; hourH.rotation.z = -(minute.x / 144) * TAU + 0.35; clock.scale.setScalar(1 + (((bn % 12) + 12) % 12 === 0 ? beat.pulse * 0.22 : beat.pulse * 0.05));
        // the blower
        const blow = clamp01(Math.max(e.mouthOpen * 1.35 - 0.1, e.kiss * 0.95 - 0.12)); un.step(blow, dt); uU.value = Math.min(BL - 0.2, 0.9 + Math.max(0, un.x) * (BL - 2.6) * lerp(0.6, 1, clamp01(e.mouthOpen * 2)));
        blowSway.step(wob.rz * 6 + Math.sin(t * 19) * un.x * 0.9, dt); uSag.value.set(blowSway.x, -1.2 - 2.5 * un.x + Math.sin(t * 23) * un.x * 0.7);
        const pb = pop(reveal, 0.55, 0.4); mark(f, v, 14, 13); mark(f, S, 14); blowP.scale.setScalar(pb); blowP.position.set(v.x + 0.75, lerp(v.y, S.y, 0.75) + 0.1, S.z + 0.25); blowP.quaternion.setFromUnitVectors(Z, tip.copy(dir).setY(dir.y + un.x * 0.10)); 
        tip.multiplyScalar(uU.value + 3.5).add(blowP.position); if (blow > 0.5 && un.x > 0.8 && !blown) { blown = 1; tip.applyQuaternion(f.quat); burst(Math.round(26 * detail), tip.x, tip.y, tip.z, 34, v.copy(dir).applyQuaternion(f.quat)); } if (blow < 0.25) blown = 0;
        // garland
        const pg = pop(reveal, 0.15, 0.55, 1.1); boa.scale.set(lerp(0.75, 1, pg), pg, lerp(0.75, 1, pg)); boa.position.y = -13 * (1 - pg); boa.visible = pg > 0.01; boa.rotation.set(sway.rx * 0.25, 0, sway.rz * 0.3);
        // sky
        for (const b of bursts) b.w += dt;
        if (onBar && reveal > 0.6) { const s = bar % 2 ? 1 : -1; shoot(s * (12 + rnd() * 9), 17 + rnd() * 12, -34 - rnd() * 14, 17 + rnd() * 9, bar % 5); }
        if (onBeat && bn % 4 === 2 && reveal > 0.9 && rnd() < 0.6) shoot((rnd() < 0.5 ? -1 : 1) * (20 + rnd() * 8), 4 + rnd() * 16, -40, 11 + rnd() * 5, Math.floor(rnd() * 5));
        if (f.on.mouthOpen) { shoot(0, 17, -40, 52, 0); shoot(-17, 22, -52, 26, 1); shoot(18, 25, -50, 26, 2); burst(Math.round(34 * detail), -17, -6, -8, 60, v.set(0.1, 1, 0)); burst(Math.round(34 * detail), 17, -6, -8, 60, v.set(-0.1, 1, 0)); }
        // confetti: most behind and beside the head, a few large pieces close to the camera at the edges
        if (reveal > 0.3) conf.stream(24 * detail, dt, () => { const near = rnd() < 0.16, s = rnd() < 0.5 ? -1 : 1, c = PC[Math.floor(rnd() * PC.length)], b = near ? 1.5 + rnd() : 0.8 + rnd() * 0.8; return { x: near ? s * (11 + rnd() * 6) : (rnd() - 0.5) * 62, y: near ? 19 : 30, z: near ? 8 + rnd() * 6 : -8 - rnd() * 24, vy: -9 - rnd() * 8, life: near ? 3 : 5, s0: b, s1: b, rot: rnd() * 6, vr: rnd() * 5 - 2.5, r: c[0], g: c[1], b: c[2], frame: Math.floor(rnd() * 4), sway: 7, tumble: 0.95 }; });
        conf.opacity = reveal; conf.update(dt);
        const kS = clamp01((reveal - 0.3) / 0.5);
        cs.forEach((c, i) => { c.y -= c.v * dt; if (c.y < -38) c.y = 36; c.r += c.w * dt; E.set(Math.sin(t * 0.9 + i) * 0.35, c.r, Math.cos(t * 0.7 + i * 2) * 0.3); M4.compose(tip.set(c.x + Math.sin(t * 0.6 + i) * 1.5, c.y, c.z), Q.setFromEuler(E), S.setScalar(c.s * kS + 0.0001)); curls.setMatrixAt(i, M4); }); curls.instanceMatrix.needsUpdate = true; curls.visible = reveal > 0.3;
      },
    };
  },
};
export default def;
