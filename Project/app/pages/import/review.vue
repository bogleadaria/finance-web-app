<script setup lang="ts">
import { findTrackedSubscription, toSubscriptionInput, type DetectedWithId } from '~~/services/detectedService'
import type { SubscriptionInput, SubscriptionWithId } from '~~/services/subscriptionService'
import { formatMoney } from '~~/utils/money'

const { detected, pending, loading, error, confirm, dismiss, merge, confirmAll } = useImport()
const { subscriptions } = useSubscriptions()
const { byId } = useCategories()

const editing = ref<DetectedWithId | null>(null)
const actionError = ref('')
const message = ref('')
const money = formatMoney

const done = computed(() => detected.value.filter((d) => d.status !== 'pending'))
const CONF = {
  high: { label: 'Very likely', cls: 'bg-green-500/15 text-green-300' },
  medium: { label: 'Likely, please check', cls: 'bg-yellow-500/15 text-yellow-300' },
  low: { label: 'Not sure', cls: 'bg-red-500/15 text-red-300' },
} as const
const tracked = (d: DetectedWithId) => findTrackedSubscription(d, subscriptions.value)

async function attempt(fn: () => Promise<unknown>, ok: string) {
  actionError.value = ''
  message.value = ''
  try { await fn(); message.value = ok } catch (e) { actionError.value = (e as Error).message }
}
async function saveEdited(input: SubscriptionInput) {
  const d = editing.value
  if (!d) return
  await attempt(async () => { await confirm(d.id, input); editing.value = null }, `"${input.name}" added to your subscriptions.`)
}
async function onConfirmAll() {
  actionError.value = ''
  message.value = ''
  try {
    const r = await confirmAll()
    message.value = `${r.confirmed} subscription${r.confirmed === 1 ? '' : 's'} added.`
    if (r.failed.length) actionError.value = r.failed.map((f) => `${f.name}: ${f.message}`).join(' ')
  } catch (e) { actionError.value = (e as Error).message }
}
// The form edits a subscription, so a proposal is shown to it as one (without an id: nothing exists yet)
const asSubscription = (d: DetectedWithId): SubscriptionWithId => ({
  ...toSubscriptionInput(d), id: '', status: 'active', source: 'detected', createdAt: d.createdAt,
})
</script>
<template>
  <div>
    <AppNav />
    <main class="mx-auto max-w-3xl space-y-5 p-6">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 class="text-2xl font-semibold">Review detected subscriptions</h1>
          <p class="text-sm text-white/60">Confirmed ones become normal subscriptions and are charged automatically on their due date. <NuxtLink to="/import" class="underline">Back to import</NuxtLink></p>
        </div>
        <button v-if="pending.length > 1" class="rounded bg-blue-600 px-4 py-2 font-medium" @click="onConfirmAll">Confirm all ({{ pending.length }})</button>
      </div>

      <p v-if="error || actionError" class="text-sm text-red-400" role="alert">{{ error || actionError }}</p>
      <p v-if="message" class="text-sm text-green-400" role="status">{{ message }}</p>
      <p v-if="loading" class="text-white/60">Loading...</p>
      <p v-else-if="!pending.length" class="rounded border border-dashed border-white/20 p-8 text-center text-white/60">
        Nothing to review. <NuxtLink to="/import" class="underline">Import a statement</NuxtLink> to find subscriptions.
      </p>

      <ul class="space-y-3">
        <li v-for="d in pending" :key="d.id" class="space-y-3 rounded-xl border border-white/10 bg-white/5 p-4">
          <div>
            <p class="text-lg font-medium">{{ d.name }}
              <span class="ml-2 rounded-full px-2 py-0.5 text-xs" :class="CONF[d.confidence].cls">{{ CONF[d.confidence].label }}</span>
            </p>
            <p class="text-sm text-white/70">{{ money(d.amountCents, d.currency ?? 'RON') }} / {{ d.cycle }} · {{ byId(d.categoryId ?? 'other')?.name }}</p>
            <p class="text-xs text-white/50">Seen {{ d.occurrences }} times, last on {{ d.lastChargeDate }}. Next payment expected {{ d.nextDueDate }}.</p>
          </div>
          <p v-if="tracked(d)" class="rounded-lg bg-white/5 p-2 text-sm text-white/80">
            You already track <strong>{{ tracked(d)!.name }}</strong>. Merge to avoid a duplicate.
          </p>
          <div class="flex flex-wrap gap-2 text-sm">
            <button v-if="tracked(d)" class="rounded bg-blue-600 px-3 py-1.5 font-medium" @click="attempt(() => merge(d.id, tracked(d)!.id), `${d.name} merged with your existing subscription.`)">Merge with {{ tracked(d)!.name }}</button>
            <button :class="tracked(d) ? 'rounded border border-white/20 px-3 py-1.5' : 'rounded bg-blue-600 px-3 py-1.5 font-medium'" @click="attempt(() => confirm(d.id), `${d.name} added to your subscriptions.`)">Confirm</button>
            <button class="rounded border border-white/20 px-3 py-1.5" @click="editing = d">Edit and confirm</button>
            <button class="rounded border border-red-500/50 px-3 py-1.5 text-red-400" @click="attempt(() => dismiss(d.id), `${d.name} dismissed. It will not be proposed again.`)">Dismiss</button>
          </div>
        </li>
      </ul>

      <details v-if="done.length" class="rounded-xl border border-white/10 p-4 text-sm">
        <summary class="cursor-pointer text-white/70">Already handled ({{ done.length }})</summary>
        <ul class="mt-2 space-y-1">
          <li v-for="d in done" :key="d.id" class="flex justify-between">
            <span>{{ d.name }}</span>
            <span class="text-white/60">{{ d.status === 'dismissed' ? 'dismissed' : d.mergedIntoId ? 'merged' : 'added' }}</span>
          </li>
        </ul>
      </details>
    </main>

    <SubscriptionForm v-if="editing" :subscription="asSubscription(editing)" title="Review subscription" save-label="Confirm" @save="saveEdited" @close="editing = null" />
  </div>
</template>
