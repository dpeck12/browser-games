import type { PortalDriver } from "./guarded";
import { loadScript, timeout, withTimeout } from "./script";

/**
 * GamePix HTML5 SDK driver. API per
 * https://partners.gamepix.com/sdk/doc/javascript (SDK Integration Guide v3).
 *
 * - `window.GamePixConfig = { lifecycle: "manual" }` is set before the SDK
 *   loads, so the game reports `loaded()` and `gameStart()` itself.
 * - Pause and resume are required. The SDK calls them itself around ads, so
 *   `pause` is the moment the game mutes and pauses. A break resolves when
 *   `interstitial()` / `reward()` resolves, which is after `resume`.
 * - Ads only run between levels (`commercialBreak`) and on an explicit
 *   player choice (`rewardedBreak`). No pre-roll, no timer-triggered ads.
 * - Saves use browser localStorage, which the SDK syncs automatically once it
 *   is loaded first. No save module, so `saveBackend()` is undefined.
 * - Only the GamePix SDK is loaded. Rules: no third-party SDKs or ads.
 */

export const GAMEPIX_SDK_URL = "https://integration.gamepix.com/sdk/v3/gamepix.sdk.js";
/** Longest wait for an ad callback, so a silent SDK can never hang the game. */
const AD_TIMEOUT_MS = 90_000;

type AdResult = { success: boolean; message?: string };

export interface GamePixSDK {
  lifecycle: {
    loading(percentage: number): void;
    loaded(): Promise<unknown>;
    gameStart(): boolean;
  };
  events: {
    on(event: "pause" | "resume", callback: () => void): (() => void) | undefined;
  };
  ads: {
    interstitial(): Promise<AdResult>;
    reward(): Promise<AdResult>;
  };
}

declare global {
  interface Window {
    GamePixConfig?: { lifecycle?: "manual" | "auto" };
    GamePix?: GamePixSDK;
  }
}

export class GamePixDriver implements PortalDriver {
  readonly name = "gamepix";
  readonly hasAds = true;
  private sdk: GamePixSDK | null = null;
  /** Set only while a break is running: called when the SDK pauses for the ad. */
  private onBreakStart: (() => void) | null = null;

  async init(): Promise<void> {
    window.GamePixConfig = { ...window.GamePixConfig, lifecycle: "manual" };
    try {
      if (!window.GamePix) await loadScript(GAMEPIX_SDK_URL, "gamepix-sdk");
      // Once the script has run, GamePix is defined. If not, carry on without it.
      if (!window.GamePix) return;
      this.sdk = window.GamePix;
      // Pause and resume are required. Mute is part of pause.
      this.sdk.events.on("pause", () => this.onBreakStart?.());
      this.sdk.events.on("resume", () => {});
    } catch (error) {
      console.warn("[portal:gamepix] SDK failed to start; continuing without ads", error);
    }
  }

  loadingFinished(): void {
    this.sdk?.lifecycle.loaded().catch(() => {});
  }

  gameplayStart(): void {
    this.sdk?.lifecycle.gameStart();
  }

  gameplayStop(): void {}

  /** Light saves use localStorage, synced by the SDK. No save module. */
  saveBackend(): undefined {
    return undefined;
  }

  /** GamePix has no pre-roll requirement. */
  async playBreak(): Promise<void> {}

  /** Between levels: an interstitial. The SDK pauses the game before it shows. */
  async commercialBreak(onStart?: () => void): Promise<void> {
    await this.show(() => this.sdk?.ads.interstitial(), onStart);
  }

  /** Opt-in reward: resolves true only if the SDK says the reward is earned. */
  async rewardedBreak(onStart?: () => void): Promise<boolean> {
    const result = await this.show(() => this.sdk?.ads.reward(), onStart);
    return result?.success === true;
  }

  /**
   * Runs one ad break. Resolves when the SDK's ad promise settles (the SDK has
   * resumed the game by then). Resolves with `undefined` if no SDK or timeout.
   */
  private show(
    call: () => Promise<AdResult> | undefined,
    onStart?: () => void,
  ): Promise<AdResult | undefined> {
    if (!this.sdk) return Promise.resolve(undefined);
    this.onBreakStart = onStart ?? null;
    const adCall = Promise.resolve()
      .then(call)
      .catch(() => undefined);
    return withTimeout<AdResult | undefined>(adCall, AD_TIMEOUT_MS, undefined).finally(() => {
      this.onBreakStart = null;
    });
  }
}
