<!--
SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
SPDX-License-Identifier: AGPL-3.0-or-later
-->

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import type { NightDetail } from "@astro-night-studio/desktop/src/api";
import { clock, duration, nightDate, number, summaryText } from "../format";
import { lang, t } from "../i18n";
import { refreshNights, state } from "../store";
import { groupByObject } from "../objects";
import QualityChart from "./QualityChart.vue";
import Stars from "./Stars.vue";

const props = defineProps<{ id: string }>();
const backLabel = computed(() => {
  const b = state.backTo;
  if (b.name === "object") return groupByObject(state.nights, lang.value).find((g) => g.key === b.key)?.label ?? t().catalog.title;
  if (b.name === "catalog") return t().catalog.title;
  return t().night.back;
});
const detail = ref<NightDetail | null>(null);
const error = ref<string | null>(null);

async function load() {
  try {
    detail.value = await window.astro.getNight(props.id);
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  }
}
void load();

// reload when this night's analysis finishes
const entry = computed(() => state.nights.find((n) => n.id === props.id) ?? detail.value?.entry ?? null);
watch(() => entry.value?.status, (s, before) => {
  if (s === "ready" && before && before !== "ready") void load();
});

const file = computed(() => detail.value?.file ?? null);
const card = computed(() => entry.value?.card ?? null);
const diag = computed(() => file.value?.diagnostic ?? null);
const tz = computed(() => file.value?.site.timeZone ?? card.value?.timeZone ?? "UTC");
const job = computed(() => state.jobs[props.id]);
const copyError = computed(() => state.lastErrors[props.id] ?? null);

const criteria = computed(() => {
  const c = diag.value?.score.criteria;
  if (!c) return [];
  const L = lang.value;
  const T = t().night;
  return [
    { name: T.depth, ...c.depth, text: c.depth.value === null ? T.notMeasured : T.depthValue(duration(c.depth.value * 3600, L)) },
    { name: T.sharpness, ...c.sharpness, text: c.sharpness.value === null ? T.notMeasured : T.sharpnessValue(number(c.sharpness.value, L)) },
    { name: T.tracking, ...c.tracking, text: c.tracking.value === null ? T.notMeasured : T.trackingValue(number(c.tracking.value, L, 2)) },
    { name: T.sensor, ...c.sensor, text: c.sensor.value === null ? T.notMeasured : T.sensorValue(number(c.sensor.value, L)) },
  ];
});

const folder = computed(() => entry.value?.dataDir ?? null);
/** UC03.2.4 Where the original frames are: the folders the user chose when adding the night. */
const framesFolders = computed(() => detail.value?.framesFolders ?? (folder.value ? [folder.value] : []));

function showFolder() {
  if (folder.value) void window.astro.showInFolder(folder.value);
}
/** Shows a frame of that folder selected in the file explorer (the folder itself if none is known). */
function showFrames(dir: string) {
  const prefix = (dir + (dir.includes("\\") ? "\\" : "/")).toLowerCase();
  const inside = entry.value?.frames?.find((f) => f.toLowerCase().startsWith(prefix));
  void window.astro.showInFolder(inside ?? dir);
}
async function copyFrames() {
  if (window.confirm(t().night.copyConfirm)) await window.astro.copyFrames(props.id);
}

async function analyze(remeasure = false) {
  await window.astro.analyze(props.id, { remeasure });
}

async function remove() {
  const e = entry.value;
  if (!e) return;
  const message = e.mode === "referenced" ? t().night.deleteReferenced(folder.value ?? "") : t().night.deleteOrganized(folder.value ?? "", card.value?.frameCount ?? 0);
  if (!window.confirm(message)) return;
  try {
    await window.astro.removeNight(props.id);
  } catch (err) {
    window.alert(err instanceof Error ? err.message : String(err));
    return;
  }
  await refreshNights();
  state.view = state.backTo.name === "night" ? { name: "nights" } : state.backTo;
}
</script>

