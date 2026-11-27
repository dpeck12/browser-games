import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CrazyGamesDriver } from "./crazygames";
import { GamePixDriver } from "./gamepix";
import { AD_TIMEOUT_MS, GuardedPortal, type PortalDriver } from "./guarded";
import { PokiDriver } from "./poki";
import { control, fakeCrazyGames, fakeGamePix, fakePoki, fakeY8, type AdOutcome, type Control } from "./sdk-fakes";
import { Y8Driver } from "./y8";

/**
 * Portal SDK fake (issue #203): the real CrazyGames, Poki, GamePix and Y8 drivers run behind the real
 * GuardedPortal against scripted fake SDKs. For every portal and every ad outcome we check what a portal
 * reviewer checks: the game is paused and muted only while an ad is up, never left paused, rewards only
 * on a finished ad, gameplay stopped before an ad, and a silent SDK never freezes the game.
 */

interface Rig {
  portal: GuardedPortal;
  ctl: Control;
  /** True while the game is paused and muted for an ad. */
  paused(): boolean;
  /** Log of "pause" / "resume" calls the game received. */
  log: string[];
}

type Setup = (ctl: Control, win: Record<string, unknown>) => PortalDriver;

const PORTALS: { name: string; setup: Setup; hasGameplayEvents: boolean; hasRewards: boolean }[] = [
  {
    name: "crazygames",
    hasGameplayEvents: true,
    hasRewards: true,
    setup: (ctl, win) => {
      win.CrazyGames = { SDK: fakeCrazyGames(ctl) };
      return new CrazyGamesDriver();
    },
  },
  {
    name: "poki",
    hasGameplayEvents: true,
    hasRewards: true,
    setup: (ctl, win) => {
      win.PokiSDK = fakePoki(ctl);
      return new PokiDriver();
    },
  },
  {
    name: "gamepix",
    hasGameplayEvents: false,
    hasRewards: true,
    setup: (ctl, win) => {
      win.GamePix = fakeGamePix(ctl);
      return new GamePixDriver();
    },
  },
  {
    name: "y8",
    hasGameplayEvents: false,
    hasRewards: true,
    setup: (ctl, win) => {
      win.y8 = fakeY8(ctl);
      return new Y8Driver("app-id", "game-id");
    },
  },
];

let win: Record<string, unknown> & EventTarget;

beforeEach(() => {
  vi.useFakeTimers();
  // Node has no window. An EventTarget lets the Y8 driver wait for its ready event.
  win = Object.assign(new EventTarget(), { document: { hidden: false } }) as unknown as typeof win;
  (globalThis as { window?: unknown }).window = win;
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  delete (globalThis as { window?: unknown }).window;
});

async function rig(portalName: string, outcome: AdOutcome): Promise<Rig> {
  const def = PORTALS.find((p) => p.name === portalName)!;
  const ctl = control(outcome);
  const driver = def.setup(ctl, win);
  const log: string[] = [];
  let depth = 0;
  const portal = new GuardedPortal(driver, {
    onAdStart: () => {
      depth++;
      log.push("pause");
    },
    onAdEnd: () => {
      depth--;
      log.push("resume");
    },
  });
  await portal.init();
  portal.loadingFinished();
  return { portal, ctl, paused: () => depth > 0, log };
}

/** Runs a promise to completion under fake timers. */
async function settle<T>(p: Promise<T>, ms = 0): Promise<T> {
  await vi.advanceTimersByTimeAsync(ms);
  return p;
}

