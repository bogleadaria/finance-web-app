<script setup lang="ts">
const { user, logout } = useAuth()
async function onLogout() {
  await logout()
  await navigateTo('/login')
}
</script>
<template>
  <header class="flex items-center justify-between border-b border-white/10 px-6 py-3">
    <nav class="flex flex-wrap gap-x-4 gap-y-1">
      <NuxtLink to="/" class="font-semibold">BillBuddy</NuxtLink>
      <NuxtLink to="/subscriptions" class="text-white/70 hover:text-white" active-class="!text-white underline">Subscriptions</NuxtLink>
      <NuxtLink to="/bills" class="text-white/70 hover:text-white" active-class="!text-white underline">Bills</NuxtLink>
      <NuxtLink to="/expenses" class="text-white/70 hover:text-white" active-class="!text-white underline">Expenses</NuxtLink>
      <NuxtLink to="/income" class="text-white/70 hover:text-white" active-class="!text-white underline">Income</NuxtLink>
      <NuxtLink to="/categories" class="text-white/70 hover:text-white" active-class="!text-white underline">Categories</NuxtLink>
      <NuxtLink to="/budget" class="text-white/70 hover:text-white" active-class="!text-white underline">Budget</NuxtLink>
      <NuxtLink to="/import" class="text-white/70 hover:text-white" active-class="!text-white underline">Import</NuxtLink>
    </nav>
    <div class="flex items-center gap-3 text-sm">
      <NuxtLink to="/settings" class="text-white/60 hover:text-white" active-class="!text-white underline">{{ user?.displayName || user?.email }} · Settings</NuxtLink>
      <button class="rounded border border-white/20 px-3 py-1" @click="onLogout">Log out</button>
    </div>
  </header>
</template>
