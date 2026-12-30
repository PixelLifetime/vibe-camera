import { THREE, V, mat, ball, put, taperTube, noise3, onHead, headShell, canvasTexture, patch, Particles, FacePaint, Overlay, Spring, Wobble, mark, pop, clamp01, damp, lerp, smooth01, softDot, TAU, type VibeDef } from '../kit/index.ts';

/** Personal Cloud: a small, grumpy, fluffy cloud that rains on one person only, and whose weather is that person's mood. */

const pics = new Map<string, THREE.Texture>();
/** Pictures are drawn once and shared by all instances. */
const pic = (id: string, make: () => THREE.Texture) => { let t = pics.get(id); if (!t) pics.set(id, (t = make())); return t; };
const tones = new Map<string, THREE.Color>();
/** A colour made once and shared: never change it in place. */
const C = (s: string) => { let c = tones.get(s); if (!c) tones.set(s, (c = new THREE.Color(s))); return c; };
type Ink = THREE.ColorRepresentation | ((c: THREE.Color, u: number, v: number, p: THREE.Vector3, n: THREE.Vector3) => void);
/** Grid surface at(u, v), both 0..1; `closed` joins u = 0 and u = 1. */
function grid(nu: number, nv: number, at: (u: number, v: number, o: THREE.Vector3) => void, closed = false) {
  const pos = new Float32Array((nu + 1) * (nv + 1) * 3), uv = new Float32Array((nu + 1) * (nv + 1) * 2), idx: number[] = [], p = V();
  for (let i = 0, k = 0; i <= nv; i++) for (let j = 0; j <= nu; j++, k++) { at(j / nu, i / nv, p); p.toArray(pos, k * 3); uv[k * 2] = j / nu; uv[k * 2 + 1] = i / nv; }
  for (let i = 0; i < nv; i++) for (let j = 0; j < nu; j++) { const a = i * (nu + 1) + j, b = a + nu + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  if (closed) { const n = g.attributes.normal as THREE.BufferAttribute, w = V(); for (let i = 0; i <= nv; i++) { const a = i * (nu + 1), b = a + nu; w.set(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize(); n.setXYZ(a, w.x, w.y, w.z); n.setXYZ(b, w.x, w.y, w.z); } }
  return g;
}
/** Many small parts in one draw call; each vertex has a colour, roughness, metalness, own light and a joint (an Object3D that may move). */
class Bag {
  private pos: number[] = []; private nor: number[] = []; private col: number[] = []; private aux: number[] = []; private idx: number[] = [];
  add(g: THREE.BufferGeometry, ink: Ink, joint = 0, rough = 0.6, metal = 0, glow = 0) {
    const P = g.attributes.position.array, N = g.attributes.normal.array, U = g.attributes.uv?.array, I = g.index?.array, base = this.pos.length / 3, n = P.length / 3, p = V(), m = V(), c = new THREE.Color(), fn = typeof ink === 'function' ? ink : null;
    if (!fn) c.set(ink as THREE.ColorRepresentation);
    for (let i = 0, k = 0; i < n; i++, k += 3) {
      if (fn) fn(c, U ? U[i * 2] : 0, U ? U[i * 2 + 1] : 0, p.set(P[k], P[k + 1], P[k + 2]), m.set(N[k], N[k + 1], N[k + 2]));
      this.pos.push(P[k], P[k + 1], P[k + 2]); this.nor.push(N[k], N[k + 1], N[k + 2]); this.col.push(c.r, c.g, c.b); this.aux.push(joint, rough, metal, glow);
    }
    if (I) for (let i = 0; i < I.length; i++) this.idx.push(base + I[i]); else for (let i = 0; i < n; i++) this.idx.push(base + i);
    g.dispose(); return this;
  }
  /** `skins`: two live colours for parts with own light 2 (lids) and 3 (brows). */
  mesh(joints: THREE.Object3D[], o: THREE.MeshStandardMaterialParameters = {}, skins?: { uLid: THREE.IUniform; uBrow: THREE.IUniform }) {
    const g = new THREE.BufferGeometry(), f = (a: number[], n = 3) => new THREE.Float32BufferAttribute(a, n);
    g.setAttribute('position', f(this.pos)); g.setAttribute('normal', f(this.nor)); g.setAttribute('color', f(this.col)); g.setAttribute('aux', f(this.aux, 4)); g.setIndex(this.idx);
    const m = patch(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, ...o }), 'bagg' + joints.length + (skins ? 'k' : ''), (s) => {
      s.uniforms.uJ = { value: joints.map((j) => j.matrixWorld) }; if (skins) Object.assign(s.uniforms, skins);
      s.vertexShader = `attribute vec4 aux; varying vec3 vRM; uniform mat4 uJ[${joints.length}];\n` + s.vertexShader.replace('#include <beginnormal_vertex>', 'mat4 jm=uJ[int(aux.x+0.5)]; vec3 objectNormal=mat3(jm)*normal;').replace('#include <begin_vertex>', 'vec3 transformed=(jm*vec4(position,1.0)).xyz; vRM=aux.yzw;');
      if (skins) s.fragmentShader = 'uniform vec3 uLid,uBrow;\n' + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\nfloat own=vRM.z; if(own>1.5) diffuseColor.rgb*=own>2.5?uBrow:uLid;');
      s.fragmentShader = 'varying vec3 vRM;\n' + s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor=vRM.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vRM.y;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=diffuseColor.rgb*(vRM.z>1.5?0.45:vRM.z);');
    });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; return mesh;
  }
}

// ---------------------------------------------------------------- the cloud: soft balls, each one a square that the shader makes round, ragged and lit
const PUFF_V = `
  attribute vec3 aC; attribute vec4 aB; attribute vec3 aO; varying vec2 vQ; varying vec3 vC,vO,vX,vY,vZ,vL; varying vec4 vB;
  void main(){ vec4 c=modelViewMatrix*vec4(aC,1.0); float s=length(modelViewMatrix[0].xyz),r=aB.x*s; vZ=normalize(-c.xyz); vX=normalize(cross(vec3(0.0,1.0,0.0),vZ)); vY=cross(vZ,vX);
    vQ=position.xy*1.22; vC=c.xyz; vL=aC; vB=vec4(r,aB.yzw); vO=normalize((modelViewMatrix*vec4(aO,0.0)).xyz+vec3(0.0,0.0,1e-4)); gl_Position=r<0.01?vec4(2.0,2.0,2.0,1.0):projectionMatrix*vec4(c.xyz+(vX*vQ.x+vY*vQ.y)*r,1.0); }`;
const PUFF_F = `
  struct DirL{ vec3 direction; vec3 color; }; uniform DirL directionalLights[NUM_DIR_LIGHTS]; struct HemiL{ vec3 direction; vec3 skyColor; vec3 groundColor; }; uniform HemiL hemisphereLights[NUM_HEMI_LIGHTS];
  uniform mat4 projectionMatrix; uniform sampler2D uN; uniform float uT,uFade,uSun,uFlash,uRoom; uniform vec3 uDark,uMid,uLit,uFP; varying vec2 vQ; varying vec3 vC,vO,vX,vY,vZ,vL; varying vec4 vB;
  void main(){ float d=length(vQ); vec2 w=vQ/(1.0+sqrt(max(0.0,1.5-d*d)))*(0.16+0.045*vB.x)+vB.z*vec2(7.3,3.1); vec3 n1=texture2D(uN,w+vec2(uT*0.008,0.0)).rgb,n2=texture2D(uN,w*2.6-vec2(uT*0.014,uT*0.005)).rgb;
    float h=n1.b*0.66+n2.b*0.34,R=0.72+0.50*h,dd=d/R; if(dd>1.0) discard; float nz=sqrt(1.0-dd*dd); vec2 g=(n1.rg-0.5)*1.0+(n2.rg-0.5)*0.6;
    vec3 nb=vX*vQ.x/R+vY*vQ.y/R+vZ*nz; vec3 N=normalize(mix(nb,vO,0.42)-(vX*g.x+vY*g.y)*0.55);
    // one depth for each ball, in the order they are drawn: soft edges then never cut into each other
    vec4 cp=projectionMatrix*vec4(vC+vZ*(1.0+vB.w),1.0); gl_FragDepth=clamp(cp.z/cp.w*0.5+0.5,0.0,1.0);
    // light wraps round soft things; the hollows between the balls stay a shade deeper
    vec3 key=directionalLights[0].color,sky=hemisphereLights[0].skyColor; float room=clamp(dot(key+sky,vec3(0.12)),uRoom,1.06);
    float l=clamp(dot(N,normalize(directionalLights[0].direction+vec3(0.0,0.35,0.0)))*0.5+0.5,0.0,1.0); l=mix(l,l*l,0.35)*mix(0.62,1.06,vB.y)*(0.80+0.34*h); float rag=smoothstep(1.0,0.35,dd); l*=mix(0.86,1.0,rag);
    vec3 col=mix(uDark,uMid,smoothstep(0.10,0.46,l)); col=mix(col,uLit,smoothstep(0.42,0.86,l)); col*=room*mix(vec3(1.0),key/max(0.2,max(key.r,max(key.g,key.b))),0.35);
    float rim=pow(1.0-abs(dot(normalize(nb),vZ)),2.0)*smoothstep(-0.2,0.7,vO.y); col+=vec3(1.0,0.72,0.42)*rim*uSun*0.55; float fd=length(vL-uFP); col+=vec3(0.72,0.80,1.0)*uFlash*(1.5*exp(-fd*fd*0.045)+0.28);
    float a=smoothstep(1.0,0.42,dd)*uFade; gl_FragColor=vec4(col*a,a); }`;
