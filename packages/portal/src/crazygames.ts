import type { PortalDriver } from "./guarded";
import { loadScript } from "./script";
import type { SaveBackend } from "./types";

/**
 * CrazyGames HTML5 SDK v3 driver. API per https://docs.crazygames.com/sdk/intro/
 * (game: /sdk/game/, ads: /sdk/video-ads/, saves: /sdk/data/).
 *
 * - Off CrazyGames the SDK reports environment "disabled" and its methods
 *   throw, so every call is skipped unless the SDK is live or local.
 * - Ads: the game is paused and muted only once `adStarted` fires; rewards
 *   only on `adFinished`, never on `adError`. The SDK enforces a 3-minute
 *   cooldown between ads (error `adCooldown`), which just skips the ad.
 * - Saves go through `SDK.data` (a Full Launch requirement), which has the
 *   same API as localStorage.
 */
const CRAZYGAMES_SDK_URL = "https://sdk.crazygames.com/crazygames-sdk-v3.js";

interface AdCallbacks {
  adStarted(): void;
  adFinished(): void;
  adError(error: { code: string; message: string }): void;
}

export interface CrazyGamesSDK {
  init(): Promise<void>;
  environment: "local" | "crazygames" | "disabled";
  game: {
    loadingStart(): void;
    loadingStop(): void;
    gameplayStart(): void;
    gameplayStop(): void;
    happytime(): void;
    settings: { muteAudio: boolean };
    addSettingsChangeListener(fn: (settings: { muteAudio: boolean }) => void): void;
  };
  ad: { requestAd(type: "midgame" | "rewarded", callbacks: AdCallbacks): void };
  data: SaveBackend;
}

declare global {
  interface Window {
    CrazyGames?: { SDK: CrazyGamesSDK };
  }
}

export class CrazyGamesDriver implements PortalDriver {
  readonly name = "crazygames";
  readonly hasAds = true;
  private live = false;

  async init(): Promise<void> {
    if (!window.CrazyGames) await loadScript(CRAZYGAMES_SDK_URL, "crazygames-sdk");
    const sdk = window.CrazyGames?.SDK;
    if (!sdk) return;
    await sdk.init();
    this.live = sdk.environment !== "disabled";
    if (this.live) sdk.game.loadingStart();
  }

  loadingFinished(): void {
    this.sdk()?.game.loadingStop();
  }

  gameplayStart(): void {
    this.sdk()?.game.gameplayStart();
  }

  gameplayStop(): void {
    this.sdk()?.game.gameplayStop();
  }

  async commercialBreak(onStart: () => void): Promise<void> {
    await this.requestAd("midgame", onStart);
  }

  async rewardedBreak(onStart: () => void): Promise<boolean> {
    return this.requestAd("rewarded", onStart);
  }

  saveBackend(): SaveBackend | undefined {
    return this.sdk()?.data;
  }

  watchMute(listener: (muted: boolean) => void): void {
    const sdk = this.sdk();
    if (!sdk) return;
    listener(sdk.game.settings.muteAudio);
    sdk.game.addSettingsChangeListener((s) => listener(s.muteAudio));
  }

  /** Resolves true only if the ad played to the end. */
  private requestAd(type: "midgame" | "rewarded", onStart: () => void): Promise<boolean> {
    const sdk = this.sdk();
    if (!sdk) return Promise.resolve(false);
    return new Promise((resolve) => {
      sdk.ad.requestAd(type, {
        adStarted: onStart,
        adFinished: () => resolve(true),
        adError: () => resolve(false),
      });
    });
  }

  private sdk(): CrazyGamesSDK | undefined {
    return this.live ? window.CrazyGames?.SDK : undefined;
  }
}
