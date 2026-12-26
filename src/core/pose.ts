// Head pose from face landmarks: the metric-space method of MediaPipe's face geometry module, written for one
// virtual camera over the whole camera frame, so that a cropped detector input does not matter.
import * as THREE from 'three';
import { FACE_POS, POSE_WEIGHTS } from './face-data.ts';

const N = 468;
export const LONG_SIDE_FOV = 63;

export function verticalFov(w: number, h: number) {
  if (h >= w) return LONG_SIDE_FOV;
  return (2 * Math.atan(Math.tan((LONG_SIDE_FOV * Math.PI) / 360) * (h / w)) * 180) / Math.PI;
}

/** Largest eigenvector of a symmetric 4x4 matrix by Jacobi rotations. */
function topEigen4(a: number[][]): number[] {
  const v = [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]];
  for (let sweep = 0; sweep < 12; sweep++) {
    let off = 0;
    for (let p = 0; p < 3; p++) for (let q = p + 1; q < 4; q++) off += a[p][q] * a[p][q];
    if (off < 1e-18) break;
    for (let p = 0; p < 3; p++)
      for (let q = p + 1; q < 4; q++) {
        if (Math.abs(a[p][q]) < 1e-15) continue;
        const th = (a[q][q] - a[p][p]) / (2 * a[p][q]);
        const t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1));
        const c = 1 / Math.sqrt(t * t + 1), s = t * c;
        for (let k = 0; k < 4; k++) { const x = a[k][p], y = a[k][q]; a[k][p] = c * x - s * y; a[k][q] = s * x + c * y; }
        for (let k = 0; k < 4; k++) { const x = a[p][k], y = a[q][k]; a[p][k] = c * x - s * y; a[q][k] = s * x + c * y; }
        for (let k = 0; k < 4; k++) { const x = v[k][p], y = v[k][q]; v[k][p] = c * x - s * y; v[k][q] = s * x + c * y; }
      }
  }
  let b = 0;
  for (let i = 1; i < 4; i++) if (a[i][i] > a[b][b]) b = i;
  return [v[0][b], v[1][b], v[2][b], v[3][b]];
}

interface Fit { q: THREE.Quaternion; s: number; t: THREE.Vector3 }

/** Weighted similarity transform canonical -> pts (Horn). */
function fit(pts: Float32Array): Fit {
  let W = 0, cx = 0, cy = 0, cz = 0, px = 0, py = 0, pz = 0;
  for (const [i, w] of POSE_WEIGHTS) {
    W += w;
    cx += w * FACE_POS[i * 3]; cy += w * FACE_POS[i * 3 + 1]; cz += w * FACE_POS[i * 3 + 2];
    px += w * pts[i * 3]; py += w * pts[i * 3 + 1]; pz += w * pts[i * 3 + 2];
  }
  cx /= W; cy /= W; cz /= W; px /= W; py /= W; pz /= W;
  let xx = 0, xy = 0, xz = 0, yx = 0, yy = 0, yz = 0, zx = 0, zy = 0, zz = 0, den = 0;
  for (const [i, w] of POSE_WEIGHTS) {
    const ax = FACE_POS[i * 3] - cx, ay = FACE_POS[i * 3 + 1] - cy, az = FACE_POS[i * 3 + 2] - cz;
    const bx = pts[i * 3] - px, by = pts[i * 3 + 1] - py, bz = pts[i * 3 + 2] - pz;
    xx += w * ax * bx; xy += w * ax * by; xz += w * ax * bz;
    yx += w * ay * bx; yy += w * ay * by; yz += w * ay * bz;
    zx += w * az * bx; zy += w * az * by; zz += w * az * bz;
    den += w * (ax * ax + ay * ay + az * az);
  }
  const e = topEigen4([
    [xx + yy + zz, yz - zy, zx - xz, xy - yx],
    [yz - zy, xx - yy - zz, xy + yx, zx + xz],
    [zx - xz, xy + yx, -xx + yy - zz, yz + zy],
    [xy - yx, zx + xz, yz + zy, -xx - yy + zz],
  ]);
  const q = new THREE.Quaternion(e[1], e[2], e[3], e[0]).normalize();
  // scale = sum(w * b . R a) / sum(w * |a|^2)
  const m = new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(q)).elements;
  const num = m[0] * xx + m[1] * xy + m[2] * xz + m[3] * yx + m[4] * yy + m[5] * yz + m[6] * zx + m[7] * zy + m[8] * zz;
  const s = num / den;
  const c = new THREE.Vector3(cx, cy, cz).applyQuaternion(q).multiplyScalar(s);
  return { q, s, t: new THREE.Vector3(px, py, pz).sub(c) };
}

const tmp = new Float32Array(478 * 3);

/**
 * @param lm 478 normalised points over a frame of w x h (y down, z in the scale of x)
 * @param local receives the 478 points in head space (cm)
 */
export function solvePose(lm: Float32Array, w: number, h: number, pos: THREE.Vector3, quat: THREE.Quaternion, local: Float32Array) {
  const near = 1;
  const top = near * Math.tan((verticalFov(w, h) * Math.PI) / 360);
  const right = (top * w) / h;
  const n = lm.length / 3;
  let zMean = 0;
  for (let i = 0; i < N; i++) zMean += lm[i * 3 + 2];
  zMean = (zMean / N) * 2 * right;
  const convert = (scale: number, unproject: boolean, count: number) => {
    for (let i = 0; i < count; i++) {
      let x = (lm[i * 3] * 2 - 1) * right, y = (1 - lm[i * 3 + 1] * 2) * top, z = lm[i * 3 + 2] * 2 * right;
      if (unproject) {
        z = (z - zMean + near) / scale;
        x = (x * z) / near; y = (y * z) / near;
      }
      tmp[i * 3] = x; tmp[i * 3 + 1] = y; tmp[i * 3 + 2] = -z;
    }
  };
  convert(1, false, N);
  const s1 = fit(tmp).s;
  convert(s1, true, N);
  const s2 = fit(tmp).s;
  convert(s1 * s2, true, n);
  const f = fit(tmp);
  // f.s is close to 1; the rest of the scale goes into the depth so that the pose stays rigid.
  pos.copy(f.t).divideScalar(f.s);
  quat.copy(f.q);
  const inv = f.q.clone().invert();
  const v = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    v.set(tmp[i * 3] / f.s, tmp[i * 3 + 1] / f.s, tmp[i * 3 + 2] / f.s).sub(pos).applyQuaternion(inv);
    local[i * 3] = v.x; local[i * 3 + 1] = v.y; local[i * 3 + 2] = v.z;
  }
}
