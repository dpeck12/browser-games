import { Container, Graphics, Text } from "pixi.js";
import type { Progress } from "./progress";
import { drawShip } from "./render";
import { ITEMS, balance, buy, canAfford, equip, isEquipped, isOwned, itemById, trailColor, type ShopItem } from "./shop";
import { Button, style } from "./ui";

const CARD_W = 200;
const CARD_H = 150;
const GAP = 20;
const PER_ROW = 5;

export type HangarResult = "back" | null;

/**
 * The shop screen: ships on the top row, trails below. Tapping an owned card
 * equips it; tapping a locked card selects it, and the big button buys it.
 * Cards are 150 design px tall and the buttons 88, so touch targets stay large.
 */
export class Hangar {
  readonly root = new Container();
  private readonly dim = new Graphics();
  private readonly cardsG = new Graphics();
  private readonly title = new Text({ text: "Hangar", style: style(64, { fill: "#ffd166" }) });
  private readonly balanceText = new Text({ text: "", style: style(36, { fill: "#ffd166" }) });
  private readonly shipsLabel = new Text({ text: "Ships", style: style(26, { fill: "#b9c3ff", fontWeight: "500" }) });
  private readonly trailsLabel = new Text({ text: "Trails", style: style(26, { fill: "#b9c3ff", fontWeight: "500" }) });
  private readonly info = new Text({ text: "", style: style(30, { fontWeight: "500", align: "center" }) });
  private readonly names: Text[] = [];
  private readonly statuses: Text[] = [];
  private readonly actionButton = new Button("", "#ffd166", 360, 88);
  private readonly backButton = new Button("Back", "#b9c3ff", 220, 88);
  private rects: Array<{ id: string; x: number; y: number }> = [];
  private selected = "classic";
  private w = 1280;
  private h = 720;

  constructor(
    private readonly progress: Progress,
    /** Called after any change that should be saved. */
    private readonly onSave: () => void,
    /** Called when the equipped ship or trail changes, so the world can redraw. */
    private readonly onLook: () => void,
    private readonly onSound: (kind: "buy" | "equip" | "no") => void,
  ) {
    this.root.visible = false;
    this.title.anchor.set(0.5);
    this.balanceText.anchor.set(1, 0.5);
    this.info.anchor.set(0.5);
    this.root.addChild(this.dim, this.title, this.balanceText, this.shipsLabel, this.trailsLabel, this.cardsG);
    for (let i = 0; i < ITEMS.length; i++) {
      const n = new Text({ text: ITEMS[i]!.name, style: style(26) });
      n.anchor.set(0.5);
      const st = new Text({ text: "", style: style(22, { fontWeight: "600" }) });
      st.anchor.set(0.5);
      this.names.push(n);
      this.statuses.push(st);
      this.root.addChild(n, st);
    }
    this.root.addChild(this.info, this.actionButton.root, this.backButton.root);
  }

  get visible(): boolean {
    return this.root.visible;
  }

  show(): void {
    this.root.visible = true;
    this.selected = this.progress.ship;
    this.refreshButtons();
  }

  hide(): void {
    this.root.visible = false;
  }

  layout(w: number, h: number): void {
    this.w = w;
    this.h = h;
    this.dim.clear().rect(0, 0, w, h).fill({ color: "#05081a", alpha: 0.9 });
    this.title.position.set(w / 2, 52);
    const x0 = w / 2 - (PER_ROW * CARD_W + (PER_ROW - 1) * GAP) / 2;
    this.balanceText.position.set(x0 + PER_ROW * CARD_W + (PER_ROW - 1) * GAP - 100, 52);
    this.shipsLabel.position.set(x0, 104);
    this.trailsLabel.position.set(x0, 300);
    this.rects = [];
    let ship = 0;
    let trail = 0;
    for (const item of ITEMS) {
      const col = item.kind === "ship" ? ship++ : trail++;
      this.rects.push({ id: item.id, x: x0 + col * (CARD_W + GAP), y: item.kind === "ship" ? 138 : 334 });
    }
    this.info.position.set(w / 2, h - 156);
    this.backButton.place(w / 2 - 230, h - 66);
    this.actionButton.place(w / 2 + 130, h - 66);
  }

