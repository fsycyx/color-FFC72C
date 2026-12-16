// @vitest-environment jsdom

import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import { useHealthStore } from './health'

const STORAGE_KEY = 'foodlens-health-v1'

describe('health store schema validation and profile persistence', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })

  it('replaces non-numeric or out-of-range values instead of trusting them', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      today: { water: 'abc', sleep: -3, activity: '9999', mood: 42, hunger: 99 },
    }))

    const store = useHealthStore()

    expect(store.today.water).toBe(1250)
    expect(store.today.sleep).toBe(0)
    expect(store.today.activity).toBe(600)
    expect(store.today.mood).toBe('平稳')
    expect(store.today.hunger).toBe(5)
    // 数值字段必须是数字，避免后续 addWater 出现字符串拼接。
    store.addWater(200)
    expect(store.today.water).toBe(1450)
  })

  it('persists profile and label entries, and restores them after reload', async () => {
    const store = useHealthStore()
    store.updateProfile({ name: '邹同学', budget: 18, allergens: ['蛋'] })
    store.addLabelEntry({ name: '麦片', servings: 1.5, servingGrams: 40, energyKj: 1008, protein: 7.8, fat: 7.2, carbs: 38.4, sodium: 129 })
    await nextTick()

    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}')
    expect(saved.profile.budget).toBe(18)
    expect(saved.profile.allergens).toEqual(['蛋'])
    expect(saved.labelEntries).toHaveLength(1)

    setActivePinia(createPinia())
    const restored = useHealthStore()
    expect(restored.profile.name).toBe('邹同学')
    expect(restored.labelEntries[0].servings).toBe(1.5)
  })

  it('drops a persisted plan that is missing required fields', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ selectedPlan: { id: 'broken', title: '残缺方案' } }))
    const store = useHealthStore()
    expect(store.selectedPlan).toBeNull()
  })
})
