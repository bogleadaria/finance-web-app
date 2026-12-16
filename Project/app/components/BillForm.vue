<script setup lang="ts">
import type { BillInput, BillWithId } from "~~/services/billService";

const props = defineProps<{ bill?: BillWithId | null }>();
const emit = defineEmits<{ save: [BillInput]; close: [] }>();
const { validate } = useBills();
const { categories } = useCategories();

const b = props.bill;
const name = ref(b?.name ?? "");
const estimate = ref(
  b?.expectedAmountCents ? (b.expectedAmountCents / 100).toFixed(2) : "",
);
const currency = ref(b?.currency ?? "RON");
const cycle = ref(b?.cycle ?? "monthly");
const nextDueDate = ref(
  b?.nextDueDate ?? new Date().toISOString().slice(0, 10),
);
const categoryId = ref(b?.categoryId ?? "housing");
const notes = ref(b?.notes ?? "");
const errors = ref<string[]>([]);

function submit() {
  const input: BillInput = {
    name: name.value,
    expectedAmountCents:
      estimate.value === ""
        ? undefined
        : Math.round(Number(estimate.value) * 100),
    currency: currency.value,
    cycle: cycle.value,
    nextDueDate: nextDueDate.value,
    categoryId: categoryId.value,
    notes: notes.value,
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
        {{ bill ? "Edit bill" : "Add bill" }}
      </h2>
      <label class="block text-sm"
        >Name
        <input
          v-model="name"
          required
          maxlength="80"
          class="mt-1 w-full rounded bg-white/10 px-3 py-2"
        />
      </label>
      <div class="grid grid-cols-2 gap-3">
        <label class="block text-sm"
          >Estimated amount (optional)
          <input
            v-model="estimate"
            type="number"
            step="0.01"
            min="0.01"
            class="mt-1 w-full rounded bg-white/10 px-3 py-2"
          />
        </label>
        <label class="block text-sm"
          >Currency
          <CurrencySelect v-model="currency" class="mt-1" />
        </label>
      </div>
      <label class="block text-sm"
        >Cycle
        <select
          v-model="cycle"
          class="mt-1 w-full rounded bg-white/10 px-3 py-2"
        >
          <option value="weekly">Weekly</option>
          <option value="monthly">Monthly</option>
          <option value="yearly">Yearly</option>
        </select>
      </label>
      <div class="grid grid-cols-2 gap-3">
        <label class="block text-sm"
          >Next due date
          <input
            v-model="nextDueDate"
            type="date"
            required
            class="mt-1 w-full rounded bg-white/10 px-3 py-2"
          />
        </label>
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
      </div>
      <label class="block text-sm"
        >Notes (optional)
        <textarea
          v-model="notes"
          rows="2"
          class="mt-1 w-full rounded bg-white/10 px-3 py-2"
        />
      </label>
      <ul v-if="errors.length" class="text-sm text-red-400" role="alert">
        <li v-for="e in errors" :key="e">{{ e }}</li>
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
