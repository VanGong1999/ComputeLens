# 极智算力雷达 · JYGPU Infra Radar

面向 AI Infra 工程师的 GPU / NPU 资源搜索、比价与国产算力生态决策平台。项目是零构建静态站点，可直接部署到 GitHub Pages。

## 本地运行

```bash
npm test
npm run serve
```

打开 <http://localhost:4173>。

## 数据更新

`npm run update:data` 会探测公开数据来源，更新 `data/catalog.json` 的同步时间与来源健康状态。当前目录内的报价是可审计的种子数据；自动化采集器保留上一版数据，避免单个站点限流或结构变化导致整站空白。GitHub Actions 每天 08:00（北京时间）运行一次，也支持手动触发。

## GitHub Pages

将仓库推送到 GitHub 后，在 Settings → Pages → Source 选择 GitHub Actions。`deploy.yml` 会在 `master` 或 `main` 分支更新时发布站点。

## 目录

- `index.html`：页面结构与信息架构
- `styles.css`：高信息密度的深色霓虹仪表盘视觉系统
- `app.js`：筛选、排序、详情抽屉与实时状态交互
- `src/data-utils.mjs`：可测试的数据标准化、过滤、排序与统计逻辑
- `data/catalog.json`：报价目录与同步元数据
- `scripts/update-data.mjs`：公开来源探测与数据更新时间刷新
- `.github/workflows/`：每日更新与 GitHub Pages 部署
