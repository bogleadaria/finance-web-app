import type { IsoDateTime } from "./common";

/** users/{uid} */
export interface UserProfile {
  email: string;
  displayName?: string;
  currency: string; // base currency, always "RON" for now
  monthlyBudgetCents?: number; // total monthly budget, in RON
  reminderDaysBefore: number; // 0 = on the day
  emailReminders: boolean;
  createdAt: IsoDateTime;
  welcomeEmailSentAt?: IsoDateTime; // set by Cloud Functions, so the welcome email is sent once
}
