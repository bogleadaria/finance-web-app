<script setup lang="ts">
import type { DashboardNotice } from "~~/utils/dashboard";
const { user } = useAuth();
const route = useRoute();
const navOpen = ref(false);
const notificationsOpen = useState("dashboard-notifications-open", () => false);
const notificationItems = useState<DashboardNotice[]>(
  "dashboard-notification-items",
  () => [],
);
const { bills } = useBills();
const today = new Date().toISOString().slice(0, 10);
const overdueBillCount = computed(
  () =>
    bills.value.filter(
      (bill) => bill.status === "active" && bill.nextDueDate < today,
    ).length,
);
const search = ref("");
const showSearch = ref(false);
const links = [
  { label: "Overview", to: "/", icon: "dashboard" },
  { label: "Subscriptions", to: "/subscriptions", icon: "autorenew" },
  { label: "Bills", to: "/bills", icon: "receipt_long" },
  { label: "Expenses", to: "/expenses", icon: "account_balance_wallet" },
  { label: "Budgets", to: "/budget", icon: "bar_chart" },
  { label: "Categories", to: "/categories", icon: "category" },
  {
    label: "Smart Import",
    to: "/import",
    icon: "auto_awesome",
    badge: "NEW",
    separatorBefore: true,
  },
];
const filteredLinks = computed(() =>
  links.filter((item) =>
    item.label.toLowerCase().includes(search.value.trim().toLowerCase()),
  ),
);
const initials = computed(() =>
  (user.value?.displayName || user.value?.email || "D")
    .split(/[ @]/)
    .map((part) => part[0] ?? "")
    .join("")
    .slice(0, 2)
    .toUpperCase(),
);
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
        <span class="bb-brand-mark"
          ><span class="material-symbols-outlined" aria-hidden="true"
            >account_balance_wallet</span
          ></span
        >
        <span><strong>billbuddy.</strong></span>
      </NuxtLink>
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
            'bb-nav-separated': item.separatorBefore,
          }"
          @click="navOpen = false"
        >
          <span
            class="bb-nav-icon material-symbols-outlined"
            aria-hidden="true"
            >{{ item.icon }}</span
          ><span>{{ item.label }}</span
          ><span v-if="item.badge" class="bb-badge">{{ item.badge }}</span>
          <span
            v-if="item.to === '/bills' && overdueBillCount"
            class="bb-count"
            >{{ overdueBillCount }}</span
          >
        </NuxtLink>
      </nav>
      <div class="bb-sidebar-spacer" />
      <NuxtLink to="/settings" class="bb-account" @click="navOpen = false">
        <span class="bb-avatar bb-account-avatar">{{ initials }}</span
        ><span class="bb-account-copy"
          ><strong>{{ user?.displayName || "Your account" }}</strong
          ><small>Profile &amp; Settings</small></span
        ><span class="bb-chevron material-symbols-outlined" aria-hidden="true"
          >settings</span
        >
      </NuxtLink>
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
        <strong
          ><span
            class="bb-topbar-brand-mark material-symbols-outlined"
            aria-hidden="true"
            >account_balance_wallet</span
          >billbuddy.</strong
        >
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
        <div class="bb-notification-wrap">
          <button
            class="bb-notification"
            aria-label="Notifications"
            title="Notifications"
            :aria-expanded="notificationsOpen"
            @click="notificationsOpen = !notificationsOpen"
          >
            <span class="material-symbols-outlined" aria-hidden="true"
              >notifications</span
            ><i v-if="notificationItems.length" />
          </button>
          <div
            v-if="notificationsOpen"
            class="bb-notifications-menu"
            role="dialog"
            aria-label="Notifications"
          >
            <div class="bb-notifications-heading">
              <strong>Notifications</strong
              ><span>{{ notificationItems.length }}</span>
            </div>
            <NuxtLink
              v-for="item in notificationItems"
              :key="item.id"
              :to="item.to"
              class="bb-notification-item"
              :class="`bb-notification-${item.tone}`"
              @click="notificationsOpen = false"
            >
              <span class="material-symbols-outlined" aria-hidden="true">{{
                item.icon
              }}</span>
              <span
                ><strong>{{ item.title }}</strong
                ><small>{{ item.detail }}</small></span
              >
            </NuxtLink>
            <p v-if="!notificationItems.length" class="bb-notifications-empty">
              You're all caught up.
            </p>
          </div>
        </div>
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
