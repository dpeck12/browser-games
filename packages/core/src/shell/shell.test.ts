import { describe, expect, it, vi } from "vitest";
import { Countdown } from "./countdown";
import { hubView } from "./hub";
import { TextReveal } from "./reveal";
import { sessionSummary, type MetaView } from "./session";
import { GAME_SHELLS, REQUIRED_FEATURES, SHELLS, missingFeatures, validateChoices, type GameShellChoice } from "./spec";
import { TextShell, type TextScene } from "./text-shell";

describe("shell registry", () => {
  it("offers at least three shells besides the classic one", () => {
    expect(Object.keys(SHELLS).filter((k) => k !== "classic").length).toBeGreaterThanOrEqual(3);
  });

  it("keeps every shared part in every shell", () => {
    for (const s of Object.values(SHELLS)) {
      expect(missingFeatures(s), s.kind).toEqual([]);
      for (const f of REQUIRED_FEATURES) expect(s.features).toContain(f);
    }
  });

  it("gives each shell a title screen or says why it has none", () => {
    // The instant shell is the one without a title menu, on purpose.
    for (const s of Object.values(SHELLS)) {
      if (s.kind !== "instant") expect(s.screens).toContain("title");
      expect(s.screens).toContain("pause");
    }
  });

  it("assigns a consistent shell to the five new games", () => {
    expect(validateChoices(GAME_SHELLS)).toEqual([]);
    expect(GAME_SHELLS.map((g) => g.game).sort()).toEqual(["brass-oracle", "cinderdeck", "hearthwick", "last-ferry", "letterfall"]);
  });

  it("only lets the DOM shell declare orientation any", () => {
    for (const s of Object.values(SHELLS)) {
      if (s.renderer === "pixi") expect(s.orientations).not.toContain("any");
    }
  });

  it("reports an unsupported orientation, a duplicate and a missing reason", () => {
    const bad: GameShellChoice[] = [
      { game: "a", shell: "hub", orientation: "any", reason: "a reason that is long enough" },
      { game: "a", shell: "text", orientation: "any", reason: "short" },
    ];
    const problems = validateChoices(bad);
    expect(problems.some((p) => p.includes("not supported"))).toBe(true);
    expect(problems.some((p) => p.includes("listed twice"))).toBe(true);
    expect(problems.some((p) => p.includes("no reason"))).toBe(true);
  });
});

describe("TextReveal", () => {
  it("types at the given rate and finishes", () => {
    const r = new TextReveal("abcdefghij", { cps: 10 });
    r.advance(0.5);
    expect(r.visible()).toBe("abcde");
    expect(r.done).toBe(false);
    r.advance(0.5);
    expect(r.done).toBe(true);
    expect(r.visible()).toBe("abcdefghij");
  });

  it("keeps fractions between frames", () => {
    const r = new TextReveal("abcdef", { cps: 10 });
    for (let i = 0; i < 5; i++) r.advance(0.05); // 0.25 s = 2.5 chars
    expect(r.visible()).toBe("ab");
    r.advance(0.05);
    expect(r.visible()).toBe("abc");
  });

  it("skips to the end once, and reports whether it did anything", () => {
    const r = new TextReveal("hello");
    expect(r.skip()).toBe(true);
    expect(r.visible()).toBe("hello");
    expect(r.skip()).toBe(false);
  });

  it("does not advance while paused or on a bad step", () => {
    const r = new TextReveal("hello", { cps: 100 });
    r.pause();
    r.advance(1);
    expect(r.visible()).toBe("");
    r.resume();
    r.advance(-1);
    r.advance(Number.NaN);
    expect(r.visible()).toBe("");
    r.advance(0.02);
    expect(r.visible()).toBe("he");
  });

  it("never cuts a character in half", () => {
    const r = new TextReveal("a😀é", { cps: 1 });
    r.advance(2);
    expect(r.visible()).toBe("a😀");
  });

  it("shows everything at once when instant", () => {
    const r = new TextReveal("quick", { instant: true });
    expect(r.done).toBe(true);
    expect(r.visible()).toBe("quick");
    expect(r.remainingSeconds()).toBe(0);
  });
});

