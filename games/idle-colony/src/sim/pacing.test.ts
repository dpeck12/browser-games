import { describe, expect, it } from "vitest";
import { newColony, launch, ratePerSecond } from "./economy";
import { simulate } from "./player";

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

  it("reaches the first launch between 20 and 40 minutes", () => {
    expect(casual.launchAt / 60).toBeGreaterThan(20);
    expect(casual.launchAt / 60).toBeLessThan(40);
  });

  it("never goes long with nothing to buy before the first launch", () => {
    expect(casual.longestWait).toBeLessThan(120);
  });

  it("still launches in time for a player who barely taps", () => {
    const idle = simulate(newColony(), { tapsPerSecond: 1 });
    expect(idle.firstDrone).toBeLessThan(30);
    expect(idle.launchAt / 60).toBeLessThan(40);
    expect(idle.longestWait).toBeLessThan(120);
  });

  // Lightest tapper: at 0.5 taps/s the longest wait is 119 s, right at the
  // 120 s limit. Passing, but with almost no margin. Revisit the costs if
  // this ever tightens.
  it("still avoids a 2-minute wait for a player who taps half as often", () => {
    const idle = simulate(newColony(), { tapsPerSecond: 0.5 });
    expect(idle.longestWait).toBeLessThan(120);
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

  it("the first 10 minutes give at least 100 purchases for a casual player", () => {
    const r = simulate(newColony(), { tapsPerSecond: 3, maxSeconds: 600 });
    expect(r.purchases.length).toBeGreaterThanOrEqual(100);
  });
});
