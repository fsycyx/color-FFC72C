<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import { AlertTriangle, Bell, Check, Database, Download, Eye, LockKeyhole, ShieldCheck, Trash2, UserRound } from 'lucide-vue-next'
import { useHealthStore } from '../stores/health'

const health = useHealthStore()
const name = ref(health.profile.name)
const budget = ref(health.profile.budget)
const avoid = ref(health.profile.avoid)
const allergens = ref<string[]>([...health.profile.allergens])
const feedback = ref('')
const showConfirm = ref(false)
const allergenOptions = ['花生', '坚果', '乳制品', '蛋', '大豆', '甲壳类']
let saveFeedbackTimer: number | undefined

/** 统一的轻提示：保存、导出、清除都复用同一块文字位，不用弹窗打扰。 */
function flash(message: string) {
  feedback.value = message
  window.clearTimeout(saveFeedbackTimer)
  saveFeedbackTimer = window.setTimeout(() => {
    feedback.value = ''
  }, 2200)
}

function save() {
  const parsedBudget = Number(budget.value)
  if (!Number.isFinite(parsedBudget) || parsedBudget < 5 || parsedBudget > 200) {
    flash('预算请填写 5 到 200 元之间的数字。')
    return
  }
  // 偏好写入 Pinia 后立即持久化，刷新页面不会丢失，点餐页也会使用同一份约束。
  health.updateProfile({
    name: name.value,
    budget: parsedBudget,
    avoid: avoid.value,
    allergens: [...allergens.value],
  })
  flash('偏好已保存，点餐页会按新预算与过敏信息筛选。')
}

function exportData() {
  const snapshot = health.exportSnapshot()
  const fileName = `餐衡数据-${new Date().toISOString().slice(0, 10)}.json`
  const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = fileName
  anchor.click()
  URL.revokeObjectURL(url)
  flash(`已导出 ${fileName}，内容只包含你在本机记录的数据。`)
}

function clearData() {
  // 删除动作必须由二次确认触发；Store 负责清理持久化数据并恢复空状态。
  health.clearLocalData()
  name.value = health.profile.name
  budget.value = health.profile.budget
  avoid.value = health.profile.avoid
  allergens.value = [...health.profile.allergens]
  showConfirm.value = false
  flash('本地记录与偏好已删除。')
}

onBeforeUnmount(() => window.clearTimeout(saveFeedbackTimer))
</script>

<template>
  <section class="page settings-page">
    <div class="page-intro"><div><span class="eyebrow">个人资料与数据控制</span><h2>设置与隐私</h2><p>你可以随时修改偏好、关闭提醒、导出或删除本地记录。</p></div></div>
    <div v-if="feedback" class="alert success"><Check :size="17" /><span>{{ feedback }}</span></div>
    <!-- 偏好、隐私和健康边界分区展示，敏感操作使用二次确认。 -->
    <div class="settings-layout">
      <nav class="settings-nav"><a href="#profile" class="active"><UserRound />个人偏好</a><a href="#privacy"><LockKeyhole />隐私与数据</a><a href="#boundary"><ShieldCheck />健康边界</a></nav>
      <div class="settings-content">
        <article id="profile" class="panel settings-section"><div class="settings-title"><UserRound /><div><h3>个人偏好</h3><p>这些信息用于筛选点餐方案，不代表医学档案。</p></div></div><div class="form-grid"><label>显示名称<input v-model="name" maxlength="20" /></label><label>单餐常用预算<input v-model.number="budget" type="number" min="5" max="200" /><span class="input-suffix">元</span></label><label class="full-field">饮食偏好与忌口<textarea v-model="avoid" rows="3" maxlength="200" /></label><fieldset class="full-field"><legend>已知食物过敏</legend><div class="check-grid"><label v-for="item in allergenOptions" :key="item"><input v-model="allergens" type="checkbox" :value="item" />{{ item }}</label></div><small>勾选后会直接从点餐方案中剔除含该过敏原的菜品。严重过敏者仍需查看实物配料并向商家确认交叉污染风险。</small></fieldset></div><button class="primary-button" type="button" @click="save"><Check :size="17" />保存偏好</button></article>
        <article id="privacy" class="panel settings-section"><div class="settings-title"><LockKeyhole /><div><h3>隐私与数据</h3><p>演示版记录仅保存在当前浏览器。</p></div></div><div class="setting-row"><span class="setting-icon"><Bell /></span><div><strong>健康行动提醒</strong><p>在你设定的时间显示饮水、久坐与记录提醒。</p></div><label class="switch"><input v-model="health.notifications" type="checkbox" /><i /></label></div><div class="setting-row"><span class="setting-icon"><Eye /></span><div><strong>改进匿名体验数据</strong><p>默认关闭；开启后仍只统计功能使用次数，不上传健康记录或图片。</p></div><label class="switch"><input v-model="health.improvementOptIn" type="checkbox" /><i /></label></div><div class="data-actions"><button class="secondary-button" type="button" @click="exportData"><Download />导出我的数据</button><button class="danger-button" type="button" @click="showConfirm = true"><Trash2 />删除本地数据</button></div><p class="data-note"><Database :size="15" />导出文件包含偏好、今日记录、七日趋势、已选餐食与标签记录，格式为 JSON。</p></article>
        <article id="boundary" class="panel settings-section boundary-section"><div class="settings-title"><ShieldCheck /><div><h3>健康边界</h3><p>餐衡适用于普通成年人的日常健康信息管理。</p></div></div><div class="boundary-grid"><div><strong>可以做</strong><ul><li>整理一般膳食与生活方式资料</li><li>估算食物营养范围</li><li>记录并总结用户主动输入的数据</li><li>发现约束冲突和潜在过敏原</li></ul></div><div><strong>不会做</strong><ul><li>诊断、治疗或预测疾病</li><li>制定疾病饮食和用药方案</li><li>承诺精准减重或营养结果</li><li>替代医生或注册营养师</li></ul></div></div><div class="medical-notice"><AlertTriangle /><p>涉及疾病、孕产期、未成年人、进食障碍或急性不适时，系统会停止个性化建议并建议咨询专业人员。如有紧急症状，请立即联系当地急救服务。</p></div></article>
      </div>
    </div>
    <div v-if="showConfirm" class="modal-backdrop" @click.self="showConfirm = false"><div class="confirm-dialog"><span class="danger-icon"><Trash2 /></span><h3>删除全部本地记录？</h3><p>这会清除今日记录、已选餐食、标签记录和偏好数据。此操作无法撤销。</p><div><button class="secondary-button" @click="showConfirm = false">取消</button><button class="danger-button" @click="clearData">确认删除</button></div></div></div>
  </section>
</template>