  /** Handles one frame. `pressed` is true on the frame a tap or click begins. */
  update(p: { x: number; y: number }, pressed: boolean): HangarResult {
    if (!this.root.visible || !pressed) return null;
    if (this.backButton.contains(p)) return "back";
    if (this.actionButton.contains(p)) {
      this.act();
      return null;
    }
    const rect = this.rects.find((r) => p.x >= r.x && p.x <= r.x + CARD_W && p.y >= r.y && p.y <= r.y + CARD_H);
    if (rect) {
      this.selected = rect.id;
      // Owned items equip on the same tap.
      if (isOwned(this.progress, rect.id) && equip(this.progress, rect.id)) {
        this.onSave();
        this.onLook();
        this.onSound("equip");
      }
      this.refreshButtons();
    }
    return null;
  }

  private act(): void {
    const id = this.selected;
    if (!isOwned(this.progress, id)) {
      if (buy(this.progress, id)) {
        equip(this.progress, id);
        this.onSave();
        this.onLook();
        this.onSound("buy");
      } else this.onSound("no");
    } else if (equip(this.progress, id)) {
      this.onSave();
      this.onLook();
      this.onSound("equip");
    }
    this.refreshButtons();
  }

  private refreshButtons(): void {
    const p = this.progress;
    const item = itemById(this.selected)!;
    let label: string;
    let live = true;
    if (isOwned(p, item.id)) {
      label = isEquipped(p, item.id) ? "Equipped" : "Equip";
      live = !isEquipped(p, item.id);
    } else if (canAfford(p, item.id)) label = `Buy  ◆ ${item.price}`;
    else {
      label = `Need ◆ ${item.price - balance(p)} more`;
      live = false;
    }
    this.actionButton.setText(label);
    this.actionButton.root.alpha = live ? 1 : 0.45;
    this.info.text = isOwned(p, item.id) ? `${item.name}` : `${item.name}  ·  ◆ ${item.price}`;
  }

  /** Redraws the cards. Call once per frame while visible. */
  draw(time: number): void {
    if (!this.root.visible) return;
    const p = this.progress;
    this.balanceText.text = `◆ ${balance(p)}`;
    const g = this.cardsG.clear();
    ITEMS.forEach((item, i) => {
      const r = this.rects[i];
      if (!r) return;
      const owned = isOwned(p, item.id);
      const equipped = isEquipped(p, item.id);
      const sel = item.id === this.selected;
      g.roundRect(r.x, r.y, CARD_W, CARD_H, 18).fill({ color: "#141b3d", alpha: 1 });
      g.roundRect(r.x, r.y, CARD_W, CARD_H, 18).stroke({ color: sel ? "#ffd166" : equipped ? "#7cf3ff" : "#2c3a7a", width: sel ? 5 : 3 });
      this.drawPreview(g, item, r.x + CARD_W / 2, r.y + 54, time, owned);
      const n = this.names[i]!;
      n.position.set(r.x + CARD_W / 2, r.y + 100);
      const st = this.statuses[i]!;
      st.position.set(r.x + CARD_W / 2, r.y + 128);
      st.text = equipped ? "EQUIPPED" : owned ? "OWNED" : `◆ ${item.price}`;
      st.style.fill = equipped ? "#7cf3ff" : owned ? "#b9c3ff" : canAfford(p, item.id) ? "#ffd166" : "#8a93c0";
      n.alpha = owned ? 1 : 0.7;
    });
  }

  private drawPreview(g: Graphics, item: ShopItem, cx: number, cy: number, time: number, owned: boolean): void {
    const a = owned ? 1 : 0.55;
    if (item.kind === "ship") {
      const spin = time * 0.8;
      drawShip(g, item, cx, cy, Math.cos(spin), Math.sin(spin), 1.7, a);
    } else {
      for (let i = 6; i >= 1; i--) g.circle(cx - 14 - i * 11, cy + Math.sin(time * 3 + i * 0.7) * 4, Math.max(2, 9 - i)).fill({ color: trailColor(item, i, time), alpha: a * (1 - i / 8) });
      g.circle(cx + 18, cy, 9).fill({ color: "#ffffff", alpha: a });
    }
  }
}
