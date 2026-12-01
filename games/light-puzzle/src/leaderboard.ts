import { Button, bodyStyle, displayStyle, drawPanel, type GameTheme } from "@bg/core";
import type { LeaderboardEntry } from "@bg/portal";
import { Container, Graphics, Text } from "pixi.js";
import { LEADERBOARD_ID } from "./leaderboard-id";

export { LEADERBOARD_ID };

/** Rows in the list; the driver already cuts to this many and to 16-character names. */
export const ROWS = 10;
const ROW_TEXT = 32;
const ROW_STEP = 44;
const ROWS_TOP = 118;

/** What the list area shows. `rows` is never empty: an empty answer is its own state. */
export type BoardState = { kind: "loading" } | { kind: "empty" } | { kind: "error" } | { kind: "rows"; rows: LeaderboardEntry[] };

/** Turns an answer from the portal into a state: null (no answer) is an error, an empty list is "empty". */
export function stateFor(entries: LeaderboardEntry[] | null): BoardState {
  if (entries === null) return { kind: "error" };
  const rows = entries.slice(0, ROWS);
  return rows.length > 0 ? { kind: "rows", rows } : { kind: "empty" };
}

/** Message in the list area for the states that have no rows. */
export function statusText(state: BoardState): string {
  switch (state.kind) {
    case "loading":
      return "Loading…";
    case "empty":
      return "No scores yet.\nSolve a level!";
    case "error":
      return "Leaderboard unavailable\nright now";
    case "rows":
      return "";
  }
}

/** The two columns of one row: rank and name on the left, stars on the right. */
export function rowLabels(e: LeaderboardEntry): { left: string; right: string } {
  return { left: `${e.rank}.  ${e.name}`, right: String(e.score) };
}

/** The line under the list, from the local save, so it shows even when the list does not. */
export function ownLine(stars: number): string {
  return `You: ${stars} star${stars === 1 ? "" : "s"}`;
}

/**
 * The leaderboard panel over the select screen: a dim layer, a themed panel, up to 10 rows, the player's own
 * stars and a Close button. It only draws; the scene decides when to open it and where taps go. A late answer
 * after Close (or after a second open) is dropped by the request counter.
 */
export class LeaderboardPanel {
  readonly root = new Container();
  private readonly dim = new Graphics();
  private readonly panel = new Graphics();
  private readonly title: Text;
  private readonly left: Text[] = [];
  private readonly right: Text[] = [];
  private readonly status: Text;
  private readonly own: Text;
  private readonly close: Button;
  private request = 0;
  private state: BoardState = { kind: "loading" };

  constructor(theme: GameTheme) {
    const { colors } = theme;
    this.title = new Text({ text: "Total stars", style: displayStyle(theme, 44, { fill: colors.accent }) });
    this.title.anchor.set(0.5);
    this.status = new Text({ text: "", style: bodyStyle(theme, ROW_TEXT, { fill: colors.textMuted, align: "center" }) });
    this.status.anchor.set(0.5);
    this.own = new Text({ text: "", style: bodyStyle(theme, ROW_TEXT, { fill: colors.accent }) });
    this.own.anchor.set(0.5);
    this.close = new Button(theme, "Close", "primary", 260, 88);
    this.root.addChild(this.dim, this.panel, this.title, this.status, this.own);
    for (let i = 0; i < ROWS; i++) {
      const l = new Text({ text: "", style: bodyStyle(theme, ROW_TEXT, { fill: colors.text }) });
      const r = new Text({ text: "", style: bodyStyle(theme, ROW_TEXT, { fill: colors.text }) });
      r.anchor.set(1, 0);
      this.left.push(l);
      this.right.push(r);
      this.root.addChild(l, r);
    }
    this.root.addChild(this.close.root);
    this.root.visible = false;
  }

  get visible(): boolean {
    return this.root.visible;
  }

  /** Position everything for a view `w` wide and `h` tall (design px). Call from the scene's resize. */
  layout(theme: GameTheme, w: number, h: number): void {
    this.dim.clear().rect(0, 0, w, h).fill({ color: theme.colors.overlay, alpha: 0.75 });
    drawPanel(this.panel.clear(), theme, w / 2 - 400, 20, 800, 680);
    this.title.position.set(w / 2, 70);
    this.status.position.set(w / 2, ROWS_TOP + 150);
    this.own.position.set(w / 2, 568);
    this.close.place(w / 2, 650);
    this.left.forEach((t, i) => t.position.set(w / 2 - 340, ROWS_TOP + i * ROW_STEP));
    this.right.forEach((t, i) => t.position.set(w / 2 + 340, ROWS_TOP + i * ROW_STEP));
  }

  /** Open with the "Loading…" state and the player's own total; `fetch` resolves with the portal's answer. */
  show(ownStars: number, fetch: () => Promise<LeaderboardEntry[] | null>): void {
    const mine = ++this.request;
    this.own.text = ownLine(ownStars);
    this.apply({ kind: "loading" });
    this.root.visible = true;
    void fetch().then(
      (entries) => {
        if (mine === this.request && this.root.visible) this.apply(stateFor(entries));
      },
      () => {
        if (mine === this.request && this.root.visible) this.apply({ kind: "error" });
      },
    );
  }

  hide(): void {
    this.request++;
    this.root.visible = false;
  }

  /** True if the point is on the Close button. */
  closeContains(p: { x: number; y: number }): boolean {
    return this.close.contains(p);
  }

  /** What is on screen now (for tests and the test hook). */
  get current(): BoardState {
    return this.state;
  }

  private apply(state: BoardState): void {
    this.state = state;
    const rows = state.kind === "rows" ? state.rows : [];
    for (let i = 0; i < ROWS; i++) {
      const row = rows[i];
      const labels = row ? rowLabels(row) : { left: "", right: "" };
      this.left[i]!.text = labels.left;
      this.right[i]!.text = labels.right;
    }
    this.status.text = statusText(state);
  }
}
