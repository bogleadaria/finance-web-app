<script setup lang="ts">
// Only in development and only when connected to the real project (npm run dev:real): a reminder that changes are real.
const config = useRuntimeConfig().public;
const show = import.meta.dev && !config.useEmulator;
const project = String(
  (config.firebase as { projectId?: string }).projectId ?? "",
);
</script>
<template>
  <div
    v-if="show"
    class="bg-amber-500 px-3 py-1 text-center text-xs font-semibold text-black"
    role="status"
  >
    DEV · REAL DATA · project {{ project }} · changes here are saved in the real
    database
  </div>
</template>
