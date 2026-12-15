<script setup lang="ts">
import type { MonthPlan } from '~~/utils/monthPlan'
import { formatMoney } from '~~/utils/money'

const props = defineProps<{ plan: MonthPlan }>()
const money = formatMoney

const STATUS = {
  ok: { label: 'On track', text: 'text-green-400', ring: 'border-green-500/40', chip: 'bg-green-500/15 text-green-300' },
  warning: { label: 'Getting tight', text: 'text-yellow-400', ring: 'border-yellow-500/50', chip: 'bg-yellow-500/15 text-yellow-300' },
  over: { label: 'Over budget', text: 'text-red-400', ring: 'border-red-500/60', chip: 'bg-red-500/15 text-red-300' },
} as const
const status = computed(() => (props.plan.level ? STATUS[props.plan.level] : null))

// The bar shows the whole month in money: paid, still to pay (bills, subscriptions) and what is free.
// If the plan is above the budget, the bar scales to the plan so nothing is cut off.
const scale = computed(() => Math.max(props.plan.budgetCents ?? 0, props.plan.expectedCents, 1))
const pct = (cents: number) => `${(Math.max(0, cents) / scale.value) * 100}%`
const paceLeft = computed(() => `${((props.plan.monthElapsedPercent / 100) * (props.plan.budgetCents ?? 0) / scale.value) * 100}%`)

const barLabel = computed(() =>
  `Budget breakdown: ${money(props.plan.spentCents)} spent, ${money(props.plan.comingBillsCents)} bills to pay, ` +
  `${money(props.plan.comingSubscriptionsCents)} subscriptions to pay, ${money(Math.max(0, props.plan.freeCents ?? 0))} free.`,
)

const message = computed(() => {
  const p = props.plan
  if (p.freeCents === null) return ''
  if (p.period === 'past') {
    return p.freeCents >= 0
      ? `You stayed within your budget, with ${money(p.freeCents)} left.`
      : `You went ${money(-p.freeCents)} over your budget.`
  }
  if (p.period === 'future') return 'Scheduled bills and subscriptions only.'
  if (p.freeCents < 0) return `Your spending plus the bills and subscriptions still to pay is ${money(-p.freeCents)} above your budget.`
  if (p.freeCents === 0) return 'Everything is planned. Nothing is left to spend this month.'
  return `${p.daysLeft} day${p.daysLeft === 1 ? '' : 's'} left in the month.`
})
</script>
<template>
  <section v-if="plan.budgetCents !== null && status" class="space-y-4 rounded-2xl border bg-white/5 p-6" :class="status.ring" aria-label="Free to spend">
    <div class="flex items-center justify-between gap-3">
      <h2 class="text-sm font-medium uppercase tracking-wide text-white/60">{{ plan.period === 'past' ? 'Left from the budget' : plan.period === 'future' ? 'Free after what is scheduled' : 'Free to spend this month' }}</h2>
      <span class="rounded-full px-3 py-1 text-xs font-medium" :class="status.chip">{{ status.label }}</span>
    </div>

    <div>
      <p class="text-5xl font-bold tabular-nums" :class="status.text">{{ money(plan.freeCents ?? 0) }}</p>
      <p class="mt-1 text-sm text-white/70">{{ message }}</p>
    </div>

    <div v-if="plan.period === 'current' && (plan.freeCents ?? 0) > 0" class="grid grid-cols-2 gap-3 text-center">
      <div class="rounded-xl bg-white/5 p-3">
        <p class="text-xl font-semibold tabular-nums">{{ money(plan.dailyCents) }}</p>
        <p class="text-xs text-white/60">you can spend per day</p>
      </div>
      <div class="rounded-xl bg-white/5 p-3">
        <p class="text-xl font-semibold tabular-nums">{{ money(plan.weeklyCents) }}</p>
        <p class="text-xs text-white/60">for the next {{ Math.min(7, plan.daysLeft) }} day{{ Math.min(7, plan.daysLeft) === 1 ? '' : 's' }}</p>
      </div>
    </div>

    <div>
      <div class="relative">
        <div class="flex h-4 overflow-hidden rounded-full bg-white/10" role="img" :aria-label="barLabel">
          <div class="bg-blue-500" :style="{ width: pct(plan.spentCents) }" />
          <div class="bg-amber-400" :style="{ width: pct(plan.comingBillsCents) }" />
          <div class="bg-purple-400" :style="{ width: pct(plan.comingSubscriptionsCents) }" />
          <div class="bg-green-500/50" :style="{ width: pct(plan.freeCents ?? 0) }" />
        </div>
        <div v-if="plan.period === 'current'" class="absolute -top-1 h-6 w-0.5 bg-white" :style="{ left: paceLeft }" title="Where an even pace would be today" />
      </div>
      <ul class="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-white/80">
        <li><span class="mr-1 inline-block h-2.5 w-2.5 rounded-full bg-blue-500" />Spent {{ money(plan.spentCents) }}</li>
        <li><span class="mr-1 inline-block h-2.5 w-2.5 rounded-full bg-amber-400" />Bills to pay {{ money(plan.comingBillsCents) }}</li>
        <li><span class="mr-1 inline-block h-2.5 w-2.5 rounded-full bg-purple-400" />Subscriptions to pay {{ money(plan.comingSubscriptionsCents) }}</li>
        <li><span class="mr-1 inline-block h-2.5 w-2.5 rounded-full bg-green-500/50" />Free {{ money(Math.max(0, plan.freeCents ?? 0)) }}</li>
        <li v-if="plan.period === 'current'" class="text-white/50">| marks an even pace for today</li>
      </ul>
    </div>

    <p class="border-t border-white/10 pt-3 text-sm tabular-nums text-white/70">
      {{ money(plan.budgetCents) }} budget − {{ money(plan.spentCents) }} spent<template v-if="plan.period !== 'past'"> − {{ money(plan.comingCents) }} still to pay</template>
      = <strong :class="status.text">{{ money(plan.freeCents ?? 0) }}</strong>
    </p>
  </section>

  <section v-else class="space-y-2 rounded-2xl border border-dashed border-white/20 bg-white/5 p-6" aria-label="Set a budget">
    <h2 class="text-lg font-semibold">{{ plan.period === 'current' ? 'How much can you spend this month?' : 'No budget set' }}</h2>
    <p class="text-sm text-white/70">
      Set a monthly budget and this card will show what is left after your expenses, bills and subscriptions,
      and how much you can spend each day.
    </p>
    <p class="text-sm text-white/70"><strong>{{ money(plan.spentCents) }}</strong> spent<template v-if="plan.period !== 'past'">, <strong>{{ money(plan.comingCents) }}</strong> still to pay</template>.</p>
    <NuxtLink to="/budget" class="inline-block rounded bg-blue-600 px-4 py-2 text-sm font-medium">Set my budget</NuxtLink>
  </section>
</template>
