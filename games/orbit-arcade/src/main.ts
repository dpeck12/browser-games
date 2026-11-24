import { Game } from "@bg/core";
import { createPortal } from "@bg/portal";
import { PlayScene } from "./play";
import type { Command, OrbitState } from "./sim/orbit";

// Working title: "Ringhop". Plan: docs/games/orbit-arcade.md
// Portals: CrazyGames, GameDistribution, itch.io (see docs/second-set.md).
const parent = document.getElementById("app");
if (!parent) throw new Error("#app element missing");

// Dev-only URL options (stripped from production builds):
//   ?autopilot   the look-ahead bot flies and clicks through the menus
const params = new URLSearchParams(location.search);

const game = new Game({ id: "ringhop", parent, background: "#0b0f24", fit: "expand", orientation: import.meta.env.VITE_PORTAL === "gamepix" ? "any" : "landscape" });

// GamePix build: no CrazyGames wording in the footer.
if (import.meta.env.VITE_PORTAL === "gamepix") {
  const legal = document.getElementById("legal");
  if (legal) legal.textContent = "Terms & Privacy: Ringhop saves your progress in this browser through GamePix. No personal information is collected.";
}
const portal = createPortal({
  onAdStart: () => (game.paused = true),
  onAdEnd: () => (game.paused = false),
  // CrazyGames' mute setting overrides the in-game sound toggle.
  // TODO(sound): wire to audio once there is any.
  onPortalMute: () => undefined,
});

let autopilot: ((s: OrbitState) => Command) | undefined;
if (import.meta.env.DEV && params.has("autopilot")) {
  const { botCommand } = await import("./sim/bot");
  autopilot = botCommand;
}

await portal.init();
// CrazyGames saves through its Data module; other portals keep localStorage.
// Must happen before the scene reads saves.
game.useSaveBackend(portal.saveBackend());
await game.start();
const scene = new PlayScene(game, portal, autopilot);
await game.scenes.switchTo(scene);
portal.loadingFinished();
scene.markReady();
