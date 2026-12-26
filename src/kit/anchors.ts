import * as THREE from 'three';
import type { Face } from '../core/types.ts';

/**
 * Places on the head in head space (cm): x to the person's left, y up, z towards the camera. This is an average head;
 * real hair adds 1 to 5 cm on top and at the sides, so give hats some room.
 */
export const HEAD = {
  crown: new THREE.Vector3(0, 14.1, -3),
  hairline: new THREE.Vector3(0, 8.3, 4.4),
  browMid: new THREE.Vector3(0, 4.9, 5.6),
  eyeL: new THREE.Vector3(3.15, 2.65, 4.2),
  eyeR: new THREE.Vector3(-3.15, 2.65, 4.2),
  noseBridge: new THREE.Vector3(0, 2.9, 5.6),
  noseTip: new THREE.Vector3(0, -0.8, 7.6),
  upperLip: new THREE.Vector3(0, -2.9, 6.1),
  mouth: new THREE.Vector3(0, -4.3, 5.4),
  chin: new THREE.Vector3(0, -9.4, 4.2),
  earL: new THREE.Vector3(8.6, 1.2, -3.4),
  earR: new THREE.Vector3(-8.6, 1.2, -3.4),
  /** Middle of the skull and its half-axes. */
  center: new THREE.Vector3(0, 3.2, -3),
  radii: new THREE.Vector3(8.7, 10.9, 10.4),
  neck: new THREE.Vector3(0, -12.5, -4),
  /** Roughly where shoulders are when the person looks straight ahead; the app can't see them. */
  shoulderL: new THREE.Vector3(17, -19, -5),
  shoulderR: new THREE.Vector3(-17, -19, -5),
};
/** Live place of a landmark in head space; several give their mean. Lips: 13 upper inner, 14 lower inner, 0 upper outer, 17 lower outer, 61/291 corners (right/left). Irises: 468 right, 473 left. */
export function mark(f: Face, out: THREE.Vector3, ...ids: number[]) {
  out.set(0, 0, 0);
  for (const i of ids) { out.x += f.local[i * 3]; out.y += f.local[i * 3 + 1]; out.z += f.local[i * 3 + 2]; }
  out.divideScalar(ids.length);
  // The tracker's depth for the irises jumps when the head turns; the lids beside them are steady.
  if (ids.length === 1 && (ids[0] === 468 || ids[0] === 473)) { const [a, b] = ids[0] === 468 ? [159, 145] : [386, 374]; out.z = (f.local[a * 3 + 2] + f.local[b * 3 + 2]) / 2 + 0.15; }
  return out;
}

/**
 * A point on the head's surface with short hair: `a` = angle around (0 front, + to the person's left, PI back),
 * `e` = height angle (0 at eye level, PI/2 at the crown), `grow` = cm outside the surface.
 */
export function onHead(a: number, e: number, grow = 0, out = new THREE.Vector3()) {
  const c = Math.cos(e), z = c * Math.cos(a), r = HEAD.radii;
  // The front is flatter than the back.
  return out.set(c * Math.sin(a) * (r.x + grow), Math.sin(e) * (r.y + grow), z * ((z > 0 ? 8.5 : r.z) + grow)).add(HEAD.center);
}
/**
 * A shell over the head from an edge line up to the crown: hair, caps, hoods, the inside of hats.
 * `edge(a)` gives the lower border as a height angle for each angle around (a from -PI to PI, 0 = front);
 * `grow(a, k)` the distance from the head in cm (k = 0 at the edge, 1 at the crown). The edge curls inwards, so it looks thick.
 */
export function headShell(edge: (a: number) => number, grow: (a: number, k: number) => number, segs = 72, rings = 22) {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], v = new THREE.Vector3();
  for (let i = 0; i <= rings; i++) for (let j = 0; j <= segs; j++) {
    const a = -Math.PI + (j / segs) * Math.PI * 2 + Math.PI, aa = a > Math.PI ? a - Math.PI * 2 : a; // seam at the front would show; it is at the back
    const w = aa, k = Math.max(0, (i - 2) / (rings - 2)), e0 = edge(w);
    const e = e0 + (Math.PI / 2 - e0) * k, lip = i === 0 ? -0.9 : i === 1 ? -0.25 : 0;
    onHead(w, i < 2 ? e0 + (i === 0 ? 0.015 : 0) : e, Math.max(-0.4, grow(w, k) + lip), v);
    pos.push(v.x, v.y, v.z); uv.push(j / segs, k);
  }
  for (let i = 0; i < rings; i++) for (let j = 0; j < segs; j++) { const p = i * (segs + 1) + j, q = p + segs + 1; idx.push(p, p + 1, q, q, p + 1, q + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  g.computeVertexNormals();
  const n = g.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i <= rings; i++) { const p = i * (segs + 1), q = p + segs; v.set(n.getX(p) + n.getX(q), n.getY(p) + n.getY(q), n.getZ(p) + n.getZ(q)).normalize(); n.setXYZ(p, v.x, v.y, v.z); n.setXYZ(q, v.x, v.y, v.z); }
  return g;
}
