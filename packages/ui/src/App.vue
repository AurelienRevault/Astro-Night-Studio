<!--
SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
SPDX-License-Identifier: AGPL-3.0-or-later
-->

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from "vue";
import AddNight from "./components/AddNight.vue";
import NightList from "./components/NightList.vue";
import NightView from "./components/NightView.vue";
import CatalogView from "./components/CatalogView.vue";
import ObjectView from "./components/ObjectView.vue";
import SettingsView from "./components/SettingsView.vue";
import { t } from "./i18n";
import { go, startAdd, state } from "./store";

// Dropping frames anywhere in the window starts adding a night.
const dragging = ref(false);
let depth = 0;
const hasFiles = (e: DragEvent) => [...(e.dataTransfer?.types ?? [])].includes("Files");
function onEnter(e: DragEvent) {
  if (!hasFiles(e)) return;
  e.preventDefault();
  depth++;
  dragging.value = true;
}
function onLeave() {
  depth = Math.max(0, depth - 1);
  if (depth === 0) dragging.value = false;
}
function onOver(e: DragEvent) {
  if (hasFiles(e)) e.preventDefault();
}
function onDrop(e: DragEvent) {
  e.preventDefault();
  depth = 0;
  dragging.value = false;
  const paths = [...(e.dataTransfer?.files ?? [])].map((f) => window.astro.pathForFile(f)).filter(Boolean);
  void startAdd(paths);
}
onMounted(() => {
  window.addEventListener("dragenter", onEnter);
  window.addEventListener("dragleave", onLeave);
  window.addEventListener("dragover", onOver);
  window.addEventListener("drop", onDrop);
});
onUnmounted(() => {
  window.removeEventListener("dragenter", onEnter);
  window.removeEventListener("dragleave", onLeave);
  window.removeEventListener("dragover", onOver);
  window.removeEventListener("drop", onDrop);
});

// the menu entry a page belongs to (a night opened from the catalog stays under the catalog)
const section = computed(() => {
  const v = state.view.name === "night" ? state.backTo : state.view;
  return v.name === "settings" ? "settings" : v.name === "catalog" || v.name === "object" ? "catalog" : "nights";
});
</script>

<template>
  <div class="shell">
    <nav class="rail" :aria-label="t().appName">
      <div class="brand">
        <svg viewBox="0 0 32 32" width="28" height="28" aria-hidden="true">
          <path d="M3 22 Q16 4 29 22" fill="none" stroke="var(--ink-3)" stroke-width="1.5" />
          <circle cx="16" cy="11" r="2.2" fill="var(--star)" />
          <path d="M3 25 H29" stroke="var(--line)" stroke-width="1.5" />
        </svg>
        <span>{{ t().appName }}</span>
      </div>
      <button class="nav" :class="{ on: section === 'nights' }" @click="go({ name: 'nights' })">{{ t().nav.nights }}</button>
      <button class="nav" :class="{ on: section === 'catalog' }" @click="go({ name: 'catalog' })">{{ t().nav.catalog }}</button>
      <button class="gear" :class="{ on: section === 'settings' }" :title="t().nav.settings" :aria-label="t().nav.settings" @click="go({ name: 'settings' })">
        <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 8.6a3.4 3.4 0 1 0 0 6.8 3.4 3.4 0 0 0 0-6.8z" fill="none" stroke="currentColor" stroke-width="1.6" />
          <path d="M19.4 13.5a7.6 7.6 0 0 0 0-3l2-1.6-2-3.4-2.4.9a7.6 7.6 0 0 0-2.6-1.5L14 2.4h-4l-.4 2.5A7.6 7.6 0 0 0 7 6.4l-2.4-.9-2 3.4 2 1.6a7.6 7.6 0 0 0 0 3l-2 1.6 2 3.4 2.4-.9a7.6 7.6 0 0 0 2.6 1.5l.4 2.5h4l.4-2.5a7.6 7.6 0 0 0 2.6-1.5l2.4.9 2-3.4z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" />
        </svg>
      </button>
    </nav>
    <main class="main">
      <NightList v-if="state.view.name === 'nights'" />
      <NightView v-else-if="state.view.name === 'night'" :id="state.view.id" :key="state.view.id" />
      <CatalogView v-else-if="state.view.name === 'catalog'" />
      <ObjectView v-else-if="state.view.name === 'object'" :object-key="state.view.key" :key="state.view.key" />
      <SettingsView v-else />
    </main>
    <div v-if="dragging" class="drop" aria-hidden="true">
      <div class="drop-target">
        <p class="drop-title">{{ t().add.drop }}</p>
        <p class="muted">{{ t().add.dropHint }}</p>
      </div>
    </div>
    <AddNight v-if="state.pending" />
  </div>
</template>

<style scoped>
.shell { display: grid; grid-template-columns: 216px 1fr; height: 100%; }
.rail { display: flex; flex-direction: column; gap: 0.25rem; padding: 1.1rem 0.75rem; border-right: 1px solid var(--line); background: var(--sky-0); }
.brand { display: flex; align-items: center; gap: 0.6rem; padding: 0 0.5rem 1.4rem; font-weight: 600; }
.nav { text-align: left; padding: 0.5rem 0.75rem; border: 0; border-radius: var(--radius); background: transparent; color: var(--ink-2); cursor: pointer; }
.nav:hover { color: var(--ink); background: var(--sky-1); }
.nav.on { color: var(--ink); background: var(--sky-1); box-shadow: inset 3px 0 0 var(--star); }
.gear { margin-top: auto; align-self: flex-start; display: grid; place-items: center; width: 2.4rem; height: 2.4rem; border: 0; border-radius: var(--radius); background: transparent; color: var(--ink-3); cursor: pointer; }
.gear:hover { color: var(--ink); background: var(--sky-1); }
.gear.on { color: var(--star); background: var(--sky-1); }
.main { overflow: auto; }
.drop { position: fixed; inset: 0; display: grid; place-items: center; background: rgba(14, 19, 48, 0.82); z-index: 20; }
.drop-target { padding: 3rem 4rem; border: 2px dashed var(--ink-2); border-radius: 14px; text-align: center; display: grid; gap: 0.5rem; }
.drop-title { font-size: var(--step-2); font-weight: 600; }
</style>