/** Tileable soft noise: slope in red and green, height in blue. */
const noisePic = () => {
  const S = 128, H = new Float32Array(S * S), lat = (o: number) => { const n = 5 * 2 ** o, r = Array.from({ length: n * n }, () => Math.random()), f = (t: number) => t * t * (3 - 2 * t); return (x: number, y: number) => { const i = Math.floor(x * n), j = Math.floor(y * n), u = f(x * n - i), v = f(y * n - j), q = (a: number, b: number) => r[((b + n) % n) * n + ((a + n) % n)]; return lerp(lerp(q(i, j), q(i + 1, j), u), lerp(q(i, j + 1), q(i + 1, j + 1), u), v); }; };
  const L = [lat(0), lat(1), lat(2)]; let lo = 9, hi = -9; for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let v = 0; L.forEach((l, o) => { const b = 1 - Math.abs(l(x / S, y / S) * 2 - 1); v += b * 0.56 ** o; }); H[y * S + x] = v; lo = Math.min(lo, v); hi = Math.max(hi, v); }
  const d = new ImageData(S, S); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const k = y * S + x, q = (a: number, b: number) => (H[((b + S) % S) * S + ((a + S) % S)] - lo) / (hi - lo); d.data.set([128 + (q(x + 1, y) - q(x - 1, y)) * 480, 128 - (q(x, y + 1) - q(x, y - 1)) * 480, q(x, y) * 255, 255], k * 4); }
  return canvasTexture(S, S, (c) => c.putImageData(d, 0, 0), { linear: true, repeat: [1, 1] });
};
interface Puff { x: number; y: number; z: number; r: number; ao: number; seed: number; ox: number; oy: number; oz: number; kind: number }

/** Rain: each drop falls, lands on the hat, the shoulders or far below, and splashes; all of it in the shader. */
const RAIN_V = `attribute vec4 aR; attribute vec2 aS; uniform float uFall,uAmt,uWind,uTop; varying vec2 vP; varying vec3 vK;
  void main(){ float C=64.0; float d=fract(aS.x+uFall*(0.85+0.3*aS.y)/C)*C, D=uTop-aR.z; vP=position.xy*2.0; float on=step(aS.y,uAmt); vec4 mv;
    if(d<D){ vec3 p=vec3(aR.x+uWind*d*0.45,uTop-d,aR.y); mv=modelViewMatrix*vec4(p,1.0); vec2 ax=normalize(vec2(-uWind*0.45,1.0)); float L=1.9+2.0*aS.y; mv.xy+=ax*position.y*L*2.0*min(1.0,d*0.5)+vec2(ax.y,-ax.x)*position.x*0.34; vK=vec3(0.0,0.0,on*min(1.0,d*0.25)); }
    else { float k=(d-D)/7.0; vec3 p=vec3(aR.x+uWind*D*0.45,aR.z,aR.y); mv=modelViewMatrix*vec4(p,1.0); mv.xy+=position.xy*(1.9+2.6*min(k,1.0))+vec2(0.0,0.6); vK=vec3(1.0,k,on*step(k,1.0)*aR.w); }
    gl_Position=vK.z<0.01?vec4(2.0,2.0,2.0,1.0):projectionMatrix*mv; }`;
const RAIN_F = `uniform vec3 uCol; uniform float uFade; varying vec2 vP; varying vec3 vK;
  void main(){ float a; if(vK.x<0.5){ a=smoothstep(1.0,0.1,abs(vP.x))*smoothstep(1.0,-0.6,vP.y)*smoothstep(-1.0,-0.86,vP.y)*0.95; }
    else { float k=vK.y; vec2 q=vP; float e=length(vec2(q.x,(q.y+0.45)*2.6)); a=smoothstep(0.12,0.0,abs(e-0.25-0.55*k))*(1.0-k)*0.45; vec2 s=q+vec2(0.0,0.52); float r=length(s),th=atan(s.x,s.y); a+=smoothstep(0.45,0.98,cos(th*11.0))*smoothstep(1.42,1.25,abs(th))*smoothstep(0.0,0.06,r-0.25-0.75*k)*smoothstep(0.42,0.10,r-0.25-0.75*k)*(1.0-k); a*=1.3; }
    a=clamp(a*vK.z*uFade,0.0,1.0); if(a<0.01) discard; gl_FragColor=vec4(uCol*a,a*0.9); }`;

const airPic = () => canvasTexture(256, 256, (c) => {
  // two autumn leaves, a drop, a sleepy letter
  const leaf = (ox: number, oy: number, a: string, b: string, lob: number) => { c.save(); c.translate(ox + 64, oy + 64); c.beginPath(); c.moveTo(0, 54); for (let s = 0; s < 2; s++) for (let i = 0; i <= 24; i++) { const t = s ? 1 - i / 24 : i / 24, w = Math.sin(Math.PI * Math.pow(t, 0.8)) * 34 * (1 + lob * Math.sin(t * 22)) * (s ? -1 : 1); c.lineTo(w, 44 - t * 98); } c.closePath(); const g = c.createLinearGradient(-30, 40, 30, -50); g.addColorStop(0, a); g.addColorStop(1, b); c.fillStyle = g; c.fill(); c.strokeStyle = 'rgba(90,40,10,0.55)'; c.lineWidth = 3; c.beginPath(); c.moveTo(0, 60); c.lineTo(0, -46); for (let i = 0; i < 4; i++) { const y = 26 - i * 20; c.moveTo(0, y); c.lineTo(20, y - 16); c.moveTo(0, y); c.lineTo(-20, y - 16); } c.stroke(); c.restore(); };
  leaf(0, 0, '#d9541e', '#ffb02e', 0); leaf(128, 0, '#7f9a2a', '#e8c83c', 0.16);
  const g = c.createRadialGradient(56, 200, 4, 64, 206, 40); g.addColorStop(0, '#ffffff'); g.addColorStop(0.5, '#bfe0f7'); g.addColorStop(1, '#6fa5cf'); c.fillStyle = g; c.beginPath(); c.moveTo(64, 140); c.bezierCurveTo(74, 170, 98, 184, 98, 208); c.arc(64, 208, 34, 0, Math.PI); c.bezierCurveTo(30, 184, 54, 170, 64, 140); c.fill();
  c.lineCap = c.lineJoin = 'round'; for (const [w, s] of [[26, 'rgba(70,86,130,0.9)'], [15, '#eef4ff']] as const) { c.strokeStyle = s; c.lineWidth = w; c.beginPath(); c.moveTo(166, 162); c.lineTo(218, 162); c.lineTo(166, 222); c.lineTo(220, 222); c.stroke(); }
});
/** Water beads on rubber, as a height map. */
const beadPic = () => canvasTexture(512, 512, (c, w, h) => {
  c.fillStyle = '#606060'; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 520; i++) { const x = Math.random() * w, y = Math.random() * h, r = 1.6 + 6.5 * Math.random() ** 3; const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, '#f4f4f4'); g.addColorStop(0.6, '#c4c4c4'); g.addColorStop(1, '#606060'); c.fillStyle = g; c.beginPath(); c.ellipse(x, y, r, r * (1 + Math.random() * 0.5), 0, 0, TAU); c.fill(); }
}, { linear: true, repeat: [1, 1] });
const sunPic = () => canvasTexture(256, 256, (c) => {
  const g = c.createRadialGradient(128, 128, 0, 128, 128, 128); g.addColorStop(0, 'rgba(255,250,224,1)'); g.addColorStop(0.24, 'rgba(255,226,140,0.95)'); g.addColorStop(0.34, 'rgba(255,196,96,0.42)'); g.addColorStop(1, 'rgba(255,170,70,0)'); c.fillStyle = g; c.fillRect(0, 0, 256, 256);
  c.globalCompositeOperation = 'lighter'; for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU, w = i % 2 ? 0.05 : 0.085, L = i % 2 ? 100 : 126, q = c.createRadialGradient(128, 128, 30, 128, 128, L); q.addColorStop(0, 'rgba(255,220,130,0.55)'); q.addColorStop(1, 'rgba(255,190,90,0)'); c.fillStyle = q; c.beginPath(); c.moveTo(128, 128); c.arc(128, 128, L, a - w, a + w); c.fill(); }
});

