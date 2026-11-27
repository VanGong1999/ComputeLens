# 算力洞察平台 · Compute Insight Platform

面向学生、AI 开发者与 Infra 工程师的 GPU / NPU 决策工作台，部署到 GitHub Pages。无需前端依赖安装，构建步骤只打包站点资源。

支持国内/海外双栏报价、四方案横向比价、时长/卡数/附加费用预算、模型权重显存估算、收藏、CSV 导出、硬件与软件筛选、官方优惠条件、国产芯片版本化文档、平台目录及来源核查。收藏只保存在当前浏览器；显存工具是粗估，不是运行保证。

本轮覆盖与验收边界见 [集成验收记录](docs/implementation-status.md)，优惠和生态的逐项证据见 [调研核查记录](docs/requirements-audit.md)。

## 本地运行

```bash
npm test
npm run build
npm run serve
```

打开 <http://localhost:4173>。

## 数据更新

`npm run update:data` 会：

1. 读取 rentgpu.link 公开价格 JSON 和 GPU价网公开平台页面；
2. 逐条保留报价来源、原始时间、计费方式与条件；
3. 发现并检查平台官网、定价/优惠/RSS 入口；
4. 用有限并发、超时和错误记录维护采集状态；
5. 将市场汇总与实际报价区分，未知配置/库存保留为空，不把卡型数当库存。

聚合站报价标注为二手报价，不能视为本站已登录各平台验证。缺失字段不会补造；失败时保留有来源的历史记录，不刷新它们的原始报价时间。优惠和兼容知识位于 knowledge.json，属于人工核查资料，不会因价格任务执行而自动视为已重新验证。没有账号领券或租用 GPU/NPU 做实测。

GitHub Actions 计划每 15 分钟运行，浏览器每 5 分钟检查快照；任务排队和上游周期会影响实际时效。RSS 只能抓取确实发现的订阅源，不能替代私有库存 API。

## GitHub Pages

将仓库推送到 GitHub 后，在 Settings → Pages → Source 选择 GitHub Actions。`deploy.yml` 在分支更新或采集工作流成功后执行测试、构建并发布 dist/。后者避免 GITHUB_TOKEN 自动提交不触发 push 工作流导致线上数据不更新。

## 目录

- `index.html`：页面结构与信息架构
- `dashboard.css`：响应式、高信息密度工作台
- `app.js`：筛选、排序、详情抽屉与实时状态交互
- `src/decision.mjs`：筛选、预算、CSV 和外链校验
- `src/ingestion.mjs`：来源解析、平台发现、采集与失败处理
- `data/knowledge.json`：优惠、版本化生态与官方指南
- `data/catalog.json`：报价目录与同步元数据
- `scripts/update-data.mjs`：采集入口
- `.github/workflows/`：定时更新与 GitHub Pages 部署

报价归属：rentgpu.link（CC BY 4.0）及 GPU价网；页面保留来源链接。请勿将未知字段当作零成本、无库存或已确认兼容。
