import type { AdHooks, Portal } from "./types";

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
  init(): Promise<void>;
  loadingFinished(): void;
  gameplayStart(): void;
  gameplayStop(): void;
  commercialBreak(onStart: () => void): Promise<void>;
  rewardedBreak(onStart: () => void): Promise<boolean>;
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

  async init(): Promise<void> {
    try {
      await this.driver.init();
    } catch (err) {
      console.warn(`[portal:${this.driver.name}] init failed, continuing without SDK`, err);
    }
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
    if (this.adRunning) return;
    this.gameplayStop();
    this.adRunning = true;
    let started = false;
    try {
      await this.driver.commercialBreak(() => {
        started = true;
        this.hooks.onAdStart();
      });
    } catch {
      // A failed ad must never block the game.
    } finally {
      this.adRunning = false;
      if (started) this.hooks.onAdEnd();
    }
  }

  async rewardedBreak(): Promise<boolean> {
    if (this.adRunning) return false;
    this.gameplayStop();
    this.adRunning = true;
    let started = false;
    try {
      return await this.driver.rewardedBreak(() => {
        started = true;
        this.hooks.onAdStart();
      });
    } catch {
      return false;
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
