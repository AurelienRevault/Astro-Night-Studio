<!--
SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
SPDX-License-Identifier: AGPL-3.0-or-later
-->

<script setup lang="ts">
import { computed } from "vue";
import type { NightListItem } from "@astro-night-studio/desktop/src/api";
import { duration, monthTitle, nightDate, number } from "../format";
import { lang, t } from "../i18n";
import { go, startAdd, state } from "../store";
import NightStrip from "./NightStrip.vue";
import Stars from "./Stars.vue";

const objectOf = (n: NightListItem) => n.card?.objectName ?? n.folder?.object ?? null;
const objects = computed(() => [...new Set(state.nights.map(objectOf).filter((o): o is string => !!o))].sort());
const shown = computed(() => state.nights.filter((n) => !state.objectFilter || objectOf(n) === state.objectFilter));

/** Nights grouped by month, most recent first; nights not analyzed yet come first. */
const groups = computed(() => {
  const out: { key: string; title: string; nights: NightListItem[] }[] = [];
  for (const n of shown.value) {
    const key = (n.card?.date ?? n.folder?.date ?? "").slice(0, 7);
    let g = out.find((x) => x.key === key);
    if (!g) out.push((g = { key, title: key ? monthTitle(`${key}-01`, lang.value) : "", nights: [] }));
    g.nights.push(n);
  }
  return out.sort((a, b) => (a.key === "" ? -1 : b.key === "" ? 1 : b.key.localeCompare(a.key)));
});

async function choose() {
  void startAdd(await window.astro.chooseFiles());
}

function status(n: NightListItem): string | null {
  const job = state.jobs[n.id];
  if (job?.phase === "measuring") return t().nights.measuring(job.done, job.total);
  if (job?.phase === "copying") return t().night.copying(job.done, job.total);
  if (job?.phase === "reading") return t().nights.reading;
  if (job?.phase === "queued") return t().nights.queued;
  if (n.status === "analyzing") return t().nights.analyzing;
  if (n.status === "error") return n.error === "vendor-stack-only" ? t().nights.vendorStackOnly : n.error === "no-frames" ? t().nights.noFrames : t().nights.failed;
  if (!n.card) return t().nights.notAnalyzed;
  return null;
}

async function ignore(n: NightListItem) {
  const name = [objectOf(n), n.card?.date ?? n.folder?.date ? nightDate((n.card?.date ?? n.folder?.date)!, lang.value) : null].filter(Boolean).join(", ");
  if (!window.confirm(t().nights.ignoreConfirm(name))) return;
  try {
    await window.astro.ignoreNight(n.id);
  } catch (e) {
    window.alert(e instanceof Error ? e.message : String(e));
  }
}

function progress(n: NightListItem): number | null {
  const job = state.jobs[n.id];
  return (job?.phase === "measuring" || job?.phase === "copying") && job.total ? job.done / job.total : null;
}
</script>

