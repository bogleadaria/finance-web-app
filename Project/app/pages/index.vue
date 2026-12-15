<script setup lang="ts">
import {
  activeSubscriptionCost, billsSummary, daysUntil, monthOf, monthlyTrend,
  spendingByCategory, spendingInMonth, upcomingBills, upcomingSubscriptions,
} from '~~/utils/dashboard'

const { expenses, loading: loadingExpenses } = useExpenses()
const { subscriptions, loading: loadingSubs } = useSubscriptions()
const { bills, loading: loadingBills } = useBills()
const { byId } = useCategories()

const loading = computed(() => loadingExpenses.value || loadingSubs.value || loadingBills.value)
const today = new Date().toISOString().slice(0, 10)
const month = monthOf(today)

const money = (c: number) => new Intl.NumberFormat(undefined, { style: 'currency', currency: 'EUR' }).format(c / 100)
const monthLabel = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleString(undefined, { month: 'short', timeZone: 'UTC' })

const spent = computed(() => spendingInMonth(expenses.value, month))
const subCost = computed(() => activeSubscriptionCost(subscriptions.value))
const billSum = computed(() => billsSummary(bills.value, expenses.value, month))
const trend = computed(() => monthlyTrend(expenses.value, month, 6))
const trendMax = computed(() => Math.max(1, ...trend.value.map((t) => t.cents)))
const upBills = computed(() => upcomingBills(bills.value, today))
const upSubs = computed(() => upcomingSubscriptions(subscriptions.value))

const categoryTotals = computed(() =>
  spendingByCategory(expenses.value, month).map((c) => ({
    ...c, name: byId(c.categoryId)?.name ?? 'Deleted category', color: byId(c.categoryId)?.color ?? '#a3a3a3',
  })),
)
// Donut drawn with a conic-gradient: each category gets a slice proportional to its share
const donut = computed(() => {
  const total = spent.value
  if (!total) return 'conic-gradient(#ffffff20 0 100%)'
  let acc = 0
  const stops = categoryTotals.value.map((c) => {
    const from = acc
    acc += (c.cents / total) * 100
    return `${c.color} ${from}% ${acc}%`
  })
  return `conic-gradient(${stops.join(', ')})`
})

