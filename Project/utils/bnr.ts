import type { FxDay } from '../app/types/fx'

export const BNR_YEAR_URL = (year: number) => `https://curs.bnr.ro/files/xml/years/nbrfxrates${year}.xml`
export const BNR_CURRENT_URL = 'https://curs.bnr.ro/nbrfxrates.xml'

/**
 * Parses a BNR file (daily or yearly) into one entry per published day.
 * Rates are RON per 1 unit: BNR quotes some currencies per 100 (`multiplier="100"`), which we divide out.
 */
export function parseBnrXml(xml: string): FxDay[] {
  const days: FxDay[] = []
  const cubeRe = /<Cube\s+date="(\d{4}-\d{2}-\d{2})"\s*>([\s\S]*?)<\/Cube>/g
  const rateRe = /<Rate\s+currency="([A-Z]{3})"(?:\s+multiplier="(\d+)")?\s*>\s*([0-9.]+)\s*<\/Rate>/g
  for (const cube of xml.matchAll(cubeRe)) {
    const rates: Record<string, number> = {}
    for (const r of (cube[2] ?? '').matchAll(rateRe)) {
      const multiplier = Number(r[2] ?? 1)
      // BNR gives 4 decimals. Work in integers so dividing by the multiplier adds no float noise.
      const scaled = Math.round(Number(r[3]) * 10_000) * (1_000_000 / 10_000)
      rates[r[1]!] = Math.round(scaled / multiplier) / 1_000_000
    }
    if (Object.keys(rates).length) days.push({ date: cube[1]!, source: 'BNR', rates })
  }
  return days
}
