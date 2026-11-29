import { describe, expect, it } from "vitest";
import {
  MUSIC_PRESETS,
  MusicPlayer,
  SCALES,
  StepScheduler,
  activeLayers,
  chordDegreeAt,
  chordNotes,
  generateBar,
  layerLevel,
  loopBars,
  midiToHz,
  scaleNote,
  stepSeconds,
  swingOffset,
  type MusicConfig,
  type MusicHost,
} from "./music";

function fakeParam() {
  const p = {
    value: 0,
    calls: [] as string[],
    setValueAtTime: () => p,
    linearRampToValueAtTime: () => p,
    exponentialRampToValueAtTime: () => p,
    setTargetAtTime: () => p,
    cancelScheduledValues: () => p,
  };
  return p;
}

function fakeNode(counter: Record<string, number>, kind: string) {
  counter[kind] = (counter[kind] ?? 0) + 1;
  const node: Record<string, unknown> = {
    gain: fakeParam(),
    frequency: fakeParam(),
    detune: fakeParam(),
    threshold: fakeParam(),
    ratio: fakeParam(),
    attack: fakeParam(),
    release: fakeParam(),
    Q: fakeParam(),
    connect: (n: unknown) => n,
    disconnect: () => undefined,
    start: () => undefined,
    stop: () => undefined,
  };
  return node;
}

function fakeContext() {
  const counter: Record<string, number> = {};
  const ctx = {
    currentTime: 0,
    sampleRate: 8000,
    state: "running",
    destination: {},
    createGain: () => fakeNode(counter, "gain"),
    createOscillator: () => fakeNode(counter, "osc"),
    createBufferSource: () => fakeNode(counter, "noise"),
    createBiquadFilter: () => fakeNode(counter, "filter"),
    createDynamicsCompressor: () => fakeNode(counter, "comp"),
    createBuffer: (_c: number, length: number) => ({ getChannelData: () => new Float32Array(length) }),
  };
  return { ctx: ctx as unknown as AudioContext & { currentTime: number; state: string }, counter };
}

function setup(config: MusicConfig = MUSIC_PRESETS.mergeDock) {
  const { ctx, counter } = fakeContext();
  const host = { silent: false, ctx: ctx as AudioContext | null };
  const musicHost: MusicHost = {
    context: () => host.ctx,
    output: () => ({}) as AudioNode,
    get silent() {
      return host.silent;
    },
  };
  const player = new MusicPlayer(musicHost, { startTimer: () => () => undefined });
  return { ctx, counter, host, player, config };
}

describe("scales and chords", () => {
  it("builds scale notes and wraps octaves", () => {
    expect(scaleNote(60, "major", 0)).toBe(60);
    expect(scaleNote(60, "major", 2)).toBe(64);
    expect(scaleNote(60, "major", 7)).toBe(72);
    expect(scaleNote(60, "major", -1)).toBe(59);
  });

  it("stacks thirds into triads", () => {
    expect(chordNotes(60, "major", 0)).toEqual([60, 64, 67]);
    expect(chordNotes(60, "major", 5)).toEqual([69, 72, 76]);
    expect(chordNotes(60, "minor", 0)).toEqual([60, 63, 67]);
    expect(chordNotes(60, "major", 0, true)).toEqual([60, 64, 67, 71]);
  });

  it("converts MIDI to Hz", () => {
    expect(midiToHz(69)).toBeCloseTo(440);
    expect(midiToHz(57)).toBeCloseTo(220);
  });

  it("has ascending scales inside one octave", () => {
    for (const scale of Object.values(SCALES)) {
      expect(scale[0]).toBe(0);
      for (let i = 1; i < scale.length; i++) expect(scale[i]).toBeGreaterThan(scale[i - 1] as number);
      expect(scale[scale.length - 1]).toBeLessThan(12);
    }
  });

  it("follows the progression and loops", () => {
    const cfg = MUSIC_PRESETS.ringhop; // [0,4,5,3], 2 bars each
    expect(chordDegreeAt(cfg, 0)).toBe(0);
    expect(chordDegreeAt(cfg, 1)).toBe(0);
    expect(chordDegreeAt(cfg, 2)).toBe(4);
    expect(chordDegreeAt(cfg, 7)).toBe(3);
    expect(chordDegreeAt(cfg, 8)).toBe(0);
    expect(loopBars(cfg)).toBe(16);
  });
});

