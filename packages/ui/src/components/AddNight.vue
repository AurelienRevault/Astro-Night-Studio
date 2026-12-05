<!--
SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
SPDX-License-Identifier: AGPL-3.0-or-later
-->

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { duration, nightDate } from "../format";
import { lang, t } from "../i18n";
import { cancelAdd, confirmAdd, state } from "../store";

const p = computed(() => state.pending!);
const ins = computed(() => p.value.inspection);
const sites = computed(() => state.settings?.sites ?? []);
const overlapCount = computed(() => ins.value?.overlaps.reduce((n, o) => n + o.count, 0) ?? 0);
const library = computed(() => state.settings?.libraryPath ?? null);
const canCreate = computed(() => p.value.state === "ready" && !!ins.value?.frames.length && !!ins.value.instrumentId && !!library.value);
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

/** Folder shown shortened from the start, keeping its end readable. */
function short(path: string): string {
  return path.length > 60 ? `…${path.slice(-58)}` : path;
}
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
              <span class="path" :title="s.folder">{{ short(s.folder) }}</span>
              <span class="faint num">{{ t().add.found(s.count) }}</span>
            </span>
          </dd>
        </dl>

        <div class="field">
          <label for="site">{{ t().add.site }}</label>
          <select id="site" v-model="p.siteId" class="input">
            <option v-if="!sites.length" :value="null">{{ t().add.noSite }}</option>
            <option v-for="s in sites" :key="s.id" :value="s.id">{{ s.name }}</option>
          </select>
        </div>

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
.dialog[open] { display: grid; gap: 1.1rem; }
.dialog::backdrop { background: rgba(8, 11, 30, 0.7); }
h2 { font-size: var(--step-1); }
.lead { display: grid; gap: 0.2rem; }
.object { font-size: var(--step-3); font-weight: 700; line-height: 1; letter-spacing: -0.01em; }
.date { color: var(--ink-2); font-size: var(--step-1); }
.date::first-letter { text-transform: uppercase; }
.facts { display: grid; grid-template-columns: 8rem 1fr; gap: 0.5rem 1rem; margin: 0; }
.facts dt { color: var(--ink-2); }
.facts dd { margin: 0; display: grid; gap: 0.2rem; }
.session { display: flex; gap: 0.8rem; justify-content: space-between; }
.path { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.warn { color: var(--fair); }
.where { display: grid; gap: 0.45rem; padding: 0.8rem 0.9rem; border-radius: 8px; background: var(--sky-0); }
.path-strong { word-break: break-all; }
.check { display: flex; gap: 0.5rem; align-items: center; }
.note { font-size: var(--step--1); }
.buttons { display: flex; justify-content: flex-end; gap: 0.6rem; }
</style>
