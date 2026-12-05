// SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { mkdir, rename, stat } from "node:fs/promises";
import { join } from "node:path";

/**
 * The app keeps its own files of a night (analysis, settings of the night, list of frames
 * kept elsewhere) in this subfolder of the night folder, apart from the frames and from the
 * user's own files (processing steps, stacks, notes). The analysis can be rebuilt from the
 * frames; frames.json, for a night whose frames are elsewhere, is the only record of them.
 */
export const NIGHT_APP_DIR = "astro-night-studio";

export function nightAppDir(nightDir: string): string {
  return join(nightDir, NIGHT_APP_DIR);
}

async function exists(p: string): Promise<boolean> {
  try {
    await stat(p);
    return true;
  } catch {
    return false;
  }
}

/** Path of one of the app's files of a night, to read: its subfolder, else where early versions wrote it. */
export async function ownFileToRead(nightDir: string, name: string): Promise<string> {
  const current = join(nightAppDir(nightDir), name);
  if (await exists(current)) return current;
  const legacy = join(nightDir, name);
  return (await exists(legacy)) ? legacy : current;
}

/** Path of one of the app's files of a night, to write (the subfolder is created). */
export async function ownFileToWrite(nightDir: string, name: string): Promise<string> {
  await mkdir(nightAppDir(nightDir), { recursive: true });
  return join(nightAppDir(nightDir), name);
}

/**
 * Moves the app's files that early versions wrote at the root of a night folder into its
 * subfolder. Only the given names (files the app writes) are moved.
 */
export async function moveLegacyOwnFiles(nightDir: string, names: string[]): Promise<void> {
  for (const name of names) {
    const legacy = join(nightDir, name);
    if (!(await exists(legacy))) continue;
    const target = await ownFileToWrite(nightDir, name);
    if (await exists(target)) continue; // the subfolder's copy is the newer one
    await rename(legacy, target);
  }
}
