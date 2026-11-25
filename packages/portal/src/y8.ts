import type { PortalDriver } from "./guarded";
import { loadScript, timeout } from "./script";

/**
 * Y8 HTML5 SDK driver. API per https://docs.y8.com/sdk/intro/ and
 * https://docs.y8.com/sdk/advertising/ (minimal SDK 2.0).
 *
 * - The SDK is ready on `y8sdk.ready`. Then `y8.sdk()` gives the object, and
 *   `init(appConfig, adConfig)` runs once. Both IDs come from the Developer
 *   Portal (SDK Initialization tab).
 * - Ads go through `showAd({ type, name, beforeAd, afterAd, adBreakDone })`.
 *   `beforeAd` is where the game pauses and mutes (only when an ad will show);
 *   `afterAd` resumes it at the end of every break, including skipped ones.
 *   Placement types: "start" (Play), "next" (between levels), "reward".
 * - Rewards: grant only in `adViewed`. `adDismissed` grants nothing.
 * - The docs have no gameplay start/stop, loading or mute events, so those
 *   calls do nothing here.
 * - Saves use the browser's local storage (`saveBackend()` is undefined). The
 *   docs describe optional cloud saves that need a signed-in player; that is
 *   not used yet. Local saves are an assumption, like GameDistribution's.
 */

export const Y8_SDK_URL = "https://cdn.y8.com/minimal-sdk/2-0/y8.min.js";
const READY_TIMEOUT_MS = 8000;
/** Longest wait for an ad callback, so a silent SDK can never hang the game. */
const AD_TIMEOUT_MS = 90_000;

export interface Y8AdCall {
  type: "start" | "pause" | "next" | "browse" | "reward";
  name?: string;
  beforeAd?(): void;
  afterAd?(): void;
  beforeReward?(showAdFn: () => void): void;
  adViewed?(): void;
  adDismissed?(): void;
  adBreakDone?(info: { breakStatus: string }): void;
}

export interface Y8SDK {
  init(appConfig: { appId: string; autoLogin?: boolean }, adConfig?: { gameId: string; preloadAdBreaks?: string; sound?: string; onReady?(): void }): void;
  showAd(call: Y8AdCall): Promise<unknown>;
}

declare global {
  interface Window {
    y8?: { sdk(): Y8SDK; emitReadyEvent?(): void };
  }
}

export class Y8Driver implements PortalDriver {
  readonly name = "y8";
  readonly hasAds = true;
  private sdk: Y8SDK | null = null;

  constructor(
    private readonly appId: string = import.meta.env?.VITE_Y8_APP_ID ?? "",
    private readonly gameId: string = import.meta.env?.VITE_Y8_GAME_ID ?? "",
  ) {}

  async init(): Promise<void> {
    if (!this.appId) console.warn("[portal:y8] VITE_Y8_APP_ID is not set; the SDK will not start");
    const ready = new Promise<void>((resolve) =>
      window.addEventListener("y8sdk.ready", () => resolve(), { once: true }),
    );
    try {
      if (!window.y8) await loadScript(Y8_SDK_URL, "y8-jssdk");
      window.y8?.emitReadyEvent?.();
      // Never block the game on the SDK: carry on after a timeout.
      await Promise.race([ready, timeout(READY_TIMEOUT_MS, undefined)]);
      if (window.y8 && this.appId) {
        this.sdk = window.y8.sdk();
        this.sdk.init(
          { appId: this.appId, autoLogin: true },
          this.gameId ? { gameId: this.gameId, preloadAdBreaks: "on", sound: "on", onReady: () => {} } : undefined,
        );
      }
    } catch (error) {
      console.warn("[portal:y8] SDK failed to start; continuing without ads", error);
    }
  }

  loadingFinished(): void {}
  gameplayStart(): void {}
  gameplayStop(): void {}

  /** Local saves (assumed allowed; unconfirmed with Y8). */
  saveBackend(): undefined {
    return undefined;
  }

  /** Pre-roll on the Play tap: a "start" placement. */
  async playBreak(onStart: () => void): Promise<void> {
    await this.show({ type: "start", name: "start-game" }, onStart);
  }

  /** Between levels and on win/lose buttons: a "next" placement. */
  async commercialBreak(onStart: () => void): Promise<void> {
    await this.show({ type: "next", name: "level-complete" }, onStart);
  }

  /** Opt-in reward: resolves true only if the ad was watched to the end. */
  async rewardedBreak(onStart: () => void): Promise<boolean> {
    let granted = false;
    await this.show(
      {
        type: "reward",
        name: "bonus",
        beforeReward: (showAdFn) => showAdFn(),
        adViewed: () => {
          granted = true;
        },
      },
      onStart,
    );
    return granted;
  }

  /**
   * Runs one ad break. Resolves when the break is over (after `afterAd`, or
   * straight away if no ad showed) so the game knows when to resume.
   */
  private show(call: Omit<Y8AdCall, "beforeAd" | "afterAd" | "adBreakDone">, onStart: () => void): Promise<void> {
    const sdk = this.sdk;
    if (!sdk) return Promise.resolve();
    return new Promise<void>((resolve) => {
      let finished = false;
      const finish = () => {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        resolve();
      };
      const timer = setTimeout(finish, AD_TIMEOUT_MS);
      sdk
        .showAd({
          ...call,
          beforeAd: onStart,
          afterAd: finish,
          adBreakDone: () => finish(),
        })
        .catch(() => finish());
    });
  }
}
