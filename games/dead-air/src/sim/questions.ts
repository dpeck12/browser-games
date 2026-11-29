import { Rng, hashSeed } from "@bg/core";

/** The 12 categories, in the order the daily rota and the station wall use. Ids are the file names in content/questions. */
export const CATEGORIES = [
  { id: "space", title: "Space and Earth", short: "Space" },
  { id: "animals", title: "Animals", short: "Animals" },
  { id: "food", title: "Food and Drink", short: "Food" },
  { id: "history", title: "History", short: "History" },
  { id: "geography", title: "Geography", short: "Geography" },
  { id: "science", title: "Science and Tech", short: "Science" },
  { id: "film", title: "Film and TV", short: "Film and TV" },
  { id: "music", title: "Music", short: "Music" },
  { id: "sport", title: "Sport", short: "Sport" },
  { id: "words", title: "Words and Language", short: "Words" },
  { id: "art", title: "Art and Books", short: "Books and Art" },
  { id: "everyday", title: "Everyday Life", short: "Everyday" },
] as const;

export type CategoryId = (typeof CATEGORIES)[number]["id"];
export const CATEGORY_IDS: readonly CategoryId[] = CATEGORIES.map((c) => c.id);
export type Tier = 1 | 2 | 3;

/** One row of a content file: tier, question, the correct answer, then three wrong ones. */
export type RawRow = readonly [Tier, string, string, string, string, string];

/** A content file as written in content/questions/<category>.json. */
export interface RawFile {
  cat: string;
  /** One of ALLOWED_LICENCES. */
  licence: string;
  /** Who checked the facts. "ai-drafted-unreviewed" until a person has checked every row against a source. */
  review: string;
  /** Where the facts can be checked, as URLs. */
  sources: readonly string[];
  q: readonly RawRow[];
}

export const ALLOWED_LICENCES = ["own-cc0", "cc0", "public-domain", "open-government-uk", "cc-by-4.0"] as const;

/** A question as the game uses it. `a[0]` is the correct answer; the order is shuffled at play time. */
export interface Question {
  /** `<category>-<row number from 1>`. Rows are append-only so ids stay stable (the daily relies on that). */
  id: string;
  cat: CategoryId;
  tier: Tier;
  q: string;
  a: readonly [string, string, string, string];
}

export interface Bank {
  all: readonly Question[];
  byCat: ReadonlyMap<CategoryId, readonly Question[]>;
  byId: ReadonlyMap<string, Question>;
}

export function buildBank(files: readonly RawFile[]): Bank {
  const all: Question[] = [];
  for (const f of files) {
    const cat = f.cat as CategoryId;
    f.q.forEach((row, i) => {
      all.push({ id: `${f.cat}-${i + 1}`, cat, tier: row[0], q: row[1], a: [row[2], row[3], row[4], row[5]] });
    });
  }
  const byCat = new Map<CategoryId, Question[]>();
  for (const id of CATEGORY_IDS) byCat.set(id, []);
  for (const q of all) byCat.get(q.cat)?.push(q);
  return { all, byCat, byId: new Map(all.map((q) => [q.id, q])) };
}

/** A question as shown: answers in a seeded order, with the index of the right one. */
export interface Presented {
  question: Question;
  options: readonly [string, string, string, string];
  correct: number;
}

/** Shuffle the answers. The same seed key and question always give the same order (the daily needs this). */
export function present(question: Question, seedKey: string): Presented {
  const rng = new Rng(hashSeed(`${seedKey}:${question.id}`));
  const order = [0, 1, 2, 3];
  for (let i = order.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  const options = order.map((k) => question.a[k]!) as unknown as [string, string, string, string];
  return { question, options, correct: order.indexOf(0) };
}

export function shuffled<T>(items: readonly T[], rng: Rng): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

export function categoryTitle(id: CategoryId): string {
  return CATEGORIES.find((c) => c.id === id)?.title ?? id;
}
