import type { Cents, Cycle, DocId, IsoDate, IsoDateTime } from "./common";

export type Confidence = "high" | "medium" | "low";
export type DetectedStatus = "pending" | "confirmed" | "dismissed";

/** users/{uid}/detected/{id}. Confirmed items always become subscriptions, never bills. */
export interface DetectedSubscription {
  name: string; // shown to the user
  merchant: string; // merchant key (also the document id)
  currency?: string; // defaults to RON
  lastChargeDate: IsoDate;
  occurrences: number;
  catalogId?: DocId;
  amountCents: Cents;
  cycle: Cycle;
  nextDueDate: IsoDate; // always rolled forward to today or later
  categoryId?: DocId;
  confidence: Confidence;
  score: number; // 0..1
  transactionIds: string[];
  status: DetectedStatus;
  mergedIntoId?: DocId; // existing subscription, when merged
  subscriptionId?: DocId; // subscription created when confirmed
  createdAt: IsoDateTime;
}
