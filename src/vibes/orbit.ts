import { THREE, V, mat, patch, lathe, plate, put, tint, warp, taperTube, ball, canvasTexture, Particles, FacePaint, Overlay, Spring, Wobble, mark, pop, clamp01, damp, lerp, smooth01, noise3, softDot, TAU, type Particle, type VibeDef } from '../kit/index.ts';

type V3 = THREE.Vector3;
type Geo = THREE.BufferGeometry;
const C = (c: THREE.ColorRepresentation) => new THREE.Color(c);
/** The glass ball: its middle in head space, its size, and how far below the middle the brass ring closes it. */
const MID = V(0, 0.6, -1), R = 17.4, CUT = 14.3, RING = Math.sqrt(R * R - CUT * CUT), LEVEL = -8.2;

/** Joins parts into one geometry (position, normal, colour) without looking for equal corners, which is slow. `id` marks which moving part each corner belongs to. */
function join(list: Geo[], id?: number[]) {
  let n = 0, m = 0; for (const g of list) { if (!g.attributes.normal) g.computeVertexNormals(); n += g.attributes.position.count; m += g.index ? g.index.count : g.attributes.position.count; }
  const out = new THREE.BufferGeometry(), idx = new Uint16Array(m);
  for (const k of ['position', 'normal', 'color']) { if (!list.every((g) => g.attributes[k])) continue; const a = new Float32Array(n * 3); let o = 0; for (const g of list) { a.set(g.attributes[k].array as Float32Array, o); o += g.attributes[k].array.length; } out.setAttribute(k, new THREE.BufferAttribute(a, 3)); }
  const ids = new Float32Array(n); let o = 0, q = 0;
  list.forEach((g, i) => { const c = g.attributes.position.count; if (id) ids.fill(id[i], o, o + c); if (g.index) for (let j = 0; j < g.index.count; j++) idx[q++] = g.index.getX(j) + o; else for (let j = 0; j < c; j++) idx[q++] = j + o; o += c; });
  if (id) out.setAttribute('aId', new THREE.BufferAttribute(ids, 1));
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
const orb = (r: number, w = 16, h = 12) => new THREE.SphereGeometry(r, w, h);

/** Height of the water above its rest level, and its slope: shared by the surface and the glass side of the water. */
const WAVE = `uniform float uLevel,uWild,uT; uniform vec2 uSlope;
  float waterY(vec2 q){ return uLevel+dot(uSlope,q)+uWild*(sin(q.x*0.62+uT*3.1)*0.55+sin(q.y*0.8-uT*2.3+q.x*0.3)*0.45+sin(q.x*1.7-uT*4.3+q.y*0.9)*0.16); }`;

/** Goldfish Orbit: a glass space helmet, half a bowl of water, one goldfish, and a very small solar system. */
const def: VibeDef = {
  id: 'orbit',
  colors: ['#ff8a3d', '#a6f3e8'],
  create({ rnd, detail }) {
    const head = new THREE.Group(), air = new THREE.Group(), hull = new THREE.Group(), bowl = new THREE.Group();
    air.add(hull, bowl); // hull tilts with the head; bowl holds the water, which stays level
    const uT = { value: 0 }, uLevel = { value: -CUT }, uWild = { value: 0.12 }, uSlope = { value: new THREE.Vector2() }, uUp = { value: V(0, 1, 0) }, uAmt = { value: 1 };

    // --- the glass: almost nothing in the middle, bright at the rim, with a drawn window and a warm lamp mirrored in it
    const glassG = new THREE.SphereGeometry(R, 52, 28, 0, TAU, 0, Math.PI - Math.asin(RING / R)); glassG.translate(0, CUT, 0);
    const glassM = patch(mat.glass('#e9fbff', { opacity: 0.02, rim: 0.42, envMapIntensity: 0.75 }), 'orbitglass', (s) => {
      s.fragmentShader = `float pane(vec2 q,vec2 a,vec2 b,float e){ vec2 k=smoothstep(a-e,a+e,q)*smoothstep(b+e,b-e,q); return k.x*k.y; }\n` + s.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directSpecular*=0.0;').replace('#include <opaque_fragment>', `
        vec2 mq=normal.xy; float mr=length(mq), mt=atan(mq.y,mq.x);
        vec2 mw=vec2(mt+0.35*(mr-0.7),mr);
        float win=pane(mw,vec2(2.02,0.66),vec2(2.34,0.76),0.012)+pane(mw,vec2(2.40,0.66),vec2(2.80,0.76),0.012)+pane(mw,vec2(2.00,0.785),vec2(2.34,0.90),0.012)+pane(mw,vec2(2.40,0.785),vec2(2.84,0.90),0.012);
        float lampy=pane(mw,vec2(-1.05,0.86),vec2(-0.25,0.925),0.03)+0.6*pane(mw,vec2(0.35,0.90),vec2(0.95,0.94),0.02);
        float edge=smoothstep(0.90,0.985,mr)*smoothstep(1.0,0.985,mr);
        float rimk=pow(mr,7.0);
        vec3 tintc=mix(vec3(0.45,0.95,0.98),vec3(1.0,0.72,0.42),smoothstep(-0.5,0.8,mq.x-mq.y*0.6));
        outgoingLight=mix(outgoingLight,tintc,rimk*0.45)+vec3(0.95,1.0,1.0)*win*1.2+vec3(1.0,0.72,0.42)*lampy+tintc*edge*0.8;
        diffuseColor.a=clamp(diffuseColor.a*0.9+win*0.42*(0.75+0.25*mq.y)+lampy*0.5+edge*0.5,0.0,0.96);
        #include <opaque_fragment>`);
    });
    const glass = new THREE.Mesh(glassG, glassM); glass.position.set(MID.x, MID.y - CUT, MID.z); glass.renderOrder = 20; hull.add(glass);

    // --- brass: neck ring with rivets and clamps, a valve, a cap for the antenna
    const brass = C('#f0b552'), dark = C('#6d4116'), pale = C('#ffe0a0');
    const aged = (g: Geo, base = brass) => tint(g, (v, n) => base.clone().lerp(dark, clamp01(0.22 + 0.35 * noise3(v.x * 0.9, v.y * 1.6, v.z * 0.9) - n.y * 0.22)).lerp(pale, clamp01(n.y * 0.3 - 0.1)));
    const parts: Geo[] = [aged(lathe([[RING - 0.5, -2.0], [RING + 0.9, -2.15], [RING + 1.75, -1.7], [RING + 1.7, -0.95], [RING + 1.15, -0.62], [RING + 1.05, 0.05], [RING + 0.75, 0.42], [RING + 0.1, 0.55], [RING - 0.35, 0.3]], 68, 3))];
    for (let i = 0; i < 26; i++) { const a = (i / 26) * TAU; parts.push(tint(put(orb(0.34, 8, 5), Math.sin(a) * (RING + 1.72), -1.3, Math.cos(a) * (RING + 1.72)), '#ffd98a')); }
    for (const a of [-0.62, 0.62, 2.4, -2.4]) parts.push(aged(put(new THREE.BoxGeometry(1.5, 1.9, 0.5), Math.sin(a) * (RING + 1.45), -0.55, Math.cos(a) * (RING + 1.45), -0.25, a, 0)), tint(put(orb(0.42, 10, 8), Math.sin(a) * (RING + 1.95), -0.1, Math.cos(a) * (RING + 1.95)), '#fff0c4'));
    { // the valve, at the person's right side, with a red hand wheel
      const a = -1.12, at = (r: number, y: number) => V(Math.sin(a) * (RING + r), y, Math.cos(a) * (RING + r)), W = at(4.6, 1.5);
      parts.push(aged(tube([at(1, -0.8), at(2.6, -0.8), at(4.1, -0.5), at(4.6, 0.5), W], () => 0.62, 20, 12)), aged(put(lathe([[0.001, -0.35], [1.0, -0.3], [1.05, 0.1], [0.7, 0.3], [0.001, 0.35]], 18, 3), W.x, W.y - 0.9, W.z)));
      const wheel = join([tint(put(new THREE.TorusGeometry(1.35, 0.22, 8, 28), 0, 0, 0, Math.PI / 2, 0, 0), '#e23a2c'), ...[0, 1, 2].map((i) => tint(put(new THREE.CylinderGeometry(0.13, 0.13, 2.6, 6), 0, 0, 0, Math.PI / 2, (i / 3) * Math.PI, 0, 1), '#c22a20')), tint(put(orb(0.42, 10, 8), 0, 0.1, 0), '#ffd98a')]);
      parts.push(put(wheel, W.x, W.y + 0.25, W.z, 0.5, 0, 0.25));
    }
    const capParts: Geo[] = [aged(lathe([[0.001, -0.35], [2.8, -0.42], [3.3, -0.35], [3.36, -0.08], [2.9, 0.12], [2.2, 0.35], [1.5, 0.6], [1.35, 1.15], [0.8, 1.5], [0.001, 1.55]], 40, 4))];
    for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; capParts.push(tint(put(orb(0.24, 7, 5), Math.sin(a) * 2.95, 0.16, Math.cos(a) * 2.95), '#ffd98a')); }
    const brassM = mat.metal('#ffffff', { vertexColors: true, roughness: 0.26, envMapIntensity: 1.5 });
    const ring = new THREE.Mesh(join(parts), brassM); ring.position.copy(glass.position); hull.add(ring);
    const cap = new THREE.Mesh(join(capParts), brassM); cap.position.set(0, 0, MID.z); hull.add(cap);
    const mast = new THREE.Group(); mast.position.set(0, MID.y + R + 1.3, MID.z); hull.add(mast);
    const coil = Array.from({ length: 41 }, (_, i) => { const a = (i / 40) * TAU * 5; return V(Math.cos(a) * 0.55, 0.2 + i * 0.042, Math.sin(a) * 0.55); });
    mast.add(new THREE.Mesh(join([aged(tube(coil, () => 0.13, 80, 5)), aged(put(new THREE.CylinderGeometry(0.1, 0.17, 5.2, 8), 0, 2.6, 0)), aged(put(orb(0.36, 10, 8), 0, 2.0, 0)), aged(put(lathe([[0.12, 4.6], [0.6, 4.9], [0.66, 5.15], [0.4, 5.25]], 16, 3), 0, 0, 0))]), brassM));
    const bulbM = mat.plastic('#ff4a2a', { emissive: '#ff3a1a', roughness: 0.12 }), bulb = new THREE.Mesh(put(orb(0.85, 18, 14), 0, 5.95, 0), bulbM); mast.add(bulb);
    const haloM = new THREE.SpriteMaterial({ map: softDot(), color: '#ff7a4a', blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), halo = new THREE.Sprite(haloM); halo.position.y = 5.95; mast.add(halo);

    // --- the water: its surface, and its side against the glass with a bright line where the two meet
    const wu = { uLevel, uWild, uSlope, uT, uUp, uAmt };
    const sideM = new THREE.ShaderMaterial({ uniforms: wu, transparent: true, depthWrite: false, toneMapped: false,
      vertexShader: 'varying vec3 vP,vN,vE; void main(){ vP=position; vN=normalize(normalMatrix*normal); vec4 mv=modelViewMatrix*vec4(position,1.0); vE=-mv.xyz; gl_Position=projectionMatrix*mv; }',
      fragmentShader: `${WAVE} uniform vec3 uUp; uniform float uAmt; varying vec3 vP,vN,vE;
        void main(){ float h=waterY(vP.xz)-vP.y; if(h<0.0||dot(vP,uUp)<-${CUT.toFixed(2)}) discard;
          float f=pow(1.0-abs(dot(normalize(vE),vN)),1.7), px=max(fwidth(vP.y),0.02), d=clamp(h/7.0,0.0,1.0);
          float line=1.0-smoothstep(0.10+px*0.5,0.16+px*1.6,h), glow=exp(-h*1.5);
          vec2 k=vP.xy*vec2(0.62,0.8)+vec2(vP.z*0.35,0.0); float ca=sin(k.x*1.9+sin(k.y*1.5+uT*1.1)*1.6+uT*0.5)+sin(k.y*2.3+sin(k.x*1.3-uT*0.9)*1.7); ca=pow(clamp(1.0-abs(ca)*0.75,0.0,1.0),3.0);
          vec3 c=mix(vec3(0.30,0.88,0.84),vec3(0.03,0.42,0.56),d)+vec3(0.75,1.0,0.9)*ca*0.35*(1.0-d*0.6);
          float a=0.20+0.14*d+f*0.42+ca*0.13+glow*0.16;
          c=mix(c,vec3(0.90,1.0,0.97),max(line,glow*0.25)); a=max(a,line*0.92);
          gl_FragColor=vec4(c,clamp(a,0.0,1.0)*uAmt); }` });
    const side = new THREE.Mesh(new THREE.SphereGeometry(R - 0.3, 48, 26, 0, TAU, Math.PI * 0.42, Math.PI * 0.5), sideM); side.renderOrder = 12; bowl.add(side);
    const topM = new THREE.ShaderMaterial({ uniforms: wu, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide,
      vertexShader: `${WAVE} varying vec3 vP,vE; void main(){ vec2 d=position.xz; vec2 q=d*14.0; float y=0.0;
          for(int i=0;i<3;i++){ y=waterY(q); q=d*sqrt(max(1.0,${((R - 0.3) ** 2).toFixed(1)}-y*y)); }
          vP=vec3(q.x,waterY(q),q.y); vec4 mv=modelViewMatrix*vec4(vP,1.0); vE=(vec4(-mv.xyz,0.0)*viewMatrix).xyz; gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `${WAVE} uniform float uAmt; varying vec3 vP,vE;
        void main(){ float e=0.12, y0=waterY(vP.xz); vec3 n=normalize(vec3(y0-waterY(vP.xz+vec2(e,0.0)),e*0.55,y0-waterY(vP.xz+vec2(0.0,e))));
          vec3 v=normalize(vE); float nv=max(dot(n,v),0.0), f=0.12+0.88*pow(1.0-nv,3.0); vec3 r=reflect(-v,n);
          vec3 sky=mix(vec3(0.16,0.55,0.62),vec3(0.86,0.99,0.96),smoothstep(0.0,0.75,r.y+0.25*sin(r.x*5.0))); float sp=pow(max(dot(r,normalize(vec3(-0.45,0.55,0.70))),0.0),60.0)+0.6*pow(max(dot(r,normalize(vec3(0.6,0.35,0.7))),0.0),40.0);
          vec3 c=mix(vec3(0.05,0.55,0.62),sky,f)+vec3(1.0,0.95,0.85)*sp; gl_FragColor=vec4(c,clamp(0.34+0.42*f+sp,0.0,0.95)*uAmt); }` });
    const discG = (() => { const NA = 56, NR = 9, p = [0, 0, 0], idx: number[] = []; for (let i = 1; i <= NR; i++) for (let j = 0; j < NA; j++) { const a = (j / NA) * TAU, r = Math.pow(i / NR, 0.8); p.push(Math.sin(a) * r, 0, Math.cos(a) * r); } for (let j = 0; j < NA; j++) idx.push(0, 1 + j, 1 + ((j + 1) % NA)); for (let i = 1; i < NR; i++) for (let j = 0; j < NA; j++) { const q = 1 + (i - 1) * NA + j, s = 1 + (i - 1) * NA + ((j + 1) % NA); idx.push(q, q + NA, s, s, q + NA, s + NA); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(idx); return g; })();
    const top = new THREE.Mesh(discG, topM); top.frustumCulled = false; top.renderOrder = 10; bowl.add(top);

    // --- the goldfish. It looks along +z.
    const fish = new THREE.Group(); bowl.add(fish);
    const shape = (v: V3) => { // from a unit ball to a plump fish
      const z = v.z, back = clamp01(-z), front = clamp01(z), thin = 1 - 0.72 * Math.pow(back, 2.1);
      v.x *= 1.78 * thin * (1 - 0.1 * front); v.y *= (v.y > 0 ? 2.05 : 2.35) * thin * (1 - 0.12 * front * front); v.y += 0.35 * Math.exp(-(((z - 0.45) / 0.3) ** 2)) * clamp01(v.y) + 0.25 * back * back; v.z = z * (z > 0 ? 2.75 : 3.1);
    };
    const gold = C('#ff8c00'), red = C('#ff5200'), cream = C('#fff0cf'), sun = C('#ffb300');
    const bodyG = tint(warp(ball(1, 9), shape), (v) => {
      const k = smooth01((v.y + 1.5) / 3.0), c = cream.clone().lerp(sun, smooth01(k * 2.4)).lerp(gold, smooth01(k * 2 - 0.55)).lerp(red, smooth01(k * 2.2 - 1.25));
      const patch1 = smooth01(noise3(v.x * 0.55 + 3.3, v.y * 0.6, v.z * 0.55 + 1.7) * 3 - 0.9); return c.lerp(sun, patch1 * 0.9);
    });
    const fishM = patch(mat.plastic('#ffffff', { vertexColors: true, roughness: 0.3, envMapIntensity: 1.1, emissive: '#ff7a00', emissiveIntensity: 0.12, transparent: true }), 'orbitfish', (s) => {
      s.vertexShader = 'varying vec3 vPo;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvPo=position;');
      s.fragmentShader = 'varying vec3 vPo;\n' + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        float scaly=smoothstep(1.0,0.2,vPo.z)*smoothstep(-2.9,-2.2,vPo.z)*step(abs(vPo.x),1.95)*smoothstep(-1.7,-0.9,vPo.y); vec2 sq=vec2(vPo.z*2.1,vPo.y*2.1); float sr=floor(sq.x); sq.y+=0.5*mod(sr,2.0);
        float sl=1e3; for(int i=0;i<2;i++){ float col=sr+float(i); vec2 c=vec2(fract(sq.x)-float(i),fract(sq.y+0.5*float(i))-0.5); float d=length(c*vec2(0.82,1.0)); if(d<0.62) sl=min(sl,d+float(1-i)*0.0); }
        float arc=smoothstep(0.44,0.58,sl)*step(sl,5.0); diffuseColor.rgb*=1.0-arc*vec3(0.30,0.55,0.6)*scaly; diffuseColor.rgb+=vec3(0.30,0.20,0.02)*smoothstep(0.5,0.0,sl)*0.5*scaly;`);
    });
    const EYE = (s: number) => V(s * 1.22, 0.72, 1.62), ER = 0.86;
    const fishBody = new THREE.Mesh(join([bodyG,
      ...[-1, 1].map((s) => { const e = EYE(s); return tint(put(orb(ER, 18, 14), e.x, e.y, e.z), '#ffffff'); }),
      ...[-1, 1].map((s) => tint(put(orb(0.42, 10, 8), s * 1.35, -0.55, 1.7, 0, 0, 0, [0.5, 0.8, 1]), '#ff9d7a')),
      // its own little antenna, in brass like the big one
      tint(put(tube([V(0, 2.2, 0.6), V(0.05, 3.0, 0.5), V(-0.02, 3.6, 0.75)], () => 0.075, 12, 6)), '#e8ac48'), tint(put(orb(0.3, 10, 8), -0.02, 3.8, 0.8), '#7ff5e4'), tint(put(orb(0.34, 12, 8), 0, 2.28, 0.62, 0, 0, 0, [1.4, 0.5, 1.4]), '#e8ac48'),
    ]), fishM);
    fishBody.renderOrder = 13; fish.add(fishBody); // drawn after the water's side, or the fish would drown in teal
    // fins: uv.x = how far a point swings, uv.y = its phase
    const uSwim = { value: 0 }, uFlap = { value: 0.3 };
    const fin = (nu: number, nv: number, at: (u: number, k: number, o: V3) => void, sw: (u: number, k: number) => number, ph: number) => {
      const p: number[] = [], w: number[] = [], c: number[] = [], idx: number[] = [], o = V(), q = C('#fff');
      for (let i = 0; i <= nv; i++) for (let j = 0; j <= nu; j++) { const u = (j / nu) * 2 - 1, k = i / nv; at(u, k, o); p.push(o.x, o.y, o.z); w.push(sw(u, k), ph + k * 1.6); q.copy(gold).lerp(red, 0.35 * (1 - k)).lerp(sun, smooth01(k * 1.3 - 0.35)).lerp(cream, smooth01(k * 2.4 - 1.5) * 0.8).multiplyScalar(0.86 + 0.14 * Math.cos(j * Math.PI)); c.push(q.r, q.g, q.b); }
      for (let i = 0; i < nv; i++) for (let j = 0; j < nu; j++) { const a = i * (nu + 1) + j, b = a + nu + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(w, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
    };
    const tail = (s: number) => fin(16, 8, (u, k, o) => { const a = u * 0.98, L = (2.7 + 1.6 * Math.pow(Math.abs(u), 0.9) - 0.5 * Math.pow(Math.abs(u), 6)) * k; o.set(s * (0.12 + k * 1.0) + Math.sin(u * 10) * 0.3 * k * k, 0.3 + Math.sin(a) * L * 1.02, -2.75 - Math.cos(a) * L * 0.95); }, (_u, k) => k * k * 1.5, 0);
    const finList = [tail(-1), tail(1),
      fin(12, 5, (u, k, o) => { const z = 0.75 - (u + 1) * 1.35; o.set(0, 1.75 - Math.pow(Math.max(0, (u + 0.1)), 2) * 0.55 + k * (1.9 - 0.9 * (u + 1) * 0.5 + 0.18 * Math.sin(u * 11)), z - k * 1.0); }, (_u, k) => k * 0.5, 1.2),
      ...[-1, 1].map((s) => fin(8, 5, (u, k, o) => { const a = u * 0.6 - 0.45, L = 2.2 * k * (1 - 0.18 * u * u); o.set(s * (1.45 + k * 1.15), -0.75 + Math.sin(a) * L, 0.55 - Math.cos(a) * L * 0.75); }, (_u, k) => k * 0.9 * s, 3)),
      ...[-1, 1].map((s) => fin(6, 4, (u, k, o) => { o.set(s * (0.5 + 0.35 * k), -1.9 - k * 1.25, -0.4 + u * 0.5 * (1 - 0.3 * k) - k * 0.9); }, (_u, k) => k * 0.5, 4))];
    const finG = (() => { const g = join(finList), n = g.attributes.position.count, w = new Float32Array(n * 2); let o = 0; for (const f of finList) { w.set(f.attributes.uv.array as Float32Array, o); o += f.attributes.uv.array.length; } g.setAttribute('aSwing', new THREE.BufferAttribute(w, 2)); return g; })();
    const finM = patch(mat.std({ vertexColors: true, side: THREE.DoubleSide, transparent: true, opacity: 0.9, roughness: 0.4, emissive: '#ff5a10', emissiveIntensity: 0.22 }), 'orbitfin', (s) => {
      s.uniforms.uSwim = uSwim; s.uniforms.uFlap = uFlap;
      s.vertexShader = 'attribute vec2 aSwing; uniform float uSwim,uFlap;\n' + s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed=position; float sw=sin(uSwim-aSwing.y*1.4); transformed.x+=aSwing.x*sw*uFlap; transformed.y+=abs(aSwing.x)*0.25*sin(uSwim*0.7-aSwing.y*2.0+position.z)*uFlap;');
    });
    const fins = new THREE.Mesh(finG, finM); fins.renderOrder = 13; fins.frustumCulled = false; fish.add(fins);
    const lipG = join([tint(warp(new THREE.TorusGeometry(0.5, 0.24, 10, 22), (v) => { v.z += 0.12 - Math.abs(v.x) * 0.25; }), '#ff6f4d'), tint(put(orb(0.48, 14, 8), 0, 0, -0.05, 0, 0, 0, [1, 1, 0.25]), '#4a0d18')]);
    const lips = new THREE.Mesh(lipG, fishM); lips.position.set(0, -0.28, 2.72); lips.renderOrder = 13; fish.add(lips);
    const capOf = (r: number, th: number, c: string, z = 0) => tint(put(new THREE.SphereGeometry(r, 20, 5, 0, TAU, 0, th), 0, 0, z, Math.PI / 2, 0, 0), c);
    const pupil = new THREE.InstancedMesh(join([capOf(ER * 1.015, 0.72, '#2a8f8a'), capOf(ER * 1.03, 0.56, '#0d0b14'), tint(put(orb(0.17, 8, 6), -0.24, 0.3, ER * 0.93, 0, 0, 0, [1, 1, 0.5]), '#ffffff'), tint(put(orb(0.09, 6, 5), 0.2, -0.22, ER * 0.98, 0, 0, 0, [1, 1, 0.5]), '#ffffff')]), mat.std({ vertexColors: true, roughness: 0.1, emissive: '#ffffff', emissiveIntensity: 0.015, transparent: true }), 2); pupil.renderOrder = 13; pupil.frustumCulled = false; fish.add(pupil);
    const lid = new THREE.InstancedMesh(tint(new THREE.SphereGeometry(ER * 1.1, 18, 8, 0, TAU, 0, Math.PI / 2), '#ff7a1c'), fishM, 2); lid.renderOrder = 13; lid.frustumCulled = false; fish.add(lid);

    // --- the solar system: six rigid parts in one draw call, their patterns drawn per pixel
    const cube = (() => {
      const g = new THREE.BoxGeometry(3, 3, 3, 12, 12, 12), p = g.attributes.position, n = g.attributes.normal, a = V(), b = V(), pits = Array.from({ length: 11 }, () => { const v = V(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1); const m = Math.max(Math.abs(v.x), Math.abs(v.y), Math.abs(v.z)); return { c: v.multiplyScalar(1.5 / m), r: 0.28 + rnd() * 0.4 }; });
      const col = new Float32Array(p.count * 3), base = C('#b98cff'), low = C('#5b3aa8'), hi = C('#e3ccff'), q = C('#fff');
      for (let i = 0; i < p.count; i++) { a.fromBufferAttribute(p, i); b.copy(a).clampScalar(-1.18, 1.18); a.sub(b); if (a.lengthSq() < 1e-6) a.fromBufferAttribute(n, i); a.normalize(); n.setXYZ(i, a.x, a.y, a.z); b.addScaledVector(a, 0.32); let d = 0, rm = 0; for (const c of pits) { const x = b.distanceTo(c.c) / c.r; d = Math.max(d, smooth01(1.15 - x)); rm = Math.max(rm, Math.exp(-(((x - 1.15) / 0.22) ** 2))); } b.addScaledVector(a, -d * 0.2 + rm * 0.05); p.setXYZ(i, b.x, b.y, b.z); q.copy(base).lerp(low, d * 0.75).lerp(hi, rm * 0.7); col.set([q.r, q.g, q.b], i * 3); }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g;
    })();
    const sprinkle = Array.from({ length: 24 }, (_, i) => { const a = (i / 24) * TAU + rnd() * 0.2, b = 0.55 + rnd() * 1.7, r = 1.62 + Math.cos(b) * 0.86, g = new THREE.CapsuleGeometry(0.075, 0.26, 2, 5); return tint(put(g, Math.cos(a) * r, Math.sin(a) * r, Math.sin(b) * 0.86, rnd() * 3, rnd() * 3, rnd() * 3), ['#ffffff', '#ffd34a', '#4fe0d0', '#ff5d3a', '#7a6bff'][i % 5]); });
    const tin = '#d3dae0', sat: [Geo, number][] = [
      [tint(lathe([[0.001, -1.55], [1.05, -1.5], [1.2, -1.3], [1.12, -1.15], [1.18, 0.95], [1.24, 1.1], [1.1, 1.3], [0.7, 1.7], [0.001, 1.85]], 24, 3), tin), 4],
      ...[-0.75, 0.62].map((y): [Geo, number] => [tint(put(new THREE.TorusGeometry(1.17, 0.09, 6, 26), 0, y, 0, Math.PI / 2), '#e2512f'), 4]),
      ...[-1, 1].map((s): [Geo, number] => [tint(put(orb(0.36, 12, 10), s * 0.44, 0.12, 1.0, 0, 0, 0, [1, 1.1, 0.5]), '#fffbe8'), 4]), ...[-1, 1].map((s): [Geo, number] => [tint(put(orb(0.18, 8, 8), s * 0.44, 0.12, 1.16, 0, 0, 0, [1, 1.1, 0.5]), '#15131c'), 4]),
      [tint(put(tube([V(-0.38, -0.3, 1.1), V(0, -0.5, 1.18), V(0.38, -0.3, 1.1)], () => 0.07, 10, 5)), '#15131c'), 4],
      [tint(put(tube([V(0, 1.7, 0), V(0, 2.5, 0)], () => 0.07, 4, 5)), '#8d98a2'), 4], [tint(put(lathe([[0.001, 0], [0.6, 0.12], [1.05, 0.5], [0.95, 0.5], [0.001, 0.16]], 20, 2), 0, 2.4, 0, 0.5, 0, 0.3), '#f4e7c8'), 4], [tint(put(orb(0.16, 8, 6), 0.15 * -1, 2.95, 0.3), '#ff5a3a'), 4],
      [tint(put(tube([V(1.1, 0.3, 0), V(1.9, 0.35, 0)], () => 0.1, 4, 5)), '#8d98a2'), 4],
      ...[0, 1].map((i): [Geo, number] => [tint(put(new THREE.BoxGeometry(1.15, 1.7, 0.1), 2.55 + i * 1.28, 0.35, 0), i ? '#1d6f86' : '#1a6078'), 4.2]),
      [tint(put(tube([V(0, 0, 0), V(-0.8, 0.25, 0.1), V(-1.55, 0.95, 0.15)], (k) => 0.17 - k * 0.04, 12, 7)), '#aab4bc'), 5], [tint(put(orb(0.42, 12, 8), -1.75, 1.3, 0.18, 0, 0, 0.6, [0.85, 1.1, 0.55]), '#ff8a3d'), 5], ...[-0.55, 0, 0.5].map((a): [Geo, number] => [tint(put(new THREE.CapsuleGeometry(0.13, 0.4, 2, 6), -1.75 + Math.sin(a - 0.25) * -0.55 - 0.1, 1.3 + Math.cos(a) * 0.55, 0.18, 0, 0, a * 0.8 + 0.2), '#ff8a3d'), 5]),
    ];
    const things: [Geo, number][] = [
      [tint(orb(2.0, 34, 24), '#ff7a5c'), 0], [tint(put(new THREE.RingGeometry(2.6, 3.9, 56, 4), 0, 0, 0, Math.PI / 2, 0, 0), '#ffd9a0'), 0.2],
      [tint(orb(1.75, 34, 26), '#ffc545'), 1], [tint(put(orb(0.42, 12, 10), 2.5, 0.8, 0), '#fff2d8'), 1.2],
      [cube, 2], [tint(new THREE.TorusGeometry(1.62, 0.86, 20, 40), '#e0a058'), 3], ...sprinkle.map((g): [Geo, number] => [g, 3.2]), ...sat,
    ];
    const uPart = { value: Array.from({ length: 6 }, () => new THREE.Matrix4().makeScale(0, 0, 0)) };
    const worldM = patch(mat.std({ vertexColors: true, roughness: 0.48, side: THREE.DoubleSide, envMapIntensity: 0.9 }), 'orbitworlds', (s) => {
      s.uniforms.uPart = uPart; s.uniforms.uT = uT;
      s.vertexShader = 'attribute float aId; uniform mat4 uPart[6]; varying vec3 vPo; varying float vId;\n' + s.vertexShader
        .replace('#include <beginnormal_vertex>', 'mat4 part=uPart[int(aId+0.3)]; vec3 objectNormal=mat3(part)*normal; float onl=length(objectNormal); objectNormal=onl>0.0?objectNormal/onl:normal;')
        .replace('#include <begin_vertex>', 'vec3 transformed=(part*vec4(position,1.0)).xyz; vPo=position; vId=aId;');
      s.fragmentShader = 'uniform float uT; varying vec3 vPo; varying float vId;\n' + s.fragmentShader
        .replace('#include <color_fragment>', `#include <color_fragment>
        #define IS(x) (abs(vId-(x))<0.05)
        if(IS(0.0)){ float pr=length(vPo.xz)*0.5, y=vPo.y+pr*(0.16*sin(atan(vPo.z,vPo.x)*3.0+vPo.y*2.0)+0.07*sin(atan(vPo.z,vPo.x)*7.0)); float b=sin(y*4.6); diffuseColor.rgb=mix(diffuseColor.rgb,pow(vec3(1.0,0.87,0.70),vec3(2.2)),smoothstep(0.25,0.4,b)); diffuseColor.rgb=mix(diffuseColor.rgb,pow(vec3(0.80,0.24,0.24),vec3(2.2)),smoothstep(-0.55,-0.75,b)); float sp=length((vPo.xy-vec2(0.75,-0.5))*vec2(0.75,1.3)); if(vPo.z>0.0) diffuseColor.rgb=mix(diffuseColor.rgb,pow(vec3(1.0,0.95,0.85),vec3(2.2)),smoothstep(0.42,0.36,sp)); }
        if(IS(0.2)){ float r=length(vPo.xz); float g=smoothstep(3.08,3.12,r)*smoothstep(3.30,3.26,r); if(g>0.5) discard; diffuseColor.rgb=mix(pow(vec3(0.10,0.66,0.66),vec3(2.2)),pow(vec3(1.0,0.90,0.68),vec3(2.2)),smoothstep(3.0,3.4,r))*(0.82+0.18*sin(r*34.0)); }
        if(IS(1.0)){ float y=vPo.y+vPo.x*0.35; float b=floor((y+2.4)*1.9+0.10*sin(atan(vPo.z,vPo.x)*5.0)); float m=mod(b,3.0); diffuseColor.rgb=m<0.5?pow(vec3(0.07,0.55,0.58),vec3(2.2)):m<1.5?pow(vec3(1.0,0.93,0.78),vec3(2.2)):diffuseColor.rgb; }
        if(IS(3.0)){ float a=atan(vPo.y,vPo.x); float g=vPo.z+0.10*sin(a*5.0)+0.07*sin(a*8.0+1.0); diffuseColor.rgb*=0.85+0.15*sin(a*40.0)*sin(vPo.z*20.0); diffuseColor.rgb=mix(diffuseColor.rgb,pow(vec3(1.0,0.46,0.62),vec3(2.2)),smoothstep(-0.02,0.02,g)); }
        if(IS(4.2)){ vec2 g=abs(fract(vPo.xy*vec2(2.7,2.4))-0.5); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(0.75,0.9,0.9),smoothstep(0.42,0.47,max(g.x,g.y))*0.7); }`)
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nif(IS(4.0)&&diffuseColor.b>0.5&&diffuseColor.r<0.85){ metalnessFactor=0.85; roughnessFactor=0.3; } if(IS(3.0)) roughnessFactor=vPo.z>0.0?0.18:0.8;')
        .replace('#include <opaque_fragment>', `float wf=pow(1.0-abs(dot(normalize(vViewPosition),normal)),2.4); outgoingLight+=mix(vec3(0.20,0.75,0.80),vec3(1.0,0.62,0.30),smoothstep(-0.6,0.6,normal.x))*wf*0.55;\n#include <opaque_fragment>`);
    });
    const worlds = new THREE.Mesh(join(things.map((x) => x[0]), things.map((x) => x[1])), worldM); worlds.frustumCulled = false; air.add(worlds);
    // ways round the helmet: low in front and high behind, or over the top, so that nobody crosses the face
    const ways = [
      { c: V(0, 0, 0), a: V(21.2, 4.5, 0), b: V(0, -18.5, 12), w: 0.42, p: 0.6, s: 1.0, col: C('#ffb08a') },
      { c: V(0, 0, 0), a: V(20.6, -6, 0), b: V(0, -21, 12), w: -0.55, p: 2.5, s: 0.95, col: C('#ffe08a') },
      { c: V(0, 8.5, 0), a: V(19.6, 5.5, 0), b: V(0, 10.5, 11), w: 0.36, p: 3.6, s: 0.95, col: C('#d9b8ff') },
      { c: V(0, 21.4, 0), a: V(9.6, 1.6, 0), b: V(0, -2.2, 8.5), w: -0.8, p: 0.4, s: 0.82, col: C('#ffa8c6') },
    ];
    const TN = 20, trailG = new THREE.BufferGeometry(), tp = new Float32Array(ways.length * TN * 6), tc = new Float32Array(ways.length * TN * 8), ti: number[] = [];
    ways.forEach((_, i) => { for (let k = 0; k < TN - 1; k++) { const q = (i * TN + k) * 2; ti.push(q, q + 1, q + 2, q + 2, q + 1, q + 3); } });
    trailG.setAttribute('position', new THREE.BufferAttribute(tp, 3).setUsage(THREE.DynamicDrawUsage)); trailG.setAttribute('color', new THREE.BufferAttribute(tc, 4).setUsage(THREE.DynamicDrawUsage)); trailG.setIndex(ti);
    const trails = new THREE.Mesh(trailG, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })); trails.frustumCulled = false; trails.renderOrder = 1; air.add(trails);

    // --- bubbles, drops and radio waves share one sheet of pictures
    const sheet = canvasTexture(512, 128, (c) => {
      c.fillStyle = 'rgba(255,255,255,0.004)'; c.fillRect(0, 0, 512, 128);
      const g = c.createRadialGradient(64, 64, 20, 64, 64, 56); g.addColorStop(0, 'rgba(210,255,250,0.05)'); g.addColorStop(0.75, 'rgba(210,255,250,0.22)'); g.addColorStop(0.93, 'rgba(240,255,255,0.95)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.beginPath(); c.arc(64, 64, 56, 0, TAU); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.95)'; c.beginPath(); c.ellipse(44, 42, 13, 8, -0.8, 0, TAU); c.fill(); c.beginPath(); c.arc(84, 86, 5, 0, TAU); c.fill();
      c.strokeStyle = 'rgba(255,255,255,0.95)'; c.lineWidth = 5; for (const s of [0, 1]) { c.beginPath(); c.arc(192, 64, 56, s * Math.PI - 0.62, s * Math.PI + 0.62); c.stroke(); } c.lineWidth = 2.5; c.strokeStyle = 'rgba(255,255,255,0.4)'; c.beginPath(); c.arc(192, 64, 56, 0, TAU); c.stroke();
      const d = c.createRadialGradient(314, 58, 2, 320, 64, 34); d.addColorStop(0, '#ffffff'); d.addColorStop(0.5, 'rgba(170,245,240,0.95)'); d.addColorStop(1, 'rgba(120,225,225,0.55)'); c.fillStyle = d; c.beginPath(); c.moveTo(320, 22); c.bezierCurveTo(340, 54, 346, 66, 338, 82); c.arc(320, 80, 20, 0.1, Math.PI - 0.1); c.bezierCurveTo(294, 66, 300, 54, 320, 22); c.fill();
      c.fillStyle = '#ffffff'; c.beginPath(); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, r = i % 2 ? 9 : 50; c.lineTo(448 + Math.sin(a) * r, 64 + Math.cos(a) * r); } c.fill();
    });
    type Bub = Partial<Particle> & { wet?: boolean };
    let waterTop = 0;
    const bubbles = new Particles({ max: 170, map: sheet, cols: 4, fadeIn: 0.1, fadeOut: 0.14, update: (p, dt) => { if ((p as Bub).wet && p.y + p.s0 * 0.3 > waterTop) p.life = Math.min(p.life, p.age + 0.02); if (p.frame === 0 && !(p as Bub).wet && Math.abs(p.x) < 10 && p.z > 0) p.vx += Math.sign(p.x || 1) * dt * 75 * (1 - Math.abs(p.x) / 11); } }); air.add(bubbles.mesh);
    const blow = (b: Bub) => bubbles.emit(b);

    // --- light on the face: ripples from the water below, teal from one side and lamp light from the other
    const uSea = { value: 0 };
    const paint = new FacePaint(`uniform float uSea; vec3 extra(vec3 col, vec3 skin, vec2 uv, vec4 make, vec3 n, float amount){
        float k=smoothstep(0.42,0.04,uv.y); vec2 q=uv*vec2(15.0,13.0);
        float c=sin(q.x*1.3+sin(q.y*1.2+uTime*1.2)*1.6+uTime*0.6)+sin(q.y*1.7+sin(q.x*0.9-uTime)*1.8-uTime*0.8); c=pow(clamp(1.0-abs(c)*0.62,0.0,1.0),2.4);
        float l=0.25+luma(skin); col+=(1.0-clamp(col,0.0,1.0))*vec3(0.25,0.95,0.90)*c*k*0.55*l*uSea*amount; col=mix(col,col*vec3(0.80,1.05,1.05),k*0.4*uSea*amount);
        float e=smoothstep(1.0,0.72,length(uv-0.5)*2.08)*amount*l; vec3 cool=vec3(0.02,0.50,0.62)*smoothstep(0.30,0.95,-n.x), warm=vec3(0.80,0.34,0.12)*smoothstep(0.30,0.95,n.x); col*=1.0-0.25*smoothstep(0.30,0.95,-n.x)*vec3(0.9,0.2,0.1)*e; col+=(1.0-clamp(col,0.0,1.0))*(cool+warm)*e*0.8; return col; }`, { uSea });

    // --- space at the edges of the picture, and the dust of an old film
    const space = new Overlay(`
      vec2 e=abs(uv-0.5)*2.0; float far=smoothstep(uFaceR*1.7,uFaceR*3.3,length(p*vec2(1.0,0.9)-vec2(0.0,0.01)));
      float m=smoothstep(0.58,1.2,length(e*vec2(0.86,0.98)))*far;
      if(m>0.004){
        float n1=noise(p*vec2(5.0,3.6)+vec2(uTime*0.05,-uTime*0.03)), n2=noise(p*12.0+n1*2.5-uTime*0.04), n=n1*0.65+n2*0.35;
        vec3 neb=mix(vec3(0.0,0.42,0.50),vec3(1.0,0.38,0.12),smoothstep(0.40,0.72,n1+0.12*sin(p.x*6.0)));
        col=mix(vec3(0.03,0.04,0.13),neb,smoothstep(0.30,0.85,n)*0.85); a=m*(0.62+0.30*n)*0.92;
        for(int i=0;i<2;i++){ float g=i==0?17.0:33.0; vec2 q=uv*vec2(uAspect,1.0)*g+float(i)*7.3, id=floor(q), f=fract(q)-0.5; float h=hash21(id); if(h>0.52){ vec2 o=(vec2(hash21(id+3.1),hash21(id+7.7))-0.5)*0.7; f-=o; float tw=0.55+0.45*sin(uTime*(1.0+h*3.0)+h*40.0); float s=(i==0?0.05:0.045)*(0.6+h*0.7);
          float b=smoothstep(s,0.0,length(f)); if(i==0) b+=0.8*smoothstep(0.018,0.0,min(abs(f.x),abs(f.y)))*smoothstep(0.34*h,0.0,length(f)); b*=tw; col=mix(col,mix(vec3(0.75,0.98,1.0),vec3(1.0,0.86,0.62),step(0.8,h)),clamp(b,0.0,1.0)); a=max(a,b*smoothstep(0.02,0.35,m)); } } }
      float ft=floor(uTime*11.0); vec2 dq=uv*vec2(uAspect,1.0)*9.0; vec2 di=floor(dq); float dh=hash21(di+ft*1.7);
      if(dh>0.975){ vec2 f=fract(dq)-vec2(hash21(di+ft),hash21(di-ft)); float s=smoothstep(0.05,0.02,length(f*vec2(1.0,1.0+3.0*hash21(di+2.0)))); col=mix(col,vec3(dh>0.988?0.95:0.05),s); a=max(a,s*0.32); }
      float sx=hash21(vec2(floor(uTime*3.0),2.0)); float sc=smoothstep(0.0013,0.0,abs(uv.x-sx-0.002*sin(uv.y*9.0+ft)))*step(0.72,hash21(vec2(floor(uTime*3.0),5.0)))*0.13; col=mix(col,vec3(1.0,0.95,0.85),sc); a=max(a,sc);
      a*=uAmount;`);

    // --- moving
    const v = V(), w = V(), P = V(), S = V(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), qH = new THREE.Quaternion(), mid = V(), NECK = V(0, -12, -4), Z = V(0, 0, 1), PM = new THREE.Matrix4();
    const slX = new Spring(0, 1.15, 0.13), slZ = new Spring(0, 1.35, 0.15), sway = new Wobble(2.6, 0.16, 0.9), open = new Spring(0, 5, 0.6);
    let aside = 1, first = true, calm = LEVEL, lastRoll = 0, lastPitch = 0, wild = 0, fa = -1.0, panic = 0, loop = -1, wet = true, swim = 0, signal = 0, sigT = 0, wave = 0, burst = 0; const lastV = V();
    const splash = (x: number, z: number, n: number, k = 1) => { wild = Math.min(1, wild + 0.35 * k); for (let i = 0; i < n * detail; i++) { const a = Math.random() * TAU, s = (3 + Math.random() * 7) * k; blow({ x: x + Math.cos(a), y: waterTop + 0.3, z: z + Math.sin(a), vx: Math.cos(a) * s, vy: 9 + Math.random() * 13 * k, vz: Math.sin(a) * s, gravity: 55, life: 0.55 + Math.random() * 0.25, s0: 0.5 + Math.random() * 0.7, s1: 0.3, frame: 2 }); } };
    return {
      head, air, paint, overlays: [space],
      grade: { exposure: 0.98, contrast: 1.1, saturation: 1.02, shadows: '#063a46', highlights: '#ffe3c4', toning: 0.24, vignette: 0.62, vignetteColor: '#060818' },
      update(f, dt, t, reveal, beat) {
        const x = f.expr; uT.value = t;
        // the helmet sits on the shoulders and follows the head a little late
        Q.setFromEuler(E.set(f.pitch * 0.4, f.yaw * 0.5, f.roll * 0.8)); if (first) { qH.copy(Q); lastV.copy(f.vel); lastRoll = f.roll; lastPitch = f.pitch; }
        qH.slerp(Q, 1 - Math.exp(-10 * dt)); hull.quaternion.copy(qH); hull.position.copy(v.copy(NECK).applyQuaternion(f.quat)).sub(w.copy(NECK).applyQuaternion(qH));
        mid.copy(MID).applyQuaternion(qH).add(hull.position); bowl.position.copy(mid); uUp.value.set(0, 1, 0).applyQuaternion(qH);
        const k1 = pop(reveal, 0, 0.35, 1.5), k2 = pop(reveal, 0.12, 0.42, 1.3); ring.scale.setScalar(k1); ring.position.y = MID.y - CUT; glass.scale.setScalar(k2); hull.visible = reveal > 0.01; glass.visible = reveal > 0.12;
        sway.step(f, dt); mast.rotation.set(sway.rx, 0, sway.rz + 0.03 * Math.sin(t * 2.2)); mast.scale.setScalar(pop(reveal, 0.4, 0.35, 2)); mast.visible = reveal > 0.4; mast.position.y = MID.y - CUT + (CUT + R) * k2 + 1.3;
        cap.position.y = MID.y - CUT + (CUT + R) * k2; cap.scale.setScalar(Math.min(1, k2)); cap.visible = reveal > 0.12;
        // --- water: gravity keeps it level, every push makes it swing
        slX.kick(-(f.vel.x - lastV.x) * 0.035 + (f.roll - lastRoll) * 5.5); slZ.kick(-(f.vel.z - lastV.z) * 0.03 - (f.pitch - lastPitch) * 3); slX.step(0, dt); slZ.step(0, dt);
        wild = damp(Math.min(1, wild + (Math.abs(f.vel.x - lastV.x) + Math.abs(f.vel.y - lastV.y)) * 0.006 + Math.abs(f.roll - lastRoll) * 1.5), 0, 1.3, dt); lastV.copy(f.vel); lastRoll = f.roll; lastPitch = f.pitch; first = false;
        uSlope.value.set(Math.max(-0.28, Math.min(0.28, slX.x)), Math.max(-0.2, Math.min(0.2, slZ.x))); uWild.value = 0.11 + wild * 0.62 + beat.pulse * 0.05;
        const fill = smooth01((reveal - 0.35) / 0.4); // the calm level never reaches the lips
        mark(f, v, 17).applyQuaternion(f.quat); calm = damp(calm, Math.max(-10.4, Math.min(LEVEL, v.y - mid.y - 0.7)), 5, dt); uLevel.value = lerp(-CUT, calm, fill); bowl.visible = reveal > 0.36; uAmt.value = clamp01((reveal - 0.36) * 6); uSea.value = fill; waterTop = mid.y + uLevel.value;
        const waterAt = (px: number, pz: number) => mid.y + uLevel.value + uSlope.value.x * px + uSlope.value.y * pz;

        // --- the fish swims round the neck, lingers in front, panics when a mouth opens, loops for a smile
        if (f.on.mouthOpen) { panic = 1; wild = Math.min(1, wild + 0.5); burst = 14; } panic = x.mouthOpen > 0.5 ? Math.max(panic, 0.9) : damp(panic, 0, 1.6, dt);
        const front = Math.max(0, Math.cos(fa)), hurry = 1 + panic * 6; fa += dt * (1.45 - 1.2 * front * front * (1 - panic)) * hurry * (reveal > 0.7 ? 1 : 0); if (fa > Math.PI) fa -= TAU;
        if (f.on.smile && loop < 0) { loop = 0; aside = Math.sin(fa) < 0 ? -1 : 1; } if (loop >= 0) { loop += dt / 0.95; if (loop >= 1) loop = -1; }
        const lp = loop < 0 ? 0 : TAU * smooth01(loop), back = Math.max(0, -Math.cos(fa));
        let yaw = fa + Math.PI / 2; yaw -= (yaw - (yaw > Math.PI ? TAU : 0)) * 0.44 * front * (1 - panic * 0.75) * (loop < 0 ? 1 : 0.4);
        const rr = 9.9 + 0.7 * Math.abs(Math.sin(fa)) - Math.sin(lp / 2) * 1.5, fy = lerp(6, 0, clamp01((reveal - 0.7) / 0.22)) - 10.9 + 0.28 * Math.sin(t * 1.9) + 0.2 * Math.sin(beat.pos * Math.PI) + panic * 0.45 * Math.sin(t * 17);
        P.set(Math.sin(fa) * rr, fy, Math.cos(fa) * rr - 0.7 - back * 0.4); const fx = Math.cos(fa), fz = -Math.sin(fa); P.x += fx * Math.sin(lp) * 2.6 + aside * front * Math.sin(lp / 2) * 4.6; P.z += fz * Math.sin(lp) * 2.6; P.y += (1 - Math.cos(lp)) * (2.0 - 1.0 * front) + Math.sin(lp / 2) * 0.9;
        P.y += uSlope.value.x * P.x * 0.6; fish.position.copy(P); const arrive = pop(reveal, 0.68, 0.24, 1.6); fish.visible = reveal > 0.68;
        fish.quaternion.setFromEuler(E.set(-lp + 0.06 * Math.sin(t * 1.9 + 1) + slX.x * fz * 0.5, yaw, Math.sin(swim) * 0.06 + panic * 0.25 * Math.sin(t * 23)));
        const sq = 1 + 0.05 * Math.sin(beat.pos * TAU) * (1 - panic); fish.scale.set(arrive / sq, arrive * sq, arrive); fish.scale.multiplyScalar(1.08);
        const inWater = mid.y + P.y < waterAt(P.x, P.z) - 0.4; if (inWater !== wet) { wet = inWater; if (reveal > 0.72) splash(P.x + mid.x, P.z + mid.z, 9, 0.8); }
        swim += dt * (7 + panic * 24 + (loop >= 0 ? 14 : 0)); uSwim.value = swim; uFlap.value = 0.42 + panic * 0.35;
        const o = clamp01(open.step(Math.max(x.mouthOpen, panic * 0.6), dt)), kiss = x.kiss, talk = 0.16 + 0.10 * Math.sin(t * 3.1); lips.scale.set(1 + x.smile * 0.45 - kiss * 0.25 + o * 0.25, Math.max(0.34, talk + 0.25 + o * 1.35 + kiss * 0.35 - x.smile * 0.15), 1 + kiss * 1.1 + o * 0.3); lips.position.z = 2.66 + kiss * 0.28;
        M.compose(bowl.position, Q.identity(), S.setScalar(1)); // where the camera is, seen from the fish
        w.set(-f.pos.x, -f.pos.y, -f.pos.z).sub(mid).sub(P).applyQuaternion(Q2.copy(fish.quaternion).invert());
        for (let i = 0; i < 2; i++) {
          const s = i ? 1 : -1, e = EYE(s); v.copy(w).sub(e).normalize(); S.set(s * 0.72, 0.02, 0.68); const dot = v.dot(S); if (dot < 0.62) v.addScaledVector(S, (0.62 - dot) * 1.6).normalize();
          if (panic > 0.3) v.add(S.set(Math.sin(t * 19 + i * 2) * 0.35, Math.cos(t * 23 + i) * 0.35, 0).multiplyScalar(panic)).normalize();
          pupil.setMatrixAt(i, PM.compose(e, Q.setFromUnitVectors(Z, v), S.setScalar(1)));
          const shut = Math.max(i ? x.blinkL : x.blinkR, 0); Q.setFromEuler(E.set(lerp(-0.72 - panic * 0.5 + x.browDown * 0.45, 1.5, shut), s * 0.62, s * (0.12 - x.browDown * 0.5))); lid.setMatrixAt(i, PM.compose(e, Q, S.setScalar(1)));
        }
        pupil.instanceMatrix.needsUpdate = lid.instanceMatrix.needsUpdate = true;

        // --- planets and their tails
        for (let i = 0; i < ways.length; i++) {
          const o2 = ways[i], ph = o2.p + t * o2.w + Math.sin(beat.pos * Math.PI) * 0.015, ks = pop(reveal, 0.5 + i * 0.08, 0.26, 2) * o2.s * (1 + beat.pulse * 0.05);
          P.copy(o2.c).addScaledVector(o2.a, Math.cos(ph)).addScaledVector(o2.b, Math.sin(ph)).add(mid);
          if (i === 0) E.set(0.42, t * 0.5, 0.38); else if (i === 1) E.set(0.15, t * 0.8, -0.3); else if (i === 2) E.set(t * 0.55, t * 0.75, 0.4); else E.set(0.35 + 0.3 * Math.sin(t * 0.9), 0.45 * Math.sin(t * 0.7), t * 0.9);
          PM.compose(P, Q.setFromEuler(E), S.setScalar(ks)); uPart.value[i].copy(PM);
          const dir = Math.sign(o2.w), len = 1.15 * clamp01((reveal - 0.6) * 3);
          for (let k = 0; k < TN; k++) {
            const u = k / (TN - 1), a = ph - dir * (0.1 + u * len), ca = Math.cos(a), sa = Math.sin(a), px = o2.c.x + o2.a.x * ca + mid.x, py = o2.c.y + o2.a.y * ca + o2.b.y * sa + mid.y, pz = o2.b.z * sa + mid.z;
            const tx = -o2.a.x * sa, ty = -o2.a.y * sa + o2.b.y * ca, tl = Math.hypot(tx, ty) || 1, wd = 0.62 * o2.s * Math.pow(1 - u, 1.3), q = (i * TN + k) * 6, c = (i * TN + k) * 8;
            tp[q] = px - (ty / tl) * wd; tp[q + 1] = py + (tx / tl) * wd; tp[q + 2] = pz; tp[q + 3] = px + (ty / tl) * wd; tp[q + 4] = py - (tx / tl) * wd; tp[q + 5] = pz;
            const al = 0.75 * (1 - u) * (1 - u) * reveal; for (let z = 0; z < 2; z++) { tc[c + z * 4] = o2.col.r; tc[c + z * 4 + 1] = o2.col.g; tc[c + z * 4 + 2] = o2.col.b; tc[c + z * 4 + 3] = al; }
          }
        }
        trailG.attributes.position.needsUpdate = trailG.attributes.color.needsUpdate = true; trails.visible = reveal > 0.6;
        // the satellite floats at the upper right and waves; a wink makes it wave like mad
        if (f.on.wink) wave = 1; wave = damp(wave, 0, 0.9, dt);
        P.set(13.7 + Math.sin(t * 0.5) * 0.6, 17.2 + Math.sin(t * 0.8) * 1.0, -1).add(mid); E.set(0.1 + 0.08 * Math.sin(t * 0.9), -0.42 + 0.15 * Math.sin(t * 0.6), -0.16 + 0.1 * Math.sin(t * 1.1)); const ss = pop(reveal, 0.74, 0.26, 2) * 1.05;
        uPart.value[4].compose(P, Q.setFromEuler(E), S.setScalar(ss)); M.makeRotationZ(Math.sin(t * (5.5 + wave * 9)) * (0.34 + wave * 0.3) * (0.55 + 0.45 * Math.sin(t * 0.9) + wave) - 0.1); M.setPosition(-1.12, 0.25, 0); uPart.value[5].multiplyMatrices(uPart.value[4], M);

        // --- antenna lamp and radio waves
        if (f.on.browUp) { signal = 5; sigT = 0; } const hot = Math.max(beat.pulse, signal > 0 ? 1 : 0); bulbM.emissiveIntensity = 0.25 + hot * 1.9; halo.scale.setScalar(4 + hot * 5); haloM.opacity = (0.2 + hot * 0.5) * reveal;
        sigT -= dt; if (signal > 0 && sigT <= 0) { signal--; sigT = 0.17; v.set(0, 5.95, 0).applyQuaternion(mast.quaternion).add(mast.position).applyQuaternion(qH).add(hull.position); blow({ x: v.x, y: v.y, z: v.z + 0.5, life: 0.95, s0: 2, s1: 25, frame: 1, r: 0.62, g: 1, b: 0.95, a: 1 }); }
        // --- bubbles
        if (f.on.nod) { slZ.kick(1.6); splash(mid.x + (Math.random() * 16 - 8), mid.z + 9, 10, 1); }
        if (Math.random() < dt * (1.6 + panic * 26)) { v.set(0, 0.2, 3.1).applyQuaternion(fish.quaternion).add(fish.position).add(mid); blow({ x: v.x, y: v.y, z: v.z, vx: Math.random() * 2 - 1, vy: 3 + Math.random() * 3, vz: 0.4, life: 1.6, s0: 0.45 + Math.random() * 0.8, s1: 1, sway: 1.4, gravity: -5, wet: true } as Bub); }
        if (reveal > 0.8 && Math.random() < dt * 7 * detail) { const a = Math.random() * TAU, r = 7 + Math.random() * 5.5; blow({ x: mid.x + Math.sin(a) * r, y: mid.y - CUT + 1.5, z: mid.z + Math.cos(a) * r, vy: 2.5 + Math.random() * 3, life: 3, s0: 0.3 + Math.random() * 0.5, s1: 0.8, sway: 1.2, gravity: -2, wet: true } as Bub); }
        burst -= dt * 20; const flow = x.mouthOpen > 0.3 ? 12 + 26 * x.mouthOpen + (burst > 0 ? 40 : 0) : 0;
        if (flow && reveal > 0.6) { mark(f, v, 13, 14).applyQuaternion(f.quat); w.set(0, -0.1, 1).applyQuaternion(f.quat); }
        bubbles.stream(flow * detail, dt, () => { const s = Math.random() < 0.5 ? -1 : 1, big = Math.random() < 0.2; return { x: v.x + s * (1 + Math.random() * 1.4), y: v.y + (Math.random() - 0.5) * 1.2, z: v.z + 1, vx: w.x * 12 + s * (14 + Math.random() * 14), vy: -2 + Math.random() * 5, vz: w.z * 7, drag: 1.3, gravity: -(16 + Math.random() * 12), life: 1.1 + Math.random() * 0.7, s0: big ? 1.6 + Math.random() : 0.5 + Math.random() * 0.9, s1: big ? 2.8 : 1.3, sway: 3, r: 0.92, g: 1, b: 1 }; });
        bubbles.opacity = reveal; bubbles.update(dt);
      },
      dispose() { sheet.dispose(); },
    };
  },
};
export default def;
