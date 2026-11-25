import { describe, expect, it } from "vitest";
import { FixedStep } from "./loop";
import { Rng, hashSeed } from "./rng";
import { expandFit, fitScale } from "./scale";
import { Analytics } from "./analytics";
import { Container } from "pixi.js";
import { Scene, SceneManager } from "./scene";
import { SafeStorage, type SaveBackend } from "./storage";

describe("Rng", () => {
  it("is reproducible for the same seed", () => {
    const a = new Rng(42);
    const b = new Rng(42);
    const seqA = Array.from({ length: 5 }, () => a.next());
    const seqB = Array.from({ length: 5 }, () => b.next());
    expect(seqA).toEqual(seqB);
  });

  it("differs across seeds", () => {
    expect(new Rng(1).next()).not.toEqual(new Rng(2).next());
  });

  it("int stays inside the inclusive range", () => {
    const r = new Rng(7);
    for (let i = 0; i < 1000; i++) {
      const v = r.int(3, 5);
      expect(v).toBeGreaterThanOrEqual(3);
      expect(v).toBeLessThanOrEqual(5);
    }
  });

  it("hashSeed is stable", () => {
    expect(hashSeed("level-1")).toBe(hashSeed("level-1"));
    expect(hashSeed("level-1")).not.toBe(hashSeed("level-2"));
  });
});

describe("FixedStep", () => {
  it("runs whole steps and carries the remainder", () => {
    const fs = new FixedStep(0.1);
    let steps = 0;
    const alpha = fs.advance(0.25, () => steps++);
    expect(steps).toBe(2);
    expect(alpha).toBeCloseTo(0.5);
  });

  it("caps catch-up steps and drops the backlog", () => {
    const fs = new FixedStep(0.1, 3);
    let steps = 0;
    fs.advance(10, () => steps++);
    expect(steps).toBe(3);
    steps = 0;
    fs.advance(0, () => steps++);
    expect(steps).toBe(0);
  });
});

describe("fitScale", () => {
  it("letterboxes a wide screen", () => {
    const f = fitScale(2560, 720);
    expect(f.scale).toBe(1);
    expect(f.offsetX).toBe(640);
    expect(f.offsetY).toBe(0);
  });

  it("pillarboxes a tall screen", () => {
    const f = fitScale(640, 1000);
    expect(f.scale).toBe(0.5);
    expect(f.offsetY).toBe((1000 - 360) / 2);
  });
});

describe("expandFit", () => {
  it("widens the view on a wide phone instead of showing bars", () => {
    // 19.5:9 phone in landscape, 844x390 CSS px.
    const f = expandFit(844, 390);
    expect(f.scale).toBeCloseTo(390 / 720);
    expect(f.viewWidth).toBeCloseTo(844 / (390 / 720));
    expect(f.offsetX).toBeCloseTo(0);
    expect(f.offsetY).toBe(0);
  });

  it("caps the widening at the max aspect and centres the rest", () => {
    const f = expandFit(4000, 720);
    expect(f.viewWidth).toBeCloseTo(720 * (21 / 9));
    expect(f.offsetX).toBeCloseTo((4000 - 1680) / 2);
  });

  it("behaves like fitScale on narrower screens", () => {
    const f = expandFit(1024, 768);
    expect(f.viewWidth).toBe(1280);
    expect(f.scale).toBeCloseTo(0.8);
    expect(f.offsetY).toBeCloseTo((768 - 576) / 2);
  });
});

describe("SafeStorage", () => {
  it("falls back to memory when storage is unavailable", () => {
    const s = new SafeStorage("test", null);
    expect(s.persistent).toBe(false);
    s.set("best", 12);
    expect(s.get("best", 0)).toBe(12);
  });

  it("survives a backend that throws", () => {
    const throwing = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
      removeItem: () => {
        throw new Error("blocked");
      },
    } as unknown as Storage;
    const s = new SafeStorage("test", throwing);
    s.set("coins", 5);
    expect(s.get("coins", 0)).toBe(5);
    s.remove("coins");
    expect(s.get("coins", 0)).toBe(0);
  });

  it("returns the fallback for corrupt data", () => {
    const backend = {
      getItem: () => "{not json",
      setItem: () => {},
      removeItem: () => {},
    } as unknown as Storage;
    expect(new SafeStorage("t", backend).get("x", "fallback")).toBe("fallback");
  });
});

