// Minimal MP4 writer for one H.264 video track at a fixed frame rate: no ffmpeg, no dependency.
// Input is what Chrome's WebCodecs VideoEncoder produces with `avc: { format: "avc" }`: length-prefixed (AVCC) samples in
// decode order, no B-frames, plus the `avcC` record from the first chunk's decoderConfig.description.
// The moov box goes before mdat ("faststart"), so YouTube and browsers can start reading at once.

const u8 = (...n) => Uint8Array.from(n);
const u16 = (n) => u8((n >> 8) & 255, n & 255);
const u32 = (n) => u8((n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255);
const str = (s) => Uint8Array.from([...s].map((c) => c.charCodeAt(0)));
const zeros = (n) => new Uint8Array(n);

function cat(parts) {
  const len = parts.reduce((a, p) => a + p.length, 0);
  const out = new Uint8Array(len);
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

const box = (type, ...payload) => {
  const body = cat(payload);
  return cat([u32(8 + body.length), str(type), body]);
};
const fullBox = (type, version, flags, ...payload) => box(type, u8(version, (flags >> 16) & 255, (flags >> 8) & 255, flags & 255), ...payload);

const MATRIX = cat([0x00010000, 0, 0, 0, 0x00010000, 0, 0, 0, 0x40000000].map(u32));

/**
 * @param {object} o
 * @param {number} o.width
 * @param {number} o.height
 * @param {number} o.fps  whole frames per second
 * @param {Uint8Array} o.avcC  the AVCDecoderConfigurationRecord
 * @param {{ data: Uint8Array, key: boolean }[]} o.samples  in decode (= display) order
 * @returns {Uint8Array}
 */
export function writeMp4({ width, height, fps, avcC, samples }) {
  const timescale = fps * 1000;
  const frameDur = 1000;
  const n = samples.length;
  const duration = n * frameDur;
  const ftyp = box("ftyp", str("isom"), u32(0x200), str("isom"), str("iso2"), str("avc1"), str("mp41"));

  const avc1 = box(
    "avc1",
    zeros(6),
    u16(1),
    zeros(16),
    u16(width),
    u16(height),
    u32(0x00480000),
    u32(0x00480000),
    zeros(4),
    u16(1),
    zeros(32),
    u16(0x18),
    u16(0xffff),
    box("avcC", avcC),
    // BT.709 primaries, transfer and matrix, limited range: what Chrome's encoder converts RGB frames with.
    box("colr", str("nclx"), u16(1), u16(1), u16(1), u8(0)),
  );
  const keys = samples.flatMap((s, i) => (s.key ? [i + 1] : []));
  const moovFor = (mdatDataOffset) =>
    box(
      "moov",
      fullBox("mvhd", 0, 0, u32(0), u32(0), u32(timescale), u32(duration), u32(0x00010000), u16(0x0100), zeros(10), MATRIX, zeros(24), u32(2)),
      box(
        "trak",
        fullBox("tkhd", 0, 3, u32(0), u32(0), u32(1), zeros(4), u32(duration), zeros(8), u16(0), u16(0), u16(0), zeros(2), MATRIX, u32(width << 16), u32(height << 16)),
        box(
          "mdia",
          fullBox("mdhd", 0, 0, u32(0), u32(0), u32(timescale), u32(duration), u16(0x55c4), u16(0)),
          fullBox("hdlr", 0, 0, zeros(4), str("vide"), zeros(12), str("VideoHandler\0")),
          box(
            "minf",
            fullBox("vmhd", 0, 1, u16(0), zeros(6)),
            box("dinf", fullBox("dref", 0, 0, u32(1), fullBox("url ", 0, 1))),
            box(
              "stbl",
              fullBox("stsd", 0, 0, u32(1), avc1),
              fullBox("stts", 0, 0, u32(1), u32(n), u32(frameDur)),
              fullBox("stss", 0, 0, u32(keys.length), ...keys.map(u32)),
              fullBox("stsc", 0, 0, u32(1), u32(1), u32(n), u32(1)),
              fullBox("stsz", 0, 0, u32(0), u32(n), ...samples.map((s) => u32(s.data.length))),
              fullBox("stco", 0, 0, u32(1), u32(mdatDataOffset)),
            ),
          ),
        ),
      ),
    );
  const moovSize = moovFor(0).length; // offsets are fixed-width, so the size does not depend on the value
  const mdatDataOffset = ftyp.length + moovSize + 8;
  const mdatBytes = samples.reduce((a, s) => a + s.data.length, 0);
  if (8 + mdatBytes > 0xffffffff) throw new Error("mdat over 4 GB: needs a 64-bit box, not supported");
  return cat([ftyp, moovFor(mdatDataOffset), u32(8 + mdatBytes), str("mdat"), ...samples.map((s) => s.data)]);
}

/** Test helper: the top-level and nested box tree as { type, size, children } (container types only). */
export function parseBoxes(buf, start = 0, end = buf.length) {
  const CONTAINERS = new Set(["moov", "trak", "mdia", "minf", "stbl", "dinf"]);
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const out = [];
  for (let p = start; p + 8 <= end; ) {
    const size = dv.getUint32(p);
    const type = String.fromCharCode(buf[p + 4], buf[p + 5], buf[p + 6], buf[p + 7]);
    if (size < 8 || p + size > end) throw new Error(`bad box ${type} at ${p}`);
    out.push({ type, size, offset: p, children: CONTAINERS.has(type) ? parseBoxes(buf, p + 8, p + size) : [] });
    p += size;
  }
  return out;
}
