// SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Minimal baseline TIFF (little-endian, 8-bit RGB, uncompressed, one strip) with a smooth
 * gradient, standing in for the stacked image the instrument exports.
 */
export function tiffImage(width: number, height: number): Buffer {
  const entries: [tag: number, type: number, count: number, value: number][] = [];
  const pixels = width * height * 3;
  const ifdOffset = 8;
  const entryCount = 10;
  const ifdSize = 2 + entryCount * 12 + 4;
  const bitsOffset = ifdOffset + ifdSize; // 3 SHORT values, do not fit in the entry
  const dataOffset = bitsOffset + 6;
  const SHORT = 3;
  const LONG = 4;
  entries.push(
    [256, LONG, 1, width], // ImageWidth
    [257, LONG, 1, height], // ImageLength
    [258, SHORT, 3, bitsOffset], // BitsPerSample
    [259, SHORT, 1, 1], // Compression: none
    [262, SHORT, 1, 2], // PhotometricInterpretation: RGB
    [273, LONG, 1, dataOffset], // StripOffsets
    [277, SHORT, 1, 3], // SamplesPerPixel
    [278, LONG, 1, height], // RowsPerStrip
    [279, LONG, 1, pixels], // StripByteCounts
    [284, SHORT, 1, 1], // PlanarConfiguration: chunky
  );
  const b = Buffer.alloc(dataOffset + pixels);
  b.write("II", 0, "ascii");
  b.writeUInt16LE(42, 2);
  b.writeUInt32LE(ifdOffset, 4);
  b.writeUInt16LE(entryCount, ifdOffset);
  entries.forEach(([tag, type, count, value], i) => {
    const at = ifdOffset + 2 + i * 12;
    b.writeUInt16LE(tag, at);
    b.writeUInt16LE(type, at + 2);
    b.writeUInt32LE(count, at + 4);
    if (type === SHORT && count === 1) b.writeUInt16LE(value, at + 8);
    else b.writeUInt32LE(value, at + 8);
  });
  b.writeUInt32LE(0, ifdOffset + 2 + entryCount * 12); // no next IFD
  for (let k = 0; k < 3; k++) b.writeUInt16LE(8, bitsOffset + 2 * k);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const at = dataOffset + 3 * (y * width + x);
      b[at] = Math.round((255 * x) / Math.max(1, width - 1));
      b[at + 1] = Math.round((255 * y) / Math.max(1, height - 1));
      b[at + 2] = 64;
    }
  return b;
}
