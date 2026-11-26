import { afterEach, describe, expect, it, vi } from "vitest";
import { GuardedPortal } from "./guarded";
import { AD_START_GRACE_MS, PLAYGAMA_STORAGE_KEY, PlaygamaDriver, WriteThroughStore, type PlaygamaAdState, type PlaygamaBridge } from "./playgama";

interface FakeOptions {
  interstitial?: PlaygamaAdState[];
  rewarded?: PlaygamaAdState[];
  interstitialSupported?: boolean;
  rewardedSupported?: boolean;
  saved?: unknown;
  audio?: boolean;
}

/** A fake Bridge. Ads play their scripted state sequence as soon as they are shown. */
function fakeBridge(o: FakeOptions = {}) {
  const handlers: Record<string, Array<(v: never) => void>> = {};
  const sent: string[] = [];
  const storageSet = vi.fn(async () => undefined);
  const emit = (event: string, value: unknown) => handlers[event]?.forEach((h) => h(value as never));
  const play = (event: string, states: PlaygamaAdState[] | undefined) => states?.forEach((s) => emit(event, s));
  const bridge: PlaygamaBridge = {
    initialize: async () => undefined,
    EVENT_NAME: {
      PAUSE_STATE_CHANGED: "pause_state_changed",
      AUDIO_STATE_CHANGED: "audio_state_changed",
      INTERSTITIAL_STATE_CHANGED: "interstitial_state_changed",
      REWARDED_STATE_CHANGED: "rewarded_state_changed",
    },
    platform: {
      isAudioEnabled: o.audio ?? true,
      sendMessage: (m) => void sent.push(m),
      on: (event, listener) => void (handlers[event] ??= []).push(listener),
    },
    advertisement: {
      isInterstitialSupported: o.interstitialSupported ?? true,
      isRewardedSupported: o.rewardedSupported ?? true,
      showInterstitial: vi.fn(() => play("interstitial_state_changed", o.interstitial)),
      showRewarded: vi.fn(() => play("rewarded_state_changed", o.rewarded)),
      on: (event, listener) => void (handlers[event] ??= []).push(listener as (v: never) => void),
    },
    storage: {
      get: async () => [o.saved ?? null],
      set: storageSet,
    },
  };
  return { bridge, sent, emit, storageSet };
}

