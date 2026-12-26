<script setup lang="ts">
import type { EmailWithId } from "~~/services/profileService";

const { profile, emails, error, save } = useProfile();
const config = useRuntimeConfig().public;

const form = reactive({
  displayName: "",
  emailReminders: true,
  reminderDaysBefore: 3,
});
watch(
  profile,
  (p) => {
    if (!p) return;
    Object.assign(form, {
      displayName: p.displayName ?? "",
      emailReminders: p.emailReminders !== false,
      reminderDaysBefore: p.reminderDaysBefore ?? 3,
    });
  },
  { immediate: true },
);

const DAY_OPTIONS = [0, 1, 2, 3, 5, 7, 14];
const message = ref("");
const formError = ref("");
const busy = ref(false);
const open = ref<EmailWithId | null>(null);
const jobMsg = ref("");

async function submit() {
  formError.value = "";
  message.value = "";
  busy.value = true;
  try {
    await save({ ...form });
    message.value = "Settings saved.";
  } catch (e) {
    formError.value = (e as Error).message;
  } finally {
    busy.value = false;
  }
}

// Emulator only: the emulator does not run schedules, so the daily job is started by hand
async function runDailyJob() {
  jobMsg.value = "Running...";
  try {
    const r = await $fetch<{
      autoPay: { paymentsCreated: number };
      reminders: { usersEmailed: number; itemsReminded: number };
    }>("http://127.0.0.1:5001/demo-finance/us-central1/runDailyJobsNow");
    jobMsg.value = `${r.autoPay.paymentsCreated} subscription payment(s), ${r.reminders.itemsReminded} reminder(s) in ${r.reminders.usersEmailed} email(s).`;
  } catch {
    jobMsg.value = "Could not reach the functions emulator.";
  }
}

const STATUS = {
  sent: { label: "Sent", cls: "bg-green-500/15 text-green-300" },
  outbox: { label: "Outbox (not sent)", cls: "bg-white/10 text-white/70" },
  failed: { label: "Failed", cls: "bg-red-500/15 text-red-300" },
} as const;
const when = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
</script>
<template>
  <div>
    <AppNav />
    <main class="mx-auto max-w-2xl space-y-6 p-6">
      <h1 class="text-2xl font-semibold">Settings</h1>
      <p v-if="error || formError" class="text-sm text-red-400" role="alert">
        {{ error || formError }}
      </p>
      <p v-if="message" class="text-sm text-green-400" role="status">
        {{ message }}
      </p>

      <form
        class="space-y-4 rounded-xl border border-white/10 bg-white/5 p-5"
        @submit.prevent="submit"
      >
        <h2 class="font-medium">Profile</h2>
        <label class="block text-sm"
          >Name
          <input
            v-model="form.displayName"
            maxlength="60"
            class="mt-1 w-full rounded bg-white/10 px-3 py-2"
          />
        </label>
        <p class="text-sm text-white/60">Email: {{ profile?.email }}</p>

        <h2 class="border-t border-white/10 pt-4 font-medium">
          Email reminders
        </h2>
        <label class="flex items-center gap-2 text-sm">
          <input v-model="form.emailReminders" type="checkbox" /> Email me
          before a bill or subscription is due
        </label>
        <label
          class="block text-sm"
          :class="{ 'opacity-50': !form.emailReminders }"
          >How early
          <select
            v-model.number="form.reminderDaysBefore"
            :disabled="!form.emailReminders"
            class="mt-1 block rounded bg-white/10 px-3 py-2"
          >
            <option v-for="d in DAY_OPTIONS" :key="d" :value="d">
              {{
                d === 0
                  ? "On the day"
                  : d === 1
                    ? "1 day before"
                    : `${d} days before`
              }}
            </option>
          </select>
        </label>
        <p class="text-xs text-white/50">
          You get at most one email a day, and never twice for the same payment.
          Overdue bills are included once.
        </p>
        <button
          :disabled="busy"
          class="rounded bg-blue-600 px-4 py-2 font-medium disabled:opacity-50"
        >
          Save
        </button>
      </form>

      <section
        class="space-y-3 rounded-xl border border-white/10 bg-white/5 p-5"
        aria-label="Email history"
      >
        <h2 class="font-medium">Emails we sent you</h2>
        <p v-if="!emails.length" class="text-sm text-white/60">
          No emails yet.
        </p>
        <ul class="divide-y divide-white/10">
          <li
            v-for="e in emails"
            :key="e.id"
            class="flex items-center justify-between gap-3 py-2 text-sm"
          >
            <div>
              <p class="font-medium">{{ e.subject }}</p>
              <p class="text-xs text-white/60">
                {{ when(e.createdAt) }} ·
                {{ e.kind === "welcome" ? "Welcome" : "Reminder" }} · to
                {{ e.to }}
              </p>
              <p v-if="e.error" class="text-xs text-red-400">{{ e.error }}</p>
            </div>
            <div class="flex shrink-0 items-center gap-2">
              <span
                class="rounded-full px-2 py-0.5 text-xs"
                :class="STATUS[e.status].cls"
                >{{ STATUS[e.status].label }}</span
              >
              <button class="text-xs underline text-white/70" @click="open = e">
                View
              </button>
            </div>
          </li>
        </ul>
        <p
          v-if="emails.some((e) => e.status === 'outbox')"
          class="text-xs text-white/50"
        >
          "Outbox" means no email provider is set up, so the email was only
          saved here. Add a Resend API key to functions/.env.local to really
          send it.
        </p>
      </section>

      <div
        v-if="config.useEmulator"
        class="rounded border border-dashed border-yellow-500/50 p-3 text-sm text-yellow-300"
      >
        Dev tool: the daily job (automatic subscription payments, then
        reminders) does not run on its own in the emulator.
        <button class="ml-2 underline" @click="runDailyJob">
          Run daily job now
        </button>
        <span class="ml-2">{{ jobMsg }}</span>
      </div>
    </main>

    <div
      v-if="open"
      class="fixed inset-0 z-10 flex items-center justify-center bg-black/60 p-4"
      @click.self="open = null"
    >
      <div
        class="flex max-h-[85vh] w-full max-w-2xl flex-col gap-3 rounded-xl border border-white/10 bg-neutral-900 p-4"
      >
        <div class="flex items-center justify-between">
          <p class="font-medium">{{ open.subject }}</p>
          <button
            class="rounded border border-white/20 px-3 py-1 text-sm"
            @click="open = null"
          >
            Close
          </button>
        </div>
        <!-- sandbox with no permissions: the HTML is our own template, but it is shown without scripts or same-origin access -->
        <iframe
          :srcdoc="open.html"
          sandbox=""
          title="Email preview"
          class="h-[65vh] w-full rounded bg-white"
        />
      </div>
    </div>
  </div>
</template>