describe("generateBar", () => {
  it("is deterministic for a seed and differs between seeds", () => {
    const cfg = MUSIC_PRESETS.mergeDock;
    expect(generateBar(cfg, 7, 3)).toEqual(generateBar(cfg, 7, 3));
    const a = JSON.stringify([0, 1, 2, 3].map((b) => generateBar(cfg, 7, b)));
    const b = JSON.stringify([0, 1, 2, 3].map((b2) => generateBar(cfg, 8, b2)));
    expect(a).not.toBe(b);
  });

  it("repeats exactly after one full loop", () => {
    for (const cfg of Object.values(MUSIC_PRESETS)) {
      expect(generateBar(cfg, 5, 2)).toEqual(generateBar(cfg, 5, 2 + loopBars(cfg)));
    }
  });

  it("keeps every event inside the bar and in a sane pitch range", () => {
    for (const cfg of Object.values(MUSIC_PRESETS)) {
      for (let bar = 0; bar < loopBars(cfg); bar++) {
        for (const e of generateBar(cfg, cfg.seed, bar)) {
          expect(e.step).toBeGreaterThanOrEqual(0);
          expect(e.step).toBeLessThan(16);
          expect(e.vel).toBeGreaterThan(0);
          expect(e.vel).toBeLessThanOrEqual(1);
          if (e.layer !== "drums") {
            expect(e.midi).toBeGreaterThanOrEqual(20);
            expect(e.midi).toBeLessThanOrEqual(110);
          }
        }
      }
    }
  });

  it("pad notes are the chord", () => {
    const cfg = MUSIC_PRESETS.beamBlend;
    const pad = generateBar(cfg, 1, 0).filter((e) => e.layer === "pad");
    expect(pad.map((e) => e.midi)).toEqual(chordNotes(cfg.root, cfg.mode, 0));
  });

  it("only emits layers the preset defines", () => {
    const layers = new Set(generateBar(MUSIC_PRESETS.beamBlend, 1, 0).map((e) => e.layer));
    expect(layers.has("drums")).toBe(false);
    const withDrums = new Set(generateBar(MUSIC_PRESETS.ringKeep, 1, 0).map((e) => e.layer));
    expect(withDrums.has("drums")).toBe(true);
  });

  it("has at least twenty presets and every one is distinct", () => {
    const cfgs = Object.values(MUSIC_PRESETS);
    expect(cfgs.length).toBeGreaterThanOrEqual(20);
    expect(new Set(cfgs.map((c) => c.name)).size).toBe(cfgs.length);
    expect(new Set(cfgs.map((c) => `${c.mode}/${c.bpm}/${c.root}`)).size).toBe(cfgs.length);
    for (const c of cfgs) expect(c.volume ?? 0.2).toBeLessThanOrEqual(0.25);
  });
});

describe("intensity layers", () => {
  it("is silent below the threshold and full above it", () => {
    expect(layerLevel(0.2, 0.5)).toBe(0);
    expect(layerLevel(0.5, 0.5)).toBe(0);
    expect(layerLevel(0.75, 0.5)).toBe(1);
    expect(layerLevel(0, 0)).toBe(1);
    expect(layerLevel(0.625, 0.5)).toBeCloseTo(0.5);
  });

  it("adds layers as energy rises", () => {
    const cfg = MUSIC_PRESETS.ringKeep;
    const low = activeLayers(cfg, 0);
    const high = activeLayers(cfg, 1);
    expect(low).toContain("pad");
    expect(low).not.toContain("melody");
    expect(high.length).toBeGreaterThan(low.length);
    expect(high).toContain("melody");
  });
});

