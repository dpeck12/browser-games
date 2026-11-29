// Builds games/letterfall/public/words.txt from the ENABLE word list.
// Usage: node games/letterfall/scripts/build-words.mjs <path to enable1.txt>
// Keeps words of 3 to 10 letters, a-z only, minus data/blocklist.txt, sorted, one per line.
// Source and licence record: games/letterfall/data/WORDLIST-SOURCE.txt
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const src = process.argv[2];
if (!src) {
  console.error("Usage: node build-words.mjs <enable1.txt>");
  process.exit(1);
}
const blocked = new Set(
  readFileSync(join(here, "..", "data", "blocklist.txt"), "utf8")
    .split(/\r?\n/)
    .map((l) => l.trim().toLowerCase())
    .filter((l) => l && !l.startsWith("#")),
);
const words = readFileSync(src, "utf8")
  .split(/\r?\n/)
  .map((w) => w.trim().toLowerCase())
  .filter((w) => /^[a-z]{3,10}$/.test(w) && !blocked.has(w));
const unique = [...new Set(words)].sort();
writeFileSync(join(here, "..", "public", "words.txt"), `${unique.join("\n")}\n`);
console.log(`${unique.length} words written (${blocked.size} blocked entries)`);
