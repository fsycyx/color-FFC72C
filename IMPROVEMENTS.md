# 本轮改进记录（2026-12-16）

依据 `WHITEBOX_TEST_REPORT.md` 的缺陷清单逐条处理，目标是让原型在“演示可信、参数可调、边界可信”三点上站得住。所有改动都保持原有函数签名与视觉语言，未引入新运行时依赖。

## 缺陷处理

| 编号 | 原问题 | 本轮改动 | 涉及文件 |
| --- | --- | --- | --- |
| WB-01 [P1] | 方案菜名/价格/营养写死，预算和忌口不参与计算 | 重写 `buildPlans`：先按过敏原、忌口剔除菜品，再从当前菜单枚举 2–3 道组合，价格/能量/蛋白质/蔬菜量均由菜品求和；预算内无解返回空数组并提示放宽条件 | `services/mockApi.ts`、`views/SmartMealView.vue` |
| WB-02 [P1] | 医疗边界可被“饮水/睡眠”等普通关键词绕过 | 新增高风险规则表与急症规则，在知识检索**之前**拦截疾病、孕产、未成年人、进食障碍、用药、急症；急症直接给出 120 提示 | `services/mockApi.ts` |
| WB-03 [P2] | 设置页偏好不保存、导出按钮无行为 | 偏好写入 Pinia 并持久化（校验预算 5–200 元），点餐页直接使用该预算与过敏原；“导出我的数据”生成 JSON 文件下载 | `views/SettingsView.vue`、`stores/health.ts`、`views/SmartMealView.vue` |
| WB-04 [P2] | 标签“确认并记入今天”无效 | 份数改为可输入的 `v-model`，营养值按份数实时换算，确认后写入 Store 并在“最近记录”出现 | `views/RecordsView.vue`、`stores/health.ts` |
| WB-05 [P2] | localStorage 只做 JSON 语法检查 | 逐字段 Schema 校验：数值有限性与区间、枚举与长度；`setItem` 包 try/catch；`addWater` 做区间与精度约束 | `stores/health.ts` |
| WB-06 [P2] | 生产构建暴露 sourcemap | 生产模式关闭 sourcemap，调试构建保留 | `vite.config.ts` |
| WB-07 [P2] | 未知路由空白页、标题退化为 undefined | 新增 404 页面与 `/:pathMatch(.*)*` 兜底，标题回退为“页面不存在” | `views/NotFoundView.vue`、`router.ts` |
| WB-08 [P3] | 上传仅靠 `accept`，无类型/体积校验 | 新增 `checkImageFile`：MIME + 5 MB 上限 + 空文件校验，失败给出中文原因且不创建预览 URL | `services/imageUpload.ts`、两个上传页面 |
| WB-09 [P3] | 趋势页 chunk 545 kB（ECharts） | 用自研 SVG `TrendChart` 替换 ECharts，删除 `echarts` 依赖；趋势页 chunk 从 545 kB 降到约 10 kB，构建不再有体积警告 | `components/TrendChart.vue`、`views/InsightsView.vue`、`package.json` |
| WB-10 [P3] | 多处按钮无行为 | 驾驶舱“标记完成”执行对应记录（补水/活动）、“稍后提醒”开启提醒并显示时间；趋势页“采用”可切换为“已采用”；引用改为不可点击但有链接时才可跳转 | `views/DashboardView.vue`、`views/InsightsView.vue`、`views/AssistantView.vue` |
| WB-11 [P3] | 日期与趋势结论为固定演示数据 | 顶栏日期、洞察日期区间、均值/差值、蔬菜达标天数、关联观察全部由 Store 计算；没有上周数据就不写“较上周” | `App.vue`、`views/InsightsView.vue`、`views/DashboardView.vue` |
| WB-12 [P3] | 缺少 CSP 与生产安全头 | 属于托管层配置，代码侧无法声明；已在 README/本文件保留待办 | — |

## 顺带修正

- 上传 `input` 处理后清空 value，同一张图片可以重新选择。
- 智能点餐的“基于 5 个已确认菜品”“已读取今日状态”等固定文案改为读取真实状态与偏好。
- 删除健康记录页无数据来源的“主观质量”下拉，改为写入真实 `mood`；最近记录列表由状态生成。
- `clearLocalData` 同时重置偏好、标签记录、提醒开关与七日数据，避免删除后仍残留旧值。
- 深色主题补齐引用块、成功提示、已采用按钮等新增样式。

## 验证

| 项目 | 结果 |
| --- | --- |
| `pnpm run test` | 8 个文件、31 个用例通过（原 17 个用例全部保留并通过） |
| `pnpm exec vue-tsc -b` | 0 诊断 |
| `pnpm run build` | 成功，无大 chunk 警告，无 `.map` 产物 |
| 手动验收 | 设置页预算改为 18 元并刷新后保留；点餐流程按“不要辣”排除香辣牛肉，三方案价格为菜单实际求和（¥16 / ¥10 / ¥13） |

## 仍待处理

1. 真实 OCR / 模型与后端约束校验（本仓库仍为前端演示适配层）。
2. 托管层的 CSP、`X-Content-Type-Options`、HSTS，以及 SPA history fallback 配置。
3. 服务端鉴权、限流、上传文件真实类型与解码检测、日志脱敏。
4. 关键流程 E2E（Chromium/WebKit）与无障碍自动化检查尚未建立。
