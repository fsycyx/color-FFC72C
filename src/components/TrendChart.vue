<script setup lang="ts">
import { computed } from 'vue'

/**
 * 轻量 SVG 趋势图：只画折线/柱状和网格，替代 500 kB 级的图表运行时。
 * 数据点通过原生 <title> 提供悬停提示，不依赖额外脚本。
 */
const props = defineProps<{
  labels: string[]
  values: number[]
  unit: string
  color: string
  type: 'line' | 'bar'
  name: string
}>()

const width = 640
const height = 280
const padding = { top: 24, right: 18, bottom: 30, left: 46 }

const innerWidth = width - padding.left - padding.right
const innerHeight = height - padding.top - padding.bottom

const maxValue = computed(() => {
  const max = Math.max(...props.values, 1)
  const magnitude = 10 ** Math.floor(Math.log10(max))
  return Math.ceil((max / magnitude) * 1.2) * magnitude
})

const ticks = computed(() =>
  [0, 0.25, 0.5, 0.75, 1].map((ratio) => {
    const value = maxValue.value * ratio
    return { value, label: value >= 100 ? String(Math.round(value)) : String(Math.round(value * 10) / 10) }
  }),
)

const toY = (value: number) => padding.top + innerHeight - (value / maxValue.value) * innerHeight
const toX = (index: number) => {
  if (props.type === 'bar') return padding.left + (innerWidth * (index + 0.5)) / Math.max(props.values.length, 1)
  if (props.values.length === 1) return padding.left + innerWidth / 2
  return padding.left + (innerWidth * index) / (props.values.length - 1)
}

const points = computed(() => props.values.map((value, index) => ({ x: toX(index), y: toY(value) })))

const linePath = computed(() =>
  points.value.map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(' '),
)

const areaPath = computed(() => {
  if (!points.value.length) return ''
  const baseline = padding.top + innerHeight
  const first = points.value[0]
  const last = points.value[points.value.length - 1]
  return `${linePath.value} L${last.x.toFixed(1)},${baseline} L${first.x.toFixed(1)},${baseline} Z`
})

const barWidth = computed(() => Math.max(8, Math.min(34, (innerWidth / Math.max(props.values.length, 1)) * 0.45)))
const baselineY = padding.top + innerHeight

// 屏幕阅读器读不到图形，用一句话把每天数值读出来。
const ariaSummary = computed(() => {
  const parts = props.labels.map((label, index) => `${label} ${props.values[index] ?? 0} ${props.unit}`)
  return `${props.name}近七日趋势：${parts.join('，')}`
})
</script>

<template>
  <svg class="trend-chart" :viewBox="`0 0 ${width} ${height}`" preserveAspectRatio="xMidYMid meet" role="img" :aria-label="ariaSummary">
    <g>
      <line v-for="tick in ticks" :key="`grid-${tick.value}`" class="grid-line" :x1="padding.left" :x2="width - padding.right" :y1="toY(tick.value)" :y2="toY(tick.value)" />
      <text v-for="tick in ticks" :key="`tick-${tick.value}`" class="axis-label" :x="padding.left - 8" :y="toY(tick.value) + 3" text-anchor="end">{{ tick.label }}</text>
    </g>

    <g v-if="type === 'line'">
      <path :d="areaPath" :fill="color" opacity="0.12" />
      <path :d="linePath" fill="none" :stroke="color" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" />
      <circle v-for="(point, index) in points" :key="`dot-${index}`" :cx="point.x" :cy="point.y" r="4.5" fill="#fff" :stroke="color" stroke-width="2.5">
        <title>{{ labels[index] }}：{{ values[index] }} {{ unit }}</title>
      </circle>
    </g>

    <g v-else>
      <rect v-for="(point, index) in points" :key="`bar-${index}`" :x="point.x - barWidth / 2" :y="point.y" :width="barWidth" :height="Math.max(2, baselineY - point.y)" :fill="color" rx="3">
        <title>{{ labels[index] }}：{{ values[index] }} {{ unit }}</title>
      </rect>
    </g>

    <g>
      <text v-for="(label, index) in labels" :key="`x-${index}`" class="axis-label" :x="toX(index)" :y="height - 10" text-anchor="middle">{{ label }}</text>
    </g>
  </svg>
</template>
