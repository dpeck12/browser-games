// Run with: node --test scripts/portal-checks/orientation-config.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { compare, configuredOrientation } from "./orientation-config.mjs";

test("reads a plain orientation value", () => {
  assert.equal(configuredOrientation('new Game({ id: "x", orientation: "landscape" })', "gamepix"), "landscape");
});

test("reads the per-portal form", () => {
  const src = 'new Game({ orientation: import.meta.env.VITE_PORTAL === "gamepix" ? "any" : "landscape" })';
  assert.equal(configuredOrientation(src, "gamepix"), "any");
  assert.equal(configuredOrientation(src, "itch"), "landscape");
});

test("reads Merge Dock's layout-mode form: landscape unless the build default is portrait or auto", () => {
  const src = 'new Game({ orientation: layoutMode === "landscape" ? "landscape" : "any" })';
  assert.equal(configuredOrientation(src, "gamepix"), "landscape");
  assert.equal(configuredOrientation(src, "gamepix", "landscape"), "landscape");
  assert.equal(configuredOrientation(src, "gamepix", "portrait"), "any");
  assert.equal(configuredOrientation(src, "gamepix", "auto"), "any");
});

test("is null when the game sets none", () => {
  assert.equal(configuredOrientation("new Game({ id: 'x' })", "gamepix"), null);
});

test("passes when the build and the Info form agree", () => {
  assert.equal(compare("a", "landscape", "landscape").status, "ok");
});

test("flags a build that differs from the Info form", () => {
  const r = compare("a", "any", "landscape");
  assert.equal(r.status, "mismatch");
  assert.equal(r.note, "Info form says landscape, build is any");
});

test("reports a missing declaration and an unknown build", () => {
  assert.equal(compare("a", "landscape", undefined).status, "missing");
  assert.equal(compare("a", null, "landscape").status, "unknown");
});
