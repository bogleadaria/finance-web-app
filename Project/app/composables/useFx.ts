import { httpsCallable } from 'firebase/functions'
import type { FxQuote } from '~~/utils/money'
import { BASE_CURRENCY } from '~~/utils/currencies'
import { readStoredRate } from '~~/services/fxClient'

/**
 * Official BNR rates (RON per 1 unit on a date), always from Firestore.
 * In production a scheduled job (GitHub Actions, free) stores them: browsers cannot call BNR (no CORS).
 * In local development only, if the rate is not stored yet, the emulated Cloud Function fetches and stores it.
 */
export function useFx() {
  const { $db, $functions } = useNuxtApp()
  const config = useRuntimeConfig().public
  const cache = useState<Record<string, FxQuote>>('fx-cache', () => ({}))

  async function getRate(currency: string, date: string): Promise<FxQuote> {
    if (currency === BASE_CURRENCY) return { rate: 1, rateDate: date }
    const key = `${currency}|${date}`
    const hit = cache.value[key]
    if (hit) return hit
    let quote: FxQuote
    try {
      quote = await readStoredRate($db, currency, date)
    } catch (stored) {
      if (!config.useEmulator) {
        const denied = (stored as { code?: string }).code === 'permission-denied'
        throw new Error(denied
          ? 'The database refused to read the exchange rates. The security rules are probably not deployed yet: run "npm run deploy".'
          : (stored as Error).message)
      }
      try {
        quote = (await httpsCallable<{ currency: string; date: string }, FxQuote>($functions, 'getRate')({ currency, date })).data
      } catch {
        throw new Error(`Could not get the BNR exchange rate for ${currency}. Check your connection and try again.`)
      }
    }
    cache.value[key] = quote
    return quote
  }
  return { getRate }
}
