<script setup lang="ts">
import { monthlyTrend, spendingByCategory, upcomingBills, upcomingSubscriptions, daysUntil, monthOf, activeSubscriptionCost } from '~~/utils/dashboard'
import { buildMonthPlan, fixedCostShare } from '~~/utils/monthPlan'
import { budgetProgress } from '~~/utils/budget'
import { formatMoney } from '~~/utils/money'
import type { ExpenseInput } from '~~/services/expenseService'
import type { BillWithId } from '~~/services/billService'

const { user } = useAuth()
const { expenses, loading: loadingExpenses, create: createExpense } = useExpenses()
const { subscriptions, loading: loadingSubs } = useSubscriptions()
const { bills, loading: loadingBills, markAsPaid } = useBills()
const { byId } = useCategories()
const { monthlyBudgetCents, limits } = useBudget()

const money = formatMoney
const loading = computed(() => loadingExpenses.value || loadingSubs.value || loadingBills.value)
const today = new Date().toISOString().slice(0, 10)
const month = monthOf(today)
const monthTitle = new Date(`${month}-01T00:00:00Z`).toLocaleString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const monthLabel = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleString('en-GB', { month: 'short', timeZone: 'UTC' })
const firstName = computed(() => (user.value?.displayName || user.value?.email || '').split(/[ @]/)[0])

// Foreign-currency estimates (bills, subscriptions still to pay) use today's BNR rate.
// Everything already paid is stored in RON with the rate of its own day.
const { toRon, pending: ratesPending, failed: ratesFailed } = useRonConverter(
  computed(() => [...subscriptions.value.map((s) => s.currency), ...bills.value.map((b) => b.currency)]),
)
const plan = computed(() => buildMonthPlan({
  today, budgetCents: monthlyBudgetCents.value, expenses: expenses.value, bills: bills.value, subscriptions: subscriptions.value, toRon,
}))
const subCost = computed(() => activeSubscriptionCost(subscriptions.value, toRon))
const fixedShare = computed(() => fixedCostShare(plan.value))

const overdueCount = computed(() => plan.value.comingItems.filter((i) => i.overdue).length)
const next7 = computed(() => {
  const items = plan.value.comingItems.filter((i) => daysUntil(i.date, today) <= 7)
  return { count: items.length, cents: items.reduce((s, i) => s + i.cents, 0) }
})

const upBills = computed(() => upcomingBills(bills.value, today))
const upSubs = computed(() => upcomingSubscriptions(subscriptions.value))
const recent = computed(() => [...expenses.value].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)).slice(0, 6))

const categoryTotals = computed(() =>
  spendingByCategory(expenses.value, month).map((c) => ({
    ...c, name: byId(c.categoryId)?.name ?? 'Deleted category', color: byId(c.categoryId)?.color ?? '#a3a3a3',
  })),
)
const spentThisMonth = computed(() => plan.value.spentCents)
const donut = computed(() => {
  const total = spentThisMonth.value
  if (!total) return 'conic-gradient(#ffffff20 0 100%)'
  let acc = 0
  return `conic-gradient(${categoryTotals.value.map((c) => {
    const from = acc
    acc += (c.cents / total) * 100
    return `${c.color} ${from}% ${acc}%`
  }).join(', ')})`
})
const trend = computed(() => monthlyTrend(expenses.value, month, 6))
const trendMax = computed(() => Math.max(1, ...trend.value.map((t) => t.cents)))

// Only categories that need attention are shown (80% or more of their limit)
const limitAlerts = computed(() => {
  const spentBy = new Map(categoryTotals.value.map((c) => [c.categoryId, c.cents]))
  return limits.value
    .map((l) => ({ categoryId: l.categoryId, name: byId(l.categoryId)?.name ?? 'Deleted category', p: budgetProgress(spentBy.get(l.categoryId) ?? 0, l.limitCents) }))
    .filter((a) => a.p.level !== 'ok')
    .sort((a, b) => b.p.percent - a.p.percent)
})

const dueLabel = (date: string) => {
  const d = daysUntil(date, today)
  if (d < 0) return `${-d} day${d === -1 ? '' : 's'} overdue`
  if (d === 0) return 'today'
  return d === 1 ? 'tomorrow' : `in ${d} days`
}
const SOURCE = { manual: 'Expense', bill: 'Bill', subscription: 'Subscription' } as const

