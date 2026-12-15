import { describe, it, expect } from 'vitest'
import { validateCategory, mergeCategories } from './categoryService'

const ok = { name: 'Pets', color: '#22c55e', icon: '🐶' }

describe('validateCategory', () => {
  it('accepts a valid category', () => expect(validateCategory(ok)).toEqual([]))
  it('rejects empty name, bad color, missing icon', () => {
    expect(validateCategory({ ...ok, name: ' ' })).toContain('Name is required.')
    expect(validateCategory({ ...ok, color: 'green' })).toContain('Choose a color.')
    expect(validateCategory({ ...ok, icon: '' })).toContain('Choose an icon.')
  })
  it('rejects duplicate names ignoring case', () => {
    expect(validateCategory({ ...ok, name: 'food' }, ['Food'])).toContain('A category with this name already exists.')
  })
})

describe('mergeCategories', () => {
  it('puts defaults first, then custom sorted by name', () => {
    const m = mergeCategories([
      { id: 'b', name: 'Zoo', color: '#000000', icon: 'x', isDefault: false, createdAt: '' },
      { id: 'a', name: 'Art', color: '#000000', icon: 'x', isDefault: false, createdAt: '' },
    ])
    expect(m[0]!.isDefault).toBe(true)
    expect(m.slice(-2).map((c) => c.name)).toEqual(['Art', 'Zoo'])
  })
})
