import type { Progress } from "./progress";

/**
 * The stardust shop: cosmetic ships and trails only, so nothing changes how the
 * game plays. Prices are tuned against the personas in shop.test.ts: a novice
 * collects about 7 stardust a run, an average player about 12, an expert about
 * 16, so the first unlock is within about 3 runs and the last takes roughly 90
 * average runs.
 */
export type ItemKind = "ship" | "trail";
export type ShipShape = "arrow" | "dart" | "wing";
export type TrailStyle = "plain" | "rainbow" | "ghost";

export interface ShopItem {
  id: string;
  kind: ItemKind;
  name: string;
  price: number;
  /** Main colour: ship hull or trail dots. */
  color: string;
  /** Second colour: ship trim, or the second trail colour. */
  accent: string;
  shape?: ShipShape;
  trailStyle?: TrailStyle;
}

export const DEFAULT_SHIP = "classic";
export const DEFAULT_TRAIL = "spark";

export const ITEMS: readonly ShopItem[] = [
  { id: "classic", kind: "ship", name: "Classic", price: 0, color: "#ffffff", accent: "#ffd166", shape: "arrow" },
  { id: "scout", kind: "ship", name: "Scout", price: 15, color: "#7cf3ff", accent: "#ffffff", shape: "arrow" },
  { id: "ember", kind: "ship", name: "Ember", price: 50, color: "#ff8a5b", accent: "#ffd166", shape: "dart" },
  { id: "nova", kind: "ship", name: "Nova", price: 120, color: "#ff6bd6", accent: "#ffffff", shape: "wing" },
  { id: "aurora", kind: "ship", name: "Aurora", price: 260, color: "#8dffc9", accent: "#a78bff", shape: "wing" },
  { id: "spark", kind: "trail", name: "Spark", price: 0, color: "#ffd166", accent: "#ffd166", trailStyle: "plain" },
  { id: "frost", kind: "trail", name: "Frost", price: 30, color: "#7cf3ff", accent: "#ffffff", trailStyle: "plain" },
  { id: "rose", kind: "trail", name: "Rose", price: 80, color: "#ff6bd6", accent: "#ff4d6d", trailStyle: "plain" },
  { id: "prism", kind: "trail", name: "Prism", price: 180, color: "#ff4d6d", accent: "#4ad0ff", trailStyle: "rainbow" },
  { id: "ghost", kind: "trail", name: "Ghost", price: 380, color: "#ffffff", accent: "#b9c3ff", trailStyle: "ghost" },
];

export function itemById(id: string): ShopItem | undefined {
  return ITEMS.find((i) => i.id === id);
}

export function ships(): ShopItem[] {
  return ITEMS.filter((i) => i.kind === "ship");
}

export function trails(): ShopItem[] {
  return ITEMS.filter((i) => i.kind === "trail");
}

/** Stardust left to spend: lifetime collected minus lifetime spent. */
export function balance(p: Progress): number {
  return p.stardust - p.spent;
}

export function isOwned(p: Progress, id: string): boolean {
  const item = itemById(id);
  return !!item && (item.price === 0 || p.owned.includes(id));
}

export function isEquipped(p: Progress, id: string): boolean {
  return p.ship === id || p.trail === id;
}

export function canAfford(p: Progress, id: string): boolean {
  const item = itemById(id);
  return !!item && balance(p) >= item.price;
}

/** Buys an item if it exists, is not owned and is affordable. Returns true if bought. */
export function buy(p: Progress, id: string): boolean {
  const item = itemById(id);
  if (!item || isOwned(p, id) || balance(p) < item.price) return false;
  p.spent += item.price;
  p.owned.push(id);
  return true;
}

/** Equips an owned item in its slot. Returns true if it changed. */
export function equip(p: Progress, id: string): boolean {
  const item = itemById(id);
  if (!item || !isOwned(p, id)) return false;
  if (item.kind === "ship") {
    if (p.ship === id) return false;
    p.ship = id;
  } else {
    if (p.trail === id) return false;
    p.trail = id;
  }
  return true;
}

/** The cheapest item the player does not own yet, or undefined if they own everything. */
export function nextUnlock(p: Progress): ShopItem | undefined {
  return ITEMS.filter((i) => !isOwned(p, i.id)).sort((a, b) => a.price - b.price)[0];
}

/** True if something new can be bought right now (drives the "Hangar" badge). */
export function hasAffordableUnlock(p: Progress): boolean {
  const next = nextUnlock(p);
  return !!next && balance(p) >= next.price;
}

/** Trail dot colour for the i-th dot behind the ship (1 = nearest). */
export function trailColor(item: ShopItem, i: number, time: number): string {
  if (item.trailStyle !== "rainbow") return i % 2 === 0 ? item.accent : item.color;
  const hue = ((time * 120 + i * 40) % 360 + 360) % 360;
  return `hsl(${hue.toFixed(0)}, 90%, 62%)`;
}
