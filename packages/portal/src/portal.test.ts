import { afterEach, describe, expect, it, vi } from "vitest";
import { AD_TIMEOUT_MS, GuardedPortal, INIT_TIMEOUT_MS, type PortalDriver } from "./guarded";

function fakeDriver(opts: { rewardResult?: boolean; adThrows?: boolean } = {}) {
  const calls: string[] = [];
  const driver: PortalDriver = {
    name: "fake",
    hasAds: true,
    init: async () => void calls.push("init"),
    loadingFinished: () => void calls.push("loadingFinished"),
    gameplayStart: () => void calls.push("gameplayStart"),
    gameplayStop: () => void calls.push("gameplayStop"),
    commercialBreak: async (onStart) => {
      calls.push("commercialBreak");
      onStart();
      if (opts.adThrows) throw new Error("ad failed");
    },
    rewardedBreak: async (onStart) => {
      calls.push("rewardedBreak");
      onStart();
      if (opts.adThrows) throw new Error("ad failed");
      return opts.rewardResult ?? true;
    },
  };
  return { driver, calls };
}

function hooks() {
  const events: string[] = [];
  return {
    events,
    onAdStart: () => void events.push("adStart"),
    onAdEnd: () => void events.push("adEnd"),
  };
}

describe("GuardedPortal", () => {
  it("never sends gameplayStart or gameplayStop twice in a row", () => {
    const { driver, calls } = fakeDriver();
    const p = new GuardedPortal(driver, hooks());
    p.gameplayStart();
    p.gameplayStart();
    p.gameplayStop();
    p.gameplayStop();
    expect(calls).toEqual(["gameplayStart", "gameplayStop"]);
  });

  it("stops gameplay before an ad and pauses/mutes around it", async () => {
    const { driver, calls } = fakeDriver();
    const h = hooks();
    const p = new GuardedPortal(driver, h);
    p.gameplayStart();
    await p.commercialBreak();
    expect(calls).toEqual(["gameplayStart", "gameplayStop", "commercialBreak"]);
    expect(h.events).toEqual(["adStart", "adEnd"]);
    expect(p.isPlaying).toBe(false);
  });

  it("reports whether an ad really started (commercialBreak and playBreak)", async () => {
    const { driver } = fakeDriver();
    const p = new GuardedPortal(driver, hooks());
    expect(await p.commercialBreak()).toBe(true); // the fake driver calls onStart

    driver.commercialBreak = async () => {}; // a break that shows no ad
    expect(await p.commercialBreak()).toBe(false);

    expect(await p.playBreak()).toBe(false); // driver has no playBreak
    driver.playBreak = async (onStart) => onStart();
    expect(await p.playBreak()).toBe(true);
    driver.playBreak = async () => {};
    expect(await p.playBreak()).toBe(false);
  });

  it("does not start gameplay while an ad is running", async () => {
    const { driver, calls } = fakeDriver();
    const p = new GuardedPortal(driver, hooks());
    const ad = p.commercialBreak();
    p.gameplayStart();
    await ad;
    expect(calls).not.toContain("gameplayStart");
  });

  it("returns the driver's reward result", async () => {
    const { driver } = fakeDriver({ rewardResult: false });
    expect(await new GuardedPortal(driver, hooks()).rewardedBreak()).toBe(false);
  });

  it("treats a failed ad as no reward and still unpauses", async () => {
    const { driver } = fakeDriver({ adThrows: true });
    const h = hooks();
    const p = new GuardedPortal(driver, h);
    expect(await p.rewardedBreak()).toBe(false);
    await p.commercialBreak();
    expect(h.events).toEqual(["adStart", "adEnd", "adStart", "adEnd"]);
  });

  it("sends loadingFinished only once", () => {
    const { driver, calls } = fakeDriver();
    const p = new GuardedPortal(driver, hooks());
    p.loadingFinished();
    p.loadingFinished();
    expect(calls).toEqual(["loadingFinished"]);
  });
});

describe("GuardedPortal with a silent SDK", () => {
  afterEach(() => vi.useRealTimers());

  it("continues when init never settles", async () => {
    vi.useFakeTimers();
    const { driver } = fakeDriver();
    driver.init = () => new Promise<void>(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const p = new GuardedPortal(driver, hooks());
    const done = p.init();
    await vi.advanceTimersByTimeAsync(INIT_TIMEOUT_MS + 1);
    await expect(done).resolves.toBeUndefined();
  });

  it("gives the game back when an ad never finishes, and allows later ads", async () => {
    vi.useFakeTimers();
    const { driver } = fakeDriver();
    let hang = true;
    driver.commercialBreak = (onStart) => {
      onStart();
      return hang ? new Promise<void>(() => {}) : Promise.resolve();
    };
    const h = hooks();
    const p = new GuardedPortal(driver, h);
    const first = p.commercialBreak();
    await vi.advanceTimersByTimeAsync(AD_TIMEOUT_MS + 1);
    await first;
    expect(h.events).toEqual(["adStart", "adEnd"]);
    hang = false;
    await p.commercialBreak();
    expect(h.events).toEqual(["adStart", "adEnd", "adStart", "adEnd"]);
  });

  it("does not reject or stay busy when an ad hook throws", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const { driver } = fakeDriver();
    const p = new GuardedPortal(driver, {
      onAdStart: () => {
        throw new Error("hook failed");
      },
      onAdEnd: () => {
        throw new Error("hook failed");
      },
    });
    // The ad did start (the driver called onStart) even though the hooks threw.
    await expect(p.commercialBreak()).resolves.toBe(true);
    await expect(p.commercialBreak()).resolves.toBe(true);
  });
});
