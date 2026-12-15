<script setup lang="ts">
import { DEFAULT_CATEGORIES } from '~~/utils/defaultCategories'
import type { BillInput, BillWithId } from '~~/services/billService'

const { bills, loading, error, create, update, cancel, reactivate, remove, markAsPaid } = useBills()

const editing = ref<BillWithId | null>(null)
const showForm = ref(false)
const toDelete = ref<BillWithId | null>(null)
const toPay = ref<BillWithId | null>(null)
const actionError = ref('')
const notice = ref('')

const today = new Date().toISOString().slice(0, 10)
const money = (cents: number) => new Intl.NumberFormat(undefined, { style: 'currency', currency: 'EUR' }).format(cents / 100)
const categoryName = (id: string) => DEFAULT_CATEGORIES.find((c) => c.id === id)?.name ?? id
const isOverdue = (b: BillWithId) => b.nextDueDate < today
const active = computed(() => bills.value.filter((b) => b.status === 'active'))
const cancelled = computed(() => bills.value.filter((b) => b.status === 'cancelled'))

function openAdd() { editing.value = null; showForm.value = true }
function openEdit(b: BillWithId) { editing.value = b; showForm.value = true }

async function attempt(fn: () => Promise<unknown>) {
  actionError.value = ''
  notice.value = ''
  try { await fn() } catch (e) { actionError.value = (e as Error).message }
}
async function save(input: BillInput) {
  await attempt(async () => {
    if (editing.value) await update(editing.value.id, input)
    else await create(input)
    showForm.value = false
  })
}
async function confirmPaid(cents: number, date: string) {
  const b = toPay.value
  toPay.value = null
  if (b) await attempt(async () => {
    await markAsPaid(b.id, cents, date)
    notice.value = `"${b.name}" marked as paid. An expense was added.`
  })
}
async function confirmDelete() {
  const b = toDelete.value
  toDelete.value = null
  if (b) await attempt(() => remove(b.id))
}
</script>
<template>
  <div>
    <AppNav />
    <main class="mx-auto max-w-3xl space-y-6 p-6">
      <div class="flex items-center justify-between">
        <div>
          <h1 class="text-2xl font-semibold">Bills</h1>
          <p class="text-sm text-white/60">{{ active.length }} active. You mark each bill as paid and enter the amount.</p>
        </div>
        <button class="rounded bg-blue-600 px-4 py-2 font-medium" @click="openAdd">Add bill</button>
      </div>

      <p v-if="error || actionError" class="text-sm text-red-400" role="alert">{{ error || actionError }}</p>
      <p v-if="notice" class="text-sm text-green-400" role="status">{{ notice }}</p>
      <p v-if="loading" class="text-white/60">Loading...</p>
      <p v-else-if="!bills.length" class="rounded border border-dashed border-white/20 p-8 text-center text-white/60">
        No bills yet. Add rent, electricity, phone or insurance.
      </p>

      <ul class="space-y-2">
        <li v-for="b in active" :key="b.id"
          class="flex items-center justify-between rounded-lg border p-4"
          :class="isOverdue(b) ? 'border-red-500/60 bg-red-500/10' : 'border-white/10 bg-white/5'">
          <div>
            <p class="font-medium">
              {{ b.name }} <span class="text-xs text-white/50">{{ categoryName(b.categoryId) }}</span>
              <span v-if="isOverdue(b)" class="ml-2 rounded bg-red-600 px-2 py-0.5 text-xs">Overdue</span>
            </p>
            <p class="text-sm text-white/60">
              <template v-if="b.expectedAmountCents">about {{ money(b.expectedAmountCents) }} · </template>{{ b.cycle }} · due {{ b.nextDueDate }}
            </p>
          </div>
          <div class="flex gap-2 text-sm">
            <button class="rounded bg-green-600 px-3 py-1 font-medium" @click="toPay = b">Mark as paid</button>
            <button class="rounded border border-white/20 px-3 py-1" @click="openEdit(b)">Edit</button>
            <button class="rounded border border-white/20 px-3 py-1" @click="attempt(() => cancel(b.id))">Cancel</button>
            <button class="rounded border border-red-500/50 px-3 py-1 text-red-400" @click="toDelete = b">Delete</button>
          </div>
        </li>
      </ul>

      <section v-if="cancelled.length" class="space-y-2">
        <h2 class="text-sm uppercase tracking-wide text-white/50">Cancelled</h2>
        <ul class="space-y-2">
          <li v-for="b in cancelled" :key="b.id" class="flex items-center justify-between rounded-lg border border-white/10 p-4 opacity-70">
            <p class="font-medium line-through">{{ b.name }}</p>
            <div class="flex gap-2 text-sm">
              <button class="rounded border border-white/20 px-3 py-1" @click="attempt(() => reactivate(b.id))">Reactivate</button>
              <button class="rounded border border-red-500/50 px-3 py-1 text-red-400" @click="toDelete = b">Delete</button>
            </div>
          </li>
        </ul>
      </section>
    </main>

    <BillForm v-if="showForm" :bill="editing" @save="save" @close="showForm = false" />
    <MarkPaidDialog v-if="toPay" :bill="toPay" @confirm="confirmPaid" @close="toPay = null" />

    <div v-if="toDelete" class="fixed inset-0 z-10 flex items-center justify-center bg-black/60 p-4">
      <div class="w-full max-w-sm space-y-4 rounded-xl border border-white/10 bg-neutral-900 p-6">
        <p>Delete <strong>{{ toDelete.name }}</strong>? Past expenses stay in your history.</p>
        <div class="flex justify-end gap-2">
          <button class="rounded border border-white/20 px-4 py-2" @click="toDelete = null">Keep it</button>
          <button class="rounded bg-red-600 px-4 py-2 font-medium" @click="confirmDelete">Delete</button>
        </div>
      </div>
    </div>
  </div>
</template>
