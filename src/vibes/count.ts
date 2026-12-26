import { THREE, V, HEAD, mat, lathe, plate, put, merge, tint, taperTube, headShell, canvasTexture, Particles, FacePaint, Overlay, mark, pop, Wobble, clamp01, damp, lerp, TAU, BROW_L, BROW_R, EYE_L, EYE_R, LIPS, type VibeDef } from '../kit/index.ts';

/** Midnight Count: a classic vampire with a tall collar, a widow's peak, candles and a few loyal bats. */
const def: VibeDef = {
  id: 'count',
  colors: ['#b3122e', '#ffd9a0'],
  create({ rnd, detail }) {
    const head = new THREE.Group(), torso = new THREE.Group(), air = new THREE.Group();

    // --- hair: slicked back, with a sharp peak on the forehead
    const strands = canvasTexture(1024, 256, (c, w, h) => {
      c.fillStyle = '#777'; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 1500; i++) { const x = rnd() * w, g = 60 + rnd() * 140; c.strokeStyle = `rgba(${g},${g},${g},0.5)`; c.lineWidth = 0.6 + rnd() * 2; c.beginPath(); c.moveTo(x, h); c.bezierCurveTo(x + 6, h * 0.6, x - 6, h * 0.3, x + rnd() * 8 - 4, 0); c.stroke(); }
    }, { linear: true });
    const edge = (a: number) => {
      const s = Math.abs(a);
      const peak = Math.exp(-((s / 0.13) ** 2)) * -0.23;                              // the widow's peak
      const temples = 0.62 + 0.13 * Math.exp(-(((s - 0.42) / 0.2) ** 2));             // bare corners beside it
      const side = lerp(temples, -0.05, clamp01((s - 0.75) / 0.42));                  // down in front of the ears
      return (s > 1.35 ? lerp(-0.05, -0.55, clamp01((s - 1.35) / 0.5)) : side) + peak;
    };
    const hairG = headShell(edge, (a, k) => 0.35 + 1.75 * Math.sin(Math.min(1, k * 1.9) * Math.PI * 0.5) + 0.07 * Math.sin(a * 41 + Math.sin(a * 13)) * Math.min(1, k * 6) * (1 - k) + 0.7 * Math.exp(-((Math.abs(a) / 0.5) ** 2)) * Math.sin(k * Math.PI), 120, 26);
    const hair = new THREE.Mesh(hairG, mat.hair('#0b0a10', { roughness: 0.36, bumpMap: strands, bumpScale: 3, envMapIntensity: 1.1 }));
    head.add(hair);

    // --- fangs
    const fangG = merge([-1, 1].map((s) => put(lathe([[0.001, -1.05], [0.1, -0.75], [0.2, -0.3], [0.24, 0], [0.22, 0.18]], 12, 4), s * 1.15, 0, 0, 0.1, 0, s * 0.05)));
    const fangs = new THREE.Mesh(fangG, mat.plastic('#fffaf0', { roughness: 0.18, emissive: '#3a342c' }));
    head.add(fangs);

    // --- the collar and cape
    const collarAt = (u: number, k: number, out: THREE.Vector3) => {
      // u: -1 (front right) over the back to 1 (front left); k: 0 at the neck, 1 at the rim
      const a = Math.PI - u * 2.35, s = Math.abs(u);
      const tall = 13 + 8.5 * Math.exp(-(((s - 0.6) / 0.2) ** 2)) + 2.5 * Math.exp(-((s / 0.22) ** 2)) - 9 * clamp01((s - 0.78) / 0.22);
      const flare = 7.4 + k * (5.2 + 3.6 * s) + 1.6 * k * k;
      const flute = 0.45 * k * Math.sin(u * 22);
      return out.set(Math.sin(a) * (flare + flute) * 1.06, -15.5 + tall * k * 1.12, -4.5 + Math.cos(a) * (flare * 0.82 + flute));
    };
    const sheet = (nu: number, nv: number, at: (u: number, k: number, o: THREE.Vector3) => THREE.Vector3) => {
      const pos: number[] = [], uv: number[] = [], idx: number[] = [], v = V();
      for (let i = 0; i <= nv; i++) for (let j = 0; j <= nu; j++) { at((j / nu) * 2 - 1, i / nv, v); pos.push(v.x, v.y, v.z); uv.push(j / nu, i / nv); }
      for (let i = 0; i < nv; i++) for (let j = 0; j < nu; j++) { const p = i * (nu + 1) + j, q = p + nu + 1; idx.push(p, q, p + 1, q, q + 1, p + 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
    };
    // soft folds and a shaded throat, painted once
    const folds = canvasTexture(1024, 128, (c, w, h) => {
      for (let x = 0; x < w; x++) { const u = (x / w) * 2 - 1, f = 0.5 + 0.5 * Math.sin(u * 22) * 0.6 + 0.2 * Math.sin(u * 61 + 2); const l = Math.round(150 + 105 * clamp01(f)); c.fillStyle = `rgb(${l},${l},${l})`; c.fillRect(x, 0, 1, h); }
      const g = c.createLinearGradient(0, h, 0, 0); g.addColorStop(0, 'rgba(0,0,0,0.85)'); g.addColorStop(0.55, 'rgba(0,0,0,0.25)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    });
    const collar = new THREE.Group();
    const inner = new THREE.Mesh(sheet(110, 16, collarAt), mat.velvet('#6d0719', { side: THREE.BackSide, emissive: '#160003', map: folds, bumpScale: 0.3 }));
    const outer = new THREE.Mesh(sheet(110, 16, (u, k, o) => { collarAt(u, k, o); o.x *= 1.02; o.z -= 0.35; return o; }), mat.satin('#0d0b12', { side: THREE.FrontSide }));
    const rim: THREE.Vector3[] = []; for (let i = 0; i <= 70; i++) rim.push(collarAt((i / 70) * 2 - 1, 1, V()));
    collar.add(inner, outer, new THREE.Mesh(taperTube(rim, () => 0.2, 180, 8), mat.gold()));
    const cape = new THREE.Mesh(sheet(120, 14, (u, k, o) => {
      const a = Math.PI - u * 2.62, r = 7.6 + 17.5 * Math.pow(k, 0.62), f = (0.3 + k * 1.4) * Math.sin(u * 30 + Math.sin(u * 9) * 2) * k;
      return o.set(Math.sin(a) * (r + f) * 1.12, -14.6 - 19 * Math.pow(k, 1.5), -4.8 + Math.cos(a) * (r * 0.62 + f));
    }), mat.velvet('#0c0a13'));
    collar.add(cape);
    // lace at the throat, with a ruby
    const lace = canvasTexture(256, 256, (c) => {
      c.clearRect(0, 0, 256, 256); c.fillStyle = '#fbf6ec'; c.fillRect(0, 0, 256, 214);
      for (let i = 0; i < 9; i++) { c.beginPath(); c.arc(14 + i * 28.5, 214, 16, 0, TAU); c.fill(); }
      c.globalCompositeOperation = 'destination-out';
      for (let y = 0; y < 5; y++) for (let i = 0; i < 18; i++) { c.beginPath(); c.arc(7 + i * 14.2 + (y % 2) * 7, 150 + y * 17, 3.4, 0, TAU); c.fill(); }
    });
    const frill = (w: number, h: number, y: number, z: number) => {
      const g = new THREE.PlaneGeometry(w, h, 40, 8), p = g.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), k = 0.5 - p.getY(i) / h; p.setZ(i, Math.sin(x * 2.6) * 0.75 * k + 0.6 * Math.sin(k * 3)); p.setX(i, x * (0.45 + 0.65 * k)); }
      g.computeVertexNormals(); return put(g, 0, y, z);
    };
    const laceM = mat.std({ map: lace, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.9 });
    collar.add(new THREE.Mesh(merge([frill(12, 9, -21.5, 6.2), frill(9.5, 7, -19.6, 7.3), frill(7, 5, -17.8, 8.1)]), laceM));
    const ruby = new THREE.Mesh(new THREE.OctahedronGeometry(1.25, 1), mat.ice('#8f0019', '#ff8a7a', { emissive: '#5a0010' })); ruby.position.set(0, -15.6, 8.9); ruby.scale.set(1, 1.25, 0.6);
    const mount = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.28, 10, 32), mat.gold()); mount.position.copy(ruby.position); mount.scale.y = 1.2;
    collar.add(ruby, mount);
    torso.add(collar);

    // --- bats: one shape, wings folded by the vertex shader
    const batN = 7;
    const batG = plate((s) => {
      s.moveTo(0, 0.75); s.lineTo(0.22, 1.15); s.lineTo(0.42, 0.75); s.quadraticCurveTo(0.75, 0.5, 0.8, 0.35);
      s.quadraticCurveTo(1.9, 1.35, 3.4, 1.0); s.quadraticCurveTo(3.0, 0.2, 3.2, -0.55); s.quadraticCurveTo(2.55, -0.15, 2.2, -0.75); s.quadraticCurveTo(1.7, -0.25, 1.15, -0.8); s.quadraticCurveTo(0.8, -0.5, 0, -1.3);
      s.quadraticCurveTo(-0.8, -0.5, -1.15, -0.8); s.quadraticCurveTo(-1.7, -0.25, -2.2, -0.75); s.quadraticCurveTo(-2.55, -0.15, -3.2, -0.55); s.quadraticCurveTo(-3.0, 0.2, -3.4, 1.0); s.quadraticCurveTo(-1.9, 1.35, -0.8, 0.35);
      s.quadraticCurveTo(-0.75, 0.5, -0.42, 0.75); s.lineTo(-0.22, 1.15);
    }, 0.1, 0.05, 8, 1);
    const batM = mat.std({ color: '#1a1420', roughness: 0.7, side: THREE.DoubleSide, emissive: '#160a16' }), flap = { value: 0 };
    batM.onBeforeCompile = (s) => {
      s.uniforms.uFlap = flap;
      s.vertexShader = 'uniform float uFlap;\n' + s.vertexShader.replace('#include <begin_vertex>', `vec3 transformed=position; float w=max(0.0,abs(position.x)-0.5); float an=sin(uFlap+float(gl_InstanceID)*1.7)*0.95; transformed.x=sign(position.x)*(min(abs(position.x),0.5)+w*cos(an)); transformed.z+=w*sin(an);`);
    };
    const bats = new THREE.InstancedMesh(batG, batM, batN); bats.frustumCulled = false;
    const eyes = new THREE.InstancedMesh(merge([-1, 1].map((s) => put(new THREE.SphereGeometry(0.1, 6, 5), s * 0.2, 0.55, 0.14))), mat.glow('#ffcf4a'), batN); eyes.frustumCulled = false;
    air.add(bats, eyes);
    const fly = Array.from({ length: batN }, (_, i) => ({ a: (i / batN) * TAU, r: 15 + rnd() * 6, y: 7 + rnd() * 10, sp: 0.75 + rnd() * 0.5, p: rnd() * 9, s: 0.85 + rnd() * 0.45 }));

    // --- floating candles
    const candleG = merge([
      tint(lathe([[0.85, -3.4], [0.9, -3], [0.82, 0], [0.86, 1.7], [0.6, 1.95], [0.15, 1.8]], 20, 5), '#f3e6cf'),
      ...[0.4, 2.3, 4.4].map((a, i) => tint(put(taperTube([V(0, 1.7, 0), V(0.02, 0.9, 0.05), V(0, -0.4 - i * 0.7, 0)], (k) => 0.12 + 0.1 * k, 10, 6), Math.sin(a) * 0.82, 0, Math.cos(a) * 0.82), '#fff3df')),
      tint(put(new THREE.CylinderGeometry(0.05, 0.05, 0.6, 5), 0, 2.1, 0), '#201510'),
    ]);
    const waxM = mat.std({ vertexColors: true, roughness: 0.5, emissive: '#7a3d10', emissiveIntensity: 0.55 });
    const candles = Array.from({ length: 5 }, (_, i) => { const m = new THREE.Mesh(candleG, waxM); m.userData = { a: -1.2 + i * 0.6, p: rnd() * 9 }; air.add(m); return m; });
    const flameT = canvasTexture(64, 128, (c) => {
      const g = c.createRadialGradient(32, 84, 2, 32, 70, 52); g.addColorStop(0, '#fff8e0'); g.addColorStop(0.35, '#ffd070'); g.addColorStop(0.7, 'rgba(255,120,20,0.55)'); g.addColorStop(1, 'rgba(255,60,0,0)');
      c.fillStyle = g; c.beginPath(); c.moveTo(32, 2); c.bezierCurveTo(40, 40, 60, 62, 52, 96); c.bezierCurveTo(46, 122, 18, 122, 12, 96); c.bezierCurveTo(4, 62, 26, 44, 32, 2); c.fill();
    });
    const flames = candles.map((c) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: flameT, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); s.position.y = 3.1; s.center.set(0.5, 0.4); c.add(s); return s; });
    const halos = candles.map((c) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ color: '#ff9a3c', opacity: 0.35, map: canvasTexture(64, 64, (x) => { const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,200,120,1)'); g.addColorStop(1, 'rgba(255,140,40,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); }), blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); s.position.y = 3; s.scale.setScalar(13); c.add(s); return s; });
    const sparks = new Particles({ max: 60, blending: 'add', fadeIn: 0.1, fadeOut: 0.6 }); air.add(sparks.mesh);

    // --- face paint: moonlit skin, smoky eyes, arched brows, dark lips
    const paint = new FacePaint(`uniform float uGlare; vec3 extra(vec3 col, vec3 skin, vec2 uv, vec4 make, vec3 n, float amount){
        float side=smoothstep(0.15,0.95,1.0-abs(n.z)); col+=vec3(0.16,0.20,0.42)*side*amount*(0.35+luma(skin)); return col; }`, { uGlare: { value: 0 } });
    paint.skin = { tint: new THREE.Color(0.95, 0.95, 1.08), amount: 0.8, desaturate: 0.55, lift: 0, contrast: 1.15 };
    paint.maskSkin(); paint.shadeTop(0.1, 0.35);
    const m = paint.make;
    for (const e of [EYE_L, EYE_R]) {
      paint.soft(m, paint.path(e, { grow: 1.75, dy: 2 }), 'rgba(52,10,38,0.62)', 20);
      paint.soft(m, paint.path(e, { grow: 1.22 }), 'rgba(20,4,16,0.75)', 7);
    }
    for (const [b, s] of [[BROW_L, 1], [BROW_R, -1]] as const) {
      const pts = b.slice(0, 5).map((i) => paint.at(i)); // from the outer end inwards, upper line
      m.save(); m.filter = 'blur(1.5px)'; m.fillStyle = 'rgba(12,8,14,0.93)'; m.beginPath();
      m.moveTo(pts[0][0] + s * 16, pts[0][1] - 26); m.quadraticCurveTo(pts[2][0] + s * 6, pts[2][1] - 34, pts[4][0] - s * 4, pts[4][1] + 6);
      m.lineTo(pts[4][0] - s * 2, pts[4][1] + 25); m.quadraticCurveTo(pts[2][0], pts[2][1] - 4, pts[0][0] + s * 16, pts[0][1] - 26); m.fill(); m.restore();
    }
    paint.soft(m, paint.path(LIPS, { grow: 1.0 }), 'rgba(96,6,26,0.62)', 5);
    for (const [i, s] of [[425, 1], [205, -1]] as const) { const [x, y] = paint.at(i); const p = new Path2D(); p.ellipse(x + s * 22, y - 30, 26, 74, s * 0.5, 0, TAU); paint.soft(m, p, 'rgba(40,16,56,0.34)', 22); }

    // eyes catch a red light when they stare
    const glare = [473, 468].map((i) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ color: '#ff2a18', map: flares(), blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, toneMapped: false })); s.renderOrder = 60; s.userData.i = i; head.add(s); return s; });

    const fog = new Overlay(`float y=uv.y; float n=fbm(vec2(p.x*3.2+uTime*0.10, y*5.0-uTime*0.05)+fbm(vec2(p.x*2.0-uTime*0.07,y*3.0))*1.4);
      a=smoothstep(0.42,-0.05,y)*smoothstep(0.32,0.78,n)*0.85*uAmount; col=mix(vec3(0.33,0.30,0.52),vec3(0.62,0.60,0.80),n);`);

    const v = V(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = V(), P = V();
    const sway = new Wobble(1.6, 0.35, 0.5); let spread = 0, flapT = 0;
    return {
      head, torso, air, paint, overlays: [fog],
      grade: { exposure: 0.9, contrast: 1.1, saturation: 0.66, shadows: '#141033', highlights: '#ffe2b8', toning: 0.42, vignette: 0.85, vignetteColor: '#080312' },
      update(f, dt, t, reveal, beat) {
        const pc = pop(reveal, 0.05, 0.6, 0.9);
        sway.step(f, dt);
        collar.scale.set(lerp(0.6, 1, pc), pc, lerp(0.6, 1, pc)); collar.position.y = -15.5 * (1 - collar.scale.y); collar.rotation.set(sway.rx * 0.25, 0, sway.rz * 0.25);
        hair.scale.setScalar(lerp(0.9, 1, clamp01(reveal * 2.5))); hair.visible = reveal > 0.12;
        // fangs grow when the mouth opens or smiles
        mark(f, v, 13); fangs.position.set(v.x, v.y - 0.02, v.z - 0.1);
        const show = clamp01(Math.max(f.expr.mouthOpen * 1.6, f.expr.smile * 0.9, 0.55)); fangs.scale.set(1, show * pop(reveal, 0.55, 0.4), 1);
        for (const s of glare) { mark(f, v, s.userData.i); s.position.copy(v); s.position.z += 0.4; const shut = s.userData.i === 473 ? f.expr.blinkL : f.expr.blinkR; const g = clamp01(f.expr.browDown * 1.3 + f.expr.eyesWide * 0.8 + 0.18) * (1 - shut) * reveal; s.scale.setScalar(1.7 + 1.9 * g); (s.material as THREE.SpriteMaterial).opacity = g * 0.85; }
        // bats scatter when the mouth opens
        if (f.on.mouthOpen) spread = 1;
        spread = damp(spread, 0, 1.1, dt); flapT += dt * (15 + spread * 16); flap.value = flapT;
        for (let i = 0; i < batN; i++) {
          const b = fly[i], on = i < Math.round(batN * (0.4 + 0.6 * detail)) ? 1 : 0; b.a += dt * b.sp * (1 + spread * 2.6);
          const r = b.r * (1 + spread * 0.7) * lerp(0.3, 1, reveal);
          P.set(Math.sin(b.a) * r, b.y + Math.sin(t * 1.7 + b.p) * 2.4 + spread * 5, Math.cos(b.a) * r * 0.75 - 4);
          E.set(0.25 + Math.sin(flapT + i * 1.7) * 0.12, Math.sin(b.a) * -0.7, Math.cos(b.a) * -0.38); Q.setFromEuler(E);
          const s = b.s * pop(reveal, 0.2 + i * 0.05, 0.4) * on; M.compose(P, Q, S.setScalar(s)); bats.setMatrixAt(i, M); eyes.setMatrixAt(i, M);
        }
        bats.instanceMatrix.needsUpdate = eyes.instanceMatrix.needsUpdate = true;
        candles.forEach((c, i) => {
          const a = c.userData.a + Math.sin(t * 0.23) * 0.2, k = pop(reveal, 0.35 + i * 0.08, 0.4);
          c.position.set(Math.sin(a) * 19.5, 7.5 + Math.cos(a * 1.5) * 9 + Math.sin(t * 1.1 + c.userData.p) * 0.9, -7 - Math.cos(a) * 3); c.rotation.z = Math.sin(t * 0.8 + c.userData.p) * 0.06; c.scale.setScalar(k * 0.95);
          const fl = 1 + 0.10 * Math.sin(t * 17 + i * 3) + 0.07 * Math.sin(t * 29 + i) + beat.pulse * 0.22; flames[i].scale.set(1.5 * (2 - fl), 3.1 * fl, 1); halos[i].material.opacity = 0.20 + 0.10 * fl + beat.pulse * 0.08;
        });
        sparks.stream(9 * detail, dt, () => { const c = candles[Math.floor(rnd() * 5)].position; return { x: c.x, y: c.y + 3.5, z: c.z, vx: rnd() * 2 - 1, vy: 3 + rnd() * 4, life: 1.6 + rnd(), s0: 0.35, s1: 0.1, r: 1, g: 0.7, b: 0.3, sway: 3 }; });
        sparks.opacity = reveal; sparks.update(dt);
      },
    };
  },
};
let flare: THREE.Texture | null = null;
function flares() {
  return (flare ??= canvasTexture(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.16, 'rgba(255,190,180,0.8)'); g.addColorStop(0.45, 'rgba(255,120,110,0.22)'); g.addColorStop(1, 'rgba(255,90,80,0)');
    c.fillStyle = g; c.fillRect(0, 0, 128, 128);
  }));
}
export default def;
