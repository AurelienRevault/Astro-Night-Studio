<!--
SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
SPDX-License-Identifier: AGPL-3.0-or-later
-->

<script setup lang="ts">
import { SUPPORTED_LANGS, type Lang } from "@astro-night-studio/i18n";
import { computed, onMounted, ref } from "vue";
import type { IgnoredNight } from "@astro-night-studio/desktop/src/api";
import { nightDate, number } from "../format";
import { LANG_NAMES, lang, t } from "../i18n";
import { saveSettings, state } from "../store";
import SiteDialog from "./SiteDialog.vue";

const s = computed(() => state.settings);
const ignored = ref<IgnoredNight[]>([]);
/** The New site window (same as in the import). */
const addingSite = ref(false);
onMounted(async () => (ignored.value = await window.astro.ignoredNights()));
async function unignore(h: IgnoredNight) {
  await window.astro.unignoreNight(h.dataDir);
  ignored.value = await window.astro.ignoredNights();
}

async function setLanguage(l: Lang) {
  if (s.value) await saveSettings({ ...s.value, language: l });
}
async function chooseLibrary() {
  const dir = await window.astro.chooseFolder();
  if (dir && s.value) await saveSettings({ ...s.value, libraryPath: dir });
}
async function makeDefault(id: string) {
  if (s.value) await saveSettings({ ...s.value, defaultSiteId: id });
}
</script>

<template>
  <section v-if="s" class="page">
    <h1>{{ t().settings.title }}</h1>

    <div class="block">
      <h2>{{ t().settings.language }}</h2>
      <div class="langs" role="radiogroup" :aria-label="t().settings.language">
        <button v-for="l in SUPPORTED_LANGS" :key="l" class="btn" :class="{ on: lang === l }" role="radio" :aria-checked="lang === l" @click="setLanguage(l)">{{ LANG_NAMES[l] }}</button>
      </div>
    </div>

    <div class="block">
      <h2>{{ t().settings.library }}</h2>
      <p class="path">{{ s.libraryPath ?? t().settings.none }}</p>
      <p class="muted help">{{ t().settings.libraryHelp }}</p>
      <button class="btn" @click="chooseLibrary">{{ t().settings.choose }}</button>
    </div>

    <div class="block">
      <h2>{{ t().settings.sites }}</h2>
      <ul class="sites">
        <li v-for="site in s.sites" :key="site.id">
          <span class="site-name">{{ site.name }}</span>
          <span class="muted num">{{ number(site.latitudeDeg, lang, 3) }}°, {{ number(site.longitudeDeg, lang, 3) }}°, {{ site.elevationM }} m</span>
          <span class="faint">{{ site.timeZone }}</span>
          <span v-if="s.defaultSiteId === site.id" class="default">{{ t().settings.default }}</span>
          <button v-else class="btn quiet small" @click="makeDefault(site.id)">{{ t().settings.makeDefault }}</button>
        </li>
      </ul>
      <button class="btn add-site" @click="addingSite = true">{{ t().settings.addSite }}</button>
      <SiteDialog v-if="addingSite" offer-default @saved="addingSite = false" @close="addingSite = false" />
    </div>

    <div v-if="ignored.length" class="block">
      <h2>{{ t().settings.ignored }}</h2>
      <p class="muted help">{{ t().settings.ignoredHelp }}</p>
      <ul class="sites">
        <li v-for="h in ignored" :key="h.dataDir" class="ignored-row">
          <span class="site-name">{{ h.objectName ?? "—" }}</span>
          <span class="muted">{{ h.date ? nightDate(h.date, lang) : "" }}</span>
          <span class="faint path-small" :title="h.dataDir">{{ h.dataDir }}</span>
          <button class="btn quiet small" @click="unignore(h)">{{ t().settings.unignore }}</button>
        </li>
      </ul>
    </div>

    <div class="block">
      <h2>{{ t().settings.data }}</h2>
      <p class="path">{{ state.info?.configDir }}</p>
      <p class="muted help">{{ t().settings.dataHelp }}</p>
    </div>
  </section>
</template>

<style scoped>
.page { padding: 1.6rem 2rem 3rem; max-width: 760px; display: grid; gap: 2rem; }
.page h1 { font-size: var(--step-3); font-weight: 650; }
.block { display: grid; gap: 0.6rem; justify-items: start; }
.block h2 { font-size: var(--step-1); }
.langs { display: flex; gap: 0.4rem; }
.btn.on { border-color: var(--star); color: var(--ink); }
.path { font-size: var(--step-0); word-break: break-all; }
.help { font-size: var(--step--1); max-width: 60ch; }
.sites { list-style: none; margin: 0; padding: 0; width: 100%; }
.sites li { display: grid; grid-template-columns: 10rem 1fr auto auto; gap: 1rem; align-items: center; padding: 0.55rem 0; border-bottom: 1px solid var(--line); }
.site-name { font-weight: 600; }
.sites li.ignored-row { grid-template-columns: 6rem 13rem 1fr auto; }
.path-small { font-size: var(--step--1); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.default { color: var(--star); font-size: var(--step--1); }
.small { font-size: var(--step--1); padding: 0.15em 0.5em; }
.add-site { margin-top: 0.4rem; }
</style>