<template>
  <section class="page">
    <button class="btn quiet back" @click="state.view = state.backTo">‹ {{ backLabel }}</button>
    <p v-if="error" class="verdict-poor">{{ error }}</p>

    <template v-if="entry">
      <header class="head">
        <div class="title">
          <h1>{{ card?.objectName ?? file?.object.name ?? "…" }}</h1>
          <p class="when">
            <template v-if="card">{{ t().add.date }} {{ nightDate(card.date, lang) }}</template>
            <template v-if="file?.site.name">, {{ file.site.name }}</template>
          </p>
        </div>
        <div v-if="diag" class="score">
          <Stars :stars5="diag.score.stars5" :score10="diag.score.score10" :size="26" />
          <p class="num"><span class="big">{{ number(diag.score.score10, lang) }}</span><span class="muted"> / 10</span></p>
        </div>
      </header>

      <div v-if="!diag" class="pending">
        <p v-if="job?.phase === 'measuring'">{{ t().nights.measuring(job.done, job.total) }}</p>
        <p v-else-if="job">{{ t().nights.analyzing }}</p>
        <template v-else>
          <p>{{ entry.status === "error" ? `${t().nights.failed} : ${entry.error}` : t().night.notAnalyzedYet }}</p>
          <div class="actions">
            <button class="btn" @click="analyze()">{{ t().night.analyzeNow }}</button>
            <button class="btn quiet danger" @click="remove">{{ t().night.remove }}</button>
          </div>
        </template>
      </div>

      <template v-if="diag && file">
        <p class="summary">{{ summaryText(diag.summary as never, lang, tz) }}</p>

        <div class="panel">
          <div class="panel-head">
            <h2>{{ t().night.quality }}</h2>
            <p class="faint help">{{ t().night.qualityHelp }}</p>
          </div>
          <QualityChart :frames="detail!.frames" :events="diag.events as never" :time-zone="tz" />
        </div>

        <div class="cols">
          <div class="panel">
            <h2>{{ t().night.criteria }}</h2>
            <ul class="criteria">
              <li v-for="c in criteria" :key="c.name">
                <span class="c-name">{{ c.name }}</span>
                <span class="meter" :aria-label="`${c.score ?? '—'} / 10`"><span :style="{ width: `${(c.score ?? 0) * 10}%` }" /></span>
                <span class="num c-score">{{ c.score === null ? "—" : number(c.score, lang) }}</span>
                <span class="c-text muted">{{ c.text }}</span>
                <span class="c-weight faint">{{ t().night.weight(Math.round(c.weight * 100)) }}</span>
              </li>
            </ul>
          </div>

          <div class="panel">
            <dl class="facts">
              <dt>{{ t().night.exposure }}</dt>
              <dd class="num">{{ t().nights.kept(duration(diag.keptExposureS, lang), duration(diag.totalExposureS, lang)) }}</dd>
              <dt>{{ t().night.sessions }}</dt>
              <dd>
                <span v-for="s in diag.sessions" :key="s.name" class="session num">
                  {{ clock(s.startUtc, tz, lang) }} – {{ clock(s.endUtc, tz, lang) }}<span class="faint">, {{ t().add.found(s.frames) }}</span>
                </span>
              </dd>
              <dt>{{ t().night.instrument }}</dt>
              <dd>{{ file.instrument?.name }}</dd>
              <dt>{{ t().night.site }}</dt>
              <dd>{{ file.site.name ?? `${number(file.site.latitudeDeg, lang, 2)}°, ${number(file.site.longitudeDeg, lang, 2)}°` }}</dd>
              <dt>{{ framesFolders.length > 1 ? t().night.framesFolders : t().night.framesFolder }}</dt>
              <dd>
                <span v-for="f in framesFolders" :key="f" class="frames-folder">
                  <span class="path">{{ f }}</span>
                  <button class="btn quiet small" @click="showFrames(f)">{{ t().night.showFiles }}</button>
                </span>
                <span class="faint">{{ entry.mode === "referenced" ? t().nights.referenced : t().nights.organized }}</span>
              </dd>
              <dt>{{ t().night.folder }}</dt>
              <dd>
                <span class="path">{{ folder }}</span>
                <span class="faint">{{ t().night.folderHint }}</span>
                <button class="btn quiet small" @click="showFolder">{{ t().night.showFolder }}</button>
              </dd>
            </dl>
            <p class="faint engine">{{ t().night.engine(file.measureEngine === "rust") }}</p>
          </div>
        </div>

        <p v-if="job?.phase === 'copying'" class="muted">{{ t().night.copying(job.done, job.total) }}</p>
        <p v-if="copyError" class="verdict-poor">{{ copyError }}</p>
        <div class="actions">
          <button v-if="entry.mode === 'referenced'" class="btn" :disabled="!!job" @click="copyFrames">{{ t().night.copy }}</button>
          <button class="btn" :disabled="!!job" @click="analyze(true)">{{ t().night.reanalyze }}</button>
          <button class="btn quiet danger" @click="remove">{{ t().night.remove }}</button>
        </div>
      </template>
    </template>
  </section>
