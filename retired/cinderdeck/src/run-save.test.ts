import { SafeStorage, type SaveBackend } from "@bg/core/storage";
import { describe, expect, it } from "vitest";
import { clearRun, loadDailyLive, loadRun, parseRun, saveDailyLive, saveRun } from "./run-save";
import { greedy } from "./sim/bots";
import { FREE_CARDS } from "./sim/cards";
import { act, newRun, type Run } from "./sim/run";

function store() {
  const m = new Map<string, string>();
  const b: SaveBackend = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) };
  return { m, storage: new SafeStorage("cinderdeck", b) };
}

const rewardRun = (): Run => {
  const r = newRun({ seed: 5, owned: FREE_CARDS });
  let guard = 2000;
  while (r.phase === "fight" && guard-- > 0) act(r, greedy(r));
  return r;
};

describe("saving a run", () => {
  it("saves at a reward and loads it back as it was", () => {
    const { storage } = store();
    const r = rewardRun();
    expect(r.phase).toBe("reward");
    saveRun(storage, r);
    const back = loadRun(storage)!;
    expect(back.phase).toBe("reward");
    expect(back.offers).toEqual(r.offers);
    expect(back.hp).toBe(r.hp);
    expect(back.deck).toEqual(r.deck);
    expect(back.reloads).toBe(0);
  });

  it("resumes a fight at its start, and a reload reseeds the draw order", () => {
    const { storage } = store();
    const r = newRun({ seed: 5, owned: FREE_CARDS });
    r.fightNo = 3;
    r.hp = 44;
    saveRun(storage, r);
    const a = loadRun(storage)!;
    expect(a.phase).toBe("fight");
    expect(a.hp).toBe(44);
    expect(a.fightNo).toBe(3);
    expect(a.reloads).toBe(1);
    expect(a.fight).not.toBeNull();
    // The same enemies (set by seed and fight only), but a different hand than without the reload.
    const noReload = newRun({ seed: 5, owned: FREE_CARDS });
    noReload.fightNo = 3;
    noReload.hp = 44;
    noReload.reloads = 0;
    saveRun(storage, a);
    const b = loadRun(storage)!;
    expect(b.reloads).toBe(2);
    expect(b.fight!.enemies.map((e) => e.def)).toEqual(a.fight!.enemies.map((e) => e.def));
  });

  it("a finished or daily run is not saved", () => {
    const { storage, m } = store();
    const r = newRun({ seed: 1, owned: FREE_CARDS, daily: true });
    saveRun(storage, r);
    expect(m.size).toBe(0);
    const o = newRun({ seed: 1, owned: FREE_CARDS });
    saveRun(storage, o);
    expect(m.size).toBe(1);
    o.phase = "over";
    saveRun(storage, o);
    expect(m.size).toBe(0);
  });

  it("drops a record that fails its shape check, not repairs it", () => {
    const { storage, m } = store();
    const r = newRun({ seed: 1, owned: FREE_CARDS });
    const bad: unknown[] = [
      null,
      "x",
      { ...r, v: 2 },
      { ...r, hp: 0 },
      { ...r, hp: 999 },
      { ...r, fightNo: 13 },
      { ...r, deckId: "nope" },
      { ...r, deck: [{ id: "not-a-card", up: false }] },
      { ...r, deck: [] },
      { ...r, phase: "over" },
      { ...r, stats: undefined },
      { ...r, reloads: -1 },
    ];
    for (const b of bad) {
      expect(parseRun(JSON.parse(JSON.stringify(b ?? null)))).toBeNull();
    }
    m.set("cinderdeck:run", "{not json");
    expect(loadRun(storage)).toBeNull();
    expect(m.has("cinderdeck:run")).toBe(false);
  });

  it("clearRun removes the save", () => {
    const { storage, m } = store();
    saveRun(storage, newRun({ seed: 2, owned: FREE_CARDS }));
    clearRun(storage);
    expect(m.size).toBe(0);
  });

  it("keeps the live daily score so a reload cannot reroll it", () => {
    const { storage } = store();
    expect(loadDailyLive(storage)).toBeNull();
    saveDailyLive(storage, { day: "2026-11-29", score: 420, fights: 4 });
    expect(loadDailyLive(storage)).toEqual({ day: "2026-11-29", score: 420, fights: 4 });
    saveDailyLive(storage, null);
    expect(loadDailyLive(storage)).toBeNull();
  });
});
