import { afterEach, describe, expect, it, vi } from 'vitest'
import { askHealthAssistant, buildPlans, parseMealConstraints } from './mockApi'
import type { MenuItem } from '../types'

afterEach(() => {
  vi.useRealTimers()
})

async function finish<T>(pending: Promise<T>) {
  await vi.runAllTimersAsync()
  return pending
}

const menu: MenuItem[] = [
  { id: 1, name: '糙米饭', price: 3, calories: [180, 230], protein: 4, vegetable: 0, allergens: [], confidence: 0.98 },
  { id: 2, name: '清蒸鸡腿', price: 10, calories: [210, 290], protein: 26, vegetable: 0, allergens: ['大豆'], confidence: 0.94 },
  { id: 3, name: '蒜蓉西兰花', price: 6, calories: [70, 120], protein: 4, vegetable: 160, allergens: [], confidence: 0.88 },
  { id: 4, name: '番茄炒蛋', price: 7, calories: [180, 260], protein: 11, vegetable: 90, allergens: ['蛋'], confidence: 0.96 },
]

describe('meat plan constraints are computed, not hard-coded', () => {
  it('recomputes prices from the confirmed menu', async () => {
    vi.useFakeTimers()
    const regular = await finish(buildPlans(menu, '预算 25 元'))
    const edited = await finish(buildPlans(menu.map((item) => (item.name === '清蒸鸡腿' ? { ...item, price: 20 } : item)), '预算 25 元'))

    const priceFromItems = (plan: { items: string[]; price: number }) =>
      plan.items.reduce((sum, name) => {
        const found = menu.find((item) => item.name === name)
        return sum + (found?.price ?? 0)
      }, 0)

    expect(regular.every((plan) => plan.price === priceFromItems(plan))).toBe(true)
    expect(edited.map((plan) => plan.items.join('+'))).not.toEqual(regular.map((plan) => plan.items.join('+')))
  })

  it('removes dishes that hit the confirmed allergens', async () => {
    vi.useFakeTimers()
    const plans = await finish(buildPlans(menu, '预算 30 元', { allergens: ['蛋', '大豆'] }))

    expect(plans.length).toBeGreaterThan(0)
    expect(plans.flatMap((plan) => plan.items)).not.toContain('番茄炒蛋')
    expect(plans.flatMap((plan) => plan.items)).not.toContain('清蒸鸡腿')
  })

  it('returns no plan instead of inventing dishes when the budget is impossible', async () => {
    vi.useFakeTimers()
    const plans = await finish(buildPlans(menu, '预算 5 元'))
    expect(plans).toEqual([])
  })

  it('parses budget, cheaper bias and avoid keywords from one sentence', () => {
    const constraints = parseMealConstraints('预算 18 元，省钱，不要辣，不要香菜')
    expect(constraints.budget).toBe(18)
    expect(constraints.cheaper).toBe(true)
    expect(constraints.avoidKeywords).toContain('辣')
    expect(constraints.avoidKeywords).toContain('香菜')
  })
})

describe('medical boundary runs before knowledge lookup', () => {
  it('refuses a pregnancy question instead of answering the water branch', async () => {
    vi.useFakeTimers()
    const answer = await finish(askHealthAssistant('孕期饮水要多少'))

    expect(answer.content).toContain('不会')
    expect(answer.content).not.toContain('小口')
    expect(answer.citations?.[0].title).toContain('安全')
  })

  it('escalates emergency symptoms to urgent care', async () => {
    vi.useFakeTimers()
    const answer = await finish(askHealthAssistant('吃完之后胸痛呼吸困难怎么办'))

    expect(answer.content).toContain('120')
  })
})
