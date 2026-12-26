<script setup lang="ts">
import {
  cashflowTrend,
  spendingByCategory,
  upcomingBills,
  upcomingSubscriptions,
  monthOf,
  activeSubscriptionCost,
  shiftMonth,
  browsableMonths,
  clampMonth,
  type DashboardNotice,
} from "~~/utils/dashboard";
import { buildMonthPlan } from "~~/utils/monthPlan";
import { budgetProgress } from "~~/utils/budget";
import { formatMoney } from "~~/utils/money";
import type { ExpenseInput } from "~~/services/expenseService";
import type { BillWithId } from "~~/services/billService";

const { user } = useAuth();
const {
  expenses,
  loading: loadingExpenses,
  create: createExpense,
} = useExpenses();
const { income, loading: loadingIncome } = useIncome();
const { subscriptions, loading: loadingSubs } = useSubscriptions();
const { bills, loading: loadingBills, markAsPaid } = useBills();
const { byId } = useCategories();
const { monthlyBudgetCents, limits } = useBudget();
const { pending: pendingDetected } = useImport();
const { lastRun: autoPayRun } = useAutoPay();

const money = formatMoney;
const loading = computed(
  () =>
    loadingExpenses.value ||
    loadingSubs.value ||
    loadingBills.value ||
    loadingIncome.value,
);
const today = new Date().toISOString().slice(0, 10);
const currentMonth = monthOf(today);
// The month on screen. Kept in the URL (?month=2026-10) so the browser back button and refresh keep it.
const route = useRoute();
const router = useRouter();
// History starts at the oldest expense or income; next month is the last one (it shows what is scheduled)
const range = computed(() =>
  browsableMonths(
    [...expenses.value, ...income.value].map((x) => x.date),
    currentMonth,
    shiftMonth(currentMonth, 1),
  ),
);
const activeMonths = computed(() => [
  ...new Set([...expenses.value, ...income.value].map((x) => monthOf(x.date))),
]);
const month = computed({
  get: () => {
    const q =
      typeof route.query.month === "string" &&
      /^\d{4}-\d{2}$/.test(route.query.month)
        ? route.query.month
        : currentMonth;
    return clampMonth(q, range.value.min, range.value.max);
  },
  set: (m: string) => {
    router.replace({ query: m === currentMonth ? {} : { month: m } });
  },
});
const monthLabel = (m: string) =>
  new Date(`${m}-01T00:00:00Z`).toLocaleString("en-GB", {
    month: "short",
    timeZone: "UTC",
  });
const firstName = computed(
  () => (user.value?.displayName || user.value?.email || "").split(/[ @]/)[0],
);

