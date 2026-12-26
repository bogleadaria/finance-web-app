<script setup lang="ts">
const props = defineProps<{ title: string }>()
const isLogin = computed(() => props.title.toLowerCase().includes('log in'))
const heading = computed(() => isLogin.value ? 'Good to have you back.' : props.title)
const subtitle = computed(() => isLogin.value
  ? 'Your little corner of financial calm is waiting.'
  : props.title.toLowerCase().includes('reset')
    ? 'We’ll send you a link to get back into your account.'
    : 'A calmer way to keep your money in view.')
</script>

<template>
  <main class="bb-auth-shell">
    <section class="bb-auth-hero">
      <NuxtLink to="/" class="bb-auth-brand"><span class="bb-brand-mark">b.</span><span>billbuddy.</span></NuxtLink>
      <div class="bb-auth-hero-copy">
        <p class="bb-auth-eyebrow">A LITTLE CLARITY, A LOT MORE CALM</p>
        <h2>Your money.<br>A little less messy.</h2>
        <p>Subscriptions, bills, and everyday spending.<br>Together in one calm little corner.</p>
      </div>
      <div class="bb-auth-budget-card">
        <span>A little room to breathe</span>
        <strong>€513.50</strong>
        <small>Left in your budget this month</small>
        <div class="bb-auth-budget-track"><i /></div>
      </div>
      <p class="bb-auth-note">✦ &nbsp; You've got this. One small step at a time.</p>
      <footer>A little clarity. A lot more calm.</footer>
    </section>
    <section class="bb-auth-form-panel">
      <div class="bb-auth-card">
        <span class="bb-auth-kicker">{{ isLogin ? 'WELCOME BACK' : 'YOUR CALMER MONEY ROUTINE' }}</span>
        <h1>{{ heading }}</h1>
        <p class="bb-auth-subtitle">{{ subtitle }}</p>
        <slot />
      </div>
    </section>
  </main>
</template>
