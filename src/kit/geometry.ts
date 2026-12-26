import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { TAU, noise3 } from './math.ts';

/** Smooth body of revolution through [radius, y] points, from bottom to top. */
export function lathe(points: [number, number][], segments = 40, smooth = 6) {
  const c = new THREE.SplineCurve(points.map(([r, y]) => new THREE.Vector2(Math.max(r, 0.0001), y)));
  const g = new THREE.LatheGeometry(c.getPoints(points.length * smooth).map((p) => new THREE.Vector2(Math.max(p.x, 0.0001), p.y)), segments);
  g.computeVertexNormals();
  return g;
}
/** Tube along points whose radius changes: horns, tails, curls, tentacles. `radius(k)` for k = 0..1. */
export function taperTube(points: THREE.Vector3[], radius: (k: number) => number, segs = 40, sides = 12, squash = 1) {
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
  const fr = curve.computeFrenetFrames(segs, false);
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  const p = new THREE.Vector3(), d = new THREE.Vector3();
  for (let i = 0; i <= segs; i++) {
    const k = i / segs, r = radius(k); curve.getPointAt(k, p);
    for (let j = 0; j <= sides; j++) {
      const a = (j / sides) * TAU;
      d.copy(fr.normals[i]).multiplyScalar(Math.cos(a) * r).addScaledVector(fr.binormals[i], Math.sin(a) * r * squash);
      pos.push(p.x + d.x, p.y + d.y, p.z + d.z); uv.push(j / sides, k);
    }
  }
  for (let i = 0; i < segs; i++) for (let j = 0; j < sides; j++) {
    const a = i * (sides + 1) + j, b = a + sides + 1;
    idx.push(a, a + 1, b, b, a + 1, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return seamNormals(g, sides, segs);
}
function seamNormals(g: THREE.BufferGeometry, sides: number, segs: number) {
  const n = g.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i <= segs; i++) {
    const a = i * (sides + 1), b = a + sides;
    const v = new THREE.Vector3(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize();
    n.setXYZ(a, v.x, v.y, v.z); n.setXYZ(b, v.x, v.y, v.z);
  }
  return g;
}
/** Flat shape with thickness and rounded edges. `draw` draws in cm. Centred in z. */
export function plate(draw: (s: THREE.Shape) => void, depth = 0.4, bevel = 0.12, curveSegments = 16, bevelSegments = 3) {
  const s = new THREE.Shape(); draw(s);
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments, curveSegments });
  g.translate(0, 0, -depth / 2);
  return g;
}
/** Moves each vertex by your function (edit v in place); normals are redone and kept smooth. */
export function warp(g: THREE.BufferGeometry, fn: (v: THREE.Vector3, i: number) => void) {
  const p = g.attributes.position as THREE.BufferAttribute, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); fn(v, i); p.setXYZ(i, v.x, v.y, v.z); }
  g.computeVertexNormals();
  return g;
}
/** Small organic irregularity, so nothing looks machine-made. */
export function roughen(g: THREE.BufferGeometry, amount = 0.15, scale = 0.5, seed = 0) {
  return warp(g, (v) => { const n = noise3(v.x * scale + seed, v.y * scale, v.z * scale); v.multiplyScalar(1 + (n * amount) / Math.max(1, v.length())); });
}
/** Gives a geometry one colour (or a colour per vertex), for merging many parts into one draw call with a vertexColors material. */
export function tint(g: THREE.BufferGeometry, color: THREE.ColorRepresentation | ((v: THREE.Vector3, n: THREE.Vector3) => THREE.Color)) {
  const p = g.attributes.position as THREE.BufferAttribute, n = g.attributes.normal as THREE.BufferAttribute;
  const out = new Float32Array(p.count * 3), v = new THREE.Vector3(), m = new THREE.Vector3(), fixed = typeof color === 'function' ? null : new THREE.Color(color);
  for (let i = 0; i < p.count; i++) {
    const c = fixed ?? (color as (v: THREE.Vector3, n: THREE.Vector3) => THREE.Color)(v.fromBufferAttribute(p, i), n ? m.fromBufferAttribute(n, i) : m);
    out[i * 3] = c.r; out[i * 3 + 1] = c.g; out[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(out, 3));
  return g;
}
/** Places a geometry: position, rotation (radians), scale. */
export function put(g: THREE.BufferGeometry, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s: number | [number, number, number] = 1) {
  const sc = typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s);
  return g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), sc));
}
/** One geometry out of many (position, normal, uv and colour if all have it). */
export function merge(list: THREE.BufferGeometry[]) {
  const color = list.every((g) => g.attributes.color), uv = list.every((g) => g.attributes.uv);
  const flat = list.map((g) => {
    const h = g.index ? g.toNonIndexed() : g.clone();
    if (!h.attributes.normal) h.computeVertexNormals();
    for (const k of Object.keys(h.attributes)) if (!['position', 'normal', ...(uv ? ['uv'] : []), ...(color ? ['color'] : [])].includes(k)) h.deleteAttribute(k);
    h.morphAttributes = {};
    return h;
  });
  return mergeVertices(mergeGeometries(flat, false)!, 1e-4);
}
/** Sphere with even triangles; detail 3 is 320 faces, 4 is 500, 8 is 1,620. */
export const ball = (r = 1, detail = 3) => mergeVertices(new THREE.IcosahedronGeometry(r, detail).deleteAttribute('uv') as THREE.BufferGeometry);
