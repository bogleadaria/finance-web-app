import type { FxDay } from "../app/types/fx";
import { BNR_CURRENT_URL, BNR_YEAR_URL, parseBnrXml } from "./bnr";
import { BASE_CURRENCY, isSupportedCurrency } from "./currencies";

/** Where official BNR days are cached. Implemented with the Admin SDK in Cloud Functions. */
export interface FxStore {
  latestOnOrBefore(date: string): Promise<FxDay | null>;
  getDay(date: string): Promise<FxDay | null>;
  saveDays(days: FxDay[]): Promise<void>;
  /** When the BNR file of a year was last downloaded (ISO timestamp). */
  getYearFetchedAt(year: number): Promise<string | null>;
  setYearFetchedAt(year: number, iso: string): Promise<void>;
}

export interface RateResult {
  rate: number;
  rateDate: string;
}

/** Do not download the same BNR file more than once in this many ms. */
const MIN_REFETCH_MS = 30 * 60 * 1000;

/**
 * Official rate valid on `date`: BNR does not publish on weekends and holidays, so the last
 * published rate on or before the date applies. Cached days are used only when we know that
 * nothing newer could exist for that date; otherwise the year file is downloaded (and cached).
 */
export async function getRateForDate(
  store: FxStore,
  fetchText: (url: string) => Promise<string>,
  currency: string,
  date: string,
  now: Date = new Date(),
): Promise<RateResult> {
  if (currency === BASE_CURRENCY) return { rate: 1, rateDate: date };
  if (!isSupportedCurrency(currency))
    throw new Error(`Unsupported currency: ${currency}`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error("Invalid date");
  const nowIso = now.toISOString();
  if (date > nowIso.slice(0, 10)) date = nowIso.slice(0, 10); // no rates for the future

  const year = Number(date.slice(0, 4));
  const pick = (day: FxDay | null): RateResult | null => {
    const rate = day?.rates[currency];
    return day && rate ? { rate, rateDate: day.date } : null;
  };

  const exact = pick(await store.getDay(date));
  if (exact) return exact;

  // No row for this exact date. It is final only if the year file was downloaded after that day ended.
  const fetchedAt = await store.getYearFetchedAt(year);
  const dayEnded = !!fetchedAt && fetchedAt.slice(0, 10) > date;
  const recentlyFetched =
    !!fetchedAt && now.getTime() - Date.parse(fetchedAt) < MIN_REFETCH_MS;
  if (!dayEnded && !recentlyFetched) {
    const days = parseBnrXml(await fetchText(BNR_YEAR_URL(year)));
    if (!days.length) throw new Error("BNR returned no rates");
    await store.saveDays(days);
    await store.setYearFetchedAt(year, nowIso);
  }

  let found = pick(await store.latestOnOrBefore(date));
  // Early January: the last published day may belong to the previous year
  if (!found && date.slice(5) < "01-10") {
    const prev = year - 1;
    const prevFetched = await store.getYearFetchedAt(prev);
    if (!prevFetched) {
      const days = parseBnrXml(await fetchText(BNR_YEAR_URL(prev)));
      if (days.length) {
        await store.saveDays(days);
        await store.setYearFetchedAt(prev, nowIso);
      }
    }
    found = pick(await store.latestOnOrBefore(date));
  }
  if (!found)
    throw new Error(`No BNR rate available for ${currency} on ${date}`);
  return found;
}

/** Used by the daily job to make sure today's rates are stored as soon as BNR publishes them. */
export async function refreshToday(
  store: FxStore,
  fetchText: (url: string) => Promise<string>,
): Promise<void> {
  const days = parseBnrXml(await fetchText(BNR_CURRENT_URL));
  if (days.length) await store.saveDays(days);
}
