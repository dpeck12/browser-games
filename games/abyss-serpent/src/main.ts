import { Game, GameAudio } from "@bg/core";
import { createPortal } from "@bg/portal";
import { PlayScene } from "./play";

// Abyss Serpent. Plan: docs/plan-itch-third-set.md
// Portals: itch.io first; others after the itch.io page is live.
const parent = document.getElementById("app");
if (!parent) throw new Error("#app element missing");

const game = new Game({ id: "abyss-serpent", parent, background: "#04121c", fit: "expand", orientation: "landscape" });
const audio = new GameAudio(game.storage);
// Kenney Interface Sounds (CC0). Synth sounds are the fallback if a file fails to load.
void audio.loadSample("eat", "./sfx/eat.ogg");
void audio.loadSample("turn", "./sfx/turn.ogg");
void audio.loadSample("floor", "./sfx/floor.ogg");
void audio.loadSample("death", "./sfx/death.ogg");
void audio.loadSample("relic", "./sfx/relic.ogg");

const portal = createPortal({
  onAdStart: () => {
    game.paused = true;
    audio.setAdPlaying(true);
  },
  onAdEnd: () => {
    game.paused = false;
    audio.setAdPlaying(false);
  },
  onPortalMute: (muted: boolean) => audio.setPortalMuted(muted),
});

const portalReady = portal.init();
await game.start();
const scene = new PlayScene(game, portal, audio);
await game.scenes.switchTo(scene);
await portalReady;
game.useSaveBackend(portal.saveBackend());
portal.loadingFinished();
scene.markReady();
