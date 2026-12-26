// Drawn eyes that sit on the real ones. Each eye is a small patch that lies on the face; its shader draws lid, lashes,
// white, iris, highlights and (if wanted) an ink brow from simple curves, so lines stay sharp at any distance and every
// part can move: lids follow the real lids, the iris follows the real iris, brows follow the real brows, only more so.
// Under the drawing the skin is evened out with colours taken from the person's own cheek, temple, nose and forehead.
import { THREE, V, lerp, damp, clamp01, smooth01, pop, patch, TAU, type Face, type Beat, type Warp } from '../../kit/index.ts';
import { CAMERA_GLSL, WARP_VERTEX_GLSL, shared } from '../../core/glsl.ts';
import { FACE_POS } from '../../core/face-data.ts';

type Hex = string;
export interface AnimeBrowStyle {
  color: Hex;
  /** Half thickness in cm at the nose side. */
  thick: number;
  /** Thin light along the ink, stronger on dark skin and in dark rooms, so that lines stay readable. */
  rim: Hex;
  /** How much more than the real brow it moves. */
  gain: number;
  /** cm above the real brow at rest. */
  lift: number;
  /** cm added at the outer end. */
  longer?: number;
  /** 0..1: how far the real brow is evened out under it. */
  hide: number;
}
export interface AnimeEyeStyle {
  /** Half width, height of the upper and of the lower lid above and below the middle, cm. */
  width: number; up: number; low: number;
  /** Outer corner up (+) or down (-), cm. */
  tilt: number;
  /** Upper lid: where its peak is (-1 nose side .. 1 outside), exponent of the width, exponent of the roundness (small = boxy). */
  peak: number; lidP: number; lidE: number;
  /** Lower lid, same. */
  lowP: number; lowE: number;
  ink: Hex; white: Hex; whiteShade: Hex;
  iris: { rx: number; ry: number; top: Hex; mid: Hex; low: Hex; ring: Hex; pupil: Hex; pupilSize: number };
  /** Stroke of the upper lashes at its thickest (cm), length of the lash points (cm), and how many (1..4). */
  lash: number; lashLength: number; lashCount: number;
  /** Colour on the lid and how strong it is. */
  lid: Hex; lidGlow: Hex; lidAmount: number;
  /** How much the iris shrinks (+) or grows (-) with wide eyes. */
  shock: number;
  /** Highlights: 0 = round windows, 1 = stars. */
  stars: number;
  brow?: AnimeBrowStyle;
  /** Zoom of the real eye region under the drawing. */
  warp?: { radius: number; strength: number };
}
export interface AnimeEyeInput { /** Extra size, 1 = as designed. */ scale?: number; /** Extra iris size. */ iris?: number; /** 0..1 glitter in the iris. */ sparkle?: number; /** Closes with a happy arch, 0..1. */ happy?: number }

/** Around the person's right eye; the left ones are found by mirroring the canonical face. */
const RING = [70, 63, 105, 66, 107, 55, 65, 52, 53, 46, 222, 223, 224, 225, 193, 245, 188, 114, 100, 101, 119, 118, 117, 111, 35, 124, 156, 143, 230, 229, 231, 228, 226, 33, 133, 104, 69, 71];
/** Skin to sample: cheekbone, lower lid, temple, nose side, forehead. */
const SKIN = [119, 100, 230, 117, 35, 143, 193, 122, 104, 69, 108, 71];
const COLS = 13, ROWS = 16, X0 = -3.0, X1 = 3.35, Y0 = -2.25, Y1 = 5.9;

let mirror: Map<number, number> | null = null;
function mirrored(i: number) {
  mirror ??= new Map();
  let m = mirror.get(i);
  if (m === undefined) {
    let best = 1e9; m = i; const x = -FACE_POS[i * 3], y = FACE_POS[i * 3 + 1], z = FACE_POS[i * 3 + 2];
    for (let j = 0; j < 468; j++) { const d = (FACE_POS[j * 3] - x) ** 2 + (FACE_POS[j * 3 + 1] - y) ** 2 + (FACE_POS[j * 3 + 2] - z) ** 2; if (d < best) { best = d; m = j; } }
    mirror.set(i, m);
  }
  return m;
}
/** Colours as they should look on the screen. */
const scr = (h: Hex) => new THREE.Color(h).convertLinearToSRGB();

