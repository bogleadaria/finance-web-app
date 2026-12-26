import { describe, it, expect, beforeEach } from "vitest";
import { initializeApp, getApps } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import {
  sendDueReminders,
  sendPendingWelcomeEmails,
  sendWelcomeEmail,
} from "./notifyJobs";
import type { Mailer, OutgoingEmail } from "./mailer";

const app =
  getApps()[0] ??
  initializeApp({ projectId: process.env.GCLOUD_PROJECT ?? "demo-app" });
const db = getFirestore(app);
const NOW = new Date("2026-11-10T06:00:00Z");
const APP = "http://localhost:3000";

function fakeMailer(fail = false) {
  const sent: OutgoingEmail[] = [];
  const mailer: Mailer = {
    async send(e) {
      if (fail) throw new Error("provider down");
      sent.push(e);
      return {
        provider: "resend",
        status: "sent",
        providerId: `id${sent.length}`,
      };
    },
  };
  return { mailer, sent };
}

async function user(uid: string, profile: object = {}) {
  await db
    .doc(`users/${uid}`)
    .set({
      email: `${uid}@test.dev`,
      displayName: "Geo",
      currency: "RON",
      reminderDaysBefore: 3,
      emailReminders: true,
      createdAt: "",
      ...profile,
    });
}
const addBill = (uid: string, id: string, data: object = {}) =>
  db.doc(`users/${uid}/bills/${id}`).set({
    name: "Rent",
    cycle: "monthly",
    nextDueDate: "2026-11-12",
    categoryId: "housing",
    status: "active",
    createdAt: "",
    expectedAmountCents: 150000,
    ...data,
  });
const addSub = (uid: string, id: string, data: object = {}) =>
  db.doc(`users/${uid}/subscriptions/${id}`).set({
    name: "Netflix",
    amountCents: 4999,
    cycle: "monthly",
    nextDueDate: "2026-11-11",
    categoryId: "entertainment",
    status: "active",
    source: "manual",
    createdAt: "",
    ...data,
  });
const mine = (sent: OutgoingEmail[], uid: string) =>
  sent.filter((e) => e.to === `${uid}@test.dev`);

describe("welcome email (emulator)", () => {
  let uid: string;
  beforeEach(() => {
    uid = `w${Math.random().toString(36).slice(2)}`;
  });

  it("is sent once and logged, even if the trigger runs twice", async () => {
    await user(uid);
    const { mailer, sent } = fakeMailer();
    expect(await sendWelcomeEmail(db, uid, mailer, APP)).toBe("sent");
    expect(await sendWelcomeEmail(db, uid, mailer, APP)).toBe("skipped");
    expect(mine(sent, uid)).toHaveLength(1);
    expect(mine(sent, uid)[0]!.subject).toBe("Welcome to BillBuddy");
    const logs = (await db.collection(`users/${uid}/emails`).get()).docs.map(
      (d) => d.data(),
    );
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({
      kind: "welcome",
      status: "sent",
      providerId: "id1",
    });
  });

  it("can be retried after the provider failed", async () => {
    await user(uid);
    await expect(
      sendWelcomeEmail(db, uid, fakeMailer(true).mailer, APP),
    ).rejects.toThrow("provider down");
    expect(
      (await db.doc(`users/${uid}`).get()).data()!.welcomeEmailSentAt,
    ).toBeUndefined();
    const { mailer, sent } = fakeMailer();
    expect(await sendWelcomeEmail(db, uid, mailer, APP)).toBe("sent");
    expect(mine(sent, uid)).toHaveLength(1);
    const statuses = (await db.collection(`users/${uid}/emails`).get()).docs
      .map((d) => d.data().status)
      .sort();
    expect(statuses).toEqual(["failed", "sent"]);
  });
});

