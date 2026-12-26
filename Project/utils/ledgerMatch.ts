import type { Expense } from "../app/types/expense";
import type { Transaction } from "../app/types/transaction";
import { matchCatalog, normalizeMerchant } from "./merchantCatalog";

const dayNumber = (d: string) => Math.round(Date.parse(d) / 864e5);
/** The bank often books a card payment one to three days after the subscription or bill date. */
const MAX_DAYS_APART = 4;

/**
 * Finds a subscription or bill payment BillBuddy already recorded for this bank charge, so the same money
 * is not counted twice. Matched on similar date, the same RON amount (within 2%, for card currency fees)
 * and the same service name.
 */
export function findRecordedPayment<E extends Expense & { id: string }>(
  t: Transaction & { currency?: string },
  expenses: E[],
  alreadyMatched: Set<string>,
): E | undefined {
  if ((t.currency ?? "RON") !== "RON") return undefined; // only RON bank charges can be compared to RON expenses
  const catalog = matchCatalog(t.rawMerchant)?.id;
  const name = normalizeMerchant(t.rawMerchant);
  return expenses.find((e) => {
    if (
      alreadyMatched.has(e.id) ||
      (e.source !== "subscription" && e.source !== "bill")
    )
      return false;
    if (Math.abs(dayNumber(e.date) - dayNumber(t.date)) > MAX_DAYS_APART)
      return false;
    if (
      Math.abs(e.amountCents - t.amountCents) >
      Math.max(1, Math.round(e.amountCents * 0.02))
    )
      return false;
    const desc = normalizeMerchant(e.description ?? "");
    if (!desc) return false;
    if (catalog && matchCatalog(e.description ?? "")?.id === catalog)
      return true;
    return desc === name || name.includes(desc) || desc.includes(name);
  });
}
