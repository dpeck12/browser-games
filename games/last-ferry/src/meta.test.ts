import { SafeStorage } from "@bg/core/storage";
import { describe, expect, it } from "vitest";
import { ACHIEVEMENTS, STAT, collectNote, collectionIds, createMeta, endingId, recordCrossing, shareText } from "./meta";
import { STORY } from "./sim/story";
import { replay } from "./sim/walker";

const day = (d: string) => () => new Date(`${d}T12:00:00`);
const make = (d = "2026-11-29") => createMeta(new SafeStorage("last-ferry-meta-test", null), STORY, day(d));

const SAFE = ["help-maren", "thank", "keep-token", "ilse-cabin", "burn", "truth", "play", "bail", "burn", "take-wheel", "burn", "quay"];
const LAMP_OUT = ["help-maren", "thank", "keep-token", "ilse-cabin", "blind", "truth", "play", "bail", "blind", "push", "blind", "ring"];

describe("the collection", () => {
  it("is the 8 endings and the 20 notes", () => {
    const ids = collectionIds(STORY);
    expect(ids).toHaveLength(28);
    expect(ids.filter((i) => i.startsWith("end-"))).toHaveLength(8);
    expect(ids.filter((i) => i.startsWith("note-"))).toHaveLength(20);
  });

  it("has the ten achievements of the design doc", () => {
    expect(ACHIEVEMENTS).toHaveLength(10);
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(10);
  });

  it("a note is new once, and the notes counter and achievements follow", () => {
    const meta = make();
    expect(collectNote(meta, "note-01").isNew).toBe(true);
    expect(collectNote(meta, "note-01").isNew).toBe(false);
    expect(collectNote(meta, "note-99").isNew).toBe(false);
    expect(meta.stat(STAT.notes)).toBe(1);
    for (let i = 2; i <= 10; i++) collectNote(meta, `note-${String(i).padStart(2, "0")}`);
    expect(meta.hasAchievement("notes-10")).toBe(true);
    expect(meta.hasAchievement("notes-20")).toBe(false);
  });
});

describe("recording a crossing", () => {
  it("unlocks the ending, counts the crossing and scores it", () => {
    const meta = make();
    const r = recordCrossing(meta, STORY, replay(STORY, SAFE));
    expect(r.newEnding).toBe(true);
    expect(r.endingTitle).toBe("Safe Harbour");
    expect(r.endingsFound).toBe(1);
    expect(meta.has(endingId("safe-harbour"))).toBe(true);
    expect(meta.stat(STAT.crossings)).toBe(1);
    expect(meta.hasAchievement("endings-1")).toBe(true);
    expect(r.lines.some((l) => l.includes("First landing"))).toBe(true);
    expect(meta.streak().count).toBe(1);
    expect(r.score).toBeGreaterThan(500);
    expect(meta.best()).toBe(r.score);
  });

  it("the same ending again is not new", () => {
    const meta = make();
    recordCrossing(meta, STORY, replay(STORY, SAFE));
    const r = recordCrossing(meta, STORY, replay(STORY, SAFE));
    expect(r.newEnding).toBe(false);
    expect(r.endingsFound).toBe(1);
    expect(meta.stat(STAT.crossings)).toBe(2);
  });

  it("tracks oil burned, quick choices and the highest trust", () => {
    const meta = make();
    recordCrossing(meta, STORY, replay(STORY, SAFE));
    expect(meta.stat(STAT.oilSpent)).toBe(3);
    expect(meta.stat(STAT.rushChoices)).toBe(3);
    expect(meta.stat(STAT.trustMax)).toBeGreaterThanOrEqual(3);
  });

  it("the daily counts once: the second attempt keeps the best and no second streak day", () => {
    const meta = make();
    const first = recordCrossing(meta, STORY, { ...replay(STORY, SAFE), daily: true });
    expect(first.firstDaily).toBe(true);
    expect(meta.stat(STAT.dailies)).toBe(1);
    const second = recordCrossing(meta, STORY, { ...replay(STORY, LAMP_OUT), daily: true });
    expect(second.firstDaily).toBe(false);
    expect(second.dailyBest).toBe(first.score);
    expect(meta.stat(STAT.dailies)).toBe(1);
    expect(meta.streak().count).toBe(1);
    expect(meta.daily().done).toBe(true);
  });

  it("refuses an unfinished crossing", () => {
    expect(() => recordCrossing(make(), STORY, replay(STORY, SAFE.slice(0, 3)))).toThrow();
  });

  it("the daily reward pays once a day", () => {
    const meta = make();
    expect(meta.claimReward()).not.toBeNull();
    expect(meta.claimReward()).toBeNull();
  });
});

describe("sharing", () => {
  it("gives plain text with the ending number only, never which ending", () => {
    const meta = make();
    const r = recordCrossing(meta, STORY, replay(STORY, SAFE));
    const text = shareText(meta, r, 8);
    expect(text).toContain("The Last Ferry");
    expect(text).toContain("Ending 1 of 8");
    expect(text).not.toMatch(/Safe Harbour|http/i);
  });
});
