import { Game, PlaceholderScene } from "@bg/core";
import { createPortal } from "@bg/portal";

// Working title: "Scrapyard Climb". See docs/games/ for the plan.
const parent = document.getElementById("app");
if (!parent) throw new Error("#app element missing");

const game = new Game({ id: "stunt-builder", parent });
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
      title: "Scrapyard Climb",
      tagline: "Build a car from junk. Get it over the hill. Mostly.",
      accent: "#f5b700",
    },
    () => portal.gameplayStart(),
  ),
);
portal.loadingFinished();
