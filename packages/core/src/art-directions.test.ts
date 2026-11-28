import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { ART_DIRECTIONS, GAME_ART, contrast, countsByDirection, deltaE, validateAssignment, type ArtDirection, type GameArt } from "./art-directions";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const dirs = Object.values(ART_DIRECTIONS);

describe("colour helpers", () => {
  it("gives black on white a contrast of 21 and a colour against itself 1", () => {
    expect(contrast("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrast("#336699", "#336699")).toBeCloseTo(1, 5);
  });

  it("is symmetric", () => {
    expect(contrast("#e5533d", "#16130f")).toBeCloseTo(contrast("#16130f", "#e5533d"), 10);
  });

  it("measures colour difference: zero for equal, large for opposites", () => {
    expect(deltaE("#e8eef2", "#e8eef2")).toBe(0);
    expect(deltaE("#000000", "#ffffff")).toBeGreaterThan(90);
    expect(deltaE("#ff0000", "#00ff00")).toBeGreaterThan(80);
  });

  it("rejects a colour that is not #rrggbb", () => {
    expect(() => contrast("red", "#fff")).toThrow();
  });
});

describe("art directions", () => {
  it("defines between 4 and 6 directions, as #253 asks", () => {
    expect(dirs.length).toBeGreaterThanOrEqual(4);
    expect(dirs.length).toBeLessThanOrEqual(6);
  });

  it("keeps text readable: ink on ground at least 7 to 1, accent on ground at least 3 to 1", () => {
    for (const d of dirs) {
      expect(contrast(d.sample.ink, d.sample.bg), `${d.id} ink`).toBeGreaterThanOrEqual(7);
      expect(contrast(d.sample.accent, d.sample.bg), `${d.id} accent`).toBeGreaterThanOrEqual(3);
    }
  });

  it("looks different: no two directions share both a ground and an accent", () => {
    for (let i = 0; i < dirs.length; i++) {
      for (let j = i + 1; j < dirs.length; j++) {
        const a = dirs[i] as ArtDirection;
        const b = dirs[j] as ArtDirection;
        const ground = deltaE(a.sample.bg, b.sample.bg);
        const accent = deltaE(a.sample.accent, b.sample.accent);
        expect(Math.max(ground, accent), `${a.id} vs ${b.id}`).toBeGreaterThanOrEqual(15);
      }
    }
  });

  it("gives every direction its own rendering signature", () => {
    const signature = (d: ArtDirection): string => [d.render.texture, d.render.lighting, d.render.pixelGrid > 0, d.render.wobble > 0, d.render.outline > 0].join("|");
    expect(new Set(dirs.map(signature)).size).toBe(dirs.length);
  });

  it("gives every direction its own display font", () => {
    expect(new Set(dirs.map((d) => d.display.family)).size).toBe(dirs.length);
  });

  it("uses only open-licence fonts, and lists the ones that are new to the project", () => {
    for (const d of dirs) {
      for (const f of [d.display, d.body, d.longText].filter((x) => x !== undefined)) {
        expect(f.licence).toBe("OFL-1.1");
        expect(f.package).toMatch(/^[a-z0-9-]+$/);
      }
    }
    const fresh = new Set(dirs.flatMap((d) => [d.display, d.body, d.longText]).filter((f) => f && !f.inProject).map((f) => f?.family));
    expect([...fresh].sort()).toEqual(["Lora", "Patrick Hand", "Press Start 2P"]);
  });

  it("keeps the pixel grid a divisor of the 88-unit tap target, so buttons stay on the grid", () => {
    for (const d of dirs) {
      if (d.render.pixelGrid > 0) expect(88 % d.render.pixelGrid, d.id).toBe(0);
      expect(d.render.pixelGrid).toBeGreaterThanOrEqual(0);
    }
  });

  it("keeps render values in sane ranges", () => {
    for (const d of dirs) {
      const r = d.render;
      for (const v of [r.outline, r.lip, r.hardShadow, r.buttonRadius, r.panelRadius, r.wobble]) expect(v, d.id).toBeGreaterThanOrEqual(0);
      expect(r.objectRounding).toBeGreaterThanOrEqual(0);
      expect(r.objectRounding).toBeLessThanOrEqual(0.5);
      expect(r.buttonRadius).toBeLessThanOrEqual(44); // 88 units tall, so 44 is a pill
      expect(d.rules.length).toBeGreaterThanOrEqual(3);
      expect(d.modes.length).toBeGreaterThan(0);
      expect(d.tempos.length).toBeGreaterThan(0);
    }
  });

  it("makes the pixel direction square-cornered and without wobble or glow", () => {
    const p = ART_DIRECTIONS.pixel.render;
    expect(p.buttonRadius).toBe(0);
    expect(p.panelRadius).toBe(0);
    expect(p.wobble).toBe(0);
    expect(p.lighting).toBe("flat");
  });
});

describe("assignment", () => {
  it("is consistent: modes and tempos fit, every game has a reason, none is listed twice", () => {
    expect(validateAssignment()).toEqual([]);
  });

  it("covers every game that stays after the five replacements, and no game that is retired", () => {
    const retired = new Set(["tidal-merge", "sprout-empire", "wobble-wheels", "moonlit-fang", "orbit-arcade"]);
    const onDisk = readdirSync(join(root, "games"), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);
    const kept = onDisk.filter((g) => !retired.has(g));
    const assigned = new Set(GAME_ART.map((g) => g.game));
    for (const g of kept) expect(assigned.has(g), `${g} has no art direction`).toBe(true);
    for (const g of retired) expect(assigned.has(g), `${g} is being retired`).toBe(false);
  });

  it("names the new games that have a design doc and no code yet", () => {
    for (const g of ["hearthwick", "cinderdeck", "last-ferry", "letterfall"]) {
      expect(GAME_ART.some((x) => x.game === g), g).toBe(true);
      expect(existsSync(join(root, "docs", "design-docs", `${g}.md`)), `${g} design doc`).toBe(true);
    }
  });

  it("puts each direction on 3 or 4 games and leaves only Merge Dock on the classic look", () => {
    const counts = countsByDirection();
    for (const [id, n] of Object.entries(counts)) {
      expect(n, id).toBeGreaterThanOrEqual(3);
      expect(n, id).toBeLessThanOrEqual(4);
    }
    expect(GAME_ART.filter((g) => g.art === "classic").map((g) => g.game)).toEqual(["merge-dock"]);
  });

  it("does not count the alternative trivia game twice", () => {
    const alt = GAME_ART.filter((g) => g.alternativeTo);
    expect(alt.map((g) => g.game)).toEqual(["brass-oracle"]);
    expect(Object.values(countsByDirection()).reduce((a, b) => a + b, 0)).toBe(GAME_ART.length - alt.length - 1);
  });

  it("agrees with each existing game's design brief on light or dark", () => {
    const briefs = readFileSync(join(root, "scripts", "design", "briefs.mjs"), "utf8");
    for (const g of GAME_ART) {
      const line = briefs.split("\n").find((l) => l.includes(`"${g.game}":`));
      if (!line) continue; // a new game, no brief yet
      const mode = /mode: "(light|dark)"/.exec(line)?.[1];
      expect(g.mode, `${g.game} mode in briefs.mjs`).toBe(mode);
    }
  });

  it("flags problems in a bad assignment", () => {
    const bad: GameArt[] = [
      { game: "a", art: "paper", tempo: "frantic", mode: "dark", reason: "a reason long enough" },
      { game: "a", art: "neon", tempo: "calm", mode: "dark", reason: "short" },
      { game: "b", art: "pixel", tempo: "tense", mode: "dark", reason: "an alternative to nothing", alternativeTo: "zzz" },
    ];
    const problems = validateAssignment(bad);
    expect(problems.some((p) => p.includes("listed twice"))).toBe(true);
    expect(problems.some((p) => p.includes("not supported"))).toBe(true);
    expect(problems.some((p) => p.includes("does not suit"))).toBe(true);
    expect(problems.some((p) => p.includes("no reason"))).toBe(true);
    expect(problems.some((p) => p.includes("unknown game"))).toBe(true);
  });
});
