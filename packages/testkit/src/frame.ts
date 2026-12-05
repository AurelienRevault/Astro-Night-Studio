// SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { writeFile } from "node:fs/promises";

/** A star drawn as a round Gaussian. */
export interface SyntheticStar {
  /** Centre, in full-resolution pixels. */
  x: number;
  y: number;
  /** Total flux, in ADU over the full-resolution pixels. */
  flux: number;
  /** Full width at half maximum, in full-resolution pixels. */
  fwhmPx: number;
}

/** Parameters of a synthetic raw frame. Every field has a default. */
export interface SyntheticFrame {
  /** Default 256. */
  width?: number;
  /** Default 144. */
  height?: number;
  /** BAYERPAT, default "GBRG". */
  bayer?: string;
  /** OFFSET header value, default 240. Written in the header only, never added to the pixels. */
  offsetAdu?: number;
  /**
   * Raw background level of the pixels, default 224: what a Vespera 2 frame really holds under a
   * dark sky, below OFFSET because white balance is applied in the camera (see the profile).
   */
  skyAdu?: number;
  /** Standard deviation of the Gaussian pixel noise, default 10. */
  noiseAdu?: number;
  /** Default: none. */
  stars?: SyntheticStar[];
  /** DATE-OBS, default 2026-08-09T22:00:00Z. */
  timeUtc?: Date;
  /** EXPOSURE in seconds, default 10. */
  exposureS?: number;
  /** TEMP in °C, default 18. */
  tempC?: number;
  /** OBJECT, default "M31". */
  object?: string;
  /** Extra header cards; a key already written is replaced in place. The data layout keys (SIMPLE, BITPIX, NAXIS…, BZERO, BSCALE) cannot be changed. */
  header?: Record<string, string | number | boolean>;
  /** Seed of the noise: the same parameters and seed give the same bytes. Default 1. */
  seed?: number;
}

const BLOCK = 2880;
const CARD = 80;
const BZERO = 32768;
const LAYOUT_KEYS = new Set(["SIMPLE", "BITPIX", "NAXIS", "NAXIS1", "NAXIS2", "EXTEND", "BZERO", "BSCALE"]);

/** Small deterministic generator (mulberry32), uniform in [0, 1). */
export function prng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Standard normal values from a uniform generator (Box–Muller). */
function gaussian(rand: () => number): () => number {
  let spare: number | null = null;
  return () => {
    if (spare !== null) {
      const v = spare;
      spare = null;
      return v;
    }
    const u = 1 - rand();
    const v = rand();
    const r = Math.sqrt(-2 * Math.log(u));
    spare = r * Math.sin(2 * Math.PI * v);
    return r * Math.cos(2 * Math.PI * v);
  };
}

/** Random stars, uniformly placed at least `margin` pixels from the edges, log-uniform flux. */
export function randomStars(
  n: number,
  opts: { width: number; height: number; seed?: number; fluxMin?: number; fluxMax?: number; fwhmPx?: number; margin?: number },
): SyntheticStar[] {
  const rand = prng(opts.seed ?? 1);
  const margin = opts.margin ?? 12;
  const fluxMin = opts.fluxMin ?? 5_000;
  const fluxMax = opts.fluxMax ?? 50_000;
  const fwhmPx = opts.fwhmPx ?? 4;
  return Array.from({ length: n }, () => ({
    x: margin + rand() * (opts.width - 2 * margin),
    y: margin + rand() * (opts.height - 2 * margin),
    flux: fluxMin * Math.pow(fluxMax / fluxMin, rand()),
    fwhmPx,
  }));
}

function formatValue(v: string | number | boolean): string {
  if (typeof v === "boolean") return (v ? "T" : "F").padStart(20);
  if (typeof v === "number") {
    if (!Number.isFinite(v)) throw new Error(`header value must be finite, got ${v}`);
    return String(v).padStart(20);
  }
  return `'${v.replace(/'/g, "''").padEnd(8)}'`;
}

function card(key: string, value: string | number | boolean): string {
  if (!/^[A-Z0-9_-]{1,8}$/.test(key)) throw new Error(`invalid FITS keyword "${key}"`);
  const c = `${key.padEnd(8)}= ${formatValue(value)}`;
  if (c.length > CARD) throw new Error(`header card too long for ${key}`);
  return c.padEnd(CARD);
}

/** DATE-OBS as the Vespera writes it: UTC, no trailing "Z", whole seconds. */
function dateObs(d: Date): string {
  return d.toISOString().slice(0, 19);
}

