import type { SoundSpec } from "@bg/core";

/** Topple Crew sounds. Synthesised, so there is nothing to license; edit by ear at sfxr.me. */
export const SFX = {
  /** A charge is dropped on the tower. */
  place: { wave: "square", from: 300, to: 200, duration: 0.07, volume: 0.22, noise: 0.2 } satisfies SoundSpec,
  /** A charge is picked up or thrown back in the tray. */
  pickup: { wave: "triangle", from: 420, to: 640, duration: 0.07, volume: 0.2 } satisfies SoundSpec,
  /** One tick of the fuse. */
  fuse: { wave: "square", from: 1100, to: 1000, duration: 0.04, volume: 0.14 } satisfies SoundSpec,
  /** The big bang. Played once per charge with its own pitch and volume (see `blastVoice`). */
  blast: { wave: "sawtooth", from: 150, to: 38, duration: 0.55, volume: 0.5, noise: 0.6, attack: 0.008 } satisfies SoundSpec,
  /** Blocks hit the ground. Volume scales with the impact (see `thudVolume`). */
  thud: { wave: "triangle", from: 160, to: 70, duration: 0.12, volume: 0.3, noise: 0.45 } satisfies SoundSpec,
  /** One star lights up on the results panel; pitch climbs with the star number. */
  star: { wave: "sine", from: 700, to: 1050, duration: 0.18, volume: 0.3 } satisfies SoundSpec,
  /** Level cleared. */
  cleared: { wave: "triangle", from: 520, to: 1040, duration: 0.5, volume: 0.36 } satisfies SoundSpec,
  /** Level failed. */
  failed: { wave: "triangle", from: 340, to: 100, duration: 0.55, volume: 0.34, noise: 0.1 } satisfies SoundSpec,
};

/** Pitch and volume for the i-th charge of `count` going off: later charges are lower and a bit quieter, so a volley is not one flat bang. */
export function blastVoice(i: number, count: number): { pitch: number; volume: number } {
  const n = Math.max(1, count);
  const pitch = 1.15 - 0.45 * (n === 1 ? 0.3 : i / (n - 1)) + (((i * 37) % 7) - 3) * 0.015;
  const volume = Math.min(1, 0.6 + 0.2 * n) * (1 - 0.08 * Math.min(i, 4));
  return { pitch, volume };
}

/** Screen-shake trauma for a blast of `count` charges: grows with the count, capped at 1. */
export function blastTrauma(count: number): number {
  return Math.min(1, 0.35 + 0.18 * Math.max(0, count));
}

/** Volume multiplier for a landing at `speed` m/s. */
export function thudVolume(speed: number): number {
  return Math.max(0.15, Math.min(1, speed / 9));
}

/** Pitch for the star cue (1, 2 or 3). */
export function starPitch(n: number): number {
  return 1 + 0.25 * (Math.max(1, Math.min(3, n)) - 1);
}

export interface Landing {
  x: number;
  y: number;
  speed: number;
}

/**
 * Spots blocks that were falling and then stopped short (they landed). Feed it each body's position and
 * downward speed (m/s, y points down) every sim step; it remembers the previous speed per index.
 */
export class LandingTracker {
  private prev: number[] = [];
  constructor(
    private readonly minSpeed = 2.5,
    private readonly keep = 0.35,
  ) {}

  update(bodies: ReadonlyArray<{ x: number; y: number; vy: number }>, out: Landing[] = []): Landing[] {
    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i]!;
      const was = this.prev[i] ?? 0;
      if (was > this.minSpeed && b.vy < was * this.keep) out.push({ x: b.x, y: b.y, speed: was });
      this.prev[i] = b.vy;
    }
    return out;
  }

  reset(): void {
    this.prev = [];
  }
}
