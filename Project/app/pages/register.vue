<script setup lang="ts">
const { register, loginWithGoogle, errorMessage } = useAuth()
const name = ref('')
const email = ref('')
const password = ref('')
const confirm = ref('')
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

function submit() {
  if (password.value !== confirm.value) { error.value = 'The passwords do not match.'; return }
  return run(() => register(email.value, password.value, name.value))
}
</script>
<template>
  <AuthCard title="Create your account">
    <form class="space-y-3" @submit.prevent="submit">
      <input v-model="name" type="text" autocomplete="name" placeholder="Name (optional)"
        class="w-full rounded bg-white/10 px-3 py-2" />
      <input v-model="email" type="email" required autocomplete="email" placeholder="Email"
        class="w-full rounded bg-white/10 px-3 py-2" />
      <input v-model="password" type="password" required minlength="6" autocomplete="new-password" placeholder="Password (min 6 characters)"
        class="w-full rounded bg-white/10 px-3 py-2" />
      <input v-model="confirm" type="password" required autocomplete="new-password" placeholder="Repeat password"
        class="w-full rounded bg-white/10 px-3 py-2" />
      <p v-if="error" class="text-sm text-red-400" role="alert">{{ error }}</p>
      <button :disabled="loading" class="w-full rounded bg-blue-600 py-2 font-medium disabled:opacity-50">Register</button>
    </form>
    <button :disabled="loading" class="w-full rounded border border-white/20 py-2 disabled:opacity-50"
      @click="run(loginWithGoogle)">Sign up with Google</button>
    <p class="text-sm text-center text-white/70">
      Already have an account? <NuxtLink to="/login" class="underline">Log in</NuxtLink>
    </p>
  </AuthCard>
</template>
