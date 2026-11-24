import { describe, expect, it, beforeEach, afterEach, vi } from "vitest";
import { GameMonetizeDriver } from "./gamemonetize";

type Fire = (name: string) => void;

/** Wires a driver to a fake SDK: showBanner runs `script`, and `fire` sends SDK events the way the real SDK does. */
function installSdk(script: (fire: Fire) => void): GameMonetizeDriver {
  const driver = new GameMonetizeDriver("game");
  const fire: Fire = (name) => (globalThis as any).SDK_OPTIONS?.onEvent({ name });
  (globalThis as any).SDK_OPTIONS = { gameId: "game", onEvent: (event: { name: string }) => driver.handleEventForTest(event) };
  (globalThis as any).sdk = {
    showBanner() {
      script(fire);
    },
  };
  return driver;
}

describe("GameMonetizeDriver", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    delete (globalThis as any).sdk;
    delete (globalThis as any).SDK_OPTIONS;
  });

  it("pauses on SDK_GAME_PAUSE and resumes only on SDK_GAME_START", async () => {
    let started = 0;
    let done = false;
    const driver = installSdk((fire) => {
      fire("SDK_GAME_PAUSE");
      setTimeout(() => fire("SDK_GAME_START"), 1000);
    });
    const p = driver.commercialBreak(() => started++).then(() => (done = true));
    await vi.advanceTimersByTimeAsync(0);
    expect(started).toBe(1);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(1000);
    await p;
    expect(done).toBe(true);
  });

  it("resolves without pausing when no pause event arrives", async () => {
    let started = 0;
    const driver = installSdk(() => {});
    const p = driver.commercialBreak(() => started++);
    await vi.advanceTimersByTimeAsync(3000);
    await p;
    expect(started).toBe(0);
  });

  it("play break uses the same banner flow", async () => {
    let calls = 0;
    const driver = installSdk((fire) => {
      calls++;
      fire("SDK_GAME_PAUSE");
      fire("SDK_GAME_START");
    });
    const p = driver.playBreak(() => {});
    await vi.advanceTimersByTimeAsync(0);
    await p;
    expect(calls).toBe(1);
  });

  it("never grants a reward, even when an ad plays", async () => {
    const driver = installSdk((fire) => {
      fire("SDK_GAME_PAUSE");
      fire("SDK_GAME_START");
    });
    expect(await driver.rewardedBreak(() => {})).toBe(false);
  });

  it("with no SDK, every break resolves straight away", async () => {
    const driver = new GameMonetizeDriver("game");
    await driver.commercialBreak(() => {});
    expect(await driver.rewardedBreak(() => {})).toBe(false);
  });

  it("uses browser local saves (unconfirmed with GameMonetize)", () => {
    expect(new GameMonetizeDriver("game").saveBackend()).toBeUndefined();
  });
});
