import { describe, it, expect } from 'vitest'
import { initializeApp } from 'firebase/app'
import { getAuth, connectAuthEmulator } from 'firebase/auth'
import { getFirestore, connectFirestoreEmulator, getDocs, collection, doc, getDoc, setDoc } from 'firebase/firestore'
import type { Expense, Income } from '../app/types'
import { register } from './authService'
import { importCsv, deleteImportedData } from './importService'
import { createIncome, deleteIncome, subscribeToIncome, type IncomeWithId } from './incomeService'
import { deleteExpense } from './expenseService'

const app = initializeApp({ apiKey: 'demo-key', projectId: process.env.GCLOUD_PROJECT ?? 'demo-app' }, 'ledger')
const auth = getAuth(app)
const db = getFirestore(app)
connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
connectFirestoreEmulator(db, '127.0.0.1', 8080)
const newUser = () => register(auth, db, `l${Date.now()}${Math.random().toString(36).slice(2, 6)}@test.dev`, 'secret123')
const all = async <T>(uid: string, name: string) => (await getDocs(collection(db, 'users', uid, name))).docs.map((d) => ({ id: d.id, ...(d.data() as T) }))

// Shaped like a real ING Romania export
const ING = [
  'Titular cont: DL George Bot,,,,,,',
  'Data,,,Detalii tranzactie,,Debit,Credit',
  '15 decembrie 2026,,,"Cumparare POS\nNumar card:**** 2617\nTranzactie la:PROFI  TIMISOARA ( RO TIMISOARA\nNumar autorizare:005612",,"8,84",',
  '15 decembrie 2026,,,"Cumparare POS\nNumar card:**** 2617\nTranzactie la:KFC TIMISOARA CENTRU C3  RO  TIMISOARA\nNumar autorizare:011563",,"21,00",',
  '11 decembrie 2026,,,Incasare,,,"30,00"',
  '10 decembrie 2026,,,"Incasare\nOrdonator: ACME SRL\nDetalii: SALARIU NOIEMBRIE",,,"4.500,00"',
  '20 noiembrie 2026,,,"Cumparare POS\nTranzactie la:EMAG.RO ( RO BUCURESTI",,"199,99",',
  '5 noiembrie 2026,,,"Debitare cont\nBeneficiar: NETFLIX.COM",,"49,99",',
  'Data,,,Detalii tranzactie,,Debit,Credit',
  '2 noiembrie 2026,,,"Cumparare POS\nTranzactie la:FOREIGN SHOP ( DE BERLIN",,"10,00",',
].join('\n')

