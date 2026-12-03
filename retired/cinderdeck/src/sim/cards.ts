/**
 * Card data. Pure data, no Pixi. A card in a deck is `{ id, up }`; upgrading adds 30% (rounded up) to damage, block,
 * burn, thorns and heal. Draw and energy are never changed, so a card with only those cannot be upgraded.
 */

export type CardType = "attack" | "skill" | "junk";
export type CardTarget = "enemy" | "all" | "self";
export type DeckId = "cinder" | "ward" | "spark";

export interface CardDef {
  id: string;
  name: string;
  cost: number;
  type: CardType;
  target: CardTarget;
  /** Which pool the card belongs to: basic starters, shared with every deck, or one starter deck. */
  owner: "basic" | "shared" | DeckId | "junk";
  dmg?: number;
  /** Times the damage is dealt (default 1). */
  hits?: number;
  block?: number;
  burn?: number;
  thorns?: number;
  draw?: number;
  energy?: number;
  heal?: number;
  exhaust?: boolean;
}

export interface CardInst {
  id: string;
  up: boolean;
}

export const CARD_LIST: readonly CardDef[] = [
  // Basics: in every starter deck, never offered as a reward.
  { id: "strike", name: "Strike", cost: 1, type: "attack", target: "enemy", owner: "basic", dmg: 6 },
  { id: "guard", name: "Guard", cost: 1, type: "skill", target: "self", owner: "basic", block: 5 },
  // Shared: offered to every deck once unlocked (the first six start unlocked).
  { id: "cleave", name: "Cleave", cost: 1, type: "attack", target: "all", owner: "shared", dmg: 5 },
  { id: "heavy-blow", name: "Heavy Blow", cost: 2, type: "attack", target: "enemy", owner: "shared", dmg: 14 },
  { id: "flurry", name: "Flurry", cost: 1, type: "attack", target: "enemy", owner: "shared", dmg: 4, hits: 2 },
  { id: "bulwark", name: "Bulwark", cost: 2, type: "skill", target: "self", owner: "shared", block: 13 },
  { id: "quick-step", name: "Quick Step", cost: 0, type: "skill", target: "self", owner: "shared", block: 3, draw: 1 },
  { id: "pommel", name: "Pommel", cost: 1, type: "attack", target: "enemy", owner: "shared", dmg: 5, draw: 1 },
  { id: "rally", name: "Rally", cost: 1, type: "skill", target: "self", owner: "shared", draw: 2 },
  { id: "surge", name: "Surge", cost: 0, type: "skill", target: "self", owner: "shared", energy: 1, exhaust: true },
  { id: "brand", name: "Brand", cost: 1, type: "skill", target: "enemy", owner: "shared", burn: 4 },
  { id: "hex-shield", name: "Hex Shield", cost: 2, type: "skill", target: "self", owner: "shared", block: 8, thorns: 3 },
  { id: "spark", name: "Spark", cost: 0, type: "attack", target: "enemy", owner: "shared", dmg: 3 },
  { id: "sweep", name: "Sweep", cost: 2, type: "attack", target: "all", owner: "shared", dmg: 9 },
  // Cinder: burn.
  { id: "kindle", name: "Kindle", cost: 1, type: "skill", target: "enemy", owner: "cinder", burn: 5 },
  { id: "flare", name: "Flare", cost: 1, type: "attack", target: "enemy", owner: "cinder", dmg: 5, burn: 3 },
  { id: "smolder", name: "Smolder", cost: 0, type: "skill", target: "enemy", owner: "cinder", burn: 3 },
  { id: "ash-wave", name: "Ash Wave", cost: 2, type: "skill", target: "all", owner: "cinder", burn: 3 },
  { id: "pyre", name: "Pyre", cost: 2, type: "attack", target: "enemy", owner: "cinder", dmg: 9, burn: 4 },
  { id: "inferno", name: "Inferno", cost: 3, type: "skill", target: "all", owner: "cinder", burn: 6, exhaust: true },
  { id: "cinder-skin", name: "Cinder Skin", cost: 1, type: "skill", target: "enemy", owner: "cinder", block: 8, burn: 3 },
  { id: "cinder-wave", name: "Cinder Wave", cost: 1, type: "attack", target: "all", owner: "cinder", dmg: 4, burn: 2 },
  // Ward: block and thorns.
  { id: "spike-wall", name: "Spike Wall", cost: 1, type: "skill", target: "self", owner: "ward", block: 6, thorns: 2 },
  { id: "shield-bash", name: "Shield Bash", cost: 1, type: "attack", target: "enemy", owner: "ward", dmg: 5, block: 3 },
  { id: "counter", name: "Counter", cost: 1, type: "skill", target: "self", owner: "ward", thorns: 4 },
  { id: "iron-hide", name: "Iron Hide", cost: 2, type: "skill", target: "self", owner: "ward", block: 11, thorns: 3 },
  { id: "fortress", name: "Fortress", cost: 3, type: "skill", target: "self", owner: "ward", block: 22, exhaust: true },
  { id: "reprisal", name: "Reprisal", cost: 2, type: "attack", target: "all", owner: "ward", dmg: 6, block: 6 },
  { id: "mend", name: "Mend", cost: 1, type: "skill", target: "self", owner: "ward", heal: 5, exhaust: true },
  { id: "parry", name: "Parry", cost: 0, type: "skill", target: "self", owner: "ward", block: 4 },
  // Spark: cheap cards and draw.
  { id: "jolt", name: "Jolt", cost: 0, type: "attack", target: "enemy", owner: "spark", dmg: 4 },
  { id: "recycle", name: "Recycle", cost: 0, type: "skill", target: "self", owner: "spark", draw: 1 },
  { id: "arc", name: "Arc", cost: 0, type: "attack", target: "enemy", owner: "spark", dmg: 2, draw: 1 },
  { id: "static", name: "Static", cost: 1, type: "attack", target: "enemy", owner: "spark", dmg: 3, hits: 3 },
  { id: "overclock", name: "Overclock", cost: 1, type: "skill", target: "self", owner: "spark", draw: 3, exhaust: true },
  { id: "chain", name: "Chain", cost: 1, type: "attack", target: "all", owner: "spark", dmg: 5, draw: 1 },
  { id: "capacitor", name: "Capacitor", cost: 0, type: "skill", target: "self", owner: "spark", energy: 2, exhaust: true },
  { id: "discharge", name: "Discharge", cost: 2, type: "attack", target: "enemy", owner: "spark", dmg: 15 },
  // Junk added by enemies.
  { id: "ash", name: "Ash", cost: 1, type: "junk", target: "self", owner: "junk", exhaust: true },
];

