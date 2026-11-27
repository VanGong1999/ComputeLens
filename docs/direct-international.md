# 国际平台官方价格适配器

实现：`src/direct-international.mjs`。提供纯解析 descriptor，由统一采集器处理优先级、换算与补缺；不登录、不读取密钥、不请求租用接口。

## 本次公开抓取覆盖

2026-11-28（Asia/Shanghai）通过未认证 GET 抓取下列官方网页，HTTP 200 原始响应逐行核对。完整原页与精简 fixture 的解析输出一致。**6 家当前公开标价，143 条报价；另 1 家历史参考，10 条。** 这是本次观察到的官网价格，不表示实时可租库存、订单报价或成交价。

| provider（registry 精确名称） | 官方来源 | 解析条数 | 范围与限制 |
| --- | --- | ---: | --- |
| RunPod | [GPU Pricing](https://www.runpod.io/pricing) | 38 | 19 个整卡型号，各含 Secure/Community 两层价格；`variant=secure/community`，不混入 MIG 或 Serverless |
| Lambda | [Instances](https://lambda.com/instances) | 22 | 8x、4x、2x、1x 页签的按需报价；原表已是 PRICE/GPU/HR，不再次除卡数 |
| Hyperstack | [GPU Pricing](https://www.hyperstack.cloud/gpu-pricing) | 13 | 仅 On-Demand GPU；保留 SXM、NVLink、SE；B200 原表为 192GB，不改成 180GB；CPU/RAM 是上限，只放 notes |
| Verda | [Pricing](https://verda.com/pricing) | 32 | GPU instances 内 16 个明确 1x 配置，分别按需/spot；保留 CC、SXM4/5/6 和两种 H100 主机配置；排除 CPU、集群、Serverless、token 价 |
| Nebius | [AI Cloud prices](https://nebius.com/prices) | 5 | 仅明确固定的 On-demand GPU-hour 列；不取动态 spot 的 from 下限、Contact us 或 L40S 的 from 价；原页未列 VRAM，因此 `memory:null` |
| OVHcloud | [Public Cloud prices](https://www.ovhcloud.com/en/public-cloud/prices/) | 33 | 仅普通 GPU 实例表的小时列；按原行明确卡数除实例价；`variant=SKU` 保留 LE/普通/ephemeral 差异；不取 AI 节点/月租/Coming soon；B300 原页显示缺货，输出 unavailable |
| TensorDock | [GPU Cloud](https://www.tensordock.com/cloud-gpus.html) | **10 参考** | 官方 typical 表标注 Last Updated: July 24, 2024；`priceNature:typical`、`sourcePublishedAt:2024-07-24`，**不得覆盖较新的聚合价或充当当前价格** |

所有本次真实报价原币种均为 USD，没有汇率换算。Verda 本次实际响应价格与搜索引擎缓存不同，以原始 HTTP 响应为依据，不采用缓存片段补数。

已核对计费说明：[RunPod Pods pricing](https://docs.runpod.io/pods/pricing)、[Lambda billing](https://docs.lambda.com/public-cloud/billing/)。官网标价和部署时最终配置/存储/税费仍可能不同，输出 notes 保留原表限定条件。

## Descriptor 与返回契约

```js
import { INTERNATIONAL_ADAPTERS, INTERNATIONAL_BLOCKERS } from '../src/direct-international.mjs';
// descriptor: { id, provider, providerUrl, url, kind: 'official-page', parse(text) }
// 调用方通过现有 get(url) 获取 text，检查 status 后传给 parse。
// parse 返回原生报价数组；空数组或抛错由主线记录并决定回退。
```

本组全部为 `parse(text)`，无需多阶段 `collect`。`providerUrl` 使用 registry 的官方入口（Lambda 的旧官方域名会重定向；OVHcloud 的 registry 入口是 GPU 产品页）。函数不接收聚合页面作为替代输入；遇到未知结构返回空数组，不伪造成功或从脚本执行内容提价。

每个 raw offer 含 `gpu`、`memory:number|null`、`hourly:number`、原生 `currency`、`priceBasis:'per-gpu-hour'`、`priceType:'ondemand'|'spot'`、`priceNature:'list'|'typical'`、`notes`。附加字段如下：

- `gpuCount`：仅在原页明确实例卡数时填写。Lambda 为页签中的 1/2/4/8；Verda 为明确的 1；OVH 为 GPU 单元格的数量。RunPod、Hyperstack、Nebius、TensorDock 不因“每卡小时价”而猜测单卡实例，省略该字段。
- `variant`：RunPod 为稳定的 `secure` / `community`；OVH 为原始 SKU，例如 `t2-45` 与 `t2-le-45`。这两字段参与主线 ID，避免同价、同卡、同 CPU/RAM 的不同配置被静默去重。
- `sourcePublishedAt`：仅来源明确提供日期时填写，TensorDock 为原页日期转 ISO `2024-07-24`，不是抓取时间。`priceNature:'typical'` 由主线分流至 `referenceOffers`，health 记录 `no-current-price` / old typical，允许聚合回退。
- `cpu` / `ram`：只对表中明确的实例资源填写；Hyperstack 的 Max 值不当作实际分配量，Nebius 的系统 RAM 不当作 GPU 显存。
- `availability`：仅 OVH 明示缺货行填 `unavailable`；其余省略。不输出猜测的 slots/stock/available。
- `region` / `location`：本组不推断地域；缺失时由主线使用 registry 默认区域。

GPU 名称只去掉 NVIDIA/Tesla 厂商前缀、统一明确的 RTX A 系列/PRO 写法、附加原页显存。RTX 4090、RTX A6000 等可与已有 catalog/spec matchNames 对齐；PCIe、SXM、SXM4/5/6、HGX、NVL、NVLink、SE、CC 绝不为匹配泛称而抹除。没有显存数据时不按型号补齐。

OVH 的原价是实例小时价，只有明确 `Nx GPU` 才除 N，结果保留原实例 `gpuCount=N`、SKU 和 notes 内原价/原口径。Lambda 本来就是每 GPU 小时价，不除 N。Verda 当前仅接收 1x 行，未来出现多 GPU 行要重新验证价格口径后再支持；不会只凭数字猜测计价单位。

## 不可直接读取的官方来源

`INTERNATIONAL_BLOCKERS` 当前记录一项：

| provider | 官方 URL | 观察结果 |
| --- | --- | --- |
| Scaleway | [GPU pricing](https://www.scaleway.com/en/pricing/gpu/) | 本环境 2026-11-28 未认证 GET 返回 HTTP 403 Forbidden；`status:http-error`，reason 保留日期与 403 |

这是一次实际失败证据，不是永久不可用结论。没有把搜索索引、第三方聚合价格标为 Scaleway 官方直采，没有绕验证码。主线据此给出回退理由；其他未实际调查的平台不添加猜测 blocker。TensorDock 官网本身可读，故不是网络 blocker，而是历史 typical 参考。

## Fixtures 与验证

`fixtures/direct-international-{runpod,lambda,hyperstack,verda,nebius,ovh,tensordock}.html` 是本次真实响应的精简摘录。仅移除导航、脚本、样式、SVG 和不参与解析的属性；保留价格、单位、表头、配置页签和必要的负例表。没有自行编造报价 fixture。

`fixtures/direct-international-provenance.json` 记录官方 URL、响应保存时间、HTTP 状态、原始响应字节数/SHA-256 和 fixture 大小。原始响应是开发时临时文件，不作为运行时价格缓存。测试内的逐行期望数字来自独立读取并核对的这些原始行，不调用生产 parser 生成期望。

```sh
node --test tests/direct-international.test.mjs
npm test -- --test-reporter=dot
```

专项测试覆盖全部 153 行的型号/价格关系、实例到单卡价格换算、RunPod/OVH 主线 ID 所用字段的唯一性、历史发布日期、unknown VRAM、负数/缺失价格、币种保留、结构改变及错误计价表头拒绝。EUR 测试只验证保留币种的逻辑，不宣称本次抓到了 EUR 价表。

最新专项验证为 10/10 通过。仓库全套首次运行时另有并行开发中的 `tests/direct-domestic.test.mjs` 失败（国内 descriptor 数量为 0 / missing adapter），不属于本模块改动；主线完成后应重新运行全套。
