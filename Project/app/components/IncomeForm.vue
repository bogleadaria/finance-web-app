<script setup lang="ts">
import type { IncomeInput, IncomeWithId } from "~~/services/incomeService";

const props = defineProps<{ income?: IncomeWithId | null }>();
const emit = defineEmits<{ save: [IncomeInput]; close: [] }>();
const { validate } = useIncome();

const i = props.income;
const amount = ref(
  i ? ((i.originalAmountCents ?? i.amountCents) / 100).toFixed(2) : "",
);
const currency = ref(i?.currency ?? "RON");
const date = ref(i?.date ?? new Date().toISOString().slice(0, 10));
const type = ref<IncomeInput["type"]>(i?.type ?? "salary");
const description = ref(i?.description ?? "");
const errors = ref<string[]>([]);

function submit() {
  const input: IncomeInput = {
    amountCents: Math.round(Number(amount.value) * 100),
    currency: currency.value,
    date: date.value,
    type: type.value,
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
      class="w-full max-w-md space-y-3 rounded-xl border border-white/10 bg-neutral-900 p-6"
      @submit.prevent="submit"
    >
      <h2 class="text-xl font-semibold">
        {{ income ? "Edit income" : "Add income" }}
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
      <div class="grid grid-cols-2 gap-3">
        <label class="block text-sm"
          >Date
          <input
            v-model="date"
            type="date"
            required
            class="mt-1 w-full rounded bg-white/10 px-3 py-2"
          />
        </label>
        <label class="block text-sm"
          >Type
          <select
            v-model="type"
            class="mt-1 w-full rounded bg-white/10 px-3 py-2"
          >
            <option value="salary">Salary / scholarship</option>
            <option value="other">Other</option>
          </select>
        </label>
      </div>
      <FxPreview :amount="amount" :currency="currency" :date="date" />
      <label class="block text-sm"
        >Description (optional)
        <input
          v-model="description"
          maxlength="200"
          placeholder="e.g. Part-time job, money from parents"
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
