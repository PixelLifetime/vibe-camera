import * as THREE from 'three';
import { CAMERA_GLSL, shared } from './glsl.ts';
import { FACE_UV } from './face-data.ts';
import { faceTriangles } from '../kit/paint.ts';
import { HEAD } from '../kit/anchors.ts';
import { verticalFov } from './pose.ts';
import { damp } from './smooth.ts';
import type { LiveFace } from './faces.ts';
import type { Beat, Grade, VibeInstance } from './types.ts';

/** What the room looks like, measured from the camera picture; lights the props. */
export interface RoomLight { level: number; r: number; g: number; b: number; side: number; top: number; face?: number }

/** The face mesh ends at the forehead; one more row of points carries the paint up under hair and hats. */
const TOP = [234, 127, 162, 21, 54, 103, 67, 109, 10, 338, 297, 332, 284, 251, 389, 356, 454];
const NF = 468 + TOP.length;
const FACE_UV_X = [...FACE_UV, ...TOP.flatMap((i, k) => { const up = Math.sin((k / (TOP.length - 1)) * Math.PI); return [FACE_UV[i * 2], FACE_UV[i * 2 + 1] + 0.1 * up]; })];
const TOP_TRI = TOP.slice(1).flatMap((b, k) => { const a = TOP[k], x = 468 + k; return [a, b, x, b, x + 1, x]; });
function extend(p: Float32Array) {
  for (let k = 0; k < TOP.length; k++) {
    const i = TOP[k] * 3, up = Math.sin((k / (TOP.length - 1)) * Math.PI), o = (468 + k) * 3;
    p[o] = p[i] * (1 - 0.1 * up); p[o + 1] = p[i + 1] + 3.6 * up; p[o + 2] = p[i + 2] - 2.9 * up - 0.3;
  }
}

/** Everything drawn for one person. */
export class Rig {
  root = new THREE.Group();
  head = new THREE.Group();
  torso = new THREE.Group();
  air = new THREE.Group();
  inst: VibeInstance | null = null;
  reveal = 0; t = 0; leaving = false;
  private faceGeo = new THREE.BufferGeometry();
  private occGeo = new THREE.BufferGeometry();
  private paintMesh: THREE.Mesh | null = null;
  private occ = new THREE.Group();
  private torsoQ = new THREE.Quaternion(); private torsoP = new THREE.Vector3(); private torsoInit = false;
  constructor(public face: LiveFace, private stage: Stage) {
    for (const g of [this.faceGeo, this.occGeo]) {
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NF * 3), 3).setUsage(THREE.DynamicDrawUsage));
    }
    this.faceGeo.setAttribute('uv', new THREE.Float32BufferAttribute(FACE_UV_X, 2));
    this.faceGeo.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(NF * 3), 3));
    this.faceGeo.setIndex([...faceTriangles({ eyes: true }), ...TOP_TRI]);
    this.occGeo.setIndex(faceTriangles({ eyes: true, mouth: true }));
    const fm = new THREE.Mesh(this.occGeo, stage.occluder); fm.frustumCulled = false; fm.renderOrder = -90;
    const sk = new THREE.Mesh(stage.skull, stage.occluder); sk.renderOrder = -90;
    this.occ.add(fm, sk);
    this.head.add(this.occ);
    this.head.matrixAutoUpdate = false;
    this.root.add(this.head, this.torso, this.air);
    stage.scene.add(this.root);
  }
  setVibe(inst: VibeInstance | null) {
    this.clearVibe();
    this.inst = inst; this.reveal = 0; this.t = 0; this.leaving = false;
    if (!inst) return;
    this.head.add(inst.head);
    if (inst.torso) this.torso.add(inst.torso);
    if (inst.air) this.air.add(inst.air);
    if (inst.world) this.stage.scene.add(inst.world);
    if (inst.paint) {
      this.paintMesh = new THREE.Mesh(this.faceGeo, inst.paint.material);
      this.paintMesh.frustumCulled = false; this.paintMesh.renderOrder = -80;
      this.head.add(this.paintMesh);
    }
  }
  clearVibe() {
    const i = this.inst; if (!i) return;
    this.head.remove(i.head); if (i.torso) this.torso.remove(i.torso); if (i.air) this.air.remove(i.air); if (i.world) this.stage.scene.remove(i.world);
    if (this.paintMesh) { this.head.remove(this.paintMesh); this.paintMesh = null; }
    for (const o of i.overlays ?? []) o.mesh.removeFromParent();
    this.inst = null;
  }
  update(dt: number, beat: Beat) {
    const f = this.face;
    this.head.matrix.copy(f.matrix); this.head.matrixWorldNeedsUpdate = true;
    this.air.position.copy(f.pos);
    // The body: follows the head's place, turns only a part of the way, and slowly.
    const e = new THREE.Euler(f.pitch * 0.1, f.yaw * 0.35, f.roll * 0.12, 'YXZ'), q = new THREE.Quaternion().setFromEuler(e);
    const neck = new THREE.Vector3(0, -10, -4), want = neck.clone().applyQuaternion(f.quat).add(f.pos);
    if (!this.torsoInit) { this.torsoQ.copy(q); this.torsoInit = true; }
    this.torsoQ.slerp(q, 1 - Math.exp(-7 * dt));
    this.torsoP.copy(want).sub(neck.applyQuaternion(this.torsoQ));
    this.torso.position.copy(this.torsoP); this.torso.quaternion.copy(this.torsoQ);
    this.root.visible = f.presence > 0.02;
    const p = this.faceGeo.attributes.position as THREE.BufferAttribute, o = this.occGeo.attributes.position as THREE.BufferAttribute;
    (p.array as Float32Array).set(f.local.subarray(0, 468 * 3)); extend(p.array as Float32Array); p.needsUpdate = true;
    const oa = o.array as Float32Array;
    // The occluder sits a little inside the skin, so paint and glasses on the skin are not eaten by it.
    for (let i = 0; i < 468; i++) { oa[i * 3] = f.local[i * 3] * 0.985; oa[i * 3 + 1] = f.local[i * 3 + 1] * 0.985; oa[i * 3 + 2] = f.local[i * 3 + 2] - 0.35; }
    o.needsUpdate = true;
    if (this.paintMesh) this.faceGeo.computeVertexNormals();
    if (!this.inst) return;
    this.t += dt;
    this.reveal = this.leaving ? Math.max(0, this.reveal - dt / 0.35) : Math.min(1, this.reveal + dt / 1.1);
    const r = this.reveal * Math.min(1, f.presence * 1.4);
    this.inst.update(f, dt, this.t, r, beat);
    this.inst.paint?.sync(Math.min(1, r * 1.5), beat.pulse);
    if (this.inst.world) this.inst.world.visible = this.root.visible;
  }
  dispose() { this.clearVibe(); this.stage.scene.remove(this.root); this.faceGeo.dispose(); this.occGeo.dispose(); }
}