</template>

<style scoped>
.page { padding: 1.2rem 2rem 3rem; max-width: 1180px; }
.back { margin-left: -0.6rem; margin-bottom: 0.8rem; }
.head { display: flex; justify-content: space-between; align-items: flex-end; gap: 2rem; margin-bottom: 1rem; }
.head h1 { font-size: 3rem; font-weight: 700; letter-spacing: -0.02em; line-height: 1; }
.when { color: var(--ink-2); margin-top: 0.5rem; font-size: var(--step-1); }
.when::first-letter { text-transform: uppercase; }
.score { text-align: right; display: grid; gap: 0.2rem; justify-items: end; }
.big { font-size: var(--step-3); font-weight: 650; }
.summary { font-size: var(--step-1); max-width: 62ch; margin-bottom: 1.4rem; }
.pending { display: grid; gap: 0.8rem; justify-items: start; padding: 2rem 0; color: var(--ink-2); }
.panel { background: var(--sky-1); border-radius: 10px; padding: 1.1rem 1.3rem 1.2rem; margin-bottom: 1rem; }
.panel h2 { font-size: var(--step-0); font-weight: 650; }
.panel-head { display: flex; gap: 1.2rem; align-items: baseline; margin-bottom: 0.6rem; }
.help { font-size: var(--step--1); max-width: 70ch; }
.cols { display: grid; grid-template-columns: 1.1fr 1fr; gap: 1rem; }
.criteria { list-style: none; margin: 0.9rem 0 0; padding: 0; display: grid; gap: 0.85rem; }
.criteria li { display: grid; grid-template-columns: 7rem 1fr 2.4rem; grid-template-areas: "name meter score" ". text weight"; gap: 0.15rem 0.8rem; align-items: center; }
.c-name { grid-area: name; }
.meter { grid-area: meter; height: 8px; background: var(--sky-0); border-radius: 4px; overflow: hidden; }
.meter span { display: block; height: 100%; background: var(--star); border-radius: 4px; }
.c-score { grid-area: score; text-align: right; }
.c-text { grid-area: text; font-size: var(--step--1); }
.c-weight { grid-area: weight; font-size: var(--step--1); text-align: right; white-space: nowrap; grid-column: 2 / 4; justify-self: end; }
.facts { display: grid; grid-template-columns: 8rem 1fr; gap: 0.55rem 1rem; margin: 0; }
.facts dt { color: var(--ink-2); }
.facts dd { margin: 0; display: grid; gap: 0.15rem; justify-items: start; }
.small { padding: 0.15em 0.5em; margin-left: -0.5em; font-size: var(--step--1); }
.path { overflow-wrap: anywhere; }
.frames-folder { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0.2rem 0.6rem; }
.engine { font-size: var(--step--1); margin-top: 0.9rem; }
.actions { display: flex; gap: 0.6rem; margin-top: 0.4rem; }
.danger:hover { color: var(--poor); }
@media (max-width: 1000px) { .cols { grid-template-columns: 1fr; } }
</style>
