import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { CrazyGamesDriver, type CrazyGamesSDK } from "./crazygames";
import { GameDistributionDriver } from "./gamedistribution";
import { GuardedPortal } from "./guarded";
import { ItchDriver } from "./itch";
import { createPortal, driverFor } from "./index";

// Tests run in Node: give the drivers a `window` and preset the SDK globals so
// no script is ever injected.
const w = globalThis as unknown as Window & typeof globalThis;
beforeAll(() => {
  (globalThis as { window?: unknown }).window = globalThis;
});
afterEach(() => {
  delete w.CrazyGames;
  delete w.gdsdk;
  delete w.GD_OPTIONS;
});

function hooks() {
  const events: string[] = [];
  return {
    events,
    onAdStart: () => void events.push("adStart"),
    onAdEnd: () => void events.push("adEnd"),
    onPortalMute: (m: boolean) => void events.push(`mute:${m}`),
  };
}

type AdOutcome = "finish" | "error" | "silent";

function fakeCrazyGames(environment: CrazyGamesSDK["environment"], outcome: AdOutcome = "finish") {
  const calls: string[] = [];
  const store = new Map<string, string>();
  const sdk: CrazyGamesSDK = {
    environment,
    init: async () => void calls.push("init"),
    game: {
      loadingStart: () => void calls.push("loadingStart"),
      loadingStop: () => void calls.push("loadingStop"),
      gameplayStart: () => void calls.push("gameplayStart"),
      gameplayStop: () => void calls.push("gameplayStop"),
      happytime: () => void calls.push("happytime"),
      settings: { muteAudio: true },
      addSettingsChangeListener: () => void calls.push("settingsListener"),
    },
    ad: {
      requestAd: (type, cb) => {
        calls.push(`ad:${type}`);
        if (outcome === "error") return cb.adError({ code: "unfilled", message: "" });
        cb.adStarted();
        cb.adFinished();
      },
    },
    data: {
      getItem: (k) => store.get(k) ?? null,
      setItem: (k, v) => void store.set(k, v),
      removeItem: (k) => void store.delete(k),
    },
  };
  w.CrazyGames = { SDK: sdk };
  return { calls, store };
}

describe("CrazyGamesDriver", () => {
  it("forwards loading, gameplay and ads when live", async () => {
    const { calls } = fakeCrazyGames("crazygames");
    const h = hooks();
    const p = new GuardedPortal(new CrazyGamesDriver(), h);
    await p.init();
    p.loadingFinished();
    p.gameplayStart();
    await p.commercialBreak();
    expect(calls).toEqual(["init", "loadingStart", "settingsListener", "loadingStop", "gameplayStart", "gameplayStop", "ad:midgame"]);
    expect(h.events).toEqual(["mute:true", "adStart", "adEnd"]);
  });

  it("grants a reward only when the ad finishes", async () => {
    fakeCrazyGames("crazygames", "finish");
    const ok = new GuardedPortal(new CrazyGamesDriver(), hooks());
    await ok.init();
    expect(await ok.rewardedBreak()).toBe(true);

    fakeCrazyGames("crazygames", "error");
    const h = hooks();
    const failed = new GuardedPortal(new CrazyGamesDriver(), h);
    await failed.init();
    expect(await failed.rewardedBreak()).toBe(false);
    // The ad never started, so the game was never paused.
    expect(h.events).toEqual(["mute:true"]);
  });

  it("saves through the SDK data module", async () => {
    const { store } = fakeCrazyGames("crazygames");
    const p = new GuardedPortal(new CrazyGamesDriver(), hooks());
    await p.init();
    p.saveBackend()?.setItem("k", "v");
    expect(store.get("k")).toBe("v");
  });

  it("does nothing off CrazyGames, where the SDK is disabled", async () => {
    const { calls } = fakeCrazyGames("disabled");
    const p = new GuardedPortal(new CrazyGamesDriver(), hooks());
    await p.init();
    p.gameplayStart();
    expect(await p.rewardedBreak()).toBe(false);
    expect(p.saveBackend()).toBeUndefined();
    expect(calls).toEqual(["init"]);
  });
});

