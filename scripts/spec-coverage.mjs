#!/usr/bin/env node
// SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Spec coverage: which use cases of docs/specs are checked by at least one test.
 *
 * Use cases are found in docs/specs/**.md as headings "### UC07.3.2 Title".
 * Tests refer to them by ID in their names: "UC07.3.2" in TypeScript tests, "uc07_3_2" in Rust.
 * The status of each feature is read from docs/STATUS.md.
 *
 *   pnpm spec:coverage                 summary per epic and feature
 *   pnpm spec:coverage F05.4           details of one feature (or E05 for an epic)
 *   pnpm spec:coverage --check         also lists IDs mentioned in docs or tests that do not exist
 *   pnpm spec:coverage --json          machine-readable output
 *
 * No dependency: plain Node 22.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(fileURLToPath(new URL(".", import.meta.url)), "..");
const args = process.argv.slice(2);
const json = args.includes("--json");
const check = args.includes("--check");
const filter = args.find((a) => /^[EF]\d{2}(\.\d+)?$/i.test(a))?.toUpperCase() ?? null;

const SKIP = new Set(["node_modules", "dist", "target", ".git", "testdata", "screenshots"]);

function walk(dir, keep, out = []) {
  let names;
  try {
    names = readdirSync(dir);
  } catch {
    return out;
  }
  for (const name of names) {
    if (SKIP.has(name)) continue;
    const p = join(dir, name);
    const s = statSync(p);
    if (s.isDirectory()) walk(p, keep, out);
    else if (keep(p)) out.push(p);
  }
  return out;
}

const rel = (p) => relative(root, p).split(sep).join("/");

// --- specs -------------------------------------------------------------------------------
const epics = new Map(); // E07 -> { id, title, file, features: Map }
const features = new Map(); // F07.3 -> { id, title, epic, useCases: [] }
const useCases = new Map(); // UC07.3.2 -> { id, title, feature, withdrawn }

for (const file of walk(join(root, "docs", "specs"), (p) => p.endsWith(".md"))) {
  const text = readFileSync(file, "utf8");
  const epicMatch = text.match(/^# (E\d{2}) (.+)$/m);
  if (!epicMatch) continue;
  const epic = { id: epicMatch[1], title: epicMatch[2].trim(), file: rel(file), features: [] };
  epics.set(epic.id, epic);
  let current = null;
  for (const line of text.split(/\r?\n/)) {
    const f = line.match(/^## (F\d{2}\.\d+) (.+)$/);
    if (f) {
      current = { id: f[1], title: f[2].trim(), epic: epic.id, useCases: [] };
      features.set(current.id, current);
      epic.features.push(current.id);
      continue;
    }
    const u = line.match(/^### (UC\d{2}\.\d+\.\d+) (.+)$/);
    if (u && current) {
      const withdrawn = /\(withdrawn\)/i.test(u[2]);
      useCases.set(u[1], { id: u[1], title: u[2].trim(), feature: current.id, withdrawn });
      if (!withdrawn) current.useCases.push(u[1]);
    }
  }
  // features listed in a table (E16) count as features without use cases
  for (const m of text.matchAll(/^\| (F\d{2}\.\d+) ([^|]+)\|/gm)) {
    if (!features.has(m[1])) {
      features.set(m[1], { id: m[1], title: m[2].trim(), epic: epic.id, useCases: [] });
      epic.features.push(m[1]);
    }
  }
}

// --- status ------------------------------------------------------------------------------
const status = new Map();
try {
  const text = readFileSync(join(root, "docs", "STATUS.md"), "utf8");
  for (const m of text.matchAll(/^\| (F\d{2}\.\d+) \|[^|]*\| (done|partial|todo|verify|later|blocked) \|/gm)) {
    status.set(m[1], m[2]);
  }
} catch {
  // no STATUS.md yet
}

// --- tests -------------------------------------------------------------------------------
const isTest = (p) =>
  /\.(test|spec)\.[cm]?[jt]sx?$/.test(p) ||
  (p.includes(`${sep}e2e${sep}`) && /\.[cm]?[jt]s$/.test(p)) ||
  (p.endsWith(".rs") && p.includes(`${sep}imaging${sep}`));
const testFiles = [
  ...walk(join(root, "packages"), isTest),
  ...walk(join(root, "e2e"), isTest),
];
const covered = new Map(); // UC id -> [file]
const unknownInTests = new Map();
for (const file of testFiles) {
  const text = readFileSync(file, "utf8");
  const ids = new Set();
  for (const m of text.matchAll(/\bUC(\d{2})\.(\d+)\.(\d+)\b/g)) ids.add(`UC${m[1]}.${m[2]}.${m[3]}`);
  for (const m of text.matchAll(/\buc(\d{2})_(\d+)_(\d+)\b/gi)) ids.add(`UC${m[1]}.${m[2]}.${m[3]}`);
  for (const id of ids) {
    if (useCases.has(id)) covered.set(id, [...(covered.get(id) ?? []), rel(file)]);
    else unknownInTests.set(id, [...(unknownInTests.get(id) ?? []), rel(file)]);
  }
}

// --- references in docs -------------------------------------------------------------------
const unknownInDocs = new Map();
if (check) {
  for (const file of walk(join(root, "docs"), (p) => p.endsWith(".md"))) {
    const text = readFileSync(file, "utf8");
    for (const m of text.matchAll(/\b(UC\d{2}\.\d+\.\d+|F\d{2}\.\d+)\b/g)) {
      const id = m[1];
      const known = id.startsWith("UC") ? useCases.has(id) : features.has(id);
      if (!known) unknownInDocs.set(id, [...new Set([...(unknownInDocs.get(id) ?? []), rel(file)])]);
    }
  }
}

// --- report ------------------------------------------------------------------------------
const rows = [];
for (const epic of [...epics.values()].sort((a, b) => a.id.localeCompare(b.id))) {
  if (filter && !(filter === epic.id || filter.startsWith(`F${epic.id.slice(1)}.`))) continue;
  for (const fid of epic.features) {
    if (filter && filter.startsWith("F") && filter !== fid) continue;
    const f = features.get(fid);
    const ucs = f.useCases.map((id) => ({ ...useCases.get(id), tests: covered.get(id) ?? [] }));
    rows.push({
      epic: epic.id,
      epicTitle: epic.title,
      feature: fid,
      title: f.title,
      status: status.get(fid) ?? "?",
      total: ucs.length,
      tested: ucs.filter((u) => u.tests.length).length,
      useCases: ucs,
    });
  }
}

if (json) {
  console.log(JSON.stringify({ rows, unknownInTests: Object.fromEntries(unknownInTests), unknownInDocs: Object.fromEntries(unknownInDocs) }, null, 2));
  process.exit(0);
}

const pad = (s, n) => String(s).padEnd(n);
let lastEpic = null;
let totalUc = 0;
let totalTested = 0;
for (const r of rows) {
  if (r.epic !== lastEpic) {
    console.log(`\n${r.epic} ${r.epicTitle}`);
    lastEpic = r.epic;
  }
  totalUc += r.total;
  totalTested += r.tested;
  const bar = r.total ? `${r.tested}/${r.total} tested` : "no use case";
  console.log(`  ${pad(r.feature, 7)} ${pad(r.status, 8)} ${pad(bar, 14)} ${r.title}`);
  if (filter) {
    for (const u of r.useCases) {
      console.log(`      ${u.tests.length ? "✔" : "·"} ${pad(u.id, 10)} ${u.title}${u.tests.length ? `  (${u.tests.join(", ")})` : ""}`);
    }
  }
}

const byStatus = {};
for (const r of rows) byStatus[r.status] = (byStatus[r.status] ?? 0) + 1;
console.log(
  `\n${rows.length} features (${Object.entries(byStatus).map(([k, v]) => `${v} ${k}`).join(", ")}), ` +
    `${totalTested}/${totalUc} use cases referenced by a test.`,
);

if (unknownInTests.size) {
  console.log("\nIDs used in tests but missing from the specs:");
  for (const [id, files] of unknownInTests) console.log(`  ${id}  ${files.join(", ")}`);
}
if (check && unknownInDocs.size) {
  console.log("\nIDs mentioned in docs but missing from the specs:");
  for (const [id, files] of unknownInDocs) console.log(`  ${id}  ${files.join(", ")}`);
}
if (check && (unknownInTests.size || unknownInDocs.size)) process.exit(1);
