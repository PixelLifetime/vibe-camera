// Make-up that lives on the skin: painted once on a flat map of the face, then carried by the live face mesh, so it
// bends with every smile. It recolours the real camera pixels and keeps their light and pores.
import * as THREE from 'three';
import { FACE_TRI, FACE_UV } from '../core/face-data.ts';
import { CAMERA_GLSL, WARP_VERTEX_GLSL, shared } from '../core/glsl.ts';

export const OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];
/** The person's right eye is at the left of the map (and at -x). */
export const EYE_R = [33, 246, 161, 160, 159, 158, 157, 173, 133, 155, 154, 153, 145, 144, 163, 7];
export const EYE_L = [263, 466, 388, 387, 386, 385, 384, 398, 362, 382, 381, 380, 374, 373, 390, 249];
export const BROW_R = [70, 63, 105, 66, 107, 55, 65, 52, 53, 46];
export const BROW_L = [300, 293, 334, 296, 336, 285, 295, 282, 283, 276];
export const LIPS = [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146];
export const LIPS_IN = [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 324, 318, 402, 317, 14, 87, 178, 88, 95];

const inSet = (ids: number[]) => { const s = new Set(ids); return (a: number, b: number, c: number) => s.has(a) && s.has(b) && s.has(c); };
const eyeR = inSet(EYE_R), eyeL = inSet(EYE_L), mouth = inSet(LIPS_IN);

/** Triangles of the face without the openings of eyes and mouth, or with them. */
export function faceTriangles(opts: { eyes?: boolean; mouth?: boolean } = {}) {
  const out: number[] = [];
  for (let i = 0; i < FACE_TRI.length; i += 3) {
    const [a, b, c] = [FACE_TRI[i], FACE_TRI[i + 1], FACE_TRI[i + 2]];
    if (!opts.eyes && (eyeR(a, b, c) || eyeL(a, b, c))) continue;
    if (!opts.mouth && mouth(a, b, c)) continue;
    out.push(a, b, c);
  }
  return out;
}

const SIZE = 1024;
const FX = 512;

export class FacePaint {
  /** Colours: draw here with the normal canvas calls, 1024 x 1024, transparent = bare skin. Use at() and path() for places. */
  readonly make: CanvasRenderingContext2D;
  /**
   * Masks, 512 x 512 drawn through a scale of 0.5, so the same coordinates as `make` work. Red: how far the skin is
   * recoloured by `skin`. Green: shade (the shadow under a hat's brim). Blue: how much the make-up glows by itself.
   * Drawn with 'lighter', so each colour adds up. It starts black.
   */
  readonly fx: CanvasRenderingContext2D;
  readonly material: THREE.ShaderMaterial;
  /** Recolouring of the skin where fx is red. */
  skin = { tint: new THREE.Color('#ffffff'), amount: 0, desaturate: 0, lift: 0, contrast: 1 };
  /** Strength of all make-up; the app also multiplies it by the reveal. */
  amount = 1;
  private tMake: THREE.CanvasTexture;
  private tFx: THREE.CanvasTexture;

