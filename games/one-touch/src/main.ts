import { Game } from "@bg/core";
import { createPortal } from "@bg/portal";
import { PlayScene } from "./play";
import type { Level } from "./sim/types";

const parent = document.getElementById("app");
if (!parent) throw new Error("#app element missing");

const game = new Game({ id: "gust", parent, background: "#0f2f52" });
const portal = createPortal({
  onAdStart: () => (game.paused = true),
  onAdEnd: () => (game.paused = false),
});

// Dev only:
//   ?level=7     jump straight to a level (1-based)
//   ?autopilot   fly each level with the solver's winning path
let startLevel: number | undefined;
let autopilot: ((level: Level) => boolean[]) | undefined;
if (import.meta.env.DEV) {
  const params = new URLSearchParams(location.search);
  const level = params.get("level");
  if (level) startLevel = Number(level) - 1;
  if (params.has("autopilot")) {
    const { solve } = await import("./sim/solver");
    autopilot = (lv) => solve(lv).path;
  }
}

await portal.init();
await game.start();
await game.scenes.switchTo(new PlayScene(game, portal, startLevel, autopilot));
portal.loadingFinished();
