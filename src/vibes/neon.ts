import { THREE, V, mat, patch, lathe, plate, put, tint, taperTube, Particles, FacePaint, Overlay, mark, pop, Spring, Wobble, clamp01, damp, lerp, TAU, type VibeDef } from '../kit/index.ts';

type RGB = [number, number, number];
type Look = 'eyes' | 'happy' | 'hearts' | 'cross' | 'alert' | 'shades' | 'wave' | 'eq' | 'angry' | 'wink';
const COLS = 64, ROWS = 16;
const hyp = (a: number, b: number) => Math.sqrt(a * a + b * b);
const WHITE: RGB = [1, 1, 1], GLOSS: RGB = [0.5, 0.35, 0.45], SHINE: RGB = [0.9, 0.9, 0.9], BLUE: RGB = [0.25, 0.35, 1];
const CYAN: RGB = [0.10, 0.92, 1], PINK: RGB = [1, 0.16, 0.62], AMBER: RGB = [1, 0.62, 0.05], RED: RGB = [1, 0.10, 0.16], SUN: RGB = [1, 0.80, 0.16], MINT: RGB = [0.20, 1, 0.62];

/** Joins geometries as they are, index and all: much quicker than merge(), which welds every vertex. */
function join(list: THREE.BufferGeometry[]) {
  const nv = list.reduce((n, g) => n + g.attributes.position.count, 0), ni = list.reduce((n, g) => n + (g.index?.count ?? g.attributes.position.count), 0), idx = new Uint32Array(ni), out = new THREE.BufferGeometry();
  let v = 0, i = 0; for (const g of list) { const n = g.attributes.position.count, x = g.index; if (x) for (let k = 0; k < x.count; k++) idx[i++] = x.getX(k) + v; else for (let k = 0; k < n; k++) idx[i++] = k + v; v += n; }
  for (const [k, w] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]] as const) { const a = new Float32Array(nv * w); let o = 0; for (const g of list) { a.set(g.attributes[k].array as Float32Array, o); o += g.attributes[k].array.length; } out.setAttribute(k, new THREE.BufferAttribute(a, w)); }
  return out.setIndex(new THREE.BufferAttribute(idx, 1));
}

