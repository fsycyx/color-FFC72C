<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { Activity, ArrowRight, Check, Clock, Droplets, Moon, Plus, Salad, Sparkles, Utensils } from 'lucide-vue-next'
import MetricCard from '../components/MetricCard.vue'
import { useHealthStore } from '../stores/health'

const health = useHealthStore()
const actionDone = ref(false)
const snoozed = ref(false)

const WATER_TARGET = 1800
const ACTIVITY_TARGET = 45

// 问候语只根据本地时间展示，不参与任何健康判断。
const greeting = computed(() => {
  const currentHour = new Date().getHours()
  if (currentHour < 12) return '早上好'
  if (currentHour < 18) return '下午好'
  return '晚上好'
})

/** 下一步行动由今日状态决定，而不是写死的文案。 */
const action = computed(() => {
  const waterGap = Math.max(0, WATER_TARGET - health.today.water)
  const activityGap = Math.max(0, ACTIVITY_TARGET - health.today.activity)
  if (waterGap >= 200) {
    return {
      kind: 'water' as const,
      title: `先补 ${Math.min(350, Math.round(waterGap / 50) * 50)} ml 水`,
      body: `今天已记录 ${health.today.water} ml，距离参考目标 ${WATER_TARGET} ml 还差 ${waterGap} ml。分次小口补充比一次喝完更容易坚持。`,
      done: `已记录 ${Math.min(350, Math.round(waterGap / 50) * 50)} ml 饮水，稍后可以再补一次。`,
    }
  }
  if (activityGap >= 5) {
    return {
      kind: 'activity' as const,
      title: `离开座位活动 ${Math.min(20, activityGap)} 分钟`,
      body: `今天活动 ${health.today.activity} 分钟，参考目标 ${ACTIVITY_TARGET} 分钟。一次轻量步行比追求高强度训练更容易在今天完成。`,
      done: `已记录 ${Math.min(20, activityGap)} 分钟活动，累计 ${health.today.activity} 分钟。`,
    }
  }
  return {
    kind: 'meal' as const,
    title: '把晚餐结构记录下来',
    body: '今天的饮水和活动都接近参考目标，接下来可以看看晚餐的主食、蛋白和蔬菜是否齐全。',
    done: '已经完成今天的行动提醒。',
  }
})

// 提醒时间取“现在 + 30 分钟”，避免展示写死的时间。
const reminderTime = computed(() => {
  const next = new Date()
  next.setMinutes(next.getMinutes() + 30)
  return next.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
})

const completedNote = ref('')

function completeAction() {
  if (action.value.kind === 'water') health.addWater(350)
  if (action.value.kind === 'activity') health.today.activity += 10
  completedNote.value = action.value.done
  actionDone.value = true
}

function snoozeAction() {
  health.notifications = true
  snoozed.value = true
}

const timeline = computed(() => [
  { tone: 'purple', title: '昨晚睡眠', detail: `记录了 ${health.today.sleep} 小时`, time: '今天' },
  { tone: 'blue', title: '今日饮水', detail: `累计 ${health.today.water} ml，目标 ${WATER_TARGET} ml`, time: '今天' },
  { tone: 'green', title: '活动与久坐', detail: `${health.today.activity} 分钟`, time: '今天' },
  {
    tone: 'orange',
    title: health.selectedPlan ? '已选晚餐' : '晚餐还没有计划',
    detail: health.selectedPlan ? health.selectedPlan.items.join('、') : '可以从智能点餐里开始',
    time: '今天',
  },
])
</script>

