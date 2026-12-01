import type { PortalDriver } from "./guarded";

/**
 * Hosts that serve a game's files as they are and bring no SDK, no ads and no save module (Fifth Door, Rosebud; #307).
 * Same behaviour as the itch.io build: nothing to load, so a game runs even where the host blocks scripts, and rewards are
 * granted straight away so the bonus buttons work without a video (games check `portal.hasAds` to drop the video icon and
 * the "watch an ad" wording). The name is the portal id from `VITE_PORTAL`, so the build, the zip and the docs line up.
 */
export class StaticHostDriver implements PortalDriver {
  readonly hasAds = false;

  constructor(readonly name: string) {}

  async init(): Promise<void> {}
  loadingFinished(): void {}
  gameplayStart(): void {}
  gameplayStop(): void {}
  async commercialBreak(): Promise<void> {}

  async rewardedBreak(): Promise<boolean> {
    return true;
  }
}
