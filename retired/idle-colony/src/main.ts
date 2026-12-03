import { Game, GameAudio, attachPlaytest, loadThemeFonts } from "@bg/core";
import { createPortal } from "@bg/portal";
import { PlayScene } from "./play";
import { theme } from "./theme";

// "Pebble Colony". Plan: docs/games/idle-colony.md
// Portals: CrazyGames, GameDistribution, itch.io (see docs/second-set.md).
const parent = document.getElementById("app");
if (!parent) throw new Error("#app element missing");

// Dev-only URL options (stripped from production builds):
//   ?speed=60   run the economy 60x faster to check pacing by eye
//   ?reset      start a fresh colony
const params = new URLSearchParams(location.search);

const game = new Game({ id: "pebble-colony", parent, background: theme.colors.bg, orientation: "landscape" });

// Footer wording: the default text (in index.html) mentions CrazyGames' account saves, so use it on CrazyGames only.
// GamePix names itself; every other portal gets a neutral line.
{
  const portalId = import.meta.env.VITE_PORTAL;
  const legal = document.getElementById("legal");
  if (legal && portalId && portalId !== "crazygames") {
    legal.textContent = portalId === "gamepix"
      ? "Terms & Privacy: Pebble Colony saves your progress in this browser through GamePix. No personal information is collected."
      : "Terms & Privacy: Pebble Colony saves your progress in this browser. No personal information is collected.";
  }
}
const audio = new GameAudio(game.storage);
// Kenney Interface Sounds (CC0). Synth sounds are the fallback if a file fails to load.
void audio.loadSample("tap", "./sfx/tap.ogg");
void audio.loadSample("buy", "./sfx/buy.ogg");
void audio.loadSample("nobuy", "./sfx/nobuy.ogg");
void audio.loadSample("launch", "./sfx/launch.ogg");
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
if (!import.meta.env.VITE_PORTAL || import.meta.env.VITE_PORTAL === "itch") attachPlaytest("idle-colony", portal);

await portal.init();
await loadThemeFonts(theme);
// CrazyGames saves through its Data module; other portals keep localStorage.
game.useSaveBackend(portal.saveBackend());
await game.start();

let speed = 1;
if (import.meta.env.DEV) {
  speed = Math.max(1, Number(params.get("speed")) || 1);
  if (params.has("reset")) game.storage.remove("colony");
}
const scene = new PlayScene(game, portal, audio, speed);
await game.scenes.switchTo(scene);
portal.loadingFinished();
scene.markReady();
