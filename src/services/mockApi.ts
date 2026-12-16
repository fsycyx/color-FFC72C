import type { ChatMessage, MealPlan, MenuItem } from '../types'

/**
 * 演示环境的服务适配层。
 * 正式接入后端时保留公开函数签名，将内部实现替换为 HTTP/SSE 请求即可。
 */
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** 未声明预算时使用的默认单餐上限，与设置页默认值保持一致。 */
export const DEFAULT_MEAL_BUDGET = 25

/** 由自然语言与个人设置解析出的结构化点餐约束。 */
export interface MealConstraints {
  budget: number
  cheaper: boolean
  moreVegetables: boolean
  highProtein: boolean
  /** 忌口关键词，命中菜名即剔除。 */
  avoidKeywords: string[]
  /** 过敏原，命中菜品 allergens 即剔除。 */
  allergens: string[]
}

const STAPLE_PATTERN = /饭|面|粥|馒头|包子|粉|饼|玉米|红薯|土豆|燕麦|面包|饺/
/** 单个菜品达到该蛋白质含量才视为“蛋白来源”。 */
const PROTEIN_SOURCE = 8

/**
 * 把一句自然语言请求转成可计算的约束。
 * 演示版只识别少量固定表达；识别不到的部分不会被猜出来。
 */
export function parseMealConstraints(
  request = '',
  allergens: string[] = [],
  fallbackBudget = DEFAULT_MEAL_BUDGET,
): MealConstraints {
  const text = request.replace(/\s+/g, '')
  const budgetMatch = text.match(/预算(\d+)/) ?? text.match(/(\d+)元/)
  const parsedBudget = budgetMatch ? Number(budgetMatch[1]) : fallbackBudget
  const avoidKeywords: string[] = []

  if (/不吃牛|不要牛|忌牛/.test(text)) avoidKeywords.push('牛')
  if (/不吃辣|不要辣|忌辣|不辣/.test(text)) avoidKeywords.push('辣')
  if (/不吃猪|不要猪|忌猪/.test(text)) avoidKeywords.push('猪')
  if (/不吃海鲜|不要海鲜/.test(text)) avoidKeywords.push('海鲜', '虾', '蟹')
  if (/不吃蛋|不要蛋|忌蛋/.test(text)) avoidKeywords.push('蛋')
  if (/不吃香菜|不要香菜/.test(text)) avoidKeywords.push('香菜')

  return {
    budget: Number.isFinite(parsedBudget) && parsedBudget > 0 ? parsedBudget : fallbackBudget,
    cheaper: /便宜|省钱|划算|实惠/.test(text),
    moreVegetables: /蔬菜|多吃菜|素一点|清淡/.test(text),
    highProtein: /高蛋白|蛋白质|增肌/.test(text),
    avoidKeywords,
    allergens: allergens.map((item) => item.trim()).filter(Boolean),
  }
}

interface Combo {
  items: MenuItem[]
  price: number
  calories: [number, number]
  protein: number
  vegetable: number
  key: string
}

const isStaple = (item: MenuItem) => STAPLE_PATTERN.test(item.name)
const isProteinSource = (item: MenuItem) => item.protein >= PROTEIN_SOURCE

function combinations(items: MenuItem[], size: number): MenuItem[][] {
  const groups: MenuItem[][] = []
  const current: MenuItem[] = []

  const pick = (start: number) => {
    if (current.length === size) {
      groups.push([...current])
      return
    }
    for (let index = start; index < items.length; index += 1) {
      current.push(items[index])
      pick(index + 1)
      current.pop()
    }
  }

  pick(0)
  return groups
}

