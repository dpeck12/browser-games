import { SafeStorage, type SaveBackend } from "@bg/core/storage";
import { describe, expect, it } from "vitest";
import { ACHIEVEMENTS, STAT, ashBalance, claimDaily, createMeta, decksUnlocked, earnAsh, heatUnlocked, nextVault, ownedCards, recordRun, shareDaily, spendAsh, titleLine } from "./meta";
import { FREE_CARDS, VAULT, vaultCost } from "./sim/cards";
import { act, newRun, type Run } from "./sim/run";
import { greedy } from "./sim/bots";

function clock(start = "2026-11-29") {
  const [y, m, d] = start.split("-").map(Number) as [number, number, number];
  let t = new Date(y, m - 1, d, 12, 0, 0);
  return { now: () => t, day: (n: number) => void (t = new Date(t.getFullYear(), t.getMonth(), t.getDate() + n, 12, 0, 0)) };
}

function make() {
  const c = clock();
  const store = new Map<string, string>();
  const b: SaveBackend = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => void store.set(k, v), removeItem: (k) => void store.delete(k) };
  const storage = new SafeStorage("cinderdeck", b);
  return { meta: createMeta(storage, c.now), c, storage, b, store };
}

/** A finished run with chosen stats, without playing it. */
function finished(o: { fights: number; won?: boolean; ash?: number; daily?: boolean; seed?: number }): Run {
  const r = newRun({ seed: o.seed ?? 1, owned: FREE_CARDS, daily: o.daily });
  r.phase = "over";
  r.won = o.won ?? false;
  r.fightNo = o.won ? 12 : o.fights + 1;
  r.stats.fightsWon = o.fights;
  r.ash = o.ash ?? o.fights * 3;
  r.hp = o.won ? 20 : 0;
  return r;
}

describe("Ash and the vault", () => {
  it("starts with nothing spent and the first card at 20 Ash", () => {
    const { meta } = make();
    expect(ashBalance(meta)).toBe(0);
    expect(nextVault(meta)).toEqual({ id: VAULT[0], cost: 20, have: 0 });
    expect(ownedCards(meta)).toEqual([...FREE_CARDS]);
  });

  it("unlocks cards in the fixed order as Ash is earned", () => {
    const { meta } = make();
    expect(earnAsh(meta, 19)).toEqual([]);
    expect(earnAsh(meta, 1)).toEqual([VAULT[0]]);
    expect(ashBalance(meta)).toBe(0);
    expect(ownedCards(meta)).toContain(VAULT[0]);
    // A big payout unlocks several at once, in order.
    const got = earnAsh(meta, 40);
    expect(got).toEqual([VAULT[1], VAULT[2]]);
  });

  it("a full vault says so and further Ash is only counted", () => {
    const { meta } = make();
    earnAsh(meta, 10_000);
    expect(nextVault(meta)).toBeNull();
    expect(VAULT.every((id) => meta.has(id))).toBe(true);
    expect(spendAsh(meta)).toEqual([]);
    expect(meta.stat(STAT.ashSpent)).toBeLessThan(meta.stat(STAT.ashEarned));
    expect(vaultCost(0)).toBe(20);
  });

  it("the daily reward is Ash and is paid once a day", () => {
    const { meta, c } = make();
    const a = claimDaily(meta);
    expect(a?.amount).toBe(10);
    expect(claimDaily(meta)).toBeNull();
    c.day(1);
    expect(claimDaily(meta)?.amount).toBeGreaterThanOrEqual(10);
    expect(meta.stat(STAT.ashEarned)).toBeGreaterThanOrEqual(20);
  });
});

describe("decks and Heat", () => {
  it("Ward opens after any run; Spark after reaching fight 9", () => {
    const { meta } = make();
    expect(decksUnlocked(meta)).toEqual(["cinder"]);
    const r = recordRun(meta, finished({ fights: 3 }));
    expect(r.unlockedDecks).toEqual(["ward"]);
    expect(decksUnlocked(meta)).toEqual(["cinder", "ward"]);
    const r2 = recordRun(meta, finished({ fights: 8 }));
    expect(r2.unlockedDecks).toEqual(["spark"]);
    expect(decksUnlocked(meta)).toEqual(["cinder", "ward", "spark"]);
  });

  it("Heat 1 opens with the first win and each win at the top opens the next", () => {
    const { meta } = make();
    expect(heatUnlocked(meta)).toBe(0);
    recordRun(meta, finished({ fights: 5 }));
    expect(heatUnlocked(meta)).toBe(0);
    recordRun(meta, finished({ fights: 12, won: true }));
    expect(heatUnlocked(meta)).toBe(1);
    const r = newRun({ seed: 3, owned: FREE_CARDS, heat: 1 });
    r.phase = "over";
    r.won = true;
    r.fightNo = 12;
    r.stats.fightsWon = 12;
    recordRun(meta, r);
    expect(heatUnlocked(meta)).toBe(2);
  });
});

