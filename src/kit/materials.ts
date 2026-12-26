import * as THREE from 'three';
import { bump } from './textures.ts';

type Std = THREE.MeshStandardMaterialParameters;
/** All lit by the light estimated from the camera picture, plus a soft studio reflection. Set vertexColors: true with kit/geometry tint(). */
export const mat = {
  std: (o: Std) => new THREE.MeshStandardMaterial(o),
  cloth: (color: THREE.ColorRepresentation, o: Std = {}) => fuzz(new THREE.MeshStandardMaterial({ color, roughness: 0.92, metalness: 0, bumpMap: bump.cloth(), bumpScale: 0.6, side: THREE.DoubleSide, envMapIntensity: 0.6, ...o }), 0.25),
  velvet: (color: THREE.ColorRepresentation, o: Std = {}) => fuzz(new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0, bumpMap: bump.felt(), bumpScale: 0.5, side: THREE.DoubleSide, envMapIntensity: 0.4, ...o }), 0.9),
  felt: (color: THREE.ColorRepresentation, o: Std = {}) => fuzz(new THREE.MeshStandardMaterial({ color, roughness: 1, metalness: 0, bumpMap: bump.felt(), bumpScale: 1, side: THREE.DoubleSide, envMapIntensity: 0.5, ...o }), 0.35),
  satin: (color: THREE.ColorRepresentation, o: Std = {}) => fuzz(new THREE.MeshStandardMaterial({ color, roughness: 0.38, metalness: 0.12, side: THREE.DoubleSide, envMapIntensity: 1.1, ...o }), 0.3),
  leather: (color: THREE.ColorRepresentation, o: Std = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.05, bumpMap: bump.leather(), bumpScale: 1.2, side: THREE.DoubleSide, ...o }),
  metal: (color: THREE.ColorRepresentation = '#c9ccd2', o: Std = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.25, metalness: 1, envMapIntensity: 1.3, ...o }),
  gold: (o: Std = {}) => new THREE.MeshStandardMaterial({ color: '#ffc861', roughness: 0.24, metalness: 1, envMapIntensity: 1.4, ...o }),
  plastic: (color: THREE.ColorRepresentation, o: Std = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.28, metalness: 0, envMapIntensity: 1, ...o }),
  hair: (color: THREE.ColorRepresentation, o: Std = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.42, metalness: 0.1, bumpMap: bump.brushed(), bumpScale: 1.5, side: THREE.DoubleSide, ...o }),
  /** Clear coloured glass or gel without real refraction: bright rim, see-through middle. */
  glass: (color: THREE.ColorRepresentation = '#bfe8ff', o: Std & { rim?: number } = {}) => {
    const { rim = 0.75, ...rest } = o;
    const m = new THREE.MeshStandardMaterial({ color, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.18, envMapIntensity: 1.8, depthWrite: false, ...rest });
    return patch(m, 'glass' + rim, (s) => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `float fr=pow(1.0-abs(dot(normalize(vViewPosition),normal)),2.2); diffuseColor.a=clamp(diffuseColor.a+fr*${rim.toFixed(2)}+luminance(totalSpecular)*0.8,0.0,1.0);\n#include <opaque_fragment>`); });
  },
  /** Ice or crystal: deep colour in the middle, glowing edges, sharp glints. Best on flat-shaded shapes. */
  ice: (deep: THREE.ColorRepresentation = '#2f7fc4', edge: THREE.ColorRepresentation = '#e6fbff', o: Std = {}) => {
    const m = new THREE.MeshStandardMaterial({ color: deep, roughness: 0.08, metalness: 0.1, flatShading: true, envMapIntensity: 2, ...o });
    const e = new THREE.Color(edge);
    return patch(m, 'ice' + e.getHexString(), (s) => {
      s.uniforms.uEdge = { value: e };
      s.fragmentShader = 'uniform vec3 uEdge;\n' + s.fragmentShader.replace('#include <opaque_fragment>', `float fr=pow(1.0-abs(dot(normalize(vViewPosition),normal)),1.6); outgoingLight=mix(outgoingLight,uEdge,fr*0.75)+uEdge*0.10;\n#include <opaque_fragment>`);
    });
  },
  /** Flat cartoon shading with hard steps; add outline() for ink lines. */
  toon: (color: THREE.ColorRepresentation, o: THREE.MeshToonMaterialParameters = {}) => new THREE.MeshToonMaterial({ color, gradientMap: ramp3(), ...o }),
  /** Light that ignores the room: neon tubes, screens, eyes, magic. Colours may go above 1. */
  glow: (color: THREE.ColorRepresentation, o: THREE.MeshBasicMaterialParameters & { power?: number } = {}) => {
    const { power = 1, ...rest } = o; const m = new THREE.MeshBasicMaterial({ color, toneMapped: false, ...rest }); m.color.multiplyScalar(power); return m;
  },
};

let ramp: THREE.DataTexture | null = null;
function ramp3() {
  if (!ramp) { ramp = new THREE.DataTexture(new Uint8Array([90, 90, 170, 170, 255, 255, 255, 255]), 8, 1, THREE.RedFormat); ramp.minFilter = ramp.magFilter = THREE.NearestFilter; ramp.needsUpdate = true; }
  return ramp;
}
/** Changes a built-in material's shader; `key` must differ for different code. */
export function patch<T extends THREE.Material>(m: T, key: string, fn: (s: THREE.WebGLProgramParametersWithUniforms) => void): T {
  const before = m.onBeforeCompile, k0 = m.customProgramCacheKey();
  m.onBeforeCompile = (s, r) => { before.call(m, s, r); fn(s); };
  m.customProgramCacheKey = () => k0 + key;
  return m;
}
/** Soft light along the edges, as cloth fibres catch it. */
export function fuzz(m: THREE.MeshStandardMaterial, amount: number) {
  return patch(m, 'fuzz' + amount, (s) => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `float fz=pow(1.0-abs(dot(normalize(vViewPosition),normal)),2.5); outgoingLight+=(diffuseColor.rgb*0.8+0.06)*fz*${amount.toFixed(3)}*(ambientLightColor+vec3(0.35));\n#include <opaque_fragment>`); });
}
/** Ink outline: returns a mesh with the same geometry, slightly larger and seen from inside. Add it next to (or into) the original. */
export function outline(g: THREE.BufferGeometry, width = 0.12, color: THREE.ColorRepresentation = '#1a0f1f') {
  const m = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide, toneMapped: false });
  patch(m, 'line' + width, (s) => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = position + normalize(normal) * ${width.toFixed(3)};`); });
  return new THREE.Mesh(g, m);
}