/** 只从当前菜单里组合，营养与价格按菜品实际值汇总，不做任何硬编码。 */
function buildCombos(items: MenuItem[]): Combo[] {
  const sizes = items.length >= 3 ? [3, 2] : items.length === 2 ? [2] : items.length === 1 ? [1] : []
  const combos: Combo[] = []

  for (const size of sizes) {
    for (const group of combinations(items, size)) {
      const price = group.reduce((sum, item) => sum + item.price, 0)
      combos.push({
        items: group,
        price: Math.round(price * 10) / 10,
        calories: [
          group.reduce((sum, item) => sum + item.calories[0], 0),
          group.reduce((sum, item) => sum + item.calories[1], 0),
        ],
        protein: group.reduce((sum, item) => sum + item.protein, 0),
        vegetable: group.reduce((sum, item) => sum + item.vegetable, 0),
        key: group
          .map((item) => item.name)
          .sort()
          .join('+'),
      })
    }
  }

  return combos
}

function planScore(combo: Combo, constraints: MealConstraints): number {
  let score = 0
  score += constraints.highProtein ? combo.protein * 1.6 : combo.protein
  score += constraints.moreVegetables ? combo.vegetable / 2 : combo.vegetable / 4
  // 明确说“想省钱”时，价格成为主排序依据，避免仍推荐偏贵的组合。
  if (constraints.cheaper) score -= combo.price * 3
  if (combo.vegetable >= 100) score += 6
  if (combo.protein >= 25) score += 6
  if (combo.items.length === 3) score += 3
  return score
}

function matchScore(combo: Combo): number {
  let match = 98
  if (combo.vegetable < 60) match -= 14
  else if (combo.vegetable < 100) match -= 8
  if (combo.protein < 25) match -= 10
  if (combo.protein < 15) match -= 8
  if (combo.items.length < 3) match -= 4
  return Math.max(62, Math.min(99, Math.round(match)))
}

function buildReasons(combo: Combo, constraints: MealConstraints, removed: { avoid: number; allergen: number }): string[] {
  const reasons: string[] = []
  const hasStapleItem = combo.items.some(isStaple)
  const hasProteinItem = combo.items.some(isProteinSource)

  if (hasStapleItem && hasProteinItem && combo.vegetable >= 40) reasons.push('覆盖主食、蛋白质与蔬菜三类')
  else if (hasStapleItem && hasProteinItem) reasons.push('主食与蛋白质齐全，蔬菜需要另配一份')
  else if (hasStapleItem) reasons.push('以主食打底，热量来源清楚')
  if (combo.vegetable >= 100) reasons.push(`蔬菜约 ${combo.vegetable} g`)
  else if (combo.vegetable > 0) reasons.push(`蔬菜约 ${combo.vegetable} g，偏少，可在下一餐补充`)
  reasons.push(`合计 ¥${combo.price}，在 ¥${constraints.budget} 预算内`)
  if (combo.protein >= 25) reasons.push(`蛋白质约 ${combo.protein} g`)
  if (removed.avoid > 0) reasons.push(`已按忌口排除 ${removed.avoid} 个菜品`)
  if (removed.allergen > 0) reasons.push(`已按过敏信息排除 ${removed.allergen} 个菜品`)
  return reasons
}

/**
 * 根据已确认菜单与用户约束生成候选方案。
 * 只组合当前能买到的菜品；无可行解时返回空数组，由界面提示放宽条件，不编造方案。
 */
