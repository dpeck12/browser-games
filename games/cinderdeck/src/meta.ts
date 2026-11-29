/**
 * The return loop for Cinderdeck, on the shared `Meta` (packages/core/src/meta.ts, #249): Ash and the vault, the
 * two locked decks, Heat, the daily run, the streak and 12 achievements. Pure logic, no Pixi.
 *
 * `Meta` has no spend method, so Ash is two counters: `ashEarned` and `ashSpent`. The balance is their difference.
 */
import { Meta, type AchievementDef } from "@bg/core/meta";
import type { SafeStorage } from "@bg/core/storage";
import { FREE_CARDS, STARTER_DECKS, VAULT, vaultCost, type DeckId } from "./sim/cards";
import { FIGHT_COUNT, MAX_HEAT } from "./sim/enemies";
import type { Run } from "./sim/run";
import { runScore } from "./sim/run";

export const STAT = {
  runs: "runs",
  wins: "wins",
  fights: "fights",
  dailies: "dailies",
  bossKills: "bossKills",
  cardsOneTurn: "cardsOneTurn",
  elites: "elites",
  noDamageFights: "noDamageFights",
  ashEarned: "ashEarned",
  ashSpent: "ashSpent",
  heatUnlocked: "heatUnlocked",
  bestFight: "bestFight",
} as const;

export const ACHIEVEMENTS: readonly AchievementDef[] = [
  { id: "runs-1", title: "First climb", stat: STAT.runs, target: 1 },
  { id: "runs-10", title: "Ten climbs", stat: STAT.runs, target: 10 },
  { id: "runs-25", title: "Tower regular", stat: STAT.runs, target: 25 },
  { id: "wins-1", title: "The Warden falls", stat: STAT.wins, target: 1 },
  { id: "wins-5", title: "Five victories", stat: STAT.wins, target: 5 },
  { id: "fights-50", title: "50 fights won", stat: STAT.fights, target: 50 },
  { id: "fights-200", title: "200 fights won", stat: STAT.fights, target: 200 },
  { id: "dailies-7", title: "Seven daily climbs", stat: STAT.dailies, target: 7 },
  { id: "boss-3", title: "Warden slayer", stat: STAT.bossKills, target: 3 },
  { id: "turn-8", title: "Eight cards in one turn", stat: STAT.cardsOneTurn, target: 8 },
  { id: "elites-10", title: "Ten elites down", stat: STAT.elites, target: 10 },
  { id: "clean-5", title: "Five untouched fights", stat: STAT.noDamageFights, target: 5 },
];

const DECK_PREFIX = "deck-";
/** Ward unlocks when any run ends; Spark on reaching the Belfry (fight 9). */
export const DECK_UNLOCK: Readonly<Record<DeckId, string>> = { cinder: "", ward: "Finish any run", spark: "Reach fight 9" };
export const SPARK_FIGHT = 9;

export function createMeta(storage: SafeStorage, now?: () => Date): Meta {
  return new Meta({
    gameId: "cinderdeck",
    storage,
    achievements: ACHIEVEMENTS,
    collection: [...VAULT, `${DECK_PREFIX}ward`, `${DECK_PREFIX}spark`],
    now,
  });
}

// ---- Ash and the vault -----------------------------------------------------

export function ashBalance(meta: Meta): number {
  return Math.max(0, meta.stat(STAT.ashEarned) - meta.stat(STAT.ashSpent));
}

/** The next card in the fixed vault order, its cost, and the balance toward it. Null when the vault is complete. */
export function nextVault(meta: Meta): { id: string; cost: number; have: number } | null {
  const i = VAULT.findIndex((id) => !meta.has(id));
  if (i < 0) return null;
  return { id: VAULT[i]!, cost: vaultCost(i), have: ashBalance(meta) };
}

/** Pay for every card the balance now covers, in order. Returns the card ids unlocked. */
export function spendAsh(meta: Meta): string[] {
  const out: string[] = [];
  for (;;) {
    const n = nextVault(meta);
    if (!n || n.have < n.cost) break;
    if (!meta.unlock(n.id)) break;
    meta.bump(STAT.ashSpent, n.cost);
    out.push(n.id);
  }
  return out;
}

/** Add Ash earned (from a run or the daily reward) and unlock what it pays for. */
export function earnAsh(meta: Meta, amount: number): string[] {
  if (amount > 0) meta.bump(STAT.ashEarned, amount);
  return spendAsh(meta);
}

