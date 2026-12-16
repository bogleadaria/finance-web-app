<script setup lang="ts">
import type { ExpenseInput, ExpenseWithId } from "~~/services/expenseService";

const props = defineProps<{ expense?: ExpenseWithId | null }>();
const emit = defineEmits<{ save: [ExpenseInput]; close: [] }>();
const { validate } = useExpenses();
const { categories } = useCategories();

const e = props.expense;
// For foreign expenses the form edits the original amount, not the RON equivalent
const amount = ref(
  e ? ((e.originalAmountCents ?? e.amountCents) / 100).toFixed(2) : "",
);
const currency = ref(e?.currency ?? "RON");
const date = ref(e?.date ?? new Date().toISOString().slice(0, 10));
const categoryId = ref(e?.categoryId ?? "food");
const description = ref(e?.description ?? "");
const errors = ref<string[]>([]);

function submit() {
  const input: ExpenseInput = {
    amountCents: Math.round(Number(amount.value) * 100),
    currency: currency.value,
    date: date.value,
    categoryId: categoryId.value,
    description: description.value,
  };
  errors.value = validate(input);
  if (!errors.value.length) emit("save", input);
}
</script>
<template>
  <div
    class="fixed inset-0 z-10 flex items-center justify-center bg-black/60 p-4"
    @click.self="emit('close')"
  >
    <form
      class="w-full max-w-md space-y-3 rounded-xl bg-neutral-900 border border-white/10 p-6"
      @submit.prevent="submit"
    >
      <h2 class="text-xl font-semibold">
        {{ expense ? "Edit expense" : "Add expense" }}
      </h2>
      <div class="grid grid-cols-2 gap-3">
        <label class="block text-sm"
          >Amount
          <input
            v-model="amount"
            type="number"
            step="0.01"
            min="0.01"
            required
            class="mt-1 w-full rounded bg-white/10 px-3 py-2"
          />
        </label>
        <label class="block text-sm"
          >Currency
          <CurrencySelect v-model="currency" class="mt-1" />
        </label>
      </div>
      <label class="block text-sm"
        >Date
        <input
          v-model="date"
          type="date"
          required
          class="mt-1 w-full rounded bg-white/10 px-3 py-2"
        />
      </label>
      <FxPreview :amount="amount" :currency="currency" :date="date" />
      <label class="block text-sm"
        >Category
        <select
          v-model="categoryId"
          class="mt-1 w-full rounded bg-white/10 px-3 py-2"
        >
          <option v-for="c in categories" :key="c.id" :value="c.id">
            {{ c.name }}
          </option>
        </select>
      </label>
      <label class="block text-sm"
        >Description (optional)
        <input
          v-model="description"
          maxlength="200"
          class="mt-1 w-full rounded bg-white/10 px-3 py-2"
        />
      </label>
      <ul v-if="errors.length" class="text-sm text-red-400" role="alert">
        <li v-for="m in errors" :key="m">{{ m }}</li>
      </ul>
      <div class="flex justify-end gap-2">
        <button
          type="button"
          class="rounded border border-white/20 px-4 py-2"
          @click="emit('close')"
        >
          Cancel
        </button>
        <button class="rounded bg-blue-600 px-4 py-2 font-medium">Save</button>
      </div>
    </form>
  </div>
</template>
