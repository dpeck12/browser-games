/**
 * What a game needs from a web game portal. Games only ever talk to this
 * interface, so the same build logic works on Poki, CrazyGames or locally.
 */
export interface Portal {
  readonly name: string;
  /** Load and initialise the portal SDK. Never rejects: games must run even if it fails. */
  init(): Promise<void>;
  /** Loading screen finished; the player can now act. */
  loadingFinished(): void;
  /** Player is actively playing (first input of a level, unpause). */
  gameplayStart(): void;
  /** Player stopped playing (level end, game over, pause, menu). */
  gameplayStop(): void;
  /**
   * Natural break before returning to gameplay. May or may not show an ad.
   * Resolves when the game may continue.
   */
  commercialBreak(): Promise<void>;
  /**
   * Opt-in ad for a reward. Resolves true only if the reward should be given.
   * Always tell the player beforehand that an ad will play.
   */
  rewardedBreak(): Promise<boolean>;
}

/** Hooks the game provides so ads can pause and mute it. */
export interface AdHooks {
  onAdStart(): void;
  onAdEnd(): void;
}
