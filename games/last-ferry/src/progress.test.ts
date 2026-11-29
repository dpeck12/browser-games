import { SafeStorage } from "@bg/core/storage";
import { describe, expect, it } from "vitest";
import {
  MAX_BANKED_OIL,
  ProgressStore,
  allChoiceIds,
  bankOil,
  freshProgress,
  markSeen,
  roadsNotTaken,
  sanitiseProgress,
  takeBankedOil,
} from "./progress";
import { STORY, newCrossing } from "./sim/story";

const memory = (): SafeStorage => new SafeStorage("last-ferry-test", null);

describe("progress", () => {
  it("starts fresh from nothing, junk or another version", () => {
    for (const raw of [null, undefined, "x", 5, [], {}, { v: 2, seen: ["a"] }]) expect(sanitiseProgress(raw)).toEqual(freshProgress());
  });

  it("keeps good values and clamps bad ones", () => {
    const p = sanitiseProgress({ v: 1, seen: ["dock:silent", "dock:silent", 7], oilBanked: 9, hints: ["lamp"], settings: { textScale: 1.25, timed: false, instantText: true, reduceMotion: "yes" } });
    expect(p.seen).toEqual(["dock:silent"]);
    expect(p.oilBanked).toBe(MAX_BANKED_OIL);
    expect(p.hints).toEqual(["lamp"]);
    expect(p.settings).toEqual({ textScale: 1.25, timed: false, instantText: true, reduceMotion: false });
    expect(sanitiseProgress({ v: 1, oilBanked: -3, settings: { textScale: 3 } }).oilBanked).toBe(0);
    expect(sanitiseProgress({ v: 1, settings: { textScale: 3 } }).settings.textScale).toBe(1);
  });

  it("takes the system reduced-motion setting as the default", () => {
    expect(freshProgress(true).settings.reduceMotion).toBe(true);
  });

  it("counts roads not taken, ignoring ids the story no longer has", () => {
    const total = allChoiceIds(STORY).length;
    const p = freshProgress();
    expect(roadsNotTaken(STORY, p)).toEqual({ left: total, total });
    expect(markSeen(p, "dock:silent")).toBe(true);
    expect(markSeen(p, "dock:silent")).toBe(false);
    p.seen.push("old:gone");
    expect(roadsNotTaken(STORY, p)).toEqual({ left: total - 1, total });
  });

  it("banks daily oil up to 2 and hands it all over at the start of a crossing", () => {
    const p = freshProgress();
    bankOil(p);
    bankOil(p);
    bankOil(p);
    expect(p.oilBanked).toBe(2);
    expect(takeBankedOil(p)).toBe(2);
    expect(p.oilBanked).toBe(0);
  });

  it("saves and loads settings and a crossing, and drops a bad crossing", () => {
    const storage = memory();
    const a = new ProgressStore(storage);
    a.progress.settings.textScale = 1.5;
    markSeen(a.progress, "dock:silent");
    a.save();
    a.saveCrossing(newCrossing(STORY));
    const b = new ProgressStore(storage);
    expect(b.progress.settings.textScale).toBe(1.5);
    expect(b.progress.seen).toEqual(["dock:silent"]);
    expect(b.loadCrossing(STORY)?.scene).toBe("dock");
    storage.set("crossing", { v: 1, scene: "nowhere" });
    expect(b.loadCrossing(STORY)).toBeNull();
    expect(storage.get<unknown>("crossing", null)).toBeNull();
  });

  it("shows each hint once", () => {
    const s = new ProgressStore(memory());
    expect(s.showHint("lamp")).toBe(true);
    expect(s.showHint("lamp")).toBe(false);
  });

  it("works with storage blocked: nothing is kept, nothing throws", () => {
    const blocked = new SafeStorage("x", { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); }, removeItem: () => { throw new Error("blocked"); } });
    const s = new ProgressStore(blocked);
    expect(() => {
      s.save();
      s.saveCrossing(newCrossing(STORY));
      s.clearCrossing();
    }).not.toThrow();
    expect(s.progress).toEqual(freshProgress());
  });
});
