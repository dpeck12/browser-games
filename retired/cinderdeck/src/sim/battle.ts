/**
 * One fight. Pure logic: no Pixi, no DOM, no clock. The state is plain data (the random generator is a number), so a
 * run can be saved and replayed. Animation speed never changes an outcome.
 */
import { cardDef, numbers, type CardInst } from "./cards";
import { enemyDef, heatRules, type EnemyDef, type Intent } from "./enemies";

export const HAND_SIZE = 5;
export const HAND_CAP = 8;
export const ENERGY = 3;

export interface EnemyState {
  uid: number;
  def: string;
  hp: number;
  maxHp: number;
  block: number;
  burn: number;
  strength: number;
  /** Index into the current pattern. */
  step: number;
  /** Which pattern is active: 0 is the base one, 1 and up are the phases. */
  phase: number;
  dead: boolean;
}

export type FightEvent =
  | { t: "turn"; n: number }
  | { t: "draw"; n: number }
  | { t: "play"; card: string; up: boolean; target: number }
  | { t: "hit"; target: number; amount: number; blocked: number }
  | { t: "burn"; target: number; amount: number }
  | { t: "block"; amount: number }
  | { t: "thorns"; amount: number }
  | { t: "heal"; amount: number }
  | { t: "kill"; target: number }
  | { t: "enemy"; idx: number; intent: Intent }
  | { t: "hurt"; amount: number; blocked: number; from: number }
  | { t: "break" }
  | { t: "junk"; n: number }
  | { t: "phase"; idx: number }
  | { t: "end"; result: "win" | "lose" };

export interface Fight {
  fightNo: number;
  heat: number;
  enemies: EnemyState[];
  hand: CardInst[];
  drawPile: CardInst[];
  discard: CardInst[];
  exhausted: CardInst[];
  energy: number;
  block: number;
  thorns: number;
  hp: number;
  maxHp: number;
  turn: number;
  /** Index of the next enemy to act in the enemy phase. */
  actor: number;
  cardsThisTurn: number;
  maxCardsTurn: number;
  /** Damage taken to HP (not block) so far. */
  damageTaken: number;
  rng: number;
  over: "win" | "lose" | null;
  events: FightEvent[];
}

