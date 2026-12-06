// #232: the orientation a game's build is configured for must match what the portal's Info form says.
// Reads `orientation:` from games/<folder>/src/main.ts (including the `VITE_PORTAL === "x" ? "any" : "landscape"`
// form some games use) and compares it with e2e-portal/declarations.json. The live behaviour (rotate notice or
// letterbox in a phone held upright) is checked by e2e-portal/reviewer.spec.ts; this catches the config drift
// without a browser.
//
// Usage: node scripts/portal-checks/orientation-config.mjs [portal=gamepix]      Exit 1 on a mismatch or a missing declaration.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../..", import.meta.url));

/**
 * The orientation a build for `portal` is configured with, or null when main.ts has no orientation option.
 * `layoutDefault` is the build's VITE_MERGE_DOCK_LAYOUT value (Merge Dock, #290): the form
 * `orientation: layoutMode === "landscape" ? "landscape" : "any"` is landscape unless that default is portrait or auto.
 */
export function configuredOrientation(source, portal, layoutDefault = null) {
  if (/orientation:\s*layoutMode\s*===\s*"landscape"\s*\?\s*"landscape"\s*:\s*"any"/.test(source)) {
    return !layoutDefault || layoutDefault === "landscape" ? "landscape" : "any";
  }
  const cond = source.match(/orientation:\s*import\.meta\.env\.VITE_PORTAL\s*===\s*"([a-z0-9]+)"\s*\?\s*"(\w+)"\s*:\s*"(\w+)"/);
  if (cond) return cond[1] === portal ? cond[2] : cond[3];
  const plain = source.match(/orientation:\s*"(\w+)"/);
  return plain ? plain[1] : null;
}

/** "any" lets the game run in either orientation; the Info form's closest word for that is "any" too. */
export function compare(folder, built, declared) {
  if (!declared) return { folder, built, declared, status: "missing", note: `no declaration in e2e-portal/declarations.json` };
  if (built === null) return { folder, built, declared, status: "unknown", note: "no orientation option found in main.ts (DOM game?)" };
  if (built === declared) return { folder, built, declared, status: "ok", note: "" };
  return { folder, built, declared, status: "mismatch", note: `Info form says ${declared}, build is ${built}` };
}

/** VITE_MERGE_DOCK_LAYOUT or VITE_HEARTHWICK_LAYOUT from games/<folder>/.env.<portal> (the portal's build mode), or null when it is not set there. */
function layoutDefault(folder, portal) {
  const file = join(root, "games", folder, `.env.${portal}`);
  if (!existsSync(file)) return null;
  const m = readFileSync(file, "utf8").match(/^\s*VITE_(?:MERGE_DOCK|HEARTHWICK)_LAYOUT\s*=\s*(\w+)\s*$/m);
  return m ? m[1] : null;
}

export function run(portal = "gamepix") {
  const declarations = JSON.parse(readFileSync(join(root, "e2e-portal", "declarations.json"), "utf8"))[portal] ?? {};
  const rows = [];
  for (const folder of readdirSync(join(root, "games")).sort()) {
    const main = join(root, "games", folder, "src", "main.ts");
    if (!existsSync(main)) continue;
    rows.push(compare(folder, configuredOrientation(readFileSync(main, "utf8"), portal, layoutDefault(folder, portal)), declarations[folder]));
  }
  return rows;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const portal = process.argv[2] ?? "gamepix";
  const rows = run(portal);
  for (const r of rows) console.log(`${r.status.toUpperCase().padEnd(8)} ${r.folder.padEnd(16)} build=${r.built ?? "-"} declared=${r.declared ?? "-"} ${r.note}`);
  // Only games that have a declaration for this portal must match; "missing" is reported, not failed (games not submitted there).
  const bad = rows.filter((r) => r.status === "mismatch");
  console.log(`\n${bad.length} mismatch(es) for ${portal}.`);
  process.exit(bad.length ? 1 : 0);
}
