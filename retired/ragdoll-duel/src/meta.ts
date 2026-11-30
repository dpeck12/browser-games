import { Meta, type AchievementDef, type SafeStorage } from "@bg/core";

/**
 * Floppy Knights' return loop (#250), on the shared `Meta` from `@bg/core`: a daily bout against a date-picked rival,
 * a day streak, six achievements and a collection of tabard colours. A save with no win sees none of it
 * (`isReturning`), so the first minute stays "tap to fight".
 *
 * Not here: the longer rival ladder. It needs new rivals, balance runs and art, so it stays in the design doc's
 * planned list. The ladder's end (defending the title) has an achievement so the three rivals last a little longer.
 */

export const STAT = {
  wins: "wins",
  /** 2-0 wins. */
  flawless: "flawless",
  /** 1 once the last rival has been beaten. */
  champion: "champion",
  /** Wins against the last rival after the title was already won. */
  defences: "defences",
  dailies: "dailies",
} as const;

export const ACHIEVEMENTS: readonly AchievementDef[] = [
  { id: "wins-5", title: "Five matches won", stat: STAT.wins, target: 5 },
  { id: "wins-20", title: "Twenty matches won", stat: STAT.wins, target: 20 },
  { id: "champion", title: "Champion of the ladder", stat: STAT.champion, target: 1 },
  { id: "flawless-3", title: "Three clean 2-0 wins", stat: STAT.flawless, target: 3 },
  { id: "defences-3", title: "Title defended 3 times", stat: STAT.defences, target: 3 },
  { id: "dailies-3", title: "Three daily bouts", stat: STAT.dailies, target: 3 },
];

export interface Tabard {
  id: string;
  name: string;
  /** The achievement that unlocks it; none for the starting colour. */
  from?: string;
}

/** Tabard colours for your knight. The colour itself lives in `render.ts` (TABARD_COLORS), keyed by id. */
export const TABARDS: readonly Tabard[] = [
  { id: "teal", name: "Teal" },
  { id: "sky", name: "Sky", from: "wins-5" },
  { id: "meadow", name: "Meadow", from: "champion" },
  { id: "cream", name: "Cream", from: "dailies-3" },
];

const TABARD_KEY = "tabard";

export function createMeta(storage: SafeStorage): Meta {
  const meta = new Meta({ gameId: "floppy-knights", storage, achievements: ACHIEVEMENTS, collection: TABARDS.map((t) => t.id) });
  meta.unlock(TABARDS[0]!.id);
  return meta;
}

/** The return loop shows only once the player has won a match: a new save goes straight to "tap to fight". */
export function isReturning(progress: { wins: number }): boolean {
  return progress.wins > 0;
}

/**
 * Today's rival: a date-seeded pick from the rivals this player has reached (0 up to `reached`), so a daily bout is
 * never out of reach. Players at the same point meet the same rival.
 */
export function dailyRivalIndex(meta: Meta, reached: number, rivalCount: number): number {
  const reach = Math.max(0, Math.min(Math.floor(reached), rivalCount - 1)) + 1;
  return meta.daily().seed % reach;
}

export interface MatchSummary {
  won: boolean;
  /** Rounds won by you and by the rival. */
  rounds: [number, number];
  daily: boolean;
  /** The rival fought was the last rung of the ladder. */
  lastRival: boolean;
}

/**
 * Record a finished match. Returns up to two lines for the result screen (daily result, then achievements with any
 * new colour) and the new tabard ids. A lost daily does not use up the day: the player can try again.
 */
export function recordMatch(meta: Meta, m: MatchSummary): { lines: string[]; newTabards: string[] } {
  const lines: string[] = [];
  const won: AchievementDef[] = [];
  const score = m.won ? (m.rounds[1] === 0 ? 3 : 2) : 0;
  if (m.daily) {
    if (m.won) {
      const r = meta.submitDaily(score);
      if (r.first) won.push(...meta.bump(STAT.dailies));
      lines.push(`Daily bout: ${m.rounds[0]}-${m.rounds[1]}`);
    } else {
      meta.recordPlay();
      lines.push("Daily bout lost: try again");
    }
  } else {
    meta.recordResult(score);
  }
  if (m.won) {
    won.push(...meta.bump(STAT.wins));
    if (m.rounds[1] === 0) won.push(...meta.bump(STAT.flawless));
    if (m.lastRival && !m.daily) {
      if (meta.stat(STAT.champion) > 0) won.push(...meta.bump(STAT.defences));
      won.push(...meta.setMax(STAT.champion, 1));
    }
  }
  const newTabards: string[] = [];
  for (const a of won) {
    const tabard = TABARDS.find((t) => t.from === a.id);
    if (tabard && meta.unlock(tabard.id)) {
      newTabards.push(tabard.id);
      lines.push(`${a.title}: new colour ${tabard.name}`);
    } else {
      lines.push(`Achievement: ${a.title}`);
    }
  }
  return { lines: lines.slice(0, 2), newTabards };
}

/** The streak line for the rival card. Empty before the first day is played. */
export function streakLine(meta: Meta): string {
  const { count, status } = meta.streak();
  if (count === 0) return "";
  const text = `Streak: ${count} ${count === 1 ? "day" : "days"}`;
  return status === "at-risk" || status === "protected" ? `${text}. Fight today to keep it` : text;
}

export function unlockedTabards(meta: Meta): Tabard[] {
  return TABARDS.filter((t) => meta.has(t.id));
}

/** The saved tabard if it is still valid and unlocked, else the starting colour. */
export function savedTabard(meta: Meta, storage: SafeStorage): string {
  const id = storage.get<string>(TABARD_KEY, TABARDS[0]!.id);
  return typeof id === "string" && meta.has(id) && TABARDS.some((t) => t.id === id) ? id : TABARDS[0]!.id;
}

export function saveTabard(storage: SafeStorage, id: string): void {
  storage.set(TABARD_KEY, id);
}

/** The unlocked tabard after `current`, wrapping round. */
export function nextTabard(meta: Meta, current: string): Tabard {
  const list = unlockedTabards(meta);
  const at = list.findIndex((t) => t.id === current);
  return list[(at + 1) % list.length] ?? TABARDS[0]!;
}

export function tabardName(id: string): string {
  return TABARDS.find((t) => t.id === id)?.name ?? TABARDS[0]!.name;
}
