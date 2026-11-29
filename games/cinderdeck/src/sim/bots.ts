/**
 * Bots for tests and the autoplay hook. A bot looks at a run and returns the next action. `greedy` plays the way a
 * sensible beginner does (kill when it can, block when the shown attack would hurt, otherwise hit); `random` plays any
 * legal action. Neither cheats: both read only what the player can see.
 */
import type { SimAdapter } from "@bg/core/sim-harness";
import { hashSeed } from "@bg/core/rng";
import { incomingDamage, intentDamage, intentOf, livingEnemies, nextRandom, type Fight } from "./battle";
import { cardDef, FREE_CARDS, numbers, type CardInst, type DeckId } from "./cards";
import { act, newRun, upgradable, type Action, type Run } from "./run";

export type Bot = (run: Run) => Action;

/** A rough worth for a card in a deck, used to pick rewards and upgrades. Higher is better. */
export function cardWorth(inst: CardInst): number {
  const c = cardDef(inst.id);
  if (c.type === "junk") return 0;
  const n = numbers(inst);
  const aoe = c.target === "all" ? 1.8 : 1;
  const raw = n.dmg * n.hits * aoe + n.block * 0.9 + n.burn * (c.target === "all" ? 3.6 : 2) + n.thorns * 2.5 + n.draw * 3 + n.energy * 4 + n.heal * 0.7;
  return raw / (c.cost + 0.5);
}

interface Play {
  hand: number;
  target: number;
  score: number;
}

function planPlays(f: Fight): Play[] {
  const alive = livingEnemies(f);
  const incoming = incomingDamage(f);
  const need = Math.max(0, incoming - f.block);
  const plays: Play[] = [];
  const cheapLeft = (cost: number): boolean => f.hand.some((c, i) => cardDef(c.id).cost > 0 && cardDef(c.id).cost <= f.energy - cost && i >= 0);
  f.hand.forEach((inst, hi) => {
    const c = cardDef(inst.id);
    if (c.type === "junk" || c.cost > f.energy) return;
    const n = numbers(inst);
    const targets = c.target === "enemy" ? alive.map((e) => e.uid) : [-1];
    for (const t of targets) {
      let v = 0;
      const hit = c.target === "all" ? alive : c.target === "enemy" ? [f.enemies[t]!] : [];
      for (const e of hit) {
        const intent = intentOf(f, e);
        const d = intentDamage(e, intent);
        const threat = d.per * d.hits;
        if (n.dmg > 0) {
          const total = n.dmg * n.hits;
          const eff = Math.min(total, e.hp + e.block);
          v += eff * 0.8;
          if (total >= e.hp + e.block) v += 4 + threat * 1.2;
        }
        if (n.burn > 0) {
          const worth = Math.min((e.burn + n.burn) * (e.burn + n.burn + 1) / 2, e.hp) - Math.min(e.burn * (e.burn + 1) / 2, e.hp);
          v += worth * 0.85;
        }
      }
      if (n.block > 0) v += Math.min(n.block, need - f.block > 0 ? need : 0) * 1.1 + (need > 0 ? 0 : n.block * 0.1);
      if (n.thorns > 0) {
        const hits = alive.reduce((s, e) => s + intentDamage(e, intentOf(f, e)).hits, 0);
        v += n.thorns * (hits + 1.5);
      }
      if (n.heal > 0) v += Math.min(n.heal, f.maxHp - f.hp) * 0.9;
      if (n.draw > 0) v += cheapLeft(c.cost) || c.cost === 0 ? n.draw * 2.5 : n.draw * 0.5;
      if (n.energy > 0) v += f.hand.some((h, i) => i !== hi && cardDef(h.id).cost > f.energy - c.cost) ? 4 : 0.5;
      plays.push({ hand: hi, target: t, score: v / (c.cost + 0.35) });
    }
  });
  return plays;
}

