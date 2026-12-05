// SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { createRequire } from "node:module";
import { readdir, readFile, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { ownFileToRead, ownFileToWrite } from "./nightFolder";

/**
 * Small picture of a night, made from the best image found in its folder: an exported final
 * image, else the last stretched processing step, else the instrument's stack, else a raw
 * stack (stretched automatically). Kept in the night's astro-night-studio folder.
 */

export const THUMBNAIL_FILE = "thumbnail.jpg";
const THUMBNAIL_META = "thumbnail.json";
const THUMBNAIL_WIDTH = 640;
/** Work size for reading and stretching (the thumbnail is made from this). */
const WORK_WIDTH = 960;

type Sharp = typeof import("sharp");
let sharpModule: Sharp | null | undefined;
function sharp(): Sharp | null {
  if (sharpModule === undefined) {
    try {
      sharpModule = createRequire(import.meta.url)("sharp") as Sharp;
    } catch {
      sharpModule = null;
    }
  }
  return sharpModule;
}

export type ThumbnailSourceKind = "export" | "processed" | "instrument-stack" | "raw-stack";

export interface ThumbnailSource {
  file: string;
  kind: ThumbnailSourceKind;
}

const EXPORT = /\.(png|jpe?g|tiff?)$/i;
const VENDOR_STACK = /^00_.*vespera.*\.tiff?$/i;
const STEP = /^(\d\d)([a-z]?)_.+\.(fits?|fts)$/i;
const RAW_STACK = /(^resultat_empile|^00_empile|stack|empil).*\.(fits?|fts)$/i;
const NOT_A_PICTURE = /mask|masque|starless|sans_etoiles|flat|dark|bias|offset/i;
/** Processing steps from this number on are stretched (non-linear) in the usual workflow. */
const FIRST_STRETCHED_STEP = 5;

/** Best image of a night folder for its thumbnail, or null if there is none. */
export async function thumbnailSource(nightDir: string): Promise<ThumbnailSource | null> {
  let names: string[];
  try {
    names = await readdir(nightDir);
  } catch {
    return null;
  }
  const files = names.filter((n) => !NOT_A_PICTURE.test(n));
  const exports = files.filter((n) => EXPORT.test(n) && !VENDOR_STACK.test(n) && !STEP.test(n));
  if (exports.length) {
    // the largest file is usually the full-resolution final image
    const sized = await Promise.all(exports.map(async (n) => ({ n, size: (await stat(join(nightDir, n))).size })));
    sized.sort((a, b) => b.size - a.size);
    return { file: join(nightDir, sized[0]!.n), kind: "export" };
  }
  const steps = files
    .map((n) => ({ n, m: STEP.exec(n) }))
    .filter((x): x is { n: string; m: RegExpExecArray } => !!x.m && Number(x.m[1]) >= FIRST_STRETCHED_STEP)
    .sort((a, b) => (a.m[1]! + a.m[2]!).localeCompare(b.m[1]! + b.m[2]!));
  // among the last step's variants, a "final" one wins
  const last = steps.filter((s) => s.m[1] === steps[steps.length - 1]?.m[1]);
  const step = last.find((s) => /final/i.test(s.n)) ?? last[0];
  if (step) return { file: join(nightDir, step.n), kind: "processed" };
  const vendor = files.find((n) => VENDOR_STACK.test(n));
  if (vendor) return { file: join(nightDir, vendor), kind: "instrument-stack" };
  const stack = files.find((n) => RAW_STACK.test(n));
  if (stack) return { file: join(nightDir, stack), kind: "raw-stack" };
  return null;
}

/** RGB image as floats in [0, 1], interleaved, small enough to work on. */
interface WorkImage {
  width: number;
  height: number;
  data: Float32Array;
}

/** Reads a FITS image (2D, or 3 planes for colour) shrunk by block averaging to about WORK_WIDTH. */
async function readFitsWork(path: string): Promise<WorkImage> {
  const buf = await readFile(path);
  const cards = new Map<string, string>();
  let offset = 0;
  for (let end = false; !end; offset += 2880) {
    for (let i = 0; i < 36; i++) {
      const card = buf.toString("latin1", offset + i * 80, offset + i * 80 + 80);
      const key = card.slice(0, 8).trim();
      if (key === "END") end = true;
      else if (card[8] === "=") cards.set(key, card.slice(10).split("/")[0]!.trim().replace(/'/g, "").trim());
    }
  }
  const num = (k: string, d: number) => (cards.has(k) ? Number(cards.get(k)) : d);
  const bitpix = num("BITPIX", 16);
  const w = num("NAXIS1", 0);
  const h = num("NAXIS2", 0);
  const planes = num("NAXIS", 2) >= 3 ? num("NAXIS3", 1) : 1;
  const bzero = num("BZERO", 0);
  const bscale = num("BSCALE", 1);
  const bytes = Math.abs(bitpix) / 8;
  const read = (i: number): number => {
    const p = offset + i * bytes;
    const raw = bitpix === -32 ? buf.readFloatBE(p) : bitpix === 16 ? buf.readInt16BE(p) : bitpix === 8 ? buf.readUInt8(p) : bitpix === 32 ? buf.readInt32BE(p) : buf.readDoubleBE(p);
    return raw * bscale + bzero;
  };
  const f = Math.max(1, Math.round(w / WORK_WIDTH));
  const ow = Math.floor(w / f);
  const oh = Math.floor(h / f);
  const data = new Float32Array(ow * oh * 3);
  for (let c = 0; c < 3; c++) {
    const plane = Math.min(c, planes - 1);
    for (let y = 0; y < oh; y++) {
      // FITS rows run from the bottom of the picture up
      const outRow = oh - 1 - y;
      for (let x = 0; x < ow; x++) {
        let s = 0;
        for (let dy = 0; dy < f; dy++) for (let dx = 0; dx < f; dx++) s += read(plane * w * h + (y * f + dy) * w + x * f + dx);
        data[(outRow * ow + x) * 3 + c] = s / (f * f);
      }
    }
  }
  // integer data is scaled to [0, 1] by its type's range; float data is usually already there
  const max = bitpix > 0 ? (bitpix === 8 ? 255 : 65535) : Math.max(1, ...sampleMax(data));
  for (let i = 0; i < data.length; i++) data[i] = Math.min(1, Math.max(0, data[i]! / max));
  return { width: ow, height: oh, data };
}

function sampleMax(d: Float32Array): number[] {
  let m = 0;
  for (let i = 0; i < d.length; i += 7) if (d[i]! > m) m = d[i]!;
  return [m];
}

/** Reads a PNG, JPEG or TIFF through sharp, shrunk to WORK_WIDTH. */
async function readPictureWork(path: string, s: Sharp): Promise<WorkImage> {
  const meta = await s(path).metadata();
  const sixteen = meta.depth === "ushort";
  const { data, info } = await s(path, { limitInputPixels: false })
    .removeAlpha()
    .toColourspace(sixteen ? "rgb16" : "srgb")
    .resize({ width: WORK_WIDTH, withoutEnlargement: true })
    .raw({ depth: sixteen ? "ushort" : "uchar" })
    .toBuffer({ resolveWithObject: true });
  const n = info.width * info.height * 3;
  const out = new Float32Array(n);
  const channels = info.channels;
  const scale = sixteen ? 65535 : 255;
  const values = sixteen ? new Uint16Array(data.buffer, data.byteOffset, data.byteLength / 2) : data;
  for (let p = 0; p < info.width * info.height; p++) {
    for (let c = 0; c < 3; c++) out[p * 3 + c] = values[p * channels + Math.min(c, channels - 1)]! / scale;
  }
  return { width: info.width, height: info.height, data: out };
}

/** Background level of an automatically stretched thumbnail. */
const BACKGROUND_TARGET = 0.15;

function median(values: Float32Array | number[]): number {
  const a = Float32Array.from(values).sort();
  return a.length ? a[a.length >> 1]! : 0;
}

/** Midtones transfer function (as in Siril and PixInsight). */
function mtf(m: number, x: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  return ((m - 1) * x) / ((2 * m - 1) * x - m);
}

/**
 * Automatic stretch of a linear image, channel by channel (which also neutralizes the colour
 * of the background): black point a little below the background, background brought to
 * BACKGROUND_TARGET (darker than a processing stretch, for a small picture).
 */
function autoStretch(img: WorkImage): void {
  const n = img.width * img.height;
  for (let c = 0; c < 3; c++) {
    const ch = new Float32Array(Math.ceil(n / 3));
    for (let p = 0, j = 0; p < n; p += 3, j++) ch[j] = img.data[p * 3 + c]!;
    const med = median(ch);
    const mad = median(ch.map((v) => Math.abs(v - med)));
    const c0 = Math.max(0, med - 2.8 * 1.4826 * mad);
    const m = mtf(BACKGROUND_TARGET, (med - c0) / (1 - c0));
    for (let p = 0; p < n; p++) {
      const i = p * 3 + c;
      img.data[i] = mtf(m, (img.data[i]! - c0) / (1 - c0));
    }
  }
}

function isLinear(img: WorkImage, kind: ThumbnailSourceKind): boolean {
  if (kind === "raw-stack") return true;
  if (kind === "export" || kind === "processed") return false;
  // instrument stack: some instruments export it stretched, others linear
  const lum = new Float32Array(Math.ceil(img.data.length / 9));
  for (let i = 0, j = 0; i < img.data.length; i += 9, j++) lum[j] = img.data[i]!;
  return median(lum) < 0.03;
}

/** Makes the thumbnail JPEG of an image file. */
export async function makeThumbnail(source: ThumbnailSource): Promise<Buffer> {
  const s = sharp();
  if (!s) throw new Error("Image library (sharp) not available.");
  const img = /\.(fits?|fts)$/i.test(source.file) ? await readFitsWork(source.file) : await readPictureWork(source.file, s);
  if (isLinear(img, source.kind)) autoStretch(img);
  const bytes = Buffer.alloc(img.data.length);
  for (let i = 0; i < img.data.length; i++) bytes[i] = Math.round(Math.min(1, Math.max(0, img.data[i]!)) * 255);
  return s(bytes, { raw: { width: img.width, height: img.height, channels: 3 } })
    .resize({ width: THUMBNAIL_WIDTH, withoutEnlargement: true })
    .jpeg({ quality: 82, mozjpeg: true })
    .toBuffer();
}

interface ThumbnailMeta {
  source: string;
  sizeBytes: number;
  mtimeMs: number;
}

/**
 * Thumbnail of a night (JPEG bytes), made if missing or if its source image changed; null if
 * the night folder holds no usable image.
 */
export async function nightThumbnail(nightDir: string): Promise<Buffer | null> {
  const source = await thumbnailSource(nightDir);
  if (!source) return null;
  const st = await stat(source.file);
  const metaPath = await ownFileToRead(nightDir, THUMBNAIL_META);
  try {
    const meta = JSON.parse(await readFile(metaPath, "utf8")) as ThumbnailMeta;
    if (meta.source === source.file && meta.sizeBytes === st.size && meta.mtimeMs === Math.round(st.mtimeMs)) {
      return await readFile(await ownFileToRead(nightDir, THUMBNAIL_FILE));
    }
  } catch {
    // no thumbnail yet
  }
  const jpeg = await makeThumbnail(source);
  await writeFile(await ownFileToWrite(nightDir, THUMBNAIL_FILE), jpeg);
  const meta: ThumbnailMeta = { source: source.file, sizeBytes: st.size, mtimeMs: Math.round(st.mtimeMs) };
  await writeFile(await ownFileToWrite(nightDir, THUMBNAIL_META), JSON.stringify(meta, null, 1) + "\n");
  return jpeg;
}
