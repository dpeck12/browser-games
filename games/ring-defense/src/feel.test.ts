import { describe, expect, it } from "vitest";
import { SOUND_GAP_MS, Throttle, guideSlot, needsBuildHint } from "./feel";
import { MAP } from "./map";
import { botBuild, botTurn } from "./sim/bot";
import { initialState, startWave, stepBattle } from "./sim/battle";

describe("Throttle", () => {
  it("lets one through per gap and re-arms after it", () => {
    const t = new Throttle(80);
    expect(t.take(1000)).toBe(true);
    expect(t.take(1050)).toBe(false);
    expect(t.take(1080)).toBe(true);
  });
});

describe("build hint", () => {
  it("shows until the first build is done, then never", () => {
    const start = ["cannon", null, null, null, null, null];
    expect(needsBuildHint(false, start)).toBe(true);
    expect(needsBuildHint(true, start)).toBe(false);
    // A continued run that already has towers needs no teaching.
    expect(needsBuildHint(false, ["cannon", "frost", null, null, null, null])).toBe(false);
  });

  it("points at the first empty slot", () => {
    expect(guideSlot(["cannon", null, null])).toBe(1);
    expect(guideSlot(["cannon", "frost"])).toBe(-1);
  });
});

describe("late-wave sound density", () => {
  it("keeps every sound kind under its gap's rate while the raw event rate is higher", () => {
    // Play the whole map with the bot; replay each step's new effects through the same gates the scene uses.
    const s = initialState();
    const gates = { shot: new Throttle(SOUND_GAP_MS.shot), pop: new Throttle(SOUND_GAP_MS.pop), leak: new Throttle(SOUND_GAP_MS.leak) };
    const dt = 1 / 60;
    const raw: number[] = [];
    const played = { shot: [] as number[], pop: [] as number[], leak: [] as number[] };
    let step = 0;
    while (s.phase !== "won" && s.phase !== "lost" && step < 60 * 60 * 20) {
      if (s.phase === "build") {
        botBuild(s);
        startWave(MAP, s);
      }
      stepBattle(MAP, s, botTurn(s, dt), dt);
      const now = (step * 1000) / 60;
      let shot = false;
      let pop = false;
      let leak = false;
      for (const fx of s.effects) {
        if (fx.age !== 0) continue;
        if (fx.kind === "pop") pop = true;
        else if (fx.kind === "leak") leak = true;
        else {
          shot = true;
          raw.push(now);
        }
      }
      if (shot && gates.shot.take(now)) played.shot.push(now);
      if (pop && gates.pop.take(now)) played.pop.push(now);
      if (leak && gates.leak.take(now)) played.leak.push(now);
      step++;
    }
    const peak = (times: number[]): number => {
      let best = 0;
      for (let i = 0, j = 0; i < times.length; i++) {
        while (times[i]! - times[j]! >= 1000) j++;
        best = Math.max(best, i - j + 1);
      }
      return best;
    };
    // Gated sounds never exceed 1000 / gap per second (plus one for the window edge).
    expect(peak(played.shot)).toBeLessThanOrEqual(Math.ceil(1000 / SOUND_GAP_MS.shot) + 1);
    expect(peak(played.pop)).toBeLessThanOrEqual(Math.ceil(1000 / SOUND_GAP_MS.pop) + 1);
    expect(peak(played.leak)).toBeLessThanOrEqual(Math.ceil(1000 / SOUND_GAP_MS.leak) + 1);
    // Sanity: shots do fire in numbers (late waves are busy), and the gate is what limits them.
    expect(peak(raw)).toBeGreaterThan(4);
    expect(peak(played.shot)).toBeLessThanOrEqual(peak(raw));
  });
});
