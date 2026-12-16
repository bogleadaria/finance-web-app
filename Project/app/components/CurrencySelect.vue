<script setup lang="ts">
import { CURRENCIES } from "~~/utils/currencies";
const model = defineModel<string>({ required: true });
</script>
<template>
  <select
    v-model="model"
    aria-label="Currency"
    class="w-full rounded bg-white/10 px-3 py-2"
  >
    <option v-for="c in CURRENCIES" :key="c.code" :value="c.code">
      {{ c.code }} · {{ c.name }}
    </option>
  </select>
</template>
