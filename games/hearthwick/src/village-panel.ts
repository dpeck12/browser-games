import { bodyStyle, displayStyle, type GameTheme } from "@bg/core";
import { drawPopPanel } from "./board-frame";
import { Container, Graphics, Text } from "pixi.js";
import { BUILDINGS } from "./levels";
import { decorOn, drawDecor } from "./decor-draw";
import { levelLine, nextLine, pips, type PipState } from "./mend";
import type { HudPanel, TitleGrid } from "./layout";
import type { Progress } from "./progress";
import { buildingStage } from "./progress";
import { buildingRect, buildingName, drawBuilding } from "./village";

/**
 * The village as the player sees it: the nine buildings with their names, the one being mended marked, and a line saying
 * how far along it is. Two layouts: big on the title screen, a panel under the score in a level (design doc 4.1).
 */
export type PanelView = "hidden" | "title" | "hud";

export interface PanelState {
  view: PanelView;
  progress: Progress;
  /** Building being mended, or -1 (daily board). */
  focus: number;
  /** Level being played, 1 to 36, or 0 on the title and the daily board. */
  level: number;
  /** Seconds for glows; 0 when motion is reduced. */
  time: number;
  /** Left edge of the design area (the layout's x values are measured from it). */
  ox: number;
  /** Where the panel sits in a level (layout.ts `HUD_PANEL`, x from the design area's left) and the title's grid. */
  hud: HudPanel;
  title: TitleGrid;
  /** Decoration ids the player owns (d1 to d6); each is drawn on its building. */
  decor: readonly string[];
}

const HUD_HEADER_H = 42;
/** Caption height the picture leaves free: none to speak of in a level (names would shrink the buildings, so the header names the one being mended), a strip on the title. */
const HUD_LABEL_H = 6;
const TITLE_LABEL_H = 64;
const PIP_R = 9;
const PIP_STEP = 28;

export class VillagePanel {
  readonly root = new Container();
  private readonly g = new Graphics();
  private readonly labels: Text[] = [];
  private readonly header: Text;
  private readonly labelFill: string[] = [];

  constructor(private readonly theme: GameTheme) {
    const T = theme.colors;
    for (let b = 0; b < BUILDINGS.length; b++) {
      const t = new Text({ text: buildingName(b), style: bodyStyle(theme, theme.scale.caption, { fill: T.text, align: "center" }) });
      t.anchor.set(0.5, 0);
      this.labels.push(t);
      this.labelFill.push(T.text);
    }
    this.header = new Text({ text: "", style: displayStyle(theme, theme.scale.caption, { fill: T.text }) });
    this.root.addChild(this.g, ...this.labels, this.header);
  }

  draw(s: PanelState): void {
    const g = this.g.clear();
    const show = s.view !== "hidden";
    this.root.visible = show;
    if (!show) return;
    const hud = s.view === "hud";
    const hp = { x: s.ox + s.hud.x, y: s.hud.y, w: s.hud.w, h: s.hud.h };
    const grid = hud ? { x: hp.x + 10, y: hp.y + HUD_HEADER_H, w: (hp.w - 20) / s.hud.cols, h: s.hud.rowH, cols: s.hud.cols } : { x: s.ox + s.title.x, y: s.title.y, w: s.title.w, h: s.title.h, cols: s.title.cols };
    if (hud) drawPopPanel(g, this.theme, hp.x, hp.y, hp.w, hp.h);
    for (let b = 0; b < BUILDINGS.length; b++) {
      const r = buildingRect(grid, b);
      const focus = s.focus === b;
      if (focus) this.drawMarker(g, r, hud);
      const labelH = hud ? HUD_LABEL_H : TITLE_LABEL_H;
      drawBuilding(g, this.theme, r, b, { stage: buildingStage(s.progress, b), time: s.time, labelH });
      for (const id of decorOn(b)) if (s.decor.includes(id)) drawDecor(g, this.theme, r, labelH, id);
      if (focus && !hud) this.drawPips(g, r.x + r.w / 2 - 1.5 * PIP_STEP * 0.6, r.y + r.h - TITLE_LABEL_H + 12, pips(s.progress, b, 0), 0.6, s.time);
      this.placeLabel(b, r, focus, hud);
    }
    this.placeHeader(s, hud, hp);
    if (hud && s.focus >= 0) this.drawPips(g, hp.x + hp.w - 10 - 3 * PIP_STEP - PIP_R - 2, hp.y + 8 + HUD_HEADER_H / 2 - 4, pips(s.progress, s.focus, s.level), 1, s.time);
  }

