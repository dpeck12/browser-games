import { Game, GameAudio, attachPlaytest, loadThemeFonts } from "@bg/core";
import { createPortal } from "@bg/portal";
import { PlayScene } from "./play";
import { theme } from "./theme";

// Working title: "Beam Blend". Plan: docs/games/light-puzzle.md
// Portals: CrazyGames, GameDistribution, itch.io (see docs/second-set.md).
const parent = document.getElementById("app");
if (!parent) throw new Error("#app element missing");

// Dev-only URL options (stripped from production builds):
//   ?level=7   Play opens level 7 directly (1-based)
//   window.__beamSolve() plays the solver's solution for the current level
const params = new URLSearchParams(location.search);

const game = new Game({ id: "beam-blend", parent, background: theme.colors.bg, fit: "expand", orientation: import.meta.env.VITE_PORTAL === "gamepix" ? "any" : "landscape" });

// Footer wording: the default text (in index.html) mentions CrazyGames' account saves, so use it on CrazyGames only.
// GamePix names itself; every other portal gets a neutral line.
{
  const portalId = import.meta.env.VITE_PORTAL;
  const legal = document.getElementById("legal");
  if (legal && portalId && portalId !== "crazygames") {
    legal.textContent = portalId === "gamepix"
      ? "Terms & Privacy: Beam Blend saves your progress in this browser through GamePix. No personal information is collected."
      : "Terms & Privacy: Beam Blend saves your progress in this browser. No personal information is collected.";
  }
}
const audio = new GameAudio(game.storage);
// Kenney Interface Sounds (CC0). Synth sounds are the fallback if a file fails to load.
void audio.loadSample("move", "./sfx/move.ogg");
void audio.loadSample("lantern", "./sfx/lantern.ogg");
void audio.loadSample("win", "./sfx/win.ogg");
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
if (!import.meta.env.VITE_PORTAL || import.meta.env.VITE_PORTAL === "itch") attachPlaytest("light-puzzle", portal);

let devLevel: number | undefined;
if (import.meta.env.DEV) {
  const level = params.get("level");
  if (level) devLevel = Number(level) - 1;
}

// Load the portal SDK in parallel with the game; Play is enabled once it's ready.
const portalReady = portal.init();
await game.start();
await loadThemeFonts(theme);
const scene = new PlayScene(game, portal, audio, devLevel);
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
