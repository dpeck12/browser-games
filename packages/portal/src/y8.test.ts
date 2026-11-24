import { describe, expect, it } from "vitest";
import { Y8Driver, type Y8AdCall, type Y8SDK } from "./y8";

/** A fake Y8 SDK that plays each ad as the script says. */
function fakeSdk(script: (call: Y8AdCall) => void): Y8SDK {
  return {
    init() {},
    showAd(call) {
      script(call);
      return Promise.resolve();
    },
  };
}

function driverWith(sdk: Y8SDK | null): Y8Driver {
  const d = new Y8Driver("app", "game");
  (d as unknown as { sdk: Y8SDK | null }).sdk = sdk;
  return d;
}

describe("Y8Driver", () => {
  it("commercial break: pauses on beforeAd and resumes after afterAd", async () => {
    let started = 0;
    const d = driverWith(
      fakeSdk((call) => {
        expect(call.type).toBe("next");
        call.beforeAd?.();
        call.afterAd?.();
      }),
    );
    await d.commercialBreak(() => started++);
    expect(started).toBe(1);
  });

  it("no ad available: resolves without pausing the game", async () => {
    let started = 0;
    const d = driverWith(fakeSdk((call) => call.adBreakDone?.({ breakStatus: "noAdPreloaded" })));
    await d.commercialBreak(() => started++);
    expect(started).toBe(0);
  });

  it("pre-roll on Play uses the start placement", async () => {
    let type = "";
    const d = driverWith(
      fakeSdk((call) => {
        type = call.type;
        call.afterAd?.();
      }),
    );
    await d.playBreak(() => {});
    expect(type).toBe("start");
  });

  it("reward is granted only when the ad is watched to the end", async () => {
    const d = driverWith(
      fakeSdk((call) => {
        call.beforeReward?.(() => {});
        call.adViewed?.();
        call.afterAd?.();
      }),
    );
    expect(await d.rewardedBreak(() => {})).toBe(true);
  });

  it("reward is not granted when the ad is dismissed", async () => {
    const d = driverWith(
      fakeSdk((call) => {
        call.beforeReward?.(() => {});
        call.adDismissed?.();
        call.afterAd?.();
      }),
    );
    expect(await d.rewardedBreak(() => {})).toBe(false);
  });

  it("with no SDK, every break resolves straight away and nothing is granted", async () => {
    const d = driverWith(null);
    await d.commercialBreak(() => {});
    expect(await d.rewardedBreak(() => {})).toBe(false);
  });

  it("uses browser local saves (assumed allowed; unconfirmed with Y8)", () => {
    expect(new Y8Driver("app", "game").saveBackend()).toBeUndefined();
  });
});
