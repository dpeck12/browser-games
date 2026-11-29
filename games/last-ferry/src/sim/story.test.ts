import { Rng } from "@bg/core/rng";
import { describe, expect, it } from "vitest";
import { PASSENGERS, TRUST_THRESHOLDS, type Cond, type Next, type PassengerId } from "../data/types";
import { randomCrossing } from "./bot";
import {
  END_SCENE,
  STORY,
  canLook,
  choiceViews,
  choose,
  dailyScore,
  dailySetup,
  look,
  newCrossing,
  notesOf,
  passengersAshore,
  restoreCrossing,
} from "./story";
import { Walker, replay, successors } from "./walker";

const ENDING_IDS = ["safe-harbour", "long-way-round", "quiet-shore", "lamp-out", "bailiffs-count", "free-passage", "captains-chair", "far-bank"];

/** One recorded path per ending (found by the walker, kept here so a story edit that breaks a path fails loudly). */
const GOLDEN: Record<string, string[]> = {
  "safe-harbour": ["help-maren", "thank", "vouch", "ilse-cabin", "burn", "truth", "coat", "bail", "burn", "take-wheel", "burn", "quay"],
  "long-way-round": ["help-maren", "thank", "vouch", "ilse-cabin", "blind", "truth", "coat", "bail", "blind", "take-wheel", "burn", "quay"],
  "quiet-shore": ["help-maren", "thank", "vouch", "ilse-cabin", "burn", "truth", "coat", "bail", "burn", "take-wheel", "burn", "stay"],
  "lamp-out": ["help-maren", "thank", "vouch", "ilse-cabin", "blind", "truth", "coat", "bail", "blind", "take-wheel", "blind", "ring"],
  "bailiffs-count": ["help-maren", "thank", "hand-list", "ilse-cabin", "burn", "truth", "coat", "bail", "burn", "take-wheel", "burn", "quay"],
  "free-passage": ["help-maren", "thank", "vouch", "ilse-cabin", "burn", "truth", "coat", "bail", "burn", "take-wheel", "burn", "reeds"],
  "captains-chair": ["help-maren", "thank", "vouch", "ilse-cabin", "burn", "truth", "coat", "bail", "burn", "look", "free-hale", "burn", "quay"],
  "far-bank": ["help-maren", "thank", "vouch", "ilse-cabin", "burn", "truth", "coat", "bail", "burn", "ask-vesper", "burn", "follow-vesper"],
};

const walker = new Walker(STORY);
const report = walker.report({ oil: 4 });

describe("the story as a graph (normal crossing, 4 oil)", () => {
  it("reaches every scene", () => {
    expect(report.scenesReached).toEqual(Object.keys(STORY.scenes).sort());
  });

  it("reaches all 8 endings", () => {
    expect(report.endingsReached).toEqual([...ENDING_IDS].sort());
    expect(Object.keys(STORY.endings).sort()).toEqual([...ENDING_IDS].sort());
  });

  it("has no dead end: every scene has a move in every state", () => {
    expect(report.deadEnds).toEqual([]);
  });

  it("has a no-cost, no-condition choice in every scene (no soft-lock)", () => {
    for (const scene of Object.values(STORY.scenes)) {
      const free = scene.choices.filter((c) => c.free && !c.oil && !c.needs && !c.show);
      expect(free.length, `${scene.id} has a free choice`).toBeGreaterThanOrEqual(1);
    }
  });

  it("is not brittle: every ending can be reached by more than one path", () => {
    for (const id of ENDING_IDS) expect(report.paths[id] ?? 0, id).toBeGreaterThan(1);
  });

  it("never lets a choice lead nowhere: every taken choice can still reach an ending", () => {
    for (const [id, ends] of Object.entries(report.choiceReach)) expect(ends.length, id).toBeGreaterThan(0);
  });

  it("every choice has an effect, a branch, or is a free fallback", () => {
    for (const scene of Object.values(STORY.scenes)) {
      for (const c of scene.choices) {
        const hasEffect = !!c.effects || !!c.oil || Array.isArray(c.to) || !!c.destructive || (typeof c.to === "string" && c.to.startsWith("end:"));
        expect(hasEffect || c.free, `${scene.id}:${c.id} does something`).toBe(true);
      }
    }
  });

  it("has no dead end with 3, 5 or 6 oil either", { timeout: 240_000 }, () => {
    for (const oil of [3, 5, 6]) {
      const r = new Walker(STORY).report({ oil });
      expect(r.deadEnds, `oil ${oil}`).toEqual([]);
      expect(r.endingsReached.length, `oil ${oil}`).toBeGreaterThanOrEqual(6);
    }
  });
});

