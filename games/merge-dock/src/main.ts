import { Game } from "@bg/core";
import { createPortal } from "@bg/portal";
import { PlayScene } from "./play";

// Merge Dock. Plan: docs/games/merge-dock.md
// Portals: CrazyGames, GameDistribution, itch.io (see docs/second-set.md).
const parent = document.getElementById("app");
if (!parent) throw new Error("#app element missing");

// Dev-only URL option (stripped from production builds):
//   ?day=7   start on a day (1-based)
const params = new URLSearchParams(location.search);
let startDay: number | undefined;
if (import.meta.env.DEV) {
  const day = params.get("day");
  if (day) startDay = Number(day) - 1;
}

const game = new Game({ id: "merge-dock", parent, background: "#8fd3f4", orientation: import.meta.env.VITE_PORTAL === "gamepix" ? "any" : "landscape" });

// GamePix build: no CrazyGames wording in the footer.
if (import.meta.env.VITE_PORTAL === "gamepix") {
  const legal = document.getElementById("legal");
  if (legal) legal.textContent = "Terms & Privacy: Merge Dock saves your progress in this browser through GamePix. No personal information is collected.";
}
const portal = createPortal({
  onAdStart: () => (game.paused = true),
  onAdEnd: () => (game.paused = false),
  // CrazyGames' mute setting overrides the in-game sound toggle.
  // TODO(sound): wire to audio once there is any.
  onPortalMute: () => undefined,
});

// Load the portal SDK in parallel with the game; Play is enabled once it's ready.
const portalReady = portal.init();
await game.start();
await portalReady;
// CrazyGames saves through its Data module; other portals keep localStorage.
// Must be set before the scene loads progress.
game.useSaveBackend(portal.saveBackend());
const scene = new PlayScene(game, portal, startDay);
await game.scenes.switchTo(scene);
portal.loadingFinished();
scene.markReady();
