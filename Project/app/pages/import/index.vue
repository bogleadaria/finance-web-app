<script setup lang="ts">
import { SANDBOX_BANK_NAME, SANDBOX_CONSENT_TEXT, type SourceWithId } from '~~/services/importService'
import type { CsvImportResult } from '~~/services/importService'
import { sampleStatementCsv } from '~~/utils/sandboxBank'
import { decodeCsv } from '~~/utils/csvImport'

const { sources, pending, error, importCsv, connectSandbox, disconnect, deleteData } = useImport()

const fileInput = ref<HTMLInputElement | null>(null)
const outflowPositive = ref(false)
const busy = ref(false)
const result = ref<CsvImportResult | null>(null)
const message = ref('')
const actionError = ref('')
const consent = ref(false)
const toDelete = ref<SourceWithId | null>(null)

const sandboxActive = computed(() => sources.value.some((s) => s.type === 'sandbox' && s.status === 'active'))
const MAX_BYTES = 5 * 1024 * 1024

async function run(fn: () => Promise<void>) {
  actionError.value = ''
  message.value = ''
  busy.value = true
  try { await fn() } catch (e) { actionError.value = (e as Error).message } finally { busy.value = false }
}

function upload() {
  const file = fileInput.value?.files?.[0]
  if (!file) { actionError.value = 'Choose a CSV file first.'; return }
  if (file.size > MAX_BYTES) { actionError.value = 'The file is larger than 5 MB.'; return }
  return run(async () => {
    result.value = await importCsv(decodeCsv(await file.arrayBuffer()), file.name, { outflowIsPositive: outflowPositive.value })
    const r = result.value
    message.value = r.added && r.proposed ? `${r.proposed} possible subscription${r.proposed === 1 ? '' : 's'} found. Review them below.` : ''
  })
}

const connect = () => run(async () => {
  const r = await connectSandbox(consent.value)
  consent.value = false
  message.value = `Connected. Added ${r.expensesCreated} expenses and ${r.incomeCreated} income entries, found ${r.proposed} possible subscription${r.proposed === 1 ? '' : 's'}.`
})

function downloadSample() {
  const url = URL.createObjectURL(new Blob([sampleStatementCsv(new Date().toISOString().slice(0, 10))], { type: 'text/csv' }))
  const a = document.createElement('a')
  a.href = url
  a.download = 'sample-bank-statement.csv'
  a.click()
  URL.revokeObjectURL(url)
}