describe("a bot reaches each ending by pressing real choices", () => {
  for (const id of ENDING_IDS) {
    it(`golden path to ${id}`, () => {
      const s = replay(STORY, GOLDEN[id] ?? []);
      expect(s.scene).toBe(END_SCENE);
      expect(s.ending).toBe(id);
    });
    it(`the walker's own plan reaches ${id}`, () => {
      const plan = walker.plan(newCrossing(STORY, { oil: 4 }), id);
      expect(plan).not.toBeNull();
      expect(replay(STORY, (plan ?? []).map((a) => (a.kind === "look" ? "look" : a.id))).ending).toBe(id);
    });
  }

  it("a crossing is 12 scenes long on every golden path", () => {
    for (const path of Object.values(GOLDEN)) expect(path.filter((p) => p !== "look")).toHaveLength(12);
  });
});

describe("a random walker", () => {
  it("10,000 crossings reach at least 5 endings, none more than 40% of the time", () => {
    const rng = new Rng(243);
    const counts: Record<string, number> = {};
    for (let i = 0; i < 10_000; i++) {
      const s = randomCrossing(STORY, rng);
      expect(s.ending).not.toBeNull();
      const e = s.ending ?? "";
      counts[e] = (counts[e] ?? 0) + 1;
    }
    expect(Object.keys(counts).length).toBeGreaterThanOrEqual(5);
    for (const [id, n] of Object.entries(counts)) expect(n / 10_000, id).toBeLessThanOrEqual(0.4);
  });
});

describe("the engine", () => {
  it("starts at the dock with 4 oil and trust of 2", () => {
    const s = newCrossing(STORY);
    expect(s.scene).toBe("dock");
    expect(s.oil).toBe(4);
    expect(PASSENGERS.map((p) => s.trust[p])).toEqual([2, 2, 2, 2, 2]);
    expect(s.aboard).toEqual([...PASSENGERS]);
  });

  it("is deterministic: the same choices give the same crossing", () => {
    expect(replay(STORY, GOLDEN["safe-harbour"] ?? [])).toEqual(replay(STORY, GOLDEN["safe-harbour"] ?? []));
  });

  it("looking closer costs 1 oil, once a scene, and adds the note", () => {
    let s = newCrossing(STORY);
    expect(canLook(STORY, s)).toBe(true);
    s = look(STORY, s)?.state ?? s;
    expect(s.oil).toBe(3);
    expect(s.oilSpent).toBe(1);
    expect(notesOf(s)).toContain("note-02");
    expect(canLook(STORY, s)).toBe(false);
    expect(look(STORY, s)).toBeNull();
  });

  it("looking closer unlocks a choice that was hidden", () => {
    const ids = (s: ReturnType<typeof newCrossing>) => choiceViews(STORY, s).map((c) => c.id);
    let s = replay(STORY, ["silent", "silent", "check-faces", "shut", "blind", "silent", "silent"]);
    expect(s.scene).toBe("leak");
    expect(ids(s)).not.toContain("open");
    s = look(STORY, s)?.state ?? s;
    expect(ids(s)).toContain("open");
    const after = choose(STORY, s, "open")?.state;
    expect(after?.oil).toBe(s.oil + 2);
  });

  it("a fog scene greys out the lamp choice with no oil, and the blind choice drifts", () => {
    const s = { ...replay(STORY, ["silent", "silent", "check-faces", "shut"]), oil: 0 };
    expect(s.scene).toBe("fog1");
    const views = choiceViews(STORY, s);
    expect(views.find((v) => v.id === "burn")?.disabled).toBe(true);
    expect(views.find((v) => v.id === "blind")?.disabled).toBe(false);
    expect(choose(STORY, s, "burn")).toBeNull();
    const r = choose(STORY, s, "blind");
    expect(r?.state.drifts).toBe(1);
    expect(r?.events.some((e) => e.kind === "drift")).toBe(true);
  });

  it("steering blind all three times ends in the dark", () => {
    expect(replay(STORY, GOLDEN["lamp-out"] ?? []).ending).toBe("lamp-out");
  });

  it("ignores unknown and hidden choices", () => {
    const s = newCrossing(STORY);
    expect(choose(STORY, s, "nope")).toBeNull();
    expect(choose(STORY, s, "follow-vesper")).toBeNull();
  });

  it("clamps trust to 0..5", () => {
    const s0 = newCrossing(STORY);
    const s = { ...s0, trust: { ...s0.trust, maren: 5 } };
    expect(choose(STORY, s, "help-maren")?.state.trust.maren).toBe(5);
  });

  it("a timed scene's default choice is a real, free choice", () => {
    const rush = Object.values(STORY.scenes).filter((x) => x.rush);
    expect(rush.length).toBeGreaterThanOrEqual(2);
    for (const scene of rush) {
      const def = scene.choices.find((c) => c.id === scene.defaultChoice);
      expect(def, scene.id).toBeDefined();
      expect(def?.free, scene.id).toBe(true);
    }
  });

  it("the choices taken are recorded in order", () => {
    const s = replay(STORY, GOLDEN["quiet-shore"] ?? []);
    expect(s.history[0]).toBe("dock:help-maren");
    expect(s.history.at(-1)).toBe("landing:stay");
  });

  it("only offers Follow Vesper when trust and the truth are in place", () => {
    const ids = (s: ReturnType<typeof newCrossing>) => choiceViews(STORY, s).map((c) => c.id);
    const far = replay(STORY, (GOLDEN["far-bank"] ?? []).slice(0, -1));
    expect(far.scene).toBe("landing");
    expect(ids(far)).toContain("follow-vesper");
    expect(ids(far)).not.toContain("stay");
    const other = replay(STORY, (GOLDEN["quiet-shore"] ?? []).slice(0, -1));
    expect(ids(other)).toContain("stay");
    expect(ids(other)).not.toContain("follow-vesper");
  });
});

