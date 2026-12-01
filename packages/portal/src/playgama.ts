import type { PortalDriver } from "./guarded";
import { withTimeout } from "./script";
import type { LeaderboardEntry, SaveBackend } from "./types";

/**
 * Playgama Bridge SDK driver. API per https://wiki.playgama.com/playgama/bridge-sdk
 * (api.md required steps, platform.md, advertisement/interstitial.md and rewarded.md, storage.md).
 *
 * - The Bridge script is not loaded from here. Playgama requires it to be the first, non-async script in
 *   `<head>` and not added from code, so the Vite `playgamaPlugin` puts the tag in index.html and ships
 *   `playgama-bridge-config.json` next to it. This driver only uses `window.bridge`.
 * - `localStorage` is prohibited. Saves go through `bridge.storage` (async) via a write-through cache, so the
 *   game's synchronous save code keeps working. Everything is kept in one key.
 * - Ads are state-event based: there is no awaitable ad call. An ad is over on `closed` or `failed`; a rewarded
 *   ad is granted only on `rewarded` (never on `closed`).
 * - The platform mutes and pauses us through events (`AUDIO_STATE_CHANGED`, `PAUSE_STATE_CHANGED`).
 * - Esc must not be used on this portal (rule 1.5.2); games turn it off themselves.
 */

/** One key holds the whole save map as JSON. */
export const PLAYGAMA_STORAGE_KEY = "bg_save";
/** How long to wait for an ad to open before treating the break as "no ad". The Bridge decides timing. */
export const AD_START_GRACE_MS = 4_000;
/** Longest wait for the storage read at start, so a slow platform never blocks the game. */
const STORAGE_TIMEOUT_MS = 3_000;
/** Writes are batched so a burst of saves is one call. */
const FLUSH_DELAY_MS = 500;

export type PlaygamaAdState = "loading" | "opened" | "closed" | "rewarded" | "failed";

/** The part of `window.bridge` this driver uses. */
export interface PlaygamaBridge {
  initialize(): Promise<unknown>;
  EVENT_NAME: {
    PAUSE_STATE_CHANGED: string;
    AUDIO_STATE_CHANGED: string;
    INTERSTITIAL_STATE_CHANGED: string;
    REWARDED_STATE_CHANGED: string;
  };
  platform: {
    isAudioEnabled: boolean;
    isPaused?: boolean;
    sendMessage(message: string): void;
    on(event: string, listener: (value: never) => void): void;
  };
  advertisement: {
    isInterstitialSupported: boolean;
    isRewardedSupported: boolean;
    showInterstitial(placement?: string): void;
    showRewarded(placement?: string): void;
    on(event: string, listener: (state: PlaygamaAdState) => void): void;
  };
  storage: {
    get(keys: string[]): Promise<unknown>;
    set(keys: string[], values: unknown[]): Promise<unknown>;
  };
  /**
   * Leaderboards (bridge-sdk/api/leaderboards.md). `type` is "not_available", "in_game", "native" or "native_popup";
   * a Bridge SaaS leaderboard enabled for the platform in the config works as "in_game". Absent on old Bridge builds.
   */
  leaderboards?: {
    type: string;
    setScore(id: string, score: number): Promise<unknown>;
    getEntries(id: string): Promise<unknown>;
  };
}

/** Rows a leaderboard list shows, and the longest player name kept. */
export const LEADERBOARD_ROWS = 10;
export const LEADERBOARD_NAME_MAX = 16;

/**
 * Turns whatever `getEntries` resolved into clean rows: objects with a finite score, a rank (the position
 * when missing), a name cut to 16 characters ("Player" when missing). Anything else is dropped, never thrown.
 */
export function normaliseEntries(raw: unknown): LeaderboardEntry[] {
  if (!Array.isArray(raw)) return [];
  const rows: LeaderboardEntry[] = [];
  raw.forEach((item: unknown, i) => {
    if (!item || typeof item !== "object") return;
    const e = item as Record<string, unknown>;
    const score = Number(e.score);
    if (!Number.isFinite(score)) return;
    const rank = Number(e.rank);
    const name = typeof e.name === "string" ? e.name.trim().slice(0, LEADERBOARD_NAME_MAX) : "";
    rows.push({ rank: Number.isFinite(rank) && rank > 0 ? Math.floor(rank) : i + 1, name: name || "Player", score: Math.floor(score) });
  });
  return rows.slice(0, LEADERBOARD_ROWS);
}

declare global {
  interface Window {
    bridge?: PlaygamaBridge;
  }
}

/** Sync Web Storage surface over an in-memory map, flushed to Bridge storage in the background. */
export class WriteThroughStore implements SaveBackend {
  private readonly data = new Map<string, string>();
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(private readonly write: (json: string) => void) {}

  /** Replace the contents, e.g. with what Bridge storage returned at start. */
  load(json: unknown): void {
    this.data.clear();
    if (typeof json !== "string") return;
    try {
      const parsed = JSON.parse(json) as unknown;
      if (parsed && typeof parsed === "object") {
        for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
          if (typeof v === "string") this.data.set(k, v);
        }
      }
    } catch {
      // Unreadable save: start fresh rather than crash.
    }
  }

  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.data.set(key, String(value));
    this.schedule();
  }

  removeItem(key: string): void {
    this.data.delete(key);
    this.schedule();
  }

  /** Write now (call when play stops or the page hides). */
  flush(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.write(JSON.stringify(Object.fromEntries(this.data)));
  }

  private schedule(): void {
    if (this.timer) return;
    this.timer = setTimeout(() => this.flush(), FLUSH_DELAY_MS);
  }
}

