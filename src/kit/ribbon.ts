import * as THREE from 'three';

/**
 * A strip of cloth or a rope that hangs from the head and swings: hat ribbons, bandana ends, tassels, braids.
 * The anchor is given in the parent's space (say, the head group); the simulation runs in camera space, so that turning
 * the head makes it fly. Add `mesh` to the same parent as the anchor.
 */
export class Ribbon {
  readonly mesh: THREE.Mesh;
  /** Points in camera space; [0] is the anchor. */
  readonly pts: THREE.Vector3[] = [];
  /** Constant push in camera space, cm/s2 (wind). */
  wind = new THREE.Vector3();
  gravity = 420;
  private old: THREE.Vector3[] = [];
  private seg: number;
  private started = false;
  private geo = new THREE.BufferGeometry();
  private o: Required<{ length: number; width: number; points: number; stiffness: number; damping: number; taper: number }>;
  /** @param normal which way the flat side faces at the anchor, in the parent's space. */
  constructor(public anchor: THREE.Vector3, public side: THREE.Vector3, material: THREE.Material, opts: { length?: number; width?: number; points?: number; stiffness?: number; damping?: number; taper?: number; collide?: number } = {}) {
    this.o = { length: 14, width: 1.6, points: 12, stiffness: 0.12, damping: 1.6, taper: 1, ...opts } as any;
    this.collide = opts.collide ?? 0;
    this.seg = this.o.length / (this.o.points - 1);
    for (let i = 0; i < this.o.points; i++) { this.pts.push(new THREE.Vector3()); this.old.push(new THREE.Vector3()); }
    const n = this.o.points, uv: number[] = [], idx: number[] = [];
    for (let i = 0; i < n; i++) { uv.push(0, 1 - i / (n - 1), 1, 1 - i / (n - 1)); if (i < n - 1) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } }
    this.geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 6), 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); this.geo.setIndex(idx);
    this.mesh = new THREE.Mesh(this.geo, material); this.mesh.frustumCulled = false;
  }
  /** Keeps the cloth out of a ball of this radius (cm) around the head's middle; 0 = off. */
  collide = 0;
  /** Call each frame. `parent` is the matrix of the group that holds the mesh (head: f.matrix); `scale` shrinks it for the reveal. */
  update(parent: THREE.Matrix4, dt: number, scale = 1) {
    const a = this.anchor.clone().applyMatrix4(parent), inv = parent.clone().invert(), n = this.pts.length;
    const mid = new THREE.Vector3(0, 1.5, -2.5).applyMatrix4(parent);
    if (!this.started || a.distanceTo(this.pts[0]) > 40) {
      this.started = true;
      for (let i = 0; i < n; i++) { this.pts[i].copy(a).add(new THREE.Vector3(0, -this.seg * i, 0)); this.old[i].copy(this.pts[i]); }
    }
    dt = Math.min(dt, 0.05);
    const steps = Math.max(1, Math.ceil(dt / 0.017)), h = dt / steps, from = this.pts[0].clone(), v = new THREE.Vector3();
    for (let s = 1; s <= steps; s++) {
      const drag = Math.exp(-this.o.damping * h);
      for (let i = 1; i < n; i++) {
        const p = this.pts[i]; v.copy(p).sub(this.old[i]).multiplyScalar(drag); this.old[i].copy(p);
        p.add(v); p.x += this.wind.x * h * h; p.y += (this.wind.y - this.gravity) * h * h; p.z += this.wind.z * h * h;
      }
      this.pts[0].lerpVectors(from, a, s / steps); this.old[0].copy(this.pts[0]);
      for (let k = 0; k < 6; k++) {
        for (let i = 1; i < n; i++) {
          const A = this.pts[i - 1], B = this.pts[i]; v.copy(B).sub(A); const d = v.length() || 1e-4, e = (d - this.seg * scale) / d;
          if (i === 1) B.addScaledVector(v, -e); else { A.addScaledVector(v, e * 0.5); B.addScaledVector(v, -e * 0.5); }
        }
        for (let i = 2; i < n; i++) { v.copy(this.pts[i - 2]).add(this.pts[i]).multiplyScalar(0.5).sub(this.pts[i - 1]).multiplyScalar(this.o.stiffness); this.pts[i - 1].add(v); }
      }
      if (this.collide) for (let i = 1; i < n; i++) { v.copy(this.pts[i]).sub(mid); const d = v.length(); if (d < this.collide) this.pts[i].addScaledVector(v, (this.collide - d) / d); }
    }
    const pos = this.geo.attributes.position as THREE.BufferAttribute, nor = this.geo.attributes.normal as THREE.BufferAttribute;
    const L: THREE.Vector3[] = this.pts.map((p) => p.clone().applyMatrix4(inv)), t = new THREE.Vector3(), side = new THREE.Vector3(), nn = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      t.copy(L[Math.min(n - 1, i + 1)]).sub(L[Math.max(0, i - 1)]).normalize();
      side.copy(this.side).addScaledVector(t, -this.side.dot(t)).normalize();
      nn.crossVectors(t, side).normalize();
      const w = (this.o.width / 2) * scale * (1 + (this.o.taper - 1) * (i / (n - 1)));
      pos.setXYZ(i * 2, L[i].x - side.x * w, L[i].y - side.y * w, L[i].z - side.z * w);
      pos.setXYZ(i * 2 + 1, L[i].x + side.x * w, L[i].y + side.y * w, L[i].z + side.z * w);
      nor.setXYZ(i * 2, nn.x, nn.y, nn.z); nor.setXYZ(i * 2 + 1, nn.x, nn.y, nn.z);
    }
    pos.needsUpdate = nor.needsUpdate = true;
  }
  dispose() { this.geo.dispose(); }
}
