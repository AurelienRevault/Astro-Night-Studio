// SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Built-in starter catalog: objects among the most photographed with smart telescopes.
 * J2000 coordinates in degrees, apparent sizes in arcminutes, position angle in degrees (north through east).
 * Display names are per language; aliases (any language) are used for search only.
 * To be completed and checked against OpenNGC (CC BY-SA 4.0 license) before V1.
 */
export type ObjectType =
  | "galaxy"
  | "emission-nebula"
  | "planetary-nebula"
  | "supernova-remnant"
  | "open-cluster"
  | "globular-cluster"
  | "dark-nebula";

export interface SkyObject {
  id: string;
  /** Common names by language code; `en` is mandatory. */
  names: { en: string; fr?: string; es?: string };
  aliases: string[];
  type: ObjectType;
  raDeg: number;
  decDeg: number;
  sizeArcmin: [major: number, minor: number];
  positionAngleDeg: number | null;
  /** Nearby objects that matter for framing (ids from this catalog). */
  companions?: string[];
}

export const OBJECTS: SkyObject[] = [
  { id: "M31", names: { en: "Andromeda Galaxy", fr: "Galaxie d'Andromède", es: "Galaxia de Andrómeda" }, aliases: ["NGC 224", "Andromeda", "Andromède", "Andrómeda"], type: "galaxy", raDeg: 10.6847, decDeg: 41.269, sizeArcmin: [178, 63], positionAngleDeg: 35, companions: ["M32", "M110"] },
  { id: "M32", names: { en: "M32" }, aliases: ["NGC 221"], type: "galaxy", raDeg: 10.6742, decDeg: 40.8653, sizeArcmin: [8.7, 6.5], positionAngleDeg: 170 },
  { id: "M110", names: { en: "M110" }, aliases: ["NGC 205"], type: "galaxy", raDeg: 10.0921, decDeg: 41.6853, sizeArcmin: [21.9, 11], positionAngleDeg: 170 },
  { id: "M33", names: { en: "Triangulum Galaxy", fr: "Galaxie du Triangle", es: "Galaxia del Triángulo" }, aliases: ["NGC 598", "Triangulum"], type: "galaxy", raDeg: 23.4621, decDeg: 30.6599, sizeArcmin: [70.8, 41.7], positionAngleDeg: 23 },
  { id: "M42", names: { en: "Orion Nebula", fr: "Grande nébuleuse d'Orion", es: "Nebulosa de Orión" }, aliases: ["NGC 1976"], type: "emission-nebula", raDeg: 83.8221, decDeg: -5.3911, sizeArcmin: [85, 60], positionAngleDeg: null },
  { id: "M45", names: { en: "Pleiades", fr: "Pléiades", es: "Pléyades" }, aliases: ["Seven Sisters"], type: "open-cluster", raDeg: 56.85, decDeg: 24.1167, sizeArcmin: [110, 110], positionAngleDeg: null },
  { id: "M51", names: { en: "Whirlpool Galaxy", fr: "Galaxie du Tourbillon", es: "Galaxia del Remolino" }, aliases: ["NGC 5194", "Whirlpool"], type: "galaxy", raDeg: 202.4696, decDeg: 47.1952, sizeArcmin: [11.2, 6.9], positionAngleDeg: 163 },
  { id: "M81", names: { en: "Bode's Galaxy", fr: "Galaxie de Bode", es: "Galaxia de Bode" }, aliases: ["NGC 3031", "Bode"], type: "galaxy", raDeg: 148.8882, decDeg: 69.0653, sizeArcmin: [26.9, 14.1], positionAngleDeg: 157, companions: ["M82"] },
  { id: "M82", names: { en: "Cigar Galaxy", fr: "Galaxie du Cigare", es: "Galaxia del Cigarro" }, aliases: ["NGC 3034", "Cigar"], type: "galaxy", raDeg: 148.9685, decDeg: 69.6797, sizeArcmin: [11.2, 4.3], positionAngleDeg: 65, companions: ["M81"] },
  { id: "M101", names: { en: "Pinwheel Galaxy", fr: "Galaxie du Moulinet", es: "Galaxia del Molinete" }, aliases: ["NGC 5457", "Pinwheel"], type: "galaxy", raDeg: 210.8025, decDeg: 54.3492, sizeArcmin: [28.8, 26.9], positionAngleDeg: null },
  { id: "M27", names: { en: "Dumbbell Nebula", fr: "Nébuleuse de l'Haltère", es: "Nebulosa Dumbbell" }, aliases: ["NGC 6853", "Dumbbell"], type: "planetary-nebula", raDeg: 299.9015, decDeg: 22.7211, sizeArcmin: [8, 5.6], positionAngleDeg: null },
  { id: "M57", names: { en: "Ring Nebula", fr: "Nébuleuse de la Lyre", es: "Nebulosa del Anillo" }, aliases: ["NGC 6720", "Anneau"], type: "planetary-nebula", raDeg: 283.3963, decDeg: 33.0292, sizeArcmin: [1.4, 1], positionAngleDeg: null },
  { id: "M13", names: { en: "Hercules Cluster", fr: "Amas d'Hercule", es: "Cúmulo de Hércules" }, aliases: ["NGC 6205"], type: "globular-cluster", raDeg: 250.4217, decDeg: 36.46, sizeArcmin: [20, 20], positionAngleDeg: null },
  { id: "M1", names: { en: "Crab Nebula", fr: "Nébuleuse du Crabe", es: "Nebulosa del Cangrejo" }, aliases: ["NGC 1952"], type: "supernova-remnant", raDeg: 83.6331, decDeg: 22.0145, sizeArcmin: [7, 5], positionAngleDeg: null },
  { id: "M8", names: { en: "Lagoon Nebula", fr: "Nébuleuse de la Lagune", es: "Nebulosa de la Laguna" }, aliases: ["NGC 6523", "Lagoon"], type: "emission-nebula", raDeg: 270.904, decDeg: -24.3867, sizeArcmin: [90, 40], positionAngleDeg: null },
  { id: "M16", names: { en: "Eagle Nebula", fr: "Nébuleuse de l'Aigle", es: "Nebulosa del Águila" }, aliases: ["NGC 6611", "Eagle"], type: "emission-nebula", raDeg: 274.7, decDeg: -13.8167, sizeArcmin: [35, 28], positionAngleDeg: null },
  { id: "M17", names: { en: "Omega Nebula", fr: "Nébuleuse Oméga", es: "Nebulosa Omega" }, aliases: ["NGC 6618", "Swan Nebula"], type: "emission-nebula", raDeg: 275.1083, decDeg: -16.1767, sizeArcmin: [46, 37], positionAngleDeg: null },
  { id: "M20", names: { en: "Trifid Nebula", fr: "Nébuleuse Trifide", es: "Nebulosa Trífida" }, aliases: ["NGC 6514", "Trifid"], type: "emission-nebula", raDeg: 270.5958, decDeg: -23.03, sizeArcmin: [28, 28], positionAngleDeg: null },
  { id: "NGC7000", names: { en: "North America Nebula", fr: "Nébuleuse North America", es: "Nebulosa Norteamérica" }, aliases: ["North America", "Amérique du Nord", "Caldwell 20"], type: "emission-nebula", raDeg: 314.82, decDeg: 44.53, sizeArcmin: [120, 100], positionAngleDeg: null, companions: ["IC5070"] },
  { id: "IC5070", names: { en: "Pelican Nebula", fr: "Nébuleuse du Pélican", es: "Nebulosa del Pelícano" }, aliases: ["Pelican", "Pélican"], type: "emission-nebula", raDeg: 312.7, decDeg: 44.35, sizeArcmin: [60, 50], positionAngleDeg: null },
  { id: "IC1805", names: { en: "Heart Nebula", fr: "Nébuleuse du Cœur", es: "Nebulosa del Corazón" }, aliases: ["Heart", "Coeur", "Cœur"], type: "emission-nebula", raDeg: 38.175, decDeg: 61.45, sizeArcmin: [60, 60], positionAngleDeg: null },
  { id: "IC1848", names: { en: "Soul Nebula", fr: "Nébuleuse de l'Âme", es: "Nebulosa del Alma" }, aliases: ["Soul", "Ame", "Âme"], type: "emission-nebula", raDeg: 42.79, decDeg: 60.43, sizeArcmin: [100, 50], positionAngleDeg: null },
  { id: "NGC6960", names: { en: "Western Veil Nebula", fr: "Dentelles du Cygne (ouest)", es: "Nebulosa del Velo occidental" }, aliases: ["Western Veil", "Witch's Broom", "Balai de la sorcière"], type: "supernova-remnant", raDeg: 311.4083, decDeg: 30.7083, sizeArcmin: [70, 6], positionAngleDeg: null },
  { id: "NGC6992", names: { en: "Eastern Veil Nebula", fr: "Dentelles du Cygne (est)", es: "Nebulosa del Velo oriental" }, aliases: ["Eastern Veil"], type: "supernova-remnant", raDeg: 314.1, decDeg: 31.7167, sizeArcmin: [60, 8], positionAngleDeg: null },
  { id: "NGC7635", names: { en: "Bubble Nebula", fr: "Nébuleuse de la Bulle", es: "Nebulosa de la Burbuja" }, aliases: ["Bubble", "Bulle"], type: "emission-nebula", raDeg: 350.2, decDeg: 61.2017, sizeArcmin: [15, 8], positionAngleDeg: null },
  { id: "NGC6888", names: { en: "Crescent Nebula", fr: "Nébuleuse du Croissant", es: "Nebulosa Creciente" }, aliases: ["Crescent", "Croissant"], type: "emission-nebula", raDeg: 303.0292, decDeg: 38.355, sizeArcmin: [18, 12], positionAngleDeg: null },
  { id: "NGC2237", names: { en: "Rosette Nebula", fr: "Nébuleuse de la Rosette", es: "Nebulosa Roseta" }, aliases: ["Rosette", "Caldwell 49"], type: "emission-nebula", raDeg: 98.4375, decDeg: 4.9983, sizeArcmin: [80, 60], positionAngleDeg: null },
  { id: "IC434", names: { en: "Horsehead Nebula", fr: "Nébuleuse de la Tête de Cheval", es: "Nebulosa Cabeza de Caballo" }, aliases: ["Horsehead", "Tête de Cheval", "Barnard 33", "B33"], type: "dark-nebula", raDeg: 85.2458, decDeg: -2.4583, sizeArcmin: [60, 10], positionAngleDeg: null },
];
