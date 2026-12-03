import { writeFileSync } from "node:fs";
import { it } from "vitest";
import { missInfo, CLOSE_MOVES } from "../end-info";
import { FALL_PER_CELL, BEAT, POP_TIME, SWAP_TIME } from "../presenter";
import { LEVELS } from "../levels";
import { applySwap, newLevel, yOf, type MoveResult } from "./board";
import { greedy, plain, smart } from "./bots";
import { Rng } from "@bg/core";

/**
 * Report, not a test: HW_REPORT=2 writes first-session pacing and the near-miss share of losses to C:/tmp/hw-pacing.txt
 * (numbers for design doc 2.2 and 1.6). A bot is a stand-in for a player; the think time per move is an assumption.
 */
const THINK_S = 2.5;

/** Seconds the presenter takes to play a move, at 1x (it speeds up to 2x after 1.5 s, which this ignores). */
function animSeconds(r: MoveResult): number {
  let t = SWAP_TIME;
  r.steps.forEach((st, i) => {
    if (i > 0) t += BEAT;
    if (st.cleared.length > 0 || st.made.length > 0) t += POP_TIME;
    let max = 0;
    for (const m of st.moves) max = Math.max(max, yOf(m.to) - yOf(m.from));
    for (const sp of st.spawns) max = Math.max(max, yOf(sp.to) - sp.fromRow);
    t += max * FALL_PER_CELL;
  });
  return t;
}


it.skipIf(process.env.HW_REPORT !== "2")("report: first session and near misses", () => {
  const N = 100;
  const out: string[] = [];
  const LEVELS_IN_SESSION = 8;
  for (const [name, bot] of [["greedy", greedy], ["plain", plain], ["smart", smart]] as const) {
    let attemptsTotal = 0;
    let animTotal = 0;
    let movesTotal = 0;
    const perLevel = Array.from({ length: LEVELS_IN_SESSION }, () => ({ attempts: 0, anim: 0, moves: 0 }));
    for (let k = 0; k < N; k++) {
      for (let id = 1; id <= LEVELS_IN_SESSION; id++) {
        const def = LEVELS[id - 1]!;
        for (let attempt = 0; attempt < 6; attempt++) {
          const s = newLevel(def, def.seed + k + 1000 * attempt);
          const rng = new Rng(k + attempt);
          let anim = 0;
          let moves = 0;
          for (let guard = 0; s.status === "playing" && guard < 200; guard++) {
            const m = bot(s, rng);
            if (!m) break;
            const r = applySwap(s, m[0], m[1]);
            anim += animSeconds(r);
            moves++;
          }
          perLevel[id - 1]!.attempts++;
          perLevel[id - 1]!.anim += anim;
          perLevel[id - 1]!.moves += moves;
          attemptsTotal++;
          animTotal += anim;
          movesTotal += moves;
          if (s.status === "won") break;
        }
      }
    }
    const think = movesTotal * THINK_S;
    out.push(`${name}: first ${LEVELS_IN_SESSION} levels, per player: ${(attemptsTotal / N).toFixed(1)} attempts, ${(movesTotal / N).toFixed(0)} moves, animation ${(animTotal / N / 60).toFixed(1)} min, plus ${THINK_S} s think per move ${(think / N / 60).toFixed(1)} min, total ${((animTotal + think) / N / 60).toFixed(1)} min`);
    out.push("  per level (attempts, moves per attempt, seconds per attempt incl. think): " + perLevel.map((p, i) => `L${i + 1} ${(p.attempts / N).toFixed(2)}, ${(p.moves / p.attempts).toFixed(1)}, ${((p.anim + p.moves * THINK_S) / p.attempts).toFixed(0)}`).join(" | "));
  }
  // Near misses: losses within CLOSE_MOVES moves of the goal, for greedy and for plain, over all 36 levels.
  for (const [name, bot] of [["greedy", greedy], ["plain", plain]] as const) {
    let losses = 0;
    let close = 0;
    let pctSum = 0;
    for (let id = 1; id <= 36; id++) {
      const def = LEVELS[id - 1]!;
      for (let k = 0; k < 40; k++) {
        const s = newLevel(def, def.seed + k);
        const rng = new Rng(k);
        for (let guard = 0; s.status === "playing" && guard < 200; guard++) {
          const m = bot(s, rng);
          if (!m) break;
          applySwap(s, m[0], m[1]);
        }
        if (s.status !== "lost") continue;
        losses++;
        const info = missInfo(s);
        if (info.movesShort <= CLOSE_MOVES) close++;
        pctSum += info.bar.fraction;
      }
    }
    out.push(`${name}: ${losses} losses in ${36 * 40} runs; ${((close / losses) * 100).toFixed(0)}% within ${CLOSE_MOVES} moves of the goal; mean goal done at loss ${((pctSum / losses) * 100).toFixed(0)}%`);
  }
  // How often a move carries a chain of 2, 3, 4 and 6 steps or more (the chain words start at 3), greedy bot.
  for (const ids of [[1, 2, 3], [13, 14, 15], [25, 26, 27], Array.from({ length: 36 }, (_, i) => i + 1)]) {
    const n = { moves: 0, c2: 0, c3: 0, c4: 0, c6: 0 };
    for (const id of ids) {
      const def = LEVELS[id - 1]!;
      for (let k = 0; k < 40; k++) {
        const s = newLevel(def, def.seed + k);
        const rng = new Rng(k);
        for (let guard = 0; s.status === "playing" && guard < 200; guard++) {
          const m = greedy(s, rng);
          if (!m) break;
          const r = applySwap(s, m[0], m[1]);
          n.moves++;
          const c = r.delta.bestCascade;
          if (c >= 2) n.c2++;
          if (c >= 3) n.c3++;
          if (c >= 4) n.c4++;
          if (c >= 6) n.c6++;
        }
      }
    }
    const p = (x: number): string => `${((x / n.moves) * 100).toFixed(1)}%`;
    out.push(`greedy, levels ${ids.length > 3 ? "1 to 36" : ids.join(", ")}: ${n.moves} moves; chain of 2+ ${p(n.c2)}, 3+ ${p(n.c3)}, 4+ ${p(n.c4)}, 6+ ${p(n.c6)}`);
  }
  writeFileSync("C:/tmp/hw-pacing.txt", out.join("\n"));
}, 3_000_000);