export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(63, 1, 1, 2000);
  readonly occluder = new THREE.MeshBasicMaterial({ colorWrite: false });
  readonly skull: THREE.BufferGeometry;
  rigs: Rig[] = [];
  lead: Rig | null = null;
  room: RoomLight = { level: 0.45, r: 1, g: 1, b: 1, side: 0, top: 0, face: 0.45 };
  private key = new THREE.DirectionalLight('#ffffff', 2);
  private hemi = new THREE.HemisphereLight('#ffffff', '#8b7a6b', 1.2);
  private fill = new THREE.DirectionalLight('#ffffff', 0.5);
  private w = 1; private h = 1; private vw = 0; private vh = 0;
  private lightNow: RoomLight = { ...this.room };
  private grade = { exposure: 1, contrast: 1, saturation: 1, toning: 0, vignette: 0, bloom: 0 };
  /** Name of the graphics chip. */
  readonly chip: string;
  /** Added by the app for the look-over before a vibe arrives. */
  readonly extras = new THREE.Group();

  constructor(canvas: HTMLCanvasElement, opts: { preserve?: boolean } = {}) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!opts.preserve });
    const gl = this.renderer.getContext(), info = gl.getExtension('WEBGL_debug_renderer_info');
    this.chip = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)).slice(0, 120);
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1;
    this.scene.add(this.key, this.hemi, this.fill, this.extras);
    this.key.position.set(0.5, 1, 0.9); this.fill.position.set(-0.8, 0.1, 0.5);
    this.scene.environment = studio(this.renderer);
    const bg = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: shared, depthTest: false, depthWrite: false, toneMapped: false,
      vertexShader: 'varying vec2 vUv; void main(){ vUv=position.xy*0.5+0.5; gl_Position=vec4(position.xy,0.999,1.0); }',
      fragmentShader: `${CAMERA_GLSL} varying vec2 vUv; void main(){ gl_FragColor=vec4(cameraColor(vUv),1.0); }`,
    }));
    bg.frustumCulled = false; bg.renderOrder = -1000; this.scene.add(bg);
    this.skull = skullGeometry();
  }
  setSize(w: number, h: number, dpr: number) {
    this.w = w; this.h = h;
    this.renderer.setPixelRatio(dpr); this.renderer.setSize(w, h, false);
    this.renderer.getDrawingBufferSize(shared.uRes.value); shared.uAspect.value = w / h;
    this.fitCamera();
  }
  setVideo(vw: number, vh: number, flip: boolean) { this.vw = vw; this.vh = vh; shared.uFlip.value = flip ? 1 : 0; this.fitCamera(); }
  /** The picture fills the screen; the 3D camera covers exactly the part of the camera frame that shows. */
  private fitCamera() {
    const { vw, vh, w, h } = this; if (!vw || !vh) return;
    const s = Math.max(w / vw, h / vh), cw = w / s / vw, ch = h / s / vh, cx = (1 - cw) / 2, cy = (1 - ch) / 2;
    shared.uCrop.value.set(cx, cy, cw, ch);
    this.camera.fov = verticalFov(vw, vh); this.camera.aspect = vw / vh;
    this.camera.setViewOffset(vw, vh, cx * vw, cy * vh, cw * vw, ch * vh);
    this.camera.updateProjectionMatrix();
  }
  /** Camera frame position (0..1, y down) to canvas position (0..1, y down). */
  toCanvas(x: number, y: number): [number, number] { const c = shared.uCrop.value; return [(x - c.x) / c.z, (y - c.y) / c.w]; }
  showFrame(t: THREE.Texture) { shared.uVideo.value = t; }

  addRig(f: LiveFace) { const r = new Rig(f, this); this.rigs.push(r); return r; }
  removeRig(r: Rig) { this.rigs = this.rigs.filter((x) => x !== r); if (this.lead === r) this.lead = null; r.dispose(); }

  update(dt: number, time: number, beat: Beat) {
    shared.uTime.value = time;
    this.light(dt);
    for (const r of this.rigs) r.update(dt, beat);
    this.scene.updateMatrixWorld();
    // Picture look: the lead vibe's, softer when several people share the picture.
    const lead = this.lead?.inst ? this.lead : null;
    const others = this.rigs.filter((r) => r.inst && r !== lead && r.face.presence > 0.5).length;
    const k = lead ? Math.min(1, lead.reveal * 1.3) * lead.face.presence * (others ? 0.6 : 1) : 0, g: Grade = lead?.inst?.grade ?? {};
    const full = lead ? Math.min(1, lead.reveal * 1.3) * lead.face.presence : 0;
    const mix = (key: keyof typeof this.grade, base: number) => (this.grade[key] = damp(this.grade[key], base + ((g[key] as number | undefined ?? base) - base) * (key === 'saturation' && g.saturation === 0 ? full : k), 10, dt));
    shared.uExposure.value = mix('exposure', 1); shared.uContrast.value = mix('contrast', 1); shared.uSat.value = mix('saturation', 1);
    shared.uToning.value = mix('toning', 0); shared.uVignette.value = mix('vignette', 0); shared.uBloom.value = mix('bloom', 0);
    // A dark face under a dark look would vanish: a soft lamp keeps it readable, whatever the room or the skin tone.
    const seen = (this.lightNow.face ?? 0.45) * shared.uExposure.value, want = lead ? 0.3 : 0;
    const gain = lead ? Math.min(1.5, Math.max(0, want / Math.max(0.06, seen) - 1)) * k : 0;
    shared.uLamp.value.w = damp(shared.uLamp.value.w, gain, 5, dt);
    if (this.lead) {
      const c = new THREE.Vector3(0, -1, 0).applyMatrix4(this.lead.face.matrix), d = -c.z; c.project(this.camera);
      shared.uLamp.value.set((c.x * 0.5 + 0.5) * shared.uAspect.value, c.y * 0.5 + 0.5, Math.max(0.1, (17 / d) * this.camera.projectionMatrix.elements[5] * 0.5), shared.uLamp.value.w);
    }
    if (g.shadows !== undefined) shared.uShadows.value.set(g.shadows).convertLinearToSRGB();
    if (g.highlights !== undefined) shared.uHighlights.value.set(g.highlights).convertLinearToSRGB();
    shared.uVigColor.value.set(g.vignetteColor ?? '#000000').convertLinearToSRGB();
    this.warps();
    const v = new THREE.Vector3();
    for (const r of this.rigs) for (const o of r.inst?.overlays ?? []) {
      const on = r === lead && k > 0.004;
      if (on && !o.mesh.parent) this.scene.add(o.mesh);
      o.mesh.visible = on; if (!on) continue;
      v.set(0, 1, 0).applyMatrix4(r.face.matrix); const d = -v.z; v.project(this.camera);
      const u = o.material.uniforms; u.uFace.value.set(v.x * 0.5 + 0.5, v.y * 0.5 + 0.5); u.uAmount.value = Math.min(1, r.reveal * 1.2) * r.face.presence; u.uBeat.value = beat.pulse;
      u.uFaceR.value = (10 / d) * this.camera.projectionMatrix.elements[5] * 0.5;
    }
  }
  private warps() {
    let n = 0; const v = new THREE.Vector3(), asp = shared.uAspect.value;
    for (const r of this.rigs) for (const w of r.inst?.warps ?? []) {
      if (n >= 10) break;
      const ids = Array.isArray(w.at) ? w.at : [w.at]; v.set(0, 0, 0);
      for (const i of ids) { v.x += r.face.local[i * 3]; v.y += r.face.local[i * 3 + 1]; v.z += r.face.local[i * 3 + 2]; }
      v.divideScalar(ids.length).applyMatrix4(r.face.matrix); const d = -v.z; v.project(this.camera);
      shared.uWarp.value[n++].set((v.x * 0.5 + 0.5) * asp, v.y * 0.5 + 0.5, (w.radius / d) * this.camera.projectionMatrix.elements[5] * 0.5, w.strength * Math.min(1, r.reveal * 1.5) * r.face.presence);
    }
    shared.uWarps.value = n;
  }
  private light(dt: number) {
    const n = this.lightNow, t = this.room; for (const k in n) (n as any)[k] = damp((n as any)[k], (t as any)[k], 2.5, dt);
    const lv = 0.35 + n.level * 1.5, c = new THREE.Color(n.r, n.g, n.b);
    this.key.color.copy(c); this.hemi.color.copy(c); this.fill.color.copy(c);
    this.key.intensity = 1.9 * lv; this.hemi.intensity = 1.15 * lv; this.fill.intensity = 0.5 * lv;
    this.key.position.set(n.side * 1.6 + 0.25, 1 + n.top * 0.6, 0.9);
    this.scene.environmentIntensity = 0.75 * lv;
  }
  render() { this.renderer.render(this.scene, this.camera); }
}

