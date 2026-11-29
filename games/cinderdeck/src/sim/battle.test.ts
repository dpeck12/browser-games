import { describe, expect, it } from "vitest";
import { ENERGY, HAND_CAP, HAND_SIZE, beginEnemyPhase, canPlay, endTurn, enemyStep, finishEnemyPhase, incomingDamage, intentOf, livingEnemies, needsTarget, newFight, playCard, type Fight } from "./battle";
import { canUpgrade, describe as describeCard, numbers, starterDeck, upgraded, type CardInst } from "./cards";

const c = (id: string, up = false): CardInst => ({ id, up });

/** A fight with a chosen hand against chosen enemies. The draw pile is the starter deck. */
function setup(enemies: string[], hand: CardInst[] = [], opts: { hp?: number; fightNo?: number; heat?: number } = {}): Fight {
  const f = newFight({ fightNo: opts.fightNo ?? 2, heat: opts.heat ?? 0, deck: starterDeck("cinder"), hp: opts.hp ?? 60, maxHp: 60, enemies, seed: 7 });
  f.hand = hand;
  f.energy = ENERGY;
  f.events = [];
  return f;
}

describe("a turn", () => {
  it("draws five cards and gives three energy", () => {
    const f = newFight({ fightNo: 2, heat: 0, deck: starterDeck("cinder"), hp: 60, maxHp: 60, enemies: ["cinder-rat"], seed: 1 });
    expect(f.hand).toHaveLength(HAND_SIZE);
    expect(f.energy).toBe(ENERGY);
    expect(f.drawPile).toHaveLength(5);
  });

  it("fight 1 opens with a fixed hand of the Strikes and Guards in the deck", () => {
    const f = newFight({ fightNo: 1, heat: 0, deck: starterDeck("ward"), hp: 60, maxHp: 60, enemies: ["cellar-rat"], seed: 99 });
    expect(f.hand.filter((x) => x.id === "strike")).toHaveLength(3);
    expect(f.hand.filter((x) => x.id === "guard")).toHaveLength(2);
  });

  it("is the same for the same seed", () => {
    const mk = () => newFight({ fightNo: 3, heat: 0, deck: starterDeck("spark"), hp: 60, maxHp: 60, enemies: ["pit-bat"], seed: 1234 });
    expect(mk().hand).toEqual(mk().hand);
  });

  it("discards the hand and draws five fresh cards after End Turn", () => {
    const f = setup(["cinder-rat"], [c("strike")]);
    endTurn(f);
    expect(f.turn).toBe(2);
    expect(f.hand).toHaveLength(HAND_SIZE);
    expect(f.discard.some((x) => x.id === "strike")).toBe(true);
  });

  it("reshuffles the discard when the draw pile runs out", () => {
    const f = setup(["cinder-rat"], []);
    f.drawPile = [c("strike")];
    f.discard = [c("guard"), c("guard"), c("guard"), c("guard")];
    endTurn(f);
    expect(f.hand).toHaveLength(HAND_SIZE);
  });

  it("an empty draw pile and discard leaves a smaller hand, never a stall", () => {
    const f = setup(["cinder-rat"], []);
    f.drawPile = [c("strike"), c("strike")];
    f.discard = [];
    endTurn(f);
    expect(f.hand.length).toBeLessThanOrEqual(HAND_SIZE);
    expect(f.over).toBeNull();
  });

  it("caps the hand at eight; extra draws go to the discard", () => {
    const f = setup(["cinder-rat"], [c("overclock")]);
    f.hand = [c("overclock"), ...Array.from({ length: 6 }, () => c("guard"))];
    f.drawPile = Array.from({ length: 10 }, () => c("strike"));
    f.discard = [];
    expect(playCard(f, 0, 0)).toBe(true); // draws 3: hand of 6 can only take 2
    expect(f.hand).toHaveLength(HAND_CAP);
    expect(f.discard).toHaveLength(1);
  });
});

