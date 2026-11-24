import type { PortalDriver } from "./guarded";

/**
 * itch.io builds: no SDK and no ads. itch.io allows ads but discourages them
 * (https://itch.io/docs/creators/quality-guidelines), and income there comes
 * from pay-what-you-want, not ads. Rewards are granted straight away, so the
 * same bonus buttons work without a video; games check `portal.hasAds` to drop
 * the video icon and "watch an ad" wording.
 */
export class ItchDriver implements PortalDriver {
  readonly name = "itch";
  readonly hasAds = false;

  async init(): Promise<void> {}
  loadingFinished(): void {}
  gameplayStart(): void {}
  gameplayStop(): void {}
  async commercialBreak(): Promise<void> {}

  async rewardedBreak(): Promise<boolean> {
    return true;
  }
}
