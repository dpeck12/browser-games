import type { PortalDriver } from "./guarded";
import { loadScript, timeout } from "./script";

/**
 * GameDistribution HTML5 SDK driver. API per
 * https://github.com/GameDistribution/GD-HTML5/wiki/SDK-Implementation and
 * /wiki/Rewarded-Ads (SDK v1.43.x).
 *
 * - `GD_OPTIONS` (with the game id from the Dev Panel) must exist before the
 *   script loads, and the script must load only once.
 * - The SDK announces ads through `onEvent`: SDK_GAME_PAUSE before an ad
 *   (pause and mute), SDK_GAME_START after it (resume). `showAd` rejects if
 *   the ad fails or is requested too soon.
 * - Pre-roll on the Play tap and mid-rolls on win/lose buttons are mandatory,
 *   always on a player tap, never during play. After an ad the game must wait
 *   for a tap before play resumes.
 * - Rewards only on SDK_REWARDED_WATCH_COMPLETE. The "Rewarded Ads" flag must
 *   be ticked for the game in the Dev Panel, or rewarded requests are rejected.
 * - There are no gameplay or loading events; those calls do nothing.
 * - Local saves. The guidelines say "any collection or storing of data from a
 *   game is strictly prohibited". We assume local progress saves in the
 *   player's own browser are allowed (not sent anywhere). This is unconfirmed:
 *   check with GameDistribution before relying on it. `saveBackend()` returns
 *   undefined, so `SafeStorage` uses the browser's localStorage.
 */
const GD_SDK_URL = "https://html5.api.gamedistribution.com/main.min.js";
const READY_TIMEOUT_MS = 8000;
/** Longest wait for SDK_GAME_START after an ad started, so play can't hang. */
const RESUME_TIMEOUT_MS = 90_000;

export interface GdSDK {
  showAd(type?: "interstitial" | "rewarded"): Promise<unknown>;
}

export interface GdOptions {
  gameId: string;
  onEvent(event: { name: string; message?: string }): void;
  advertisementSettings?: { autoplay?: boolean; debug?: boolean; locale?: string };
}

declare global {
  interface Window {
    GD_OPTIONS?: GdOptions;
    gdsdk?: GdSDK;
  }
}

interface CurrentAd {
  onStart(): void;
  resumed(): void;
  rewarded: boolean;
}

export class GameDistributionDriver implements PortalDriver {
  readonly name = "gamedistribution";
  readonly hasAds = true;
  private ready = false;
  private onReady: (() => void) | null = null;
  private current: CurrentAd | null = null;

  constructor(private readonly gameId: string = import.meta.env?.VITE_GD_GAME_ID ?? "") {}

  async init(): Promise<void> {
    if (!this.gameId) console.warn("[portal:gamedistribution] VITE_GD_GAME_ID is not set; ads will not work");
    const ready = new Promise<void>((resolve) => (this.onReady = resolve));
    window.GD_OPTIONS = {
      gameId: this.gameId,
      advertisementSettings: { autoplay: false },
      onEvent: (event) => this.handle(event.name),
    };
    if (!window.gdsdk) await loadScript(GD_SDK_URL, "gamedistribution-jssdk");
    // Never block the game on the SDK: carry on after SDK_ERROR or a timeout.
    await Promise.race([ready, timeout(READY_TIMEOUT_MS, undefined)]);
  }

  loadingFinished(): void {}
  gameplayStart(): void {}
  gameplayStop(): void {}

  /** Local saves in the player's browser (assumed allowed; unconfirmed with GD). */
  saveBackend(): undefined {
    return undefined;
  }

  async playBreak(onStart: () => void): Promise<void> {
    await this.show("interstitial", onStart);
  }

  async commercialBreak(onStart: () => void): Promise<void> {
    await this.show("interstitial", onStart);
  }

  async rewardedBreak(onStart: () => void): Promise<boolean> {
    return this.show("rewarded", onStart);
  }

  /** Route an SDK event, as `GD_OPTIONS.onEvent` does. Public for tests. */
  handle(name: string): void {
    switch (name) {
      case "SDK_READY":
        this.ready = true;
        this.onReady?.();
        break;
      case "SDK_ERROR":
        this.onReady?.();
        break;
      case "SDK_GAME_PAUSE":
        this.current?.onStart();
        break;
      case "SDK_GAME_START":
        this.current?.resumed();
        break;
      case "SDK_REWARDED_WATCH_COMPLETE":
        if (this.current) this.current.rewarded = true;
        break;
    }
  }

  /** Resolves true if a rewarded ad was watched to the end. */
  private async show(type: "interstitial" | "rewarded", onStart: () => void): Promise<boolean> {
    const sdk = window.gdsdk;
    if (!this.ready || typeof sdk?.showAd !== "function") return false;

    let started = false;
    let resume!: () => void;
    const resumed = new Promise<void>((r) => (resume = r));
    const ad: CurrentAd = {
      onStart: () => {
        started = true;
        onStart();
      },
      resumed: () => resume(),
      rewarded: false,
    };
    this.current = ad;
    try {
      await sdk.showAd(type);
    } catch {
      // No fill, too soon, or blocked: carry on without an ad.
    }
    // If the ad started, wait for the SDK to hand control back.
    if (started) await Promise.race([resumed, timeout(RESUME_TIMEOUT_MS, undefined)]);
    this.current = null;
    return type === "rewarded" && ad.rewarded;
  }
}
