// @vitest-environment jsdom

import { beforeEach, describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import DashboardView from './DashboardView.vue'
import InsightsView from './InsightsView.vue'
import NotFoundView from './NotFoundView.vue'
import RecordsView from './RecordsView.vue'
import SettingsView from './SettingsView.vue'

const stubs = { RouterLink: { template: '<a><slot /></a>' } }
const views = [
  { name: '今日驾驶舱', component: DashboardView, expectText: '下一步行动' },
  { name: '趋势洞察', component: InsightsView, expectText: '平均睡眠' },
  { name: '健康记录', component: RecordsView, expectText: '今日饮水' },
  { name: '设置与隐私', component: SettingsView, expectText: '个人偏好' },
  { name: '404 页面', component: NotFoundView, expectText: '这个页面不存在' },
]

describe('业务页面在空数据下也能渲染', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })

  it.each(views)('$name 渲染关键内容', ({ component, expectText }) => {
    const wrapper = mount(component, { global: { stubs } })
    expect(wrapper.text()).toContain(expectText)
  })
})