describe.each(PORTALS)("$name fake SDK", ({ name, hasGameplayEvents }) => {
  it("ad success: pauses once, resumes once, grants the reward", async () => {
    const r = await rig(name, "success");
    expect(await settle(r.portal.rewardedBreak())).toBe(true);
    expect(r.log).toEqual(["pause", "resume"]);
    expect(r.paused()).toBe(false);
    expect(await settle(r.portal.commercialBreak())).toBe(true);
    expect(r.log).toEqual(["pause", "resume", "pause", "resume"]);
  });

  it("ad skipped: no reward, game resumes", async () => {
    const r = await rig(name, "skipped");
    expect(await settle(r.portal.rewardedBreak())).toBe(false);
    expect(r.paused()).toBe(false);
    expect(r.log.filter((e) => e === "pause").length).toBe(r.log.filter((e) => e === "resume").length);
  });

  it("ad error: no reward, never left paused, the next ad still works", async () => {
    const r = await rig(name, "error");
    expect(await settle(r.portal.rewardedBreak())).toBe(false);
    await settle(r.portal.commercialBreak());
    expect(r.paused()).toBe(false);
    expect(r.log.filter((e) => e === "pause").length).toBe(r.log.filter((e) => e === "resume").length);
    r.ctl.outcome = "success";
    expect(await settle(r.portal.rewardedBreak())).toBe(true);
    expect(r.paused()).toBe(false);
  });

  it("no ad to show: the break ends at once and nothing pauses", async () => {
    const r = await rig(name, "no-fill");
    expect(await settle(r.portal.commercialBreak())).toBe(false);
    expect(r.log).toEqual([]);
    expect(await settle(r.portal.rewardedBreak())).toBe(false);
  });

  it("ad never returns: the game is given back after the timeout", async () => {
    const r = await rig(name, "never");
    let done = false;
    const p = r.portal.rewardedBreak().then((v) => {
      done = true;
      return v;
    });
    await vi.advanceTimersByTimeAsync(1000);
    expect(done, "still waiting for the SDK").toBe(false);
    expect(r.paused(), "paused while the ad is up").toBe(true);
    await vi.advanceTimersByTimeAsync(AD_TIMEOUT_MS + 1000);
    expect(await p).toBe(false);
    expect(r.paused(), "game given back").toBe(false);
    expect(r.log.filter((e) => e === "pause").length).toBe(r.log.filter((e) => e === "resume").length);
  });

  it("tab hidden during an ad: the game stays paused until the ad ends, then resumes once", async () => {
    const r = await rig(name, "never");
    const p = r.portal.commercialBreak();
    await vi.advanceTimersByTimeAsync(100);
    expect(r.paused()).toBe(true);
    // The player switches tab and comes back. Browsers fire visibilitychange; nothing here may un-pause the game.
    (win.document as { hidden: boolean }).hidden = true;
    win.dispatchEvent(new Event("visibilitychange"));
    await vi.advanceTimersByTimeAsync(30_000);
    expect(r.paused(), "still paused while hidden").toBe(true);
    (win.document as { hidden: boolean }).hidden = false;
    win.dispatchEvent(new Event("visibilitychange"));
    expect(r.paused(), "still paused on return, the ad has not ended").toBe(true);
    await vi.advanceTimersByTimeAsync(AD_TIMEOUT_MS);
    await p;
    expect(r.paused()).toBe(false);
    expect(r.log).toEqual(["pause", "resume"]);
  });

  it("a second ad while one is up is refused, not stacked", async () => {
    const r = await rig(name, "never");
    const first = r.portal.commercialBreak();
    await vi.advanceTimersByTimeAsync(100);
    expect(await r.portal.rewardedBreak(), "refused while busy").toBe(false);
    expect(await r.portal.commercialBreak(), "refused while busy").toBe(false);
    expect(r.log, "one pause only").toEqual(["pause"]);
    await vi.advanceTimersByTimeAsync(AD_TIMEOUT_MS + 1000);
    await first;
    expect(r.log).toEqual(["pause", "resume"]);
  });

  it("gameplay is stopped before an ad and not restarted by it", async () => {
    const r = await rig(name, "success");
    r.portal.gameplayStart();
    expect(r.portal.isPlaying).toBe(true);
    const p = r.portal.commercialBreak();
    expect(r.portal.isPlaying, "stopped as the ad is requested").toBe(false);
    await settle(p);
    // A gameplayStart during the ad is ignored; after it, start works again.
    r.portal.gameplayStart();
    expect(r.portal.isPlaying).toBe(true);
    if (hasGameplayEvents) {
      const calls = r.ctl.calls.filter((c) => /gameplay/i.test(c));
      expect(calls.map((c) => c.replace(/^gameplay/i, "").toLowerCase())).toEqual(["start", "stop", "start"]);
    }
  });

  it("a double gameplayStart or gameplayStop reaches the SDK once", async () => {
    const r = await rig(name, "success");
    r.portal.gameplayStart();
    r.portal.gameplayStart();
    r.portal.gameplayStop();
    r.portal.gameplayStop();
    if (hasGameplayEvents) {
      expect(r.ctl.calls.filter((c) => /gameplay/i.test(c)).length).toBe(2);
    }
    expect(r.portal.isPlaying).toBe(false);
  });
});

describe("no SDK at all", () => {
  it.each(PORTALS)("$name: every call is safe and no ad runs", async ({ name }) => {
    // Build the driver without installing a fake: the real script load would hit the network, so
    // stub the globals the drivers read as "SDK missing and failed to load".
    const log: string[] = [];
    const driver: PortalDriver = PORTALS.find((p) => p.name === name)!.setup(control(), win);
    for (const key of ["CrazyGames", "PokiSDK", "GamePix", "y8"]) delete win[key];
    const portal = new GuardedPortal(driver, { onAdStart: () => log.push("pause"), onAdEnd: () => log.push("resume") });
    // Drivers that were never initialised have no SDK: every break resolves without pausing.
    expect(await settle(portal.commercialBreak())).toBe(false);
    expect(await settle(portal.rewardedBreak())).toBe(false);
    portal.gameplayStart();
    portal.gameplayStop();
    portal.loadingFinished();
    expect(log).toEqual([]);
  });
});