const {
  toRon,
  pending: ratesPending,
  failed: ratesFailed,
  reason: ratesReason,
} = useRonConverter(
  computed(() => [
    ...subscriptions.value.map((s) => s.currency),
    ...bills.value.map((b) => b.currency),
  ]),
);
const plan = computed(() =>
  buildMonthPlan({
    today,
    month: month.value,
    budgetCents: monthlyBudgetCents.value,
    expenses: expenses.value,
    income: income.value,
    bills: bills.value,
    subscriptions: subscriptions.value,
    toRon,
  }),
);
const subCost = computed(() =>
  activeSubscriptionCost(subscriptions.value, toRon),
);
const monthExpenseCount = computed(
  () =>
    expenses.value.filter((expense) => monthOf(expense.date) === month.value)
      .length,
);
const budgetCap = computed(
  () =>
    monthlyBudgetCents.value ??
    limits.value.reduce((sum, item) => sum + item.limitCents, 0),
);
const budgetLeft = computed(() =>
  Math.max(0, budgetCap.value - plan.value.spentCents),
);
const budgetUsed = computed(() =>
  budgetCap.value
    ? Math.min(100, Math.round((plan.value.spentCents / budgetCap.value) * 100))
    : 0,
);
const billPaidCount = computed(
  () =>
    expenses.value.filter(
      (e) => e.source === "bill" && monthOf(e.date) === month.value,
    ).length,
);
const billDueCount = computed(
  () =>
    bills.value.filter(
      (b) => b.status === "active" && monthOf(b.nextDueDate) <= month.value,
    ).length,
);
const overdueCount = computed(
  () => plan.value.comingItems.filter((i) => i.overdue).length,
);
const upBills = computed(() => upcomingBills(bills.value, today));
const upSubs = computed(() => upcomingSubscriptions(subscriptions.value));
const notificationsOpen = useState("dashboard-notifications-open", () => false);
const notificationItems = computed<DashboardNotice[]>(() => {
  const items: DashboardNotice[] = [];
  for (const bill of upBills.value) {
    const days = Math.round(
      (Date.parse(`${bill.nextDueDate}T00:00:00Z`) -
        Date.parse(`${today}T00:00:00Z`)) /
        864e5,
    );
    if (!bill.overdue && days > 7) continue;
    items.push({
      id: `bill-${bill.id}`,
      title: bill.overdue
        ? `${bill.name} is overdue`
        : `${bill.name} is due soon`,
      detail: bill.overdue
        ? `Overdue by ${Math.abs(days)} day${Math.abs(days) === 1 ? "" : "s"} · Est. ${bill.expectedAmountCents ? money(bill.expectedAmountCents, bill.currency) : "amount not set"}`
        : `Due in ${days === 0 ? "today" : `${days} day${days === 1 ? "" : "s"}`} · Est. ${bill.expectedAmountCents ? money(bill.expectedAmountCents, bill.currency) : "amount not set"}`,
      icon: bill.overdue ? "warning" : "receipt_long",
      tone: bill.overdue ? "danger" : "primary",
      to: "/bills",
    });
  }
  for (const sub of upSubs.value) {
    const days = Math.round(
      (Date.parse(`${sub.nextDueDate}T00:00:00Z`) -
        Date.parse(`${today}T00:00:00Z`)) /
        864e5,
    );
    if (days < 0 || days > 7) continue;
    items.push({
      id: `subscription-${sub.id}`,
      title: `${sub.name} renews soon`,
      detail: `Auto-pays ${sub.nextDueDate} · ${money(sub.amountCents, sub.currency)}`,
      icon: "autorenew",
      tone: "primary",
      to: "/subscriptions",
    });
  }
  if (pendingDetected.value.length) {
    items.push({
      id: "detected-imports",
      title: `${pendingDetected.value.length} subscription${pendingDetected.value.length === 1 ? "" : "s"} detected`,
      detail: "Ready to review in Smart Import",
      icon: "auto_awesome",
      tone: "secondary",
      to: "/import/review",
    });
  }
  return items.slice(0, 5);
});
const sharedNotifications = useState<DashboardNotice[]>(
  "dashboard-notification-items",
  () => [],
);
watch(
  notificationItems,
  (items) => {
    sharedNotifications.value = items;
  },
  { immediate: true },
);

// A budget on its own is enough: the dashboard then shows the full budget with nothing spent yet
const hasAnyData = computed(
  () =>
    !!(
      monthlyBudgetCents.value ||
      expenses.value.length ||
      income.value.length ||
      subscriptions.value.length ||
      bills.value.length
    ),
);
// Jump to the latest month with activity when the current one is empty (for example right after importing an old statement)
const latestActivity = computed(() =>
  [...expenses.value, ...income.value]
    .map((x) => monthOf(x.date))
    .sort()
    .at(-1),
);
const monthIsEmpty = computed(
  () =>
    !plan.value.spentCents &&
    !plan.value.incomeCents &&
    !plan.value.comingCents,
);

