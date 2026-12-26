import { APPLE } from './device.ts';

export type Problem = 'refused' | 'none' | 'busy' | 'insecure' | 'unsupported' | 'lost' | 'download' | 'tracker';
export class CameraError extends Error { constructor(public problem: Problem, cause?: unknown) { super(problem, { cause }); } }

/** The phone's camera: back one first, the front one mirrored. */
export class Camera {
  readonly video = document.createElement('video');
  facing: 'environment' | 'user' = 'environment';
  /** Another camera to switch to. */
  canFlip = false;
  canLight = false;
  light = false;
  onLost: () => void = () => {};
  /** The frame changed shape: another camera, or the phone was turned. */
  onShape: () => void = () => {};
  private track: MediaStreamTrack | null = null;
  constructor() {
    const v = this.video; v.muted = true; v.playsInline = true; v.setAttribute('playsinline', '');
    // Safari may stop a video that isn't part of the page.
    if (APPLE) { v.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:.01;pointer-events:none;z-index:-1'; v.setAttribute('aria-hidden', 'true'); document.body.append(v); }
    v.addEventListener('resize', () => { if (v.videoWidth) this.size = [v.videoWidth, v.videoHeight]; this.onShape(); });
  }
  get mirror() { return this.facing === 'user'; }
  /** Width and height of the last picture, kept after closing. */
  size: [number, number] = [0, 0];
  get on() { return !!this.track && this.track.readyState === 'live'; }

  async open(facing = this.facing) {
    if (!window.isSecureContext) throw new CameraError('insecure');
    if (!navigator.mediaDevices?.getUserMedia) throw new CameraError('unsupported');
    this.close();
    const size = { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30, max: 30 } };
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: facing }, ...size } });
    } catch (e) {
      const n = (e as DOMException).name;
      if (n === 'OverconstrainedError') stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: true });
      else throw new CameraError(n === 'NotAllowedError' || n === 'SecurityError' ? 'refused' : n === 'NotFoundError' || n === 'DevicesNotFoundError' ? 'none' : n === 'NotReadableError' || n === 'AbortError' || n === 'TrackStartError' ? 'busy' : 'unsupported', e);
    }
    const t = (this.track = stream.getVideoTracks()[0]);
    t.addEventListener('ended', () => { if (this.track === t) { this.track = null; this.onLost(); } });
    // A laptop's only camera often gives no direction; treat it as facing the user.
    const got = t.getSettings().facingMode as typeof facing | undefined;
    this.facing = got === 'user' || got === 'environment' ? got : facing;
    this.light = false;
    this.canLight = !!(t.getCapabilities?.() as any)?.torch;
    this.video.srcObject = stream;
    await this.video.play().catch(() => {});
    if (!this.video.videoWidth) await new Promise<void>((ok, bad) => { this.video.addEventListener('loadeddata', () => ok(), { once: true }); setTimeout(() => bad(new CameraError('busy')), 8000); });
    const list = await navigator.mediaDevices.enumerateDevices().catch(() => []);
    this.canFlip = list.filter((d) => d.kind === 'videoinput').length > 1;
    this.size = [this.video.videoWidth, this.video.videoHeight];
    this.onShape();
  }
  async flip() {
    const was = this.facing;
    try { await this.open(was === 'user' ? 'environment' : 'user'); } catch { await this.open(was); }
  }
  async setLight(on: boolean) {
    try { await this.track?.applyConstraints({ advanced: [{ torch: on } as any] }); this.light = on; } catch { this.canLight = false; }
  }
  close() { const t = this.track; this.track = null; t?.stop(); this.video.srcObject = null; this.light = false; }
}
