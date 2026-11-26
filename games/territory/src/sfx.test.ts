import { SOUNDS } from "@bg/core";
import { RunBreaks } from "@bg/portal";
import { describe, expect, it, vi } from "vitest";
import { BUTTON_SIZE, clock, hudButtons, inRect, pressGoesToWorld } from "./hud";
import { SFX } from "./sfx";
import { RULES, World, type MapDef, type WorldEvent } from "./sim/world";

describe("Isle Rivals sfx", () => {
  it("has every cue the ticket lists, none louder than the core sounds", () => {
    for (const k of ["send", "arrive", "capture", "lost", "win", "lose", "select"]) expect(SFX).toHaveProperty(k);
    const loudest = Math.max(...Object.values(SOUNDS).map((s) => s.volume ?? 1));
    for (const [name, s] of Object.entries(SFX)) {
      expect(s.volume, name).toBeGreaterThan(0);
      expect(s.volume, name).toBeLessThanOrEqual(loudest);
      expect(s.duration, name).toBeGreaterThan(0);
    }
  });
});

describe("HUD buttons (#166)", () => {
  it("pause and mute are 88 px, on screen, and do not overlap", () => {
    expect(BUTTON_SIZE).toBe(88);
    for (const w of [1280, 1600, 2000]) {
      const { pause, mute } = hudButtons(w);
      for (const r of [pause, mute]) {
        expect(r.w).toBe(88);
        expect(r.h).toBe(88);
        expect(r.x).toBeGreaterThanOrEqual(0);
        expect(r.x + r.w).toBeLessThanOrEqual(w);
      }
      expect(mute.x + mute.w).toBeLessThan(pause.x);
    }
  });

  it("a press on mute or pause never reaches the world", () => {
    const { pause, mute } = hudButtons(1280);
    const onMute = { x: mute.x + 10, y: mute.y + 10 };
    const onPause = { x: pause.x + 10, y: pause.y + 10 };
    expect(pressGoesToWorld(true, inRect(pause, onMute), inRect(mute, onMute))).toBe(false);
    expect(pressGoesToWorld(true, inRect(pause, onPause), inRect(mute, onPause))).toBe(false);
    expect(pressGoesToWorld(true, false, false)).toBe(true);
    expect(pressGoesToWorld(false, false, false)).toBe(false);
  });

  it("clock reads the named time limit", () => {
    expect(RULES.timeLimitS).toBe(240);
    expect(clock(RULES.timeLimitS, 0)).toBe("4:00");
    expect(clock(RULES.timeLimitS, 0.5)).toBe("4:00");
    expect(clock(RULES.timeLimitS, 61)).toBe("2:59");
    expect(clock(RULES.timeLimitS, 999)).toBe("0:00");
  });
});

describe("world events", () => {
  const map: MapDef = {
    id: "e",
    name: "e",
    towns: [
      { x: 0, y: 0, owner: 0, troops: 20, size: 1 },
      { x: 150, y: 0, owner: 1, troops: 5, size: 1 },
      { x: 300, y: 0, owner: 1, troops: 40, size: 1 },
    ],
    bridges: [
      [0, 1],
      [1, 2],
    ],
  };

  it("reports a send, then an arrival that captures", () => {
    const w = new World(map);
    const events: WorldEvent[] = [];
    w.onEvent = (e) => events.push(e);
    expect(w.send(0, 0, 1, 1)).toBe(true);
    expect(events).toEqual([{ type: "send", owner: 0, from: 0, to: 1, troops: 20 }]);
    for (let i = 0; i < 60 && events.length < 2; i++) w.step(1 / 30);
    expect(events[1]).toEqual({ type: "arrive", owner: 0, town: 1, captured: true, prevOwner: 1 });
  });

  it("reports a failed attack as an arrival without capture", () => {
    const w = new World(map);
    const events: WorldEvent[] = [];
    w.onEvent = (e) => events.push(e);
    w.send(0, 0, 1, 0.1); // 2 troops into 5
    for (let i = 0; i < 60 && events.length < 2; i++) w.step(1 / 30);
    expect(events[1]).toMatchObject({ type: "arrive", captured: false, prevOwner: 1 });
    expect(w.towns[1]!.owner).toBe(1);
  });

  it("reports the rival taking your town (island lost)", () => {
    const w = new World(map);
    const events: WorldEvent[] = [];
    w.onEvent = (e) => events.push(e);
    w.towns[0]!.troops = 1;
    w.send(1, 1, 0, 1);
    for (let i = 0; i < 60 && events.length < 2; i++) w.step(1 / 30);
    expect(events[1]).toEqual({ type: "arrive", owner: 1, town: 0, captured: true, prevOwner: 0 });
  });
});

describe("ad breaks between matches (#172)", () => {
  it("never before the first match, every second match after", async () => {
    const commercialBreak = vi.fn(async () => true);
    let now = 0;
    const b = new RunBreaks({ commercialBreak }, 2, 0, () => now++);
    expect(await b.beforeNextRun()).toBe(false);
    b.runEnded();
    expect(await b.beforeNextRun()).toBe(false);
    b.runEnded();
    expect(await b.beforeNextRun()).toBe(true);
    expect(commercialBreak).toHaveBeenCalledTimes(1);
    b.runEnded();
    expect(await b.beforeNextRun()).toBe(false);
  });
});
