<script setup lang="ts">
import { cashflowTrend, spendingByCategory, upcomingBills, upcomingSubscriptions, daysUntil, monthOf, activeSubscriptionCost, shiftMonth, browsableMonths, clampMonth } from '~~/utils/dashboard'
import { buildMonthPlan, fixedCostShare, netCents } from '~~/utils/monthPlan'
import { budgetProgress } from '~~/utils/budget'
import { formatMoney } from '~~/utils/money'
import type { ExpenseInput } from '~~/services/expenseService'
import type { BillWithId } from '~~/services/billService'

const { user } = useAuth()
const { expenses, loading: loadingExpenses, create: createExpense } = useExpenses()
const { income, loading: loadingIncome } = useIncome()
const { subscriptions, loading: loadingSubs } = useSubscriptions()
const { bills, loading: loadingBills, markAsPaid } = useBills()
const { byId } = useCategories()
const { monthlyBudgetCents, limits } = useBudget()
const { pending: pendingDetected } = useImport()

const money = formatMoney
const loading = computed(() => loadingExpenses.value || loadingSubs.value || loadingBills.value || loadingIncome.value)
const today = new Date().toISOString().slice(0, 10)
const currentMonth = monthOf(today)
// The month on screen. Kept in the URL (?month=2026-10) so the browser back button and refresh keep it.
const route = useRoute()
const router = useRouter()
// History starts at the oldest expense or income; next month is the last one (it shows what is scheduled)
const range = computed(() => browsableMonths([...expenses.value, ...income.value].map((x) => x.date), currentMonth, shiftMonth(currentMonth, 1)))
const activeMonths = computed(() => [...new Set([...expenses.value, ...income.value].map((x) => monthOf(x.date)))])
const month = computed({
  get: () => {
    const q = typeof route.query.month === 'string' && /^\d{4}-\d{2}$/.test(route.query.month) ? route.query.month : currentMonth
    return clampMonth(q, range.value.min, range.value.max)
  },
  set: (m: string) => { router.replace({ query: m === currentMonth ? {} : { month: m } }) },
})
const monthLabel = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleString('en-GB', { month: 'short', timeZone: 'UTC' })
const firstName = computed(() => (user.value?.displayName || user.value?.email || '').split(/[ @]/)[0])

const { toRon, pending: ratesPending, failed: ratesFailed } = useRonConverter(
  computed(() => [...subscriptions.value.map((s) => s.currency), ...bills.value.map((b) => b.currency)]),
)
const plan = computed(() => buildMonthPlan({
  today, month: month.value, budgetCents: monthlyBudgetCents.value, expenses: expenses.value, income: income.value,
  bills: bills.value, subscriptions: subscriptions.value, toRon,
}))
const isCurrent = computed(() => plan.value.period === 'current')
const net = computed(() => netCents(plan.value))
const subCost = computed(() => activeSubscriptionCost(subscriptions.value, toRon))
const fixedShare = computed(() => fixedCostShare(plan.value))
const overdueCount = computed(() => plan.value.comingItems.filter((i) => i.overdue).length)
const next7 = computed(() => {
  const items = plan.value.comingItems.filter((i) => daysUntil(i.date, today) <= 7)
  return { count: items.length, cents: items.reduce((s, i) => s + i.cents, 0) }
})
const upBills = computed(() => upcomingBills(bills.value, today))
const upSubs = computed(() => upcomingSubscriptions(subscriptions.value))

// A budget on its own is enough: the dashboard then shows the full budget with nothing spent yet
const hasAnyData = computed(() => !!(monthlyBudgetCents.value || expenses.value.length || income.value.length || subscriptions.value.length || bills.value.length))
// Jump to the latest month with activity when the current one is empty (for example right after importing an old statement)
const latestActivity = computed(() => [...expenses.value, ...income.value].map((x) => monthOf(x.date)).sort().at(-1))
const monthIsEmpty = computed(() => !plan.value.spentCents && !plan.value.incomeCents && !plan.value.comingCents)

