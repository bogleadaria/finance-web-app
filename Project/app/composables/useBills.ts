import * as svc from '~~/services/billService'
import type { BillInput, BillWithId } from '~~/services/billService'

/** Real-time list of the logged-in user's bills plus the actions on them. */
export function useBills() {
  const { $db } = useNuxtApp()
  const { user } = useAuth()
  const bills = useState<BillWithId[]>('bills', () => [])
  const loading = useState('bills-loading', () => true)
  const error = ref('')

  let stop: (() => void) | undefined
  watch(
    () => user.value?.uid,
    (uid) => {
      stop?.()
      if (!uid) { bills.value = []; return }
      loading.value = true
      stop = svc.subscribeToBills(
        $db, uid,
        (list) => { bills.value = list; loading.value = false },
        (e) => { error.value = e.message; loading.value = false },
      )
    },
    { immediate: true },
  )
  onScopeDispose(() => stop?.())

  const uid = () => { if (!user.value) throw new Error('Not logged in'); return user.value.uid }
  return {
    bills, loading, error,
    create: (i: BillInput) => svc.createBill($db, uid(), i),
    update: (id: string, i: BillInput) => svc.updateBill($db, uid(), id, i),
    cancel: (id: string) => svc.cancelBill($db, uid(), id),
    reactivate: (id: string) => svc.reactivateBill($db, uid(), id),
    remove: (id: string) => svc.deleteBill($db, uid(), id),
    markAsPaid: (id: string, cents: number, date: string) => svc.markBillAsPaid($db, uid(), id, cents, date),
    validate: svc.validateBill,
  }
}