describe("Countdown", () => {
  it("counts down, warns, and expires exactly once", () => {
    const onExpire = vi.fn();
    const c = new Countdown({ seconds: 8, warnAt: 3, onExpire });
    expect(c.stage).toBe("normal");
    c.tick(5);
    expect(c.stage).toBe("warn");
    expect(c.fraction).toBeCloseTo(3 / 8);
    c.tick(3);
    c.tick(3);
    expect(c.stage).toBe("expired");
    expect(onExpire).toHaveBeenCalledTimes(1);
  });

  it("does not count while paused", () => {
    const c = new Countdown({ seconds: 5 });
    c.pause();
    c.tick(10);
    expect(c.remaining).toBe(5);
    c.resume();
    c.tick(2);
    expect(c.remaining).toBe(3);
  });

  it("never expires when disabled, and reports a full bar", () => {
    const onExpire = vi.fn();
    const c = new Countdown({ seconds: 5, enabled: false, onExpire });
    c.tick(100);
    expect(onExpire).not.toHaveBeenCalled();
    expect(c.fraction).toBe(1);
    expect(c.stage).toBe("off");
  });

  it("stops without expiring when the player answers", () => {
    const onExpire = vi.fn();
    const c = new Countdown({ seconds: 5, onExpire });
    c.tick(1);
    c.stop();
    c.tick(10);
    expect(onExpire).not.toHaveBeenCalled();
  });
});

const scene = (over: Partial<TextScene> = {}): TextScene => ({
  id: "s1",
  text: "abcd",
  choices: [
    { id: "ask", label: "Ask" },
    { id: "coat", label: "Offer coat" },
    { id: "quiet", label: "Say nothing" },
  ],
  ...over,
});

