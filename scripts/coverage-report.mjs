// Per-game and per-package line coverage table from test-results/coverage/coverage-summary.json,
// plus a to-do list of sim files under the threshold. Run: npm run coverage (runs vitest first).
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const THRESHOLD = 70;
const summary = JSON.parse(readFileSync(`${root}test-results/coverage/coverage-summary.json`, "utf8"));
const groups = new Map();
const low = [];
for (const [file, s] of Object.entries(summary)) {
  if (file === "total") continue;
  const rel = file.replaceAll("\\", "/").replace(/^.*\/(games|packages)\//, "$1/");
  const m = rel.match(/^(games|packages)\/([^/]+)\//);
  if (!m) continue;
  const key = `${m[1]}/${m[2]}`;
  const g = groups.get(key) ?? { covered: 0, total: 0 };
  g.covered += s.lines.covered;
  g.total += s.lines.total;
  groups.set(key, g);
  if (s.lines.total >= 10 && s.lines.pct < THRESHOLD) low.push({ rel, pct: s.lines.pct, lines: s.lines.total });
}
const rows = [...groups].map(([k, g]) => ({ k, pct: g.total ? (100 * g.covered) / g.total : 100, lines: g.total })).sort((a, b) => a.pct - b.pct);
let md = `# Coverage (lines, sim and package code)\n\n| Area | Lines | Covered % |\n|---|---:|---:|\n`;
for (const r of rows) md += `| ${r.k} | ${r.lines} | ${r.pct.toFixed(1)}${r.pct < THRESHOLD ? " ⚠" : ""} |\n`;
md += `\n## To-do: files under ${THRESHOLD}% (10+ lines)\n\n`;
for (const f of low.sort((a, b) => a.pct - b.pct)) md += `- ${f.rel}: ${f.pct.toFixed(0)}% of ${f.lines} lines\n`;
writeFileSync(`${root}test-results/coverage/coverage.md`, md);
console.log(md);