/** mulberry32 on a plain number, so a Fight stays serialisable. */
export function nextRandom(f: { rng: number }): number {
  f.rng = (f.rng + 0x6d2b79f5) >>> 0;
  let t = f.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

const randInt = (f: { rng: number }, n: number): number => Math.floor(nextRandom(f) * n);

export function shuffle<T>(f: { rng: number }, items: T[]): void {
  for (let i = items.length - 1; i > 0; i--) {
    const j = randInt(f, i + 1);
    [items[i], items[j]] = [items[j]!, items[i]!];
  }
}

function makeEnemy(uid: number, id: string, heat: number): EnemyState {
  const d = enemyDef(id);
  const hp = Math.round(d.hp * heatRules(heat).hpScale);
  return { uid, def: id, hp, maxHp: hp, block: 0, burn: 0, strength: 0, step: 0, phase: 0, dead: false };
}

export function newFight(args: { fightNo: number; heat: number; deck: readonly CardInst[]; hp: number; maxHp: number; enemies: readonly string[]; seed: number }): Fight {
  const f: Fight = {
    fightNo: args.fightNo,
    heat: args.heat,
    enemies: args.enemies.map((id, i) => makeEnemy(i, id, args.heat)),
    hand: [],
    drawPile: args.deck.map((c) => ({ ...c })),
    discard: [],
    exhausted: [],
    energy: 0,
    block: 0,
    thorns: 0,
    hp: args.hp,
    maxHp: args.maxHp,
    turn: 0,
    actor: 0,
    cardsThisTurn: 0,
    maxCardsTurn: 0,
    damageTaken: 0,
    rng: args.seed >>> 0,
    over: null,
    events: [],
  };
  shuffle(f, f.drawPile);
  if (args.fightNo === 1) scriptHand(f);
  startTurn(f);
  return f;
}

/** Fight 1 teaches with a fixed opening hand: three Strikes and two Guards. */
function scriptHand(f: Fight): void {
  const want = ["strike", "strike", "strike", "guard", "guard"];
  const first: CardInst[] = [];
  for (const id of want) {
    const i = f.drawPile.findIndex((c) => c.id === id);
    if (i >= 0) first.push(f.drawPile.splice(i, 1)[0]!);
  }
  // Put them on top of the pile: drawn from the end.
  f.drawPile.push(...first.reverse());
}

export function livingEnemies(f: Fight): EnemyState[] {
  return f.enemies.filter((e) => !e.dead);
}

const EXTRA_ELITE_INTENT: Intent = { k: "atk", dmg: 6 };

/** The pattern an enemy is on now. Heat 2: an elite's base pattern has one more attack at the end. */
function activePattern(f: Fight, def: EnemyDef, e: EnemyState): readonly Intent[] {
  if (e.phase > 0) return def.phases![e.phase - 1]!.pattern;
  return heatRules(f.heat).eliteExtraIntent && def.kind === "elite" ? [...def.pattern, EXTRA_ELITE_INTENT] : def.pattern;
}

/** The intent an enemy will carry out next turn. */
export function intentOf(f: Fight, e: EnemyState): Intent {
  const def = enemyDef(e.def);
  const pattern = activePattern(f, def, e);
  return pattern[e.step % pattern.length]!;
}

/** Real damage one hit of an intent does to the player (strength included). */
export function intentDamage(e: EnemyState, i: Intent): { per: number; hits: number } {
  if (i.k === "atk") return { per: i.dmg + e.strength, hits: i.hits ?? 1 };
  if (i.k === "junk" && i.dmg) return { per: i.dmg + e.strength, hits: 1 };
  return { per: 0, hits: 0 };
}

/** Total damage the living enemies will deal next turn, before block. */
export function incomingDamage(f: Fight): number {
  let sum = 0;
  for (const e of livingEnemies(f)) {
    const d = intentDamage(e, intentOf(f, e));
    sum += d.per * d.hits;
  }
  return sum;
}

function draw(f: Fight, n: number): void {
  let drawn = 0;
  for (let i = 0; i < n; i++) {
    if (f.drawPile.length === 0) {
      if (f.discard.length === 0) break;
      f.drawPile = f.discard;
      f.discard = [];
      shuffle(f, f.drawPile);
    }
    const c = f.drawPile.pop()!;
    // Hand cap: extra draws go to the discard.
    if (f.hand.length >= HAND_CAP) f.discard.push(c);
    else {
      f.hand.push(c);
      drawn++;
    }
  }
  if (drawn > 0) f.events.push({ t: "draw", n: drawn });
}

function startTurn(f: Fight): void {
  f.turn++;
  f.block = 0;
  f.energy = ENERGY;
  f.cardsThisTurn = 0;
  f.events.push({ t: "turn", n: f.turn });
  draw(f, HAND_SIZE);
}

/** Damage to an enemy: block first, then HP. Returns the HP lost. */
function hitEnemy(f: Fight, idx: number, amount: number): void {
  const e = f.enemies[idx]!;
  if (e.dead || amount <= 0) return;
  const blocked = Math.min(e.block, amount);
  e.block -= blocked;
  const dmg = amount - blocked;
  e.hp -= dmg;
  f.events.push({ t: "hit", target: idx, amount: dmg, blocked });
  checkEnemy(f, idx);
}

function checkEnemy(f: Fight, idx: number): void {
  const e = f.enemies[idx]!;
  if (e.dead) return;
  if (e.hp <= 0) {
    e.hp = 0;
    e.dead = true;
    f.events.push({ t: "kill", target: idx });
    if (livingEnemies(f).length === 0) {
      f.over = "win";
      f.events.push({ t: "end", result: "win" });
    }
    return;
  }
  const def = enemyDef(e.def);
  if (def.phases) {
    const limit = heatRules(f.heat).bossThirdPhase ? def.phases.length : Math.min(1, def.phases.length);
    for (let p = limit; p > e.phase; p--) {
      if (e.hp <= def.phases[p - 1]!.below) {
        e.phase = p;
        e.step = 0;
        f.events.push({ t: "phase", idx });
        break;
      }
    }
  }
}

/** Damage to the player: block first, then HP. */
function hitPlayer(f: Fight, amount: number, from: number): void {
  if (amount <= 0 || f.over) return;
  const blocked = Math.min(f.block, amount);
  f.block -= blocked;
  const dmg = amount - blocked;
  f.hp -= dmg;
  f.damageTaken += dmg;
  f.events.push({ t: "hurt", amount: dmg, blocked, from });
  if (blocked > 0 && f.block === 0 && dmg === 0) f.events.push({ t: "break" });
  if (f.thorns > 0 && from >= 0) hitEnemy(f, from, f.thorns);
  if (f.hp <= 0 && !f.over) {
    f.hp = 0;
    f.over = "lose";
    f.events.push({ t: "end", result: "lose" });
  }
}

export function canPlay(f: Fight, handIdx: number): boolean {
  if (f.over) return false;
  const c = f.hand[handIdx];
  if (!c) return false;
  return cardDef(c.id).cost <= f.energy;
}

/** True when the card needs the player to pick one enemy. */
export function needsTarget(f: Fight, handIdx: number): boolean {
  const c = f.hand[handIdx];
  return !!c && cardDef(c.id).target === "enemy" && livingEnemies(f).length > 1;
}

/** Plays a card from the hand. `target` is an enemy index; ignored unless the card targets one enemy. Returns false if illegal. */
export function playCard(f: Fight, handIdx: number, target: number): boolean {
  if (!canPlay(f, handIdx)) return false;
  const inst = f.hand[handIdx]!;
  const def = cardDef(inst.id);
  const n = numbers(inst);
  let tIdx = -1;
  if (def.target === "enemy") {
    const alive = livingEnemies(f);
    const chosen = f.enemies[target];
    tIdx = chosen && !chosen.dead ? target : alive[0]!.uid;
    // Several enemies and no valid pick: the caller must say which one.
    if ((!chosen || chosen.dead) && alive.length > 1) return false;
  }
  f.hand.splice(handIdx, 1);
  f.energy -= def.cost;
  f.cardsThisTurn++;
  f.maxCardsTurn = Math.max(f.maxCardsTurn, f.cardsThisTurn);
  f.events.push({ t: "play", card: inst.id, up: inst.up, target: tIdx });

  const targets = def.target === "all" ? livingEnemies(f).map((e) => e.uid) : tIdx >= 0 ? [tIdx] : [];
  if (n.dmg > 0) for (const t of targets) for (let h = 0; h < n.hits; h++) hitEnemy(f, t, n.dmg);
  if (n.burn > 0)
    for (const t of targets) {
      const e = f.enemies[t]!;
      if (!e.dead) {
        e.burn += n.burn;
        f.events.push({ t: "burn", target: t, amount: n.burn });
      }
    }
  if (n.block > 0) {
    f.block += n.block;
    f.events.push({ t: "block", amount: n.block });
  }
  if (n.thorns > 0) {
    f.thorns += n.thorns;
    f.events.push({ t: "thorns", amount: n.thorns });
  }
  if (n.heal > 0) {
    const before = f.hp;
    f.hp = Math.min(f.maxHp, f.hp + n.heal);
    f.events.push({ t: "heal", amount: f.hp - before });
  }
  if (n.energy > 0) f.energy += n.energy;
  if (def.exhaust) f.exhausted.push(inst);
  else f.discard.push(inst);
  if (!f.over && n.draw > 0) draw(f, n.draw);
  return true;
}

function enemyAct(f: Fight, e: EnemyState): void {
  const intent = intentOf(f, e);
  const idx = e.uid;
  f.events.push({ t: "enemy", idx, intent });
  switch (intent.k) {
    case "atk": {
      const hits = intent.hits ?? 1;
      for (let h = 0; h < hits && !f.over; h++) hitPlayer(f, intent.dmg + e.strength, idx);
      break;
    }
    case "blk":
      e.block += intent.n;
      break;
    case "buff":
      e.strength += intent.str;
      if (intent.block) e.block += intent.block;
      break;
    case "junk":
      for (let i = 0; i < intent.n; i++) f.discard.push({ id: "ash", up: false });
      f.events.push({ t: "junk", n: intent.n });
      if (intent.dmg) hitPlayer(f, intent.dmg + e.strength, idx);
      break;
    case "shield":
      for (const o of livingEnemies(f)) o.block += intent.n;
      break;
  }
  e.step++;
}

/**
 * The enemy phase in three steps, so a screen can show one enemy at a time: `beginEnemyPhase` discards the hand,
 * `enemyStep` lets the next living enemy act (true while more remain), `finishEnemyPhase` ticks burn and starts the
 * next turn. `endTurn` runs all three at once, for bots and tests.
 */
export function beginEnemyPhase(f: Fight): void {
  if (f.over) return;
  f.discard.push(...f.hand);
  f.hand = [];
  // Enemy block lasts through the player's turn and is gone when the enemy phase starts.
  for (const e of f.enemies) e.block = 0;
  f.actor = 0;
}

/** Lets the next living enemy act. Returns true while another enemy is still to act. */
export function enemyStep(f: Fight): boolean {
  while (f.actor < f.enemies.length && !f.over) {
    const e = f.enemies[f.actor++]!;
    if (e.dead) continue;
    enemyAct(f, e);
    break;
  }
  return !f.over && f.enemies.slice(f.actor).some((e) => !e.dead);
}

export function finishEnemyPhase(f: Fight): void {
  if (!f.over) {
    for (let i = 0; i < f.enemies.length; i++) {
      const e = f.enemies[i]!;
      if (e.dead || e.burn <= 0) continue;
      const amount = e.burn;
      e.burn--;
      e.hp -= amount;
      f.events.push({ t: "hit", target: i, amount, blocked: 0 });
      checkEnemy(f, i);
      if (f.over) break;
    }
  }
  if (!f.over) startTurn(f);
}

/** Ends the player's turn and runs the whole enemy phase. */
export function endTurn(f: Fight): void {
  if (f.over) return;
  beginEnemyPhase(f);
  while (enemyStep(f)) {
    /* every enemy acts */
  }
  finishEnemyPhase(f);
}
