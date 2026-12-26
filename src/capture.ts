export interface Shot { kind: 'photo' | 'clip'; blob: Blob; name: string }

const stamp = () => { const d = new Date(), p = (n: number) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}.${p(d.getMinutes())}.${p(d.getSeconds())}`; };
/** Call right after drawing, in the same task: the canvas is only sure to hold its picture then. */
export function photo(canvas: HTMLCanvasElement, vibe: string): Promise<Shot> {
  return new Promise((ok, bad) => canvas.toBlob((b) => (b ? ok({ kind: 'photo', blob: b, name: `${vibe} ${stamp()}.jpg` }) : bad(new Error('photo'))), 'image/jpeg', 0.92));
}
// H.264 in MP4 plays and shares almost everywhere; level 4 leaves room for a tall phone screen.
const TYPES = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1.42E028,mp4a.40.2', 'video/mp4;codecs=avc1.42E028,opus', 'video/mp4;codecs=avc1,opus', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];

export class ClipRecorder {
  private rec: MediaRecorder | null = null;
  private parts: Blob[] = [];
  private began = 0;
  static get type() { return typeof MediaRecorder === 'undefined' || !('captureStream' in HTMLCanvasElement.prototype) ? undefined : TYPES.find((t) => MediaRecorder.isTypeSupported(t)); }
  get active() { return !!this.rec; }
  get seconds() { return this.rec ? (performance.now() - this.began) / 1000 : 0; }
  start(canvas: HTMLCanvasElement, sound: MediaStream | null) {
    const type = ClipRecorder.type; if (!type || this.rec) return false;
    const s = new MediaStream(canvas.captureStream(30).getVideoTracks());
    for (const t of sound?.getAudioTracks() ?? []) s.addTrack(t.clone());
    const opt = { mimeType: s.getAudioTracks().length ? type : type.replace(/,(mp4a\.40\.2|opus)/, ''), videoBitsPerSecond: 6_000_000, audioBitsPerSecond: 128_000 };
    let rec: MediaRecorder;
    try { rec = new MediaRecorder(s, opt); } catch { try { rec = new MediaRecorder(s); } catch { return false; } }
    this.parts = []; rec.ondataavailable = (e) => { if (e.data.size) this.parts.push(e.data); };
    try { rec.start(500); } catch { return false; }
    this.rec = rec; this.began = performance.now();
    return true;
  }
  stop(vibe: string): Promise<Shot | null> {
    const rec = this.rec; if (!rec) return Promise.resolve(null);
    return new Promise((ok) => {
      rec.onstop = () => {
        this.rec = null; rec.stream.getTracks().forEach((t) => t.stop());
        const type = (rec.mimeType || 'video/webm').split(';')[0], blob = new Blob(this.parts, { type }); this.parts = [];
        ok(blob.size ? { kind: 'clip', blob, name: `${vibe} ${stamp()}.${type.includes('mp4') ? 'mp4' : 'webm'}` } : null);
      };
      rec.stop();
    });
  }
}
export const asFile = (s: Shot) => new File([s.blob], s.name, { type: s.blob.type });
export function canShare(s: Shot) { try { return !!navigator.canShare?.({ files: [asFile(s)] }); } catch { return false; } }
export function save(s: Shot) {
  const a = document.createElement('a'), u = URL.createObjectURL(s.blob); a.href = u; a.download = s.name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60_000);
}
