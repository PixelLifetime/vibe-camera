// Test bench without a camera: plays a recorded clip with its stored tracking through the real stage, step by step.
import * as THREE from 'three';
import { Stage, type Rig } from '../src/core/stage.ts';
import { FaceBook } from '../src/core/faces.ts';
import { measureRoom } from '../src/core/room.ts';
import { rng } from '../src/kit/math.ts';
import type { Beat, RawFace, VibeDef } from '../src/core/types.ts';

const load = (id: string) => import(/* @vite-ignore */ '/src/vibes/' + id + '.ts');
const BPM: Record<string, [number, number]> = { count: [138, 3], hero: [174, 4], starlight: [142, 4], frost: [80, 4], mirrorball: [118, 4], neon: [100, 4], dream: [72, 4], parrot: [112, 2], noon: [100, 4], noir: [84, 4], vinok: [126, 4], dragon: [140, 4], orbit: [112, 4], wig: [86, 4], countdown: [128, 4], duck: [116, 4] };
interface Job { vibes: string[]; clip: string; at: number[]; lead?: number; w: number; h: number; dpr?: number; pre?: number; bare?: boolean; every?: boolean; zoom?: number; quality?: number; occluder?: boolean }
const canvas = document.getElementById('c') as HTMLCanvasElement;
let stage: Stage | null = null;

const beatAt = (id: string, t: number): Beat => {
  const [bpm, per] = BPM[id] ?? [120, 4], pos = (t * bpm) / 60, phase = pos % 1, inBar = pos % per;
  return { pos, phase, pulse: Math.exp(-phase * 5), bar: inBar < 1 ? 1 - inBar : 0, level: 0.55 + 0.35 * Math.exp(-phase * 5), bpm };
};
async function run(job: Job): Promise<{ shots: string[]; info: Record<string, unknown> }> {
  stage ??= new Stage(canvas, { preserve: true });
  const s = stage;
  for (const r of [...s.rigs]) s.removeRig(r);
  const base = `/clips/${job.clip}`;
  const track = await (await fetch(`${base}/track.json`)).json();
  const sq = await fetch(`${base}/track_square.json`); const T = sq.ok && sq.headers.get('content-type')?.includes('json') ? await sq.json() : track;
  s.setSize(job.w, job.h, job.dpr ?? 1); s.setVideo(track.width, track.height, false);
  if (job.zoom) { /* a closer look at the middle of the picture */ }
  const book = new FaceBook(), rigs = new Map<number, Rig>(), t0 = performance.now();
  const defs: VibeDef[] = [];
  for (const id of job.vibes) if (id !== 'none') { const m: any = await load(id); defs.push(m.default); }
  const tCreate: Record<string, number> = {};
  book.onNew = (f) => {
    const rig = s.addRig(f); rigs.set(f.id, rig);
    if (defs.length) {
      const order = book.list.length; const d = defs[(order) % defs.length] ?? defs[0], a = performance.now();
      rig.setVibe(d.create({ rnd: rng(f.id * 77 + 5), detail: 1, seed: f.id })); tCreate[d.id] = Math.round(performance.now() - a);
    }
  };
  const fps = track.fps, N = T.frames.length, dt = 1 / fps, shots: string[] = [];
  const pre = job.pre ?? 1.7, first = Math.round((job.at[0] - pre) * fps), last = Math.round(job.at[job.at.length - 1] * fps);
  const want = new Set(job.every ? Array.from({ length: Math.round((job.at[1] - job.at[0]) * fps) }, (_, i) => Math.round(job.at[0] * fps) + i) : job.at.map((a) => Math.round(a * fps)));
  const img = (i: number) => new Promise<HTMLImageElement>((ok, bad) => { const im = new Image(); im.onload = () => ok(im); im.onerror = bad; im.src = `${base}/f${String(i + 1).padStart(4, '0')}.jpg`; });
  const tex = new THREE.Texture(); tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false; tex.colorSpace = THREE.NoColorSpace;
  let ms = 0, n = 0; const errs: string[] = [];
  for (let k = first; k <= last; k++) {
    const i = ((k % N) + N) % N, t = (k - first) * dt;
    const raw: RawFace[] = T.frames[i].faces.map((f: any) => ({ lm: Float32Array.from(f.lm), bs: f.bs }));
    book.update(raw, track.width, track.height, dt); book.tick(dt, 1);
    if (!s.lead || job.lead !== undefined) { const L = [...rigs.values()].sort((a, b) => b.face.size - a.face.size); s.lead = L[job.lead ?? 0] ?? null; }
    const draw = want.has(k);
    let im: HTMLImageElement | null = null;
    if (draw || k === first) { im = await img(i); const lf = s.lead?.face; s.room = measureRoom(im, lf && { cx: lf.cx, cy: lf.cy, size: lf.size }, track.width / track.height); if (k === first) (s as any).lightNow = { ...s.room }; }
    s.occluder.colorWrite = !!job.occluder;
    try { s.update(dt, t, beatAt(job.vibes[0], t)); } catch (e) { errs.push(String((e as Error).stack ?? e)); break; }
    if (draw && im) {
      tex.image = im; tex.needsUpdate = true; s.showFrame(tex);
      const a = performance.now(); s.render(); s.renderer.getContext().finish(); ms += performance.now() - a; n++;
      shots.push(canvas.toDataURL('image/jpeg', job.quality ?? 0.9));
    }
  }
  const info = { ms: Math.round(ms / Math.max(1, n)), calls: s.renderer.info.render.calls, triangles: s.renderer.info.render.triangles, geometries: s.renderer.info.memory.geometries, textures: s.renderer.info.memory.textures, createMs: tCreate, errors: errs, total: Math.round(performance.now() - t0) };
  return { shots, info };
}
(window as any).run = run; (window as any).ready = true;