/** Header cards of a frame, in the order of a real Vespera 2 header. */
function headerCards(p: Required<Omit<SyntheticFrame, "stars" | "seed">>): string[] {
  const cards = new Map<string, string | number | boolean>([
    ["SIMPLE", true],
    ["BITPIX", 16],
    ["NAXIS", 2],
    ["NAXIS1", p.width],
    ["NAXIS2", p.height],
    ["EXTEND", true],
    ["BZERO", BZERO],
    ["BSCALE", 1],
    ["DATE-OBS", dateObs(p.timeUtc)],
    ["EXPOSURE", p.exposureS],
    ["TEMP", p.tempC],
    ["FOCAL", 250],
    ["INSTRUME", "vespera2-synthetic"],
    ["BAYERPAT", p.bayer],
    ["GAIN", 150],
    ["HCG", true],
    ["OFFSET", p.offsetAdu],
    ["PIXSZ", 2.9],
    ["WB_B", 68],
    ["WB_R", 62],
    ["OBJECT", p.object],
  ]);
  for (const [k, v] of Object.entries(p.header)) {
    if (LAYOUT_KEYS.has(k)) throw new Error(`header card ${k} describes the data and cannot be overridden`);
    cards.set(k, v);
  }
  return [...[...cards].map(([k, v]) => card(k, v)), "COMMENT Synthetic frame written by @astro-night-studio/testkit".padEnd(CARD), "END".padEnd(CARD)];
}

/** Writes the star into the image: Gaussian sampled at pixel centres, normalized to its flux. */
function addStar(img: Float64Array, w: number, h: number, s: SyntheticStar): void {
  const sigma = s.fwhmPx / (2 * Math.sqrt(2 * Math.LN2));
  const r = Math.ceil(4 * sigma);
  const peak = s.flux / (2 * Math.PI * sigma * sigma);
  const x0 = Math.max(0, Math.floor(s.x - r));
  const x1 = Math.min(w - 1, Math.ceil(s.x + r));
  const y0 = Math.max(0, Math.floor(s.y - r));
  const y1 = Math.min(h - 1, Math.ceil(s.y + r));
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      const d2 = (x - s.x) ** 2 + (y - s.y) ** 2;
      img[y * w + x]! += peak * Math.exp(-d2 / (2 * sigma * sigma));
    }
}

/**
 * A synthetic raw frame as a FITS file: 16-bit, BZERO 32768, header like a Vespera 2 frame.
 * The pixels are background + Gaussian noise + stars, the same on the four Bayer channels
 * (white balance already applied, as on the Vespera).
 */
export function fitsFrame(params: SyntheticFrame = {}): Buffer {
  const p = {
    width: params.width ?? 256,
    height: params.height ?? 144,
    bayer: params.bayer ?? "GBRG",
    offsetAdu: params.offsetAdu ?? 240,
    skyAdu: params.skyAdu ?? 224,
    noiseAdu: params.noiseAdu ?? 10,
    timeUtc: params.timeUtc ?? new Date("2026-08-09T22:00:00Z"),
    exposureS: params.exposureS ?? 10,
    tempC: params.tempC ?? 18,
    object: params.object ?? "M31",
    header: params.header ?? {},
  };
  const { width: w, height: h } = p;
  if (!Number.isInteger(w) || !Number.isInteger(h) || w < 16 || h < 16) throw new Error(`invalid frame size ${w}×${h}`);

  const head = Buffer.from(headerCards(p).join(""), "ascii");
  const headLen = Math.ceil(head.length / BLOCK) * BLOCK;
  const dataLen = Math.ceil((w * h * 2) / BLOCK) * BLOCK;
  const out = Buffer.alloc(headLen + dataLen);
  out.fill(" ", 0, headLen);
  head.copy(out, 0);

  const img = new Float64Array(w * h).fill(p.skyAdu);
  for (const s of params.stars ?? []) addStar(img, w, h, s);
  const normal = gaussian(prng(params.seed ?? 1));
  for (let i = 0; i < img.length; i++) {
    const v = Math.round(img[i]! + p.noiseAdu * normal());
    out.writeInt16BE(Math.min(65535, Math.max(0, v)) - BZERO, headLen + 2 * i);
  }
  return out;
}

export async function writeFrame(path: string, params: SyntheticFrame = {}): Promise<void> {
  await writeFile(path, fitsFrame(params));
}
