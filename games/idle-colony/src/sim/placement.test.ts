import { describe, expect, it } from "vitest";
import { machinesOwned, newColony, ratePerSecond } from "./economy";
import { layoutRate, simulate } from "./player";

// The proof that WHERE a machine goes is a real decision: two simulated players with the same taps, the same ore, the same
// rules and the same way of picking which KIND to buy; one picks the tile with a payback calculation (smart), the other drops
// the machine on a random free tile (naive, seeded). Not played by a person.

describe("placement is a real decision (smart against naive)", () => {
  const mixes: number[][] = [
    [8, 5, 3, 2],
    [10, 5, 2, 1],
    [6, 6, 4, 4],
    [0, 4, 8, 8],
  ];

  it("the same machines laid out well make at least 25% more ore per second than laid out at random (mean of 20 shuffles)", () => {
    for (const mix of mixes) {
      const base = newColony();
      const smart = layoutRate(base, mix, "smart");
      const naive = Array.from({ length: 20 }, (_, i) => layoutRate(base, mix, "naive", i + 1));
      const mean = naive.reduce((a, b) => a + b, 0) / naive.length;
      expect(smart / mean, `mix ${mix.join("/")}`).toBeGreaterThanOrEqual(1.25);
      // ...and it is not luck: the smart layout beats the best of the 20 random ones too.
      expect(smart, `mix ${mix.join("/")} against the best shuffle`).toBeGreaterThan(Math.max(...naive));
    }
  });

  it("at the same machine count after 10 minutes, the smart player makes at least 25% more ore per second", () => {
    for (const tps of [3, 1]) {
      const smart = newColony();
      const naive = newColony();
      simulate(smart, { tapsPerSecond: tps, maxSeconds: 600, placement: "smart" });
      simulate(naive, { tapsPerSecond: tps, maxSeconds: 600, placement: "naive" });
      // Both boards are full by then (20 tiles), so this compares layouts and kinds at an equal machine count.
      expect(machinesOwned(naive), `${tps} taps/s: naive board is full`).toBe(machinesOwned(smart));
      expect(ratePerSecond(smart) / ratePerSecond(naive), `${tps} taps/s`).toBeGreaterThanOrEqual(1.25);
    }
  });

  it("the smart player launches the first rock at least 25% sooner than the naive one, at every tapping speed", () => {
    for (const tps of [3, 1, 0.3]) {
      const smart = simulate(newColony(), { tapsPerSecond: tps, placement: "smart" });
      const naive = simulate(newColony(), { tapsPerSecond: tps, placement: "naive", maxSeconds: 6 * 3600 });
      expect(Number.isFinite(smart.launchAt), `${tps} taps/s smart launches`).toBe(true);
      expect(naive.launchAt / smart.launchAt, `${tps} taps/s: naive ${(naive.launchAt / 60).toFixed(0)} min, smart ${(smart.launchAt / 60).toFixed(0)} min`).toBeGreaterThanOrEqual(1.25);
    }
  });

  it("a different random seed changes the naive player's board but not the verdict", () => {
    const a = simulate(newColony(), { tapsPerSecond: 3, placement: "naive", seed: 11, maxSeconds: 6 * 3600 });
    const b = simulate(newColony(), { tapsPerSecond: 3, placement: "naive", seed: 29, maxSeconds: 6 * 3600 });
    const smart = simulate(newColony(), { tapsPerSecond: 3, placement: "smart" });
    expect(a.launchAt).not.toBe(b.launchAt);
    expect(a.launchAt).toBeGreaterThan(smart.launchAt * 1.25);
    expect(b.launchAt).toBeGreaterThan(smart.launchAt * 1.25);
  });
});
