import { THREE, V, mat, patch, fuzz, lathe, plate, put, tint, warp, taperTube, ball, canvasTexture, Particles, FacePaint, Overlay, Spring, onHead, mark, pop, clamp01, damp, lerp, smooth01, noise3, TAU, BROW_L, BROW_R, EYE_L, EYE_R, type VibeDef } from '../kit/index.ts';

type V3 = THREE.Vector3;
const C = (c: THREE.ColorRepresentation) => new THREE.Color(c);

/**
 * Faceted crystals in one draw call. Each corner knows its distance to the facet's edges (for glowing edge lines) and the
 * point and moment it grows from, so the whole crown can sprout branch by branch in the vertex shader.
 */
class Facets {
  pos: number[] = []; bar: number[] = []; col: number[] = []; piv: number[] = [];
  /** `skip`: the edge opposite to that corner is not a real edge of the crystal. */
  tri(p: V3[], c: THREE.Color[], skip: number[], root: V3, at: number) {
    for (let i = 0; i < 3; i++) {
      this.pos.push(p[i].x, p[i].y, p[i].z); this.col.push(c[i].r, c[i].g, c[i].b); this.piv.push(root.x, root.y, root.z, at);
      for (let j = 0; j < 3; j++) this.bar.push(skip.includes(j) ? 1 : i === j ? 1 : 0);
    }
  }
  /** A crystal limb through points; radius 0 at the end gives a tip. */
  limb(pts: V3[], radii: number[], sides: number, at: number, color: (k: number) => THREE.Color, rnd: () => number, root = pts[0]) {
    const n = pts.length, t = V(), u = V(), w = V(), rings: V3[][] = [];
    const jit = Array.from({ length: sides }, () => (rnd() - 0.5) * 0.55), fat = Array.from({ length: sides }, () => 0.82 + rnd() * 0.36);
    u.set(0.3, 0.1, 1);
    for (let i = 0; i < n; i++) {
      t.copy(pts[Math.min(n - 1, i + 1)]).sub(pts[Math.max(0, i - 1)]).normalize();
      u.addScaledVector(t, -u.dot(t)).normalize(); w.crossVectors(t, u);
      const ring: V3[] = [];
      for (let j = 0; j < sides; j++) { const a = ((j + jit[j]) / sides) * TAU, r = radii[i] * fat[j] * (i > 0 && radii[i] > 0 ? 0.92 + rnd() * 0.16 : 1); ring.push(pts[i].clone().addScaledVector(u, Math.cos(a) * r).addScaledVector(w, Math.sin(a) * r)); }
      rings.push(ring);
    }
    for (let i = 0; i < n - 1; i++) {
      const c0 = color(i / (n - 1)), c1 = color((i + 1) / (n - 1)), tip = radii[i + 1] === 0;
      for (let j = 0; j < sides; j++) {
        const q = (j + 1) % sides, A = rings[i][j], B = rings[i][q], D = rings[i + 1][j], E = rings[i + 1][q];
        if (tip) this.tri([A, B, pts[i + 1]], [c0, c0, c1], n > 3 ? [] : [2], root, at);
        else { const last = i === n - 3; this.tri([A, B, E], [c0, c0, c1], [1, 2], root, at); this.tri([A, E, D], [c0, c1, c1], last ? [2] : [0, 2], root, at); }
      }
    }
  }
  /** One quartz-like point: narrow foot, thick shoulder, tip off the middle. */
  point(root: V3, dir: V3, len: number, r: number, at: number, color: (k: number) => THREE.Color, rnd: () => number, sides = 6) {
    const d = dir.clone().normalize(), off = V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(r * 0.7);
    this.limb([root, root.clone().addScaledVector(d, len * 0.3), root.clone().addScaledVector(d, len * (0.68 + rnd() * 0.1)), root.clone().addScaledVector(d, len).add(off)], [r * 0.7, r, r * 0.82, 0], sides, at, color, rnd);
  }
  build() {
    const g = new THREE.BufferGeometry(), f = (a: number[], n: number) => new THREE.Float32BufferAttribute(a, n);
    g.setAttribute('position', f(this.pos, 3)); g.setAttribute('color', f(this.col, 3)); g.setAttribute('aBar', f(this.bar, 3)); g.setAttribute('aPiv', f(this.piv, 4)); g.computeVertexNormals();
    return g;
  }
}

/** A canvas that is drawn by the processor: long lines with thousands of pieces choke the graphics chip. */
function plainCanvas(w: number, h: number) { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; return cv.getContext('2d', { willReadFrequently: true })!; }
/** Joins parts into one geometry (position, normal, colour) without looking for equal corners, which is slow. */
function join(list: THREE.BufferGeometry[]) {
  let n = 0, m = 0; for (const g of list) { if (!g.attributes.normal) g.computeVertexNormals(); n += g.attributes.position.count; m += g.index ? g.index.count : g.attributes.position.count; }
  const out = new THREE.BufferGeometry(), idx = new Uint16Array(m);
  for (const k of ['position', 'normal', 'color']) { if (!list.every((g) => g.attributes[k])) continue; const a = new Float32Array(n * 3); let o = 0; for (const g of list) { a.set(g.attributes[k].array as Float32Array, o); o += g.attributes[k].array.length; } out.setAttribute(k, new THREE.BufferAttribute(a, 3)); }
  let o = 0, q = 0; for (const g of list) { const c = g.attributes.position.count; if (g.index) for (let i = 0; i < g.index.count; i++) idx[q++] = g.index.getX(i) + o; else for (let i = 0; i < c; i++) idx[q++] = i + o; o += c; }
  out.setIndex(new THREE.BufferAttribute(idx, 1)); return out;
}
/** Tube whose faces look outwards, whichever way the points run. */
function tube(...a: Parameters<typeof taperTube>) {
  const g = taperTube(...a), p = g.attributes.position, n = g.attributes.normal, c = V(), x = V(), sides = a[3] ?? 12, at = (sides + 1) * 2; let dot = 0;
  for (let j = 0; j < sides; j++) c.add(x.fromBufferAttribute(p, at + j)); c.divideScalar(sides);
  for (let j = 0; j < sides; j++) dot += x.fromBufferAttribute(p, at + j).sub(c).dot(V().fromBufferAttribute(n, at + j));
  if (dot < 0) { const i = g.index!.array as Uint16Array; for (let k = 0; k < i.length; k += 3) { const t = i[k]; i[k] = i[k + 1]; i[k + 1] = t; } const na = n.array as Float32Array; for (let k = 0; k < na.length; k++) na[k] = -na[k]; }
  return g;
}

