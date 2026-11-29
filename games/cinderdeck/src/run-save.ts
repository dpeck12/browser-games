/**
 * Saving a run in progress. The run is saved at the start of each fight and when a reward or rest is up (never
 * mid-fight), so a reload puts the player back at the start of the fight they were in. A record that does not pass
 * `parseRun` is dropped, not repaired. Pure logic: the caller passes in the storage.
 */
import type { SafeStorage } from "@bg/core/storage";
import { CARDS } from "./sim/cards";
import { FIGHT_COUNT } from "./sim/enemies";
import { startFight, type Run } from "./sim/run";

const RUN_KEY = "run";
const LIVE_KEY = "dailyLive";

const isInt = (v: unknown, lo: number, hi: number): v is number => typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi;
const isCardList = (v: unknown): v is { id: string; up: boolean }[] => Array.isArray(v) && v.length <= 60 && v.every((c) => c && typeof c === "object" && typeof (c as { id: unknown }).id === "string" && (c as { id: string }).id in CARDS && typeof (c as { up: unknown }).up === "boolean");

/** Checks a stored record. Returns a Run ready to resume at its fight start, or null if it is not a valid run. */
export function parseRun(raw: unknown): Run | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Partial<Run>;
  if (r.v !== 1 || r.daily === true) return null;
  if (!isInt(r.seed, 0, 0xffffffff) || !isInt(r.fightNo, 1, FIGHT_COUNT) || !isInt(r.heat, 0, 5)) return null;
  if (!isInt(r.hp, 1, 200) || !isInt(r.maxHp, 1, 200) || r.hp > r.maxHp) return null;
  if (r.deckId !== "cinder" && r.deckId !== "ward" && r.deckId !== "spark") return null;
  if (!isCardList(r.deck) || r.deck.length < 5) return null;
  if (!Array.isArray(r.owned) || !r.owned.every((id) => typeof id === "string" && id in CARDS)) return null;
  if (r.phase !== "fight" && r.phase !== "reward" && r.phase !== "rest") return null;
  if (!isInt(r.ash, 0, 10_000) || !isInt(r.reloads, 0, 10_000) || typeof r.reviveUsed !== "boolean") return null;
  const s = r.stats;
  if (!s || !isInt(s.fightsWon, 0, FIGHT_COUNT) || !isInt(s.elites, 0, 2) || !isInt(s.bossKills, 0, 1) || !isInt(s.noDamageFights, 0, FIGHT_COUNT) || !isInt(s.maxCardsTurn, 0, 100)) return null;
  if (r.phase === "reward" && !(Array.isArray(r.offers) && r.offers.length <= 3 && r.offers.every((id) => typeof id === "string" && id in CARDS))) return null;
  const run: Run = {
    v: 1,
    seed: r.seed,
    deckId: r.deckId,
    heat: r.heat,
    daily: false,
    fightNo: r.fightNo,
    phase: r.phase,
    hp: r.hp,
    maxHp: r.maxHp,
    deck: r.deck.map((c) => ({ id: c.id, up: c.up })),
    owned: [...r.owned],
    fight: null,
    offers: r.phase === "reward" ? [...r.offers!] : [],
    ash: r.ash,
    reloads: r.reloads,
    reviveUsed: r.reviveUsed,
    won: false,
    stats: { fightsWon: s.fightsWon, elites: s.elites, bossKills: s.bossKills, noDamageFights: s.noDamageFights, maxCardsTurn: s.maxCardsTurn },
  };
  return run;
}

/** Saves the run at a fight start or a reward or rest. A daily run is not saved (a reload ends it). */
export function saveRun(storage: SafeStorage, run: Run): void {
  if (run.daily || run.phase === "over") {
    storage.remove(RUN_KEY);
    return;
  }
  // A fight in progress is saved as it was at its start: the run is plain data and the fight is rebuilt on resume.
  storage.set(RUN_KEY, { ...run, fight: null });
}

export function clearRun(storage: SafeStorage): void {
  storage.remove(RUN_KEY);
}

/**
 * Loads a saved run. Resuming mid-fight reseeds the draw order (the reload count rises), so closing the tab cannot
 * replay a known hand. A reward or rest resumes as it was.
 */
export function loadRun(storage: SafeStorage): Run | null {
  const run = parseRun(storage.get<unknown>(RUN_KEY, null));
  if (!run) {
    storage.remove(RUN_KEY);
    return null;
  }
  if (run.phase === "fight") {
    run.reloads++;
    startFight(run);
  }
  return run;
}

/** The score a daily run had reached, kept so that a reload ends the daily with its score instead of losing it. */
export interface DailyLive {
  day: string;
  score: number;
  fights: number;
}

export function saveDailyLive(storage: SafeStorage, live: DailyLive | null): void {
  if (live) storage.set(LIVE_KEY, live);
  else storage.remove(LIVE_KEY);
}

export function loadDailyLive(storage: SafeStorage): DailyLive | null {
  const v = storage.get<unknown>(LIVE_KEY, null) as Partial<DailyLive> | null;
  if (!v || typeof v.day !== "string" || typeof v.score !== "number" || !Number.isFinite(v.score) || typeof v.fights !== "number") return null;
  return { day: v.day, score: v.score, fights: v.fights };
}
