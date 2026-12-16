<script setup lang="ts">
import type { MonthPlan } from "~~/utils/monthPlan";
import { formatMoney } from "~~/utils/money";

const props = defineProps<{ plan: MonthPlan }>();
const money = formatMoney;

const STATUS = {
  ok: {
    label: "On track",
    text: "text-green-400",
    ring: "border-green-500/40",
    chip: "bg-green-500/15 text-green-300",
  },
  warning: {
    label: "Getting tight",
    text: "text-yellow-400",
    ring: "border-yellow-500/50",
    chip: "bg-yellow-500/15 text-yellow-300",
  },
  over: {
    label: "Spending more than you have",
    text: "text-red-400",
    ring: "border-red-500/60",
    chip: "bg-red-500/15 text-red-300",
  },
} as const;
const status = computed(() =>
  props.plan.level ? STATUS[props.plan.level] : null,
);

// The bar shows the month's money: spent, still to pay (bills, subscriptions) and what is free.
// If more goes out than comes in, the bar scales to what goes out so nothing is cut off.
const scale = computed(() =>
  Math.max(props.plan.baseCents ?? 0, props.plan.expectedCents, 1),
);
const pct = (cents: number) => `${(Math.max(0, cents) / scale.value) * 100}%`;
const paceLeft = computed(
  () =>
    `${(((props.plan.monthElapsedPercent / 100) * (props.plan.baseCents ?? 0)) / scale.value) * 100}%`,
);

const barLabel = computed(
  () =>
    `Breakdown: ${money(props.plan.spentCents)} spent, ${money(props.plan.comingBillsCents)} bills to pay, ` +
    `${money(props.plan.comingSubscriptionsCents)} subscriptions to pay, ${money(Math.max(0, props.plan.freeCents ?? 0))} free.`,
);

const title = computed(() => {
  const p = props.plan;
  if (p.period === "past") return "Left at the end of the month";
  if (p.period === "future") return "Free after what is scheduled";
  return "Free to spend this month";
});

const message = computed(() => {
  const p = props.plan;
  if (p.freeCents === null) return "";
  if (p.period === "past") {
    return p.freeCents >= 0
      ? `You kept ${money(p.freeCents)} of what came in.`
      : `You spent ${money(-p.freeCents)} more than came in.`;
  }
  if (p.period === "future")
    return "Based on your expected income and the bills and subscriptions scheduled.";
  if (p.freeCents < 0)
    return `What went out and what is still to pay is ${money(-p.freeCents)} more than your money this month.`;
  if (p.freeCents === 0)
    return "Everything is planned. Nothing is left to spend this month.";
  return `${p.daysLeft} day${p.daysLeft === 1 ? "" : "s"} left in the month.`;
});

