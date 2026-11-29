/**
 * A run: the 12-fight climb. Plain data in, plain data out. `act` applies one action and returns what happened.
 * Same seed and same actions give the same run.
 */
import { hashSeed } from "@bg/core/rng";
import { beginEnemyPhase, enemyStep, finishEnemyPhase, newFight, nextRandom, playCard, type Fight, type FightEvent } from "./battle";
import { canUpgrade, cardDef, starterDeck, type CardInst, type DeckId } from "./cards";
import {
  ASH_PER_BOSS,
  ASH_PER_ELITE,
  ASH_PER_FIGHT,
  ASH_WIN_BONUS,
  REST_AFTER,
  fightKind,
  groupFor,
  heatRules,
} from "./enemies";

export type Phase = "fight" | "reward" | "rest" | "over";

export interface RunStats {
  fightsWon: number;
  elites: number;
  bossKills: number;
  noDamageFights: number;
  maxCardsTurn: number;
}

export interface Run {
  v: 1;
  seed: number;
  deckId: DeckId;
  heat: number;
  daily: boolean;
  /** The fight being played, or the one just won while a reward or rest is up. 1 to 12. */
  fightNo: number;
  phase: Phase;
  hp: number;
  maxHp: number;
  deck: CardInst[];
  /** Card ids the player owns, from which rewards are drawn. */
  owned: string[];
  fight: Fight | null;
  offers: string[];
  /** Ash earned so far this run. */
  ash: number;
  /** Times this run was reloaded mid-fight; reseeds the draw order. */
  reloads: number;
  reviveUsed: boolean;
  won: boolean;
  stats: RunStats;
}

export type Action =
  | { t: "play"; hand: number; target: number }
  | { t: "end" }
  | { t: "pick"; index: number }
  | { t: "skip" }
  | { t: "heal" }
  | { t: "upgrade"; card: number }
  | { t: "revive" };

export interface RunOptions {
  seed: number;
  deckId?: DeckId;
  heat?: number;
  daily?: boolean;
  owned: readonly string[];
}

export function newRun(o: RunOptions): Run {
  const heat = o.heat ?? 0;
  const rules = heatRules(heat);
  const run: Run = {
    v: 1,
    seed: o.seed >>> 0,
    deckId: o.deckId ?? "cinder",
    heat,
    daily: o.daily ?? false,
    fightNo: 1,
    phase: "fight",
    hp: rules.startHp,
    maxHp: rules.startHp,
    deck: starterDeck(o.deckId ?? "cinder"),
    owned: [...o.owned],
    fight: null,
    offers: [],
    ash: 0,
    reloads: 0,
    reviveUsed: false,
    won: false,
    stats: { fightsWon: 0, elites: 0, bossKills: 0, noDamageFights: 0, maxCardsTurn: 0 },
  };
  startFight(run);
  return run;
}

/** Cards the player can be offered: owned, not a basic, and from the shared pool or the run's own starter deck. */
export function rewardPool(run: Run): string[] {
  return run.owned.filter((id) => {
    const o = cardDef(id).owner;
    return o === "shared" || o === run.deckId;
  });
}

function fightSeed(run: Run, tag: number): number {
  return hashSeed(`${run.seed}:${run.fightNo}:${tag}:${run.reloads}`);
}

export function startFight(run: Run): void {
  // The enemy group depends on the seed and the fight number only, so a reload cannot change who you face.
  const g = { rng: hashSeed(`${run.seed}:${run.fightNo}:group`) };
  const pick = (n: number): number => Math.floor(nextRandom(g) * n);
  run.fight = newFight({
    fightNo: run.fightNo,
    heat: run.heat,
    deck: run.deck,
    hp: run.hp,
    maxHp: run.maxHp,
    enemies: groupFor(run.fightNo, pick),
    seed: fightSeed(run, 1),
  });
  run.phase = "fight";
}

/** Fight the run is on is over: pay out, then go to the reward, the rest or the end. */
function finishFight(run: Run): void {
  const f = run.fight!;
  run.stats.maxCardsTurn = Math.max(run.stats.maxCardsTurn, f.maxCardsTurn);
  if (f.over === "lose") {
    run.hp = 0;
    run.phase = "over";
    run.won = false;
    return;
  }
  run.hp = f.hp;
  const kind = fightKind(run.fightNo);
  run.stats.fightsWon++;
  if (f.damageTaken === 0) run.stats.noDamageFights++;
  run.ash += kind === "boss" ? ASH_PER_BOSS : kind === "elite" ? ASH_PER_ELITE : ASH_PER_FIGHT;
  if (kind === "elite") run.stats.elites++;
  if (kind === "boss") {
    run.stats.bossKills++;
    run.won = true;
    run.ash += ASH_WIN_BONUS;
    run.phase = "over";
    return;
  }
  run.offers = makeOffers(run);
  run.phase = "reward";
}

