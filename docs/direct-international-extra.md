# Additional international official GPU prices

`src/direct-international-extra.mjs` 在既有适配器之外扩展六家官方公开报价，已接入统一采集调度；不调用租用接口。

## 本次实采与覆盖

2026-11-27 16:26 UTC（北京时间 2026-11-28 00:26）匿名官方 GET；六个价格页均 HTTP 200。实际响应逐行核对后得到 **6 家、108 条 USD/GPU-hour 公开报价**。这是公开标价观察，不是可用库存或结算承诺。

| 官方来源 / descriptor ID | 条数 | 严格取值范围 |
| --- | ---: | --- |
| [Modal](https://modal.com/pricing) / `modal-extra` | 11 | GPU Tasks 的 Nvidia 行；`/ sec` × 3600；只读可访问文本中的完整小数，不拼接动画数字 |
| [Beam](https://www.beam.cloud/pricing) / `beam-extra` | 1 | Serverless → Start instantly：RTX 4090 PCIe 24GB，$0.69/hr；排除 committed spend、from 价格、CPU/RAM 行和 endpoint 示例总价 |
| [JarvisLabs](https://jarvislabs.ai/pricing) / `jarvislabs-extra` | 14 | GPU prices per hour 表，确认选中 1× GPU；7 型号各 on-demand/spot 两价 |
| [Thunder Compute](https://www.thundercompute.com/pricing) / `thundercompute-extra` | 4 | GPU instance prices 表；每行启动链接明确 `gpuCount=1`；排除竞品比较、存储和请求访问的 sandbox 表 |
| [SaladCloud](https://salad.com/pricing/) / `salad-extra` | 68 | USD per GPU-hour 表，17 型号 × High/Medium/Low/Lowest；不读月价和尚未加载的供应数量 |
| [Paperspace](https://www.paperspace.com/pricing) / `paperspace-extra` | 10 | 基础 GPU 小时价卡片；明确单价与 `/ hour`；排除多价 H100、带星号的多年承诺价、月价、effective-hourly 和多 GPU 卡片 |

精简真实 HTML 保存在 fixtures；`provenance.json` 包含每次 GET URL、HTTP 状态、时间、原响应 SHA-256、fixture SHA-256、精简方法及解析条数。完整响应与精简 fixture 的解析数组在本次验证中完全一致；夹具未替换真实价格。采集时间不是官方发布时间；这些页面未提供明确的价格发布日期，故不生成 `sourcePublishedAt`。

## 单位、资源与型号

- Modal 使用官方 GPU 秒价乘 3600，保留小数精度。如 B300 0.001972 USD/s → 7.0992 USD/h。CPU、RAM、存储、网络另计。[计费说明](https://modal.com/docs/guide/billing)、[GPU 配置](https://modal.com/docs/guide/gpu)、[抢占说明](https://modal.com/docs/guide/preemption)：GPU Functions 默认可被抢占。`ondemand` 表示普通按用量价，不保证不可抢占。仅 A100 两行显式给出 80/40 GB，其余 VRAM 保留 null。
- Beam 的 $0.69 是 GPU 组件价，附加 CPU/RAM 另收费，按毫秒计费；页面的完整 endpoint 示例 $1.77/hr 不作单 GPU 组件报价。明确 PCIe，不能并入 SXM。
- JarvisLabs 的选择器明确 1×，实例时价除以 1；CPU/RAM 为该实例资源。保留 SXM、Blackwell 和原始显存。只读美元列，不能把 INR 或折扣百分比当价格。
- Thunder Compute 通过每行启动链接确认 1 GPU。资源范围及最大值仅进 notes，不当作实际分配的 cpu/ram/disk；实例时价除以 1。H100 保留 SXM，L40 不改成 L40S。
- Salad 的四列都是官方按用量优先级价格，使用 `ondemand`；优先级不是 spot auction。高优先级可抢占较低优先级，节点也可能断开；CPU/RAM 已含。`variant=priority-high|medium|low|lowest` 保留同型号的全部价格。Laptop 与桌面型号严格分开。没有将单位“每 GPU”转换为实例 `gpuCount=1`。
- Paperspace 页面说明多 GPU 实例按倍数增加基础规格和价格，据此读取基础 per-GPU 时价；不声称当前实例 GPU 数量。V100/P6000/P5000/P4000/M4000 的显存取明确 `GB GPU`，其余不拿系统 RAM 冒充 VRAM。排除存在两价和不一致 GPU 文案的 H100 卡片，以及 A100-80G 三年承诺价。`A4000/A5000/A6000` 规范为 `RTX A4000/A5000/A6000`；旧 `RTX4000/RTX5000` 规范为 `Quadro RTX 4000/5000`，不改成 Ada 系列。

## 给主采集器的接口

```js
import {
  INTERNATIONAL_EXTRA_ADAPTERS,
  INTERNATIONAL_EXTRA_BLOCKERS,
} from './src/direct-international-extra.mjs';
// 主任务负责将 INTERNATIONAL_EXTRA_ADAPTERS 并入 collectDirect({adapters,...})。
```

每个 descriptor：`{id, provider, providerUrl, url, kind:'official-page', parse(text)}`。名称精确对应现有平台注册表。纯解析、不自行发请求、无依赖、Node 22；调用方 GET 返回 `fetchResource` 结构 `{status,text,checkedAt,...}`。解析失败/无行由主采集器暴露，不能默默伪装成聚合直采。

每条 raw：`gpu, memory, hourly, currency:'USD', priceType, priceBasis:'per-gpu-hour', priceNature:'list', notes, variant`。JarvisLabs/Thunder 才包含经证实的 `gpuCount:1`；其他省略。无证据的显存用 null、库存不填、region 不填并由注册表默认。所有币种保持来源原币，主采集器承担汇率换算。

ID 必须含 `variant`：Salad 四档价格尤其不能仅按 provider/GPU/显存去重。无 GPU 数量证据时不得利用价格单位补 1；`gpuCount` 与主层默认最小采购数应区别审计。

## 阻碍与聚合补缺

`INTERNATIONAL_EXTRA_BLOCKERS` 提供 `{provider,url,status,reason}`，reason 明确日期与所请求地址。2026-11-27 UTC 的事实：

| 来源 | 匿名 GET 观察 | 状态 |
| --- | --- | --- |
| [QuickPod](https://www.quickpod.io/) | HTTP 200，2409 字节 JS 应用壳，无 GPU 价格行 | `dynamic` |
| [Clore.ai](https://clore.ai/) | HTTP 200，页面未提供可提取的当前 USD/EUR/CNY GPU 小时租价 | `no-public-price` |
| [Novita AI](https://novita.ai/pricing) | HTTP 200，默认服务端内容为模型 API/token 价，GPU tab 小时价未包含于此响应 | `no-public-price` |
| [DigitalOcean](https://www.digitalocean.com/pricing/gpu-droplets) | 本环境直接匿名 GET 返回 403；网页索引能读取不能等同于采集器可取到 | `http-403` |

这些是特定地址、特定时间的观察，不声称平台没有公开 API；允许主层显示明确理由并使用聚合补缺。未登录、未读取密钥，不绕验证码、反爬或额度，不创建任何实例。[Lium](https://lium.io/) 的公开首页可达且包含报价卡片，但本轮限时未完成其独立逐行单位/实例解析，未虚构不可访问 blocker，也未计入覆盖。

## 验证

```sh
node --test tests/direct-international-extra.test.mjs
```

12 项测试：六家精确价格和型号配对；Modal 秒价换算；拒绝非小时/缺失数量证据；未知显存与 GPU 数量；保留 SXM/PCIe/Laptop；排除承诺/月价/附加资源；四档 variant 唯一；真实 fixture 哈希；通过现有 `collectDirect` 保留全部 108 条与原币价格。

联网验证只 GET 上述 descriptor.url；不要把可变网络价格作为离线测试断言。fixture 是上述时刻真实快照，新价格应更新实采证据与对应断言，不能编造行补测试。

本次最终验证：2026-11-27 16:35 UTC，使用仓库原有 `fetchResource`（8 秒超时、并发 6）及 `collectDirect` 再次对六个官方页面做匿名 GET，全部 online，条数仍为 11 / 1 / 14 / 4 / 68 / 10，共 108，无丢行。联网检查使用测试汇率 USD=1 仅验证 collector 数据流，未写入任何正式价格或汇率数据。运行本模块、原 international 模块及 direct-pricing 测试共 **36/36 通过**。