/** Plays the best-scoring card while anything useful is left, then ends the turn. Takes cards that raise the deck's average. */
export const greedy: Bot = (run) => {
  if (run.phase === "fight") {
    const f = run.fight!;
    const plays = planPlays(f).filter((p) => p.score > 0.6);
    plays.sort((a, b) => b.score - a.score || a.hand - b.hand);
    const best = plays[0];
    return best ? { t: "play", hand: best.hand, target: best.target } : { t: "end" };
  }
  if (run.phase === "reward") {
    const deckAvg = run.deck.reduce((s, c) => s + cardWorth(c), 0) / run.deck.length;
    let bestI = -1;
    let bestW = -1;
    run.offers.forEach((id, i) => {
      const w = cardWorth({ id, up: false });
      if (w > bestW) {
        bestW = w;
        bestI = i;
      }
    });
    if (bestI >= 0 && bestW >= deckAvg * 0.95 && run.deck.length < 16) return { t: "pick", index: bestI };
    return { t: "skip" };
  }
  if (run.phase === "rest") {
    if (run.hp < run.maxHp * 0.55) return { t: "heal" };
    const ups = upgradable(run);
    if (ups.length === 0) return { t: "heal" };
    let best = ups[0]!;
    for (const i of ups) if (cardWorth({ ...run.deck[i]!, up: true }) - cardWorth(run.deck[i]!) > cardWorth({ ...run.deck[best]!, up: true }) - cardWorth(run.deck[best]!)) best = i;
    return { t: "upgrade", card: best };
  }
  return { t: "end" };
};

/** Any legal action, uniformly. Ends the turn as one option among the plays. */
export function randomBot(seed: number): Bot {
  const r = { rng: seed >>> 0 };
  const int = (n: number): number => Math.floor(nextRandom(r) * n);
  return (run) => {
    if (run.phase === "fight") {
      const f = run.fight!;
      const options: Action[] = [{ t: "end" }];
      f.hand.forEach((inst, hi) => {
        const c = cardDef(inst.id);
        if (c.cost > f.energy) return;
        if (c.target === "enemy") for (const e of livingEnemies(f)) options.push({ t: "play", hand: hi, target: e.uid });
        else options.push({ t: "play", hand: hi, target: -1 });
      });
      return options[int(options.length)]!;
    }
    if (run.phase === "reward") {
      const i = int(run.offers.length + 1);
      return i === run.offers.length ? { t: "skip" } : { t: "pick", index: i };
    }
    if (run.phase === "rest") {
      const ups = upgradable(run);
      return ups.length > 0 && int(2) === 0 ? { t: "upgrade", card: ups[int(ups.length)]! } : { t: "heal" };
    }
    return { t: "end" };
  };
}

export interface BotRunSummary {
  fights: number;
  won: boolean;
  hp: number;
  ash: number;
  deck: number;
  [key: string]: number | boolean;
}

export interface AdapterOptions {
  bot: (seed: number) => Bot;
  deckId?: DeckId;
  heat?: number;
  owned?: readonly string[];
}

/** One bot action per tick; progress is fights won, so a stuck bot is caught as a stall. */
export function botAdapter(o: AdapterOptions): SimAdapter<{ run: Run; bot: Bot }> {
  return {
    init: (seed) => ({ run: newRun({ seed, deckId: o.deckId, heat: o.heat, owned: o.owned ?? FREE_CARDS }), bot: o.bot(hashSeed(`bot:${seed}`)) }),
    tick: (s) => {
      const a = s.bot(s.run);
      if (act(s.run, a) === null) {
        // An illegal bot action must not stall the sim: take the safe action for the phase.
        act(s.run, s.run.phase === "reward" ? { t: "skip" } : s.run.phase === "rest" ? { t: "heal" } : { t: "end" });
      }
    },
    over: (s) => s.run.phase === "over",
    summary: (s): BotRunSummary => ({
      fights: s.run.stats.fightsWon + (s.run.won ? 0 : 1),
      won: s.run.won,
      hp: s.run.hp,
      ash: s.run.ash,
      deck: s.run.deck.length,
      cards: s.run.stats.maxCardsTurn,
    }),
    progress: (s) => s.run.stats.fightsWon * 1000 + s.run.deck.length,
  };
}

