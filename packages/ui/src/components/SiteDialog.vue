<!--
SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
SPDX-License-Identifier: AGPL-3.0-or-later
-->

<script setup lang="ts">
// The "New site" window: a new observing site from its coordinates (UC05.1.1), opened from the
// settings and from the import (UC05.2.2). What the app understood is shown as the user types,
// so a wrong reading is seen. Escape or "Don't add a site" close it without saving.
import { parseAngle, parseCoordinates, siteIdOf } from "@astro-night-studio/core";
import { formatCoordinates } from "@astro-night-studio/i18n";
import { computed, onMounted, reactive, ref, useId } from "vue";
import { lang, t } from "../i18n";
import { addSite, state } from "../store";

const props = defineProps<{
  /** Offer "make default" (settings); otherwise the site is saved without becoming the default. */
  offerDefault?: boolean;
  /** Opened from the import: the name-taken message points to the list of sites. */
  inImport?: boolean;
}>();
const emit = defineEmits<{ saved: [siteId: string, name: string]; close: [] }>();

const id = useId();
const systemTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
const form = reactive({ name: "", lat: "", lon: "", elevation: "0", tz: systemTz, makeDefault: !!props.offerDefault });
const lat = computed(() => parseAngle(form.lat, "lat"));
const lon = computed(() => parseAngle(form.lon, "lon"));
const latOk = computed(() => lat.value !== null && Math.abs(lat.value) <= 90);
const lonOk = computed(() => lon.value !== null && Math.abs(lon.value) <= 180);
const latBad = computed(() => form.lat.trim() !== "" && !latOk.value);
const lonBad = computed(() => form.lon.trim() !== "" && !lonOk.value);
const understood = computed(() =>
  latOk.value && lonOk.value ? t().settings.understood(formatCoordinates({ latitudeDeg: lat.value!, longitudeDeg: lon.value! }, lang.value)) : null,
);

/** A pair pasted from a map app fills both fields. */
function onPaste(e: ClipboardEvent) {
  const pair = parseCoordinates(e.clipboardData?.getData("text") ?? "");
  if (!pair) return;
  e.preventDefault();
  form.lat = String(pair.latitudeDeg);
  form.lon = String(pair.longitudeDeg);
}

/** A site's id comes from its name: saving a name already used would replace that site. */
const taken = computed(() => {
  const name = form.name.trim();
  if (!name) return false;
  const siteId = siteIdOf(name);
  // names too: sites saved by hand in settings.json may have ids not made from their name
  return !!state.settings?.sites.some((s) => s.id === siteId || s.name.trim().toLowerCase() === name.toLowerCase());
});
/** The time zone dates the nights of the site: an unknown one would make every import fail. */
const tzValid = computed(() => {
  try {
    new Intl.DateTimeFormat("en", { timeZone: form.tz.trim() });
    return !!form.tz.trim();
  } catch {
    return false;
  }
});
const saving = ref(false);
const failed = ref(false);
const valid = computed(() => !!form.name.trim() && !taken.value && tzValid.value && latOk.value && lonOk.value);

async function save() {
  if (!valid.value || saving.value) return;
  saving.value = true;
  failed.value = false;
  try {
    const name = form.name.trim();
    const siteId = await addSite(
      { name, latitudeDeg: lat.value!, longitudeDeg: lon.value!, elevationM: Number(form.elevation.replace(",", ".")) || 0, timeZone: form.tz.trim() },
      !!props.offerDefault && form.makeDefault,
    );
    emit("saved", siteId, name);
  } catch {
    failed.value = true;
  } finally {
    saving.value = false;
  }
}

const dialog = ref<HTMLDialogElement | null>(null);
const nameInput = ref<HTMLInputElement | null>(null);
onMounted(() => {
  dialog.value?.showModal();
  nameInput.value?.focus();
});
</script>

