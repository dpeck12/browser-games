import type { PortalDriver } from "./guarded";
import { loadScript, timeout } from "./script";

/**
 * GameMonetize HTML5 SDK driver. Docs: https://gamemonetize.com/sdk and
 * https://github.com/MonetizeGame/GameMonetize.com-SDK (last updated Feb 2026).
 *
 * Limited version. The docs document only:
 * - `globals.SDK_OPTIONS = { gameId, onEvent }` before the script loads, with
 *   events SDK_READY, SDK_GAME_PAUSE (pause and mute) and SDK_GAME_START
 *   (resume and unmute).
 * - `sdk.showBanner()` as the only ad call. No interstitial or rewarded call,
 *   parameters or return value is documented.
 *
 * So this driver:
 * - Shows ads with `showBanner()` at the natural breaks (Play tap and
 *   between levels). The game pauses on SDK_GAME_PAUSE and resumes on
 *   SDK_GAME_START. If no pause follows within a few seconds, no ad showed and
 *   the game carries on.
 * - Never grants a reward: `rewardedBreak()` resolves false. Reward buttons
 *   will not pay out in this build until GameMonetize confirms a rewarded call.
 * - Uses browser local saves (`saveBackend()` is undefined). Not confirmed
 *   with GameMonetize.
 */

export const GAMEMONETIZE_SDK_URL = "https://api.gamemonetize.com/sdk.js";
const READY_TIMEOUT_MS = 8000;
/** How long to wait for SDK_GAME_PAUSE after asking for a banner. */
const PAUSE_WAIT_MS = 3000;
/** Longest wait for SDK_GAME_START after a pause, so play can't hang. */
const RESUME_TIMEOUT_MS = 90_000;

export interface GameMonetizeEvent {
  name: "SDK_READY" | "SDK_GAME_PAUSE" | "SDK_GAME_START" | string;
}

export interface GameMonetizeSDK {
  showBanner(): void;
}

/** The SDK's globals. Read through globalThis so the driver also runs under Node tests. */
interface GameMonetizeGlobals {
  SDK_OPTIONS?: { gameId: string; onEvent(event: GameMonetizeEvent): void };
  sdk?: GameMonetizeSDK;
}
const globals = globalThis as unknown as GameMonetizeGlobals;

export class GameMonetizeDriver implements PortalDriver {
  readonly name = "gamemonetize";
  readonly hasAds = true;

  private readyResolve: (() => void) | null = null;
  private readonly ready = new Promise<void>((resolve) => {
    this.readyResolve = resolve;
  });
  private pauseWaiter: (() => void) | null = null;
  private resumeWaiter: (() => void) | null = null;
  /** SDK_GAME_START arrived, possibly before the break started waiting for it. */
  private resumeSeen = false;
  /** True only while a banner break is running; SDK events outside a break are ignored. */
  private breakActive = false;

  constructor(private readonly gameId: string = import.meta.env?.VITE_GAMEMONETIZE_GAME_ID ?? "") {}

  async init(): Promise<void> {
    if (!this.gameId) console.warn("[portal:gamemonetize] VITE_GAMEMONETIZE_GAME_ID is not set; ads will not show");
    globals.SDK_OPTIONS = { gameId: this.gameId, onEvent: (event) => this.onEvent(event) };
    try {
      await loadScript(GAMEMONETIZE_SDK_URL, "gamemonetize-sdk");
      // Never block the game on the SDK: carry on after a timeout.
      await Promise.race([this.ready, timeout(READY_TIMEOUT_MS, undefined)]);
    } catch (error) {
      console.warn("[portal:gamemonetize] SDK failed to start; continuing without ads", error);
    }
  }

  loadingFinished(): void {}
  gameplayStart(): void {}
  gameplayStop(): void {}

  /** Local saves (assumed allowed; unconfirmed with GameMonetize). */
  saveBackend(): undefined {
    return undefined;
  }

  /** Play tap: shown as a banner break before play starts. */
  async playBreak(onStart: () => void): Promise<void> {
    await this.show(onStart);
  }

  /** Between levels and on win/lose buttons. */
  async commercialBreak(onStart: () => void): Promise<void> {
    await this.show(onStart);
  }

  /** No rewarded call is documented, so no reward is ever granted. */
  async rewardedBreak(_onStart: () => void): Promise<boolean> {
    return false;
  }

  /** Event entry point; the SDK calls it via `globals.SDK_OPTIONS.onEvent`. Exposed for tests. */
  handleEventForTest(event: GameMonetizeEvent): void {
    this.onEvent(event);
  }

  private onEvent(event: GameMonetizeEvent): void {
    switch (event.name) {
      case "SDK_READY":
        this.readyResolve?.();
        break;
      case "SDK_GAME_PAUSE": {
        const waiter = this.pauseWaiter;
        this.pauseWaiter = null;
        waiter?.();
        break;
      }
      case "SDK_GAME_START": {
        // Only events from a live break count; a late one from an earlier break is ignored.
        if (!this.breakActive) break;
        this.resumeSeen = true;
        const waiter = this.resumeWaiter;
        this.resumeWaiter = null;
        waiter?.();
        break;
      }
    }
  }

  /**
   * Runs one banner break. Resolves when the game may continue: straight away
   * if no ad showed, or after SDK_GAME_START if it did.
   */
  private async show(onStart: () => void): Promise<void> {
    const sdk = globals.sdk;
    if (!sdk || typeof sdk.showBanner !== "function") return;

    this.breakActive = true;
    this.resumeSeen = false;
    let pauseTimer: ReturnType<typeof setTimeout> | undefined;
    let resumeTimer: ReturnType<typeof setTimeout> | undefined;
    try {
      const paused = new Promise<boolean>((resolve) => {
        this.pauseWaiter = () => resolve(true);
        pauseTimer = setTimeout(() => resolve(false), PAUSE_WAIT_MS);
      });
      try {
        sdk.showBanner();
      } catch {
        return;
      }
      if (!(await paused)) return;

      clearTimeout(pauseTimer);
      onStart();
      if (this.resumeSeen) return;
      await new Promise<void>((resolve) => {
        this.resumeWaiter = resolve;
        resumeTimer = setTimeout(resolve, RESUME_TIMEOUT_MS);
      });
    } finally {
      clearTimeout(pauseTimer);
      clearTimeout(resumeTimer);
      this.pauseWaiter = null;
      this.resumeWaiter = null;
      this.breakActive = false;
    }
  }
}
