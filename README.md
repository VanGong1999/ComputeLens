# 算力洞察平台 · Compute Insight Platform

面向 AI Infra 工程师的 GPU / NPU 资源搜索、比价与国产算力生态决策平台。项目是零构建静态站点，可直接部署到 GitHub Pages。

当前目录包含 `plan.md` 中的国内 GPU 租赁、分布式算力、智算平台、公有云和海外平台目录，并为每个平台提供官网或可核验来源链接。首页的实时拓扑、RSS 事件流、平台目录和报价列表都直接读取 `data/catalog.json` 与 `data/platforms.json`。

## 本地运行

```bash
npm test
npm run serve
```

打开 <http://localhost:4173>。

## 数据更新

`npm run update:data` 会：

1. 抓取公开的 GPU 算力雷达 HTML 平台表；
2. 解析平台、卡型、最低时租、在架数量、抓取时间和平台链接；
3. 抓取并解析公开 RSS；
4. 探测平台目录中的官网状态；
5. 用实时结果覆盖同平台同卡型种子数据，抓不到的来源保留上一版并标记 `待核实`。

当前采集器不登录、不绕过验证、不破解接口；各平台页面结构不统一，无法直接公开解析的价格会保留种子值并展示来源状态。GitHub Actions 每 15 分钟运行一次，浏览器打开页面后每 5 分钟自动刷新目录，不需要用户先输入搜索词；同时支持手动触发。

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
