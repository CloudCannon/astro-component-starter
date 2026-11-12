import { brotliDecompressSync, inflateSync } from "node:zlib";

export interface FontFileFacts {
  variable: boolean;
  weight: number | null;
  italic: boolean | null;
}

interface Table {
  tag: string;
  data: () => Buffer;
}

const WOFF2_KNOWN_TABLE_TAGS: Record<number, string> = {
  6: "OS/2",
  10: "glyf",
  11: "loca",
  47: "fvar",
};
const WOFF2_ARBITRARY_TAG = 63;

function readBase128(data: Buffer, offset: number): [number, number] {
  let value = 0;

  for (let index = 0; index < 5; index++) {
    const byte = data[offset + index];

    value = value * 128 + (byte & 0x7f);
    if ((byte & 0x80) === 0) return [value, offset + index + 1];
  }

  throw new Error("invalid UIntBase128");
}

function woff2Tables(data: Buffer): Table[] {
  const count = data.readUInt16BE(12);
  const compressedSize = data.readUInt32BE(20);
  const entries: { tag: string; length: number }[] = [];
  let offset = 48;

  for (let index = 0; index < count; index++) {
    const flags = data[offset++];
    const known = flags & 0x3f;
    let tag = WOFF2_KNOWN_TABLE_TAGS[known] ?? `#${known}`;

    if (known === WOFF2_ARBITRARY_TAG) {
      tag = data.toString("latin1", offset, offset + 4);
      offset += 4;
    }

    let length: number;

    [length, offset] = readBase128(data, offset);

    const version = flags >> 6;
    const transformed = tag === "glyf" || tag === "loca" ? version === 0 : version !== 0;

    if (transformed) [length, offset] = readBase128(data, offset);

    entries.push({ tag, length });
  }

  let stream: Buffer | undefined;
  let position = 0;

  return entries.map(({ tag, length }) => {
    const start = position;

    position += length;

    return {
      tag,
      data: () => {
        stream ??= brotliDecompressSync(data.subarray(offset, offset + compressedSize));

        return stream.subarray(start, start + length);
      },
    };
  });
}

function woffTables(data: Buffer): Table[] {
  return Array.from({ length: data.readUInt16BE(12) }, (_, index) => {
    const entry = 44 + index * 20;
    const offset = data.readUInt32BE(entry + 4);
    const compressed = data.readUInt32BE(entry + 8);
    const original = data.readUInt32BE(entry + 12);
    const raw = () => data.subarray(offset, offset + compressed);

    return {
      tag: data.toString("latin1", entry, entry + 4),
      data: () => (compressed < original ? inflateSync(raw()) : raw()),
    };
  });
}

function sfntTables(data: Buffer): Table[] {
  return Array.from({ length: data.readUInt16BE(4) }, (_, index) => {
    const entry = 12 + index * 16;
    const offset = data.readUInt32BE(entry + 8);

    return {
      tag: data.toString("latin1", entry, entry + 4),
      data: () => data.subarray(offset, offset + data.readUInt32BE(entry + 12)),
    };
  });
}

export function fontFileFacts(data: Buffer): FontFileFacts {
  const signature = data.toString("latin1", 0, 4);
  const flavor = data.toString("latin1", 4, 8);

  if (
    signature === "ttcf" ||
    ((signature === "wOF2" || signature === "wOFF") && flavor === "ttcf")
  ) {
    throw new Error(
      "[og] Share cards cannot read a font collection; point the variant at a single-face file."
    );
  }

  const tables =
    signature === "wOF2"
      ? woff2Tables(data)
      : signature === "wOFF"
        ? woffTables(data)
        : sfntTables(data);
  const os2 = tables.find((table) => table.tag === "OS/2")?.data();

  return {
    variable: tables.some((table) => table.tag === "fvar"),
    weight: os2 && os2.length >= 6 ? os2.readUInt16BE(4) : null,
    italic: os2 && os2.length >= 64 ? (os2.readUInt16BE(62) & 1) === 1 : null,
  };
}
