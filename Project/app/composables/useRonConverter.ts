import { convertCents } from '~~/utils/money'
import { BASE_CURRENCY } from '~~/utils/currencies'

/**
 * Converts amounts to RON with today's BNR rate, for estimates (dashboard totals, list hints).
 * Real payments never use this: they are converted once, with the rate of their own date, and stored.
 */
export function useRonConverter(currencies: Ref<(string | undefined)[]>) {
  const { getRate } = useFx()
  const today = new Date().toISOString().slice(0, 10)
  const rates = ref<Record<string, number>>({})
  const failed = ref(false)
  const reason = ref('') // why the first rate could not be loaded, shown next to the warning

  const needed = computed(() => [...new Set(currencies.value.filter((c): c is string => !!c && c !== BASE_CURRENCY))].sort())
  watch(needed, async (list) => {
    for (const c of list) {
      if (rates.value[c]) continue
      try { rates.value[c] = (await getRate(c, today)).rate } catch (e) { failed.value = true; reason.value ||= (e as Error).message }
    }
  }, { immediate: true })

  const pending = computed(() => needed.value.some((c) => !rates.value[c]) && !failed.value)
  /** 0 until the rate has arrived, so a total never shows a wrongly unconverted amount. */
  const toRon = (cents: number, currency: string | undefined): number => {
    if (!currency || currency === BASE_CURRENCY) return cents
    const rate = rates.value[currency]
    return rate ? convertCents(cents, rate) : 0
  }
  return { toRon, pending, failed, reason, rates }
}
