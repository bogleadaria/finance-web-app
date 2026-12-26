import type { Confidence } from "../app/types/detected";
import type { Cycle } from "../app/types/common";
import type { Transaction } from "../app/types/transaction";
import { matchCatalog, normalizeMerchant } from "./merchantCatalog";
import { getNextDueDate } from "./recurrence";

export type DetectableTransaction = Transaction & { currency?: string };

export interface Detection {
  /** Stable id of the merchant + currency, used as the document id so a dismissal is remembered. */
  key: string;
  name: string;
  catalogId?: string;
  categoryId?: string;
  amountCents: number; // latest charge
  currency: string;
  cycle: Cycle;
  lastChargeDate: string;
  nextDueDate: string; // always today or later
  occurrences: number;
  transactionIds: string[];
  score: number; // 0..1
  confidence: Confidence;
}

const dayNumber = (d: string) => Math.round(Date.parse(d) / 864e5);
const median = (n: number[]) => {
  const s = [...n].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
};

/** Typical gap in days and the tolerance that still counts as "on time" (banks book on weekends, months differ). */
const CYCLES: { cycle: Cycle; min: number; max: number; minCharges: number }[] =
  [
    { cycle: "weekly", min: 6, max: 8, minCharges: 3 },
    { cycle: "monthly", min: 26, max: 35, minCharges: 3 },
    { cycle: "yearly", min: 350, max: 380, minCharges: 2 },
  ];
/** A subscription whose last charge is older than this many days is probably cancelled, so it is not proposed. */
const STALE_AFTER_DAYS: Record<Cycle, number> = {
  weekly: 21,
  monthly: 75,
  yearly: 450,
};

const titleCase = (s: string) =>
  s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());

/**
 * Finds repeating charges. A group is proposed when:
 * - the charges have a similar amount (a price rise is tolerated for known services),
 * - the gaps between them are about 7, 30 or 365 days (at least 3 charges, 2 for yearly),
 * - the latest charge is recent enough that the subscription is probably still running.
 * The next due date is rolled forward so it is never in the past.
 */
export function detectSubscriptions(
  transactions: DetectableTransaction[],
  today: string,
): Detection[] {
  const groups = new Map<
    string,
    {
      catalog?: ReturnType<typeof matchCatalog>;
      name: string;
      currency: string;
      items: DetectableTransaction[];
    }
  >();

  for (const t of transactions) {
    if (t.amountCents <= 0) continue;
    const catalog = matchCatalog(t.rawMerchant);
    const norm = normalizeMerchant(t.rawMerchant);
    const base = catalog
      ? catalog.id
      : norm.split(" ").slice(0, 2).join("-").toLowerCase();
    if (!base) continue;
    const currency = t.currency ?? "RON";
    const key = `${base}_${currency}`;
    const g = groups.get(key) ?? {
      catalog,
      name: catalog?.name ?? titleCase(norm.split(" ").slice(0, 2).join(" ")),
      currency,
      items: [],
    };
    g.items.push(t);
    groups.set(key, g);
  }

  const out: Detection[] = [];
  for (const [key, g] of groups) {
    const sorted = [...g.items].sort((a, b) => a.date.localeCompare(b.date));
    // keep the charges close to the typical amount; the rest (one-off purchases at the same shop) are ignored
    const mid = median(sorted.map((t) => t.amountCents));
    const tolerance = g.catalog ? 0.25 : 0.1;
    const kept = sorted.filter(
      (t) => Math.abs(t.amountCents - mid) <= mid * tolerance,
    );
    if (kept.length < 2) continue;

    const gaps = kept
      .slice(1)
      .map((t, i) => dayNumber(t.date) - dayNumber(kept[i]!.date));
    const typical = median(gaps);
    const rule = CYCLES.find((c) => typical >= c.min && typical <= c.max);
    if (!rule || kept.length < rule.minCharges) continue;
    const onTime =
      gaps.filter((d) => d >= rule.min && d <= rule.max).length / gaps.length;
    if (onTime < 0.75) continue;

    const last = kept[kept.length - 1]!;
    if (dayNumber(today) - dayNumber(last.date) > STALE_AFTER_DAYS[rule.cycle])
      continue;

    let next = getNextDueDate(last.date, rule.cycle);
    for (let i = 0; i < 200 && next < today; i++)
      next = getNextDueDate(next, rule.cycle);

    const sameAmount = kept.every((t) => t.amountCents === kept[0]!.amountCents)
      ? 1
      : 0.6;
    const countFactor = Math.min(
      1,
      kept.length / (rule.cycle === "yearly" ? 3 : 6),
    );
    // Only known services can reach "high". An unknown merchant that repeats (rent, a club) needs a human to decide.
    const raw =
      0.45 * onTime +
      0.15 * sameAmount +
      0.25 * (g.catalog ? 1 : 0) +
      0.15 * countFactor;
    const score =
      Math.round((g.catalog ? raw : Math.min(raw, 0.74)) * 100) / 100;
    if (score < 0.4) continue;

    out.push({
      key,
      name: g.name,
      catalogId: g.catalog?.id,
      categoryId: g.catalog?.defaultCategoryId ?? "other",
      amountCents: last.amountCents,
      currency: g.currency,
      cycle: rule.cycle,
      lastChargeDate: last.date,
      nextDueDate: next,
      occurrences: kept.length,
      transactionIds: kept.map((t) => t.externalId),
      score,
      confidence: score >= 0.75 ? "high" : score >= 0.55 ? "medium" : "low",
    });
  }
  return out.sort((a, b) => b.score - a.score || b.amountCents - a.amountCents);
}
