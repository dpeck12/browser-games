import { describe, expect, it } from "vitest";
import { MusicPlayer, type MusicHost } from "./music";
import { MusicBed } from "./music-bed";

function bed(preset: "ringhop" | "ringKeep" | "beamBlend" | "pebbleColony" = "ringhop", energy?: number) {
  // No AudioContext (no gesture yet): the player still tracks what is wanted, so the bed's edges can be checked.
  const host: MusicHost = { context: () => null, output: () => null, silent: false };
  const player = new MusicPlayer(host, { startTimer: () => () => undefined });
  return { player, bed: new MusicBed(player, preset, energy) };
}

describe("MusicBed", () => {
  it("starts its preset when play begins and stops when it ends", () => {
    const { player, bed: b } = bed("ringKeep");
    expect(player.playing).toBe(false);
    b.update(true);
    expect(player.playing).toBe(true);
    expect(b.wanted).toBe(true);
    b.update(false);
    expect(player.playing).toBe(false);
    expect(b.wanted).toBe(false);
  });

  it("acts only on the edge: calling every frame does not restart the music", () => {
    const { player, bed: b } = bed("beamBlend");
    b.update(true);
    const first = player.current;
    for (let i = 0; i < 30; i++) b.update(true);
    expect(player.current).toBe(first);
    b.update(false);
    for (let i = 0; i < 30; i++) b.update(false);
    expect(player.playing).toBe(false);
  });

  it("plays the preset it was given, and can resume after a pause", () => {
    const { player, bed: b } = bed("pebbleColony");
    b.update(true);
    expect(player.current?.name).toBe("pebble-colony");
    b.update(false);
    b.update(true);
    expect(player.playing).toBe(true);
  });

  it("passes a starting energy through", () => {
    const { player, bed: b } = bed("ringhop", 0.8);
    b.update(true);
    expect(player.currentEnergy).toBeCloseTo(0.8, 5);
  });

  it("does nothing while it was never in play", () => {
    const { player, bed: b } = bed();
    b.update(false);
    expect(player.playing).toBe(false);
  });
});