describe("TextShell", () => {
  it("completes the text first when a choice is made while typing, and does not count it", () => {
    const onChoose = vi.fn();
    const s = new TextShell({ cps: 2, onChoose });
    s.showScene(scene());
    expect(s.choose(0)).toBe(false);
    expect(onChoose).not.toHaveBeenCalled();
    expect(s.snapshot().revealDone).toBe(true);
    expect(s.choose(0)).toBe(true);
    expect(onChoose).toHaveBeenCalledWith("s1", "ask", "tap");
  });

  it("takes a choice once and locks until the next scene", () => {
    const onChoose = vi.fn();
    const s = new TextShell({ instant: true, onChoose });
    s.showScene(scene());
    expect(s.choose(1)).toBe(true);
    expect(s.choose(0)).toBe(false);
    expect(s.snapshot().locked).toBe(true);
    expect(onChoose).toHaveBeenCalledTimes(1);
    s.showScene(scene({ id: "s2" }));
    expect(s.choose(0)).toBe(true);
    expect(onChoose).toHaveBeenCalledTimes(2);
  });

  it("ignores a disabled choice and an index out of range", () => {
    const s = new TextShell({ instant: true });
    s.showScene(scene({ choices: [{ id: "a", label: "A", disabled: true }, { id: "b", label: "B" }] }));
    expect(s.choose(0)).toBe(false);
    expect(s.choose(5)).toBe(false);
    expect(s.choose(1)).toBe(true);
  });

  it("needs a second activation for a destructive choice, and disarms after the window", () => {
    const onChoose = vi.fn();
    const s = new TextShell({ instant: true, confirmWindow: 1.5, onChoose });
    s.showScene(scene({ choices: [{ id: "give", label: "Hand over", destructive: true }, { id: "no", label: "Refuse" }] }));
    expect(s.choose(0)).toBe(false);
    expect(s.snapshot().choices[0]?.armed).toBe(true);
    s.tick(2);
    expect(s.snapshot().choices[0]?.armed).toBe(false);
    expect(s.choose(0)).toBe(false);
    expect(s.choose(0)).toBe(true);
    expect(onChoose).toHaveBeenCalledWith("s1", "give", "tap");
  });

  it("starts the clock when the text is complete and takes the default choice on timeout", () => {
    const onChoose = vi.fn();
    const s = new TextShell({ cps: 4, onChoose });
    s.showScene(scene({ timedSeconds: 8, defaultChoiceId: "quiet" }));
    expect(s.snapshot().timer).toBeNull();
    s.tick(1); // text complete (4 chars at 4 cps)
    expect(s.snapshot().timer?.remaining).toBe(8);
    s.tick(7.9);
    expect(onChoose).not.toHaveBeenCalled();
    s.tick(0.2);
    expect(onChoose).toHaveBeenCalledWith("s1", "quiet", "timeout");
    s.tick(10);
    expect(onChoose).toHaveBeenCalledTimes(1);
  });

  it("falls back to the last enabled choice when there is no default", () => {
    const onChoose = vi.fn();
    const s = new TextShell({ instant: true, onChoose });
    s.showScene(scene({ timedSeconds: 1, choices: [{ id: "a", label: "A" }, { id: "b", label: "B" }, { id: "c", label: "C", disabled: true }] }));
    s.tick(2);
    expect(onChoose).toHaveBeenCalledWith("s1", "b", "timeout");
  });

  it("does not run the clock while paused", () => {
    const onChoose = vi.fn();
    const s = new TextShell({ instant: true, onChoose });
    s.showScene(scene({ timedSeconds: 3 }));
    s.pause();
    s.tick(100);
    expect(onChoose).not.toHaveBeenCalled();
    expect(s.choose(0)).toBe(false);
    s.resume();
    s.tick(2);
    expect(onChoose).not.toHaveBeenCalled();
    s.tick(1.5);
    expect(onChoose).toHaveBeenCalledTimes(1);
  });

  it("turns timed scenes into untimed ones when the player switches the timer off", () => {
    const onChoose = vi.fn();
    const s = new TextShell({ instant: true, timed: false, onChoose });
    s.showScene(scene({ timedSeconds: 1 }));
    s.tick(100);
    expect(onChoose).not.toHaveBeenCalled();
    expect(s.snapshot().timer).toBeNull();
  });

  it("does not take a timeout after the player has chosen", () => {
    const onChoose = vi.fn();
    const s = new TextShell({ instant: true, onChoose });
    s.showScene(scene({ timedSeconds: 2 }));
    s.tick(1.9);
    s.choose(0);
    s.tick(5);
    expect(onChoose).toHaveBeenCalledTimes(1);
    expect(onChoose).toHaveBeenCalledWith("s1", "ask", "tap");
  });

  it("maps keys 1 to 9 to choices and Enter to completing the text", () => {
    const onChoose = vi.fn();
    const s = new TextShell({ cps: 1, onChoose });
    s.showScene(scene());
    expect(s.pressKey("Enter")).toBe(true);
    expect(s.snapshot().revealDone).toBe(true);
    expect(s.pressKey("Enter")).toBe(false);
    expect(s.pressKey("0")).toBe(false);
    expect(s.pressKey("9")).toBe(false);
    expect(s.pressKey("2")).toBe(true);
    expect(onChoose).toHaveBeenCalledWith("s1", "coat", "key");
    expect(s.pressKey("1")).toBe(false);
  });

  it("only shows choices as active when the text is complete and the shell is neither locked nor paused", () => {
    const s = new TextShell({ cps: 1 });
    s.showScene(scene());
    expect(s.snapshot().choicesActive).toBe(false);
    s.pressKey("Enter");
    expect(s.snapshot().choicesActive).toBe(true);
    s.pause();
    expect(s.snapshot().choicesActive).toBe(false);
  });
});

