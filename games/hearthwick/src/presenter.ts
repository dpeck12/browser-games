import { CELLS, COLS, DRIFT, EMPTY, xOf, yOf, type Bonus, type MoveResult, type State, type Step } from "./sim/board";

/**
 * What is on screen, kept apart from the sim. The sim resolves a whole move at once; the presenter replays its steps as
 * animation (design doc 1.4): swap 0.18 s, pop 0.15 s, fall 0.09 s per cell, a 0.12 s beat between steps. It carries leftover
 * time from one phase into the next, so the frame rate (and a long frame) never changes where it ends up. After the last step
 * `vis` equals the sim board; presenter.test.ts checks that at 60, 144 and 240 Hz.
 */

export const SWAP_TIME = 0.18;
export const POP_TIME = 0.15;
export const FALL_PER_CELL = 0.09;
export const BEAT = 0.12;
export const SHUFFLE_TIME = 0.6;
/** After this many seconds of one resolve the animation runs at 2x, so a long cascade never holds input for long. */
export const SPEED_UP_AFTER = 1.5;

export interface Vis {
  kind: number;
  bonus: Bonus;
  frost: number;
  /** Drift hit points left (only for drift). */
  hp: number;
  /** Draw offset from the cell, in cells (negative = above its cell, falling in). */
  dx: number;
  dy: number;
  /** 0 normal, 1 gone: the pop. */
  pop: number;
  /** Lucky mark (LUCKY_*), 0 for none. */
  lucky: number;
}

export type PresenterEvent =
  | { type: "swap"; a: number; b: number }
  | { type: "invalid"; a: number; b: number }
  | { type: "pop"; step: Step }
  | { type: "fall"; step: Step }
  | { type: "shuffle" }
  | { type: "done" };

type Phase = { started?: boolean; t: number } & (
  | { type: "swap"; a: number; b: number }
  | { type: "bounce"; a: number; b: number }
  | { type: "pop"; step: Step }
  | { type: "fall"; step: Step }
  | { type: "beat" }
  | { type: "shuffle" }
);

export class Presenter {
  readonly vis: (Vis | null)[] = new Array<Vis | null>(CELLS).fill(null);
  private phases: Phase[] = [];
  private resolveTime = 0;
  /** The sim board after each queued move; the last one is what the picture snaps to when the queue empties. */
  private pending: State[] = [];
  /** True when the last finished move left the picture equal to the sim board (checked before it snaps). */
  consistent = true;
  private reshuffled = false;
  /** Instant mode (reduced motion): phases take no time. */
  instant = false;

  get busy(): boolean {
    return this.phases.length > 0;
  }

  /** Snap the picture to the sim board. */
  sync(s: State): void {
    this.phases = [];
    this.pending = [];
    for (let i = 0; i < CELLS; i++) {
      const k = s.kind[i]!;
      this.vis[i] = k === EMPTY ? null : { kind: k, bonus: s.bonus[i] as Bonus, frost: s.frost[i]!, hp: s.driftHp[i]!, dx: 0, dy: 0, pop: 0, lucky: s.lucky[i]! };
    }
  }

  /** A swap the sim refused: slide over and back. */
  bounce(a: number, b: number): void {
    this.phases.push({ type: "bounce", a, b, t: 0 });
    this.resolveTime = 0;
  }

  /** Queue a resolved move. `board` is the sim state after it, used to snap the picture after a reshuffle. */
  play(r: MoveResult, board: State): void {
    if (!r.valid) {
      this.bounce(r.a, r.b);
      return;
    }
    if (!this.busy) this.resolveTime = 0;
    this.phases.push({ type: "swap", a: r.a, b: r.b, t: 0 });
    r.steps.forEach((step, i) => {
      if (i > 0) this.phases.push({ type: "beat", t: 0 });
      this.phases.push({ type: "pop", step, t: 0 });
      this.phases.push({ type: "fall", step, t: 0 });
    });
    if (r.reshuffled) {
      this.phases.push({ type: "shuffle", t: 0 });
      this.reshuffled = true;
    }
    this.pending.push(board);
  }

  /** Advance by `dt` real seconds. Returns what started in that time, for sound and effects. */
  update(dt: number): PresenterEvent[] {
    const events: PresenterEvent[] = [];
    if (!this.busy) return events;
    let left = Math.max(0, dt);
    for (let guard = 0; guard < 1000 && this.phases.length > 0; guard++) {
      const phase = this.phases[0]!;
      if (!phase.started) {
        phase.started = true;
        this.begin(phase, events);
      }
      const need = this.duration(phase);
      const speed = this.resolveTime > SPEED_UP_AFTER ? 2 : 1;
      const realNeeded = this.instant ? 0 : (need - phase.t) / speed;
      if (left < realNeeded) {
        phase.t += left * speed;
        this.resolveTime += left;
        this.tick(phase);
        break;
      }
      left -= realNeeded;
      this.resolveTime += realNeeded;
      phase.t = need;
      this.tick(phase);
      this.finish(phase);
      this.phases.shift();
    }
    if (this.phases.length === 0) {
      const board = this.pending.pop();
      this.pending = [];
      // The picture built from the steps must already equal the sim board; tests read this before the snap.
      this.consistent = board && !this.reshuffled ? this.matches(board) : true;
      this.reshuffled = false;
      if (board) this.sync(board);
      events.push({ type: "done" });
    }
    return events;
  }

