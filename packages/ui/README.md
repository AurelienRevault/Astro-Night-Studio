# @astro-night-studio/ui

The interface of the desktop app (Vue 3, Vite). It only talks to the main process through
`window.astro` (see `packages/desktop/src/api.ts`), so it has no direct file system access.

Texts are in `src/i18n.ts` (English, French, Spanish); night summaries come from `@astro-night-studio/i18n`.
