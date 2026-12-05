<!--
SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
SPDX-License-Identifier: AGPL-3.0-or-later
-->

<script setup lang="ts">
import { monotoneCurvePath, smoothCurve, type TimedValue } from "@astro-night-studio/core";
import { eventLabel, verdictLabel } from "@astro-night-studio/i18n";
import { computed, onMounted, onUnmounted, ref } from "vue";
import type { ChartFrame } from "@astro-night-studio/desktop/src/api";
import { clock, number } from "../format";
import { lang, t } from "../i18n";

interface ChartEvent { kind: string; startUtc: string; endUtc?: string }

const props = defineProps<{
  frames: ChartFrame[];
  events: ChartEvent[];
  timeZone: string;
}>();

// Index thresholds of the verdicts (same as the diagnostic): good ≥ 7, fair ≥ 4, poor below.
const FAIR = 4;
const GOOD = 7;

const box = ref<HTMLDivElement | null>(null);
const width = ref(800);
const height = 280;
const pad = { top: 44, right: 16, bottom: 30, left: 34 };
let ro: ResizeObserver | null = null;
onMounted(() => {
  ro = new ResizeObserver(([e]) => (width.value = Math.max(320, e!.contentRect.width)));
  if (box.value) ro.observe(box.value);
});
onUnmounted(() => ro?.disconnect());

const times = computed(() => props.frames.map((f) => Date.parse(f.timeUtc)));
const t0 = computed(() => times.value[0] ?? 0);
const t1 = computed(() => times.value[times.value.length - 1] ?? 1);
const plotW = computed(() => width.value - pad.left - pad.right);
const plotH = height - pad.top - pad.bottom;
const x = (ms: number) => pad.left + ((ms - t0.value) / Math.max(1, t1.value - t0.value)) * plotW.value;
const y = (v: number) => pad.top + (1 - v / 10) * plotH;

/** Usual interval between frames (median), in milliseconds. */
const cadence = computed(() => {
  const d = times.value.slice(1).map((v, i) => v - times.value[i]!).sort((a, b) => a - b);
  return d[Math.floor(d.length / 2)] ?? 10_000;
});
/** Breaks between sessions: more than 10 times the usual interval between frames. */
const breaks = computed(() => {
  const out: { a: number; b: number }[] = [];
  for (let i = 1; i < times.value.length; i++) {
    if (times.value[i]! - times.value[i - 1]! > Math.max(300_000, 10 * cadence.value)) out.push({ a: times.value[i - 1]!, b: times.value[i]! });
  }
  return out;
});

/**
 * Half width of the extra average that turns the plateaus of the median into a slope: 3 minutes,
 * and at least 3 frames on each side when frames are sparse.
 */
const curveHalfWindowMs = computed(() => Math.max(3 * 60_000, 3 * cadence.value));
/** The quality curve: one smooth piece per session, never across a break (UC03.3.1). */
const linePath = computed(() => {
  const segments: TimedValue[][] = [];
  props.frames.forEach((f, i) => {
    const gap = i === 0 || breaks.value.some((g) => g.b === times.value[i]);
    if (gap) segments.push([]);
    segments[segments.length - 1]!.push({ t: times.value[i]!, v: f.smoothed });
  });
  // about one point every 3 pixels: smooth to the eye, light for long nights
  const curve = smoothCurve(segments, { halfWindowMs: curveHalfWindowMs.value, maxPoints: Math.round(plotW.value / 3) });
  return curve.map((seg) => monotoneCurvePath(seg.map((p) => ({ x: x(p.t), y: y(p.v) })))).join("");
});

/** At most ~1 500 dots: every frame of a short night, a regular subset of a long one. */
const dots = computed(() => {
  const step = Math.max(1, Math.ceil(props.frames.length / 1500));
  return props.frames.filter((_, i) => i % step === 0).map((f) => ({ cx: x(Date.parse(f.timeUtc)), cy: y(f.index), v: f.verdict }));
});

const clouds = computed(() =>
  props.events.filter((e) => e.kind === "clouds").map((e) => {
    const a = Math.max(t0.value, Date.parse(e.startUtc));
    const b = Math.min(t1.value, Date.parse(e.endUtc ?? e.startUtc));
    return { x: x(a), w: Math.max(2, x(b) - x(a)) };
  }),
);