<template>
  <section class="page">
    <header class="head">
      <h1>{{ t().nights.title }}</h1>
      <span class="faint num">{{ t().nights.count(shown.length) }}</span>
      <select v-if="objects.length > 1" v-model="state.objectFilter" class="input filter" :aria-label="t().nights.filterAll">
        <option :value="null">{{ t().nights.filterAll }}</option>
        <option v-for="o in objects" :key="o" :value="o">{{ o }}</option>
      </select>
      <span class="spacer" />
      <button class="btn primary" @click="choose">{{ t().nights.add }}</button>
    </header>

    <div v-if="!state.nights.length" class="empty">
      <h2>{{ t().nights.emptyTitle }}</h2>
      <p class="muted">{{ t().nights.emptyBody }}</p>
      <button class="btn" @click="choose">{{ t().nights.choose }}</button>
    </div>

    <div v-for="g in groups" :key="g.key" class="month">
      <h2 v-if="g.title" class="month-title">{{ g.title }}</h2>
      <ul class="rows">
        <li v-for="n in g.nights" :key="n.id" class="item">
          <button class="row" @click="go({ name: 'night', id: n.id })">
            <span class="date">
              <template v-if="n.card ?? n.folder">{{ nightDate((n.card?.date ?? n.folder?.date)!, lang) }}</template>
              <template v-else>…</template>
            </span>
            <span class="object">{{ objectOf(n) ?? "" }}</span>
            <span class="strip-col">
              <NightStrip v-if="n.card && !status(n)" :strip="n.card.strip" />
              <span v-else class="status">
                <span>{{ status(n) }}</span>
                <span v-if="progress(n) !== null" class="bar"><span :style="{ width: `${(progress(n) ?? 0) * 100}%` }" /></span>
              </span>
            </span>
            <span class="rating">
              <template v-if="n.card">
                <Stars :stars5="n.card.stars5" :score10="n.card.score10" />
                <span class="num score">{{ number(n.card.score10, lang) }}</span>
              </template>
            </span>
            <span class="exposure num muted">
              <template v-if="n.card">{{ t().nights.kept(duration(n.card.keptExposureS, lang), duration(n.card.totalExposureS, lang)) }}</template>
            </span>
            <span class="mode faint" :title="n.mode === 'referenced' ? t().nights.referenced : t().nights.organized">
              <svg v-if="n.mode === 'referenced'" width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d="M6.5 9.5l3-3M5 7.5 3.6 8.9a2.5 2.5 0 0 0 3.5 3.5L8.5 11M11 8.5l1.4-1.4a2.5 2.5 0 0 0-3.5-3.5L7.5 5" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" /></svg>
              <svg v-else width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d="M2 4.5h4l1.5 1.5H14v6.5H2z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" /></svg>
            </span>
          </button>
          <button class="ignore" :title="t().nights.ignore" :aria-label="t().nights.ignore" @click="ignore(n)">
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M1.6 8s2.4-4.3 6.4-4.3S14.4 8 14.4 8s-2.4 4.3-6.4 4.3S1.6 8 1.6 8z" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round" /><circle cx="8" cy="8" r="1.9" fill="none" stroke="currentColor" stroke-width="1.3" /><path d="M2.5 13.5l11-11" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" /></svg>
          </button>
        </li>
      </ul>
    </div>
  </section>
</template>

<style scoped>
.page { padding: 1.6rem 2rem 3rem; max-width: 1180px; }
.head { display: flex; align-items: baseline; gap: 1rem; margin-bottom: 1.6rem; }
.head h1 { font-size: var(--step-3); font-weight: 650; letter-spacing: -0.01em; }
.filter { align-self: center; }
.spacer { flex: 1; }
.empty { display: grid; gap: 0.9rem; justify-items: start; max-width: 34rem; padding: 2.5rem 0; }
.empty h2 { font-size: var(--step-2); }
.month { margin-bottom: 1.8rem; }
.month-title { font-size: var(--step-0); color: var(--ink-2); font-weight: 600; margin-bottom: 0.4rem; }
.rows { list-style: none; margin: 0; padding: 0; border-top: 1px solid var(--line); }
.item { display: grid; grid-template-columns: 1fr 2rem; align-items: stretch; border-bottom: 1px solid var(--line); }
.item:hover { background: var(--sky-1); }
.ignore { border: 0; background: transparent; color: var(--ink-3); cursor: pointer; border-radius: var(--radius); display: grid; place-items: center; }
.ignore:hover { color: var(--ink); background: var(--sky-2); }
.row {
  width: 100%; display: grid; align-items: center; gap: 1.2rem;
  grid-template-columns: 14.5rem 6rem minmax(8rem, 1fr) 8rem 14rem 1rem;
  padding: 0.75rem 0.5rem; border: 0;
  background: transparent; text-align: left; cursor: pointer;
}

.date { text-transform: none; }
.object { font-weight: 600; }
.rating { display: inline-flex; align-items: center; gap: 0.5rem; }
.score { color: var(--ink-2); font-size: var(--step--1); }
.exposure { font-size: var(--step--1); }
.status { display: grid; gap: 0.3rem; font-size: var(--step--1); color: var(--ink-2); }
.bar { height: 4px; background: var(--line); border-radius: 2px; overflow: hidden; }
.bar span { display: block; height: 100%; background: var(--ink-2); }
.mode { display: inline-flex; }
</style>
