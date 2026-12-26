import * as THREE from 'three';
import type { LiveFace } from './core/faces.ts';

interface Pose { pos: THREE.Vector3; quat: THREE.Quaternion; prev: THREE.Quaternion; turn: THREE.Quaternion; at: number; span: number; shift: THREE.Vector3 }
const ONE = new THREE.Vector3(1, 1, 1), STILL = new THREE.Quaternion();

/**
 * When detection is slow, the live picture runs ahead of it. This moves each head on along its own path for the
 * missing moment, and eases into each new measurement instead of jumping.
 */
export class LookAhead {
  private poses = new Map<number, Pose>();
  /** Puts the measured poses back, before new measurements come in. */
  restore(list: LiveFace[]) {
    for (const f of list) { const p = this.poses.get(f.id); if (p) { f.pos.copy(p.pos); f.quat.copy(p.quat); f.matrix.compose(f.pos, f.quat, ONE); } }
  }
  measured(list: LiveFace[], at: number) {
    for (const id of this.poses.keys()) if (!list.some((f) => f.id === id)) this.poses.delete(id);
    for (const f of list) {
      if (f.gone > 0) continue;
      let p = this.poses.get(f.id);
      if (!p) { p = { pos: f.pos.clone(), quat: f.quat.clone(), prev: f.quat.clone(), turn: new THREE.Quaternion(), at, span: 0.1, shift: new THREE.Vector3() }; this.poses.set(f.id, p); continue; }
      const guess = p.pos.clone().addScaledVector(f.vel, Math.min(0.13, (at - p.at) / 1000));
      p.shift.copy(guess).sub(f.pos).multiplyScalar(0.5);
      p.span = Math.max(0.02, (at - p.at) / 1000); p.prev.copy(p.quat); p.pos.copy(f.pos); p.quat.copy(f.quat); p.at = at;
      p.turn.copy(p.prev).invert().premultiply(p.quat);
    }
  }
  apply(list: LiveFace[], now: number) {
    const q = new THREE.Quaternion();
    for (const f of list) {
      const p = this.poses.get(f.id); if (!p || f.gone > 0.2) continue;
      const t = Math.min(0.13, (now - p.at) / 1000);
      p.shift.multiplyScalar(0.8);
      f.pos.copy(p.pos).addScaledVector(f.vel, t * 0.9).add(p.shift);
      q.copy(STILL).slerp(p.turn, Math.min(1, (t / p.span) * 0.7)); f.quat.copy(q).multiply(p.quat).normalize();
      f.matrix.compose(f.pos, f.quat, ONE);
    }
  }
}