describe("playing cards", () => {
  it("spends energy and rejects a card that costs too much", () => {
    const f = setup(["moss-mold"], [c("heavy-blow"), c("heavy-blow")]);
    expect(playCard(f, 0, 0)).toBe(true);
    expect(f.energy).toBe(1);
    expect(canPlay(f, 0)).toBe(false);
    expect(playCard(f, 0, 0)).toBe(false);
    expect(f.hand).toHaveLength(1);
  });

  it("rejects an action on a card not in the hand", () => {
    const f = setup(["cinder-rat"], [c("strike")]);
    expect(playCard(f, 3, 0)).toBe(false);
    expect(playCard(f, -1, 0)).toBe(false);
  });

  it("damage goes through enemy block first", () => {
    const f = setup(["moss-mold"], [c("strike")]);
    f.enemies[0]!.block = 4;
    const hp = f.enemies[0]!.hp;
    playCard(f, 0, 0);
    expect(f.enemies[0]!.block).toBe(0);
    expect(f.enemies[0]!.hp).toBe(hp - 2);
  });

  it("a single-target card with two living enemies needs a target", () => {
    const f = setup(["cinder-rat", "pit-bat"], [c("strike")]);
    expect(needsTarget(f, 0)).toBe(true);
    expect(playCard(f, 0, -1)).toBe(false);
    expect(playCard(f, 0, 1)).toBe(true);
    expect(f.enemies[1]!.hp).toBeLessThan(f.enemies[1]!.maxHp);
  });

  it("an all-enemies card hits everything", () => {
    const f = setup(["cinder-rat", "pit-bat"], [c("cleave")]);
    playCard(f, 0, -1);
    for (const e of f.enemies) expect(e.hp).toBeLessThan(e.maxHp);
  });

  it("a multi-hit card hits several times", () => {
    const f = setup(["moss-mold"], [c("flurry")]);
    const hp = f.enemies[0]!.hp;
    playCard(f, 0, 0);
    expect(f.enemies[0]!.hp).toBe(hp - 8);
  });

  it("Block is lost at the start of the next turn", () => {
    const f = setup(["moss-mold"], [c("guard")]);
    playCard(f, 0, 0);
    expect(f.block).toBe(5);
    f.enemies[0]!.step = 1; // the Mold blocks this turn, so no damage
    endTurn(f);
    expect(f.block).toBe(0);
  });

  it("an exhausted card is out for the rest of the fight", () => {
    const f = setup(["cinder-rat"], [c("surge")]);
    playCard(f, 0, 0);
    expect(f.exhausted).toHaveLength(1);
    expect(f.energy).toBe(ENERGY + 1);
    expect(f.discard).toHaveLength(0);
  });

  it("Heal does not go above max HP", () => {
    const f = setup(["cinder-rat"], [c("mend")], { hp: 58 });
    playCard(f, 0, 0);
    expect(f.hp).toBe(60);
  });

  it("Ash does nothing and is removed when played", () => {
    const f = setup(["cinder-rat"], [c("ash")]);
    playCard(f, 0, 0);
    expect(f.exhausted[0]!.id).toBe("ash");
    expect(f.hp).toBe(60);
  });

  it("an upgrade adds 30% rounded up, and not to draw or energy", () => {
    expect(upgraded(6)).toBe(8);
    expect(upgraded(5)).toBe(7);
    expect(numbers(c("strike", true)).dmg).toBe(8);
    expect(numbers(c("recycle", true)).draw).toBe(1);
    expect(canUpgrade("recycle")).toBe(false);
    expect(canUpgrade("strike")).toBe(true);
    expect(describeCard(c("flurry"))).toContain("x2");
  });
});

describe("burn, thorns and block", () => {
  it("burn ticks at the end of the turn and falls by one", () => {
    const f = setup(["gargoyle"], [c("kindle")]);
    const hp = f.enemies[0]!.hp;
    playCard(f, 0, 0);
    expect(f.enemies[0]!.burn).toBe(5);
    endTurn(f);
    expect(f.enemies[0]!.hp).toBe(hp - 5);
    expect(f.enemies[0]!.burn).toBe(4);
  });

  it("burn goes through block", () => {
    const f = setup(["gargoyle"], [c("kindle")]);
    const hp = f.enemies[0]!.hp;
    playCard(f, 0, 0);
    endTurn(f);
    // The Gargoyle blocked 10 this turn, and the burn still landed in full.
    expect(f.enemies[0]!.hp).toBe(hp - 5);
  });

  it("burn can kill and win the fight", () => {
    const f = setup(["cinder-rat"], [c("kindle")]);
    f.enemies[0]!.hp = 3;
    playCard(f, 0, 0);
    endTurn(f);
    expect(f.over).toBe("win");
  });

  it("thorns hurt an attacker for each hit", () => {
    const f = setup(["pit-bat"], [c("counter")]);
    playCard(f, 0, 0);
    expect(f.thorns).toBe(4);
    const hp = f.enemies[0]!.hp;
    endTurn(f);
    expect(f.enemies[0]!.hp).toBe(hp - 8); // two hits
  });

  it("block absorbs before HP", () => {
    const f = setup(["cinder-rat"], [c("guard")], { fightNo: 3 });
    playCard(f, 0, 0);
    endTurn(f);
    expect(f.hp).toBe(60 - 2);
  });

  it("a Strength buff makes later hits bigger", () => {
    const f = setup(["ember-cultist"], []);
    endTurn(f);
    expect(f.enemies[0]!.strength).toBe(2);
    expect(incomingDamage(f)).toBeGreaterThan(0);
  });
});

