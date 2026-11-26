import { FixedStep } from "@bg/core";
import { describe, expect, it } from "vitest";
import { CommandBuffer } from "./cmd-buffer";
import { botCommand } from "./sim/bot";
import { initialState, stepOrbit, type Command, type OrbitState } from "./sim/orbit";
import { PERSONAS, median } from "./sim/personas";

// #159 / #29: Ringhop runs its sim on a fixed 60 Hz step and holds each tap in a CommandBuffer until a step uses it,
// so a frame that runs zero steps (frequent at 144 and 240 Hz) cannot drop a press. This audit plays the same
// persona through the real FixedStep + CommandBuffer + stepOrbit loop at several refresh rates, with and without
// frame-time jitter, and checks what a player can feel does not depend on the rate:
//   1. every press is consumed by exactly one step (none dropped, none doubled),
//   2. the sim clock follows the wall clock to within a step,
//   3. over many seeds, how long a persona lasts does not move with the rate.
// It does not run in a browser: docs/performance.md still says real-browser 144 Hz behaviour is unmeasured.
const RATES: [number, number][] = [[60, 0], [144, 0], [240, 0], [60, 0.4], [144, 0.4], [240, 0.4]];
const STEP = 1 / 60;
/** Seeds per persona and rate in the survival comparison (see the comment on that test). */
const SEED_COUNT = 120;
// The slow survival comparison uses these four (the press audit above covers all six): 60 Hz is the baseline.
const COMPARE: [number, number][] = [[60, 0], [144, 0], [240, 0], [144, 0.4]];

function lcg(seed: number): () => number {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Result {
  seconds: number;
  /** Presses the player made while the run was live. */
  issued: number;
  /** Fixed steps that received a non-zero command. */
  consumed: number;
  /** Wall-clock seconds the loop ran. */
  wall: number;
  crashed: boolean;
}

/**
 * Plays one run through the game's real loop. The persona decides once per `thinkSeconds` of wall time, from the
 * state as it was `reactionSeconds` ago (recorded each frame), and the press reaches the loop on that frame.
 */
function playAtRate(personaName: string, seed: number, hz: number, jitter: number, maxSeconds = 120): Result {
  const persona = PERSONAS.find((p) => p.name === personaName)!;
  const s: OrbitState = initialState(seed);
  const fixed = new FixedStep();
  const buffer = new CommandBuffer();
  const frameRng = lcg(seed * 31 + hz);
  const missRng = lcg(seed * 7919 + persona.name.length);
  const history: { t: number; s: OrbitState }[] = [];
  let wall = 0;
  let nextDecision = 0;
  let lastLook = -1;
  let issued = 0;
  let consumed = 0;

  while (wall < maxSeconds && s.status === "playing") {
    const dt = (1 / hz) * (1 + (frameRng() * 2 - 1) * jitter);
    wall += dt;
    // The persona looks at the game about 60 times a second whatever the refresh rate (a person does not see more):
    // copying the state on every frame at 240 Hz made this audit four times slower for nothing.
    if (wall - lastLook >= STEP - 1e-9 || history.length === 0) {
      lastLook = wall;
      history.push({ t: wall, s: { ...s, hazards: s.hazards.map((h) => ({ ...h })), dust: s.dust.map((d) => ({ ...d })) } });
    }
    while (history.length > 1 && history[1]!.t <= wall - persona.reactionSeconds) history.shift();

    let press: Command = 0;
    if (wall >= nextDecision) {
      nextDecision = wall + persona.thinkSeconds;
      const seen = history[0]!.s;
      if (missRng() >= persona.missRate) press = botCommand(seen);
    }
    if (press !== 0) issued++;
    buffer.advance(fixed, press, dt, (cmd, stepDt) => {
      if (cmd !== 0) consumed++;
      stepOrbit(s, cmd, stepDt);
    });
  }
  return { seconds: s.time, issued, consumed, wall, crashed: s.status !== "playing" };
}

describe("refresh-rate audit (60 / 144 / 240 Hz, exact and jittered)", () => {
  it("every press is consumed by exactly one step at every rate", () => {
    for (const persona of PERSONAS) {
      for (const seed of [1, 2, 3, 4]) {
        for (const [hz, jitter] of RATES) {
          const r = playAtRate(persona.name, seed, hz, jitter);
          const label = `${persona.name} seed ${seed} at ${hz} Hz${jitter ? ` +/-${jitter * 100}%` : ""}`;
          // A press made on the very last frame of a crashed run may never see a step, so allow one.
          expect(r.issued - r.consumed, `${label}: ${r.issued} issued, ${r.consumed} consumed`).toBeGreaterThanOrEqual(0);
          expect(r.issued - r.consumed, `${label}: dropped presses`).toBeLessThanOrEqual(1);
        }
      }
    }
  });

  it("the sim clock follows the wall clock to within a step, whatever the frame rate", () => {
    // A run that survives the whole time: the expert on a seed that does not crash early is not guaranteed, so use
    // the loop directly with no hazards in the way (time only).
    for (const [hz, jitter] of RATES) {
      const s = initialState(5);
      const fixed = new FixedStep();
      const rng = lcg(hz);
      let wall = 0;
      while (wall < 20) {
        const dt = (1 / hz) * (1 + (rng() * 2 - 1) * jitter);
        wall += dt;
        fixed.advance(dt, () => {
          s.time += STEP; // the clock alone, so a crash cannot end the loop
        });
      }
      expect(Math.abs(s.time - wall), `${hz} Hz${jitter ? ` +/-${jitter * 100}%` : ""}: sim ${s.time.toFixed(3)} s vs wall ${wall.toFixed(3)} s`).toBeLessThanOrEqual(STEP * 1.01);
    }
  });

  // Few seeds is too few: the runs are chaotic once a press lands a frame earlier or later, and a persona's median moved by
  // 7 s (12 seeds) and 9 s (30 seeds), and the average persona differed by 9 s at 60 seeds, while 120 and 200 seeds agree within the
  // tolerance. Everything is seeded, so a pass repeats. A real bias smaller than the tolerance would not show here.
  it("how long a persona lasts does not move with the refresh rate (median over 120 seeds)", { timeout: 400_000 }, () => {
    const seeds = Array.from({ length: SEED_COUNT }, (_, i) => i + 1);
    for (const persona of PERSONAS) {
      const med = (hz: number, jitter: number) => median(seeds.map((seed) => playAtRate(persona.name, seed, hz, jitter).seconds));
      const base = med(60, 0);
      for (const [hz, jitter] of COMPARE) {
        const m = med(hz, jitter);
        const label = `${persona.name} at ${hz} Hz${jitter ? ` +/-${jitter * 100}%` : ""}: median ${m.toFixed(1)} s vs ${base.toFixed(1)} s at 60 Hz`;
        expect(Math.abs(m - base), label).toBeLessThanOrEqual(Math.max(4, base * 0.25));
      }
    }
  });
});
