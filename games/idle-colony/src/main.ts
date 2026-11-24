import { Game } from "@bg/core";
import { createPortal } from "@bg/portal";
import { PlayScene } from "./play";

// "Pebble Colony". Plan: docs/games/idle-colony.md
// Portals: CrazyGames, GameDistribution, itch.io (see docs/second-set.md).
const parent = document.getElementById("app");
if (!parent) throw new Error("#app element missing");

// Dev-only URL options (stripped from production builds):
//   ?speed=60   run the economy 60x faster to check pacing by eye
//   ?reset      start a fresh colony
const params = new URLSearchParams(location.search);

const game = new Game({ id: "pebble-colony", parent, background: "#140b22" });

// GamePix build: no CrazyGames wording in the footer.
if (import.meta.env.VITE_PORTAL === "gamepix") {
  const legal = document.getElementById("legal");
  if (legal) legal.textContent = "Terms & Privacy: Pebble Colony saves your progress in this browser through GamePix. No personal information is collected.";
}
const portal = createPortal({
  onAdStart: () => (game.paused = true),
  onAdEnd: () => (game.paused = false),
  // CrazyGames' mute setting overrides the in-game sound toggle. Wire to audio once there is any.
  onPortalMute: () => undefined,
});

await portal.init();
// CrazyGames saves through its Data module; other portals keep localStorage.
game.useSaveBackend(portal.saveBackend());
await game.start();

let speed = 1;
if (import.meta.env.DEV) {
  speed = Math.max(1, Number(params.get("speed")) || 1);
  if (params.has("reset")) game.storage.remove("colony");
}
const scene = new PlayScene(game, portal, speed);
await game.scenes.switchTo(scene);
portal.loadingFinished();
scene.markReady();