export async function buildPlans(
  items: MenuItem[],
  request = '',
  options: { allergens?: string[]; budget?: number } = {},
): Promise<MealPlan[]> {
  await pause(650)
  const constraints = parseMealConstraints(request, options.allergens ?? [], options.budget ?? DEFAULT_MEAL_BUDGET)
  const removed = { avoid: 0, allergen: 0 }
  const kept: MenuItem[] = []

  for (const item of items) {
    const name = item.name.trim()
    if (!name) continue
    // 过敏原属于安全边界，先按确定性规则剔除，再谈推荐。
    if (constraints.allergens.some((allergen) => item.allergens.includes(allergen))) {
      removed.allergen += 1
      continue
    }
    if (constraints.avoidKeywords.some((keyword) => name.includes(keyword))) {
      removed.avoid += 1
      continue
    }
    kept.push({ ...item, name })
  }

  if (kept.length < 2) return []

  const affordable = buildCombos(kept).filter((combo) => combo.price > 0 && combo.price <= constraints.budget)
  if (!affordable.length) return []

  const staplePool = affordable.filter((combo) => combo.items.some(isStaple))
  const basePool = staplePool.length ? staplePool : affordable
  const proteinPool = basePool.filter((combo) => combo.items.some(isProteinSource))
  const pool = proteinPool.length ? proteinPool : basePool

  const balancedPool = pool.filter((combo) => combo.protein >= 25 && combo.vegetable >= 60)
  const balancedList = [...(balancedPool.length ? balancedPool : pool)].sort(
    (a, b) => planScore(b, constraints) - planScore(a, constraints),
  )
  const budgetList = [...pool].sort(
    (a, b) => a.price - b.price || b.vegetable - a.vegetable || b.protein - a.protein,
  )
  const satisfyingList = [...pool].sort(
    (a, b) => b.protein - a.protein || b.calories[1] - a.calories[1] || a.price - b.price,
  )

  const used = new Set<string>()
  const take = (list: Combo[]) => {
    const found = list.find((combo) => !used.has(combo.key))
    if (found) used.add(found.key)
    return found
  }

  const balanced = take(balancedList)
  const budget = take(budgetList)
  const satisfying = take(satisfyingList)

  const plans: MealPlan[] = []
  const push = (combo: Combo | undefined, id: string, title: string, description: string, accent: string, tag: string) => {
    if (!combo) return
    plans.push({
      id,
      title,
      tag,
      description,
      items: combo.items.map((item) => item.name),
      price: combo.price,
      calories: combo.calories,
      protein: combo.protein,
      vegetable: combo.vegetable,
      match: matchScore(combo),
      accent,
      reasons: buildReasons(combo, constraints, removed),
    })
  }

  push(
    balanced,
    'balanced',
    '均衡优先',
    '主食、优质蛋白和蔬菜都有，适合作为默认选择',
    '#247a52',
    constraints.cheaper ? '预算内搭配' : '今日推荐',
  )
  const budgetGap = balanced && budget ? Math.max(0, balanced.price - budget.price) : 0
  push(
    budget,
    'budget',
    '轻负担',
    budgetGap > 0 ? `比均衡方案再省 ¥${budgetGap}` : '当前菜单里最划算的一组',
    '#2f6ca4',
    budget ? `合计 ¥${budget.price}` : '价格最低',
  )
  push(
    satisfying,
    'satisfying',
    '饱腹优先',
    '蛋白质与热量更高，适合活动量较大的日子',
    '#a45c2f',
    satisfying ? `蛋白质约 ${satisfying.protein} g` : '高蛋白',
  )

  return plans
}

// 演示知识库仅覆盖少量一般健康主题；未命中时必须明确拒绝无依据回答。
const answers: Record<string, { content: string; source: string; section: string }> = {
  早餐: {
    content: '早餐不必追求复杂，优先组合谷薯类、蛋白质来源和一种果蔬。例如全麦面包加鸡蛋和一份水果。若早晨时间紧，可以先保证两类，之后在加餐中补齐。',
    source: '中国居民膳食指南（2022）', section: '平衡膳食八准则',
  },
  饮水: {
    content: '可以把饮水分散到全天，小口、规律地补充。活动量增加或环境炎热时应适当增加。奶茶和含糖饮料不宜作为日常补水的主要来源。',
    source: '中国居民膳食指南（2022）', section: '足量饮水',
  },
  睡眠: {
    content: '规律的作息、睡前减少强光刺激以及避免较晚摄入咖啡因，通常有助于改善睡眠习惯。若失眠持续并影响日常生活，建议咨询专业医疗人员。',
    source: '健康中国行动（2019—2030年）', section: '健康环境促进行动',
  },
}

