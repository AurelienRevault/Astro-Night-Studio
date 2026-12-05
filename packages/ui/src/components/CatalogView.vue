<!--
SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
SPDX-License-Identifier: AGPL-3.0-or-later
-->

<script setup lang="ts">
import { computed } from "vue";
import { lang, t } from "../i18n";
import { groupByObject } from "../objects";
import { state } from "../store";
import ObjectGrid from "./ObjectGrid.vue";

const count = computed(() => groupByObject(state.nights, lang.value).length);
</script>

<template>
  <section class="page">
    <header class="head">
      <h1>{{ t().catalog.title }}</h1>
      <span class="faint num">{{ t().objects.count(count) }}</span>
    </header>
    <p v-if="!count" class="muted empty">{{ t().catalog.empty }}</p>
    <ObjectGrid />
  </section>
</template>

<style scoped>
.page { padding: 1.6rem 2rem 3rem; max-width: 1180px; }
.head { display: flex; align-items: baseline; gap: 1rem; margin-bottom: 1.6rem; }
.head h1 { font-size: var(--step-3); font-weight: 650; letter-spacing: -0.01em; }
.empty { max-width: 40rem; }
</style>
