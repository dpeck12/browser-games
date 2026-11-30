import { Game, GameAudio, attachPlaytest, loadThemeFonts } from "@bg/core";
import { createPortal } from "@bg/portal";
import { H, PORTRAIT, W } from "./layout";
import { PlayScene } from "./play";
import { loadDockSamples } from "./sound";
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

// Portrait (#286, prototype, `?layout=portrait` only) uses a 720x1280 stage and no "turn sideways" screen; see layout.ts.
const game = new Game({ id: "merge-dock", parent, background: theme.colors.bg, orientation: PORTRAIT ? "any" : "landscape", designWidth: W, designHeight: H });

// Footer wording: index.html holds a neutral line with no portal name (GamePix rejects any portal name there).
// Only CrazyGames gets its account-save wording.
{
  const legal = document.getElementById("legal");
  if (legal && import.meta.env.VITE_PORTAL === "crazygames") {
    legal.textContent = "Terms & Privacy: Merge Dock saves your unlocked days, coins and loss stats. On CrazyGames these save to your account. No personal information is collected.";
  }
}
const audio = new GameAudio(game.storage);
// Recorded CC0 files only (public/CREDITS.md); nothing is synthesised, so a file that fails to load is silent.
loadDockSamples(audio);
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
// Test builds only (no VITE_PORTAL): the sim bot behind window.__bg.autoplay. Vite drops this from portal bundles.
if (!import.meta.env.VITE_PORTAL) scene.autoplayPolicy = (await import("./sim/bots")).sensiblePolicy;
await game.scenes.switchTo(scene);
portal.loadingFinished();
scene.markReady();
document.getElementById("boot")?.remove();
