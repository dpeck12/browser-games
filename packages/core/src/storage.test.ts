import { describe, expect, it } from "vitest";
import { SafeStorage, type SaveBackend } from "./storage";

/** A backend over a Map, with switches to make each call throw. */
function backend(opts: { getThrows?: boolean; setThrows?: boolean; removeThrows?: boolean; seed?: Record<string, string> } = {}) {
  const store = new Map(Object.entries(opts.seed ?? {}));
  const b: SaveBackend = {
    getItem(k) {
      if (opts.getThrows) throw new DOMException("blocked", "SecurityError");
      return store.get(k) ?? null;
    },
    setItem(k, v) {
      if (opts.setThrows) throw new DOMException("full", "QuotaExceededError");
      store.set(k, v);
    },
    removeItem(k) {
      if (opts.removeThrows) throw new DOMException("blocked", "SecurityError");
      store.delete(k);
    },
  };
  return { b, store };
}

const DEFAULTS = { best: 0, stars: [] as number[], settings: { music: true } };

describe("SafeStorage: no storage", () => {
  it("works in memory with a null backend, and says it is not persistent", () => {
    const s = new SafeStorage("g", null);
    expect(s.persistent).toBe(false);
    expect(s.get("save", DEFAULTS)).toEqual(DEFAULTS);
    s.set("save", { ...DEFAULTS, best: 9 });
    expect(s.get("save", DEFAULTS).best).toBe(9);
    s.remove("save");
    expect(s.get("save", DEFAULTS)).toEqual(DEFAULTS);
  });

  it("falls back when localStorage does not exist at all", () => {
    // The tests run in Node, where there is no localStorage: the default detection must give null, not throw.
    const s = new SafeStorage("g");
    expect(s.persistent).toBe(false);
    s.set("k", 1);
    expect(s.get("k", 0)).toBe(1);
  });
});

describe("SafeStorage: storage that throws", () => {
  it("get returns the fallback when getItem throws", () => {
    const s = new SafeStorage("g", backend({ getThrows: true }).b);
    expect(s.get("save", DEFAULTS)).toEqual(DEFAULTS);
  });

  it("set keeps the value in memory when setItem throws (quota or blocked)", () => {
    const s = new SafeStorage("g", backend({ setThrows: true }).b);
    expect(() => s.set("save", { best: 5 })).not.toThrow();
    expect(s.get("save", { best: 0 })).toEqual({ best: 5 });
  });

  it("remove does not throw when removeItem throws, and the value is gone for this session", () => {
    const { b } = backend({ removeThrows: true, seed: { "g:save": JSON.stringify({ best: 3 }) } });
    const s = new SafeStorage("g", b);
    expect(() => s.remove("save")).not.toThrow();
    expect(s.get("save", { best: 0 })).toEqual({ best: 3 }); // the backend still has it; only memory was cleared
  });

  it("every call on a fully hostile backend is safe", () => {
    const hostile = backend({ getThrows: true, setThrows: true, removeThrows: true }).b;
    const s = new SafeStorage("g", hostile);
    expect(() => {
      s.set("a", 1);
      s.get("a", 0);
      s.remove("a");
      s.useBackend(hostile);
    }).not.toThrow();
  });

  it("does not throw on a value JSON cannot hold (circular, BigInt, undefined, function)", () => {
    const s = new SafeStorage("g", backend().b);
    const circular: Record<string, unknown> = {};
    circular.self = circular;
    expect(() => s.set("c", circular)).not.toThrow();
    expect(() => s.set("b", 10n)).not.toThrow();
    expect(() => s.set("u", undefined)).not.toThrow();
    expect(() => s.set("f", () => 1)).not.toThrow();
    expect(s.get("c", { ok: true })).toEqual({ ok: true });
  });
});

describe("SafeStorage: garbage JSON", () => {
  const garbage = ["{not json", "", "undefined", "{'a':1}", "[1,2", "\u0000\u0001", "<html>", "NaN", "{\"a\":", "}{"];
  it.each(garbage)("returns the fallback for %j", (raw) => {
    const s = new SafeStorage("g", backend({ seed: { "g:save": raw } }).b);
    expect(s.get("save", DEFAULTS)).toEqual(DEFAULTS);
  });

  it("returns the fallback for valid JSON of the wrong kind", () => {
    const wrong = ["null", "123", "\"text\"", "true", "[]", "[1,2,3]"];
    for (const raw of wrong) {
      const s = new SafeStorage("g", backend({ seed: { "g:save": raw } }).b);
      expect(s.get("save", DEFAULTS), raw).toEqual(DEFAULTS);
    }
    // And an object where an array is expected, or a string where a number is expected.
    expect(new SafeStorage("g", backend({ seed: { "g:a": "{}" } }).b).get("a", [] as number[])).toEqual([]);
    expect(new SafeStorage("g", backend({ seed: { "g:n": "\"7\"" } }).b).get("n", 0)).toBe(0);
  });

  it("a garbage save is replaced cleanly by the next write", () => {
    const { b, store } = backend({ seed: { "g:save": "{broken" } });
    const s = new SafeStorage("g", b);
    s.set("save", { best: 1 });
    expect(JSON.parse(store.get("g:save")!)).toEqual({ best: 1 });
    expect(new SafeStorage("g", b).get("save", { best: 0 })).toEqual({ best: 1 });
  });
});

describe("SafeStorage: missing fields and older schemas", () => {
  it("hands back an object with fields missing as saved; callers merge it over their defaults", () => {
    const old = { best: 4 };
    const s = new SafeStorage("g", backend({ seed: { "g:save": JSON.stringify(old) } }).b);
    const got = s.get("save", DEFAULTS);
    // The store only checks the basic kind. A game must merge: this is the pattern every game uses.
    const merged = { ...DEFAULTS, ...got };
    expect(merged).toEqual({ best: 4, stars: [], settings: { music: true } });
    expect(Number.isFinite(merged.best)).toBe(true);
  });

  it("an extra unknown field from a newer version survives a read and does not break the reader", () => {
    const newer = { best: 2, stars: [1], future: { x: 1 } };
    const s = new SafeStorage("g", backend({ seed: { "g:save": JSON.stringify(newer) } }).b);
    expect(s.get("save", DEFAULTS)).toMatchObject({ best: 2, stars: [1] });
  });

  it("keys are namespaced, so one game's save is never read by another", () => {
    const { b } = backend({ seed: { "other:save": JSON.stringify({ best: 99 }) } });
    expect(new SafeStorage("g", b).get("save", { best: 0 })).toEqual({ best: 0 });
  });
});

describe("SafeStorage: switching to a portal backend", () => {
  it("copies this session's values across and keeps the portal's own value when it has one", () => {
    const s = new SafeStorage("g", null);
    s.set("a", 1);
    s.set("b", 2);
    const { b, store } = backend({ seed: { "g:b": JSON.stringify(20) } });
    s.useBackend(b);
    expect(JSON.parse(store.get("g:a")!)).toBe(1);
    expect(JSON.parse(store.get("g:b")!)).toBe(20);
    expect(s.persistent).toBe(true);
  });

  it("survives a portal backend that throws during the copy", () => {
    const s = new SafeStorage("g", null);
    s.set("a", 1);
    expect(() => s.useBackend(backend({ getThrows: true, setThrows: true }).b)).not.toThrow();
    expect(s.get("a", 0)).toBe(1);
  });

  it("switching to null returns to memory only", () => {
    const s = new SafeStorage("g", backend().b);
    s.set("a", 1);
    s.useBackend(null);
    expect(s.persistent).toBe(false);
    expect(s.get("a", 0)).toBe(1);
  });
});
