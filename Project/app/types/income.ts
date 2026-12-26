import type { Cents, DocId, IsoDate, IsoDateTime } from "./common";
/** users/{uid}/income/{id}. `amountCents` is always RON, like expenses. */
export interface Income {
  amountCents: Cents;
  date: IsoDate;
  description?: string;
  type: "salary" | "other";
  source: "manual" | "imported";
  currency?: string;
  originalAmountCents?: Cents;
  fxRate?: number;
  fxDate?: IsoDate;
  importSourceId?: DocId;
  transactionId?: DocId;
  createdAt: IsoDateTime;
}
