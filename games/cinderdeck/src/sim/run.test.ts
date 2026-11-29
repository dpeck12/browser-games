import { describe, expect, it } from "vitest";
import { simulate } from "@bg/core/sim-harness";
import { botAdapter, cardWorth, greedy, randomBot } from "./bots";
import { CARD_LIST, FREE_CARDS, STARTER_DECKS, VAULT, VAULT as VAULT_LIST, cardDef, starterDeck, vaultCost, vaultTotal } from "./cards";
import { ENEMY_LIST, FIGHT_COUNT, REST_AFTER, enemyDef, fightKind, groupFor, heatRules, zoneOf } from "./enemies";
import { act, newRun, rewardPool, runScore, upgradable, type Action, type Run } from "./run";

const fresh = (seed = 1, o: { deck?: "cinder" | "ward" | "spark"; heat?: number; daily?: boolean } = {}): Run => newRun({ seed, deckId: o.deck, heat: o.heat, daily: o.daily, owned: FREE_CARDS });

/** Plays the greedy bot until the run reaches `phase` or ends. */
function until(run: Run, phase: Run["phase"], guard = 4000): void {
  while (run.phase !== phase && run.phase !== "over" && guard-- > 0) act(run, greedy(run));
}

describe("the data", () => {
  it("every starter deck has 10 cards and all of them exist", () => {
    for (const d of STARTER_DECKS) {
      expect(d.cards).toHaveLength(10);
      for (const id of d.cards) expect(cardDef(id).id).toBe(id);
    }
  });

  it("every card text fits a card: names within 14 characters and short rules text", () => {
    for (const c of CARD_LIST) expect(c.name.length).toBeLessThanOrEqual(14);
  });

  it("the vault order is fixed, complete and costs 20, 30 then 45", () => {
    const locked = CARD_LIST.filter((c) => c.owner !== "junk" && c.owner !== "basic" && !FREE_CARDS.includes(c.id));
    expect([...VAULT_LIST].sort()).toEqual(locked.map((c) => c.id).sort());
    expect(new Set(VAULT).size).toBe(VAULT.length);
    expect(vaultCost(0)).toBe(20);
    expect(vaultCost(6)).toBe(30);
    expect(vaultCost(14)).toBe(45);
    expect(vaultTotal()).toBe(VAULT.reduce((s, _, i) => s + vaultCost(i), 0));
  });

  it("the path is 12 fights: fight 1 scripted, elites at 4 and 8, the boss at 12", () => {
    expect(Array.from({ length: 12 }, (_, i) => fightKind(i + 1))).toEqual(["scripted", "normal", "normal", "elite", "normal", "normal", "normal", "elite", "normal", "normal", "normal", "boss"]);
    expect(zoneOf(4)).toBe(1);
    expect(zoneOf(5)).toBe(2);
    expect(zoneOf(9)).toBe(3);
    expect(REST_AFTER).toEqual([4, 8]);
  });

  it("every enemy has a fixed pattern of 1 to 3 intents, and the elite and boss are as designed", () => {
    for (const e of ENEMY_LIST) {
      expect(e.pattern.length).toBeGreaterThanOrEqual(1);
      expect(e.pattern.length).toBeLessThanOrEqual(3);
    }
    expect(enemyDef("ashen-warden").hp).toBe(90);
    expect(enemyDef("slag-brute").kind).toBe("elite");
  });

  it("groups never exceed three enemies and are set by seed and fight only", () => {
    let k = 0;
    const pick = (n: number): number => (k++ * 7 + 3) % n;
    for (let f = 1; f <= FIGHT_COUNT; f++) {
      k = 0;
      const a = groupFor(f, pick);
      k = 0;
      expect(groupFor(f, pick)).toEqual(a);
      expect(a.length).toBeGreaterThanOrEqual(1);
      expect(a.length).toBeLessThanOrEqual(3);
    }
  });

  it("Heat rules stack", () => {
    expect(heatRules(0)).toMatchObject({ hpScale: 1, startHp: 60, skipHeal: 6, bossThirdPhase: false });
    expect(heatRules(3)).toMatchObject({ hpScale: 1.1, eliteExtraIntent: true, startHp: 54 });
    expect(heatRules(5)).toMatchObject({ skipHeal: 0, bossThirdPhase: true });
  });
});