describe("scheduler maths", () => {
  it("converts bpm to step length", () => {
    expect(stepSeconds(120)).toBeCloseTo(0.125);
    expect(stepSeconds(60)).toBeCloseTo(0.25);
  });

  it("returns each step exactly once, in order", () => {
    const s = new StepScheduler(120, 1);
    const a = s.advance(1, 0.5);
    const b = s.advance(1.25, 0.5);
    const all = [...a, ...b];
    expect(all.map((x) => x.step)).toEqual(all.map((_, i) => i));
    expect(all[0]?.time).toBeCloseTo(1);
    expect(all[1]?.time).toBeCloseTo(1.125);
    for (let i = 1; i < all.length; i++) expect(all[i]?.time).toBeGreaterThan(all[i - 1]?.time as number);
    expect(all[all.length - 1]?.time).toBeLessThan(1.75);
  });

  it("skips missed steps instead of bursting after a long gap", () => {
    const s = new StepScheduler(120, 0);
    s.advance(0, 0.25);
    const out = s.advance(30, 0.25);
    expect(out.length).toBeLessThanOrEqual(3);
    expect(out[0]?.time).toBeGreaterThanOrEqual(30 - 0.125);
    expect(out[0]?.step).toBeGreaterThan(200); // stayed aligned to the grid
  });

  it("swings only off-beat eighths", () => {
    expect(swingOffset(0, 0.5, 0.1)).toBe(0);
    expect(swingOffset(1, 0.5, 0.1)).toBe(0);
    expect(swingOffset(2, 0.5, 0.1)).toBeCloseTo(0.025);
    expect(swingOffset(2, 0, 0.1)).toBe(0);
    expect(swingOffset(2, 5, 0.1)).toBeCloseTo(0.05);
  });
});

describe("MusicPlayer with a fake AudioContext", () => {
  it("does nothing before the context exists (no gesture yet)", () => {
    const { host, player, counter } = setup();
    host.ctx = null;
    player.play("mergeDock");
    player.tick();
    expect(counter.osc ?? 0).toBe(0);
    expect(player.playing).toBe(true);
  });

  it("schedules ahead once the context exists", () => {
    const { player, counter } = setup();
    player.play("mergeDock");
    expect(counter.osc ?? 0).toBeGreaterThan(0);
  });

  it("schedules nothing while silent and carries on after", () => {
    const { ctx, host, player, counter } = setup();
    host.silent = true;
    player.play("mergeDock");
    player.tick();
    expect(counter.osc ?? 0).toBe(0);
    host.silent = false;
    ctx.currentTime = 10;
    player.tick();
    expect(counter.osc ?? 0).toBeGreaterThan(0);
  });

  it("does not schedule while the context is suspended", () => {
    const { ctx, player, counter } = setup();
    ctx.state = "suspended";
    player.play("mergeDock");
    expect(counter.osc ?? 0).toBe(0);
  });

  it("schedules more as the clock advances, and not twice for the same step", () => {
    const { ctx, player, counter } = setup();
    player.play("ringhop");
    player.tick();
    const first = counter.osc ?? 0;
    player.tick(); // clock has not moved
    expect(counter.osc ?? 0).toBe(first);
    ctx.currentTime = 3;
    player.tick();
    expect(counter.osc ?? 0).toBeGreaterThan(first);
  });

  it("keeps layers below the energy threshold from sounding", () => {
    const calm = setup();
    calm.player.play("ringKeep", { energy: 0 });
    calm.ctx.currentTime = 4;
    calm.player.tick();
    const loud = setup();
    loud.player.play("ringKeep", { energy: 1 });
    loud.ctx.currentTime = 4;
    loud.player.tick();
    expect((loud.counter.osc ?? 0) + (loud.counter.noise ?? 0)).toBeGreaterThan(
      (calm.counter.osc ?? 0) + (calm.counter.noise ?? 0),
    );
  });

  it("stop, duck and energy changes are safe at any time", () => {
    const { player } = setup();
    player.duck();
    player.setEnergy(0.9);
    player.play("pebbleColony");
    player.duck(0.2, 0.3, 0.5);
    player.setEnergy(0.1);
    expect(player.currentEnergy).toBeCloseTo(0.1);
    player.stop();
    expect(player.playing).toBe(false);
    player.tick();
  });
});