  /** @param chunk optional GLSL: `vec3 extra(vec3 col, vec3 skin, vec2 uv, vec4 make, vec3 n, float amount)`, with uTime and uBeat at hand. */
  constructor(chunk?: string, uniforms: Record<string, THREE.IUniform> = {}) {
    const c1 = document.createElement('canvas'); c1.width = c1.height = SIZE;
    const c2 = document.createElement('canvas'); c2.width = c2.height = FX;
    this.make = c1.getContext('2d')!;
    this.fx = c2.getContext('2d')!;
    this.fx.fillStyle = '#000'; this.fx.fillRect(0, 0, FX, FX);
    this.fx.scale(FX / SIZE, FX / SIZE);
    this.fx.globalCompositeOperation = 'lighter';
    this.tMake = new THREE.CanvasTexture(c1); this.tFx = new THREE.CanvasTexture(c2);
    this.tMake.anisotropy = 4;
    this.tMake.premultiplyAlpha = true;
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        ...shared, ...uniforms,
        tMake: { value: this.tMake }, tFx: { value: this.tFx },
        uTint: { value: this.skin.tint }, uSkin: { value: new THREE.Vector4() }, uAmount: { value: 0 }, uBeat: { value: 0 },
      },
      vertexShader: `${WARP_VERTEX_GLSL}
        varying vec2 vUv; varying vec3 vN;
        void main(){ vUv=uv; vN=normalize(normalMatrix*normal); gl_Position=warpClip(projectionMatrix*modelViewMatrix*vec4(position,1.0)); }`,
      fragmentShader: `${CAMERA_GLSL}
        uniform sampler2D tMake,tFx; uniform vec3 uTint; uniform vec4 uSkin; uniform float uAmount,uBeat; varying vec2 vUv; varying vec3 vN;
        ${chunk ?? ''}
        void main(){
          vec2 cuv=gl_FragCoord.xy/uRes;
          vec3 skin=cameraColor(cuv);
          float l=luma(skin);
          vec4 mk=texture2D(tMake,vUv); vec3 fx=texture2D(tFx,vUv).rgb;
          // recolour the skin, keeping its light
          vec3 t=mix(skin,vec3(l),uSkin.y);
          t=(t-0.5)*uSkin.w+0.5+uSkin.z;
          t*=uTint;
          vec3 c=mix(skin,t,clamp(fx.r*uSkin.x*uAmount,0.0,1.0));
          // make-up takes the light of the skin under it (premultiplied colour)
          float lit=mix(clamp(0.35+l*1.15,0.0,1.25),1.0,fx.b);
          c=c*(1.0-mk.a*uAmount)+mk.rgb*lit*uAmount;
          c*=1.0-fx.g*0.75*uAmount;
          ${chunk ? 'c=extra(c,skin,vUv,mk,normalize(vN),uAmount);' : ''}
          gl_FragColor=vec4(c,1.0);
        }`,
      toneMapped: false, side: THREE.DoubleSide,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
    });
  }
  /** Place of a face landmark on the map, in pixels. */
  at(i: number): [number, number] { return [FACE_UV[i * 2] * SIZE, (1 - FACE_UV[i * 2 + 1]) * SIZE]; }
  /** Mean place of several landmarks. */
  mid(...ids: number[]): [number, number] {
    let x = 0, y = 0; for (const i of ids) { const p = this.at(i); x += p[0]; y += p[1]; } return [x / ids.length, y / ids.length];
  }
  /** Smooth closed (or open) curve through landmarks; grow > 1 swells it around its centre. */
  path(ids: number[], opts: { closed?: boolean; grow?: number; dx?: number; dy?: number } = {}) {
    const { closed = true, grow = 1, dx = 0, dy = 0 } = opts;
    const [mx, my] = this.mid(...ids);
    const p = ids.map((i) => { const [x, y] = this.at(i); return [mx + (x - mx) * grow + dx, my + (y - my) * grow + dy]; });
    const path = new Path2D(), n = p.length;
    const h = (a: number[], b: number[]) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    if (closed) {
      const s = h(p[n - 1], p[0]); path.moveTo(s[0], s[1]);
      for (let i = 0; i < n; i++) { const e = h(p[i], p[(i + 1) % n]); path.quadraticCurveTo(p[i][0], p[i][1], e[0], e[1]); }
      path.closePath();
    } else {
      path.moveTo(p[0][0], p[0][1]);
      for (let i = 1; i < n - 1; i++) { const e = h(p[i], p[i + 1]); path.quadraticCurveTo(p[i][0], p[i][1], e[0], e[1]); }
      path.lineTo(p[n - 1][0], p[n - 1][1]);
    }
    return path;
  }
  /** Fills a path with a soft edge (blur in pixels). */
  soft(ctx: CanvasRenderingContext2D, path: Path2D, style: string | CanvasGradient, blur: number, alpha = 1) {
    ctx.save(); ctx.filter = `blur(${ctx === this.fx ? blur / 2 : blur}px)`; ctx.globalAlpha = alpha; ctx.fillStyle = style; ctx.fill(path); ctx.restore();
  }
  /** Marks the whole face for recolouring, fading out well inside its edge, with eyes and lips spared as asked. */
  maskSkin(opts: { strength?: number; eyes?: boolean; lips?: boolean; edge?: number } = {}) {
    const { strength = 1, eyes = true, lips = true, edge = 60 } = opts;
    // The map goes on above the hairline, so the fade at the top lies under hair or a hat.
    const p = new Path2D(); p.ellipse(SIZE / 2, SIZE * 0.5, SIZE * 0.5 - edge * 1.25, SIZE * 0.49 - edge * 0.55, 0, 0, Math.PI * 2);
    this.soft(this.fx, p, `rgb(${Math.round(255 * strength)},0,0)`, edge);
    this.fx.save(); this.fx.globalCompositeOperation = 'multiply';
    if (eyes) for (const e of [EYE_R, EYE_L]) this.soft(this.fx, this.path(e, { grow: 0.94 }), 'rgb(0,255,255)', 5);
    if (lips) this.soft(this.fx, this.path(LIPS, { grow: 1.02 }), 'rgb(0,255,255)', 8);
    this.fx.restore();
  }
  /** Shade on the forehead from a hat or fringe: `down` = how far it reaches, 0..1 (about 0.3 reaches the brows). */
  shadeTop(down = 0.22, strength = 0.8) {
    // From above the hairline (y = 0) down past the edge of the forehead (y = 110).
    const g = this.fx.createLinearGradient(0, 60, 0, 110 + down * SIZE);
    g.addColorStop(0, `rgb(0,${Math.round(255 * strength)},0)`); g.addColorStop(1, 'rgb(0,0,0)');
    this.fx.fillStyle = g; this.fx.fillRect(0, 0, SIZE, 110 + down * SIZE);
  }
  /** Call after painting again later on; the first upload happens by itself. */
  touch() { this.tMake.needsUpdate = true; this.tFx.needsUpdate = true; }
  /** The app calls this each frame. */
  sync(reveal: number, beat: number) {
    const u = this.material.uniforms, s = this.skin;
    u.uSkin.value.set(s.amount, s.desaturate, s.lift, s.contrast);
    u.uTint.value = s.tint; u.uAmount.value = this.amount * reveal; u.uBeat.value = beat;
  }
  dispose() { this.tMake.dispose(); this.tFx.dispose(); this.material.dispose(); }
}
