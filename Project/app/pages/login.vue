<script setup lang="ts">
const { login, loginWithGoogle, errorMessage } = useAuth()
const email = ref('')
const password = ref('')
const error = ref('')
const loading = ref(false)

async function run(fn: () => Promise<unknown>) {
  error.value = ''
  loading.value = true
  try {
    await fn()
    await navigateTo('/')
  } catch (e) {
    error.value = errorMessage(e)
  } finally {
    loading.value = false
  }
}
</script>
<template>
  <AuthCard title="Log in to BillBuddy">
    <form class="space-y-3" @submit.prevent="run(() => login(email, password))">
      <input v-model="email" type="email" required autocomplete="email" placeholder="Email"
        class="w-full rounded bg-white/10 px-3 py-2" />
      <input v-model="password" type="password" required autocomplete="current-password" placeholder="Password"
        class="w-full rounded bg-white/10 px-3 py-2" />
      <p v-if="error" class="text-sm text-red-400" role="alert">{{ error }}</p>
      <button :disabled="loading" class="w-full rounded bg-blue-600 py-2 font-medium disabled:opacity-50">Log in</button>
    </form>
    <button :disabled="loading" class="w-full rounded border border-white/20 py-2 disabled:opacity-50"
      @click="run(loginWithGoogle)">Continue with Google</button>
    <div class="flex justify-between text-sm text-white/70">
      <NuxtLink to="/reset-password" class="underline">Forgot password?</NuxtLink>
      <NuxtLink to="/register" class="underline">Create account</NuxtLink>
    </div>
  </AuthCard>
</template>