/** Frost Monarch: a ruler of snow with a wild crown of grown ice, and a very small, very correct butler. */
const def: VibeDef = {
  id: 'frost',
  colors: ['#1c8fb0', '#e4f8ff'],
  create({ rnd, detail }) {
    const head = new THREE.Group(), torso = new THREE.Group(), world = new THREE.Group();
    const uGrow = { value: 0 }, uPulse = { value: 0 }, uT = { value: 0 };

    // --- the ice: deep colour, veils and cracks inside, light that climbs with the beat, glowing edges
    const iceM = patch(mat.ice('#ffffff', '#79d6ff', { vertexColors: true, side: THREE.DoubleSide, envMapIntensity: 1.15, roughness: 0.1 }), 'frostcrown', (s) => {
      Object.assign(s.uniforms, { uGrow, uPulse, uT });
      s.vertexShader = 'attribute vec3 aBar; attribute vec4 aPiv; uniform float uGrow; varying vec3 vBar,vPo,vRay;\n' + s.vertexShader.replace('#include <begin_vertex>', `
        float g=clamp((uGrow-aPiv.w)/0.3,0.0,1.0)-1.0; g=max(1.0+2.5*g*g*g+1.5*g*g,0.0);
        vec3 transformed=aPiv.xyz+(position-aPiv.xyz)*g; vBar=aBar; vPo=position;
        vRay=position+transpose(mat3(modelViewMatrix))*modelViewMatrix[3].xyz;`);
      s.fragmentShader = 'uniform float uPulse,uT; varying vec3 vBar,vPo,vRay;\n' + s.fragmentShader.replace('#include <opaque_fragment>', `
        vec3 fw=fwidth(vBar)*1.1+0.006; vec3 e3=smoothstep(vec3(0.0),fw,vBar); float line=1.0-min(e3.x,min(e3.y,e3.z));
        float face=abs(dot(normalize(vViewPosition),normal));
        vec3 q=vPo+normalize(vRay)*(0.7+0.5*face);
        float veil=sin(q.x*1.9+sin(q.y*1.3+q.z))*sin(q.z*2.3+q.y*0.8);
        float crack=smoothstep(0.05,0.0,abs(fract(dot(q,vec3(0.42,0.27,0.55))+0.13*sin(q.y*1.7))-0.5))+0.7*smoothstep(0.04,0.0,abs(fract(dot(q,vec3(-0.5,0.31,0.36))+0.1*sin(q.x*2.1))-0.5));
        float climb=0.5+0.5*sin(q.y*0.55-uT*2.2);
        outgoingLight*=0.72+0.30*veil+0.25*(1.0-face);
        outgoingLight+=diffuseColor.rgb*pow(face,1.4)*(0.18+uPulse*0.8*(0.3+0.7*climb));
        outgoingLight+=vec3(0.55,0.85,1.0)*crack*0.20*(0.6+uPulse);
        outgoingLight=mix(outgoingLight,vec3(0.80,0.97,1.05),line*(0.62+0.3*min(uPulse,1.0)));
        #include <opaque_fragment>`);
    });
    const teal = C('#04758f'), deep = C('#062f68'), violet = C('#4a1fb4'), white = C('#e2f6ff');
    const shade = (a: THREE.Color, b: THREE.Color, tip = 0.62) => (k: number) => (k < tip ? a.clone().lerp(b, k / tip) : b.clone().lerp(white, (k - tip) / (1 - tip)));
    const ice = new Facets();

    // antlers: a beam that swings out and up, tines, and small crystals grown at the forks
    for (const s of [-1, 1]) {
      const j = () => (rnd() - 0.5) * 0.9;
      const beam = [V(s * 5.6, 9.6, -1.6), V(s * 8.2, 13.4, -1.8), V(s * 11.8 + j(), 16.6, -1.2), V(s * 14.6 + j(), 20.6, -0.4), V(s * 14.9 + j(), 25 + j(), 0.2), V(s * 12.9 + j(), 30.2 + j(), 0.4)];
      ice.limb(beam, [2.1, 1.75, 1.45, 1.2, 0.85, 0], 6, 0.2, shade(deep, violet, 0.7), rnd);
      const tine = (i: number, k: number, dx: number, dy: number, dz: number, r: number, at: number, bend = 0.25) => {
        const a = beam[i].clone().lerp(beam[i + 1], k), d = V(s * dx, dy, dz);
        ice.limb([a, a.clone().addScaledVector(d, 0.42).add(V(0, -bend, 0.2)), a.clone().addScaledVector(d, 0.8), a.clone().add(d).add(V(-s * bend, bend * 2, 0))], [r, r * 0.86, r * 0.6, 0], 5, at, shade(violet, teal, 0.6), rnd);
        for (let q = 0; q < 3; q++) ice.point(a.clone().add(V(j() * 0.6, j() * 0.4, 0.3)), V(s * (rnd() - 0.2) * 1.5, 0.4 + rnd(), 0.5 + rnd() * 0.8), 1.5 + rnd() * 1.5, 0.42 + rnd() * 0.2, at + 0.08, shade(teal, white, 0.8), rnd, 5);
      };
      tine(1, 0.3, 5.6, 1.9, 1.4, 1.0, 0.36);
      tine(2, 0.35, 5.0, 3.9, 0.6, 0.92, 0.42);
      tine(2, 0.9, -4.6, 6.4, 0.8, 0.95, 0.46, 0.5);
      tine(3, 0.75, 3.6, 4.6, 0.6, 0.72, 0.52);
      // crystals crowding round the foot
      for (let q = 0; q < 7; q++) { const a = s * (0.75 + q * 0.13), p = onHead(a, 0.72 - Math.abs(q - 3) * 0.03, 0.2); ice.point(p, V(Math.sin(a) * 0.9 + (rnd() - 0.5) * 0.5, 1.3, Math.cos(a) * 0.8), 2.6 + rnd() * 3.2, 0.62 + rnd() * 0.4, 0.16 + rnd() * 0.12, shade(rnd() < 0.5 ? teal : violet, teal, 0.55), rnd); }
    }
    // a fan of shards at the back of the crown
    const fan = [[-0.66, 7.6, 1.05], [-0.44, 10.2, 1.3], [-0.22, 13.2, 1.55], [0.02, 16.2, 1.8], [0.25, 12.4, 1.5], [0.46, 10.8, 1.25], [0.68, 7.2, 1.0]];
    fan.forEach(([a, len, r], i) => ice.point(V(Math.sin(a) * 6.4, 11.6 + Math.cos(a) * 0.8, -3.4), V(Math.sin(a) * 1.15, 1, -0.08), len, r, 0.1 + Math.abs(i - 3) * 0.05, shade(i % 2 ? teal : deep, i % 2 ? violet : teal, 0.7), rnd));
    // icicles under the rim, uneven, shortest above the eyes
    for (let i = 0; i < 15; i++) {
      const a = (i - 7) * 0.145 + (rnd() - 0.5) * 0.05, p = onHead(a, 0.5, 0.75), len = [1.5, 0.8, 2.2, 1.1, 0.7, 1.6, 0.9, 2.3, 0.8, 1.3, 0.7, 1.9, 0.9, 1.4, 2.0][i] * 1.05;
      ice.limb([p.clone().add(V(0, 0.5, -0.1)), p.clone().add(V(0, -len * 0.4, 0.05)), p.clone().add(V(0, -len, 0.05))], [0.36, 0.22, 0], 5, 0.55 + rnd() * 0.15, (k) => teal.clone().lerp(white, 0.45 + k * 0.5), rnd);
    }
    const crown = new THREE.Mesh(ice.build(), iceM); crown.frustumCulled = false; head.add(crown);

    // --- packed snow: the rim on the hair
    const snowM = patch(fuzz(mat.std({ vertexColors: true, roughness: 0.95, envMapIntensity: 0.55 }), 0.3), 'snowglint', (s) => {
      s.uniforms.uT = uT;
      s.vertexShader = 'varying vec3 vPo;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvPo=position;');
      s.fragmentShader = 'uniform float uT; varying vec3 vPo;\n' + s.fragmentShader.replace('#include <opaque_fragment>', `
        vec3 gc=vPo*4.5, gi=floor(gc); float gh=fract(sin(dot(gi,vec3(12.9,78.2,37.7)))*43758.5);
        float gt=pow(max(0.0,sin(gh*60.0+dot(normalize(vViewPosition),vec3(50.0,70.0,20.0))+uT*1.4)),14.0)*step(0.72,gh)*smoothstep(0.5,0.12,length(fract(gc)-0.5));
        outgoingLight=outgoingLight*0.9+vec3(0.03,0.06,0.10)+vec3(1.0,1.05,1.1)*gt;
        #include <opaque_fragment>`);
    });
    const snowTint = (g: THREE.BufferGeometry, lo = '#9fc0ea', hi = '#ffffff') => { const a = C(lo), b = C(hi); return tint(g, (v, n) => a.clone().lerp(b, smooth01(n.y * 0.55 + 0.62 + noise3(v.x * 0.9, v.y * 0.9, v.z * 0.9) * 0.18))); };
    const rimE = (a: number) => 0.62 - 0.2 * smooth01((Math.abs(a) - 0.5) / 1.3) - 0.12 * smooth01((Math.abs(a) - 1.8) / 1.2);
    const rimAt = (a: number, out = V()) => onHead(a, rimE(a), 0.75, out);
    const rimG = (() => {
      const NA = 110, NB = 14, pos: number[] = [], idx: number[] = [], c = V(), o = V();
      for (let i = 0; i < NA; i++) {
        const a = (i / NA) * TAU - Math.PI; rimAt(a, c); o.set(Math.sin(a), 0, Math.cos(a));
        const lump = 1 + 0.2 * noise3(Math.sin(a) * 3.1 + 4, Math.cos(a) * 3.1, 1) + 0.09 * noise3(Math.sin(a) * 9, Math.cos(a) * 9, 5);
        const drip = 0.75 * Math.max(0, noise3(Math.sin(a) * 5.5, Math.cos(a) * 5.5, 9)) + 0.2;
        for (let k = 0; k < NB; k++) {
          const b = (k / NB) * TAU, x = Math.cos(b), y = Math.sin(b), n = 1 + 0.1 * noise3(c.x * 0.9 + x * 2, c.y + y * 2, c.z * 0.9);
          const px = x * 1.75 * lump * n, py = (y > 0 ? y * 1.45 : y * (1.35 + drip)) * lump * n;
          pos.push(c.x + o.x * px, c.y + py + (y < 0 ? 0 : 0.1), c.z + o.z * px);
        }
      }
      for (let i = 0; i < NA; i++) for (let k = 0; k < NB; k++) { const p = i * NB + k, q = ((i + 1) % NA) * NB + k, k1 = (k + 1) % NB, r = i * NB + k1, s = ((i + 1) % NA) * NB + k1; idx.push(p, q, r, q, s, r); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
    })();
    const b3 = ball(1, 3), lump = (x: number, y: number, z: number, r: number, sy = 0.8) => { const sd = rnd() * 50; return put(warp(b3.clone(), (v) => { v.multiplyScalar(r).multiplyScalar(1 + 0.16 * noise3(v.x * 1.1 + sd, v.y * 1.1, v.z * 1.1)); }), x, y, z, 0, 0, 0, [1, sy, 1]); };
    const bare = (g: THREE.BufferGeometry) => { g.deleteAttribute('uv'); return g; };
    const drifts = [bare(rimG)];
    for (const s of [-1, 1]) { drifts.push(bare(lump(s * 6.6, 10.6, -0.4, 2.5, 0.85)), bare(lump(s * 8.3, 9.6, -3, 2.2, 0.9)), bare(lump(s * 4.4, 11.6, 0.6, 1.7, 0.7))); }
    drifts.push(bare(lump(0, 12.6, -2.4, 4.6, 0.45)));
    const rim = new THREE.Mesh(snowTint(join(drifts)), snowM); head.add(rim);

    // --- the butler
    const pen = new THREE.Group(), body = new THREE.Group(); pen.add(body); head.add(pen);
    const prof: [number, number][] = [[0.001, 0.2], [1.5, 0.28], [2.45, 1.15], [2.68, 2.4], [2.4, 3.7], [2.02, 4.6], [1.98, 5.4], [1.72, 6.3], [1.0, 7.0], [0.001, 7.25]];
    const pts = new THREE.SplineCurve(prof.map(([r, y]) => new THREE.Vector2(r, y))).getPoints(60);
    const coat = canvasTexture(144, 160, (c) => {
      const d = c.createImageData(144, 160), navy = [30, 40, 66], cream = [250, 246, 238], e = (v: number) => smooth01(0.5 - v * 9), tmp = new THREE.Vector2();
      for (let y = 0; y < 160; y++) for (let x = 0; x < 144; x++) {
        const q = (1 - y / 159) * 60, q0 = Math.floor(q), p = q0 > 59 ? pts[60] : tmp.lerpVectors(pts[q0], pts[q0 + 1], q - q0), a = (x / 143 - 0.5) * TAU, px = Math.sin(a) * p.x, pz = Math.cos(a) * p.x;
        const belly = Math.hypot(px / 1.72, (p.y - 2.15) / 2.25) - 1, face = Math.hypot((Math.abs(px) - 0.72) / 0.98, (p.y - 5.55) / 1.02) - 1;
        const m = pz > 0 ? Math.max(e(belly), e(face)) : 0, b = Math.exp(-(((Math.abs(px) - 1.35) / 0.36) ** 2) - ((p.y - 4.95) / 0.28) ** 2) * (pz > 0 ? 0.75 : 0);
        const f = 1 + 0.08 * Math.sin(a * 31 + p.y * 6) * Math.sin(p.y * 17 + a * 5) + (p.y / 7) * 0.22, i = (y * 144 + x) * 4;
        d.data[i] = lerp(lerp(navy[0] * f, cream[0], m), 255, b); d.data[i + 1] = lerp(lerp(navy[1] * f, cream[1], m), 128, b); d.data[i + 2] = lerp(lerp(navy[2] * f, cream[2], m), 104, b); d.data[i + 3] = 255;
      }
      c.putImageData(d, 0, 0);
    });
    const bodyG = put(new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(Math.max(0.0001, p.x), p.y)), 30), 0, 0, 0, 0, Math.PI, 0, [1, 1, 0.94]); bodyG.computeVertexNormals();
    body.add(new THREE.Mesh(bodyG, fuzz(mat.std({ map: coat, roughness: 0.6, envMapIntensity: 0.8 }), 0.35)));
    const pm = fuzz(mat.std({ vertexColors: true, roughness: 0.45, side: THREE.DoubleSide }), 0.2);
    const orange = '#ff9326', navy = '#212c49', wine = '#c4164a';
    const beakUp = tint(warp(new THREE.SphereGeometry(0.62, 16, 10), (v) => { v.y = v.y * 0.5 + (v.z > 0 ? -v.z * 0.12 : 0); v.z *= 1.45; if (v.y < 0) v.y *= 0.25; }), orange);
    const knot = (s: number) => warp(new THREE.SphereGeometry(0.75, 14, 10), (v) => { const k = clamp01((v.x * s + 0.75) / 1.5); v.y *= 0.28 + 0.72 * k; v.z = v.z * 0.42 + 0.06 * Math.sin(v.y * 9) * k; v.x = v.x * 0.95 + s * 0.72; });
    const trim = new THREE.Mesh(join([
      put(beakUp, 0, 5.12, 1.95),
      ...[-1, 1].map((s) => tint(put(new THREE.SphereGeometry(0.56, 16, 12), s * 0.74, 5.78, 1.42), '#ffffff')),
      ...[-1, 1].map((s) => tint(put(knot(s), 0, 4.12, 2.12), wine)), tint(put(new THREE.SphereGeometry(0.3, 10, 8), 0, 4.12, 2.4, 0, 0, 0, [1, 1.1, 0.7]), '#7e0c30'),
      ...[2.9, 2.0].map((y) => tint(put(new THREE.SphereGeometry(0.15, 8, 6), 0, y, y > 2.5 ? 2.44 : 2.52, 0, 0, 0, [1, 1, 0.5]), '#ffcf5e')),
      tint(put(tube([V(0, 7.1, 0), V(0.1, 7.75, -0.1), V(0.55, 8.05, -0.05), V(0.75, 7.75, 0.1)], (k) => 0.2 * (1 - k * 0.85), 12, 6)), navy),
      tint(put(tube([V(-0.05, 7.1, 0), V(-0.25, 7.6, -0.1), V(-0.6, 7.7, 0)], (k) => 0.17 * (1 - k * 0.85), 10, 6)), navy),
      tint(put(new THREE.SphereGeometry(0.9, 12, 8), 0, 0.75, -2.3, 0.7, 0, 0, [0.9, 0.35, 1.2]), navy),
    ]), pm);
    body.add(trim);
    const pupil = new THREE.Mesh(join([-1, 1].flatMap((s) => [
      tint(put(new THREE.SphereGeometry(0.36, 14, 10), s * 0.7, 5.76, 1.76, 0, 0, 0, [1, 1.1, 0.6]), '#0b0c16'),
      tint(put(new THREE.SphereGeometry(0.12, 8, 6), s * 0.7 + 0.13, 5.93, 1.95), '#ffffff'),
    ])), fuzz(mat.std({ vertexColors: true, roughness: 0.08, side: THREE.DoubleSide }), 0.2)); body.add(pupil);
    const lidG = tint(new THREE.SphereGeometry(0.64, 16, 8, 0, TAU, 0, Math.PI / 2), '#2a3658');
    const lids = [-1, 1].map((s) => { const m = new THREE.Mesh(lidG, pm); m.position.set(s * 0.74, 5.78, 1.42); body.add(m); return m; }); // s = 1 is its own left eye, like the person's
    const jaw = new THREE.Mesh(tint(warp(new THREE.SphereGeometry(0.5, 14, 8), (v) => { v.y = v.y > 0 ? v.y * 0.1 : v.y * 0.42; v.z = v.z * 1.35 + 0.5; }), '#e8720f'), pm); jaw.position.set(0, 5.02, 1.5); body.add(jaw);
    const footG = plate((s) => { s.moveTo(-0.35, -0.5); s.quadraticCurveTo(-1.0, 0.6, -0.95, 1.2); s.quadraticCurveTo(-0.6, 1.5, -0.4, 1.15); s.quadraticCurveTo(0, 1.8, 0.4, 1.15); s.quadraticCurveTo(0.6, 1.5, 0.95, 1.2); s.quadraticCurveTo(1.0, 0.6, 0.35, -0.5); }, 0.16, 0.14, 6, 2); tint(put(footG, 0, 0.2, 0.35, Math.PI / 2, 0, 0), orange);
    const feet = new THREE.InstancedMesh(footG, pm, 2); feet.frustumCulled = false; body.add(feet);
    const wingG = () => tint(warp(new THREE.SphereGeometry(1, 16, 12), (v) => { const k = clamp01((1 - v.y) / 2); v.x *= 0.34; v.z *= 0.95 - 0.35 * k; v.y = (v.y - 0.86) * 1.75; v.x += 0.35 * k * k; }), (v) => C(navy).lerp(C('#3c4c78'), clamp01(-v.y / 3.4)));
    const towel = tint(warp(new THREE.BoxGeometry(1.7, 2.7, 0.95, 8, 12, 2), (v) => { const k = clamp01((1.35 - v.y) / 2.7); v.z = v.z * (0.95 - 0.35 * k) + 0.13 * Math.sin(v.x * 5.5 + 1) * k; v.y -= 0.12 * Math.sin(v.x * 4) * k - 0.18 * Math.sin(v.x * 1.6); }), (v) => (Math.abs(v.y + 0.75) < 0.13 || Math.abs(v.y + 0.35) < 0.07 ? C('#7a56d8') : C('#fffdf6')));
    const wingL = new THREE.Mesh(join([wingG(), put(towel, -1.02, -3.24, 0.3, 0, 0, -1.05)]), pm); wingL.position.set(2.0, 4.15, 0.1); body.add(wingL);
    const wingR = new THREE.Mesh(wingG(), pm); wingR.position.set(-2.0, 4.15, 0.1); body.add(wingR);
    const tray = new THREE.Group(); body.add(tray);
    tray.add(new THREE.Mesh(lathe([[0.001, 0], [1.3, 0], [1.75, 0.08], [2.0, 0.32], [2.08, 0.36], [2.02, 0.42], [1.7, 0.2], [1.2, 0.12], [0.001, 0.12]], 32, 3), mat.metal('#dfe6f2', { roughness: 0.16, envMapIntensity: 1.7 })));
    tray.add(new THREE.Mesh(join([
      tint(put(lathe([[0.001, 0.12], [0.62, 0.13], [0.72, 0.3], [0.78, 1.2], [0.8, 2.2], [0.72, 2.24], [0.7, 2.0]], 22, 3), 0, 0, 0), '#fff7ea'), tint(put(new THREE.CylinderGeometry(0.72, 0.72, 0.02, 20), 0, 2.08, 0), '#6b3517'),
      tint(put(new THREE.TorusGeometry(0.44, 0.12, 8, 18), -1.0, 1.2, 0), '#fff7ea'), tint(put(new THREE.CylinderGeometry(0.80, 0.79, 0.34, 22, 1, true), 0, 1.15, 0), wine),
      ...[[0.2, 0.1], [-0.26, 0.22], [0.05, -0.28]].map(([x, z]) => tint(put(new THREE.BoxGeometry(0.34, 0.28, 0.34), x, 2.2, z, 0.2, x * 4, 0.1), '#ffffff')),
    ]), pm));

    // --- white fur collar: shells of hair, one draw call
    const SH = detail < 0.8 ? 6 : 9, furT = canvasTexture(256, 256, (c) => {
      const h = new Uint8Array(65536), d = c.createImageData(256, 256);
      for (let i = 0; i < 3600; i++) { const x = rnd() * 256, y = rnd() * 256, r = 2.4 + rnd() * 2.4, top = 90 + rnd() * 165; for (let v = Math.floor(y - r); v <= y + r; v++) for (let u = Math.floor(x - r); u <= x + r; u++) { const q = top * (1 - Math.hypot(u - x, v - y) / r), o = ((v & 255) << 8) | (u & 255); if (q > h[o]) h[o] = q; } }
      for (let i = 0; i < 65536; i++) { d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = h[i]; d.data[i * 4 + 3] = 255; } c.putImageData(d, 0, 0);
    }, { linear: true, repeat: [1, 1] });
    const collarG = (() => {
      const half = [V(1.7, -22.6, 7.8), V(6.4, -20, 8.6), V(11.6, -17.6, 5), V(14, -15.6, -1.5), V(11.6, -13.6, -8.5), V(5.6, -12.4, -12.4)], path = [...half.map((p) => V(-p.x, p.y, p.z)), V(0, -12, -13.2), ...half.reverse()];
      const g = tube(path, (k) => { const s = Math.abs(k * 2 - 1); return (3.6 - 1.4 * smooth01((s - 0.72) / 0.28) - 1.4 * smooth01((s - 0.97) / 0.03)) * (1 + 0.1 * Math.sin(k * 47) + 0.06 * Math.sin(k * 83 + 1)); }, 72, 11, 0.92);
      const uv = g.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2, uv.getY(i) * 7);
      return g;
    })();
    const furM = patch(new THREE.MeshLambertMaterial({ color: '#ffffff' }), 'frostfur' + SH, (s) => {
      s.uniforms.uFur = { value: furT }; s.uniforms.uT = uT;
      s.vertexShader = 'varying vec2 vFu; varying float vK; varying vec3 vPo;\n' + s.vertexShader.replace('#include <begin_vertex>', `
        vK=float(gl_InstanceID)/${(SH - 1).toFixed(1)}; vFu=uv; vPo=position; vec3 transformed=position+normal*(vK*1.6)+vec3(0.0,-0.75,0.0)*vK*vK;`);
      s.fragmentShader = 'uniform sampler2D uFur; uniform float uT; varying vec2 vFu; varying float vK; varying vec3 vPo;\n' + s.fragmentShader
        .replace('#include <map_fragment>', `
        vec2 flow=vec2(sin(vPo.x*0.9+vPo.y*0.7),cos(vPo.z*0.8+vPo.x*0.5))*0.05; float fur=texture2D(uFur,vFu+flow*vK).r;
        if(vK>0.01 && fur<vK*0.92+0.05) discard;
        float spot=smoothstep(0.62,0.75,sin(vPo.x*1.45+sin(vPo.z*0.9)*2.0)*sin(vPo.z*1.3+vPo.y*1.7+1.0))*0.55;
        diffuseColor.rgb=mix(vec3(0.40,0.48,0.66),mix(vec3(0.93,0.96,1.0),vec3(0.16,0.36,0.50),spot*smoothstep(0.2,0.7,vK)),0.18+0.82*smoothstep(0.0,0.75,vK));`)
        .replace('#include <opaque_fragment>', `float fh=fract(sin(dot(floor(vPo*3.0),vec3(12.9,78.2,37.7)))*43758.5);
        outgoingLight+=vec3(0.7,0.9,1.0)*step(0.9,fh)*smoothstep(0.55,1.0,vK)*pow(max(0.0,sin(fh*70.0+uT*1.6+vPo.x)),6.0)*0.9;
        #include <opaque_fragment>`);
    });
    const collar = new THREE.Group(); torso.add(collar);
    const fur = new THREE.InstancedMesh(collarG, furM, SH); fur.frustumCulled = false; { const I = new THREE.Matrix4(); for (let i = 0; i < SH; i++) fur.setMatrixAt(i, I); } collar.add(fur);
    const clasp = new Facets(), cr = V(0, -21.6, 10.4);
    for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU + 0.2; clasp.point(cr, V(Math.sin(a), Math.cos(a), 0.45), i % 2 ? 2.1 : 3.0, i % 2 ? 0.5 : 0.68, 0.3 + i * 0.03, shade(i % 2 ? violet : teal, violet, 0.6), rnd, 5); }
    clasp.point(cr.clone().add(V(0, 0, -0.8)), V(0, 0, 1), 2.6, 1.25, 0.28, shade(deep, teal, 0.6), rnd, 6);
    const claspM = new THREE.Mesh(clasp.build(), iceM); claspM.frustumCulled = false; collar.add(claspM);

    // --- snow on the brows, an icicle on the nose
    const clump = snowTint(bare(warp(ball(0.62, 2), (v) => { v.multiplyScalar(1 + 0.3 * noise3(v.x * 3 + 7, v.y * 3, v.z * 3)); })), '#c9dcf6');
    const browIds = [BROW_L, BROW_R].flatMap((b) => { const lo = [...b].reverse(); return [0, 0.57, 1.14, 1.71, 2.28, 2.86, 3.43, 4].map((k) => { const i = Math.min(3, Math.floor(k)); return { a: b[i], b: b[i + 1], c: lo[i], d: lo[i + 1], k: k - i, s: (0.74 + rnd() * 0.62) * (1.12 - 0.12 * Math.abs(k - 1.6)), r: rnd() * 6 }; }); });
    const browSnow = new THREE.InstancedMesh(clump, snowM, browIds.length); browSnow.frustumCulled = false; head.add(browSnow);
    const drop = new THREE.Mesh(tube([V(0, 0.18, 0), V(0.03, -0.15, 0.02), V(-0.02, -0.5, 0.03), V(0.01, -1, 0)], (k) => 0.34 * Math.pow(1 - k, 0.85) * (1 + 0.12 * Math.sin(k * 24)) + 0.01, 24, 9), mat.ice('#5fb4dc', '#ffffff', { flatShading: false, transparent: true, opacity: 0.86, roughness: 0.04, emissive: '#2f6f8c', emissiveIntensity: 0.6 })); head.add(drop);

    // --- the air: snow near and far, bursting crystals, breath
    const flakes = canvasTexture(512, 128, (c) => {
      c.fillStyle = 'rgba(255,255,255,0.004)'; c.fillRect(0, 0, 512, 128); // white under the clear parts, or the edges turn grey
      const g = c.createRadialGradient(64, 64, 0, 64, 64, 60); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.4, 'rgba(255,255,255,0.75)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128);
      c.strokeStyle = '#fff'; c.lineCap = 'round';
      for (const [n, cx] of [[0, 192], [1, 320]]) for (let i = 0; i < 6; i++) {
        c.save(); c.translate(cx, 64); c.rotate((i / 6) * TAU); c.lineWidth = 5; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -54);
        for (const [y, l] of n ? [[-20, 12], [-34, 18], [-46, 9]] : [[-26, 20], [-42, 12]]) { c.moveTo(-l * 0.8, y - l * 0.7); c.lineTo(0, y); c.lineTo(l * 0.8, y - l * 0.7); } c.stroke(); c.restore();
      }
      const l = c.createLinearGradient(420, 0, 476, 0); l.addColorStop(0, '#6fd0f4'); l.addColorStop(0.46, '#eafcff'); l.addColorStop(0.5, '#8a7bf0'); l.addColorStop(1, '#4fa8e8');
      c.fillStyle = l; c.beginPath(); c.moveTo(448, 4); c.lineTo(468, 44); c.lineTo(456, 122); c.lineTo(430, 96); c.lineTo(428, 40); c.closePath(); c.fill(); c.lineWidth = 3; c.strokeStyle = '#ffffff'; c.stroke();
    });
    const mid = V(0, 0, -1e3), snow = new Particles({ max: 210, map: flakes, cols: 4, fadeIn: 0.08, fadeOut: 0.18, update: (p, dt) => { const x = p.x - mid.x; if (p.z > mid.z - 2 && Math.abs(x) < 9.5 && Math.abs(p.y - mid.y) < 13) p.vx += (x < 0 ? -1 : 1) * 45 * dt; } }); // flakes make way for the face
    world.add(snow.mesh);
    const cloud = canvasTexture(128, 128, (c) => { for (let i = 0; i < 26; i++) { const a = rnd() * TAU, d = rnd() * 32, r = 14 + rnd() * 18, x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d, g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, 'rgba(255,255,255,0.22)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); } });
    const breath = new Particles({ max: 44, map: cloud, fadeIn: 0.18, fadeOut: 0.7, renderOrder: 55 }); world.add(breath.mesh);

    // --- face: frost flowers from the temples and cheekbones, cold cheeks, white lashes, blue light at the sides
    const paint = new FacePaint(`vec3 extra(vec3 col, vec3 skin, vec2 uv, vec4 make, vec3 n, float amount){
        float side=smoothstep(0.3,0.95,1.0-abs(n.z))*smoothstep(1.0,0.78,length(uv-0.5)*2.05); col+=vec3(0.10,0.30,0.48)*side*amount*(0.3+luma(skin))*(0.85+0.3*uBeat);
        vec2 g=uv*170.0, id=floor(g); float h=fract(sin(dot(id,vec2(127.1,311.7)))*43758.5);
        float tw=pow(max(0.0,sin(h*90.0+n.x*46.0+n.y*37.0+uTime*1.1)),16.0)*smoothstep(0.42,0.05,length(fract(g)-0.5));
        col+=vec3(0.85,0.97,1.0)*tw*amount*(smoothstep(0.12,0.5,make.a)*step(0.35,h)*1.1+smoothstep(0.01,0.1,make.a)*step(0.82,h)*0.5);
        return col; }`);
    paint.skin = { tint: C('#ffffff').setRGB(1.04, 0.995, 0.95), amount: 0.6, desaturate: -0.04, lift: 0, contrast: 1.02 };
    paint.maskSkin(); paint.shadeTop(0.12, 0.6);
    const m = paint.make;
    { // rosy with cold
      const [x, y] = paint.at(4), nose = new Path2D(); nose.ellipse(x, y + 4, 40, 30, 0, 0, TAU); paint.soft(m, nose, 'rgba(226,60,84,0.20)', 20);
      for (const i of [50, 280]) { const [cx, cy] = paint.at(i), p = new Path2D(); p.ellipse(cx, cy - 6, 62, 42, 0, 0, TAU); paint.soft(m, p, 'rgba(226,60,92,0.15)', 30); }
    }
    type Stroke = [number, number, number, number, number]; // x0 y0 x1 y1 width
    const fern = (x: number, y: number, a: number, len: number, bend: number, out: Stroke[], level = 0, w = 5) => {
      const n = level === 2 ? 2 : Math.max(4, Math.round(len / (level ? 9 : 12))), st = len / n;
      for (let i = 0; i < n; i++) {
        const k = i / n, x1 = x + Math.cos(a) * st, y1 = y + Math.sin(a) * st; out.push([x, y, x1, y1, Math.max(0.9, w * (1 - k * 0.75))]);
        x = x1; y = y1; a += (bend / n) * (0.6 + rnd() * 0.8);
        if (level < 2 && i > 0) for (const s of [-1, 1]) if (rnd() < (level ? 0.75 : 0.95)) fern(x, y, a + s * (0.95 + rnd() * 0.15), len * (level ? 0.2 : 0.36) * (1 - k * 0.72) * (0.75 + rnd() * 0.5), s * -0.3, out, level + 1, w * 0.55);
      }
    };
    const icy: Stroke[] = [];
    const go = (x: number, y: number, a: number, len: number, bend: number, w: number) => fern(x, y, a, len, bend, icy, 0, w);
    go(84, 344, -0.95, 230, 0.95, 6.5); go(92, 340, -0.42, 128, 0.3, 5); go(80, 330, -1.4, 150, 0.5, 5);
    go(50, 548, -0.02, 255, -0.42, 6); go(54, 566, 0.62, 180, -0.75, 5); go(48, 530, -0.75, 120, 0.4, 5);
    // a few single snow stars beside them
    for (const [i, dx, dy, r] of [[117, 70, 62, 26], [205, -50, 40, 17], [103, 62, 26, 24]]) { const [x, y] = paint.at(i), a0 = rnd(); for (let q = 0; q < 6; q++) { const a = a0 + (q / 6) * TAU, X = x + dx, Y = y + dy; icy.push([X, Y, X + Math.cos(a) * r, Y + Math.sin(a) * r, 2.6]); for (const s of [-1, 1]) for (const k of [0.5, 0.76]) icy.push([X + Math.cos(a) * r * k, Y + Math.sin(a) * r * k, X + Math.cos(a) * r * k + Math.cos(a + s) * r * 0.3 * (1.3 - k), Y + Math.sin(a) * r * k + Math.sin(a + s) * r * 0.3 * (1.3 - k), 1.8]); } }
    const lines = (c: CanvasRenderingContext2D, list: Stroke[], grow: number, add: number, k = 1) => { c.lineCap = 'round'; for (let q = 1; q <= 7; q++) { const l = list.filter((x) => Math.min(7, Math.ceil(x[4])) === q); c.lineWidth = (q * grow + add) * k; for (let i = 0; i < l.length; i += 150) { c.beginPath(); for (const [x0, y0, x1, y1] of l.slice(i, i + 150)) { c.moveTo(x0 * k, y0 * k); c.lineTo(x1 * k, y1 * k); } c.stroke(); } } };
    { // a blue halo and a dark edge make the white needles show on light skin too
      // one side is drawn in a small canvas and mirrored; the halo is tiny and scaled up, soft without a blur
      const W = 400, H = 640, Y = 130, halo = plainCanvas(W / 8, H / 8), core = plainCanvas(W, H), put2 = (ctx: CanvasRenderingContext2D, img: HTMLCanvasElement) => { ctx.drawImage(img, 0, Y, W, H); ctx.save(); ctx.translate(1024, 0); ctx.scale(-1, 1); ctx.drawImage(img, 0, Y + 7, W, H); ctx.restore(); };
      halo.translate(0, -Y / 8); core.translate(0, -Y);
      halo.strokeStyle = '#4fb4f0'; lines(halo, icy, 0.6, 12, 0.125); core.globalAlpha = 0.3; core.strokeStyle = '#2b74c4'; lines(core, icy, 1, 2.6); core.globalAlpha = 0.95; core.strokeStyle = '#f0fbff'; lines(core, icy, 0.85, 0.2);
      m.save(); m.imageSmoothingQuality = 'high'; m.globalAlpha = 0.3; put2(m, halo.canvas); m.globalAlpha = 1; put2(m, core.canvas); m.restore();
      halo.globalCompositeOperation = 'source-in'; halo.fillStyle = 'rgb(0,0,150)'; halo.fillRect(0, 0, W, 1024); put2(paint.fx, halo.canvas);
    }
    for (const e of [EYE_L, EYE_R]) { // frost on the lashes
      const [cx, cy] = paint.mid(...e); m.save(); m.lineCap = 'round'; m.strokeStyle = 'rgba(244,252,255,0.9)';
      for (let i = 1; i < 8; i++) for (let q = 0; q < 2; q++) { const [ax, ay] = paint.at(e[i]), [bx, by] = paint.at(e[Math.min(8, i + 1)]), x = lerp(ax, bx, q / 2), y = lerp(ay, by, q / 2), d = Math.hypot(x - cx, y - cy), l = 6 + rnd() * 10; m.lineWidth = 2.6 + rnd() * 1.6; m.beginPath(); m.moveTo(x, y); m.lineTo(x + ((x - cx) / d) * l * 0.8, y + ((y - cy) / d) * l - 5); m.stroke(); }
      m.restore();
    }

    // --- light: aurora above, frost creeping in from the corners (its picture holds the moment at which each needle grows)
    const frostT = (() => {
      const S = 512, c = plainCanvas(S, S);
      const all: Stroke[] = [];
      for (let i = 0; i < 6; i++) fern(-3, 14 + i * 46 + rnd() * 14, 0.6 - rnd() * 0.6, 150 - i * 17 + rnd() * 20, (rnd() - 0.3) * 1.3, all, 0, 3.4);
      for (let i = 0; i < 5; i++) fern(16 + i * 36 + rnd() * 10, -3, 1.0 + rnd() * 0.75, 165 - i * 26 + rnd() * 24, (rnd() - 0.7) * 1.3, all, 0, 3.4);
      fern(0, 0, 0.95, 270, 0.55, all, 0, 4.4); fern(0, 0, 0.5, 190, -0.5, all, 0, 4);
      c.clearRect(0, 0, S, S); c.lineCap = 'round';
      const g = c.createRadialGradient(0, 0, 0, 0, 0, 260); g.addColorStop(0, 'rgba(10,10,10,0.55)'); g.addColorStop(0.45, 'rgba(50,50,50,0.2)'); g.addColorStop(1, 'rgba(120,120,120,0)'); c.fillStyle = g; c.fillRect(0, 0, S, S);
      const sets = new Map<number, Stroke[]>();
      for (const q of all) { const t = Math.min(15, Math.floor((q[2] / 230 + q[3] / 430) * 13)), key = t * 4 + Math.min(3, Math.floor(q[4])); const l = sets.get(key); if (l) l.push(q); else sets.set(key, [q]); }
      for (const [key, l] of sets) { const t = (key >> 2) * 16, w = key & 3; c.strokeStyle = `rgba(${t},${t},${t},${0.5 + w * 0.15})`; c.lineWidth = 0.9 + w * 0.8; for (let i = 0; i < l.length; i += 150) { c.beginPath(); for (const [x0, y0, x1, y1] of l.slice(i, i + 150)) { c.moveTo(x0, y0); c.lineTo(x1, y1); } c.stroke(); } }
    const tx = new THREE.CanvasTexture(c.canvas); tx.colorSpace = THREE.NoColorSpace; return tx;
    })();
    const uFrost = { value: 0 }, uGlow = { value: 0 };
    const aurora = new Overlay(`
      float lift=max(uFace.y+uFaceR*1.05,0.60), top=0.0;
      for(int i=0;i<2;i++){ float fi=float(i);
        float w=noise(vec2(p.x*(2.6+fi)+uTime*(0.08+0.04*fi)+fi*9.0,uTime*0.06+fi*3.0));
        float ray=noise(vec2(p.x*(34.0-9.0*fi)+w*8.0+uTime*0.3,uTime*0.4+fi*5.0));
        float h=uv.y-lift-0.11*fi-0.16*w-0.03*sin(p.x*9.0-uTime*0.45+fi*2.0);
        float b=smoothstep(-0.008,0.022,h)*exp(-max(h,0.0)*(15.0-9.0*ray))*(0.35+0.85*ray)*(1.0-0.25*fi);
        vec3 c=mix(vec3(0.10,1.0,0.66),mix(vec3(0.06,0.60,1.0),vec3(0.66,0.22,1.0),smoothstep(0.06,0.17,h)),smoothstep(0.0,0.09,h));
        float k=b*(0.8+0.3*uBeat+uGlow*0.4); col+=c*k; a+=k; }
      col/=max(a,0.001); float hd=length(p*vec2(1.0,0.8)-vec2(0.0,-0.02))/uFaceR; a=min(a,1.0)*0.9*uAmount*smoothstep(0.8,1.5,hd);`, { head: 'uniform float uGlow;', uniforms: { uGlow } });
    // the aurora hangs behind the person: at the far end of the depth range, and only in the upper part
    aurora.material.vertexShader = aurora.material.vertexShader.replace('position.xy,0.0,1.0', 'position.xy,0.9995,1.0'); aurora.material.depthTest = true; aurora.mesh.renderOrder = -10;
    aurora.mesh.geometry.dispose(); aurora.mesh.geometry = new THREE.PlaneGeometry(2, 1.1).translate(0, 0.45, 0);
    const light = new Overlay(`
      vec2 q=vec2(min(uv.x,1.0-uv.x)*uAspect,min(uv.y,1.0-uv.y))*(uv.x>0.5?2.25:2.05)*(uv.y>0.5?1.3:1.0);
      if(q.x+q.y*0.5<1.0){
        vec4 f=texture2D(uTex,vec2(q.x,1.0-q.y)); float grow=uFrost*uAmount*1.1;
        float gl=pow(hash21(floor(uv*vec2(uAspect,1.0)*260.0)),26.0)*(0.5+0.5*sin(uTime*2.6+uv.x*60.0+uv.y*40.0));
        a=smoothstep(grow,grow-0.16,f.r)*f.a*0.9; col=mix(vec3(0.55,0.80,1.0),vec3(0.97,1.0,1.0),smoothstep(0.3,0.75,f.a))+gl*0.5; }`,
      { head: 'uniform sampler2D uTex; uniform float uFrost;', uniforms: { uTex: { value: frostT }, uFrost } });

    // --- moving
    const UP = V(0, 1, 0), v = V(), w = V(), P = V(), S = V(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler();
    const slide = new Spring(0, 0.95, 0.32), fall = new Spring(0, 2.3, 0.42), bow = new Spring(0, 1.7, 0.75), nose = new Spring(0.6, 2.2, 0.3), hopY = new Spring(0, 2.6, 0.5), toss = new Spring(0, 1.5, 0.55);
    let side = 1, bowT = 0, down = false, seeded = false, jolt = 0, glow = 0, cold = 0;
    const flake = (f: { pos: V3 }, y: number, age = 0) => {
      const near = Math.random(), z = near < 0.2 ? 10 + Math.random() * 12 : near < 0.55 ? -6 + Math.random() * 10 : -34 + Math.random() * 26;
      let x = (Math.random() * 2 - 1) * (z > 0 ? 24 : 34); if (z > -4 && Math.abs(x) < 10) x += Math.sign(x || 1) * 10;
      const star = z > -10 && Math.random() < 0.45, s = z > 8 ? 0.9 + Math.random() * 1.2 : star ? 0.9 + Math.random() * 0.9 : 0.35 + Math.random() * 0.5;
      return { x: f.pos.x + x, y: f.pos.y + y, z: f.pos.z + z, vx: 1.5, vy: -(8 + Math.random() * 6 + Math.max(0, z) * 0.35), life: 5.5 + Math.random() * 2, age, s0: s, sway: 4 + Math.random() * 5, a: z > 8 ? 0.62 : 0.95, rot: Math.random() * 6, vr: Math.random() * 1.6 - 0.8, frame: star ? 1 + Math.floor(Math.random() * 2) : 0, r: 0.93, g: 0.98, b: 1 };
    };
    return {
      head, torso, world, paint, overlays: [aurora, light],
      grade: { exposure: 0.95, contrast: 1.07, saturation: 0.86, shadows: '#0a2050', highlights: '#e2f2ff', toning: 0.3, vignette: 0.6, vignetteColor: '#06163a' },
      update(f, dt, t, reveal, beat) {
        const x = f.expr; uT.value = t; uGrow.value = reveal * 1.02;
        jolt = damp(jolt, 0, 3, dt); if (f.on.mouthOpen) jolt = 1;
        glow = damp(glow, x.smile, 6, dt); uPulse.value = 0.25 * glow + beat.pulse * (0.65 + 0.5 * glow) + jolt * 0.8; uGlow.value = glow;
        crown.visible = claspM.visible = reveal > 0.02;
        const rk = pop(reveal, 0, 0.35, 1.2); rim.visible = reveal > 0.01; rim.scale.set(lerp(0.9, 1, clamp01(rk)), 1, lerp(0.9, 1, clamp01(rk))); rim.position.y = (1 - rk) * 5; if (rk < 1) rim.scale.y = Math.max(0.01, rk);

        // the butler slides along the rim, keeps his balance, bows, and falls over when you gasp
        down = down ? x.mouthOpen > 0.35 : x.mouthOpen > 0.6;
        slide.step(Math.max(-0.58, Math.min(0.58, -f.roll * 2.1)), dt); const sp = slide.v, sa = Math.max(-0.7, Math.min(0.7, slide.x));
        const lie = fall.step(down ? 1 : 0, dt); if (f.on.nod) bowT = 0.75; bowT -= dt; const bw = bow.step(bowT > 0 ? 1 : 0, dt);
        toss.step(down ? 1 : 0, dt); hopY.step(0, dt);
        rimAt(sa, P); pen.position.set(P.x, P.y + 1.35 + Math.max(0, lie) * 1.35 + Math.abs(Math.sin(beat.pos * Math.PI)) * 0.28 * (1 - clamp01(lie)), P.z + 0.35);
        pen.rotation.set(0, sa * 0.5 - f.yaw * 0.65, -f.roll * 0.55 - sp * 0.16 * (1 - clamp01(lie))); pen.scale.setScalar(pop(reveal, 0.55, 0.4, 1.8) * 1.06); pen.visible = reveal > 0.55;
        if (!down && lie < 0.06) side = sa > 0 ? 1 : -1; // he falls towards the middle of the crown, belly up
        const sway2 = Math.sin(beat.pos * Math.PI) * (1 - clamp01(lie));
        body.quaternion.setFromEuler(E.set(-lie * 1.22 + bw * 0.75 + x.browDown * 0.08, lie * side * 1.3 + sway2 * 0.05, sway2 * 0.045, 'YXZ')).multiply(Q.setFromAxisAngle(UP, -side * lie * 0.75));
        body.position.set(side * lie * 3.2, 0, lie * 0.6); E.order = 'XYZ';
        const flail = clamp01(Math.max(0, Math.abs(sp) - 0.5) * 1.1 + clamp01(lie) * 0.9), fw = Math.sin(t * 21) * flail;
        wingL.rotation.set(-0.25 * (1 - flail) - bw * 0.4, 0, 1.05 + flail * 0.7 + fw * 0.5 - bw * 0.5);
        wingR.rotation.set(0, 0, -2.0 - glow * 0.15 - flail * 0.25 + fw * 0.35 - bw * 0.1);
        const ty = Math.sin(Math.min(1, Math.max(0, toss.x)) * Math.PI) * 4 + Math.max(0, toss.x) * 0.5;
        tray.position.set(-4.75 - bw * 0.2 + Math.max(0, lie) * 0.4, 5.6 + ty + glow * 0.4 + fw * 0.15, 0.5); tray.rotation.set(0.32 - bw * 0.75 + lie * 1.0, 0.5 + toss.x * 7, sp * 0.22 + 0.05 * Math.sin(t * 3) + toss.v * 0.05);
        jaw.rotation.x = 0.06 + clamp01(x.mouthOpen * 1.1) * 0.85; pupil.position.set(Math.sin(t * 0.7) * 0.05 + sp * 0.05, x.browUp * 0.08 - 0.04, 0); pupil.scale.setScalar(1);
        for (let i = 0; i < 2; i++) { const shut = i ? x.blinkL : x.blinkR; lids[i].rotation.set(lerp(-0.62 - x.eyesWide * 0.4 - x.mouthOpen * 0.35 + x.browDown * 0.5, 1.5, shut), 0, (i ? -1 : 1) * (x.browDown * 0.45 - 0.1)); const tap = -Math.max(0, lie) * (0.5 + 0.5 * Math.sin(t * 14 + i * 2.6)) - (1 - clamp01(lie)) * Math.max(0, (i ? 1 : -1) * Math.sin(beat.pos * Math.PI)) * 0.22; feet.setMatrixAt(i, M.compose(P.set((i * 2 - 1) * 1.15, 0.05, 0.9), Q.setFromEuler(E.set(tap, (i * 2 - 1) * 0.3, 0)), S.setScalar(1))); }
        feet.instanceMatrix.needsUpdate = true;

        // fur, brows, nose
        const ck = pop(reveal, 0.08, 0.5, 1.1); collar.scale.set(lerp(0.75, 1, ck), lerp(0.4, 1, ck), lerp(0.75, 1, ck)); collar.position.y = -16 * (1 - collar.scale.y) - (1 - clamp01(ck)) * 6; collar.visible = reveal > 0.08; collar.rotation.z = f.vel.x * 0.0012;
        for (let i = 0; i < browIds.length; i++) {
          const b = browIds[i]; mark(f, v, b.a, b.c); mark(f, w, b.b, b.d); v.lerp(w, b.k); const s = b.s * pop(reveal, 0.4 + (i % 8) * 0.03, 0.35);
          P.set(v.x, v.y + 0.16 + Math.sin(b.r * 5) * 0.09, v.z + 0.1); E.set(b.r, v.x * 0.09 + b.r * 0.7, Math.sin(b.r) * 0.35); M.compose(P, Q.setFromEuler(E), S.set(s * 0.98, s * 0.8, s * 0.74)); browSnow.setMatrixAt(i, M);
        }
        browSnow.instanceMatrix.needsUpdate = true; browSnow.visible = reveal > 0.4;
        cold = clamp01(Math.max(x.browDown, x.frown)); mark(f, v, 19, 1, 1); const nl = Math.max(0.05, nose.step(1.15 + cold * 1.7 - x.smile * 0.3, dt)) * pop(reveal, 0.62, 0.35);
        drop.position.set(v.x, v.y - 0.25, v.z - 0.02); drop.scale.set(0.7 + 0.16 * nl, nl, 0.7 + 0.16 * nl); drop.rotation.set(-f.pitch * 0.8, 0, -f.roll * 0.8); drop.visible = reveal > 0.62;

        // snow
        if (!seeded) { seeded = true; for (let i = 0; i < 95 * detail; i++) snow.emit(flake(f, 34 - Math.random() * 60, 0.4 + Math.random() * 1.5)); }
        snow.stream(25 * detail, dt, () => flake(f, 30 + Math.random() * 8));
        mark(f, v, 13, 14).applyMatrix4(f.matrix); w.set(0, -0.25, 1).applyQuaternion(f.quat);
        if (f.on.mouthOpen) for (let i = 0; i < 46 * detail; i++) { let a = (Math.random() - 0.5) * 2.3 - 0.15; if (i % 2) a = Math.PI - a; const sp2 = 30 + Math.random() * 34, sh = Math.random() < 0.6; snow.emit({ x: v.x + Math.cos(a) * 7, y: v.y + Math.sin(a) * 4 - 0.5, z: v.z + 1, vx: Math.cos(a) * sp2, vy: Math.sin(a) * sp2 * 0.9 + 6, vz: 8 + Math.random() * 14, life: 0.9 + Math.random() * 0.9, s0: sh ? 1.5 + Math.random() * 1.6 : 1.2 + Math.random(), s1: 0.4, drag: 2.2, gravity: 22, rot: a - Math.PI / 2, vr: Math.random() * 6 - 3, frame: sh ? 3 : 1 + (i % 2), r: 0.92, g: 0.98, b: 1 }); }
        if (f.on.browUp) for (const i of [105, 334]) { mark(f, P, i).applyMatrix4(f.matrix); for (let q = 0; q < 7; q++) snow.emit({ x: P.x + Math.random() * 3 - 1.5, y: P.y + 0.6, z: P.z + 0.6, vx: (i === 334 ? 1 : -1) * (3 + Math.random() * 9), vy: 6 + Math.random() * 10, vz: 4, gravity: 60, life: 0.8, s0: 0.35 + Math.random() * 0.4, s1: 0.2, r: 0.95, g: 0.98, b: 1 }); }
        mid.copy(f.pos); snow.opacity = reveal; snow.update(dt);
        // breath: a little with each bar, a lot when the mouth opens, a jet with a kiss
        const idle = beat.pos % 4 < 0.8 ? 4 : 0, kiss = x.kiss > 0.5 ? 1 : 0;
        breath.stream((idle + x.mouthOpen * 20 + kiss * 16) * detail * (reveal > 0.8 ? 1 : 0), dt, () => { const big = x.mouthOpen, j = 1 - kiss * 0.7, sx = Math.random() < 0.5 ? -1 : 1; return { x: v.x, y: v.y - 0.4, z: v.z + 0.6, vx: w.x * (13 + kiss * 22) + (sx * (7 + 13 * big) + Math.random() * 4 - 2) * j, vy: w.y * 14 + (Math.random() * 5 - 5) * j, vz: w.z * (11 + kiss * 10), life: 1.0 + Math.random() * 0.8, drag: 1.3, gravity: -7, s0: 1.4, s1: 8 + big * 6, a: 0.24 + 0.22 * big + 0.22 * kiss, rot: Math.random() * 6, vr: Math.random() - 0.5, r: 0.9, g: 0.96, b: 1 }; });
        if (pen.visible && Math.random() < dt * 5) { tray.getWorldPosition(P); breath.emit({ x: P.x, y: P.y + 1.8, z: P.z, vx: 0.5, vy: 3.4, life: 1.4, s0: 0.7, s1: 2.4, a: 0.6, sway: 1.5, rot: Math.random() * 6 }); }
        breath.opacity = reveal; breath.update(dt);
        uFrost.value = damp(uFrost.value, 0.62 + 0.1 * Math.sin(t * 0.5) + cold * 0.14 + jolt * 0.32 - x.smile * 0.1, 2.4, dt);
      },
      dispose() { furT.dispose(); frostT.dispose(); coat.dispose(); flakes.dispose(); cloud.dispose(); },
    };
  },
};
export default def;
