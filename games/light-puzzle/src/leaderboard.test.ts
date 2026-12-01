import { describe, expect, it } from "vitest";
import { playgamaBridgeConfig } from "../../../vite.shared";
import { ROWS, ownLine, rowLabels, stateFor, statusText } from "./leaderboard";
import { LEADERBOARD_ID, PLAYGAMA_PUBLIC_TOKEN } from "./leaderboard-id";

describe("leaderboard list states", () => {
  it("null (no answer) is an error; an empty list is its own state; rows are capped", () => {
    expect(stateFor(null)).toEqual({ kind: "error" });
    expect(stateFor([])).toEqual({ kind: "empty" });
    const many = Array.from({ length: ROWS + 5 }, (_, i) => ({ rank: i + 1, name: `P${i}`, score: 100 - i }));
    const s = stateFor(many);
    expect(s.kind).toBe("rows");
    if (s.kind === "rows") expect(s.rows).toHaveLength(ROWS);
  });

  it("each state without rows has a message the player can read, and rows have none", () => {
    expect(statusText({ kind: "loading" })).toBe("Loading…");
    expect(statusText({ kind: "empty" })).toContain("No scores yet");
    expect(statusText({ kind: "error" })).toContain("unavailable");
    expect(statusText({ kind: "rows", rows: [{ rank: 1, name: "A", score: 1 }] })).toBe("");
  });

  it("formats a row as rank and name on the left, stars on the right, and the own line from the save", () => {
    expect(rowLabels({ rank: 3, name: "Ann", score: 77 })).toEqual({ left: "3.  Ann", right: "77" });
    expect(ownLine(0)).toBe("You: 0 stars");
    expect(ownLine(1)).toBe("You: 1 star");
    expect(ownLine(37)).toBe("You: 37 stars");
  });
});

describe("Playgama build config for the leaderboard", () => {
  it("is an empty object when no leaderboard is configured, so other games' builds are unchanged", () => {
    expect(playgamaBridgeConfig()).toBe("{}\n");
    expect(playgamaBridgeConfig({})).toBe("{}\n");
  });

  it("turns on the SaaS leaderboard for playgama with the same id the game code sends", () => {
    const json = JSON.parse(playgamaBridgeConfig({ leaderboard: { publicToken: PLAYGAMA_PUBLIC_TOKEN, id: LEADERBOARD_ID } })) as {
      saas: { publicToken: string; leaderboards: { platforms: string[] } };
      leaderboards: { id: string }[];
    };
    expect(json.saas.publicToken).toBe("cmx4k05r103xrrl0hyzc85pvj");
    expect(json.saas.leaderboards.platforms).toContain("playgama");
    expect(json.leaderboards).toEqual([{ id: "total_stars" }]);
  });
});
