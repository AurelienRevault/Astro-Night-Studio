<!--
SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
SPDX-License-Identifier: AGPL-3.0-or-later
-->

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { duration, nightDate, number } from "../format";
import { lang, t } from "../i18n";
import { groupByObject, objectPicture } from "../objects";
import { go, state } from "../store";
import NightStrip from "./NightStrip.vue";
import ObjectGlyph from "./ObjectGlyph.vue";
import Stars from "./Stars.vue";

const props = defineProps<{ objectKey: string }>();
const group = computed(() => groupByObject(state.nights, lang.value).find((g) => g.key === props.objectKey) ?? null);
const picture = ref<string | null>(null);
watch(() => props.objectKey, (k) => void objectPicture(k).then((url) => (picture.value = url)), { immediate: true });

const period = computed(() => {
  const g = group.value;
  if (!g?.firstDate || !g.lastDate) return null;
  return t().object.periodValue(nightDate(g.firstDate, lang.value, false), nightDate(g.lastDate, lang.value, false));
});

function showInNights() {
  state.objectFilter = group.value?.nights[0]?.card?.objectName ?? group.value?.nights[0]?.folder?.object ?? null;
  go({ name: "nights" });
}
</script>

<template>
  <section class="page">
    <button class="btn quiet back" @click="go({ name: 'catalog' })">‹ {{ t().catalog.title }}</button>
    <template v-if="group">
      <div class="hero">
        <figure class="picture">
          <img v-if="picture" :src="picture" :alt="group.label" />
          <ObjectGlyph v-else :type="group.type" />
          <figcaption class="faint">{{ picture ? t().object.pictureFrom : t().object.noPicture }}</figcaption>
        </figure>
        <div class="about">
          <h1>{{ group.label }}</h1>
          <p v-if="group.commonName" class="common">{{ group.commonName }}</p>
          <p v-if="group.type" class="muted">{{ t().object.types[group.type] ?? group.type }}</p>
          <dl class="facts">
            <dt>{{ t().object.nights }}</dt>
            <dd class="num">{{ group.nights.length }}</dd>
            <dt>{{ t().object.exposure }}</dt>
            <dd class="num">{{ duration(group.keptExposureS, lang) }}<span class="faint"> / {{ duration(group.totalExposureS, lang) }}</span></dd>
            <dt>{{ t().object.darkSky }}</dt>
            <dd class="num">{{ duration(group.effectiveExposureS, lang) }}</dd>
            <dt v-if="period">{{ t().object.period }}</dt>
            <dd v-if="period">{{ period }}</dd>
            <dt v-if="group.best?.card">{{ t().object.bestNight }}</dt>
            <dd v-if="group.best?.card">
              <button class="link" @click="go({ name: 'night', id: group.best.id })">{{ nightDate(group.best.card.date, lang, false) }}</button>
              <Stars :stars5="group.best.card.stars5" :score10="group.best.card.score10" />
            </dd>
          </dl>
        </div>
      </div>

      <div class="nights-head">
        <h2>{{ t().object.nightsTitle }}</h2>
        <button class="btn quiet small" @click="showInNights">{{ t().object.showInNights }}</button>
      </div>
      <ul class="rows">
        <li v-for="n in group.nights" :key="n.id">
          <button class="row" @click="go({ name: 'night', id: n.id })">
            <span>{{ nightDate((n.card?.date ?? n.folder?.date)!, lang) }}</span>
            <span>
              <NightStrip v-if="n.card" :strip="n.card.strip" />
              <span v-else class="faint small-text">{{ n.error === "vendor-stack-only" ? t().nights.vendorStackOnly : n.status === "error" ? t().nights.failed : t().nights.notAnalyzed }}</span>
            </span>
            <span class="rating">
              <template v-if="n.card"><Stars :stars5="n.card.stars5" :score10="n.card.score10" /><span class="num faint">{{ number(n.card.score10, lang) }}</span></template>
            </span>
            <span class="num muted small-text">
              <template v-if="n.card">{{ t().nights.kept(duration(n.card.keptExposureS, lang), duration(n.card.totalExposureS, lang)) }}</template>
            </span>
            <span class="muted small-text">{{ n.card?.siteName ?? "" }}</span>
          </button>
        </li>
      </ul>
    </template>
  </section>
</template>

<style scoped>
.page { padding: 1.2rem 2rem 3rem; max-width: 1180px; }
.back { margin-left: -0.6rem; margin-bottom: 0.8rem; }
.hero { display: grid; grid-template-columns: minmax(0, 1.35fr) minmax(16rem, 1fr); gap: 2rem; align-items: start; margin-bottom: 2.2rem; }
.picture { margin: 0; display: grid; gap: 0.5rem; }
.picture img, .picture :deep(svg) {
  width: 100%; aspect-ratio: 16 / 9; object-fit: cover; border-radius: 12px; display: block;
  background: radial-gradient(ellipse at 50% 45%, var(--sky-2), var(--sky-0) 75%);
}
figcaption { font-size: var(--step--1); }
.about h1 { font-size: 3rem; font-weight: 700; letter-spacing: -0.02em; line-height: 1; }
.common { font-size: var(--step-1); margin-top: 0.5rem; }
.about .muted { margin-top: 0.2rem; }
.facts { display: grid; grid-template-columns: auto 1fr; gap: 0.55rem 1.2rem; margin: 1.4rem 0 0; }
.facts dt { color: var(--ink-2); }
.facts dd { margin: 0; display: flex; align-items: center; gap: 0.6rem; }
.link { border: 0; background: none; padding: 0; color: var(--ink); text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
.nights-head { display: flex; align-items: baseline; gap: 1rem; margin-bottom: 0.5rem; }
.nights-head h2 { font-size: var(--step-1); }
.small { font-size: var(--step--1); padding: 0.15em 0.5em; }
.rows { list-style: none; margin: 0; padding: 0; border-top: 1px solid var(--line); }
.row {
  width: 100%; display: grid; align-items: center; gap: 1.2rem; grid-template-columns: 15rem minmax(8rem, 1fr) 8rem 14rem 6rem;
  padding: 0.7rem 0.5rem; border: 0; border-bottom: 1px solid var(--line); background: transparent; text-align: left; cursor: pointer;
}
.row:hover { background: var(--sky-1); }
.rating { display: inline-flex; align-items: center; gap: 0.5rem; }
.small-text { font-size: var(--step--1); }
@media (max-width: 1000px) { .hero { grid-template-columns: 1fr; } }
</style>
