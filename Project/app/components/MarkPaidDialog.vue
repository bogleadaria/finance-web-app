<script setup lang="ts">
import type { BillWithId } from "~~/services/billService";

const props = defineProps<{ bill: BillWithId }>();
const emit = defineEmits<{
  confirm: [cents: number, date: string, currency: string];
  close: [];
}>();

const today = new Date().toISOString().slice(0, 10);
const amount = ref(
  props.bill.expectedAmountCents
    ? (props.bill.expectedAmountCents / 100).toFixed(2)
    : "",
);
const currency = ref(props.bill.currency ?? "RON");
const date = ref(today);
const error = ref("");

function submit() {
  const cents = Math.round(Number(amount.value) * 100);
  if (!Number.isInteger(cents) || cents <= 0) {
    error.value = "Enter the amount you paid (more than 0).";
    return;
  }
  if (!date.value || date.value > today) {
    error.value = "Payment date cannot be empty or in the future.";
    return;
  }
  emit("confirm", cents, date.value, currency.value);
}
</script>
<template>
  <div
    class="fixed inset-0 z-10 flex items-center justify-center bg-black/60 p-4"
    @click.self="emit('close')"
  >
    <form
      class="w-full max-w-sm space-y-3 rounded-xl bg-neutral-900 border border-white/10 p-6"
      @submit.prevent="submit"
    >
      <h2 class="text-xl font-semibold">Mark "{{ bill.name }}" as paid</h2>
      <p class="text-sm text-white/60">
        Due {{ bill.nextDueDate }}. The next due date is calculated for you.
      </p>
      <div class="grid grid-cols-2 gap-3">
        <label class="block text-sm"
          >Amount paid
          <input
            v-model="amount"
            type="number"
            step="0.01"
            min="0.01"
            required
            autofocus
            class="mt-1 w-full rounded bg-white/10 px-3 py-2"
          />
        </label>
        <label class="block text-sm"
          >Currency
          <CurrencySelect v-model="currency" class="mt-1" />
        </label>
      </div>
      <label class="block text-sm"
        >Payment date
        <input
          v-model="date"
          type="date"
          :max="today"
          required
          class="mt-1 w-full rounded bg-white/10 px-3 py-2"
        />
      </label>
      <FxPreview :amount="amount" :currency="currency" :date="date" />
      <p v-if="error" class="text-sm text-red-400" role="alert">{{ error }}</p>
      <div class="flex justify-end gap-2">
        <button
          type="button"
          class="rounded border border-white/20 px-4 py-2"
          @click="emit('close')"
        >
          Cancel
        </button>
        <button class="rounded bg-green-600 px-4 py-2 font-medium">
          Mark as paid
        </button>
      </div>
    </form>
  </div>
</template>
