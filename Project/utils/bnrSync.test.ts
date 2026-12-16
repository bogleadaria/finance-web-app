import { describe, it, expect, vi } from 'vitest'
import { bucharestHour, syncBnrRates } from './bnrSync'
import type { FxStore } from './fxRates'
import type { FxDay } from '../app/types'

const xml = (dates: string[]) => `<DataSet><Body>${dates.map((d) => `<Cube date="${d}"><Rate currency="EUR">5.3000</Rate><Rate currency="HUF" multiplier="100">1.4500</Rate></Cube>`).join('')}</Body></DataSet>`
function store() {
  const days = new Map<string, FxDay>(); const years = new Map<number, string>()
  const s: FxStore = {
    getDay: async (d) => days.get(d) ?? null,
    latestOnOrBefore: async (d) => [...days.values()].filter((x) => x.date <= d).sort((a, b) => b.date.localeCompare(a.date))[0] ?? null,
    saveDays: async (l) => { l.forEach((x) => days.set(x.date, x)) },
    getYearFetchedAt: async (y) => years.get(y) ?? null,
    setYearFetchedAt: async (y, iso) => { years.set(y, iso) },
  }
  return { s, days, years }
}
const NOW = new Date('2026-12-15T10:00:00Z')

describe('syncBnrRates', () => {
  it('stores every day of the current year and, the first time, the previous year', async () => {
    const { s, days, years } = store()
    const fetchText = vi.fn(async (url: string) => (url.includes('2026') ? xml(['2026-12-14', '2026-12-15']) : xml(['2025-12-31'])))
    expect(await syncBnrRates(s, fetchText, NOW)).toEqual({ days: 3, years: [2025, 2026] })
    expect([...days.keys()].sort()).toEqual(['2025-12-31', '2026-12-14', '2026-12-15'])
    expect(days.get('2026-12-15')!.rates.HUF).toBe(0.0145)
    expect(years.get(2026)).toBe(NOW.toISOString())
  })
  it('only the current year on later runs', async () => {
    const { s } = store()
    const fetchText = vi.fn(async (url: string) => xml(url.includes('2026') ? ['2026-12-15'] : ['2025-12-31']))
    await syncBnrRates(s, fetchText, NOW)
    fetchText.mockClear()
    expect((await syncBnrRates(s, fetchText, NOW)).years).toEqual([2026])
    expect(fetchText).toHaveBeenCalledTimes(1)
  })
  it('fails loudly when BNR answers with something that is not a rates file', async () => {
    await expect(syncBnrRates(store().s, async () => '<html>blocked</html>', NOW)).rejects.toThrow(/no rates/)
  })
})

describe('bucharestHour', () => {
  it('follows winter and summer time', () => {
    expect(bucharestHour(new Date('2026-12-15T05:00:00Z'))).toBe(7) // UTC+2
    expect(bucharestHour(new Date('2026-07-15T05:00:00Z'))).toBe(8) // UTC+3
    expect(bucharestHour(new Date('2026-12-15T22:30:00Z'))).toBe(0)
  })
})
