import type { Firestore, DocumentReference } from "firebase-admin/firestore";
import type {
  Bill,
  EmailLog,
  Notification,
  Subscription,
  UserProfile,
} from "../app/types";
import type { EmailContent } from "./emailTemplates";
import { reminderEmail, welcomeEmail } from "./emailTemplates";
import type { Mailer } from "./mailer";
import {
  dueReminders,
  MAX_REMINDER_DAYS,
  notificationId,
  reminderHorizon,
  type ReminderItem,
} from "./reminders";
import { toIsoDate } from "./recurrence";

/** Sends one email and stores it in users/{uid}/emails. A provider error is stored too, then rethrown. */
async function deliver(
  db: Firestore,
  uid: string,
  kind: EmailLog["kind"],
  to: string,
  content: EmailContent,
  mailer: Mailer,
): Promise<string> {
  const ref = db.collection(`users/${uid}/emails`).doc();
  const base = { kind, to, ...content, createdAt: new Date().toISOString() };
  try {
    const r = await mailer.send({ to, ...content });
    const log: EmailLog = {
      ...base,
      status: r.status,
      provider: r.provider,
      ...(r.providerId ? { providerId: r.providerId } : {}),
    };
    await ref.set(log);
    return ref.id;
  } catch (e) {
    const log: EmailLog = {
      ...base,
      status: "failed",
      provider: mailer.provider ?? "outbox",
      error: String((e as Error).message ?? e).slice(0, 300),
    };
    await ref.set(log);
    throw e;
  }
}

/**
 * Welcome email for a new user. Firestore triggers can run more than once, so the profile is claimed
 * in a transaction first (welcomeEmailSentAt). If sending fails, the claim is removed so a retry can send it.
 */
export async function sendWelcomeEmail(
  db: Firestore,
  uid: string,
  mailer: Mailer,
  appUrl: string,
): Promise<"sent" | "skipped"> {
  const ref = db.doc(`users/${uid}`);
  const profile = await db.runTransaction(async (tx) => {
    const p = (await tx.get(ref)).data() as UserProfile | undefined;
    if (!p?.email || p.welcomeEmailSentAt) return null;
    tx.update(ref, { welcomeEmailSentAt: new Date().toISOString() });
    return p;
  });
  if (!profile) return "skipped";
  try {
    await deliver(
      db,
      uid,
      "welcome",
      profile.email,
      welcomeEmail(profile.displayName, appUrl),
      mailer,
    );
    return "sent";
  } catch (e) {
    const { FieldValue } = await import("firebase-admin/firestore");
    await ref.update({ welcomeEmailSentAt: FieldValue.delete() });
    throw e;
  }
}

export interface ReminderRunResult {
  usersEmailed: number;
  itemsReminded: number;
  usersSkippedDisabled: number;
  failures: { uid: string; error: string }[];
}

/**
 * Daily reminders. For every user with reminders on: the bills and subscriptions due within their chosen
 * number of days (and overdue bills) that were never reminded for that due date go into ONE email.
 * Each item is claimed in users/{uid}/notifications with a fixed id before sending, so no reminder is ever
 * sent twice, even if the job runs twice at the same time. A failed email releases its claims.
 */
export async function sendDueReminders(
  db: Firestore,
  mailer: Mailer,
  appUrl: string,
  now: Date = new Date(),
): Promise<ReminderRunResult> {
  const today = toIsoDate(now);
  const widest = reminderHorizon(today, MAX_REMINDER_DAYS);
  const result: ReminderRunResult = {
    usersEmailed: 0,
    itemsReminded: 0,
    usersSkippedDisabled: 0,
    failures: [],
  };

  // One query per kind over all users, only one inequality, so no composite index is needed
  const [billSnap, subSnap] = await Promise.all([
    db.collectionGroup("bills").where("nextDueDate", "<=", widest).get(),
    db
      .collectionGroup("subscriptions")
      .where("nextDueDate", "<=", widest)
      .get(),
  ]);
  const byUser = new Map<
    string,
    {
      bills: (Bill & { id: string })[];
      subs: (Subscription & { id: string })[];
    }
  >();
  const entry = (uid: string) =>
    byUser.get(uid) ?? byUser.set(uid, { bills: [], subs: [] }).get(uid)!;
  for (const d of billSnap.docs)
    entry(d.ref.parent.parent!.id).bills.push({
      id: d.id,
      ...(d.data() as Bill),
    });
  for (const d of subSnap.docs)
    entry(d.ref.parent.parent!.id).subs.push({
      id: d.id,
      ...(d.data() as Subscription),
    });

  for (const [uid, { bills, subs }] of byUser) {
    try {
      const profile = (await db.doc(`users/${uid}`).get()).data() as
        | UserProfile
        | undefined;
      if (!profile?.email) continue;
      if (profile.emailReminders === false) {
        result.usersSkippedDisabled++;
        continue;
      }
      const items = dueReminders(
        bills,
        subs,
        today,
        profile.reminderDaysBefore,
      );
      if (!items.length) continue;

      const claimed: { item: ReminderItem; ref: DocumentReference }[] = [];
      for (const item of items) {
        const ref = db.doc(
          `users/${uid}/notifications/${notificationId(item)}`,
        );
        const n: Notification = {
          type: item.type,
          refId: item.refId,
          dueDate: item.dueDate,
          sentAt: now.toISOString(),
        };
        try {
          await ref.create(n); // fails if this reminder was already sent
          claimed.push({ item, ref });
        } catch (e) {
          if ((e as { code?: number }).code !== 6) throw e; // 6 = ALREADY_EXISTS
        }
      }
      if (!claimed.length) continue;

      try {
        const emailId = await deliver(
          db,
          uid,
          "reminder",
          profile.email,
          reminderEmail(
            profile.displayName,
            claimed.map((c) => c.item),
            today,
            appUrl,
          ),
          mailer,
        );
        await Promise.all(claimed.map((c) => c.ref.update({ emailId })));
        result.usersEmailed++;
        result.itemsReminded += claimed.length;
      } catch (e) {
        await Promise.all(claimed.map((c) => c.ref.delete())); // try again on the next run
        throw e;
      }
    } catch (e) {
      result.failures.push({ uid, error: String((e as Error).message ?? e) });
    }
  }
  return result;
}

/**
 * Welcome emails without a Cloud Function trigger (free plan): the scheduled job sends them to profiles created
 * in the last few days that have not received one. Older accounts are never emailed, so switching to this job
 * does not send a "welcome" to people who registered long ago.
 */
export async function sendPendingWelcomeEmails(
  db: Firestore,
  mailer: Mailer,
  appUrl: string,
  now: Date = new Date(),
  withinDays = 7,
): Promise<{ sent: number; failures: { uid: string; error: string }[] }> {
  const since = new Date(now.getTime() - withinDays * 864e5).toISOString();
  const snap = await db
    .collection("users")
    .where("createdAt", ">=", since)
    .get();
  const out = { sent: 0, failures: [] as { uid: string; error: string }[] };
  for (const d of snap.docs) {
    if ((d.data() as UserProfile).welcomeEmailSentAt) continue;
    try {
      if ((await sendWelcomeEmail(db, d.id, mailer, appUrl)) === "sent")
        out.sent++;
    } catch (e) {
      out.failures.push({
        uid: d.id,
        error: String((e as Error).message ?? e),
      });
    }
  }
  return out;
}
