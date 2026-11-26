// Pixi-free entry point: `import { GameAudio, MusicBed } from "@bg/core/audio"`.
// For games that do not use the Pixi stage (the three.js game) but still want the shared synthesised
// sound, music presets and mute. Nothing here may import pixi.js, directly or through another module.
export * from "./audio";
export * from "./music";
export { MusicBed } from "./music-bed";
