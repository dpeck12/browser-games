import { Game, GameAudio } from "@bg/core";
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
const audio = new GameAudio(game.storage);
// Kenney Interface Sounds (CC0). Synth sounds are the fallback if a file fails to load.
void audio.loadSample("build", "./sfx/build.ogg");
void audio.loadSample("upgrade", "./sfx/upgrade.ogg");
void audio.loadSample("win", "./sfx/win.ogg");
void audio.loadSample("lose", "./sfx/lose.ogg");
let scene: PlayScene | null = null;
const portal = createPortal({
  onAdStart: () => {
    scene?.noteAdStarted();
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

await portal.init();
// CrazyGames saves through its Data module; other portals keep localStorage.
game.useSaveBackend(portal.saveBackend());
await game.start();
scene = new PlayScene(game, portal, audio, autopilot);
await game.scenes.switchTo(scene);
portal.loadingFinished();
scene.markReady();