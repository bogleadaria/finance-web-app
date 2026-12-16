<script setup lang="ts">
import { convertCents, formatMoney } from "~~/utils/money";
import { BASE_CURRENCY } from "~~/utils/currencies";

// Shows what a foreign amount is worth in RON on the given date, before it is saved
const props = defineProps<{ amount: string; currency: string; date: string }>();
const { getRate } = useFx();
const quote = ref<{ rate: number; rateDate: string } | null>(null);
const error = ref("");

watch(
  () => [props.currency, props.date] as const,
  async ([cur, date]) => {
    quote.value = null;
    error.value = "";
    if (cur === BASE_CURRENCY || !date) return;
    try {
      quote.value = await getRate(cur, date);
    } catch (e) {
      error.value = (e as Error).message;
    }
  },
  { immediate: true },
);

const cents = computed(() => Math.round(Number(props.amount) * 100));
const ron = computed(() =>
  quote.value && cents.value > 0
    ? convertCents(cents.value, quote.value.rate)
    : null,
);
</script>
<template>
  <p v-if="currency !== BASE_CURRENCY" class="text-sm" aria-live="polite">
    <span v-if="error" class="text-red-400">{{ error }}</span>
    <span v-else-if="!quote" class="text-white/50"
      >Getting the BNR rate...</span
    >
    <template v-else>
      <strong v-if="ron !== null">≈ {{ formatMoney(ron) }}</strong>
      <span class="text-white/60">
        · 1 {{ currency }} = {{ quote.rate }} RON (BNR,
        {{ quote.rateDate }})</span
      >
    </template>
  </p>
</template>
