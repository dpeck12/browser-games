import { Button, bodyStyle, displayStyle, drawPanel, objectRadius, themeCase } from "@bg/core";
import { Container, Graphics, Text } from "pixi.js";
import type { Progress } from "./progress";
import { drawShip } from "./render";
import { ITEMS, balance, buy, canAfford, equip, isEquipped, isOwned, trailColor, type ShopItem } from "./shop";
import { theme } from "./theme";
import { WORLDS, isWorldOpen, selectWorld, type WorldDef } from "./worlds";

const CARD_W = 200;
const CARD_H = 120;
const GAP = 20;
const PER_ROW = 5;
const ROW_Y = { ship: 118, trail: 276, world: 434 } as const;
const colors = theme.colors;
const display = (size: number, extra = {}) => displayStyle(theme, size, extra);
const body = (size: number, extra = {}) => bodyStyle(theme, size, extra);

export type HangarResult = "back" | null;

type Slot = { kind: "ship"; item: ShopItem } | { kind: "trail"; item: ShopItem } | { kind: "world"; world: WorldDef };

interface Card {
  id: string;
  slot: Slot;
  x: number;
  y: number;
}

/**
 * The Hangar: ships and trails (bought with stardust) and worlds (opened by best
 * score). Tapping an owned or open card uses it at once; tapping a locked card
 * selects it, and the big button buys it (or says what is still needed).
 * Cards are 120 design px tall and the buttons 88, so touch targets stay large.
 */
export class Hangar {
  readonly root = new Container();
  private readonly dim = new Graphics();
  private readonly cardsG = new Graphics();
  private readonly title = new Text({ text: themeCase(theme, "Hangar"), style: display(theme.scale.heading, { fill: colors.accent }) });
  private readonly balanceText = new Text({ text: "", style: display(40, { fill: colors.primary }) });
  private readonly rowLabels = { ship: label("Ships"), trail: label("Trails"), world: label("Worlds (open them with your best score)") };
  private readonly info = new Text({ text: "", style: body(theme.scale.body, { align: "center" }) });
  private readonly names: Text[] = [];
  private readonly statuses: Text[] = [];
  /** The action button: bright when it can do something, the secondary look when it cannot (a tap still says why not). */
  private readonly actionButton = new Button(theme, "", "primary", 440);
  private readonly actionOff = new Button(theme, "", "secondary", 440);
  private readonly backButton = new Button(theme, "Back", "secondary", 220);
  private cards: Card[] = [];
  private selected = "classic";
  private w = 1280;
  private h = 720;

  constructor(
    private readonly progress: Progress,
    /** Called after any change that should be saved. */
    private readonly onSave: () => void,
    /** Called when the equipped ship, trail or world changes, so the scene can redraw. */
    private readonly onLook: () => void,
    private readonly onSound: (kind: "buy" | "equip" | "no") => void,
  ) {
    this.root.visible = false;
    this.title.anchor.set(0.5);
    this.balanceText.anchor.set(0, 0.5);
    this.info.anchor.set(0.5);
    this.root.addChild(this.dim, this.title, this.balanceText, this.rowLabels.ship, this.rowLabels.trail, this.rowLabels.world, this.cardsG);
    this.cards = [
      ...ITEMS.map((item): Card => ({ id: item.id, slot: { kind: item.kind, item }, x: 0, y: 0 })),
      ...WORLDS.map((world): Card => ({ id: world.id, slot: { kind: "world", world }, x: 0, y: 0 })),
    ];
    for (let i = 0; i < this.cards.length; i++) {
      const n = new Text({ text: "", style: display(theme.scale.caption) });
      n.anchor.set(0.5);
      const st = new Text({ text: "", style: display(theme.scale.caption) });
      st.anchor.set(0.5);
      this.names.push(n);
      this.statuses.push(st);
      this.root.addChild(n, st);
    }
    this.root.addChild(this.info, this.actionButton.root, this.actionOff.root, this.backButton.root);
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
    this.dim.clear().rect(0, 0, w, h).fill({ color: colors.overlay, alpha: 0.9 });
    this.title.position.set(w / 2, 46);
    const rowW = PER_ROW * CARD_W + (PER_ROW - 1) * GAP;
    const x0 = w / 2 - rowW / 2;
    this.balanceText.position.set(x0, 46);
    // Bottom-left anchored just above the cards: a top-anchored label ran a few pixels under the card tops.
    for (const k of ["ship", "trail", "world"] as const) {
      this.rowLabels[k].anchor.set(0, 1);
      this.rowLabels[k].position.set(x0, ROW_Y[k] - 8);
    }
    const used = { ship: 0, trail: 0, world: 0 };
    for (const c of this.cards) {
      const kind = c.slot.kind;
      const count = kind === "world" ? WORLDS.length : ITEMS.filter((i) => i.kind === kind).length;
      // Rows with fewer cards are centred.
      const start = w / 2 - (count * CARD_W + (count - 1) * GAP) / 2;
      c.x = start + used[kind]++ * (CARD_W + GAP);
      c.y = ROW_Y[kind];
    }
    this.info.position.set(w / 2, h - 124);
    this.backButton.place(w / 2 - 260, h - 56);
    this.actionButton.place(w / 2 + 160, h - 56);
    this.actionOff.place(w / 2 + 160, h - 56);
  }

