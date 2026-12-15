import {
  collection, deleteDoc, doc, getDocs, increment, onSnapshot, query, setDoc, updateDoc, where, writeBatch,
  type Firestore, type Unsubscribe,
} from 'firebase/firestore'
import type { DetectedSubscription, Expense, ImportSource, Income, StoredTransaction, Transaction } from '../app/types'
import { categorizeMerchant } from '../utils/categorize'
import { findRecordedPayment } from '../utils/ledgerMatch'
import { convertCents } from '../utils/money'
import { guessIncomeType } from './incomeService'
import { parseBankCsv, type CsvOptions, type CsvParseResult } from '../utils/csvImport'
import { detectSubscriptions } from '../utils/detectSubscriptions'
import { sandboxTransactions } from '../utils/sandboxBank'

export const SANDBOX_BANK_NAME = 'Sandbox Bank (demo)'
/** The text the user agrees to. It is stored with the source, so there is a record of what was accepted. */
export const SANDBOX_CONSENT_TEXT =
  'I allow BillBuddy to read the transactions of my Sandbox Bank account to find subscriptions. ' +
  'BillBuddy only reads transactions, never moves money. I can disconnect at any time and delete everything that was imported.'

export type SourceWithId = ImportSource & { id: string }
type Tx = Transaction & { currency?: string }

const todayIso = () => new Date().toISOString().slice(0, 10)
const sources = (db: Firestore, uid: string) => collection(db, 'users', uid, 'importSources')
const txs = (db: Firestore, uid: string) => collection(db, 'users', uid, 'transactions')
const detected = (db: Firestore, uid: string) => collection(db, 'users', uid, 'detected')
const expensesCol = (db: Firestore, uid: string) => collection(db, 'users', uid, 'expenses')
const incomeCol = (db: Firestore, uid: string) => collection(db, 'users', uid, 'income')

/** Rate for a foreign-currency transaction (RON per unit on its date). Supplied by the app (BNR). */
export type RateLookup = (currency: string, date: string) => Promise<{ rate: number; rateDate: string }>

/** Firestore allows 500 writes per batch. */
async function inBatches<T>(db: Firestore, items: T[], write: (batch: ReturnType<typeof writeBatch>, item: T) => void) {
  for (let i = 0; i < items.length; i += 400) {
    const batch = writeBatch(db)
    items.slice(i, i + 400).forEach((item) => write(batch, item))
    await batch.commit()
  }
}

export function subscribeToSources(db: Firestore, uid: string, onData: (s: SourceWithId[]) => void, onError?: (e: Error) => void): Unsubscribe {
  return onSnapshot(sources(db, uid), (snap) => {
    onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as ImportSource) })).sort((a, b) => b.createdAt.localeCompare(a.createdAt)))
  }, onError)
}

async function createSource(db: Firestore, uid: string, data: Omit<ImportSource, 'createdAt' | 'status' | 'transactionCount'>): Promise<string> {
  const ref = doc(sources(db, uid))
  const source: ImportSource = { ...data, status: 'active', transactionCount: 0, createdAt: new Date().toISOString() }
  await setDoc(ref, source)
  return ref.id
}

export interface LedgerResult {
  added: number
  duplicates: number
  expensesCreated: number
  incomeCreated: number
  matchedExisting: number // charges BillBuddy already recorded as subscription or bill payments
  needRate: number // foreign-currency transactions skipped because no rate was available
}

/**
 * Saves transactions that are not stored yet (the id is stable, so importing the same data twice adds nothing),
 * and turns each new one into an expense (money out) or income (money in) so it counts in the budget.
 * A charge that BillBuddy already recorded as a subscription or bill payment is linked, not counted twice.
 */