describe('import feeds the budget (emulator)', () => {
  it('turns spending into categorized expenses and money in into income', async () => {
    const u = await newUser()
    const r = await importCsv(db, u.uid, ING, 'Tranzactii.csv')
    expect(r).toMatchObject({ added: 7, expensesCreated: 5, incomeCreated: 2, matchedExisting: 0 })
    expect(r.parse.invalidRows).toEqual([])

    const expenses = await all<Expense>(u.uid, 'expenses')
    const byName = Object.fromEntries(expenses.map((e) => [e.description, e]))
    expect(byName['PROFI TIMISOARA']).toMatchObject({ amountCents: 884, date: '2026-12-15', categoryId: 'food', source: 'imported', importSourceId: r.sourceId })
    expect(byName['KFC TIMISOARA CENTRU C3 RO TIMISOARA']).toMatchObject({ amountCents: 2100, categoryId: 'food' })
    expect(byName['EMAG.RO']).toMatchObject({ categoryId: 'shopping' })
    expect(byName['NETFLIX.COM']).toMatchObject({ categoryId: 'entertainment' })

    const income = await all<Income>(u.uid, 'income')
    expect(income.map((i) => [i.date, i.amountCents, i.type]).sort()).toEqual([['2026-12-10', 450000, 'salary'], ['2026-12-11', 3000, 'other']])
    expect(income.every((i) => i.source === 'imported')).toBe(true)
  })

  it('importing the same statement again creates nothing new', async () => {
    const u = await newUser()
    await importCsv(db, u.uid, ING, 'a.csv')
    const again = await importCsv(db, u.uid, ING, 'b.csv')
    expect(again).toMatchObject({ added: 0, duplicates: 7, expensesCreated: 0, incomeCreated: 0 })
    expect((await all(u.uid, 'expenses')).length).toBe(5)
    expect((await all(u.uid, 'income')).length).toBe(2)
  })

  it('links a bank charge to a subscription payment BillBuddy already recorded, instead of counting it twice', async () => {
    const u = await newUser()
    // the automatic payment created by BillBuddy on the due date
    await setDoc(doc(db, 'users', u.uid, 'expenses', 'sub_net_2026-11-04'), {
      amountCents: 4999, date: '2026-11-04', categoryId: 'entertainment', description: 'Netflix', source: 'subscription', subscriptionId: 'net', createdAt: '',
    })
    const r = await importCsv(db, u.uid, ING, 'x.csv')
    expect(r.matchedExisting).toBe(1)
    expect(r.expensesCreated).toBe(4)
    const netflix = (await all<Expense>(u.uid, 'expenses')).filter((e) => /netflix/i.test(e.description ?? ''))
    expect(netflix).toHaveLength(1)
    expect(netflix[0]!.source).toBe('subscription')
  })

  it('a deleted imported expense does not come back on the next import', async () => {
    const u = await newUser()
    await importCsv(db, u.uid, ING, 'a.csv')
    const kfc = (await all<Expense>(u.uid, 'expenses')).find((e) => e.description?.startsWith('KFC'))!
    await deleteExpense(db, u.uid, kfc.id)
    await importCsv(db, u.uid, ING, 'b.csv')
    expect((await all<Expense>(u.uid, 'expenses')).some((e) => e.description?.startsWith('KFC'))).toBe(false)
  })

  it('converts a foreign-currency import with the rate of its day, and keeps it if no rate is available', async () => {
    const u = await newUser()
    const eur = 'Date,Description,Amount,Currency\n2026-11-02,SPOTIFY,-10.00,EUR\n2026-11-03,ZARA,-20.00,EUR'
    const r = await importCsv(db, u.uid, eur, 'eur.csv', {}, async (cur, date) => {
      if (date === '2026-11-03') throw new Error('BNR down')
      return { rate: 4.9765, rateDate: date }
    })
    expect(r).toMatchObject({ added: 2, expensesCreated: 1, needRate: 1 })
    const [e] = await all<Expense>(u.uid, 'expenses')
    expect(e).toMatchObject({ amountCents: 4977, currency: 'EUR', originalAmountCents: 1000, fxRate: 4.9765 })
  })

  it('delete imported data removes its expenses and income, but not linked payments or manual entries', async () => {
    const u = await newUser()
    await setDoc(doc(db, 'users', u.uid, 'expenses', 'sub_net_2026-11-04'), {
      amountCents: 4999, date: '2026-11-04', categoryId: 'entertainment', description: 'Netflix', source: 'subscription', createdAt: '',
    })
    const manualIncome = await createIncome(db, u.uid, { amountCents: 10000, date: '2026-12-01', type: 'other', description: 'Gift' })
    const r = await importCsv(db, u.uid, ING, 'x.csv')
    const d = await deleteImportedData(db, u.uid, r.sourceId!)
    expect(d).toMatchObject({ expenses: 4, income: 2 })
    expect((await all(u.uid, 'expenses')).map((e) => e.id)).toEqual(['sub_net_2026-11-04'])
    expect((await all(u.uid, 'income')).map((e) => e.id)).toEqual([manualIncome])
  })

  it('manual income: create, list in real time, delete, and owner-only access', async () => {
    const u = await newUser()
    let list: IncomeWithId[] = []
    const stop = subscribeToIncome(db, u.uid, (l) => { list = l })
    const id = await createIncome(db, u.uid, { amountCents: 120000, date: '2026-12-05', type: 'salary', description: 'Part-time job' })
    await expect.poll(() => list.length).toBe(1)
    expect(list[0]).toMatchObject({ source: 'manual', type: 'salary', amountCents: 120000 })
    await expect(createIncome(db, u.uid, { amountCents: 0, date: '2026-12-05', type: 'other' })).rejects.toThrow(/greater than 0/)
    await deleteIncome(db, u.uid, id)
    await expect.poll(() => list.length).toBe(0)
    stop()
    await newUser()
    await expect(getDoc(doc(db, 'users', u.uid, 'income', 'x'))).rejects.toMatchObject({ code: 'permission-denied' })
  })
})
