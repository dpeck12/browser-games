import { BUTTON_LABEL, bodyStyle, displayStyle, drawHalftone, drawHardShadowRect, drawLitRect, drawIcon, drawPanel, mix, type GameTheme } from "@bg/core";
import { Container, Graphics, Text } from "pixi.js";
import { theme } from "./theme";

/** Layout of the question screen in design units (1280 x 720). Pads are 540 x 100, above the 88 px tap minimum. */
export const LAYOUT = {
  pad: { w: 540, h: 100, xs: [80, 660] as const, ys: [400, 520] as const },
  waveform: { x: 80, y: 640, w: 1120, h: 56, bars: 48 },
  panel: { x: 180, y: 150, w: 920, h: 480 },
  stake: { cy: 470, xs: [340, 640, 940] as const, w: 270 },
} as const;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const padRect = (i: number): Rect => ({ x: LAYOUT.pad.xs[i % 2]!, y: LAYOUT.pad.ys[Math.floor(i / 2)]!, w: LAYOUT.pad.w, h: LAYOUT.pad.h });
export const inRect = (p: { x: number; y: number }, r: Rect): boolean => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;

const T = theme.colors;
const LETTERS = ["A", "B", "C", "D"] as const;

/**
 * The studio behind everything: a dark oxblood wall, a glass booth with a lamp strip and the ON AIR sign. The lamp
 * strip and a dimming veil follow the clock, so the time left can be read from the light as well as the number.
 */
export class Studio {
  readonly root = new Container();
  private readonly wall = new Graphics();
  private readonly lamps = new Graphics();
  private readonly veil = new Graphics();
  private readonly sign = new Graphics();
  private readonly signText: Text;
  private width = 1280;
  private light = 1;
  private on = false;

  constructor(private readonly t: GameTheme = theme) {
    this.signText = new Text({ text: "ON AIR", style: displayStyle(t, t.scale.caption, { fill: t.colors.textMuted }) });
    this.signText.anchor.set(0.5);
    this.signText.position.set(24 + 75, 20 + 28);
    this.root.addChild(this.wall, this.lamps, this.veil, this.sign, this.signText);
    this.draw(1280);
  }

  /** Redraw for a view `viewWidth` design units wide. The studio is centred on the 1280-unit stage. */
  draw(viewWidth: number): void {
    this.width = viewWidth;
    const pad = Math.max(0, (viewWidth - 1280) / 2);
    const left = -pad - 40;
    const w = viewWidth + 80;
    const floor = mix(T.bg, T.ink, 0.45);
    this.wall.clear().rect(left, 0, w, 720).fill(T.bg).rect(left, 600, w, 120).fill(floor);
    // Poster wall: a halftone that thickens toward the floor, then the booth as a slab with a hard shadow.
    drawHalftone(this.wall, left, 0, w, 600, mix(T.bg, T.primary, 0.22), { pitch: 22, maxRadius: 10, heavy: "bottom", maxDots: 800 });
    drawHardShadowRect(this.wall, this.t, 40, 118, 1200, 500, 12, 10);
    this.wall
      .roundRect(40, 118, 1200, 500, 12)
      .fill(mix(T.bg, T.ink, 0.35))
      .roundRect(40, 118, 1200, 500, 12)
      .stroke({ color: T.primary, width: 5 })
      .rect(left, 622, w, 4)
      .fill({ color: mix(T.bg, T.primary, 0.35), alpha: 0.7 });
    this.drawLamps();
    this.setLight(this.light);
    this.setOnAir(this.on);
  }

  private drawLamps(): void {
    const g = this.lamps.clear();
    for (let i = 0; i < 9; i++) {
      const x = 140 + i * 125;
      g.circle(x, 108, 9).fill({ color: T.primary, alpha: 0.95 });
    }
  }

  /** 1 is a lit studio, 0 is the clock run out: the veil darkens by up to 40%. */
  setLight(f: number): void {
    this.light = Math.min(1, Math.max(0, f));
    const pad = Math.max(0, (this.width - 1280) / 2);
    this.veil.clear().rect(-pad - 40, 0, this.width + 80, 720).fill({ color: T.ink, alpha: 0.4 * (1 - this.light) });
    this.lamps.alpha = 0.35 + 0.65 * this.light;
  }

  setOnAir(on: boolean): void {
    this.on = on;
    const g = this.sign.clear();
    if (on) drawLitRect(g, this.t, 24, 20, 150, 56, T.danger);
    else g.roundRect(24, 20, 150, 56, 12).fill(T.surface).roundRect(24, 20, 150, 56, 12).stroke({ color: T.ink, width: 3 });
    this.signText.style.fill = on ? T.ink : T.textMuted;
  }
}

/** The dead-air waveform: 48 bars whose height falls to flat as the clock runs out. */
export class Waveform {
  readonly root = new Container();
  private readonly g = new Graphics();
  private readonly label: Text;

  constructor(private readonly t: GameTheme = theme) {
    this.label = new Text({ text: "", style: displayStyle(t, t.scale.caption, { fill: t.colors.text, align: "right" }) });
    this.label.anchor.set(1, 0.5);
    this.label.position.set(1240, LAYOUT.waveform.y + LAYOUT.waveform.h / 2);
    this.root.addChild(this.g, this.label);
  }

