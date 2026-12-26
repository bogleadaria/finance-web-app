<script setup lang="ts">
import { shiftMonth } from "~~/utils/dashboard";

/**
 * v-model is "YYYY-MM". Browsing is limited to [min, max]: no empty months before the first recorded
 * expense or income. Clicking the title opens a year calendar to jump straight to a month.
 */
const model = defineModel<string>({ required: true });
const props = defineProps<{
  min: string;
  max: string;
  current: string;
  activeMonths?: string[];
  compact?: boolean;
}>();

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
const title = computed(() =>
  new Date(`${model.value}-01T00:00:00Z`).toLocaleString("en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }),
);
const displayTitle = computed(() =>
  props.compact
    ? new Date(`${model.value}-01T00:00:00Z`).toLocaleString("en-GB", {
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      })
    : title.value,
);
const canPrev = computed(() => model.value > props.min);
const canNext = computed(() => model.value < props.max);
const active = computed(() => new Set(props.activeMonths ?? []));

const open = ref(false);
const year = ref(Number(model.value.slice(0, 4)));
const minYear = computed(() => Number(props.min.slice(0, 4)));
const maxYear = computed(() => Number(props.max.slice(0, 4)));
const root = ref<HTMLElement | null>(null);
const key = (m: number) => `${year.value}-${String(m + 1).padStart(2, "0")}`;
const inRange = (k: string) => k >= props.min && k <= props.max;

function toggle() {
  open.value = !open.value;
  if (open.value) year.value = Number(model.value.slice(0, 4));
}
function pick(k: string) {
  if (!inRange(k)) return;
  model.value = k;
  open.value = false;
}
function onDocClick(e: MouseEvent) {
  if (open.value && root.value && !root.value.contains(e.target as Node))
    open.value = false;
}
function onKey(e: KeyboardEvent) {
  if (e.key === "Escape") open.value = false;
}
onMounted(() => {
  document.addEventListener("click", onDocClick);
  document.addEventListener("keydown", onKey);
});
onBeforeUnmount(() => {
  document.removeEventListener("click", onDocClick);
  document.removeEventListener("keydown", onKey);
});
</script>
<template>
  <div
    ref="root"
    class="bb-month-switcher relative flex items-center gap-2"
    role="group"
    aria-label="Choose month"
  >
    <button
      class="rounded border border-white/20 px-2.5 py-1 disabled:opacity-30"
      :disabled="!canPrev"
      aria-label="Previous month"
      @click="model = shiftMonth(model, -1)"
    >
      ‹
    </button>
    <button
      class="min-w-40 rounded px-2 py-1 text-center font-medium hover:bg-white/10"
      :aria-expanded="open"
      aria-haspopup="dialog"
      @click="toggle"
    >
      <span
        v-if="props.compact"
        class="material-symbols-outlined"
        aria-hidden="true"
        >calendar_today</span
      >
      {{ displayTitle }}
      <span
        v-if="props.compact"
        class="material-symbols-outlined"
        aria-hidden="true"
        >expand_more</span
      >
      <span v-else aria-hidden="true" class="text-white/50">▾</span>
    </button>
    <button
      class="rounded border border-white/20 px-2.5 py-1 disabled:opacity-30"
      :disabled="!canNext"
      aria-label="Next month"
      @click="model = shiftMonth(model, 1)"
    >
      ›
    </button>
    <button
      v-if="model !== current"
      class="text-sm text-white/70 underline"
      @click="model = current"
    >
      This month
    </button>

    <div
      v-if="open"
      class="absolute left-0 top-full z-20 mt-2 w-72 rounded-xl border border-white/15 bg-neutral-900 p-3 shadow-xl"
      role="dialog"
      aria-label="Pick a month"
    >
      <div class="mb-2 flex items-center justify-between">
        <button
          class="rounded px-2 py-1 hover:bg-white/10 disabled:opacity-30"
          :disabled="year <= minYear"
          aria-label="Previous year"
          @click="year--"
        >
          ‹
        </button>
        <span class="font-semibold">{{ year }}</span>
        <button
          class="rounded px-2 py-1 hover:bg-white/10 disabled:opacity-30"
          :disabled="year >= maxYear"
          aria-label="Next year"
          @click="year++"
        >
          ›
        </button>
      </div>
      <div class="grid grid-cols-3 gap-1.5">
        <button
          v-for="(label, i) in MONTHS"
          :key="label"
          :disabled="!inRange(key(i))"
          class="relative rounded-lg py-2 text-sm disabled:cursor-not-allowed disabled:opacity-25"
          :class="
            key(i) === model
              ? 'bg-blue-600 font-semibold'
              : key(i) === current
                ? 'border border-white/40 hover:bg-white/10'
                : 'hover:bg-white/10'
          "
          :aria-current="key(i) === model ? 'date' : undefined"
          :aria-label="`${label} ${year}${active.has(key(i)) ? ', has activity' : ''}`"
          @click="pick(key(i))"
        >
          {{ label }}
          <span
            v-if="active.has(key(i))"
            class="absolute bottom-1 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full bg-green-400"
            aria-hidden="true"
          />
        </button>
      </div>
      <p class="mt-2 text-xs text-white/50">
        <span
          class="mr-1 inline-block h-1.5 w-1.5 rounded-full bg-green-400"
        />has activity · history starts
        {{
          new Date(`${min}-01T00:00:00Z`).toLocaleString("en-GB", {
            month: "short",
            year: "numeric",
            timeZone: "UTC",
          })
        }}
      </p>
    </div>
  </div>
</template>
