<script setup lang="ts">
import { computed, ref } from 'vue'
import { ArrowDownRight, ArrowUpRight, CalendarDays, CheckCircle2, Lightbulb, Moon, MoveRight, Target } from 'lucide-vue-next'
import TrendChart from '../components/TrendChart.vue'
import { useHealthStore } from '../stores/health'
import type { DayPoint } from '../types'

const health = useHealthStore()
const metric = ref<'water' | 'sleep' | 'activity'>('water')

const week = computed(() => health.week)
const round1 = (value: number) => Math.round(value * 10) / 10
const average = (key: keyof Pick<DayPoint, 'water' | 'sleep' | 'activity' | 'vegetables'>) =>
  week.value.reduce((sum, day) => sum + day[key], 0) / (week.value.length || 1)

const avgWater = computed(() => Math.round(average('water')))
const avgSleep = computed(() => round1(average('sleep')))
const avgActivity = computed(() => Math.round(average('activity')))
const vegetableDays = computed(() => week.value.filter((day) => day.vegetables >= 300).length)
const recordedDays = computed(() => week.value.filter((day) => day.water > 0 && day.sleep > 0 && day.activity > 0).length)

/** 今日与七日均值对比：没有上周数据，就不编造“较上周”的结论。 */
const sleepDelta = computed(() => round1(week.value[6].sleep - avgSleep.value))
const waterDelta = computed(() => Math.round(week.value[6].water - avgWater.value))
const activityDelta = computed(() => Math.round(week.value[6].activity - avgActivity.value))

const rangeLabel = computed(() => {
  const end = new Date()
  const start = new Date()
  start.setDate(end.getDate() - 6)
  const format = (date: Date) => `${date.getMonth() + 1} 月 ${date.getDate()} 日`
  return `${format(start)}–${format(end)}`
})

const shortSleepDays = computed(() => week.value.filter((day) => day.sleep < 6.5))
const shortSleepWater = computed(() => {
  const days = shortSleepDays.value
  if (!days.length) return 0
  return Math.round(days.reduce((sum, day) => sum + day.water, 0) / days.length)
})
const vegetableQualified = computed(() => week.value.filter((day) => day.vegetables >= 300))
const vegetableActivity = computed(() => {
  const days = vegetableQualified.value
  if (!days.length) return 0
  return Math.round(days.reduce((sum, day) => sum + day.activity, 0) / days.length)
})

const adopted = ref<number[]>([])
function toggleAdopt(index: number) {
  adopted.value = adopted.value.includes(index)
    ? adopted.value.filter((item) => item !== index)
    : [...adopted.value, index]
}

const goals = [
  { title: '上午固定补水一次', detail: '把 350 ml 饮水安排在上午两节课之间。' },
  { title: '点主菜前先选蔬菜', detail: '点餐时先在菜单里确认一份蔬菜。' },
  { title: '工作日增加 10 分钟步行', detail: '选三个最容易安排的晚上执行。' },
]

// 三个指标共用同一张图，只切换数据、单位与图形类型。
const series = computed(() => ({
  water: { name: '饮水', unit: 'ml', color: '#2878a6', data: week.value.map((day) => day.water) },
  sleep: { name: '睡眠', unit: '小时', color: '#6755a6', data: week.value.map((day) => day.sleep) },
  activity: { name: '活动', unit: '分钟', color: '#287b55', data: week.value.map((day) => day.activity) },
})[metric.value])
</script>

