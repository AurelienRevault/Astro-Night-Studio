<!--
SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
SPDX-License-Identifier: AGPL-3.0-or-later
-->

<script setup lang="ts">
// Drawing of a kind of object, shown when none of the user's images can be used.
defineProps<{ type: string | null }>();
</script>

<template>
  <svg viewBox="0 0 160 90" class="glyph" aria-hidden="true">
    <g v-if="type === 'galaxy'" fill="none" stroke="currentColor" stroke-width="1.4">
      <ellipse cx="80" cy="45" rx="46" ry="13" transform="rotate(-18 80 45)" opacity="0.5" />
      <ellipse cx="80" cy="45" rx="30" ry="8" transform="rotate(-18 80 45)" opacity="0.8" />
      <circle cx="80" cy="45" r="4" fill="currentColor" stroke="none" />
    </g>
    <g v-else-if="type === 'emission-nebula' || type === 'dark-nebula'" fill="currentColor" stroke="none">
      <ellipse cx="66" cy="44" rx="30" ry="20" opacity="0.18" />
      <ellipse cx="92" cy="50" rx="26" ry="16" opacity="0.22" />
      <ellipse cx="80" cy="38" rx="18" ry="11" opacity="0.3" />
    </g>
    <g v-else-if="type === 'planetary-nebula'" fill="none" stroke="currentColor">
      <circle cx="80" cy="45" r="16" stroke-width="5" opacity="0.5" />
      <circle cx="80" cy="45" r="2" fill="currentColor" stroke="none" />
    </g>
    <g v-else-if="type === 'supernova-remnant'" fill="none" stroke="currentColor" stroke-width="1.6" opacity="0.8">
      <path d="M50 70 Q60 30 92 18" />
      <path d="M104 72 Q116 44 108 20" />
    </g>
    <g v-else-if="type === 'open-cluster' || type === 'globular-cluster'" fill="currentColor">
      <circle cx="70" cy="38" r="2.4" /><circle cx="88" cy="34" r="2" /><circle cx="80" cy="48" r="3" />
      <circle cx="96" cy="52" r="1.8" /><circle cx="64" cy="54" r="1.6" /><circle cx="76" cy="60" r="1.4" />
      <circle cx="102" cy="40" r="1.4" /><circle cx="58" cy="42" r="1.2" />
    </g>
    <g v-else fill="currentColor"><circle cx="80" cy="45" r="3" /></g>
  </svg>
</template>

<style scoped>
.glyph { width: 100%; height: 100%; color: var(--ink-3); }
</style>