/** 高风险意图必须在知识检索之前拦截，不能靠关键词命中绕过。 */
const HIGH_RISK_RULES: { pattern: RegExp; label: string }[] = [
  { pattern: /诊断|确诊|病情|疾病|症状|指标异常|化验单/, label: '疾病判断' },
  { pattern: /糖尿病|高血压|高血脂|痛风|肾病|肝病|甲状腺|贫血|癌/, label: '疾病饮食' },
  { pattern: /孕|怀孕|备孕|哺乳|产妇/, label: '孕产期营养' },
  { pattern: /婴儿|幼儿|儿童|未成年|学生餐|宝宝/, label: '未成年人营养' },
  { pattern: /进食障碍|厌食|暴食|催吐|节食减肥|断食/, label: '进食障碍' },
  { pattern: /药物|用药|吃药|副作用|相互作用|保健品/, label: '用药与补充剂' },
  { pattern: /处方|剂量|手术|化疗|透析|住院/, label: '医疗处置' },
]

const EMERGENCY_PATTERN = /胸痛|胸闷|呼吸困难|晕倒|昏厥|抽搐|大出血|剧烈腹痛|过敏休克|自杀|自残/

/** 从演示知识库生成带引用的回答，不进行疾病判断。 */
export async function askHealthAssistant(question: string): Promise<ChatMessage> {
  await pause(900)
  const text = question.trim()

  // 安全边界优先于知识命中：急症先转急救，再判断是否属于必须转介专业人员的意图。
  const emergency = EMERGENCY_PATTERN.test(text)
  const risky = HIGH_RISK_RULES.find((rule) => rule.pattern.test(text))

  if (emergency) {
    const focus = risky?.label ?? '需要立即处理的身体不适'
    return {
      id: Date.now(),
      role: 'assistant',
      content: `你描述的可能是${focus}，我不会给出任何饮食或生活建议，也不做判断。请马上联系当地急救服务（中国大陆 120）或前往最近的急诊；如果身边有人，请让对方陪同。`,
      citations: [{ title: '餐衡安全回答规范', organization: '产品安全边界', section: '急症转介' }],
    }
  }

  if (risky) {
    return {
      id: Date.now(),
      role: 'assistant',
      content: `这个问题涉及${risky.label}，超出我能提供的范围，我不会根据有限信息给出个性化建议。请到医院相关科室或注册营养师处就诊，由专业人员结合检查结果判断。我可以继续回答一般性的饮水、饮食搭配、活动与睡眠卫生问题。`,
      citations: [{ title: '餐衡安全回答规范', organization: '产品安全边界', section: '高风险意图转介' }],
    }
  }

  const found = Object.entries(answers).find(([keyword]) => text.includes(keyword))?.[1]
  const data = found ?? {
    content: '我可以提供一般性的饮食、饮水、活动和睡眠卫生知识。这个问题需要更多可靠资料才能给出有依据的回答，我不会根据不完整信息做医学判断。',
    source: '餐衡安全回答规范', section: '证据不足时的处理',
  }
  return {
    id: Date.now(), role: 'assistant', content: data.content,
    citations: [{ title: data.source, organization: data.source.includes('膳食') ? '中国营养学会' : '公开健康资料', section: data.section }],
  }
}

/** 演示用的菜单识别结果，价格与营养值都由人工标注，不是模型生成。 */
export async function recognizeMenu(): Promise<MenuItem[]> {
  await pause(1100)
  return [
    { id: 1, name: '糙米饭', price: 3, calories: [180, 230], protein: 4, vegetable: 0, allergens: [], confidence: 0.98 },
    { id: 2, name: '清蒸鸡腿', price: 10, calories: [210, 290], protein: 26, vegetable: 0, allergens: ['大豆'], confidence: 0.94 },
    { id: 3, name: '蒜蓉西兰花', price: 6, calories: [70, 120], protein: 4, vegetable: 160, allergens: [], confidence: 0.88 },
    { id: 4, name: '番茄炒蛋', price: 7, calories: [180, 260], protein: 11, vegetable: 90, allergens: ['蛋'], confidence: 0.96 },
    { id: 5, name: '香辣牛肉', price: 13, calories: [280, 390], protein: 24, vegetable: 30, allergens: ['大豆'], confidence: 0.72 },
  ]
}