<template>
  <section class="page insights-page">
    <div class="page-intro"><div><span class="eyebrow">过去 7 天 · 有效记录 {{ recordedDays }}/7 天</span><h2>趋势比单日数字更有意义。</h2><p>以下结论只基于你主动记录的数据，用来帮助复盘习惯，不用于判断疾病或健康风险。</p></div><span class="secondary-button date-chip"><CalendarDays :size="17" />{{ rangeLabel }}</span></div>
    <div class="insight-summary-grid">
      <article>
        <span>平均睡眠</span><strong>{{ avgSleep }}<small> 小时</small></strong>
        <p :class="sleepDelta > 0 ? 'positive' : sleepDelta < 0 ? 'negative' : 'neutral'">
          <ArrowUpRight v-if="sleepDelta > 0" :size="15" /><ArrowDownRight v-else-if="sleepDelta < 0" :size="15" /><MoveRight v-else :size="15" />
          今天较均值 {{ sleepDelta > 0 ? '+' : '' }}{{ sleepDelta }} 小时
        </p>
      </article>
      <article>
        <span>平均饮水</span><strong>{{ avgWater }}<small> ml</small></strong>
        <p :class="waterDelta > 0 ? 'positive' : waterDelta < 0 ? 'negative' : 'neutral'">
          <ArrowUpRight v-if="waterDelta > 0" :size="15" /><ArrowDownRight v-else-if="waterDelta < 0" :size="15" /><MoveRight v-else :size="15" />
          今天较均值 {{ waterDelta > 0 ? '+' : '' }}{{ waterDelta }} ml
        </p>
      </article>
      <article>
        <span>平均活动</span><strong>{{ avgActivity }}<small> 分钟</small></strong>
        <p :class="activityDelta > 0 ? 'positive' : activityDelta < 0 ? 'negative' : 'neutral'">
          <ArrowUpRight v-if="activityDelta > 0" :size="15" /><ArrowDownRight v-else-if="activityDelta < 0" :size="15" /><MoveRight v-else :size="15" />
          今天较均值 {{ activityDelta > 0 ? '+' : '' }}{{ activityDelta }} 分钟
        </p>
      </article>
      <article>
        <span>蔬菜达标日</span><strong>{{ vegetableDays }}<small> / {{ week.length }} 天</small></strong>
        <p class="neutral"><MoveRight :size="15" />参考目标 300 g/天</p>
      </article>
    </div>
    <!-- 洞察只描述记录中的关联，不将相关性表述为医学因果。 -->
    <div class="insights-layout">
      <article class="panel chart-panel">
        <div class="panel-heading"><div><span class="section-kicker">七日变化</span><h3>{{ series.name }}趋势</h3></div><div class="chart-tabs"><button v-for="item in [{id:'water',label:'饮水'},{id:'sleep',label:'睡眠'},{id:'activity',label:'活动'}]" :key="item.id" :class="{ active: metric === item.id }" @click="metric = item.id as typeof metric">{{ item.label }}</button></div></div>
        <div class="health-chart">
          <TrendChart :labels="week.map((day) => day.day)" :values="series.data" :unit="series.unit" :color="series.color" :type="metric === 'activity' ? 'bar' : 'line'" :name="series.name" />
        </div>
      </article>
      <article class="panel pattern-panel">
        <div class="panel-heading"><div><span class="section-kicker">记录中的关联</span><h3>这周观察到什么</h3></div><Lightbulb /></div>
        <div class="pattern-item">
          <span class="pattern-icon"><Moon /></span>
          <div>
            <strong v-if="shortSleepDays.length">睡眠不足 6.5 小时的有 {{ shortSleepDays.length }} 天</strong>
            <strong v-else>这周每天都睡到 6.5 小时以上</strong>
            <p v-if="shortSleepDays.length">这些天平均饮水 {{ shortSleepWater }} ml，可以看看少睡的日子是否也更容易忘记补水。这只是数据关联，不代表因果。</p>
            <p v-else>记录里暂时没有睡眠偏短的日子，继续保持当前作息节奏即可。</p>
          </div>
        </div>
        <div class="pattern-item">
          <span class="pattern-icon green"><CheckCircle2 /></span>
          <div>
            <strong>蔬菜达到 300 g 的有 {{ vegetableDays }} 天</strong>
            <p>这些天平均活动 {{ vegetableActivity }} 分钟；其余 {{ week.length - vegetableDays }} 天可以优先在午餐补一份蔬菜。</p>
          </div>
        </div>
      </article>
      <article class="panel goal-panel">
        <div class="panel-heading"><div><span class="section-kicker">下周小行动</span><h3>只选三个能做到的改变</h3></div><Target /></div>
        <ol>
          <li v-for="(goal, index) in goals" :key="goal.title">
            <span>{{ index + 1 }}</span>
            <div><strong>{{ goal.title }}</strong><p>{{ goal.detail }}</p></div>
            <button type="button" :class="{ adopted: adopted.includes(index) }" @click="toggleAdopt(index)">{{ adopted.includes(index) ? '已采用' : '采用' }}</button>
          </li>
        </ol>
      </article>
    </div>
  </section>
</template>
