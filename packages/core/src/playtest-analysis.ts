// Turns exported playtest logs into the Stage 3 numbers of docs/game-quality-framework.md.
// Standalone (no imports, erasable types only) so scripts/playtest-summary.mjs can run it with Node directly.

export interface LogRun {
  startMs: number;
  endMs: number | null;
  durationMs: number | null;
}

export interface LogSummary {
  gameId: string;
  who?: string;
  firstInputMs: number | null;
  sessionMs: number;
  playMs: number;
  runCount: number;
  runs: LogRun[];
}

/** One line of the Stage 3 table: what was measured, the pass line and the verdict. */
export interface Check {
  name: string;
  value: string;
  passLine: string;
  pass: boolean;
  /** True where the framework's wording cannot be measured from a log, so this is a stand-in. */
  proxy: boolean;
}

export interface GameReport {
  gameId: string;
  testers: number;
  checks: Check[];
  /** All checks pass and there are at least five testers. */
  passes: boolean;
}

export function median(xs: readonly number[]): number {
  if (xs.length === 0) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

const sec = (ms: number): string => `${(ms / 1000).toFixed(1)} s`;
const min = (ms: number): string => `${(ms / 60000).toFixed(1)} min`;

/** Pass lines from the framework's Stage 3 table. */
export const PASS = {
  /** Share of testers who start playing without help. 4 of 5. */
  started: 0.8,
  /** Share who play a second run. 3 of 5. */
  secondRun: 0.6,
  /** Median session, ms. 8 minutes. */
  sessionMs: 8 * 60_000,
  /** Time to first fun moment, ms. Under 10 s. */
  firstFunMs: 10_000,
  /** Testers needed before a verdict means anything. */
  minTesters: 5,
};

/** Group logs by game and judge each group against the pass lines. Logs with no gameId are ignored. */
export function analyse(logs: readonly LogSummary[]): GameReport[] {
  const byGame = new Map<string, LogSummary[]>();
  for (const l of logs) {
    if (!l || typeof l.gameId !== "string") continue;
    byGame.set(l.gameId, [...(byGame.get(l.gameId) ?? []), l]);
  }
  return [...byGame.entries()].map(([gameId, ls]) => {
    const n = ls.length;
    const started = ls.filter((l) => l.runCount >= 1).length;
    const second = ls.filter((l) => l.runCount >= 2).length;
    const sessionMed = median(ls.map((l) => l.sessionMs));
    // Time from first input to the first run starting: how long a new player takes to be in play. A stand-in for
    // "time to first fun moment", which a log cannot see.
    const toPlay = ls.flatMap((l) => (l.firstInputMs !== null && l.runs[0] ? [Math.max(0, l.runs[0].startMs - l.firstInputMs)] : []));
    const toPlayMed = median(toPlay);
    const checks: Check[] = [
      { name: "Started playing", value: `${started} of ${n}`, passLine: `at least ${Math.ceil(PASS.started * n)} of ${n}`, pass: n > 0 && started / n >= PASS.started, proxy: true },
      { name: "Played a second run", value: `${second} of ${n}`, passLine: `at least ${Math.ceil(PASS.secondRun * n)} of ${n}`, pass: n > 0 && second / n >= PASS.secondRun, proxy: false },
      { name: "Median session", value: min(sessionMed), passLine: "8 min or more", pass: sessionMed >= PASS.sessionMs, proxy: false },
      { name: "Input to first run", value: toPlay.length ? sec(toPlayMed) : "no data", passLine: "under 10 s", pass: toPlay.length > 0 && toPlayMed < PASS.firstFunMs, proxy: true },
    ];
    return { gameId, testers: n, checks, passes: n >= PASS.minTesters && checks.every((c) => c.pass) };
  });
}

/** Markdown for a docs page or a ticket comment. */
export function toMarkdown(reports: readonly GameReport[]): string {
  const lines: string[] = [];
  for (const r of reports) {
    lines.push(`### ${r.gameId} (${r.testers} tester${r.testers === 1 ? "" : "s"})`, "", "| Check | Result | Pass line | |", "|---|---|---|---|");
    for (const c of r.checks) lines.push(`| ${c.name}${c.proxy ? " (stand-in)" : ""} | ${c.value} | ${c.passLine} | ${c.pass ? "pass" : "fail"} |`);
    lines.push("", r.testers < PASS.minTesters ? `Only ${r.testers} tester${r.testers === 1 ? "" : "s"}: the framework asks for ${PASS.minTesters}, so this is not yet a verdict.` : r.passes ? "Stage 3 passes on these numbers." : "Stage 3 does not pass on these numbers.", "");
  }
  return lines.join("\n");
}
