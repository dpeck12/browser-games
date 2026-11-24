# Training

Offline training for AI opponents. Nothing here ships to players except the exported weights.

**Status:** not started. Floppy Knights and Isle Rivals ship first with hand-written opponents (the `fallback` policy in `@bg/ai`); trained models replace them only if playtests show the AI is too predictable.

## Plan

1. **Headless simulation.** Each AI game keeps its rules and physics free of PixiJS, so the same code can step without rendering.
2. **Environment.** Wrap the simulation as a Gymnasium-style environment: `reset(seed)`, `step(action) -> observation, reward, done`. Either call the TypeScript simulation from Python over a local Node process, or port the (small) simulation to Python. Start with the Node bridge to avoid two copies of the rules.
3. **Train.** Self-play PPO (Stable-Baselines3 or CleanRL) on a laptop CPU first. Opponents are drawn from a pool of past checkpoints so the policy doesn't overfit to itself.
4. **Export.** Write the policy's layers to `MlpWeights` JSON (see `packages/ai/src/mlp.ts`): row-major `[outputs][inputs]` weights, bias, activation per layer, optional input mean/std.
5. **Check.** A unit test in the game loads the JSON and confirms the TypeScript forward pass matches the Python output on a few saved observations.

## Cost

One-off compute only. Expect hours on a laptop for these game sizes, or a few pounds of cloud GPU time to go faster. Running the AI costs nothing: it runs on the player's device.

## Setup (when started)

```sh
cd training
python -m venv .venv
.venv/Scripts/activate      # Windows; source .venv/bin/activate elsewhere
pip install gymnasium stable-baselines3 numpy
```