async function started(o: FakeOptions = {}) {
  const fake = fakeBridge(o);
  vi.stubGlobal("window", { bridge: fake.bridge });
  const driver = new PlaygamaDriver();
  await driver.init();
  return { driver, ...fake };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("PlaygamaDriver without Bridge", () => {
  it("does nothing and keeps the default save backend, so local runs work", async () => {
    vi.stubGlobal("window", {});
    const d = new PlaygamaDriver();
    await d.init();
    expect(d.saveBackend()).toBeUndefined();
    await expect(d.commercialBreak()).resolves.toBeUndefined();
    expect(await d.rewardedBreak()).toBe(false);
    d.loadingFinished();
    d.gameplayStart();
  });
});

describe("PlaygamaDriver lifecycle messages", () => {
  it("sends game_ready on loadingFinished and level messages on gameplay", async () => {
    const { driver, sent } = await started();
    driver.loadingFinished();
    driver.gameplayStart();
    driver.gameplayStop();
    expect(sent).toEqual(["game_ready", "level_started", "level_paused"]);
  });
});

describe("PlaygamaDriver interstitials", () => {
  it("pauses on opened and resolves on closed", async () => {
    const { driver, bridge } = await started({ interstitial: ["loading", "opened", "closed"] });
    const onStart = vi.fn();
    await driver.commercialBreak(onStart);
    expect(bridge.advertisement.showInterstitial).toHaveBeenCalledTimes(1);
    expect(onStart).toHaveBeenCalledTimes(1);
  });

  it("resolves on failed without ever starting", async () => {
    const { driver } = await started({ interstitial: ["loading", "failed"] });
    const onStart = vi.fn();
    await driver.commercialBreak(onStart);
    expect(onStart).not.toHaveBeenCalled();
  });

  it("gives the game back if no ad opens within the grace period", async () => {
    vi.useFakeTimers();
    const { driver } = await started({ interstitial: [] });
    const onStart = vi.fn();
    const done = driver.commercialBreak(onStart);
    await vi.advanceTimersByTimeAsync(AD_START_GRACE_MS + 10);
    await done;
    expect(onStart).not.toHaveBeenCalled();
  });

  it("skips the call when interstitials are not supported", async () => {
    const { driver, bridge } = await started({ interstitialSupported: false });
    await driver.commercialBreak();
    expect(bridge.advertisement.showInterstitial).not.toHaveBeenCalled();
  });
});

describe("PlaygamaDriver rewarded ads", () => {
  it("grants only when the state reaches rewarded", async () => {
    const { driver } = await started({ rewarded: ["opened", "rewarded", "closed"] });
    expect(await driver.rewardedBreak()).toBe(true);
  });

  it("never grants on closed alone", async () => {
    const { driver } = await started({ rewarded: ["opened", "closed"] });
    expect(await driver.rewardedBreak()).toBe(false);
  });

  it("does not grant on failed or when unsupported", async () => {
    expect(await (await started({ rewarded: ["failed"] })).driver.rewardedBreak()).toBe(false);
    const { driver, bridge } = await started({ rewardedSupported: false });
    expect(await driver.rewardedBreak()).toBe(false);
    expect(bridge.advertisement.showRewarded).not.toHaveBeenCalled();
  });
});

describe("PlaygamaDriver mute and pause", () => {
  it("applies the initial audio state and follows changes", async () => {
    const { driver, emit } = await started({ audio: false });
    const listener = vi.fn();
    driver.watchMute(listener);
    expect(listener).toHaveBeenLastCalledWith(true); // audio disabled means muted
    emit("audio_state_changed", true);
    expect(listener).toHaveBeenLastCalledWith(false);
  });

  it("pauses and resumes the game through GuardedPortal, except while an ad holds it", async () => {
    const { driver, emit } = await started();
    const onAdStart = vi.fn();
    const onAdEnd = vi.fn();
    const portal = new GuardedPortal(driver, { onAdStart, onAdEnd });
    await portal.init();
    emit("pause_state_changed", true);
    expect(onAdStart).toHaveBeenCalledTimes(1);
    emit("pause_state_changed", true); // duplicate: ignored
    expect(onAdStart).toHaveBeenCalledTimes(1);
    emit("pause_state_changed", false);
    expect(onAdEnd).toHaveBeenCalledTimes(1);
  });
});

describe("Playgama saves", () => {
  it("loads the saved map at start and reads it back synchronously", async () => {
    const { driver } = await started({ saved: JSON.stringify({ "merge-dock:progress": "{\"coins\":5}" }) });
    const backend = driver.saveBackend()!;
    expect(backend.getItem("merge-dock:progress")).toBe("{\"coins\":5}");
    expect(backend.getItem("missing")).toBeNull();
  });

  it("writes the whole map to one Bridge storage key, batched, and on gameplayStop", async () => {
    vi.useFakeTimers();
    const { driver, storageSet } = await started();
    const backend = driver.saveBackend()!;
    backend.setItem("a", "1");
    backend.setItem("b", "2");
    expect(storageSet).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(600);
    expect(storageSet).toHaveBeenCalledTimes(1);
    expect(storageSet).toHaveBeenCalledWith([PLAYGAMA_STORAGE_KEY], [JSON.stringify({ a: "1", b: "2" })]);
    backend.removeItem("a");
    driver.gameplayStop(); // flushes at once
    expect(storageSet).toHaveBeenLastCalledWith([PLAYGAMA_STORAGE_KEY], [JSON.stringify({ b: "2" })]);
  });

  it("starts fresh from unreadable or non-string saved data", () => {
    const writes: string[] = [];
    const store = new WriteThroughStore((j) => writes.push(j));
    store.load("{not json");
    expect(store.getItem("x")).toBeNull();
    store.load({ not: "a string" });
    expect(store.getItem("not")).toBeNull();
    store.load(JSON.stringify({ ok: "yes", skip: 3 }));
    expect(store.getItem("ok")).toBe("yes");
    expect(store.getItem("skip")).toBeNull();
  });
});
