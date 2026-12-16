// @vitest-environment jsdom

import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { defineComponent } from 'vue'
import App from '../App.vue'
import TrendChart from '../components/TrendChart.vue'
import { useTheme } from '../composables/useTheme'

const Blank = defineComponent({ template: '<div>ok</div>' })

function makeRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component: Blank, meta: { title: '今日' } },
      { path: '/:pathMatch(.*)*', component: Blank, meta: { title: '页面不存在' } },
    ],
  })
}

beforeAll(() => {
  // jsdom 没有 matchMedia，主题模块首次初始化时会用到。
  if (!window.matchMedia) {
    window.matchMedia = ((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    })) as unknown as typeof window.matchMedia
  }
})

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
  document.body.innerHTML = '<meta name="theme-color" content="#f6f8f5" />'
})

describe('无障碍基线', () => {
  it('提供跳到主内容的链接，主内容区可被聚焦', async () => {
    const router = makeRouter()
    await router.push('/')
    await router.isReady()
    const wrapper = mount(App, { global: { plugins: [router] } })
    const skip = wrapper.find('a.skip-link')
    expect(skip.exists()).toBe(true)
    expect(skip.attributes('href')).toBe('#main-content')
    const main = wrapper.find('main#main-content')
    expect(main.exists()).toBe(true)
    expect(main.attributes('tabindex')).toBe('-1')
  })

  it('移动端导航按钮暴露 aria-expanded，并可用 Esc 关闭', async () => {
    const router = makeRouter()
    await router.push('/')
    await router.isReady()
    const wrapper = mount(App, { global: { plugins: [router] } })
    const button = wrapper.find('.menu-button')
    expect(button.attributes('aria-expanded')).toBe('false')
    expect(button.attributes('aria-controls')).toBe('app-sidebar')

    await button.trigger('click')
    expect(button.attributes('aria-expanded')).toBe('true')

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await wrapper.vm.$nextTick()
    expect(button.attributes('aria-expanded')).toBe('false')
    wrapper.unmount()
  })

  it('趋势图把每天的数值写进 aria-label', () => {
    const wrapper = mount(TrendChart, {
      props: {
        labels: ['12-10', '12-11'],
        values: [1800, 1500],
        unit: 'ml',
        color: '#1f8a5b',
        type: 'bar',
        name: '饮水',
      },
    })
    const label = wrapper.find('svg').attributes('aria-label') ?? ''
    expect(label).toContain('饮水近七日趋势')
    expect(label).toContain('12-10 1800 ml')
    expect(label).toContain('12-11 1500 ml')
  })

  it('切换主题时同步 meta[name=theme-color]', () => {
    const { setTheme } = useTheme()
    setTheme('dark')
    expect(document.querySelector('meta[name="theme-color"]')?.getAttribute('content')).toBe('#111713')
    setTheme('light')
    expect(document.querySelector('meta[name="theme-color"]')?.getAttribute('content')).toBe('#f6f8f5')
  })
})
