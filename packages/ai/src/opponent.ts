import { Mlp, argmax, sampleIndex, softmax, type MlpWeights } from "./mlp";

/**
 * A game opponent that chooses among discrete actions.
 *
 * Games turn their state into a fixed-length observation vector; the opponent
 * returns an action index. Difficulty comes from three dials that need no
 * retraining:
 *  - temperature: how often it picks a less-than-best action
 *  - reactionSteps: how many fixed steps it waits between decisions
 *  - mistakeRate: chance of a random action
 *
 * A hand-written `fallback` policy is used until a trained model exists, so
 * every game can ship with simple AI first and swap in a trained one later.
 */
export interface Difficulty {
  temperature: number;
  reactionSteps: number;
  mistakeRate: number;
}

export const DIFFICULTY_PRESETS = {
  easy: { temperature: 1.5, reactionSteps: 12, mistakeRate: 0.15 },
  medium: { temperature: 0.7, reactionSteps: 6, mistakeRate: 0.05 },
  hard: { temperature: 0.2, reactionSteps: 2, mistakeRate: 0 },
} satisfies Record<string, Difficulty>;

export type Policy = (observation: Float32Array) => number;

export class Opponent {
  private readonly model: Mlp | null;
  private stepsUntilDecision = 0;
  private lastAction = 0;

  constructor(
    readonly actionCount: number,
    private difficulty: Difficulty,
    private readonly random: () => number,
    private readonly fallback: Policy,
    weights?: MlpWeights,
  ) {
    this.model = weights ? new Mlp(weights) : null;
    if (this.model && this.model.outputSize !== actionCount) {
      throw new Error(`Opponent: model outputs ${this.model.outputSize}, expected ${actionCount} actions`);
    }
  }

  get usesTrainedModel(): boolean {
    return this.model !== null;
  }

  setDifficulty(d: Difficulty): void {
    this.difficulty = d;
  }

  /** Call once per fixed step. Holds the previous action between decisions. */
  act(observation: Float32Array): number {
    if (this.stepsUntilDecision > 0) {
      this.stepsUntilDecision--;
      return this.lastAction;
    }
    this.stepsUntilDecision = this.difficulty.reactionSteps;

    if (this.random() < this.difficulty.mistakeRate) {
      this.lastAction = Math.floor(this.random() * this.actionCount);
    } else if (this.model) {
      const logits = this.model.forward(observation);
      this.lastAction =
        this.difficulty.temperature <= 0.01
          ? argmax(logits)
          : sampleIndex(softmax(logits, this.difficulty.temperature), this.random());
    } else {
      this.lastAction = this.fallback(observation);
    }
    return this.lastAction;
  }
}
