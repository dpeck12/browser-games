import { Game, GameAudio, attachPlaytest, loadThemeFonts } from "@bg/core";
import { createPortal } from "@bg/portal";
import { PlayScene } from "./play";
import { theme } from "./theme";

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

const game = new Game({ id: "merge-dock", parent, background: theme.colors.bg, orientation: import.meta.env.VITE_PORTAL === "gamepix" ? "any" : "landscape" });

// Footer wording: the default text (in index.html) mentions CrazyGames' account saves, so use it on CrazyGames only.
// GamePix names itself; every other portal gets a neutral line.
{
  const portalId = import.meta.env.VITE_PORTAL;
  const legal = document.getElementById("legal");
  if (legal && portalId && portalId !== "crazygames") {
    legal.textContent = portalId === "gamepix"
      ? "Terms & Privacy: Merge Dock saves your progress in this browser through GamePix. No personal information is collected."
      : "Terms & Privacy: Merge Dock saves your progress in this browser. No personal information is collected.";
  }
}
const audio = new GameAudio(game.storage);
// Kenney Interface Sounds (CC0). Synth sounds are the fallback if a file fails to load.
void audio.loadSample("move", "./sfx/move.ogg");
void audio.loadSample("merge", "./sfx/merge.ogg");
void audio.loadSample("ship", "./sfx/ship.ogg");
void audio.loadSample("day", "./sfx/day.ogg");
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
if (!import.meta.env.VITE_PORTAL || import.meta.env.VITE_PORTAL === "itch") attachPlaytest("merge-dock", portal);

// Load the portal SDK in parallel with the game; Play is enabled once it's ready.
const portalReady = portal.init();
await game.start();
await loadThemeFonts(theme);
await portalReady;
// CrazyGames saves through its Data module; other portals keep localStorage.
// Must be set before the scene loads progress.
game.useSaveBackend(portal.saveBackend());
const scene = new PlayScene(game, portal, audio, startDay);
await game.scenes.switchTo(scene);
portal.loadingFinished();
scene.markReady();
