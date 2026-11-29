/**
 * Bots for the story engine. `randomCrossing` plays any enabled move with a seeded Rng (the random walker of the
 * design doc, 6.3). `goalPlan` follows the walker's plan to a chosen ending, which is how the tests (and the e2e
 * autoplay hook) prove every ending can be reached by a player pressing real choices.
 */
import type { Rng } from "@bg/core/rng";
import type { Story } from "../data/types";
import { END_SCENE, newCrossing, type CrossingOptions, type CrossingState } from "./story";
import { Walker, successors, type Action } from "./walker";

/** Play one crossing, choosing uniformly among the choices available at each step (and sometimes looking closer). */
export function randomCrossing(story: Story, rng: Rng, opts: CrossingOptions = {}, lookChance = 0.3): CrossingState {
  let s = newCrossing(story, opts);
  for (let guard = 0; guard < 80 && s.scene !== END_SCENE; guard++) {
    const moves = successors(story, s);
    if (moves.length === 0) throw new Error(`dead end in ${s.scene}`);
    const looks = moves.filter((m) => m.action.kind === "look");
    const choices = moves.filter((m) => m.action.kind === "choose");
    const pick = looks.length > 0 && rng.chance(lookChance) ? looks[0] : rng.pick(choices);
    s = (pick ?? moves[0])!.state;
  }
  return s;
}

/** The actions a bot would press to reach `ending` from a fresh crossing, or null when it cannot. */
export function goalPlan(story: Story, ending: string, opts: CrossingOptions = {}, walker = new Walker(story)): Action[] | null {
  return walker.plan(newCrossing(story, opts), ending);
}