const def: VibeDef = {
  id: 'cloud',
  colors: ['#5b8fc9', '#ffd84a'],
  create({ rnd, detail }) {
    const head = new THREE.Group(), air = new THREE.Group(), sky = new THREE.Group(); air.add(sky);
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = V(), P = V(), q = V(), v = V();

    // --- the cloud's body: lobes covered with balls; the front stays calm so that the face can live there
    const lobes = [[0, 0.2, 0.3, 5.3], [-5.4, -0.5, 0.2, 4.1], [5.5, -0.3, 0, 4.2], [-9.2, -1.7, -0.2, 2.6], [9.4, -1.5, -0.3, 2.7], [-2.6, 3.7, -0.6, 3.5], [2.9, 3.4, -0.7, 3.2]], puffs: Puff[] = [];
    lobes.forEach(([lx, ly, lz, lr], li) => {
      const n = Math.round(lr * lr * (detail > 0.75 ? 0.98 : 0.62));
      for (let i = 0; i < n; i++) {
        const yy = 1 - ((i + 0.5) / n) * 2, a = i * 2.39996 + li, rr = Math.sqrt(1 - yy * yy); P.set(Math.cos(a) * rr, yy, Math.sin(a) * rr); if (P.z < -0.55) continue;
        q.copy(P).multiplyScalar(lr * 0.78).add(v.set(lx, ly, lz)); if (q.y < -3.1) q.y = -3.1 - (q.y + 3.1) * 0.25; if (lobes.some(([x, y, z, r], k) => k !== li && Math.hypot(q.x - x, q.y - y, q.z - z) < r * 0.62)) continue;
        const face = Math.abs(q.x) < 4.6 && Math.abs(q.y - 0.1) < 2.7 && q.z > 2.2; if (face) continue;
        const r = lr * (0.40 + 0.18 * rnd()) + 0.35; P.set(q.x * 0.55, q.y * 1.1 + 0.6, 3.2 + q.z * 0.5).normalize(); puffs.push({ x: q.x, y: q.y, z: q.z, r, ao: clamp01(0.52 + q.y * 0.085 + rnd() * 0.14), seed: rnd(), ox: P.x, oy: P.y, oz: P.z, kind: 0 });
      }
      puffs.push({ x: lx, y: ly, z: lz - 0.4, r: lr * 0.94, ao: 0.62, seed: rnd(), ox: 0, oy: 0.4, oz: 1, kind: 0 });
    });
    // a smooth cushion for the face, two cheeks that fill with air, then small clouds at both ends of the rainbow
    for (const [x, y, z, r] of [[0, 0.7, 1.9, 4.2], [-2.7, 0.1, 2.1, 3.2], [2.7, 0.1, 2.1, 3.2]]) puffs.push({ x, y, z, r, ao: 0.74, seed: rnd(), ox: x * 0.08, oy: 0.35, oz: 1, kind: 0 });
    for (const s of [-1, 1]) puffs.push({ x: s * 3.2, y: -1.5, z: 3.6, r: 1.7, ao: 0.66, seed: rnd(), ox: s * 0.3, oy: 0.3, oz: 1, kind: 1 });
    const bodyN = puffs.length, max = bodyN + 10;
    for (const s of [-1, 1]) for (const [dx, dy, dz, r] of [[0, 0, 0, 2.0], [-1.6, -0.5, 0.3, 1.5], [1.6, -0.4, 0.2, 1.6], [0.5, 1.0, -0.4, 1.4], [-0.6, -0.5, 1.2, 1.3]]) puffs.push({ x: s * 12.2 + dx, y: 6.0 + dy, z: -1.6 + dz, r: r * 0.95, ao: 0.7 + dy * 0.12, seed: rnd(), ox: dx * 0.3, oy: 0.5, oz: 1, kind: 2 });
    const uDark = new THREE.Color(), uMid = new THREE.Color(), uLit = new THREE.Color();
    const puffM = new THREE.ShaderMaterial({ uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.lights, { uN: { value: null }, uT: { value: 0 }, uFade: { value: 1 }, uSun: { value: 0 }, uRoom: { value: 0.8 }, uFlash: { value: 0 }, uDark: { value: null }, uMid: { value: null }, uLit: { value: null }, uFP: { value: V() } }]), vertexShader: PUFF_V, fragmentShader: PUFF_F, lights: true, transparent: true, depthWrite: true, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
    const U = puffM.uniforms; U.uN.value = pic('noise', noisePic); U.uDark.value = uDark; U.uMid.value = uMid; U.uLit.value = uLit;
    const heap = (n: number, order: number) => {
      const g = new THREE.InstancedBufferGeometry(), pl = new THREE.PlaneGeometry(2, 2); g.index = pl.index; g.setAttribute('position', pl.attributes.position); const at = (k: number) => new THREE.InstancedBufferAttribute(new Float32Array(n * k), k).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute, c = at(3), b = at(4), o = at(3);
      g.setAttribute('aC', c); g.setAttribute('aB', b); g.setAttribute('aO', o); g.instanceCount = n; const mesh = new THREE.Mesh(g, puffM); mesh.frustumCulled = false; mesh.renderOrder = order; return { mesh, c, b, o };
    };
    const body = heap(bodyN, 10), ends = heap(max - bodyN, 8); sky.add(body.mesh); head.add(ends.mesh); const ord = Array.from({ length: bodyN }, (_, i) => i), key = new Float32Array(bodyN), far = (i: number, j: number) => key[i] - key[j];

    // --- its face: heavy lids, brows of wool, a mouth that can do everything
    const J = Object.fromEntries(['face', 'eyeL', 'eyeR', 'lidL', 'lidR', 'lowL', 'lowR', 'browL', 'browR', 'pink', 'brolly', 'canopy'].map((n) => [n, new THREE.Group()])) as Record<string, THREE.Group>, JN = Object.keys(J), id = (n: string) => JN.indexOf(n), rootF = new THREE.Group(), rootB = new THREE.Group();
    rootF.add(J.face); J.face.add(J.eyeL, J.eyeR, J.lidL, J.lidR, J.lowL, J.lowR, J.browL, J.browR, J.pink); rootB.add(J.brolly); J.brolly.add(J.canopy);
    const fb = new Bag();
    for (const [n, s] of [['L', 1], ['R', -1]] as const) {
      for (const k of ['eye', 'lid', 'low']) J[k + n].position.set(s * 1.95, 0.9, 5.35);
      fb.add(put(ball(1, 4), 0, 0, 0, 0, 0, 0, [1.4, 1.36, 1.05]), '#fbfdff', id('eye' + n), 0.12, 0, 0.42);
      const lens = (r: number, z: number, x = 0, y = 0, hr = r) => put(ball(1, 3), x, y, z, 0, 0, 0, [r, hr, 0.14]);
      fb.add(lens(0.78, 0.93), '#2c4a86', id('eye' + n), 0.1).add(lens(0.50, 0.985), '#0c1022', id('eye' + n), 0.06).add(lens(0.24, 1.08, 0.26, 0.30), '#ffffff', id('eye' + n), 0.1, 0, 0.8);
      const lid = (up: number) => grid(18, 8, (u, w, o) => { const a = u * Math.PI, b = w * Math.PI * 0.5; const g = up > 0 ? 1 : 0.985; o.set(Math.cos(a) * 1.52 * g, up * Math.sin(a) * Math.cos(b) * 1.47 * g, Math.sin(a) * Math.sin(b) * 1.42 * g); });
      fb.add(lid(1), (c, _u, w) => { c.setScalar(w > 0.9 ? 0.22 : 1 - 0.45 * smooth01((w - 0.62) * 3)); }, id('lid' + n), 0.9, 0, 2).add(lid(-1), (c, _u, w) => { c.setScalar(1 - 0.3 * smooth01((w - 0.75) * 4)); }, id('low' + n), 0.9, 0, 2);
      J['brow' + n].position.set(s * 2.0, 3.0, 5.7); for (let i = 0; i < 7; i++) { const x = (i / 6) * 2 - 1; fb.add(put(ball(1, 2), x * 1.35, 0.16 * (1 - x * x) + 0.08 * noise3(i, s, 1), 0.2 * (1 - x * x), 0, 0, 0, [0.46, 0.40 + 0.18 * (1 - Math.abs(x)), 0.36]), (c, _u, _v, _p, m) => { c.setScalar(0.85 + 0.3 * m.y); }, id('brow' + n), 0.95, 0, 3); }
      fb.add(put(ball(1, 3), s * 3.6, -0.75, 5.75, 0, s * 0.45, 0, [0.95, 0.6, 0.2]), '#ff9fb0', id('pink'), 0.9, 0, 0.1);
    }
    // the tiny umbrella on the hat's brim: eight ribs, a hooked handle; the canopy can turn inside out
    fb.add(taperTube([V(0, 0, 0), V(0, 3, 0), V(0, 6.4, 0)], () => 0.13, 8, 7), '#f4e3c0', id('brolly'), 0.4).add(taperTube([V(0, 0.2, 0), V(0, -0.8, 0), V(0.5, -1.3, 0), V(1, -0.8, 0)], () => 0.19, 12, 7), '#8a4b22', id('brolly'), 0.35).add(put(ball(0.26, 2), 0, 6.55, 0), '#ffd84a', id('brolly'), 0.3);
    const uLid = { value: new THREE.Color() }, uBrow = { value: new THREE.Color() }, faceM = fb.mesh(JN.map((n) => J[n]), {}, { uLid, uBrow }), brollyFlip = { value: 0 }, uFlap = { value: 0 }; sky.add(faceM);
    faceM.renderOrder = 12;
    // the parts of the umbrella live in head space, the face in cloud space: two meshes share the drawing by index range
    const total = faceM.geometry.index!.count, cut = (() => { const aux = faceM.geometry.attributes.aux, ix = faceM.geometry.index!; for (let i = 0; i < total; i++) if (aux.getX(ix.getX(i)) >= id('brolly')) return i; return total; })();
    const poleG = faceM.geometry.clone(); poleG.setDrawRange(cut, total - cut); faceM.geometry.setDrawRange(0, cut); const pole = new THREE.Mesh(poleG, faceM.material); pole.frustumCulled = false; head.add(pole);
    const canopyG = grid(48, 8, (u, w, o) => { const a = u * TAU; o.set(Math.sin(a) * w, a, Math.cos(a) * w); }, true);
    const canopyM = patch(mat.std({ roughness: 0.55, side: THREE.DoubleSide, vertexColors: true, envMapIntensity: 0.8 }), 'canopy', (s) => {
      Object.assign(s.uniforms, { uFlip: brollyFlip, uFlap }); const f = `vec3 can(vec3 p){ float w=length(p.xz),a=p.y; float rib=abs(sin(a*4.0)); float dome=mix(-1.0,1.25,uFlip); float r=3.7*sin(w*1.25)/sin(1.25)*(1.0-0.10*rib*w)*(1.0-0.28*uFlip*w); float y=6.3+dome*(1.0-cos(w*1.25))*2.9+rib*w*0.32*dome*-1.0+0.18*sin(uFlap*30.0+a*3.0)*w*uFlip; vec2 d=w>0.001?p.xz/w:vec2(0.0); return vec3(d.x*r,y,d.y*r); }`;
      s.vertexShader = `uniform float uFlip,uFlap;\n${f}\n` + s.vertexShader.replace('#include <beginnormal_vertex>', `vec3 c0=can(position); float a0=position.y,w0=max(0.02,length(position.xz)); vec3 c1=can(vec3(sin(a0+0.05)*w0,a0+0.05,cos(a0+0.05)*w0))-can(vec3(sin(a0-0.05)*w0,a0-0.05,cos(a0-0.05)*w0)),c2=can(vec3(sin(a0)*(w0+0.05),a0,cos(a0)*(w0+0.05)))-can(vec3(sin(a0)*(w0-0.05),a0,cos(a0)*(w0-0.05))); vec3 objectNormal=normalize(cross(c1,c2));`).replace('#include <begin_vertex>', 'vec3 transformed=c0;');
    });
    { const n = canopyG.attributes.position.count, col = new Float32Array(n * 3), c = new THREE.Color(); for (let i = 0; i < n; i++) { const u = canopyG.attributes.uv.getX(i), w = canopyG.attributes.uv.getY(i); c.copy(Math.floor(u * 7.999) % 2 ? C('#fff4e2') : C('#f0473c')); if (w > 0.95) c.copy(C('#c42b2b')); c.toArray(col, i * 3); } canopyG.setAttribute('color', new THREE.BufferAttribute(col, 3)); }
    const brolly = new THREE.Group(), canopy = new THREE.Mesh(canopyG, canopyM); canopy.frustumCulled = false; brolly.add(canopy); head.add(brolly);
    // mouth: a strip between two moving lines, with a dark edge behind it
    const MN = 20, mouthG = new THREE.BufferGeometry(), mp = new Float32Array((MN + 1) * 5 * 3), mc = new Float32Array((MN + 1) * 5 * 3), mi: number[] = [];
    for (let i = 0; i < MN; i++) { const a = i * 5; for (const k of [2, 3]) mi.push(a + k, a + k + 1, a + k + 5, a + k + 5, a + k + 1, a + k + 6); mi.push(a, a + 1, a + 5, a + 5, a + 1, a + 6); }
    for (let i = 0; i <= MN; i++) for (const [k, s] of [[0, '#2a2138'], [1, '#2a2138'], [2, '#4a1226'], [3, '#7c1d38'], [4, '#ff8094']] as const) C(s).toArray(mc, (i * 5 + k) * 3);
    mouthG.setAttribute('position', new THREE.BufferAttribute(mp, 3).setUsage(THREE.DynamicDrawUsage)); mouthG.setAttribute('color', new THREE.BufferAttribute(mc, 3)); mouthG.setIndex(mi);
    const mouth = new THREE.Mesh(mouthG, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })); mouth.frustumCulled = false; mouth.renderOrder = 13; sky.add(mouth);
    const speak = (w: number, curve: number, open: number, wob: number, x0: number, y0: number, z0: number) => {
      for (let i = 0; i <= MN; i++) { const x = (i / MN) * 2 - 1, e = Math.sqrt(Math.max(0, 1 - x * x)), up = y0 + curve * (x * x - 0.45) + wob * Math.sin(x * 11), lo = up - Math.max(0.03, open) * e, X = x0 + x * w, z = z0 - 0.28 * x * x, b = 0.17 * (0.55 + 0.45 * e), wide = 1 + 0.17 / Math.max(0.3, w); const set = (k: number, a: number, y: number, zz: number) => { const o = (i * 5 + k) * 3; mp[o] = a; mp[o + 1] = y; mp[o + 2] = zz; };
        set(0, x0 + x * w * wide, up + b, z - 0.05); set(1, x0 + x * w * wide, lo - b, z - 0.05); set(2, X, up, z); set(3, X, lerp(up, lo, 0.55), z); set(4, X, lo, z); }
      mouthG.attributes.position.needsUpdate = true;
    };

    // --- yellow rain hat: glossy rubber in six panels, a wide brim that sheds the water
    const hat = new THREE.Group(); head.add(hat);
    const rimY = (a: number) => lerp(3.3, 7.0, 0.5 + 0.5 * Math.cos(a)) - 0.7 * Math.sin(a) ** 2, brim = (a: number, s: number, off: number, o: THREE.Vector3) => {
      // the front is folded up like a sailor's, the sides and the back slope down to shed the water
      const f = 0.5 + 0.5 * Math.cos(a), F = smooth01((Math.cos(a) - 0.34) / 0.44), sd = Math.sin(a) ** 2, L = lerp(lerp(8.6, 6.0, f), 5.0, F) + 0.5 * sd, x = Math.sin(a), z = Math.cos(a); let r = 0, y = 0; const n = 9, ds = (L * s) / n; let ph = 0;
      for (let i = 0; i < n; i++) { const k = ((i + 0.5) / n) * s; ph = lerp(-0.80 * Math.sin(Math.min(1, k * 1.7) * 1.57) + 0.62 * smooth01((k - 0.68) / 0.32) + 0.10 * Math.sin(a * 5 + 1) * k, lerp(-0.25, 1.52, smooth01(k / 0.5)) + 0.18 * smooth01((k - 0.6) / 0.4), F); r += Math.cos(ph) * ds; y += Math.sin(ph) * ds; }
      r -= Math.sin(ph) * off; y += Math.cos(ph) * off; return o.set(x * (9.5 + r), rimY(a) + y, z * ((z > 0 ? 8.7 : 11) + r) - 3);
    };
    const seamAt = (a: number, w: number) => Math.exp(-(((((a / TAU) * 6 + 6.5) % 1 - 0.5) / w) ** 2));
    const N1 = 11, N2 = 21, N3 = 36, hatG = grid(96, N3, (u, w, o) => {
      const a = (u * 2 - 1) * Math.PI, i = Math.round(w * N3);
      if (i <= N1) brim(a, i / N1, -0.13, o); else if (i <= N2) brim(a, 1 - (i - N1) / (N2 - N1), 0.13, o);
      else { const k = (i - N2) / (N3 - N2), t = k * Math.PI * 0.5, seam = seamAt(a, 0.05), r = Math.pow(Math.cos(t), 0.70), x = Math.sin(a), z = Math.cos(a), g = 0.30 * seam * (1 - k * 0.7) + 0.35 * Math.sin(Math.min(1, k * 1.6) * Math.PI) - 0.10; o.set(x * (9.5 * r + g), rimY(a) * (1 - Math.min(1, k * 1.8)) + lerp(6.2, 16.1, Math.sin(t)) * Math.min(1, k * 1.8) + g * 0.5, z * ((z > 0 ? 8.7 : 11) * r + g) - 3); }
    }, true);
    { const uv = hatG.attributes.uv, n = uv.count, col = new Float32Array(n * 3), c = new THREE.Color(); for (let i = 0; i < n; i++) { const r = Math.floor(i / 97), a = (uv.getX(i) * 2 - 1) * Math.PI, sm = seamAt(a, 0.035); c.copy(r <= N1 ? C('#eeb602') : C('#f8cf04')); if (r <= N1) c.lerp(C('#c97f04'), smooth01(1 - r / 4) * 0.8); if (r > N1 && r <= N2 + 1) c.lerp(C('#e59a08'), smooth01((r - N2 + 3.5) / 4) * 0.7); if (r > N2) c.lerp(C('#d98a04'), 0.75 * sm * (r < N3 - 1 ? 1 : 0)); if (r === N1 - 2 || r === N1 + 3) c.lerp(C('#d98a04'), 0.6); c.toArray(col, i * 3); if (r <= N1) uv.setXY(i, 0.5, 0.5); else uv.setXY(i, uv.getX(i) * 5, (r / N3) * 3); } hatG.setAttribute('color', new THREE.BufferAttribute(col, 3)); }
    const uWet = { value: 1 }, uTm = { value: 0 }, beads = pic('beads', beadPic); beads.wrapS = beads.wrapT = THREE.RepeatWrapping;
    const hatM = patch(mat.std({ vertexColors: true, roughness: 0.27, bumpMap: beads, bumpScale: 2.2, envMapIntensity: 0.95, side: THREE.DoubleSide }), 'oilskin', (s) => { Object.assign(s.uniforms, { uWet, uTm }); s.vertexShader = 'varying vec3 vO;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position;'); s.fragmentShader = 'uniform float uWet,uTm; varying vec3 vO;\n' + s.fragmentShader
      // little streams wander down over the rubber
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        float an=atan(vO.x,vO.z+3.0); float st=0.0; for(int i=0;i<2;i++){ float f=float(i); float x=an*(6.0+f*5.0)+f*2.3+0.5*sin(vO.y*0.8+f*3.0); float c=floor(x),h=fract(sin(c*17.7+f*9.1)*437.5); float g=fract(x)-0.5; float run=fract(vO.y*0.09+uTm*(0.35+0.3*h)+h); st+=smoothstep(0.16,0.0,abs(g))*smoothstep(0.35,1.0,run)*smoothstep(1.0,0.97,run)*step(0.35,h); }
        st*=uWet; normal=normalize(normal+vec3(dFdx(st),dFdy(st),0.0)*0.9); roughnessFactor*=1.0-0.6*min(1.0,st);`)
      .replace('#include <opaque_fragment>', `float fr=pow(1.0-abs(dot(normalize(vViewPosition),normal)),2.2); outgoingLight+=diffuseColor.rgb*hemisphereLights[0].skyColor*(0.08+0.20*fr)+vec3(0.9,0.95,1.0)*st*0.10;\n#include <opaque_fragment>`); });
    const inner = headShell((a) => 0.30 - 0.16 * (1 - Math.cos(a)), () => 0.35, 40, 6); hat.add(new THREE.Mesh(hatG, hatM), new THREE.Mesh(inner, mat.std({ color: '#7a4a08', roughness: 1, side: THREE.DoubleSide })));
    // studs, a reflecting stripe and a small drop as a badge
    const trim = new Bag(), hatJ = new THREE.Group(); const crownAt = (a: number, y: number, out: number, o: THREE.Vector3) => { const e = Math.sqrt(Math.max(0, 1 - ((y - 5) / 10.6) ** 2)), x = Math.sin(a), z = Math.cos(a); return o.set(x * (9.5 * Math.pow(e, 0.85) + out), y, z * ((z > 0 ? 8.7 : 11) * Math.pow(e, 0.85) + out) - 3); };
    // rolled edge of the brim, a small knob where the panels meet
    trim.add(grid(110, 6, (u, w, o) => { const a = u * TAU - Math.PI, b = w * TAU; brim(a, 1, 0, o); o.x += Math.sin(a) * Math.cos(b) * 0.27; o.z += Math.cos(a) * Math.cos(b) * 0.27; o.y += Math.sin(b) * 0.27; }, true), '#ffd63a', 0, 0.25).add(put(ball(0.8, 3), 0, 16.1, -3, 0, 0, 0, [1, 0.6, 1]), '#ffc20e', 0, 0.25);
    const drop = grid(20, 10, (u, w, o) => { const a = u * TAU, s = Math.sin(a), k = Math.cos(a), y = k > 0 ? k * 1.75 : k * 1.05; o.set(s * w * (k > 0 ? 1.05 * Math.pow(1 - k, 0.65) : 1.05), y * w, 0.5 * (1 - w * w)); }, true); brim(0, 0.62, -0.25, q); trim.add(put(drop, 0, q.y + 0.1, q.z + 0.1, 0.02, 0, 0, 1.12), (c, _u, w) => { c.copy(C('#57a8e8')).lerp(C('#d6f1ff'), clamp01(1 - w * 1.4)).lerp(C('#ffffff'), w > 0.9 ? 1 : 0); }, 0, 0.12);
    for (const s of [-1, 1]) { brim(s * 0.62, 0.72, -0.2, P); trim.add(put(ball(0.42, 2), P.x, P.y, P.z, 0, 0, 0, [1, 1, 0.6]), '#eef2f6', 0, 0.2, 0.9); }
    hat.add(trim.mesh([hatJ]));

    // --- rain
    const RN = Math.round(190 * (0.45 + 0.55 * detail)), rainG = new THREE.InstancedBufferGeometry(); { const pl = new THREE.PlaneGeometry(1, 1); rainG.index = pl.index; rainG.setAttribute('position', pl.attributes.position); }
    const aR = new Float32Array(RN * 4), aS = new Float32Array(RN * 2);
    for (let i = 0; i < RN; i++) { const x = i % 5 < 3 ? (i % 2 ? 1 : -1) * (8.6 + 4.6 * rnd()) : (rnd() * 2 - 1) * 9, ax = Math.abs(x); let z = rnd() * 17 - 9; const under = Math.hypot(x / 13.6, (z + 3) / 12.8) < 1; let land = -34, sp = 0; if (under) { const e = Math.hypot(x / 9.8, (z + 3) / 10); land = e < 1 ? 5.6 + 9.9 * Math.sqrt(1 - e * e) : 4.0; sp = 1; if (z > 2) z = 2 - rnd() * 4; } else if (ax > 6 && z < 3) { land = -16.5 - ax * 0.16 - rnd() * 2; sp = 0.9; } else if (x < 9.5 && z > 1) z = -6; else if (z >= 3) { land = -20 - rnd() * 6; sp = 0.8; } aR.set([x, z, land, sp], i * 4); aS.set([rnd(), (i + 0.5) / RN], i * 2); }
    rainG.setAttribute('aR', new THREE.InstancedBufferAttribute(aR, 4)); rainG.setAttribute('aS', new THREE.InstancedBufferAttribute(aS, 2)); rainG.instanceCount = RN;
    const rU = { uFall: { value: 0 }, uAmt: { value: 0.4 }, uWind: { value: 0 }, uTop: { value: 19 }, uCol: { value: new THREE.Color(0.86, 0.94, 1) }, uFade: { value: 1 } };
    const rain = new THREE.Mesh(rainG, new THREE.ShaderMaterial({ uniforms: rU, vertexShader: RAIN_V, fragmentShader: RAIN_F, transparent: true, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor })); rain.frustumCulled = false; rain.renderOrder = 40; air.add(rain);

    // --- lightning: three jagged shapes, each with a halo strip; one shows at a time
    const boltPos: number[] = [], boltA: number[] = [], boltI: number[] = [];
    for (let b = 0; b < 3; b++) {
      const draw = (pts: number[][], w0: number) => { for (const [wid, al] of [[4.6, 0], [1, 1]] as const) { const base = boltPos.length / 3; pts.forEach(([x, y], i) => { const k = i / (pts.length - 1), n = pts[Math.min(pts.length - 1, i + 1)], m = pts[Math.max(0, i - 1)], dx = n[0] - m[0], dy = n[1] - m[1], l = Math.hypot(dx, dy) || 1, w = w0 * wid * (1 - 0.72 * k); for (const s of [-1, 0, 1]) { boltPos.push(x - (dy / l) * w * s, y + (dx / l) * w * s, al * 0.1); boltA.push(b, al, 1 - Math.abs(s), k); } if (i) for (const o of [0, 1]) { const q0 = base + (i - 1) * 3 + o; boltI.push(q0, q0 + 1, q0 + 3, q0 + 3, q0 + 1, q0 + 4); } }); } };
      const main: number[][] = [[0, 0]]; let x = 0; for (let i = 1; i < 9; i++) { x += (i % 2 ? 1 : -1) * (0.9 + rnd() * 1.3) + (b - 1) * 0.25; main.push([x, -i * 2.2 - rnd() * 0.7]); } draw(main, 0.56); for (const k of [2, 5]) { const [bx, by] = main[k], s = k % 2 ? -1 : 1; draw([[bx, by], [bx + s * 1.5, by - 1.1], [bx + s * 1.4, by - 2.4], [bx + s * 2.9, by - 3.9]], 0.32); }
    }
    const boltG = new THREE.BufferGeometry(); boltG.setAttribute('position', new THREE.Float32BufferAttribute(boltPos, 3)); boltG.setAttribute('aA', new THREE.Float32BufferAttribute(boltA, 4)); boltG.setIndex(boltI);
    const bU = { uWhich: { value: 0 }, uOn: { value: 0 }, uTip: { value: 1 } }, bolt = new THREE.Mesh(boltG, new THREE.ShaderMaterial({ uniforms: bU, vertexShader: 'attribute vec4 aA; uniform float uWhich; varying vec3 vA; void main(){ vA=aA.yzw; gl_Position=abs(aA.x-uWhich)>0.5?vec4(2.0,2.0,2.0,1.0):projectionMatrix*modelViewMatrix*vec4(position,1.0); }', fragmentShader: 'uniform float uOn,uTip; varying vec3 vA; void main(){ float core=smoothstep(0.0,0.55,vA.y), halo=vA.y*vA.y*0.55; float a=mix(halo,core,vA.x)*uOn*step(vA.z,uTip); vec3 c=mix(vec3(0.40,0.34,0.95),mix(vec3(1.0,0.80,0.22),vec3(1.0,1.0,0.86),smoothstep(0.35,0.95,vA.y)),vA.x); gl_FragColor=vec4(c*a,a*mix(0.85,1.0,vA.x)); }', transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor })); bolt.frustumCulled = false; bolt.renderOrder = 45; air.add(bolt);

    // --- sun behind the cloud, rainbow from ear to ear
    const sun = new THREE.Group(), glare = new THREE.Mesh(new THREE.PlaneGeometry(26, 26), new THREE.MeshBasicMaterial({ map: pic('sun', sunPic), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); glare.renderOrder = 4; glare.position.z = -1.5;
    const rays: THREE.BufferGeometry[] = [], disc = grid(30, 6, (u, w, o) => { const a = u * TAU, r = w * 4.1; o.set(Math.sin(a) * r, Math.cos(a) * r, 1.3 * Math.sqrt(1 - w * w * 0.98)); }, true); for (let i = 0; i < 12; i++) { const L = i % 2 ? 2.3 : 3.2; rays.push(grid(2, 5, (u, w, o) => { const x = u * 2 - 1, W = (i % 2 ? 0.62 : 0.82) * Math.pow(1 - w, 0.7); o.set(x * W, 4.75 + w * L, 0.25 * (1 - Math.abs(x))); }).applyMatrix4(new THREE.Matrix4().makeRotationZ((i / 12) * TAU))); }
    const sunB = new Bag(), sunJ = [new THREE.Group(), new THREE.Group()]; sunB.add(disc, (c, u, w) => { c.copy(C('#ffd23a')).lerp(C('#ff9d1e'), smooth01((w - 0.55) * 2) * 0.8 + 0.08 * Math.sin(u * TAU * 3)); }, 0, 0.7, 0, 0.75); for (const r of rays) sunB.add(r, (c, _u, w) => { c.copy(C('#ffb327')).lerp(C('#ff7f2a'), w); }, 1, 0.7, 0, 0.8);
    const sunM = sunB.mesh(sunJ, { envMapIntensity: 0.4 }); sun.add(glare, sunM); air.add(sun);
    const bowU = { uGrow: { value: 0 }, uFade: { value: 1 } }, bow = new THREE.Mesh(grid(56, 1, (u, w, o) => { const a = Math.PI * (1 - u); o.set(Math.cos(a) * lerp(10.4, 13.9, w), Math.sin(a) * lerp(11.6, 15.0, w) + 5.2, -3.2); }), new THREE.ShaderMaterial({ uniforms: bowU, vertexShader: 'varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: 'uniform float uGrow,uFade; varying vec2 vU; vec3 band(float t){ vec3 c=mix(vec3(0.62,0.40,0.95),vec3(0.30,0.62,1.0),smoothstep(0.10,0.24,t)); c=mix(c,vec3(0.36,0.88,0.52),smoothstep(0.28,0.42,t)); c=mix(c,vec3(1.0,0.90,0.36),smoothstep(0.46,0.58,t)); c=mix(c,vec3(1.0,0.62,0.26),smoothstep(0.62,0.74,t)); return mix(c,vec3(1.0,0.34,0.40),smoothstep(0.78,0.90,t)); } void main(){ float e=smoothstep(0.0,0.10,vU.y)*smoothstep(1.0,0.90,vU.y); float g=smoothstep(uGrow,uGrow-0.10,vU.x); float a=e*g*uFade*0.86; gl_FragColor=vec4(band(vU.y)*a,a*0.82); }',
      transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor })); bow.renderOrder = 6; head.add(bow);

    const bits = new Particles({ max: 70, map: pic('air', airPic), cols: 2, rows: 2, fadeIn: 0.06, fadeOut: 0.25, renderOrder: 55 }); air.add(bits.mesh);

    // --- skin: hat shade, a few drops of water, cold light from the flash, pink cheeks when the sun comes out
    const uFl = { value: 0 }, uHappy = { value: 0 }, uSide = { value: 1 };
    const paint = new FacePaint(`uniform float uFl,uHappy,uSide; vec3 extra(vec3 col, vec3 skin, vec2 uv, vec4 make, vec3 n, float amount){ float l=luma(skin); float s=smoothstep(-0.35,0.9,n.x*uSide+n.y*0.35); col+=vec3(0.50,0.62,1.0)*uFl*amount*(0.08+0.42*l)*(0.25+s); float r=pow(1.0-clamp(abs(n.z),0.0,1.0),1.5); col+=vec3(1.0,0.58,0.28)*uHappy*amount*(0.01+0.17*r)*(0.3+l); return col; }`, { uFl, uHappy, uSide });
    paint.shadeTop(0.13, 0.66); for (const [i, s] of [[425, 1], [205, -1]] as const) { const [x, y] = paint.at(i), p = new Path2D(); p.ellipse(x + s * 24, y - 34, 60, 44, s * -0.3, 0, TAU); paint.soft(paint.make, p, 'rgba(238,110,122,0.24)', 32); }
    for (const [i, dx, dy, r] of [[425, 60, 10, 8], [425, 84, 74, 6], [205, -58, 30, 7], [205, -30, 96, 5], [205, -88, -30, 5], [10, 60, 96, 7], [10, -84, 104, 6], [10, -20, 80, 5], [152, 40, -40, 5], [352, 6, 10, 7], [123, -4, -14, 6]] as const) { const [x, y] = paint.at(i), m = paint.make, X = x + dx, Y = y + dy; m.save(); m.fillStyle = 'rgba(40,40,70,0.30)'; m.beginPath(); m.ellipse(X, Y - r * 0.12, r, r * 1.3, 0, 0, TAU); m.fill(); const g = m.createLinearGradient(X, Y - r, X, Y + r * 1.3); g.addColorStop(0, 'rgba(230,240,255,0.05)'); g.addColorStop(1, 'rgba(240,248,255,0.62)'); m.fillStyle = g; m.beginPath(); m.ellipse(X, Y, r * 0.86, r * 1.16, 0, 0, TAU); m.fill(); m.fillStyle = 'rgba(255,255,255,0.95)'; m.beginPath(); m.arc(X - r * 0.3, Y - r * 0.5, r * 0.26, 0, TAU); m.fill(); m.restore(); }

    // --- weather over the whole picture: grey veil and far rain, or sun from above
    const oU = { uStorm: { value: 0 }, uJoy: { value: 0 }, uFlash: { value: 0 }, uWind: { value: 0 }, uWetO: { value: 1 } };
    const weather = new Overlay(`float near=0.3+0.7*smoothstep(0.075,0.125,uFaceR); float far=smoothstep(uFaceR*1.1,uFaceR*2.5,length(p*vec2(1.1,0.82))); vec2 q=vec2(uv.x*uAspect,uv.y); float n=fbm(vec2(q.x*2.2-uTime*0.06,q.y*2.6+uTime*0.02));
      vec3 veil=mix(vec3(0.20,0.27,0.38),vec3(0.035,0.04,0.10),uStorm); float va=far*(0.30+0.46*uStorm)*(0.55+0.75*n)*mix(0.7,1.25,uv.y)*(1.0-uJoy)*near; vec3 L=vec3(0.0);
      for(int i=0;i<2;i++){ float k=float(i); vec2 g=vec2(q.x*(26.0+k*16.0)-(uv.y*uWind*(7.0+k*4.0)),uv.y*(2.6+k)+uTime*(2.4+k*0.7)); float c=floor(g.x),h=hash21(vec2(c,k*7.0)); float y=fract(g.y+h*9.0); L+=vec3(0.62,0.74,0.92)*uStorm*step(0.30,h)*smoothstep(0.16,0.0,abs(fract(g.x)-0.5))*smoothstep(0.0,0.02,y)*smoothstep(0.24,0.02,y)*0.30; }
      L*=far*uWetO*near; vec2 s=vec2((uv.x-0.5)*uAspect,uv.y-1.06); float an=atan(s.x,-s.y); float ray=smoothstep(0.30,0.85,noise(vec2(an*7.0+uTime*0.10,uTime*0.13)))*smoothstep(1.1,0.0,length(s)); L+=vec3(1.0,0.78,0.42)*uJoy*(ray*0.30*far*smoothstep(0.08,0.4,length(s))+0.16*far*smoothstep(0.75,0.0,length(s)));
      L+=vec3(0.62,0.72,1.0)*uFlash*near*(0.10+0.40*far); a=clamp(va,0.02,1.0); col=(veil*va+L)*uAmount/a; a*=uAmount; col/=max(uAmount,0.001);`, { uniforms: oU, head: 'uniform float uStorm,uJoy,uFlash,uWind,uWetO;' });
    weather.material.transparent = false; weather.mesh.renderOrder = -70;

    const sway = new Wobble(1.3, 0.35, 0.8), dx = new Spring(0, 1.1, 0.35), dy = new Spring(0, 1.3, 0.35), flip = new Spring(0, 5.5, 0.22), bump = new Spring(0, 3.2, 0.25), tilt = new Spring(0, 2.4, 0.35), shake = new Spring(0, 7, 0.2);
    const pal = { dark: [C('#61718f'), C('#1a1c33'), C('#ef9fc0')], mid: [C('#aebbd0'), C('#454a6b'), C('#ffd3de')], lit: [C('#f6f9fd'), C('#8a91b5'), C('#fffaf2')] }, tone = (o: THREE.Color, k: THREE.Color[], st: number, jo: number) => o.copy(k[0]).lerp(k[1], st).lerp(k[2], jo).convertLinearToSRGB();
    const grade = { exposure: 0.93, contrast: 1.04, saturation: 0.86, shadows: '#1d2c48' as THREE.ColorRepresentation, highlights: '#eef4ff' as THREE.ColorRepresentation, toning: 0.24, vignette: 0.45, vignetteColor: '#101a2c' };
    const lidS = C('#6b7196'), lidJ = C('#ffdfe8'), browN = C('#5c6a8c'), browS = C('#20233c'), browJ = C('#c9839f');
    const sh0 = C('#1d2c48'), sh1 = C('#5a3a5e'), hi0 = C('#eef4ff'), hi1 = C('#fff0cf'), shT = new THREE.Color(), hiT = new THREE.Color(), aspect = weather.material.uniforms.uAspect as THREE.IUniform<number>;
    let storm = 0, joy = 0, doze = 0, gust = 9, flash = 0, zapAt = 0, lastBar = -1, zap = 9, side = 1, blinkAt = 2, wide = 0, open = 0, fall = 0, wind = 0, dripAt = 0, zAt = 0, curve = -0.3;
    return {
      head, air, paint, grade, overlays: [weather],
      update(f, dt, t, reveal, beat) {
        const x = f.expr; paint.amount = smooth01((reveal - 0.28) / 0.35);
        if (t <= dt * 1.5) { storm = joy = doze = flash = wind = open = 0; gust = zap = 9; lastBar = -1; bits.list.length = 0; }
        sway.step(f, dt); uTm.value = t % 200; U.uT.value = t % 600;
        // --- what weather?
        joy = damp(joy, x.smile > 0.3 && x.mouthOpen < 0.6 ? clamp01(x.smile * 1.5) : 0, x.smile > 0.3 ? 5 : 1.6, dt); storm = damp(storm, clamp01(Math.max(x.browDown, x.frown * 1.1, x.sneer * 0.7) * 1.5 - 0.35) * (1 - joy), 4.5, dt); doze = damp(doze, x.sleepy, 3, dt); wide = damp(wide, Math.max(x.browUp, x.eyesWide * 0.7), 12, dt);
        if (f.on.mouthOpen && reveal > 0.7) gust = 0; if (x.mouthOpen > 0.5 && gust > 0.9 && gust < 3) gust = 0.9; gust += dt;
        const inhale = clamp01(gust / 0.12) * clamp01((0.26 - gust) / 0.08), blow = smooth01((gust - 0.2) / 0.12) * smooth01((1.75 - gust) / 0.6);
        // --- lightning on the first beat of a bar, and at once when the mood turns
        const bar = Math.floor(beat.pos / 2); zapAt -= dt; if (storm > 0.5 && reveal > 0.9 && (zapAt < -1.6 || (bar !== lastBar && zapAt < 0))) { zapAt = 0.7; zap = 0; side = -side; flash = 1; bU.uWhich.value = (bU.uWhich.value + 1) % 3; shake.kick(20); bump.kick(7); } lastBar = bar; zap += dt;
        flash = damp(flash, 0, 9, dt); const fl = flash * (zap < 0.09 || (zap > 0.13 && zap < 0.5) ? 1 : 0.35);

        // --- the cloud floats after the head, swells, squats and shakes
        const d = Math.max(20, -f.pos.z), topY = (0.6128 * d) / Math.max(1, aspect.value) - f.pos.y, roomy = clamp01((topY - 24) / 6), cy = Math.min(21.6, Math.max(17.6, topY - 6.9)), br = 1 + 0.018 * Math.sin(t * lerp(2.1, 1.2, doze)) + 0.05 * doze * Math.sin(t * 1.2) + 0.09 * inhale;
        q.set(0, cy, lerp(1.5, 0, roomy)).applyQuaternion(Q.identity().slerp(f.quat, 0.75)); const lagX = dx.step(-Math.max(-60, Math.min(60, f.vel.x)) * 0.055, dt), lagY = dy.step(-Math.max(-60, Math.min(60, f.vel.y)) * 0.03, dt), sk = shake.step(0, dt), bp = bump.step(0, dt);
        const pc = pop(reveal, 0.02, 0.5, 1.1), sz = lerp(0.88, 1.06, roomy) * Math.max(0.0001, pc); sky.position.set(q.x + lagX + sk * 0.12 - 1.6 * joy, q.y + lagY + Math.sin(t * 0.9) * 0.45 + bp * 0.25 + 0.5 * joy, q.z); sky.rotation.set(0.06 + f.pitch * 0.2, f.yaw * 0.35 + 0.45 * blow - 0.2 * inhale, tilt.step(f.roll * 0.5 - lagX * 0.03 - 0.10 * blow, dt));
        sky.position.z += lerp(3.2, 0, roomy); sky.position.y = Math.min(sky.position.y, (0.6128 * (d - sky.position.z - 3)) / Math.max(1, aspect.value) - f.pos.y - 6.5 * sz);
        sky.scale.set(sz * (1 + beat.pulse * 0.022 - bp * 0.012), sz * (1 - beat.pulse * 0.03 + bp * 0.02), sz); sky.updateMatrix(); sky.visible = reveal > 0.004;
        const k0 = sky.matrix.elements; for (let i = 0; i < bodyN; i++) { const p = puffs[i]; key[i] = p.x * k0[2] + p.y * k0[6] + p.z * k0[10] + (i < bodyN - 5 ? 0 : 0.6); } ord.sort(far);
        const big = 1 + 0.05 * storm, cheeks = 1 + 0.75 * blow + 0.55 * inhale + 0.25 * x.cheekPuff;
        for (let j = 0; j < bodyN; j++) { const i = ord[j], p = puffs[i], w = 1 + 0.045 * Math.sin(t * 1.7 + p.seed * 30), at = clamp01((reveal - 0.02 - (Math.hypot(p.x, p.y) / 12) * 0.28) / 0.22), g = at < 1 ? pop(at, 0, 1, 1.6) : 1, r = p.r * w * g * (p.kind === 1 ? cheeks * 0.82 : 1) * (p.kind ? 1 : lerp(1, br, 0.8)); body.c.setXYZ(j, p.x * br * big, p.y * br, p.z * br); body.b.setXYZW(j, r, p.ao, p.seed, i < bodyN - 5 ? 0 : 0.6); body.o.setXYZ(j, p.ox, p.oy, p.oz); }
        body.c.needsUpdate = body.b.needsUpdate = body.o.needsUpdate = true;
        uLid.value.copy(pal.mid[0]).lerp(pal.lit[0], 0.35).lerp(lidS, storm).lerp(lidJ, joy); uBrow.value.copy(browN).lerp(browS, storm).lerp(browJ, joy);
        tone(uDark, pal.dark, storm, joy * 0.92); tone(uMid, pal.mid, storm, joy * 0.95); tone(uLit, pal.lit, storm, joy); U.uSun.value = joy; U.uRoom.value = lerp(0.8, 0.97, joy); U.uFlash.value = fl; (U.uFP.value as THREE.Vector3).set(side * 7, -1, 0);

        // --- its face
        blinkAt -= dt; if (blinkAt < -0.16) blinkAt = 1.6 + Math.random() * 3; const bl = Math.max(blinkAt < 0 ? Math.sin((-blinkAt / 0.16) * Math.PI) : 0, smooth01(doze * 1.6), 0);
        const lidOpen = lerp(lerp(0.52, 0.50, storm), 0.9, Math.max(joy * 0.7, wide)) * (1 - bl) - 0.04 * blow, slant = lerp(0.26, 0.44, storm) * (1 - joy) * (1 - wide * 0.7) * (1 - doze);
        for (const [n, s] of [['L', 1], ['R', -1]] as const) {
          J['eye' + n].rotation.set(0.30 - 0.12 * wide + 0.05 * Math.sin(t * 0.7) - 0.1 * storm, -s * 0.06 + (0.35 + 0.15) * blow + 0.10 * Math.sin(t * 0.43), 0); J['eye' + n].scale.setScalar(1 + 0.10 * wide);
          J['lid' + n].rotation.set(lerp(0.46, -0.86, clamp01(lidOpen)), 0, s * slant); J['low' + n].rotation.set(lerp(0.38, 1.3, clamp01(lidOpen * 1.5 + 0.1 - 0.75 * joy - 0.15 * storm)), 0, 0);
          J['brow' + n].position.set(s * (2.0 - 0.18 * storm), 2.72 + 0.75 * wide + 0.42 * joy - 0.50 * storm + 0.3 * inhale - 0.15 * bl, 5.55); J['brow' + n].rotation.z = s * (0.30 + 0.24 * storm - 0.55 * joy - 0.42 * wide - 0.32 * doze); J['brow' + n].scale.setScalar(1 + 0.12 * storm);
        }
        J.pink.scale.setScalar(1); J.pink.position.z = lerp(-0.9, 0, Math.max(joy, 0.0)); J.face.scale.setScalar(Math.max(0.0001, pop(reveal, 0.3, 0.35, 1.4))); J.face.position.set(0, 0, (br - 1) * 6 + (1 - Math.min(1, pop(reveal, 0.3, 0.35))) * 4); rootF.updateMatrixWorld(true);
        open = damp(open, Math.max(blow * 0.55, joy * 0.75, storm * 0.55 * (0.7 + 0.3 * Math.sin(t * 23)), doze * (0.25 + 0.25 * Math.sin(t * 1.2)), x.mouthOpen * 0.5, wide * 0.4), 14, dt); curve = damp(curve, lerp(lerp(-0.42, -0.75, storm), 0.85, joy) * (1 - blow) * (1 - 0.6 * wide), 9, dt);
        const mw = lerp(lerp(1.15, 1.5, Math.max(storm, joy)), 0.62, Math.max(blow, inhale, wide * 0.5, doze * 0.6)); speak(mw, curve, open * (blow > 0.3 ? 1.6 : 1.3), 0.05 * storm * Math.sin(t * 31), 0.9 * blow, -1.45 + 0.25 * joy, 6.0); mouth.scale.copy(J.face.scale); mouth.position.copy(J.face.position);

        // --- hat drops on, brim trembles under the rain
        const ph = pop(reveal, 0.22, 0.45, 1.2); hat.visible = reveal > 0.2; hat.position.y = (1 - Math.min(1, ph)) * 14 + Math.max(0, ph - 1) * 3; hat.scale.setScalar(lerp(0.6, 1, clamp01(ph))); hat.rotation.set(sway.rx * 0.05 - 0.02, 0.03, sway.rz * 0.05 + 0.004 * Math.sin(t * 27) * (1 + storm * 2)); uWet.value = damp(uWet.value, 1 - joy * 0.75, 1, dt);

        // --- the umbrella: brave, small, inside out
        if (gust > 0.24 && gust - dt <= 0.24) flip.kick(12); const fp = flip.step(blow > 0.25 ? 1 : 0, dt); brollyFlip.value = Math.max(-0.12, Math.min(1.15, fp)); uFlap.value = t % 100; const pu = pop(reveal, 0.6, 0.35, 1.8);
        brolly.position.set(9.4, 8.6 + hat.position.y, 1.8); brolly.rotation.set(0.18 + sway.rx * 0.4, 0.3 * Math.sin(t * 0.5), -0.36 - sway.rz * 0.4 - 0.30 * blow - 0.05 * Math.sin(t * 2.3) + (blow > 0.2 ? 0.07 * Math.sin(t * 44) : 0) + 0.12 * joy); brolly.scale.setScalar(0.92 * Math.max(0.0001, pu)); J.brolly.position.copy(brolly.position); J.brolly.rotation.copy(brolly.rotation); J.brolly.scale.copy(brolly.scale); rootB.updateMatrixWorld(true); brolly.visible = pole.visible = reveal > 0.58;

        // --- rain, drips off the brim, leaves in the gust
        wind = damp(wind, blow * 0.95 + storm * 0.22 * Math.sin(t * 0.8 + 1), 6, dt); fall += dt * lerp(lerp(58, 84, storm), 40, doze); fall %= 64000; rU.uFall.value = fall; rU.uWind.value = wind; rU.uAmt.value = damp(rU.uAmt.value, lerp(lerp(0.78, 1, storm), 0.05, joy) * lerp(1, 0.55, doze), 4, dt); rU.uTop.value = sky.position.y - 3; rU.uFade.value = clamp01((reveal - 0.45) * 3); rain.visible = reveal > 0.45; const lum = 0.92 + 0.5 * fl; rU.uCol.value.setRGB(0.66 * lum, 0.82 * lum, 1.0 * lum);
        dripAt -= dt * (0.4 + storm) * (1 - joy * 0.8); if (dripAt < 0 && reveal > 0.95) { dripAt = 0.16 / detail; const a = (Math.random() < 0.5 ? -1 : 1) * (0.62 + Math.random() * 1.0); brim(a, 1, 0, q).applyQuaternion(f.quat); bits.emit({ x: q.x, y: q.y - 0.3, z: q.z, vx: f.vel.x * 0.1 + wind * 12, gravity: 105, life: 0.75, s0: 0.95, s1: 0.8, frame: 2, a: 0.95 }); }
        if (blow > 0.15) bits.stream(30 * blow * detail, dt, () => { const w = Math.random(); const y = 21 - w * 38; return { x: -17 - Math.random() * 5, y, z: Math.random() < 0.6 && (y > 13 || y < -11) ? 8 + Math.random() * 4 : -8 - Math.random() * 8, vx: 48 + Math.random() * 34, vy: 6 - Math.random() * 14, life: 0.95 + Math.random() * 0.4, s0: 1.9 + Math.random() * 1.6, frame: Math.random() < 0.5 ? 0 : 1, rot: Math.random() * 6, vr: 6 + Math.random() * 8, tumble: 0.75, gravity: 4, sway: 22 }; });
        zAt -= dt; if (doze > 0.5 && zAt < 0) { zAt = 0.9; q.set(5, 1, 5).applyMatrix4(sky.matrix); bits.emit({ x: q.x, y: q.y, z: q.z, vx: 4, vy: 4.5, life: 2, s0: 1.2, s1: 3.6, frame: 3, sway: 4, rot: -0.2, vr: 0.2 }); }
        bits.opacity = clamp01(reveal * 1.5 - 0.2); bits.update(dt);

        bU.uOn.value = zap < 0.42 ? (zap < 0.09 || zap > 0.13 ? 1 : 0.2) * clamp01((0.42 - zap) * 6) * reveal : 0; bU.uTip.value = clamp01(zap / 0.05) + 0.01; bolt.visible = zap < 0.42; if (bolt.visible) { q.set(side * 9.0, -1.8, 1).applyMatrix4(sky.matrix); bolt.position.copy(q); bolt.scale.set(side * 0.82, 0.86, 1); }
        uFl.value = fl; uSide.value = side; uHappy.value = joy;

        // --- sun and rainbow
        sun.position.set(sky.position.x + 9.6, sky.position.y + 5.0 - (1 - joy) * 4, -7); sun.scale.setScalar(Math.max(0.001, 0.92 * smooth01(joy * 1.3) * reveal)); sunJ[1].rotation.z = t * 0.35; sunJ[1].scale.setScalar(1 + 0.10 * beat.pulse); sunJ[0].updateMatrixWorld(); sunJ[1].updateMatrixWorld(); sun.visible = joy > 0.04; (glare.material as THREE.MeshBasicMaterial).opacity = joy * reveal * 0.4;
        bowU.uGrow.value = smooth01(joy * 1.25) * 1.1; bowU.uFade.value = clamp01(joy * 1.4) * reveal; bow.visible = joy > 0.03 && reveal > 0.01; bow.scale.setScalar(1);
        const eg = Math.max(0.0001, smooth01(joy * 1.6 - 0.2) * reveal); ends.mesh.visible = joy > 0.05 && reveal > 0.01; if (ends.mesh.visible) { for (let i = bodyN; i < max; i++) { const p = puffs[i], j = i - bodyN; ends.c.setXYZ(j, p.x, p.y + 0.25 * Math.sin(t * 1.4 + (j > 4 ? 2 : 0)), p.z); ends.b.setXYZW(j, p.r * eg * (1 + 0.05 * Math.sin(t * 2 + j)), p.ao, p.seed, 0); ends.o.setXYZ(j, p.ox, p.oy, p.oz); } ends.c.needsUpdate = ends.b.needsUpdate = ends.o.needsUpdate = true; }
        oU.uStorm.value = storm; oU.uJoy.value = joy; oU.uFlash.value = fl * 0.7; oU.uWind.value = wind; oU.uWetO.value = 1 - joy;
        grade.exposure = lerp(lerp(0.93, 0.72, storm), 1.0, joy) + fl * 0.20; grade.saturation = lerp(lerp(0.86, 0.66, storm), 1.12, joy); grade.toning = lerp(lerp(0.24, 0.42, storm), 0.26, joy); grade.shadows = shT.copy(sh0).lerp(sh1, joy); grade.highlights = hiT.copy(hi0).lerp(hi1, joy); grade.vignette = lerp(lerp(0.45, 0.85, storm), 0.2, joy);
      },
      dispose() { for (const g of [head, air]) g.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); (m.material as THREE.Material | undefined)?.dispose(); }); bits.dispose(); paint.dispose(); weather.dispose(); },
    };
  },
};
export default def;