export const CARDS: Readonly<Record<string, CardDef>> = Object.fromEntries(CARD_LIST.map((c) => [c.id, c]));

export function cardDef(id: string): CardDef {
  const c = CARDS[id];
  if (!c) throw new Error(`unknown card ${id}`);
  return c;
}

/** +30% rounded up. */
export const upgraded = (n: number): number => Math.ceil(n * 1.3);

export function canUpgrade(id: string): boolean {
  const c = cardDef(id);
  return c.dmg !== undefined || c.block !== undefined || c.burn !== undefined || c.thorns !== undefined || c.heal !== undefined;
}

/** The numbers of a card in a deck, with the upgrade applied. */
export function numbers(inst: CardInst): { dmg: number; hits: number; block: number; burn: number; thorns: number; heal: number; draw: number; energy: number } {
  const c = cardDef(inst.id);
  const f = (n: number | undefined): number => (n === undefined ? 0 : inst.up ? upgraded(n) : n);
  return { dmg: f(c.dmg), hits: c.hits ?? 1, block: f(c.block), burn: f(c.burn), thorns: f(c.thorns), heal: f(c.heal), draw: c.draw ?? 0, energy: c.energy ?? 0 };
}

/** One line of rules text, shown at 1.6x when a card is raised. */
export function describe(inst: CardInst): string {
  const c = cardDef(inst.id);
  const n = numbers(inst);
  // Effects on enemies read together; "ALL:" in front means every enemy gets them.
  const onEnemy: string[] = [];
  if (n.dmg > 0) onEnemy.push(n.hits > 1 ? `Deal ${n.dmg} x${n.hits}` : `Deal ${n.dmg}`);
  if (n.burn > 0) onEnemy.push(`Burn ${n.burn}`);
  const parts: string[] = [];
  if (onEnemy.length > 0) parts.push((c.target === "all" ? "ALL: " : "") + onEnemy.join(", "));
  if (n.block > 0) parts.push(`Block ${n.block}`);
  if (n.thorns > 0) parts.push(`Thorns ${n.thorns}`);
  if (n.heal > 0) parts.push(`Heal ${n.heal}`);
  if (n.draw > 0) parts.push(`Draw ${n.draw}`);
  if (n.energy > 0) parts.push(`+${n.energy} energy`);
  if (c.type === "junk") parts.push("Does nothing");
  if (c.exhaust) parts.push("Exhaust");
  return parts.join(". ");
}

