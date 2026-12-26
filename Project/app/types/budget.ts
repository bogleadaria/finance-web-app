import type { Cents, DocId } from "./common";
/** users/{uid}/budgets/{categoryId}: a recurring monthly limit for one category, in RON. */
export interface Budget {
  categoryId: DocId;
  limitCents: Cents;
}
