// Run with: node --test scripts/preview-videos/mp4-write.test.mjs
import assert from "node:assert/strict";
import test from "node:test";
import { parseBoxes, writeMp4 } from "./mp4-write.mjs";

const samples = [
  { data: Uint8Array.from([1, 2, 3, 4]), key: true },
  { data: Uint8Array.from([5, 6]), key: false },
  { data: Uint8Array.from([7, 8, 9]), key: false },
];
const dig = (box, ...path) => path.reduce((b, t) => b.children.find((c) => c.type === t), box);
const stblOf = (mp4) => dig(parseBoxes(mp4)[1], "trak", "mdia", "minf", "stbl");
const avcC = Uint8Array.from([1, 0x64, 0, 0x2a, 0xff, 0xe1, 0, 0]);

test("box tree is ftyp, moov, mdat and every box fits its parent", () => {
  const mp4 = writeMp4({ width: 1920, height: 1080, fps: 60, avcC, samples });
  const top = parseBoxes(mp4);
  assert.deepEqual(top.map((b) => b.type), ["ftyp", "moov", "mdat"]);
  assert.equal(top.reduce((a, b) => a + b.size, 0), mp4.length);
  const stbl = stblOf(mp4);
  assert.deepEqual(stbl.children.map((b) => b.type), ["stsd", "stts", "stss", "stsc", "stsz", "stco"]);
});

test("chunk offset points at the first sample inside mdat", () => {
  const mp4 = writeMp4({ width: 1920, height: 1080, fps: 60, avcC, samples });
  const top = parseBoxes(mp4);
  const stbl = stblOf(mp4);
  const stco = stbl.children.find((b) => b.type === "stco");
  const dv = new DataView(mp4.buffer, mp4.byteOffset);
  const offset = dv.getUint32(stco.offset + 16);
  assert.equal(offset, top[2].offset + 8);
  assert.deepEqual([...mp4.subarray(offset, offset + 9)], [1, 2, 3, 4, 5, 6, 7, 8, 9]);
});

test("duration is frames over fps", () => {
  const mp4 = writeMp4({ width: 64, height: 64, fps: 60, avcC, samples });
  const moov = parseBoxes(mp4)[1];
  const dv = new DataView(mp4.buffer, mp4.byteOffset);
  const at = moov.offset + 8 + 8; // mvhd is the first box in moov: skip moov's and mvhd's headers
  assert.equal(dv.getUint32(at + 4 + 8), 60000); // timescale
  assert.equal(dv.getUint32(at + 4 + 12), 3000); // 3 frames at 1000 ticks
});
