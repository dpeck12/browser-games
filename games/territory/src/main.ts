import { Game, loadThemeFonts } from "@bg/core";
import { createPortal } from "@bg/portal";
import { PlayScene, type PlayOptions } from "./play";
import { theme } from "./theme";

const parent = document.getElementById("app");
if (!parent) throw new Error("#app element missing");

// Dev-only URL options: ?map=5 (1-based), ?autoplay (your side played by the hard AI).
const options: PlayOptions = {};
if (import.meta.env.DEV) {
  const params = new URLSearchParams(location.search);
  const map = params.get("map");
  if (map) options.startMap = Number(map) - 1;
  options.autoplay = params.has("autoplay");
}

const game = new Game({ id: "isle-rivals", parent, background: theme.colors.bg, fit: "expand", orientation: "landscape", actionKeys: [] });
const portal = createPortal({
  onAdStart: () => (game.paused = true),
  onAdEnd: () => (game.paused = false),
});

// Load the portal SDK in parallel; enable play once it's ready (see Gust).
const portalReady = portal.init();
await game.start();
await loadThemeFonts(theme);
const scene = new PlayScene(game, portal, options);
await game.scenes.switchTo(scene);
await portalReady;
portal.loadingFinished();
scene.markReady();
