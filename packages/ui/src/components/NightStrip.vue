<!--
SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
SPDX-License-Identifier: AGPL-3.0-or-later
-->

<script setup lang="ts">
import { verdictLabel } from "@astro-night-studio/i18n";
import { computed } from "vue";
import { lang } from "../i18n";

// The night from dusk to dawn in ten slices, each with its most frequent verdict.
const props = defineProps<{ strip: ("good" | "fair" | "poor")[] }>();
const label = computed(() => props.strip.map((v) => verdictLabel(v, lang.value)).join(", "));
</script>

<template>
  <span class="strip" role="img" :aria-label="label">
    <span v-for="(v, i) in strip" :key="i" :class="['cell', v]" :title="verdictLabel(v, lang)" />
  </span>
</template>

<style scoped>
.strip { display: inline-flex; gap: 2px; width: 100%; height: 10px; }
.cell { flex: 1; background: var(--line); }
.cell:first-child { border-radius: 4px 0 0 4px; }
.cell:last-child { border-radius: 0 4px 4px 0; }
.good { background: var(--good); }
.fair { background: var(--fair); }
.poor { background: var(--poor); opacity: 0.85; }
</style>
