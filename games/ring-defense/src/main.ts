import { Game } from "@bg/core";
import { createPortal } from "@bg/portal";
import { PlayScene } from "./play";

// Working title: "Ring Keep". Plan: docs/games/ring-defense.md
// Portals: CrazyGames, GameDistribution, itch.io (see docs/second-set.md).
const parent = document.getElementById("app");
if (!parent) throw new Error("#app element missing");

// Dev-only URL option (stripped from production builds):
//   ?autopilot   the headless test bot builds, starts waves and spins the ring
const params = new URLSearchParams(location.search);
const autopilot = import.meta.env.DEV && params.has("autopilot");

// actionKeys: [] so Space doesn't count as a pointer tap; Space/Enter start a wave instead.
const game = new Game({ id: "ring-keep", parent, background: "#101820", fit: "expand", orientation: import.meta.env.VITE_PORTAL === "gamepix" ? "any" : "landscape", actionKeys: [] });

// GamePix build: no CrazyGames wording in the footer.
if (import.meta.env.VITE_PORTAL === "gamepix") {
  const legal = document.getElementById("legal");
  if (legal) legal.textContent = "Terms & Privacy: Ring Keep saves your progress in this browser through GamePix. No personal information is collected.";
}
const portal = createPortal({
  onAdStart: () => (game.paused = true),
  onAdEnd: () => (game.paused = false),
  // CrazyGames' mute setting overrides the in-game sound toggle. Wire to audio once there is any.
  // TODO(sound): no audio in the prototype; route all sounds through one mutable bus here.
  onPortalMute: () => undefined,
});

await portal.init();
// CrazyGames saves through its Data module; other portals keep localStorage.
game.useSaveBackend(portal.saveBackend());
await game.start();
const scene = new PlayScene(game, portal, autopilot);
await game.scenes.switchTo(scene);
portal.loadingFinished();
scene.markReady();