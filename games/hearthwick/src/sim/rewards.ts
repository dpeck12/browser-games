import { Rng, hashSeed } from "@bg/core";
import { COLS, LUCKY_KINDLING_KIND, LUCKY_MOVES_KIND, LUCKY_NONE, NONE, idx, isTile, type State } from "./board";

/**
 * Variable rewards (design doc 2.3): a lucky tile now and then, and rare village decorations. Both are rolled from a seeded
 * `Rng` whose seed is the level and a save counter (the number of levels the player has won), never from the clock or
 * `Math.random`, so a test, a replay and a retry of the same level all see the same thing.
 */

/** Levels won since the last lucky tile was offered: below this none is offered. */
export const LUCKY_MIN_GAP = 2;
/** From this many levels since the last one, one is always offered. */
export const LUCKY_FORCE_GAP = 4;
const LUCKY_CHANCE_BY_GAP: Record<number, number> = { 2: 0.34, 3: 0.5 };

/** Chance a level offers a lucky tile, by levels won since the last one offered. One is offered every 3 to 5 levels, 4 on average. */
export function luckyChance(since: number): number {
  if (since < LUCKY_MIN_GAP) return 0;
  if (since >= LUCKY_FORCE_GAP) return 1;
  return LUCKY_CHANCE_BY_GAP[since] ?? 0;
}

/** Which lucky tile (LUCKY_*) a run of `levelId` offers, or LUCKY_NONE. */
export function rollLucky(levelId: number, counter: number, since: number): number {
  const rng = new Rng(hashSeed(`hearthwick:lucky:${levelId}:${counter}`));
  const offered = rng.next() < luckyChance(since);
  const kind = rng.next() < 0.5 ? LUCKY_MOVES_KIND : LUCKY_KINDLING_KIND;
  return offered ? kind : LUCKY_NONE;
}

/** Mark one plain tile in the middle rows as lucky. Returns its cell, or -1 when no tile qualifies. Same inputs, same cell. */
export function placeLucky(s: State, reward: number, counter: number): number {
  if (reward === LUCKY_NONE) return -1;
  const spots: number[] = [];
  for (let y = 1; y <= 5; y++) for (let x = 0; x < COLS; x++) {
    const i = idx(x, y);
    if (isTile(s.kind[i]!) && s.frost[i] === 0 && s.bonus[i] === NONE) spots.push(i);
  }
  if (spots.length === 0) return -1;
  const cell = new Rng(hashSeed(`hearthwick:luckycell:${s.level.id}:${counter}`)).pick(spots);
  s.lucky[cell] = reward;
  return cell;
}

export interface Decor {
  id: string;
  name: string;
  /** Building (0 to 8) it sits on. */
  building: number;
}

/** Collection ids `d1` to `d6` (see COLLECTION in meta.ts). */
export const DECOR: readonly Decor[] = [
  { id: "d1", name: "Cat on the Bakery roof", building: 0 },
  { id: "d2", name: "Bird on the Well roof", building: 1 },
  { id: "d3", name: "Flag on the Inn", building: 2 },
  { id: "d4", name: "Lantern at the Chapel door", building: 3 },
  { id: "d5", name: "Snowman by the Smithy", building: 4 },
  { id: "d6", name: "Bunting on the Market", building: 7 },
];

/** Chance that a cleared level drops a decoration you do not have yet. */
export const DECOR_CHANCE = 0.08;

/** The decoration a win of `levelId` drops (one you do not own), or null. */
export function rollDecor(levelId: number, counter: number, owned: (id: string) => boolean): Decor | null {
  const rng = new Rng(hashSeed(`hearthwick:decor:${levelId}:${counter}`));
  const hit = rng.next() < DECOR_CHANCE;
  const left = DECOR.filter((d) => !owned(d.id));
  const pick = left.length > 0 ? rng.pick(left) : null;
  return hit ? pick : null;
}
