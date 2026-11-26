import { describe, expect, it } from "vitest";
import { WORLDS, rulesFor } from "../worlds";
import { PERSONAS, median, playRun } from "./personas";

const SEEDS = Array.from({ length: 30 }, (_, i) => i + 1);

describe("Ringhop playtest personas", () => {
  const results = Object.fromEntries(
    PERSONAS.map((p) => [p.name, SEEDS.map((seed) => playRun(p, seed))]),
  );
  const medianOf = (name: string) => median(results[name]!.map((r) => r.seconds));

  it("skill separates the personas: expert > average > novice", () => {
    expect(medianOf("average")).toBeGreaterThan(medianOf("novice"));
    expect(medianOf("expert")).toBeGreaterThan(medianOf("average"));
    expect(medianOf("expert")).toBeGreaterThan(medianOf("novice") * 1.5);
  });

  // The plan's target is a novice median of 20–30 s (spawnGapStart 1.75 gives ~26 s).
  it("novice median first run is within the 20–30 s target", () => {
    const med = medianOf("novice");
    expect(med).toBeGreaterThanOrEqual(20);
    expect(med).toBeLessThanOrEqual(30);
  });

  it("an expert can survive past the 75 s mark on some seeds", () => {
    const over75 = results.expert!.filter((r) => r.seconds >= 75).length;
    expect(over75).toBeGreaterThanOrEqual(5);
  });

  it("every run ends with a known cause or survives the cap", () => {
    for (const runs of Object.values(results)) {
      for (const r of runs) {
        expect(["debris", "comet", "satellite", "gate", "hole", "survived"]).toContain(r.cause);
      }
    }
  });
});

// #148: first-run winnability and a smooth ramp, in every world and for a brand-new save.
describe("Ringhop ramp (#148)", () => {
  const save = (best: number, world = "home") => ({ best, world }) as Parameters<typeof rulesFor>[0];
  const persona = (name: string) => PERSONAS.find((p) => p.name === name)!;

  it("a novice's median run is 20-30 s in every world, and on a brand-new save", () => {
    for (const w of WORLDS) {
      const med = median(SEEDS.map((s) => playRun(persona("novice"), s, w.rules).seconds));
      expect(med, `${w.id} novice median ${med.toFixed(1)} s`).toBeGreaterThanOrEqual(20);
      expect(med, `${w.id} novice median ${med.toFixed(1)} s`).toBeLessThanOrEqual(30);
    }
    const fresh = median(SEEDS.map((s) => playRun(persona("novice"), s, rulesFor(save(0))).seconds));
    expect(fresh, `new save novice median ${fresh.toFixed(1)} s`).toBeGreaterThanOrEqual(20);
    expect(fresh).toBeLessThanOrEqual(30);
  });

  it("a brand-new save meets its first satellite, gate or hole later than an experienced one", () => {
    const first = (best: number) => median(SEEDS.map((s) => playRun(persona("average"), s, rulesFor(save(best))).firstHazardSeconds));
    expect(first(0)).toBeGreaterThan(first(600) + 10);
  });

  it("the new-save easing fades out smoothly: no threshold moves more than 12% per 50 best score, and none rises", () => {
    let prev = rulesFor(save(0));
    for (let best = 50; best <= 700; best += 50) {
      const r = rulesFor(save(best));
      for (const k of ["satelliteAt", "gateAt", "holeAt"] as const) {
        expect(r[k], `${k} at best ${best}`).toBeLessThanOrEqual(prev[k]);
        expect(prev[k] / r[k], `${k} step into best ${best}`).toBeLessThanOrEqual(1.12);
      }
      prev = r;
    }
    expect(rulesFor(save(600))).toEqual(WORLDS[0]!.rules);
  });

  it("each world brings its three hazards in a sensible order with room between them", () => {
    for (const w of WORLDS) {
      const { satelliteAt: a, gateAt: b, holeAt: c } = w.rules;
      expect(b - a, `${w.id} satellite to gate`).toBeGreaterThanOrEqual(150);
      expect(c - b, `${w.id} gate to hole`).toBeGreaterThanOrEqual(150);
    }
  });
});
