import { computed, ref, watch } from 'vue'
import { defineStore } from 'pinia'
import type { DayPoint, HealthLog, LabelEntry, MealPlan, UserProfile } from '../types'

const STORAGE_KEY = 'foodlens-health-v1'

/** 默认偏好只用于演示，用户保存后以本地数据为准。 */
export const DEFAULT_PROFILE: UserProfile = {
  name: '林同学',
  budget: 25,
  avoid: '不吃香菜，不喜欢太辣',
  allergens: [],
}

const DEFAULT_HEALTH_LOG: HealthLog = {
  water: 1250,
  sleep: 7.1,
  activity: 32,
  mood: '平稳',
  hunger: 3,
}

const EMPTY_HEALTH_LOG: HealthLog = { water: 0, sleep: 0, activity: 0, mood: '未记录', hunger: 3 }

const weekSeed: DayPoint[] = [
  { day: '周一', water: 1300, sleep: 6.4, activity: 25, vegetables: 280 },
  { day: '周二', water: 1800, sleep: 7.2, activity: 42, vegetables: 360 },
  { day: '周三', water: 1500, sleep: 6.8, activity: 30, vegetables: 310 },
  { day: '周四', water: 2100, sleep: 7.5, activity: 48, vegetables: 420 },
  { day: '周五', water: 1650, sleep: 6.1, activity: 22, vegetables: 260 },
  { day: '周六', water: 1900, sleep: 8.0, activity: 55, vegetables: 390 },
  { day: '今天', water: 1250, sleep: 7.1, activity: 32, vegetables: 220 },
]

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** 数值字段统一做有限性与区间校验，避免损坏数据把界面变成字符串拼接。 */
function toNumber(value: unknown, min: number, max: number, fallback: number): number {
  const parsed = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(parsed)) return fallback
  return Math.min(max, Math.max(min, Math.round(parsed * 10) / 10))
}

function sanitizeHealthLog(raw: unknown): HealthLog {
  if (!isRecord(raw)) return { ...DEFAULT_HEALTH_LOG }
  return {
    water: toNumber(raw.water, 0, 8000, DEFAULT_HEALTH_LOG.water),
    sleep: toNumber(raw.sleep, 0, 24, DEFAULT_HEALTH_LOG.sleep),
    activity: toNumber(raw.activity, 0, 600, DEFAULT_HEALTH_LOG.activity),
    mood: typeof raw.mood === 'string' && raw.mood.trim() ? raw.mood.trim().slice(0, 12) : DEFAULT_HEALTH_LOG.mood,
    hunger: Math.round(toNumber(raw.hunger, 1, 5, DEFAULT_HEALTH_LOG.hunger)),
  }
}

function sanitizeProfile(raw: unknown): UserProfile {
  if (!isRecord(raw)) return { ...DEFAULT_PROFILE }
  const allergens = Array.isArray(raw.allergens)
    ? raw.allergens.filter((item): item is string => typeof item === 'string').slice(0, 12)
    : []
  return {
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 20) : DEFAULT_PROFILE.name,
    budget: Math.round(toNumber(raw.budget, 5, 200, DEFAULT_PROFILE.budget)),
    avoid: typeof raw.avoid === 'string' ? raw.avoid.slice(0, 200) : DEFAULT_PROFILE.avoid,
    allergens,
  }
}

/** 只恢复结构完整的方案：字段缺失时宁可不显示，也不展示半成品卡片。 */
function sanitizePlan(raw: unknown): MealPlan | null {
  if (!isRecord(raw)) return null
  const values = raw as Record<string, unknown>
  const items = Array.isArray(values.items) ? values.items.filter((item): item is string => typeof item === 'string') : []
  const calories = Array.isArray(values.calories) ? values.calories.map((item) => Number(item)) : []
  const reasons = Array.isArray(values.reasons) ? values.reasons.filter((item): item is string => typeof item === 'string') : []
  if (!items.length || calories.length !== 2 || !calories.every(Number.isFinite)) return null
  if (typeof values.id !== 'string' || typeof values.title !== 'string') return null
  return {
    id: values.id,
    title: values.title,
    tag: typeof values.tag === 'string' ? values.tag : '',
    description: typeof values.description === 'string' ? values.description : '',
    items,
    price: toNumber(values.price, 0, 999, 0),
    calories: [toNumber(calories[0], 0, 5000, 0), toNumber(calories[1], 0, 5000, 0)],
    protein: toNumber(values.protein, 0, 300, 0),
    vegetable: toNumber(values.vegetable, 0, 2000, 0),
    match: Math.round(toNumber(values.match, 0, 100, 0)),
    accent: typeof values.accent === 'string' ? values.accent : '#247a52',
    reasons,
  }
}

function sanitizeLabelEntries(raw: unknown): LabelEntry[] {
  if (!Array.isArray(raw)) return []
  return raw
    .filter(isRecord)
    .slice(-20)
    .map((entry, index) => ({
      id: toNumber(entry.id, 0, Number.MAX_SAFE_INTEGER, Date.now() + index),
      name: typeof entry.name === 'string' && entry.name ? entry.name.slice(0, 40) : '包装食品',
      servings: toNumber(entry.servings, 0.5, 20, 1),
      servingGrams: toNumber(entry.servingGrams, 1, 500, 40),
      energyKj: toNumber(entry.energyKj, 0, 20000, 0),
      protein: toNumber(entry.protein, 0, 500, 0),
      fat: toNumber(entry.fat, 0, 500, 0),
      carbs: toNumber(entry.carbs, 0, 500, 0),
      sodium: toNumber(entry.sodium, 0, 20000, 0),
      recordedAt: typeof entry.recordedAt === 'string' ? entry.recordedAt : new Date().toISOString(),
    }))
}