// Everything that happened in the month, newest first: money out and money in together
const activity = computed(() => {
  const out = expenses.value.filter((e) => monthOf(e.date) === month.value).map((e) => ({
    id: `e_${e.id}`, date: e.date, createdAt: e.createdAt, cents: -e.amountCents, title: e.description || byId(e.categoryId)?.name || 'Expense',
    sub: byId(e.categoryId)?.name ?? 'Deleted category', color: byId(e.categoryId)?.color ?? '#a3a3a3', source: e.source,
  }))
  const inn = income.value.filter((i) => monthOf(i.date) === month.value).map((i) => ({
    id: `i_${i.id}`, date: i.date, createdAt: i.createdAt, cents: i.amountCents, title: i.description || 'Income',
    sub: i.type === 'salary' ? 'Salary' : 'Income', color: '#22c55e', source: i.source,
  }))
  return [...out, ...inn].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
})
const showAllActivity = ref(false)
watch(month, () => { showAllActivity.value = false })

const categoryTotals = computed(() =>
  spendingByCategory(expenses.value, month.value).map((c) => ({
    ...c, name: byId(c.categoryId)?.name ?? 'Deleted category', color: byId(c.categoryId)?.color ?? '#a3a3a3',
  })),
)
const donut = computed(() => {
  const total = plan.value.spentCents
  if (!total) return 'conic-gradient(#ffffff20 0 100%)'
  let acc = 0
  return `conic-gradient(${categoryTotals.value.map((c) => {
    const from = acc
    acc += (c.cents / total) * 100
    return `${c.color} ${from}% ${acc}%`
  }).join(', ')})`
})
const trend = computed(() => cashflowTrend(expenses.value, income.value, month.value, 6))
const trendMax = computed(() => Math.max(1, ...trend.value.flatMap((t) => [t.inCents, t.outCents])))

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
const SOURCE = { manual: 'Manual', bill: 'Bill', subscription: 'Subscription', imported: 'Bank import' } as const