<template>
  <section class="page dashboard-page">
    <!-- 首屏优先呈现一个可执行动作，避免把首页做成只有数字的仪表盘。 -->
    <div class="welcome-row">
      <div><p class="eyebrow">{{ greeting }}，{{ health.profile.name }}</p><h2>先照顾好今天，再慢慢变得更好。</h2><p>{{ action.title }}：{{ action.body }}</p></div>
      <RouterLink to="/meal" class="primary-button"><Utensils :size="18" />开始智能点餐</RouterLink>
    </div>

    <div class="metric-grid">
      <MetricCard label="饮水" :value="`${health.today.water} ml`" :hint="`参考目标 ${WATER_TARGET} ml`" :progress="health.waterPercent" :icon="Droplets" tone="#2878a6" />
      <MetricCard label="睡眠" :value="`${health.today.sleep} 小时`" :hint="`记录于昨晚 · 状态${health.today.mood}`" :progress="Math.round(health.today.sleep / 8 * 100)" :icon="Moon" tone="#6755a6" />
      <MetricCard label="活动" :value="`${health.today.activity} 分钟`" :hint="`参考目标 ${ACTIVITY_TARGET} 分钟`" :progress="health.activityPercent" :icon="Activity" tone="#287b55" />
      <MetricCard label="蔬菜" :value="`${health.vegetableGrams} g`" :hint="`参考目标 300 g · 当前 ${health.vegetablePercent}%`" :progress="health.vegetablePercent" :icon="Salad" tone="#b1642d" />
    </div>

    <!-- 快捷操作、时间线和点餐计划共享 Pinia 中的今日状态。 -->
    <div class="dashboard-grid">
      <article class="panel next-action">
        <div class="panel-heading"><div><span class="section-kicker">下一步行动</span><h3>{{ actionDone ? '这一步已完成' : action.title }}</h3></div><span class="status-pill"><Sparkles :size="14" />基于今日记录</span></div>
        <p>{{ actionDone ? completedNote : action.body }}</p>
        <div class="action-buttons">
          <button class="primary-button" type="button" :disabled="actionDone" @click="completeAction"><Check :size="17" />{{ actionDone ? '已标记完成' : '标记完成' }}</button>
          <button class="secondary-button" type="button" :disabled="snoozed" @click="snoozeAction"><Clock :size="16" />{{ snoozed ? `已设置 ${reminderTime} 提醒` : `稍后提醒（${reminderTime}）` }}</button>
        </div>
      </article>

      <article class="panel water-panel">
        <div class="panel-heading"><div><span class="section-kicker">快速记录</span><h3>补充饮水</h3></div><Droplets :size="22" /></div>
        <div class="water-actions">
          <button v-for="amount in [200, 350, 500]" :key="amount" type="button" @click="health.addWater(amount)"><Plus :size="16" />{{ amount }} ml</button>
        </div>
        <small>饮水建议是一般参考，天气和活动量会影响实际需要。</small>
      </article>

      <article class="panel today-log">
        <div class="panel-heading"><div><span class="section-kicker">今日记录</span><h3>你的健康时间线</h3></div><RouterLink to="/records" class="text-link">全部记录 <ArrowRight :size="15" /></RouterLink></div>
        <ol class="timeline">
          <li v-for="item in timeline" :key="item.title">
            <span class="time">{{ item.time }}</span>
            <span class="timeline-dot" :class="item.tone" />
            <div><strong>{{ item.title }}</strong><p>{{ item.detail }}</p></div>
          </li>
          <li class="future"><span class="time">{{ reminderTime }}</span><span class="timeline-dot" /><div><strong>行动提醒</strong><p>{{ health.notifications ? '提醒已开启，到点会提示你' : '提醒已关闭，可在设置里重新打开' }}</p></div></li>
        </ol>
      </article>

      <article class="panel meal-card">
        <div class="meal-photo" role="img" aria-label="一份包含谷物、鸡肉和蔬菜的均衡餐食" />
        <div class="meal-copy"><span class="section-kicker">今天的饮食</span><h3>{{ health.selectedPlan ? health.selectedPlan.title : '晚餐还没有计划' }}</h3><p>{{ health.selectedPlan ? health.selectedPlan.items.join(' · ') : '上传食堂菜单，看看当前真正能买到的更合适选择。' }}</p><RouterLink to="/meal" class="text-link">{{ health.selectedPlan ? '查看方案' : '规划晚餐' }} <ArrowRight :size="15" /></RouterLink></div>
      </article>
    </div>
  </section>
</template>
