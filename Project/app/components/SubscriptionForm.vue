<script setup lang="ts">
import type {
  SubscriptionInput,
  SubscriptionWithId,
} from "~~/services/subscriptionService";

const props = defineProps<{
  subscription?: SubscriptionWithId | null;
  title?: string;
  saveLabel?: string;
}>();
const emit = defineEmits<{ save: [SubscriptionInput]; close: [] }>();
const { validate } = useSubscriptions();
const { categories } = useCategories();

const today = new Date().toISOString().slice(0, 10);
const s = props.subscription;
const name = ref(s?.name ?? "");
const amount = ref(s ? (s.amountCents / 100).toFixed(2) : "");
const currency = ref(s?.currency ?? "RON");
const cycle = ref(s?.cycle ?? "monthly");
// A past date is not valid, so an existing one that already passed starts empty
const nextDueDate = ref(s && s.nextDueDate >= today ? s.nextDueDate : today);
const categoryId = ref(s?.categoryId ?? "entertainment");
const notes = ref(s?.notes ?? "");
const errors = ref<string[]>([]);

function submit() {
  const input: SubscriptionInput = {
    name: name.value,
    amountCents: Math.round(Number(amount.value) * 100),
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
        {{ title ?? (subscription ? "Edit subscription" : "Add subscription") }}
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
      <p v-if="currency !== 'RON'" class="text-xs text-white/60">
        Charged in {{ currency }}. Each payment is converted to RON with the
        official BNR rate of its due date.
      </p>
      <div class="grid grid-cols-2 gap-3">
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
      </div>
      <div class="grid grid-cols-2 gap-3">
        <label class="block text-sm"
          >Next due date
          <input
            v-model="nextDueDate"
            type="date"
            :min="today"
            required
            class="mt-1 w-full rounded bg-white/10 px-3 py-2"
          />
        </label>
      </div>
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
        <button class="rounded bg-blue-600 px-4 py-2 font-medium">
          {{ saveLabel ?? "Save" }}
        </button>
      </div>
    </form>
  </div>
</template>