const markers = computed(() =>
  props.events
    .filter((e) => ["moonrise", "moonset", "astronomical-dusk", "astronomical-dawn"].includes(e.kind))
    .map((e) => ({ x: x(Date.parse(e.startUtc)), label: eventLabel(e.kind as never, lang.value), time: clock(e.startUtc, props.timeZone, lang.value) }))
    .filter((m) => m.x >= pad.left && m.x <= pad.left + plotW.value)
    // labels near the right edge are written to the left of their line
    .map((m) => ({ ...m, end: m.x > pad.left + plotW.value - 220 }))
    .sort((a, b) => a.x - b.x)
    .reduce<{ x: number; label: string; time: string; end: boolean; row: number }[]>((out, m) => {
      // a label that would overlap one already placed goes on the other row
      const span = (v: { x: number; end: boolean; label: string; time: string }) => {
        const w = (v.label.length + v.time.length + 1) * 6.6;
        return v.end ? [v.x - w - 4, v.x] : [v.x, v.x + w + 4];
      };
      const [a, b] = span(m);
      const clash = out.some((o) => o.row === 0 && span(o)[0]! < b! && span(o)[1]! > a!);
      out.push({ ...m, row: clash ? 1 : 0 });
      return out;
    }, []),
);

/** One tick per hour, on the hour, local time. */
const ticks = computed(() => {
  const out: { x: number; label: string }[] = [];
  const hour = 3_600_000;
  for (let ms = Math.ceil(t0.value / hour) * hour; ms <= t1.value; ms += hour) {
    out.push({ x: x(ms), label: clock(new Date(ms).toISOString(), props.timeZone, lang.value) });
  }
  // the time zone may be offset by a half hour: snap the labels to whole local hours anyway
  return out.length > 10 ? out.filter((_, i) => i % 2 === 0) : out;
});

// Hover: the closest frame to the pointer.
const hover = ref<number | null>(null);
function onMove(e: PointerEvent) {
  const rect = (e.currentTarget as SVGElement).getBoundingClientRect();
  const px = e.clientX - rect.left;
  if (px < pad.left || px > pad.left + plotW.value || !props.frames.length) return (hover.value = null);
  const ms = t0.value + ((px - pad.left) / plotW.value) * (t1.value - t0.value);
  let lo = 0, hi = times.value.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (times.value[mid]! < ms) lo = mid;
    else hi = mid;
  }
  hover.value = Math.abs(times.value[lo]! - ms) < Math.abs(times.value[hi]! - ms) ? lo : hi;
}
const tip = computed(() => {
  if (hover.value === null) return null;
  const f = props.frames[hover.value]!;
  const cx = x(times.value[hover.value]!);
  return {
    cx,
    cy: y(f.smoothed),
    left: cx > width.value - 220 ? cx - 200 : cx + 14,
    time: clock(f.timeUtc, props.timeZone, lang.value),
    index: number(f.smoothed, lang.value),
    verdict: f.verdict,
    fwhm: f.fwhmArcsec,
  };
});
</script>

