// Plays each vibe's song as a seamless loop, crossfades between them and tells the props where the beat is.
import type { Beat } from '../core/types.ts';
import { APPLE } from '../device.ts';

interface Shot { ogg: string; m4a: string; duration: number }
interface Song { bpm: number; beatsPerBar: number; bars: number; ogg: string; m4a: string; loopStart: number; loopEnd: number; sting?: Shot; react?: Shot }
interface Voice { id: string; src: AudioBufferSourceNode; gain: GainNode; at: number }

const FADE = 0.7;
const SONGS_KEPT = 3, SHOTS_KEPT = 12;

export class Player {
  private ctx: AudioContext | null = null;
  private songs: Record<string, Song> = {};
  private listed: Promise<void> | null = null;
  private cache = new Map<string, Promise<AudioBuffer | null>>();
  private voice: Voice | null = null;
  /** What should play, even while it is still loading or muted. */
  private want: string | null = null;
  private wantAt = 0;
  private bus!: GainNode; private filter!: BiquadFilterNode; private duck!: GainNode; private crowd!: GainNode; private master!: GainNode; private fx!: GainNode;
  private meter!: AnalyserNode; private out!: MediaStreamAudioDestinationNode;
  private wave = new Float32Array(512) as Float32Array<ArrayBuffer>;
  private lastReact = -9;
  private levelNow = 0;
  private quiet = false;
  readonly ext: 'ogg' | 'm4a' = 'ogg';
  muted = false;
  constructor(private base: string) {
    try { this.muted = localStorage.getItem('muted') === '1'; } catch { /* private mode */ }
    const a = document.createElement('audio');
    this.ext = a.canPlayType('audio/ogg; codecs=opus') ? 'ogg' : 'm4a';
  }

  /** Must run inside the start tap, or the browser keeps the sound off. */
  start() {
    if (this.ctx) return;
    const C = window.AudioContext ?? (window as any).webkitAudioContext; if (!C) return;
    // On an iPhone, music from a page follows the ring switch unless it says that it is music.
    if (APPLE && 'audioSession' in navigator) try { (navigator as any).audioSession.type = 'playback'; } catch { /* older Safari */ }
    const c = (this.ctx = new C({ latencyHint: 'interactive' }) as AudioContext);
    const g = (v = 1) => { const n = c.createGain(); n.gain.value = v; return n; };
    this.bus = g(); this.duck = g(); this.crowd = g(); this.fx = g(0.95); this.master = g(this.muted ? 0 : 1);
    this.filter = c.createBiquadFilter(); this.filter.type = 'lowpass'; this.filter.frequency.value = 20000; this.filter.Q.value = 0.8;
    const lim = c.createDynamicsCompressor(); lim.threshold.value = -3; lim.ratio.value = 12; lim.attack.value = 0.002; lim.release.value = 0.12; lim.knee.value = 2;
    this.meter = c.createAnalyser(); this.meter.fftSize = 512;
    this.out = c.createMediaStreamDestination();
    this.bus.connect(this.filter).connect(this.duck).connect(this.crowd).connect(lim); this.fx.connect(lim);
    this.crowd.connect(this.meter);
    lim.connect(this.master); this.master.connect(c.destination); this.master.connect(this.out);
    void c.resume(); void this.list();
  }
  get running() { return !!this.ctx && this.ctx.state === 'running'; }
  get time() { return this.ctx?.currentTime ?? 0; }
  /** Sound track for clips; null when muted, because a clip then has none. */
  get stream(): MediaStream | null { return this.ctx && !this.muted ? this.out.stream : null; }
  get playing() { return this.voice?.id ?? null; }

  private list() {
    return (this.listed ??= fetch(this.base + 'music/songs.json').then((r) => r.json()).then((j) => { this.songs = j; }).catch(() => { this.listed = null; }) as Promise<void>);
  }
  private file(name: string, kept: number): Promise<AudioBuffer | null> {
    const hit = this.cache.get(name);
    if (hit) { this.cache.delete(name); this.cache.set(name, hit); return hit; }
    const p = fetch(this.base + 'music/' + name).then((r) => { if (!r.ok) throw new Error(name); return r.arrayBuffer(); }).then((b) => this.ctx!.decodeAudioData(b))
      .catch(() => { this.cache.delete(name); return null; });
    this.cache.set(name, p);
    const shots = kept === SHOTS_KEPT, same = [...this.cache.keys()].filter((k) => /\.(sting|react)\./.test(k) === shots);
    // A decoded song is about 15 MB, so only a few stay.
    const playing = this.voice && this.songs[this.voice.id]?.[this.ext];
    for (const k of same.filter((k) => k !== playing).slice(0, Math.max(0, same.length - kept))) if (k !== name) this.cache.delete(k);
    return p;
  }
  /** Gets likely songs ready. The first is loaded whole, the others only as far as their short sounds. */
  async prepare(ids: string[]) {
    if (!this.ctx) return; await this.list();
    ids.forEach((id, i) => { const s = this.songs[id]; if (!s) return; if (s.sting) void this.file(s.sting[this.ext], SHOTS_KEPT); if (i === 0) void this.file(s[this.ext], SONGS_KEPT); });
  }

