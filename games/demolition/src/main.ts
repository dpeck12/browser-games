import { Game } from "@bg/core";
import { createPortal } from "@bg/portal";
import { PlayScene } from "./play";

const parent = document.getElementById("app");
if (!parent) throw new Error("#app element missing");

// Dev only: ?level=7 jumps straight to a level (1-based).
let startLevel: number | undefined;
if (import.meta.env.DEV) {
  const level = new URLSearchParams(location.search).get("level");
  if (level) startLevel = Number(level) - 1;
}

const game = new Game({ id: "topple-crew", parent, background: "#8ecae6", fit: "expand", orientation: "landscape", actionKeys: [] });
const portal = createPortal({
  onAdStart: () => (game.paused = true),
  onAdEnd: () => (game.paused = false),
});

// Load the portal SDK in parallel; enable play once it's ready (see Gust).
const portalReady = portal.init();
await game.start();
const scene = new PlayScene(game, portal, startLevel);
await game.scenes.switchTo(scene);
await portalReady;
portal.loadingFinished();
scene.markReady();
