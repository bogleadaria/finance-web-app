import { httpsCallable } from 'firebase/functions'
import type { FxQuote } from '~~/utils/money'
import { BASE_CURRENCY } from '~~/utils/currencies'

/** Official BNR rates. The Cloud Function fetches and caches them, the browser cannot call BNR directly. */
export function useFx() {
  const { $functions } = useNuxtApp()
  const cache = useState<Record<string, FxQuote>>('fx-cache', () => ({}))

  /** Rate valid on `date` (RON per 1 unit). Throws a readable error when it cannot be obtained. */
  async function getRate(currency: string, date: string): Promise<FxQuote> {
    if (currency === BASE_CURRENCY) return { rate: 1, rateDate: date }
    const key = `${currency}|${date}`
    const hit = cache.value[key]
    if (hit) return hit
    try {
      const res = await httpsCallable<{ currency: string; date: string }, FxQuote>($functions, 'getRate')({ currency, date })
      cache.value[key] = res.data
      return res.data
    } catch {
      throw new Error(`Could not get the BNR exchange rate for ${currency}. Check your connection and try again.`)
    }
  }
  return { getRate }
}
