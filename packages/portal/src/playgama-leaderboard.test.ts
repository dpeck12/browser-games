import { afterEach, describe, expect, it, vi } from "vitest";
import { GuardedPortal, LEADERBOARD_TIMEOUT_MS } from "./guarded";
import { LEADERBOARD_NAME_MAX, LEADERBOARD_ROWS, PlaygamaDriver, normaliseEntries, type PlaygamaBridge } from "./playgama";

/** A fake `bridge.leaderboards` for the given type; the calls are spies so tests can read what was sent. */
function fakeLeaderboards(type: string, entries: unknown = []) {
  const setScore = vi.fn(async (_id: string, _score: number): Promise<unknown> => undefined);
  const getEntries = vi.fn(async (_id: string): Promise<unknown> => entries);
  return { type, setScore, getEntries };
}

/** A minimal Bridge: no ads to speak of, empty storage, and the given leaderboards module (or none, like an old Bridge). */
function bridgeWith(leaderboards?: PlaygamaBridge["leaderboards"]): PlaygamaBridge {
  const none = () => undefined;
  return {
    initialize: async () => undefined,
    EVENT_NAME: { PAUSE_STATE_CHANGED: "p", AUDIO_STATE_CHANGED: "a", INTERSTITIAL_STATE_CHANGED: "i", REWARDED_STATE_CHANGED: "r" },
    platform: { isAudioEnabled: true, sendMessage: none, on: none },
    advertisement: { isInterstitialSupported: false, isRewardedSupported: false, showInterstitial: none, showRewarded: none, on: none },
    storage: { get: async () => [null], set: async () => undefined },
    leaderboards,
  };
}

async function started(leaderboards?: PlaygamaBridge["leaderboards"]) {
  vi.stubGlobal("window", { bridge: bridgeWith(leaderboards) });
  const driver = new PlaygamaDriver();
  await driver.init();
  return driver;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("PlaygamaDriver leaderboard (Bridge SaaS, in_game)", () => {
  it("is supported only when Bridge reports the in_game type", async () => {
    for (const [type, expected] of [["in_game", true], ["not_available", false], ["native", false], ["native_popup", false]] as const) {
      const driver = await started(fakeLeaderboards(type));
      expect(driver.leaderboardSupported(), type).toBe(expected);
    }
  });

  it("is not supported without Bridge, or on a Bridge with no leaderboards module", async () => {
    vi.stubGlobal("window", {});
    const none = new PlaygamaDriver();
    await none.init();
    expect(none.leaderboardSupported()).toBe(false);
    await expect(none.submitScore("total_stars", 5)).resolves.toBeUndefined();
    await expect(none.leaderboardEntries("total_stars")).resolves.toEqual([]);
    expect((await started()).leaderboardSupported()).toBe(false);
  });

  it("sends a whole-number score under the given id, and nothing for a bad number or an unsupported type", async () => {
    const lb = fakeLeaderboards("in_game");
    const driver = await started(lb);
    await driver.submitScore("total_stars", 37.9);
    expect(lb.setScore).toHaveBeenCalledWith("total_stars", 37);
    await driver.submitScore("total_stars", Number.NaN);
    expect(lb.setScore).toHaveBeenCalledTimes(1);
    const native = fakeLeaderboards("native");
    await (await started(native)).submitScore("total_stars", 5);
    expect(native.setScore).not.toHaveBeenCalled();
  });

  it("returns cleaned rows: names cut, ranks kept, bad rows dropped, at most 10", async () => {
    const raw = [
      { rank: 1, name: "  A very long player name indeed  ", score: 118.4, photo: "x" },
      { name: "", score: 90 },
      { rank: "3", name: 42, score: "77" },
      null,
      "text",
      { rank: 5, name: "No score" },
      ...Array.from({ length: 12 }, (_, i) => ({ rank: i + 6, name: `P${i}`, score: 10 })),
    ];
    const rows = await (await started(fakeLeaderboards("in_game", raw))).leaderboardEntries("total_stars");
    expect(rows).toHaveLength(LEADERBOARD_ROWS);
    expect(rows[0]).toEqual({ rank: 1, name: "A very long play", score: 118 });
    expect(rows[0]!.name).toHaveLength(LEADERBOARD_NAME_MAX);
    expect(rows[1]).toEqual({ rank: 2, name: "Player", score: 90 }); // no rank: its position in the answer
    expect(rows[2]).toEqual({ rank: 3, name: "Player", score: 77 }); // a non-string name becomes "Player"
    expect(rows.every((r) => r.name.length <= LEADERBOARD_NAME_MAX)).toBe(true);
  });

  it("normaliseEntries never throws on odd input", () => {
    for (const odd of [undefined, null, 5, "x", {}, [[]], [{ score: Number.POSITIVE_INFINITY }]]) expect(normaliseEntries(odd)).toEqual([]);
  });
});

describe("GuardedPortal leaderboard", () => {
  const hooks = { onAdStart: () => undefined, onAdEnd: () => undefined };
  const portalWith = async (lb?: PlaygamaBridge["leaderboards"]) => {
    vi.stubGlobal("window", { bridge: bridgeWith(lb) });
    const portal = new GuardedPortal(new PlaygamaDriver(), hooks);
    await portal.init();
    return portal;
  };

  it("passes scores and entries through when supported", async () => {
    const lb = fakeLeaderboards("in_game", [{ rank: 1, name: "Ann", score: 12 }]);
    const portal = await portalWith(lb);
    expect(portal.leaderboardSupported()).toBe(true);
    portal.submitScore("total_stars", 12);
    expect(lb.setScore).toHaveBeenCalledWith("total_stars", 12);
    await expect(portal.leaderboardEntries("total_stars")).resolves.toEqual([{ rank: 1, name: "Ann", score: 12 }]);
  });

  it("swallows a rejected send and turns a rejected read into null (no throw, no unhandled rejection)", async () => {
    const lb = fakeLeaderboards("in_game");
    lb.setScore.mockRejectedValue(new Error("offline"));
    lb.getEntries.mockRejectedValue(new Error("offline"));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const portal = await portalWith(lb);
    expect(() => portal.submitScore("total_stars", 3)).not.toThrow();
    await expect(portal.leaderboardEntries("total_stars")).resolves.toBeNull();
    await Promise.resolve();
    warn.mockRestore();
  });

  it("gives null when the SDK never answers (after the timeout), so the list can say unavailable", async () => {
    vi.useFakeTimers();
    const lb = fakeLeaderboards("in_game");
    lb.getEntries.mockReturnValue(new Promise(() => undefined));
    const portal = await portalWith(lb);
    const pending = portal.leaderboardEntries("total_stars");
    await vi.advanceTimersByTimeAsync(LEADERBOARD_TIMEOUT_MS + 10);
    await expect(pending).resolves.toBeNull();
  });

  it("does nothing where unsupported: no calls, entries null", async () => {
    const lb = fakeLeaderboards("native");
    const portal = await portalWith(lb);
    expect(portal.leaderboardSupported()).toBe(false);
    portal.submitScore("total_stars", 9);
    expect(lb.setScore).not.toHaveBeenCalled();
    await expect(portal.leaderboardEntries("total_stars")).resolves.toBeNull();
  });

  it("a driver with no leaderboard support (a local run) reports none and never throws", async () => {
    const { LocalDriver } = await import("./local");
    const portal = new GuardedPortal(new LocalDriver(), hooks);
    await portal.init();
    expect(portal.leaderboardSupported()).toBe(false);
    portal.submitScore("total_stars", 9);
    await expect(portal.leaderboardEntries("total_stars")).resolves.toBeNull();
  });
});
