import { describe, it, expect } from 'vitest'
import { categorizeMerchant } from './categorize'
import { DEFAULT_CATEGORY_IDS } from './defaultCategories'

describe('categorizeMerchant', () => {
  it('sorts common Romanian merchants', () => {
    expect(categorizeMerchant('PROFI TIMISOARA')).toBe('food')
    expect(categorizeMerchant('KFC TIMISOARA CENTRU C3 RO TIMISOARA')).toBe('food')
    expect(categorizeMerchant('KAUFLAND 1234 CLUJ')).toBe('food')
    expect(categorizeMerchant('MEGA IMAGE 0012')).toBe('food')
    expect(categorizeMerchant('BOLT.EU/R/2512')).toBe('transport')
    expect(categorizeMerchant('PETROM 123 TIMISOARA')).toBe('transport')
    expect(categorizeMerchant('FARMACIA CATENA 22')).toBe('health')
    expect(categorizeMerchant('ENEL ENERGIE MUNTENIA')).toBe('utilities')
    expect(categorizeMerchant('EMAG.RO')).toBe('shopping')
    expect(categorizeMerchant('CINEMA CITY IULIUS')).toBe('entertainment')
    expect(categorizeMerchant('ALLIANZ TIRIAC ASIGURARI')).toBe('insurance')
    expect(categorizeMerchant('CARTURESTI VERONA')).toBe('education')
  })
  it('uses the subscription catalog for known services', () => {
    expect(categorizeMerchant('NETFLIX.COM')).toBe('entertainment')
    expect(categorizeMerchant('PLATA POS DIGI ROMANIA')).toBe('utilities')
  })
  it('falls back to other, and only returns known categories', () => {
    expect(categorizeMerchant('SC XYZ ABC SRL')).toBe('other')
    expect(categorizeMerchant('')).toBe('other')
    for (const m of ['PROFI', 'BOLT', 'EMAG', 'random']) expect(DEFAULT_CATEGORY_IDS).toContain(categorizeMerchant(m))
  })
  it('does not match a keyword inside an unrelated word', () => {
    expect(categorizeMerchant('BARBERSHOP')).toBe('other') // "BAR" must not make it food
  })
})
