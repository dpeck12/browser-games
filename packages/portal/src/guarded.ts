import type { AdHooks, Portal, SaveBackend } from "./types";

/**
 * Low-level SDK calls a concrete portal implements. `GuardedPortal` wraps
 * them with the rules portals check in QA, so individual games can't break them:
 *
 * - gameplayStart / gameplayStop never fire twice in a row.
 * - gameplay is stopped before any ad and not restarted by the ad itself.
 * - no ad can start while another is running.
 * - the game is paused and muted for the length of every ad.
 */
export interface PortalDriver {
  readonly name: string;
  /** False when this build never shows ads. */
  readonly hasAds: boolean;
  init(): Promise<void>;
  loadingFinished(): void;
  gameplayStart(): void;
  gameplayStop(): void;
  commercialBreak(onStart: () => void): Promise<void>;
  rewardedBreak(onStart: () => void): Promise<boolean>;
  /** Pre-roll on the Play tap, for portals that require one. Omit otherwise. */
  playBreak?(onStart: () => void): Promise<void>;
  /** The portal's save module, if it has one. */
  saveBackend?(): SaveBackend | null | undefined;
  /** Subscribe to the portal's mute setting, if it has one. */
  watchMute?(listener: (muted: boolean) => void): void;
}

export class GuardedPortal implements Portal {
  private playing = false;
  private adRunning = false;
  private loaded = false;

  constructor(
    private readonly driver: PortalDriver,
    private readonly hooks: AdHooks,
  ) {}

  get name(): string {
    return this.driver.name;
  }

  get isPlaying(): boolean {
    return this.playing;
  }

  get hasAds(): boolean {
    return this.driver.hasAds;
  }

  async init(): Promise<void> {
    try {
      await this.driver.init();
    } catch (err) {
      console.warn(`[portal:${this.driver.name}] init failed, continuing without SDK`, err);
    }
    const onMute = this.hooks.onPortalMute;
    if (onMute && this.driver.watchMute) this.safe(() => this.driver.watchMute!(onMute));
  }

  saveBackend(): SaveBackend | null | undefined {
    try {
      return this.driver.saveBackend?.();
    } catch (err) {
      console.warn(`[portal:${this.driver.name}] save backend unavailable, using default`, err);
      return undefined;
    }
  }

  async playBreak(): Promise<void> {
    const driver = this.driver;
    if (!driver.playBreak) return;
    await this.runAd((onStart) => driver.playBreak!(onStart), undefined);
  }

  loadingFinished(): void {
    if (this.loaded) return;
    this.loaded = true;
    this.safe(() => this.driver.loadingFinished());
  }

  gameplayStart(): void {
    if (this.playing || this.adRunning) return;
    this.playing = true;
    this.safe(() => this.driver.gameplayStart());
  }

  gameplayStop(): void {
    if (!this.playing) return;
    this.playing = false;
    this.safe(() => this.driver.gameplayStop());
  }

  async commercialBreak(): Promise<void> {
    await this.runAd((onStart) => this.driver.commercialBreak(onStart), undefined);
  }

  async rewardedBreak(): Promise<boolean> {
    return (await this.runAd((onStart) => this.driver.rewardedBreak(onStart), false)) ?? false;
  }

  /**
   * Every ad goes through here: gameplay stopped first, one ad at a time,
   * game paused and muted only once the ad really starts, and a failed ad
   * never blocks the game. Returns `busy` if another ad is running.
   */
  private async runAd<T>(show: (onStart: () => void) => Promise<T>, busy: T): Promise<T | undefined> {
    if (this.adRunning) return busy;
    this.gameplayStop();
    this.adRunning = true;
    let started = false;
    try {
      return await show(() => {
        if (started) return;
        started = true;
        this.hooks.onAdStart();
      });
    } catch {
      return undefined;
    } finally {
      this.adRunning = false;
      if (started) this.hooks.onAdEnd();
    }
  }

  private safe(fn: () => void): void {
    try {
      fn();
    } catch (err) {
      console.warn(`[portal:${this.driver.name}]`, err);
    }
  }
}
