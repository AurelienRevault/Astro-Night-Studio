<!--
SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
SPDX-License-Identifier: AGPL-3.0-or-later
-->

<script setup lang="ts">
import { computed } from "vue";

// A rating like a film's: 0 to 5 stars in half steps; the exact score shows on hover.
const props = defineProps<{ stars5: number; score10?: number; size?: number }>();
const fills = computed(() => [0, 1, 2, 3, 4].map((i) => Math.max(0, Math.min(1, props.stars5 - i))));
const px = computed(() => props.size ?? 14);
const label = computed(() => `${props.stars5} / 5${props.score10 !== undefined ? ` (${props.score10} / 10)` : ""}`);
let uid = Math.random().toString(36).slice(2, 8);
</script>

<template>
  <span class="stars" role="img" :aria-label="label" :title="label">
    <svg v-for="(f, i) in fills" :key="i" :width="px" :height="px" viewBox="0 0 24 24" aria-hidden="true">
      <defs>
        <linearGradient :id="`s-${uid}-${i}`">
          <stop :offset="f" stop-color="var(--star)" />
          <stop :offset="f" stop-color="transparent" />
        </linearGradient>
      </defs>
      <path
        d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4-4.7-4.4 6.4-.8z"
        :fill="`url(#s-${uid}-${i})`"
        stroke="var(--star)"
        stroke-width="1.3"
        stroke-linejoin="round"
      />
    </svg>
  </span>
</template>

<style scoped>
.stars { display: inline-flex; gap: 2px; vertical-align: middle; }
</style>
