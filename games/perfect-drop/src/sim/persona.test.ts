import { describe, expect, it } from "vitest";
import { PERSONAS, median, playRun } from "./persona";

const SEEDS = Array.from({ length: 30 }, (_, i) => i + 1);

describe("Perfect Drop playtest personas", () => {
  const results = Object.fromEntries(PERSONAS.map((p) => [p.name, SEEDS.map((seed) => playRun(p, seed))]));
  const medianOf = (name: string, key: "score" | "height") => median(results[name]!.map((r) => r[key]));

  // Tuning aid: PERSONA_REPORT=1 npx vitest run games/perfect-drop
  const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env;
  if (env?.PERSONA_REPORT) {
    for (const p of PERSONAS) console.log(p.name, { medianHeight: medianOf(p.name, "height"), medianScore: medianOf(p.name, "score") });
  }

  it("skill separates the personas: expert > average > novice", () => {
    expect(medianOf("average", "height")).toBeGreaterThan(medianOf("novice", "height"));
    expect(medianOf("expert", "height")).toBeGreaterThan(medianOf("average", "height"));
  });

  it("a novice's median run is short enough to be a quick retry", () => {
    const med = medianOf("novice", "height");
    expect(med).toBeGreaterThanOrEqual(2);
    expect(med).toBeLessThanOrEqual(10);
  });

  it("an expert can build a tall tower on some seeds", () => {
    const tall = results.expert!.filter((r) => r.height >= 15).length;
    expect(tall).toBeGreaterThanOrEqual(5);
  });
});
