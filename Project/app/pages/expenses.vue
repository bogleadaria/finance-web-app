<script setup lang="ts">
import { filterExpenses, type ExpenseFilter } from '~~/utils/expenseFilter'
import { formatMoney } from '~~/utils/money'
import type { ExpenseInput, ExpenseWithId } from '~~/services/expenseService'

const { expenses, loading, error, create, update, remove } = useExpenses()
const { categories, byId } = useCategories()

const editing = ref<ExpenseWithId | null>(null)
const showForm = ref(false)
const toDelete = ref<ExpenseWithId | null>(null)
const actionError = ref('')

// Filter fields are strings from the inputs; convert to the typed filter below
const f = reactive({ from: '', to: '', categoryId: '', min: '', max: '', text: '', source: '' })
const filter = computed<ExpenseFilter>(() => ({
  from: f.from || undefined,
  to: f.to || undefined,
  categoryId: f.categoryId || undefined,
  minCents: f.min === '' ? undefined : Math.round(Number(f.min) * 100),
  maxCents: f.max === '' ? undefined : Math.round(Number(f.max) * 100),
  text: f.text || undefined,
  source: (f.source || undefined) as ExpenseFilter['source'],
}))
const filtered = computed(() => filterExpenses(expenses.value, filter.value))
const total = computed(() => filtered.value.reduce((s, e) => s + e.amountCents, 0))
const hasFilter = computed(() => Object.values(f).some((v) => v !== ''))
// Quick month filter: sets the date range to one month
const monthPick = ref('')
watch(monthPick, (m) => {
  if (!m) return
  const [y, mo] = m.split('-').map(Number) as [number, number]
  f.from = `${m}-01`
  f.to = `${m}-${String(new Date(Date.UTC(y, mo, 0)).getUTCDate()).padStart(2, '0')}`
})
function clearFilters() { monthPick.value = ''; Object.assign(f, { from: '', to: '', categoryId: '', min: '', max: '', text: '', source: '' }) }

const money = formatMoney
const SOURCE_LABEL = { manual: 'Manual', bill: 'Bill', subscription: 'Subscription', imported: 'Bank import' } as const