/** A GameDistribution SDK that drives the driver's events like the real one. */
function fakeGd(driver: GameDistributionDriver, outcome: AdOutcome | "reward") {
  const calls: string[] = [];
  w.gdsdk = {
    showAd: async (type) => {
      calls.push(`showAd:${type}`);
      if (outcome === "error") throw new Error("The advertisement was requested too soon.");
      if (outcome === "silent") return;
      driver.handle("SDK_GAME_PAUSE");
      if (outcome === "reward") driver.handle("SDK_REWARDED_WATCH_COMPLETE");
      driver.handle("SDK_GAME_START");
    },
  };
  return calls;
}

async function initGd(driver: GameDistributionDriver): Promise<void> {
  const init = driver.init();
  driver.handle("SDK_READY");
  await init;
}

describe("GameDistributionDriver", () => {
  it("sets GD_OPTIONS with the game id before loading", async () => {
    const d = new GameDistributionDriver("abc123");
    fakeGd(d, "finish");
    await initGd(d);
    expect(w.GD_OPTIONS?.gameId).toBe("abc123");
  });

  it("shows a pre-roll on the Play tap and pauses around it", async () => {
    const d = new GameDistributionDriver("id");
    const calls = fakeGd(d, "finish");
    await initGd(d);
    const h = hooks();
    const p = new GuardedPortal(d, h);
    await p.playBreak();
    expect(calls).toEqual(["showAd:interstitial"]);
    expect(h.events).toEqual(["adStart", "adEnd"]);
  });

  it("grants a reward only on SDK_REWARDED_WATCH_COMPLETE", async () => {
    const d = new GameDistributionDriver("id");
    fakeGd(d, "reward");
    await initGd(d);
    const p = new GuardedPortal(d, hooks());
    expect(await p.rewardedBreak()).toBe(true);

    fakeGd(d, "finish");
    expect(await p.rewardedBreak()).toBe(false);
  });

  it("carries on when the ad is rejected or never shows", async () => {
    const d = new GameDistributionDriver("id");
    fakeGd(d, "error");
    await initGd(d);
    const h = hooks();
    const p = new GuardedPortal(d, h);
    await p.commercialBreak();
    fakeGd(d, "silent");
    expect(await p.rewardedBreak()).toBe(false);
    expect(h.events).toEqual([]);
  });

  it("uses the browser's local saves (assumed allowed; unconfirmed with GD)", () => {
    const p = new GuardedPortal(new GameDistributionDriver("id"), hooks());
    expect(p.saveBackend()).toBeUndefined();
  });

  it("skips ads until the SDK is ready", async () => {
    const d = new GameDistributionDriver("id");
    const calls = fakeGd(d, "finish");
    const p = new GuardedPortal(d, hooks());
    await p.commercialBreak();
    expect(calls).toEqual([]);
  });
});

describe("ItchDriver", () => {
  it("has no ads and grants rewards straight away", async () => {
    const h = hooks();
    const p = new GuardedPortal(new ItchDriver(), h);
    await p.init();
    expect(p.hasAds).toBe(false);
    await p.playBreak();
    await p.commercialBreak();
    expect(await p.rewardedBreak()).toBe(true);
    expect(h.events).toEqual([]);
  });
});

describe("createPortal", () => {
  it("uses the local stub when no portal is set, or the driver given", () => {
    expect(createPortal(hooks()).name).toBe("local");
    expect(createPortal(hooks(), new ItchDriver()).name).toBe("itch");
  });

  it("finds drivers by name and falls back to local", () => {
    for (const name of ["poki", "crazygames", "gamedistribution", "itch", "fifthdoor", "rosebud"]) expect(driverFor(name).name).toBe(name);
    expect(driverFor("nonsense").name).toBe("local");
  });

  it("static hosts (Fifth Door, Rosebud) have no ads and no SDK: every break resolves at once and rewards are granted (#307)", async () => {
    for (const name of ["fifthdoor", "rosebud"]) {
      const h = hooks();
      const p = createPortal(h, driverFor(name));
      expect(p.hasAds).toBe(false);
      await p.init();
      p.loadingFinished();
      p.gameplayStart();
      p.gameplayStop();
      expect(await p.playBreak()).toBe(false);
      expect(await p.commercialBreak()).toBe(false);
      expect(await p.rewardedBreak()).toBe(true);
      expect(p.saveBackend()).toBeUndefined();
      expect(h.events).toEqual([]);
    }
  });

  it("uses the default save backend unless the portal has its own", () => {
    expect(createPortal(hooks()).saveBackend()).toBeUndefined();
    expect(createPortal(hooks(), driverFor("poki")).saveBackend()).toBeUndefined();
  });
});