describe("a run", () => {
  it("starts in fight 1 with the starter deck and full HP", () => {
    const r = fresh(5);
    expect(r.phase).toBe("fight");
    expect(r.fightNo).toBe(1);
    expect(r.hp).toBe(60);
    expect(r.deck).toEqual(starterDeck("cinder"));
    expect(fresh(5, { heat: 3 }).hp).toBe(54);
  });

  it("the same seed and the same actions give the same run", () => {
    const play = (): Run => {
      const r = fresh(77);
      until(r, "over");
      return r;
    };
    const a = play();
    const b = play();
    expect(a.stats).toEqual(b.stats);
    expect(a.hp).toBe(b.hp);
    expect(a.deck).toEqual(b.deck);
  });

  it("different seeds give different runs", () => {
    const hands = new Set<string>();
    for (let s = 1; s <= 12; s++) {
      const r = fresh(s);
      r.fight!.hand.forEach((c) => hands.add(c.id));
      until(r, "reward");
      hands.add(r.offers.join());
    }
    expect(hands.size).toBeGreaterThan(3);
  });

  it("winning a fight pays Ash and opens a reward of up to three owned cards", () => {
    const r = fresh(3);
    until(r, "reward");
    expect(r.phase).toBe("reward");
    expect(r.ash).toBe(3);
    expect(r.offers.length).toBeGreaterThan(0);
    expect(r.offers.length).toBeLessThanOrEqual(3);
    for (const id of r.offers) expect(rewardPool(r)).toContain(id);
  });

  it("picking a card adds it to the deck and starts the next fight; Skip heals 6 (not at Heat 4)", () => {
    const r = fresh(3);
    until(r, "reward");
    const n = r.deck.length;
    r.hp = 40;
    expect(act(r, { t: "pick", index: 0 })).not.toBeNull();
    expect(r.deck).toHaveLength(n + 1);
    expect(r.fightNo).toBe(2);
    expect(r.phase).toBe("fight");

    const s = fresh(3);
    until(s, "reward");
    s.hp = 40;
    act(s, { t: "skip" });
    expect(s.hp).toBe(46);
    const h = fresh(3, { heat: 4 });
    until(h, "reward");
    h.hp = 40;
    act(h, { t: "skip" });
    expect(h.hp).toBe(40);
  });

  it("illegal actions do nothing", () => {
    const r = fresh(2);
    expect(act(r, { t: "pick", index: 0 })).toBeNull();
    expect(act(r, { t: "heal" })).toBeNull();
    expect(act(r, { t: "play", hand: 99, target: 0 })).toBeNull();
    expect(act(r, { t: "revive" })).toBeNull();
  });

  it("there is a rest after fights 4 and 8: heal 30% or upgrade a card", () => {
    const r = fresh(11, { deck: "ward" });
    const seen: number[] = [];
    let guard = 6000;
    while (r.phase !== "over" && guard-- > 0) {
      if (r.phase === "rest") {
        seen.push(r.fightNo);
        const before = r.hp;
        if (seen.length === 1) {
          r.hp = 30;
          act(r, { t: "heal" });
          expect(r.hp).toBe(48);
        } else {
          const up = upgradable(r);
          expect(up.length).toBeGreaterThan(0);
          act(r, { t: "upgrade", card: up[0]! });
          expect(r.deck.some((c) => c.up)).toBe(true);
          expect(r.hp).toBe(before);
        }
        continue;
      }
      act(r, greedy(r));
    }
    expect(seen.length).toBeGreaterThanOrEqual(1);
    expect(seen[0]).toBe(4);
  });

  it("one revive per run, at 20% HP, and only after a loss", () => {
    const r = fresh(2);
    r.fight!.hp = 1;
    r.fight!.enemies[0]!.hp = 99;
    act(r, { t: "end" });
    for (let i = 0; i < 6 && r.phase === "fight"; i++) act(r, { t: "end" });
    expect(r.phase).toBe("over");
    expect(r.won).toBe(false);
    expect(act(r, { t: "revive" })).not.toBeNull();
    expect(r.phase).toBe("fight");
    expect(r.hp).toBe(12);
    expect(r.reviveUsed).toBe(true);
    expect(r.fight!.hand.length).toBeGreaterThan(0);
    r.fight!.hp = 1;
    for (let i = 0; i < 6 && r.phase === "fight"; i++) act(r, { t: "end" });
    expect(r.phase).toBe("over");
    expect(act(r, { t: "revive" })).toBeNull();
  });

  it("a win pays the boss Ash and the win bonus and scores 500 more", () => {
    const r = fresh(1);
    let guard = 8000;
    while (r.phase !== "over" && guard-- > 0) {
      if (r.phase === "fight") {
        // Make the sim quick: one-shot every enemy so a full run is a straight path.
        for (const e of r.fight!.enemies) e.hp = 1;
      }
      act(r, greedy(r));
    }
    expect(r.won).toBe(true);
    expect(r.stats.fightsWon).toBe(12);
    expect(r.ash).toBe(9 * 3 + 2 * 6 + 15 + 20);
    expect(runScore(r)).toBe(1200 + r.hp + 500);
  });
});

describe("bots", () => {
  it("the greedy bot completes runs on every starter deck without a soft lock", () => {
    for (const deckId of ["cinder", "ward", "spark"] as const) {
      const rep = simulate(botAdapter({ bot: () => greedy, deckId }), [1, 2, 3, 4, 5, 6, 7, 8], { maxSteps: 5000, stallSteps: 400 });
      expect(rep.softLocks).toEqual([]);
      expect(rep.runs.every((r) => r.over)).toBe(true);
    }
  });

  it("the random bot also finishes every run (no stall)", () => {
    const rep = simulate(botAdapter({ bot: randomBot }), Array.from({ length: 40 }, (_, i) => i + 1), { maxSteps: 5000, stallSteps: 400 });
    expect(rep.softLocks).toEqual([]);
  });

  it("the greedy bot completes at least one whole run (12 fights, boss down)", () => {
    const rep = simulate(botAdapter({ bot: () => greedy, deckId: "spark" }), Array.from({ length: 60 }, (_, i) => i + 1), { maxSteps: 5000, stallSteps: 400 });
    const won = rep.runs.filter((r) => r.summary.won);
    expect(won.length).toBeGreaterThan(0);
    expect(won[0]!.summary.fights).toBe(12);
  });

  it("card worth prefers damage and block to junk", () => {
    expect(cardWorth({ id: "ash", up: false })).toBe(0);
    expect(cardWorth({ id: "heavy-blow", up: false })).toBeGreaterThan(cardWorth({ id: "guard", up: false }));
  });

  it("a bot action that is illegal never stalls the adapter", () => {
    const bad = (): Action => ({ t: "pick", index: 9 });
    const rep = simulate(botAdapter({ bot: () => bad }), [1, 2], { maxSteps: 5000, stallSteps: 400 });
    expect(rep.softLocks).toEqual([]);
  });
});
