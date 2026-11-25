import type { SafeStorage } from "./storage";

/**
 * Gameplay analytics: where do players stop?
 *
 * Only gameplay facts are recorded (level, result, time, attempts). No names,
 * IDs, IP-derived data or anything else that identifies a player, so no
 * consent banner is needed and portal rules aren't broken. Check each
 * portal's rules before adding any third-party sink.
 */
export interface GameEvent {
  name: string;
  /** Seconds since this session started. */
  t: number;
  props?: Record<string, string | number | boolean>;
}

/** Somewhere events go. Must never throw into the game. */
export interface AnalyticsSink {
  send(event: GameEvent, game: string, session: string): void;
}

/** Per-level counts. Lets you read the drop-off funnel from your own playtests. */
export interface LevelStats {
  starts: number;
  completes: number;
  fails: number;
  /** Total seconds spent in this level across all attempts. */
  seconds: number;
}

export interface Summary {
  sessions: number;
  levels: Record<string, LevelStats>;
}

export class Analytics {
  private readonly session = Math.random().toString(36).slice(2, 10);
  private readonly started = now();
  private levelStartedAt = new Map<string, number>();
  private readonly summary: Summary;

  constructor(
    private readonly game: string,
    private readonly sinks: AnalyticsSink[] = [],
    private readonly storage?: SafeStorage,
  ) {
    this.summary = cleanSummary(storage?.get<unknown>("analytics", null));
    this.summary.sessions++;
    this.save();
    this.track("session_start");
  }

  track(name: string, props?: GameEvent["props"]): void {
    const event: GameEvent = { name, t: round((now() - this.started) / 1000), ...(props ? { props } : {}) };
    for (const sink of this.sinks) {
      try {
        sink.send(event, this.game, this.session);
      } catch {
        // Analytics must never break the game.
      }
    }
  }

  levelStart(level: string | number, props?: GameEvent["props"]): void {
    const id = String(level);
    this.levelStartedAt.set(id, now());
    this.stats(id).starts++;
    this.save();
    this.track("level_start", { level: id, ...props });
  }

  levelComplete(level: string | number, props?: GameEvent["props"]): void {
    this.levelEnd(String(level), "completes", "level_complete", props);
  }

  levelFail(level: string | number, props?: GameEvent["props"]): void {
    this.levelEnd(String(level), "fails", "level_fail", props);
  }

  /** Funnel so far: per level, how many starts, clears and fails. */
  getSummary(): Summary {
    return structuredClone(this.summary);
  }

  /**
   * Table for the browser console: `window.__analytics()` in dev builds.
   * `clearRate` is clears per start; a sudden drop marks a level that's too hard
   * or unclear.
   */
  funnel(): Array<{ level: string; starts: number; completes: number; fails: number; clearRate: string; avgSeconds: number }> {
    return Object.entries(this.summary.levels)
      .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))
      .map(([level, s]) => ({
        level,
        starts: s.starts,
        completes: s.completes,
        fails: s.fails,
        clearRate: s.starts ? `${Math.round((100 * s.completes) / s.starts)}%` : "-",
        avgSeconds: s.starts ? round(s.seconds / s.starts) : 0,
      }));
  }

  private levelEnd(id: string, field: "completes" | "fails", name: string, props?: GameEvent["props"]): void {
    const startedAt = this.levelStartedAt.get(id);
    const seconds = startedAt === undefined ? 0 : (now() - startedAt) / 1000;
    this.levelStartedAt.delete(id);
    const s = this.stats(id);
    s[field]++;
    s.seconds += seconds;
    this.save();
    this.track(name, { level: id, seconds: round(seconds), ...props });
  }

  private stats(id: string): LevelStats {
    return (this.summary.levels[id] ??= { starts: 0, completes: 0, fails: 0, seconds: 0 });
  }

  private save(): void {
    this.storage?.set("analytics", this.summary);
  }
}

/** Logs every event to the console. For dev builds. */
export const consoleSink: AnalyticsSink = {
  send: (event) => console.debug("[analytics]", event.name, event.props ?? ""),
};

/**
 * Posts each event as JSON to your own endpoint (for example a free
 * Cloudflare Worker or Supabase function that appends rows). Uses
 * `sendBeacon` so events still arrive when the tab closes.
 */
export function beaconSink(url: string): AnalyticsSink {
  return {
    send(event, game, session) {
      const body = JSON.stringify({ game, session, ...event });
      if (typeof navigator !== "undefined" && navigator.sendBeacon) {
        navigator.sendBeacon(url, new Blob([body], { type: "application/json" }));
      } else if (typeof fetch !== "undefined") {
        void fetch(url, { method: "POST", body, keepalive: true }).catch(() => {});
      }
    },
  };
}

/** Saved analytics can be missing or corrupt; always return a usable summary. */
function cleanSummary(saved: unknown): Summary {
  const s = saved as Partial<Summary> | null;
  const levels = s && typeof s.levels === "object" && s.levels !== null && !Array.isArray(s.levels) ? s.levels : {};
  const sessions = s && typeof s.sessions === "number" && Number.isFinite(s.sessions) ? s.sessions : 0;
  return { sessions, levels };
}

function now(): number {
  return typeof performance !== "undefined" ? performance.now() : Date.now();
}

function round(n: number): number {
  return Math.round(n * 10) / 10;
}
