// Turns exported playtest logs into the Stage 3 numbers of docs/game-quality-framework.md.
// Standalone (no imports, erasable types only) so scripts/playtest-summary.mjs can run it with Node directly.

export interface LogRun {
  startMs: number;
  endMs: number | null;
  durationMs: number | null;
}

/** An event the game reported (see `playtestEvent` in playtest.ts). */
export interface LogEvent {
  tMs: number;
  name: string;
  detail?: string;
}

export interface LogSummary {
  gameId: string;
  who?: string;
  firstInputMs: number | null;
  sessionMs: number;
  playMs: number;
  runCount: number;
  runs: LogRun[];
  /** Absent in logs made before games could report events. */
  events?: LogEvent[];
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
  /** Extra lines that are counted but have no pass line. */
  notes: string[];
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
  /** Share of testers who make a second crew decision (Pebble Colony). 3 of 5. */
  crewChanged: 0.6,
  /** How long after the crew buttons appear a second crew decision still counts, ms. 10 minutes. */
  crewWindowMs: 10 * 60_000,
  /** Testers needed before a verdict means anything. */
  minTesters: 5,
};

/**
 * Pebble Colony crew: did the tester make a second allocation decision on their own? The ghost hand only prompts the first "+",
 * so a second crew change (another "+" or a "-") within `crewWindowMs` of the buttons appearing counts as unprompted.
 * Needs the `crew_buttons_shown`, `crew_assign` and `crew_unassign` events; a tester who never saw the buttons does not count as changing.
 */
export function crewChanged(l: LogSummary): "never-shown" | "no" | "yes" {
  const ev = l.events ?? [];
  const shown = ev.find((e) => e.name === "crew_buttons_shown");
  if (!shown) return "never-shown";
  const decisions = ev.filter((e) => (e.name === "crew_assign" || e.name === "crew_unassign") && e.tMs >= shown.tMs && e.tMs - shown.tMs <= PASS.crewWindowMs);
  return decisions.length >= 2 ? "yes" : "no";
}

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
    const notes: string[] = [];
    if (gameId === "idle-colony") {
      const verdicts = ls.map(crewChanged);
      const changed = verdicts.filter((v) => v === "yes").length;
      checks.push({ name: "Made a second crew decision", value: `${changed} of ${n}`, passLine: `at least ${Math.ceil(PASS.crewChanged * n)} of ${n}`, pass: n > 0 && changed / n >= PASS.crewChanged, proxy: true });
      const never = verdicts.filter((v) => v === "never-shown").length;
      const seams = ls.flatMap((l) => l.events ?? []);
      const seen = seams.filter((e) => e.name === "seam_start").length;
      const taken = seams.filter((e) => e.name === "seam_staffed").length;
      notes.push(`Crew buttons never appeared for ${never} of ${n} testers (fewer than 15 machines).`, `Rich seams seen ${seen}, answered with crew on the named line ${taken}.`);
    }
    return { gameId, testers: n, checks, notes, passes: n >= PASS.minTesters && checks.every((c) => c.pass) };
  });
}

/** Markdown for a docs page or a ticket comment. */
export function toMarkdown(reports: readonly GameReport[]): string {
  const lines: string[] = [];
  for (const r of reports) {
    lines.push(`### ${r.gameId} (${r.testers} tester${r.testers === 1 ? "" : "s"})`, "", "| Check | Result | Pass line | |", "|---|---|---|---|");
    for (const c of r.checks) lines.push(`| ${c.name}${c.proxy ? " (stand-in)" : ""} | ${c.value} | ${c.passLine} | ${c.pass ? "pass" : "fail"} |`);
    if (r.notes.length > 0) lines.push("", ...r.notes.map((x) => `- ${x}`));
    lines.push("", r.testers < PASS.minTesters ? `Only ${r.testers} tester${r.testers === 1 ? "" : "s"}: the framework asks for ${PASS.minTesters}, so this is not yet a verdict.` : r.passes ? "Stage 3 passes on these numbers." : "Stage 3 does not pass on these numbers.", "");
  }
  return lines.join("\n");
}