describe("daily reminders (emulator)", () => {
  let uid: string;
  beforeEach(() => {
    uid = `r${Math.random().toString(36).slice(2)}`;
  });

  it("sends one email with everything due soon and logs each reminder", async () => {
    await user(uid);
    await addBill(uid, "rent");
    await addBill(uid, "phone", { name: "Phone", nextDueDate: "2026-11-05" }); // overdue
    await addSub(uid, "netflix");
    await addBill(uid, "far", { nextDueDate: "2026-11-25" }); // too far
    const { mailer, sent } = fakeMailer();
    await sendDueReminders(db, mailer, APP, NOW);
    const emails = mine(sent, uid);
    expect(emails).toHaveLength(1);
    expect(emails[0]!.text).toMatch(/Phone[\s\S]*Rent[\s\S]*Netflix/);
    expect(emails[0]!.text).not.toContain("2026-11-25");
    const ids = (await db.collection(`users/${uid}/notifications`).get()).docs
      .map((d) => d.id)
      .sort();
    expect(ids).toEqual([
      "bill_phone_2026-11-05",
      "bill_rent_2026-11-12",
      "subscription_netflix_2026-11-11",
    ]);
  });

  it("never reminds twice for the same due date, but does for the next one", async () => {
    await user(uid);
    await addBill(uid, "rent");
    const { mailer, sent } = fakeMailer();
    await sendDueReminders(db, mailer, APP, NOW);
    await sendDueReminders(db, mailer, APP, new Date("2026-11-11T06:00:00Z"));
    expect(mine(sent, uid)).toHaveLength(1);
    // paid: the due date moves one month, and that new date is reminded when it gets close
    await db
      .doc(`users/${uid}/bills/rent`)
      .update({ nextDueDate: "2026-12-12" });
    await sendDueReminders(db, mailer, APP, new Date("2026-12-10T06:00:00Z"));
    expect(mine(sent, uid)).toHaveLength(2);
  });

  it("two runs at the same time still send only one email", async () => {
    await user(uid);
    await addBill(uid, "rent");
    const { mailer, sent } = fakeMailer();
    await Promise.all([
      sendDueReminders(db, mailer, APP, NOW),
      sendDueReminders(db, mailer, APP, NOW),
    ]);
    expect(mine(sent, uid)).toHaveLength(1);
  });

  it("respects disabled reminders and the chosen number of days", async () => {
    const off = `${uid}off`;
    await user(off, { emailReminders: false });
    await addBill(off, "rent");
    await user(uid, { reminderDaysBefore: 1 });
    await addBill(uid, "rent"); // in 2 days: too early for this user
    await addSub(uid, "netflix"); // tomorrow: ok
    const { mailer, sent } = fakeMailer();
    const r = await sendDueReminders(db, mailer, APP, NOW);
    expect(mine(sent, off)).toHaveLength(0);
    expect(r.usersSkippedDisabled).toBeGreaterThanOrEqual(1);
    expect(mine(sent, uid)[0]!.subject).toBe("Netflix is due tomorrow");
  });

  it("does not remind about cancelled items or subscription dates in the past", async () => {
    await user(uid);
    await addBill(uid, "old", { status: "cancelled" });
    await addSub(uid, "past", { nextDueDate: "2026-11-09" });
    const { mailer, sent } = fakeMailer();
    await sendDueReminders(db, mailer, APP, NOW);
    expect(mine(sent, uid)).toHaveLength(0);
  });

  it("a failed email is retried on the next run instead of being lost", async () => {
    await user(uid);
    await addBill(uid, "rent");
    const r = await sendDueReminders(db, fakeMailer(true).mailer, APP, NOW);
    expect(r.failures.some((f) => f.uid === uid)).toBe(true);
    expect((await db.collection(`users/${uid}/notifications`).get()).size).toBe(
      0,
    );
    const { mailer, sent } = fakeMailer();
    await sendDueReminders(db, mailer, APP, NOW);
    expect(mine(sent, uid)).toHaveLength(1);
  });
});

describe("pending welcome emails (the scheduled job, emulator)", () => {
  it("emails recent profiles once, and never old accounts", async () => {
    const id = Math.random().toString(36).slice(2);
    const fresh = `new${id}`,
      old = `old${id}`,
      done = `done${id}`;
    await user(fresh, { createdAt: "2026-11-09T10:00:00.000Z" });
    await user(old, { createdAt: "2026-01-01T10:00:00.000Z" });
    await user(done, {
      createdAt: "2026-11-09T10:00:00.000Z",
      welcomeEmailSentAt: "2026-11-09T10:01:00.000Z",
    });
    const { mailer, sent } = fakeMailer();
    const r1 = await sendPendingWelcomeEmails(db, mailer, APP, NOW);
    const r2 = await sendPendingWelcomeEmails(db, mailer, APP, NOW);
    expect(r1.failures).toEqual([]);
    expect(mine(sent, fresh)).toHaveLength(1);
    expect(mine(sent, old)).toHaveLength(0);
    expect(mine(sent, done)).toHaveLength(0);
    expect(r2.sent).toBe(0); // a second run sends nothing
  });

  it("reports a failed email and sends it on the next run", async () => {
    const uid = `fail${Math.random().toString(36).slice(2)}`;
    await user(uid, { createdAt: "2026-11-09T10:00:00.000Z" });
    const r = await sendPendingWelcomeEmails(
      db,
      fakeMailer(true).mailer,
      APP,
      NOW,
    );
    expect(r.failures.some((f) => f.uid === uid)).toBe(true);
    const { mailer, sent } = fakeMailer();
    await sendPendingWelcomeEmails(db, mailer, APP, NOW);
    expect(mine(sent, uid)).toHaveLength(1);
  });
});
