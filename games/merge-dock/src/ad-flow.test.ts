import { describe, expect, it } from "vitest";
import { shouldOfferReward, shouldShowMidgame } from "./ad-flow";
import { RunBreaks } from "@bg/portal";

describe("shouldOfferReward", () => {
  it("offers once per session, never with 0 coins", () => {
    expect(shouldOfferReward({ coins: 30, offeredThisSession: false })).toBe(true);
    expect(shouldOfferReward({ coins: 30, offeredThisSession: true })).toBe(false);
    expect(shouldOfferReward({ coins: 0, offeredThisSession: false })).toBe(false);
  });

  it("waits past a player's first-ever cleared day, then offers once (#261)", () => {
    expect(shouldOfferReward({ coins: 100, offeredThisSession: false, firstClear: true })).toBe(false);
    // The skipped offer is not used up: the next win in the session still gets it.
    expect(shouldOfferReward({ coins: 100, offeredThisSession: false, firstClear: false })).toBe(true);
    expect(shouldOfferReward({ coins: 100, offeredThisSession: true, firstClear: false })).toBe(false);
  });
});

describe("shouldShowMidgame", () => {
  it("shows after a win with no rewarded ad in the same break", () => {
    expect(shouldShowMidgame({ won: true, rewardedAttemptedThisBreak: false })).toBe(true);
  });
  it("never after a loss", () => {
    expect(shouldShowMidgame({ won: false, rewardedAttemptedThisBreak: false })).toBe(false);
  });
  it("never chained to a rewarded ad, even a failed or cancelled one", () => {
    expect(shouldShowMidgame({ won: true, rewardedAttemptedThisBreak: true })).toBe(false);
  });
});

describe("midgame ad cadence through RunBreaks (#187)", () => {
  function session() {
    let now = 1_000_000;
    let ads = 0;
    const breaks = new RunBreaks({ commercialBreak: async () => (ads++, true) }, 2, 90_000, () => now);
    /** One cleared day: the day ends, then the player taps Next day. Returns true if an ad ran. */
    const win = async (advanceMs: number) => {
      now += advanceMs;
      breaks.runEnded();
      return shouldShowMidgame({ won: true, rewardedAttemptedThisBreak: false }) ? breaks.beforeNextRun() : false;
    };
    return { win, ads: () => ads, advance: (ms: number) => (now += ms) };
  }

  it("no ad after the first win, one after the second, none after the third", async () => {
    const s = session();
    expect(await s.win(60_000)).toBe(false);
    expect(await s.win(60_000)).toBe(true);
    expect(await s.win(60_000)).toBe(false);
    expect(s.ads()).toBe(1);
  });

  it("not twice within 90 seconds", async () => {
    const s = session();
    await s.win(60_000);
    expect(await s.win(60_000)).toBe(true);
    await s.win(10_000);
    expect(await s.win(10_000)).toBe(false); // 4th win, only 20 s after the last ad
    s.advance(100_000);
    await s.win(0);
    expect(await s.win(0)).toBe(true);
  });
});
