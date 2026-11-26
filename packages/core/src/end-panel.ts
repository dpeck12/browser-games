import { Container, Graphics, Text } from "pixi.js";
import { Button, bodyStyle, type GameTheme } from "./theme";

/**
 * The extras every end-of-run screen should carry (quality framework lines 5 and 6: one-more-go pull and
 * visible progress): a bar showing how close the player is to the next thing they want, and, on itch.io
 * only, "Rate this game" and "More games" links.
 *
 * The game keeps its own title, result lines and one-tap Retry button; it adds this panel below them:
 *   const end = new EndPanel(theme);                         // field
 *   overlay.addChild(end.root);                              // build
 *   end.show(goal, links);                                   // when the end screen appears (null goal hides the bar)
 *   const bottom = end.place(w / 2, y);                      // after the result text; returns the panel's bottom edge
 *   if (input.pointerPressed) { const l = end.linkAt(p); if (l) openLink(l); }   // treat as a button press
 *   end.hide();                                              // when leaving the screen
 *
 * Links: pass them only on itch builds, gated by `import.meta.env.VITE_PORTAL === "itch"` at the call site so
 * Vite drops the branch (and the itch.io address with it) from every other portal's bundle. CrazyGames and
 * others forbid cross-promotion.
 */

export interface EndGoal {
  /** What the player is working towards, e.g. "Next: Comet trail". */
  label: string;
  /** How far along, 0 to 1. Clamped. */
  fraction: number;
}

export interface EndLink {
  label: string;
  url: string;
}

/** have / need as a 0..1 fraction. A need of 0 or less counts as done. Never NaN. */
export function goalFraction(have: number, need: number): number {
  if (!(need > 0)) return 1;
  if (!(have > 0)) return 0;
  return Math.min(1, have / need);
}

/** Where the itch.io pages live. */
export const ITCH_OWNER = "dpeck12";

/** "Rate this game" and "More games" for one game's itch.io page. Call only inside an itch-only branch. */
export function itchLinks(slug: string, owner: string = ITCH_OWNER): EndLink[] {
  const page = `https://${owner}.itch.io`;
  return [
    { label: "Rate this game", url: `${page}/${slug}/rate?source=game` },
    { label: "More games", url: `${page}/` },
  ];
}

/** Open a link in a new tab without handing the page access to the game. Safe where `window` is missing. */
export function openLink(link: EndLink): void {
  if (typeof window === "undefined") return;
  window.open(link.url, "_blank", "noopener,noreferrer");
}

const BAR_W = 560;
const BAR_H = 22;
const LINK_W = 270;
const GAP = 24;

export class EndPanel {
  readonly root = new Container();
  private readonly label: Text;
  private readonly bar = new Graphics();
  private goal: EndGoal | null = null;
  private buttons: { link: EndLink; button: Button }[] = [];
  private readonly buttonLayer = new Container();

  constructor(private readonly theme: GameTheme) {
    this.label = new Text({ text: "", style: bodyStyle(theme, theme.scale.body, { align: "center" }) });
    this.label.anchor.set(0.5, 1);
    this.root.addChild(this.bar, this.label, this.buttonLayer);
    this.root.visible = false;
  }

  /** Set what to show. A null goal hides the bar; no links hides the buttons. Shows the panel if anything is set. */
  show(goal: EndGoal | null, links: readonly EndLink[] = []): void {
    this.goal = goal ? { label: goal.label, fraction: Math.min(1, Math.max(0, goal.fraction)) } : null;
    this.buttonLayer.removeChildren();
    this.buttons = links.map((link) => {
      const button = new Button(this.theme, link.label, "secondary", LINK_W);
      this.buttonLayer.addChild(button.root);
      return { link, button };
    });
    this.root.visible = this.goal !== null || this.buttons.length > 0;
  }

  hide(): void {
    this.root.visible = false;
  }

  get visible(): boolean {
    return this.root.visible;
  }

  /**
   * Lay the panel out with its top at `y`, centred on `cx`: goal bar, then the links in a row. Returns the y of
   * its bottom edge, so the game can put the Retry button below it (or know how much room is left).
   * Games that are short of room use `placeGoal` and `placeLinks` separately instead.
   */
  place(cx: number, y: number): number {
    let cursor = this.placeGoal(cx, y);
    if (this.buttons.length > 0) cursor = this.placeLinks(cx, cursor + (this.goal ? GAP : 0), "row");
    return cursor;
  }

  /** Just the goal bar, top at `y`. Returns its bottom edge (`y` unchanged when there is no goal). */
  placeGoal(cx: number, y: number): number {
    const t = this.theme;
    this.bar.clear();
    this.label.visible = this.goal !== null;
    if (!this.goal) return y;
    let cursor = y;
    this.label.text = this.goal.label;
    // One line of body text. A fixed height (not Text.height) keeps layout the same with or without a canvas.
    cursor += Math.round(t.scale.body * 1.3);
    this.label.position.set(cx, cursor);
    cursor += 10;
    const x = cx - BAR_W / 2;
    // Translucent dark track: reads on both dark and light panels (a surface-coloured track vanished on light themes).
    this.bar.roundRect(x, cursor, BAR_W, BAR_H, BAR_H / 2).fill({ color: t.colors.ink, alpha: 0.3 });
    const w = BAR_W * this.goal.fraction;
    if (w > 0) this.bar.roundRect(x, cursor, Math.max(w, BAR_H), BAR_H, BAR_H / 2).fill(t.colors.primary);
    if (t.shape.outline > 0) this.bar.roundRect(x, cursor, BAR_W, BAR_H, BAR_H / 2).stroke({ color: t.colors.ink, width: Math.min(3, t.shape.outline) });
    return cursor + BAR_H;
  }

  /**
   * Just the link buttons, top at `y`, centred on `cx`: side by side ("row") or stacked ("column", for a free
   * side of the screen). Returns the bottom edge. No links: returns `y`.
   */
  placeLinks(cx: number, y: number, layout: "row" | "column" = "row"): number {
    if (this.buttons.length === 0) return y;
    const h = this.buttons[0]!.button.height;
    if (layout === "column") {
      this.buttons.forEach(({ button }, i) => button.place(cx, y + h / 2 + i * (h + GAP)));
      return y + this.buttons.length * h + (this.buttons.length - 1) * GAP;
    }
    const total = this.buttons.length * LINK_W + (this.buttons.length - 1) * GAP;
    this.buttons.forEach(({ button }, i) => button.place(cx - total / 2 + LINK_W / 2 + i * (LINK_W + GAP), y + h / 2));
    return y + h;
  }

  /** The link whose button is under the point, or null. False while hidden. */
  linkAt(p: { x: number; y: number }): EndLink | null {
    if (!this.root.visible) return null;
    for (const { link, button } of this.buttons) if (button.contains(p)) return link;
    return null;
  }
}
