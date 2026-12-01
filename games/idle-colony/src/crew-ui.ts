import { displayFamily, displayStyle, inkRect, TeachOverlay, type SafeStorage, type TapTarget } from "@bg/core";
import { Container, Graphics, Text } from "pixi.js";
import { BUILDINGS, crewAssigned, crewFree, crewTotal, crewWorking, machinesOwned, type ColonyState } from "./sim/economy";
import { theme } from "./theme";

/**
 * Crew controls on the shop rows: a "-" and a "+" per machine line, the crew count, and the free-crew line.
 * Hidden (rows keep their old shape) until the colony has 15 machines or any crew is assigned, which is when a
 * second crew member arrives; a ghost hand then shows the first "+" once per device.
 */

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const C = theme.colors;
const BUTTON = 88;
/** Shop row geometry without and with the crew controls (design px). The rock's tap area ends at x 621. */
const ROW_PLAIN = { x: 790, w: 460 };
const ROW_CREW = { x: 650, w: 600, buy: 336 };
const ROW_TOP = 104;
const ROW_STEP = 112;
const ROW_H = 100;
/** Where the crew buttons sit inside a row with crew: minus, count between, plus. */
const MINUS_AT = 346;
const PLUS_AT = 504;
const COUNT_AT = 469;
const POOL_AT = { x: 24, y: 566 };
/** Same spot as the first-tap Skip: the gap between the rock and the shop column. */
const SKIP_AT = { x: 674, y: 596, w: 108 };
/** Crew in the pool needed before the controls show. */
const REVEAL_MACHINES = 15;

export type CrewHit = { line: number; delta: 1 | -1 };

export class CrewPanel {
  readonly root = new Container();
  private readonly gfx = new Graphics();
  private readonly counts = BUILDINGS.map(() => new Text({ text: "", style: displayStyle(theme, 34) }));
  private readonly pool = new Text({ text: "", style: displayStyle(theme, 31, { fill: C.accent, stroke: { color: C.ink, width: 6 } }) });
  readonly teach: TeachOverlay;

  constructor(storage: SafeStorage) {
    this.teach = new TeachOverlay(storage, "crew", { color: C.text, textColor: C.text, panelColor: C.surface, fontFamily: displayFamily(theme) });
    this.teach.placeSkip(SKIP_AT.x, SKIP_AT.y, SKIP_AT.w);
    this.pool.position.set(POOL_AT.x, POOL_AT.y);
    this.counts.forEach((t, i) => {
      t.anchor.set(0.5);
      t.position.set(ROW_CREW.x + COUNT_AT, ROW_TOP + i * ROW_STEP + ROW_H / 2);
    });
    this.root.addChild(this.gfx, ...this.counts, this.pool, this.teach.root);
  }

  /** True once the crew controls are on the shop rows. */
  shown(s: ColonyState): boolean {
    return machinesOwned(s) >= REVEAL_MACHINES || crewAssigned(s) > 0;
  }

  /** The whole shop row for a line (what is drawn). */
  rowRect(i: number, s: ColonyState): Rect {
    const g = this.shown(s) ? ROW_CREW : ROW_PLAIN;
    return { x: g.x, y: ROW_TOP + i * ROW_STEP, w: g.w, h: ROW_H };
  }

  /** The part of the row that buys a machine when tapped (the crew buttons are separate targets). */
  buyRect(i: number, s: ColonyState): Rect {
    const r = this.rowRect(i, s);
    return this.shown(s) ? { ...r, w: ROW_CREW.buy } : r;
  }

  minusRect(i: number): Rect {
    return { x: ROW_CREW.x + MINUS_AT, y: ROW_TOP + i * ROW_STEP + (ROW_H - BUTTON) / 2, w: BUTTON, h: BUTTON };
  }

  plusRect(i: number): Rect {
    return { x: ROW_CREW.x + PLUS_AT, y: ROW_TOP + i * ROW_STEP + (ROW_H - BUTTON) / 2, w: BUTTON, h: BUTTON };
  }

  /** Which crew button a press landed on, if any (only while the controls show). */
  hit(p: { x: number; y: number }, s: ColonyState): CrewHit | null {
    if (!this.shown(s)) return null;
    for (let i = 0; i < BUILDINGS.length; i++) {
      if (inside(p, this.minusRect(i))) return { line: i, delta: -1 };
      if (inside(p, this.plusRect(i))) return { line: i, delta: 1 };
    }
    return null;
  }

