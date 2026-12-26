import type { DocId, IsoDate, IsoDateTime } from "./common";

/** users/{uid}/notifications/{id}. Id = `${type}_${refId}_${dueDate}` to prevent duplicate emails. */
export interface Notification {
  type: "bill" | "subscription";
  refId: DocId; // bill or subscription id
  dueDate: IsoDate;
  sentAt: IsoDateTime;
  emailId?: DocId; // users/{uid}/emails/{id}
}

/** users/{uid}/emails/{id}: every email BillBuddy sent (or put in the outbox) for the user. Written only by Cloud Functions. */
export interface EmailLog {
  kind: "welcome" | "reminder";
  to: string;
  subject: string;
  text: string;
  html: string;
  /** 'sent' = delivered to the provider, 'outbox' = no provider configured (development), 'failed' = provider error. */
  status: "sent" | "outbox" | "failed";
  provider: "resend" | "gmail" | "outbox";
  providerId?: string;
  error?: string;
  createdAt: IsoDateTime;
}