export class AnimeEyes {
  readonly mesh: THREE.Mesh;
  readonly warps: Warp[];
  /** Smoothed state, person's right [0] and left [1]: how open the drawn eye is (1 = normal). */
  readonly open = [1, 1];
  /** True in the one frame where a drawn eye shuts while the other stays open; `winkSide` is 1 for the person's left. More sensitive than f.on.wink. */
  wink = false; winkSide = 0;
  private winkFor = 0; private winkWait = 0;
  /** Middle of each drawn eye and iris in head space, for sparkles and tears. */
  readonly center = [new THREE.Vector3(), new THREE.Vector3()];
  private u: Record<string, THREE.IUniform>;
  private geo = new THREE.BufferGeometry();
  private rows: { ids: number[]; w: number[]; lift: number; x: number; y: number; side: number }[] = [];
  private rest = 0.3;
  private gaze = new THREE.Vector2();
  private light: THREE.HemisphereLight | null = null;
  private browRest = [0, 0, 0];
  private seen = 0;
  constructor(public style: AnimeEyeStyle) {
    const s = style;
    const pos = new Float32Array(2 * (COLS + 1) * (ROWS + 1) * 3), q: number[] = [], sd: number[] = [], idx: number[] = [];
    for (const side of [-1, 1]) {
      const ids = side < 0 ? RING : RING.map(mirrored), a = side < 0 ? 33 : mirrored(33), b = side < 0 ? 133 : mirrored(133);
      const cx = (FACE_POS[a * 3] + FACE_POS[b * 3]) / 2, cy = (FACE_POS[a * 3 + 1] + FACE_POS[b * 3 + 1]) / 2, base = sd.length;
      for (let r = 0; r <= ROWS; r++) for (let c = 0; c <= COLS; c++) {
        const x = lerp(X0, X1, c / COLS), y = lerp(Y0, Y1, r / ROWS), px = cx + x * side, py = cy + y;
        const near = ids.map((i) => { const d = (FACE_POS[i * 3] - px) ** 2 + (FACE_POS[i * 3 + 1] - py) ** 2; return { i, w: 1 / (d + 0.12) ** 1.6 }; }).sort((m, n) => n.w - m.w).slice(0, 9);
        const sum = near.reduce((m, n) => m + n.w, 0), e = (x / (s.width + 0.5)) ** 2 + (y / 2.1) ** 2;
        this.rows.push({ ids: near.map((n) => n.i), w: near.map((n) => n.w / sum), lift: 0.1 + 0.3 * Math.max(0, 1 - e), x: x * side, y, side });
        q.push(x, y); sd.push(side);
        if (r < ROWS && c < COLS) { const p = base + r * (COLS + 1) + c, t = p + COLS + 1; if (side > 0) idx.push(p, p + 1, t, t, p + 1, t + 1); else idx.push(p, t, p + 1, t, t + 1, p + 1); }
      }
    }
    this.geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('aQ', new THREE.Float32BufferAttribute(q, 2)); this.geo.setAttribute('aS', new THREE.Float32BufferAttribute(sd, 1)); this.geo.setIndex(idx);
    const v4 = () => ({ value: [new THREE.Vector4(), new THREE.Vector4()] }), b = s.brow;
    this.u = {
      ...shared,
      uFade: { value: 0 }, uLit: { value: new THREE.Color(1, 1, 1) }, uEyeBeat: { value: 0 },
      uA: v4(), uB: v4(), uBr: v4(), uReal: v4(),
      uPts: { value: Array.from({ length: SKIN.length * 2 }, () => new THREE.Vector3()) }, uBridge: { value: [new THREE.Vector3(), new THREE.Vector3()] },
      uShape: { value: new THREE.Vector4(s.width, s.up, s.low, s.tilt) }, uLid: { value: new THREE.Vector4(s.peak, s.lidP, s.lidE, 0) }, uLow: { value: new THREE.Vector2(s.lowP, s.lowE) },
      uIris: { value: new THREE.Vector4(s.iris.rx, s.iris.ry, s.iris.pupilSize, s.stars) }, uLash: { value: new THREE.Vector4(s.lash, s.lashLength, s.lashCount, s.lidAmount) },
      cInk: { value: scr(s.ink) }, cWhite: { value: scr(s.white) }, cShade: { value: scr(s.whiteShade) }, cTop: { value: scr(s.iris.top) }, cMid: { value: scr(s.iris.mid) }, cLow: { value: scr(s.iris.low) },
      cRing: { value: scr(s.iris.ring) }, cPupil: { value: scr(s.iris.pupil) }, cLid: { value: scr(s.lid) }, cLidGlow: { value: scr(s.lidGlow) }, cBrow: { value: scr(b?.color ?? '#000') }, cRim: { value: scr(b?.rim ?? '#fff') },
      uBrow: { value: new THREE.Vector4(b?.thick ?? 0, b?.hide ?? 0, b?.longer ?? 0, b ? 1 : 0) },
    };
    const layer = (defines: Record<string, string>, order: number) => {
      const o = new THREE.Mesh(this.geo, new THREE.ShaderMaterial({ defines, uniforms: this.u, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
      o.frustumCulled = false; o.renderOrder = order; return o;
    };
    this.mesh = layer({}, 20);
    // The ink brows are a layer of their own, nearer to the camera: as in a drawing, they show through a fringe or a headband.
    if (b) this.mesh.add(layer({ BROW: '1' }, 21));
    // The whites take the light of the room, so that they don't glow in a dark one.
    this.mesh.onBeforeRender = (_r, scene) => {
      this.light ??= (scene as THREE.Scene).children.find((o) => (o as THREE.HemisphereLight).isHemisphereLight) as THREE.HemisphereLight ?? null;
      const k = this.light ? this.light.intensity / 1.15 : 1, c = this.light?.color, lv = 0.5 + 0.5 * Math.min(1.15, k), l = this.u.uLit.value as THREE.Color;
      if (c) { const top = Math.max(c.r, c.g, c.b, 0.01); l.setRGB(lv * lerp(1, c.r / top, 0.55), lv * lerp(1, c.g / top, 0.55), lv * lerp(1, c.b / top, 0.55)); }
    };
    const w = s.warp ?? { radius: 3, strength: 0.2 };
    this.warps = [{ at: [33, 133], ...w }, { at: [263, 362], ...w }];
  }

  update(f: Face, dt: number, t: number, reveal: number, beat: Beat, o: AnimeEyeInput = {}) {
    const L = f.local, e = f.expr, s = this.style, u = this.u;
    const px = (i: number) => L[i * 3], py = (i: number) => L[i * 3 + 1], pz = (i: number) => L[i * 3 + 2];
    const dist = (i: number, j: number) => Math.hypot(px(i) - px(j), py(i) - py(j), pz(i) - pz(j));
    // --- lids: the reader's blink, helped by the real distance of the lids for half-closed eyes
    const lid = [dist(159, 145) / dist(33, 133), dist(386, 374) / dist(263, 362)], most = Math.max(lid[0], lid[1]);
    this.rest = damp(this.rest, Math.min(0.355, Math.max(0.26, most)), most > this.rest ? 1.6 : 0.25, dt);
    for (let i = 0; i < 2; i++) {
      const shut = i ? e.blinkL : e.blinkR, r = lid[i] / this.rest;
      // One lid clearly lower than the other is a wink, also when the tracker is not sure of it; but not while both are closing.
      const wink = clamp01((0.88 - 0.25 * Math.max(0, Math.abs(f.yaw) - 0.15) - 0.1 * e.browDown - lid[i] / Math.max(0.05, lid[1 - i])) / 0.12) * clamp01((0.86 - r) / 0.12) * clamp01((lid[1 - i] / this.rest - 0.72) / 0.1);
      const want = (1 - wink) * Math.min(1 - smooth01((shut - 0.12) / 0.8), clamp01((r - 0.5) / 0.4));
      this.open[i] = damp(this.open[i], want < 0.1 ? 0 : want, 30, dt);
    }
    const [a0, a1] = this.open; this.winkFor = Math.min(a0, a1) < 0.2 && Math.max(a0, a1) > 0.5 && reveal > 0.8 && e.browDown < 0.5 ? this.winkFor + dt : 0; this.winkWait -= dt;
    this.wink = this.winkFor > 0.07 && this.winkWait < 0; if (this.winkFor > 0.07) this.winkWait = 0.5; if (this.wink) this.winkSide = a1 < a0 ? 1 : 0;
    const sleepy = e.sleepy, angry = e.browDown, wide = e.eyesWide * (1 - angry);
    // --- both irises look the same way: the mean of the two, the more open eye counts more
    const mid = [this.center[0], this.center[1]], my = (py(33) + py(133) + py(263) + py(362)) / 4;
    mid[0].set((px(33) + px(133)) / 2, ((py(33) + py(133)) / 2 + my) / 2, (pz(33) + pz(133)) / 2); mid[1].set((px(263) + px(362)) / 2, ((py(263) + py(362)) / 2 + my) / 2, (pz(263) + pz(362)) / 2);
    const wr = 0.05 + this.open[0], wl = 0.05 + this.open[1];
    const gx = ((px(468) - mid[0].x) * wr + (px(473) - mid[1].x) * wl) / (wr + wl), gy = ((py(468) - mid[0].y) * wr + (py(473) - mid[1].y) * wl) / (wr + wl);
    this.gaze.x = damp(this.gaze.x, Math.max(-0.62, Math.min(0.62, gx * 1.35)), 22, dt); this.gaze.y = damp(this.gaze.y, Math.max(-0.3, Math.min(0.3, (gy - 0.12) * 0.9)), 18, dt);
    // --- brows: three points each, relative to the middle of the eye
    this.seen += dt; const b = s.brow, lifts = [0, 0];
    for (let i = 0; i < 2; i++) {
      const g = i ? BL : BR, c = mid[i], y3 = [(py(g[0]) + py(g[1])) / 2 - c.y, (py(g[2]) + py(g[3])) / 2 - c.y, (py(g[4]) + py(g[5])) / 2 - c.y];
      (u.uReal.value[i] as THREE.Vector4).set(y3[0], y3[1], y3[2], 0); lifts[i] = y3[1];
      if (b) {
        const up = e.browUp * (1 - angry * 0.7), k = b.gain;
        (u.uBr.value[i] as THREE.Vector4).set(y3[0] + b.lift + k * (up * 0.75 - angry * 0.55), y3[1] + b.lift + k * (up * 1.0 - angry * 0.1), y3[2] + b.lift + k * (up * 0.45 + angry * 0.75), 1 + angry * 0.35);
      }
    }
    // One brow up: the difference between the two is made larger.
    if (b) { const d = (lifts[1] - lifts[0]) * 0.5 * (0.5 + e.browSkew) * b.gain; for (let i = 0; i < 2; i++) { const v = u.uBr.value[i] as THREE.Vector4, k = i ? d : -d; v.x += k * 0.7; v.y += k; v.z += k * 0.8; } }
    const grow = pop(reveal, 0.12, 0.55, 1.6), size = lerp(0.55, 1, grow) * (o.scale ?? 1) * (1 + 0.012 * beat.pulse);
    const happyAll = o.happy ?? 0;
    for (let i = 0; i < 2; i++) {
      const op = this.open[i], other = this.open[1 - i], side = i ? 1 : -1, wink = clamp01((other - op) * 1.5);
      const happy = clamp01(Math.max(e.smile * 1.3, wink * 0.9, happyAll) - sleepy * 0.4 * (1 - e.smile) - angry * 0.6);
      // browUp makes the open eye rounder, brows down cut it off along a slope
      (u.uA.value[i] as THREE.Vector4).set(op * (0.9 + 0.2 * wide + 0.06 * e.browUp), happy, angry * (1 - 0.5 * wide), clamp01(e.smile * 0.85 + e.squint * 0.25) * (1 - wide * 0.6));
      (u.uB.value[i] as THREE.Vector4).set(this.gaze.x * side, this.gaze.y, (1 - s.shock * wide) * (o.iris ?? 1), (o.sparkle ?? 0));
    }
    u.uLid.value.w = size; u.uFade.value = clamp01(reveal * 5 - 0.35); u.uEyeBeat.value = beat.pulse;
    const pts = u.uPts.value as THREE.Vector3[];
    for (let k = 0; k < SKIN.length; k++) { const i = SKIN[k], j = mirrored(i); pts[k].set(px(i), py(i), pz(i)); pts[k + SKIN.length].set(px(j), py(j), pz(j)); }
    u.uBridge.value[0].set(px(9), py(9), pz(9)); u.uBridge.value[1].set(px(5), py(5), pz(5));
    // --- lay the patches on the face
    const p = this.geo.attributes.position as THREE.BufferAttribute, a = p.array as Float32Array;
    for (let n = 0; n < this.rows.length; n++) {
      const r = this.rows[n], c = mid[r.side > 0 ? 1 : 0]; let z = 0;
      for (let k = 0; k < r.ids.length; k++) z += r.w[k] * L[r.ids[k] * 3 + 2];
      a[n * 3] = c.x + r.x; a[n * 3 + 1] = c.y + r.y; a[n * 3 + 2] = z + r.lift;
    }
    p.needsUpdate = true; this.mesh.visible = reveal > 0.05;
  }
  dispose() { this.geo.dispose(); this.mesh.traverse((o) => ((o as THREE.Mesh).material as THREE.Material).dispose()); }
}
/** Brow landmarks: inner pair, middle pair, outer pair. */
const BR = [107, 55, 105, 52, 70, 46], BL = [336, 285, 334, 282, 300, 276];

const VERT = /* glsl */ `
${CAMERA_GLSL}
${WARP_VERTEX_GLSL.replace(/uniform[^;]+;/g, '')}
attribute vec2 aQ; attribute float aS;
uniform vec4 uA[2], uB[2], uBr[2], uReal[2]; uniform vec3 uPts[${SKIN.length * 2}]; uniform vec3 uBridge[2]; uniform vec4 uLid, uBrow;
varying vec2 vQ; varying float vS, vGlass; varying vec4 vA, vB, vBr, vReal; varying vec3 vSkin;
vec2 toUv(vec3 p){ vec4 c=warpClip(projectionMatrix*modelViewMatrix*vec4(p,1.0)); return c.xy/c.w*0.5+0.5; }
vec3 look(vec2 uv){ return graded(rawCamera(unwarp(uv)),uv); }
void main(){
  int i=aS>0.0?1:0; vQ=aQ; vS=aS; vA=uA[i]; vB=uB[i]; vBr=uBr[i]; vReal=uReal[i];
  // Colour of the person's own skin here: samples around the eye, the near ones count more, dark ones (hair, frames, brows) hardly.
  float k=0.011*projectionMatrix[1][1]; vec3 sum=vec3(0.0); float ws=0.0;
  vec3 cs[${SKIN.length}]; float ls[${SKIN.length}]; float top=0.0;
  for(int n=0;n<${SKIN.length};n++){ vec3 q=uPts[n+i*${SKIN.length}]; vec2 uv=toUv(q); vec2 r=vec2(0.0035/uAspect,0.0035);
    vec3 c=(look(uv+r*vec2(1.0,0.3))+look(uv+r*vec2(-0.3,1.0))+look(uv+r*vec2(-1.0,-0.3))+look(uv+r*vec2(0.3,-1.0)))*0.25; cs[n]=c; ls[n]=luma(c); top+=ls[n]; }
  top/=${SKIN.length.toFixed(1)};
  for(int n=0;n<${SKIN.length};n++){ vec3 q=uPts[n+i*${SKIN.length}]; vec2 d=(position.xy-q.xy)*vec2(1.0,0.8); float w=1.0/pow(dot(d,d)+0.5,1.5)*(0.02+smoothstep(0.45,0.85,ls[n]/max(top,0.01))); sum+=cs[n]*w; ws+=w; }
  vSkin=sum/ws;
  // Glasses: a thin dark line across the bridge of the nose, with lighter skin above and below.
  float br[20]; float me=0.0, line=0.0; for(int n=0;n<20;n++){ br[n]=luma(look(toUv(mix(uBridge[0],uBridge[1],0.08+float(n)*0.04)))); me+=br[n]; }
  for(int n=3;n<17;n++) line=max(line,min(br[n-3],br[n+3])-br[n]);
  vGlass=smoothstep(0.3,0.5,line/max(me*0.05,0.03));
  vec4 mv=modelViewMatrix*vec4(position,1.0); vec4 c=warpClip(projectionMatrix*mv);
#ifdef BROW
  float near=3.0;
#else
  float near=0.5;
#endif
  vec4 nearer=projectionMatrix*(mv+vec4(0.0,0.0,near,0.0)); c.z=nearer.z/nearer.w*c.w; gl_Position=c;
}`;

const FRAG = /* glsl */ `
${CAMERA_GLSL}
uniform float uFade,uEyeBeat; uniform vec3 uLit; uniform vec4 uShape,uLid,uIris,uLash,uBrow; uniform vec2 uLow;
uniform vec3 cInk,cWhite,cShade,cTop,cMid,cLow,cRing,cPupil,cLid,cLidGlow,cBrow,cRim;
varying vec2 vQ; varying float vS, vGlass; varying vec4 vA, vB, vBr, vReal; varying vec3 vSkin;
float W,op;
float closedY(float t){ float b=1.0-t*t; return mix(-0.62*b+0.02, 0.62*b-0.38, vA.y)-0.12*(1.0-vA.y)+uShape.w*t*0.6; }
float openU(float t){ float s=t-uLid.x*(1.0-t*t); float y=uShape.y*pow(max(0.0,1.0-pow(abs(s),uLid.y)),uLid.z)+uShape.w*t;
  float cut=uShape.y*(0.62+0.42*t); return mix(y,min(y,cut),vA.z); }
float openL(float t){ float y=-uShape.z*pow(max(0.0,1.0-pow(abs(t),uLow.x)),uLow.y)+uShape.w*t; return y+vA.w*0.42*uShape.z*(1.0-t*t); }
float yU(float t){ t=clamp(t,-1.0,1.0); return mix(closedY(t),openU(t),op); }
float yL(float t){ t=clamp(t,-1.0,1.0); return mix(closedY(t),openL(t),pow(min(op,1.0),0.55)); }
// Distance to a curve y(t), + above it; round ends beyond the corners.
float along(vec2 q,float f0,float f1,float e){ float t=q.x/W; float s=clamp((f1-f0)/(e*W),-2.2,2.2); float d=(q.y-f0)/sqrt(1.0+s*s); float o=max(0.0,abs(t)-1.0)*W; return o>0.0?(d<0.0?-1.0:1.0)*length(vec2(o,q.y-f0)):d; }
float spike(vec2 p,vec2 a,vec2 d,float len,float r,float bend){ d=normalize(d); vec2 n=vec2(-d.y,d.x); float h=clamp(dot(p-a,d)/len,0.0,1.0); vec2 c=a+d*h*len+n*bend*h*h; return length(p-c)-r*(1.0-h); }
float star(vec2 p,float r,float points,float inner){ float a=atan(p.x,p.y), k=3.14159265/points; a=mod(a+k,2.0*k)-k; vec2 q=length(p)*vec2(cos(a),abs(sin(a)));
  vec2 A=vec2(r,0.0),B=vec2(cos(k),sin(k))*r*inner,e=B-A,w=q-A; vec2 b=w-e*clamp(dot(w,e)/dot(e,e),0.0,1.0); return length(b)*sign(e.x*w.y-e.y*w.x)*-1.0; }
float px;
float ink(float d){ return 1.0-smoothstep(-0.7*px,0.7*px,d); }
vec4 acc=vec4(0.0);
void lay(vec3 c,float a){ a=clamp(a,0.0,1.0); acc=vec4(c*a,a)+acc*(1.0-a); }
void main(){
  float S=uLid.w; vec2 q=vQ/S; px=max(length(vec2(dFdx(q.y),dFdy(q.y))),0.004);
  W=uShape.x; op=vA.x; float t=q.x/W, e=0.02;
  float lit0=clamp(luma(vSkin)*1.25+0.18,0.25,1.0), rim=0.2+0.75*smoothstep(0.42,0.2,luma(vSkin));
#ifndef BROW
  vec3 cam=cameraColor(gl_FragCoord.xy/uRes);
  float u0=yU(t),u1=yU(t+e*(t>0.0?-1.0:1.0)), l0=yL(t), l1=yL(t+e*(t>0.0?-1.0:1.0));
  float dU=along(q,u0,u1,e), dL=along(q,l0,l1,e);
  float full=mix(openU(clamp(t,-1.0,1.0)),uShape.y,0.0);
  // --- even skin under the drawing
  vec2 h=(q-vec2(0.05,0.12))/vec2(W+0.42,mix(uShape.y,uShape.z,step(q.y,0.12))+0.45); float body=1.0-smoothstep(0.62,1.0,length(h));
  // the real brow, evened out where asked
  float bx=clamp((vQ.x+1.75)/3.6,-0.15,1.15); float ry=mix(mix(vReal.x,vReal.y,clamp(bx*2.0,0.0,1.0)),mix(vReal.y,vReal.z,clamp(bx*2.0-1.0,0.0,1.0)),step(0.5,bx));
  float real=(1.0-smoothstep(0.45,1.02,abs(vQ.y-ry)))*smoothstep(-2.95,-2.3,vQ.x)*(1.0-smoothstep(2.4,3.3,vQ.x))*uBrow.y*(1.0-vGlass);
  float cover=max(body,real*0.96); 
  vec3 sk=vSkin; float lidShade=smoothstep(0.2,1.0,1.0-abs(q.y-full*0.7)/1.2)*body; sk*=1.0-0.10*lidShade;
  lay(sk,cover);
  // --- coloured lid, from the lashes upwards
  float top=max(full,u0+0.15)+0.75, k=clamp((q.y-u0)/max(top-u0,0.1),0.0,1.0);
  float lidIn=step(u0,q.y)*(1.0-smoothstep(0.75,1.12,abs(t+0.0)*0.94));
  vec3 lidC=mix(cLid,cLidGlow,smoothstep(0.1,0.75,k));
  lay(mix(vSkin*lidC*1.25,lidC*lit0,0.45),lidIn*uLash.w*(1.0-smoothstep(0.35,1.0,k)));
  // --- the eye
  float inside=ink(dU)*ink(-dL)*step(abs(t),1.0+px)*smoothstep(0.03,0.16,op);
  if(inside>0.0){
    vec3 col=mix(cWhite,cShade,0.35*smoothstep(0.35,1.0,abs(t))); 
    vec2 R=uIris.xy*vB.z; vec2 c=vec2(vB.x,vB.y+(uShape.y-uShape.z)*0.32+0.02+vA.w*0.16); vec2 d=(q-c)/R; float r=length(d), g=d.y, hx=d.x*vS;
    float ip=px/min(R.x,R.y);
    float disc=1.0-smoothstep(1.0-ip,1.0+ip,r);
    vec3 ir=mix(cMid,cTop,smoothstep(-0.05,0.75,g)); ir=mix(ir,cLow,smoothstep(0.1,-0.95,g));
    float an=atan(d.y,d.x); float ray=0.5+0.5*sin(an*17.0+sin(an*5.0)*1.6); ir*=1.0+0.16*(ray-0.5)*smoothstep(0.35,0.7,r);
    // bright bowl at the bottom, with a hard edge
    float bowl=ink((length((d-vec2(0.0,-0.14))/vec2(0.80,0.78))-1.0)*R.x)*smoothstep(-0.05-ip,-0.05+ip,-g-0.18*(1.0-d.x*d.x)); ir=mix(ir,mix(cLow,vec3(1.0),0.28),bowl*0.62);
    ir=mix(ir,cRing,smoothstep(0.80,0.93,r));
    float pu=length(d/vec2(0.92,1.0))-uIris.z; ir=mix(ir,cPupil,1.0-smoothstep(-0.05,0.05,pu));
    col=mix(col,ir,disc);
    // shadow of the upper lid, one hard step
    float sh=ink(-(dU+0.30*min(1.0,op*1.3))); col=mix(col,col*mix(cShade,vec3(1.0),0.15)*mix(1.0,0.72,disc),sh*0.75);
    col*=uLit;
    // highlights: from the same side in both eyes
    float tw=1.0+0.06*uEyeBeat+0.05*sin(uTime*2.1)+0.12*vB.w*sin(uTime*9.0); vec2 H=vec2(d.x*vS,d.y);
    float hi, hs;
    if(uIris.w<0.5){
      vec2 a=H-vec2(-0.36,0.42); a=mat2(0.92,0.39,-0.39,0.92)*a; hi=(length(a/vec2(0.27,0.36))-tw)*0.3;
      hs=(length((H-vec2(0.40,-0.44))/vec2(0.15,0.19))-tw)*0.17; hs=min(hs,(length(H-vec2(0.52,-0.14))-0.065*tw));
    } else {
      vec2 a=(H-vec2(-0.30,0.36))*R/R.x; float ca=cos(0.22+0.1*sin(uTime*1.3)),sa=sin(0.22+0.1*sin(uTime*1.3)); a=mat2(ca,sa,-sa,ca)*a; hi=star(a,0.47*tw,5.0,0.52)-0.045;
      hs=(length((H-vec2(0.42,-0.40))/vec2(0.17,0.17))-tw)*0.17; vec2 b2=(H-vec2(0.40,0.20))*R/R.x; hs=min(hs,star(b2,0.21*(1.0+0.3*sin(uTime*3.1)),4.0,0.36)); hs=min(hs,length(H-vec2(-0.52,-0.30))-0.07*tw);
      vec2 b3=(H-vec2(-0.12,-0.62))*R/R.x; hs=min(hs,length(b3)-0.055*tw);
    }
    float hp=ip*0.8; vec3 hiC=mix(uLit,vec3(1.0),0.65);
    col=mix(col,hiC,(1.0-smoothstep(-hp,hp,hs))*0.92); col=mix(col,hiC,1.0-smoothstep(-hp,hp,hi));
    lay(col,inside);
  }
  // --- lines
  float edge=smoothstep(-1.05,0.55,t);
  float th=uLash.x*(0.42+0.58*edge)*mix(0.9,1.0,smoothstep(0.0,0.6,op)); vec3 inkC=cInk*mix(vec3(1.0),uLit,0.6);
  float cr=abs(along(q,u0+mix(0.10,0.36,op)+0.10*(1.0-t*t),u1+mix(0.10,0.36,op)+0.10*(1.0-(t-e)*(t-e)),e)-uLash.x*0.6)-0.028; lay(inkC,ink(cr)*smoothstep(-0.55,0.1,t)*(1.0-smoothstep(0.75,0.98,t))*0.6*smoothstep(0.25,0.7,op));
  float low=abs(dL)-0.034*(0.6+edge); lay(inkC,ink(low)*mix(0.25,0.9,smoothstep(-0.1,0.75,t))*step(abs(t),1.02)*smoothstep(0.1,0.3,op));
  float lash=abs(dU-0.16*th)-0.5*th;
  if(abs(t)>1.0) lash=length(vec2((abs(t)-1.0)*W,q.y-u0-0.16*th))-0.5*th;
  float o1=smoothstep(0.0,0.75,op), fl=mix(-0.42,1.0,o1), L=uLash.y*mix(0.7,1.0,o1), cnt=uLash.z;
  lash=min(lash,spike(q,vec2(W*0.985,yU(0.985)+0.05),vec2(1.0,0.42*fl),L,th*0.52,0.16*fl));
  if(cnt>1.5) lash=min(lash,spike(q,vec2(W*0.84,yU(0.84)+0.06),vec2(0.86,0.72*fl),L*0.78,th*0.42,0.14*fl));
  if(cnt>2.5) lash=min(lash,spike(q,vec2(W*0.62,yU(0.62)+0.06),vec2(0.6,0.9*fl),L*0.6,th*0.36,0.10*fl));
  if(cnt>3.5) lash=min(lash,spike(q,vec2(W*0.36,yU(0.36)+0.05),vec2(0.3,1.0*fl),L*0.44,th*0.32,0.06*fl));
  lay(cRim*lit0,ink(lash-0.055)*rim*step(0.0,q.y-l0+0.2)); lay(inkC,ink(lash));
  if(op>0.25){ float ll=spike(q,vec2(W*0.80,yL(0.80)),vec2(0.75,-0.65),L*0.36,0.05,-0.05); ll=min(ll,spike(q,vec2(W*0.60,yL(0.60)),vec2(0.45,-0.9),L*0.30,0.045,-0.04)); lay(inkC,ink(ll)*0.85*smoothstep(0.25,0.5,op)); }
  // --- frames of real glasses stay in front of the drawn eye
  float dark=1.0-smoothstep(0.38,0.62,luma(cam)/max(luma(vSkin),0.03)); vec2 re=vQ/vec2(1.75,0.95); acc*=1.0-vGlass*dark*smoothstep(0.95,1.2,length(re));
#else
  // --- ink brow through its three points
  {
    vec2 b=vQ; float x0=-1.55,x2=2.15+uBrow.z,x1=0.45; float X=clamp(b.x,x0,x2);
    float y=vBr.x*(X-x1)*(X-x2)/((x0-x1)*(x0-x2))+vBr.y*(X-x0)*(X-x2)/((x1-x0)*(x1-x2))+vBr.z*(X-x0)*(X-x1)/((x2-x0)*(x2-x1));
    float dy=vBr.x*(2.0*X-x1-x2)/((x0-x1)*(x0-x2))+vBr.y*(2.0*X-x0-x2)/((x1-x0)*(x1-x2))+vBr.z*(2.0*X-x0-x1)/((x2-x0)*(x2-x1));
    float n=(X-x0)/(x2-x0), w=uBrow.x*vBr.w*mix(1.0,0.0,pow(n,2.2))*(0.86+0.14*smoothstep(0.0,0.25,n));
    float d=(b.y-y)/sqrt(1.0+dy*dy); d=length(vec2(max(0.0,b.x<x0?(x0-b.x)-0.25*(b.y-y):b.x-x2),d))-w; float g2=smoothstep(0.35,0.6,S);
    lay(cRim*lit0,ink(d-0.07)*rim*g2); lay(cBrow*mix(vec3(1.0),uLit,0.6),ink(d)*g2);
  }
#endif
  acc*=uFade; if(acc.a<0.004) discard;
  gl_FragColor=acc;
}`;


// ---------------------------------------------------------------------------------------------------------------------
// Drawing helpers that both anime vibes use.

/**
 * One lock of hair: a thick curved blade along points, `out` = the way its flat side faces, w and h = half width and half thickness (cm).
 * The colour attribute is not a colour but r = phase, g = how far the tip moves (cm), b = shade, for windy().
 * uv.y runs from root to tip, uv.x around the blade; `col` picks a column of the texture.
 */
export function blade(pts: THREE.Vector3[], out: THREE.Vector3, w: number, h: number, o: { phase?: number; flex?: number; shade?: number; segs?: number; sides?: number; col?: [number, number]; profile?: (k: number) => number } = {}) {
  const { phase = 0, flex = 0.5, shade = 1, segs = 11, sides = 8, col = [0, 1], profile = (k) => Math.min(1, 0.62 + k * 1.7) * Math.pow(1 - Math.pow(k, 1.7), 0.95) + 0.008 } = o;
  const c = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), pos: number[] = [], uv: number[] = [], cl: number[] = [], idx: number[] = [], t = V(), s = V(), n = V(), p = V();
  for (let i = 0; i <= segs; i++) {
    const k = 1 - Math.pow(1 - i / segs, 1.25), r = profile(k);
    c.getPointAt(k, p); c.getTangentAt(k, t); s.crossVectors(t, out).normalize(); n.crossVectors(s, t);
    for (let j = 0; j <= sides; j++) {
      const a = (j / sides) * TAU, x = Math.cos(a), y = Math.sin(a) * (0.72 + 0.28 * Math.abs(Math.sin(a)));
      pos.push(p.x + s.x * x * w * r + n.x * y * h * r, p.y + s.y * x * w * r + n.y * y * h * r, p.z + s.z * x * w * r + n.z * y * h * r);
      uv.push(lerp(col[0], col[1], j / sides), k); cl.push(phase, flex, shade);
    }
  }
  for (let i = 0; i < segs; i++) for (let j = 0; j < sides; j++) { const a = i * (sides + 1) + j, b = a + sides + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  return geometry(pos, uv, idx, cl);
}
function geometry(pos: number[], uv: number[], idx: number[], col?: number[]) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); if (col) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals(); return g;
}
/** A grid through at(u, v), u and v in 0..1; `mapU` bends the texture along u. */
export function sheet(nu: number, nv: number, at: (u: number, v: number, o: THREE.Vector3) => THREE.Vector3, mapU: (u: number) => number = (u) => u) {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], o = V();
  for (let i = 0; i <= nv; i++) for (let j = 0; j <= nu; j++) { at(j / nu, i / nv, o); pos.push(o.x, o.y, o.z); uv.push(mapU(j / nu), i / nv); }
  for (let i = 0; i < nv; i++) for (let j = 0; j < nu; j++) { const p = i * (nu + 1) + j, q = p + nu + 1; idx.push(p, p + 1, q, q, p + 1, q + 1); }
  return geometry(pos, uv, idx);
}
/** Puts indexed parts together without looking for equal points (much faster than merge). All need position, normal, uv and colour. */
export function join(list: THREE.BufferGeometry[]) {
  const out = new THREE.BufferGeometry(), idx: number[] = []; let base = 0;
  for (const g of list) { const n = g.attributes.position.count; if (g.index) { const a = g.index.array; for (let i = 0; i < a.length; i++) idx.push(a[i] + base); } else for (let i = 0; i < n; i++) idx.push(i + base); base += n; }
  for (const [k, n] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]] as [string, number][]) {
    const a = new Float32Array(base * n); let o = 0;
    for (const g of list) { const b = g.attributes[k]?.array as Float32Array | undefined; if (b) a.set(b, o); o += g.attributes.position.count * n; }
    out.setAttribute(k, new THREE.BufferAttribute(a, n));
  }
  out.setIndex(idx); return out;
}
export interface Wind { uT: { value: number }; uGust: { value: number }; /** Where the tips are pulled, cm for flex 1. */ uLag: { value: THREE.Vector3 }; uSurge: { value: number }; }
export const wind = (): Wind => ({ uT: { value: 0 }, uGust: { value: 1 }, uLag: { value: V() }, uSurge: { value: 0 } });
/** Lets blades of hair move in the wind; use it on the hair (`shaded`) and on its outline. `amp` = flutter, `pow` = how far down the bend begins. */
export function windy<T extends THREE.Material>(m: T, w: Wind, shaded: boolean, amp = 1, pow = 2): T {
  return patch(m, `windy${shaded}${amp}${pow}`, (s) => {
    Object.assign(s.uniforms, w);
    s.vertexShader = `attribute vec3 color; uniform float uGust,uT,uSurge; uniform vec3 uLag; ${shaded ? 'varying float vSh;' : ''}\n` + s.vertexShader.replace('#include <project_vertex>', `
      { float k=uv.y, fx=color.g*pow(max(k,0.0),${pow.toFixed(2)}), ph=color.r*6.283; ${shaded ? 'vSh=color.b;' : ''}
        transformed += fx*(${amp.toFixed(2)}*uGust*vec3(0.34*sin(uT*7.1+ph-k*3.0),0.62*sin(uT*8.3+ph*1.7-k*3.6),0.26*sin(uT*6.2+ph)) + uLag + uSurge*vec3(0.55,1.0,0.1)); }
      #include <project_vertex>`);
    if (shaded) s.fragmentShader = 'varying float vSh;\n' + s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb*=vSh;');
  });
}
