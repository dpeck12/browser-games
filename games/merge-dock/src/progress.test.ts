import { SafeStorage } from "@bg/core";
import { describe, expect, it } from "vitest";
import { addBonusCoins, loadProgress, recordLoss, recordPlay, recordWin, saveProgress } from "./progress";

describe("progress", () => {
  it("starts empty and round-trips through storage", () => {
    const storage = new SafeStorage("merge-dock-test", null);
    const p = loadProgress(storage);
    expect(p).toMatchObject({ unlocked: 0, coins: 0 });
    recordPlay(p, "d01");
    expect(recordWin(p, "d01", 0, 10, 40)).toBe(true);
    saveProgress(storage, p);
    expect(loadProgress(storage)).toMatchObject({ unlocked: 1, coins: 40, bestCoins: { d01: 40 }, plays: { d01: 1 } });
  });

  it("never unlocks past the last day or goes backwards", () => {
    const p = loadProgress(new SafeStorage("merge-dock-test-2", null));
    recordWin(p, "d10", 9, 10, 10);
    expect(p.unlocked).toBe(9);
    recordWin(p, "d01", 0, 10, 10);
    expect(p.unlocked).toBe(9);
  });

  it("keeps the best coins and counts losses by reason", () => {
    const p = loadProgress(new SafeStorage("merge-dock-test-3", null));
    recordWin(p, "d02", 1, 10, 50);
    expect(recordWin(p, "d02", 1, 10, 30)).toBe(false);
    addBonusCoins(p, "d02", 30);
    expect(p.coins).toBe(110);
    expect(p.bestCoins.d02).toBe(60);
    recordLoss(p, "d03", "dock-full");
    recordLoss(p, "d03", "dock-full");
    recordLoss(p, "d03", "ship-missed");
    expect(p.losses.d03).toEqual({ "dock-full": 2, "ship-missed": 1 });
  });
});