function makeOffers(run: Run): string[] {
  const rng = { rng: hashSeed(`${run.seed}:${run.fightNo}:offer`) };
  const pool = rewardPool(run).filter((id, i, a) => a.indexOf(id) === i);
  const out: string[] = [];
  const left = [...pool];
  while (out.length < 3 && left.length > 0) {
    out.push(left.splice(Math.floor(nextRandom(rng) * left.length), 1)[0]!);
  }
  return out;
}

function nextAfterReward(run: Run): void {
  if (REST_AFTER.includes(run.fightNo)) {
    run.phase = "rest";
    return;
  }
  run.fightNo++;
  startFight(run);
}

/** Upgradable cards in the deck, as deck indexes. */
export function upgradable(run: Run): number[] {
  return run.deck.map((c, i) => (!c.up && canUpgrade(c.id) ? i : -1)).filter((i) => i >= 0);
}

/** Applies one action. Returns the fight events it produced (empty outside a fight). Illegal actions do nothing and return null. */
export function act(run: Run, a: Action): FightEvent[] | null {
  if (run.phase === "over") {
    if (a.t === "revive" && !run.won && !run.reviveUsed && run.fight && run.fight.over === "lose") {
      run.reviveUsed = true;
      run.fight.over = null;
      run.fight.hp = Math.max(1, Math.round(run.maxHp * 0.2));
      run.phase = "fight";
      run.hp = run.fight.hp;
      run.fight.events = [];
      // The enemy phase was cut short by the fall: finish it (burn ticks) and start a fresh turn.
      finishEnemyPhase(run.fight);
      return run.fight.events;
    }
    return null;
  }
  if (run.phase === "fight") {
    const f = run.fight!;
    f.events = [];
    if (a.t === "play") {
      if (!playCard(f, a.hand, a.target)) return null;
    } else if (a.t === "end") {
      const events = beginEnemyTurn(run);
      for (;;) {
        const r = enemyTurnStep(run);
        events.push(...r.events);
        if (!r.more) break;
      }
      events.push(...finishEnemyTurn(run));
      return events;
    } else return null;
    const events = f.events;
    if (f.over) finishFight(run);
    return events;
  }
  if (run.phase === "reward") {
    if (a.t === "pick") {
      const id = run.offers[a.index];
      if (!id) return null;
      run.deck.push({ id, up: false });
    } else if (a.t === "skip") {
      run.hp = Math.min(run.maxHp, run.hp + heatRules(run.heat).skipHeal);
    } else return null;
    run.offers = [];
    nextAfterReward(run);
    return [];
  }
  // Rest.
  if (a.t === "heal") run.hp = Math.min(run.maxHp, run.hp + Math.round(run.maxHp * 0.3));
  else if (a.t === "upgrade") {
    const c = run.deck[a.card];
    if (!c || c.up || !canUpgrade(c.id)) return null;
    c.up = true;
  } else return null;
  run.fightNo++;
  startFight(run);
  return [];
}

/** Enemy phase, one step at a time for the screen. Events are those of the step. Each returns [] when the run is not in a fight. */
export function beginEnemyTurn(run: Run): FightEvent[] {
  if (run.phase !== "fight") return [];
  const f = run.fight!;
  f.events = [];
  beginEnemyPhase(f);
  return f.events;
}

export function enemyTurnStep(run: Run): { events: FightEvent[]; more: boolean } {
  if (run.phase !== "fight") return { events: [], more: false };
  const f = run.fight!;
  f.events = [];
  const more = enemyStep(f);
  if (f.over) finishFight(run);
  return { events: f.events, more: more && run.phase === "fight" };
}

export function finishEnemyTurn(run: Run): FightEvent[] {
  if (run.phase !== "fight") return [];
  const f = run.fight!;
  f.events = [];
  finishEnemyPhase(f);
  if (f.over) finishFight(run);
  return f.events;
}

/** Score for the daily and the end screen: fights won, plus the HP left, plus a bonus for the win. */
export function runScore(run: Run): number {
  return run.stats.fightsWon * 100 + run.hp + (run.won ? 500 : 0);
}

/** Ash banked when the run ends: what was earned, win bonus included. */
export const runAsh = (run: Run): number => run.ash;

