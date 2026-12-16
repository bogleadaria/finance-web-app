import { BNR_YEAR_URL, parseBnrXml } from './bnr'
import type { FxStore } from './fxRates'

/** BNR files of the current year (all days so far) and, once, of the previous year (early January needs it). */
export async function syncBnrRates(
  store: FxStore, fetchText: (url: string) => Promise<string>, now: Date = new Date(),
): Promise<{ days: number; years: number[] }> {
  const year = now.getUTCFullYear()
  const years = [year]
  if (!(await store.getYearFetchedAt(year - 1))) years.unshift(year - 1)
  let days = 0
  for (const y of years) {
    const parsed = parseBnrXml(await fetchText(BNR_YEAR_URL(y)))
    if (!parsed.length) throw new Error(`BNR returned no rates for ${y}`)
    await store.saveDays(parsed)
    await store.setYearFetchedAt(y, now.toISOString())
    days += parsed.length
  }
  return { days, years }
}

/** The hour (0-23) in Bucharest. Emails go out in the morning, not in the middle of the night. */
export function bucharestHour(now: Date): number {
  return Number(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hour12: false, timeZone: 'Europe/Bucharest' }).format(now)) % 24
}