  /** Switches to a vibe's song, with its reveal sound. */
  async play(id: string, sting = true) {
    this.want = id; this.wantAt = performance.now();
    const c = this.ctx; if (!c) return;
    await this.list(); if (this.want !== id) return;
    const s = this.songs[id];
    this.sweep(false);
    if (!s) { this.stopVoice(FADE); return; }
    if (sting) void this.shot(s.sting, 0.42, 1);
    if (this.voice?.id === id) return;
    const buf = await this.file(s[this.ext], SONGS_KEPT);
    if (!buf || this.want !== id || this.voice?.id === id) return;
    this.stopVoice(FADE);
    const src = c.createBufferSource(), gain = c.createGain(), at = c.currentTime + 0.03;
    src.buffer = buf; src.loop = true; src.loopStart = s.loopStart; src.loopEnd = Math.min(s.loopEnd, buf.duration);
    gain.gain.setValueAtTime(0.0001, at); gain.gain.exponentialRampToValueAtTime(1, at + 0.22);
    src.connect(gain).connect(this.bus); src.start(at, s.loopStart);
    this.voice = { id, src, gain, at };
    if (this.quiet) this.hush(false);
  }
  private stopVoice(fade: number) {
    const v = this.voice, c = this.ctx; this.voice = null; if (!v || !c) return;
    const t = c.currentTime; v.gain.gain.cancelScheduledValues(t); v.gain.gain.setTargetAtTime(0, t, fade / 4); v.src.stop(t + fade);
    v.src.onended = () => v.gain.disconnect();
  }
  stop() { this.want = null; this.stopVoice(FADE); }

  private async shot(s: Shot | undefined, duck: number, gain: number) {
    const c = this.ctx; if (!s || !c) return;
    const buf = await this.file(s[this.ext], SHOTS_KEPT); if (!buf || c.state !== 'running') return;
    const src = c.createBufferSource(), g = c.createGain(); g.gain.value = gain; src.buffer = buf; src.connect(g).connect(this.fx); src.start();
    src.onended = () => g.disconnect();
    const t = c.currentTime, d = this.duck.gain; d.cancelScheduledValues(t); d.setTargetAtTime(1 - duck, t, 0.03); d.setTargetAtTime(1, t + buf.duration * 0.6, 0.18);
  }
  /** Short answer to an open mouth and the like; not more than once in 1.6 s. */
  react(id: string) {
    if (!this.ctx || this.time - this.lastReact < 1.6 || this.voice?.id !== id) return;
    this.lastReact = this.time; void this.shot(this.songs[id]?.react, 0.3, 0.95);
  }
  /** Closes the filter while the next vibe is being chosen, opens it at the reveal. */
  sweep(on: boolean) {
    const c = this.ctx; if (!c) return; const f = this.filter.frequency, t = c.currentTime;
    f.cancelScheduledValues(t); f.setValueAtTime(Math.max(60, f.value), t); f.exponentialRampToValueAtTime(on ? 420 : 20000, t + (on ? 0.5 : 0.25));
  }
  /** One tick of the spinning names. */
  tick(k: number) {
    const c = this.ctx; if (!c || c.state !== 'running' || this.muted) return;
    const o = c.createOscillator(), g = c.createGain(), t = c.currentTime; o.type = 'triangle'; o.frequency.setValueAtTime(620 + 520 * k, t); o.frequency.exponentialRampToValueAtTime(300 + 260 * k, t + 0.04);
    g.gain.setValueAtTime(0.10, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.05); o.connect(g).connect(this.fx); o.start(t); o.stop(t + 0.06);
  }
  /** Nobody in view: the music walks off, and comes back when they do. */
  hush(on: boolean) {
    if (on === this.quiet) return; this.quiet = on;
    const c = this.ctx; if (!c) return; this.crowd.gain.cancelScheduledValues(c.currentTime); this.crowd.gain.setTargetAtTime(on ? 0.0001 : 1, c.currentTime, on ? 0.9 : 0.15);
  }
  /** Softer behind the review sheet. */
  under(on: boolean) { const c = this.ctx; if (c && !this.muted) this.master.gain.setTargetAtTime(on ? 0 : 1, c.currentTime, 0.12); }
  setMuted(m: boolean) {
    this.muted = m; try { localStorage.setItem('muted', m ? '1' : '0'); } catch { /* private mode */ }
    const c = this.ctx; if (!c) return; if (!m) void c.resume();
    this.master.gain.cancelScheduledValues(c.currentTime); this.master.gain.setTargetAtTime(m ? 0 : 1, c.currentTime, 0.03);
  }
  async pause() { try { await this.ctx?.suspend(); } catch { /* closed */ } }
  async resume() { try { await this.ctx?.resume(); } catch { /* needs a tap */ } }

  /** The music's clock as heard right now, or a steady stand-in at the song's tempo. */
  beat(id: string | null): Beat {
    const s = id ? this.songs[id] : undefined, bpm = s?.bpm ?? 112, per = s?.beatsPerBar ?? 4, c = this.ctx, v = this.voice;
    let sec: number;
    if (c && v && v.id === id && c.state === 'running') {
      const late = Math.min(0.4, (c as any).outputLatency || c.baseLatency || 0);
      sec = Math.max(0, c.currentTime - v.at - late);
      this.meter.getFloatTimeDomainData(this.wave); let e = 0; for (const x of this.wave) e += x * x;
      this.levelNow += 0.35 * (Math.min(1, Math.sqrt(e / 512) * 3.2) - this.levelNow);
    } else { sec = (performance.now() - this.wantAt) / 1000; this.levelNow = 0; }
    const pos = (sec * bpm) / 60, phase = pos % 1, inBar = pos % per, pulse = Math.exp(-phase * 5);
    return { pos, phase, pulse, bar: inBar < 1 ? 1 - inBar : 0, level: this.levelNow || 0.5 + 0.3 * pulse, bpm };
  }
  /** For tests and the debug panel. */
  get meterLevel() { if (!this.ctx) return 0; this.meter.getFloatTimeDomainData(this.wave); let e = 0; for (const x of this.wave) e += x * x; return Math.sqrt(e / 512); }
}