const showAdd = ref(false)
const toPay = ref<BillWithId | null>(null)
const notice = ref('')
const actionError = ref('')
async function attempt(fn: () => Promise<unknown>, ok: string) {
  actionError.value = ''
  notice.value = ''
  try { await fn(); notice.value = ok } catch (e) { actionError.value = (e as Error).message }
}
const saveExpense = (input: ExpenseInput) => attempt(async () => { await createExpense(input); showAdd.value = false }, 'Expense added.')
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
        <div class="space-y-1">
          <h1 class="text-2xl font-semibold">Hi, {{ firstName }}</h1>
          <MonthSwitcher v-model="month" :current="currentMonth" :min="range.min" :max="range.max" :active-months="activeMonths" />
        </div>
        <div class="flex gap-2">
          <NuxtLink to="/income" class="rounded-lg border border-white/20 px-4 py-2.5 font-medium">+ Income</NuxtLink>
          <button class="rounded-lg bg-blue-600 px-5 py-2.5 font-medium" @click="showAdd = true">+ Add expense</button>
        </div>
      </div>

      <p v-if="actionError" class="text-sm text-red-400" role="alert">{{ actionError }}</p>
      <p v-if="notice" class="text-sm text-green-400" role="status">{{ notice }}</p>
      <p v-if="ratesFailed" class="text-sm text-red-400" role="alert">
        Could not load today's BNR exchange rates. Bills and subscriptions in other currencies are left out of the amounts still to pay.
      </p>
      <p v-else-if="ratesPending" class="text-xs text-white/50" role="status">Getting today's BNR exchange rates...</p>
      <p v-if="loading" class="text-white/60">Loading...</p>

      <template v-else>
        <NuxtLink v-if="pendingDetected.length" to="/import/review" class="flex items-center justify-between rounded-xl border border-blue-500/50 bg-blue-500/10 p-4 text-sm font-medium">
          <span>We found {{ pendingDetected.length }} possible subscription{{ pendingDetected.length === 1 ? '' : 's' }} in your bank data</span>
          <span>Review →</span>
        </NuxtLink>

        <div v-if="!hasAnyData" class="space-y-3 rounded-2xl border border-dashed border-white/20 p-8 text-center">
          <p class="text-lg font-semibold">Let's get your money in one place</p>
          <p class="text-sm text-white/70">Import a bank statement to see your spending and income for the last months, or add your income and expenses by hand.</p>
          <div class="flex flex-wrap justify-center gap-2">
            <NuxtLink to="/import" class="rounded bg-blue-600 px-4 py-2 font-medium">Import a statement</NuxtLink>
            <NuxtLink to="/income" class="rounded border border-white/20 px-4 py-2">Add income</NuxtLink>
            <NuxtLink to="/budget" class="rounded border border-white/20 px-4 py-2">Set expected income</NuxtLink>
          </div>
        </div>

        <template v-else>
          <p v-if="monthIsEmpty && latestActivity && latestActivity !== month" class="rounded-lg border border-white/10 bg-white/5 p-3 text-sm">
            Nothing recorded in this month. Your latest activity is in
            <button class="underline" @click="month = latestActivity">{{ new Date(`${latestActivity}-01T00:00:00Z`).toLocaleString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }) }}</button>.
          </p>

          <BudgetHero :plan="plan" />

          <section class="grid grid-cols-1 gap-4 sm:grid-cols-3" aria-label="Money in and out">
            <NuxtLink to="/income" class="rounded-xl border border-white/10 bg-white/5 p-4 hover:bg-white/10">
              <p class="text-sm text-white/60">Money in</p>
              <p class="text-2xl font-semibold tabular-nums text-green-400">+{{ money(plan.incomeCents) }}</p>
            </NuxtLink>
            <NuxtLink to="/expenses" class="rounded-xl border border-white/10 bg-white/5 p-4 hover:bg-white/10">
              <p class="text-sm text-white/60">Money out</p>
              <p class="text-2xl font-semibold tabular-nums">−{{ money(plan.spentCents) }}</p>
              <p v-if="plan.comingCents" class="text-xs text-white/50">+ {{ money(plan.comingCents) }} still to pay</p>
            </NuxtLink>
            <div class="rounded-xl border border-white/10 bg-white/5 p-4">
              <p class="text-sm text-white/60">{{ net >= 0 ? 'Saved' : 'Spent more than came in' }}</p>
              <p class="text-2xl font-semibold tabular-nums" :class="net >= 0 ? 'text-green-400' : 'text-red-400'">{{ net >= 0 ? '+' : '−' }}{{ money(Math.abs(net)) }}</p>
              <p v-if="plan.incomeCents" class="text-xs text-white/50">{{ Math.round((plan.spentCents / plan.incomeCents) * 100) }}% of your income spent</p>
            </div>
          </section>

          <div v-if="plan.baseCents !== null" class="space-y-1 text-sm text-white/70">
            <p v-if="fixedShare !== null && (isCurrent || fixedShare > 0)">Bills and subscriptions take <strong class="text-white">{{ fixedShare }}%</strong> of your money{{ isCurrent ? ' this month' : '' }}.</p>
            <p v-if="plan.billsWithoutEstimate">
              {{ plan.billsWithoutEstimate }} bill{{ plan.billsWithoutEstimate === 1 ? ' has' : 's have' }} no estimated amount, so
              {{ plan.billsWithoutEstimate === 1 ? 'it is' : 'they are' }} not counted yet. <NuxtLink to="/bills" class="underline">Add an estimate</NuxtLink>.
            </p>
          </div>

          <ul v-if="limitAlerts.length" class="flex flex-wrap gap-2" aria-label="Categories near their limit">
            <li v-for="a in limitAlerts" :key="a.categoryId" class="rounded-full px-3 py-1 text-sm"
              :class="a.p.level === 'over' ? 'bg-red-500/15 text-red-300' : 'bg-yellow-500/15 text-yellow-300'">
              {{ a.name }}: {{ a.p.percent }}% of its limit
            </li>
          </ul>

          <section class="grid grid-cols-1 gap-4 sm:grid-cols-3" aria-label="Where your money goes">
            <NuxtLink to="/expenses" class="rounded-xl border border-white/10 bg-white/5 p-4 hover:bg-white/10">
              <p class="text-sm text-white/60">Everyday spending</p>
              <p class="text-2xl font-semibold tabular-nums">{{ money(plan.spentBySource.manual + plan.spentBySource.imported) }}</p>
              <p class="text-xs text-white/50">{{ money(plan.spentBySource.imported) }} from bank imports · {{ money(plan.spentBySource.manual) }} added by you</p>
            </NuxtLink>
            <NuxtLink to="/bills" class="rounded-xl border border-white/10 bg-white/5 p-4 hover:bg-white/10">
              <p class="text-sm text-white/60">Bills</p>
              <p class="text-2xl font-semibold tabular-nums">{{ money(plan.spentBySource.bill + plan.comingBillsCents) }}</p>
              <p class="text-xs text-white/50">
                {{ money(plan.spentBySource.bill) }} paid<template v-if="plan.period !== 'past'"> · {{ money(plan.comingBillsCents) }} to pay</template>
                <span v-if="overdueCount" class="ml-1 rounded bg-red-500/20 px-1.5 text-red-300">{{ overdueCount }} overdue</span>
              </p>
            </NuxtLink>
            <NuxtLink to="/subscriptions" class="rounded-xl border border-white/10 bg-white/5 p-4 hover:bg-white/10">
              <p class="text-sm text-white/60">Subscriptions</p>
              <p class="text-2xl font-semibold tabular-nums">{{ money(plan.spentBySource.subscription + plan.comingSubscriptionsCents) }}</p>
              <p class="text-xs text-white/50">
                {{ money(plan.spentBySource.subscription) }} paid<template v-if="plan.period !== 'past'"> · {{ money(plan.comingSubscriptionsCents) }} to pay</template> · {{ subCost.count }} active
              </p>
            </NuxtLink>
          </section>

          <section v-if="isCurrent" class="rounded-xl border border-white/10 bg-white/5 p-4" aria-label="Coming up">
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

          <section v-else-if="plan.period === 'future' && plan.comingItems.length" class="rounded-xl border border-white/10 bg-white/5 p-4" aria-label="Scheduled">
            <h2 class="mb-3 font-medium">Scheduled in this month</h2>
            <ul class="divide-y divide-white/10 text-sm">
              <li v-for="i in plan.comingItems" :key="`${i.kind}_${i.id}_${i.date}`" class="flex justify-between py-2">
                <span>{{ i.date }} · {{ i.name }} <span class="text-white/50">{{ i.kind === 'bill' ? 'bill' : 'subscription' }}</span></span>
                <span class="tabular-nums">{{ i.cents ? money(i.cents) : 'no estimate' }}</span>
              </li>
            </ul>
          </section>

          <section class="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div class="rounded-xl border border-white/10 bg-white/5 p-4">
              <h2 class="mb-3 font-medium">Spent by category</h2>
              <p v-if="!categoryTotals.length" class="text-sm text-white/60">Nothing spent in this month.</p>
              <div v-else class="flex items-center gap-6">
                <div class="relative h-36 w-36 shrink-0 rounded-full" :style="{ background: donut }" role="img"
                  :aria-label="`Spent by category: ${categoryTotals.map((c) => c.name + ' ' + money(c.cents)).join(', ')}`">
                  <div class="absolute inset-5 rounded-full bg-neutral-900" />
                </div>
                <ul class="space-y-1 text-sm">
                  <li v-for="c in categoryTotals" :key="c.categoryId" class="flex items-center gap-2">
                    <span class="h-3 w-3 rounded-full" :style="{ background: c.color }" />
                    {{ c.name }} <span class="text-white/60">{{ money(c.cents) }} · {{ Math.round((c.cents / plan.spentCents) * 100) }}%</span>
                  </li>
                </ul>
              </div>
            </div>

            <div class="rounded-xl border border-white/10 bg-white/5 p-4">
              <div class="mb-3 flex items-center justify-between">
                <h2 class="font-medium">Last 6 months</h2>
                <p class="flex gap-3 text-xs text-white/70">
                  <span><span class="mr-1 inline-block h-2.5 w-2.5 rounded-sm bg-green-500" />In</span>
                  <span><span class="mr-1 inline-block h-2.5 w-2.5 rounded-sm bg-blue-500" />Out</span>
                </p>
              </div>
              <div class="flex h-40 items-end gap-2">
                <button v-for="t in trend" :key="t.month" :disabled="t.month < range.min" class="flex h-full flex-1 flex-col items-center justify-end gap-1 rounded hover:bg-white/5 disabled:cursor-default disabled:opacity-30 disabled:hover:bg-transparent"
                  :aria-label="`${monthLabel(t.month)}: ${money(t.inCents)} in, ${money(t.outCents)} out. Show this month.`" @click="month = t.month">
                  <div class="flex h-full w-full items-end justify-center gap-0.5">
                    <div class="w-1/3 rounded-t bg-green-500" :style="{ height: `${(t.inCents / trendMax) * 100}%`, minHeight: t.inCents ? '3px' : '0' }" />
                    <div class="w-1/3 rounded-t bg-blue-500" :style="{ height: `${(t.outCents / trendMax) * 100}%`, minHeight: t.outCents ? '3px' : '0' }" />
                  </div>
                  <span class="text-xs" :class="t.month === month ? 'font-semibold underline' : 'text-white/60'">{{ monthLabel(t.month) }}</span>
                </button>
              </div>
              <p class="mt-2 text-xs text-white/50">Click a month to open it.</p>
            </div>
          </section>

          <section class="rounded-xl border border-white/10 bg-white/5 p-4" aria-label="Activity">
            <div class="mb-3 flex items-center justify-between">
              <h2 class="font-medium">Activity in {{ new Date(`${month}-01T00:00:00Z`).toLocaleString('en-GB', { month: 'long', timeZone: 'UTC' }) }}</h2>
              <NuxtLink to="/expenses" class="text-sm text-white/60 underline">All expenses</NuxtLink>
            </div>
            <p v-if="!activity.length" class="text-sm text-white/60">Nothing in this month.</p>
            <ul class="divide-y divide-white/10">
              <li v-for="a in (showAllActivity ? activity : activity.slice(0, 8))" :key="a.id" class="flex items-center justify-between py-2 text-sm">
                <div class="flex items-center gap-3">
                  <span class="h-3 w-3 shrink-0 rounded-full" :style="{ background: a.color }" />
                  <div>
                    <p class="font-medium">{{ a.title }}</p>
                    <p class="text-xs text-white/60">{{ a.date }} · {{ a.sub }} · {{ a.cents > 0 ? (a.source === 'imported' ? 'Bank import' : 'Manual') : SOURCE[a.source as keyof typeof SOURCE] }}</p>
                  </div>
                </div>
                <span class="font-semibold tabular-nums" :class="a.cents > 0 ? 'text-green-400' : ''">{{ a.cents > 0 ? '+' : '−' }}{{ money(Math.abs(a.cents)) }}</span>
              </li>
            </ul>
            <button v-if="activity.length > 8" class="mt-2 text-sm text-white/70 underline" @click="showAllActivity = !showAllActivity">
              {{ showAllActivity ? 'Show less' : `Show all ${activity.length}` }}
            </button>
          </section>
        </template>
      </template>
    </main>

    <ExpenseForm v-if="showAdd" @save="saveExpense" @close="showAdd = false" />
    <MarkPaidDialog v-if="toPay" :bill="toPay" @confirm="confirmPaid" @close="toPay = null" />
  </div>
</template>
