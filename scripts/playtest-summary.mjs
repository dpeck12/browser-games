// Stage 3 numbers from exported playtest logs (see docs/playtest.md).
// Usage: node scripts/playtest-summary.mjs <file-or-folder> [more ...]
// Reads the JSON the playtest panel exports (one object, or an array), groups by game and prints a table per game.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { analyse, toMarkdown } from "../packages/core/src/playtest-analysis.ts";

const inputs = process.argv.slice(2);
if (inputs.length === 0) {
  console.error("usage: node scripts/playtest-summary.mjs <file-or-folder> [more ...]");
  process.exit(2);
}
const files = [];
for (const p of inputs) {
  if (statSync(p).isDirectory()) for (const f of readdirSync(p)) if (f.endsWith(".json")) files.push(join(p, f));
  else files.push(p);
}
const logs = [];
for (const f of files) {
  try {
    const data = JSON.parse(readFileSync(f, "utf8"));
    for (const item of Array.isArray(data) ? data : [data]) logs.push(item);
  } catch (e) {
    console.error(`skipped ${f}: ${e.message}`);
  }
}
if (logs.length === 0) {
  console.error("no logs found");
  process.exit(1);
}
console.log(toMarkdown(analyse(logs)));