describe("enemies", () => {
  it("shows the next intent and follows the fixed pattern", () => {
    const f = setup(["pit-bat"], []);
    const e = f.enemies[0]!;
    expect(intentOf(f, e).k).toBe("atk");
    endTurn(f);
    expect(intentOf(f, e).k).toBe("blk");
    endTurn(f);
    expect(intentOf(f, e).k).toBe("atk");
  });

  it("a shield intent gives every living enemy block", () => {
    const f = setup(["cinder-priest", "gargoyle"], []);
    endTurn(f);
    for (const e of f.enemies) expect(e.block).toBeGreaterThan(0);
  });

  it("junk adds Ash to the discard", () => {
    const f = setup(["ash-wisp"], []);
    f.drawPile = [];
    f.discard = [];
    endTurn(f);
    const all = [...f.hand, ...f.drawPile, ...f.discard];
    expect(all.some((x) => x.id === "ash")).toBe(true);
  });

  it("the boss changes pattern at 45 HP", () => {
    const f = setup(["ashen-warden"], [c("heavy-blow")], { fightNo: 12 });
    const e = f.enemies[0]!;
    e.hp = 50;
    playCard(f, 0, 0);
    expect(e.phase).toBe(1);
    expect(e.step).toBe(0);
  });

  it("Heat 5 gives the boss a third phase; Heat 0 does not", () => {
    const phaseAfterHit = (heat: number): number => {
      const f = setup(["ashen-warden"], [c("heavy-blow")], { fightNo: 12, heat });
      const e = f.enemies[0]!;
      e.hp = 30;
      playCard(f, 0, 0);
      return e.phase;
    };
    expect(phaseAfterHit(0)).toBe(1);
    expect(phaseAfterHit(5)).toBe(2);
  });

  it("Heat adds 10% enemy HP", () => {
    const a = setup(["gargoyle"], [], { heat: 0 }).enemies[0]!.maxHp;
    const b = setup(["gargoyle"], [], { heat: 1 }).enemies[0]!.maxHp;
    expect(b).toBe(Math.round(a * 1.1));
  });

  it("an elite takes an extra action from Heat 2", () => {
    const cycleLength = (heat: number): number => {
      const f = setup(["slag-brute"], [], { heat });
      const first = JSON.stringify(intentOf(f, f.enemies[0]!));
      for (let i = 1; i <= 8; i++) {
        f.enemies[0]!.step = i;
        if (JSON.stringify(intentOf(f, f.enemies[0]!)) === first && i > 1 && JSON.stringify(intentOf(f, { ...f.enemies[0]!, step: i + 1 })) === JSON.stringify(intentOf(f, { ...f.enemies[0]!, step: 1 }))) return i;
      }
      return -1;
    };
    expect(cycleLength(1)).toBe(3);
    expect(cycleLength(2)).toBe(4);
  });

  it("the enemy phase can be stepped one enemy at a time and matches End Turn", () => {
    const a = setup(["pit-bat", "cinder-rat"], []);
    const b = setup(["pit-bat", "cinder-rat"], []);
    beginEnemyPhase(a);
    let more = 0;
    while (enemyStep(a)) more++;
    finishEnemyPhase(a);
    endTurn(b);
    expect(more).toBe(1);
    expect(a.hp).toBe(b.hp);
    expect(a.turn).toBe(b.turn);
    expect(a.hand).toEqual(b.hand);
  });

  it("the player loses at 0 HP", () => {
    const f = setup(["cinder-rat"], [], { hp: 3 });
    endTurn(f);
    expect(f.over).toBe("lose");
    expect(f.hp).toBe(0);
    expect(playCard(f, 0, 0)).toBe(false);
  });

  it("living enemies shrink as they fall", () => {
    const f = setup(["cinder-rat", "pit-bat"], [c("heavy-blow")]);
    f.enemies[0]!.hp = 5;
    playCard(f, 0, 0);
    expect(livingEnemies(f)).toHaveLength(1);
    expect(f.over).toBeNull();
  });
});
