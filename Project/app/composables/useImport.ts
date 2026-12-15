import * as importSvc from '~~/services/importService'
import type { SourceWithId } from '~~/services/importService'
import * as detectedSvc from '~~/services/detectedService'
import type { DetectedWithId } from '~~/services/detectedService'
import type { SubscriptionInput } from '~~/services/subscriptionService'
import type { CsvOptions } from '~~/utils/csvImport'

/** Import sources, detected proposals and every action on them, in real time. */
export function useImport() {
  const { $db } = useNuxtApp()
  const { user } = useAuth()
  const sources = useState<SourceWithId[]>('import-sources', () => [])
  const detected = useState<DetectedWithId[]>('import-detected', () => [])
  const loading = useState('import-loading', () => true)
  const error = ref('')

  const stops: (() => void)[] = []
  watch(
    () => user.value?.uid,
    (uid) => {
      stops.splice(0).forEach((s) => s())
      if (!uid) { sources.value = []; detected.value = []; return }
      loading.value = true
      const onError = (e: Error) => { error.value = e.message; loading.value = false }
      stops.push(
        importSvc.subscribeToSources($db, uid, (l) => { sources.value = l }, onError),
        detectedSvc.subscribeToDetected($db, uid, (l) => { detected.value = l; loading.value = false }, onError),
      )
    },
    { immediate: true },
  )
  onScopeDispose(() => stops.splice(0).forEach((s) => s()))

  const { getRate } = useFx()
  const uid = () => { if (!user.value) throw new Error('Not logged in'); return user.value.uid }
  const pending = computed(() => detected.value.filter((d) => d.status === 'pending'))
  return {
    sources, detected, pending, loading, error,
    importCsv: (text: string, fileName: string, options?: CsvOptions) => importSvc.importCsv($db, uid(), text, fileName, options, getRate),
    connectSandbox: (consent: boolean) => importSvc.connectSandboxBank($db, uid(), consent, undefined, getRate),
    disconnect: (id: string) => importSvc.disconnectSource($db, uid(), id),
    deleteData: (id: string) => importSvc.deleteImportedData($db, uid(), id),
    confirm: (id: string, input?: SubscriptionInput) => detectedSvc.confirmDetected($db, uid(), id, input),
    dismiss: (id: string) => detectedSvc.dismissDetected($db, uid(), id),
    merge: (id: string, subscriptionId: string) => detectedSvc.mergeDetected($db, uid(), id, subscriptionId),
    confirmAll: () => detectedSvc.confirmAll($db, uid(), detected.value),
  }
}