describe("sessionSummary", () => {
  const view = (streak: ReturnType<MetaView["streak"]>, daily: ReturnType<MetaView["daily"]>): MetaView => ({ streak: () => streak, daily: () => daily });

  it("invites a new player to start a streak and leads with the daily", () => {
    const s = sessionSummary(view({ count: 0, grace: 0, status: "none" }, { done: false, best: 0 }), { dailyName: "board" });
    expect(s.streakLine).toBe("Play today to start a streak");
    expect(s.dailyLine).toBe("Today's board is open");
    expect(s.primary).toBe("daily");
  });

  it("is honest when a streak is at risk, protected or played today", () => {
    expect(sessionSummary(view({ count: 3, grace: 0, status: "at-risk" }, { done: false, best: 0 })).streakLine).toBe("Streak: 3 days. Play today to keep it");
    expect(sessionSummary(view({ count: 8, grace: 2, status: "protected" }, { done: false, best: 0 })).streakLine).toBe("Streak: 8 days. A grace day is holding it (2 left)");
    expect(sessionSummary(view({ count: 1, grace: 0, status: "played-today" }, { done: true, best: 0 })).streakLine).toBe("Streak: 1 day");
  });

  it("does not shame a broken streak", () => {
    expect(sessionSummary(view({ count: 0, grace: 0, status: "broken" }, { done: false, best: 0 })).streakLine).toBe("Play today to start a streak");
  });

  it("shows the best on a finished daily, unless asked not to, and leads with a normal round", () => {
    const done = view({ count: 2, grace: 0, status: "played-today" }, { done: true, best: 412 });
    expect(sessionSummary(done, { dailyName: "quiz" }).dailyLine).toBe("Today's quiz is done. Best 412");
    expect(sessionSummary(done, { dailyName: "quiz", showBest: false }).dailyLine).toBe("Today's quiz is done");
    expect(sessionSummary(done).primary).toBe("play");
  });
});

describe("hubView", () => {
  const nodes = [
    { id: "1", group: "well" },
    { id: "2", group: "well" },
    { id: "3", group: "bakery" },
    { id: "4", group: "bakery" },
  ];

  it("opens only the first node on a new save", () => {
    const v = hubView(nodes, {});
    expect(v.nodes.map((n) => n.state)).toEqual(["open", "locked", "locked", "locked"]);
    expect(v.next).toBe("1");
    expect(v.fraction).toBe(0);
  });

  it("opens the next node once the one before has a star, and counts stars", () => {
    const v = hubView(nodes, { "1": 3, "2": 1 });
    expect(v.nodes.map((n) => n.state)).toEqual(["done", "done", "open", "locked"]);
    expect(v.nodes[0]?.stars).toBe(3);
    expect(v.next).toBe("3");
    expect(v.doneCount).toBe(2);
    expect(v.fraction).toBe(0.5);
  });

  it("reports group progress in map order", () => {
    const v = hubView(nodes, { "1": 1, "2": 2 });
    expect(v.groups).toEqual([
      { group: "well", done: 2, total: 2, complete: true },
      { group: "bakery", done: 0, total: 2, complete: false },
    ]);
  });

  it("clamps bad star values and ignores unknown ids", () => {
    const v = hubView(nodes, { "1": 99, "2": -4, "3": Number.NaN, nope: 3 });
    expect(v.nodes[0]?.stars).toBe(3);
    expect(v.nodes[1]?.stars).toBe(0);
    expect(v.nodes[2]?.stars).toBe(0);
  });

  it("finishes with no next node", () => {
    const v = hubView(nodes, { "1": 1, "2": 1, "3": 1, "4": 1 });
    expect(v.next).toBeNull();
    expect(v.fraction).toBe(1);
  });

  it("can open every node from the start", () => {
    const v = hubView(nodes, {}, { openAll: true });
    expect(v.nodes.every((n) => n.state === "open")).toBe(true);
  });

  it("handles an empty map", () => {
    const v = hubView([], {});
    expect(v.next).toBeNull();
    expect(v.fraction).toBe(0);
  });
});
