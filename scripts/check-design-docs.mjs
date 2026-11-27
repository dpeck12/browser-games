// Checks that every game has a design doc and that each doc meets the standard
// in docs/design-doc-criteria.md. Run: node scripts/check-design-docs.mjs
// Exit code 1 on any failure. Structure only: a person still re-scores a sample.
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const docsDir = join(root, "docs", "design-docs");

const SECTIONS = {
  0: ["0.1", "0.2", "0.3"],
  1: ["1.1", "1.2", "1.3", "1.4", "1.5"],
  2: ["2.1", "2.2", "2.3", "2.4"],
  3: ["3.1", "3.2", "3.3", "3.4"],
  4: ["4.1", "4.2", "4.3"],
  5: ["5.1", "5.2", "5.3", "5.4"],
  6: ["6.1", "6.2", "6.3", "6.4"],
};
const MUST = new Set(["0.1", "1.1", "1.3", "3.1", "5.2", "6.1", "6.2"]);
const HEADINGS = [
  /^## 0\. Concept/m,
  /^## 1\. Core loop and mechanics/m,
  /^## 2\. Progression, retention and economy/m,
  /^## 3\. Onboarding and UX\/UI/m,
  /^## 4\. Aesthetics, audio and presentation/m,
  /^## 5\. Technical feasibility and scope/m,
  /^## 6\. Document quality/m,
  /^## Scorecard/m,
];
const BANNED = ["immersive", "engaging", "fast-paced", "intuitive", "seamless", "epic", "dynamic"];
const PASS_PCT = 0.6;

const games = readdirSync(join(root, "games"), { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name)
  .sort();

const problems = [];
const rows = [];

for (const game of games) {
  const file = join(docsDir, `${game}.md`);
  if (!existsSync(file)) {
    problems.push(`${game}: no design doc at docs/design-docs/${game}.md`);
    continue;
  }
  const text = readFileSync(file, "utf8");
  const fail = (m) => problems.push(`${game}: ${m}`);

  for (const h of HEADINGS) if (!h.test(text)) fail(`missing heading ${h.source}`);
  if (/<(Game title|date|short hash|name|n|pct|max)>/.test(text)) fail("template placeholders left in");

  // Scorecard rows: | 1.1 | 2 | reason |
  const scores = {};
  const scoreStart = text.search(/^## Scorecard/m);
  const card = scoreStart >= 0 ? text.slice(scoreStart) : "";
  for (const m of card.matchAll(/^\|\s*(\d\.\d)\s*\|\s*([^|]*?)\s*\|\s*([^|]*?)\s*\|/gm)) {
    scores[m[1]] = { v: m[2], reason: m[3] };
  }
  let total = 0, max = 0;
  const secPct = {};
  for (const [sec, ids] of Object.entries(SECTIONS)) {
    let got = 0, avail = 0;
    for (const id of ids) {
      const s = scores[id];
      if (!s) { fail(`scorecard missing ${id}`); continue; }
      if (/^n\/a$/i.test(s.v)) {
        if (s.reason.length < 8) fail(`${id} is N/A without a reason`);
        if (MUST.has(id)) fail(`${id} is a must-have and cannot be N/A`);
        continue;
      }
      if (!/^[012]$/.test(s.v)) { fail(`${id} score "${s.v}" is not 0, 1, 2 or N/A`); continue; }
      if (s.reason.length < 8) fail(`${id} has no reason`);
      const n = Number(s.v);
      if (MUST.has(id) && n === 0) fail(`must-have ${id} scored 0`);
      got += n; avail += 2;
    }
    secPct[sec] = avail ? got / avail : 1;
    if (avail && got / avail < PASS_PCT) fail(`section ${sec} at ${Math.round((got / avail) * 100)}%, under ${PASS_PCT * 100}%`);
    total += got; max += avail;
  }
  // The stated total must match the arithmetic.
  const stated = card.match(/\*\*Total:\*\*\s*(\d+)\s+of\s+(\d+)/);
  if (!stated) fail("scorecard has no '**Total:** n of max' line");
  else if (Number(stated[1]) !== total || Number(stated[2]) !== max)
    fail(`stated total ${stated[1]} of ${stated[2]} but the rows add to ${total} of ${max}`);

  // Banned-word scan: prose only (not the scorecard, not quoted text in backticks).
  const prose = text.slice(0, scoreStart >= 0 ? scoreStart : undefined).replace(/`[^`]*`/g, "").replace(/"[^"\n]*"/g, "");
  for (const w of BANNED) {
    const re = new RegExp(`\\b${w}\\b`, "i");
    if (re.test(prose)) fail(`buzzword "${w}" in prose (quote it or replace it with a number)`);
  }
  if (!/Doc type:\*\*\s*(intent|as-built)/i.test(text)) fail("header must say Doc type: intent or as-built");
  rows.push({ game, total, max });
}

for (const r of rows) console.log(`${r.game.padEnd(16)} ${String(r.total).padStart(2)} / ${r.max}  (${Math.round((r.total / r.max) * 100)}%)`);
if (problems.length) {
  console.error(`\n${problems.length} problem(s):`);
  for (const p of problems) console.error(" - " + p);
  process.exit(1);
}
console.log(`\nAll ${games.length} games have a design doc that meets the standard.`);
