import { describe, expect, it } from "vitest";
import { shouldOfferReward, shouldShowMidgame } from "./ad-flow";

describe("shouldOfferReward", () => {
  it("offers once per session, never with 0 coins", () => {
    expect(shouldOfferReward({ coins: 30, offeredThisSession: false })).toBe(true);
    expect(shouldOfferReward({ coins: 30, offeredThisSession: true })).toBe(false);
    expect(shouldOfferReward({ coins: 0, offeredThisSession: false })).toBe(false);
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
