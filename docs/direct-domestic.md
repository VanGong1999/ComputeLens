# 国内官方 GPU 价格适配器

核查日期：2026-11-28（Asia/Shanghai）。实现位于 `src/direct-domestic.mjs`，测试和真实响应片段分别位于 `tests/direct-domestic.test.mjs`、`fixtures/direct-domestic/`。编排、来源优先级与汇率换算由 `src/direct-pricing.mjs` 负责。

## 实际在线覆盖

最后一轮使用项目 `fetchResource` 实际访问全部 7 个 descriptor URL，单次验证超时为 **18 秒**，沿用默认 4 MiB 上限，没有调整全局配置。观察时间为 **2026-11-27T16:11:57Z / 北京时间 2026-11-28 00:11:57**。7 家均返回 `online`，解析 **290 条**报价；这不是 290 个 GPU 型号，也不是可购买库存数。生产编排默认 10 秒可能出现不同结果，应以当轮 source health 为准，不把本次成功当成永久在线保证。

| canonical provider | 官方直采入口 | 数量 | 实际范围 |
|---|---|---:|---|
| 优云智算 | [公开价格表](https://www.compshare.cn/price-list) | 141 | 12 个型号/显存表的按量与抢占式列，包含不同卡数及 CPU/RAM 套餐 |
| 丹摩 DAMODEL | [公开价格 API](https://www.damodel.com/api/public/price?region=cn-north-b) | 17 | cn-north-b 规格；18 行原响应排除 1 行 CPU-Only，保留按量/spot 和现行折扣 |
| Featurize | [公开实例页](https://featurize.cn/vm/available) | 55 | 页面 hydration 中 56 个宿主记录，排除 CPU；按宿主 SKU 保留，不把宿主卡数当实例租用卡数 |
| 共绩算力 | [官方定价](https://suanli.cn/price/) | 60 | 22 条服务/云主机、8 条 Job 按量、8 条 Job 抢占、22 条 8 卡裸金属小时时长包 |
| 极智算 | [官方首页](https://www.jygpu.com/) | 3 | 当前首页三张 GPU 容器报价卡片的小时价，排除划线价及月付折扣 |
| 智星云 | [官方首页](https://www.ai-galaxy.cn/) | 7 | 七张限时优惠卡片，HTML 内逐卡明确标有元/小时，保留 SXM4 和显存差异 |
| 算家云 | [官方首页](https://suanjiayun.com/) | 7 | 算力服务区明确带小时计价的卡片；3060 卡片未写时间单位，排除 |

CompShare/UCloud 在这里是注册表中的“优云智算”，未重复建立供应商。调查共覆盖 12 家，另 5 家的具体限制见下文。所有金额均从传入的响应实时读取，生产模块没有价格常量、聚合源数据或历史价格兜底。

## 接口和报价语义

导出 `DOMESTIC_ADAPTERS` 和 `DOMESTIC_BLOCKERS`。每个 adapter 包含 `id`、`provider`、`providerUrl`、`url`、`kind`、`parse(text)`；当前 7 家均只需一次 GET，不使用 `collect`。`provider` 和 `providerUrl` 精确匹配现有注册表。

每条报价包含 `gpu`、`memory`（可为 null）、`hourly`、`currency: 'CNY'`、`priceBasis: 'per-gpu-hour'`、`priceType`、`priceNature: 'list'`、`variant` 和中文 `notes`。页面/API 没有提供可核实库存时，不填库存。页面公开现售/促销展示价为 list，并在 notes 限定促销资格、有效期及订单条件；本次没有采纳历史文章或典型价格示例。未来若使用这类资料，必须标注 historical/typical，不能纳入活跃报价。

- **按卡换算不改变套餐门槛。** 优云原 8 卡实例 20.10 元/小时，输出 hourly=2.5125，gpuCount=8，cpu=124，ram=940。CPU/RAM 仍为整实例资源。共绩裸金属原 8 卡 15.84 元/小时输出 1.98，同时保留 gpuCount=8，不暗示能租单卡。未将日、周、月价格除时长伪装按量价。
- **服务与 SKU 不合并。** variant 区分共绩 service/job/bare-metal、丹摩 spec_id、Featurize 公共宿主 ID，以及优云型号/显存/卡数/CPU/RAM 套餐。公开价变化不影响身份；已去掉优云等卡片的数组序号，源行重排不改变 ID 输入。
- **未知卡数省略。** 极智算、智星云、算家首页没有独立验证实例卡数，省略 gpuCount。丹摩单卡规格、Featurize 单个 GPU 租用单位及共绩卡时价使用对应报价单位；不将 max_gpu_count、availableUnitCount 或宿主 gpuCount 当成租用数量或平台库存。
- **准确保留变体。** RTX 4090 48GB 与 24GB 分开，4090D 不变成 4090，A800 SXM4、H800 PCIe、V100 SXM2、PRO6000D 保留后缀。明确的名称/容量才对齐已有 GPU matchNames；不凭常识补 SXM/PCIe。
- **Featurize 显存读数异常不造型号。** 页面存在 gpuMemory=25165824000 等读数，同时标称 RTX 4090。不能据此创造“25.165824GB”物理卡：当无明确标称且字节单位/读数口径不一致时，memory=null、gpu 保留源 gpuType，原值写入 notes。明确 48G/96GB 的名称或整十进制 GB 值才填容量；RAM/磁盘按原字节字段换算十进制 GB 并保留原值。
- **地区匹配不擅自扩展。** 丹摩的 `cn-north-b` 为 API 查询区域，保留在 notes 和 variant 中；没有把它直接写成物理可用区或 location，避免在不了解主线地域映射时改变聚合补缺匹配。

## 证据及逐行核对

### 优云智算

解析页面 `pl-table-card` 内的 GPU 名称、显存、六列表头及逐行配置；只读取“按量计费 /元”和“抢占式定价 /元”。缺失抢占价格 `/` 不产生报价，数量或表头改变会报错。使用独立 Python HTMLParser 对本次完整响应的 **141 条**逐行核对了显存、卡数、CPU、RAM、原币小时价及价格类型。小时计价与实例规则参考[官方计费文档](https://www.compshare.cn/docs/operation/charge/billdescribe)。官网首页的“仅需”价格与完整配置表可能对应不同套餐，适配器以配置表为准。

### 丹摩

公开 endpoint 来自官网实际加载的 [index-DTWoUlzY.js](https://www.damodel.com/3.8.33/index-DTWoUlzY.js)，不是推测 URL。匿名请求成功返回 result 数组。页面 [Home-BC7s7gYd.js](https://www.damodel.com/3.8.33/Home-BC7s7gYd.js)、[states-DqaxfZEa.js](https://www.damodel.com/3.8.33/states-DqaxfZEa.js) 与 [FormatUtils-DVMr76xB.js](https://www.damodel.com/3.8.33/FormatUtils-DVMr76xB.js) 确认：小时字段为 hourly_price，价格乘 hourly_discount，显示四舍五入至两位，显存按 gpu_mem/1024 展示。[官方计费说明](https://doc.damodel.com/cost/charging.html) 说明按显卡数量及小时计费。

独立 Decimal 运算核对 **17 个 GPU SKU**，包括 A800 原价 7.2×0.7097=5.10984、页面显示 5.11，以及 RTX 4090 spot=1.2。保留各 spec_id，不只挑最低价；rush_sale_status 不擅自解释为库存。

### Featurize

读取公开实例页 `__NEXT_DATA__.props.pageProps.ihosts`。实际页面脚本 [vm/[tab] chunk](https://featurize.cn/_next/static/chunks/pages/vm/%5Btab%5D-c36f7d820ba1beb8.js) 的按量价为租用单位数乘 unitPrice，长期价使用另一组 ltps 字段；没有用宿主 gpuCount 作除数。[实例租用文档](https://docs.featurize.cn/docs/manual/instance-rent) 确认显示小时价、实际按分钟计费。

逐行核对 **55 条宿主报价**的 unitPrice、宿主 ID、GPU 原始显存值。相同型号可能对应不同 CPU/内存/盘或容量读数，未强行压成一个最低价。fixtures 删除内部 IP、hostname 及无关字段，保留公开 ID 支撑稳定身份测试。

### 共绩算力

使用[价格页](https://suanli.cn/price/)三个 GPU 表格的独立表头确定服务类型。第一、二表明确写卡时定价；第三表明确写“小时时长包 (8 卡)”。独立逐行核对 **60 条**显存、卡数、价格类型及金额；没有采用同页大模型 token、存储、日/周/月套餐数值。

### 三家公开首页

逐卡核对 HTML 中的型号、显存与当前小时金额：

| 来源 | 核对的原始型号/显存 → 元/小时 |
|---|---|
| [极智算](https://www.jygpu.com/) | NVIDIA 4090 24GB→1.57；华为 910B 64GB→2.97；燧原 S60 48GB→0.99 |
| [智星云](https://www.ai-galaxy.cn/) | A100-SXM4 80G→8.0；A100-SXM4 40G→2.75；A800-SXM4 40G→2.31；RTX 5090 32G→3.16；RTX 4090 48G→2.53；RTX 4090 24G→1.65；A40 48G→2.20 |
| [算家云](https://suanjiayun.com/) | A100 SXM4 80G→9.80；RTX 4090 24G→1.24；RTX 4090D 24G→1.14；RTX 5090 32G→2.68；RTX 3090 24G→1.20；L40S 48G→5.08；RTX 4090 48G→2.28 |

算家首页先前未压缩传输多次返回不完整正文，随后 `curl --compressed` 和项目 fetchResource 均成功取得完整页。解析器不补全失败响应，也不缓存上面的金额。这些表格是此次核验记录，不是代码中的价格来源。

## 未获得公开价格的来源

`DOMESTIC_BLOCKERS` 的每项为 `{provider,url,reason,status}`，可供主线生成明确 fallback 诊断，不冒充官方报价 adapter。

| 平台 | 本次实际观察 | status |
|---|---|---|
| AutoDL | 官方前端使用 [machine/search](https://www.autodl.com/api/v1/machine/search) POST；匿名请求返回 `AuthorizeFailed` 和登录超时。公开 gpu_type 只有型号/显存等规格，没有小时价；GET search 返回404 | auth-required |
| 恒源云 | 从官方前端 apiAddress 确认 [市场 API](https://api.gpushare.com/app/api/market/machine/list)；匿名 GET 返回 `status:401,msg:Authentication Failed`。官网只给 Loading 壳 | auth-required |
| 矩池云 | 官网链接的 [GPU 市场](https://matpool.com/host-market/gpu) 多次 GET 超时；[计费页](https://matpool.com/catalog/pricing) 只提供规则，未取得型号对应小时价 | unavailable |
| 骋风算力 | [官网](https://www.cfgpu.com/) 浏览结果要求 JavaScript，直接 GET 本次为空；不能因此断言一定需要登录/API key | unavailable |
| 晨涧云 | [官网](https://www.mornai.cn/) 列型号/显存/宣传折扣比例，没有对应小时金额；本次未取得其他可核实价表，不猜测价格 | no-public-price |

以上是本次调查结果，不代表供应商永久没有公开价格。聚合 fallback 的选择仍由主线负责。

## Fixtures 和验证

fixtures 为本次真实官方响应的精简版本：优云保留全部 12 个型号表的代表性原始行（含多卡、缺失 spot、48GB）；共绩保留三个 GPU 表；丹摩保留全部规格的价格相关字段及 CPU 排除案例；Featurize 保留宿主价格字段并移除内部网络信息；三家首页只留报价卡片。没有虚构机器、价格或库存。测试中的坏表头/坏卡数输入由真实 fixture 变更，用于验证拒绝不明确数据。

执行结果：

- `node --test tests/direct-domestic.test.mjs`：11 项通过，包括名称、原币价格、显存变体、多卡套餐、计费列、异常数据、稳定 variant 与行重排。
- 独立逐行审计：优云141、丹摩17、Featurize55、共绩60以及三家首页17条，合计290条，与真实响应一致。
- 单独适配器核查时全套105项通过；最终集成验证以 [直采验收记录](direct-pricing-validation.md) 为准。

重新验证可直接对 descriptor.url 调用项目 fetchResource，再执行 descriptor.parse(response.text)。网络失败、解析异常和空数组应原样暴露给主线；不要在适配器中回填 fixture 或报告内的历史金额。
