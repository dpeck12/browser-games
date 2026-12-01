import { withTimeout } from "./script";
import type { AdHooks, LeaderboardEntry, Portal, SaveBackend } from "./types";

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
  /** Subscribe to the portal pausing and resuming the game (Playgama), if it does that. */
  watchPause?(listener: (paused: boolean) => void): void;
  /** True if the platform has a leaderboard this driver can read and write (see `Portal.leaderboardSupported`). */
  leaderboardSupported?(): boolean;
  /** Rejects on failure; `GuardedPortal` swallows that. */
  submitScore?(id: string, score: number): Promise<void>;
  /** Rejects on failure; `GuardedPortal` turns that into null. */
  leaderboardEntries?(id: string): Promise<LeaderboardEntry[]>;
}

/** Longest we wait for an SDK to initialise before playing without it. */
export const INIT_TIMEOUT_MS = 8_000;
/** Longest an ad can hold the game paused. A silent SDK must never block play. */
export const AD_TIMEOUT_MS = 120_000;
/** Longest the leaderboard list waits for an answer before the game shows "unavailable". */
export const LEADERBOARD_TIMEOUT_MS = 6_000;

export class GuardedPortal implements Portal {
  private playing = false;
  private adRunning = false;
  private loaded = false;
  private gameplayListener: ((event: "start" | "stop") => void) | null = null;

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
      const done = await withTimeout(this.driver.init().then(() => true), INIT_TIMEOUT_MS, false);
      if (!done) console.warn(`[portal:${this.driver.name}] init timed out, continuing without SDK`);
    } catch (err) {
      console.warn(`[portal:${this.driver.name}] init failed, continuing without SDK`, err);
    }
    const onMute = this.hooks.onPortalMute;
    if (onMute && this.driver.watchMute) this.safe(() => this.driver.watchMute!(onMute));
    if (this.driver.watchPause) this.safe(() => this.driver.watchPause!((paused) => this.onPlatformPause(paused)));
  }

  /**
   * The portal paused or resumed us (not an ad). Pause and mute like an ad does, unless an ad is already
   * holding the game, and give it back only if we were the one holding it.
   */
  private platformPaused = false;
  private onPlatformPause(paused: boolean): void {
    if (paused === this.platformPaused) return;
    this.platformPaused = paused;
    if (paused) {
      this.gameplayStop();
      if (!this.adRunning) this.safe(() => this.hooks.onAdStart());
    } else if (!this.adRunning) {
      this.safe(() => this.hooks.onAdEnd());
    }
  }

  saveBackend(): SaveBackend | null | undefined {
    try {
      return this.driver.saveBackend?.();
    } catch (err) {
      console.warn(`[portal:${this.driver.name}] save backend unavailable, using default`, err);
      return undefined;
    }
  }

  leaderboardSupported(): boolean {
    try {
      return this.driver.leaderboardSupported?.() === true;
    } catch (err) {
      console.warn(`[portal:${this.driver.name}] leaderboard check failed`, err);
      return false;
    }
  }

  submitScore(id: string, score: number): void {
    const send = this.driver.submitScore;
    if (!send || !this.leaderboardSupported()) return;
    try {
      send.call(this.driver, id, score).catch((err: unknown) => console.warn(`[portal:${this.driver.name}] score not sent`, err));
    } catch (err) {
      console.warn(`[portal:${this.driver.name}] score not sent`, err);
    }
  }

  async leaderboardEntries(id: string): Promise<LeaderboardEntry[] | null> {
    const read = this.driver.leaderboardEntries;
    if (!read || !this.leaderboardSupported()) return null;
    try {
      return await withTimeout<LeaderboardEntry[] | null>(read.call(this.driver, id), LEADERBOARD_TIMEOUT_MS, null);
    } catch (err) {
      console.warn(`[portal:${this.driver.name}] leaderboard not read`, err);
      return null;
    }
  }

  async playBreak(): Promise<boolean> {
    const driver = this.driver;
    if (!driver.playBreak) return false;
    return this.runShown((onStart) => driver.playBreak!(onStart));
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
    this.safe(() => this.gameplayListener?.("start"));
  }

  gameplayStop(): void {
    if (!this.playing) return;
    this.playing = false;
    this.safe(() => this.driver.gameplayStop());
    this.safe(() => this.gameplayListener?.("stop"));
  }

  /**
   * Listen to the de-duplicated gameplay start and stop events (one pair per run). For the opt-in playtest log;
   * a listener that throws never reaches the game.
   */
  onGameplay(listener: (event: "start" | "stop") => void): void {
    this.gameplayListener = listener;
  }

  async commercialBreak(): Promise<boolean> {
    return this.runShown((onStart) => this.driver.commercialBreak(onStart));
  }

  async rewardedBreak(): Promise<boolean> {
    return (await this.runAd((onStart) => this.driver.rewardedBreak(onStart), false)) ?? false;
  }

  /** Runs a break and reports whether an ad really started (the SDK called onStart). */
  private async runShown(show: (onStart: () => void) => Promise<void>): Promise<boolean> {
    let shown = false;
    await this.runAd((onStart) => show(() => {
      shown = true;
      onStart();
    }), undefined);
    return shown;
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
    let ended = false;
    const end = () => {
      if (ended) return;
      ended = true;
      this.adRunning = false;
      if (started) this.safe(() => this.hooks.onAdEnd());
    };
    try {
      // If the SDK never answers, give the game back after AD_TIMEOUT_MS.
      return await withTimeout<T | undefined>(
        show(() => {
          if (started || ended) return;
          started = true;
          this.safe(() => this.hooks.onAdStart());
        }),
        AD_TIMEOUT_MS,
        undefined,
      );
    } catch {
      return undefined;
    } finally {
      end();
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
