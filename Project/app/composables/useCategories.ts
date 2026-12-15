import * as svc from '~~/services/categoryService'
import type { CategoryInput, CategoryView } from '~~/services/categoryService'

/** Default plus custom categories, real time. */
export function useCategories() {
  const { $db } = useNuxtApp()
  const { user } = useAuth()
  const custom = useState<CategoryView[]>('categories-custom', () => [])
  const error = ref('')

  let stop: (() => void) | undefined
  watch(
    () => user.value?.uid,
    (uid) => {
      stop?.()
      if (!uid) { custom.value = []; return }
      stop = svc.subscribeToCategories($db, uid, (l) => { custom.value = l }, (e) => { error.value = e.message })
    },
    { immediate: true },
  )
  onScopeDispose(() => stop?.())

  const categories = computed(() => svc.mergeCategories(custom.value))
  const uid = () => { if (!user.value) throw new Error('Not logged in'); return user.value.uid }
  const names = (exceptId?: string) => categories.value.filter((c) => c.id !== exceptId).map((c) => c.name)
  return {
    categories, error,
    byId: (id: string) => categories.value.find((c) => c.id === id),
    create: (i: CategoryInput) => svc.createCategory($db, uid(), i, names()),
    update: (id: string, i: CategoryInput) => svc.updateCategory($db, uid(), id, i, names(id)),
    remove: (id: string) => svc.deleteCategory($db, uid(), id),
  }
}
