import { bodyStyle, darken, displayStyle, shadowInk, withAlpha } from "@bg/core";
import { Container, Graphics, Text } from "pixi.js";
import { cardDef, describe, faceLabel, type CardInst } from "./sim/cards";
import { theme } from "./theme";

const T = theme.colors;

export const CARD_W = 230;
export const CARD_H = 265;
/** A raised card grows to this and shows its rules text. */
export const RAISE_SCALE = 1.3;

const setText = (t: Text, s: string): void => {
  if (t.text !== s) t.text = s;
};

/**
 * One card on screen. Frame shape tells the type apart without colour: attacks have notched corners, skills have
 * round corners, junk is a plain slab. The root sits at the bottom centre of the card (the pivot), so a raised card
 * grows upward.
 */
export class CardView {
  readonly root = new Container();
  inst: CardInst | null = null;
  /** Where the card is heading: bottom-centre position, scale and alpha. The frame loop eases toward them. */
  tx = 0;
  ty = 0;
  tscale = 1;
  talpha = 1;
  private shown = "";
  private readonly g = new Graphics();
  private readonly cost = new Text({ text: "", style: displayStyle(theme, 46, { fill: T.text }) });
  private readonly name = new Text({ text: "", style: displayStyle(theme, 32, { fill: T.text, align: "center", wordWrap: true, wordWrapWidth: 140 }) });
  private readonly big = new Text({ text: "", style: displayStyle(theme, 84, { fill: T.text }) });
  private readonly small = new Text({ text: "", style: bodyStyle(theme, theme.scale.caption, { fill: T.textMuted }) });
  private readonly desc = new Text({ text: "", style: bodyStyle(theme, 28, { fill: T.text, align: "center", wordWrap: true, wordWrapWidth: 200, lineHeight: 31 }) });

  constructor() {
    this.root.pivot.set(CARD_W / 2, CARD_H);
    this.cost.anchor.set(0.5);
    this.cost.position.set(38, 40);
    this.name.anchor.set(0.5, 0);
    this.name.position.set(CARD_W / 2 + 12, 22);
    this.big.anchor.set(0.5);
    this.small.anchor.set(0.5);
    this.desc.anchor.set(0.5, 0);
    this.root.addChild(this.g, this.cost, this.name, this.big, this.small, this.desc);
  }

  /** Redraws only when the card or its look changed. `faded` greys it out (cannot be played), `full` shows the rules text. */
  setCard(inst: CardInst, full: boolean, faded = false): void {
    const key = `${inst.id}:${inst.up}:${full}`;
    if (key !== this.shown) {
      this.shown = key;
      this.inst = inst;
      this.draw(inst, full);
    }
    this.root.alpha = faded ? this.talpha * 0.55 : this.talpha;
  }

  private draw(inst: CardInst, full: boolean): void {
    const def = cardDef(inst.id);
    const edge = def.type === "attack" ? T.danger : def.type === "skill" ? T.primary : T.textMuted;
    const g = this.g.clear();
    const w = CARD_W;
    const h = CARD_H;
    const cut = 26;
    // Poster hard shadow: the card's own silhouette, offset down and right, drawn first.
    const sh = shadowInk(theme);
    if (def.type === "attack") g.poly([cut, 0, w - cut, 0, w, cut, w, h - cut, w - cut, h, cut, h, 0, h - cut, 0, cut].map((v) => v + 8)).fill(sh);
    else g.roundRect(8, 8, w, h, def.type === "skill" ? 34 : 0).fill(sh);
    if (def.type === "attack") {
      g.poly([cut, 0, w - cut, 0, w, cut, w, h - cut, w - cut, h, cut, h, 0, h - cut, 0, cut]).fill(T.surface).stroke({ color: edge, width: 5 });
    } else if (def.type === "skill") {
      g.roundRect(0, 0, w, h, 34).fill(T.surface).stroke({ color: edge, width: 5 });
    } else {
      g.rect(0, 0, w, h).fill(darken(T.surface, 0.5)).stroke({ color: edge, width: 4 });
    }
    // Cost badge and a coloured band behind the name.
    g.circle(38, 40, 30).fill(T.ink).stroke({ color: edge, width: 4 });
    g.rect(78, 14, w - 100, 4).fill(withAlpha(edge, 0.6));
    if (inst.up) g.rect(w - 52, h - 20, 36, 6).fill(T.accent);
    setText(this.cost, `${def.cost}`);
    setText(this.name, inst.up ? `${def.name}+` : def.name);
    const face = faceLabel(inst);
    setText(this.big, face.big);
    setText(this.small, face.small);
    setText(this.desc, describe(inst));
    this.name.position.set(w / 2 + 24, 22);
    this.name.style.wordWrapWidth = 140;
    this.big.position.set(w / 2, full ? 132 : 152);
    this.big.style.fontSize = full ? 64 : 80;
    this.small.position.set(w / 2, 222);
    this.small.visible = !full;
    this.desc.position.set(w / 2, 176);
    this.desc.visible = full;
  }

  /** Eases the card toward its target. `rate` is how fast (about 14 is quick). */
  step(dt: number, rate: number): void {
    const k = 1 - Math.exp(-rate * dt);
    this.root.position.x += (this.tx - this.root.position.x) * k;
    this.root.position.y += (this.ty - this.root.position.y) * k;
    const s = this.root.scale.x + (this.tscale - this.root.scale.x) * k;
    this.root.scale.set(s);
  }

  snap(): void {
    this.root.position.set(this.tx, this.ty);
    this.root.scale.set(this.tscale);
  }

  /** Where the card is on screen, in design units, for hit tests. */
  rect(): { x: number; y: number; w: number; h: number } {
    const s = this.root.scale.x;
    const w = CARD_W * s;
    const h = CARD_H * s;
    return { x: this.root.position.x - w / 2, y: this.root.position.y - h, w, h };
  }

  /** The target rectangle (where it will rest), for hit tests that should not move under the finger. */
  targetRect(): { x: number; y: number; w: number; h: number } {
    const w = CARD_W * this.tscale;
    const h = CARD_H * this.tscale;
    return { x: this.tx - w / 2, y: this.ty - h, w, h };
  }
}
