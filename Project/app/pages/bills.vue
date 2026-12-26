<script setup lang="ts">
import { formatMoney } from "~~/utils/money";
import type { BillInput, BillWithId } from "~~/services/billService";

const {
  bills,
  loading,
  error,
  create,
  update,
  cancel,
  reactivate,
  remove,
  markAsPaid,
} = useBills();
const { expenses } = useExpenses();

const editing = ref<BillWithId | null>(null);
const showForm = ref(false);
const toDelete = ref<BillWithId | null>(null);
const toPay = ref<BillWithId | null>(null);
const actionError = ref("");
const notice = ref("");

const today = new Date().toISOString().slice(0, 10);
const money = formatMoney;
const { byId } = useCategories();
const categoryName = (id: string) => byId(id)?.name ?? id;
const isOverdue = (b: BillWithId) => b.nextDueDate < today;
const active = computed(() => bills.value.filter((b) => b.status === "active"));
const cancelled = computed(() =>
  bills.value.filter((b) => b.status === "cancelled"),
);
const paidThisMonth = computed(() => {
  const month = today.slice(0, 7);
  return expenses.value.filter(
    (e) => e.source === "bill" && e.date.startsWith(month),
  ).length;
});
const overdue = computed(() => active.value.filter(isOverdue));
const stillDue = computed(() => active.value.length - overdue.value.length);

function openAdd() {
  editing.value = null;
  showForm.value = true;
}
function openEdit(b: BillWithId) {
  editing.value = b;
  showForm.value = true;
}

async function attempt(fn: () => Promise<unknown>) {
  actionError.value = "";
  notice.value = "";
  try {
    await fn();
  } catch (e) {
    actionError.value = (e as Error).message;
  }
}
async function save(input: BillInput) {
  await attempt(async () => {
    if (editing.value) await update(editing.value.id, input);
    else await create(input);
    showForm.value = false;
  });
}
async function confirmPaid(cents: number, date: string, currency: string) {
  const b = toPay.value;
  toPay.value = null;
  if (b)
    await attempt(async () => {
      await markAsPaid(b.id, cents, date, currency);
      notice.value = `"${b.name}" marked as paid. An expense was added.`;
    });
}
async function confirmDelete() {
  const b = toDelete.value;
  toDelete.value = null;
  if (b) await attempt(() => remove(b.id));
}
</script>
<template>
  <div>
    <AppNav />
    <main class="bb-content-page bb-bills-page space-y-6">
      <div class="bb-page-heading">
        <div>
          <p class="bb-eyebrow">YOUR MONTHLY ROUTINE</p>
          <h1>Bills</h1>
          <p class="bb-subtitle">
            Keep the essentials in view and know what still needs attention.
          </p>
        </div>
        <button class="bb-primary-button" @click="openAdd">＋ Add bill</button>
      </div>

      <section class="bb-stat-grid bb-page-stats" aria-label="Bill summary">
        <article class="bb-stat-card">
          <span class="bb-stat-icon bb-stat-mint">✓</span>
          <p>Paid this month</p>
          <strong>{{ paidThisMonth }}</strong
          ><small>Recorded payments</small>
        </article>
        <article class="bb-stat-card">
          <span class="bb-stat-icon bb-stat-lavender">◷</span>
          <p>Still due</p>
          <strong>{{ stillDue }}</strong
          ><small>Upcoming or scheduled</small>
        </article>
        <article class="bb-stat-card">
          <span class="bb-stat-icon bb-stat-peach">!</span>
          <p>Overdue</p>
          <strong>{{ overdue.length }}</strong
          ><small>Need a little attention</small>
        </article>
      </section>

      <p v-if="error || actionError" class="text-sm text-red-400" role="alert">
        {{ error || actionError }}
      </p>
      <p v-if="notice" class="text-sm text-green-400" role="status">
        {{ notice }}
      </p>
      <p v-if="loading" class="text-white/60">Loading...</p>

      <section class="bb-data-panel" aria-label="All bills">
        <div class="bb-panel-heading">
          <div>
            <h2>All bills</h2>
            <p>{{ active.length }} active bills</p>
          </div>
          <span class="bb-period-label">Monthly overview</span>
        </div>
        <div class="bb-table-scroll">
          <table class="bb-data-table">
            <thead>
              <tr>
                <th>Bill</th>
                <th>Category</th>
                <th>Due date</th>
                <th>Amount</th>
                <th>Status</th>
                <th><span class="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="b in active"
                :key="b.id"
                :class="{ 'bb-table-overdue': isOverdue(b) }"
              >
                <td>
                  <strong>{{ b.name }}</strong
                  ><small>{{ b.cycle }}</small>
                </td>
                <td>{{ categoryName(b.categoryId) }}</td>
                <td>{{ b.nextDueDate }}</td>
                <td class="bb-table-amount">
                  {{
                    b.expectedAmountCents
                      ? money(b.expectedAmountCents, b.currency)
                      : "—"
                  }}
                </td>
                <td>
                  <span
                    class="bb-status-pill"
                    :class="
                      isOverdue(b) ? 'bb-status-overdue' : 'bb-status-due'
                    "
                    >{{ isOverdue(b) ? "Overdue" : "Still due" }}</span
                  >
                </td>
                <td>
                  <div class="bb-row-actions">
                    <button class="bb-row-primary" @click="toPay = b">
                      Mark paid</button
                    ><button @click="openEdit(b)">Edit</button
                    ><button @click="attempt(() => cancel(b.id))">Cancel</button
                    ><button class="bb-row-danger" @click="toDelete = b">
                      Delete
                    </button>
                  </div>
                </td>
              </tr>
              <tr v-if="!active.length">
                <td colspan="6" class="bb-table-empty">
                  No active bills yet. Add rent, electricity, phone or
                  insurance.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section v-if="cancelled.length" class="space-y-2">
        <h2 class="text-sm uppercase tracking-wide text-white/50">Cancelled</h2>
        <ul class="space-y-2">
          <li
            v-for="b in cancelled"
            :key="b.id"
            class="flex items-center justify-between rounded-lg border border-white/10 p-4 opacity-70"
          >
            <p class="font-medium line-through">{{ b.name }}</p>
            <div class="flex gap-2 text-sm">
              <button
                class="rounded border border-white/20 px-3 py-1"
                @click="attempt(() => reactivate(b.id))"
              >
                Reactivate
              </button>
              <button
                class="rounded border border-red-500/50 px-3 py-1 text-red-400"
                @click="toDelete = b"
              >
                Delete
              </button>
            </div>
          </li>
        </ul>
      </section>
    </main>

    <BillForm
      v-if="showForm"
      :bill="editing"
      @save="save"
      @close="showForm = false"
    />
    <MarkPaidDialog
      v-if="toPay"
      :bill="toPay"
      @confirm="confirmPaid"
      @close="toPay = null"
    />

    <div
      v-if="toDelete"
      class="fixed inset-0 z-10 flex items-center justify-center bg-black/60 p-4"
    >
      <div
        class="w-full max-w-sm space-y-4 rounded-xl border border-white/10 bg-neutral-900 p-6"
      >
        <p>
          Delete <strong>{{ toDelete.name }}</strong
          >? Past expenses stay in your history.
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
