<script setup lang="ts">
import { shiftMonth } from '~~/utils/dashboard'

// v-model is "YYYY-MM". Future months are allowed up to `max` (to see what is scheduled).
const model = defineModel<string>({ required: true })
const props = defineProps<{ max?: string; current: string }>()
const title = computed(() => new Date(`${model.value}-01T00:00:00Z`).toLocaleString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }))
const canNext = computed(() => !props.max || model.value < props.max)
</script>
<template>
  <div class="flex items-center gap-2" role="group" aria-label="Choose month">
    <button class="rounded border border-white/20 px-2.5 py-1" aria-label="Previous month" @click="model = shiftMonth(model, -1)">‹</button>
    <span class="min-w-36 text-center font-medium">{{ title }}</span>
    <button class="rounded border border-white/20 px-2.5 py-1 disabled:opacity-30" :disabled="!canNext" aria-label="Next month" @click="model = shiftMonth(model, 1)">›</button>
    <button v-if="model !== current" class="text-sm text-white/70 underline" @click="model = current">Back to this month</button>
  </div>
</template>
