import { describe, expect, it } from "vitest";
import { endGoal, type EndGoalInput } from "./goal";
import { MAP } from "./map";

const base = (o: Partial<EndGoalInput> = {}): EndGoalInput => ({
  progress: { winsByMap: {}, bestWave: 0, bestByMap: {} },
  totalWaves: MAP.waves.length,
  endless: false,
  wave: 3,
  won: false,
  recordKey: "crossroads",
  ...o,
});

describe("end-of-run goal", () => {
  it("before the other maps open, shows the best run towards winning Crossroads", () => {
    const g = endGoal(base({ progress: { winsByMap: {}, bestWave: 5, bestByMap: {} } }))!;
    expect(g.label).toContain(`5 / ${MAP.waves.length}`);
    expect(g.fraction).toBeCloseTo(5 / MAP.waves.length, 5);
  });

  it("once Crossroads is won, a lost finite map shows how far the run got", () => {
    const p = { winsByMap: { crossroads: 1 }, bestWave: 10, bestByMap: {} };
    const g = endGoal(base({ progress: p, totalWaves: 8, wave: 4 }))!;
    expect(g.label).toBe("Waves held: 4 / 8");
    expect(g.fraction).toBe(0.5);
  });

  it("a win on a finite map has no bar once maps are open", () => {
    const p = { winsByMap: { crossroads: 1 }, bestWave: 10, bestByMap: {} };
    expect(endGoal(base({ progress: p, won: true }))).toBeNull();
  });

  it("Endless compares the run with the best and calls a new best", () => {
    const p = { winsByMap: { crossroads: 1 }, bestWave: 10, bestByMap: { endless: 12 } };
    const lower = endGoal(base({ progress: p, endless: true, totalWaves: 0, wave: 6, recordKey: "endless" }))!;
    expect(lower.label).toBe("Wave 6 / best 12");
    expect(lower.fraction).toBe(0.5);
    const higher = endGoal(base({ progress: p, endless: true, totalWaves: 0, wave: 15, recordKey: "endless" }))!;
    expect(higher.label).toBe("New best: wave 15");
    expect(higher.fraction).toBe(1);
  });
});
