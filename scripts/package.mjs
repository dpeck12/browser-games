// One command to package a game for a portal.
//   npm run package -- <game> <portal> [--allow-dirty] [--no-checks]
//   npm run package -- merge-dock gamepix
//   npm run package -- --list              (games and the portals each has an .env file for)
//
// Builds games/<game> in the portal's mode (the game's own `build:<portal>` script and `.env.<portal>`), checks the
// build, and writes release/<game>-<portal>-<commit>.zip with index.html at the top and forward-slash paths.
// The commit in the name is HEAD, so the zip must be built from committed code: if games/<game>, packages/ or the shared
// Vite config have uncommitted changes the command stops (commit first, or pass --allow-dirty to get a name ending
// -dirty that must not be uploaded). Convention: docs/merge-dock-versions.md. Run from PowerShell.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { listFiles, makeZip } from "./zip-lib.mjs";

const root = fileURLToPath(new URL("..", import.meta.url)).replace(/^[a-z]:/, (d) => d.toUpperCase());
/** Strings that exist only in the display-test hook; a portal bundle must not contain them (see check-portal-bundles.mjs). */
const HOOK_MARKERS = ["sceneSerial", "screenFontSize"];
const npm = process.platform === "win32" ? "npm.cmd" : "npm";

/** Portals a game can be built for: those with both a build:<portal> script and an .env.<portal> file. */
export function portalsOf(game) {
  const dir = join(root, "games", game);
  // Some package.json files were saved with a byte-order mark; JSON.parse rejects it.
  const scripts = JSON.parse(readFileSync(join(dir, "package.json"), "utf8").replace(/^﻿/, "")).scripts ?? {};
  return readdirSync(dir)
    .filter((f) => f.startsWith(".env.") && f !== ".env.local")
    .map((f) => f.slice(5))
    .filter((p) => scripts[`build:${p}`])
    .sort();
}

function git(...args) {
  const r = spawnSync("git", args, { cwd: root, encoding: "utf8" });
  if (r.status !== 0) throw new Error(`git ${args.join(" ")} failed: ${r.stderr}`);
  return r.stdout.trim();
}

export function zipName(game, portal, hash, dirty) {
  return `${game}-${portal}-${hash}${dirty ? "-dirty" : ""}.zip`;
}

function main() {
  const args = process.argv.slice(2);
  const flags = args.filter((a) => a.startsWith("--"));
  const [game, portal] = args.filter((a) => !a.startsWith("--"));
  const gamesDir = join(root, "games");
  const games = readdirSync(gamesDir, { withFileTypes: true }).filter((d) => d.isDirectory() && existsSync(join(gamesDir, d.name, "package.json"))).map((d) => d.name);

  if (flags.includes("--list")) {
    for (const g of games) console.log(g.padEnd(16), portalsOf(g).join(", ") || "(no portal builds)");
    return;
  }
  if (!game || !portal) {
    console.error("Usage: npm run package -- <game> <portal> [--allow-dirty]   (npm run package -- --list shows what is possible)");
    process.exit(2);
  }
  if (!games.includes(game)) fail(`No game "${game}". Games: ${games.join(", ")}`);
  const portals = portalsOf(game);
  if (!portals.includes(portal)) fail(`${game} has no "${portal}" build. It has: ${portals.join(", ") || "none"}. A portal needs games/${game}/.env.${portal} and a build:${portal} script.`);

  const hash = git("rev-parse", "--short", "HEAD");
  const dirtyFiles = git("status", "--porcelain", "--", `games/${game}`, "packages", "vite.shared.ts", "package.json", "package-lock.json").split("\n").filter(Boolean);
  const dirty = dirtyFiles.length > 0;
  if (dirty && !flags.includes("--allow-dirty")) {
    fail(`Uncommitted changes would be built but not named in the zip (${hash}):\n  ${dirtyFiles.slice(0, 12).join("\n  ")}${dirtyFiles.length > 12 ? `\n  ... ${dirtyFiles.length - 12} more` : ""}\nCommit them (or ask who owns them), or use --allow-dirty for a zip named -dirty that is not for upload.`);
  }

  const out = mkdtempSync(join(tmpdir(), `bg-package-${game}-`));
  try {
    console.log(`Building ${game} for ${portal} at ${hash}${dirty ? " (DIRTY)" : ""} ...`);
    // game and portal were checked against the folder and its scripts above, so they are plain names; one command string
    // (not an args array) keeps Node from warning about shell-mode arguments on Windows.
    const b = spawnSync(`${npm} run build:${portal} -w games/${game} -- --outDir "${out}" --emptyOutDir`, { cwd: root, encoding: "utf8", shell: true });
    if (b.status !== 0) fail(`Build failed:\n${(b.stdout + b.stderr).split("\n").slice(-30).join("\n")}`);
    if (!existsSync(join(out, "index.html"))) fail("The build has no index.html at its top.");

    const files = listFiles(out);
    if (!flags.includes("--no-checks")) {
      for (const [name, path] of files) {
        if (!/\.m?js$/.test(name)) continue;
        const text = readFileSync(path, "utf8");
        const hit = HOOK_MARKERS.find((m) => text.includes(m));
        if (hit) fail(`${name} contains the display-test hook ("${hit}"). A portal build must not ship window.__bg.`);
      }
      const html = readFileSync(join(out, "index.html"), "utf8");
      if (/(src|href)="\/(?!\/)/.test(html)) fail('index.html has root-absolute paths ("/assets/..."). Portals serve from a sub-path; paths must be relative ("./").');
    }

    const entries = files.map(([name, path]) => ({ name, data: readFileSync(path) }));
    const commitTime = new Date(Number(git("log", "-1", "--format=%ct")) * 1000);
    const zip = makeZip(entries, commitTime);
    mkdirSync(join(root, "release"), { recursive: true });
    const target = join(root, "release", zipName(game, portal, hash, dirty));
    writeFileSync(target, zip);
    const raw = entries.reduce((n, e) => n + e.data.length, 0);
    console.log(`\nWrote ${target}`);
    console.log(`  ${entries.length} files, ${(raw / 1048576).toFixed(2)} MB unpacked, ${(zip.length / 1048576).toFixed(2)} MB zipped, commit ${hash}${dirty ? " (dirty: do not upload)" : ""}`);
    if (game === "merge-dock" && !dirty) console.log("  After uploading, update this platform's row in docs/merge-dock-versions.md (zip, commit, date, status) and commit it.");
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
}

function fail(msg) {
  console.error(msg);
  process.exit(1);
}

const entry = process.argv[1] ? join(process.argv[1]).replace(/^[a-z]:/, (d) => d.toUpperCase()) : "";
if (fileURLToPath(import.meta.url) === entry) main();
