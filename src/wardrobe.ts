// Builds vibes ahead of time and keeps the last few, so that a reveal never makes the picture stutter.
import * as THREE from 'three';
import type { Stage } from './core/stage.ts';
import type { VibeDef, VibeInstance } from './core/types.ts';
import { T } from './text.ts';

const files = import.meta.glob<{ default: VibeDef }>('./vibes/*.ts');
const known = new Set(Object.keys(files).map((f) => f.slice(8, -3)));
/** Vibes that have both a file and a name, in the order of the list. */
export const VIBES = Object.keys(T.vibes).filter((id) => known.has(id));

export class Wardrobe {
  readonly defs = new Map<string, VibeDef>();
  detail = 1;
  /** Vibes that failed to build; never offered again. */
  readonly broken = new Set<string>();
  /** Built, not worn; oldest first. */
  private idle: { id: string; inst: VibeInstance }[] = [];
  private building = new Set<string>();
  /** Shapes, textures or shaders are being made right now. */
  get busy() { return this.making > 0; }
  private making = 0;
  private seed = 1;
  constructor(private stage: Stage) {}

  async def(id: string) {
    let d = this.defs.get(id);
    if (!d) { d = (await files[`./vibes/${id}.ts`]()).default; this.defs.set(id, d); }
    return d;
  }
  has(id: string) { return this.idle.some((x) => x.id === id); }
  /** Makes one ready in the background: shapes, shaders and textures. */
  async ready(id: string) {
    if (this.has(id) || this.building.has(id) || this.broken.has(id)) return;
    this.building.add(id);
    try { const inst = await this.make(id); if (inst) { this.idle.push({ id, inst }); this.trim(); } } finally { this.building.delete(id); }
  }
  /** One at a time with a breath in between, or five people walking in at once would freeze the picture. */
  private line: Promise<unknown> = Promise.resolve();
  private make(id: string): Promise<VibeInstance | null> {
    const job = this.line.then(() => this.build(id));
    this.line = job.then(() => new Promise((ok) => setTimeout(ok, 40)));
    return job;
  }
  private async build(id: string): Promise<VibeInstance | null> {
    this.making++;
    try {
      const d = await this.def(id), seed = this.seed++;
      let s = (seed * 2654435761) >>> 0 || 1;
      const rnd = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
      const inst = d.create({ rnd, detail: this.detail, seed });
      await this.warm(inst);
      return inst;
    } catch (e) { console.error('Vibe', id, 'could not be made:', e); this.broken.add(id); return null; } finally { this.making--; }
  }
  private async warm(inst: VibeInstance) {
    const { renderer, camera, scene } = this.stage, box = new THREE.Group();
    const spare = inst.paint && new THREE.Mesh(new THREE.PlaneGeometry(1, 1), inst.paint.material);
    const parts = [inst.head, inst.torso, inst.air, inst.world, spare, ...(inst.overlays ?? []).map((o) => o.mesh)].filter((x): x is THREE.Mesh => !!x);
    parts.forEach((p) => box.add(p));
    // One texture per turn, so the picture keeps moving meanwhile.
    for (const t of textures(box)) { renderer.initTexture(t); await pause(); }
    await Promise.race([renderer.compileAsync(box, camera, scene).catch(() => {}), new Promise((ok) => setTimeout(ok, 1500))]);
    parts.forEach((p) => p.removeFromParent()); spare?.geometry.dispose();
  }
  async take(id: string): Promise<VibeInstance | null> {
    for (let i = 0; i < 400 && this.building.has(id); i++) await new Promise((ok) => setTimeout(ok, 25));
    const i = this.idle.findIndex((x) => x.id === id);
    return i >= 0 ? this.idle.splice(i, 1)[0].inst : this.make(id);
  }
  /** Back from someone. It won't be needed soon, so it is the first to go when room is needed. */
  give(id: string, inst: VibeInstance) { this.idle.unshift({ id, inst }); this.trim(); }
  private trim() { while (this.idle.length > (this.detail < 1 ? 3 : 4)) discard(this.idle.shift()!.inst); }
}
const pause = () => new Promise((ok) => setTimeout(ok, 0));

function each(root: THREE.Object3D, fn: (m: THREE.Material, g: THREE.BufferGeometry | undefined) => void) {
  root.traverse((o) => { const x = o as THREE.Mesh; if (x.material) for (const m of Array.isArray(x.material) ? x.material : [x.material]) fn(m, x.geometry); });
}
function textures(root: THREE.Object3D) {
  const out = new Set<THREE.Texture>(), add = (v: unknown) => { const t = v as THREE.Texture; if (t?.isTexture && !(t as any).isVideoTexture && !(t as any).isRenderTargetTexture && t.image) out.add(t); };
  each(root, (m) => { for (const k in m) add((m as any)[k]); const u = (m as THREE.ShaderMaterial).uniforms; for (const k in u ?? {}) add(u[k]?.value); });
  return out;
}
/** Frees the graphics memory of a vibe. Textures shared with others come back by themselves when they are next drawn. */
function discard(inst: VibeInstance) {
  inst.dispose?.(); inst.paint?.dispose();
  for (const g of [inst.head, inst.torso, inst.air, inst.world]) if (g) { for (const t of textures(g)) t.dispose(); each(g, (m, geo) => { m.dispose(); geo?.dispose(); }); }
  for (const o of inst.overlays ?? []) o.dispose();
}
