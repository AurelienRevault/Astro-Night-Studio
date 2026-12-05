# Contributing to Astro Night Studio

Thank you for helping! Bug reports, test nights from other smart telescopes, translations
and code are all welcome.

## Before you start

- Read `README.md` (setup, commands) and `CLAUDE.md` (conventions).
- For anything bigger than a small fix, open an issue first so we can agree on the approach.
- Everything in the repository is in English: identifiers, comments, commit messages, docs.
  User-facing texts live in `packages/i18n` only, always in English, French and Spanish.

## License and Contributor License Agreement

Astro Night Studio is licensed under the **GNU Affero General Public License v3.0 or later**
(`AGPL-3.0-or-later`, see `LICENSE`).

Before your first pull request can be merged, you need to sign the
[Contributor License Agreement](CLA.md). It takes one comment on your pull request, and
only once. You keep the copyright on your work; the CLA grants the project owner the right to
distribute it under the AGPL and under other terms (for example a commercial license), which
keeps the project sustainable. The project owner commits to always publishing your
contributions under an open source license too.

## Source file headers

Every new source file (`.ts`, `.vue`, `.rs`, `.js`, `.mjs`) starts with:

```ts
// SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
```

In `.vue` files, use an HTML comment:

```html
<!--
SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
SPDX-License-Identifier: AGPL-3.0-or-later
-->
```

`pnpm license:headers` adds missing headers automatically.

## Third-party code

Do not copy code from other projects without saying so in the pull request. Code under a
license that is not compatible with the AGPL v3 (for example most proprietary or
"non-commercial" licenses) cannot be accepted. Siril, GraXpert and StarNet are run as
separate programs; do not embed their code in this repository.

## Pull requests

1. Fork, create a branch, make your change with tests (`pnpm test`, `pnpm typecheck`).
2. Tests carry the use case ID in their name (see `docs/testing/strategy.md`).
3. Open the pull request, sign the CLA when the bot asks, and describe what you changed.
