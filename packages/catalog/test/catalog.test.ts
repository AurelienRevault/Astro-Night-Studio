// SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it } from "vitest";
import { fieldOfViewDeg, isLargeObject, objectName, resolveObject } from "../src/index";

describe("object catalog", () => {
  it("finds an object by id, alias or name in any language", () => {
    expect(resolveObject("M31")?.id).toBe("M31");
    expect(resolveObject("M 31")?.id).toBe("M31");
    expect(resolveObject("Messier 31")?.id).toBe("M31");
    expect(resolveObject("Andromède")?.id).toBe("M31");
    expect(resolveObject("NGC 7000")?.id).toBe("NGC7000");
    expect(resolveObject("north america")?.id).toBe("NGC7000");
    expect(resolveObject("Galaxia de Andrómeda")?.id).toBe("M31");
    expect(resolveObject("unknown object")).toBeNull();
    expect(objectName(resolveObject("M42")!, "fr")).toBe("Grande nébuleuse d'Orion");
    expect(objectName(resolveObject("M32")!, "es")).toBe("M32");
  });

  it("computes the Vespera 2 field and flags M31 as a large object", () => {
    const fov = fieldOfViewDeg(3856, 2180, 2.9, 250);
    expect(fov.arcsecPerPx).toBeCloseTo(2.39, 2);
    expect(fov.widthDeg).toBeCloseTo(2.56, 1);
    expect(isLargeObject(resolveObject("M31")!, fov.widthDeg)).toBe(true);
    expect(isLargeObject(resolveObject("M27")!, fov.widthDeg)).toBe(false);
  });
});
