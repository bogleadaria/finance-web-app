<script setup lang="ts">
const props = defineProps<{ title: string }>();
const normalizedTitle = computed(() => props.title.toLowerCase());
const isLogin = computed(() => normalizedTitle.value.includes("log in"));
const isReset = computed(() => normalizedTitle.value.includes("reset"));
const heading = computed(() =>
  isLogin.value
    ? "Good to have you back."
    : isReset.value
      ? "Reset your password."
      : "Start your calm corner.",
);
const subtitle = computed(() =>
  isLogin.value
    ? "Your little corner of financial calm is waiting."
    : isReset.value
      ? "We will send a password reset link to your email."
      : "Track subscriptions, bills, and budgets in minutes.",
);
</script>

<template>
  <main class="bb-auth-shell">
    <aside class="bb-auth-hero">
      <NuxtLink to="/" class="bb-auth-brand">
        <span class="bb-brand-mark"
          ><span class="material-symbols-outlined" aria-hidden="true"
            >account_balance_wallet</span
          ></span
        >
        <span>billbuddy.</span>
      </NuxtLink>

      <div class="bb-auth-hero-copy">
        <h1>Your money.<br />A little less messy.</h1>
        <p>
          Subscriptions, bills, and everyday spending.<br
            class="desktop-break"
          />
          Together in one calm little corner.
        </p>
        <div class="bb-auth-budget-card">
          <div class="bb-auth-budget-summary">
            <span>A little room to breathe</span>
            <strong>€513.50</strong>
          </div>
          <div class="bb-auth-budget-track"><i /></div>
          <small>Left in your budget this month</small>
        </div>
        <div class="bb-auth-encouragement">
          <span
            class="bb-auth-check material-symbols-outlined"
            aria-hidden="true"
            >check</span
          >
          <span
            ><strong>You've got this.</strong
            ><small>One small step at a time.</small></span
          >
        </div>
      </div>

      <p class="bb-auth-motto">
        A little clarity. A lot more calm.
        <span class="material-symbols-outlined" aria-hidden="true">spa</span>
      </p>
    </aside>

    <section class="bb-auth-form-panel">
      <div class="bb-auth-card">
        <header class="bb-auth-heading">
          <h2>{{ heading }}</h2>
          <p>{{ subtitle }}</p>
        </header>
        <slot />
      </div>
      <p class="bb-auth-mobile-motto">
        A little clarity. A lot more calm.
        <span class="material-symbols-outlined" aria-hidden="true">spa</span>
      </p>
    </section>
  </main>
</template>