describe("the daily crossing", () => {
  it("picks 3 passengers and 3 or 5 oil, the same for the same seed", () => {
    for (let seed = 1; seed < 40; seed++) {
      const a = dailySetup(seed);
      expect(a.aboard).toHaveLength(3);
      expect(new Set(a.aboard).size).toBe(3);
      expect([3, 5]).toContain(a.oil);
      expect(dailySetup(seed)).toEqual(a);
    }
  });

  it("every boarding list and both oil levels play through with no dead end", { timeout: 240_000 }, () => {
    const combos: PassengerId[][] = [];
    for (let a = 0; a < 5; a++) for (let b = a + 1; b < 5; b++) for (let c = b + 1; c < 5; c++) combos.push([PASSENGERS[a] as PassengerId, PASSENGERS[b] as PassengerId, PASSENGERS[c] as PassengerId]);
    expect(combos).toHaveLength(10);
    for (const aboard of combos) {
      for (const oil of [3, 5]) {
        const r = new Walker(STORY).report({ aboard, oil, daily: true });
        expect(r.deadEnds, `${aboard.join("+")} oil ${oil}`).toEqual([]);
        expect(r.endingsReached.length, `${aboard.join("+")} oil ${oil}`).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it("skips a scene about a passenger who did not board", () => {
    const s = replay(STORY, ["silent", "silent"], { aboard: ["maren", "ilse", "obadiah"] });
    expect(s.scene).toBe("cabin");
    expect(s.step).toBe(3);
  });

  it("scores 100 x ending value + 20 x passengers ashore + 10 x notes, 700 at most", () => {
    const s = replay(STORY, GOLDEN["safe-harbour"] ?? []);
    const expected = 100 * 5 + 20 * passengersAshore(s) + 10 * notesOf(s).length;
    expect(dailyScore(STORY, s)).toBe(Math.min(700, expected));
    expect(passengersAshore(replay(STORY, GOLDEN["lamp-out"] ?? []))).toBe(0);
  });
});

describe("save and resume", () => {
  it("a saved crossing round-trips through JSON mid-run and finishes the same way", () => {
    const path = GOLDEN["captains-chair"] ?? [];
    const mid = replay(STORY, path.slice(0, 6));
    const restored = restoreCrossing(STORY, JSON.parse(JSON.stringify(mid)));
    expect(restored).toEqual(mid);
    let s = restored ?? mid;
    for (const name of path.slice(6)) s = (name === "look" ? look(STORY, s)?.state : choose(STORY, s, name)?.state) ?? s;
    expect(s.ending).toBe("captains-chair");
  });

  it("drops a corrupt or mismatched save", () => {
    const good = JSON.parse(JSON.stringify(newCrossing(STORY)));
    expect(restoreCrossing(STORY, good)).not.toBeNull();
    const bad: unknown[] = [
      null,
      "x",
      [],
      {},
      { ...good, v: 2 },
      { ...good, scene: "nowhere" },
      { ...good, scene: END_SCENE },
      { ...good, ending: "lamp-out" },
      { ...good, oil: -1 },
      { ...good, oil: 99 },
      { ...good, oil: "4" },
      { ...good, trust: { ...good.trust, maren: 9 } },
      { ...good, trust: null },
      { ...good, flags: "a" },
      { ...good, flags: [1] },
      { ...good, aboard: ["maren", "nobody"] },
      { ...good, aboard: [] },
      { ...good, looked: "yes" },
      { ...good, seed: Number.NaN },
      { ...good, scene: "ticket", aboard: ["maren"] },
    ];
    for (const b of bad) expect(restoreCrossing(STORY, b), JSON.stringify(b)).toBeNull();
  });
});

describe("content lint", () => {
  const words = (t: string) => t.trim().split(/\s+/).length;

  it("scenes are at most 160 words with 3 choices of 7 words or fewer", () => {
    for (const s of Object.values(STORY.scenes)) {
      expect(words(s.text), `${s.id} text`).toBeLessThanOrEqual(160);
      expect(s.choices.length, `${s.id} choices written`).toBeLessThanOrEqual(4);
      expect(report.maxVisible[s.id] ?? 0, `${s.id} choices shown at once`).toBeLessThanOrEqual(3);
      if (s.look) expect(words(s.look.text), `${s.id} look`).toBeLessThanOrEqual(160);
      for (const c of s.choices) {
        expect(words(c.label), `${s.id}:${c.id}`).toBeLessThanOrEqual(7);
        expect(words(c.reaction), `${s.id}:${c.id} reaction`).toBeLessThanOrEqual(40);
      }
    }
  });

  it("every choice target exists and every branch list ends in a fallback", () => {
    const check = (n: Next, where: string) => {
      const targets = typeof n === "string" ? [n] : n.map((b) => b.to);
      if (typeof n !== "string") expect(n.at(-1)?.if, `${where} last branch is the fallback`).toBeUndefined();
      for (const t of targets) {
        if (t.startsWith("end:")) expect(STORY.endings[t.slice(4)], `${where} -> ${t}`).toBeDefined();
        else expect(STORY.scenes[t], `${where} -> ${t}`).toBeDefined();
      }
    };
    for (const s of Object.values(STORY.scenes)) {
      if (s.skipTo) check(s.skipTo, `${s.id} skipTo`);
      for (const c of s.choices) check(c.to, `${s.id}:${c.id}`);
    }
  });

  it("trust conditions only use the thresholds the walker bands on (3 and 4)", () => {
    const conds: Cond[] = [];
    const add = (c?: Cond) => {
      if (c) conds.push(c);
    };
    const next = (n?: Next) => {
      if (Array.isArray(n)) for (const b of n) add(b.if);
    };
    for (const s of Object.values(STORY.scenes)) {
      next(s.skipTo);
      for (const c of s.choices) {
        add(c.show);
        add(c.needs);
        next(c.to);
      }
    }
    const walk = (c: Cond): void => {
      if (c.t === "trust") expect(TRUST_THRESHOLDS as readonly number[]).toContain(c.min);
      if (c.t === "not") walk(c.c);
      if (c.t === "and" || c.t === "or") for (const x of c.cs) walk(x);
    };
    for (const c of conds) walk(c);
  });

  it("all 20 notes exist and each can be collected", () => {
    expect(Object.keys(STORY.notes)).toHaveLength(20);
    const seen = new Set<string>();
    for (const s of Object.values(STORY.scenes)) {
      for (const f of s.look?.flags ?? []) seen.add(f);
      for (const c of s.choices) for (const f of c.effects?.flags ?? []) seen.add(f);
    }
    for (const id of Object.keys(STORY.notes)) expect(seen.has(id), id).toBe(true);
    for (const f of seen) if (f.startsWith("note-")) expect(STORY.notes[f], f).toBeDefined();
  });

  it("every scene is reached by some sequence of moves", () => {
    expect(report.scenesReached).toEqual(Object.keys(STORY.scenes).sort());
    // And the successors helper agrees with the engine at the start.
    expect(successors(STORY, newCrossing(STORY)).length).toBeGreaterThanOrEqual(3);
  });
});
