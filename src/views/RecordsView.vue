<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { Activity, AlertTriangle, Camera, CheckCircle2, ChevronRight, Coffee, Droplets, FileText, Heart, LoaderCircle, Moon, Plus, ScanLine, Smile, TimerReset } from 'lucide-vue-next'
import { ACCEPTED_IMAGE_LABEL, checkImageFile } from '../services/imageUpload'
import { useHealthStore } from '../stores/health'

const health = useHealthStore()
const activeTab = ref<'daily' | 'label'>('daily')
const saved = ref('')
const labelImage = ref('')
const scanning = ref(false)
const scanComplete = ref(false)
const uploadError = ref('')
const servings = ref(1)
const labelRecorded = ref(false)
const moodOptions = ['轻松', '平稳', '疲惫', '压力较大']
let saveFeedbackTimer: number | undefined
let scanTimer: number | undefined

/** 演示用的标签识别结果，按每份 40 g 标注；实际数值需要用户核对。 */
const labelBase = { name: '全麦坚果麦片', servingGrams: 40, energyKj: 672, protein: 5.2, fat: 4.8, carbs: 25.6, sodium: 86 }

const normalizedServings = computed(() => {
  const value = Number(servings.value)
  if (!Number.isFinite(value)) return 1
  return Math.min(20, Math.max(0.5, Math.round(value * 2) / 2))
})

const scaledLabel = computed(() => ({
  energyKj: Math.round(labelBase.energyKj * normalizedServings.value),
  protein: Math.round(labelBase.protein * normalizedServings.value * 10) / 10,
  fat: Math.round(labelBase.fat * normalizedServings.value * 10) / 10,
  carbs: Math.round(labelBase.carbs * normalizedServings.value * 10) / 10,
  sodium: Math.round(labelBase.sodium * normalizedServings.value),
  grams: Math.round(labelBase.servingGrams * normalizedServings.value),
}))

/** 最近记录由真实状态拼出，不再展示与数据无关的固定条目。 */
const recentRecords = computed(() => {
  const rows: { tone: string; icon: typeof Droplets; title: string; detail: string; time: string }[] = []
  if (health.selectedPlan) {
    rows.push({ tone: 'green', icon: FileText, title: '已选餐食', detail: `${health.selectedPlan.title} · ${health.selectedPlan.items.join('、')}`, time: '今天' })
  }
  rows.push({ tone: 'blue', icon: Droplets, title: '今日饮水', detail: `累计 ${health.today.water} ml`, time: '今天' })
  rows.push({ tone: 'purple', icon: Moon, title: '昨晚睡眠', detail: `${health.today.sleep} 小时`, time: '今天' })
  rows.push({ tone: 'green', icon: Activity, title: '活动与久坐', detail: `${health.today.activity} 分钟`, time: '今天' })
  for (const entry of [...health.labelEntries].reverse().slice(0, 3)) {
    const recorded = new Date(entry.recordedAt)
    const time = Number.isNaN(recorded.getTime())
      ? '今天'
      : recorded.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
    rows.push({
      tone: 'orange',
      icon: Coffee,
      title: '标签记录',
      detail: `${entry.name} · ${entry.servings} 份（约 ${Math.round(entry.servingGrams * entry.servings)} g）`,
      time,
    })
  }
  return rows
})

function save(kind: string) {
  saved.value = kind
  window.clearTimeout(saveFeedbackTimer)
  saveFeedbackTimer = window.setTimeout(() => {
    saved.value = ''
  }, 1800)
}

function releaseLabelPreview() {
  if (!labelImage.value) return
  URL.revokeObjectURL(labelImage.value)
  labelImage.value = ''
}

function handleLabel(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return

  // 标签图片当前仅用于本地预览，格式与体积不合格时不进入识别流程。
  const check = checkImageFile(file)
  if (!check.ok) {
    uploadError.value = check.message
    input.value = ''
    return
  }

  releaseLabelPreview()
  uploadError.value = ''
  labelImage.value = URL.createObjectURL(file)
  scanComplete.value = false
  labelRecorded.value = false
  input.value = ''
}

