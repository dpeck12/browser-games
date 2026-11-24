import { Game } from "@bg/core";
import { createPortal } from "@bg/portal";
import { PlayScene } from "./play";

// Working title: "Beam Blend". Plan: docs/games/light-puzzle.md
// Portals: CrazyGames, GameDistribution, itch.io (see docs/second-set.md).
const parent = document.getElementById("app");
if (!parent) throw new Error("#app element missing");

// Dev-only URL options (stripped from production builds):
//   ?level=7   Play opens level 7 directly (1-based)
//   window.__beamSolve() plays the solver's solution for the current level
const params = new URLSearchParams(location.search);

const game = new Game({ id: "beam-blend", parent, fit: "expand", orientation: "landscape" });
const portal = createPortal({
  onAdStart: () => (game.paused = true),
  onAdEnd: () => (game.paused = false),
  // CrazyGames' mute setting overrides the in-game sound toggle.
  // TODO(sound): wire to the audio mixer once the game has sound.
  onPortalMute: () => undefined,
});

let devLevel: number | undefined;
if (import.meta.env.DEV) {
  const level = params.get("level");
  if (level) devLevel = Number(level) - 1;
}

// Load the portal SDK in parallel with the game; Play is enabled once it's ready.
const portalReady = portal.init();
await game.start();
const scene = new PlayScene(game, portal, devLevel);
await game.scenes.switchTo(scene);
await portalReady;
// CrazyGames saves through its Data module; other portals keep localStorage.
// markReady re-reads progress from it.
game.useSaveBackend(portal.saveBackend());
portal.loadingFinished();
scene.markReady();

if (import.meta.env.DEV) {
  (window as unknown as { __beamSolve: () => void }).__beamSolve = () => scene.devSolve();
}
