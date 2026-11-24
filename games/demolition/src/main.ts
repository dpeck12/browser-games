import { Game, PlaceholderScene } from "@bg/core";
import { createPortal } from "@bg/portal";

// Working title: "Topple Crew". See docs/games/ for the plan.
const parent = document.getElementById("app");
if (!parent) throw new Error("#app element missing");

const game = new Game({ id: "demolition", parent });
const portal = createPortal({
  onAdStart: () => (game.paused = true),
  onAdEnd: () => (game.paused = false),
});

await portal.init();
await game.start();
await game.scenes.switchTo(
  new PlaceholderScene(
    game,
    {
      title: "Topple Crew",
      tagline: "Three charges. One tower. Drop it on the target.",
      accent: "#c77dff",
    },
    () => portal.gameplayStart(),
  ),
);
portal.loadingFinished();