function scanLabel() {
  if (!labelImage.value) return
  scanning.value = true
  window.clearTimeout(scanTimer)
  scanTimer = window.setTimeout(() => {
    scanning.value = false
    scanComplete.value = true
    servings.value = 1
  }, 1100)
}

function confirmLabel() {
  const label = scaledLabel.value
  health.addLabelEntry({
    name: labelBase.name,
    servings: normalizedServings.value,
    servingGrams: labelBase.servingGrams,
    energyKj: label.energyKj,
    protein: label.protein,
    fat: label.fat,
    carbs: label.carbs,
    sodium: label.sodium,
  })
  labelRecorded.value = true
  saved.value = 'label'
}

onBeforeUnmount(() => {
  releaseLabelPreview()
  window.clearTimeout(saveFeedbackTimer)
  window.clearTimeout(scanTimer)
})
</script>

<template>
  <section class="page records-page">
    <div class="page-intro"><div><span class="eyebrow">十秒完成一条记录</span><h2>记录事实，不评判每一次选择。</h2><p>数据越完整，系统越能给出贴近今天情境的建议；未记录的日期不会被推断。</p></div></div>
    <div class="segmented-control"><button :class="{ active: activeTab === 'daily' }" type="button" @click="activeTab = 'daily'">日常记录</button><button :class="{ active: activeTab === 'label' }" type="button" @click="activeTab = 'label'">食品标签识别</button></div>

    <!-- 日常记录全部写入同一个今日上下文，供点餐与趋势页复用。 -->
    <div v-if="activeTab === 'daily'" class="record-grid">
      <article class="panel record-card water-record">
        <div class="record-icon blue"><Droplets /></div><div class="record-heading"><span>今日饮水</span><strong>{{ health.today.water }} ml</strong></div>
        <div class="water-actions"><button v-for="amount in [200, 350, 500]" :key="amount" type="button" @click="health.addWater(amount)"><Plus :size="16" />{{ amount }}</button></div>
        <div class="record-progress"><span :style="{ width: `${health.waterPercent}%` }" /></div><small>参考目标 1800 ml · 当前 {{ health.waterPercent }}%</small>
      </article>

      <article class="panel record-card">
        <div class="record-icon purple"><Moon /></div><div class="record-heading"><span>昨晚睡眠</span><strong>{{ health.today.sleep }} 小时</strong></div>
        <label>睡眠时长 <input v-model.number="health.today.sleep" type="range" min="3" max="12" step="0.1" /><b>{{ health.today.sleep }}h</b></label>
        <label>当前状态 <select v-model="health.today.mood"><option v-for="mood in moodOptions" :key="mood">{{ mood }}</option></select></label>
        <button class="secondary-button full" type="button" @click="save('sleep')"><CheckCircle2 :size="16" />{{ saved === 'sleep' ? '已保存到本地' : '保存睡眠记录' }}</button>
      </article>

      <article class="panel record-card">
        <div class="record-icon green"><Activity /></div><div class="record-heading"><span>活动与久坐</span><strong>{{ health.today.activity }} 分钟</strong></div>
        <label>活动分钟 <input v-model.number="health.today.activity" type="number" min="0" max="300" /></label>
        <div class="mini-actions"><button type="button" @click="health.today.activity += 5"><TimerReset :size="16" />拉伸 +5</button><button type="button" @click="health.today.activity += 10"><Activity :size="16" />步行 +10</button></div>
        <button class="secondary-button full" type="button" @click="save('activity')"><CheckCircle2 :size="16" />{{ saved === 'activity' ? '已保存到本地' : '保存活动记录' }}</button>
      </article>

      <article class="panel record-card mood-record">
        <div class="record-icon orange"><Smile /></div><div class="record-heading"><span>状态与饥饿</span><strong>{{ health.today.mood }}</strong></div>
        <div class="mood-options"><button v-for="mood in moodOptions" :key="mood" :class="{ selected: health.today.mood === mood }" type="button" @click="health.today.mood = mood">{{ mood }}</button></div>
        <label>当前饥饿感 <input v-model.number="health.today.hunger" type="range" min="1" max="5" /><b>{{ health.today.hunger }}/5</b></label>
        <button class="secondary-button full" type="button" @click="save('mood')"><CheckCircle2 :size="16" />{{ saved === 'mood' ? '已保存到本地' : '保存状态记录' }}</button>
      </article>

      <article class="panel recent-records">
        <div class="panel-heading"><div><span class="section-kicker">最近记录</span><h3>今天</h3></div></div>
        <ul class="record-list">
          <li v-for="row in recentRecords" :key="`${row.title}-${row.detail}`">
            <span class="record-icon small" :class="row.tone"><component :is="row.icon" :size="17" /></span>
            <div><strong>{{ row.title }}</strong><span>{{ row.detail }}</span></div>
            <time>{{ row.time }}</time>
            <ChevronRight :size="15" />
          </li>
        </ul>
      </article>
    </div>

    <!-- 标签识别结果需要用户核对单位和份数后才能保存。 -->
    <div v-else class="label-layout">
      <article class="panel upload-panel">
        <div class="panel-heading"><div><span class="section-kicker">包装食品</span><h3>扫描营养标签与配料表</h3></div><ScanLine /></div>
        <div v-if="uploadError" class="alert error"><AlertTriangle :size="17" /><span>{{ uploadError }}</span></div>
        <label class="drop-zone compact" :class="{ hasImage: labelImage }"><input type="file" accept="image/jpeg,image/png,image/webp" @change="handleLabel" /><img v-if="labelImage" :src="labelImage" alt="营养标签预览" /><template v-else><Camera :size="32" /><strong>上传标签照片</strong><span>支持 {{ ACCEPTED_IMAGE_LABEL }}，请同时拍到营养成分表和配料表</span></template></label>
        <button class="primary-button full" :disabled="!labelImage || scanning" type="button" @click="scanLabel"><LoaderCircle v-if="scanning" class="spin" /><ScanLine v-else />{{ scanning ? '正在识别单位与份数…' : '开始识别' }}</button>
      </article>
      <article v-if="scanComplete" class="panel label-result">
        <div class="panel-heading"><div><span class="section-kicker">识别结果 · 演示数据</span><h3>{{ labelBase.name }}</h3></div><span class="confidence">置信度 93%</span></div>
        <div class="serving-control"><span>每份 {{ labelBase.servingGrams }} g</span><label>食用份数 <input v-model.number="servings" type="number" :min="0.5" :max="20" step="0.5" /></label></div>
        <div class="nutrition-table"><div><span>能量</span><strong>{{ scaledLabel.energyKj }} kJ</strong></div><div><span>蛋白质</span><strong>{{ scaledLabel.protein }} g</strong></div><div><span>脂肪</span><strong>{{ scaledLabel.fat }} g</strong></div><div><span>碳水化合物</span><strong>{{ scaledLabel.carbs }} g</strong></div><div><span>钠</span><strong>{{ scaledLabel.sodium }} mg</strong></div></div>
        <p class="serving-summary">本次合计约 {{ scaledLabel.grams }} g，所有数值已按份数换算，仅代表这次摄入的估算值。</p>
        <div class="allergen-warning"><AlertTriangle :size="20" /><div><strong>可能含有：花生、坚果、乳制品</strong><p>配料和生产线可能调整，存在交叉污染风险。严重过敏者请以实物包装并向生产商确认。</p></div></div>
        <button class="primary-button full" type="button" @click="confirmLabel"><CheckCircle2 />{{ labelRecorded ? '已记入今天，可继续调整' : '确认并记入今天' }}</button>
      </article>
      <article v-else class="panel scan-help"><div><Coffee :size="30" /><h3>识别前需要你确认两件事</h3><p>标签上的数据可能按“每 100 克”或“每份”标示；拍摄后仍需核对单位和实际食用份数。</p><span><Heart :size="16" />这项功能只做信息整理，不判断食品“好”或“坏”。</span></div></article>
    </div>
  </section>
</template>