interface AdWatch {
  kind: "interstitial" | "rewarded";
  on(state: PlaygamaAdState): void;
}

export class PlaygamaDriver implements PortalDriver {
  readonly name = "playgama";
  readonly hasAds = true;
  private bridge: PlaygamaBridge | null = null;
  private store: WriteThroughStore | null = null;
  /** The break in progress, if any. Bridge events are routed to it. */
  private watch: AdWatch | null = null;

  async init(): Promise<void> {
    const bridge = window.bridge;
    if (!bridge) return; // not on Playgama (or the script failed): the game runs without it
    await bridge.initialize();
    this.bridge = bridge;

    const ev = bridge.EVENT_NAME;
    bridge.advertisement.on(ev.INTERSTITIAL_STATE_CHANGED, (s) => {
      if (this.watch?.kind === "interstitial") this.watch.on(s);
    });
    bridge.advertisement.on(ev.REWARDED_STATE_CHANGED, (s) => {
      if (this.watch?.kind === "rewarded") this.watch.on(s);
    });

    const store = new WriteThroughStore((json) => {
      bridge.storage.set([PLAYGAMA_STORAGE_KEY], [json]).catch(() => {});
    });
    try {
      const got = await withTimeout(bridge.storage.get([PLAYGAMA_STORAGE_KEY]), STORAGE_TIMEOUT_MS, null);
      store.load(Array.isArray(got) ? got[0] : got);
    } catch (error) {
      console.warn("[portal:playgama] could not read saved data; starting fresh", error);
    }
    this.store = store;
  }

  /** Only an "in_game" leaderboard can be written and read by us; native ones draw their own UI or none. */
  leaderboardSupported(): boolean {
    return this.bridge?.leaderboards?.type === "in_game";
  }

  async submitScore(id: string, score: number): Promise<void> {
    const lb = this.bridge?.leaderboards;
    if (lb?.type !== "in_game" || !Number.isFinite(score)) return;
    await lb.setScore(id, Math.floor(score));
  }

  async leaderboardEntries(id: string): Promise<LeaderboardEntry[]> {
    const lb = this.bridge?.leaderboards;
    if (lb?.type !== "in_game") return [];
    return normaliseEntries(await lb.getEntries(id));
  }

  /** `game_ready` is required, once the first playable frame is up and no loading screen shows. */
  loadingFinished(): void {
    this.bridge?.platform.sendMessage("game_ready");
  }

  gameplayStart(): void {
    this.bridge?.platform.sendMessage("level_started");
  }

  gameplayStop(): void {
    this.bridge?.platform.sendMessage("level_paused");
    this.store?.flush(); // a natural moment to persist progress
  }

  /** Bridge storage (write-through); `undefined` off Playgama so local runs keep using localStorage. */
  saveBackend(): SaveBackend | undefined {
    return this.store ?? undefined;
  }

  watchMute(listener: (muted: boolean) => void): void {
    const bridge = this.bridge;
    if (!bridge) return;
    listener(!bridge.platform.isAudioEnabled); // the initial value is not delivered as an event
    bridge.platform.on(bridge.EVENT_NAME.AUDIO_STATE_CHANGED, ((enabled: boolean) => listener(!enabled)) as (v: never) => void);
  }

  watchPause(listener: (paused: boolean) => void): void {
    const bridge = this.bridge;
    if (!bridge) return;
    bridge.platform.on(bridge.EVENT_NAME.PAUSE_STATE_CHANGED, ((paused: boolean) => listener(paused)) as (v: never) => void);
    if (bridge.platform.isPaused) listener(true);
  }

  /** At a natural pause. The Bridge decides whether and when an ad really shows. */
  async commercialBreak(onStart?: () => void): Promise<void> {
    const ad = this.bridge?.advertisement;
    if (!ad?.isInterstitialSupported) return;
    await this.runAd("interstitial", () => ad.showInterstitial(), onStart);
  }

  /** Opt-in reward: true only on the `rewarded` state. */
  async rewardedBreak(onStart?: () => void): Promise<boolean> {
    const ad = this.bridge?.advertisement;
    if (!ad?.isRewardedSupported) return false;
    return (await this.runAd("rewarded", () => ad.showRewarded(), onStart)) === "rewarded";
  }

  /**
   * Shows one ad and waits for its end. Resolves with the final state, or undefined if no ad opened within
   * the grace period. `onStart` fires on `opened`, which is when the game must pause and mute.
   */
  private runAd(
    kind: AdWatch["kind"],
    show: () => void,
    onStart?: () => void,
  ): Promise<"closed" | "rewarded" | "failed" | undefined> {
    return new Promise((resolve) => {
      let opened = false;
      let rewarded = false;
      let settled = false;
      const finish = (result: "closed" | "rewarded" | "failed" | undefined): void => {
        if (settled) return;
        settled = true;
        clearTimeout(grace);
        if (this.watch === handler) this.watch = null;
        resolve(result);
      };
      const grace = setTimeout(() => {
        if (!opened) finish(undefined);
      }, AD_START_GRACE_MS);
      const handler: AdWatch = {
        kind,
        on: (state) => {
          if (state === "opened") {
            if (opened) return;
            opened = true;
            clearTimeout(grace);
            onStart?.();
          } else if (state === "rewarded") {
            rewarded = true;
          } else if (state === "closed" || state === "failed") {
            finish(rewarded ? "rewarded" : state);
          }
        },
      };
      this.watch = handler;
      try {
        show();
      } catch {
        finish(undefined);
      }
    });
  }
}
