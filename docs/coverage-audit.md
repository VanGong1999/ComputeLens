# GPU价网与 plan.md 覆盖审计

审计基线：仓库 `429a133`。页面快照最后读取时间：`2026-11-27T16:27:05.301Z`（UTC；北京时间 2026-11-28）。本文统计为同一批缓存页面的解析重放，便于复核规则变化。随后完整在线采集的最新结果见 `data/coverage-audit.json` 和平台对比页；来源数据会变化。

## 结论与统计口径

- [平台目录](https://gpuprice.cn/platforms) 实际发现 **333** 个 slug，全部成功读取详情页，全部可匹配当前平台注册表；不是把 333 个目录条目都当作可租报价。
- [首页](https://gpuprice.cn/) 发现 **36** 个平台详情链接，全部在目录中；没有新的未登记平台。
- [市场摘要](https://gpuprice.cn/prices.json) 和目录本次均宣称 **229** 个有价平台、**1,683** 条原始报价。任务中提及的 231 不是本次观测值；保留时序差异，不补造缺失条目。摘要的 unit 为“人民币 / 单卡 / 小时（按量价）”。
- 当前登记表 **337** 家是跨来源、别名归一化后的总数；与 GPU价网的 333 个来源 slug 是不同维度。plan.md 的 **28 行 + 5 个补充平台 = 33/33** 已登记。
- 对同一批缓存页面重放：旧解析器 **1,176 条 / 170 个来源平台**，修复后 **1,243 条 / 175 个来源平台**。恢复 **80** 条可证明单位的报价，同时移除 **13** 条误归类报价，净增 **67**。这不是生产 catalog 更新结果。此前 1,139 条是旧抓取快照，不作为本次同页对比基线。
- 报价页实际展示 **1,536** 个平台报价行：接受 **1,243**，排除 **293**。目录的 1,683 是来源原始报价总量；平台页按卡型展示的行数不等于该总量，不合成 147 条补齐差额。
- 333 页可分为：**175** 页有接受报价、**52** 页仅有被排除的报价、**104** 页目录也未声明报价且详情无报价、**2** 页目录声明报价但详情没有自身报价。

## 已修复的解析遗漏

旧规则用一个正则排除任何含“已折算 / 整机 / 包月”的备注，混淆了计费单位、整机购买约束和可选套餐说明。现在先检查来源的单卡时价声明，再区分页面的按量/期限类别，并保留每行证据。

| 来源平台 | 旧解析 | 新解析 | 增量 | 证据页 |
|---|---:|---:|---:|---|
| 优云智算 | 0 | 11 | 11 | [详情](https://gpuprice.cn/platform/compshare) |
| CoreWeave | 0 | 8 | 8 | [详情](https://gpuprice.cn/platform/coreweave) |
| Oracle Cloud | 0 | 13 | 13 | [详情](https://gpuprice.cn/platform/oracle) |
| Vultr | 8 | 11 | 3 | [详情](https://gpuprice.cn/platform/vultr) |
| Modal | 0 | 11 | 11 | [详情](https://gpuprice.cn/platform/modal) |
| AWS | 5 | 10 | 5 | [详情](https://gpuprice.cn/platform/aws) |
| Cerebrium | 0 | 10 | 10 | [详情](https://gpuprice.cn/platform/cerebrium) |
| Microsoft Azure | 5 | 7 | 2 | [详情](https://gpuprice.cn/platform/azure) |
| Google Cloud | 0 | 6 | 6 | [详情](https://gpuprice.cn/platform/google-cloud) |
| GPUcloud.ca | 0 | 5 | 5 | [详情](https://gpuprice.cn/platform/gpucloudca) |
| Infomaniak Public Cloud | 4 | 5 | 1 | [详情](https://gpuprice.cn/platform/infomaniak) |
| 百度智能云 | 0 | 3 | 3 | [详情](https://gpuprice.cn/platform/baiducloud) |
| NeevCloud | 1 | 3 | 2 | [详情](https://gpuprice.cn/platform/neevcloud) |

处理原则：

1. CoreWeave 等明确写出整机价格已归一到每卡，直接保存页面单卡时价，**不再除以卡数**。明确 8 卡整机的行记录 `gpuCount=8`、`minGpuCount=8`；不知道卡数时仍为 null。
2. AWS/Azure 明确 N 卡整机折算，加上来源单位声明和页面按量分类，构成归一化证据。Google Cloud/百度智能云明确写出整机价除以卡数；未知 CPU、RAM、磁盘不从这句话推导。
3. Modal/Cerebrium 的按秒转小时是计量单位换算，不是月租承诺；保留页面已经换算好的人民币小时价，不再次乘 3,600，也不重新套用汇率。
4. 优云智算页面明确将行价格标为按量，备注另外提及包月选项；恢复按量价格，仍不把备注中的包月值放进未知口径的 monthly。
5. 新增报价明确 `sourceKind='aggregate'`、`sourcePlatformUrl` 和 `unitEvidence`。`updatedAt` 仍为 null（未公开逐条采集时间），页面更新时间留在 notes；官网直采仍由主线 `applyDirectPricing` 优先替换。
6. 修复部分行解析失败时，历史回退覆盖同 ID 新报价的问题：当前成功报价优先；使用保存的完整 aggregateOffers 进行失败回退，避免官方覆盖后丢失聚合后备记录。

## 明确保留的排除与上游缺口

| 原因 | 行数 | 处理 |
|---|---:|---|
| term-conversion | 291 | 包月、月租、按天、按周及合约折算，不作为按量报价；保留审计计数 |
| unproven-unit | 2 | Hetzner 页面只说明整台独立服务器和开通费，未在该行证明按卡归一化；不猜卡数 |

[AIME GPU Cloud](https://gpuprice.cn/platform/aime) 的 8 条按月租折算、[Yotta Shakti](https://gpuprice.cn/platform/yotta) 的 3 条按月合约，以及 [Hetzner](https://gpuprice.cn/platform/hetzner) 的 2 条单位不明整机价此前进入了按量结果，本次剔除。没有把“已折算”一概放开。

[Daytona](https://gpuprice.cn/platform/daytona) 的目录声明 9 条、[hosttech](https://gpuprice.cn/platform/hosttech) 声明 1 条，但抓到的详情页均写暂无自身公开价格，只展示 QuickPod、Shadeform 等其他平台的同型推荐价。审计标为 `advertised-without-rows`，绝不挪用推荐价格。它们可能有未被该页展示的其他计费方式；本次不凭目录数量推断。

没有发现只因新 HTML 行布局（例如 div 行）而漏失的当前平台报价。无报价、登录/询价、期限价和上游目录/详情不一致必须与解析错误分开。

## 主线集成接口

`src/coverage-audit.mjs` 导出纯函数；无网络、无文件写入、无当前时间调用，不修改输入对象。主线在 `applyDirectPricing` 后调用并自行保存公开数据：

```js
import { buildCoverageAudit } from '../src/coverage-audit.mjs';
const coverageAudit = buildCoverageAudit({ catalog, platforms, plan });
// main owns writing data/coverage-audit.json
```

返回字段：

- `checkedAt`：目录快照时间，缺失则 catalog.meta.updatedAt，再缺失为 null。
- `summary`：platforms / offers / providersWithOffers / officialOffers / aggregateOffers / planRequired / planRegistered / directoryDiscovered / directoryRegistered / pagesFetched / pagesAudited / pagesWithParsedOffers / parsedGpupriceOffers / candidateRows / excludedRows / advertisedPricedPlatforms / advertisedOffers / directoryAdvertisedPricedPlatforms / directoryAdvertisedOffers。广告/摘要数字和实际解析数量分开。
- `planEntries[]`：name、aliases、type、priority、registered、url、homepageStatus、officialOffers、aggregateOffers、status。status 为 official / aggregate-only / no-price / missing。
- `directory`：sourceUrl、checkedAt、status、completeSnapshot、discovered、registered、missing[]、entries[]、homeLinked、homeMissing[]、advertisedWithoutRows[]。entries 中保留 slug、name、registeredName、pageUrl、officialUrl、pageStatus、priceStatus、candidateRows、parsedOffers、excludedRows 和当前官方/聚合计数。
- `exclusions[]`：name、slug、sourceUrl、reason、count。原因包括 term-conversion、unproven-unit、spot-not-supported、invalid-row。无数值的询价不是零元。
- `limitations[]`：供界面直接显示的口径限制。

采集器新增 `catalog.meta.directorySnapshot`（含 entries 和 homepage.platforms），并在每个 GPU价网详情 sourceHealth 记录 `priceAudit`、`advertisedOfferCount`。旧 catalog 没有目录快照时报告 `not-observed`、`completeSnapshot=false`，不把已有抓取记录假装成完整目录。

可选的 directoryHtml、homeHtml、pages（每项 pageUrl/status/html）、summary、checkedAt 仅用于缓存快照重放。单元测试使用固定输入，不依赖活网。生产输出保留逐平台计数，不包含抓取的整页 HTML。

## plan.md 名称审计

以下状态对应审计时读取的现有 catalog（未套用本补丁、官方优先合并后 1,640 条），不是本次页面重放的预期产出。

| 计划规范名称 | 原始写法/别名 | 已登记 | 当前报价状态 |
|---|---|---|---|
| AutoDL | AutoDL / autodl | 是 | aggregate-only |
| CANNLab | cannlab | 是 | no-price |
| Featurize | Featurize | 是 | official |
| Gitee AI | Gitee AI | 是 | aggregate-only |
| ModelScope 魔搭 | modescope.cn/home / 魔塔modelscope | 是 | no-price |
| OneLinkAI 万联易算 | OnLinkAI / 万联易算OnLinkAI | 是 | no-price |
| PPIO 派欧云 | PPIO 派欧云 | 是 | aggregate-only |
| UCloud | UCloud | 是 | no-price |
| 丹摩 DAMODEL | 丹摩 DAMODEL | 是 | official |
| 京东云 | 京东云 | 是 | no-price |
| 仙宫云 | 仙宫云 | 是 | aggregate-only |
| 优云智算 | 优云智算 | 是 | official |
| 共绩算力 | 共绩算力 | 是 | official |
| 华为云 | 华为云 | 是 | no-price |
| 天翼云 | 天翼云 | 是 | aggregate-only |
| 并行智算云 | 并行智算云 | 是 | aggregate-only |
| 恒源云 | 恒源云 | 是 | aggregate-only |
| 无问芯穹 | 无问芯穹 | 是 | no-price |
| 晨涧云 | 晨涧云 | 是 | aggregate-only |
| 智川云 | 智川云 | 是 | no-price |
| 智星云 | 智星云 | 是 | official |
| 极智算 | JYgpu极智算 / 极智算 | 是 | official |
| 潞晨云 | 潞晨云 | 是 | no-price |
| 火山引擎 | 火山引擎 | 是 | no-price |
| 百度智能云 | 百度智能云 | 是 | no-price |
| 矩池云 | 矩池云 | 是 | aggregate-only |
| 算力自由 | 算力自由 | 是 | aggregate-only |
| 算家云 | 算家云 | 是 | official |
| 腾讯云 | 腾讯云 | 是 | aggregate-only |
| 超算互联网 | 超算互联网 | 是 | no-price |
| 趋动云 | 趋动云 | 是 | no-price |
| 阿里云 | 阿里云 | 是 | no-price |
| 骋风算力 | 骋风算力 | 是 | no-price |

保留阿里云 PAI、百炼等明确不同服务，不因共享母公司或主页而合并。两个“猿界算力”来源 slug 按已发现官网和注册名称分别匹配。

## 全目录逐条审计（333/333）

“来源总数”是目录声明；“页面行”是本次实际平台报价行；“接受/排除”来自修复后的解析器。公开页面有价不等于提供方官网直采成功。

| slug / 来源 | 注册名称 | 来源总数 | 页面行 | 接受 | 排除 | 分类 |
|---|---|---:|---:|---:|---:|---|
| [99stack](https://gpuprice.cn/platform/99stack) | 99Stack Cloud | 2 | 1 | 1 | 0 | quote-covered |
| [acecloud](https://gpuprice.cn/platform/acecloud) | AceCloud | — | 0 | 0 | 0 | no-public-rows |
| [adahost](https://gpuprice.cn/platform/adahost) | Adahost | 3 | 3 | 0 | 3 | excluded-rows |
| [ai-galaxy](https://gpuprice.cn/platform/ai-galaxy) | 智星云 | 7 | 7 | 7 | 0 | quote-covered |
| [aime](https://gpuprice.cn/platform/aime) | AIME GPU Cloud | 8 | 8 | 0 | 8 | excluded-rows |
| [aistudio](https://gpuprice.cn/platform/aistudio) | 百度飞桨 AI Studio | — | 0 | 0 | 0 | no-public-rows |
| [akamai](https://gpuprice.cn/platform/akamai) | Akamai Cloud（Linode） | 2 | 2 | 2 | 0 | quote-covered |
| [akash](https://gpuprice.cn/platform/akash) | Akash Network | 21 | 21 | 21 | 0 | quote-covered |
| [alayanew](https://gpuprice.cn/platform/alayanew) | 九章云极 | — | 0 | 0 | 0 | no-public-rows |
| [alibaba-intl](https://gpuprice.cn/platform/alibaba-intl) | Alibaba Cloud 国际站 | 3 | 3 | 3 | 0 | quote-covered |
| [aliyun](https://gpuprice.cn/platform/aliyun) | 阿里云 | — | 0 | 0 | 0 | no-public-rows |
| [aliyunpai](https://gpuprice.cn/platform/aliyunpai) | 阿里云 PAI | — | 0 | 0 | 0 | no-public-rows |
| [anchorgpu](https://gpuprice.cn/platform/anchorgpu) | AnchorGPU | 5 | 5 | 0 | 5 | excluded-rows |
| [anthropic](https://gpuprice.cn/platform/anthropic) | Anthropic | — | 0 | 0 | 0 | no-public-rows |
| [anygpu](https://gpuprice.cn/platform/anygpu) | AnyGPU 算力云 | 7 | 7 | 7 | 0 | quote-covered |
| [apetops](https://gpuprice.cn/platform/apetops) | 猿界算力（apetops） | 8 | 8 | 0 | 8 | excluded-rows |
| [aquanode](https://gpuprice.cn/platform/aquanode) | Aquanode | 6 | 5 | 5 | 0 | quote-covered |
| [arkanecloud](https://gpuprice.cn/platform/arkanecloud) | Arkane Cloud | 9 | 9 | 9 | 0 | quote-covered |
| [atlantic](https://gpuprice.cn/platform/atlantic) | Atlantic.Net | 3 | 1 | 1 | 0 | quote-covered |
| [atlascloud](https://gpuprice.cn/platform/atlascloud) | Atlas Cloud | — | 0 | 0 | 0 | no-public-rows |
| [autodl](https://gpuprice.cn/platform/autodl) | AutoDL | 12 | 12 | 12 | 0 | quote-covered |
| [avian](https://gpuprice.cn/platform/avian) | Avian | — | 0 | 0 | 0 | no-public-rows |
| [aws](https://gpuprice.cn/platform/aws) | AWS | 10 | 10 | 10 | 0 | quote-covered |
| [azure](https://gpuprice.cn/platform/azure) | Microsoft Azure | 7 | 7 | 7 | 0 | quote-covered |
| [baiducloud](https://gpuprice.cn/platform/baiducloud) | 百度智能云 | 3 | 3 | 3 | 0 | quote-covered |
| [barrack](https://gpuprice.cn/platform/barrack) | Barrack AI | 7 | 7 | 7 | 0 | quote-covered |
| [baseten](https://gpuprice.cn/platform/baseten) | Baseten | 6 | 6 | 6 | 0 | quote-covered |
| [beam](https://gpuprice.cn/platform/beam) | Beam | 5 | 5 | 5 | 0 | quote-covered |
| [bentaus](https://gpuprice.cn/platform/bentaus) | Bentaus | — | 0 | 0 | 0 | no-public-rows |
| [beyondpl](https://gpuprice.cn/platform/beyondpl) | Beyond.pl | — | 0 | 0 | 0 | no-public-rows |
| [bitahub](https://gpuprice.cn/platform/bitahub) | BitaHub | 2 | 2 | 2 | 0 | quote-covered |
| [bluelobster](https://gpuprice.cn/platform/bluelobster) | Blue Lobster Cloud | 5 | 5 | 5 | 0 | quote-covered |
| [brev](https://gpuprice.cn/platform/brev) | NVIDIA Brev | — | 0 | 0 | 0 | no-public-rows |
| [bullionet](https://gpuprice.cn/platform/bullionet) | Bullionet | 3 | 3 | 0 | 3 | excluded-rows |
| [busyfirm](https://gpuprice.cn/platform/busyfirm) | BusyFirm | 19 | 16 | 0 | 16 | excluded-rows |
| [cambridgenexus](https://gpuprice.cn/platform/cambridgenexus) | CambridgeNexus | — | 0 | 0 | 0 | no-public-rows |
| [canopywave](https://gpuprice.cn/platform/canopywave) | Canopy Wave | 2 | 2 | 2 | 0 | quote-covered |
| [catalystcloud](https://gpuprice.cn/platform/catalystcloud) | Catalyst Cloud | 2 | 2 | 2 | 0 | quote-covered |
| [ccsolusi](https://gpuprice.cn/platform/ccsolusi) | CCS Cloud | — | 0 | 0 | 0 | no-public-rows |
| [centron](https://gpuprice.cn/platform/centron) | centron | 5 | 5 | 5 | 0 | quote-covered |
| [cephalon](https://gpuprice.cn/platform/cephalon) | 端脑云 | — | 0 | 0 | 0 | no-public-rows |
| [cerebras](https://gpuprice.cn/platform/cerebras) | Cerebras | — | 0 | 0 | 0 | no-public-rows |
| [cerebrium](https://gpuprice.cn/platform/cerebrium) | Cerebrium | 10 | 10 | 10 | 0 | quote-covered |
| [chromeis](https://gpuprice.cn/platform/chromeis) | Chromeis | 2 | 2 | 0 | 2 | excluded-rows |
| [chutes](https://gpuprice.cn/platform/chutes) | Chutes | 1 | 1 | 1 | 0 | quote-covered |
| [cirrascale](https://gpuprice.cn/platform/cirrascale) | Cirrascale | 1 | 1 | 1 | 0 | quote-covered |
| [civo](https://gpuprice.cn/platform/civo) | Civo | 7 | 7 | 7 | 0 | quote-covered |
| [ckey](https://gpuprice.cn/platform/ckey) | Ckey.vn | 38 | 38 | 38 | 0 | quote-covered |
| [cleura](https://gpuprice.cn/platform/cleura) | Cleura | — | 0 | 0 | 0 | no-public-rows |
| [clore](https://gpuprice.cn/platform/clore) | Clore.ai | 43 | 43 | 43 | 0 | quote-covered |
| [cloudclusters](https://gpuprice.cn/platform/cloudclusters) | CloudClusters | 9 | 6 | 0 | 6 | excluded-rows |
| [cloudcompute](https://gpuprice.cn/platform/cloudcompute) | CloudCompute | 35 | 35 | 35 | 0 | quote-covered |
| [cloudferro](https://gpuprice.cn/platform/cloudferro) | CloudFerro | — | 0 | 0 | 0 | no-public-rows |
| [cloudrift](https://gpuprice.cn/platform/cloudrift) | CloudRift | — | 0 | 0 | 0 | no-public-rows |
| [cloudru](https://gpuprice.cn/platform/cloudru) | Cloud.ru | 2 | 2 | 2 | 0 | quote-covered |
| [cloudvist](https://gpuprice.cn/platform/cloudvist) | Cloudvist | 2 | 2 | 0 | 2 | excluded-rows |
| [cloudzy](https://gpuprice.cn/platform/cloudzy) | Cloudzy | 1 | 1 | 0 | 1 | excluded-rows |
| [cohere](https://gpuprice.cn/platform/cohere) | Cohere | — | 0 | 0 | 0 | no-public-rows |
| [compshare](https://gpuprice.cn/platform/compshare) | 优云智算 | 18 | 11 | 11 | 0 | quote-covered |
| [console-centeraivision](https://gpuprice.cn/platform/console-centeraivision) | Center AI Vision | — | 0 | 0 | 0 | no-public-rows |
| [coreweave](https://gpuprice.cn/platform/coreweave) | CoreWeave | 16 | 8 | 8 | 0 | quote-covered |
| [crusoe](https://gpuprice.cn/platform/crusoe) | Crusoe | 6 | 6 | 6 | 0 | quote-covered |
| [ctyun](https://gpuprice.cn/platform/ctyun) | 天翼云 | 7 | 7 | 7 | 0 | quote-covered |
| [cucloud](https://gpuprice.cn/platform/cucloud) | 联通云 | — | 0 | 0 | 0 | no-public-rows |
| [cudo](https://gpuprice.cn/platform/cudo) | CUDO Compute | — | 0 | 0 | 0 | no-public-rows |
| [cyfuture](https://gpuprice.cn/platform/cyfuture) | Cyfuture | 6 | 6 | 6 | 0 | quote-covered |
| [damodel](https://gpuprice.cn/platform/damodel) | 丹摩 DAMODEL | 7 | 7 | 7 | 0 | quote-covered |
| [dashscope](https://gpuprice.cn/platform/dashscope) | 阿里云百炼 | — | 0 | 0 | 0 | no-public-rows |
| [databasemart](https://gpuprice.cn/platform/databasemart) | Database Mart | 18 | 1 | 1 | 0 | quote-covered |
| [dataoorts](https://gpuprice.cn/platform/dataoorts) | Dataoorts | 9 | 9 | 9 | 0 | quote-covered |
| [daytona](https://gpuprice.cn/platform/daytona) | Daytona | 9 | 0 | 0 | 0 | advertised-without-rows |
| [dcp](https://gpuprice.cn/platform/dcp) | DCP | — | 0 | 0 | 0 | no-public-rows |
| [ddd](https://gpuprice.cn/platform/ddd) | D算力（亿速云） | 2 | 2 | 2 | 0 | quote-covered |
| [deepinfra](https://gpuprice.cn/platform/deepinfra) | DeepInfra | 5 | 5 | 5 | 0 | quote-covered |
| [deepseek](https://gpuprice.cn/platform/deepseek) | DeepSeek | — | 0 | 0 | 0 | no-public-rows |
| [denvr](https://gpuprice.cn/platform/denvr) | Denvr Dataworks | 2 | 2 | 2 | 0 | quote-covered |
| [digitalocean](https://gpuprice.cn/platform/digitalocean) | DigitalOcean | 10 | 7 | 7 | 0 | quote-covered |
| [doubao](https://gpuprice.cn/platform/doubao) | 火山方舟 | — | 0 | 0 | 0 | no-public-rows |
| [e2e](https://gpuprice.cn/platform/e2e) | E2E Networks | 3 | 3 | 3 | 0 | quote-covered |
| [ebcloud](https://gpuprice.cn/platform/ebcloud) | 英博云 | 7 | 7 | 7 | 0 | quote-covered |
| [ecloud](https://gpuprice.cn/platform/ecloud) | 移动云 | — | 0 | 0 | 0 | no-public-rows |
| [ecohash](https://gpuprice.cn/platform/ecohash) | EcoHash | 1 | 1 | 1 | 0 | quote-covered |
| [edgevana](https://gpuprice.cn/platform/edgevana) | Edgevana | 23 | 23 | 23 | 0 | quote-covered |
| [elastx](https://gpuprice.cn/platform/elastx) | Elastx | — | 0 | 0 | 0 | no-public-rows |
| [eleveight](https://gpuprice.cn/platform/eleveight) | Eleveight AI | 1 | 1 | 1 | 0 | quote-covered |
| [elice](https://gpuprice.cn/platform/elice) | 엘리스클라우드 Elice | 8 | 4 | 4 | 0 | quote-covered |
| [empiriolabs](https://gpuprice.cn/platform/empiriolabs) | Empirio Labs | 27 | 21 | 21 | 0 | quote-covered |
| [enlightcorp](https://gpuprice.cn/platform/enlightcorp) | Enlight AI | 2 | 2 | 2 | 0 | quote-covered |
| [entrim](https://gpuprice.cn/platform/entrim) | Entrim | 1 | 1 | 1 | 0 | quote-covered |
| [enverge](https://gpuprice.cn/platform/enverge) | Enverge | 4 | 4 | 4 | 0 | quote-covered |
| [exoscale](https://gpuprice.cn/platform/exoscale) | Exoscale | 6 | 6 | 6 | 0 | quote-covered |
| [fal](https://gpuprice.cn/platform/fal) | fal.ai | 5 | 5 | 5 | 0 | quote-covered |
| [farmgpu](https://gpuprice.cn/platform/farmgpu) | FarmGPU | 4 | 4 | 4 | 0 | quote-covered |
| [featurize](https://gpuprice.cn/platform/featurize) | Featurize | 3 | 3 | 3 | 0 | quote-covered |
| [febzen](https://gpuprice.cn/platform/febzen) | Febzen | — | 0 | 0 | 0 | no-public-rows |
| [firestorm](https://gpuprice.cn/platform/firestorm) | FireStorm ISP | 1 | 1 | 0 | 1 | excluded-rows |
| [fireworks](https://gpuprice.cn/platform/fireworks) | Fireworks AI | — | 0 | 0 | 0 | no-public-rows |
| [flexstack](https://gpuprice.cn/platform/flexstack) | FlexStack | — | 0 | 0 | 0 | no-public-rows |
| [fluence](https://gpuprice.cn/platform/fluence) | Fluence | 1 | 1 | 1 | 0 | quote-covered |
| [fluidstack](https://gpuprice.cn/platform/fluidstack) | Fluidstack | — | 0 | 0 | 0 | no-public-rows |
| [forcevps](https://gpuprice.cn/platform/forcevps) | ForceVPS | 2 | 1 | 0 | 1 | excluded-rows |
| [friendit](https://gpuprice.cn/platform/friendit) | Friend IT | 2 | 2 | 0 | 2 | excluded-rows |
| [friendli](https://gpuprice.cn/platform/friendli) | FriendliAI | 5 | 5 | 5 | 0 | quote-covered |
| [funhpc](https://gpuprice.cn/platform/funhpc) | FunHPC 趣算力 | 8 | 8 | 8 | 0 | quote-covered |
| [futureinfra](https://gpuprice.cn/platform/futureinfra) | FutureInfra | — | 0 | 0 | 0 | no-public-rows |
| [gcore](https://gpuprice.cn/platform/gcore) | Gcore | 4 | 4 | 4 | 0 | quote-covered |
| [geodd](https://gpuprice.cn/platform/geodd) | Geodd | — | 0 | 0 | 0 | no-public-rows |
| [gitee-ai](https://gpuprice.cn/platform/gitee-ai) | Gitee AI | 14 | 14 | 14 | 0 | quote-covered |
| [glows](https://gpuprice.cn/platform/glows) | Glows.ai | 9 | 9 | 9 | 0 | quote-covered |
| [gmi](https://gpuprice.cn/platform/gmi) | GMI Cloud | 3 | 3 | 3 | 0 | quote-covered |
| [google-ai](https://gpuprice.cn/platform/google-ai) | Google AI | — | 0 | 0 | 0 | no-public-rows |
| [google-cloud](https://gpuprice.cn/platform/google-cloud) | Google Cloud | 6 | 6 | 6 | 0 | quote-covered |
| [gpu-mart](https://gpuprice.cn/platform/gpu-mart) | GPU Mart | 13 | 13 | 0 | 13 | excluded-rows |
| [gpuaas](https://gpuprice.cn/platform/gpuaas) | hosted.ai | — | 0 | 0 | 0 | no-public-rows |
| [gpuai](https://gpuprice.cn/platform/gpuai) | GPU.AI | 7 | 7 | 7 | 0 | quote-covered |
| [gpuboost](https://gpuprice.cn/platform/gpuboost) | GPU Boost | 1 | 1 | 0 | 1 | excluded-rows |
| [gpubrazil](https://gpuprice.cn/platform/gpubrazil) | GPUBrazil | 5 | 5 | 5 | 0 | quote-covered |
| [gpucloudca](https://gpuprice.cn/platform/gpucloudca) | GPUcloud.ca | 5 | 5 | 5 | 0 | quote-covered |
| [gpufree](https://gpuprice.cn/platform/gpufree) | 算力自由 | 4 | 4 | 4 | 0 | quote-covered |
| [gpugeek](https://gpuprice.cn/platform/gpugeek) | GpuGeek | 6 | 6 | 6 | 0 | quote-covered |
| [gpuhub](https://gpuprice.cn/platform/gpuhub) | GPUHub | 5 | 5 | 5 | 0 | quote-covered |
| [gpurenthub](https://gpuprice.cn/platform/gpurenthub) | GPU Rent Hub | 14 | 14 | 0 | 14 | excluded-rows |
| [gpuserverhub](https://gpuprice.cn/platform/gpuserverhub) | GPU Server Hub | 1 | 1 | 0 | 1 | excluded-rows |
| [gpushare](https://gpuprice.cn/platform/gpushare) | 恒源云 | — | 0 | 0 | 0 | no-public-rows |
| [gputw](https://gpuprice.cn/platform/gputw) | GPUtw.ai | 11 | 11 | 11 | 0 | quote-covered |
| [greenai](https://gpuprice.cn/platform/greenai) | GreenAI Cloud | — | 0 | 0 | 0 | no-public-rows |
| [groq](https://gpuprice.cn/platform/groq) | Groq | — | 0 | 0 | 0 | no-public-rows |
| [hetzner](https://gpuprice.cn/platform/hetzner) | Hetzner | 2 | 2 | 0 | 2 | excluded-rows |
| [hikube](https://gpuprice.cn/platform/hikube) | Hikube | — | 0 | 0 | 0 | no-public-rows |
| [hivenet](https://gpuprice.cn/platform/hivenet) | Hivenet | 1 | 1 | 1 | 0 | quote-covered |
| [hostease](https://gpuprice.cn/platform/hostease) | Hostease | 6 | 6 | 0 | 6 | excluded-rows |
| [hostkey](https://gpuprice.cn/platform/hostkey) | HOSTKEY | 8 | 8 | 8 | 0 | quote-covered |
| [hostmein](https://gpuprice.cn/platform/hostmein) | HostMeIn | 1 | 1 | 0 | 1 | excluded-rows |
| [hostnot](https://gpuprice.cn/platform/hostnot) | Hostnot GPU | 21 | 21 | 21 | 0 | quote-covered |
| [hosttech](https://gpuprice.cn/platform/hosttech) | hosttech | 1 | 0 | 0 | 0 | advertised-without-rows |
| [hostupcloud](https://gpuprice.cn/platform/hostupcloud) | HostupCloud | 7 | 7 | 0 | 7 | excluded-rows |
| [hotaisle](https://gpuprice.cn/platform/hotaisle) | Hot Aisle | 1 | 1 | 1 | 0 | quote-covered |
| [huaweicloud](https://gpuprice.cn/platform/huaweicloud) | 华为云 | — | 0 | 0 | 0 | no-public-rows |
| [huggingface](https://gpuprice.cn/platform/huggingface) | Hugging Face | 8 | 8 | 8 | 0 | quote-covered |
| [hunyuan](https://gpuprice.cn/platform/hunyuan) | 腾讯混元 | — | 0 | 0 | 0 | no-public-rows |
| [hyper](https://gpuprice.cn/platform/hyper) | HyperAI | 3 | 3 | 3 | 0 | quote-covered |
| [hyperbolic](https://gpuprice.cn/platform/hyperbolic) | Hyperbolic | 3 | 3 | 3 | 0 | quote-covered |
| [hyperstack](https://gpuprice.cn/platform/hyperstack) | Hyperstack | 9 | 9 | 9 | 0 | quote-covered |
| [hyrazone](https://gpuprice.cn/platform/hyrazone) | HyraZone | 2 | 2 | 2 | 0 | quote-covered |
| [ibm](https://gpuprice.cn/platform/ibm) | IBM Cloud | — | 0 | 0 | 0 | no-public-rows |
| [idcf](https://gpuprice.cn/platform/idcf) | IDC Frontier | — | 0 | 0 | 0 | no-public-rows |
| [igputw](https://gpuprice.cn/platform/igputw) | iGPU.tw | 3 | 3 | 3 | 0 | quote-covered |
| [ikoula](https://gpuprice.cn/platform/ikoula) | Ikoula | 2 | 2 | 0 | 2 | excluded-rows |
| [immers](https://gpuprice.cn/platform/immers) | immers.cloud | 13 | 13 | 13 | 0 | quote-covered |
| [inceptron](https://gpuprice.cn/platform/inceptron) | Inceptron | 3 | 3 | 3 | 0 | quote-covered |
| [infini](https://gpuprice.cn/platform/infini) | 无问芯穹 | — | 0 | 0 | 0 | no-public-rows |
| [infomaniak](https://gpuprice.cn/platform/infomaniak) | Infomaniak Public Cloud | 5 | 5 | 5 | 0 | quote-covered |
| [ingate](https://gpuprice.cn/platform/ingate) | INGATE | 4 | 4 | 0 | 4 | excluded-rows |
| [inhosted](https://gpuprice.cn/platform/inhosted) | inHosted.ai | — | 0 | 0 | 0 | no-public-rows |
| [introserv](https://gpuprice.cn/platform/introserv) | INTROSERV | 1 | 1 | 0 | 1 | excluded-rows |
| [ionet](https://gpuprice.cn/platform/ionet) | io.net | — | 0 | 0 | 0 | no-public-rows |
| [ionos](https://gpuprice.cn/platform/ionos) | IONOS Cloud | 1 | 1 | 1 | 0 | quote-covered |
| [ipserverone](https://gpuprice.cn/platform/ipserverone) | IPServerOne | 6 | 6 | 6 | 0 | quote-covered |
| [iqhost](https://gpuprice.cn/platform/iqhost) | IQHost | 5 | 5 | 5 | 0 | quote-covered |
| [iqpl](https://gpuprice.cn/platform/iqpl) | IQ.pl | 4 | 4 | 0 | 4 | excluded-rows |
| [istart](https://gpuprice.cn/platform/istart) | 創点 iStart | 3 | 3 | 0 | 3 | excluded-rows |
| [jarvislabs](https://gpuprice.cn/platform/jarvislabs) | JarvisLabs | 14 | 7 | 7 | 0 | quote-covered |
| [jdcloud](https://gpuprice.cn/platform/jdcloud) | 京东云 | — | 0 | 0 | 0 | no-public-rows |
| [jygpu](https://gpuprice.cn/platform/jygpu) | 极智算 | 5 | 2 | 2 | 0 | quote-covered |
| [kaiyuanshe](https://gpuprice.cn/platform/kaiyuanshe) | 始智 AI | — | 0 | 0 | 0 | no-public-rows |
| [kakao](https://gpuprice.cn/platform/kakao) | Kakao Cloud | 2 | 2 | 2 | 0 | quote-covered |
| [kaves](https://gpuprice.cn/platform/kaves) | KavesNET | 3 | 3 | 0 | 3 | excluded-rows |
| [kernelvps](https://gpuprice.cn/platform/kernelvps) | KernelVPS | 5 | 5 | 0 | 5 | excluded-rows |
| [kinesis-network](https://gpuprice.cn/platform/kinesis-network) | Kinesis Network | 3 | 3 | 3 | 0 | quote-covered |
| [koyeb](https://gpuprice.cn/platform/koyeb) | Koyeb | 4 | 4 | 4 | 0 | quote-covered |
| [ksyun](https://gpuprice.cn/platform/ksyun) | 金山云 | — | 0 | 0 | 0 | no-public-rows |
| [lambda](https://gpuprice.cn/platform/lambda) | Lambda | 5 | 5 | 5 | 0 | quote-covered |
| [lanyun](https://gpuprice.cn/platform/lanyun) | 蓝耘 | — | 0 | 0 | 0 | no-public-rows |
| [latitude](https://gpuprice.cn/platform/latitude) | Latitude.sh | 3 | 3 | 3 | 0 | quote-covered |
| [leadergpu](https://gpuprice.cn/platform/leadergpu) | LeaderGPU | 13 | 13 | 0 | 13 | excluded-rows |
| [leaf](https://gpuprice.cn/platform/leaf) | Leaf Cloud | 4 | 4 | 4 | 0 | quote-covered |
| [leaseweb](https://gpuprice.cn/platform/leaseweb) | Leaseweb | — | 0 | 0 | 0 | no-public-rows |
| [lightning](https://gpuprice.cn/platform/lightning) | Lightning AI | 1 | 1 | 1 | 0 | quote-covered |
| [liquidweb](https://gpuprice.cn/platform/liquidweb) | Liquid Web | — | 0 | 0 | 0 | no-public-rows |
| [lium](https://gpuprice.cn/platform/lium) | Lium | 44 | 31 | 31 | 0 | quote-covered |
| [locacloud](https://gpuprice.cn/platform/locacloud) | Locacloud | 3 | 3 | 0 | 3 | excluded-rows |
| [luchen](https://gpuprice.cn/platform/luchen) | 潞晨云 | — | 0 | 0 | 0 | no-public-rows |
| [luckvm](https://gpuprice.cn/platform/luckvm) | LuckVM | — | 0 | 0 | 0 | no-public-rows |
| [luminoai](https://gpuprice.cn/platform/luminoai) | Lumino AI | — | 0 | 0 | 0 | no-public-rows |
| [lyceum](https://gpuprice.cn/platform/lyceum) | Lyceum | 4 | 4 | 4 | 0 | quote-covered |
| [machine0](https://gpuprice.cn/platform/machine0) | machine0 | 6 | 6 | 6 | 0 | quote-covered |
| [massed](https://gpuprice.cn/platform/massed) | Massed Compute | 12 | 12 | 12 | 0 | quote-covered |
| [matpool](https://gpuprice.cn/platform/matpool) | 矩池云 | 13 | 13 | 13 | 0 | quote-covered |
| [medjed](https://gpuprice.cn/platform/medjed) | Medjed AI | 4 | 4 | 4 | 0 | quote-covered |
| [migservers](https://gpuprice.cn/platform/migservers) | MIG Servers | 2 | 2 | 0 | 2 | excluded-rows |
| [minimax](https://gpuprice.cn/platform/minimax) | MiniMax | — | 0 | 0 | 0 | no-public-rows |
| [mistral](https://gpuprice.cn/platform/mistral) | Mistral AI | — | 0 | 0 | 0 | no-public-rows |
| [modal](https://gpuprice.cn/platform/modal) | Modal | 11 | 11 | 11 | 0 | quote-covered |
| [modelscope](https://gpuprice.cn/platform/modelscope) | ModelScope 魔搭 | — | 0 | 0 | 0 | no-public-rows |
| [moonshot](https://gpuprice.cn/platform/moonshot) | 月之暗面 Kimi | — | 0 | 0 | 0 | no-public-rows |
| [mornai](https://gpuprice.cn/platform/mornai) | 晨涧云 | 7 | 7 | 0 | 7 | excluded-rows |
| [nebius](https://gpuprice.cn/platform/nebius) | Nebius | 11 | 6 | 6 | 0 | quote-covered |
| [neevcloud](https://gpuprice.cn/platform/neevcloud) | NeevCloud | 3 | 3 | 3 | 0 | quote-covered |
| [nepirity](https://gpuprice.cn/platform/nepirity) | Nepirity | 6 | 6 | 6 | 0 | quote-covered |
| [neuralrack](https://gpuprice.cn/platform/neuralrack) | NeuralRack | — | 0 | 0 | 0 | no-public-rows |
| [neysa](https://gpuprice.cn/platform/neysa) | Neysa | 8 | 4 | 4 | 0 | quote-covered |
| [northflank](https://gpuprice.cn/platform/northflank) | Northflank | 7 | 7 | 7 | 0 | quote-covered |
| [northgpu](https://gpuprice.cn/platform/northgpu) | NorthGPU | 7 | 7 | 0 | 7 | excluded-rows |
| [nosana](https://gpuprice.cn/platform/nosana) | Nosana | 9 | 9 | 9 | 0 | quote-covered |
| [nova](https://gpuprice.cn/platform/nova) | Nova Cloud | 3 | 3 | 3 | 0 | quote-covered |
| [novita](https://gpuprice.cn/platform/novita) | Novita AI | 3 | 3 | 3 | 0 | quote-covered |
| [nscale](https://gpuprice.cn/platform/nscale) | Nscale | — | 0 | 0 | 0 | no-public-rows |
| [oblivus](https://gpuprice.cn/platform/oblivus) | Oblivus | 3 | 3 | 3 | 0 | quote-covered |
| [octaspace](https://gpuprice.cn/platform/octaspace) | OctaSpace | 11 | 11 | 11 | 0 | quote-covered |
| [onethingai](https://gpuprice.cn/platform/onethingai) | OneThingAI | 7 | 7 | 7 | 0 | quote-covered |
| [onie](https://gpuprice.cn/platform/onie) | Onie Cloud | — | 0 | 0 | 0 | no-public-rows |
| [openai](https://gpuprice.cn/platform/openai) | OpenAI | — | 0 | 0 | 0 | no-public-rows |
| [openbayes](https://gpuprice.cn/platform/openbayes) | OpenBayes 贝式计算 | 4 | 4 | 4 | 0 | quote-covered |
| [openi](https://gpuprice.cn/platform/openi) | 启智社区 | — | 0 | 0 | 0 | no-public-rows |
| [openrelay-inc](https://gpuprice.cn/platform/openrelay-inc) | OpenRelay | 5 | 4 | 4 | 0 | quote-covered |
| [openrouter](https://gpuprice.cn/platform/openrouter) | OpenRouter | — | 0 | 0 | 0 | no-public-rows |
| [oracle](https://gpuprice.cn/platform/oracle) | Oracle Cloud | 13 | 13 | 13 | 0 | quote-covered |
| [ori](https://gpuprice.cn/platform/ori) | Ori | — | 0 | 0 | 0 | no-public-rows |
| [outscale](https://gpuprice.cn/platform/outscale) | Outscale | 5 | 5 | 5 | 0 | quote-covered |
| [ovh](https://gpuprice.cn/platform/ovh) | OVHcloud | 3 | 3 | 3 | 0 | quote-covered |
| [pacificmachines](https://gpuprice.cn/platform/pacificmachines) | Pacific Machines | 3 | 3 | 3 | 0 | quote-covered |
| [packet](https://gpuprice.cn/platform/packet) | Packet.ai | 13 | 9 | 9 | 0 | quote-covered |
| [paperspace](https://gpuprice.cn/platform/paperspace) | Paperspace | 3 | 3 | 3 | 0 | quote-covered |
| [paratera](https://gpuprice.cn/platform/paratera) | 并行智算云 | 10 | 5 | 5 | 0 | quote-covered |
| [perplexity](https://gpuprice.cn/platform/perplexity) | Perplexity | — | 0 | 0 | 0 | no-public-rows |
| [ppio](https://gpuprice.cn/platform/ppio) | PPIO 派欧云 | — | 0 | 0 | 0 | no-public-rows |
| [primcast](https://gpuprice.cn/platform/primcast) | Primcast | 28 | 28 | 0 | 28 | excluded-rows |
| [primeintellect](https://gpuprice.cn/platform/primeintellect) | Prime Intellect | 3 | 3 | 3 | 0 | quote-covered |
| [psbhosting](https://gpuprice.cn/platform/psbhosting) | PSB Hosting | — | 0 | 0 | 0 | no-public-rows |
| [qianfan](https://gpuprice.cn/platform/qianfan) | 百度千帆 | — | 0 | 0 | 0 | no-public-rows |
| [qingcloud](https://gpuprice.cn/platform/qingcloud) | 青云 | — | 0 | 0 | 0 | no-public-rows |
| [qit](https://gpuprice.cn/platform/qit) | QIT Energy | 6 | 6 | 6 | 0 | quote-covered |
| [quantacloud](https://gpuprice.cn/platform/quantacloud) | QuantaCloud | 5 | 5 | 5 | 0 | quote-covered |
| [quickpod](https://gpuprice.cn/platform/quickpod) | QuickPod | 41 | 41 | 41 | 0 | quote-covered |
| [raceengineering](https://gpuprice.cn/platform/raceengineering) | Race Engineering | 6 | 6 | 6 | 0 | quote-covered |
| [rackspace](https://gpuprice.cn/platform/rackspace) | Rackspace | — | 0 | 0 | 0 | no-public-rows |
| [redswitches](https://gpuprice.cn/platform/redswitches) | RedSwitches | 4 | 4 | 0 | 4 | excluded-rows |
| [regolo](https://gpuprice.cn/platform/regolo) | regolo.ai | 5 | 5 | 5 | 0 | quote-covered |
| [replicate](https://gpuprice.cn/platform/replicate) | Replicate | 4 | 4 | 4 | 0 | quote-covered |
| [routerplus](https://gpuprice.cn/platform/routerplus) | RouterPlus | — | 0 | 0 | 0 | no-public-rows |
| [runcomfy](https://gpuprice.cn/platform/runcomfy) | RunComfy | 4 | 4 | 4 | 0 | quote-covered |
| [runcrate](https://gpuprice.cn/platform/runcrate) | Runcrate | 19 | 19 | 19 | 0 | quote-covered |
| [runpod](https://gpuprice.cn/platform/runpod) | RunPod | 68 | 68 | 68 | 0 | quote-covered |
| [runware](https://gpuprice.cn/platform/runware) | Runware | 7 | 7 | 7 | 0 | quote-covered |
| [safespring](https://gpuprice.cn/platform/safespring) | Safespring | 2 | 2 | 2 | 0 | quote-covered |
| [sakura](https://gpuprice.cn/platform/sakura) | Sakura Internet | — | 0 | 0 | 0 | no-public-rows |
| [salad](https://gpuprice.cn/platform/salad) | SaladCloud | 32 | 16 | 16 | 0 | quote-covered |
| [sambanova](https://gpuprice.cn/platform/sambanova) | SambaNova | — | 0 | 0 | 0 | no-public-rows |
| [saturncloud](https://gpuprice.cn/platform/saturncloud) | Saturn Cloud | 2 | 2 | 2 | 0 | quote-covered |
| [scaleway](https://gpuprice.cn/platform/scaleway) | Scaleway | 1 | 1 | 1 | 0 | quote-covered |
| [scnet](https://gpuprice.cn/platform/scnet) | 超算互联网 | — | 0 | 0 | 0 | no-public-rows |
| [seeweb](https://gpuprice.cn/platform/seeweb) | Seeweb | 11 | 11 | 11 | 0 | quote-covered |
| [seimaxim](https://gpuprice.cn/platform/seimaxim) | SeiMaxim | 9 | 9 | 0 | 9 | excluded-rows |
| [selectel](https://gpuprice.cn/platform/selectel) | Selectel | 9 | 9 | 0 | 9 | excluded-rows |
| [sensecore](https://gpuprice.cn/platform/sensecore) | 商汤大装置 | — | 0 | 0 | 0 | no-public-rows |
| [serverbasket](https://gpuprice.cn/platform/serverbasket) | ServerBasket | 3 | 2 | 0 | 2 | excluded-rows |
| [servercore](https://gpuprice.cn/platform/servercore) | Servercore | 4 | 4 | 4 | 0 | quote-covered |
| [serverion](https://gpuprice.cn/platform/serverion) | Serverion | 2 | 2 | 2 | 0 | quote-covered |
| [servermo](https://gpuprice.cn/platform/servermo) | ServerMO | — | 0 | 0 | 0 | no-public-rows |
| [serverroom](https://gpuprice.cn/platform/serverroom) | ServerRoom | 39 | 30 | 0 | 30 | excluded-rows |
| [sesterce](https://gpuprice.cn/platform/sesterce) | Sesterce | 17 | 17 | 17 | 0 | quote-covered |
| [sfcompute](https://gpuprice.cn/platform/sfcompute) | SF Compute | — | 0 | 0 | 0 | no-public-rows |
| [shadeform](https://gpuprice.cn/platform/shadeform) | Shadeform | 10 | 10 | 10 | 0 | quote-covered |
| [silengine](https://gpuprice.cn/platform/silengine) | 希氪智算 | 2 | 2 | 2 | 0 | quote-covered |
| [siliconflow](https://gpuprice.cn/platform/siliconflow) | 硅基流动 | — | 0 | 0 | 0 | no-public-rows |
| [simplepod](https://gpuprice.cn/platform/simplepod) | SimplePod | 6 | 6 | 6 | 0 | quote-covered |
| [sixcvm](https://gpuprice.cn/platform/sixcvm) | SixCVM | — | 0 | 0 | 0 | no-public-rows |
| [skystark](https://gpuprice.cn/platform/skystark) | Skystark | 3 | 3 | 0 | 3 | excluded-rows |
| [softmate](https://gpuprice.cn/platform/softmate) | Softmate | 4 | 4 | 0 | 4 | excluded-rows |
| [spacehpc](https://gpuprice.cn/platform/spacehpc) | 星海智算 | 6 | 6 | 6 | 0 | quote-covered |
| [spader](https://gpuprice.cn/platform/spader) | Spader AI | 2 | 1 | 1 | 0 | quote-covered |
| [spheron](https://gpuprice.cn/platform/spheron) | Spheron | 10 | 10 | 10 | 0 | quote-covered |
| [starverse](https://gpuprice.cn/platform/starverse) | 星宇智算 | 2 | 2 | 2 | 0 | quote-covered |
| [stepfun](https://gpuprice.cn/platform/stepfun) | 阶跃星辰 | — | 0 | 0 | 0 | no-public-rows |
| [stratoscompute](https://gpuprice.cn/platform/stratoscompute) | Stratos Compute | 7 | 6 | 6 | 0 | quote-covered |
| [suanjiayun](https://gpuprice.cn/platform/suanjiayun) | 算家云 | 8 | 8 | 8 | 0 | quote-covered |
| [suanli](https://gpuprice.cn/platform/suanli) | 共绩算力 | 30 | 22 | 22 | 0 | quote-covered |
| [suanli8](https://gpuprice.cn/platform/suanli8) | 猿界算力 | 9 | 9 | 0 | 9 | excluded-rows |
| [sugarcube](https://gpuprice.cn/platform/sugarcube) | 슈가큐브 Sugarcube | — | 0 | 0 | 0 | no-public-rows |
| [sugon](https://gpuprice.cn/platform/sugon) | 中科曙光云 | — | 0 | 0 | 0 | no-public-rows |
| [swissgpu](https://gpuprice.cn/platform/swissgpu) | SwissGPU | — | 0 | 0 | 0 | no-public-rows |
| [synexa](https://gpuprice.cn/platform/synexa) | Synexa | 5 | 5 | 5 | 0 | quote-covered |
| [synpixcloud](https://gpuprice.cn/platform/synpixcloud) | SynpixCloud | 2 | 2 | 2 | 0 | quote-covered |
| [taki](https://gpuprice.cn/platform/taki) | TAKI Cloud | 4 | 4 | 0 | 4 | excluded-rows |
| [tapgpu](https://gpuprice.cn/platform/tapgpu) | Stability Cloud | — | 0 | 0 | 0 | no-public-rows |
| [tcloudai](https://gpuprice.cn/platform/tcloudai) | 腾讯 TI 平台 | — | 0 | 0 | 0 | no-public-rows |
| [teamcloud](https://gpuprice.cn/platform/teamcloud) | TeamCloud | 4 | 4 | 4 | 0 | quote-covered |
| [tencent](https://gpuprice.cn/platform/tencent) | 腾讯云 | 3 | 3 | 3 | 0 | quote-covered |
| [tencent-intl](https://gpuprice.cn/platform/tencent-intl) | Tencent Cloud 国际站 | — | 0 | 0 | 0 | no-public-rows |
| [tensordock](https://gpuprice.cn/platform/tensordock) | TensorDock | 3 | 3 | 3 | 0 | quote-covered |
| [tensorwave](https://gpuprice.cn/platform/tensorwave) | TensorWave | — | 0 | 0 | 0 | no-public-rows |
| [thcro](https://gpuprice.cn/platform/thcro) | THC.ro | 2 | 2 | 0 | 2 | excluded-rows |
| [theai](https://gpuprice.cn/platform/theai) | The AI Cloud | — | 0 | 0 | 0 | no-public-rows |
| [theta](https://gpuprice.cn/platform/theta) | Theta EdgeCloud | 7 | 7 | 7 | 0 | quote-covered |
| [thunder](https://gpuprice.cn/platform/thunder) | Thunder Compute | 4 | 4 | 4 | 0 | quote-covered |
| [tiangong](https://gpuprice.cn/platform/tiangong) | 天工开物 | — | 0 | 0 | 0 | no-public-rows |
| [together](https://gpuprice.cn/platform/together) | Together AI | — | 0 | 0 | 0 | no-public-rows |
| [tooserver](https://gpuprice.cn/platform/tooserver) | TooServer | 1 | 1 | 0 | 1 | excluded-rows |
| [totallydigital](https://gpuprice.cn/platform/totallydigital) | Totally Digital | 4 | 4 | 0 | 4 | excluded-rows |
| [trooper](https://gpuprice.cn/platform/trooper) | Trooper.AI | 13 | 13 | 13 | 0 | quote-covered |
| [tvoycloud](https://gpuprice.cn/platform/tvoycloud) | Твой.Клауд（tvoy.cloud） | 1 | 1 | 1 | 0 | quote-covered |
| [twcloud](https://gpuprice.cn/platform/twcloud) | 台智雲 Taiwan AI Cloud | 2 | 2 | 2 | 0 | quote-covered |
| [ucloud](https://gpuprice.cn/platform/ucloud) | UCloud | — | 0 | 0 | 0 | no-public-rows |
| [unicloud](https://gpuprice.cn/platform/unicloud) | 紫光云 | — | 0 | 0 | 0 | no-public-rows |
| [unihost](https://gpuprice.cn/platform/unihost) | Unihost | — | 0 | 0 | 0 | no-public-rows |
| [upcloud](https://gpuprice.cn/platform/upcloud) | UpCloud | 2 | 1 | 1 | 0 | quote-covered |
| [utho](https://gpuprice.cn/platform/utho) | Utho | — | 0 | 0 | 0 | no-public-rows |
| [vagon](https://gpuprice.cn/platform/vagon) | Vagon | 2 | 2 | 2 | 0 | quote-covered |
| [vast](https://gpuprice.cn/platform/vast) | Vast.ai | 22 | 22 | 22 | 0 | quote-covered |
| [velocihost](https://gpuprice.cn/platform/velocihost) | VelociHOST | 3 | 2 | 0 | 2 | excluded-rows |
| [verda](https://gpuprice.cn/platform/verda) | Verda | 11 | 11 | 11 | 0 | quote-covered |
| [vessl](https://gpuprice.cn/platform/vessl) | VESSL | 4 | 3 | 3 | 0 | quote-covered |
| [virtaicloud](https://gpuprice.cn/platform/virtaicloud) | 趋动云 | — | 0 | 0 | 0 | no-public-rows |
| [volcengine](https://gpuprice.cn/platform/volcengine) | 火山引擎 | — | 0 | 0 | 0 | no-public-rows |
| [voltagegpu](https://gpuprice.cn/platform/voltagegpu) | VoltageGPU | 2 | 2 | 2 | 0 | quote-covered |
| [voltagepark](https://gpuprice.cn/platform/voltagepark) | Voltage Park | — | 0 | 0 | 0 | no-public-rows |
| [vpsttt](https://gpuprice.cn/platform/vpsttt) | VPSTTT | 14 | 14 | 0 | 14 | excluded-rows |
| [vultr](https://gpuprice.cn/platform/vultr) | Vultr | 11 | 11 | 11 | 0 | quote-covered |
| [wangsu](https://gpuprice.cn/platform/wangsu) | 网宿科技 | 1 | 1 | 1 | 0 | quote-covered |
| [webnx](https://gpuprice.cn/platform/webnx) | WebNX | 3 | 3 | 0 | 3 | excluded-rows |
| [whitefiber](https://gpuprice.cn/platform/whitefiber) | WhiteFiber | — | 0 | 0 | 0 | no-public-rows |
| [xai](https://gpuprice.cn/platform/xai) | xAI | — | 0 | 0 | 0 | no-public-rows |
| [xdn](https://gpuprice.cn/platform/xdn) | XDN IDC | 3 | 3 | 0 | 3 | excluded-rows |
| [xesktop](https://gpuprice.cn/platform/xesktop) | Xesktop | 1 | 1 | 1 | 0 | quote-covered |
| [xiangongyun](https://gpuprice.cn/platform/xiangongyun) | 仙宫云 | 4 | 4 | 4 | 0 | quote-covered |
| [xingluan](https://gpuprice.cn/platform/xingluan) | 星鸾云 | 5 | 5 | 5 | 0 | quote-covered |
| [xserver](https://gpuprice.cn/platform/xserver) | XServer VPS for GPU | 1 | 1 | 1 | 0 | quote-covered |
| [yotta](https://gpuprice.cn/platform/yotta) | Yotta Shakti | 3 | 3 | 0 | 3 | excluded-rows |
| [yottalabs](https://gpuprice.cn/platform/yottalabs) | Yotta Labs | 9 | 9 | 9 | 0 | quote-covered |
| [yougpu](https://gpuprice.cn/platform/yougpu) | YouGPU | 7 | 7 | 7 | 0 | quote-covered |
| [zenlayer](https://gpuprice.cn/platform/zenlayer) | Zenlayer | — | 0 | 0 | 0 | no-public-rows |
| [zhipu](https://gpuprice.cn/platform/zhipu) | 智谱 AI | — | 0 | 0 | 0 | no-public-rows |
| [zqcloud](https://gpuprice.cn/platform/zqcloud) | 智启云川 | 2 | 2 | 0 | 2 | excluded-rows |

## 快照与复验

本机原始 HTML 缓存：`/tmp/gpu-coverage-audit-20261128/`（临时审计材料，不是生产依赖，未提交）。目录/首页/摘要 SHA-256：

| 输入 | SHA-256 |
|---|---|
| directory | df93d93db1a88bdd693b1216ee473985924d064309199d8c018af0722bbd83d7 |
| home | 0916bc940b554a8ceda149eecec60b1b641b9436ea7e11a5ea2a4198437cee6f |
| summary | a58b389314d653ad32adf789200ff9780ce4f4c2a3a1b0a423e0c49da135b66d |

运行 `node --test tests/ingestion.test.mjs tests/coverage-audit.test.mjs` 验证单位语义、购买约束、排除项、来源记录、原始时间、别名匹配、官方/聚合区分和报告确定性；再运行 `npm test` 检查项目回归。重放结果无需更新 catalog 或重新抓取全部主页。

本次最终验证：`npm test` **147/147 通过**；两个模块语法检查及限定路径 `git diff --check` 通过；`git diff --numstat -- data/catalog.json data/platforms.json` 无输出。
