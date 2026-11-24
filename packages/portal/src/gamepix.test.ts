import { describe, expect, it, vi } from "vitest";
import { GamePixDriver, type GamePixSDK } from "./gamepix";

/** A fake GamePix SDK. `pauseOnAd` mimics the SDK pausing the game before an ad. */
function fakeSdk(result: { success: boolean }, pauseOnAd = true) {
  const handlers: Record<string, () => void> = {};
  const sdk: GamePixSDK = {
    lifecycle: { loading: () => {}, loaded: async () => ({}), gameStart: () => true },
    events: {
      on(event, callback) {
        handlers[event] = callback;
        return undefined;
      },
    },
    ads: {
      interstitial: async () => {
        if (pauseOnAd) handlers.pause?.();
        return result;
      },
      reward: async () => {
        if (pauseOnAd) handlers.pause?.();
        return result;
      },
    },
  };
  return sdk;
}

function driverWith(sdk: GamePixSDK | null): GamePixDriver {
  const d = new GamePixDriver();
  (d as unknown as { sdk: GamePixSDK | null }).sdk = sdk;
  return d;
}

describe("GamePixDriver", () => {
  it("calls the break's onStart when the SDK pauses for an interstitial", async () => {
    const onStart = vi.fn();
    // The tests run in Node, so stub the browser global the driver reads.
    vi.stubGlobal("window", { GamePix: fakeSdk({ success: true }) });
    const d = new GamePixDriver();
    await d.init(); // window.GamePix is already present, so no script load
    await d.commercialBreak(onStart);
    expect(onStart).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });

  it("grants a reward only when the SDK reports success", async () => {
    expect(await driverWith(fakeSdk({ success: true })).rewardedBreak()).toBe(true);
    expect(await driverWith(fakeSdk({ success: false })).rewardedBreak()).toBe(false);
  });

  it("does nothing without an SDK, so the game carries on", async () => {
    const d = driverWith(null);
    await expect(d.commercialBreak()).resolves.toBeUndefined();
    expect(await d.rewardedBreak()).toBe(false);
  });

  it("uses no pre-roll and no save module", async () => {
    const d = driverWith(null);
    expect(d.saveBackend()).toBeUndefined();
    await expect(d.playBreak()).resolves.toBeUndefined();
  });
});
