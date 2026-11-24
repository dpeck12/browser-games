import type { PortalDriver } from "./guarded";

/**
 * Poki SDK driver. API per Poki's HTML5 SDK guide
 * (https://developers.poki.com/guide/sdk-html5).
 *
 * The SDK script is the one external resource Poki allows. It is injected at
 * runtime only for Poki builds, so local and other-portal builds stay free of it.
 */
const POKI_SDK_URL = "https://game-cdn.poki.com/scripts/v2/poki-sdk.js";

interface PokiSDK {
  init(): Promise<void>;
  gameLoadingFinished(): void;
  gameplayStart(): void;
  gameplayStop(): void;
  commercialBreak(onStart?: () => void): Promise<void>;
  rewardedBreak(onStart?: () => void): Promise<boolean>;
}

declare global {
  interface Window {
    PokiSDK?: PokiSDK;
  }
}

export class PokiDriver implements PortalDriver {
  readonly name = "poki";

  async init(): Promise<void> {
    if (!window.PokiSDK) await loadScript(POKI_SDK_URL);
    // Poki: continue the game whether init resolves or rejects.
    await this.sdk()
      ?.init()
      .catch(() => undefined);
  }

  loadingFinished(): void {
    this.sdk()?.gameLoadingFinished();
  }

  gameplayStart(): void {
    this.sdk()?.gameplayStart();
  }

  gameplayStop(): void {
    this.sdk()?.gameplayStop();
  }

  async commercialBreak(onStart: () => void): Promise<void> {
    await this.sdk()?.commercialBreak(onStart);
  }

  async rewardedBreak(onStart: () => void): Promise<boolean> {
    return (await this.sdk()?.rewardedBreak(onStart)) ?? false;
  }

  private sdk(): PokiSDK | undefined {
    return window.PokiSDK;
  }
}

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const el = document.createElement("script");
    el.src = src;
    el.async = true;
    el.onload = () => resolve();
    el.onerror = () => reject(new Error(`Failed to load ${src}`));
    document.head.appendChild(el);
  });
}
