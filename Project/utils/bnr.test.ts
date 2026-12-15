import { describe, it, expect } from 'vitest'
import { parseBnrXml } from './bnr'

const XML = `<?xml version="1.0" encoding="utf-8"?>
<DataSet xmlns="http://www.bnr.ro/xsd"><Body><Subject>Reference rates</Subject><OrigCurrency>RON</OrigCurrency>
<Cube date="2026-12-14"><Rate currency="EUR">5.3400</Rate><Rate currency="HUF" multiplier="100">1.4500</Rate></Cube>
<Cube date="2026-12-15"><Rate currency="EUR">5.3452</Rate><Rate currency="USD">4.9751</Rate><Rate currency="HUF" multiplier="100">1.4529</Rate><Rate currency="IDR" multiplier="100">0.0270</Rate></Cube>
</Body></DataSet>`

describe('parseBnrXml', () => {
  const days = parseBnrXml(XML)
  it('returns one entry per day', () => {
    expect(days.map((d) => d.date)).toEqual(['2026-12-14', '2026-12-15'])
    expect(days[0]!.source).toBe('BNR')
  })
  it('reads rates as RON per 1 unit', () => {
    expect(days[1]!.rates.EUR).toBe(5.3452)
    expect(days[1]!.rates.USD).toBe(4.9751)
  })
  it('divides the multiplier out exactly (HUF is quoted per 100)', () => {
    expect(days[1]!.rates.HUF).toBe(0.014529)
    expect(days[1]!.rates.IDR).toBe(0.00027)
  })
  it('returns nothing for unrelated content (e.g. an HTML error page)', () => {
    expect(parseBnrXml('<html><body>oops</body></html>')).toEqual([])
  })
})
