import type { IsoDateTime } from "./common";
/** users/{uid}/importSources/{id}: where imported transactions came from. */
export interface ImportSource {
  type: "csv" | "sandbox";
  label: string; // file name or bank name
  status: "active" | "disconnected";
  consentGivenAt?: IsoDateTime; // required for bank connections
  consentText?: string; // the exact text the user agreed to
  transactionCount: number;
  createdAt: IsoDateTime;
  disconnectedAt?: IsoDateTime;
}
