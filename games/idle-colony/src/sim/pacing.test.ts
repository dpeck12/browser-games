import { describe, expect, it } from "vitest";
import { newColony, launch, ratePerSecond } from "./economy";
import { simulate } from "./player";

// All three players place machines with the smart (payback) rule; they differ only in how often they tap.
describe("pacing (simulated best-value player)", () => {
  const casual = simulate(newColony(), { tapsPerSecond: 3 });
  // Tuning aid: PACING_REPORT=1 npx vitest run games/idle-colony/src/sim/pacing.test.ts
  const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env;
  if (env?.PACING_REPORT) {
    console.log({ firstDrone: casual.firstDrone, launchMin: casual.launchAt / 60, longestWait: casual.longestWait, buys: casual.purchases.length });
  }

  it("affords the first drone in under 30 seconds", () => {
    expect(casual.firstDrone).toBeLessThan(30);
  });

  it("reaches the first launch between 25 and 35 minutes", () => {
    expect(casual.launchAt / 60).toBeGreaterThan(25);
    expect(casual.launchAt / 60).toBeLessThan(35);
  });

  it("never goes long with nothing to buy before the first launch (under 3.5 minutes)", () => {
    expect(casual.longestWait).toBeLessThan(210);
  });

  it("a player who taps once a second still launches the first rock in under 40 minutes", () => {
    const idle = simulate(newColony(), { tapsPerSecond: 1 });
    expect(idle.firstDrone).toBeLessThan(30);
    expect(idle.launchAt / 60).toBeGreaterThan(25);
    expect(idle.launchAt / 60).toBeLessThan(40);
    expect(idle.longestWait).toBeLessThan(210);
  });

  it("a player who barely taps (0.3 a second) still launches in under 45 minutes, so the machines do the work, not the thumb", () => {
    const hands = simulate(newColony(), { tapsPerSecond: 0.3 });
    expect(Number.isFinite(hands.launchAt)).toBe(true);
    expect(hands.launchAt / 60).toBeLessThan(45);
    expect(hands.longestWait).toBeLessThan(240);
    // Tapping is a minor extra: three taps a second save under 25% against that player.
    expect(hands.launchAt / casual.launchAt).toBeLessThan(1.25);
    expect(hands.launchAt).toBeGreaterThan(casual.launchAt);
  });

  it("makes the second rock start faster thanks to the launch bonus", () => {
    const s = newColony();
    simulate(s, { tapsPerSecond: 3 });
    expect(launch(s)).toBe(true);
    const second = simulate(s, { tapsPerSecond: 3, maxSeconds: 600 });
    expect(second.firstDrone).toBeLessThan(casual.firstDrone);
    expect(ratePerSecond(s)).toBeGreaterThan(0);
  });
});

describe("pacing bands (tuned to the 30-minute first rock)", () => {
  it("casual player (3 taps/s) mines the first rock in 25 to 33 minutes", () => {
    const r = simulate(newColony(), { tapsPerSecond: 3 });
    expect(r.launchAt / 60).toBeGreaterThan(25);
    expect(r.launchAt / 60).toBeLessThan(33);
  });

  it("the first 10 minutes give at least 30 placements and Marks, about one every 20 seconds", () => {
    const r = simulate(newColony(), { tapsPerSecond: 3, maxSeconds: 600 });
    expect(r.purchases.length).toBeGreaterThanOrEqual(30);
    // ...but not hundreds: this is a board of 20 tiles, not a button to hammer.
    expect(r.purchases.length).toBeLessThan(120);
  });
});
