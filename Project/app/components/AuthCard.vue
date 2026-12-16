<script setup lang="ts">
defineProps<{ title: string }>();
</script>
<template>
  <main class="bb-auth-shell min-h-screen flex items-center justify-center p-4">
    <div
      class="bb-auth-card w-full max-w-sm rounded-xl bg-white/5 border border-white/10 p-6 space-y-4"
    >
      <NuxtLink to="/" class="bb-auth-brand"
        ><span class="bb-brand-mark">b.</span><span>billbuddy</span></NuxtLink
      >
      <p class="bb-auth-eyebrow">A LITTLE CLARITY, A LOT MORE CALM</p>
      <h1 class="text-2xl font-semibold text-center">{{ title }}</h1>
      <slot />
    </div>
  </main>
</template>
