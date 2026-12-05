<!--
SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
SPDX-License-Identifier: AGPL-3.0-or-later
-->

<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from "vue";
import { duration, nightDate } from "../format";
import { lang, t } from "../i18n";
import { cancelAdd, confirmAdd, state } from "../store";
import SiteDialog from "./SiteDialog.vue";

const p = computed(() => state.pending!);
const ins = computed(() => p.value.inspection);
const sites = computed(() => state.settings?.sites ?? []);
const overlapCount = computed(() => ins.value?.overlaps.reduce((n, o) => n + o.count, 0) ?? 0);
const library = computed(() => state.settings?.libraryPath ?? null);

/** UC05.2.2 "New site…" opens the New site window over the import, without leaving it. */
// site ids are made of a-z, 0-9 and "-" only (siteIdOf): this value never matches a site
const NEW_SITE = "__new-site__";
const addingSite = ref(false);
const siteChoice = computed({
  // the list keeps showing the chosen site while the window is open
  get: () => p.value.siteId,
  set: (v: string | null) => {
    if (v === NEW_SITE) {
      addingSite.value = true;
      // the site did not change: put the list back on it by hand
      if (siteSelect.value) siteSelect.value.value = p.value.siteId ?? "";
    } else p.value.siteId = v;
    savedSite.value = null;
  },
});
/** Said once the new site is saved (and whether it became the default site, as the first one does). */
const savedSite = ref<{ name: string; isDefault: boolean } | null>(null);
const siteSelect = ref<HTMLSelectElement | null>(null);
async function closeSiteForm() {
  addingSite.value = false;
  await nextTick();
  siteSelect.value?.focus();
}
async function siteSaved(id: string, name: string) {
  p.value.siteId = id;
  savedSite.value = { name, isDefault: state.settings?.defaultSiteId === id };
  await closeSiteForm();
}

const canCreate = computed(
  () => p.value.state === "ready" && !addingSite.value && !!ins.value?.frames.length && !!ins.value.instrumentId && !!library.value,
);
/** Where the night's folder will be created (the app may add _2 if it is taken). */
const target = computed(() => {
  const i = ins.value;
  if (!library.value || !i?.date) return null;
  const obj = (i.objectName ?? "Unknown").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9+_-]+/g, "") || "Unknown";
  const sep = library.value.includes("\\") ? "\\" : "/";
  return [library.value, obj, i.date].join(sep);
});

const dialog = ref<HTMLDialogElement | null>(null);
onMounted(() => dialog.value?.showModal());
</script>

