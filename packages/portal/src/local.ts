import type { PortalDriver } from "./guarded";

/**
 * Development stand-in for a portal SDK. Logs every event and simulates ads
 * with a short delay, so ad flow and pause/mute can be tested locally.
 */
export class LocalDriver implements PortalDriver {
  readonly name = "local";
  readonly hasAds = true;

  constructor(
    private readonly adMs = 800,
    private readonly log: (msg: string) => void = (m) => console.info(`[portal:local] ${m}`),
  ) {}

  async init(): Promise<void> {
    this.log("init");
  }

  loadingFinished(): void {
    this.log("loadingFinished");
  }

  gameplayStart(): void {
    this.log("gameplayStart");
  }

  gameplayStop(): void {
    this.log("gameplayStop");
  }

  async commercialBreak(onStart: () => void): Promise<void> {
    this.log("commercialBreak");
    onStart();
    await delay(this.adMs);
  }

  async rewardedBreak(onStart: () => void): Promise<boolean> {
    this.log("rewardedBreak");
    onStart();
    await delay(this.adMs);
    return true;
  }
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
