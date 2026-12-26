import type * as THREE from 'three';

/** What the face is doing, each 0..1, smoothed and corrected for the person's own resting face. "Left" is the person's left (+x in head space). */
export interface Expr {
  smile: number;
  mouthOpen: number;
  browUp: number;
  browDown: number;
  /** One brow higher than the other. */
  browSkew: number;
  squint: number;
  eyesWide: number;
  /** Eyes closed: 1 is shut. */
  blinkL: number;
  blinkR: number;
  /** Both eyes stay half or fully closed for a while. */
  sleepy: number;
  wink: number;
  kiss: number;
  cheekPuff: number;
  frown: number;
  sneer: number;
}
export type ExprName = keyof Expr;

/** One detected face in one camera frame, as the tracker hands it on. */
export interface RawFace {
  /** 478 points, x y z, normalised to the whole camera frame (y down). */
  lm: Float32Array;
  /** 52 blendshape scores, ARKit names. */
  bs: Record<string, number>;
}

/** Live face state that a vibe reads each frame. Lengths in cm. */
export interface Face {
  id: number;
  /** Head pose in camera space. The head group already has this matrix. */
  pos: THREE.Vector3;
  quat: THREE.Quaternion;
  matrix: THREE.Matrix4;
  /** Head velocity, cm/s, in camera space; for cloth, hair and dangling things. */
  vel: THREE.Vector3;
  /** Radians. yaw > 0: the head turns to the person's left (towards +x). pitch > 0: looks down. roll > 0: tilts to image left. */
  yaw: number;
  pitch: number;
  roll: number;
  /** 478 points in head space (cm), following the real face: lips, lids, brows move. */
  local: Float32Array;
  expr: Expr;
  /** True only in the frame where it begins. */
  on: { mouthOpen: boolean; blink: boolean; wink: boolean; browUp: boolean; smile: boolean; nod: boolean };
  /** 0 when the face is gone, 1 when it is tracked; everything fades with it. */
  presence: number;
}

/** Music clock, so that props can dance. */
export interface Beat {
  /** Beats since the song began, continuous. */
  pos: number;
  /** 0..1 within the beat. */
  phase: number;
  /** 1 on the beat, falling to 0: a ready-made pulse. */
  pulse: number;
  /** 1 on the first beat of a bar, falling to 0 over the bar's first beat. */
  bar: number;
  /** 0..1 loudness of the music right now. */
  level: number;
  bpm: number;
}

/** Local zoom of the camera picture (big anime eyes and the like). */
export interface Warp {
  /** Landmark index, or the mean of several. */
  at: number | number[];
  /** Radius in cm. */
  radius: number;
  /** > 0 magnifies, < 0 shrinks; keep within -0.35..0.6. */
  strength: number;
}

/** Look of the whole camera picture. All optional, neutral if left out. */
export interface Grade {
  /** Multiplies the light, 1 = neutral. */
  exposure?: number;
  contrast?: number;
  /** 0 is black and white, 1 neutral. */
  saturation?: number;
  /** Colours mixed into dark and bright parts, and how much (0..1). */
  shadows?: THREE.ColorRepresentation;
  highlights?: THREE.ColorRepresentation;
  toning?: number;
  /** 0..1 darkening towards the edges, and its colour. */
  vignette?: number;
  vignetteColor?: THREE.ColorRepresentation;
  /** 0..1 soft glow around bright parts (cheap). */
  bloom?: number;
}

export interface VibeInstance {
  /** Moves with the head: put hats, horns, glasses here. Head space, cm. */
  head: THREE.Group;
  /** Follows the head's place, with damped rotation: collars, scarves, shoulder birds. Same origin as head space. */
  torso?: THREE.Group;
  /** Follows only the head's place, never its rotation: things in the air around the person. */
  air?: THREE.Group;
  /** Camera space, never moves with anyone: trails, smoke and sparks that stay where they were made. */
  world?: THREE.Group;
  /** Make-up on the skin, see kit/paint.ts. */
  paint?: import('../kit/paint.ts').FacePaint;
  warps?: Warp[];
  grade?: Grade;
  /** Full-screen effects, see kit/overlay.ts. Shown for the lead face only. */
  overlays?: import('../kit/overlay.ts').Overlay[];
  /**
   * Called for each drawn frame. `reveal` runs 0..1 over about 1.1 s when the vibe arrives, and back to 0 as it leaves.
   * `t` is seconds since the vibe arrived.
   */
  update(f: Face, dt: number, t: number, reveal: number, beat: Beat): void;
  dispose?(): void;
}

export interface VibeContext {
  /** Deterministic per instance, 0..1. */
  rnd: () => number;
  /** 0.5 on slow phones, 1 normally: multiply particle counts by it. */
  detail: number;
  /** Which copy this is, so two of the same vibe can differ a little. */
  seed: number;
}

export interface VibeDef {
  id: string;
  /** Two colours for the app's own controls and the reveal ring: a main one and a light one. */
  colors: [string, string];
  create(ctx: VibeContext): VibeInstance;
}
