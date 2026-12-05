// SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { objectById, objectName } from "@astro-night-studio/catalog";
import type { NightListItem } from "@astro-night-studio/desktop/src/api";
import type { Lang } from "@astro-night-studio/i18n";

/** Key grouping the nights of one object (same as the main process): catalog id, else the name. */
export const objectKeyOf = (n: NightListItem): string => n.card?.objectId ?? n.card?.objectName ?? n.folder?.object ?? "?";

export interface ObjectGroup {
  key: string;
  /** Short name: catalog id (M31, NGC7000), else the name read from the frames. */
  label: string;
  /** Common name in the interface language (Andromeda Galaxy), if the catalog has one. */
  commonName: string | null;
  type: string | null;
  nights: NightListItem[];
  keptExposureS: number;
  effectiveExposureS: number;
  totalExposureS: number;
  best: NightListItem | null;
  firstDate: string | null;
  lastDate: string | null;
}

export function groupByObject(nights: NightListItem[], lang: Lang): ObjectGroup[] {
  const by = new Map<string, NightListItem[]>();
  for (const n of nights) by.set(objectKeyOf(n), [...(by.get(objectKeyOf(n)) ?? []), n]);
  return [...by.entries()]
    .map(([key, list]) => {
      const obj = objectById(key);
      const scored = list.filter((n) => n.card);
      const best = [...scored].sort((a, b) => b.card!.score10 - a.card!.score10)[0] ?? null;
      const dates = list.map((n) => n.card?.date ?? n.folder?.date).filter((d): d is string => !!d).sort();
      const common = obj ? objectName(obj, lang) : null;
      const sum = (f: (n: NonNullable<NightListItem["card"]>) => number) => scored.reduce((s, n) => s + f(n.card!), 0);
      return {
        key,
        label: obj?.id ?? list[0]?.card?.objectName ?? list[0]?.folder?.object ?? key,
        commonName: common && common !== obj?.id ? common : null,
        type: obj?.type ?? null,
        nights: [...list].sort((a, b) => (b.card?.date ?? b.folder?.date ?? "").localeCompare(a.card?.date ?? a.folder?.date ?? "")),
        keptExposureS: sum((c) => c.keptExposureS),
        effectiveExposureS: sum((c) => c.effectiveExposureS),
        totalExposureS: sum((c) => c.totalExposureS),
        best,
        firstDate: dates[0] ?? null,
        lastDate: dates[dates.length - 1] ?? null,
      };
    })
    .sort((a, b) => b.keptExposureS - a.keptExposureS || a.label.localeCompare(b.label));
}

/** Pictures of the objects, asked once to the main process and kept for the session. */
const pictures = new Map<string, Promise<string | null>>();
export function objectPicture(key: string): Promise<string | null> {
  if (!pictures.has(key)) pictures.set(key, window.astro.objectThumbnail(key));
  return pictures.get(key)!;
}