  /** Handles one frame. `pressed` is true on the frame a tap or click begins. */
  update(p: { x: number; y: number }, pressed: boolean): HangarResult {
    if (!this.root.visible || !pressed) return null;
    if (this.backButton.contains(p)) return "back";
    if (this.actionButton.contains(p) || this.actionOff.contains(p)) {
      this.act();
      return null;
    }
    const card = this.cards.find((c) => p.x >= c.x && p.x <= c.x + CARD_W && p.y >= c.y && p.y <= c.y + CARD_H);
    if (card) {
      this.selected = card.id;
      // Owned or open cards are used on the same tap.
      if (this.use(card)) {
        this.onSave();
        this.onLook();
        this.onSound("equip");
      }
      this.refreshButtons();
    }
    return null;
  }

  /** Equips a ship or trail, or selects a world, if it is available. Returns true if something changed. */
  private use(card: Card): boolean {
    const s = card.slot;
    if (s.kind === "world") return selectWorld(this.progress, s.world.id);
    return isOwned(this.progress, s.item.id) && equip(this.progress, s.item.id);
  }

  private act(): void {
    const card = this.cards.find((c) => c.id === this.selected);
    if (!card) return;
    const s = card.slot;
    if (s.kind !== "world" && !isOwned(this.progress, s.item.id)) {
      if (buy(this.progress, s.item.id)) {
        equip(this.progress, s.item.id);
        this.onSave();
        this.onLook();
        this.onSound("buy");
      } else this.onSound("no");
    } else if (this.use(card)) {
      this.onSave();
      this.onLook();
      this.onSound("equip");
    } else if (s.kind === "world" && !isWorldOpen(this.progress, s.world.id)) this.onSound("no");
    this.refreshButtons();
  }

  private refreshButtons(): void {
    const p = this.progress;
    const card = this.cards.find((c) => c.id === this.selected) ?? this.cards[0]!;
    const s = card.slot;
    let text: string;
    let live = true;
    let info: string;
    if (s.kind === "world") {
      if (!isWorldOpen(p, s.world.id)) {
        text = `Best ${s.world.unlockBest} to open`;
        live = false;
        info = `${s.world.name}  ·  your best is ${p.best}`;
      } else {
        const on = p.world === s.world.id;
        text = on ? "Selected" : "Select";
        live = !on;
        info = `${s.world.name}  ·  new hazards from score ${s.world.rules.satelliteAt}`;
      }
    } else if (isOwned(p, s.item.id)) {
      const on = isEquipped(p, s.item.id);
      text = on ? "Equipped" : "Equip";
      live = !on;
      info = s.item.name;
    } else if (canAfford(p, s.item.id)) {
      text = `Buy  ◆ ${s.item.price}`;
      info = `${s.item.name}  ·  ◆ ${s.item.price}`;
    } else {
      text = `Need ◆ ${s.item.price - balance(p)} more`;
      live = false;
      info = `${s.item.name}  ·  ◆ ${s.item.price}`;
    }
    this.actionButton.setText(text);
    this.actionOff.setText(text);
    this.actionButton.root.visible = live;
    this.actionOff.root.visible = !live;
    this.actionOff.root.alpha = 0.7;
    this.info.text = info;
  }