/** Every card the player may be offered: the free set plus the vault cards unlocked so far. */
export function ownedCards(meta: Meta): string[] {
  return [...FREE_CARDS, ...VAULT.filter((id) => meta.has(id))];
}

export function decksUnlocked(meta: Meta): DeckId[] {
  return STARTER_DECKS.map((d) => d.id).filter((id) => id === "cinder" || meta.has(`${DECK_PREFIX}${id}`));
}

/** Highest Heat the player may pick. Heat 1 opens with the first win. */
export function heatUnlocked(meta: Meta): number {
  return Math.min(MAX_HEAT, meta.stat(STAT.heatUnlocked));
}

/** Claim the daily reward as Ash. Returns the amount and the cards it unlocked, or null if already claimed today. */
export function claimDaily(meta: Meta): { amount: number; unlocked: string[] } | null {
  const amount = meta.claimReward();
  if (amount === null) return null;
  return { amount, unlocked: earnAsh(meta, amount) };
}

// ---- Runs ---------------------------------------------------------------------

export interface RunResult {
  lines: string[];
  /** Vault cards unlocked by this run's Ash. */
  unlockedCards: string[];
  /** Decks unlocked by this run. */
  unlockedDecks: DeckId[];
  ash: number;
  score: number;
  dailyBest?: number;
  firstDaily?: boolean;
}

/** Record a finished run. Returns the lines for the end screen; play.ts only prints them. */
export function recordRun(meta: Meta, run: Run): RunResult {
  const lines: string[] = [];
  const score = runScore(run);
  const unlockedDecks: DeckId[] = [];
  const won: AchievementDef[] = [];
  let dailyBest: number | undefined;
  let firstDaily: boolean | undefined;
  if (run.daily) {
    const r = meta.submitDaily(score);
    dailyBest = r.best;
    firstDaily = r.first;
    if (r.first) won.push(...meta.bump(STAT.dailies));
    lines.push(r.newBest && !r.first ? `New daily best: ${r.best}` : `Daily best: ${r.best}`);
  } else {
    meta.recordResult(score);
  }
  const s = run.stats;
  won.push(
    ...meta.bump(STAT.runs),
    ...meta.bump(STAT.fights, s.fightsWon),
    ...meta.bump(STAT.elites, s.elites),
    ...meta.bump(STAT.bossKills, s.bossKills),
    ...meta.bump(STAT.noDamageFights, s.noDamageFights),
    ...meta.setMax(STAT.cardsOneTurn, s.maxCardsTurn),
    ...meta.setMax(STAT.bestFight, Math.min(FIGHT_COUNT, run.fightNo)),
  );
  if (run.won) {
    won.push(...meta.bump(STAT.wins));
    won.push(...meta.setMax(STAT.heatUnlocked, Math.min(MAX_HEAT, run.heat + 1)));
  }
  if (meta.unlock(`${DECK_PREFIX}ward`)) unlockedDecks.push("ward");
  if (run.fightNo >= SPARK_FIGHT && meta.unlock(`${DECK_PREFIX}spark`)) unlockedDecks.push("spark");
  const unlockedCards = earnAsh(meta, run.ash);
  for (const d of unlockedDecks) lines.push(`Deck unlocked: ${STARTER_DECKS.find((x) => x.id === d)!.name}`);
  for (const a of won) lines.push(`Achievement: ${a.title}`);
  return { lines, unlockedCards, unlockedDecks, ash: run.ash, score, dailyBest, firstDaily };
}

/** Text for the player to paste: the daily result. Plain text, no tracking link. */
export function shareDaily(meta: Meta, run: Run): string {
  return meta.share({ title: "Cinderdeck Daily", score: runScore(run), extra: [`Fights ${run.stats.fightsWon} of ${FIGHT_COUNT}`, `Deck: ${run.deck.length} cards`] });
}

/** One line for the title: streak and today's daily. */
export function titleLine(meta: Meta): string {
  const { count, status } = meta.streak();
  const d = meta.daily();
  const streak = count === 0 ? "No streak yet. Play today to start one" : status === "at-risk" || status === "protected" ? `Streak: ${count} ${count === 1 ? "day" : "days"}. Play today to keep it` : `Streak: ${count} ${count === 1 ? "day" : "days"}`;
  return `${streak}\n${d.done ? `Daily climb done. Best ${d.best}` : "Today's daily climb is open"}`;
}