<template>
  <div ref="box" class="chart">
    <svg :width="width" :height="height" role="img" :aria-label="t().night.quality" @pointermove="onMove" @pointerleave="hover = null">
      <defs>
        <pattern id="gap-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="6" stroke="var(--line)" stroke-width="2" />
        </pattern>
      </defs>

      <!-- clouds and interruptions, behind everything -->
      <rect v-for="(c, i) in clouds" :key="`c${i}`" :x="c.x" :y="pad.top" :width="c.w" :height="plotH" class="cloud" />
      <rect v-for="(g, i) in breaks" :key="`g${i}`" :x="x(g.a)" :y="pad.top" :width="Math.max(2, x(g.b) - x(g.a))" :height="plotH" fill="url(#gap-hatch)" />

      <!-- recessive grid: 0, the two verdict thresholds, 10 -->
      <line v-for="v in [0, 10]" :key="v" :x1="pad.left" :x2="pad.left + plotW" :y1="y(v)" :y2="y(v)" class="grid" />
      <line :x1="pad.left" :x2="pad.left + plotW" :y1="y(GOOD)" :y2="y(GOOD)" class="grid" />
      <line :x1="pad.left" :x2="pad.left + plotW" :y1="y(FAIR)" :y2="y(FAIR)" class="threshold" />
      <text v-for="v in [0, FAIR, GOOD, 10]" :key="`l${v}`" :x="pad.left - 8" :y="y(v) + 4" class="axis" text-anchor="end">{{ v }}</text>

      <g v-for="(m, i) in markers" :key="`m${i}`">
 <line :x1="m.x" :x2="m.x" :y1="pad.top - 6 - m.row * 16" :y2="pad.top + plotH" class="marker" />
        <text :x="m.end ? m.x - 4 : m.x + 4" :y="pad.top - 10 - m.row * 16" :text-anchor="m.end ? 'end' : 'start'" class="marker-label">{{ m.label }} {{ m.time }}</text>
      </g>

      <circle v-for="(d, i) in dots" :key="i" :cx="d.cx" :cy="d.cy" r="1.6" :class="`dot ${d.v}`" />
      <path :d="linePath" class="line" />

      <text v-for="(tk, i) in ticks" :key="`t${i}`" :x="tk.x" :y="height - 8" class="axis" text-anchor="middle">{{ tk.label }}</text>

      <g v-if="tip">
        <line :x1="tip.cx" :x2="tip.cx" :y1="pad.top" :y2="pad.top + plotH" class="cross" />
        <circle :cx="tip.cx" :cy="tip.cy" r="4.5" class="focus" />
      </g>
    </svg>
    <div v-if="tip" class="tip" :style="{ left: `${tip.left}px`, top: `${pad.top}px` }">
      <strong class="num">{{ tip.time }}</strong>
      <span>{{ t().night.index }} <span class="num">{{ tip.index }}</span></span>
      <span :class="`verdict-${tip.verdict}`">{{ verdictLabel(tip.verdict, lang) }}</span>
      <span v-if="tip.fwhm !== null" class="muted">FWHM <span class="num">{{ number(tip.fwhm, lang) }}″</span></span>
    </div>
    <div class="legend">
      <span><i class="key line-key" />{{ t().night.index }}</span>
      <span v-for="v in ['good', 'fair', 'poor'] as const" :key="v"><i :class="`key dot-key ${v}`" />{{ verdictLabel(v, lang) }}</span>
      <span v-if="clouds.length"><i class="key cloud-key" />{{ t().night.clouds }}</span>
      <span v-if="breaks.length"><i class="key gap-key" />{{ t().night.gap }}</span>
    </div>
  </div>
</template>

<style scoped>
.chart { position: relative; }
svg { display: block; touch-action: none; }
.grid { stroke: var(--line); stroke-width: 1; }
.threshold { stroke: var(--ink-3); stroke-width: 1; stroke-dasharray: 4 4; }
.axis { fill: var(--ink-3); font-size: 12px; font-variant-numeric: tabular-nums; }
.cloud { fill: var(--ink-2); opacity: 0.1; }
.marker { stroke: var(--ink-3); stroke-width: 1; stroke-dasharray: 2 3; }
.marker-label { fill: var(--ink-2); font-size: 12px; }
.dot { opacity: 0.6; }
.dot.good { fill: var(--good); }
.dot.fair { fill: var(--fair); }
.dot.poor { fill: var(--poor); }
.line { fill: none; stroke: var(--ink); stroke-width: 2; stroke-linejoin: round; stroke-linecap: round; }
.cross { stroke: var(--ink-3); stroke-width: 1; }
.focus { fill: var(--ink); stroke: var(--sky-1); stroke-width: 2; }
.tip {
  position: absolute; pointer-events: none; display: grid; gap: 0.15rem; min-width: 11rem;
  padding: 0.5rem 0.7rem; border-radius: var(--radius); background: var(--sky-2); border: 1px solid var(--line);
  font-size: var(--step--1);
}
.legend { display: flex; flex-wrap: wrap; gap: 1.2rem; margin-top: 0.4rem; font-size: var(--step--1); color: var(--ink-2); }
.legend span { display: inline-flex; align-items: center; gap: 0.4rem; }
.key { display: inline-block; }
.line-key { width: 16px; height: 2px; background: var(--ink); border-radius: 1px; }
.dot-key { width: 8px; height: 8px; border-radius: 50%; }
.dot-key.good { background: var(--good); }
.dot-key.fair { background: var(--fair); }
.dot-key.poor { background: var(--poor); }
.cloud-key { width: 14px; height: 10px; background: var(--ink-2); opacity: 0.25; }
.gap-key { width: 14px; height: 10px; background: repeating-linear-gradient(45deg, var(--line) 0 2px, transparent 2px 5px); }
</style>