<template>
  <dialog ref="dialog" class="site-dialog" :aria-labelledby="`${id}-title`" @cancel.prevent.stop="emit('close')">
  <form class="site-form" @submit.prevent="save">
    <h2 :id="`${id}-title`">{{ t().settings.newSiteTitle }}</h2>
    <div class="field">
      <label :for="`${id}-name`">{{ t().settings.siteName }}</label>
      <input
        :id="`${id}-name`"
        ref="nameInput"
        v-model="form.name"
        class="input"
        :aria-invalid="taken || undefined"
        :aria-describedby="taken ? `${id}-taken` : undefined"
      />
      <span v-if="taken" :id="`${id}-taken`" class="warn">{{ inImport ? t().settings.siteNameTakenImport : t().settings.siteNameTaken }}</span>
    </div>
    <div class="field">
      <label :for="`${id}-elev`">{{ t().settings.elevation }}</label>
      <input :id="`${id}-elev`" v-model="form.elevation" class="input num" inputmode="decimal" />
    </div>
    <div class="field">
      <label :for="`${id}-lat`">{{ t().settings.latitude }}</label>
      <input
        :id="`${id}-lat`"
        v-model="form.lat"
        class="input num"
        :placeholder="t().settings.latPlaceholder"
        :aria-invalid="latBad || undefined"
        :aria-describedby="`${id}-coords`"
        @paste="onPaste"
      />
    </div>
    <div class="field">
      <label :for="`${id}-lon`">{{ t().settings.longitude }}</label>
      <input
        :id="`${id}-lon`"
        v-model="form.lon"
        class="input num"
        :placeholder="t().settings.lonPlaceholder"
        :aria-invalid="lonBad || undefined"
        :aria-describedby="`${id}-coords`"
        @paste="onPaste"
      />
    </div>
    <div :id="`${id}-coords`" class="full coords" aria-live="polite">
      <p v-if="latBad" class="warn">{{ t().settings.latNotUnderstood }}</p>
      <p v-if="lonBad" class="warn">{{ t().settings.lonNotUnderstood }}</p>
      <p v-if="understood" class="understood num">{{ understood }}</p>
      <p v-else-if="!latBad && !lonBad" class="muted hint">{{ t().settings.coordsHint }}</p>
    </div>
    <div class="field">
      <label :for="`${id}-tz`">{{ t().settings.timeZone }}</label>
      <input
        :id="`${id}-tz`"
        v-model="form.tz"
        class="input"
        :aria-invalid="!tzValid || undefined"
        :aria-describedby="tzValid ? undefined : `${id}-tz-bad`"
      />
      <span v-if="!tzValid" :id="`${id}-tz-bad`" class="warn">{{ t().settings.timeZoneUnknown }}</span>
    </div>
    <label v-if="offerDefault" class="check"><input v-model="form.makeDefault" type="checkbox" /> {{ t().settings.makeDefault }}</label>
    <p v-if="failed" class="warn full" role="alert">{{ t().settings.siteSaveFailed }}</p>
    <div class="actions">
      <button class="btn quiet" type="button" @click="emit('close')">{{ t().settings.cancelSite }}</button>
      <button class="btn primary" type="submit" :disabled="!valid || saving">{{ t().settings.save }}</button>
    </div>
  </form>
  </dialog>
</template>

<style scoped>
.site-dialog {
  width: min(560px, 92vw); padding: 1.5rem 1.7rem; border: 1px solid var(--line); border-radius: 12px;
  background: var(--sky-1); color: var(--ink);
}
.site-dialog::backdrop { background: rgba(8, 11, 30, 0.7); }
.site-form { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 0.8rem 1rem; }
.site-form h2 { grid-column: 1 / -1; font-size: var(--step-1); }
.warn { color: var(--fair); font-size: var(--step--1); }
.full { grid-column: 1 / -1; }
.coords { display: grid; gap: 0.2rem; margin-top: -0.3rem; }
.coords p { margin: 0; }
.understood { color: var(--ink); font-size: var(--step--1); }
.hint { font-size: var(--step--1); }
.check { display: flex; gap: 0.5rem; align-items: center; color: var(--ink-2); }
.actions { grid-column: 1 / -1; display: flex; justify-content: flex-end; gap: 0.6rem; }
</style>
