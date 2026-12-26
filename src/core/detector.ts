import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';

export type Delegate = 'GPU' | 'CPU';
export const MAX_FACES = 5;
export interface Detection { n: number; lm: Float32Array; bs: Float32Array; names: string[]; ms: number; delegate: Delegate }

/** MediaPipe's face landmarker behind one small interface; runs in a worker, or on the page where a worker can't. */
export class Detector {
  private marker!: FaceLandmarker;
  private names: string[] = [];
  delegate: Delegate = 'GPU';
  private lastT = 0;

  async init(base: string, want: Delegate | 'auto') {
    let files = await FilesetResolver.forVisionTasks(base + 'mp', true), factory: unknown = null;
    if (typeof document !== 'undefined') {
      // On the page the library would add its program as an old-style script, which the module version isn't. Hand it over ready.
      factory = (await import(/* @vite-ignore */ files.wasmLoaderPath as string)).default;
      files = { ...files, wasmLoaderPath: '' };
    }
    const model = new Uint8Array(await (await fetch(base + 'models/face_landmarker.task')).arrayBuffer());
    const make = (delegate: Delegate) => {
      if (factory) (globalThis as any).ModuleFactory = factory;
      return FaceLandmarker.createFromOptions(files, {
        baseOptions: { modelAssetBuffer: model.slice(), delegate },
        canvas: delegate === 'GPU' && typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(1, 1) : undefined,
        runningMode: 'VIDEO',
        numFaces: MAX_FACES,
        minFaceDetectionConfidence: 0.5,
        minFacePresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
        outputFaceBlendshapes: true,
        outputFacialTransformationMatrixes: false,
      });
    };
    this.remake = async (d) => { const old = this.marker; this.marker = await make(d); this.delegate = d; old?.close(); };
    if (want === 'CPU') return this.remake('CPU');
    try { await this.remake('GPU'); } catch (e) { console.warn('Face tracking falls back to the processor:', e); await this.remake('CPU'); }
  }
  remake: (d: Delegate) => Promise<void> = async () => {};

  detect(img: ImageBitmap | HTMLVideoElement | HTMLCanvasElement, t: number): Detection {
    this.lastT = t = Math.max(t, this.lastT + 1);
    const t0 = performance.now();
    const r = this.marker.detectForVideo(img, t);
    const n = r.faceLandmarks.length;
    const lm = new Float32Array(n * 478 * 3), bs = new Float32Array(n * 52);
    for (let f = 0; f < n; f++) {
      const pts = r.faceLandmarks[f];
      for (let i = 0; i < pts.length && i < 478; i++) {
        const o = (f * 478 + i) * 3;
        lm[o] = pts[i].x; lm[o + 1] = pts[i].y; lm[o + 2] = pts[i].z;
      }
      const cats = r.faceBlendshapes[f]?.categories ?? [];
      if (cats.length && !this.names.length) this.names = cats.map((c) => c.categoryName);
      for (let i = 0; i < cats.length && i < 52; i++) bs[f * 52 + i] = cats[i].score;
    }
    return { n, lm, bs, names: this.names, ms: performance.now() - t0, delegate: this.delegate };
  }
}
