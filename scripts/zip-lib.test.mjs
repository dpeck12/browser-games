// Run with: node --test scripts/zip-lib.test.mjs
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { inflateRawSync } from "node:zlib";
import { crc32, listFiles, makeZip, zipDirectory, zipNames } from "./zip-lib.mjs";
import { portalsOf, zipName } from "./package.mjs";

/** Read entry `name` back out of a zip built by makeZip (central directory, then local header). */
function readEntry(zip, name) {
  const eocd = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const count = zip.readUInt16LE(eocd + 10);
  let p = zip.readUInt32LE(eocd + 16);
  for (let i = 0; i < count; i++) {
    const nameLen = zip.readUInt16LE(p + 28);
    const got = zip.toString("utf8", p + 46, p + 46 + nameLen);
    if (got === name) {
      const method = zip.readUInt16LE(p + 10);
      const crc = zip.readUInt32LE(p + 16);
      const size = zip.readUInt32LE(p + 20);
      const local = zip.readUInt32LE(p + 42);
      const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
      const body = zip.subarray(start, start + size);
      const data = method === 8 ? inflateRawSync(body) : body;
      return { data, crc };
    }
    p += 46 + nameLen + zip.readUInt16LE(p + 30) + zip.readUInt16LE(p + 32);
  }
  throw new Error("no entry " + name);
}

test("crc32 matches the standard check value", () => {
  assert.equal(crc32(Buffer.from("123456789")), 0xcbf43926);
});

test("zip round trip keeps names (forward slashes), content and crc", () => {
  const big = Buffer.from("abc".repeat(5000));
  const zip = makeZip([
    { name: "index.html", data: Buffer.from("<html></html>") },
    { name: "assets/app.js", data: big },
    { name: "assets/empty.txt", data: Buffer.alloc(0) },
  ]);
  assert.deepEqual(zipNames(zip), ["index.html", "assets/app.js", "assets/empty.txt"]);
  const e = readEntry(zip, "assets/app.js");
  assert.deepEqual(e.data, big);
  assert.equal(e.crc, crc32(big));
  assert.ok(zip.length < big.length, "compressible data is deflated");
  assert.equal(readEntry(zip, "assets/empty.txt").data.length, 0);
});

test("same input, same bytes", () => {
  const e = [{ name: "a.txt", data: Buffer.from("hello") }];
  assert.deepEqual(makeZip(e), makeZip(e));
});

test("zipDirectory walks nested folders with sorted forward-slash names", () => {
  const dir = mkdtempSync(join(tmpdir(), "bg-zip-test-"));
  try {
    mkdirSync(join(dir, "assets", "fonts"), { recursive: true });
    writeFileSync(join(dir, "index.html"), "x");
    writeFileSync(join(dir, "assets", "b.js"), "y");
    writeFileSync(join(dir, "assets", "fonts", "f.woff2"), "z");
    assert.deepEqual(listFiles(dir).map(([n]) => n), ["assets/b.js", "assets/fonts/f.woff2", "index.html"]);
    const { zip, files } = zipDirectory(dir);
    assert.equal(files, 3);
    assert.ok(zipNames(zip).every((n) => !n.includes("\\")));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("package: zip name carries the commit, dirty builds say so", () => {
  assert.equal(zipName("merge-dock", "gamepix", "096d7ee", false), "merge-dock-gamepix-096d7ee.zip");
  assert.equal(zipName("merge-dock", "itch", "1dc6c2c", true), "merge-dock-itch-1dc6c2c-dirty.zip");
});

test("package: portals are the ones with both an env file and a build script", () => {
  const portals = portalsOf("merge-dock");
  for (const p of ["gamepix", "itch", "crazygames", "playgama"]) assert.ok(portals.includes(p), p);
});
