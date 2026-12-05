// SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { open } from "node:fs/promises";
import type { FitsHeader } from "@astro-night-studio/instruments";

const BLOCK = 2880;
const CARD = 80;

/** Decodes the value of a FITS card: string, boolean or number. */
function parseValue(raw: string): string | number | boolean {
  const v = raw.trimStart();
  if (v.startsWith("'")) {
    const end = v.indexOf("'", 1);
    return v.slice(1, end < 0 ? undefined : end).trimEnd();
  }
  const token = v.split("/")[0]!.trim();
  if (token === "T") return true;
  if (token === "F") return false;
  const n = Number(token);
  return Number.isFinite(n) && token !== "" ? n : token;
}

/** Decodes a FITS header from its bytes (2880-byte blocks). Returns null if the END keyword is missing. */
export function parseFitsHeader(bytes: Uint8Array): FitsHeader | null {
  const text = new TextDecoder("ascii").decode(bytes);
  const header: FitsHeader = {};
  for (let i = 0; i + CARD <= text.length; i += CARD) {
    const card = text.slice(i, i + CARD);
    const key = card.slice(0, 8).trim();
    if (key === "END") return header;
    if (card.slice(8, 10) === "= ") header[key] = parseValue(card.slice(10));
  }
  return null;
}

/** Reads the FITS header of a file without reading the pixels. */
export async function readFitsHeader(path: string): Promise<FitsHeader> {
  const fh = await open(path, "r");
  try {
    let bytes = new Uint8Array(0);
    for (let block = 0; block < 36; block++) {
      const buf = new Uint8Array(BLOCK);
      const { bytesRead } = await fh.read(buf, 0, BLOCK, block * BLOCK);
      if (bytesRead === 0) break;
      const next = new Uint8Array(bytes.length + bytesRead);
      next.set(bytes);
      next.set(buf.subarray(0, bytesRead), bytes.length);
      bytes = next;
      const header = parseFitsHeader(bytes);
      if (header) return header;
    }
    throw new Error(`Unreadable FITS header: ${path}`);
  } finally {
    await fh.close();
  }
}

/** The Vespera writes DATE-OBS in UTC without the trailing "Z". */
export function parseFitsDate(value: string | number | boolean | undefined): Date | null {
  if (typeof value !== "string" || value === "") return null;
  const iso = /[zZ]|[+-]\d\d:?\d\d$/.test(value) ? value : `${value}Z`;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}
