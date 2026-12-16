import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig(({ mode }) => ({
  plugins: [vue()],
  server: { port: 5173 },
  // 生产构建不输出公开 sourcemap；调试构建仍保留，方便定位问题。
  build: { sourcemap: mode !== 'production' },
}))
