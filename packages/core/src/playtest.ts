/**
 * Playtest log (quality framework Stage 3). Opt-in with `?playtest=1` in the page address; nothing is recorded
 * or sent otherwise. It writes only on the player's own device: time to first input, each run's start and end,
 * and session length. No network, no personal data. The tester copies or downloads the JSON from a small panel
 * and `scripts/playtest-summary.mjs` turns a folder of those files into the Stage 3 pass lines.
 *
 * `?playtest=1&who=T3` labels the session (any short text, no names please).
 */

export interface PlaytestRun {
  /** Milliseconds since the page opened. */
  startMs: number;
  /** Null while the run is still going when the log was exported. */
  endMs: number | null;
  durationMs: number | null;
}

export interface PlaytestSummary {
  version: 1;
  gameId: string;
  /** Tester label from `&who=`, or "". */
  who: string;
  /** Wall-clock start, ISO text. */
  openedAt: string;
  viewport: { width: number; height: number } | null;
  /** First pointer or key press after the page opened, in ms; null if none. */
  firstInputMs: number | null;
  /** Milliseconds since the page opened at the moment of export. */
  sessionMs: number;
  /** Total time with a run in progress. */
  playMs: number;
  runCount: number;
  runs: PlaytestRun[];
}

export class PlaytestLog {
  private firstInputMs: number | null = null;
  private runs: PlaytestRun[] = [];
  private open: PlaytestRun | null = null;
  private readonly openedAt: string;

  constructor(
    readonly gameId: string,
    private readonly who = "",
    private readonly now: () => number = () => (typeof performance !== "undefined" ? performance.now() : Date.now()),
    private readonly viewport: () => { width: number; height: number } | null = () => (typeof window !== "undefined" ? { width: window.innerWidth, height: window.innerHeight } : null),
  ) {
    this.openedAt = new Date().toISOString();
  }

  /** A pointer or key press happened. Only the first counts. */
  input(): void {
    if (this.firstInputMs === null) this.firstInputMs = Math.round(this.now());
  }

  runStart(): void {
    if (this.open) return;
    this.open = { startMs: Math.round(this.now()), endMs: null, durationMs: null };
    this.runs.push(this.open);
  }

  runEnd(): void {
    if (!this.open) return;
    const end = Math.round(this.now());
    this.open.endMs = end;
    this.open.durationMs = end - this.open.startMs;
    this.open = null;
  }

  summary(): PlaytestSummary {
    const t = Math.round(this.now());
    const runs = this.runs.map((r) => ({ ...r }));
    const playMs = runs.reduce((sum, r) => sum + (r.durationMs ?? Math.max(0, t - r.startMs)), 0);
    return { version: 1, gameId: this.gameId, who: this.who, openedAt: this.openedAt, viewport: this.viewport(), firstInputMs: this.firstInputMs, sessionMs: t, playMs, runCount: runs.length, runs };
  }
}

/** True when the address has `?playtest` (any value). Pass a search string for tests. */
export function playtestEnabled(search: string = typeof location !== "undefined" ? location.search : ""): boolean {
  return new URLSearchParams(search).has("playtest");
}

/** Anything with a gameplay listener: `GuardedPortal` from `@bg/portal`. */
export interface GameplaySource {
  onGameplay(listener: (event: "start" | "stop") => void): void;
}

/**
 * Wire the log to a game: first input from the page, runs from the portal's gameplayStart/Stop (already
 * de-duplicated), and a small fixed panel with Copy and Download. Returns the log, or null when not enabled.
 * Call it from main.ts only on builds that may carry it (itch and local), so portal bundles drop it.
 */
export function attachPlaytest(gameId: string, portal: GameplaySource, search?: string): PlaytestLog | null {
  if (typeof window === "undefined" || !playtestEnabled(search)) return null;
  const who = new URLSearchParams(search ?? location.search).get("who") ?? "";
  const log = new PlaytestLog(gameId, who.slice(0, 24));
  const key = `bg-playtest:${gameId}`;
  const save = (): void => {
    try {
      localStorage.setItem(key, JSON.stringify(log.summary()));
    } catch {
      /* storage blocked: the panel still works from memory */
    }
  };
  const onInput = (): void => log.input();
  window.addEventListener("pointerdown", onInput, { capture: true });
  window.addEventListener("keydown", onInput, { capture: true });
  portal.onGameplay((e) => {
    if (e === "start") log.runStart();
    else log.runEnd();
    save();
  });
  window.addEventListener("pagehide", save);
  document.addEventListener("visibilitychange", () => document.hidden && save());
  // Exposed for automated tests and for reading the log from the console.
  (window as unknown as { __playtest?: () => PlaytestSummary }).__playtest = () => log.summary();
  mountPanel(log);
  return log;
}

function mountPanel(log: PlaytestLog): void {
  const panel = document.createElement("div");
  panel.id = "playtest-panel";
  panel.style.cssText = "position:fixed;left:8px;bottom:36px;z-index:2147483000;display:flex;gap:6px;align-items:center;font:12px system-ui,sans-serif;background:rgba(0,0,0,.7);color:#fff;padding:4px 6px;border-radius:6px";
  const label = document.createElement("span");
  label.textContent = "Playtest log";
  const mk = (text: string, on: () => void): HTMLButtonElement => {
    const b = document.createElement("button");
    b.textContent = text;
    b.style.cssText = "font:inherit;padding:2px 8px;border-radius:4px;border:0;cursor:pointer";
    b.addEventListener("click", (ev) => {
      ev.stopPropagation();
      on();
    });
    // The game listens on the window for presses: keep clicks on the panel from counting as play input.
    b.addEventListener("pointerdown", (ev) => ev.stopPropagation());
    return b;
  };
  const json = (): string => JSON.stringify(log.summary(), null, 2);
  const copy = mk("Copy", () => {
    void navigator.clipboard?.writeText(json()).then(
      () => (copy.textContent = "Copied"),
      () => (copy.textContent = "Copy failed: use Download"),
    );
    setTimeout(() => (copy.textContent = "Copy"), 1800);
  });
  const dl = mk("Download", () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([json()], { type: "application/json" }));
    a.download = `playtest-${log.gameId}-${Date.now()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
  panel.append(label, copy, dl);
  document.body.appendChild(panel);
}
