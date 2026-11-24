import { describe, expect, it } from "vitest";
import { Analytics, type GameEvent } from "./analytics";
import { GameAudio, SOUNDS, varyPitch } from "./audio";
import { HitStop, Shake, Tween, ease } from "./juice";
import { SafeStorage } from "./storage";

describe("Analytics", () => {
  it("counts the per-level funnel and persists it across sessions", () => {
    const storage = new SafeStorage("t", null);
    const a = new Analytics("test", [], storage);
    a.levelStart(1);
    a.levelFail(1);
    a.levelStart(1);
    a.levelComplete(1);
    a.levelStart(2);
    const b = new Analytics("test", [], storage);
    const s = b.getSummary();
    expect(s.sessions).toBe(2);
    expect(s.levels["1"]).toMatchObject({ starts: 2, completes: 1, fails: 1 });
    expect(b.funnel().map((r) => [r.level, r.clearRate])).toEqual([
      ["1", "50%"],
      ["2", "0%"],
    ]);
  });

  it("sends events to sinks and survives a sink that throws", () => {
    const seen: GameEvent[] = [];
    const a = new Analytics("test", [
      { send: () => { throw new Error("boom"); } },
      { send: (e) => seen.push(e) },
    ]);
    a.levelStart(3, { attempt: 1 });
    expect(seen.map((e) => e.name)).toEqual(["session_start", "level_start"]);
    expect(seen[1]!.props).toEqual({ level: "3", attempt: 1 });
  });
});

describe("GameAudio", () => {
  it("is a silent no-op without Web Audio and saves the mute choice", () => {
    const storage = new SafeStorage("t", null);
    const audio = new GameAudio(storage);
    expect(() => audio.play("hit")).not.toThrow();
    expect(() => audio.setLoop("wind", "sine", 200, 0.3)).not.toThrow();
    audio.toggleMute();
    expect(new GameAudio(storage).muted).toBe(true);
  });

  it("is silent during ads and when the portal mutes", () => {
    const audio = new GameAudio();
    expect(audio.silent).toBe(false);
    audio.setAdPlaying(true);
    expect(audio.silent).toBe(true);
    audio.setAdPlaying(false);
    audio.setPortalMuted(true);
    expect(audio.silent).toBe(true);
  });

  it("presets slide to a valid pitch", () => {
    for (const s of Object.values(SOUNDS)) expect(s.to).toBeGreaterThan(0);
    expect(varyPitch(100, 0.1, () => 1)).toBeCloseTo(110);
    expect(varyPitch(100, 0.1, () => 0)).toBeCloseTo(90);
  });
});

describe("juice", () => {
  it("easings start at 0 and end at 1", () => {
    for (const f of Object.values(ease)) {
      expect(f(0)).toBeCloseTo(0);
      expect(f(1)).toBeCloseTo(1);
    }
  });

  it("tween reaches its end and calls onDone once", () => {
    let v = -1;
    let done = 0;
    const t = new Tween(0.5, (x) => (v = x), ease.linear, () => done++);
    t.update(0.25);
    expect(v).toBeCloseTo(0.5);
    t.update(1);
    t.update(1);
    expect(v).toBe(1);
    expect(done).toBe(1);
  });

  it("shake decays to rest and can be turned off", () => {
    const s = new Shake();
    s.add(1);
    s.update(0.05);
    expect(Math.abs(s.offsetX) + Math.abs(s.offsetY)).toBeGreaterThan(0);
    for (let i = 0; i < 100; i++) s.update(0.016);
    expect(s.trauma).toBe(0);
    expect(s.offsetX).toBeCloseTo(0);

    const off = new Shake(18, 0.04, 1.6, 0);
    off.add(1);
    off.update(0.05);
    expect(off.offsetX).toBeCloseTo(0);
  });

  it("hit stop freezes for its duration then resumes", () => {
    const h = new HitStop();
    h.trigger(0.05);
    expect(h.scale(0.016)).toBe(0);
    expect(h.scale(0.016)).toBe(0);
    expect(h.scale(0.016)).toBe(0);
    expect(h.scale(0.016)).toBe(0);
    expect(h.scale(0.016)).toBe(1);
  });
});
