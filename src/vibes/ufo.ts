import { THREE, V, mat, patch, lathe, plate, put, tint, warp, taperTube, onHead, canvasTexture, Particles, FacePaint, Overlay, mark, pop, Spring, Wobble, clamp01, smooth01, damp, lerp, noise3, TAU, type VibeDef } from '../kit/index.ts';

type Geo = THREE.BufferGeometry;
const C = (c: THREE.ColorRepresentation) => new THREE.Color(c);
/** Joins geometries as they are (position, normal, colour). */
function join(list: Geo[]) {
  const nv = list.reduce((n, g) => n + g.attributes.position.count, 0), idx: number[] = [], out = new THREE.BufferGeometry(); let v = 0;
  for (const g of list) { const n = g.attributes.position.count; if (g.index) for (let k = 0; k < g.index.count; k++) idx.push(g.index.getX(k) + v); else for (let k = 0; k < n; k++) idx.push(k + v); v += n; }
  for (const k of ['position', 'normal', 'color'] as const) { const a = new Float32Array(nv * 3); let o = 0; for (const g of list) { const s = g.attributes[k]; if (s) a.set(s.array as Float32Array, o); else a.fill(1, o, o + g.attributes.position.count * 3); o += g.attributes.position.count * 3; } out.setAttribute(k, new THREE.BufferAttribute(a, 3)); }
  return out.setIndex(idx);
}
const orb = (r: number, w = 14, h = 10) => new THREE.SphereGeometry(r, w, h);
const egg = (rx: number, ry: number, rz: number, x: number, y: number, z: number, c: string, w = 14, h = 10, rot = 0) => tint(put(orb(1, w, h), x, y, z, 0, 0, rot, [rx, ry, rz]), c);