interface PersistedState {
  today?: unknown
  selectedPlan?: unknown
  notifications?: unknown
  profile?: unknown
  labelEntries?: unknown
  improvementOptIn?: unknown
}

/** localStorage 可能被手动修改或处于隐私模式，读取失败时回退到默认演示数据。 */
function readPersisted(): PersistedState {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (!saved) return {}
    const parsed: unknown = JSON.parse(saved)
    return isRecord(parsed) ? (parsed as PersistedState) : {}
  } catch {
    try {
      localStorage.removeItem(STORAGE_KEY)
    } catch {
      // 隐私模式下连删除都可能被拒绝，此时保持内存状态即可。
    }
    return {}
  }
}

export const useHealthStore = defineStore('health', () => {
  const persisted = readPersisted()

  const today = ref<HealthLog>(sanitizeHealthLog(persisted.today))
  const selectedPlan = ref<MealPlan | null>(sanitizePlan(persisted.selectedPlan))
  const notifications = ref(typeof persisted.notifications === 'boolean' ? persisted.notifications : true)
  const profile = ref<UserProfile>(sanitizeProfile(persisted.profile))
  const labelEntries = ref<LabelEntry[]>(sanitizeLabelEntries(persisted.labelEntries))
  const improvementOptIn = ref(persisted.improvementOptIn === true)
  const week = ref<DayPoint[]>(weekSeed.map((day) => ({ ...day })))

  // 今日数据与趋势图共用同一份来源，避免“记录”和“图表”互相矛盾。
  week.value[6].water = today.value.water
  week.value[6].sleep = today.value.sleep
  week.value[6].activity = today.value.activity

  const waterPercent = computed(() => Math.min(100, Math.round((today.value.water / 1800) * 100)))
  const activityPercent = computed(() => Math.min(100, Math.round((today.value.activity / 45) * 100)))
  const vegetableGrams = computed(() => week.value[6].vegetables)
  const vegetablePercent = computed(() => Math.min(100, Math.round((vegetableGrams.value / 300) * 100)))

  function addWater(amount: number) {
    if (!Number.isFinite(amount) || amount === 0) return
    today.value.water = toNumber(today.value.water + amount, 0, 8000, today.value.water)
    week.value[6].water = today.value.water
  }

  function savePlan(plan: MealPlan) {
    selectedPlan.value = plan
  }

  /** 设置页保存偏好；区间校验与持久化都由 Store 统一负责。 */
  function updateProfile(next: Partial<UserProfile>) {
    profile.value = sanitizeProfile({ ...profile.value, ...next })
  }

  function addLabelEntry(entry: Omit<LabelEntry, 'id' | 'recordedAt'>) {
    labelEntries.value = [
      ...labelEntries.value,
      { ...entry, id: Date.now(), recordedAt: new Date().toISOString() },
    ].slice(-20)
  }

  function removeLabelEntry(id: number) {
    labelEntries.value = labelEntries.value.filter((entry) => entry.id !== id)
  }

  /** 导出当前浏览器内的全部本地数据，供用户自行留存。 */
  function exportSnapshot() {
    return {
      app: '餐衡 FoodLens',
      exportedAt: new Date().toISOString(),
      note: '本文件由浏览器本地数据导出，仅包含你主动记录的内容。',
      profile: profile.value,
      today: today.value,
      week: week.value,
      selectedPlan: selectedPlan.value,
      labelEntries: labelEntries.value,
      notifications: notifications.value,
    }
  }

  function clearLocalData() {
    try {
      localStorage.removeItem(STORAGE_KEY)
    } catch {
      // 删除失败时至少让内存状态回到空值，并保留再次尝试的机会。
    }
    today.value = { ...EMPTY_HEALTH_LOG }
    selectedPlan.value = null
    profile.value = { ...DEFAULT_PROFILE }
    labelEntries.value = []
    improvementOptIn.value = false
    notifications.value = true
    week.value = weekSeed.map((day) => ({ ...day, water: 0, sleep: 0, activity: 0, vegetables: 0 }))
    week.value[6] = { day: '今天', water: 0, sleep: 0, activity: 0, vegetables: 0 }
  }

  // 深度监听确保滑杆、快捷记录等嵌套字段变化后也能即时持久化。
  watch(
    [today, selectedPlan, notifications, profile, labelEntries, improvementOptIn],
    () => {
      week.value[6].water = today.value.water
      week.value[6].sleep = today.value.sleep
      week.value[6].activity = today.value.activity
      try {
        localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({
            today: today.value,
            selectedPlan: selectedPlan.value,
            notifications: notifications.value,
            profile: profile.value,
            labelEntries: labelEntries.value,
            improvementOptIn: improvementOptIn.value,
          }),
        )
      } catch {
        // 配额或隐私限制导致的写入失败不应中断界面操作。
      }
    },
    { deep: true },
  )

  return {
    today,
    selectedPlan,
    notifications,
    profile,
    labelEntries,
    improvementOptIn,
    week,
    waterPercent,
    activityPercent,
    vegetableGrams,
    vegetablePercent,
    addWater,
    savePlan,
    updateProfile,
    addLabelEntry,
    removeLabelEntry,
    exportSnapshot,
    clearLocalData,
  }
})
