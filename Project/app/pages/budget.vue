<script setup lang="ts">
import { budgetProgress, type BudgetProgress } from '~~/utils/budget'
import { monthOf, spendingByCategory, spendingBySource, spendingInMonth } from '~~/utils/dashboard'
import { formatMoney } from '~~/utils/money'

const { expenses } = useExpenses()
const { categories, byId } = useCategories()
const { monthlyBudgetCents, limits, error, setTotal, setLimit, removeLimit } = useBudget()

const month = monthOf(new Date().toISOString().slice(0, 10))
const monthTitle = new Date(`${month}-01T00:00:00Z`).toLocaleString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const money = formatMoney

const spent = computed(() => spendingInMonth(expenses.value, month))
const bySource = computed(() => spendingBySource(expenses.value, month))
const byCategory = computed(() => new Map(spendingByCategory(expenses.value, month).map((c) => [c.categoryId, c.cents])))
const total = computed(() => (monthlyBudgetCents.value ? budgetProgress(spent.value, monthlyBudgetCents.value) : null))

const BAR = { ok: 'bg-green-500', warning: 'bg-yellow-400', over: 'bg-red-500' } as const
const TEXT = { ok: 'text-green-400', warning: 'text-yellow-400', over: 'text-red-400' } as const
const LABEL = { ok: 'On track', warning: 'Close to the limit', over: 'Limit reached' } as const

const totalInput = ref('')
watch(monthlyBudgetCents, (c) => { totalInput.value = c ? (c / 100).toFixed(2) : '' }, { immediate: true })
const newCategory = ref('food')
const newLimit = ref('')
const message = ref('')
const formError = ref('')

const rows = computed(() =>
  limits.value
    .map((l) => ({ ...l, category: byId(l.categoryId), progress: budgetProgress(byCategory.value.get(l.categoryId) ?? 0, l.limitCents) as BudgetProgress }))
    .sort((a, b) => b.progress.percent - a.progress.percent),
)
const freeCategories = computed(() => categories.value.filter((c) => !limits.value.some((l) => l.categoryId === c.id)))
watch(freeCategories, (list) => { if (!list.some((c) => c.id === newCategory.value) && list[0]) newCategory.value = list[0].id }, { immediate: true })

