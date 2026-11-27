# 算力洞察平台 · ComputeLens

面向学生、AI 开发者与 AI Infra 工程师的 GPU / NPU 租用比价与选型平台。先看最低参考价，再核对显存、性能口径、计费条件与部署资料，最后跳转供应商官网租用。

[在线网站](https://vangong1999.github.io/ComputeLens/) · [显卡资料](https://vangong1999.github.io/ComputeLens/gpus.html) · [算力成本排行](https://vangong1999.github.io/ComputeLens/value.html) · [行情终端](https://vangong1999.github.io/ComputeLens/terminal.html)

## 页面预览

以下是本项目实际构建产物的浏览器截图，非设计稿。报价与覆盖数量会随采集变化。

### 资源市场：各型号最低参考价与国内外分栏

![算力资源市场](docs/screenshots/index-desktop.png)

### 单位算力成本：按统一性能口径比较

![单位算力成本排行](docs/screenshots/value-desktop.png)

### 显卡资料：硬件规格、适用任务与官方依据

![显卡资料库](docs/screenshots/gpus-desktop.png)

### 平台对比：价格之外的服务条款

![平台服务条款对比](docs/screenshots/providers-desktop.png)

### 行情终端：分布统计与真实快照历史

![GPU行情终端](docs/screenshots/terminal-desktop.png)

[查看手机端截图](docs/screenshots/market-mobile.png)

## 九个页面，围绕租用决策组织

| 页面 | 功能 |
| --- | --- |
| 资源市场 index.html | 每个型号的最低参考价；国内与海外分栏；按预算、显存、卡数、硬件、网络和软件筛选；分页、收藏、CSV |
| 方案比价 compare.html | 最多四个方案、17 项维度；卡时费用、卡数与附加费用预算；模型显存估算；跨页保存选择 |
| 显卡资料 gpus.html | 架构、显存类型、带宽、FP16/FP32、功耗、互联、形态、用途与限制；可分享的型号详情链接 |
| 算力性价比 value.html | FP16 Tensor 稠密、FP32 峰值、显存容量三种独立单位成本排行；地区、按量与竞价筛选 |
| 行情终端 terminal.html | 全部报价型号的最低/中位/最高价、报价数、最低价平台；真实历史与同来源涨跌 |
| 平台对比 providers.html | 三平台并排核对计费、存储、网络、多卡、镜像、退款、发票和优惠；研究档案及完整目录 |
| 优惠免费 deals.html | 免费卡时、学生认证、会员与充值优惠；资格、期限、限制和原文 |
| 部署指南 guides.html | CUDA/CANN、torch_npu、vLLM、SGLang 版本资料；迁移与选型指南 |
| 库存工具 watch.html | 本地库存监控与可选租用脚本说明；密钥不进入网页 |

当前研究数据包含 **54 条显卡/形态档案、12 家重点平台条款、17 条优惠记录、14 条官方指南**。采集快照覆盖 337 个平台/服务入口、176 个有报价平台、118 个报价型号、1,306 条报价。数量是本轮快照，不代表所有型号都有完整硬件规格或实时库存。

### 怎样使用

1. 在市场输入型号，或者选择“学生实验 / 绘图 / 大模型推理 / 昇腾适配”快捷筛选。
2. 查看显存与价格，勾选“加入对比”。进入方案比价页填写任务时长、计划卡数和额外存储/流量费用。
3. 到显卡资料页确认型号形态和适用任务。理论 TFLOPS 不代表你的模型 tokens/s。
4. 在平台对比和优惠页核对停机计费、存储、退款、资格与有效期。
5. 点击“平台官网”核对实际机器、库存、最终价格后租用。

## 打开即有数据

HTML 在构建时直接写入首屏报价与内嵌快照，不依赖网络 JSON 成功才出现内容。交互加载后先使用快照，后台检查更新；网络失败仍能筛选已有报价。较旧的网络响应不会覆盖较新的本地快照。

- 浏览器每 **5 分钟**检查更新；手动按钮可立即检查。
- Actions 计划每 **15 分钟**采集。实际时效受上游刷新、网络和任务排队影响，并非所有供应商秒级库存。
- JS/CSS 采用内容指纹，避免旧 bindFilters 脚本配上新版 DOM。
- 缓存 HTML 引用失效资源时，内联恢复逻辑检查 version.json，尝试一次最新发布版本；失败时保留静态报价，不无限刷新。
- 各页面只绑定存在的控件，缺少别的页面元素不会阻断初始化。
- 收藏与对比保存在当前浏览器，不会跨账号或设备同步。

## 价格、性能与历史口径

**参考报价**来自 [rentgpu.link 公开 API](https://rentgpu.link/api/prices)（CC BY 4.0）和 [GPU价网](https://gpuprice.cn/)。本站逐个平台读取公开主页、发现价格/活动/RSS 入口；聚合报价仍标为二手来源，官网可访问不等于已验证下单价。

**单位成本**使用人民币/单GPU小时价除以同口径容量或性能。FP16 榜采用稠密 Tensor/矩阵峰值，区分累加精度时使用 FP32 累加。不会把稀疏峰值、INT8 TOPS、整机价格和单卡价格混合。具体 PCIe/SXM、显存或共享切片不明确时不强行匹配性能。详见 [显卡参数口径与出处](docs/gpu-spec-methodology.md)。

**历史**每小时保留最后一次真实采集的快照，最多保留48个小时采样点。同来源、平台、型号、地区和计费类型的报价组有重复歧义时，不计算涨跌，避免上游行顺序变化产生假降价。首次只有一个快照时显示“历史积累中”。最低价曲线可能因供应商集合改变而波动，不能视为单一实例的连续成交价。

**未知字段**保持未知：CPU、内存、磁盘、正式包月价、驱动和实例互联等不凭芯片名称推测。按小时连续运行720小时的估算不是正式包月价格。优惠和兼容资料注明人工核查日期，不随价格任务自动延长有效期。

## 本地开发

需要 **Node.js 22+**。没有第三方运行时依赖，无需安装前端框架。

~~~sh
npm test
npm run build
npm run serve
~~~

打开 [http://localhost:4173](http://localhost:4173)。如端口被占用：

~~~sh
PORT=4174 npm run serve
~~~

服务器仅提供 dist/。源码修改后重新运行 npm run build，再刷新页面。根目录 index.html 是本地跳转入口；直接双击 HTML 只能可靠查看静态内容，ES modules 与自动刷新请使用 HTTP 地址。

### 更新数据

~~~sh
npm run update:data
npm run build
~~~

采集器按受限并发读取公开来源，设置超时、体积限制和错误记录；失败时保留可追溯历史报价及其原始时间。RSS 仅使用页面真实声明的 feed，不替代登录后的私有库存接口。

data/catalog.json 中 meta.coverage 是实际采集数量，sourceHealth 和 errors 保存逐来源状态。GPU价网市场摘要单独存储，不把其汇总数冒充本站已抓取报价数量。

## 库存监控与可选租用

~~~sh
npm run watch:gpu -- --help
npm run watch:gpu -- --config config/watch.example.json --dry-run
~~~

默认读取本地多平台目录，只输出线索、不付费。官方实时监控与可选租用目前实现 **Vast.ai**；配置可指定型号列表、卡数、最低显存、小时预算、最长等待和轮询次数。使用其他平台时不会猜测下单接口。

真实租用需显式 --execute、完整配置及环境变量中的账户凭据。创建请求不会自动重试；持久日志阻止重复创建，不确定结果必须先在官网核对。预算筛选不是最终账单硬上限。没有在开发或测试时启动付费实例。

详细说明：[GPU watcher](docs/gpu-watcher.md) · [示例配置](config/watch.example.json)。

## GitHub Pages 部署

1. 推送到仓库的默认分支。
2. 在 Settings → Pages → Source 选择 **GitHub Actions**。
3. Deploy to GitHub Pages 会先测试，再构建并发布 dist/。
4. Live catalog refresh 定时更新并提交 catalog.json、platforms.json、history.json。
5. 采集工作流成功后由 workflow_run 再触发部署，避免机器人提交不触发 push 工作流的问题。

如部署失败，先查看 Actions 中失败步骤。请勿把整个源码目录当成构建产物上传；发布目录应为 dist/。库存工具凭据只用于你自己的本地进程，不要提交到仓库或放进前端。

## 主要目录

| 路径 | 职责 |
| --- | --- |
| templates/sections.html、src/site-pages.mjs | 页面结构与九页配置 |
| app.js、src/screens.mjs | 页面交互、快照加载、排名和资料展示 |
| src/decision.mjs、src/market.mjs | 筛选、预算、排名和历史计算 |
| scripts/build.mjs、src/recovery-script.mjs | 静态内容、内嵌数据、资产指纹与缓存恢复 |
| src/ingestion.mjs、scripts/update-data.mjs | 公开来源采集和错误回退 |
| data/gpu-specs.json | 一手显卡参数及严格报价名称映射 |
| data/provider-profiles.json | 平台条款研究与官方来源 |
| data/knowledge.json | 优惠、版本化生态与指南 |
| data/history.json | 实际采集的历史快照 |
| src/reservation.mjs、scripts/watch-gpu.mjs | 官方库存接口、预算与可选租用 |
| docs/screenshots/ | README 使用的实际页面截图 |

[平台研究证据](docs/provider-research.md) · [本轮集成验收记录](docs/multipage-validation.md)

当前没有实机 GPU/NPU 吞吐基准，没有验证所有供应商的私有库存或所有模型的训练兼容性。页面不会用虚构分数、模拟涨跌或假库存填补这些缺口。