// Quick actions
const showAdd = ref(false)
const toPay = ref<BillWithId | null>(null)
const notice = ref('')
const actionError = ref('')
async function attempt(fn: () => Promise<unknown>, ok: string) {
  actionError.value = ''
  notice.value = ''
  try { await fn(); notice.value = ok } catch (e) { actionError.value = (e as Error).message }
}
async function saveExpense(input: ExpenseInput) {
  await attempt(async () => { await createExpense(input); showAdd.value = false }, 'Expense added.')
}
async function confirmPaid(cents: number, date: string, currency: string) {
  const b = toPay.value
  toPay.value = null
  if (b) await attempt(() => markAsPaid(b.id, cents, date, currency), `"${b.name}" marked as paid.`)
}
</script>
<template>
  <div>
    <AppNav />
    <main class="mx-auto max-w-6xl space-y-6 p-6">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 class="text-2xl font-semibold">Hi, {{ firstName }}</h1>
          <p class="text-sm text-white/60">{{ monthTitle }} · all amounts in RON</p>
        </div>
        <button class="rounded-lg bg-blue-600 px-5 py-2.5 font-medium" @click="showAdd = true">+ Add expense</button>
      </div>

      <p v-if="actionError" class="text-sm text-red-400" role="alert">{{ actionError }}</p>
      <p v-if="notice" class="text-sm text-green-400" role="status">{{ notice }}</p>
      <p v-if="ratesFailed" class="text-sm text-red-400" role="alert">
        Could not load today's BNR exchange rates. Bills and subscriptions in other currencies are left out of the amounts still to pay.
      </p>
      <p v-else-if="ratesPending" class="text-xs text-white/50" role="status">Getting today's BNR exchange rates...</p>
      <p v-if="loading" class="text-white/60">Loading...</p>

      <template v-else>
        <BudgetHero :plan="plan" />

        <div v-if="plan.budgetCents !== null" class="space-y-1 text-sm text-white/70">
          <p v-if="fixedShare !== null">Bills and subscriptions take <strong class="text-white">{{ fixedShare }}%</strong> of your budget this month.</p>
          <p v-if="plan.billsWithoutEstimate">
            {{ plan.billsWithoutEstimate }} bill{{ plan.billsWithoutEstimate === 1 ? ' has' : 's have' }} no estimated amount, so
            {{ plan.billsWithoutEstimate === 1 ? 'it is' : 'they are' }} not counted yet. <NuxtLink to="/bills" class="underline">Add an estimate</NuxtLink> for a more accurate number.
          </p>
        </div>

        <ul v-if="limitAlerts.length" class="flex flex-wrap gap-2" aria-label="Categories near their limit">
          <li v-for="a in limitAlerts" :key="a.categoryId" class="rounded-full px-3 py-1 text-sm"
            :class="a.p.level === 'over' ? 'bg-red-500/15 text-red-300' : 'bg-yellow-500/15 text-yellow-300'">
            {{ a.name }}: {{ a.p.percent }}% of its limit
          </li>
        </ul>

        <section class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-label="Where your money goes">
          <div class="rounded-xl border border-white/10 bg-white/5 p-4">
            <p class="text-sm text-white/60">This month in total</p>
            <p class="text-2xl font-semibold tabular-nums">{{ money(plan.expectedCents) }}</p>
            <p class="text-xs text-white/50">{{ money(plan.spentCents) }} paid + {{ money(plan.comingCents) }} still to pay</p>
          </div>
          <NuxtLink to="/expenses" class="rounded-xl border border-white/10 bg-white/5 p-4 hover:bg-white/10">
            <p class="text-sm text-white/60">Your expenses</p>
            <p class="text-2xl font-semibold tabular-nums">{{ money(plan.spentBySource.manual) }}</p>
            <p class="text-xs text-white/50">paid so far</p>
          </NuxtLink>
          <NuxtLink to="/bills" class="rounded-xl border border-white/10 bg-white/5 p-4 hover:bg-white/10">
            <p class="text-sm text-white/60">Bills</p>
            <p class="text-2xl font-semibold tabular-nums">{{ money(plan.spentBySource.bill + plan.comingBillsCents) }}</p>
            <p class="text-xs text-white/50">
              {{ money(plan.spentBySource.bill) }} paid · {{ money(plan.comingBillsCents) }} to pay
              <span v-if="overdueCount" class="ml-1 rounded bg-red-500/20 px-1.5 text-red-300">{{ overdueCount }} overdue</span>
            </p>
          </NuxtLink>
          <NuxtLink to="/subscriptions" class="rounded-xl border border-white/10 bg-white/5 p-4 hover:bg-white/10">
            <p class="text-sm text-white/60">Subscriptions</p>
            <p class="text-2xl font-semibold tabular-nums">{{ money(plan.spentBySource.subscription + plan.comingSubscriptionsCents) }}</p>
            <p class="text-xs text-white/50">
              {{ money(plan.spentBySource.subscription) }} paid · {{ money(plan.comingSubscriptionsCents) }} to pay · {{ subCost.count }} active
            </p>
          </NuxtLink>
        </section>

        <section class="rounded-xl border border-white/10 bg-white/5 p-4" aria-label="Coming up">
          <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 class="font-medium">Coming up</h2>
            <p class="text-sm text-white/70">
              <template v-if="next7.count">Next 7 days: <strong>{{ money(next7.cents) }}</strong> ({{ next7.count }} payment{{ next7.count === 1 ? '' : 's' }})</template>
              <template v-else>Nothing due in the next 7 days.</template>
            </p>
          </div>
          <div class="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div>
              <div class="mb-2 flex items-center justify-between">
                <h3 class="text-sm text-white/60">Bills</h3>
                <NuxtLink to="/bills" class="text-xs text-white/50 underline">Manage</NuxtLink>
              </div>
              <p v-if="!upBills.length" class="text-sm text-white/60">No active bills.</p>
              <ul class="space-y-2">
                <li v-for="b in upBills.slice(0, 5)" :key="b.id" class="flex items-center justify-between gap-2 rounded-lg border p-3 text-sm"
                  :class="b.overdue ? 'border-red-500/60 bg-red-500/10' : 'border-white/10'">
                  <div>
                    <p class="font-medium">{{ b.name }} <span v-if="b.expectedAmountCents" class="font-normal text-white/60">~{{ money(b.expectedAmountCents, b.currency) }}</span></p>
                    <p :class="b.overdue ? 'text-red-400' : 'text-white/60'">{{ b.nextDueDate }} · {{ dueLabel(b.nextDueDate) }}</p>
                  </div>
                  <button class="shrink-0 rounded bg-green-600 px-3 py-1 font-medium" @click="toPay = b">Mark as paid</button>
                </li>
              </ul>
            </div>
            <div>
              <div class="mb-2 flex items-center justify-between">
                <h3 class="text-sm text-white/60">Subscriptions (charged automatically)</h3>
                <NuxtLink to="/subscriptions" class="text-xs text-white/50 underline">Manage</NuxtLink>
              </div>
              <p v-if="!upSubs.length" class="text-sm text-white/60">No active subscriptions.</p>
              <ul class="space-y-2">
                <li v-for="s in upSubs.slice(0, 5)" :key="s.id" class="flex items-center justify-between rounded-lg border border-white/10 p-3 text-sm">
                  <div>
                    <p class="font-medium">{{ s.name }}</p>
                    <p class="text-white/60">{{ s.nextDueDate }} · {{ dueLabel(s.nextDueDate) }}</p>
                  </div>
                  <span class="tabular-nums">{{ money(s.amountCents, s.currency) }}</span>
                </li>
              </ul>
            </div>
          </div>
        </section>

        <section class="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div class="rounded-xl border border-white/10 bg-white/5 p-4">
            <h2 class="mb-3 font-medium">Paid this month, by category</h2>
            <p v-if="!categoryTotals.length" class="text-sm text-white/60">Nothing paid yet this month.</p>
            <div v-else class="flex items-center gap-6">
              <div class="relative h-36 w-36 shrink-0 rounded-full" :style="{ background: donut }" role="img"
                :aria-label="`Paid this month by category: ${categoryTotals.map((c) => c.name + ' ' + money(c.cents)).join(', ')}`">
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

        <section class="rounded-xl border border-white/10 bg-white/5 p-4" aria-label="Recent activity">
          <div class="mb-3 flex items-center justify-between">
            <h2 class="font-medium">Recent activity</h2>
            <NuxtLink to="/expenses" class="text-sm text-white/60 underline">See all</NuxtLink>
          </div>
          <p v-if="!recent.length" class="text-sm text-white/60">No payments yet. Add an expense or mark a bill as paid.</p>
          <ul class="divide-y divide-white/10">
            <li v-for="e in recent" :key="e.id" class="flex items-center justify-between py-2 text-sm">
              <div class="flex items-center gap-3">
                <span class="h-3 w-3 shrink-0 rounded-full" :style="{ background: byId(e.categoryId)?.color ?? '#a3a3a3' }" />
                <div>
                  <p class="font-medium">{{ e.description || byId(e.categoryId)?.name }}</p>
                  <p class="text-xs text-white/60">{{ e.date }} · {{ SOURCE[e.source] }}<template v-if="e.currency"> · {{ money(e.originalAmountCents ?? 0, e.currency) }}</template></p>
                </div>
              </div>
              <span class="font-semibold tabular-nums">−{{ money(e.amountCents) }}</span>
            </li>
          </ul>
        </section>
      </template>
    </main>

    <ExpenseForm v-if="showAdd" @save="saveExpense" @close="showAdd = false" />
    <MarkPaidDialog v-if="toPay" :bill="toPay" @confirm="confirmPaid" @close="toPay = null" />
  </div>
</template>
