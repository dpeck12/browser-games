import { describe, expect, it } from "vitest";
import { RAW_FILES, BANK } from "./sim/bank";
import { ALLOWED_LICENCES, CATEGORY_IDS, type Question } from "./sim/questions";
import { HOST_LINES } from "./sim/hosts";

const norm = (s: string): string => s.toLowerCase().replace(/[^a-z0-9 ]/g, "").replace(/\s+/g, " ").trim();
const escapeRe = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

describe("question bank: size and shape", () => {
  it("has a file for each of the 12 categories", () => {
    expect(RAW_FILES.map((f) => f.cat).sort()).toEqual([...CATEGORY_IDS].sort());
  });

  it("has 30 questions in every category, 10 in each tier (360 in all)", () => {
    expect(BANK.all).toHaveLength(360);
    for (const c of CATEGORY_IDS) {
      const qs = BANK.byCat.get(c) ?? [];
      expect(qs, c).toHaveLength(30);
      for (const t of [1, 2, 3]) expect(qs.filter((q) => q.tier === t), `${c} tier ${t}`).toHaveLength(10);
    }
  });

  it("every file records a licence from the allowed list, a review status and at least one source URL", () => {
    for (const f of RAW_FILES) {
      expect(ALLOWED_LICENCES as readonly string[], f.cat).toContain(f.licence);
      expect(f.review.length, f.cat).toBeGreaterThan(0);
      expect(f.sources.length, f.cat).toBeGreaterThan(0);
      for (const s of f.sources) expect(s, `${f.cat} source`).toMatch(/^https?:\/\/\S+$/);
    }
  });
});

describe("question bank: every question is valid", () => {
  const forEach = (fn: (q: Question) => void): void => {
    for (const q of BANK.all) fn(q);
  };

  it("ids are unique", () => {
    expect(new Set(BANK.all.map((q) => q.id)).size).toBe(BANK.all.length);
  });

  it("tiers are 1, 2 or 3", () => {
    forEach((q) => expect([1, 2, 3], q.id).toContain(q.tier));
  });

  it("has exactly four distinct, non-empty answers, the correct one first", () => {
    forEach((q) => {
      expect(q.a, q.id).toHaveLength(4);
      const set = new Set(q.a.map(norm));
      expect(set.size, `${q.id} answers are distinct: ${q.a.join(" | ")}`).toBe(4);
      for (const a of q.a) expect(a.trim().length, q.id).toBeGreaterThan(0);
    });
  });

  it("keeps the question to 110 characters and each answer to 28", () => {
    forEach((q) => {
      expect(q.q.length, `${q.id} question length`).toBeLessThanOrEqual(110);
      for (const a of q.a) expect(a.length, `${q.id} answer "${a}"`).toBeLessThanOrEqual(28);
    });
  });

  it("ends every question with a question mark", () => {
    forEach((q) => expect(q.q.endsWith("?"), q.id).toBe(true));
  });

  it("has no all-of-the-above or none-of-the-above answers", () => {
    forEach((q) => {
      for (const a of q.a) expect(/(all|none) of the above/i.test(a), `${q.id} "${a}"`).toBe(false);
    });
  });

  it("does not give the correct answer away in the question text", () => {
    forEach((q) => {
      const correct = q.a[0];
      if (correct.length < 4) return; // single letters and short numbers appear inside ordinary words
      expect(new RegExp(`\\b${escapeRe(norm(correct))}\\b`).test(norm(q.q)), `${q.id}: "${correct}" appears in "${q.q}"`).toBe(false);
    });
  });

  it("has no two questions in a category that start with the same 40 characters", () => {
    for (const c of CATEGORY_IDS) {
      const seen = new Map<string, string>();
      for (const q of BANK.byCat.get(c) ?? []) {
        const key = norm(q.q).slice(0, 40);
        expect(seen.has(key), `${q.id} repeats the start of ${seen.get(key)}`).toBe(false);
        seen.set(key, q.id);
      }
    }
  });

  it("has no duplicate question across the whole bank", () => {
    const seen = new Set<string>();
    forEach((q) => {
      expect(seen.has(norm(q.q)), q.id).toBe(false);
      seen.add(norm(q.q));
    });
  });
});

describe("host lines", () => {
  it("has 20 lines of each of the 6 kinds, 120 in all, at most 60 characters each", () => {
    let total = 0;
    for (const [kind, lines] of Object.entries(HOST_LINES)) {
      expect(lines, kind).toHaveLength(20);
      expect(new Set(lines).size, `${kind} duplicates`).toBe(20);
      for (const l of lines) expect(l.length, `${kind}: ${l}`).toBeLessThanOrEqual(60);
      total += lines.length;
    }
    expect(total).toBe(120);
  });
});