/** Head shape behind the face, seen only by the depth buffer: hides the far side of hats, horns and collars. */
function skullGeometry() {
  const g = new THREE.SphereGeometry(1, 32, 24), p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const below = Math.max(0, -y);
    x *= HEAD.radii.x * (1 - 0.22 * below) * 0.93; z *= HEAD.radii.z * 0.93; y *= HEAD.radii.y * (y > 0 ? 0.94 : 1.0);
    if (z > 0) z *= 0.74;
    p.setXYZ(i, x + HEAD.center.x, y + HEAD.center.y, z + HEAD.center.z);
  }
  const neck = new THREE.CylinderGeometry(5.2, 6.2, 12, 20, 1, true); neck.translate(0, -11.5, -4.2);
  const a = g.toNonIndexed(), b = neck.toNonIndexed(), out = new THREE.BufferGeometry();
  const arr = new Float32Array(a.attributes.position.array.length + b.attributes.position.array.length);
  arr.set(a.attributes.position.array as Float32Array); arr.set(b.attributes.position.array as Float32Array, a.attributes.position.array.length);
  out.setAttribute('position', new THREE.BufferAttribute(arr, 3));
  return out;
}

/** Reflections: a dim room with a big window, a lamp and a strip light, drawn by us. */
function studio(renderer: THREE.WebGLRenderer) {
  const s = new THREE.Scene(), box = (x: number, y: number, z: number, w: number, h: number, c: string, k: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m);
  };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(50, 24, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 p; void main(){ p=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: 'varying vec3 p; void main(){ float h=p.y*0.5+0.5; vec3 c=mix(vec3(0.10,0.085,0.075),vec3(0.42,0.44,0.48),smoothstep(0.25,0.95,h)); gl_FragColor=vec4(c,1.0); }' }));
  s.add(sky);
  box(-9, 7, 9, 9, 7, '#f4f8ff', 7); box(10, 5, 6, 3, 9, '#ffe3bd', 5); box(0, 14, 0, 12, 4, '#ffffff', 5); box(6, 1, -12, 5, 8, '#9db8ff', 2.4); box(-12, 0, -5, 4, 9, '#ffc9a0', 2);
  const pm = new THREE.PMREMGenerator(renderer), t = pm.fromScene(s, 0.02).texture; pm.dispose();
  return t;
}
