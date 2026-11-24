import { Opponent, type Policy } from "@bg/ai";
import type { Rng } from "@bg/core";
import type { World } from "./world";

/**
 * Rival rulers. The Opponent picks a kind of move each "think"; a planner
 * turns that into a concrete send. Personality = which kinds it prefers.
 *
 * Actions: 0 wait, 1 attack, 2 reinforce the front, 3 expand to neutral.
 */
export const ACTION_COUNT = 4;

export interface Move {
  from: number;
  to: number;
  fraction: number;
}

export interface Personality {
  aggression: number;
  caution: number;
  greed: number;
}

export interface Rival {
  name: string;
  motto: string;
  color: string;
  /** Seconds between decisions (lower = faster reactions). */
  thinkS: number;
  mistakeRate: number;
  /** Extra troops it wants over the defender before attacking (safety margin). */
  margin: number;
  personality: Personality;
}

export const RIVALS: Rival[] = [
  { name: "Captain Drift", motto: "Sails wherever the wind blows.", color: "#e9c46a", thinkS: 2.2, mistakeRate: 0.3, margin: 1, personality: { aggression: 0.4, caution: 0.2, greed: 0.5 } },
  { name: "Admiral Tide", motto: "Builds a wall, then waits.", color: "#e76f51", thinkS: 1.7, mistakeRate: 0.1, margin: 4, personality: { aggression: 0.55, caution: 0.6, greed: 0.7 } },
  { name: "Queen Undertow", motto: "Strikes where you are thinnest.", color: "#9d4edd", thinkS: 0.6, mistakeRate: 0, margin: 6, personality: { aggression: 0.75, caution: 0.65, greed: 0.9 } },
];

const arrivalGrowth = (w: World, from: number, to: number) => {
  const t = w.towns[to]!;
  if (t.owner === -1) return 0;
  return (w.distance(from, to) / 150) * 0.55 * t.size;
};

/** Best concrete move of a kind for `me`, or null. */
export function plan(w: World, me: 0 | 1, kind: number, margin: number): Move | null {
  const mine = w.townsOf(me);
  let best: (Move & { score: number }) | null = null;
  const consider = (m: Move, score: number) => {
    if (!best || score > best.score) best = { ...m, score };
  };
  for (const src of mine) {
    for (const n of w.neighbours[src.id]!) {
      const dst = w.towns[n]!;
      const available = Math.floor(src.troops * 0.8);
      if (kind === 1 && dst.owner !== me && dst.owner !== -1) {
        const need = dst.troops + arrivalGrowth(w, src.id, n) + margin;
        if (available > need) consider({ from: src.id, to: n, fraction: 0.8 }, dst.size * 10 - dst.troops - w.distance(src.id, n) / 50);
      } else if (kind === 3 && dst.owner === -1) {
        const need = dst.troops + margin;
        if (available > need) consider({ from: src.id, to: n, fraction: Math.min(0.8, (need + 2) / Math.max(1, src.troops)) }, dst.size * 10 - dst.troops);
      } else if (kind === 2 && dst.owner === me) {
        // Move troops from a safe rear town towards a town that borders an enemy.
        const srcSafe = !w.neighbours[src.id]!.some((k) => w.towns[k]!.owner !== me);
        const dstFront = w.neighbours[n]!.some((k) => w.towns[k]!.owner !== me && w.towns[k]!.owner !== -1);
        if (srcSafe && dstFront && src.troops >= 6) consider({ from: src.id, to: n, fraction: 0.7 }, src.troops);
      }
    }
  }
  return best;
}

/** Observation: which kinds of move are possible right now, plus relative strength. */
export function observe(w: World, me: 0 | 1, margin: number): Float32Array {
  const opp = me === 0 ? 1 : 0;
  return Float32Array.from([
    plan(w, me, 1, margin) ? 1 : 0,
    plan(w, me, 2, margin) ? 1 : 0,
    plan(w, me, 3, margin) ? 1 : 0,
    w.strength(me) / Math.max(1, w.strength(opp)),
  ]);
}

export function personalityPolicy(p: Personality, random: () => number): Policy {
  return (o) => {
    const [canAttack = 0, canReinforce = 0, canExpand = 0, ratio = 1] = o;
    if (canAttack && random() < p.aggression + (ratio > 1.3 ? 0.2 : 0)) return 1;
    if (canExpand && random() < p.greed) return 3;
    if (canReinforce && random() < p.caution) return 2;
    if (canAttack && random() < p.aggression * 0.5) return 1;
    return 0;
  };
}

/** Drives one side of a World. Call `update` every step. */
export class RivalController {
  private readonly opponent: Opponent;
  private timer: number;

  constructor(
    readonly rival: Rival,
    readonly side: 0 | 1,
    rng: Rng,
  ) {
    const random = () => rng.next();
    this.opponent = new Opponent(
      ACTION_COUNT,
      { temperature: 0, reactionSteps: 0, mistakeRate: rival.mistakeRate },
      random,
      personalityPolicy(rival.personality, random),
    );
    this.timer = rival.thinkS * (0.5 + random());
  }

  update(w: World, dt: number): void {
    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = this.rival.thinkS;
    const action = this.opponent.act(observe(w, this.side, this.rival.margin));
    if (action === 0) return;
    const m = plan(w, this.side, action, this.rival.margin);
    if (m) w.send(this.side, m.from, m.to, m.fraction);
  }
}
