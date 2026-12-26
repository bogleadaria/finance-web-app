<script setup lang="ts">
import { browsableMonths, monthOf } from "~~/utils/dashboard";
import { formatMoney } from "~~/utils/money";
import type { IncomeInput, IncomeWithId } from "~~/services/incomeService";

const { income, loading, error, create, update, remove } = useIncome();
const current = monthOf(new Date().toISOString().slice(0, 10));
const month = ref(current);
const range = computed(() =>
  browsableMonths(
    income.value.map((i) => i.date),
    current,
    current,
  ),
);
const activeMonths = computed(() => [
  ...new Set(income.value.map((i) => monthOf(i.date))),
]);
const money = formatMoney;

const inMonth = computed(() =>
  income.value.filter((i) => monthOf(i.date) === month.value),
);
const total = computed(() =>
  inMonth.value.reduce((s, i) => s + i.amountCents, 0),
);

const editing = ref<IncomeWithId | null>(null);
const showForm = ref(false);
const toDelete = ref<IncomeWithId | null>(null);
const actionError = ref("");
async function attempt(fn: () => Promise<unknown>) {
  actionError.value = "";
  try {
    await fn();
  } catch (e) {
    actionError.value = (e as Error).message;
  }
}
const save = (input: IncomeInput) =>
  attempt(async () => {
    if (editing.value) await update(editing.value.id, input);
    else await create(input);
    showForm.value = false;
  });
async function confirmDelete() {
  const i = toDelete.value;
  toDelete.value = null;
  if (i) await attempt(() => remove(i.id));
}
</script>
<template>
  <div>
    <AppNav />
    <main class="mx-auto max-w-3xl space-y-5 p-6">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 class="text-2xl font-semibold">Income</h1>
          <p class="text-sm text-white/60">
            Salary, scholarship, money from family. Money in from imported
            statements appears here too.
          </p>
        </div>
        <button
          class="rounded bg-blue-600 px-4 py-2 font-medium"
          @click="
            editing = null;
            showForm = true;
          "
        >
          Add income
        </button>
      </div>
      <div class="flex flex-wrap items-center justify-between gap-3">
        <MonthSwitcher
          v-model="month"
          :current="current"
          :min="range.min"
          :max="range.max"
          :active-months="activeMonths"
        />
        <p class="text-sm">
          Total: <strong class="text-green-400">{{ money(total) }}</strong>
        </p>
      </div>

      <p v-if="error || actionError" class="text-sm text-red-400" role="alert">
        {{ error || actionError }}
      </p>
      <p v-if="loading" class="text-white/60">Loading...</p>
      <p
        v-else-if="!inMonth.length"
        class="rounded border border-dashed border-white/20 p-8 text-center text-white/60"
      >
        No income in this month.
      </p>

      <ul class="space-y-2">
        <li
          v-for="i in inMonth"
          :key="i.id"
          class="flex items-center justify-between rounded-lg border border-white/10 bg-white/5 p-3"
        >
          <div>
            <p class="font-medium">
              {{ i.description || (i.type === "salary" ? "Salary" : "Income") }}
            </p>
            <p class="text-xs text-white/60">
              {{ i.date }} ·
              {{ i.type === "salary" ? "Salary / scholarship" : "Other" }}
              <span class="ml-1 rounded bg-white/10 px-1.5">{{
                i.source === "imported" ? "Bank import" : "Manual"
              }}</span>
              <template v-if="i.currency">
                · {{ money(i.originalAmountCents ?? 0, i.currency) }} ×
                {{ i.fxRate }}</template
              >
            </p>
          </div>
          <div class="flex items-center gap-3">
            <span class="font-semibold text-green-400 tabular-nums"
              >+{{ money(i.amountCents) }}</span
            >
            <button
              class="rounded border border-white/20 px-3 py-1 text-sm"
              @click="
                editing = i;
                showForm = true;
              "
            >
              Edit
            </button>
            <button
              class="rounded border border-red-500/50 px-3 py-1 text-sm text-red-400"
              @click="toDelete = i"
            >
              Delete
            </button>
          </div>
        </li>
      </ul>
    </main>

    <IncomeForm
      v-if="showForm"
      :income="editing"
      @save="save"
      @close="showForm = false"
    />
    <div
      v-if="toDelete"
      class="fixed inset-0 z-10 flex items-center justify-center bg-black/60 p-4"
    >
      <div
        class="w-full max-w-sm space-y-4 rounded-xl border border-white/10 bg-neutral-900 p-6"
      >
        <p>
          Delete this income of
          <strong>{{ money(toDelete.amountCents) }}</strong
          >?
        </p>
        <div class="flex justify-end gap-2">
          <button
            class="rounded border border-white/20 px-4 py-2"
            @click="toDelete = null"
          >
            Keep it
          </button>
          <button
            class="rounded bg-red-600 px-4 py-2 font-medium"
            @click="confirmDelete"
          >
            Delete
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