export async function importTransactions(
  db: Firestore, uid: string, sourceId: string, importedFrom: StoredTransaction['importedFrom'], list: Tx[],
  getRate?: RateLookup,
): Promise<LedgerResult> {
  const existing = new Set((await getDocs(txs(db, uid))).docs.map((d) => d.id))
  const fresh = list.filter((t, i) => !existing.has(t.externalId) && list.findIndex((x) => x.externalId === t.externalId) === i)
  const result: LedgerResult = { added: fresh.length, duplicates: list.length - fresh.length, expensesCreated: 0, incomeCreated: 0, matchedExisting: 0, needRate: 0 }
  if (!fresh.length) return result

  const recorded = (await getDocs(expensesCol(db, uid))).docs.map((d) => ({ id: d.id, ...(d.data() as Expense) }))
  const alreadyMatched = new Set(
    (await getDocs(txs(db, uid))).docs.map((d) => (d.data() as StoredTransaction).matchedExpenseId).filter((x): x is string => !!x),
  )
  const nowIso = new Date().toISOString()
  const rates = new Map<string, { rate: number; rateDate: string } | null>()
  const rateFor = async (currency: string, date: string) => {
    const key = `${currency}|${date}`
    if (!rates.has(key)) rates.set(key, getRate ? await getRate(currency, date).catch(() => null) : null)
    return rates.get(key)!
  }

  type Write = { tx: StoredTransaction; expense?: Expense; income?: Income }
  const writes: Write[] = []
  for (const t of fresh) {
    const currency = t.currency ?? 'RON'
    const stored: StoredTransaction = { ...t, currency, direction: t.direction ?? 'out', importedFrom, sourceId }
    let money: Pick<Expense, 'amountCents' | 'currency' | 'originalAmountCents' | 'fxRate' | 'fxDate'> = { amountCents: t.amountCents }
    if (currency !== 'RON') {
      const fx = await rateFor(currency, t.date)
      if (!fx) { result.needRate++; writes.push({ tx: stored }); continue }
      money = { amountCents: convertCents(t.amountCents, fx.rate), currency, originalAmountCents: t.amountCents, fxRate: fx.rate, fxDate: fx.rateDate }
    }
    const base = { date: t.date, description: t.rawMerchant, importSourceId: sourceId, transactionId: t.externalId, createdAt: nowIso }

    if (stored.direction === 'in') {
      writes.push({ tx: { ...stored, ledgerAt: nowIso }, income: { ...money, ...base, type: guessIncomeType(`${t.rawMerchant} ${t.details ?? ''}`), source: 'imported' } })
      result.incomeCreated++
      continue
    }
    const match = findRecordedPayment({ ...t, amountCents: money.amountCents }, recorded, alreadyMatched)
    if (match) {
      alreadyMatched.add(match.id)
      writes.push({ tx: { ...stored, ledgerAt: nowIso, matchedExpenseId: match.id } })
      result.matchedExisting++
      continue
    }
    writes.push({ tx: { ...stored, ledgerAt: nowIso }, expense: { ...money, ...base, categoryId: categorizeMerchant(t.rawMerchant), source: 'imported' } })
    result.expensesCreated++
  }

  await inBatches(db, writes, (batch, w) => {
    batch.set(doc(txs(db, uid), w.tx.externalId), w.tx)
    // the ledger id is derived from the transaction, so a retry can never create a second expense
    if (w.expense) batch.set(doc(expensesCol(db, uid), `imp_${w.tx.externalId}`), w.expense)
    if (w.income) batch.set(doc(incomeCol(db, uid), `imp_${w.tx.externalId}`), w.income)
  })
  await updateDoc(doc(sources(db, uid), sourceId), { transactionCount: increment(fresh.length) })
  return result
}

/**
 * Looks at every stored transaction and saves the repeating charges as proposals.
 * A proposal that was dismissed or confirmed before is not proposed again.
 * Old pending proposals that no longer match are removed.
 */
export async function refreshDetections(db: Firestore, uid: string, today: string = todayIso()): Promise<{ proposed: number }> {
  const all = (await getDocs(txs(db, uid))).docs.map((d) => d.data() as StoredTransaction).filter((t) => t.direction !== 'in')
  const found = detectSubscriptions(all, today)
  const current = new Map((await getDocs(detected(db, uid))).docs.map((d) => [d.id, d.data() as DetectedSubscription]))

  const toWrite = found.filter((f) => !['dismissed', 'confirmed'].includes(current.get(f.key)?.status ?? ''))
  const stale = [...current].filter(([id, d]) => d.status === 'pending' && !found.some((f) => f.key === id)).map(([id]) => id)

  await inBatches(db, toWrite, (batch, f) => {
    const data: DetectedSubscription = {
      name: f.name, merchant: f.key, currency: f.currency, lastChargeDate: f.lastChargeDate, occurrences: f.occurrences,
      amountCents: f.amountCents, cycle: f.cycle, nextDueDate: f.nextDueDate, categoryId: f.categoryId,
      confidence: f.confidence, score: f.score, transactionIds: f.transactionIds, status: 'pending', createdAt: new Date().toISOString(),
      ...(f.catalogId ? { catalogId: f.catalogId } : {}),
    }
    batch.set(doc(detected(db, uid), f.key), data)
  })
  await inBatches(db, stale, (batch, id) => batch.delete(doc(detected(db, uid), id)))
  return { proposed: toWrite.length }
}