/** The big number on the card face: the main effect in a few characters. */
export function faceLabel(inst: CardInst): { big: string; small: string } {
  const c = cardDef(inst.id);
  const n = numbers(inst);
  if (c.type === "junk") return { big: "-", small: "Junk" };
  if (n.dmg > 0) return { big: n.hits > 1 ? `${n.dmg}x${n.hits}` : `${n.dmg}`, small: c.target === "all" ? "Damage all" : "Damage" };
  if (n.block > 0) return { big: `${n.block}`, small: "Block" };
  if (n.burn > 0) return { big: `${n.burn}`, small: "Burn" };
  if (n.thorns > 0) return { big: `${n.thorns}`, small: "Thorns" };
  if (n.heal > 0) return { big: `${n.heal}`, small: "Heal" };
  if (n.draw > 0) return { big: `+${n.draw}`, small: "Draw" };
  return { big: `+${n.energy}`, small: "Energy" };
}

export interface StarterDeck {
  id: DeckId;
  name: string;
  blurb: string;
  cards: readonly string[];
}

export const STARTER_DECKS: readonly StarterDeck[] = [
  { id: "cinder", name: "Cinder", blurb: "Burn builds up, then wins alone", cards: ["strike", "strike", "guard", "guard", "cinder-skin", "cinder-skin", "kindle", "kindle", "flare", "flare"] },
  { id: "ward", name: "Ward", blurb: "Block and thorns, slow and safe", cards: ["strike", "strike", "strike", "guard", "guard", "guard", "spike-wall", "spike-wall", "shield-bash", "counter"] },
  { id: "spark", name: "Spark", blurb: "Cheap cards, many plays a turn", cards: ["strike", "strike", "strike", "guard", "guard", "guard", "jolt", "jolt", "recycle", "arc"] },
];

export function starterDeck(id: DeckId): CardInst[] {
  const d = STARTER_DECKS.find((s) => s.id === id)!;
  return d.cards.map((c) => ({ id: c, up: false }));
}

/** Cards owned from the first run: every starter card, plus the first six shared cards. */
export const FREE_CARDS: readonly string[] = [...new Set([...STARTER_DECKS.flatMap((d) => d.cards), "cleave", "heavy-blow", "flurry", "bulwark", "quick-step", "pommel"])];

/** The vault, in the fixed order cards unlock. Cost is 20 each for the first 6, 30 for the next 8 and 45 for the rest. */
export const VAULT: readonly string[] = (() => {
  const locked = CARD_LIST.filter((c) => c.owner !== "junk" && c.owner !== "basic" && !FREE_CARDS.includes(c.id)).map((c) => c.id);
  // A fixed, designed order: shared cards first (useful to all), then each deck's cards interleaved.
  const rank = (id: string): number => {
    const o = cardDef(id).owner;
    return o === "shared" ? 0 : 1;
  };
  const shared = locked.filter((id) => rank(id) === 0);
  const per = (d: DeckId): string[] => locked.filter((id) => cardDef(id).owner === d);
  const mixed: string[] = [];
  const lists = [per("cinder"), per("ward"), per("spark")];
  for (let i = 0; lists.some((l) => i < l.length); i++) for (const l of lists) if (l[i]) mixed.push(l[i]!);
  return [...shared.slice(0, 3), ...mixed.slice(0, 6), ...shared.slice(3), ...mixed.slice(6)];
})();

/** Ash cost of vault slot `i` (0-based). */
export function vaultCost(i: number): number {
  return i < 6 ? 20 : i < 14 ? 30 : 45;
}

/** Total Ash to unlock everything. */
export function vaultTotal(): number {
  return VAULT.reduce((sum, _, i) => sum + vaultCost(i), 0);
}