// Where the starting amount comes from, said plainly
const baseNote = computed(() => {
  const p = props.plan;
  if (p.baseKind === "estimate")
    return `Your salary has not come in yet, so your expected income of ${money(p.baseCents ?? 0)} is used.`;
  if (p.baseKind === "partial")
    return `${money(p.incomeCents)} came in so far, ${money(p.stillExpectedCents)} more is expected (your estimate).`;
  return "";
});
</script>
<template>
  <section
    v-if="plan.baseCents !== null && status"
    class="space-y-4 rounded-2xl border bg-white/5 p-6"
    :class="status.ring"
    aria-label="Free to spend"
  >
    <div class="flex items-center justify-between gap-3">
      <h2 class="text-sm font-medium uppercase tracking-wide text-white/60">
        {{ title }}
      </h2>
      <span
        class="rounded-full px-3 py-1 text-xs font-medium"
        :class="status.chip"
        >{{ status.label }}</span
      >
    </div>

    <div>
      <p class="text-5xl font-bold tabular-nums" :class="status.text">
        {{ money(plan.freeCents ?? 0) }}
      </p>
      <p class="mt-1 text-sm text-white/70">{{ message }}</p>
      <p v-if="baseNote" class="mt-1 text-xs text-yellow-200/80">
        {{ baseNote }}
      </p>
    </div>

    <div
      v-if="plan.period === 'current' && (plan.freeCents ?? 0) > 0"
      class="grid grid-cols-2 gap-3 text-center"
    >
      <div class="rounded-xl bg-white/5 p-3">
        <p class="text-xl font-semibold tabular-nums">
          {{ money(plan.dailyCents) }}
        </p>
        <p class="text-xs text-white/60">you can spend per day</p>
      </div>
      <div class="rounded-xl bg-white/5 p-3">
        <p class="text-xl font-semibold tabular-nums">
          {{ money(plan.weeklyCents) }}
        </p>
        <p class="text-xs text-white/60">
          for the next {{ Math.min(7, plan.daysLeft) }} day{{
            Math.min(7, plan.daysLeft) === 1 ? "" : "s"
          }}
        </p>
      </div>
    </div>

    <div>
      <div class="relative">
        <div
          class="flex h-4 overflow-hidden rounded-full bg-white/10"
          role="img"
          :aria-label="barLabel"
        >
          <div class="bg-blue-500" :style="{ width: pct(plan.spentCents) }" />
          <div
            class="bg-amber-400"
            :style="{ width: pct(plan.comingBillsCents) }"
          />
          <div
            class="bg-purple-400"
            :style="{ width: pct(plan.comingSubscriptionsCents) }"
          />
          <div
            class="bg-green-500/50"
            :style="{ width: pct(plan.freeCents ?? 0) }"
          />
        </div>
        <div
          v-if="plan.period === 'current'"
          class="absolute -top-1 h-6 w-0.5 bg-white"
          :style="{ left: paceLeft }"
          title="Where an even pace would be today"
        />
      </div>
      <ul class="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-white/80">
        <li>
          <span
            class="mr-1 inline-block h-2.5 w-2.5 rounded-full bg-blue-500"
          />Spent {{ money(plan.spentCents) }}
        </li>
        <li>
          <span
            class="mr-1 inline-block h-2.5 w-2.5 rounded-full bg-amber-400"
          />Bills to pay {{ money(plan.comingBillsCents) }}
        </li>
        <li>
          <span
            class="mr-1 inline-block h-2.5 w-2.5 rounded-full bg-purple-400"
          />Subscriptions to pay {{ money(plan.comingSubscriptionsCents) }}
        </li>
        <li>
          <span
            class="mr-1 inline-block h-2.5 w-2.5 rounded-full bg-green-500/50"
          />Free {{ money(Math.max(0, plan.freeCents ?? 0)) }}
        </li>
        <li v-if="plan.period === 'current'" class="text-white/50">
          | marks an even pace for today
        </li>
      </ul>
    </div>

    <p class="border-t border-white/10 pt-3 text-sm tabular-nums text-white/70">
      <template v-if="plan.baseKind === 'partial'"
        >{{ money(plan.incomeCents) }} in +
        {{ money(plan.stillExpectedCents) }} expected</template
      >
      <template v-else-if="plan.baseKind === 'estimate'"
        >{{ money(plan.baseCents) }} expected income</template
      >
      <template v-else>{{ money(plan.baseCents) }} money in</template>
      − {{ money(plan.spentCents) }} money out<template
        v-if="plan.period !== 'past'"
      >
        − {{ money(plan.comingCents) }} still to pay</template
      >
      = <strong :class="status.text">{{ money(plan.freeCents ?? 0) }}</strong>
    </p>
  </section>

  <section
    v-else
    class="space-y-2 rounded-2xl border border-dashed border-white/20 bg-white/5 p-6"
    aria-label="Add your income"
  >
    <h2 class="text-lg font-semibold">
      {{
        plan.period === "current"
          ? "How much can you spend this month?"
          : "No income recorded"
      }}
    </h2>
    <p class="text-sm text-white/70">
      Add the money you receive (salary, scholarship, money from family) or set
      how much you expect each month. This card then shows what is left after
      your spending, bills and subscriptions, and how much you can spend each
      day.
    </p>
    <p class="text-sm text-white/70">
      <strong>{{ money(plan.spentCents) }}</strong> spent<template
        v-if="plan.period !== 'past'"
        >, <strong>{{ money(plan.comingCents) }}</strong> still to pay</template
      >.
    </p>
    <div class="flex flex-wrap gap-2">
      <NuxtLink
        to="/income"
        class="inline-block rounded bg-blue-600 px-4 py-2 text-sm font-medium"
        >Add income</NuxtLink
      >
      <NuxtLink
        to="/budget"
        class="inline-block rounded border border-white/20 px-4 py-2 text-sm"
        >Set expected income</NuxtLink
      >
    </div>
  </section>
</template>
