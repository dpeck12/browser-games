import { Game } from "@bg/core";
import { createPortal } from "@bg/portal";
import { PlayScene, type PlayOptions } from "./play";

const parent = document.getElementById("app");
if (!parent) throw new Error("#app element missing");

// Dev-only URL options (stripped from production builds):
//   ?rival=2     start against rival 2 (1-based)
//   ?autoplay    your knight is driven by the hardest AI, to watch matches
const options: PlayOptions = {};
if (import.meta.env.DEV) {
  const params = new URLSearchParams(location.search);
  const rival = params.get("rival");
  if (rival) options.startRival = Number(rival) - 1;
  options.autoplay = params.has("autoplay");
}

const game = new Game({ id: "floppy-knights", parent, background: "#2b1d4a", fit: "expand", orientation: "landscape" });
const portal = createPortal({
  onAdStart: () => (game.paused = true),
  onAdEnd: () => (game.paused = false),
});

// Load the portal SDK in parallel; enable play once it's ready (see Gust).
const portalReady = portal.init();
await game.start();
const scene = new PlayScene(game, portal, options);
await game.scenes.switchTo(scene);
await portalReady;
portal.loadingFinished();
scene.markReady();
