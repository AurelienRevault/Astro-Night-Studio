# Test strategy

Every use case is checked by at least one automated test, unless its **Tests** line says
"manual" with a reason. Tests are written **before or with** the code, in the same session.

## Levels

| Level | What it checks | Tool | Where | Runs |
| --- | --- | --- | --- | --- |
| Unit (TypeScript) | Domain rules, parsers, script generation, file operations on temp folders | Vitest | `packages/<pkg>/test/*.test.ts` | `pnpm test`, every change, CI |
| Unit (Rust) | Pixel measurements, previews | `cargo test` | `packages/imaging/src/**` (`#[cfg(test)]`) | `cargo test --lib`, CI |
| Integration | A package with its real neighbours: importer + imaging, engine-siril + fake `siril-cli` | Vitest | `packages/<pkg>/test/*.int.test.ts` | `pnpm test`, CI |
| End-to-end | The built Electron app, real main process, synthetic library, fake engines | Playwright (`_electron`) | `e2e/*.e2e.ts` | `pnpm test:e2e`, before closing a session, CI |
| Acceptance | Real M31 nights and real tools on Aurélien's PC | Vitest or Playwright, skipped without `ASTRO_DATASET` | `e2e/acceptance/*.e2e.ts` | `pnpm test:acceptance`, at milestones |

Rough share: many unit tests, a few integration tests per engine, one or two end-to-end tests per
screen-level use case, acceptance tests only for the V1 criteria A1–A14.

## Naming: tests carry the use case ID

```ts
describe("F07.2 Frame quality and night events", () => {
  it("UC07.2.4 detects clouds: stars drop far more than the noise explains", () => { … });
});
```

Rust: `fn uc07_1_1_measures_noise_of_synthetic_frame()`.
`pnpm spec:coverage` reads these IDs; `pnpm spec:coverage F07.2` lists the use cases of a feature
with the tests that cover them. A test may cover several use cases (list all IDs in its name).

## Fixtures

- **Never** use or modify the real nights in unit or end-to-end tests. Tests write only in
  `os.tmpdir()` folders created and removed by the test.
- Synthetic frames and nights come from `packages/testkit` (F15.1): small frames (e.g. 256 × 144)
  with a Vespera-like header, scenarios for rising Moon, clouds, sessions, TIFF only, macOS files.
- Real external outputs (Siril logs, `.seq` files, `get -a`, FITS headers) are kept as small text
  files in `packages/testkit/fixtures/`, with the night they come from in the file name.
- Large real data stays in `testdata/` (git-ignored) or in `C:\Astro\Nuits` (acceptance only).

## End-to-end tests

- Launch: `_electron.launch({ args: ["packages/desktop"], env: { ASTRO_CONFIG_DIR: tmp, ASTRO_FAKE_ENGINES: "1" } })`.
  The app reads its configuration folder (and puts Electron's profile) in `ASTRO_CONFIG_DIR` when set.
  The fixtures of `e2e/fixtures.ts` do this: `workspace` (temp config with English settings, a
  library folder, `writeNight`), `app`, `page`, and the helpers `addNight`, `stubChooseFiles`, `reviewable`.
- Drop: call `window.astro.inspect(paths)` (helper `addNight`), or stub the file dialog
  (`stubChooseFiles`) and click "Add a night", rather than simulating OS drag and drop;
  one test checks the overlay with a synthetic `dragenter`.
- Selectors: `getByRole` and `getByText` with the **English** locale; add `data-testid` only when
  no accessible name exists.
- Screenshots of reviewable screens go to `e2e/screenshots/<UC id>.png` (git-ignored) for the
  `ux-reviewer` agent.
- External tools: `ASTRO_FAKE_ENGINES=1` replays recorded logs and writes small outputs.

## Definition of Done

A feature (or the use cases of a session) is done when:

1. Every use case in scope has a test named with its ID, and the test fails without the code
   (checked once, by running it before implementing or by reverting the change).
2. `pnpm typecheck`, `pnpm test`, `cargo test --lib` (if Rust changed) and `pnpm test:e2e` (once the
   harness exists) pass.
3. Conventions hold: English in code; user texts only in `i18n` with en/fr/es; `core` without
   system access; nothing overwritten or deleted outside the app's own files; errors as codes.
4. The `reviewer` agent found no blocking issue; for a screen, the `ux-reviewer` agent checked it
   against the principles P1–P8.
5. `docs/STATUS.md` is updated (status, notes, Next up) and a line is added to `docs/SESSIONS.md`.
6. Anything learned that changes the spec is written in the spec (`/spec-change`), not only in code.

## Commands

```powershell
pnpm typecheck
pnpm test                         # unit + integration
pnpm test -- packages/core        # one package
pnpm test -- -t "UC07.2"          # use cases of a feature
cd packages/imaging; cargo test --lib
pnpm test:e2e                     # builds the app, then Playwright (e2e/*.e2e.ts)
$env:ASTRO_DATASET="C:\Astro\Nuits"; pnpm test:acceptance   # once F15.3 is done
pnpm spec:coverage [F07.2] [--check]
```