  /** The "you are mending this one" marker: a tinted card and an accent name tab (the name is drawn white on it). */
  private drawMarker(g: Graphics, r: { x: number; y: number; w: number; h: number }, hud: boolean): void {
    const T = this.theme.colors;
    g.roundRect(r.x + 4, r.y + 1, r.w - 8, r.h - 2, 16).fill({ color: T.accent, alpha: 0.12 });
    g.roundRect(r.x + 4, r.y + 1, r.w - 8, r.h - 2, 16).stroke({ color: T.accent, width: 3 });
    if (hud) {
      this.drawHammer(g, r.x + 18, r.y + 18);
      return;
    }
    g.roundRect(r.x + 10, r.y + r.h - 43, r.w - 20, 40, 20).fill(T.primary);
  }

  /** A white hammer on an accent disc: "this is the one being mended". */
  private drawHammer(g: Graphics, x: number, y: number): void {
    const T = this.theme.colors;
    g.circle(x, y, 15).fill(T.primary);
    g.moveTo(x - 7, y + 7).lineTo(x + 3, y - 3).stroke({ color: T.onPrimary, width: 3.5, cap: "round" });
    const [cx, cy] = [x + 4, y - 4];
    const s = Math.SQRT1_2;
    const corner = (a: number, b: number): number[] => [cx + (a * 7 + b * 3.5) * s, cy + (a * 7 - b * 3.5) * s];
    g.poly([...corner(-1, -1), ...corner(1, -1), ...corner(1, 1), ...corner(-1, 1)]).fill(T.onPrimary);
  }

  /** Four pips: done = filled primary, now = accent ring with a dot, todo = empty ring. Shapes differ, not only colours. */
  private drawPips(g: Graphics, x: number, y: number, states: readonly PipState[], scale: number, time: number): void {
    const T = this.theme.colors;
    const r = PIP_R * scale;
    states.forEach((st, i) => {
      const cx = x + i * PIP_STEP * scale;
      if (st === "done") g.circle(cx, y, r).fill(T.accent);
      else if (st === "now") {
        g.circle(cx, y, r).fill(T.surface).circle(cx, y, r).stroke({ color: T.accent, width: 3 * scale });
        g.circle(cx, y, r * (0.45 + 0.05 * Math.sin(time * 4))).fill(T.accent);
      } else g.circle(cx, y, r).fill({ color: T.bg, alpha: 0.6 }).circle(cx, y, r).stroke({ color: T.textMuted, width: 2.5 * scale });
    });
  }

  private placeLabel(b: number, r: { x: number; y: number; w: number; h: number }, focus: boolean, hud: boolean): void {
    const l = this.labels[b];
    if (!l) return;
    l.visible = !hud;
    l.position.set(r.x + r.w / 2, r.y + r.h - 38);
    const fill = focus ? this.theme.colors.onPrimary : this.theme.colors.text;
    if (this.labelFill[b] !== fill) {
      l.style.fill = fill;
      this.labelFill[b] = fill;
    }
  }

  private placeHeader(s: PanelState, hud: boolean, hp: { x: number; y: number }): void {
    const T = this.theme.colors;
    this.header.visible = true;
    this.header.style.fill = hud ? T.text : T.accent;
    if (hud) {
      this.header.text = s.focus >= 0 && s.level > 0 ? levelLine(s.level) : "Your village";
      this.header.anchor.set(0, 0);
      this.header.position.set(hp.x + 14, hp.y + 4);
    } else {
      this.header.text = nextLine(s.progress);
      this.header.anchor.set(s.title.headerCentre ? 0.5 : 0, 0);
      this.header.position.set(s.ox + s.title.headerX, s.title.headerY);
    }
  }
}
