import { Game } from "@bg/core";
import { createPortal } from "@bg/portal";
import { PlayScene } from "./play";

const parent = document.getElementById("app");
if (!parent) throw new Error("#app element missing");

const game = new Game({
  id: "scrapyard-climb",
  parent,
  background: "#7ec8e3",
  fit: "expand",
  orientation: "landscape",
  // No action keys: `input.held` must mean a finger/mouse press only, so its
  // screen side picks gas or brake. Keys are read individually in PlayScene.
  // (Listing ←/A here made them count as a press on the right side = gas.)
  actionKeys: [],
});
const portal = createPortal({
  onAdStart: () => (game.paused = true),
  onAdEnd: () => (game.paused = false),
});

// Load the portal SDK in parallel; enable play once it's ready (see Gust).
const portalReady = portal.init();
await game.start();
const scene = new PlayScene(game, portal);
await game.scenes.switchTo(scene);
await portalReady;
portal.loadingFinished();
scene.markReady();
