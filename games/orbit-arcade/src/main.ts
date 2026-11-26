import { Game, GameAudio, attachPlaytest, loadThemeFonts } from "@bg/core";
import { createPortal } from "@bg/portal";
import { PlayScene } from "./play";
import type { Command, OrbitState } from "./sim/orbit";
import { theme } from "./theme";

// Working title: "Ringhop". Plan: docs/games/orbit-arcade.md
// Portals: CrazyGames, GameDistribution, itch.io (see docs/second-set.md).
const parent = document.getElementById("app");
if (!parent) throw new Error("#app element missing");

// Dev-only URL options (stripped from production builds):
//   ?autopilot   the look-ahead bot flies and clicks through the menus
const params = new URLSearchParams(location.search);

const game = new Game({ id: "ringhop", parent, background: theme.colors.bg, fit: "expand", orientation: import.meta.env.VITE_PORTAL === "gamepix" ? "any" : "landscape" });

// Footer wording: the default text (in index.html) mentions CrazyGames' account saves, so use it on CrazyGames only.
// GamePix names itself; every other portal gets a neutral line.
{
  const portalId = import.meta.env.VITE_PORTAL;
  const legal = document.getElementById("legal");
  if (legal && portalId && portalId !== "crazygames") {
    legal.textContent = portalId === "gamepix"
      ? "Terms & Privacy: Ringhop saves your progress in this browser through GamePix. No personal information is collected."
      : "Terms & Privacy: Ringhop saves your progress in this browser. No personal information is collected.";
  }
}
const audio = new GameAudio(game.storage);
// Kenney Interface Sounds (CC0). Synth sounds are the fallback if a file fails to load.
void audio.loadSample("hop", "./sfx/hop.ogg");
void audio.loadSample("stardust", "./sfx/stardust.ogg");
void audio.loadSample("crash", "./sfx/crash.ogg");
const portal = createPortal({
  onAdStart: () => {
    game.paused = true;
    audio.setAdPlaying(true);
  },
  onAdEnd: () => {
    game.paused = false;
    audio.setAdPlaying(false);
  },
  // CrazyGames' mute setting overrides the in-game sound toggle.
  onPortalMute: (muted: boolean) => audio.setPortalMuted(muted),
});
// Opt-in playtest log (?playtest=1). Only itch and local builds carry it, so other portals' bundles drop it.
if (!import.meta.env.VITE_PORTAL || import.meta.env.VITE_PORTAL === "itch") attachPlaytest("orbit-arcade", portal);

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
await loadThemeFonts(theme);
const scene = new PlayScene(game, portal, audio, autopilot);
await game.scenes.switchTo(scene);
portal.loadingFinished();
scene.markReady();