function openAdd() { editing.value = null; showForm.value = true }
function openEdit(e: ExpenseWithId) { editing.value = e; showForm.value = true }
async function attempt(fn: () => Promise<unknown>) {
  actionError.value = ''
  try { await fn() } catch (e) { actionError.value = (e as Error).message }
}
async function save(input: ExpenseInput) {
  await attempt(async () => {
    if (editing.value) await update(editing.value.id, input)
    else await create(input)
    showForm.value = false
  })
}
async function confirmDelete() {
  const e = toDelete.value
  toDelete.value = null
  if (e) await attempt(() => remove(e.id))
}
</script>
<template>
  <div>
    <AppNav />
    <main class="mx-auto max-w-4xl space-y-5 p-6">
      <div class="flex items-center justify-between">
        <div>
          <h1 class="text-2xl font-semibold">Expenses</h1>
          <p class="text-sm text-white/60">{{ filtered.length }} shown, {{ money(total) }} in total (RON). Bills and subscriptions add their payments here.</p>
        </div>
        <button class="rounded bg-blue-600 px-4 py-2 font-medium" @click="openAdd">Add expense</button>
      </div>

      <section class="grid grid-cols-2 gap-3 rounded-lg border border-white/10 bg-white/5 p-4 text-sm md:grid-cols-5" aria-label="Filters">
        <label>Month <input v-model="monthPick" type="month" class="mt-1 w-full rounded bg-white/10 px-2 py-1" /></label>
        <label>From <input v-model="f.from" type="date" class="mt-1 w-full rounded bg-white/10 px-2 py-1" /></label>
        <label>To <input v-model="f.to" type="date" class="mt-1 w-full rounded bg-white/10 px-2 py-1" /></label>
        <label>Category
          <select v-model="f.categoryId" class="mt-1 w-full rounded bg-white/10 px-2 py-1">
            <option value="">All</option>
            <option v-for="c in categories" :key="c.id" :value="c.id">{{ c.name }}</option>
          </select>
        </label>
        <label>Source
          <select v-model="f.source" class="mt-1 w-full rounded bg-white/10 px-2 py-1">
            <option value="">All</option>
            <option value="manual">Manual</option>
            <option value="bill">Bill</option>
            <option value="subscription">Subscription</option>
            <option value="imported">Bank import</option>
          </select>
        </label>
        <label>Min amount (RON) <input v-model="f.min" type="number" step="0.01" min="0" class="mt-1 w-full rounded bg-white/10 px-2 py-1" /></label>
        <label>Max amount (RON) <input v-model="f.max" type="number" step="0.01" min="0" class="mt-1 w-full rounded bg-white/10 px-2 py-1" /></label>
        <label class="col-span-2">Search description
          <input v-model="f.text" type="search" placeholder="e.g. netflix" class="mt-1 w-full rounded bg-white/10 px-2 py-1" />
        </label>
        <button v-if="hasFilter" class="col-span-full justify-self-start text-white/70 underline" @click="clearFilters">Clear filters</button>
      </section>

      <p v-if="error || actionError" class="text-sm text-red-400" role="alert">{{ error || actionError }}</p>
      <p v-if="loading" class="text-white/60">Loading...</p>
      <p v-else-if="!expenses.length" class="rounded border border-dashed border-white/20 p-8 text-center text-white/60">
        No expenses yet. Add one, or mark a bill as paid.
      </p>
      <p v-else-if="!filtered.length" class="text-white/60">No expenses match these filters.</p>

      <ul class="space-y-2">
        <li v-for="e in filtered" :key="e.id" class="flex items-center justify-between rounded-lg border border-white/10 bg-white/5 p-3">
          <div class="flex items-center gap-3">
            <span class="h-3 w-3 shrink-0 rounded-full" :style="{ background: byId(e.categoryId)?.color ?? '#a3a3a3' }" />
            <div>
              <p class="font-medium">{{ e.description || byId(e.categoryId)?.name || e.categoryId }}</p>
              <p class="text-xs text-white/60">
                {{ e.date }} · {{ byId(e.categoryId)?.name ?? 'Deleted category' }} ·
                <span class="rounded bg-white/10 px-1.5 py-0.5">{{ SOURCE_LABEL[e.source] }}</span>
              </p>
            </div>
          </div>
          <div class="flex items-center gap-3">
            <div class="text-right">
              <p class="font-semibold">{{ money(e.amountCents) }}</p>
              <p v-if="e.currency" class="text-xs text-white/60">
                {{ money(e.originalAmountCents ?? 0, e.currency) }} × {{ e.fxRate }} (BNR {{ e.fxDate }})
              </p>
            </div>
            <button class="rounded border border-white/20 px-3 py-1 text-sm" @click="openEdit(e)">Edit</button>
            <button class="rounded border border-red-500/50 px-3 py-1 text-sm text-red-400" @click="toDelete = e">Delete</button>
          </div>
        </li>
      </ul>
    </main>

    <ExpenseForm v-if="showForm" :expense="editing" @save="save" @close="showForm = false" />
    <div v-if="toDelete" class="fixed inset-0 z-10 flex items-center justify-center bg-black/60 p-4">
      <div class="w-full max-w-sm space-y-4 rounded-xl border border-white/10 bg-neutral-900 p-6">
        <p>Delete this expense of <strong>{{ money(toDelete.amountCents) }}</strong>?</p>
        <div class="flex justify-end gap-2">
          <button class="rounded border border-white/20 px-4 py-2" @click="toDelete = null">Keep it</button>
          <button class="rounded bg-red-600 px-4 py-2 font-medium" @click="confirmDelete">Delete</button>
        </div>
      </div>
    </div>
  </div>
</template>