<template>
  <dialog ref="dialog" class="dialog" :aria-label="t().add.title" @cancel.prevent="cancelAdd">
    <h2>{{ t().add.title }}</h2>

    <p v-if="p.state === 'reading'" class="muted">{{ t().add.reading }}</p>
    <p v-else-if="p.state === 'error'" class="verdict-poor">{{ p.error }}</p>

    <template v-else-if="ins">
      <p v-if="!ins.frames.length" class="warn">{{ t().add.noFrames }}</p>
      <template v-else>
        <div class="lead">
          <span class="object">{{ ins.objectName ?? t().add.unknownObject }}</span>
          <span v-if="ins.date" class="date">{{ t().add.date }} {{ nightDate(ins.date, lang) }}</span>
        </div>
        <dl class="facts">
          <dt>{{ t().night.frames }}</dt>
          <dd class="num">{{ t().add.found(ins.frames.length) }}</dd>
          <dt>{{ t().add.exposure }}</dt>
          <dd class="num">{{ duration(ins.totalExposureS, lang) }}</dd>
          <dt>{{ t().add.instrument }}</dt>
          <dd>{{ ins.instrumentName ?? "—" }}</dd>
          <dt>{{ t().add.sessions }}</dt>
          <dd>
            <span v-for="s in ins.sessions" :key="s.folder" class="session">
              <span class="path" :title="s.folder">{{ s.name }}</span>
              <span class="faint num">{{ t().add.found(s.count) }}</span>
            </span>
          </dd>
        </dl>

        <div class="field">
          <label for="site">{{ t().add.site }}</label>
          <select id="site" ref="siteSelect" v-model="siteChoice" class="input">
            <option v-if="!sites.length" :value="null">{{ t().add.noSite }}</option>
            <option v-for="s in sites" :key="s.id" :value="s.id">{{ s.name }}</option>
            <option :value="NEW_SITE">{{ t().add.newSite }}</option>
          </select>
        </div>
        <p class="saved-site" role="status">{{ savedSite ? t().add.siteSaved(savedSite.name, savedSite.isDefault) : "" }}</p>
        <SiteDialog v-if="addingSite" in-import @saved="siteSaved" @close="closeSiteForm" />

        <div class="where">
          <p v-if="target">{{ t().add.folder }} <span class="path-strong">{{ target }}</span></p>
          <p v-else class="warn">{{ t().add.noLibrary }}</p>
          <label class="check"><input v-model="p.copyFrames" type="checkbox" :disabled="!target" /> {{ t().add.copy }}</label>
          <p class="faint note">{{ p.copyFrames ? t().add.copyHint : t().add.referenceHint }}</p>
        </div>

        <p v-if="!ins.instrumentId" class="warn">{{ t().add.unknownInstrument }}</p>
        <p v-if="ins.unreadable.length" class="warn">{{ t().add.unreadable(ins.unreadable.length) }}</p>
        <p v-if="ins.ignoredFiles" class="faint note">{{ t().add.ignored(ins.ignoredFiles) }}</p>
        <p v-if="overlapCount" class="warn">{{ t().add.overlap(overlapCount) }}</p>
        <p v-for="n in ins.sameHours" :key="n.id" class="warn">{{ t().add.sameHours(nightDate(n.date, lang)) }}</p>
        <p v-if="p.error" class="verdict-poor">{{ p.error === "library-folder-missing" ? t().add.noLibrary : p.error }}</p>
      </template>
    </template>

    <div class="buttons">
      <button class="btn quiet" @click="cancelAdd">{{ t().add.cancel }}</button>
      <button class="btn primary" :disabled="!canCreate" @click="confirmAdd">{{ t().add.create }}</button>
    </div>
  </dialog>
</template>

<style scoped>
.dialog {
  width: min(640px, 92vw); padding: 1.5rem 1.7rem; border: 1px solid var(--line); border-radius: 12px;
  background: var(--sky-1); color: var(--ink);
}
/* minmax(0, …): long paths must wrap or ellipse inside the dialog, never widen it */
.dialog[open] { display: grid; grid-template-columns: minmax(0, 1fr); gap: 1.1rem; }
.dialog::backdrop { background: rgba(8, 11, 30, 0.7); }
h2 { font-size: var(--step-1); }
.lead { display: grid; gap: 0.2rem; }
.object { font-size: var(--step-3); font-weight: 700; line-height: 1; letter-spacing: -0.01em; }
.date { color: var(--ink-2); font-size: var(--step-1); }
.date::first-letter { text-transform: uppercase; }
.facts { display: grid; grid-template-columns: 8rem minmax(0, 1fr); gap: 0.5rem 1rem; margin: 0; }
.facts dt { color: var(--ink-2); }
.facts dd { margin: 0; display: grid; gap: 0.2rem; min-width: 0; }
.session { display: flex; gap: 0.8rem; justify-content: space-between; min-width: 0; }
.path { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.session .num { flex: none; white-space: nowrap; }
.warn { color: var(--fair); }
.where { display: grid; gap: 0.45rem; padding: 0.8rem 0.9rem; border-radius: 8px; background: var(--sky-0); }
.path-strong { overflow-wrap: anywhere; }
.check { display: flex; gap: 0.5rem; align-items: center; }
.note { font-size: var(--step--1); }
/* the main action stays in view when the dialog scrolls (long plan, new site form) */
.buttons {
  display: flex; justify-content: flex-end; align-items: center; gap: 0.6rem;
  position: sticky; bottom: -1.5rem; margin: 0 -1.7rem -1.5rem; padding: 0.8rem 1.7rem 1.5rem; background: var(--sky-1);
}
.saved-site { margin: -0.6rem 0 0; font-size: var(--step--1); color: var(--good, var(--ink-2)); }
.saved-site:empty { margin-top: -1.1rem; }
</style>
