import type { Cents, DocId, IsoDate, IsoDateTime } from "./common";

export type ExpenseSource = "manual" | "bill" | "subscription" | "imported";

/** users/{uid}/expenses/{id} */
export interface Expense {
  amountCents: Cents;
  date: IsoDate;
  categoryId: DocId;
  description?: string;
  receiptUrl?: string;
  /**
   * Foreign-currency expenses: `amountCents` is ALWAYS the RON amount (budget and dashboard use it).
   * The original amount, currency and the BNR rate used are kept so the conversion can be audited.
   */
  currency?: string;
  originalAmountCents?: Cents;
  fxRate?: number; // RON per 1 unit of `currency`
  fxDate?: IsoDate; // date of the BNR rate used
  source: ExpenseSource;
  billId?: DocId; // set when source = 'bill'
  subscriptionId?: DocId; // set when source = 'subscription'
  importSourceId?: DocId; // set when source = 'imported': which import created it
  transactionId?: DocId; // set when source = 'imported': the bank transaction
  createdAt: IsoDateTime;
}
