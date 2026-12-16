<script setup lang="ts">
const { user, logout } = useAuth();
const route = useRoute();
const navOpen = ref(false);
const search = ref("");
const showSearch = ref(false);
const links = [
  { label: "Overview", to: "/", icon: "⌂" },
  { label: "Subscriptions", to: "/subscriptions", icon: "↻" },
  { label: "Bills", to: "/bills", icon: "▤" },
  { label: "Expenses", to: "/expenses", icon: "↗" },
  { label: "Budgets", to: "/budget", icon: "◷" },
  { label: "Categories", to: "/categories", icon: "◉" },
  { label: "Smart Import", to: "/import", icon: "✳", badge: "NEW" },
  { label: "Income", to: "/income", icon: "＋" },
];
const filteredLinks = computed(() =>
  links.filter((item) =>
    item.label.toLowerCase().includes(search.value.trim().toLowerCase()),
  ),
);
const pageTitle = computed(
  () =>
    links.find((item) => item.to === route.path)?.label ??
    (route.path.startsWith("/import/review")
      ? "Review subscriptions"
      : route.path === "/settings"
        ? "Settings"
        : "BillBuddy"),
);
const initials = computed(() =>
  (user.value?.displayName || user.value?.email || "D")
    .split(/[ @]/)
    .map((part) => part[0] ?? "")
    .join("")
    .slice(0, 2)
    .toUpperCase(),
);
async function onLogout() {
  await logout();
  await navigateTo("/login");
}
function goToSearch() {
  const first = filteredLinks.value[0];
  if (!first) return;
  navigateTo(first.to);
  search.value = "";
  showSearch.value = false;
}
</script>

<template>
  <div class="bb-app-nav">
    <button
      v-if="navOpen"
      class="bb-nav-backdrop"
      aria-label="Close navigation"
      @click="navOpen = false"
    />
    <aside class="bb-sidebar" :class="{ 'bb-sidebar-open': navOpen }">
      <NuxtLink to="/" class="bb-brand" @click="navOpen = false">
        <span class="bb-brand-mark">b.</span>
        <span><strong>billbuddy</strong><small>PERSONAL FINANCE</small></span>
      </NuxtLink>
      <div class="bb-workspace">
        <span class="bb-avatar">{{ initials.slice(0, 1) }}</span
        ><span
          ><strong>Personal workspace</strong
          ><small>Let’s make money simple</small></span
        ><span class="bb-chevron">⌄</span>
      </div>
      <p class="bb-nav-label">WORKSPACE</p>
      <nav aria-label="Main navigation" class="bb-nav-links">
        <NuxtLink
          v-for="item in links"
          :key="item.to"
          :to="item.to"
          class="bb-nav-link"
          :class="{
            'bb-nav-active':
              route.path === item.to ||
              (item.to === '/import' && route.path.startsWith('/import')),
          }"
          @click="navOpen = false"
        >
          <span class="bb-nav-icon" aria-hidden="true">{{ item.icon }}</span
          ><span>{{ item.label }}</span
          ><span v-if="item.badge" class="bb-badge">{{ item.badge }}</span>
          <span v-if="item.to === '/bills'" class="bb-count">1</span>
        </NuxtLink>
      </nav>
      <div class="bb-sidebar-spacer" />
      <section class="bb-peace-card">
        <span class="bb-peace-spark">✦</span>
        <strong>Small steps.<br />Big peace of mind.</strong>
        <p>Your future self will thank you for keeping track.</p>
        <NuxtLink to="/budget" @click="navOpen = false"
          >Check your budgets <span>↗</span></NuxtLink
        >
      </section>
      <NuxtLink to="/settings" class="bb-account" @click="navOpen = false">
        <span class="bb-avatar bb-account-avatar">{{ initials }}</span
        ><span class="bb-account-copy"
          ><strong>{{ user?.displayName || "Your account" }}</strong
          ><small>Personal account</small></span
        ><span class="bb-chevron">···</span>
      </NuxtLink>
      <button class="bb-logout" @click="onLogout">Log out</button>
    </aside>

    <header class="bb-topbar">
      <button
        class="bb-menu-button"
        aria-label="Open navigation"
        @click="navOpen = !navOpen"
      >
        <span></span><span></span><span></span>
      </button>
      <div class="bb-breadcrumb">
        <span>Workspace</span><i>/</i><strong>{{ pageTitle }}</strong>
      </div>
      <div class="bb-topbar-tools">
        <div class="bb-search-wrap">
          <span aria-hidden="true">⌕</span>
          <input
            v-model="search"
            aria-label="Search pages"
            placeholder="Search anything..."
            @focus="showSearch = true"
            @keydown.enter="goToSearch"
            @keydown.escape="showSearch = false"
          />
          <kbd>⌘ K</kbd>
          <div v-if="showSearch && search" class="bb-search-results">
            <button
              v-for="item in filteredLinks"
              :key="item.to"
              @click="
                navigateTo(item.to);
                search = '';
                showSearch = false;
              "
            >
              {{ item.label }} <span>Open →</span>
            </button>
            <p v-if="!filteredLinks.length">No matching pages</p>
          </div>
        </div>
        <button
          class="bb-notification"
          aria-label="Notifications"
          title="Notifications"
        >
          ♧<i />
        </button>
        <NuxtLink
          to="/settings"
          class="bb-top-avatar"
          aria-label="Your profile"
          >{{ initials }}</NuxtLink
        >
      </div>
    </header>
  </div>
</template>
