import { FaceLandmarker } from '@mediapipe/tasks-vision';

export type Delegate = 'GPU' | 'CPU';
export const MAX_FACES = 5;
export interface Detection { n: number; lm: Float32Array; bs: Float32Array; names: string[]; ms: number }
/** What a detector needs to start, loaded and compiled once, so that starting another one is quick and needs no network. */
export interface Program { loader: string; wasm: WebAssembly.Module; model: Uint8Array }

/** MediaPipe's face landmarker behind one small interface. One detector has one way of working, for good: to change it, make another. */
export class Detector {
  private marker!: FaceLandmarker;
  private names: string[] = [];
  private lastT = 0;
  /** The browser took the graphics away. Nothing after that can be trusted. */
  onLost: () => void = () => {};

  async init(p: Program, delegate: Delegate) {
    const make = (await import(/* @vite-ignore */ p.loader)).default as (o: object) => Promise<unknown>;
    // The library looks for its program here, and forgets it after each use.
    const broken = new Promise<never>((_, bad) => {
      (globalThis as any).ModuleFactory = (o: object) => make({ ...o, instantiateWasm: (imports: WebAssembly.Imports, done: (i: WebAssembly.Instance, m: WebAssembly.Module) => void) => { WebAssembly.instantiate(p.wasm, imports).then((i) => done(i, p.wasm), bad); return {}; } });
    });
    const canvas = typeof document === 'undefined' ? new OffscreenCanvas(1, 1) : document.createElement('canvas');
    canvas.addEventListener('webglcontextlost', () => this.onLost());
    this.marker = await Promise.race([broken, FaceLandmarker.createFromOptions({ wasmLoaderPath: '', wasmBinaryPath: '' }, {
      baseOptions: { modelAssetBuffer: p.model.slice(), delegate },
      canvas,
      runningMode: 'VIDEO',
      numFaces: MAX_FACES,
      minFaceDetectionConfidence: 0.5,
      minFacePresenceConfidence: 0.5,
      minTrackingConfidence: 0.5,
      outputFaceBlendshapes: true,
      outputFacialTransformationMatrixes: false,
    })]);
  }

  detect(img: ImageBitmap | ImageData, t: number): Detection {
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
    return { n, lm, bs, names: this.names, ms: performance.now() - t0 };
  }
}
