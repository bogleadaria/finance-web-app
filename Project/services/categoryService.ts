import {
  addDoc, collection, deleteDoc, doc, getDocs, limit, onSnapshot, query, updateDoc, where,
  type Firestore, type Unsubscribe,
} from 'firebase/firestore'
import type { Category } from '../app/types'
import { DEFAULT_CATEGORIES } from '../utils/defaultCategories'

export interface CategoryInput { name: string; color: string; icon: string }
export interface CategoryView extends Category { id: string }

const col = (db: Firestore, uid: string) => collection(db, 'users', uid, 'categories')

export function validateCategory(input: CategoryInput, existingNames: string[] = []): string[] {
  const errors: string[] = []
  const name = input.name?.trim()
  if (!name) errors.push('Name is required.')
  else if (name.length > 30) errors.push('Name must have at most 30 characters.')
  else if (existingNames.some((n) => n.toLowerCase() === name.toLowerCase())) errors.push('A category with this name already exists.')
  if (!/^#[0-9a-fA-F]{6}$/.test(input.color ?? '')) errors.push('Choose a color.')
  if (!input.icon) errors.push('Choose an icon.')
  return errors
}

/** Built-in categories first, then the user's own, sorted by name. */
export function mergeCategories(custom: CategoryView[]): CategoryView[] {
  const defaults: CategoryView[] = DEFAULT_CATEGORIES.map((c) => ({
    id: c.id, name: c.name, color: c.color, icon: c.icon, isDefault: true, createdAt: '',
  }))
  return [...defaults, ...[...custom].sort((a, b) => a.name.localeCompare(b.name))]
}

export async function createCategory(db: Firestore, uid: string, input: CategoryInput, existingNames: string[]): Promise<string> {
  const errors = validateCategory(input, existingNames)
  if (errors.length) throw new Error(errors.join(' '))
  const ref = await addDoc(col(db, uid), {
    name: input.name.trim(), color: input.color, icon: input.icon, isDefault: false, createdAt: new Date().toISOString(),
  })
  return ref.id
}

export async function updateCategory(db: Firestore, uid: string, id: string, input: CategoryInput, otherNames: string[]): Promise<void> {
  const errors = validateCategory(input, otherNames)
  if (errors.length) throw new Error(errors.join(' '))
  await updateDoc(doc(col(db, uid), id), { name: input.name.trim(), color: input.color, icon: input.icon })
}

/** A category that is still used by an expense, subscription or bill cannot be deleted. */
export async function deleteCategory(db: Firestore, uid: string, id: string): Promise<void> {
  for (const name of ['expenses', 'subscriptions', 'bills']) {
    const used = await getDocs(query(collection(db, 'users', uid, name), where('categoryId', '==', id), limit(1)))
    if (!used.empty) throw new Error(`This category is used by your ${name}. Move them to another category first.`)
  }
  await deleteDoc(doc(col(db, uid), id))
}

export function subscribeToCategories(
  db: Firestore, uid: string,
  onData: (custom: CategoryView[]) => void,
  onError?: (e: Error) => void,
): Unsubscribe {
  return onSnapshot(
    col(db, uid),
    (snap) => onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Category) }))),
    onError,
  )
}
