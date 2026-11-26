import { describe, expect, it } from "vitest";
import { ENEMY } from "./enemies";
import { ENEMY_KINDS, STEP, choose, newRun, step, xpNeeded, type State } from "./sim/arena";
import { PLAYERS, type Player } from "./sim/bots";

// The scene feeds the sim from a frame loop: acc = min(acc + dt, 5 steps), then one step() per STEP in acc. The sim
// itself only ever sees fixed steps, so the display refresh rate must not change a run. This replays that loop at
// several rates, with and without frame-time jitter, and checks the same seed and the same bot give the same run.
function runAtRate(seed: number, bot: Player, hz: number, jitter: number): State {
  const s = newRun(seed);
  const prefer = ["shots", "rate", "damage", "nova", "heart", "pierce", "speed", "magnet"];
  let acc = 0;
  let k = 1;
  let guard = 240 * 200;
  while (!s.over && guard-- > 0) {
    // Deterministic jitter (a cheap hash), so every run of this test sees the same frame times.
    k = (k * 1103515245 + 12345) % 2147483648;
    const dt = (1 / hz) * (1 + jitter * ((k / 2147483648) * 2 - 1));
    acc = Math.min(acc + dt, STEP * 5);
    while (acc >= STEP && !s.over) {
      if (s.choices.length > 0) choose(s, (prefer.find((p) => s.choices.includes(p as never)) ?? s.choices[0]!) as never);
      acc -= STEP;
      const [mx, my] = bot(s);
      step(s, mx, my);
      s.events.length = 0;
    }
  }
  return s;
}

const RATES: [number, number][] = [[60, 0], [144, 0], [240, 0], [60, 0.4], [144, 0.4], [240, 0.4]];

describe("refresh-rate audit (60 / 144 / 240 Hz, exact and jittered)", () => {
  for (const name of ["stander", "runner", "kiter"]) {
    it(`${name}: same run at every rate`, () => {
      for (const seed of [1, 2, 3]) {
        const base = runAtRate(seed, PLAYERS[name]!(), 60, 0);
        for (const [hz, jitter] of RATES) {
          const r = runAtRate(seed, PLAYERS[name]!(), hz, jitter);
          const label = `${name} seed ${seed} at ${hz} Hz${jitter ? ` +/-${jitter * 100}%` : ""}`;
          expect(r.won, label).toBe(base.won);
          expect(r.kills, label).toBe(base.kills);
          expect(r.level, label).toBe(base.level);
          expect(r.t, label).toBeCloseTo(base.t, 6);
        }
      }
    });
  }
});

describe("every enemy kind has a look", () => {
  it("ENEMY has a distinct colour for each kind the sim can emit", () => {
    expect(Object.keys(ENEMY).sort()).toEqual([...ENEMY_KINDS].sort());
    expect(new Set(ENEMY_KINDS.map((k) => ENEMY[k])).size).toBe(ENEMY_KINDS.length);
  });

  it("every kind the sim actually spawns in a full run is in the table", () => {
    const seen = new Set<string>();
    const s = newRun(5);
    s.stats.maxHp = s.player.hp = 9999;
    for (let i = 0; i < 60 * 121 && !s.over; i++) {
      if (s.choices.length > 0) choose(s, s.choices[0]!);
      step(s, 0, 0);
      s.events.length = 0;
      for (const e of s.enemies) seen.add(e.kind);
    }
    for (const k of seen) expect(ENEMY_KINDS as readonly string[]).toContain(k);
    expect(seen.has("bat")).toBe(true);
  });
});

describe("level-ups from a big gem pile", () => {
  it("XP worth several levels is paid out one pick at a time, none dropped", () => {
    const s = newRun(1);
    s.spawnTimer = 999;
    s.xp = xpNeeded(1) + xpNeeded(2) + xpNeeded(3) + 0.5;
    const start = s.level;
    let picks = 0;
    for (let i = 0; i < 20; i++) {
      step(s, 0, 0);
      if (s.choices.length > 0) {
        picks++;
        choose(s, s.choices[0]!);
      }
    }
    expect(picks).toBe(3);
    expect(s.level).toBe(start + 3);
    expect(s.xp).toBeCloseTo(0.5, 6);
  });
});
