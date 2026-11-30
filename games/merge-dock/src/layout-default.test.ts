import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { parseLayoutMode, resolveLayout } from "./layout";

/**
 * #290: `VITE_MERGE_DOCK_LAYOUT` (landscape, portrait or auto) sets what a build does with no `?layout=` option. Unset means
 * landscape for EVERY build, so the portal bundles (one `.env.<portal>` mode each) stay landscape, with the rotate screen, until
 * the owner flips the default. This proves it from the repo's own build setup:
 *   - no env file that Vite loads for a portal mode (or any mode) sets the variable,
 *   - no build script passes it on the command line,
 *   - with it unset, `parseLayoutMode` gives landscape and the stage is the shipped 1280x720 on any screen, upright phones included.
 * When the default is flipped on purpose, set the variable in the `.env.<portal>` of the portals that should change and update
 * `EXPECTED` below in the same commit; this test then names exactly which portals changed.
 */
const gameDir = join(dirname(fileURLToPath(import.meta.url)), "..");
const repoRoot = join(gameDir, "..", "..");
const VAR = "VITE_MERGE_DOCK_LAYOUT";

/** The default each portal mode builds with (a mode that is not listed must be landscape). */
const EXPECTED: Record<string, "landscape" | "portrait" | "auto"> = { itch: "auto" }; // #294: itch follows the screen; portals stay landscape

/** The value `VAR` has in an env file's text, or undefined when it is not set there. */
function valueIn(text: string): string | undefined {
  const m = text.match(new RegExp(`^\\s*(?:export\\s+)?${VAR}\\s*=\\s*(.*?)\\s*$`, "m"));
  return m ? m[1]!.replace(/^["']|["']$/g, "") : undefined;
}

const envFiles = (dir: string): string[] => readdirSync(dir).filter((f) => f === ".env" || f.startsWith(".env.")).sort();

describe("Merge Dock portal bundles stay landscape by default (#290)", () => {
  const modes = envFiles(gameDir).map((f) => f.replace(/^\.env\.?/, "") || "default");

  it("has one env file per portal mode", () => {
    // If this list changes, a portal was added or removed: check the new one is landscape too (the next tests cover it).
    expect(modes).toEqual(["crazygames", "gamedistribution", "gamemonetize", "gamepix", "itch", "playgama", "y8"]);
  });

  it.each(envFiles(gameDir))("%s does not change the layout default", (file) => {
    const mode = file.replace(/^\.env\.?/, "") || "default";
    const value = valueIn(readFileSync(join(gameDir, file), "utf8"));
    expect(value ?? "landscape", `${file} sets ${VAR}`).toBe(EXPECTED[mode] ?? "landscape");
  });

  it("no env file at the repo root sets it either (Vite would load those into every build)", () => {
    for (const f of envFiles(repoRoot)) expect(valueIn(readFileSync(join(repoRoot, f), "utf8")), `${f} sets ${VAR}`).toBeUndefined();
  });

  it("no npm script passes it", () => {
    for (const pkg of [join(gameDir, "package.json"), join(repoRoot, "package.json")]) {
      const scripts = (JSON.parse(readFileSync(pkg, "utf8")) as { scripts?: Record<string, string> }).scripts ?? {};
      for (const [name, cmd] of Object.entries(scripts)) expect(cmd, `${pkg} script ${name}`).not.toContain(VAR);
    }
  });

  it("every portal mode resolves to landscape: the shipped stage, on a phone held upright too", () => {
    for (const mode of modes.filter((m) => m !== "default")) {
      const buildDefault = valueIn(readFileSync(join(gameDir, `.env.${mode}`), "utf8"));
      const picked = parseLayoutMode(null, buildDefault);
      expect(picked, mode).toBe(EXPECTED[mode] ?? "landscape");
      if (picked === "landscape") {
        for (const [w, h] of [[393, 852], [852, 393], [1280, 720], [360, 800]] as const) {
          const l = resolveLayout(picked, w, h);
          expect([l.portrait, l.W, l.H], `${mode} at ${w}x${h}`).toEqual([false, 1280, 720]);
        }
      }
    }
  });

  it("only the itch env sets it, and only to auto (#294)", () => {
    const setters = envFiles(gameDir).filter((f) => valueIn(readFileSync(join(gameDir, f), "utf8")) !== undefined);
    expect(setters).toEqual([".env.itch"]);
    expect(valueIn(readFileSync(join(gameDir, ".env.itch"), "utf8"))).toBe("auto");
  });

  it("itch follows the screen: portrait stage upright, landscape stage on its side; every other portal stays 1280x720 upright", () => {
    const itch = parseLayoutMode(null, valueIn(readFileSync(join(gameDir, ".env.itch"), "utf8")));
    expect(itch).toBe("auto");
    expect(resolveLayout(itch, 393, 852).portrait).toBe(true);
    expect(resolveLayout(itch, 852, 393).portrait).toBe(false);
    expect(resolveLayout(itch, 960, 540).portrait).toBe(false);
    for (const mode of modes.filter((m) => m !== "default" && m !== "itch")) {
      const l = resolveLayout(parseLayoutMode(null, valueIn(readFileSync(join(gameDir, `.env.${mode}`), "utf8"))), 393, 852);
      expect([l.portrait, l.W, l.H], mode).toEqual([false, 1280, 720]);
    }
  });

  it("an empty or unknown build default is landscape, never a surprise portrait", () => {
    for (const bad of [undefined, null, "", "  ", "true", "1", "tall", "Portrait2"]) expect(parseLayoutMode(null, bad)).toBe("landscape");
  });
});
