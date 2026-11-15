// Reading float EXR depth maps. Node only.
//
// The decoding is three.js's EXRLoader, which handles the usual compressions.
// It only accepts channels called Y or R, G, B, and depth maps call theirs
// Z, depth, or anything else, so before decoding the header is rewritten to
// name the chosen channel Y.

import { deflateSync } from "node:zlib";
import { FloatType, RedFormat } from "three";
import { EXRLoader } from "three/examples/jsm/loaders/EXRLoader.js";

const MAGIC = 20000630;
const LINES_PER_CHUNK = [1, 1, 1, 16, 32, 16, 32, 32, 32, 256]; // by compression code
const COMPRESSION_NAMES = ["none", "RLE", "ZIPS", "ZIP", "PIZ", "PXR24", "B44", "B44A", "DWAA", "DWAB"];
const RESERVED_NAMES = new Set(["Y", "R", "G", "B", "A"]);

const text = (s) => Buffer.from(`${s}\0`, "latin1");

function int32(...values) {
  const b = Buffer.alloc(values.length * 4);
  values.forEach((v, i) => b.writeInt32LE(v, i * 4));
  return b;
}

function float32(...values) {
  const b = Buffer.alloc(values.length * 4);
  values.forEach((v, i) => b.writeFloatLE(v, i * 4));
  return b;
}

function channelList(channels) {
  return Buffer.concat([
    ...channels.map((c) => Buffer.concat([text(c.name), int32(c.pixelType), Buffer.from([c.pLinear, 0, 0, 0]), int32(c.xSampling, c.ySampling)])),
    Buffer.from([0]),
  ]);
}

const attribute = (name, type, value) => Buffer.concat([text(name), text(type), int32(value.length), value]);

/** OpenEXR's ZIP block coding: split the bytes into odd and even halves, delta-code them, deflate. */
function zipBlock(raw) {
  const half = (raw.length + 1) >> 1;
  const split = Buffer.alloc(raw.length);
  for (let i = 0; i < raw.length; i++) split[(i & 1 ? half : 0) + (i >> 1)] = raw[i];
  let previous = split[0];
  for (let i = 1; i < split.length; i++) {
    const current = split[i];
    split[i] = (current - previous + 128) & 255;
    previous = current;
  }
  const packed = deflateSync(split);
  return packed.length < raw.length ? packed : raw;
}

/**
 * A 32-bit float, scanline EXR. `channels` maps a name to a Float32Array with rows from the top.
 * `compression` is "none" or "zip".
 */
export function writeFloatExr(width, height, channels, compression = "none") {
  const names = Object.keys(channels).sort();
  const code = compression === "zip" ? 3 : 0;
  const header = Buffer.concat([
    int32(MAGIC, 2),
    attribute("channels", "chlist", channelList(names.map((name) => ({ name, pixelType: 2, pLinear: 0, xSampling: 1, ySampling: 1 })))),
    attribute("compression", "compression", Buffer.from([code])),
    attribute("dataWindow", "box2i", int32(0, 0, width - 1, height - 1)),
    attribute("displayWindow", "box2i", int32(0, 0, width - 1, height - 1)),
    attribute("lineOrder", "lineOrder", Buffer.from([0])),
    attribute("pixelAspectRatio", "float", float32(1)),
    attribute("screenWindowCenter", "v2f", float32(0, 0)),
    attribute("screenWindowWidth", "float", float32(1)),
    Buffer.from([0]),
  ]);

  const linesPerChunk = LINES_PER_CHUNK[code];
  const chunks = [];
  for (let first = 0; first < height; first += linesPerChunk) {
    const count = Math.min(linesPerChunk, height - first);
    const raw = Buffer.alloc(count * width * 4 * names.length);
    let at = 0;
    for (let y = first; y < first + count; y++) {
      for (const name of names) {
        for (let x = 0; x < width; x++, at += 4) raw.writeFloatLE(channels[name][y * width + x], at);
      }
    }
    const data = code === 3 ? zipBlock(raw) : raw;
    chunks.push(Buffer.concat([int32(first, data.length), data]));
  }

  const table = Buffer.alloc(chunks.length * 8);
  let position = header.length + table.length;
  chunks.forEach((c, i) => {
    table.writeBigUInt64LE(BigInt(position), i * 8);
    position += c.length;
  });
  return new Uint8Array(Buffer.concat([header, table, ...chunks]));
}