const dueLabel = (date: string) => {
  const d = daysUntil(date, today)
  if (d < 0) return `${-d} day${d === -1 ? '' : 's'} overdue`
  if (d === 0) return 'today'
  return d === 1 ? 'tomorrow' : `in ${d} days`
}
</script>
<template>
  <div>
    <AppNav />
    <main class="mx-auto max-w-6xl space-y-6 p-6">
      <h1 class="text-2xl font-semibold">Dashboard</h1>
      <p v-if="loading" class="text-white/60">Loading...</p>

      <p v-else-if="!expenses.length && !subscriptions.length && !bills.length"
        class="rounded border border-dashed border-white/20 p-8 text-center text-white/60">
        Nothing here yet. Add a <NuxtLink to="/subscriptions" class="underline">subscription</NuxtLink>,
        a <NuxtLink to="/bills" class="underline">bill</NuxtLink> or an
        <NuxtLink to="/expenses" class="underline">expense</NuxtLink> to see your dashboard.
      </p>

      <template v-else>
        <section class="grid grid-cols-1 gap-4 sm:grid-cols-3" aria-label="Summary">
          <div class="rounded-xl border border-white/10 bg-white/5 p-4">
            <p class="text-sm text-white/60">Spending this month</p>
            <p class="text-2xl font-semibold">{{ money(spent) }}</p>
          </div>
          <div class="rounded-xl border border-white/10 bg-white/5 p-4">
            <p class="text-sm text-white/60">Subscriptions ({{ subCost.count }} active)</p>
            <p class="text-2xl font-semibold">{{ money(subCost.monthlyCents) }}<span class="text-sm font-normal text-white/60"> / month</span></p>
            <p class="text-xs text-white/50">{{ money(subCost.yearlyCents) }} / year</p>
          </div>
          <div class="rounded-xl border border-white/10 bg-white/5 p-4">
            <p class="text-sm text-white/60">Bills this month</p>
            <p class="text-sm"><span class="text-lg font-semibold text-green-400">{{ money(billSum.paidCents) }}</span> paid ({{ billSum.paidCount }})</p>
            <p class="text-sm">
              <span class="text-lg font-semibold text-yellow-400">{{ money(billSum.dueCents) }}</span> still due ({{ billSum.dueCount }})
            </p>
            <p v-if="billSum.dueWithoutEstimate" class="text-xs text-white/50">{{ billSum.dueWithoutEstimate }} without an estimate not counted in the amount</p>
          </div>
        </section>

        <section class="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div class="rounded-xl border border-white/10 bg-white/5 p-4">
            <h2 class="mb-3 font-medium">Spending by category</h2>
            <p v-if="!categoryTotals.length" class="text-sm text-white/60">No expenses this month.</p>
            <div v-else class="flex items-center gap-6">
              <div class="relative h-36 w-36 shrink-0 rounded-full" :style="{ background: donut }" role="img"
                :aria-label="`Spending by category: ${categoryTotals.map((c) => c.name + ' ' + money(c.cents)).join(', ')}`">
                <div class="absolute inset-5 rounded-full bg-neutral-900" />
              </div>
              <ul class="space-y-1 text-sm">
                <li v-for="c in categoryTotals" :key="c.categoryId" class="flex items-center gap-2">
                  <span class="h-3 w-3 rounded-full" :style="{ background: c.color }" />
                  {{ c.name }} <span class="text-white/60">{{ money(c.cents) }}</span>
                </li>
              </ul>
            </div>
          </div>

          <div class="rounded-xl border border-white/10 bg-white/5 p-4">
            <h2 class="mb-3 font-medium">Last 6 months</h2>
            <div class="flex h-36 items-end gap-3" role="img" aria-label="Monthly spending, last 6 months">
              <div v-for="t in trend" :key="t.month" class="flex h-full flex-1 flex-col items-center justify-end gap-1">
                <span class="text-xs text-white/60">{{ t.cents ? money(t.cents) : '' }}</span>
                <div class="w-full rounded-t bg-blue-500" :style="{ height: `${(t.cents / trendMax) * 100}%`, minHeight: t.cents ? '4px' : '0' }" />
                <span class="text-xs" :class="t.month === month ? 'font-semibold' : 'text-white/60'">{{ monthLabel(t.month) }}</span>
              </div>
            </div>
          </div>
        </section>

        <section class="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div class="rounded-xl border border-white/10 bg-white/5 p-4">
            <div class="mb-3 flex items-center justify-between">
              <h2 class="font-medium">Upcoming bills</h2>
              <NuxtLink to="/bills" class="text-sm text-white/60 underline">Manage</NuxtLink>
            </div>
            <p v-if="!upBills.length" class="text-sm text-white/60">No active bills.</p>
            <ul class="space-y-2">
              <li v-for="b in upBills.slice(0, 6)" :key="b.id" class="flex items-center justify-between rounded-lg border p-3 text-sm"
                :class="b.overdue ? 'border-red-500/60 bg-red-500/10' : 'border-white/10'">
                <div>
                  <p class="font-medium">{{ b.name }}</p>
                  <p :class="b.overdue ? 'text-red-400' : 'text-white/60'">{{ b.nextDueDate }} · {{ dueLabel(b.nextDueDate) }}</p>
                </div>
                <span v-if="b.expectedAmountCents">~{{ money(b.expectedAmountCents) }}</span>
              </li>
            </ul>
          </div>

          <div class="rounded-xl border border-white/10 bg-white/5 p-4">
            <div class="mb-3 flex items-center justify-between">
              <h2 class="font-medium">Upcoming subscription charges</h2>
              <NuxtLink to="/subscriptions" class="text-sm text-white/60 underline">Manage</NuxtLink>
            </div>
            <p v-if="!upSubs.length" class="text-sm text-white/60">No active subscriptions.</p>
            <ul class="space-y-2">
              <li v-for="s in upSubs.slice(0, 6)" :key="s.id" class="flex items-center justify-between rounded-lg border border-white/10 p-3 text-sm">
                <div>
                  <p class="font-medium">{{ s.name }}</p>
                  <p class="text-white/60">{{ s.nextDueDate }} · charged {{ dueLabel(s.nextDueDate) }}</p>
                </div>
                <span>{{ money(s.amountCents) }}</span>
              </li>
            </ul>
          </div>
        </section>
      </template>
    </main>
  </div>
</template>
