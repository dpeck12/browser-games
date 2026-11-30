/**
 * Isle Rivals rules: towns on islands joined by bridges. Towns you own grow
 * troops; send troops along a bridge to reinforce or attack. Take every town
 * to win. Pure, deterministic TypeScript (no physics), so it runs in tests
 * and headless AI matches. Coordinates are design pixels (1280x720).
 */

export type Owner = -1 | 0 | 1;

export interface TownDef {
  x: number;
  y: number;
  /** Starting owner: -1 neutral, 0 player, 1 rival. */
  owner: Owner;
  troops: number;
  /** 1 = village, 2 = town, 3 = city: growth rate and cap scale with it. */
  size: 1 | 2 | 3;
}

export interface MapDef {
  id: string;
  name: string;
  towns: TownDef[];
  /** Pairs of town indices joined by a bridge. */
  bridges: Array<[number, number]>;
}

export interface Town extends TownDef {
  id: number;
}

export interface Squad {
  owner: 0 | 1;
  troops: number;
  from: number;
  to: number;
  /** 0..1 along the bridge. */
  t: number;
}

export const RULES = {
  /** Troops per second per size unit for owned towns. */
  growthPerSize: 0.55,
  capPerSize: 25,
  /** Squad speed in design pixels per second. */
  speed: 150,
  /**
   * Matches end after this long (seconds); most troops wins. Four minutes was the original design value and
   * is not tuned. The HUD countdown reads this too, so the two cannot drift apart.
   */
  timeLimitS: 240,
};

/** Things the view cares about (sound, particles). The sim itself ignores them. */
export type WorldEvent =
  | { type: "send"; owner: 0 | 1; from: number; to: number; troops: number }
  /** A squad reached a town. `captured` is true when it took the town from `prevOwner`. */
  | { type: "arrive"; owner: 0 | 1; town: number; captured: boolean; prevOwner: Owner };

export class World {
  /** Optional listener for `WorldEvent`s (the scene sets it; headless runs leave it unset). */
  onEvent: ((e: WorldEvent) => void) | null = null;
  readonly towns: Town[];
  readonly bridges: Array<[number, number]>;
  readonly neighbours: number[][];
  squads: Squad[] = [];
  time = 0;
  winner: 0 | 1 | null = null;
  private growth: number[];

  constructor(readonly map: MapDef) {
    this.towns = map.towns.map((t, id) => ({ ...t, id }));
    this.bridges = map.bridges;
    this.neighbours = this.towns.map(() => []);
    for (const [a, b] of map.bridges) {
      this.neighbours[a]!.push(b);
      this.neighbours[b]!.push(a);
    }
    this.growth = this.towns.map(() => 0);
  }

  connected(a: number, b: number): boolean {
    return this.neighbours[a]!.includes(b);
  }

  distance(a: number, b: number): number {
    const p = this.towns[a]!;
    const q = this.towns[b]!;
    return Math.hypot(p.x - q.x, p.y - q.y);
  }

  /**
   * Send `fraction` of a town's troops along a bridge. Returns false if not
   * allowed (not your town, no bridge, or fewer than 2 troops to send).
   */
  send(owner: 0 | 1, from: number, to: number, fraction: number): boolean {
    const src = this.towns[from];
    if (!src || src.owner !== owner || !this.connected(from, to) || this.winner !== null) return false;
    const n = Math.floor(src.troops * Math.max(0, Math.min(1, fraction)));
    if (n < 1) return false;
    src.troops -= n;
    this.squads.push({ owner, troops: n, from, to, t: 0 });
    this.onEvent?.({ type: "send", owner, from, to, troops: n });
    return true;
  }

  step(dt: number): void {
    if (this.winner !== null) return;
    this.time += dt;
    for (const town of this.towns) {
      if (town.owner === -1) continue;
      const cap = RULES.capPerSize * town.size;
      if (town.troops >= cap) continue;
      this.growth[town.id]! += RULES.growthPerSize * town.size * dt;
      const whole = Math.floor(this.growth[town.id]!);
      if (whole > 0) {
        town.troops = Math.min(cap, town.troops + whole);
        this.growth[town.id]! -= whole;
      }
    }

    const arrived: Squad[] = [];
    for (const s of this.squads) {
      s.t += (RULES.speed * dt) / this.distance(s.from, s.to);
      if (s.t >= 1) arrived.push(s);
    }
    this.squads = this.squads.filter((s) => s.t < 1);
    for (const s of arrived) this.arrive(s);

    this.checkWin();
  }

  /** Squads meeting a town: reinforce if friendly, otherwise fight. */
  private arrive(s: Squad): void {
    const town = this.towns[s.to]!;
    if (town.owner === s.owner) {
      town.troops += s.troops;
      this.onEvent?.({ type: "arrive", owner: s.owner, town: town.id, captured: false, prevOwner: town.owner });
      return;
    }
    const prevOwner = town.owner;
    town.troops -= s.troops;
    const captured = town.troops < 0;
    if (captured) {
      town.owner = s.owner;
      town.troops = -town.troops;
      this.growth[town.id] = 0;
    }
    this.onEvent?.({ type: "arrive", owner: s.owner, town: town.id, captured, prevOwner });
  }

  /** Total troops in towns and on the move. */
  strength(owner: 0 | 1): number {
    let n = 0;
    for (const t of this.towns) if (t.owner === owner) n += t.troops;
    for (const s of this.squads) if (s.owner === owner) n += s.troops;
    return n;
  }

  townsOf(owner: Owner): Town[] {
    return this.towns.filter((t) => t.owner === owner);
  }

  private checkWin(): void {
    const alive = (o: 0 | 1) => this.towns.some((t) => t.owner === o) || this.squads.some((s) => s.owner === o);
    if (!alive(1)) this.winner = 0;
    else if (!alive(0)) this.winner = 1;
    else if (this.time >= RULES.timeLimitS) this.winner = this.strength(0) >= this.strength(1) ? 0 : 1;
  }
}
