<!--
SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
SPDX-License-Identifier: AGPL-3.0-or-later
-->

<script setup lang="ts">
import { computed, reactive, watch } from "vue";
import { duration, nightDate } from "../format";
import { lang, t } from "../i18n";
import { groupByObject, objectPicture, type ObjectGroup } from "../objects";
import { go, state } from "../store";
import ObjectGlyph from "./ObjectGlyph.vue";
import Stars from "./Stars.vue";

const groups = computed<ObjectGroup[]>(() => groupByObject(state.nights, lang.value));

// pictures arrive one by one from the main process (made from the user's own images)
const pictures = reactive<Record<string, string | null>>({});
watch(groups, (gs) => gs.forEach((g) => void objectPicture(g.key).then((url) => (pictures[g.key] = url))), { immediate: true });

function open(g: ObjectGroup) {
  go({ name: "object", key: g.key });
}
</script>

<template>
  <div v-if="groups.length" class="grid">
    <button v-for="g in groups" :key="g.key" class="tile" @click="open(g)">
      <span class="picture">
        <img v-if="pictures[g.key]" :src="pictures[g.key]!" :alt="g.label" />
        <ObjectGlyph v-else :type="g.type" />
      </span>
      <span class="name">
        <span class="id">{{ g.label }}</span>
        <span v-if="g.commonName" class="common muted">{{ g.commonName }}</span>
      </span>
      <span class="facts">
        <span class="num">{{ t().objects.nights(g.nights.length) }}</span>
        <span class="num muted">{{ t().objects.exposure(duration(g.keptExposureS, lang)) }}</span>
      </span>
      <span v-if="g.best?.card" class="best">
        <Stars :stars5="g.best.card.stars5" :score10="g.best.card.score10" />
        <span class="faint">{{ t().objects.best }}</span>
      </span>
      <span v-if="g.lastDate" class="last faint">{{ t().objects.last(nightDate(g.lastDate, lang, false)) }}</span>
    </button>
  </div>
</template>

<style scoped>
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(17rem, 1fr)); gap: 1.6rem 1.4rem; }
.tile {
  display: grid; gap: 0.35rem; align-content: start; padding: 0; border: 0; background: transparent;
  text-align: left; cursor: pointer; border-radius: 10px;
}
.picture {
  display: block; aspect-ratio: 16 / 9; border-radius: 10px; overflow: hidden;
  background: radial-gradient(ellipse at 50% 45%, var(--sky-2), var(--sky-0) 75%);
  outline: 1px solid var(--line); outline-offset: -1px; margin-bottom: 0.35rem;
}
.picture img { width: 100%; height: 100%; object-fit: cover; display: block; }
.tile:hover .picture { outline-color: var(--ink-2); }
.name { display: flex; align-items: baseline; gap: 0.6rem; flex-wrap: wrap; }
.id { font-size: var(--step-1); font-weight: 650; }
.common { font-size: var(--step--1); }
.facts { display: flex; gap: 1rem; font-size: var(--step--1); }
.best { display: inline-flex; align-items: center; gap: 0.5rem; font-size: var(--step--1); }
.last { font-size: var(--step--1); }
</style>