/** The parts of an EXR header this script needs. */
export function readExrHeader(bytes) {
  const buffer = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (buffer.length < 8 || buffer.readInt32LE(0) !== MAGIC) throw new Error("Not an OpenEXR file.");
  const flags = buffer.readInt32LE(4);
  if (flags & 0x200) throw new Error("Tiled EXR files are not supported. Save the depth map as a scanline EXR.");
  if (flags & 0x1800) throw new Error("Multi-part and deep EXR files are not supported. Save a plain single-part EXR.");

  const readText = (at) => {
    const end = buffer.indexOf(0, at);
    return [buffer.toString("latin1", at, end), end + 1];
  };

  const attributes = [];
  let offset = 8;
  for (;;) {
    let name;
    [name, offset] = readText(offset);
    if (name === "") break;
    let type;
    [type, offset] = readText(offset);
    const size = buffer.readInt32LE(offset);
    attributes.push({ name, type, value: buffer.subarray(offset + 4, offset + 4 + size) });
    offset += 4 + size;
  }

  const find = (name) => attributes.find((a) => a.name === name)?.value;
  const channels = [];
  const list = find("channels");
  for (let at = 0; list[at] !== 0; ) {
    const end = list.indexOf(0, at);
    channels.push({
      name: list.toString("latin1", at, end),
      pixelType: list.readInt32LE(end + 1),
      pLinear: list[end + 5],
      xSampling: list.readInt32LE(end + 9),
      ySampling: list.readInt32LE(end + 13),
    });
    at = end + 17;
  }
  const window = find("dataWindow");
  const compression = find("compression")[0];
  return {
    buffer,
    attributes,
    channels,
    headerEnd: offset,
    width: window.readInt32LE(8) - window.readInt32LE(0) + 1,
    height: window.readInt32LE(12) - window.readInt32LE(4) + 1,
    compression,
    compressionName: COMPRESSION_NAMES[compression] ?? `unknown (${compression})`,
  };
}

/** Pick the depth channel, or explain what the file holds. */
function chooseChannel(channels, wanted) {
  const names = channels.map((c) => c.name);
  if (wanted) {
    if (!names.includes(wanted)) throw new Error(`No channel called "${wanted}". This file has: ${names.join(", ")}.`);
    return wanted;
  }
  if (names.length === 1) return names[0];
  for (const candidate of ["Z", "Y", "R"]) if (names.includes(candidate)) return candidate;
  throw new Error(`Cannot tell which channel is depth. This file has: ${names.join(", ")}. Pass --channel <name>.`);
}

/** A copy of the file in which `target` is called Y, so the decoder will read it. */
function withChannelAsY(header, target) {
  const { buffer, attributes, channels, headerEnd, height, compression } = header;
  const renamed = channels.map((c) => ({
    ...c,
    name: c.name === target ? "Y" : RESERVED_NAMES.has(c.name) ? c.name.toLowerCase() : c.name,
  }));
  const newHeader = Buffer.concat([
    buffer.subarray(0, 8),
    ...attributes.map((a) => attribute(a.name, a.type, a.name === "channels" ? channelList(renamed) : a.value)),
    Buffer.from([0]),
  ]);

  // Every chunk offset in the table that follows the header is a position in the file, so they all move.
  const shift = BigInt(newHeader.length - headerEnd);
  const chunkCount = Math.ceil(height / (LINES_PER_CHUNK[compression] ?? 1));
  const table = Buffer.from(buffer.subarray(headerEnd, headerEnd + chunkCount * 8));
  for (let i = 0; i < chunkCount; i++) table.writeBigUInt64LE(table.readBigUInt64LE(i * 8) + shift, i * 8);

  return Buffer.concat([newHeader, table, buffer.subarray(headerEnd + chunkCount * 8)]);
}

/**
 * Read one channel of a float EXR.
 * @returns {{ width: number, height: number, channel: string, channels: string[], compression: string, data: Float32Array }}
 *   `data` runs row by row from the top of the picture.
 */
export function readDepthExr(bytes, wantedChannel) {
  const header = readExrHeader(bytes);
  const channel = chooseChannel(header.channels, wantedChannel);
  const file = withChannelAsY(header, channel);
  const decoded = new EXRLoader()
    .setDataType(FloatType)
    .setOutputFormat(RedFormat)
    .parse(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));

  // The decoder hands rows back bottom first, the way textures want them. Turn them over.
  const { width, height } = decoded;
  const data = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    data.set(decoded.data.subarray((height - 1 - y) * width, (height - y) * width), y * width);
  }
  return {
    width,
    height,
    channel,
    channels: header.channels.map((c) => c.name),
    compression: header.compressionName,
    data,
  };
}