async function confirmDelete() {
  const s = toDelete.value
  toDelete.value = null
  if (s) await run(async () => {
    const r = await deleteData(s.id)
    message.value = `Deleted ${r.transactions} imported transactions, with their ${r.expenses} expenses, ${r.income} income entries and ${r.proposals} proposals. Subscriptions you created were kept.`
  })
}
</script>
<template>
  <div>
    <AppNav />
    <main class="mx-auto max-w-3xl space-y-6 p-6">
      <div>
        <h1 class="text-2xl font-semibold">Smart Import</h1>
        <p class="text-sm text-white/60">Upload a bank statement or connect a bank. BillBuddy finds the charges that repeat and proposes them as subscriptions. You decide what to keep.</p>
      </div>

      <NuxtLink v-if="pending.length" to="/import/review" class="block rounded-xl border border-blue-500/50 bg-blue-500/10 p-4 font-medium">
        {{ pending.length }} subscription{{ pending.length === 1 ? '' : 's' }} waiting for your review →
      </NuxtLink>

      <p v-if="error || actionError" class="text-sm text-red-400" role="alert">{{ error || actionError }}</p>
      <p v-if="message" class="text-sm text-green-400" role="status">{{ message }}</p>

      <section class="space-y-3 rounded-xl border border-white/10 bg-white/5 p-5" aria-label="Upload a CSV">
        <h2 class="font-medium">1. Upload a bank statement (CSV)</h2>
        <p class="text-sm text-white/60">
          Export it from your bank's app or website. Columns for date, description and amount (or debit and credit) are found automatically, even when the bank adds account details above the table.
          English or Romanian headers, comma or semicolon, and dates like "15 decembrie 2026" are fine. Spending becomes expenses and money coming in becomes income, so everything counts in your budget.
        </p>
        <input ref="fileInput" type="file" accept=".csv,text/csv" class="block w-full text-sm" aria-label="CSV file" />
        <label class="flex items-center gap-2 text-sm">
          <input v-model="outflowPositive" type="checkbox" /> In my file, money spent is shown as positive numbers
        </label>
        <div class="flex flex-wrap items-center gap-3">
          <button :disabled="busy" class="rounded bg-blue-600 px-4 py-2 font-medium disabled:opacity-50" @click="upload">{{ busy ? 'Working...' : 'Import file' }}</button>
          <button type="button" class="text-sm underline text-white/70" @click="downloadSample">Download a sample statement</button>
        </div>

        <div v-if="result && result.added" class="rounded-lg border border-green-500/40 bg-green-500/10 p-3 text-sm">
          <p class="font-medium text-green-300">Added to your budget</p>
          <ul class="mt-1 space-y-0.5 text-white/80">
            <li>{{ result.expensesCreated }} expense{{ result.expensesCreated === 1 ? '' : 's' }}, sorted into categories (you can change them in <NuxtLink to="/expenses" class="underline">Expenses</NuxtLink>)</li>
            <li>{{ result.incomeCreated }} income entr{{ result.incomeCreated === 1 ? 'y' : 'ies' }} (see <NuxtLink to="/income" class="underline">Income</NuxtLink>)</li>
            <li v-if="result.matchedExisting">{{ result.matchedExisting }} charge{{ result.matchedExisting === 1 ? ' was' : 's were' }} already recorded as a subscription or bill payment, so not counted twice</li>
            <li v-if="result.needRate" class="text-yellow-300">{{ result.needRate }} in another currency could not be converted (BNR rate unavailable) and {{ result.needRate === 1 ? 'was' : 'were' }} not added</li>
            <li v-if="result.duplicates">{{ result.duplicates }} already imported before</li>
          </ul>
          <NuxtLink to="/" class="mt-2 inline-block underline">See it on the dashboard →</NuxtLink>
        </div>
        <p v-else-if="result && result.duplicates" class="text-sm text-white/70">Everything in this file ({{ result.duplicates }} transactions) was already imported.</p>
        <div v-if="result && result.parse.invalidRows.length" class="rounded-lg border border-yellow-500/40 bg-yellow-500/10 p-3 text-sm">
          <p class="font-medium text-yellow-300">{{ result.parse.invalidRows.length }} row{{ result.parse.invalidRows.length === 1 ? '' : 's' }} could not be read and {{ result.parse.invalidRows.length === 1 ? 'was' : 'were' }} skipped</p>
          <ul class="mt-2 max-h-48 space-y-1 overflow-auto">
            <li v-for="r in result.parse.invalidRows" :key="r.line"><span class="text-white/60">Row {{ r.line }}:</span> {{ r.reason }} <code class="break-all text-xs text-white/50">{{ r.raw }}</code></li>
          </ul>
        </div>
      </section>

      <section class="space-y-3 rounded-xl border border-white/10 bg-white/5 p-5" aria-label="Connect a bank">
        <h2 class="font-medium">2. Connect a bank account</h2>
        <p class="text-sm text-white/60">A demo bank with realistic transactions, to show how a real connection works. No real bank data is used.</p>
        <template v-if="!sandboxActive">
          <p class="rounded-lg bg-white/5 p-3 text-sm">{{ SANDBOX_CONSENT_TEXT }}</p>
          <label class="flex items-start gap-2 text-sm"><input v-model="consent" type="checkbox" class="mt-1" /> I agree and want to connect {{ SANDBOX_BANK_NAME }}</label>
          <button :disabled="busy || !consent" class="rounded bg-blue-600 px-4 py-2 font-medium disabled:opacity-50" @click="connect">Connect bank</button>
        </template>
        <p v-else class="text-sm text-green-400">{{ SANDBOX_BANK_NAME }} is connected.</p>
      </section>

      <section class="space-y-3 rounded-xl border border-white/10 bg-white/5 p-5" aria-label="Your sources">
        <h2 class="font-medium">Your sources</h2>
        <p v-if="!sources.length" class="text-sm text-white/60">Nothing imported yet.</p>
        <ul class="space-y-2">
          <li v-for="s in sources" :key="s.id" class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 p-3 text-sm">
            <div>
              <p class="font-medium">{{ s.label }}
                <span class="ml-1 rounded px-1.5 text-xs" :class="s.status === 'active' ? 'bg-green-500/20 text-green-300' : 'bg-white/10 text-white/60'">{{ s.status === 'active' ? (s.type === 'csv' ? 'imported' : 'connected') : 'disconnected' }}</span>
              </p>
              <p class="text-white/60">{{ s.transactionCount }} transactions · {{ s.createdAt.slice(0, 10) }}<template v-if="s.consentGivenAt"> · consent given {{ s.consentGivenAt.slice(0, 10) }}</template></p>
            </div>
            <div class="flex gap-2">
              <button v-if="s.type !== 'csv' && s.status === 'active'" :disabled="busy" class="rounded border border-white/20 px-3 py-1" @click="run(async () => { await disconnect(s.id); message = 'Disconnected. Imported data was kept.' })">Disconnect</button>
              <button :disabled="busy" class="rounded border border-red-500/50 px-3 py-1 text-red-400" @click="toDelete = s">Delete imported data</button>
            </div>
          </li>
        </ul>
      </section>
    </main>

    <div v-if="toDelete" class="fixed inset-0 z-10 flex items-center justify-center bg-black/60 p-4">
      <div class="w-full max-w-sm space-y-4 rounded-xl border border-white/10 bg-neutral-900 p-6">
        <p>Delete everything imported from <strong>{{ toDelete.label }}</strong>? The expenses and income it created and its proposals are removed too. Subscriptions you created and your own entries stay.</p>
        <div class="flex justify-end gap-2">
          <button class="rounded border border-white/20 px-4 py-2" @click="toDelete = null">Keep it</button>
          <button class="rounded bg-red-600 px-4 py-2 font-medium" @click="confirmDelete">Delete</button>
        </div>
      </div>
    </div>
  </div>
</template>