  tapTargets(s: ColonyState): TapTarget[] {
    const out: TapTarget[] = [];
    BUILDINGS.forEach((_, i) => out.push({ ...this.buyRect(i, s), label: `shop ${i + 1}` }));
    if (this.shown(s)) {
      BUILDINGS.forEach((b, i) => {
        out.push({ ...this.minusRect(i), label: `crew off ${b.id}` });
        out.push({ ...this.plusRect(i), label: `crew on ${b.id}` });
      });
    }
    return out;
  }

  /**
   * Draws the controls. `live` is true while the colony screen is up and answering taps; `seamLine` is the line a rich seam
   * wants crew on (or -1).
   */
  draw(s: ColonyState, time: number, dt: number, live: boolean, seamLine: number): void {
    const g = this.gfx.clear();
    const show = live && this.shown(s);
    const free = crewFree(s);
    this.pool.visible = show;
    this.pool.text = this.nudge(s) ? "Tap + to use your crew" : `Crew ${free} free of ${crewTotal(s)}`;
    this.pool.alpha = free > 0 ? 1 : 0.6;
    const pulse = 0.5 + 0.5 * Math.sin(time * 6);
    this.counts.forEach((t, i) => {
      t.visible = show;
      if (!show) return;
      const n = s.crew[i] ?? 0;
      const waiting = (s.fresh[i] ?? 0) > 0;
      t.text = String(n);
      t.alpha = n === 0 ? 0.5 : waiting ? 0.45 + 0.4 * pulse : 1;
      const minus = this.minusRect(i);
      const plus = this.plusRect(i);
      const canAdd = free > 0;
      const canRemove = n > 0;
      const wantsCrew = seamLine === i && crewWorking(s, i) === 0 && canAdd;
      inkRect(g, theme, minus.x, minus.y, minus.w, minus.h, theme.shape.radius, canRemove ? C.secondary : C.surface);
      inkRect(g, theme, plus.x, plus.y, plus.w, plus.h, theme.shape.radius, canAdd ? C.secondary : C.surface);
      if (canAdd && (wantsCrew || (this.nudge(s) && i === 0))) inkRect(g, theme, plus.x, plus.y, plus.w, plus.h, theme.shape.radius, C.accent, { wash: 0, width: 3 + pulse * 3 });
      const ink = (on: boolean) => ({ color: C.text, alpha: on ? 1 : 0.35 });
      const mc = { x: minus.x + minus.w / 2, y: minus.y + minus.h / 2 };
      const pc = { x: plus.x + plus.w / 2, y: plus.y + plus.h / 2 };
      g.roundRect(mc.x - 18, mc.y - 4, 36, 8, 3).fill(ink(canRemove));
      g.roundRect(pc.x - 18, pc.y - 4, 36, 8, 3).fill(ink(canAdd));
      g.roundRect(pc.x - 4, pc.y - 18, 8, 36, 3).fill(ink(canAdd));
    });
    this.updateTeach(s, dt, show);
  }

  /** True while the ghost hand is showing (so the "+" of the first row also glows). */
  private nudge(s: ColonyState): boolean {
    return this.teach.active && this.teach.root.visible && crewAssigned(s) === 0;
  }

  /** The first time the controls show: a ghost hand taps the first "+" until the player does, or Skip. Once per device. */
  private updateTeach(s: ColonyState, dt: number, show: boolean): void {
    if (this.teach.progress.taught) {
      this.teach.root.visible = false;
      return;
    }
    if (crewAssigned(s) > 0) {
      this.teach.markTaught();
      return;
    }
    if (!show) {
      this.teach.root.visible = false;
      return;
    }
    const r = this.plusRect(0);
    const at = { x: r.x + r.w / 2, y: r.y + r.h / 2 };
    const cur = this.teach.progress.step;
    if (!this.teach.active || !cur || cur.kind !== "tap" || cur.at.x !== at.x || cur.at.y !== at.y) this.teach.start([{ kind: "tap", at }]);
    this.teach.root.visible = true;
    this.teach.update(dt);
  }
}

export function inside(p: { x: number; y: number }, b: Rect): boolean {
  return p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;
}