  private duration(p: Phase): number {
    switch (p.type) {
      case "swap":
      case "bounce":
        return p.type === "bounce" ? SWAP_TIME * 2 : SWAP_TIME;
      case "pop":
        return p.step.cleared.length > 0 || p.step.made.length > 0 ? POP_TIME : 0;
      case "fall": {
        let max = 0;
        for (const m of p.step.moves) max = Math.max(max, yOf(m.to) - yOf(m.from));
        for (const sp of p.step.spawns) max = Math.max(max, yOf(sp.to) - sp.fromRow);
        return max * FALL_PER_CELL;
      }
      case "beat":
        return BEAT;
      case "shuffle":
        return SHUFFLE_TIME;
    }
  }

  private begin(p: Phase, events: PresenterEvent[]): void {
    if (p.type === "swap") {
      events.push({ type: "swap", a: p.a, b: p.b });
      const va = this.vis[p.a];
      const vb = this.vis[p.b];
      this.vis[p.a] = vb ?? null;
      this.vis[p.b] = va ?? null;
      // They are drawn at the other's cell and slide to their own.
      const ax = xOf(p.b) - xOf(p.a);
      const ay = yOf(p.b) - yOf(p.a);
      if (this.vis[p.a]) {
        this.vis[p.a]!.dx = ax;
        this.vis[p.a]!.dy = ay;
      }
      if (this.vis[p.b]) {
        this.vis[p.b]!.dx = -ax;
        this.vis[p.b]!.dy = -ay;
      }
    } else if (p.type === "bounce") events.push({ type: "invalid", a: p.a, b: p.b });
    else if (p.type === "pop") events.push({ type: "pop", step: p.step });
    else if (p.type === "fall") {
      this.applyStep(p.step);
      events.push({ type: "fall", step: p.step });
    } else if (p.type === "shuffle") events.push({ type: "shuffle" });
  }

  private tick(p: Phase): void {
    const k = Math.min(1, p.t / Math.max(0.0001, this.duration(p)));
    if (p.type === "swap") {
      const left = 1 - k;
      for (const c of [p.a, p.b]) {
        const v = this.vis[c];
        if (!v) continue;
        const target = c === p.a ? 1 : -1;
        const dir = { x: (xOf(p.b) - xOf(p.a)) * target, y: (yOf(p.b) - yOf(p.a)) * target };
        v.dx = dir.x * left;
        v.dy = dir.y * left;
      }
    } else if (p.type === "bounce") {
      const out = k < 0.5 ? k * 2 : (1 - k) * 2;
      const va = this.vis[p.a];
      const vb = this.vis[p.b];
      const ax = xOf(p.b) - xOf(p.a);
      const ay = yOf(p.b) - yOf(p.a);
      if (va) {
        va.dx = ax * out;
        va.dy = ay * out;
      }
      if (vb) {
        vb.dx = -ax * out;
        vb.dy = -ay * out;
      }
    } else if (p.type === "pop") {
      for (const c of p.step.cleared) {
        const v = this.vis[c];
        if (v) v.pop = k;
      }
    } else if (p.type === "fall") {
      const remaining = 1 - k;
      for (let i = 0; i < CELLS; i++) {
        const v = this.vis[i];
        if (v && v.dy < 0 && p.step) {
          // Each falling tile keeps its own start offset: scale it by the phase's remaining share.
          v.dy = Math.min(0, (this.fallStart.get(i) ?? v.dy) * remaining);
        }
      }
    }
  }

  private fallStart = new Map<number, number>();

  private finish(p: Phase): void {
    if (p.type === "swap" || p.type === "bounce") {
      for (const c of [p.a, p.b]) {
        const v = this.vis[c];
        if (v) {
          v.dx = 0;
          v.dy = 0;
        }
      }
    } else if (p.type === "pop") {
      for (const c of p.step.cleared) this.vis[c] = null;
    } else if (p.type === "fall") {
      for (const v of this.vis) if (v) v.dy = 0;
      this.fallStart.clear();
    }
  }

  /** Apply what a step changed on the board, except removing the popped tiles (the pop phase does that). */
  private applyStep(step: Step): void {
    for (const c of step.cleared) this.vis[c] = null;
    for (const m of step.made) {
      const v = this.vis[m.i];
      if (v) v.bonus = m.bonus;
    }
    for (const c of step.frostHit) {
      const v = this.vis[c];
      if (v) v.frost = Math.max(0, v.frost - 1);
    }
    for (const c of step.driftHit) {
      const v = this.vis[c];
      if (v && v.kind === DRIFT) v.hp = Math.max(0, v.hp - 1);
    }
    for (const c of step.driftGone) this.vis[c] = null;
    this.fallStart.clear();
    for (const m of step.moves) {
      const v = this.vis[m.from];
      this.vis[m.from] = null;
      if (!v) continue;
      v.dy = yOf(m.from) - yOf(m.to);
      v.dx = 0;
      this.vis[m.to] = v;
      this.fallStart.set(m.to, v.dy);
    }
    for (const sp of step.spawns) {
      const dy = sp.fromRow - yOf(sp.to);
      this.vis[sp.to] = { kind: sp.kind, bonus: 0, frost: 0, hp: 0, dx: 0, dy, pop: 0, lucky: 0 };
      this.fallStart.set(sp.to, dy);
    }
  }

  /** True when the picture matches the sim board (kinds, bonus tiles, frost, lucky marks). Used by tests. */
  matches(s: State): boolean {
    for (let i = 0; i < CELLS; i++) {
      const v = this.vis[i];
      const k = s.kind[i]!;
      if (k === EMPTY) {
        if (v) return false;
        continue;
      }
      if (!v || v.kind !== k || v.bonus !== s.bonus[i] || v.frost !== s.frost[i] || v.lucky !== s.lucky[i]) return false;
    }
    return true;
  }
}

export const cellX = (i: number): number => i % COLS;