describe("recording a run", () => {
  it("counts runs and fights, banks the Ash and lists what was won", () => {
    const { meta } = make();
    const r = recordRun(meta, finished({ fights: 7, ash: 21 }));
    expect(meta.stat(STAT.runs)).toBe(1);
    expect(meta.stat(STAT.fights)).toBe(7);
    expect(r.unlockedCards).toEqual([VAULT[0]]);
    expect(r.lines.some((l) => l.startsWith("Achievement: First climb"))).toBe(true);
    expect(ashBalance(meta)).toBe(1);
  });

  it("a daily run counts toward the streak and the daily count once", () => {
    const { meta } = make();
    const a = recordRun(meta, finished({ fights: 4, daily: true }));
    expect(a.firstDaily).toBe(true);
    expect(meta.daily().done).toBe(true);
    expect(meta.stat(STAT.dailies)).toBe(1);
    const b = recordRun(meta, finished({ fights: 6, daily: true }));
    expect(b.firstDaily).toBe(false);
    expect(meta.stat(STAT.dailies)).toBe(1);
    expect(meta.streak().count).toBe(1);
    expect(meta.daily().best).toBeGreaterThan(0);
  });

  it("achievements fire at their targets", () => {
    const { meta } = make();
    expect(ACHIEVEMENTS).toHaveLength(12);
    for (let i = 0; i < 10; i++) recordRun(meta, finished({ fights: 5 }));
    expect(meta.hasAchievement("runs-10")).toBe(true);
    expect(meta.hasAchievement("fights-50")).toBe(true);
    expect(meta.hasAchievement("runs-25")).toBe(false);
  });

  it("the best cards-in-one-turn is kept with setMax", () => {
    const { meta } = make();
    const r = finished({ fights: 3 });
    r.stats.maxCardsTurn = 8;
    recordRun(meta, r);
    expect(meta.hasAchievement("turn-8")).toBe(true);
    const r2 = finished({ fights: 3 });
    r2.stats.maxCardsTurn = 2;
    recordRun(meta, r2);
    expect(meta.stat(STAT.cardsOneTurn)).toBe(8);
  });

  it("a real bot run can be recorded end to end", () => {
    const { meta } = make();
    const r = newRun({ seed: 9, owned: ownedCards(meta), deckId: "ward" });
    let guard = 4000;
    while (r.phase !== "over" && guard-- > 0) act(r, greedy(r));
    const res = recordRun(meta, r);
    expect(res.ash).toBe(r.ash);
    expect(meta.stat(STAT.runs)).toBe(1);
  });
});

describe("text and sharing", () => {
  it("title line says how to start a streak, then shows it", () => {
    const { meta, c } = make();
    expect(titleLine(meta)).toContain("No streak yet");
    recordRun(meta, finished({ fights: 3 }));
    expect(titleLine(meta)).toContain("Streak: 1 day");
    c.day(1);
    expect(titleLine(meta)).toContain("Play today to keep it");
  });

  it("the share text is plain: score, fights and deck size, no link", () => {
    const { meta } = make();
    const r = finished({ fights: 9, daily: true });
    recordRun(meta, r);
    const text = shareDaily(meta, r);
    expect(text).toContain("Cinderdeck Daily");
    expect(text).toContain("Fights 9 of 12");
    expect(text).toContain("Deck: 10 cards");
    expect(text).not.toMatch(/https?:/);
  });

  it("a blocked or corrupt save starts a fresh player", () => {
    const store = new Map<string, string>([["cinderdeck:meta", "{not json"]]);
    const b: SaveBackend = { getItem: (k) => store.get(k) ?? null, setItem: () => { throw new Error("full"); }, removeItem: () => {} };
    const meta = createMeta(new SafeStorage("cinderdeck", b));
    expect(ashBalance(meta)).toBe(0);
    expect(() => earnAsh(meta, 25)).not.toThrow();
  });
});