  /** Redraws the cards. Call once per frame while visible. */
  draw(time: number): void {
    if (!this.root.visible) return;
    const p = this.progress;
    this.balanceText.text = `◆ ${balance(p)}`;
    const g = this.cardsG.clear();
    this.cards.forEach((c, i) => {
      const s = c.slot;
      let available: boolean;
      let current: boolean;
      let name: string;
      let status: string;
      let statusColor: string;
      if (s.kind === "world") {
        available = isWorldOpen(p, s.world.id);
        current = p.world === s.world.id;
        name = s.world.name;
        status = current ? "SELECTED" : available ? "OPEN" : `BEST ${s.world.unlockBest}`;
        statusColor = current ? colors.accent : available ? colors.text : colors.textMuted;
      } else {
        available = isOwned(p, s.item.id);
        current = isEquipped(p, s.item.id);
        name = s.item.name;
        status = current ? "EQUIPPED" : available ? "OWNED" : `◆ ${s.item.price}`;
        statusColor = current ? colors.accent : available ? colors.text : canAfford(p, s.item.id) ? colors.primary : colors.textMuted;
      }
      const sel = c.id === this.selected;
      drawPanel(g, theme, c.x, c.y, CARD_W, CARD_H);
      // A selected card gets a bright frame, the equipped one a lighter frame.
      if (sel || current) g.roundRect(c.x, c.y, CARD_W, CARD_H, theme.shape.panel).stroke({ color: sel ? colors.primary : colors.accent, width: theme.shape.outline + 1 });
      this.drawPreview(g, s, c.x + CARD_W / 2, c.y + 30, time, available);
      const n = this.names[i]!;
      n.text = name;
      n.text = themeCase(theme, name);
      n.position.set(c.x + CARD_W / 2, c.y + 69);
      n.alpha = available ? 1 : 0.7;
      const st = this.statuses[i]!;
      st.text = status;
      st.style.fill = statusColor;
      st.position.set(c.x + CARD_W / 2, c.y + 103);
    });
  }

  private drawPreview(g: Graphics, slot: Slot, cx: number, cy: number, time: number, available: boolean): void {
    const a = available ? 1 : 0.55;
    if (slot.kind === "ship") {
      const spin = time * 0.8;
      drawShip(g, slot.item, cx, cy, Math.cos(spin), Math.sin(spin), 1.5, a);
    } else if (slot.kind === "trail") {
      const item = slot.item;
      for (let i = 6; i >= 1; i--) g.circle(cx - 14 - i * 11, cy + Math.sin(time * 3 + i * 0.7) * 4, Math.max(2, 9 - i)).fill({ color: trailColor(item, i, time), alpha: a * (1 - i / 8) });
      g.circle(cx + 18, cy, 9).fill({ color: colors.text, alpha: a });
    } else {
      const w = slot.world;
      g.roundRect(cx - 60, cy - 28, 120, 56, objectRadius(theme, 120, 56)).fill({ color: w.bg, alpha: a });
      g.circle(cx, cy, 20).fill({ color: w.planet, alpha: a });
      g.circle(cx, cy, 30).stroke({ color: w.ringActive, width: 2, alpha: a });
      g.circle(cx + Math.cos(time) * 30, cy + Math.sin(time) * 30, 4).fill({ color: colors.text, alpha: a });
    }
  }
}

function label(text: string): Text {
  return new Text({ text, style: body(theme.scale.caption, { fill: colors.textMuted }) });
}
