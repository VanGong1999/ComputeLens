# 算力洞察平台 · ComputeLens

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

面向学生、AI 开发者与 AI Infra 工程师的 GPU / NPU 租用比价与选型平台。先看最低参考价，再核对显存、性能口径、计费条件与部署资料，最后跳转供应商官网租用。

[在线网站](https://vangong1999.github.io/ComputeLens/) · [显卡资料](https://vangong1999.github.io/ComputeLens/gpus.html) · [算力成本排行](https://vangong1999.github.io/ComputeLens/value.html) · [行情终端](https://vangong1999.github.io/ComputeLens/terminal.html)

我在 [**X @huahua11022**](https://x.com/huahua11022) 分享 AI 前沿资讯、AI Agent 开发和 AI Infra 实践，也聊大模型实测和 GPU 选型。欢迎关注！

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

### 官方直采：来源筛选、原币价格和多卡起租条件

![官方直采报价与计费条件](docs/screenshots/direct-prices.png)

### 费用计算器：GPU、存储、流量与预算明细

![GPU费用计算器](docs/screenshots/calculator-desktop.png)

### 工具导航与服务器命令

![官方工具导航](docs/screenshots/tools-desktop.png)

![Cursor与Codex远程目录维护](docs/screenshots/commands-desktop.png)

### 模型选卡与库存提醒

![模型选卡](docs/screenshots/recommend-desktop.png)

![库存提醒](docs/screenshots/inventory-desktop.png)

## 十四个页面，围绕租用决策组织

| 页面 | 功能 |
| --- | --- |
| 资源市场 index.html | 每个型号的最低参考价；国内与海外分栏；按预算、显存、卡数、硬件、网络和软件筛选；分页、收藏、CSV |
| 方案比价 compare.html | 最多四个方案、17 项维度；卡时费用、卡数与附加费用预算；模型显存估算；跨页保存选择 |
| 费用计算器 calculator.html | 导入实际报价、整机数量校验、按时/包月、开机进位、免费存储、优惠券抵扣、存储保留、流量、附加费用、折扣税费、预算余额、方案链接与明细导出 |
| 显卡资料 gpus.html | 架构、显存类型、带宽、FP16/FP32、功耗、互联、形态、用途与限制；可分享的型号详情链接 |
| 算力性价比 value.html | FP16 Tensor 稠密、FP32 峰值、显存容量三种独立单位成本排行；地区、按量与竞价筛选 |
| 行情终端 terminal.html | 全部报价型号的最低/中位/最高价、报价数、最低价平台；真实历史与同来源涨跌 |
| 平台对比 providers.html | 三平台并排核对计费、存储、网络、多卡、镜像、退款、发票和优惠；研究档案、完整目录及 plan.md / GPU价网覆盖核查 |
| 优惠免费 deals.html | 免费卡时、学生认证、会员与充值优惠；资格、期限、限制和原文 |
| 部署指南 guides.html | CUDA/CANN、torch_npu、vLLM、SGLang 版本资料；迁移与选型指南 |
| 模型选卡 recommend.html | 输入参数规模、精度、上下文、并发与任务类型，按显存门槛和当前报价推荐 GPU；结果可带入费用计算器 |
| 库存提醒 inventory.html | 按型号、显存、预算和供应商查看库存信号；区分官方实时 API、来源报告状态和历史快照；保存浏览器本地补货提醒 |
| 工具导航 tools.html | vLLM、SGLang、模型仓库、国产生态与远程开发的官方入口，按类别和关键词搜索 |
| 服务器命令 commands.html | GPU/NPU检查、SSH、传输、环境部署、Cursor/Codex目录检查、备份与按需删除；复制命令及官方依据 |
| 库存工具 watch.html | 本地库存监控与可选租用脚本说明；密钥不进入网页 |

当前研究数据包含 **54 条显卡/形态档案、13 家重点平台条款、18 条优惠记录、14 条官方指南**。2026-11-28 最新快照覆盖 337 个平台/服务入口、179 个有报价平台、184 个报价型号、1,844 条报价，其中 **24 家供应商的647条官方直采报价 + 1,194条聚合补缺报价 + 3条注明原始时间的历史直采报价**。数量会随采集变化，不代表所有型号都有完整硬件规格或实时库存。

### 怎样使用

1. 在市场输入型号，或者选择“学生实验 / 绘图 / 大模型推理 / 昇腾适配”快捷筛选。
2. 查看显存与价格，勾选“加入对比”。进入方案比价页填写任务时长、计划卡数和额外存储/流量费用。
3. 到显卡资料页确认型号形态和适用任务。理论 TFLOPS 不代表你的模型 tokens/s。
4. 在平台对比和优惠页核对停机计费、存储、退款、资格与有效期。
5. 点击“平台官网”核对实际机器、库存、最终价格后租用。

### GPU 费用计算器

点击报价卡片的“计算费用”，可直接把来源价格和整机起租卡数带入 [费用计算器](https://vangong1999.github.io/ComputeLens/calculator.html)。也可以手动输入实际单价。GPU费、免费额度后的存储费、优惠券、流量、开机附加费和一次性费用分别列出，额外折扣仅用于GPU部分，税费作用于折后小计。

按时模式假设每天一次开机，每次按所选计费粒度向上取整；包月模式输入真实包月单价，按完整30天周期估算。720小时的乘法不等于平台提供的正式包月价。存储保留天数独立于开机时间，未填写的额外费用按0计入，需自行核实。可复制包含所有输入的方案链接，也可导出JSON明细。

### 服务器命令与远程开发清理

模型选卡页给出工程估算，不替代真实压测；库存提醒页不把历史报价冒充实时库存。只有带“官方实时 API”标记的记录才可作为实时库存信号；跨平台公开库存没有统一 API，登录或密钥保护的控制台仍需在供应商官网核对。

命令页提供可复制示例，不连接服务器、不执行清理。使用前确认SSH目标、当前用户和路径。用户级 `.codex`、`.cursor`，项目内同名目录与 `.cursor-server` 远程运行时作用不同；配置、历史、认证和项目规则可能在其中，按指南先检查、备份，再选择明确目录执行交互式删除。自定义 `CODEX_HOME` 需要单独确认路径；删除目录不能替代云端密钥撤销。

## 打开即有数据

HTML 在构建时直接写入首屏报价与内嵌快照，不依赖网络 JSON 成功才出现内容。交互加载后先使用快照，后台检查更新；网络失败仍能筛选已有报价。较旧的网络响应不会覆盖较新的本地快照。

- 浏览器每 **5 分钟**检查更新；手动按钮可立即检查。
- Actions 计划每 **15 分钟**采集。实际时效受上游刷新、网络和任务排队影响，并非所有供应商秒级库存。
- JS/CSS 采用内容指纹，避免旧 bindFilters 脚本配上新版 DOM。
- 缓存 HTML 引用失效资源时，内联恢复逻辑检查 version.json，尝试一次最新发布版本；失败时保留静态报价，不无限刷新。
- 各页面只绑定存在的控件，缺少别的页面元素不会阻断初始化。
- 收藏与对比保存在当前浏览器，不会跨账号或设备同步。

## 价格、性能与历史口径

**官方直采优先，聚合报价补缺**：采集器逐家读取已适配的供应商官方公开价格页或接口。同平台、卡型、显存、地区与计费方式匹配时，官方价格优先，即使聚合站显示更低价也不会覆盖它。需要登录或密钥、访问失败、页面无法解析，以及尚未取得相应规格公开价格的条目，使用 [rentgpu.link 公开 API](https://rentgpu.link/api/prices)（CC BY 4.0）和 [GPU价网](https://gpuprice.cn/) 补缺。

报价卡片、方案详情与排行分别标注 **官方页面直采 / 官方接口直采 / 聚合补缺**，可筛选只看官方。聚合补缺保留原始来源、原始报价时间、本站获取时间和补缺原因；官网可访问不等于取得直采价格。官方时间是本站观察价格的时间，不冒充供应商调价时刻。成功抓取官网不代表所有配置有库存。

本轮成功直采：优云智算、丹摩 DAMODEL、Featurize、共绩算力、极智算、算家云、RunPod、Lambda、Hyperstack、Verda、Nebius、OVHcloud、算力自由、D算力（亿速云）、星海智算、Gitee AI、仙宫云、Modal、Beam、JarvisLabs、Thunder Compute、SaladCloud、Paperspace、骋风算力。智星云本轮超时，保留历史直采或聚合补缺并标明时间。AutoDL/恒源云等匿名接口需要认证的平台使用聚合补缺；TensorDock 的2024年典型价表只保存为历史参考，不作为当前直采价。具体依据见 [国内适配器核查](docs/direct-domestic.md) 和 [海外适配器核查](docs/direct-international.md)，以及本轮 [国内5家扩展](docs/direct-domestic-extra.md) / [海外6家扩展](docs/direct-international-extra.md)。

外币官方价格保留原币金额，并使用 [Frankfurter 参考汇率](https://frankfurter.dev/) 换算人民币，记录汇率日期与来源。汇率请求失败时只允许使用七天以内已保存的参考汇率；没有有效汇率则不将该外币报价放入人民币排行。换汇手续费、税费与附加资源费须以平台结算为准。详见 [直采与补缺机制](docs/direct-pricing.md)。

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

平台对比页显示覆盖核查，完整逐页结果保存在 data/coverage-audit.json。本地存在 plan.md 时读取本地计划；GitHub 干净检出没有该文件时，自动使用已提交的 data/platform-plan.txt（33个平台），避免定时任务因私有计划未提交而失败。需要扩展计划平台时同步更新这份清单。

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
4. Live catalog refresh 定时更新并提交 catalog.json、platforms.json、history.json、coverage-audit.json。
5. 采集工作流成功后由 workflow_run 再触发部署，避免机器人提交不触发 push 工作流的问题。

发布产物使用运行ID与重试次数组成的独立名称，并在部署前等待产物元数据可读，避免首次读取未找到产物、重跑出现同名产物冲突。

如部署失败，先查看 Actions 中失败步骤。请勿把整个源码目录当成构建产物上传；发布目录应为 dist/。库存工具凭据只用于你自己的本地进程，不要提交到仓库或放进前端。

## 主要目录

| 路径 | 职责 |
| --- | --- |
| templates/sections.html、src/site-pages.mjs | 页面结构与十四页配置 |
| app.js、src/screens.mjs | 页面交互、快照加载、排名和资料展示 |
| src/decision.mjs、src/market.mjs | 筛选、预算、排名和历史计算 |
| scripts/build.mjs、src/recovery-script.mjs | 静态内容、内嵌数据、资产指纹与缓存恢复 |
| src/ingestion.mjs、scripts/update-data.mjs | 公开来源采集和错误回退 |
| src/direct-pricing.mjs、src/direct-domestic.mjs、src/direct-international.mjs | 官方价格适配器、原币换算与逐规格补缺 |
| data/gpu-specs.json | 一手显卡参数及严格报价名称映射 |
| data/provider-profiles.json | 平台条款研究与官方来源 |
| data/knowledge.json | 优惠、版本化生态与指南 |
| data/history.json | 实际采集的历史快照 |
| src/calculator.mjs、src/utility-pages.mjs、src/utility-screens.mjs | 独立费用估算、工具与命令页面 |
| data/toolbox.json | 27个官方入口、27组带来源的命令 |
| src/coverage-audit.mjs、data/coverage-audit.json | 计划平台和聚合目录逐项覆盖审计 |
| src/reservation.mjs、scripts/watch-gpu.mjs | 官方库存接口、预算与可选租用 |
| docs/screenshots/ | README 使用的实际页面截图 |

[平台研究证据](docs/provider-research.md) · [多页面验收记录](docs/multipage-validation.md) · [费用、工具与采集扩展验收](docs/calculator-tools-validation.md)

当前没有实机 GPU/NPU 吞吐基准，没有验证所有供应商的私有库存或所有模型的训练兼容性。页面不会用虚构分数、模拟涨跌或假库存填补这些缺口。

### 骋风算力采集说明

已接入[骋风算力](https://www.cfgpu.com/)两个匿名 POST 首页价格接口：云容器5条、虚拟机2条，保留不同服务类型。同型号可以有不同配置或服务价格，首页展示价不代表当前可租库存；完整市场会跳转登录。裸金属的模糊月价不换算成单卡时价。新增平台条款与新人券资料；技术依据见[适配器核查](docs/direct-cfgpu.md)。本次定向刷新只改变该平台的官方报价，其余数据保留原始采集时间。

## License

代码部分以 [MIT](LICENSE) 许可发布。

`data/` 下的价格与硬件参数采集自各供应商的公开页面和公开接口，按来源与采集时间一并保存，仅代表采集当时的公开信息；`fixtures/` 中的 HTML/JSON 是第三方公开页面的测试快照，版权归各自权利人所有。再分发这些数据前请遵守原始来源的许可与署名要求，其中 [rentgpu.link](https://rentgpu.link/api/prices) 数据为 CC BY 4.0，[GPU价网](https://gpuprice.cn/) 数据保留原始来源标注。

价格随市场变化，任何下单前请到供应商官网核对实际机型、库存与最终价格。
