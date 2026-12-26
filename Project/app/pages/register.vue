<script setup lang="ts">
const { register, loginWithGoogle, errorMessage } = useAuth();
const name = ref("");
const email = ref("");
const password = ref("");
const error = ref("");
const loading = ref(false);

async function run(fn: () => Promise<unknown>) {
  error.value = "";
  loading.value = true;
  try {
    await fn();
    await navigateTo("/");
  } catch (e) {
    error.value = errorMessage(e);
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <AuthCard title="Create your account">
    <div class="bb-auth-form-content">
      <button
        :disabled="loading"
        class="bb-auth-google"
        type="button"
        @click="run(loginWithGoogle)"
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18">
          <path
            fill="#4285F4"
            d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
          />
          <path
            fill="#34A853"
            d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
          />
          <path
            fill="#FBBC05"
            d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
          />
          <path
            fill="#EA4335"
            d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
          />
        </svg>
        Continue with Google
      </button>

      <div class="bb-auth-divider"><span>or continue with email</span></div>

      <form
        class="bb-auth-form"
        @submit.prevent="run(() => register(email, password, name))"
      >
        <label class="bb-auth-field">
          <span>Full name</span>
          <input
            v-model="name"
            type="text"
            autocomplete="name"
            placeholder="Alex Marin"
          />
        </label>
        <label class="bb-auth-field">
          <span>Email address</span>
          <input
            v-model="email"
            type="email"
            required
            autocomplete="email"
            placeholder="you@example.com"
          />
        </label>
        <label class="bb-auth-field">
          <span>Password</span>
          <input
            v-model="password"
            type="password"
            required
            minlength="6"
            autocomplete="new-password"
            placeholder="Minimum 6 characters"
          />
        </label>
        <p v-if="error" class="bb-auth-error" role="alert">{{ error }}</p>
        <button :disabled="loading" class="bb-auth-submit" type="submit">
          {{ loading ? "Creating account…" : "Create account" }}
          <span class="material-symbols-outlined" aria-hidden="true"
            >arrow_forward</span
          >
        </button>
        <p class="bb-auth-switch">
          Already have an account? <NuxtLink to="/login">Sign in</NuxtLink>
        </p>
      </form>
    </div>
  </AuthCard>
</template>
