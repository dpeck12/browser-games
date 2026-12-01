/**
 * What a game needs from a web game portal. Games only ever talk to this
 * interface, so the same build logic works on Poki, CrazyGames or locally.
 */
export interface Portal {
  readonly name: string;
  /**
   * False where the build shows no ads (itch.io). Rewards are then granted
   * without an ad, so reward buttons should drop the video icon and wording.
   */
  readonly hasAds: boolean;
  /** Load and initialise the portal SDK. Never rejects: games must run even if it fails. */
  init(): Promise<void>;
  /** Loading screen finished; the player can now act. */
  loadingFinished(): void;
  /**
   * The player tapped Play on the title screen. Shows a pre-roll ad where the
   * portal requires one (GameDistribution) and does nothing elsewhere. Call it
   * from the tap itself. Resolves true if an ad really started (the player then
   * needs a fresh tap before play), false if none ran (start straight away).
   */
  playBreak(): Promise<boolean>;
  /**
   * Where saves should go, if the portal has its own save module (CrazyGames
   * requires it). `undefined` means use the default. Valid after `init()`.
   */
  saveBackend(): SaveBackend | null | undefined;
  /** Player is actively playing (first input of a level, unpause). */
  gameplayStart(): void;
  /** Player stopped playing (level end, game over, pause, menu). */
  gameplayStop(): void;
  /**
   * Natural break before returning to gameplay. May or may not show an ad.
   * Resolves when the game may continue: true if an ad really started, else false.
   */
  commercialBreak(): Promise<boolean>;
  /**
   * Opt-in ad for a reward. Resolves true only if the reward should be given.
   * Always tell the player beforehand that an ad will play.
   */
  rewardedBreak(): Promise<boolean>;
  /**
   * True when this build shows a leaderboard the game can read and write (Playgama's Bridge SaaS board).
   * False everywhere else: the game then draws no leaderboard UI. Valid after `init()`.
   */
  leaderboardSupported?(): boolean;
  /** Send the player's score for a leaderboard id. Fire and forget: failures are swallowed, never thrown. */
  submitScore?(id: string, score: number): void;
  /** The top entries of a leaderboard, or null if there is no answer (no support, SDK error, timeout). Never rejects. */
  leaderboardEntries?(id: string): Promise<LeaderboardEntry[] | null>;
}

/** One row of a leaderboard, already cleaned by the driver (name cut, numbers whole). */
export interface LeaderboardEntry {
  rank: number;
  name: string;
  score: number;
}

/** Same shape as `@bg/core`'s SaveBackend: the part of Web Storage saves need. */
export type SaveBackend = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** Hooks the game provides so ads can pause and mute it. */
export interface AdHooks {
  onAdStart(): void;
  onAdEnd(): void;
  /**
   * The portal's own mute setting changed (CrazyGames' `muteAudio`). It
   * overrides the game's sound toggle. Called once after init with the
   * current value, where the portal has such a setting.
   */
  onPortalMute?(muted: boolean): void;
}
