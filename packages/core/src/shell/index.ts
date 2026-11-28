// Pixi-free entry point: `import { TextShell, mountTextShell, hubView, sessionSummary } from "@bg/core/shell"`.
// The shell variants of #252 (see docs/shell-variants.md). Nothing here may import pixi.js, directly or through
// another module, so DOM-only games can use it without loading the stage.
export * from "./spec";
export * from "./reveal";
export * from "./countdown";
export * from "./text-shell";
export * from "./session";
export * from "./hub";
export { mountTextShell, type MountOptions, type MountedTextShell } from "./dom";