/** A cow of our own, about 9 cm long, looking along +x. Nothing upsets her. */
function cowParts() {
  const hide = C('#fbf4e8'), spot = C('#4a322c'), pink = '#ff9fa6', horn = '#ecd9a8', hoof = '#33262b';
  const patchy = (g: Geo, seed: number, cut = 0.12) => tint(g, (v) => hide.clone().lerp(spot, smooth01((noise3(v.x * 0.5 + seed, v.y * 0.55, v.z * 0.55 + seed * 2) - cut) * 14)));
  const body = patchy(warp(orb(1, 40, 24), (v) => { const x = v.x; v.x *= 3.35; v.y *= (v.y < 0 ? 2.15 : 1.75) * (1 - 0.12 * x * x); v.z *= 1.85 * (1 - 0.10 * x); v.y += 0.35 * Math.exp(-(((x + 0.85) / 0.25) ** 2)) * clamp01(v.y); }), 1.3);
  const neck = patchy(taperTube([V(2.2, 0.5, 0), V(3.3, 1.3, 0), V(4.1, 2.0, 0)], (k) => 1.35 - 0.35 * k, 10, 14), 4.2, 0.3);
  const face = patchy(warp(orb(1, 26, 16), (v) => { const k = clamp01(v.x); v.x *= 1.9; v.y *= 1.25 - 0.22 * k; v.z *= 1.18 - 0.2 * k; v.applyAxisAngle(V(0, 0, 1), -0.42); v.add(V(4.9, 2.35, 0)); }), 7.7, 0.02);
  const list = [body, neck, face, egg(0.98, 0.72, 1.0, 6.25, 1.68, 0, pink, 16, 12, -0.3), ...[-1, 1].map((s) => egg(0.13, 0.18, 0.13, 7.02, 1.86, s * 0.42, '#8a3f52', 8, 6))];
  for (const s of [-1, 1]) {
    list.push(tint(put(taperTube([V(0, 0, 0), V(0.1, 0.55, s * 0.55), V(0.25, 1.35, s * 0.55)], (k) => 0.24 * (1 - k * 0.8), 8, 8), 4.35, 3.35, s * 0.55), horn));
    list.push(tint(put(warp(orb(1, 12, 8), (v) => { v.x *= 0.28; v.y *= 0.42; v.z *= 0.95; }), 4.2, 2.85, s * 1.75, 0.35 * s, 0, 0), s > 0 ? '#4a322c' : '#fbf4e8'), egg(0.2, 0.26, 0.65, 4.42, 2.8, s * 1.78, pink, 10, 6));
    list.push(egg(0.34, 0.42, 0.24, 5.55, 2.95, s * 0.86, '#ffffff', 12, 10), egg(0.2, 0.27, 0.13, 5.72, 2.9, s * 1.02, '#1c1418', 10, 8), egg(0.07, 0.08, 0.05, 5.80, 3.02, s * 1.12, '#ffffff', 6, 5));
    for (const x of [1.9, -2.2]) list.push(tint(put(lathe([[0.42, -2.6], [0.4, -2.2], [0.36, -1.5], [0.62, -0.2], [0.72, 0.6]], 12, 3), x, -1.35, s * 1.0, s * 0.12, 0, x > 0 ? 0.22 : -0.25), (v) => (v.y < -3.55 ? C(hoof) : hide)));
  }
  list.push(egg(0.75, 0.6, 0.7, -1.3, -2.0, 0, pink), ...[-1, 1].map((s) => egg(0.13, 0.28, 0.13, -1.2, -2.55, s * 0.3, '#ff7f8c', 8, 6)));
  list.push(tint(taperTube([V(-3.2, 0.9, 0), V(-4.0, 0.8, 0.15), V(-4.3, -0.4, 0.3), V(-4.1, -1.5, 0.2)], (k) => 0.17 - 0.05 * k, 14, 6), '#fbf4e8'), egg(0.33, 0.62, 0.33, -4.05, -1.9, 0.2, '#4a322c', 10, 8));
  list.push(tint(put(new THREE.TorusGeometry(1.12, 0.17, 8, 24), 3.35, 1.15, 0, 0.0, Math.PI / 2 - 0.0, 0), '#d5352f'), tint(put(lathe([[0.62, -0.62], [0.55, -0.45], [0.42, 0.1], [0.2, 0.38], [0.01, 0.42]], 14, 3), 3.95, -0.35, 0), '#ffc94a'));
  return { body: join(list), jaw: tint(warp(orb(1, 14, 8), (v) => { v.x *= 0.95; v.y *= 0.34; v.z *= 0.78; v.x += 0.85; v.y -= 0.12; }), pink), lids: join([-1, 1].map((s) => egg(0.4, 0.46, 0.3, 0, 0, s * 0.88, '#d9b9a4', 12, 8))) };
}
function gnomeG() {
  const g = [tint(lathe([[0.01, -3.0], [1.5, -3.0], [1.65, -2.6], [1.55, -1.4], [1.15, -0.2], [0.01, 0]], 22, 3), '#3f6fc9'), tint(put(new THREE.TorusGeometry(1.52, 0.17, 6, 24), 0, -1.7, 0, Math.PI / 2), '#4a2f22'), tint(put(new THREE.BoxGeometry(0.62, 0.5, 0.2), 0, -1.7, 1.6), '#ffcf4a'), egg(1.12, 1.05, 1.05, 0, 0.45, 0, '#f3b48f', 18, 12),
    tint(warp(put(new THREE.ConeGeometry(1.3, 3.6, 22, 8), 0, 2.7, 0), (v) => { const k = clamp01((v.y - 0.9) / 3.6); v.x += k * k * 0.9; v.y -= k * k * 0.25; }), '#1fa38a'), tint(put(new THREE.TorusGeometry(1.2, 0.24, 8, 26), 0, 1.0, 0, Math.PI / 2), '#e9fff4'), egg(0.32, 0.3, 0.32, 0, 0.5, 1.1, '#ef8d78', 10, 8)];
  g.push(tint(warp(orb(1, 18, 14), (v) => { v.x *= 1.18 * (v.y < 0 ? 1 + v.y * 0.55 : 1); v.y *= 1.55; v.z *= 0.75; v.add(V(0, -0.75, 0.62)); const n = noise3(v.x * 3, v.y * 1.4, v.z * 3) * 0.12; v.z += n; v.x += n; }), '#fffdf4'));
  for (const s of [-1, 1]) g.push(egg(0.13, 0.17, 0.1, s * 0.42, 0.72, 0.95, '#211a1f', 8, 6), egg(0.5, 0.17, 0.2, s * 0.42, 0.08, 1.12, '#fffdf4', 10, 6, s * -0.3), egg(0.62, 0.36, 0.9, s * 0.65, -3.05, 0.35, '#5a3524', 12, 8), tint(put(taperTube([V(s * 1.1, -0.5, 0.2), V(s * 1.75, -1.2, 0.5), V(s * 1.2, -1.75, 1.15)], () => 0.36, 10, 8)), '#3f6fc9'), egg(0.34, 0.34, 0.34, s * 1.05, -1.85, 1.3, '#f3b48f', 10, 8));
  return join(g);
}
function sockG() {
  const cols = [C('#ff5f7e'), C('#ffe06a')], white = C('#fff8ea');
  const g = taperTube([V(0, 3.2, 0), V(0.05, 1.4, 0), V(0.1, -0.6, 0), V(0.7, -1.9, 0), V(2.0, -2.3, 0), V(3.1, -2.2, 0)], (k) => 1.05 + 0.14 * Math.sin(k * 9) - 0.9 * smooth01((k - 0.93) / 0.07) + (k > 0.55 && k < 0.7 ? 0.1 : 0), 46, 16, 0.72), n = 47 * 17, uv = g.attributes.uv, col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const k = uv.getY(i), c = k < 0.1 ? white : k > 0.88 || (k > 0.5 && k < 0.64) ? cols[0] : cols[Math.floor(k * 16) % 2]; col.set([c.r, c.g, c.b], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g;
}
function toastG() {
  const bread = plate((s) => { s.moveTo(-1.9, -2.1); s.lineTo(1.9, -2.1); s.quadraticCurveTo(2.2, -2.1, 2.15, -1.7); s.lineTo(2.05, 0.6); s.bezierCurveTo(3.0, 1.0, 2.7, 2.3, 1.5, 2.3); s.lineTo(-1.5, 2.3); s.bezierCurveTo(-2.7, 2.3, -3.0, 1.0, -2.05, 0.6); s.lineTo(-2.15, -1.7); s.quadraticCurveTo(-2.2, -2.1, -1.9, -2.1); }, 0.75, 0.16, 8, 2);
  const crust = C('#a8622a'), crumb = C('#f3c983'), brown = C('#c98a45');
  return join([tint(bread, (v, n) => (Math.abs(n.z) > 0.8 ? crumb.clone().lerp(brown, clamp01(0.45 + 0.8 * noise3(v.x * 1.1, v.y * 1.1, 3) - 0.25 * Math.min(2 - Math.abs(v.x), 2 - Math.abs(v.y)))) : crust)), tint(put(new THREE.BoxGeometry(1.3, 1.1, 0.4, 2, 2, 2), 0.1, 0.3, 0.68, 0, 0, 0.3), '#fff0a0')]);
}

/** Abducted: a leaning saucer, a beam, a cow who has seen it all, and two aliens with holiday cameras. */
const def: VibeDef = {
  id: 'ufo',
  colors: ['#4fe08a', '#d8ffe0'],
  create({ rnd, detail }) {
    const head = new THREE.Group(), air = new THREE.Group(), ship = new THREE.Group(), uT = { value: 0 }, uPow = { value: 0.5 }, uFlash = { value: 0 }, uMood = { value: 0 }; air.add(ship);
    /** Everything out here is lit by the beam from above and the night from behind. */
    const beamlit = (m: THREE.MeshStandardMaterial, k = 1) => patch(m, 'beamlit' + k, (s) => { s.uniforms.uPow = uPow; s.uniforms.uFlash = uFlash; s.fragmentShader = 'uniform float uPow,uFlash;\n' + s.fragmentShader.replace('#include <opaque_fragment>', `float ru=pow(1.0-abs(dot(normalize(vViewPosition),normal)),2.4); outgoingLight*=0.86; outgoingLight+=(diffuseColor.rgb*0.55+0.05)*vec3(0.28,1.0,0.55)*(0.16+0.42*uPow)*smoothstep(-0.35,1.0,normal.y)*${k.toFixed(2)}+vec3(0.25,0.95,0.60)*ru*(0.16+0.3*uPow)*${k.toFixed(2)}+diffuseColor.rgb*uFlash*0.25;\n#include <opaque_fragment>`); });
    const paintM = beamlit(mat.std({ vertexColors: true, roughness: 0.55, envMapIntensity: 0.7, side: THREE.DoubleSide }));

    // --- the saucer. y = 0 is its rim.
    const RS = 11.6, hullG = lathe([[0.01, -2.3], [3.4, -2.4], [4.3, -2.2], [4.7, -1.75], [5.6, -1.55], [8.2, -1.2], [10.6, -0.55], [RS, 0.05], [RS + 0.2, 0.45], [RS - 0.1, 0.85], [9.6, 1.45], [7.2, 2.2], [5.6, 2.9], [5.1, 3.2], [4.8, 3.1]], 72, 3);
    const hullM = patch(mat.metal('#ffffff', { roughness: 0.3, metalness: 0.85, envMapIntensity: 1.15 }), 'hull', (s) => {
      Object.assign(s.uniforms, { uPow, uT }); s.vertexShader = 'varying vec3 vPo;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvPo=position;');
      s.fragmentShader = 'varying vec3 vPo; uniform float uPow,uT; float seam,ena; float hs(vec2 q){ q=fract(q*vec2(123.34,456.21)); q+=dot(q,q+45.32); return fract(q.x*q.y); }\n' + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        float r=length(vPo.xz), a=atan(vPo.x,vPo.z)/6.28318*14.0+0.5, id=floor(a), fa=(fract(a)-0.5)*6.28318*r/14.0, half_=3.14159*r/14.0; float top=step(0.9,vPo.y), body=step(4.9,r);
        seam=smoothstep(0.10,0.03,abs(abs(fa)-half_))*body; seam=max(seam,max(smoothstep(0.10,0.03,abs(r-9.3)),smoothstep(0.10,0.03,abs(r-5.4)))*body); ena=step(mod(id,2.0),0.5)*step(5.6,r)*step(r,9.15);
        vec3 steel=vec3(0.62,0.68,0.74)*(0.9+0.1*hs(vec2(id,top))), enamel=pow(vec3(0.16,0.62,0.60),vec3(2.2)); diffuseColor.rgb=mix(steel,enamel,ena); float rim=smoothstep(11.05,11.2,r); diffuseColor.rgb=mix(diffuseColor.rgb,pow(vec3(0.98,0.62,0.22),vec3(2.2)),rim);
        vec2 rv=vec2(abs(abs(fa)-half_+0.32),fract(r*1.05)-0.5); float riv=smoothstep(0.13,0.09,length(vec2(rv.x,rv.y*0.95)))*body*(1.0-rim); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(0.85),riv*0.6);
        float sc=hs(floor(vec2(a*9.0,r*2.0))); diffuseColor.rgb*=0.92+0.08*sc; diffuseColor.rgb*=1.0-0.75*seam;`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,0.22,ena)+0.12*hs(floor(vPo.xz*3.0));').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor=mix(metalnessFactor,0.25,ena);')
        .replace('#include <opaque_fragment>', `float em=smoothstep(4.5,3.6,length(vPo.xz))*step(vPo.y,-1.5); outgoingLight=mix(outgoingLight,vec3(0.55,1.0,0.70)*(0.8+0.9*uPow),em); outgoingLight+=vec3(0.20,0.95,0.50)*step(vPo.y,0.0)*exp(-max(0.0,length(vPo.xz)-4.3)*0.38)*(0.18+0.55*uPow); outgoingLight+=vec3(0.10,0.22,0.42)*pow(1.0-abs(dot(normalize(vViewPosition),normal)),3.0);\n#include <opaque_fragment>`);
    });
    ship.add(new THREE.Mesh(hullG, hullM));
    // under the dome: a potted plant from home, on the dashboard
    const plant = [tint(put(lathe([[0.01, -0.9], [0.75, -0.9], [0.95, 0.4], [1.08, 0.45], [1.05, 0.75], [0.01, 0.7]], 18, 2), 0, 3.9, 0), '#e2734a')]; for (let i = 0; i < 9; i++) { const a = i * 2.4, l = 1.3 + (i % 3) * 0.55; plant.push(tint(taperTube([V(0, 4.4, 0), V(Math.sin(a) * 0.5, 4.6 + l * 0.6, Math.cos(a) * 0.5), V(Math.sin(a) * l * 0.95, 4.5 + l * 0.8, Math.cos(a) * l * 0.95)], (k) => 0.32 * Math.sin(Math.min(1, k * 1.05 + 0.12) * Math.PI) + 0.03, 8, 6, 0.4), i % 2 ? '#52c46a' : '#2f9f6e')); }
    ship.add(new THREE.Mesh(join(plant), paintM));
    const dome = new THREE.Mesh(new THREE.SphereGeometry(4.75, 36, 14, 0, TAU, 0, Math.PI / 2), mat.glass('#c8fff0', { opacity: 0.12, rim: 0.7 })); dome.position.y = 2.95; dome.scale.y = 0.88; dome.renderOrder = 22; ship.add(dome);
    // lamps under the rim and a few on top
    const NL = 22, lampM = patch(mat.std({ color: '#ffffff', roughness: 0.25 }), 'ufolamp', (s) => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'float hot=max(vColor.r,max(vColor.g,vColor.b)); outgoingLight=outgoingLight*0.4+vColor.rgb*0.9+vec3(1.0,0.95,0.9)*pow(max(dot(normal,normalize(vViewPosition)),0.0),4.0)*smoothstep(0.5,1.2,hot)*0.7;\n#include <opaque_fragment>'); });
    const lamps = new THREE.InstancedMesh(orb(0.62, 12, 8), lampM, NL); lamps.frustumCulled = false; ship.add(lamps); { const M = new THREE.Matrix4(); for (let i = 0; i < NL; i++) { const a = ((i + 0.5) / NL) * TAU; M.makeTranslation(Math.sin(a) * (RS + 0.12), 0.45, Math.cos(a) * (RS + 0.12)); lamps.setMatrixAt(i, M); } }

    // --- the crew: a round coral one and a long lilac one, both with sprouts instead of hair
    const crew = [{ s: 1, col: '#ff8e6e', light: '#ffc2a0', w: 2.35, h: 2.25, e: [1.0, 0.76], leaf: 2 }, { s: -1, col: '#a98bf5', light: '#d6c6ff', w: 1.85, h: 2.95, e: [0.8, 0.95], leaf: 1 }].map((q) => {
      const g = new THREE.Group(), skin = C(q.col), pale = C(q.light), list: Geo[] = [];
      list.push(tint(warp(orb(1, 26, 20), (v) => { const low = clamp01(-v.y); v.x *= q.w * (1 - 0.42 * low); v.z *= q.w * 0.88 * (1 - 0.42 * low); v.y *= q.h; }), (v) => skin.clone().lerp(pale, clamp01(0.7 - Math.abs(v.x) * 0.3 - Math.abs(v.y + 0.7) * 0.4) * (v.z > 0 ? 1 : 0)).lerp(pale, smooth01((noise3(v.x * 1.9 + 5, v.y * 1.9, v.z * 1.9) - 0.42) * 9) * 0.8)));
      list.push(tint(taperTube([V(0, -q.h * 0.8, 0), V(0, -q.h - 1.6, -0.6)], () => 0.85, 6, 12), skin));
      for (let i = 0; i < q.leaf + 1; i++) { const b = (i - q.leaf / 2) * 0.9; list.push(tint(put(taperTube([V(0, 0, 0), V(b * 0.4, 0.9, 0), V(b * 1.3, 1.7, 0.1)], (k) => 0.12 + 0.42 * Math.sin(clamp01((k - 0.35) / 0.65) * Math.PI), 12, 8, 0.45), 0, q.h * 0.93, 0), i % 2 ? '#3fcf8a' : '#7fe39a')); }
      const EY = 0.35 * q.h * 0.5, eyes = [1, -1].map((s, i) => V(s * q.w * 0.44, EY + (i ? 0.12 : 0), q.w * 0.70)); eyes.forEach((p, i) => list.push(egg(q.e[i], q.e[i], q.e[i], p.x, p.y, (p.z -= q.e[i] * 0.16), '#ffffff', 16, 12)));
      list.push(tint(put(taperTube([V(-0.55, 0.12, -0.05), V(0, -0.12, 0.12), V(0.55, 0.12, -0.05)], () => 0.09, 10, 6), 0, -q.h * 0.42, q.w * 0.76), '#5a2240'));
      g.add(new THREE.Mesh(join(list), paintM)); ship.add(g);
      return { ...q, g, eyes, duck: new Spring(0, 3.6, 0.45), shot: 0.6 + (q.s > 0 ? 0 : 1.3), aim: 0 };
    });
    const pupils = new THREE.InstancedMesh(join([egg(0.5, 0.56, 0.2, 0, 0, 0, '#143b46', 14, 8), egg(0.15, 0.17, 0.1, -0.16, 0.2, 0.18, '#ffffff', 8, 6)]), mat.std({ vertexColors: true, roughness: 0.1 }), 4), lids = new THREE.InstancedMesh(new THREE.SphereGeometry(1.075, 18, 8, 0, TAU, 0, Math.PI / 2), beamlit(mat.std({ color: '#ffffff', roughness: 0.6 })), 4); pupils.frustumCulled = lids.frustumCulled = false; ship.add(pupils, lids);
    crew.forEach((q, i) => [0, 1].forEach((k) => lids.setColorAt(i * 2 + k, C(q.col))));
    // hands on the rim, and they stay there when the rest ducks
    const hands: Geo[] = []; crew.forEach((q) => { for (const d of [-0.24, 0.24]) { const a = q.s * 0.58 + d, x = Math.sin(a) * (RS - 0.5), z = Math.cos(a) * (RS - 0.5); for (let k = -1; k <= 1; k++) hands.push(tint(put(new THREE.CapsuleGeometry(0.27, 0.85, 3, 8), x + Math.cos(a) * k * 0.52, 0.92, z - Math.sin(a) * k * 0.52 + 0.35, 1.0, a, 0), q.col)); } }); ship.add(new THREE.Mesh(join(hands), paintM));
    const camG = join([tint(new THREE.BoxGeometry(2.3, 1.5, 0.9), '#f7f0dc'), tint(put(new THREE.BoxGeometry(2.34, 0.5, 0.94), 0, -0.1, 0), '#2b2a3a'), tint(put(new THREE.CylinderGeometry(0.55, 0.62, 0.7, 16), 0, -0.08, 0.7, Math.PI / 2), '#3a3a4c'), tint(put(orb(0.4, 12, 8), 0, -0.08, 0.95, 0, 0, 0, [1, 1, 0.4]), '#7fd4ff'), tint(put(new THREE.BoxGeometry(0.75, 0.5, 0.5), 0.62, 0.95, 0.15), '#ffffff'), tint(put(new THREE.CylinderGeometry(0.16, 0.16, 0.25, 8), -0.75, 0.85, 0), '#ff5a5a')]);
    const cams = new THREE.InstancedMesh(camG, paintM, 2); cams.frustumCulled = false; ship.add(cams);

    // --- the beam
    const BH = 37, beamG = new THREE.CylinderGeometry(3.9, 15.5, BH, 56, 1, true); beamG.translate(0, -BH / 2 - 2, 0);
    const beamM = new THREE.ShaderMaterial({ uniforms: { uT, uPow, uShow: { value: 0 }, uMood, uHead: { value: new THREE.Vector3(0, 0, -60) }, uUp: { value: new THREE.Vector2(0, 1) } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false,
      vertexShader: 'varying vec3 vN,vE; varying float vK; varying vec2 vA; varying vec3 vP; void main(){ vK=uv.y; vA=vec2(uv.x,position.y); vec4 m=modelViewMatrix*vec4(position,1.0); vE=-m.xyz; vP=m.xyz; vN=normalize(normalMatrix*normal); gl_Position=projectionMatrix*m; }',
      fragmentShader: `uniform float uT,uPow,uShow,uMood; uniform vec3 uHead; uniform vec2 uUp; varying vec3 vN,vE,vP; varying float vK; varying vec2 vA;
        void main(){ float f=abs(dot(normalize(vN),normalize(vE))); float soft=smoothstep(0.02,0.60,f); float down=1.0-vK; if(down>uShow) discard; float fall=smoothstep(1.0,0.45,down)*(0.45+0.55*vK); float ring=pow(0.5+0.5*sin(vA.y*0.85-uT*(5.0+4.0*uPow)),10.0)*(0.25+0.75*uPow); float str=0.5+0.5*sin(vA.x*6.28318*9.0+uT*0.6)*sin(vA.x*6.28318*5.0-uT*0.4);
          float a=soft*fall*(0.30+0.10*str+0.38*ring)*(0.42+0.75*uPow); a*=gl_FrontFacing?0.30*smoothstep(0.66,0.86,down):1.0; vec2 hq=vP.xy*(uHead.z/vP.z)-uHead.xy; hq=vec2(dot(hq,vec2(uUp.y,-uUp.x)),dot(hq,uUp)); float hk=length((hq-vec2(0.0,1.5))/vec2(9.2,12.2)); a*=smoothstep(0.95,1.35,hk); a+=smoothstep(0.05,0.0,abs(down-uShow))*0.5*step(uShow,0.99); vec3 c=mix(vec3(0.24,1.0,0.52),vec3(1.0,0.28,0.45),uMood); gl_FragColor=vec4(mix(c,vec3(0.9,1.0,0.9),ring*0.35)*a,1.0); }` });
    const beam = new THREE.Mesh(beamG, beamM); beam.renderOrder = 18; beam.frustumCulled = false; air.add(beam);

    // --- what comes along
    const cp = cowParts(), cow = new THREE.Group(), jaw = new THREE.Mesh(cp.jaw, paintM), cowLids = new THREE.Mesh(cp.lids, paintM); jaw.position.set(5.35, 1.35, 0); jaw.rotation.z = -0.3; cowLids.position.set(5.55, 3.08, 0); cow.add(new THREE.Mesh(cp.body, paintM), jaw, cowLids); air.add(cow);
    const junk = [{ g: gnomeG(), x: 13.2, y: 3.5, z: -2, s: 0.92, sp: 0.35 }, { g: sockG(), x: 11.6, y: -9.5, z: 0, s: 0.8, sp: 0.8 }, { g: toastG(), x: -13.4, y: 11.2, z: -4, s: 0.86, sp: -0.6 }].map((q, i) => { const m = new THREE.Mesh(q.g, paintM); air.add(m); return { ...q, m, p: rnd() * 9, i, h: new Spring(q.y, 0.9, 0.6) }; });

    // --- strands of light that stand up along the hairline
    const NS = Math.round(46 * (0.5 + 0.5 * detail)), strG = taperTube([V(0, 0, 0), V(0, 0.33, 0), V(0, 0.66, 0), V(0, 1, 0)], (k) => 0.085 * (1 - k * 0.8), 9, 4), strands = new THREE.InstancedMesh(strG, patch(mat.glow('#ffffff', { transparent: true, depthWrite: false }), 'strand', (s) => { s.uniforms.uT = uT; s.uniforms.uPow = uPow; s.vertexShader = 'uniform float uT,uPow; varying float vK;\n' + s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed=position; float id=float(gl_InstanceID), y2=position.y*position.y; vK=position.y; transformed.x+=y2*(0.16*sin(uT*(5.0+mod(id,5.0))+id*2.4)+0.10*sin(uT*17.0+id)*uPow)*3.0; transformed.z+=y2*0.35*sin(uT*4.0+id*1.3);'); s.fragmentShader = 'varying float vK;\n' + s.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight=mix(vec3(0.30,0.85,0.55),vec3(0.92,1.0,0.94),vK); diffuseColor.a=smoothstep(0.02,0.45,vK);\n#include <opaque_fragment>'); }), NS); strands.frustumCulled = false; head.add(strands);
    const root = Array.from({ length: NS }, (_, i) => { const a = ((i + 0.5) / NS - 0.5) * 3.1 + (rnd() - 0.5) * 0.05, s = Math.abs(a), e = lerp(0.70, 0.46, clamp01((s - 0.5) / 1.1)) + rnd() * 0.20, p = onHead(a, e, 0.15), n = p.clone().sub(V(0, 1, -3)).normalize().multiplyScalar(0.55).add(V(0, 1, 0.12)).normalize(); return { p, q: new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), n), l: 2 + rnd() * rnd() * 6 }; });

    // --- dust, moo rings, photos
    const sheet = canvasTexture(256, 128, (c) => {
      c.strokeStyle = '#ffffff'; c.lineCap = 'round'; c.lineWidth = 7; for (const r of [22, 38]) { c.beginPath(); c.arc(30, 64, r, -0.75, 0.75); c.stroke(); } c.beginPath(); c.arc(30, 64, 54, -0.6, 0.6); c.stroke();
      c.save(); c.translate(192, 64); c.fillStyle = '#ffffff'; c.fillRect(-38, -46, 76, 92); c.fillStyle = '#2a4a5e'; c.fillRect(-31, -39, 62, 62); c.fillStyle = '#4fe08a'; c.beginPath(); c.moveTo(-8, -39); c.lineTo(8, -39); c.lineTo(28, 23); c.lineTo(-28, 23); c.fill(); c.fillStyle = '#f3c39c'; c.beginPath(); c.arc(0, 0, 15, 0, TAU); c.fill(); c.fillStyle = '#1b1420'; c.fillRect(-7, -4, 4, 5); c.fillRect(3, -4, 4, 5); c.beginPath(); c.arc(0, 7, 4.5, 0, TAU); c.fill(); c.restore();
    });
    const fly = new Particles({ max: Math.round(26 * detail) + 6, map: sheet, cols: 2, rows: 1, fadeIn: 0.08, fadeOut: 0.3, renderOrder: 46 }), dust = new Particles({ max: Math.round(110 * detail), blending: 'add', fadeIn: 0.2, fadeOut: 0.4, renderOrder: 24 }), burst = new Particles({ max: 8, map: flareT(), blending: 'add', fadeIn: 0.1, fadeOut: 0.7, renderOrder: 47, depthTest: false }); air.add(fly.mesh, dust.mesh); ship.add(burst.mesh);

    // --- skin: green light from above, blue night from the sides, the flash of a camera
    const paint = new FacePaint(`uniform float uPow,uFlash,uMood; vec3 extra(vec3 col, vec3 skin, vec2 uv, vec4 make, vec3 n, float amount){ float l=luma(skin), k=0.08+l, len=length((uv-0.5)*vec2(2.0,1.96)), inner=smoothstep(0.99,0.74,len); vec3 g=mix(vec3(0.26,1.0,0.55),vec3(1.0,0.35,0.5),uMood);
      float up=smoothstep(0.05,0.9,n.y*0.8+0.55*(uv.y-0.45)), side=smoothstep(0.30,0.95,abs(n.x)); vec3 c=col*(1.0-0.10*side*inner*amount)+g*k*(up*(0.06+0.20*uPow)+side*(0.09+0.44*uPow))*inner*amount; c+=col*vec3(0.92,1.0,1.10)*uFlash*0.26*smoothstep(1.02,0.80,len)*amount; return c; }`, { uPow, uFlash, uMood });
    { const m = paint.make; for (const [i, s] of [[425, 1], [205, -1]] as const) { const [x, y] = paint.at(i); for (let k = 0; k < 7; k++) { const a = k * 2.4, r = 9 + k * 6; m.fillStyle = `rgba(150,255,190,${0.85 - k * 0.07})`; m.beginPath(); m.arc(x + s * 34 + Math.cos(a) * r, y - 40 + Math.sin(a) * r * 0.7, 5.4 - k * 0.45, 0, TAU); m.fill(); paint.fx.fillStyle = 'rgb(0,0,150)'; paint.fx.beginPath(); paint.fx.arc(x + s * 34 + Math.cos(a) * r, y - 40 + Math.sin(a) * r * 0.7, 6, 0, TAU); paint.fx.fill(); } } }

    // --- night over the fields. Behind the props; heads stay clear.
    const uSway = { value: new THREE.Vector2() };
    const night = new Overlay(`float d=length(p*vec2(1.0,0.74)-vec2(0.0,uFaceR*0.1))/max(uFaceR,0.10), away=smoothstep(1.25,3.1,d); vec3 sky=mix(vec3(0.05,0.13,0.24),vec3(0.015,0.03,0.12),smoothstep(0.2,1.0,uv.y)); sky+=vec3(0.02,0.16,0.10)*exp(-abs(p.x)*4.0)*(0.5+uPow); col=sky; a=away*0.80;
      float R=max(uFaceR,0.06), dn=(1.72*R-p.y)/R, hw=R*(0.42+0.345*dn), cx=abs(p.x-uSway.x*R*max(0.0,1.0-dn*0.3)); float cone=smoothstep(hw+0.05*R,hw-0.07*R,cx)*step(0.0,dn)*smoothstep(4.6,3.0,dn), ground=smoothstep(0.10,0.24,uv.y);
      float dusk=max(a,0.42*smoothstep(1.0,1.6,d)*max(step(0.0,p.y),max(smoothstep(0.85,1.35,abs(p.x)/R),smoothstep(1.75,3.0,-p.y/R)))); a=mix(dusk,a*0.30,cone*ground); vec3 lightc=vec3(0.30,0.98,0.56)*(0.85+0.15*sin(dn*9.0-uTime*6.0)); float body_=max(smoothstep(0.85,1.35,abs(p.x)/R),max(smoothstep(1.75,3.3,-p.y/R),step(0.0,p.y))); float la=cone*ground*smoothstep(1.02,1.5,d)*body_*(0.20+0.26*uPow); col=mix(col,lightc,la/max(la+a*(1.0-la),0.001)); a=la+a*(1.0-la); float brim=smoothstep(0.05,0.0,abs(cx-hw)/R)*step(0.0,dn)*smoothstep(4.2,2.6,dn)*ground*smoothstep(1.02,1.4,d); col=mix(col,vec3(0.62,1.0,0.76),brim*0.6); a=max(a,brim*(0.26+0.3*uPow));
      vec2 g=vec2(uv.x*uAspect,uv.y)*24.0, id=floor(g), f=fract(g)-0.5; float h=hash21(id); vec2 o=(vec2(hash21(id+3.0),hash21(id+7.0))-0.5)*0.7; float tw=0.6+0.4*sin(uTime*(2.0+4.0*h)+h*40.0); float r=length(f-o); float st=step(0.66,h)*smoothstep(0.30,0.55,uv.y)*away*(1.0-cone); float s=(smoothstep(0.075*h,0.0,r)+0.16*smoothstep(0.32*h,0.0,r)+step(0.95,h)*smoothstep(0.03,0.0,min(abs(f.x-o.x),abs(f.y-o.y)))*smoothstep(0.34,0.0,r))*st*tw; col=mix(col,mix(vec3(0.85,0.95,1.0),vec3(1.0,0.90,0.70),hash21(id+11.0)),clamp(s,0.0,1.0)); a=max(a,s);
      // hills, a barn with one lit window, a round tree, a fence and the grass in front
      float x=uv.x*uAspect, q=(uv.x-0.5); float h2=0.150+0.022*sin(x*7.0+1.0)+0.012*sin(x*17.0), h1=0.085+0.014*sin(x*9.0+4.0); vec2 b=vec2(uv.x-0.15,uv.y-0.183)*vec2(uAspect,1.0); float body=step(abs(b.x),0.034)*step(b.y,0.022)*step(-0.05,b.y), roof=step(abs(b.x)*0.60+b.y-0.020,0.026)*step(0.018,b.y); float barn=max(body,roof); vec2 t=vec2(uv.x-0.90,uv.y-0.205)*vec2(uAspect,1.0); float tree=smoothstep(0.003,-0.003,min(min(length(t)-0.034,length(t-vec2(-0.024,-0.014))-0.024),min(length(t-vec2(0.026,-0.010))-0.025,length(t-vec2(0.006,0.024))-0.024))-0.006*noise(t*110.0)); tree=max(tree,step(abs(t.x),0.005)*step(t.y,0.0)*step(-0.08,t.y));
      float far=max(smoothstep(0.003,-0.003,uv.y-h2),max(barn,tree)); vec3 fc=mix(vec3(0.045,0.165,0.17),vec3(0.03,0.08,0.13),smoothstep(0.10,0.0,h2-uv.y)); fc=mix(fc,vec3(0.10,0.05,0.08),body*step(h2,uv.y)); fc=mix(fc,vec3(0.02,0.04,0.09),roof); float pool=exp(-pow(q*uAspect*4.2,2.0)); fc+=vec3(0.02,0.20,0.10)*pool*(0.35+0.9*uPow); col=mix(col,fc,far); a=max(a,far*0.93); float win=step(max(abs(b.x-0.004),abs(b.y+0.002)),0.0075); col=mix(col,vec3(1.0,0.78,0.35),win); a=max(a,win);
      float fx=fract(x*13.0)-0.5; float fence=max(step(abs(fx),0.075)*step(uv.y,0.118),max(step(abs(uv.y-0.104),0.0035),step(abs(uv.y-0.086),0.0035))); float bl=hash21(vec2(floor(x*150.0),2.0)), lean=0.010*sin(x*40.0+uTime*1.8); float gr=h1-0.012+0.030*bl*(1.0-abs(fract(x*150.0+lean*60.0)-0.5)*2.0); float near=max(fence*step(h1-0.03,uv.y),smoothstep(0.002,-0.002,uv.y-gr)); vec3 nc=vec3(0.008,0.026,0.045)+vec3(0.02,0.18,0.09)*pool*(0.2+0.7*uPow)*smoothstep(-0.05,0.09,uv.y); col=mix(col,nc,near); a=max(a,near*0.97); a*=uAmount;`,
      { uniforms: { uPow, uSway }, head: 'uniform float uPow; uniform vec2 uSway;' });
    night.material.transparent = false; night.material.depthTest = true; night.mesh.renderOrder = -70; night.material.vertexShader = 'varying vec2 uv_; void main(){ uv_=position.xy*0.5+0.5; gl_Position=vec4(position.xy,0.9998,1.0); }';

    // --- life
    const M = new THREE.Matrix4(), M2 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = V(), P = V(), v = V(), w2 = V(), w3 = V(), col = C('#fff'), wob = new Wobble(1.1, 0.28, 0.9), sx = new Spring(0, 1.3, 0.4), sy = new Spring(0, 1.5, 0.4), cy = new Spring(-2, 1.0, 0.5), cx = new Spring(-12.4, 0.9, 0.7), AMB = C('#ffb02e'), PNK = C('#ff4f8b'), GRN = C('#6dffa0');
    let pow_ = 0, spin = 0, fall = 0, vy = 0, mooT = 0, gx = 0, gy = 0, held = 0, scared = 0, mood = 0, lastShot = -9;
    /** One flash at a time, never quick ones in a row. */
    const snap = (q: (typeof crew)[number]) => { if (uT.value - lastShot < 1.1) return; lastShot = uT.value; uFlash.value = 1; q.aim = 1; const a = q.s * 0.58; burst.emit({ x: Math.sin(a) * (RS - 1) + q.s * 0.4, y: 4.0, z: Math.cos(a) * (RS - 1) + 3, life: 0.26, s0: 15, s1: 7, r: 1, g: 1, b: 1 }); fly.emit({ x: q.s * 8, y: 17, z: 9, vx: q.s * (9 + rnd() * 5), vy: 5, life: 2.6, s0: 4.4, s1: 4.4, frame: 1, gravity: 9, drag: 0.8, sway: 7, rot: rnd() - 0.5, vr: q.s * 0.7, tumble: 0.5 }); };
    return {
      head, air, paint, overlays: [night],
      grade: { exposure: 0.8, contrast: 1.12, saturation: 1.02, shadows: '#0a1c44', highlights: '#fff1dd', toning: 0.2, vignette: 0.7, vignetteColor: '#030817' },
      update(f, dt, t, reveal, beat) {
        const e = f.expr; uT.value = t; if (t < 0.05) { for (const p of [fly, dust, burst]) p.list.length = 0; pow_ = 0; fall = 0; held = 0; lastShot = -9; cy.x = -14; cy.v = 0; crew.forEach((q, i) => { q.duck.x = 1; q.shot = 1.5 + i * 1.7; }); uFlash.value = 0; }
        const open = e.mouthOpen > 0.45; pow_ = damp(pow_, open ? 1 : 0.18 + 0.2 * beat.pulse + 0.15 * e.smile, open ? 8 : 5, dt); uPow.value = pow_ * clamp01(reveal * 1.5); mood = damp(mood, e.browDown > 0.5 ? 1 : 0, 6, dt); uMood.value = mood * 0.55; uFlash.value = damp(uFlash.value, 0, 11, dt);
        // --- the saucer flies in from above, leans over the person and lags behind them
        wob.step(f, dt); sx.step(Math.max(-5, Math.min(5, f.vel.x * -0.07)), dt); sy.step(Math.max(-3, Math.min(3, f.vel.y * -0.05)), dt); const arrive = pop(reveal, 0, 0.55, 0.8), go = 1 - Math.min(1, arrive);
        ship.visible = reveal > 0.01; ship.position.set(sx.x + 0.6 * Math.sin(t * 0.9) + go * 26, 18.9 + sy.x + 0.45 * Math.sin(t * 1.7) + beat.pulse * 0.25 + go * 16 + open_(pow_) * 0.6, -1.5 - go * 20); const wa = t * 2.1, wk = 0.045 + 0.03 * beat.pulse + 0.05 * (open ? 1 : 0); ship.rotation.set(0.30 + Math.sin(wa) * wk + wob.rx * 0.3, 0, Math.cos(wa) * wk - f.roll * 0.35 + wob.rz * 0.35 - go * 0.5); ship.scale.setScalar(Math.max(0.001, lerp(0.35, 0.96, clamp01(arrive))));
        const bt = beat.pos * 2; for (let i = 0; i < NL; i++) { const k = open ? 0.6 + 0.4 * Math.sin(t * 24 + i) : Math.max(0, 1 - (((i - Math.floor(bt)) % 4) + 4) % 4 * 0.42); col.copy(i % 2 ? AMB : PNK).lerp(GRN, pow_ > 0.6 ? (pow_ - 0.6) * 2 : 0).multiplyScalar(0.28 + 1.15 * k); lamps.setColorAt(i, col); } lamps.instanceColor!.needsUpdate = true;
        // --- the beam unrolls downwards
        beamM.uniforms.uShow.value = smooth01((reveal - 0.42) / 0.35); beam.visible = reveal > 0.42; beamM.uniforms.uHead.value.copy(f.pos); v.set(0, 1, 0).applyQuaternion(f.quat); beamM.uniforms.uUp.value.set(v.x, v.y).normalize(); uSway.value.set(ship.position.x * 0.08, 0); beam.position.set(ship.position.x * 0.8, ship.position.y, ship.position.z); beam.rotation.z = (ship.position.x) * 0.018;
        // --- the crew looks down, copies blinks, ducks from raised brows and takes pictures
        scared = damp(scared, Math.max(e.browUp > 0.45 ? 1 : 0, reveal < 0.55 ? 1 : 0), 14, dt); mark(f, v, 468, 473); mark(f, w2, 33, 263); mark(f, w3, 133, 362); gx = damp(gx, Math.max(-1, Math.min(1, (v.x - (w2.x + w3.x) / 2) * 1.5)), 12, dt); gy = damp(gy, Math.max(-1, Math.min(1, (v.y - (w2.y + w3.y) / 2) * 1.5)), 12, dt);
        crew.forEach((q, i) => {
          const hide = scared > 0.5 && !open ? 1 : 0; q.duck.step(hide, dt); const dk = q.duck.x, a = q.s * 0.58, R = RS - 2.6; q.shot -= dt * (1 + e.smile * 1.6); if (q.shot < 0 && dk < 0.25 && reveal > 0.9) { q.shot = 3.4 + rnd() * 2.2; snap(q); } if (f.on.wink && i === (e.blinkL > e.blinkR ? 0 : 1) && dk < 0.3) snap(q); q.aim = damp(q.aim, q.shot < 0.5 && dk < 0.25 ? 1 : 0, q.shot < 0.5 ? 9 : 3, dt);
          const bob = Math.abs(Math.sin(beat.pos * Math.PI * 0.5 + i * 1.57)) * 0.5; const low = clamp01(dk), tall = lerp(1, 0.16, low * low); q.g.position.set(Math.sin(a) * R, lerp(1.4 + q.h * 0.9 + bob, 0.55, low) - Math.min(0, dk) * 0.6, Math.cos(a) * R); q.g.scale.setScalar(tall); q.g.rotation.set(0.28 + 0.1 * Math.sin(t * 1.4 + i * 3), a * 0.55 + gx * 0.25, q.s * -0.10 + 0.10 * Math.sin(beat.pos * Math.PI + i * 2) + (open ? 0.08 * Math.sin(t * 22 + i) : 0)); q.g.updateMatrix(); q.g.visible = low < 0.98;
          [0, 1].forEach((k) => { const p = q.eyes[k], r = q.e[k], wide = open ? 1.12 : 1, shut = Math.max(k ? e.blinkR : e.blinkL, ((t + i * 1.3 + k * 0.02) % 3.7) < 0.13 ? 1 : 0); P.set(gx * 0.30 - p.x * 0.05, gy * 0.25 - 0.24, 0.86).normalize(); E.set(-P.y, P.x, 0); P.multiplyScalar(r * 0.93).add(p); Q.setFromEuler(E); M2.compose(P, Q, S.setScalar(r * 0.95 * (open ? 0.8 : 1))); M.multiplyMatrices(q.g.matrix, M2); if (dk > 0.98) M.scale(S.setScalar(0.0001)); pupils.setMatrixAt(i * 2 + k, M);
            E.set(lerp(-0.62, 1.15, clamp01(shut)) - (open ? 0.3 : 0) + mood * 0.3, 0, (k ? -1 : 1) * mood * 0.35); Q.setFromEuler(E); M2.compose(p, Q, S.setScalar(r * wide)); M.multiplyMatrices(q.g.matrix, M2); if (dk > 0.98) M.scale(S.setScalar(0.0001)); lids.setMatrixAt(i * 2 + k, M); });
          const up = q.aim; E.set(0.3, a * 0.5, q.s * 0.12 * (1 - up)); Q.setFromEuler(E); P.set(Math.sin(a) * (R + 1.6) + (1 - up) * q.s * 2.4, lerp(1.9 + up * (q.h * 0.9 + 0.2), 0.3, low), Math.cos(a) * (R + 1.6) + 1.3); M.compose(P, Q, S.setScalar(low > 0.97 ? 0.0001 : 0.92 * lerp(1, 0.35, low))); cams.setMatrixAt(i, M);
        }); for (const m of [pupils, lids, cams]) m.instanceMatrix.needsUpdate = true;
        // --- the cow: floats beside the head, is drawn up while the mouth is open, dropped when it shuts
        const ride = pop(reveal, 0.6, 0.35, 1.1); if (open) { held = Math.max(held, 0.3); fall = 0; } held -= dt; const up = held > 0; if (!up && cy.x > 6 && fall === 0) { fall = 1; vy = 4; }
        if (fall > 0) { vy -= 95 * dt; cy.x += vy * dt; cx.step(-12.4, dt); if (cy.x < -11) { cy.x = -11; if (vy < -8) { vy *= -0.42; for (let i = 0; i < 8 * detail; i++) dust.emit({ x: cx.x + rnd() * 8 - 4, y: -14, z: 1, vx: rnd() * 18 - 9, vy: 4 + rnd() * 8, life: 0.7, s0: 1.4, s1: 3, r: 0.4, g: 0.8, b: 0.5, a: 0.6 }); } else { fall = 0; cy.v = 0; } } } else { cy.step(up ? 14.0 : -1.5 + 1.6 * Math.sin(t * 0.8), dt); cx.step(up ? 1.5 * Math.sin(t * 1.2) : -12.4, dt); }
        spin = damp(spin, up ? 1 : 0, 4, dt); cow.userData.a = (cow.userData.a ?? 0) + dt * (0.28 + spin * 3.4); const ca = up || spin > 0.05 ? cow.userData.a : (cow.userData.a = damp(cow.userData.a % TAU, 0, 1.2, dt)); cow.position.set(cx.x, cy.x, lerp(2.2, 9.5, clamp01((cy.x + 2) / 10) * (up ? 1 : 0.7))); cow.rotation.set(0.12 * Math.sin(t * 0.9), -0.62 + ca + 0.12 * Math.sin(t * 0.5), 0.16 * Math.sin(t * 0.7) + (fall ? -0.25 : 0) + spin * 0.12); cow.scale.setScalar(ride * 0.92); cow.visible = reveal > 0.6;
        const chew = up ? 0 : Math.sin(beat.pos * Math.PI); jaw.rotation.z = -0.3 - (up ? 0.62 + 0.1 * Math.sin(t * 9) : 0.10 + 0.10 * chew); jaw.position.z = up ? 0 : 0.16 * Math.cos(beat.pos * Math.PI); const lidK = fall ? 0.25 : up ? 0.55 : (t % 4.3) < 0.18 ? 1.35 : 0.85; cowLids.position.y = 3.42 - 0.40 * lidK; cowLids.scale.y = lidK > 1 ? 1.1 : 0.72;
        mooT -= dt; if (up && mooT < 0 && cy.x > 9) { mooT = 0.42; const s = Math.cos(cow.rotation.y) >= 0 ? 1 : -1; fly.emit({ x: cx.x + s * 6.5, y: cy.x + 1.8, z: cow.position.z + 1, vx: s * 11, vy: 2 + cy.v * 0.4, life: 0.8, s0: 3, s1: 8.5, frame: 0, rot: s > 0 ? 0 : Math.PI, r: 0.92, g: 1, b: 0.9 }); }
        // --- gnome, sock and toast turn slowly in the light
        junk.forEach((q, i) => { const k = pop(reveal, 0.66 + i * 0.07, 0.25), y = q.h.step(q.y + (open ? 3.6 + i : 0) - mood * 2, dt); q.m.visible = reveal > 0.66 + i * 0.07; q.m.position.set(q.x + 0.7 * Math.sin(t * 0.6 + q.p) + sx.x * 0.2, y + 0.9 * Math.sin(t * 0.9 + q.p * 2), q.z); q.m.rotation.set(0.35 * Math.sin(t * 0.5 + q.p), (i === 0 ? -0.35 + 0.5 * Math.sin(t * 0.5) : t * q.sp * (1 + pow_)) + (i === 0 && open ? t * 3 : 0), (i === 0 ? 0.25 : 0.6) * Math.sin(t * 0.45 + q.p * 3)); q.m.scale.setScalar(q.s * k); });
        // --- strands
        for (let i = 0; i < NS; i++) { const r = root[i], k = pop(reveal, 0.5 + (i / NS) * 0.25, 0.25) * (0.42 + 0.58 * pow_ + 0.10 * beat.pulse); M.compose(r.p, r.q, S.set(1, Math.max(0.001, r.l * k), 1)); strands.setMatrixAt(i, M); } strands.instanceMatrix.needsUpdate = true; strands.visible = reveal > 0.5;
        dust.stream((14 + 46 * pow_) * detail, dt, () => { const a = rnd() * TAU, y = -17 + rnd() * 18, r = 15 - (y + 17) * 0.30, q = 0.55 + 0.45 * rnd(); return { x: Math.sin(a) * r * q, y, z: -2 - Math.abs(Math.cos(a)) * r * q * 0.7, vx: -Math.sin(a) * 1.6, vy: 6 + rnd() * 9 + 14 * pow_, life: 1.3 + rnd() * 0.9, s0: 0.3 + rnd() * 0.7, s1: 0.2, r: 0.55, g: 1, b: 0.7, a: 0.9 }; });
        for (const p of [dust, fly, burst]) { p.opacity = reveal; p.update(dt); }
      },
      dispose() { for (const g of [head, air]) g.traverse((o) => { const q = o as THREE.Mesh; q.geometry?.dispose(); (q.material as THREE.Material | undefined)?.dispose(); }); sheet.dispose(); for (const p of [fly, dust, burst]) p.dispose(); paint.dispose(); night.dispose(); },
    };
  },
};
const open_ = (x: number) => smooth01((x - 0.4) / 0.6);
let flare: THREE.Texture | null = null;
/** A flash bulb: hot middle and a thin star. */
function flareT() {
  return (flare ??= canvasTexture(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.18, 'rgba(255,255,255,0.75)'); g.addColorStop(0.45, 'rgba(210,235,255,0.22)'); g.addColorStop(1, 'rgba(200,230,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128);
    c.translate(64, 64); for (let i = 0; i < 4; i++) { c.rotate(Math.PI / 4); const l = c.createLinearGradient(-62, 0, 62, 0); l.addColorStop(0, 'rgba(255,255,255,0)'); l.addColorStop(0.5, 'rgba(255,255,255,0.95)'); l.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = l; c.fillRect(-62, i % 2 ? -1.6 : -0.8, 124, i % 2 ? 3.2 : 1.6); }
  }));
}
export default def;