describe("SafeStorage robustness", () => {
  function fakeBackend(opts: { failWrites?: boolean } = {}) {
    const data = new Map<string, string>();
    const backend: SaveBackend = {
      getItem: (k) => data.get(k) ?? null,
      setItem: (k, v) => {
        if (opts.failWrites) throw new Error("quota");
        data.set(k, v);
      },
      removeItem: (k) => void data.delete(k),
    };
    return { backend, data };
  }

  it("returns the newest value even when the backend refuses the write", () => {
    const { backend, data } = fakeBackend({ failWrites: true });
    data.set("g:k", JSON.stringify(1));
    const s = new SafeStorage("g", backend);
    s.set("k", 2);
    expect(s.get("k", 0)).toBe(2);
  });

  it("ignores saved values of the wrong shape", () => {
    const { backend, data } = fakeBackend();
    const s = new SafeStorage("g", backend);
    data.set("g:obj", "null");
    data.set("g:num", "5");
    data.set("g:arr", "[]");
    expect(s.get("obj", { a: 1 })).toEqual({ a: 1 });
    expect(s.get("num", { a: 1 })).toEqual({ a: 1 });
    expect(s.get("arr", { a: 1 })).toEqual({ a: 1 });
    expect(s.get<unknown>("num", null)).toBe(5);
  });

  it("does not throw on values that cannot be serialised", () => {
    const s = new SafeStorage("g", null);
    const loop: Record<string, unknown> = {};
    loop.self = loop;
    expect(() => s.set("k", loop)).not.toThrow();
    expect(s.get("k", "fallback")).toBe("fallback");
  });

  it("keeps earlier saves when the backend is swapped, on the same object", () => {
    const s = new SafeStorage("g", null);
    s.set("muted", true);
    const { backend, data } = fakeBackend();
    s.useBackend(backend);
    expect(data.get("g:muted")).toBe("true");
    s.set("x", 1);
    expect(data.get("g:x")).toBe("1");
  });

  it("does not overwrite what the new backend already holds when swapping", () => {
    const s = new SafeStorage("g", null);
    s.set("level", 1);
    const { backend, data } = fakeBackend();
    data.set("g:level", "7");
    s.useBackend(backend);
    expect(data.get("g:level")).toBe("7");
  });
});

describe("Analytics with bad saved data", () => {
  it.each([["null"], ["{}"], ["5"], ["[]"], [JSON.stringify({ sessions: "x", levels: [] })]])("starts cleanly from %s", (raw) => {
    const data = new Map<string, string>([["g:analytics", raw]]);
    const storage = new SafeStorage("g", {
      getItem: (k) => data.get(k) ?? null,
      setItem: (k, v) => void data.set(k, v),
      removeItem: (k) => void data.delete(k),
    });
    const a = new Analytics("g", [], storage);
    a.levelStart(1);
    expect(a.getSummary().sessions).toBe(1);
    expect(a.getSummary().levels["1"]?.starts).toBe(1);
  });
});

describe("SceneManager", () => {
  class Probe extends Scene {
    log: string[] = [];
    constructor(private readonly name: string, private readonly gate?: Promise<void>) {
      super(undefined as never);
    }
    override async enter() {
      this.log.push("enter");
      await this.gate;
    }
    update() {
      this.log.push("update");
    }
    override exit() {
      this.log.push("exit");
    }
  }

  it("does not update a scene that is still entering", async () => {
    const m = new SceneManager(new Container());
    let open!: () => void;
    const a = new Probe("a", new Promise<void>((r) => (open = r)));
    const p = m.switchTo(a);
    m.update(1);
    expect(a.log).toEqual(["enter"]);
    open();
    await p;
    m.update(1);
    expect(a.log).toEqual(["enter", "update"]);
  });

  it("lets a newer switch win over one still entering", async () => {
    const m = new SceneManager(new Container());
    let open!: () => void;
    const slow = new Probe("slow", new Promise<void>((r) => (open = r)));
    const first = m.switchTo(slow);
    const fast = new Probe("fast");
    await m.switchTo(fast);
    open();
    await first;
    expect(m.active).toBe(fast);
    m.update(1);
    expect(fast.log).toContain("update");
    expect(slow.log).not.toContain("update");
  });
});