  /** `fraction` is time left over time allowed (1 to 0). `time` animates the jitter; `still` turns the jitter off. */
  draw(fraction: number, secondsLeft: number, time: number, still: boolean, showLabel = true): void {
    const { x, y, w, h, bars } = LAYOUT.waveform;
    const g = this.g.clear();
    const step = w / bars;
    const dead = fraction <= 0;
    for (let i = 0; i < bars; i++) {
      const jitter = still ? 0.8 : 0.55 + 0.45 * Math.abs(Math.sin(time * 6 + i * 1.9) * Math.cos(time * 2.3 + i * 0.7));
      const amp = dead ? 0.06 : Math.max(0.06, fraction * jitter);
      const bh = Math.max(4, h * amp);
      const colour = dead ? this.t.colors.textMuted : fraction < 0.25 ? this.t.colors.danger : this.t.colors.primary;
      g.roundRect(x + i * step + 2, y + h / 2 - bh / 2, step - 5, bh, 3).fill({ color: colour, alpha: dead ? 0.5 : 0.95 });
    }
    this.label.text = !showLabel ? "" : dead ? "0 s" : `${Math.ceil(secondsLeft)} s`;
  }

  clear(): void {
    this.g.clear();
    this.label.text = "";
  }
}

export type PadState = "idle" | "chosen" | "right" | "wrong" | "dim";

/** One answer pad: a letter badge, the answer, and a tick or cross when revealed. */
export class PadView {
  readonly root = new Container();
  private readonly bg = new Graphics();
  private readonly mark = new Graphics();
  private readonly letter: Text;
  private readonly answer: Text;
  private state: PadState = "idle";
  readonly rect: Rect;

  constructor(readonly index: number, private readonly t: GameTheme = theme) {
    this.rect = padRect(index);
    this.letter = new Text({ text: LETTERS[index]!, style: displayStyle(t, 40, { fill: t.colors.text }) });
    this.letter.anchor.set(0.5);
    this.letter.position.set(this.rect.x + 50, this.rect.y + this.rect.h / 2);
    this.answer = new Text({ text: "", style: bodyStyle(t, t.scale.body, { fill: t.colors.text, wordWrap: true, wordWrapWidth: 380, lineHeight: 36 }) });
    this.answer.anchor.set(0, 0.5);
    this.answer.position.set(this.rect.x + 100, this.rect.y + this.rect.h / 2);
    this.root.addChild(this.bg, this.mark, this.letter, this.answer);
    // Lets display tests find the pad and measure its tap target.
    this.root.label = BUTTON_LABEL;
    this.draw();
  }

  get text(): string {
    return this.answer.text;
  }

  setText(text: string): void {
    this.answer.text = text;
  }

  setState(state: PadState): void {
    if (state === this.state) return;
    this.state = state;
    this.draw();
  }

  private draw(): void {
    const { x, y, w, h } = this.rect;
    const s = this.state;
    const dy = s === "chosen" ? 4 : 0;
    const fill = s === "right" ? this.t.colors.positive : s === "wrong" ? this.t.colors.danger : s === "chosen" ? this.t.colors.primary : this.t.colors.surface;
    const onFill = s === "right" || s === "wrong" || s === "chosen" ? (s === "chosen" ? this.t.colors.onPrimary : this.t.colors.ink) : this.t.colors.text;
    this.bg.clear();
    drawLitRect(this.bg, this.t, x, y + dy, w, h, fill);
    // Badge for the letter.
    this.bg.circle(x + 50, y + dy + h / 2, 30).fill({ color: this.t.colors.ink, alpha: s === "idle" || s === "dim" ? 0.35 : 0.18 });
    this.letter.style.fill = onFill;
    this.answer.style.fill = onFill;
    this.letter.position.y = y + dy + h / 2;
    this.answer.position.y = y + dy + h / 2;
    this.root.alpha = s === "dim" ? 0.45 : 1;
    this.mark.clear();
    if (s === "right") drawIcon(this.mark, "check", x + w - 50, y + h / 2, 48, this.t.colors.ink);
    if (s === "wrong") drawIcon(this.mark, "close", x + w - 50, y + h / 2, 48, this.t.colors.ink);
  }
}

/** Dim veil and a rounded panel for the card, stations and result screens. */
export function panel(g: Graphics, rect: Rect): Graphics {
  return drawPanel(g, theme, rect.x, rect.y, rect.w, rect.h);
}

/** A small row of tick and cross icons for the result screen (the last `max` answers). */
export function drawMarks(g: Graphics, results: readonly boolean[], cx: number, y: number, max = 14): void {
  g.clear();
  const shown = results.slice(-max);
  const gap = 56;
  const start = cx - ((shown.length - 1) * gap) / 2;
  shown.forEach((ok, i) => {
    const x = start + i * gap;
    g.circle(x, y, 22).fill({ color: ok ? T.positive : T.danger, alpha: 0.95 });
    drawIcon(g, ok ? "check" : "close", x, y, 28, T.ink);
  });
}

/** Pips for one station: 10 small circles, the first `n` filled. */
export function drawPips(g: Graphics, n: number, x: number, y: number, filled: string): void {
  for (let i = 0; i < 10; i++) {
    g.circle(x + i * 24, y, 8).fill(i < n ? { color: filled } : { color: T.text, alpha: 0.18 });
  }
}
