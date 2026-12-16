<script setup lang="ts">
import { RouterLink } from 'vue-router'
import { ArrowLeft, Compass } from 'lucide-vue-next'
</script>

<template>
  <section class="page not-found-page">
    <div class="panel not-found">
      <Compass :size="34" />
      <span class="section-kicker">404</span>
      <h2>这个页面不存在</h2>
      <p>链接可能已经失效，或者地址输入有误。你可以回到今日驾驶舱，或直接从导航里选择要做的任务。</p>
      <RouterLink to="/" class="primary-button"><ArrowLeft :size="17" />回到今日</RouterLink>
    </div>
  </section>
</template>