// Everything that happened in the month, newest first: money out and money in together
const activity = computed(() => {
  const out = expenses.value
    .filter((e) => monthOf(e.date) === month.value)
    .map((e) => ({
      id: `e_${e.id}`,
      date: e.date,
      createdAt: e.createdAt,
      cents: -e.amountCents,
      title: e.description || byId(e.categoryId)?.name || "Expense",
      sub: byId(e.categoryId)?.name ?? "Deleted category",
      color: byId(e.categoryId)?.color ?? "#a3a3a3",
      source: e.source,
    }));
  const inn = income.value
    .filter((i) => monthOf(i.date) === month.value)
    .map((i) => ({
      id: `i_${i.id}`,
      date: i.date,
      createdAt: i.createdAt,
      cents: i.amountCents,
      title: i.description || "Income",
      sub: i.type === "salary" ? "Salary" : "Income",
      color: "#22c55e",
      source: i.source,
    }));
  return [...out, ...inn].sort(
    (a, b) =>
      b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt),
  );
});
const categoryTotals = computed(() =>
  spendingByCategory(expenses.value, month.value).map((c) => ({
    ...c,
    name: byId(c.categoryId)?.name ?? "Deleted category",
    color: byId(c.categoryId)?.color ?? "#a3a3a3",
  })),
);
const donut = computed(() => {
  const total = plan.value.spentCents;
  if (!total) return "conic-gradient(#ffffff20 0 100%)";
  let acc = 0;
  return `conic-gradient(${categoryTotals.value
    .map((c) => {
      const from = acc;
      acc += (c.cents / total) * 100;
      return `${c.color} ${from}% ${acc}%`;
    })
    .join(", ")})`;
});
const donutTotal = computed(() =>
  new Intl.NumberFormat("en-GB", { maximumFractionDigits: 0 }).format(
    plan.value.spentCents / 100,
  ),
);
const trend = computed(() =>
  cashflowTrend(expenses.value, income.value, month.value, 6),
);
const trendMax = computed(() =>
  Math.max(1, ...trend.value.map((t) => t.outCents)),
);
const trendSubtitle = computed(() =>
  budgetCap.value
    ? `Last 6 months compared to ${money(budgetCap.value)} budget`
    : "Monthly spending over the last 6 months",
);
const trendChange = computed(() => {
  const current = trend.value.at(-1)?.outCents ?? 0;
  const previous = trend.value.at(-2)?.outCents ?? 0;
  if (!previous) return null;
  return Math.round(((current - previous) / previous) * 1000) / 10;
});

const limitAlerts = computed(() => {
  const spentBy = new Map(
    categoryTotals.value.map((c) => [c.categoryId, c.cents]),
  );
  return limits.value
    .map((l) => ({
      categoryId: l.categoryId,
      name: byId(l.categoryId)?.name ?? "Deleted category",
      p: budgetProgress(spentBy.get(l.categoryId) ?? 0, l.limitCents),
    }))
    .filter((a) => a.p.level !== "ok")
    .sort((a, b) => b.p.percent - a.p.percent);
});

const SOURCE = {
  manual: "Manual",
  bill: "Bill",
  subscription: "Subscription",
  imported: "Bank import",
} as const;

const showAdd = ref(false);
const showQuickAdd = ref(false);
const toPay = ref<BillWithId | null>(null);
const notice = ref("");
const actionError = ref("");
async function attempt(fn: () => Promise<unknown>, ok: string) {
  actionError.value = "";
  notice.value = "";
  try {
    await fn();
    notice.value = ok;
  } catch (e) {
    actionError.value = (e as Error).message;
  }
}
const saveExpense = (input: ExpenseInput) =>
  attempt(async () => {
    await createExpense(input);
    showAdd.value = false;
  }, "Expense added.");
