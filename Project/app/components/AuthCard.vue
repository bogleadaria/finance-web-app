<script setup lang="ts">
defineProps<{ title: string }>()
</script>
<template>
  <main class="min-h-screen flex items-center justify-center p-4">
    <div class="w-full max-w-sm rounded-xl bg-white/5 border border-white/10 p-6 space-y-4">
      <h1 class="text-2xl font-semibold text-center">{{ title }}</h1>
      <slot />
    </div>
  </main>
</template>
