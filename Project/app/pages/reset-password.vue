<script setup lang="ts">
const { resetPassword, errorMessage } = useAuth();
const email = ref("");
const error = ref("");
const sent = ref(false);
const loading = ref(false);

async function submit() {
  error.value = "";
  loading.value = true;
  try {
    await resetPassword(email.value);
    sent.value = true;
  } catch (e) {
    error.value = errorMessage(e);
  } finally {
    loading.value = false;
  }
}
</script>
<template>
  <AuthCard title="Reset your password">
    <p v-if="sent" class="text-sm text-green-400" role="status">
      If an account exists for this email, a reset link has been sent.
    </p>
    <form v-else class="space-y-3" @submit.prevent="submit">
      <input
        v-model="email"
        type="email"
        required
        autocomplete="email"
        placeholder="Email"
        class="w-full rounded bg-white/10 px-3 py-2"
      />
      <p v-if="error" class="text-sm text-red-400" role="alert">{{ error }}</p>
      <button
        :disabled="loading"
        class="w-full rounded bg-blue-600 py-2 font-medium disabled:opacity-50"
      >
        Send reset link
      </button>
    </form>
    <p class="text-sm text-center">
      <NuxtLink to="/login" class="underline text-white/70"
        >Back to log in</NuxtLink
      >
    </p>
  </AuthCard>
</template>
