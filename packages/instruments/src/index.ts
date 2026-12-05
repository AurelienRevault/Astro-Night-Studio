// SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { FitsHeader, InstrumentProfile } from "./types";
import { vespera2 } from "./vespera2";

export * from "./types";
export { vespera2 };

/** Known profiles. Supporting a new instrument means adding a profile here. */
export const instruments: readonly InstrumentProfile[] = [vespera2];

/** Finds the profile of a file from its header, or null if the instrument is unknown. */
export function detectInstrument(header: FitsHeader): InstrumentProfile | null {
  return instruments.find((p) => p.matches(header)) ?? null;
}

export function instrumentById(id: string): InstrumentProfile | null {
  return instruments.find((p) => p.id === id) ?? null;
}