async function attempt(fn: () => Promise<unknown>, ok: string) {
  formError.value = ''
  message.value = ''
  try { await fn(); message.value = ok } catch (e) { formError.value = (e as Error).message }
}
const toCents = (v: string) => Math.round(Number(v) * 100)
const saveTotal = () => attempt(() => setTotal(totalInput.value === '' ? null : toCents(totalInput.value)), 'Monthly budget saved.')
const addLimit = () => attempt(async () => { await setLimit(newCategory.value, toCents(newLimit.value)); newLimit.value = '' }, 'Category limit saved.')
</script>
<template>
  <div>
    <AppNav />
    <main class="mx-auto max-w-3xl space-y-6 p-6">
      <div>
        <h1 class="text-2xl font-semibold">Budget · {{ monthTitle }}</h1>
        <p class="text-sm text-white/60">All amounts are in RON. Foreign-currency payments count with the BNR rate of the day they were paid.</p>
      </div>

      <p v-if="error || formError" class="text-sm text-red-400" role="alert">{{ error || formError }}</p>
      <p v-if="message" class="text-sm text-green-400" role="status">{{ message }}</p>

      <section class="space-y-4 rounded-xl border border-white/10 bg-white/5 p-5" aria-label="Monthly budget">
        <form class="flex flex-wrap items-end gap-3" @submit.prevent="saveTotal">
          <label class="text-sm">Total monthly budget (RON)
            <input v-model="totalInput" type="number" step="0.01" min="0.01" placeholder="e.g. 4500" class="mt-1 block w-48 rounded bg-white/10 px-3 py-2" />
          </label>
          <button class="rounded bg-blue-600 px-4 py-2 font-medium">Save</button>
          <button v-if="monthlyBudgetCents" type="button" class="rounded border border-white/20 px-4 py-2" @click="totalInput = ''; saveTotal()">Remove</button>
        </form>

        <template v-if="total">
          <div class="grid grid-cols-3 gap-3 text-center">
            <div><p class="text-xs text-white/60">Budget</p><p class="text-lg font-semibold">{{ money(total.limitCents) }}</p></div>
            <div><p class="text-xs text-white/60">Spent</p><p class="text-lg font-semibold">{{ money(total.spentCents) }}</p></div>
            <div>
              <p class="text-xs text-white/60">{{ total.remainingCents < 0 ? 'Over budget by' : 'Remaining' }}</p>
              <p class="text-lg font-semibold" :class="TEXT[total.level]">{{ money(Math.abs(total.remainingCents)) }}</p>
            </div>
          </div>
          <div class="h-3 overflow-hidden rounded-full bg-white/10" role="progressbar" :aria-valuenow="Math.min(total.percent, 100)" aria-valuemin="0" aria-valuemax="100"
            :aria-label="`${total.percent}% of the monthly budget used`">
            <div class="h-full rounded-full" :class="BAR[total.level]" :style="{ width: `${Math.min(total.percent, 100)}%` }" />
          </div>
          <p class="text-sm" :class="TEXT[total.level]">{{ total.percent }}% used · {{ LABEL[total.level] }}</p>
          <div class="border-t border-white/10 pt-3 text-sm">
            <p class="mb-1 text-white/60">Where it went this month</p>
            <ul class="grid grid-cols-3 gap-3">
              <li>Your expenses <strong class="block">{{ money(bySource.manual + bySource.imported) }}</strong></li>
              <li>Bills paid <strong class="block">{{ money(bySource.bill) }}</strong></li>
              <li>Subscriptions <strong class="block">{{ money(bySource.subscription) }}</strong></li>
            </ul>
          </div>
        </template>
        <p v-else class="text-sm text-white/60">Set a total to see how much of it is left this month. Spent so far: {{ money(spent) }}.</p>
      </section>

      <section class="space-y-3 rounded-xl border border-white/10 bg-white/5 p-5" aria-label="Category limits">
        <h2 class="font-medium">Limits per category</h2>
        <form v-if="freeCategories.length" class="flex flex-wrap items-end gap-3" @submit.prevent="addLimit">
          <label class="text-sm">Category
            <select v-model="newCategory" class="mt-1 block rounded bg-white/10 px-3 py-2">
              <option v-for="c in freeCategories" :key="c.id" :value="c.id">{{ c.name }}</option>
            </select>
          </label>
          <label class="text-sm">Monthly limit (RON)
            <input v-model="newLimit" type="number" step="0.01" min="0.01" required class="mt-1 block w-40 rounded bg-white/10 px-3 py-2" />
          </label>
          <button class="rounded bg-blue-600 px-4 py-2 font-medium">Add limit</button>
        </form>

        <p v-if="!rows.length" class="text-sm text-white/60">No limits yet.</p>
        <ul class="space-y-3">
          <li v-for="r in rows" :key="r.categoryId" class="space-y-1">
            <div class="flex items-center justify-between text-sm">
              <p class="flex items-center gap-2">
                <span class="h-3 w-3 rounded-full" :style="{ background: r.category?.color ?? '#a3a3a3' }" />
                {{ r.category?.name ?? 'Deleted category' }}
              </p>
              <p>
                {{ money(r.progress.spentCents) }} / {{ money(r.limitCents) }}
                <button class="ml-3 text-red-400 underline" :aria-label="`Remove the limit for ${r.category?.name}`" @click="attempt(() => removeLimit(r.categoryId), 'Limit removed.')">Remove</button>
              </p>
            </div>
            <div class="h-2.5 overflow-hidden rounded-full bg-white/10" role="progressbar" :aria-valuenow="Math.min(r.progress.percent, 100)" aria-valuemin="0" aria-valuemax="100"
              :aria-label="`${r.category?.name}: ${r.progress.percent}% of the limit`">
              <div class="h-full rounded-full" :class="BAR[r.progress.level]" :style="{ width: `${Math.min(r.progress.percent, 100)}%` }" />
            </div>
            <p class="text-xs" :class="TEXT[r.progress.level]">
              {{ r.progress.percent }}% · {{ r.progress.remainingCents < 0 ? `over by ${money(-r.progress.remainingCents)}` : `${money(r.progress.remainingCents)} left` }}
            </p>
          </li>
        </ul>
      </section>
    </main>
  </div>
</template>
