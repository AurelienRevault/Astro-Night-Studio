// SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

// Adds the SPDX license header to every source file that does not have one yet,
// and sets the license field in every package.json and Cargo.toml.
// Usage: pnpm license:headers        (add --dry to only list what would change)

import { readFileSync, writeFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, extname, relative } from "node:path";

const ROOT = process.cwd();
const DRY = process.argv.includes("--dry");
const SPDX_ID = "AGPL-3.0-or-later";
const COPYRIGHT = "2026 Aurélien Revault d'Allonnes and contributors";

const ROOTS = ["packages", "scripts", "e2e"];
const SKIP_DIRS = new Set(["node_modules", "dist", "build", "out", "target", ".vite", "coverage"]);
const LINE_COMMENT = new Set([".ts", ".tsx", ".mts", ".cts", ".js", ".mjs", ".cjs", ".rs"]);

const lineHeader = `// SPDX-FileCopyrightText: ${COPYRIGHT}\n// SPDX-License-Identifier: ${SPDX_ID}\n`;
const vueHeader = `<!--\nSPDX-FileCopyrightText: ${COPYRIGHT}\nSPDX-License-Identifier: ${SPDX_ID}\n-->\n`;

const changed = [];

function walk(dir) {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name) || name.startsWith(".")) continue;
    const path = join(dir, name);
    const stat = statSync(path);
    if (stat.isDirectory()) walk(path);
    else handleFile(path, name);
  }
}

function handleFile(path, name) {
  const ext = extname(name);
  if (name.endsWith(".d.ts") && relative(ROOT, path).includes("generated")) return;
  if (name === "package.json") return setPackageJsonLicense(path);
  if (name === "Cargo.toml") return setCargoLicense(path);
  if (!LINE_COMMENT.has(ext) && ext !== ".vue") return;

  const text = readFileSync(path, "utf8");
  if (text.slice(0, 500).includes("SPDX-License-Identifier")) return;

  const header = ext === ".vue" ? vueHeader : lineHeader;
  let next;
  if (text.startsWith("#!")) {
    const eol = text.indexOf("\n") + 1;
    next = text.slice(0, eol) + header + "\n" + text.slice(eol);
  } else {
    next = header + "\n" + text;
  }
  write(path, next);
}

function setPackageJsonLicense(path) {
  const text = readFileSync(path, "utf8");
  const json = JSON.parse(text);
  if (json.license === SPDX_ID) return;
  // Insert "license" right after "version" (or "name") to keep the file readable.
  const entries = Object.entries(json).filter(([key]) => key !== "license");
  const anchor = entries.findIndex(([key]) => key === "version") + 1 || entries.findIndex(([key]) => key === "name") + 1;
  entries.splice(anchor, 0, ["license", SPDX_ID]);
  write(path, JSON.stringify(Object.fromEntries(entries), null, 2) + "\n");
}

function setCargoLicense(path) {
  const text = readFileSync(path, "utf8");
  if (/^license\s*=/m.test(text)) {
    if (text.includes(`"${SPDX_ID}"`)) return;
    return write(path, text.replace(/^license\s*=.*$/m, `license = "${SPDX_ID}"`));
  }
  const next = text.replace(/(\[package\][^\[]*?^version\s*=.*$)/m, `$1\nlicense = "${SPDX_ID}"`);
  if (next !== text) write(path, next);
}

function write(path, content) {
  changed.push(relative(ROOT, path));
  if (!DRY) writeFileSync(path, content, "utf8");
}

for (const root of ROOTS) if (existsSync(join(ROOT, root))) walk(join(ROOT, root));
setPackageJsonLicense(join(ROOT, "package.json"));

console.log(`${DRY ? "Would update" : "Updated"} ${changed.length} file(s)`);
for (const file of changed) console.log(`  ${file}`);