export interface CsvImportResult extends LedgerResult {
  parse: CsvParseResult
  proposed: number
  sourceId: string | null
}

/** Reads a bank statement. Valid rows are imported, invalid rows are returned so the user can see them. */
export async function importCsv(
  db: Firestore, uid: string, text: string, fileName: string, options: CsvOptions = {}, getRate?: RateLookup,
): Promise<CsvImportResult> {
  const parse = parseBankCsv(text, options)
  const all = [...parse.transactions, ...parse.incoming]
  const empty: LedgerResult = { added: 0, duplicates: 0, expensesCreated: 0, incomeCreated: 0, matchedExisting: 0, needRate: 0 }
  if (!all.length) return { ...empty, parse, proposed: 0, sourceId: null }
  const sourceId = await createSource(db, uid, { type: 'csv', label: fileName })
  const ledger = await importTransactions(db, uid, sourceId, 'csv', all, getRate)
  if (ledger.added === 0) { // nothing new: do not leave an empty source behind
    await deleteDoc(doc(sources(db, uid), sourceId))
    return { ...ledger, parse, proposed: 0, sourceId: null }
  }
  const { proposed } = await refreshDetections(db, uid)
  return { ...ledger, parse, proposed, sourceId }
}

/** Connects the demo bank. Needs the user's explicit consent. */
export async function connectSandboxBank(db: Firestore, uid: string, consent: boolean, today: string = todayIso(), getRate?: RateLookup) {
  if (!consent) throw new Error('You have to agree before a bank account can be connected.')
  const active = (await getDocs(query(sources(db, uid), where('type', '==', 'sandbox'), where('status', '==', 'active')))).size
  if (active) throw new Error('The sandbox bank is already connected.')
  const sourceId = await createSource(db, uid, {
    type: 'sandbox', label: SANDBOX_BANK_NAME, consentGivenAt: new Date().toISOString(), consentText: SANDBOX_CONSENT_TEXT,
  })
  const ledger = await importTransactions(db, uid, sourceId, 'sandbox', sandboxTransactions(today), getRate)
  const { proposed } = await refreshDetections(db, uid, today)
  return { sourceId, ...ledger, proposed }
}

/** Stops using the connection. Imported data stays until the user deletes it. */
export async function disconnectSource(db: Firestore, uid: string, sourceId: string): Promise<void> {
  await updateDoc(doc(sources(db, uid), sourceId), { status: 'disconnected', disconnectedAt: new Date().toISOString() })
}

/**
 * Deletes the source, all its transactions, the expenses and income created from them and the proposals
 * that were based only on them. Subscriptions the user already created from proposals are kept: they are
 * the user's own data, and so are the subscription and bill payments the import was linked to.
 */
export async function deleteImportedData(db: Firestore, uid: string, sourceId: string): Promise<{ transactions: number; proposals: number; expenses: number; income: number }> {
  const ids = (await getDocs(query(txs(db, uid), where('sourceId', '==', sourceId)))).docs.map((d) => d.id)
  const gone = new Set(ids)
  const proposals = (await getDocs(detected(db, uid))).docs.filter((d) => {
    const t = (d.data() as DetectedSubscription).transactionIds
    return t.length > 0 && t.every((id) => gone.has(id))
  })
  const ledgerExpenses = (await getDocs(query(expensesCol(db, uid), where('importSourceId', '==', sourceId)))).docs
  const ledgerIncome = (await getDocs(query(incomeCol(db, uid), where('importSourceId', '==', sourceId)))).docs
  await inBatches(db, [...ledgerExpenses, ...ledgerIncome], (batch, d) => batch.delete(d.ref))
  await inBatches(db, ids, (batch, id) => batch.delete(doc(txs(db, uid), id)))
  await inBatches(db, proposals, (batch, d) => batch.delete(d.ref))
  await deleteDoc(doc(sources(db, uid), sourceId))
  return { transactions: ids.length, proposals: proposals.length, expenses: ledgerExpenses.length, income: ledgerIncome.length }
}
