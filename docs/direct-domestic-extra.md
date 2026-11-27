# 国内官方直采扩展

核验日期：2026-11-28（北京时间）；首轮 00:26–00:40，仙宫云于 00:41 后补充核验。原核查范围为15家候选：本模块实现5家，9家仍记录阻塞，骋风算力随后由独立模块接入。extra 模块已接入总采集调度，既有七个适配器继续独立运行。

## 实测结果

使用项目现有 `fetchResource` 的默认 10 秒、4 MiB 限制，四个端点均返回 `online`；对当天新获取响应逐行独立核对，共 102 条；另经匿名 POST 实测仙宫云 4 条，合计已验证 106 条。没有使用缓存价格、聚合价格、登录凭证或前端内置示例兜底。该数量是公开标价记录数，**不是有库存的可下单数量**，同型号多个商品分别保留。

| registry 名称 / adapter id | 官方获取地址 | 实际解析条数 | 单位与筛选 |
| --- | --- | ---: | --- |
| 算力自由 / `gpufree` | [热门资源 API](https://www.gpufree.cn/api/v1/public/instance/resources/hot) | 5 | `NORMAL` 策略 `price.price` 为分，除以 100 为人民币/卡时 |
| D算力（亿速云） / `ddd` | [GPU 市场](https://www.ddd.cn/gpu/) | 3 | 容器表“小时价格”元；SKU 元数据明确卡数，保留实际套餐卡数并按卡数除价 |
| 星海智算 / `spacehpc` | [实时规格 API](https://spacehpc.com/api/console/v2/VmGPU/listVmConfigUnit) | 7 | `unitPrice` 为官网“时”报价；排除 CPU 和两个无法确定芯片的泛称型号 |
| Gitee AI / `gitee-compute` | [模力方舟市场 API](https://moark.com/api/base/market/products?size=100&page=1) | 87 | 96 个商品中只收 `physical_gpu`，排除 CPU、虚拟 GPU、claw 等；`hour_price` 元/卡时 |
| 仙宫云 / `xiangong` | [公开只读 machine/list](https://api.xiangongyun.com/api/machine/list) | 4 | POST JSON；`price_per_hour / 1e8` 为人民币/卡时；仅接受 `min===1`，其他值抛错；`max` 不除价 |

所有输出均为原币 CNY、`priceBasis: per-gpu-hour`、`priceType: ondemand`、`priceNature: list`。没有把包日/包月价格摊成按需小时价格。市场中暂时不可租的商品仍可能有公开标价；不据标价承诺可租，不把资源池总数当套餐数量。

## 单位证据与处理边界

### 算力自由

[官方计费文档](https://www.gpufree.cn/docs/guide/finance/billing_policy.html)明确市场计算资源单价按卡计，按需小时价按秒结算。官网 [index-CId7Ae6X.js](https://www.gpufree.cn/assets/index-CId7Ae6X.js) 的 `getProdHot` 调用上述 API，`NORMAL` 取 `price.price`，显示时除以 100 并带“时”。适配器遇到其他价格策略会报错，不将最低价区间当固定套餐价格。

本次对应 S4000 48GB、L40S 48GB、L40 48GB、RTX 4090 24GB、A100 80GB。L40S 的 vendor 标识含 `45GB`，商品名明确为 48G；使用商品标称 48GB，原 vendor 原样写入 notes。API 没有起租卡数，不填 `gpuCount`；也不把前端静态可售标记当库存。CPU/RAM 为商品所列资源。磁盘扩展与其他账单项目未并入计算价格。

### D 算力

只解析 `app-spec-box` 容器表，要求“小时价格 / 月价格”表头对应列正确，并核对行内可见型号、显存、CPU、RAM、磁盘、人民币金额与 URL 编码 `data-spec` 一致。GPU 计数来自实际 SKU 的 `gpu_count`；CPU/RAM 保留整套餐资源。

本次三个 SKU 为 `YD2lBTxs`（4090）、`6P4eRgYS`（3090）、`KWZsw2Mq`（P40），均明确单卡。4090 市场套餐为 32 核/64GB、1.68 元/小时，与首页 0.98 元宣传起价不同；采用可核对的市场套餐，不采用宣传起价。旁边物理机表只有月价，不采。

### 星海智算

目录中的“星星海”名称不新建 provider，沿用 registry 的“星海智算”。官网 [首页组件](https://spacehpc.com/assets/index-22c839b7.js) 通过 [website 模块](https://spacehpc.com/assets/website-3cdc5414.js) 的 `getGPUConfigList` 调用实时 API；组件按“时/天/月”分别读取 `unitPrice/dayPrice/monthPrice`。

必须读取 API，不使用该 JS 内的备用价格数组。保留 API 标称显存，包括 4090 48GB；3090 高配版与普通版的 SKU/variant 不同，不推测高配具体资源。“专业大显存”“顶级大显存”没有可核对芯片型号，排除；CPU 也排除。没有 GPU 起租数量字段，省略 `gpuCount`。

### Gitee AI / 模力方舟

Gitee AI 官方站现转向模力方舟；provider 仍使用 registry 的 `Gitee AI`，`providerUrl` 为 registry 官网。报价来自该平台可购买的算力市场本身，不来自 gpuprice 转引；市场供应商字段不改变销售平台归属。

[官方市场页](https://moark.com/compute)及[计费说明](https://moark.com/docs/compute/billing)明确小时按量模式。市场页面客户端 SDK 调用 `/api/base/market/products`，可见商品组件显示人民币 `hour_price / 小时`；日/周/月字段另列。`gpu_num` 与 `gpu_idle` 在页面是“可用/总数”库存显示，**不是整包 GPU 数**，不能将 `hour_price` 除以它们，也不能据此填 `gpuCount`。

只接受物理 GPU 商品，保留原卡型子型号（910B2/910B2C 等）；MTT S4000 规范成“摩尔线程 S4000”，Ascend 规范成“昇腾”，4090 D 规范成4090D，其余不推断。CPU/RAM 原样作为商品配置。notes 保留 API 的库存、health_status、unavailable_for_start 原始字段，不承诺能开机。

提供 `collect({get})` 按 100 条翻页，直至已读取原始商品数达到 total；传输失败、重复 SKU、空页但尚有数据、超过 20 页均抛错，不静默返回半份结果。`parse(text)` 本身可处理单页。variant 包含物理服务类型、商品 ID、机器 ID，不包含价格和排列位置。

### 仙宫云

已撤销旧 GET blocker：接口无需登录，GET 返回 Method Not Allowed 只说明请求方法不匹配。实际匿名 POST 得到 HTTP 200、`code:200`、`success:true`、`status:success`，当前返回 4 个规格。没有 Cookie、Authorization、签名或 API key；没有调用创建实例、订单或其他写接口。

适配器 `collect({get})` 仅调用固定、已核实的只读 URL：

```js
get('https://api.xiangongyun.com/api/machine/list', {
  method: 'POST',
  headers: {'Content-Type': 'application/json'},
  body: JSON.stringify({group: null})
})
```

[官方请求模块](https://www.xiangongyun.com/assets/request-BSkFxym7.js)使用 POST JSON；[GPU 卡片组件](https://www.xiangongyun.com/assets/BackTop-xrrGmIwU.js)传入 `{group: localStorage.getItem('group')}`，展示格式化后的 `price_per_hour`，货币符号 ¥，明确标注“1 GPU / 小时”。[主模块格式化函数](https://www.xiangongyun.com/assets/index--v7xzqld.js)以 `e / 1e8` 换算，不能除以 100。

真实响应样例：4090 D 48GB 为 259000000 → 2.59 元/卡时；4090 48GB 为 339000000 → 3.39；4090 D 24GB 为 159000000 → 1.59；4090 24GB 为 189000000 → 1.89。以上是本轮观察值，运行时只读取新响应；不导入 fixture 或把这些值当默认价格。原 GPU 型号完整保留在 notes/variant，4090 D 规范为 4090D，不丢失显存版本。

当前**只接受 `min === 1`**，其他值明确抛出“最小选卡数语义未支持”，不输出该响应的部分报价，交由主线诊断/补缺。原因是全站 quantity 模型尚未区分最小选卡数量与整机倍数，不在本任务修改。`min` 保存为 raw `minGpuCount: 1`，是最少购买卡数；**非整机套餐、非购买倍数**，不填 `gpuCount`，不以 `min` 或 `max` 除价。[部署组件](https://www.xiangongyun.com/assets/Deploy-ClD5bpMS.js)用 `price_per_hour × 选卡数量` 计算基础小时总价，CPU/RAM 也按所选卡数乘以每卡配置。raw CPU/RAM 保留每卡规格，不能冒充多卡整实例资源。`max`、机房清单只写 notes，不据它们构造固定套餐或保证库存；variant 不含变动价格、max 或行号。最小数量不再为 1 时直接拒绝，不推断可购买单位。

只接受本次已验证的单一小时价：整数价格必须安全、正数且 `price_per_hour_max === price_per_hour`；若未来变成区间价，抛错交由诊断/补缺，不猜具体套餐。状态异常、错误 schema、非法购买数量同样抛错；空成功列表返回空数组。扩容盘、付费镜像以及包日/周/月字段不混入基础按量价。

主线传输衔接要求：`collectDirect` 的 `trackedGet`、默认 get 和 `fetchOfficialResource` 必须向 `fetchResource` 透传有限 request options，并只放行此已核实的只读 POST；默认 GET 不变。目前仅输出 `minGpuCount:1`，无需主线扩展数量模型；将来支持其他最少数量必须先区分最小值与固定套餐倍数，再解除此限制。本任务只更改 extra 文件，未修改这些主线实现。

## 已调查但未实现的来源

以下为本轮的观察，不表示平台永远没有公开接口，也不把网络失败推断成登录限制。模块导出带北京时间日期的 `DOMESTIC_EXTRA_BLOCKERS`；主线可按这些事实保留聚合补缺。

| 平台 | 本轮实际访问地址 | 阻塞事实 |
| --- | --- | --- |
| 趋动云 | [官网](https://www.virtaicloud.com/) | 首页公告开发、训练、推理等功能（模型广场除外）停止服务；没有取得可采时租表 |
| 潞晨云 | [官网](https://cloud.luchentech.com/) | 返回企业算力/模型介绍和联系入口，未取得 GPU 小时报价行 |
| PPIO 派欧云 | [官方价格页](https://ppio.com/pricing?gpu=1) | 浏览工具可见“GPU服务即将下线”；模型 token 价格不是 GPU 小时价 |
| 并行智算云 | [官网](https://ai.paratera.com/) | HTTP 约16秒超时无正文；浏览工具也超时，不推断服务状态 |
| 无问芯穹 | [云平台](https://cloud.infini-ai.com/) | HTTP TLS 失败；浏览工具转向企业官网，无已核对 GPU 小时行 |
| 晨涧云 | [匿名资源 API](https://api.mornai.cn/app-api/cloud/resource/gpu?tenant-id=1) | 不带 tenant-id 返回租户标识错误；带公开租户标识返回价格，但官网对应显示单位为“天”；容器询价另用 POST |
| 智川云 | [官网](https://gpuhome.cc/) | 重试取得前端壳，后续主 JS 获取 TLS 失败，没有完成单位核对 |
| OneLinkAI 万联易算 | [GPU 云](https://onelinkai.cloud/gpucloud) | 此页超时；pricingList 实际返回模型 API 价格 |
| OneThingAI | [官网](https://onethingai.com/) | 裸金属页面列配置、联系商务询价；未取得实际小时金额 |

[gpuprice 平台目录](https://gpuprice.cn/platforms)仅用于发现官网，不用于报价提取。本轮没有遍历全部目录。

## 测试与接入

- `node --test tests/direct-domestic-extra.test.mjs`：11 项通过。
- `npm test`：156 项通过（本轮验证时的共享工作区快照）。
- 另用项目 `fetchResource` 获取四个真实端点，无额外 timeout/maxBytes；输出 5 / 3 / 7 / 87 条。对 102 条逐行独立比对原价、显存、CPU/RAM 和明确卡数。
- 仙宫云另外用真实 HTTP POST 经 adapter.collect 验证 4 条，并逐行核对源价格和 min；主线透传更新后再次用真实 collectDirect 验证为 online、4 条、零拒绝（gpuCount=null、minGpuCount=1）；同一份完整匿名响应保存为 `fixtures/direct-domestic-extra/xiangong.json`。
- tests 覆盖 POST URL/body/headers、1e8 换算、min 非1明确拒绝/max 不除价、状态失败和区间价格拒绝，以及分转元、月价/小时价防混淆、可见行与元数据不一致、未知芯片排除、稳定 variant、分页与失败传播、多卡套餐卡数及整实例 CPU/RAM。
- fixtures 来自本轮 HTTP 正文：两个完整小型 JSON 响应、D 容器表原文；Gitee 保留原 total=96 与三个实际商品的必要字段，省去其他商品和非解析字段。测试构造的八卡变体仅用于验证归一化，不声称线上有该八卡套餐。

总调度通过 `DOMESTIC_EXTRA_ADAPTERS` / `DOMESTIC_EXTRA_BLOCKERS` 接入；模块导入本身没有网络副作用。所有价格均从调用时正文读取，fixtures 不进入运行时代码。

补充核查：骋风算力已通过浏览器定位匿名 POST 首页价格接口，原“空正文”结论仅描述早期请求结果，现由[独立适配器](direct-cfgpu.md)接入；完整市场仍需登录。
