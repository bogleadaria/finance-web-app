import type { Cycle, IsoDate } from "../app/types/common";

const pad = (n: number) => String(n).padStart(2, "0");
const daysInMonth = (y: number, m: number) =>
  new Date(Date.UTC(y, m, 0)).getUTCDate(); // m is 1-12

/** Next due date after `date`. Monthly/yearly clamp to month end (Jan 31 -> Feb 28). */
export function getNextDueDate(date: IsoDate, cycle: Cycle): IsoDate {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  if (cycle === "weekly") {
    return new Date(Date.UTC(y, m - 1, d + 7)).toISOString().slice(0, 10);
  }
  const months = cycle === "monthly" ? 1 : 12;
  const total = y * 12 + (m - 1) + months;
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  return `${ny}-${pad(nm)}-${pad(Math.min(d, daysInMonth(ny, nm)))}`;
}

/** Cost per month, in cents, used by the dashboard. */
export function normalizeToMonthly(sub: {
  amountCents: number;
  cycle: Cycle;
}): number {
  switch (sub.cycle) {
    case "weekly":
      return Math.round((sub.amountCents * 52) / 12);
    case "monthly":
      return sub.amountCents;
    case "yearly":
      return Math.round(sub.amountCents / 12);
  }
}

/** Today as "YYYY-MM-DD" in UTC. */
export const toIsoDate = (d: Date): IsoDate => d.toISOString().slice(0, 10);
