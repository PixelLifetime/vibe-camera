import { THREE, V, mat, patch, lathe, plate, put, merge, tint, taperTube, canvasTexture, Particles, FacePaint, Overlay, mark, pop, Spring, Wobble, clamp01, damp, lerp, TAU, EYE_L, EYE_R, LIPS, type VibeDef } from '../kit/index.ts';

/** Mirrorball: a bowler hat laid with hand-set mirror tiles, a mirror ball on a spring, and star shades that flip up. */
const def: VibeDef = {
  id: 'mirrorball',
  colors: ['#ff3fa4', '#bff4ff'],
  create({ rnd, detail }) {
    const head = new THREE.Group(), torso = new THREE.Group(), air = new THREE.Group();
    const cBeat = { value: 0 }, cPulse = { value: 0 }, cTime = { value: 0 }, cFlash = { value: 0 }, cYaw = { value: new THREE.Vector2() };

    // --- make-up first: its material also knows the camera picture, which the mirrors need
    const paint = new FacePaint(`
      float gh(vec2 q){ q=fract(q*vec2(123.34,456.21)); q+=dot(q,q+45.32); return fract(q.x*q.y); }
      float grains(vec2 uv, float n, vec3 nn){ vec2 q=uv*n, i=floor(q), f=fract(q)-0.5; float h=gh(i), g=gh(i+7.7), k=gh(i+3.1);
        float dotp=smoothstep(0.42,0.18,length(f-(vec2(h,g)-0.5)*0.35));
        float w=fract(h*9.0+dot(nn,vec3(g*9.0-4.5,k*9.0-4.5,0.0))+uTime*0.09*(k-0.5)); return dotp*smoothstep(0.80,0.98,w)*step(0.35,k); }
      vec3 extra(vec3 col, vec3 skin, vec2 uv, vec4 make, vec3 n, float amount){
        float g=texture2D(tFx,uv).b; if(g<0.02) return col;
        float s=grains(uv,150.0,n)*0.9+grains(uv+0.37,85.0,n)*1.1; float h=gh(floor(uv*85.0));
        vec3 c=mix(vec3(1.0,0.55,0.85),mix(vec3(0.55,0.95,1.0),vec3(1.0,0.92,0.6),step(0.66,h)),step(0.33,h));
        return col+c*s*g*amount*(1.1+0.8*uBeat); }`);
    paint.shadeTop(0.2, 0.75);
    const m = paint.make;
    for (const [e, s] of [[EYE_L, 1], [EYE_R, -1]] as const) {
      paint.soft(m, paint.path(e, { grow: 1.7, dy: -10 }), 'rgba(196,60,255,0.34)', 16);
      paint.soft(m, paint.path(e, { grow: 1.2 }), 'rgba(40,10,60,0.45)', 6);
      const [x, y] = paint.at(s > 0 ? 345 : 116), p = new Path2D(); p.ellipse(x - s * 6, y - 14, 84, 30, -s * 0.5, 0, TAU);
      paint.soft(m, p, 'rgba(255,70,150,0.30)', 18); paint.soft(paint.fx, p, 'rgb(0,0,255)', 20);
    }
    m.save(); m.globalCompositeOperation = 'destination-out'; for (const e of [EYE_L, EYE_R]) paint.soft(m, paint.path(e, { grow: 0.98 }), '#000', 4); m.restore();
    paint.soft(m, paint.path(LIPS), 'rgba(255,40,130,0.30)', 5); paint.soft(paint.fx, paint.path(LIPS, { grow: 0.9 }), 'rgb(0,0,90)', 8);

    // --- mirror tiles: each a small bevelled facet with its own tilt. One geometry, one draw call.
    const cu = paint.material.uniforms;
    const mirror = (key: string) => {
      const mm = mat.metal('#f4f6ff', { roughness: 0.07, envMapIntensity: 1.25 });
      return patch(mm, 'mirror' + key, (s) => {
        Object.assign(s.uniforms, { uVid: cu.uVideo, uCrp: cu.uCrop, uFlp: cu.uFlip, uBt: cBeat, uPl: cPulse, uTm: cTime, uFl: cFlash });
        s.vertexShader = 'attribute float aId; varying float vId;\n' + s.vertexShader.replace('#include <begin_vertex>', 'vId=aId;\n#include <begin_vertex>');
        s.fragmentShader = `uniform sampler2D uVid; uniform vec4 uCrp; uniform float uFlp,uBt,uPl,uTm,uFl; varying float vId;
          float h1(float n){ return fract(sin(n*12.9898)*43758.5453); }
          vec3 lamp(vec3 R, vec3 d, vec3 c, float k){ return c*pow(max(dot(R,normalize(d)),0.0),k); }
          ` + s.fragmentShader.replace('#include <opaque_fragment>', `
          vec3 R=reflect(-normalize(vViewPosition),normal); float tid=floor(vId+0.5), h=h1(tid), h2=h1(tid+31.7);
          float mm=2.0*sqrt(R.x*R.x+R.y*R.y+(R.z+1.0)*(R.z+1.0))+0.001; vec2 q=uCrp.xy+(R.xy/mm*1.5+0.5)*uCrp.zw; if(uFlp>0.5) q.x=1.0-q.x;
          vec3 room=texture2D(uVid,clamp(q,0.02,0.98)).rgb; room=room*room;
          float lo=dot(room,vec3(0.33)); room*=0.35+lo*1.1; outgoingLight=outgoingLight*(0.16+0.95*h*h*h)+room*(0.22+0.95*h2*h2);
          float a=uTm*0.55;
          outgoingLight+=lamp(R,vec3(sin(a)*1.2,0.75,0.8),vec3(1.0,0.16,0.62),14.0)*1.5+lamp(R,vec3(sin(a*1.3+2.1)*1.3,0.35,0.9),vec3(0.10,0.72,1.0),18.0)*1.5
            +lamp(R,vec3(sin(a*0.8+4.0)*1.4,1.1,0.3),vec3(1.0,0.62,0.14),16.0)*1.6+lamp(R,vec3(cos(a)*1.2,-0.35,0.7),vec3(0.42,0.16,1.0),16.0)*1.2;
          float on=step(0.955,h1(tid*1.7+floor(uBt)*3.31)); outgoingLight+=on*uPl*uPl*vec3(3.2,3.1,3.0);
          outgoingLight+=uFl*step(0.5,h1(tid+floor(uTm*3.0)))*mix(vec3(1.0,0.25,0.7),vec3(0.3,0.9,1.0),h2)*1.6;
          #include <opaque_fragment>`);
      });
    };
    type Spot = { p: THREE.Vector3; n: THREE.Vector3 };
    const tiler = () => {
      const pos: number[] = [], nor: number[] = [], id: number[] = [], spots: Spot[] = []; let k = 0;
      const tri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, n: THREE.Vector3) => { for (const v of [a, b, c]) { pos.push(v.x, v.y, v.z); nor.push(n.x, n.y, n.z); id.push(k); } };
      /** Centre, outward normal, direction around, half width at the bottom and top, half height. */
      const add = (p: THREE.Vector3, n: THREE.Vector3, around: THREE.Vector3, w0: number, w1: number, h: number, lift: number, jitter: number, bevel: boolean) => {
        const N = n.clone().add(V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(jitter * 2)).normalize();
        const T = around.clone().addScaledVector(N, -around.dot(N)).normalize(), B = N.clone().cross(T).normalize();
        if (B.dot(n.clone().cross(around)) < 0) B.negate();
        const at = (sx: number, sy: number, g: number, l: number) => p.clone().addScaledVector(T, sx * (sy < 0 ? w0 : w1) * g).addScaledVector(B, sy * h * g).addScaledVector(N, l);
        const g = bevel ? 0.84 : 0.95, q = [at(-1, -1, g, lift), at(1, -1, g, lift), at(1, 1, g, lift), at(-1, 1, g, lift)];
        tri(q[0], q[1], q[2], N); tri(q[0], q[2], q[3], N);
        if (bevel) {
          const o = [at(-1, -1, 1, 0), at(1, -1, 1, 0), at(1, 1, 1, 0), at(-1, 1, 1, 0)], sd = [B.clone().negate(), T, B, T.clone().negate()];
          for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, en = N.clone().multiplyScalar(0.7).add(sd[i]).normalize(); tri(o[i], o[j], q[j], en); tri(o[i], q[j], q[i], en); }
        }
        spots.push({ p: p.clone().addScaledVector(N, lift), n: N }); k++;
      };
      const geo = () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aId', new THREE.Float32BufferAttribute(id, 1)); return g; };
      return { add, geo, spots };
    };

    // --- the hat
    const hat = new THREE.Group(), RX = 9.7, RZ = 10.9;
    // Bowler profile: [radius share, y]
    const prof = new THREE.SplineCurve([[1, 0], [1.015, 1.6], [1.02, 3.4], [0.98, 5.4], [0.86, 7.4], [0.62, 9.0], [0.32, 9.85], [0.001, 10.05]].map(([r, y]) => new THREE.Vector2(r * 10, y)));
    const surf = (s: number, a: number) => { const q = prof.getPointAt(clamp01(s)); return V(Math.sin(a) * q.x * RX / 10, q.y, Math.cos(a) * q.x * RZ / 10); };
    const T = tiler(), len = prof.getLength(), rows = Math.round((len - 2) / 1.13);
    for (let r = 0; r < rows; r++) {
      const s = (2 + ((r + 0.5) * (len - 2)) / rows) / len, dh = (len - 2) / rows / 2, rad = prof.getPointAt(s).x, r0 = prof.getPointAt(Math.max(0, s - dh / len)).x, r1 = prof.getPointAt(Math.min(1, s + dh / len)).x;
      const n = Math.max(5, Math.round((TAU * rad) / 1.17)), off = rnd();
      for (let i = 0; i < n; i++) {
        const a = ((i + off + (rnd() - 0.5) * 0.1) / n) * TAU, p = surf(s, a), up = surf(Math.min(1, s + 0.01), a).sub(surf(Math.max(0, s - 0.01), a)), ar = surf(s, a + 0.03).sub(surf(s, a - 0.03));
        const nn = up.clone().cross(ar).normalize(); if (nn.dot(V(p.x, 1, p.z)) < 0) nn.negate();
        const k = ar.length() / 0.06 / rad; // the oval stretches some tiles
        T.add(p, nn, ar, (r0 * Math.PI / n) * k * 0.94, (Math.max(r1, 0.3) * Math.PI / n) * k * 0.94, dh * 0.93, 0.12 + rnd() * 0.12, 0.12, true);
      }
    }
    // the rim: rolled up at the sides, tiles on its top, satin below
    const rimAt = (a: number, k: number, out = V()) => {
      const side = Math.sin(a) ** 2, w = 3.3 * k;
      return out.set(Math.sin(a) * (RX + w), 0.1 + k * k * (0.35 + 2.3 * side) - 0.55 * k * (1 - side), Math.cos(a) * (RZ + w * 0.92));
    };
    for (let r = 0; r < 3; r++) {
      const n = 66 + r * 6;
      for (let i = 0; i < n; i++) {
        const a = ((i + r * 0.5) / n) * TAU, k = 0.2 + r * 0.28, p = rimAt(a, k), ar = rimAt(a + 0.02, k).sub(rimAt(a - 0.02, k)), out = rimAt(a, k + 0.05).sub(p), nn = out.clone().cross(ar).normalize(); if (nn.y < 0) nn.negate();
        T.add(p, nn, ar, ar.length() / 0.04 * Math.PI / n * 0.92, ar.length() / 0.04 * Math.PI / n * 0.95, 0.42, 0.16, 0.09, false);
      }
    }
    const hatSpots = T.spots.filter((s) => s.n.z > 0.15);
    const mirrorM = mirror('hat'); hat.add(new THREE.Mesh(T.geo(), mirrorM));
    const grout = lathe([[RX * 0.985, 0], [RX * 1.0, 1.6], [RX * 1.005, 3.4], [RX * 0.965, 5.4], [RX * 0.845, 7.4], [RX * 0.6, 8.95], [RX * 0.3, 9.8], [0.01, 10]], 48, 3); grout.scale(1, 1, RZ / RX);
    const sheet = (nu: number, nv: number, at: (u: number, k: number, o: THREE.Vector3) => THREE.Vector3) => {
      const pos: number[] = [], uv: number[] = [], idx: number[] = [], v = V();
      for (let i = 0; i <= nv; i++) for (let j = 0; j <= nu; j++) { at((j / nu) * 2 - 1, i / nv, v); pos.push(v.x, v.y, v.z); uv.push(j / nu, i / nv); }
      for (let i = 0; i < nv; i++) for (let j = 0; j < nu; j++) { const p = i * (nu + 1) + j, q = p + nu + 1; idx.push(p, q, p + 1, q, q + 1, p + 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
    };
    const rimG = sheet(80, 5, (u, k, o) => rimAt(u * Math.PI, k, o)), dark = '#2a1440';
    hat.add(new THREE.Mesh(merge([tint(grout, dark), tint(rimG, '#5a1f86')]), mat.std({ vertexColors: true, roughness: 0.45, metalness: 0.3, side: THREE.DoubleSide })));
    const loop = (k: number, dy: number, grow = 0) => Array.from({ length: 61 }, (_, i) => { const p = rimAt(Math.PI + (i / 60) * TAU, k); p.y += dy; p.x *= 1 + grow; p.z *= 1 + grow; return p; });
    const edgeG = taperTube(loop(1, 0), () => 0.3, 120, 8);
    // satin band with a soft fold and a star buckle, worn a little to the side
    const bandG = sheet(80, 4, (u, k, o) => { const a = u * Math.PI, r = 1.03 + 0.012 * Math.sin(k * Math.PI) + 0.004 * Math.sin(u * 40 + k * 5); return o.set(Math.sin(a) * RX * r, 0.3 + k * 1.8, Math.cos(a) * RZ * r); });
    hat.add(new THREE.Mesh(bandG, mat.satin('#ff2f8f', { emissive: '#4a0030', emissiveIntensity: 0.6 })));
    const star = (s: THREE.Shape | THREE.Path, cx: number, cy: number, R: number, ratio: number, turn = 0, round = 0.3) => {
      const p = Array.from({ length: 10 }, (_, i) => { const a = Math.PI / 2 + turn + (i * Math.PI) / 5, r = i % 2 ? R * ratio : R; return new THREE.Vector2(cx + Math.cos(a) * r, cy + Math.sin(a) * r); });
      for (let i = 0; i < 10; i++) { const a = p[(i + 9) % 10], b = p[i], c = p[(i + 1) % 10], q = round * (i % 2 ? 0.7 : 1), x = b.clone().lerp(a, q), y = b.clone().lerp(c, q); if (i) s.lineTo(x.x, x.y); else s.moveTo(x.x, x.y); s.quadraticCurveTo(b.x, b.y, y.x, y.y); }
      s.closePath();
    };
    const buckle = put(plate((s) => star(s, 0, 0, 1.6, 0.55), 0.35, 0.16, 4, 2), Math.sin(0.62) * (RX + 0.7), 2.3, Math.cos(0.62) * (RZ + 0.7), 0, 0.62, 0.15);
    const goldM = mat.gold({ side: THREE.DoubleSide });
    hat.add(new THREE.Mesh(merge([edgeG, buckle]), goldM));

    // the mirror ball on its spring
    const ballP = new THREE.Group(), coilH = 5;
    const coil: THREE.Vector3[] = []; for (let i = 0; i <= 90; i++) { const k = i / 90, a = k * TAU * 5; coil.push(V(Math.cos(a) * (1.25 - 0.45 * k), k * coilH, Math.sin(a) * (1.25 - 0.45 * k))); }
    const coilM = new THREE.Mesh(taperTube(coil, () => 0.17, 120, 6), goldM);
    const B = tiler(), BR = 2.7;
    for (let r = 0; r < 11; r++) { const e = -Math.PI / 2 + ((r + 0.5) / 11) * Math.PI, n = Math.max(4, Math.round(Math.cos(e) * 24)); for (let i = 0; i < n; i++) { const a = ((i + (r % 2) * 0.5) / n) * TAU, nn = V(Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a)); const w = (x: number) => (Math.max(0.05, Math.cos(x)) * BR * Math.PI) / n * 0.93; B.add(nn.clone().multiplyScalar(BR), nn, V(Math.cos(a), 0, -Math.sin(a)), w(e - 0.14), w(e + 0.14), (BR * Math.PI) / 22 * 0.93, 0.07, 0.04, false); } }
    const spin = new THREE.Group(); spin.add(new THREE.Mesh(B.geo(), mirrorM), new THREE.Mesh(new THREE.SphereGeometry(BR * 0.985, 20, 14), mat.std({ color: '#241238', roughness: 0.5, metalness: 0.5 })));
    ballP.add(coilM, spin); ballP.position.y = 9.9; hat.add(ballP);
    const hatPivot = new THREE.Group(); hatPivot.position.set(0, 7.2, -2.9); hatPivot.add(hat); head.add(hatPivot);

    // --- star shades: arms and brow bar stay, the stars flip up on their hinge
    const shades = new THREE.Group(), flip = new THREE.Group(), HY = 6.1, HZ = 7.0;
    const SX = 4.55, SY = 2.45, SR = 4.9, place = (g: THREE.BufferGeometry, s: number) => put(g, s * SX, SY - HY, 6.35 - HZ, 0, s * 0.24, 0);
    const frameG = merge([-1, 1].map((s) => place(plate((q) => { star(q, 0, 0, SR, 0.6, -s * 0.12, 0.34); const h = new THREE.Path(); star(h, 0, 0, SR * 0.815, 0.62, -s * 0.12, 0.34); q.holes.push(h); }, 0.5, 0.17, 6, 3), s)));
    const flake = canvasTexture(256, 256, (c) => { c.fillStyle = '#ff2f86'; c.fillRect(0, 0, 256, 256); for (let i = 0; i < 2600; i++) { c.fillStyle = ['#ffd1ea', '#ff8cc4', '#d10a6a', '#ffb347'][i % 4]; c.globalAlpha = 0.25 + rnd() * 0.75; const r = 0.6 + rnd() * 1.6; c.fillRect(rnd() * 256, rnd() * 256, r, r); } }, { repeat: [0.22, 0.22] });
    const frameM = mat.std({ map: flake, roughness: 0.2, metalness: 0.35, envMapIntensity: 1.3, emissive: '#5a0030', emissiveIntensity: 0.5 });
    flip.add(new THREE.Mesh(frameG, frameM));
    const lensG = merge([-1, 1].map((s) => { const q = new THREE.Shape(); star(q, 0, 0, SR * 0.87, 0.62, -s * 0.12, 0.34); const g = new THREE.ShapeGeometry(q, 6), p = g.attributes.position as THREE.BufferAttribute, uv = g.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / SR, p.getY(i) / SR); return place(g, s); }));
    const lensM = patch(mat.std({ color: '#ffffff', roughness: 0.06, metalness: 0, transparent: true, side: THREE.DoubleSide, envMapIntensity: 1.6, defines: { USE_UV: '' } } as any), 'lens', (s) => {
      Object.assign(s.uniforms, { uTm: cTime, uPl: cPulse, uYw: cYaw, uFl: cFlash });
      s.fragmentShader = 'uniform float uTm,uPl,uFl; uniform vec2 uYw;\n' + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
          float gy=clamp(vUv.y*0.62+0.5,0.0,1.0); diffuseColor.rgb=mix(mix(vec3(1.0,0.50,0.05),vec3(0.95,0.06,0.42),smoothstep(0.0,0.5,gy)),vec3(0.13,0.02,0.42),smoothstep(0.42,1.0,gy)); diffuseColor.a=mix(0.40,0.80,smoothstep(0.05,0.85,gy));`)
        .replace('#include <opaque_fragment>', `
          float d=vUv.x*0.8+vUv.y+uYw.x*3.5-uYw.y*1.5; float st=smoothstep(0.10,0.0,abs(fract(d*0.42+0.1)-0.5)-0.055)+0.6*smoothstep(0.03,0.0,abs(fract(d*0.42-0.08)-0.5)-0.012);
          vec2 g=vec2(vUv.x*3.2+uTm*0.55+uYw.x*4.0,vUv.y*3.2+vUv.x*vUv.x*0.8+uYw.y*4.0); vec2 id=floor(g); float hh=fract(sin(dot(id,vec2(12.98,78.23)))*43758.5); float dt=smoothstep(0.30,0.10,length(fract(g)-0.5))*step(0.45,hh);
          vec3 dc=mix(vec3(1.0,0.35,0.75),mix(vec3(0.3,0.9,1.0),vec3(1.0,0.8,0.35),step(0.8,hh)),step(0.6,hh));
          outgoingLight+=vec3(1.0,0.92,0.98)*st*0.26+dc*dt*(0.32+0.35*uPl)+uFl*dc*0.3; diffuseColor.a=clamp(diffuseColor.a+st*0.10+dt*0.12,0.0,0.92);
          #include <opaque_fragment>`);
    });
    const lens = new THREE.Mesh(lensG, lensM); lens.renderOrder = 20; flip.add(lens);
    const arms = merge([
      taperTube([V(-8.4, HY - 1.0, 4.6), V(-7, HY - 0.25, 5.8), V(-5.4, HY + 0.02, 6.35), V(-3.2, HY, 6.88), V(0, HY - 0.2, 7.1), V(3.2, HY, 6.88), V(5.4, HY + 0.02, 6.35), V(7, HY - 0.25, 5.8), V(8.4, HY - 1.0, 4.6)], () => 0.32, 40, 8),
      ...[-1, 1].map((s) => taperTube([V(s * 8.3, HY - 0.95, 4.7), V(s * 9.1, HY - 1.5, 3.2), V(s * 9.5, 3.4, -1), V(s * 9.2, 2.2, -4), V(s * 8.9, 0, -5)], (k) => 0.34 - 0.08 * k, 24, 8)),
      ...[-1, 1].map((s) => put(new THREE.CylinderGeometry(0.42, 0.42, 1.5, 12), s * 4.3, HY + 0.01, 6.63, 0, s * 0.24, Math.PI / 2)),
    ]);
    shades.add(new THREE.Mesh(arms, goldM)); flip.position.set(0, HY, HZ); shades.add(flip); head.add(shades);

    // --- the collar: long points, sequins that turn from pink to violet to turquoise
    const seq = canvasTexture(256, 256, (c) => { c.fillStyle = '#000'; c.fillRect(0, 0, 256, 256); for (let y = 0; y < 17; y++) for (let x = 0; x < 17; x++) { const g = c.createRadialGradient(x * 16 + (y % 2) * 8, y * 16 - 2, 1, x * 16 + (y % 2) * 8, y * 16, 9); g.addColorStop(0, '#fff'); g.addColorStop(0.85, '#999'); g.addColorStop(1, '#000'); c.fillStyle = g; c.beginPath(); c.arc(x * 16 + (y % 2) * 8, y * 16, 8.6, 0, TAU); c.fill(); } }, { linear: true });
    const seqM = patch(mat.std({ color: '#ffffff', roughness: 0.24, metalness: 0.85, envMapIntensity: 1.3, side: THREE.DoubleSide, defines: { USE_UV: '' } } as any), 'sequin', (s) => {
      Object.assign(s.uniforms, { uSeq: { value: seq }, uPl: cPulse, uTm: cTime });
      seq.wrapS = seq.wrapT = THREE.RepeatWrapping;
      s.fragmentShader = 'uniform sampler2D uSeq; uniform float uPl,uTm;\n' + s.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          vec2 sq=vUv*vec2(9.0,2.4); float sh=texture2D(uSeq,sq).r; vec2 si=vec2(floor(sq.x*16.0+0.5*mod(floor(sq.y*16.0+0.5),2.0)),floor(sq.y*16.0+0.5)); float s1=fract(sin(dot(si,vec2(12.98,78.23)))*43758.5), s2=fract(s1*91.7);
          normal=normalize(normal+vec3(s1-0.5,s2-0.5,0.0)*0.55);`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          diffuseColor.rgb=mix(mix(vec3(0.10,0.62,0.78),vec3(0.42,0.10,0.86),smoothstep(0.0,0.5,vUv.y)),vec3(1.0,0.10,0.48),smoothstep(0.4,1.0,vUv.y));`)
        .replace('#include <opaque_fragment>', `float fr=1.0-abs(dot(normalize(vViewPosition),normal));
          outgoingLight*=0.35+0.95*sh; outgoingLight+=diffuseColor.rgb*(0.10+0.25*fr)*sh; float tw=smoothstep(0.93,1.0,fract(s1*7.0+normal.x*1.7+normal.y*1.3+uTm*0.13)); outgoingLight+=tw*sh*vec3(1.0,0.85,0.95)*(0.8+1.6*uPl);
          #include <opaque_fragment>`);
    });
    const collarAt = (u: number, k: number, o: THREE.Vector3) => {
      const s = Math.abs(u), a = Math.PI - u * 2.86, fr = (1 + Math.cos(a)) / 2, tip = Math.max(0, 1 - Math.abs(s - 0.86) / (s > 0.86 ? 0.15 : 0.34));
      const L = 5.6 + 9.2 * Math.pow(tip, 1.35), sa = Math.sin(a), ca = Math.cos(a), r = 6.9 + 0.35 * Math.sin(k * Math.PI * 0.8), out = L * k;
      const lean = Math.sign(u) * clamp01((s - 0.55) / 0.4) * 0.42 * out; // the points swing outwards
      return o.set(sa * (r + out * 0.78) * 1.03 + lean, -11.6 - 4.4 * fr * fr + 1.5 * Math.sin(Math.min(1, k * 2.2) * Math.PI) * (1 - 0.4 * fr) - out * (0.42 + 0.34 * fr) - 0.02 * out * out, -4.1 + ca * (r * 0.93 + out * (0.70 - 0.34 * fr)) + 1.6 * fr * k);
    };
    const collar = new THREE.Group(); collar.add(new THREE.Mesh(sheet(120, 14, collarAt), seqM));
    const cr: THREE.Vector3[] = []; for (let i = 0; i <= 14; i++) cr.push(collarAt(-1, i / 14, V())); for (let i = 1; i <= 110; i++) cr.push(collarAt((i / 110) * 2 - 1, 1, V())); for (let i = 13; i >= 0; i--) cr.push(collarAt(1, i / 14, V()));
    collar.add(new THREE.Mesh(taperTube(cr, () => 0.2, 230, 6), goldM));
    // a star on a chain of beads
    const chain: THREE.BufferGeometry[] = [], path = new THREE.CatmullRomCurve3([V(-6.4, -14.6, 3.2), V(-5.2, -19, 7.2), V(-2.3, -23.4, 9), V(0, -25, 9.4), V(2.3, -23.4, 9), V(5.2, -19, 7.2), V(6.4, -14.6, 3.2)]);
    for (let i = 0; i <= 38; i++) { const p = path.getPointAt(i / 38); chain.push(put(new THREE.IcosahedronGeometry(0.34, 1), p.x, p.y, p.z)); }
    const medal = new THREE.Group(); medal.position.set(0, -25, 9.5);
    const facet: number[] = []; for (let i = 0; i < 10; i++) for (const z of [1, -1]) { const q = (j: number) => { const a = Math.PI / 2 + (j * Math.PI) / 5, r = j % 2 ? 1.5 : 3; return [Math.cos(a) * r, Math.sin(a) * r, 0]; }; facet.push(0, 0, z * 1.15, ...(z > 0 ? [...q(i), ...q(i + 1)] : [...q(i + 1), ...q(i)])); }
    const facetG = new THREE.BufferGeometry(); facetG.setAttribute('position', new THREE.Float32BufferAttribute(facet, 3)); facetG.computeVertexNormals(); put(facetG, 0, -2.6, 0.3); facetG.setAttribute('aId', new THREE.Float32BufferAttribute(Array.from({ length: 60 }, (_, i) => 900 + Math.floor(i / 3)), 1));
    medal.add(new THREE.Mesh(facetG, mirrorM), new THREE.Mesh(put(plate((s) => { star(s, 0, 0, 3.5, 0.52, 0, 0.12); const h = new THREE.Path(); star(h, 0, 0, 2.75, 0.5, 0, 0.08); s.holes.push(h); }, 0.35, 0.16, 3, 2), 0, -2.6, 0), goldM));
    collar.add(new THREE.Mesh(merge(chain), goldM), medal); torso.add(collar);

    // --- glints and foil
    const glintT = canvasTexture(128, 128, (c) => {
      const g = c.createRadialGradient(64, 64, 0, 64, 64, 30); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(255,255,255,0.4)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128);
      c.fillStyle = '#fff'; c.filter = 'blur(1px)'; for (const [l, w, a] of [[62, 4.5, 0], [62, 4.5, Math.PI / 2], [30, 3, Math.PI / 4], [30, 3, -Math.PI / 4]]) { c.save(); c.translate(64, 64); c.rotate(a); c.beginPath(); c.moveTo(-l, 0); c.quadraticCurveTo(0, w * 0.35, 0, w); c.quadraticCurveTo(0, w * 0.35, l, 0); c.quadraticCurveTo(0, -w * 0.35, 0, -w); c.quadraticCurveTo(0, -w * 0.35, -l, 0); c.fill(); c.restore(); }
    });
    const glints = new Particles({ max: 26, map: glintT, blending: 'add', fadeIn: 0.25, fadeOut: 0.6, depthTest: false, renderOrder: 70 }); head.add(glints.mesh);
    const foilT = canvasTexture(256, 64, (c) => {
      const f = (x: number) => { const g = c.createLinearGradient(x + 8, 8, x + 56, 56); g.addColorStop(0, '#ffffff'); g.addColorStop(0.42, '#b9b9b9'); g.addColorStop(0.5, '#ffffff'); g.addColorStop(0.62, '#a8a8a8'); g.addColorStop(1, '#efefef'); return g; };
      c.fillStyle = f(0); c.fillRect(12, 12, 40, 40); c.fillStyle = f(64); c.fillRect(64 + 22, 4, 20, 56); c.fillStyle = f(128); c.beginPath(); c.arc(160, 32, 22, 0, TAU); c.fill();
      c.fillStyle = f(192); c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 12 : 28; c.lineTo(224 + Math.cos(a) * r, 34 + Math.sin(a) * r); } c.fill();
    });
    const foil = new Particles({ max: Math.round(150 * detail), map: foilT, cols: 4, rows: 1, fadeIn: 0.02, fadeOut: 0.2 }); air.add(foil.mesh);
    const COL = [[1, 0.36, 0.72], [0.45, 0.92, 1], [1, 0.82, 0.42], [0.72, 0.5, 1], [0.96, 0.97, 1]];
    const tooth = new THREE.Sprite(new THREE.SpriteMaterial({ map: glintT, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, toneMapped: false })); tooth.renderOrder = 71; head.add(tooth);

    // --- light in the room: spots thrown by a ball above the picture, and cones from the ceiling on the beat
    const uB = { value: 0 }, uCol = { value: new THREE.Color('#ff3fa4') };
    const lights = new Overlay(`
      vec2 b=vec2((uv.x-0.5)*uAspect-0.03, 1.10-uv.y); float D=0.42, d0=length(vec2(b.x,D));
      float lat=atan(b.y,d0), lon=atan(b.x,D)+uTime*0.20; float ly=lat*7.6, row=floor(ly), n=floor(12.0+26.0*cos((row+0.5)/7.6));
      float lx=lon*n/6.28318+hash21(vec2(row,3.0))+0.12*sin(uTime*0.3+row); float id=mod(floor(lx),n); vec2 f=vec2(fract(lx),fract(ly))-0.5;
      float h=hash21(vec2(id,row)), h2=hash21(vec2(id+9.0,row));
      float sp=smoothstep(0.40,0.15,length(f*vec2(1.25,1.05)+(vec2(h,h2)-0.5)*0.22))*step(0.22,h2);
      vec3 c=h<0.27?vec3(1.0,0.30,0.66):h<0.52?vec3(0.25,0.82,1.0):h<0.76?vec3(1.0,0.72,0.28):vec3(0.62,0.38,1.0);
      float fa=1.0-0.62*exp(-dot(p,p)/(uFaceR*uFaceR*0.9));
      vec3 L=c*sp*fa*(0.34+0.30*h2+0.22*uBeat)*(1.0-0.35*b.y/1.1);
      for(int i=0;i<3;i++){ float k=float(i); vec2 q=vec2((uv.x-(0.16+0.34*k))*uAspect,1.08-uv.y); float an=atan(q.x,q.y)-0.34*sin(uTime*0.6+k*2.3); float w=0.115+0.05*k*(2.0-k);
        float cone=smoothstep(w,w*0.15,abs(an))*smoothstep(1.02,0.05,q.y); float on=mod(uB+k,2.0)<1.0?1.0:0.25;
        L+=(k<0.5?vec3(1.0,0.25,0.62):k<1.5?vec3(0.62,0.45,1.0):vec3(0.2,0.75,1.0))*cone*on*(0.07+0.30*uBeat); }
      L+=uCol*uFl*(0.06+0.40*length(p)); col=L*uAmount; a=1.0;`, { blending: 'add', uniforms: { uB, uFl: cFlash, uCol }, head: 'uniform float uB,uFl; uniform vec3 uCol;' });

    const wob = new Wobble(2.1, 0.2, 1), hop = new Spring(0, 3.6, 0.22), up = new Spring(0, 3.2, 0.42), slide = new Spring(0, 3, 0.5), sway = new Wobble(1.7, 0.3, 0.5), v = V(), c = V();
    let last = -1, toothAge = 9, colr = 0, raised = 0;
    return {
      head, torso, air, paint, overlays: [lights],
      grade: { exposure: 0.92, contrast: 1.08, saturation: 1.18, shadows: '#1c0a4a', highlights: '#ffd9ee', toning: 0.24, vignette: 0.6, vignetteColor: '#12032e' },
      update(f, dt, t, reveal, beat) {
        cBeat.value = beat.pos; cPulse.value = beat.pulse; cTime.value = t; cYaw.value.set(f.yaw, f.pitch); uB.value = Math.floor(beat.pos);
        cFlash.value = damp(cFlash.value, 0, 3.2, dt);
        const onBeat = Math.floor(beat.pos) !== last; last = Math.floor(beat.pos);
        // the hat drops in, the ball follows on its spring
        const ph = pop(reveal, 0.05, 0.5, 1.2); wob.step(f, dt); sway.step(f, dt);
        hatPivot.scale.setScalar(ph); hatPivot.position.y = 7.2 + (1 - clamp01(reveal * 2.2)) * 7; hatPivot.rotation.set(-0.11 + wob.rx * 0.10, 0, -0.06 + wob.rz * 0.10);
        if (onBeat) hop.kick(-7); if (f.on.mouthOpen) hop.kick(26);
        hop.step(0, dt); const st = Math.max(0.35, 1 + hop.x * 0.32) * pop(reveal, 0.35, 0.45);
        ballP.rotation.set(wob.rx * 0.7, 0, wob.rz * 0.7); coilM.scale.set(1, st, 1); spin.position.y = coilH * st + 2.3; spin.rotation.y += dt * (0.9 + cFlash.value * 7); spin.scale.setScalar(pop(reveal, 0.4, 0.4));
        // shades
        const ps = pop(reveal, 0.3, 0.45); raised = f.expr.mouthOpen > 0.42 ? 1 : f.expr.mouthOpen < 0.28 ? 0 : raised; up.step(raised, dt); slide.step(clamp01(f.expr.browUp * 1.3) * (1 - clamp01(up.x)), dt);
        shades.scale.setScalar(ps); shades.position.set(0, (1 - ps) * 4 - slide.x * 2.3, slide.x * 0.75); shades.rotation.set(slide.x * 0.07, 0, 0);
        flip.rotation.x = -up.x * Math.max(2.0, Math.min(2.7, 2.3 + f.pitch * 0.8)) + wob.rx * 0.05; flip.position.set(0, HY + clamp01(up.x) * 0.7, HZ + clamp01(up.x) * 2.3); // clears the rim
        // collar
        const pc = pop(reveal, 0.2, 0.55, 1.1); collar.scale.set(lerp(0.7, 1, pc), pc, lerp(0.7, 1, pc)); collar.position.y = -13 * (1 - pc); collar.visible = pc > 0.01; collar.rotation.set(sway.rx * 0.2, 0, sway.rz * 0.2);
        medal.rotation.set(sway.rx * 0.8, Math.sin(t * 0.9) * 0.25, sway.rz * 1.2);
        // glints
        const glint = (x: number, y: number, z: number, s: number, life = 0.45) => glints.emit({ x, y, z, life: life * (0.8 + rnd() * 0.5), s0: s * 0.7, s1: s, rot: rnd() * 0.5 - 0.25, vr: 0.5, r: 1, g: 0.93, b: 0.98 });
        if (onBeat && reveal > 0.7) {
          const q = f.quat; for (let i = 0; i < 3; i++) { const s = hatSpots[Math.floor(rnd() * hatSpots.length)]; v.copy(s.n).applyQuaternion(q); if (v.z < 0.25) continue; v.copy(s.p).applyEuler(hatPivot.rotation).add(hatPivot.position); glint(v.x, v.y, v.z + 0.3, 3 + rnd() * 3.5); }
          if (last % 2 === 0) { v.set(rnd() * 3 - 1.5, 9.9 + spin.position.y + rnd() * 2, 2.4).applyEuler(hatPivot.rotation).add(hatPivot.position); glint(v.x, v.y, v.z, 5); }
        }
        if (onBeat && reveal > 0.8) { mark(f, v, last % 2 ? 345 : 116); glint(v.x, v.y - 0.3 + rnd(), v.z + 0.4, 1.6 + rnd(), 0.4); }
        glints.opacity = reveal; glints.update(dt);
        // the smile sparkles
        toothAge += dt; if ((f.on.smile || (f.expr.smile > 0.55 && toothAge > 1.6)) && f.expr.mouthOpen < 0.6) toothAge = 0;
        const tk = clamp01(toothAge / 0.75); mark(f, v, 13); mark(f, c, 291);
        tooth.position.set(lerp(v.x, c.x, 0.52), lerp(v.y, c.y, 0.35) - 0.25, v.z + 0.5); tooth.scale.setScalar(Math.sin(tk * Math.PI) * 6.5 * reveal + 0.001); (tooth.material as THREE.SpriteMaterial).rotation = tk * 0.9; tooth.visible = tk < 1;
        // the cannons
        if (f.on.mouthOpen) {
          cFlash.value = 1; colr = (colr + 1) % 4; uCol.value.setRGB(COL[colr][0], COL[colr][1], COL[colr][2]);
          const n = Math.round(110 * detail);
          for (let i = 0; i < n; i++) {
            const s = i % 2 ? 1 : -1, c = COL[Math.floor(rnd() * 5)], sp = 45 + rnd() * 85, a = 0.1 + rnd() * 0.75, big = rnd();
            foil.emit({ x: s * (17 + rnd() * 3), y: -20 + rnd() * 3, z: -3 + rnd() * 6 - 5, vx: -s * Math.sin(a) * sp * 0.35 + s * rnd() * 14, vy: Math.cos(a) * sp + 28, vz: (rnd() - 0.62) * 34, life: 2 + rnd() * 1.4, s0: 1.1 + big * 1.6, s1: 1.1 + big * 1.6, rot: rnd() * 6, vr: rnd() * 8 - 4, r: c[0], g: c[1], b: c[2], frame: Math.floor(rnd() * 4), gravity: 66, drag: 1.25, sway: 9, tumble: 0.95 });
          }
        }
        // a few pieces always float beside the head
        foil.stream(4 * detail, dt, () => { const s = rnd() < 0.5 ? -1 : 1, c = COL[Math.floor(rnd() * 5)]; return { x: s * (13 + rnd() * 14), y: 28, z: -14 + rnd() * 16, vy: -7 - rnd() * 6, life: 5, s0: 1 + rnd() * 0.9, rot: rnd() * 6, vr: rnd() * 3, r: c[0], g: c[1], b: c[2], frame: Math.floor(rnd() * 4), sway: 6, tumble: 0.95 }; });
        foil.opacity = reveal; foil.update(dt);
      },
    };
  },
};
export default def;