/** Neon Driver: a chrome visor with dot-matrix eyes that act for you, and headphones with the tail fins of a night cruiser. */
const def: VibeDef = {
  id: 'neon',
  colors: ['#ff2d9b', '#22e6ff'],
  create({ rnd, detail }) {
    const head = new THREE.Group(), air = new THREE.Group();
    const uT = { value: 0 }, uP = { value: 0 }, uOn = { value: 0 }, uBlinkL = { value: 0 }, uBlinkR = { value: 0 }, uBrake = { value: 0 }, uSpill = { value: new THREE.Color(...CYAN) };

    // --- chrome with a sunset in it
    const chrome = patch(mat.metal('#dfe3f2', { roughness: 0.16, envMapIntensity: 1, side: THREE.DoubleSide, vertexColors: true }), 'sunset', (s) => {
      s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
        vec3 R=reflect(-normalize(vViewPosition),normal); float y=R.y+0.10*R.x, h=y-0.02;
        vec3 sky=mix(vec3(1.0,0.42,0.10),vec3(0.95,0.08,0.42),smoothstep(0.02,0.36,h)); sky=mix(sky,vec3(0.24,0.06,0.62),smoothstep(0.34,0.66,h)); sky=mix(sky,vec3(0.10,0.45,0.98),smoothstep(0.66,0.88,h)); sky=mix(sky,vec3(0.85,0.98,1.0),smoothstep(0.88,0.99,h));
        vec3 land=mix(vec3(0.20,0.02,0.24),vec3(0.015,0.01,0.06),smoothstep(0.0,0.45,-h)); land=mix(land,vec3(0.05,0.30,0.48),smoothstep(0.55,1.0,-h));
        vec3 sun=mix(land,sky,smoothstep(-0.012,0.012,h))+vec3(1.0,0.75,0.45)*exp(-abs(h)*42.0)*0.8;
        outgoingLight=(outgoingLight*0.32+sun*0.72)*vColor.rgb;
        #include <opaque_fragment>`);
    });
    const white = '#ffffff', gun = '#4a4668';

    // --- the visor: a band around the eyes, cut free above the nose
    const FM = 1.27, Y0 = 0.05, Y1 = 6.35;
    const vis = (u: number, y: number, grow = 0, out = V()) => { const a = u * FM; return out.set(Math.sin(a) * (9.5 + grow), y + 0.25 * u * u, -2.1 + Math.cos(a) * (10.2 + grow)); };
    const top = (u: number) => Y1 - 0.25 + 0.25 * Math.cos(u * 3) - 1.25 * Math.pow(Math.abs(u), 3), bot = (u: number) => Y0 + 1.05 * Math.exp(-((u / 0.13) ** 2)) + 1.25 * Math.pow(Math.abs(u), 2.4);
    const band = (nu: number, nv: number, at: (u: number, k: number, o: THREE.Vector3) => void, uvs?: (u: number, k: number) => [number, number]) => {
      const pos: number[] = [], uv: number[] = [], idx: number[] = [], v = V();
      for (let i = 0; i <= nv; i++) for (let j = 0; j <= nu; j++) { const u = (j / nu) * 2 - 1, k = i / nv; at(u, k, v); pos.push(v.x, v.y, v.z); uv.push(...(uvs ? uvs(u, k) : [j / nu, k] as [number, number])); }
      for (let i = 0; i < nv; i++) for (let j = 0; j < nu; j++) { const p = i * (nu + 1) + j, q = p + nu + 1; idx.push(p, p + 1, q, q, p + 1, q + 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
    };
    const visor = new THREE.Group();
    const screenG = band(72, 8, (u, k, o) => { const y = lerp(bot(u), top(u), k); vis(u, y, 0.42 * Math.sin(k * Math.PI), o); }, (u, k) => [(u + 1) / 2, (lerp(bot(u), top(u), k) - Y0) / (Y1 - Y0)]);
    const led = new Uint8Array(COLS * ROWS * 4), ledT = new THREE.DataTexture(led, COLS, ROWS, THREE.RGBAFormat); ledT.minFilter = ledT.magFilter = THREE.LinearFilter; ledT.needsUpdate = true;
    const screenM = patch(mat.std({ color: '#07060f', roughness: 0.14, metalness: 0.1, envMapIntensity: 0.55, toneMapped: false, defines: { USE_UV: '' } } as any), 'led', (s) => {
      Object.assign(s.uniforms, { uLed: { value: ledT }, uT });
      s.fragmentShader = 'uniform sampler2D uLed; uniform float uT;\n' + s.fragmentShader.replace('#include <opaque_fragment>', `
        vec2 g=vUv*vec2(${COLS}.0,${ROWS}.0), id=floor(g)+0.5, f=g-id; float fw=max(fwidth(g.x),fwidth(g.y));
        vec3 on=texture2D(uLed,id/vec2(${COLS}.0,${ROWS}.0)).rgb, halo=texture2D(uLed,vUv).rgb; on*=on; halo*=halo;
        vec2 q=abs(f); float d=length(max(q-0.16,0.0))-0.20; float dotm=smoothstep(0.06+fw*0.6,-0.04-fw*0.6,d); dotm=mix(dotm,0.62,smoothstep(0.45,1.0,fw));
        float core=smoothstep(0.30,0.0,length(f)); float e=max(on.r,max(on.g,on.b));
        outgoingLight=outgoingLight*0.75+vec3(0.030,0.026,0.055)*dotm+on*dotm*1.25+vec3(1.0)*core*e*e*0.30*dotm+halo*0.20;
        outgoingLight*=1.0-0.05*step(0.5,fract(vUv.y*16.0-uT*1.3));
        #include <opaque_fragment>`);
    });
    visor.add(new THREE.Mesh(screenG, screenM));
    // frame: a fat chrome lip all round, a hood above it like the brow of a dashboard, vents at the temples
    const ring = (grow: number, dy: number) => { const p: THREE.Vector3[] = []; for (let i = 0; i <= 44; i++) { const u = 1 - (i / 44) * 2; p.push(vis(u, top(u) + dy, grow)); } for (let i = 1; i < 8; i++) p.push(vis(-1.0 - 0.012 * Math.sin((i / 8) * Math.PI), lerp(top(-1) + dy, bot(-1) - dy, i / 8), grow)); for (let i = 0; i <= 60; i++) { const u = -1 + (i / 60) * 2; p.push(vis(u, bot(u) - dy, grow)); } for (let i = 1; i < 8; i++) p.push(vis(1.0 + 0.012 * Math.sin((i / 8) * Math.PI), lerp(bot(1) - dy, top(1) + dy, i / 8), grow)); p.push(p[0].clone()); return p; };
    const parts: THREE.BufferGeometry[] = [tint(taperTube(ring(0.12, 0.05), () => 0.44, 230, 10), white)];
    const hood = band(64, 7, (u, k, o) => { const w = Math.pow(1 - u * u * 0.92, 0.6), a = k * Math.PI; vis(u, top(u) + 0.35 + 1.15 * w * Math.sin(a * 0.5), 0.35 + 1.25 * w * Math.sin(a) * (1 - 0.25 * k) - 1.5 * k * k, o); });
    parts.push(tint(hood, white));
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const u = s * (0.80 + i * 0.055), y = (top(u) + bot(u)) / 2, p = vis(u, y, 0.62), a = u * FM; parts.push(tint(put(new THREE.CapsuleGeometry(0.17, 2.1 - i * 0.25, 3, 8), p.x, p.y, p.z, 0, a, s * 0.32), white)); }
    // arms to the ear cups
    for (const s of [-1, 1]) parts.push(tint(taperTube([vis(s * 0.99, 3.4, 0), V(s * 9.9, 3.1, -0.4), V(s * 10.0, 2.4, -2.6)], () => 0.85, 14, 10, 0.4), gun));

    // --- headphones: cups with a turbine cap, a wide band, tail fins with bullet lamps
    const cupAt = (s: number, x: number, y: number, z: number) => V(s * (9.2 + x), 1.2 + y, -3.4 + z);
    for (const s of [-1, 1]) {
      const g = lathe([[3.4, -0.2], [4.1, 0.2], [4.25, 1.1], [3.9, 1.9], [3.1, 2.2], [2.9, 1.95], [1.9, 2.1], [1.2, 2.75], [0.01, 2.95]], 40, 4); // axis y -> outwards
      parts.push(tint(put(g, s * 9.0, 1.2, -3.4, 0, 0, -s * Math.PI / 2), (v, n) => new THREE.Color(Math.abs(n.x) > 0.93 && Math.abs(v.x) < 11.4 ? gun : white)));
      for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; parts.push(tint(put(new THREE.BoxGeometry(0.5, 1.35, 0.2), s * 11.05, 1.2 + Math.cos(a) * 2.35, -3.4 + Math.sin(a) * 2.35, -a + 0.5, 0, 0), white)); }
    }
    const bandP = (k: number, w: number, r = 0) => { const a = (k - 0.5) * Math.PI * 1.08; return V(Math.sin(a) * (10.3 + r), 3.2 + Math.cos(a) * (12.9 + r), -3.4 + w); };
    parts.push(tint(band(60, 6, (u, k, o) => { const c = Math.cos((k - 0.5) * Math.PI), wd = 1.5 + 0.5 * Math.cos(u * 1.5); o.copy(bandP((u + 1) / 2, (k - 0.5) * -2 * wd, 0.55 * c)); }), white));
    parts.push(tint(band(60, 2, (u, k, o) => { const wd = 1.4 + 0.5 * Math.cos(u * 1.5); o.copy(bandP((u + 1) / 2, (k - 0.5) * -2 * wd, -0.35)); }), gun));
    // fins: swept wings that lean back from the cups; the shape is drawn facing the camera, then swung backwards
    const finCurve = (s: THREE.Shape) => { s.moveTo(-0.6, -2.0); s.bezierCurveTo(2.2, -2.3, 4.6, -1.7, 6.5, -0.2); s.bezierCurveTo(7.1, 1.2, 6.9, 2.6, 7.6, 4.0); s.bezierCurveTo(8.0, 5.2, 8.9, 6.6, 10.3, 8.4); s.quadraticCurveTo(10.5, 9.1, 9.6, 8.9); s.bezierCurveTo(7.0, 7.7, 4.4, 5.7, 2.2, 3.9); s.bezierCurveTo(1.3, 3.1, 0.2, 2.7, -0.8, 2.6); s.closePath(); };
    const finM = (s: number) => new THREE.Matrix4().compose(V(s * 10.6, 1.4, -4.2), new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.10, s * 0.50, 0)), V(s, 1, 1));
    const flipG = (g: THREE.BufferGeometry) => { const i = g.index; if (i) for (let k = 0; k < i.count; k += 3) { const a = i.getX(k); i.setX(k, i.getX(k + 2)); i.setX(k + 2, a); } else for (const n of ['position', 'normal', 'uv']) { const a = g.attributes[n] as THREE.BufferAttribute; for (let k = 0; k < a.count; k += 3) for (let c = 0; c < a.itemSize; c++) { const t = a.array[k * a.itemSize + c]; a.array[k * a.itemSize + c] = a.array[(k + 2) * a.itemSize + c]; a.array[(k + 2) * a.itemSize + c] = t; } } return g; };
    const finShape = plate(finCurve, 0.7, 0.42, 14, 4), hot = new THREE.Color('#ff1f8f'), deep = new THREE.Color('#5a1cff');
    for (const s of [-1, 1]) { const g = finShape.clone(); tint(g, (v) => hot.clone().lerp(deep, clamp01(1 - (v.y + 1.5) / 10)).lerp(new THREE.Color(white), 0.18)); g.applyMatrix4(finM(s)); if (s < 0) flipG(g); parts.push(g);
      for (const [x, y, q] of [[6.9, 4.35, 1.0], [5.75, 1.15, 1.15]]) { const h = new THREE.TorusGeometry(q * 1.12, 0.24, 8, 22); h.translate(x - 0.35, y - 0.1, 0.72); parts.push(tint(h.applyMatrix4(finM(s)), white)); }
    }
    const chromeMesh = new THREE.Mesh(join(parts), chrome);

    // --- neon tubes: bright core and a soft shell of light, each one mesh; uv.y runs along the tube
    const tubes: { p: THREE.Vector3[]; c: THREE.ColorRepresentation; r: number; n: number }[] = [];
    const under: THREE.Vector3[] = []; for (let i = 0; i <= 40; i++) { const u = -0.97 + (i / 40) * 1.94; under.push(vis(u, bot(u) - 0.72, 0.30)); }
    tubes.push({ p: under, c: '#ff2d9b', r: 0.17, n: 70 });
    for (const w of [-1, 1]) { const p: THREE.Vector3[] = []; for (let i = 0; i <= 26; i++) p.push(bandP(0.035 + (i / 26) * 0.93, w * 1.15, 0.62)); tubes.push({ p, c: w < 0 ? '#ff2d9b' : '#19dcff', r: 0.2, n: 56 }); }
    for (const s of [-1, 1]) {
      const p: THREE.Vector3[] = []; for (let i = 0; i <= 28; i++) { const a = (i / 28) * TAU; p.push(cupAt(s, 2.05, Math.cos(a) * 3.55, Math.sin(a) * 3.55)); } tubes.push({ p, c: '#19dcff', r: 0.22, n: 44 });
      const c = new THREE.Shape(); finCurve(c); const M = finM(s);
      tubes.push({ p: c.getPoints(10).slice(1, 31).filter((_, i) => i % 2 === 0).map((q) => { const k = 0.80; return V(3.9 + (q.x - 3.9) * k, 1.7 + (q.y - 1.7) * k, 0.92).applyMatrix4(M); }), c: '#8ff6ff', r: 0.16, n: 46 });
    }
    const lit = (c: THREE.ColorRepresentation) => { const q = new THREE.Color(c).convertLinearToSRGB(); return q; };
    const neonShader = (shell: boolean) => new THREE.ShaderMaterial({
      uniforms: { uT, uP, uOn }, vertexColors: true, transparent: shell, depthWrite: !shell, toneMapped: false, blending: shell ? THREE.AdditiveBlending : THREE.NormalBlending,
      vertexShader: 'varying vec3 vC,vN,vP; varying float vK; void main(){ vC=color; vK=uv.y; vec4 m=modelViewMatrix*vec4(position,1.0); vP=m.xyz; vN=normalize(normalMatrix*normal); gl_Position=projectionMatrix*m; }',
      fragmentShader: `uniform float uT,uP,uOn; varying vec3 vC,vN,vP; varying float vK;
        void main(){ float d=abs(dot(normalize(vN),normalize(-vP))); float run=pow(0.5+0.5*cos((vK-uT*0.62)*6.2832),10.0); float g=uOn*(0.80+0.30*uP+0.55*run); float fl=step(0.02,uOn);
          ${shell ? 'gl_FragColor=vec4(vC*pow(d,2.6)*0.34*g,1.0);' : 'vec3 c=mix(vC,vec3(1.0),smoothstep(0.45,1.0,d)*0.70); gl_FragColor=vec4(mix(vC*0.16+0.05,c*(0.70+0.40*g),clamp(g,0.0,1.0)*fl),1.0);'} }`,
    });
    const neon = new THREE.Mesh(join(tubes.map((t) => tint(taperTube(t.p, () => t.r, t.n, 8), lit(t.c)))), neonShader(false));
    const glow = new THREE.Mesh(join(tubes.map((t) => tint(taperTube(t.p, () => t.r * 5.6, Math.round(t.n * 0.7), 10), lit(t.c)))), neonShader(true)); glow.renderOrder = 30;

    // --- lamps: amber turn signals at the fin tips, red brake lights below them
    const bullets: THREE.BufferGeometry[] = [];
    for (const s of [-1, 1]) for (const [k, x, y, r] of [[0, 6.9, 4.35, 1.0], [1, 5.75, 1.15, 1.15]] as const) {
      const g = lathe([[r * 0.95, 0], [r, 0.35], [r * 0.82, 0.95], [r * 0.4, 1.45], [0.01, 1.6]], 18, 3); g.rotateX(Math.PI / 2); g.translate(x - 0.35, y - 0.1, 0.55); g.applyMatrix4(finM(s)); if (s < 0) flipG(g);
      tint(g, new THREE.Color(k ? 1 : s > 0 ? 0.2 : 0.5, 0, 0)); bullets.push(g);
    }
    const lampM = new THREE.ShaderMaterial({
      uniforms: { uL: uBlinkL, uR: uBlinkR, uBrake }, vertexColors: true, toneMapped: false,
      vertexShader: 'varying float vK; varying vec3 vN,vP; void main(){ vK=color.r; vec4 m=modelViewMatrix*vec4(position,1.0); vP=m.xyz; vN=normalize(normalMatrix*normal); gl_Position=projectionMatrix*m; }',
      fragmentShader: `uniform float uL,uR,uBrake; varying float vK; varying vec3 vN,vP;
        void main(){ vec3 n=normalize(vN), e=normalize(-vP); float d=max(dot(n,e),0.0); float on=vK>0.8?uBrake:vK>0.35?uR:uL; vec3 c=vK>0.8?vec3(1.0,0.05,0.10):vec3(1.0,0.48,0.02);
          vec3 h=normalize(e+vec3(0.3,0.9,0.4)); float sp=pow(max(dot(n,h),0.0),60.0); gl_FragColor=vec4(c*(0.34+0.34*d)+on*(c*0.9+vec3(1.0,0.75,0.5)*pow(d,2.0)*0.75)+sp*0.7+pow(1.0-d,3.0)*0.18*c,1.0); }`,
    });
    const flareM = (c: string) => new THREE.SpriteMaterial({ color: c, map: flareT(), blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    const mAmbL = flareM('#ff9a1a'), mAmbR = flareM('#ff9a1a'), mRed = flareM('#ff2038');
    const flares = ([[1, mAmbL, 6.9, 4.35], [-1, mAmbR, 6.9, 4.35], [1, mRed, 5.75, 1.15], [-1, mRed, 5.75, 1.15]] as const).map(([s, m, x, y]) => { const q = new THREE.Sprite(m); q.position.copy(V(x - 0.3, y, 2.4).applyMatrix4(finM(s))); q.renderOrder = 31; return q; });

    const phones = new THREE.Group(); phones.add(chromeMesh, neon, glow, new THREE.Mesh(join(bullets), lampM), ...flares);
    head.add(visor, phones);

    // --- sparks from the exhaust: small squares of light that drift up beside the head
    const bits = new Particles({ max: Math.round(70 * detail), map: squareT(), blending: 'add', fadeIn: 0.1, fadeOut: 0.5 }); air.add(bits.mesh);

    // --- skin: magenta light from one side, cyan from the other, the screen's own light on the nose and cheeks
    const paint = new FacePaint(`uniform vec3 uSpill; uniform float uEyeY;
      vec3 extra(vec3 col, vec3 skin, vec2 uv, vec4 make, vec3 n, float amount){ float l=luma(skin), k=0.18+0.9*l;
        vec3 lt=(vec3(1.0,0.08,0.50)*smoothstep(0.10,0.95,-n.x)+vec3(0.05,0.62,1.0)*smoothstep(0.10,0.95,n.x))*0.95;
        float s=smoothstep(uEyeY-0.27,uEyeY-0.02,uv.y); lt+=uSpill*s*s*(0.62+0.25*uBeat); amount*=smoothstep(1.0,0.72,length((uv-0.5)*vec2(2.0,2.05)));
        return col*(1.0-0.22*amount*smoothstep(0.35,0.8,l))+(col*lt*1.15+lt*k*0.22)*amount*(1.0-0.45*l); }`, { uSpill, uEyeY: { value: 0.6 } });
    const eyeY = 1 - (paint.at(33)[1] + paint.at(263)[1]) / 2048; paint.material.uniforms.uEyeY.value = eyeY;
        const m = paint.make;
    for (const [i, s] of [[425, 1], [205, -1]] as const) { // two strokes of light paint on each cheek
      const [x, y] = paint.at(i);
      for (const [dy, len, c] of [[-6, 74, '#19e6ff'], [22, 52, '#ff3aa6']] as const) for (const [ctx, st, w, bl] of [[m, c, 8, 0.5], [paint.fx, 'rgb(0,0,255)', 14, 2]] as const) {
        ctx.save(); ctx.filter = `blur(${bl}px)`; ctx.strokeStyle = st; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x + s * 8, y + dy + 10); ctx.lineTo(x + s * (8 + len), y + dy - len * 0.42); ctx.stroke(); ctx.restore();
      }
    }

    // --- the night: rain of light, road grid, scan lines, laser sweep and picture glitches
    const cu = paint.material.uniforms, uSweep = { value: 0 }, uSw = { value: 0 }, uGl = { value: 0 };
    const night = new Overlay(`
      vec3 L=vec3(0.0); float dk=0.0; float face=exp(-dot(p*vec2(1.0,0.85),p*vec2(1.0,0.85))/(uFaceR*uFaceR*1.1));
      for(int i=0;i<2;i++){ float k=float(i); vec2 q=vec2(uv.x*uAspect+uv.y*(0.20+0.05*k),uv.y); float N=34.0-13.0*k; float c=floor(q.x*N), h=hash21(vec2(c,3.0+k)), h2=hash21(vec2(c,9.0+k));
        float y=fract(q.y*(0.55+0.35*h)+uTime*(0.75+0.75*h2)*(1.0+0.4*k)+h*7.0); float tail=smoothstep(0.0,0.22+0.2*h,y)*0.0+smoothstep(0.30+0.18*h,0.0,y); float x=abs(fract(q.x*N)-0.5);
        float w=0.045+0.05*k; float st=smoothstep(w,w*0.2,x)*tail*step(0.42,h2)+smoothstep(0.32,0.0,x)*tail*0.10*step(0.42,h2);
        L+=(h<0.5?vec3(1.0,0.16,0.62):vec3(0.12,0.85,1.0))*st*(0.42+0.34*k)*(1.0-0.88*face); }
      // the road
      float hz=0.205+0.004*uBeat, d=hz-uv.y;
      if(d>0.0){ float z=0.055/(d+0.006); vec2 g=vec2((uv.x-0.5)*uAspect*z*24.0,z*6.0+uTime*1.8); vec2 w=fwidth(g)*vec2(1.0,1.0); vec2 e=abs(fract(g-0.5)-0.5); vec2 ln=smoothstep(w*1.6+0.02,w*0.3,e); float far=exp(-z*0.55);
        float line=max(ln.x,ln.y)*far; float gl=(smoothstep(0.30,0.0,e.x)+smoothstep(0.30,0.0,e.y))*far*0.13; L+=mix(vec3(1.0,0.12,0.62),vec3(0.35,0.35,1.0),smoothstep(0.0,0.2,d))*(line*0.85+gl)*(0.75+0.4*uBeat); dk=0.52*smoothstep(0.0,0.16,d); }
      dk+=0.34*exp(-abs(d)*14.0); L+=vec3(1.0,0.28,0.45)*exp(-abs(d)*(d>0.0?30.0:11.0))*(0.42+0.16*uBeat)+vec3(1.0,0.75,0.5)*exp(-abs(d)*260.0)*0.7;
      // tinted edges, as if the lens split the colours
      float ex=abs(uv.x-0.5)*2.0; float ed=smoothstep(0.84,1.04,ex); L+=(uv.x<0.5?vec3(1.0,0.05,0.40):vec3(0.0,0.62,1.0))*ed*0.24;
      dk+=0.10*smoothstep(0.35,0.65,abs(fract(uv.y*170.0)-0.5)*2.0)*(1.0-face*0.7);
      // laser grid that sweeps up the picture, and a fan of beams from behind the head
      if(uSw>0.003){ float y=uv.y-uSweep*1.35+0.12; vec2 g=vec2(p.x*11.0,uv.y*13.0); vec2 e=abs(fract(g)-0.5); float ln=smoothstep(0.44,0.5,max(e.x,e.y)); float bd=smoothstep(-0.42,0.0,y)*smoothstep(0.02,0.0,y);
        L+=vec3(0.10,1.0,0.85)*(ln*bd*0.5+exp(-abs(y)*90.0)*0.42)*uSw*(1.0-0.55*face);
        float r=length(p), an=atan(p.y,p.x)+uTime*0.35; float s=an*14.0/6.28318, be=abs(fract(s)-0.5)/14.0*6.28318*r; float hh=hash21(vec2(mod(floor(s),14.0),floor(uTime*3.0)));
        L+=(hh<0.5?vec3(1.0,0.10,0.60):vec3(0.10,0.95,1.0))*(smoothstep(0.006,0.001,be)+smoothstep(0.03,0.0,be)*0.25)*step(0.3,hh)*smoothstep(uFaceR*1.45,uFaceR*2.1,r)*uSw; }
      a=clamp(dk,0.015,0.9)*uAmount; col=L*uAmount/a;
      if(uGl>0.02){ float tm=floor(uTime*7.0), ry=floor(uv.y*64.0), g1=floor(hash21(vec2(floor(uv.y*9.0),tm))*1.35); vec2 b=vec2(floor(uv.x*5.0+hash21(vec2(ry,tm))*5.0),ry); float h=hash21(b+tm*1.7)*(g1>0.5?1.0:0.86);
        if(h>1.0-0.42*uGl&&face<0.5){ float sh=(hash21(b.yy+tm)-0.5)*0.30*uGl; vec2 v=uCrop.xy+(uv+vec2(sh,0.0))*uCrop.zw; if(uFlip>0.5) v.x=1.0-v.x; vec3 c=texture2D(uVideo,clamp(v,0.002,0.998)).rgb; float lm=dot(c,vec3(0.33));
          vec3 tn=hash21(b+3.0)<0.5?vec3(1.0,0.10,0.62):vec3(0.05,0.85,1.0); col=mix(c*0.85,tn*(0.25+lm),0.62); a=0.88; } }`,
      { uniforms: { uSweep, uSw, uGl, uVideo: cu.uVideo, uCrop: cu.uCrop, uFlip: cu.uFlip }, head: 'uniform sampler2D uVideo; uniform vec4 uCrop; uniform float uFlip,uSweep,uSw,uGl;' });

    // --- the screen's brain. x, y in cells from the middle; eyes sit at x = -10 and 10. Each picture gives a colour or nothing.
    const buf = new Float32Array(COLS * ROWS * 3), ink: RGB = [0, 0, 0];
    let look: Look = 'eyes', prev: Look = 'eyes', since = 9, want: Look = 'eyes', wantT = 0, idle = 0, gx = 0, gy = 0;
    const bars = new Float32Array(32), shadesY = new Spring(14, 2.6, 0.45);
    const box = (x: number, y: number, w: number, h: number, r: number) => { const qx = Math.abs(x) - w + r, qy = Math.abs(y) - h + r; return hyp(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r; };
    const cov = (d: number) => clamp01(0.5 - d);
    const st = { blinkL: 0, blinkR: 0, t: 0, pulse: 0, level: 0, pos: 0, wide: 0, down: 0 };
    const add = (c: RGB, k: number) => { ink[0] += c[0] * k; ink[1] += c[1] * k; ink[2] += c[2] * k; };
    const eye = (x: number, y: number, shut: number, c: RGB) => { // a soft block with a hole for the pupil and a spark in it
      const h = Math.max(0.55, (4.7 + st.wide * 1.2) * (1 - shut)), X = x - gx * 2.6, Y = y - gy * 1.4 + shut * 1.6, k = cov(box(X, Y, 5.0 + shut * 0.4, h, Math.min(h, 2.9)));
      if (k <= 0) return;
      const px = X - gx * 2.0, py = Y - gy * 1.3, hole = shut < 0.6 ? cov(box(px, py, 2.0, 2.0, 1.7)) : 0, sp = shut < 0.6 ? cov(box(px + 1.2, py - 1.4, 1.0, 1.0, 0.5)) : 0;
      add(c, k * (1 - hole) * (0.82 + 0.18 * clamp01(Y / 4))); if (sp > 0) add(WHITE, sp);
    };
    const draw = (l: Look, x: number, y: number) => {
      const s = x < 0 ? -1 : 1, ex = x - s * 10, shut = s > 0 ? st.blinkL : st.blinkR;
      if ((ex > 11 || ex < -11) && l !== 'wave' && l !== 'eq' && l !== 'shades') return;
      if (l === 'eyes') eye(ex, y, shut, CYAN);
      else if (l === 'wink') { if (shut > 0.5) add(PINK, cov(Math.abs(Math.abs(y) * 0.9 - (s > 0 ? 1 : -1) * (ex) - 1.6) * 0.74 - 0.85 + 9 * Math.max(0, Math.abs(ex) - 3.8))); else eye(ex, y, 0, CYAN); }
      else if (l === 'happy') { const b = y - 0.8 * Math.sin(st.pos * Math.PI) ** 2; add(SUN, cov(Math.max(Math.abs(hyp(ex, b + 2.4) - 4.9) - 1.05, -b - 1.9))); const ch = cov(box(Math.abs(x) - 17.5, y + 3.6, 1.7, 0.75, 0.7)); add(PINK, ch * 0.8); }
      else if (l === 'hearts') { const z = 1 / (0.92 + 0.22 * st.pulse), X = ex * z, Y = y * z + 0.4; const d = Math.min(hyp(Math.abs(X) - 1.95, Y - 1.5) - 2.55, Y < 1.6 ? (Math.abs(X) + Math.abs(Y - 0.35) * 1.02 - 4.75) * 0.72 : 9); add(RED, cov(d)); add(GLOSS, cov(hyp(X + 2, Y - 2.3) - 0.9)); }
      else if (l === 'cross') { const j = Math.sin(st.t * 38 + s) * 0.35, X = ex + j; add(RED, cov(Math.max((Math.min(Math.abs(X - y), Math.abs(X + y)) - 1.75) * 0.71, Math.max(Math.abs(X), Math.abs(y)) - 4.4))); }
      else if (l === 'alert') { const j = Math.abs(Math.sin(st.t * 11)) * 1.1, Y = y - j + 0.4; const w = 1.15 + clamp01((Y - 0) / 5) * 0.75, k = cov(box(ex, Y - 2.1, w, 3.6, 1)) + cov(box(ex, Y + 4.2, 1.3, 1.25, 0.9)); add(AMBER, k * (0.8 + 0.2 * st.pulse)); if (Math.abs(x) < 4) add(RED, cov(box(x, y, 0.9, 0.9, 0.5)) * (Math.sin(st.t * 14) > 0 ? 1 : 0.1)); }
      else if (l === 'angry') { const cut = y - (3.3 - st.down * 2.0) - s * ex * 0.55; eye(ex, y, shut, AMBER); const k = cov(cut); ink[0] *= k; ink[1] *= k; ink[2] *= k; add(RED, cov(Math.abs(cut - 1.2) - 0.75) * (Math.abs(ex) < 5.4 ? 1 : 0)); }
      else if (l === 'wave') { for (let i = 0; i < 3; i++) { const a = (4.6 - i * 1.3) * (0.35 + 0.65 * st.level) * Math.cos((x / 33) * Math.PI * 0.5); add(i ? (i > 1 ? PINK : BLUE) : MINT, cov((Math.abs(y - a * Math.sin(x * (0.24 + i * 0.05) + st.t * (4.2 - i * 1.3))) - 0.65) * 0.75) * (i ? 0.6 : 1)); } }
      else if (l === 'eq') { const b = Math.floor((x + 32) / 2), g = (x + 32) % 2 < 1.5; if (g) { const h = (y + 7.5) / 15; if (h < bars[b]) { const q = h * 2; if (h < 0.5) { ink[0] += lerp(0.1, 0.8, q); ink[1] += lerp(0.9, 0.2, q); ink[2] += 1; } else { ink[0] += 1; ink[1] += lerp(0.15, 0.7, q - 1); ink[2] += lerp(0.7, 0.1, q - 1); } } } }
      else if (l === 'shades') { // our own pixel sunglasses drop from above and land on the eyes
        eye(ex, y, 0.0, CYAN); const Y = y - shadesY.x, bar = box(x, Y - 3.6, 19, 1.15, 0.4), len = Math.max(box(ex - s * 0.3, Y + 0.2, 6.6, 4.1, 2.6), 0), dd = Math.min(bar, len <= 0 ? -1 : len), k = cov(dd);
        if (k > 0) { const h = clamp01((Y + 4.5) / 9), sh = (x + Y * 0.9 - st.t * 9) % 26, z = bar < 0.5 ? 1 : 0.62; ink[0] = lerp(ink[0], z, k); ink[1] = lerp(ink[1], lerp(0.55, 0.08, h) * z, k); ink[2] = lerp(ink[2], lerp(0.05, 0.62, h) * z, k); if (((sh + 26) % 26) < 2.4 && bar > 0.5) add(SHINE, k * 0.8); } }
    };
    const v = V(), w2 = V(), w3 = V(), wob = new Wobble(2.2, 0.35, 0.7), land = new Spring(0, 3.4, 0.35); let ledT0 = 0, bootT = 0, sweepT = 9, brake = 0, sigL = 0, sigR = 0, lastPitch = 0, shadesFor = 0;
    const spillC = new THREE.Color();
    return {
      head, air, paint, overlays: [night],
      grade: { exposure: 0.84, contrast: 1.13, saturation: 1.15, shadows: '#1b0a5c', highlights: '#ffc2ec', toning: 0.34, vignette: 0.8, vignetteColor: '#0c0230' },
      update(f, dt, t, reveal, beat) {
        const e = f.expr; uT.value = t; uP.value = beat.pulse;
        // --- arrival: headphones clap on, the visor slides in, tubes strike, the screen boots
        const pp = pop(reveal, 0.02, 0.45, 1.1), pv = pop(reveal, 0.22, 0.45, 1.2); wob.step(f, dt); land.step(0, dt);
        phones.scale.setScalar(pp); phones.position.y = 6 * (1 - clamp01(pp)); phones.visible = reveal > 0.02; phones.rotation.set(wob.rx * 0.05, 0, wob.rz * 0.05);
        visor.scale.setScalar(pv); visor.position.set(0, 3 * (1 - pv), 5 * (1 - pv)); visor.visible = reveal > 0.22;
        const strike = clamp01((reveal - 0.5) / 0.35); uOn.value = strike >= 1 ? 1 : strike * (Math.sin(t * 40) > -0.2 + strike ? 0.2 : 1);
        bootT = reveal > 0.55 ? bootT + dt : 0;
        // --- gaze from the irises
        mark(f, v, 468, 473); mark(f, w2, 33, 263); mark(f, w3, 133, 362); const half = 1.45;
        gx = damp(gx, Math.max(-1, Math.min(1, ((v.x - (w2.x + w3.x) / 2) / half) * 2.1)), 16, dt); gy = damp(gy, Math.max(-1, Math.min(1, ((v.y - (w2.y + w3.y) / 2) / half) * 2.2 - 0.1)), 16, dt);
        // --- which picture?
        shadesFor -= dt; if (f.on.nod) shadesFor = 1.9;
        const calm = Math.max(e.smile, e.mouthOpen, e.browUp, e.browDown, e.kiss, e.wink, e.frown, e.sleepy) < 0.35; idle = calm ? idle + dt : 0;
        let n: Look = 'eyes';
        if (e.mouthOpen > 0.5) n = 'alert'; else if (e.kiss > 0.36) n = 'hearts'; else if (e.wink > 0.5) n = 'wink'; else if (shadesFor > 0 || e.browSkew > 0.7) n = 'shades'; else if (Math.min(e.browDown, Math.max(e.frown, e.sneer)) > 0.55 || (e.squint > 0.8 && e.browDown > 0.7)) n = 'cross'; else if (e.browDown > 0.42) n = 'angry'; else if (e.smile > 0.45) n = 'happy'; else if (e.sleepy > 0.5) n = 'wave'; else if (idle > 2.5 && Math.floor(beat.pos / 4) % 4 === 3) n = 'eq';
        if (n !== want) { want = n; wantT = 0; } wantT += dt; since += dt;
        if (want !== look && wantT > 0.07 && since > 0.28) { prev = look; look = want; since = 0; if (look === 'shades') { shadesY.x = 13; shadesY.v = 0; } }
        if (look === 'shades') shadesY.step(0, dt);
        st.blinkL = e.blinkL; st.blinkR = e.blinkR; st.t = t; st.pulse = beat.pulse; st.level = beat.level; st.pos = beat.pos; st.wide = clamp01(e.eyesWide + e.browUp * 0.6); st.down = e.browDown;
        for (let i = 0; i < 32; i++) { const q = Math.abs(i - 15.5) / 16, tgt = (0.18 + 0.9 * beat.level * (0.45 + 0.55 * Math.abs(Math.sin(i * 2.4 + beat.pos * 2.1) * Math.sin(i * 0.7 + beat.pos * 3.3)))) * (1 - 0.35 * q) + 0.25 * beat.pulse * (1 - q); bars[i] = tgt > bars[i] ? tgt : damp(bars[i], tgt, 7, dt); }
        ledT0 += dt; if (ledT0 > 0.027 || reveal < 1) { // about 30 pictures a second are plenty for a screen like this
        const wipe = since / 0.12, fadeOld = Math.exp(-ledT0 * 26), boot = clamp01(bootT / 0.35); let sr = 0.02, sg = 0.02, sb = 0.02;
        for (let j = 0, o = 0, q = 0; j < ROWS; j++) {
          const slip = wipe < 1 ? Math.round(Math.sin(j * 7.3 + Math.floor(t * 30)) * 2 * (1 - wipe)) : 0;
          for (let i = 0; i < COLS; i++, o += 4, q += 3) {
            const x = i - 31.5 + slip, y = j - 7.6, ax = Math.abs(x); ink[0] = ink[1] = ink[2] = 0;
            if (boot < 1) { if (boot > 0) { const line = Math.abs(y) < 7.5 * clamp01(boot * 2 - 1) + 0.6 && ax < boot * 66; if (line) add(CYAN, 0.75 * (1 - clamp01(boot * 2 - 1.2)) + 0.1); } }
            else {
              draw(wipe >= 1 || ax < wipe * 34 ? look : prev, x, y); if (wipe < 1 && Math.abs(ax - wipe * 34) < 1) add(WHITE, 0.12);
              // small level meters live at both ends
              if (ax > 22 && look !== 'eq' && look !== 'wave' && ax < 31 && Math.floor(ax) % 2 === 0) { const b = bars[Math.floor(ax - 22) * 2 + (x < 0 ? 0 : 1)], h = Math.abs(y) / 6; if (h < b * 0.75) add(x < 0 ? PINK : CYAN, 0.75 - h * 0.3); }
            }
            for (let c = 0; c < 3; c++) { const z = Math.max(ink[c], buf[q + c] * fadeOld); buf[q + c] = z; led[o + c] = Math.min(255, Math.sqrt(Math.min(1, z)) * 255 * Math.min(1, reveal * 1.5)); }
            led[o + 3] = 255; sr += ink[0]; sg += ink[1]; sb += ink[2];
          }
        }
        ledT.needsUpdate = true;
        const mx = Math.max(sr, sg, sb), k = Math.min(1, mx / 90); spillC.setRGB((sr / mx) * k, (sg / mx) * k, (sb / mx) * k); uSpill.value.lerp(spillC, 1 - Math.exp(-14 * ledT0)); ledT0 = 0; }
        // --- driving: turn signals when the head tilts or turns, brake lights on a nod or a stop
        const blink = Math.sin(beat.pos * TAU) > 0 ? 1 : 0, roll = -f.roll + f.yaw * 0.55; sigL = damp(sigL, roll > 0.16 ? blink : 0, 22, dt); sigR = damp(sigR, roll < -0.16 ? blink : 0, 22, dt);
        const dp = (f.pitch - lastPitch) / Math.max(dt, 1e-3); lastPitch = f.pitch; brake = Math.max(damp(brake, 0, 4, dt), clamp01(dp * 0.8), beat.bar * 0.55); if (f.on.nod) brake = 1;
        uBlinkL.value = sigL * strike; uBlinkR.value = sigR * strike; uBrake.value = brake * strike;
        mAmbL.opacity = sigL * strike * 0.9; mAmbR.opacity = sigR * strike * 0.9; mRed.opacity = brake * strike * 0.55; flares.forEach((s, i) => s.scale.setScalar(i < 2 ? 9 : 6));
        // --- open mouth: laser sweep and glitches; a wink or a new picture glitches a little
        if (f.on.mouthOpen) { sweepT = 0; uGl.value = 1; land.kick(9); } else if (f.on.wink) uGl.value = Math.max(uGl.value, 0.45);
        sweepT += dt; uSweep.value = (sweepT / 0.95) % 1; uSw.value = damp(uSw.value, sweepT < 1.9 || e.mouthOpen > 0.6 ? (sweepT < 1.9 ? 1 : 0.55) : 0, 9, dt); uGl.value = damp(uGl.value, 0, 2.6, dt); if (uGl.value < 0.05) uGl.value = 0;
        visor.rotation.x = land.x * 0.04;
        if (f.on.mouthOpen) for (let i = 0; i < 40 * detail; i++) { const s = rnd() < 0.5 ? -1 : 1, c = rnd() < 0.5 ? CYAN : PINK; bits.emit({ x: s * (10 + rnd() * 3), y: rnd() * 6 - 2, z: -6, vx: s * (12 + rnd() * 45), vy: 5 + rnd() * 40, vz: -rnd() * 10, life: 0.7 + rnd() * 0.8, s0: 0.5 + rnd() * 0.9, s1: 0.2, r: c[0], g: c[1], b: c[2], drag: 2, gravity: 10 }); }
        bits.stream(9 * detail, dt, () => { const s = rnd() < 0.5 ? -1 : 1, c = s < 0 ? PINK : CYAN; return { x: s * (11.5 + rnd() * 7), y: -4 + rnd() * 3, z: -6 + rnd() * 5, vx: s * rnd() * 3, vy: 6 + rnd() * 8, life: 1.6 + rnd(), s0: 0.3 + rnd() * 0.45, s1: 0.1, r: c[0], g: c[1], b: c[2], sway: 2 }; });
        bits.opacity = reveal; bits.update(dt);
      },
      dispose() { ledT.dispose(); },
    };
  },
};
let ft: THREE.Texture | null = null, qt: THREE.Texture | null = null;
function tex(n: number, draw: (c: CanvasRenderingContext2D) => void) { const cv = document.createElement('canvas'); cv.width = cv.height = n; draw(cv.getContext('2d')!); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t; }
function flareT() {
  return (ft ??= tex(128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,0.95)'); g.addColorStop(0.12, 'rgba(255,255,255,0.5)'); g.addColorStop(0.4, 'rgba(255,255,255,0.13)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128);
    const l = c.createLinearGradient(0, 0, 128, 0); l.addColorStop(0, 'rgba(255,255,255,0)'); l.addColorStop(0.5, 'rgba(255,255,255,0.7)'); l.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = l; c.fillRect(0, 63, 128, 2);
  }));
}
function squareT() { return (qt ??= tex(32, (c) => { c.fillStyle = 'rgba(255,255,255,0.25)'; c.fillRect(3, 3, 26, 26); c.fillStyle = '#fff'; c.fillRect(8, 8, 16, 16); })); }
export default def;
