import { Container, Graphics, Text } from "pixi.js";
import { FIELD } from "./tokens";
import { Button, bodyStyle, displayStyle, drawPanel, type GameTheme } from "./theme";
import { themeCase } from "./theme-helpers";

/**
 * The shared pause menu (#231). GamePix rejected Merge Dock for a pause menu that offered only Resume, so every
 * game gets the same one: a dimmer, a panel titled "Paused", and two buttons, Resume and Home. A tap that misses
 * both buttons does nothing, so a player aiming at Home never restarts play by accident.
 *
 *   private readonly pauseMenu = new PauseMenu(theme);                 // field
 *   overlay.addChild(this.pauseMenu.root);                             // build
 *   this.pauseMenu.show("Level 3");                                    // pause(): optional subtitle
 *   const choice = this.pauseMenu.tapAt(p);                            // each tap while paused
 *   if (choice === "resume") this.resume(); else if (choice === "home") this.goHome();
 *   this.pauseMenu.hide();                                             // resume() and goHome()
 *
 * P and Esc resume as before; that stays in the game's own input handling. The game still owns what Home does
 * (abandon the run, go to the title) and what pausing stops (timers, music, `portal.gameplayStop()`).
 */

export type PauseChoice = "resume" | "home";

export interface PauseMenuOptions {
  /** Design size of the screen the menu covers. Default: the 1280x720 field. */
  w?: number;
  h?: number;
  /** Text of the way-home button. Default "Home". Check the e2e check accepts it before using another word. */
  homeLabel?: string;
}

const PANEL_W = 600;
const PANEL_H = 500;
const BUTTON_W = 360;

export class PauseMenu {
  readonly root = new Container();
  readonly resumeButton: Button;
  readonly homeButton: Button;
  private readonly dim = new Graphics();
  private readonly panel = new Graphics();
  private readonly title: Text;
  private readonly subtitle: Text;
  private w: number;
  private h: number;

  constructor(
    private readonly theme: GameTheme,
    opts: PauseMenuOptions = {},
  ) {
    this.w = opts.w ?? FIELD.w;
    this.h = opts.h ?? FIELD.h;
    this.title = new Text({ text: themeCase(theme, "Paused"), style: displayStyle(theme, theme.scale.heading, { fill: theme.colors.accent }) });
    this.title.anchor.set(0.5);
    this.subtitle = new Text({ text: "", style: bodyStyle(theme, theme.scale.body, { align: "center" }) });
    this.subtitle.anchor.set(0.5);
    this.resumeButton = new Button(theme, "Resume", "primary", BUTTON_W);
    this.homeButton = new Button(theme, opts.homeLabel ?? "Home", "secondary", BUTTON_W);
    this.root.addChild(this.dim, this.panel, this.title, this.subtitle, this.resumeButton.root, this.homeButton.root);
    this.root.visible = false;
    this.layout(this.w, this.h);
  }

  /** Redraw for a screen of `w` x `h` design units. Games with an expanding view call this when the view width changes (or pass it to `show`). */
  layout(w: number, h: number = this.h): void {
    this.w = w;
    this.h = h;
    const theme = this.theme;
    this.dim.clear().rect(0, 0, w, h).fill({ color: theme.colors.overlay, alpha: 0.75 });
    drawPanel(this.panel.clear(), theme, (w - PANEL_W) / 2, (h - PANEL_H) / 2, PANEL_W, PANEL_H);
    this.title.position.set(w / 2, h * 0.28);
    this.subtitle.position.set(w / 2, h * 0.4);
    this.resumeButton.place(w / 2, h * 0.55);
    this.homeButton.place(w / 2, h * 0.55 + this.resumeButton.height + 36);
  }

  /**
   * Open the menu. `subtitle` says what is paused, for example "Level 3" or "Day 2". Pass the game's current
   * `viewWidth` when it uses an expanding view, so the menu is centred and the dimmer covers the whole screen.
   */
  show(subtitle = "", viewWidth?: number): void {
    if (viewWidth !== undefined && viewWidth !== this.w) this.layout(viewWidth);
    this.subtitle.text = subtitle;
    this.root.visible = true;
  }

  hide(): void {
    this.root.visible = false;
  }

  get visible(): boolean {
    return this.root.visible;
  }

  /** Which button a tap at `p` (design units) hits. Null when the menu is closed or the tap is off both buttons. */
  tapAt(p: { x: number; y: number }): PauseChoice | null {
    if (!this.root.visible) return null;
    if (this.resumeButton.contains(p)) return "resume";
    if (this.homeButton.contains(p)) return "home";
    return null;
  }
}
