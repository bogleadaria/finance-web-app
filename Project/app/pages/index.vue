<script setup lang="ts">
const { user, logout } = useAuth()
async function onLogout() {
  await logout()
  await navigateTo('/login')
}
</script>
<template>
  <main class="p-6 space-y-4">
    <h1 class="text-2xl font-semibold">Welcome, {{ user?.displayName || user?.email }}</h1>
    <p class="text-white/70">Dashboard placeholder. Only visible when logged in.</p>
    <button class="rounded border border-white/20 px-4 py-2" @click="onLogout">Log out</button>
  </main>
</template>
