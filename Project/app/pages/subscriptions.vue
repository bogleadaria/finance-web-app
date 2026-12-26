<script setup lang="ts">
import { normalizeToMonthly } from '~~/utils/recurrence'
import { formatMoney } from '~~/utils/money'
import type { SubscriptionInput, SubscriptionWithId } from '~~/services/subscriptionService'

const { subscriptions, loading, error, create, update, cancel, reactivate, remove } = useSubscriptions()
const config = useRuntimeConfig().public

const editing = ref<SubscriptionWithId | null>(null)
const showForm = ref(false)
const toDelete = ref<SubscriptionWithId | null>(null)
const actionError = ref('')
const autoPayMsg = ref('')

const money = formatMoney
const { byId } = useCategories()
const categoryName = (id: string) => byId(id)?.name ?? id
const active = computed(() => subscriptions.value.filter((s) => s.status === 'active'))
const cancelled = computed(() => subscriptions.value.filter((s) => s.status === 'cancelled'))
const { toRon, pending, failed: ratesFailed, reason: ratesReason } = useRonConverter(computed(() => active.value.map((s) => s.currency)))
const monthlyTotal = computed(() => active.value.reduce((sum, s) => sum + toRon(normalizeToMonthly(s), s.currency), 0))

function openAdd() { editing.value = null; showForm.value = true }
function openEdit(s: SubscriptionWithId) { editing.value = s; showForm.value = true }

async function attempt(fn: () => Promise<unknown>) {
  actionError.value = ''
  try { await fn() } catch (e) { actionError.value = (e as Error).message }
}
async function save(input: SubscriptionInput) {
  await attempt(async () => {
    if (editing.value) await update(editing.value.id, input)
    else await create(input)
    showForm.value = false
  })
}
async function confirmDelete() {
  const s = toDelete.value
  toDelete.value = null
  if (s) await attempt(() => remove(s.id))
}
async function onReactivate(s: SubscriptionWithId) {
  await attempt(() => reactivate(s.id, new Date().toISOString().slice(0, 10)))
}

// Emulator only: the emulator does not run schedules, so we trigger the daily job by hand.
async function runAutoPay() {
  autoPayMsg.value = 'Running...'
  try {
    const r = await $fetch<{ autoPay: { paymentsCreated: number } }>('http://127.0.0.1:5001/demo-finance/us-central1/runDailyJobsNow')
    autoPayMsg.value = `${r.autoPay.paymentsCreated} payment(s) created. Reminders were sent too (see Settings).`
  } catch {
    autoPayMsg.value = 'Could not reach the functions emulator.'
  }
}
</script>
<template>
  <div>
    <AppNav />
    <main class="mx-auto max-w-3xl space-y-6 p-6">
      <div class="flex items-center justify-between">
        <div>
          <h1 class="text-2xl font-semibold">Subscriptions</h1>
          <p class="text-sm text-white/60">{{ active.length }} active, {{ pending ? '...' : money(monthlyTotal) }} per month (in RON). Recorded automatically on the due date (when you open the app, and by the daily job if it is set up).</p>
        </div>
        <button class="rounded bg-blue-600 px-4 py-2 font-medium" @click="openAdd">Add subscription</button>
      </div>

      <p v-if="ratesFailed" class="text-sm text-red-400" role="alert">Could not load BNR exchange rates. The monthly total leaves out foreign-currency subscriptions. <span class="text-white/60">{{ ratesReason }}</span></p>
      <p v-if="error || actionError" class="text-sm text-red-400" role="alert">{{ error || actionError }}</p>
      <p v-if="loading" class="text-white/60">Loading...</p>
      <p v-else-if="!subscriptions.length" class="rounded border border-dashed border-white/20 p-8 text-center text-white/60">
        No subscriptions yet. Add Netflix, Spotify or anything that renews by itself.
      </p>

      <ul class="space-y-2">
        <li v-for="s in active" :key="s.id" class="flex items-center justify-between rounded-lg border border-white/10 bg-white/5 p-4">
          <div>
            <p class="font-medium">{{ s.name }} <span class="text-xs text-white/50">{{ categoryName(s.categoryId) }}</span></p>
            <p class="text-sm text-white/60">
              {{ money(s.amountCents, s.currency) }} / {{ s.cycle }} · next payment {{ s.nextDueDate }}
            </p>
            <p class="text-xs text-green-400">
              Paid automatically<template v-if="s.lastAutoPaidAt"> · last on {{ s.lastAutoPaidAt.slice(0, 10) }}</template>
            </p>
          </div>
          <div class="flex gap-2 text-sm">
            <button class="rounded border border-white/20 px-3 py-1" @click="openEdit(s)">Edit</button>
            <button class="rounded border border-white/20 px-3 py-1" @click="attempt(() => cancel(s.id))">Cancel</button>
            <button class="rounded border border-red-500/50 px-3 py-1 text-red-400" @click="toDelete = s">Delete</button>
          </div>
        </li>
      </ul>

      <section v-if="cancelled.length" class="space-y-2">
        <h2 class="text-sm uppercase tracking-wide text-white/50">Cancelled</h2>
        <ul class="space-y-2">
          <li v-for="s in cancelled" :key="s.id" class="flex items-center justify-between rounded-lg border border-white/10 p-4 opacity-70">
            <div>
              <p class="font-medium line-through">{{ s.name }}</p>
              <p class="text-sm text-white/60">{{ money(s.amountCents, s.currency) }} / {{ s.cycle }} · cancelled {{ s.cancelledAt?.slice(0, 10) }}</p>
            </div>
            <div class="flex gap-2 text-sm">
              <button class="rounded border border-white/20 px-3 py-1" @click="onReactivate(s)">Reactivate</button>
              <button class="rounded border border-red-500/50 px-3 py-1 text-red-400" @click="toDelete = s">Delete</button>
            </div>
          </li>
        </ul>
      </section>

      <div v-if="config.useEmulator" class="rounded border border-dashed border-yellow-500/50 p-3 text-sm text-yellow-300">
        Dev tool: the daily job does not run on its own in the emulator.
        <button class="ml-2 underline" @click="runAutoPay">Run auto-pay now</button>
        <span class="ml-2">{{ autoPayMsg }}</span>
      </div>
    </main>

    <SubscriptionForm v-if="showForm" :subscription="editing" @save="save" @close="showForm = false" />

    <div v-if="toDelete" class="fixed inset-0 z-10 flex items-center justify-center bg-black/60 p-4">
      <div class="w-full max-w-sm space-y-4 rounded-xl border border-white/10 bg-neutral-900 p-6">
        <p>Delete <strong>{{ toDelete.name }}</strong>? Past payments and expenses stay in your history.</p>
        <div class="flex justify-end gap-2">
          <button class="rounded border border-white/20 px-4 py-2" @click="toDelete = null">Keep it</button>
          <button class="rounded bg-red-600 px-4 py-2 font-medium" @click="confirmDelete">Delete</button>
        </div>
      </div>
    </div>
  </div>
</template>