async function confirmPaid(cents: number, date: string, currency: string) {
  const b = toPay.value;
  toPay.value = null;
  if (b)
    await attempt(
      () => markAsPaid(b.id, cents, date, currency),
      `"${b.name}" marked as paid.`,
    );
}
</script>
<template>
  <div>
    <AppNav />
    <header class="bb-dashboard-topbar">
      <h1>Good to see you, {{ firstName }}.</h1>
      <div class="bb-heading-actions">
        <div class="bb-quick-add">
          <button
            class="bb-primary-button"
            :aria-expanded="showQuickAdd"
            @click="showQuickAdd = !showQuickAdd"
          >
            <span class="material-symbols-outlined" aria-hidden="true"
              >add</span
            >
            Quick add
            <span
              class="material-symbols-outlined bb-quick-chevron"
              aria-hidden="true"
              >expand_more</span
            >
          </button>
          <div v-if="showQuickAdd" class="bb-quick-menu">
            <button
              @click="
                showAdd = true;
                showQuickAdd = false;
              "
            >
              <span class="material-symbols-outlined">shopping_bag</span>Add
              expense
            </button>
            <NuxtLink to="/income" @click="showQuickAdd = false"
              ><span class="material-symbols-outlined">payments</span>Add
              income</NuxtLink
            >
            <NuxtLink to="/bills" @click="showQuickAdd = false"
              ><span class="material-symbols-outlined">receipt_long</span>Add a
              bill</NuxtLink
            >
            <NuxtLink to="/subscriptions" @click="showQuickAdd = false"
              ><span class="material-symbols-outlined">autorenew</span>Add
              subscription</NuxtLink
            >
          </div>
        </div>
        <div class="bb-dashboard-month">
          <MonthSwitcher
            v-model="month"
            :current="currentMonth"
            :min="range.min"
            :max="range.max"
            :active-months="activeMonths"
          />
        </div>
        <div class="bb-dashboard-notification-wrap">
          <button
            class="bb-dashboard-notification"
            type="button"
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
      </div>
    </header>
    <main class="bb-dashboard space-y-6">
      <p
        v-if="autoPayRun?.paymentsCreated"
        class="text-sm text-green-400"
        role="status"
      >
        {{ autoPayRun.paymentsCreated }} subscription payment{{
          autoPayRun.paymentsCreated === 1 ? " was" : "s were"
        }}
        recorded automatically.
      </p>
      <p
        v-if="autoPayRun?.skippedNoRate"
        class="text-sm text-yellow-300"
        role="alert"
      >
        {{ autoPayRun.skippedNoRate }} subscription{{
          autoPayRun.skippedNoRate === 1 ? "" : "s"
        }}
        in another currency could not be recorded yet: the BNR rate is not
        available. It will be tried again next time.
      </p>
      <p v-if="actionError" class="text-sm text-red-400" role="alert">
        {{ actionError }}
      </p>
      <p v-if="notice" class="text-sm text-green-400" role="status">
        {{ notice }}
      </p>
      <p v-if="ratesFailed" class="text-sm text-red-400" role="alert">
        Could not load today's BNR exchange rates. Foreign-currency bills and
        subscriptions are left out of the amounts still to pay.
        <span class="text-white/60">{{ ratesReason }}</span>
      </p>
      <p v-else-if="ratesPending" class="text-xs text-white/50" role="status">
        Getting today's BNR exchange rates...
      </p>
      <p v-if="loading" class="text-white/60">Loading your month...</p>

      <template v-else>
        <div class="bb-dashboard-mobile-heading">
          <h1>Good to see you, {{ firstName }}.</h1>
          <div class="bb-quick-add">
            <button
              class="bb-primary-button"
              :aria-expanded="showQuickAdd"
              @click="showQuickAdd = !showQuickAdd"
            >
              <span class="material-symbols-outlined" aria-hidden="true"
                >add</span
              >
              Quick add
            </button>
            <div v-if="showQuickAdd" class="bb-quick-menu">
              <button
                @click="
                  showAdd = true;
                  showQuickAdd = false;
                "
              >
                Add expense
              </button>
              <NuxtLink to="/income" @click="showQuickAdd = false"
                >Add income</NuxtLink
              >
              <NuxtLink to="/bills" @click="showQuickAdd = false"
                >Add a bill</NuxtLink
              >
              <NuxtLink to="/subscriptions" @click="showQuickAdd = false"
                >Add subscription</NuxtLink
              >
            </div>
          </div>
          <div class="bb-dashboard-mobile-month">
            <MonthSwitcher
              v-model="month"
              :current="currentMonth"
              :min="range.min"
              :max="range.max"
              :active-months="activeMonths"
              compact
            />
          </div>
        </div>

        <NuxtLink
          v-if="pendingDetected.length"
          to="/import/review"
          class="bb-detected-banner"
          ><span
            class="bb-banner-icon material-symbols-outlined"
            aria-hidden="true"
            >auto_awesome</span
          ><span
            ><strong
              >{{ pendingDetected.length }} recurring subscription{{
                pendingDetected.length === 1 ? "" : "s"
              }}
              detected</strong
            ><small
              >We found recurring payments in your statement. Review them and
              make them official.</small
            ></span
          ><b>Review detected</b></NuxtLink
        >

        <div v-if="!hasAnyData" class="bb-empty-card">
          <span class="bb-empty-icon">✦</span>
          <h2>Let's get your money in one place</h2>
          <p>
            Import a bank statement or add your income and spending by hand to
            start seeing a clearer picture.
          </p>
          <div>
            <NuxtLink to="/import" class="bb-primary-button"
              >Import a statement</NuxtLink
            ><NuxtLink to="/income" class="bb-secondary-button"
              >Add income</NuxtLink
            ><NuxtLink to="/budget" class="bb-secondary-button"
              >Set a budget</NuxtLink
            >
          </div>
        </div>

        <template v-else>
          <p
            v-if="monthIsEmpty && latestActivity && latestActivity !== month"
            class="bb-info-note"
          >
            Nothing recorded in this month. Your latest activity is in
            <button @click="month = latestActivity">
              {{
                new Date(`${latestActivity}-01T00:00:00Z`).toLocaleString(
                  "en-GB",
                  { month: "long", year: "numeric", timeZone: "UTC" },
                )
              }}</button
            >.
          </p>

          <section class="bb-stat-grid" aria-label="Monthly summary">
            <NuxtLink to="/expenses" class="bb-stat-card"
              ><span
                class="bb-stat-icon bb-stat-mint material-symbols-outlined"
                aria-hidden="true"
                >payments</span
              >
              <p>Spending this month</p>
              <strong>{{ money(plan.spentCents) }}</strong
              ><small>Across {{ monthExpenseCount }} expenses</small></NuxtLink
            >
            <NuxtLink to="/budget" class="bb-stat-card"
              ><span
                class="bb-stat-icon bb-stat-lavender material-symbols-outlined"
                aria-hidden="true"
                >savings</span
              >
              <p>Remaining budget</p>
              <strong>{{ money(budgetLeft) }}</strong
              ><small
                >{{ budgetUsed }}% of {{ money(budgetCap) }} limit used</small
              ></NuxtLink
            >
            <NuxtLink to="/subscriptions" class="bb-stat-card"
              ><span
                class="bb-stat-icon bb-stat-peach material-symbols-outlined"
                aria-hidden="true"
                >autorenew</span
              >
              <p>Active subscriptions</p>
              <strong>{{ money(subCost.monthlyCents) }}<em>/mo</em></strong
              ><small
                >{{ money(subCost.yearlyCents) }}/yr ·
                {{ subCost.count }} active</small
              ></NuxtLink
            >
            <NuxtLink to="/bills" class="bb-stat-card"
              ><span
                class="bb-stat-icon bb-stat-blue material-symbols-outlined"
                aria-hidden="true"
                >receipt_long</span
              >
              <p>Bills this month</p>
              <strong>{{
                money(plan.spentBySource.bill + plan.comingBillsCents)
              }}</strong
              ><small
                >Paid so far · {{ money(plan.comingBillsCents) }} still
                due</small
              ></NuxtLink
            >
          </section>

          <section class="bb-overview-grid">
            <article class="bb-panel bb-chart-panel">
              <div class="bb-panel-heading">
                <div>
                  <h2>Monthly spending trend</h2>
                  <p>{{ trendSubtitle }}</p>
                </div>
                <span class="bb-trend-change"
                  >{{
                    trendChange === null
                      ? "—"
                      : `${trendChange > 0 ? "+" : ""}${trendChange}%`
                  }}<small v-if="trend.length > 1"
                    >vs {{ monthLabel(trend[trend.length - 2]!.month) }}</small
                  ></span
                >
              </div>
              <div
                class="bb-bar-chart"
                role="img"
                :aria-label="`Spending by month for ${trend.map((t) => `${monthLabel(t.month)} ${money(t.outCents)}`).join(', ')}`"
              >
                <div v-for="t in trend" :key="t.month" class="bb-bar-column">
                  <div class="bb-bar-track">
                    <button
                      :disabled="t.month < range.min"
                      :aria-label="`${monthLabel(t.month)} ${money(t.outCents)}. Show month`"
                      :class="{ 'bb-bar-current': t.month === month }"
                      :style="{
                        height: `${Math.max(4, (t.outCents / trendMax) * 88)}%`,
                      }"
                      @click="month = t.month"
                    />
                  </div>
                  <small>{{ monthLabel(t.month) }}</small>
                </div>
              </div>
            </article>

            <article class="bb-panel bb-category-panel">
              <div class="bb-panel-heading">
                <div>
                  <h2>Spending by category</h2>
                  <p>
                    {{
                      new Date(`${month}-01T00:00:00Z`).toLocaleString(
                        "en-GB",
                        { month: "long", year: "numeric", timeZone: "UTC" },
                      )
                    }}
                    breakdown
                  </p>
                </div>
              </div>
              <div class="bb-donut-layout">
                <div
                  v-if="categoryTotals.length"
                  class="bb-donut"
                  :style="{ background: donut }"
                  role="img"
                  :aria-label="`Spent by category: ${categoryTotals.map((c) => c.name + ' ' + money(c.cents)).join(', ')}`"
                >
                  <div>
                    <strong>{{ donutTotal }}</strong
                    ><small>RON spent</small>
                  </div>
                </div>
                <div v-else class="bb-donut bb-donut-empty">
                  <div><strong>0</strong><small>RON spent</small></div>
                </div>
                <ul class="bb-category-legend">
                  <li
                    v-for="c in categoryTotals.slice(0, 5)"
                    :key="c.categoryId"
                  >
                    <span :style="{ background: c.color }" />{{ c.name
                    }}<strong>{{ money(c.cents) }}</strong>
                  </li>
                  <li v-if="!categoryTotals.length" class="bb-muted-row">
                    No spending recorded yet.
                  </li>
                </ul>
              </div>
            </article>
          </section>

          <section class="bb-lower-grid">
            <article class="bb-panel">
              <div class="bb-panel-heading">
                <div>
                  <h2>Upcoming bills</h2>
                  <p>Paid manually · Overdue items highlighted</p>
                </div>
                <NuxtLink to="/bills" class="bb-text-link">View all</NuxtLink>
              </div>
              <div v-if="overdueCount" class="bb-overdue-note">
                {{ overdueCount }} bill{{
                  overdueCount === 1 ? "" : "s"
                }}
                need{{ overdueCount === 1 ? "s" : "" }} a little attention.
                Let’s get it sorted.
              </div>
              <p v-if="!upBills.length" class="bb-muted-row">
                No active bills.
              </p>
              <ul class="bb-upcoming-list">
                <li
                  v-for="b in upBills.slice(0, 4)"
                  :key="b.id"
                  :class="{ 'bb-overdue-row': b.overdue }"
                >
                  <span
                    class="bb-row-symbol material-symbols-outlined"
                    aria-hidden="true"
                    >{{ b.overdue ? "bolt" : "wifi" }}</span
                  ><span class="bb-row-copy"
                    ><strong>{{ b.name }}</strong
                    ><small :class="{ 'bb-overdue-text': b.overdue }"
                      >{{ b.overdue ? "Overdue" : "Due" }} ·
                      {{ b.nextDueDate.slice(8, 10) }}
                      {{
                        new Date(`${b.nextDueDate}T00:00:00Z`).toLocaleString(
                          "en-GB",
                          { month: "short", timeZone: "UTC" },
                        )
                      }}</small
                    ></span
                  ><strong class="bb-row-amount">{{
                    b.expectedAmountCents
                      ? money(b.expectedAmountCents, b.currency)
                      : "—"
                  }}</strong
                  ><button class="bb-pay-button" @click="toPay = b">
                    Mark as paid
                  </button>
                </li>
              </ul>
              <p class="bb-panel-footnote">Bills are marked as paid by you.</p>
            </article>
            <article class="bb-panel">
              <div class="bb-panel-heading">
                <div>
                  <h2>Upcoming subscriptions</h2>
                  <p>Charged automatically on due date</p>
                </div>
                <NuxtLink to="/subscriptions" class="bb-text-link"
                  >View all</NuxtLink
                >
              </div>
              <p v-if="!upSubs.length" class="bb-muted-row">
                No active subscriptions.
              </p>
              <ul class="bb-upcoming-list">
                <li v-for="s in upSubs.slice(0, 4)" :key="s.id">
                  <span
                    class="bb-row-symbol bb-sub-symbol material-symbols-outlined"
                    aria-hidden="true"
                    >music_note</span
                  ><span class="bb-row-copy"
                    ><strong>{{ s.name }}</strong
                    ><small
                      >Auto-pays
                      {{
                        new Date(`${s.nextDueDate}T00:00:00Z`).toLocaleString(
                          "en-GB",
                          {
                            month: "short",
                            day: "numeric",
                            year: "numeric",
                            timeZone: "UTC",
                          },
                        )
                      }}</small
                    ></span
                  ><strong class="bb-row-amount">{{
                    money(s.amountCents, s.currency)
                  }}</strong>
                </li>
              </ul>
              <p class="bb-panel-footnote">
                Payments are recorded automatically on the due date.
              </p>
            </article>
          </section>

          <section class="bb-lower-grid bb-bottom-grid">
            <article class="bb-panel">
              <div class="bb-panel-heading">
                <div>
                  <h2>Your budget check-in</h2>
                  <p>Room for what matters most.</p>
                </div>
                <NuxtLink to="/budget" class="bb-text-link"
                  >View all ↗</NuxtLink
                >
              </div>
              <p v-if="!limits.length" class="bb-muted-row">
                Set a monthly budget to track category spending.
              </p>
              <ul class="bb-budget-list">
                <li v-for="limit in limits.slice(0, 5)" :key="limit.categoryId">
                  <div>
                    <span>{{ byId(limit.categoryId)?.name ?? "Category" }}</span
                    ><strong
                      >{{
                        money(
                          categoryTotals.find(
                            (c) => c.categoryId === limit.categoryId,
                          )?.cents ?? 0,
                        )
                      }}
                      <small>/ {{ money(limit.limitCents) }}</small></strong
                    >
                  </div>
                  <span class="bb-budget-track"
                    ><i
                      :style="{
                        width: `${Math.min(100, Math.round(((categoryTotals.find((c) => c.categoryId === limit.categoryId)?.cents ?? 0) / limit.limitCents) * 100))}%`,
                      }"
                  /></span>
                </li>
              </ul>
            </article>
            <article class="bb-panel">
              <div class="bb-panel-heading">
                <div>
                  <h2>Recent activity</h2>
                  <p>The little things, all in one place.</p>
                </div>
                <NuxtLink to="/expenses" class="bb-text-link"
                  >View all ↗</NuxtLink
                >
              </div>
              <p v-if="!activity.length" class="bb-muted-row">
                Nothing in this month yet.
              </p>
              <ul class="bb-activity-list">
                <li v-for="a in activity.slice(0, 4)" :key="a.id">
                  <span
                    class="bb-activity-mark"
                    :style="{ background: a.color }"
                    >{{ a.cents > 0 ? "↗" : "↘" }}</span
                  ><span class="bb-row-copy"
                    ><strong>{{ a.title }}</strong
                    ><small
                      >{{ a.sub }} ·
                      {{
                        a.source === "imported"
                          ? "Bank import"
                          : SOURCE[a.source as keyof typeof SOURCE]
                      }}</small
                    ></span
                  ><strong
                    class="bb-row-amount"
                    :class="{ 'bb-income-amount': a.cents > 0 }"
                    >{{ a.cents > 0 ? "+" : "−"
                    }}{{ money(Math.abs(a.cents)) }}</strong
                  >
                </li>
              </ul>
            </article>
          </section>
          <p v-if="plan.billsWithoutEstimate" class="bb-info-note">
            {{ plan.billsWithoutEstimate }} bill{{
              plan.billsWithoutEstimate === 1 ? " has" : "s have"
            }}
            no estimated amount yet.
            <NuxtLink to="/bills">Add an estimate</NuxtLink>.
          </p>
          <p v-if="limitAlerts.length" class="bb-info-note">
            {{ limitAlerts.length }} budget category{{
              limitAlerts.length === 1 ? " is" : "ies are"
            }}
            getting close to its limit.
          </p>
        </template>
      </template>
    </main>

    <ExpenseForm v-if="showAdd" @save="saveExpense" @close="showAdd = false" />
    <MarkPaidDialog
      v-if="toPay"
      :bill="toPay"
      @confirm="confirmPaid"
      @close="toPay = null"
    />
  </div>
</template>
