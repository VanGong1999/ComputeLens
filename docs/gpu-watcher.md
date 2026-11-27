# GPU 库存监控与可选租用

Node.js 22+，仅使用内置模块。入口 `scripts/watch-gpu.mjs`，逻辑 `src/reservation.mjs`，测试 `tests/reservation.test.mjs`。无需安装依赖。支持任意 GPU 型号列表；只实现 **Vast.ai 官方实时接口**的可选租用，多平台目录只做快照匹配。没有实现或声称支持 RunPod 下单。

## 快速运行

从项目根目录运行：

```sh
node scripts/watch-gpu.mjs
node scripts/watch-gpu.mjs --config config/watch.example.json --dry-run
node scripts/watch-gpu.mjs --config config/watch.example.json --watch
node --test tests/reservation.test.mjs
```

无参数时单次读取 `data/catalog.json`，无需账号、密钥或网络。示例配置也默认只有 `catalog`。`--watch` 定期重新读取文件；它不刷新上游目录、不抓取网页，也不会让静态目录变成实时库存。现有数据更新工作流可独立更新目录。

实时监控：准备自己的配置，将 `sources` 改为 `["vast"]` 或 `["catalog", "vast"]`，通过当前 shell/密钥管理器提供 `VAST_API_KEY`，然后运行：

```sh
node scripts/watch-gpu.mjs --config /absolute/path/watch.json --watch --dry-run
```

密钥只读进程环境变量，不接受 CLI token、JSON token、`.env` 自动加载或 URL query token，不写入磁盘。不要将真实密钥填入示例配置或提交到 Git。`VAST_ACCOUNT_ID` 是期望租用的数字账号 ID，在执行时与官方账号接口返回值比对；不是邮箱，也不是 API key。

**本次实现及测试没有调用真实付费创建接口。** 以下仅描述用户以后自行启用的能力：配置须显式填写 `maxHourlyUsd`、`minGpus`、`maxGpus`、`diskGb`、`apiKeyEnv`、`accountEnv`、非空 `image`，并将 `acknowledgeAdditionalCosts` 设为 `true`；提供对应 API key 和账号 ID 环境变量；使用明确的执行参数：

```sh
node scripts/watch-gpu.mjs --config /absolute/path/watch.json --watch --execute
```

只有 CLI 的 `--execute` 能授权创建。配置不能设置 `execute`；未知字段和拼错的参数会报错。`--execute --dry-run` 冲突时拒绝启动。`--execute` 不带 `--watch` 只扫描一次；带 `--watch` 则在等待窗口内寻找匹配，首次创建尝试后立即结束，绝不自动换一个报价重试。

## 配置 schema

配置是 JSON object，未知字段拒绝；所有相对路径均相对于**启动时工作目录**，不是配置文件目录。下表列出完整 schema；数值必须是 JSON number，不接受数字字符串。

| 字段 | 默认值 | 规则 |
| --- | --- | --- |
| `sources` | `["catalog"]` | 非空数组，只允许 `catalog`、`vast` |
| `catalogPath` | `data/catalog.json` | 目录快照 JSON 文件 |
| `gpuModels` | `[]` | 精确型号白名单，空数组为所有型号；大小写、空格/下划线归一化，最多 100 个；如 `RTX 4090`、`H100 SXM` |
| `providers` | `[]` | 平台名称白名单，空数组为所有平台；Vast 名称为 `Vast.ai` |
| `minGpus` / `maxGpus` | `1` / `1` | 整数 1–32，min ≤ max，约束整份 offer 的 GPU 数，最多创建一份 offer |
| `minMemoryGb` | `0` | 0–10000，允许小数；0 关闭显存过滤，正数要求显式单卡显存达标，单位约定见下文 |
| `maxHourlyUsd` | `1` | 大于 0、最高 10000 USD/h；约束整实例报价估算，不是单卡价 |
| `diskGb` | `20` | 1–10000 GB，搜索和创建使用同一值 |
| `pollIntervalMs` | `30000` | 15000–3600000，完成一轮后至少等待此时间 |
| `maxWaitMs` | `3600000` | 1000–86400000，包含查询、重试、等待和创建请求的总等待窗口 |
| `maxPolls` | `120` | 1–1000，总轮数上限 |
| `maxRetries` | `2` | 0–5，**仅 GET**，每个请求最多 1+maxRetries 次 |
| `requestTimeoutMs` | `10000` | 100–60000，覆盖响应头和 JSON 响应体；受总期限进一步限制 |
| `requestIntervalMs` | `10000` | 6000–3600000，单进程 API 请求启动间隔下限，默认最多约 6 次/分钟 |
| `apiKeyEnv` | `VAST_API_KEY` | 只存环境变量名称 |
| `accountEnv` | `VAST_ACCOUNT_ID` | 期望账号 ID 的环境变量名称 |
| `image` | `""` | 执行必填，最长 256 字符、不含空白的容器镜像引用；如 `ubuntu:22.04`；建议选固定 tag/digest |
| `acknowledgeAdditionalCosts` | `false` | 执行必须显式为 true，表示理解下文费用边界 |
| `stateFile` | `.gpu-watcher-vast-reservation.jsonl` | 持久防重复日志；父目录必须存在且可写；执行进程必须共享同一路径 |

执行必填字段不能依赖默认值。实时 watch 也需要 API key；仅目录模式不要求。所有 poll/retry/timeout 数值字段是整数。型号来自官方报价名称，`A100` 不会模糊匹配 `A100 SXM4`；建议先不限制型号运行 dry-run，再填写精确名称。

## 数据源和预算语义

### 官方实时库存

每轮查询 Vast.ai；只接受 `rentable=true`、`rented=false`、`verification=verified`、`is_bid=false` 的按需实例报价。GPU 数必须是已知正整数且位于配置范围；缺失、null、字符串、0、负数及小数均拒绝。磁盘容量、`dph_total`、`storage_cost` 都必须是有效非负数字。未知信息不按 0 或 1 猜测。

`minMemoryGb` 是单卡显存门槛。2026-11-27 核对的[官方搜索文档](https://docs.vast.ai/api-reference/search/search-offers)将 `gpu_ram` 单位写为 **MB**；[官方 CLI](https://github.com/vast-ai/vast-cli/blob/master/vast.py)的 `offers_mult.gpu_ram` 为 1000，不能据此声称官方明确标注为 MiB。本脚本采用更严格的二进制门槛约定 `gpu_ram >= minMemoryGb × 1024`（MiB/GiB 换算口径）；例如配置 24 要求原始字段至少 24576，24000 和 24575 均不达标。此口径可能排除按官方 CLI 的十进制 GB 口径达标的报价，或因可用显存少于标称容量而排除某些卡。

显存条件同时发送到官方搜索接口，并在本地筛选及创建前重查时再次验证；仅接受有限数字，不接受数字字符串、null 或缺失值。不按卡名推断、不以 `gpu_total_ram` 替代单卡值、不累加多卡容量、不四舍五入。默认 0 表示没有显存条件，不会因显存未知而过滤原有结果。

本地再次校验返回结果，不只相信服务端过滤；预算估算使用：

```text
hourlyUsd = dph_total + storage_cost × diskGb / (24 × 28)
```

`dph_total` 是整份报价的每小时美元价；`storage_cost` 的官方单位是 USD/GB/month。为了保守，额外加上所选磁盘的 28 天折算费用，即使报价已经包含磁盘费也不扣减，可能多计而错过一些报价。只选择估算不超过预算的 offer，并按总价、offer ID 排序。租用整个 offer，不从 8 卡 offer 中擅自购买 1 卡。

**预算是下单前报价筛选上限，不能保证最终账单上限。** 官方创建接口没有本脚本可确认的原子按需最高价参数；本脚本在创建前重查指定 offer，但查询与创建仍可能有竞态。网络流量、税费及其他费用不在该估算里。`maxWaitMs` 限制监控/请求等待，不是实例运行时长；退出、Ctrl-C 和 SIGTERM 不会销毁实例，创建后的实例继续计费，停止实例也可能继续产生存储费。请在官网管理实例、销毁不再需要的资源和设置平台可用的预算措施。脚本不自动充值、加价竞价、批量创建或代为销毁。

### 多平台目录快照

输入沿用项目格式：`{ "meta": { "updatedAt": "..." }, "offers": [...] }`。读取字段为 `id`、`provider`、`providerUrl`、`gpu`、`gpuCount`、`hourly`、`currency`、`priceBasis`、`updatedAt`。缺失 GPU 数显示 `null` 并明确“未知”，不推断为单卡。已知数量按 min/max 过滤，未知数量保留作待核对线索。

显存过滤读取目录已有的单卡 `memory`（GB 容量数值）：当 `minMemoryGb > 0` 时，必须是有限数字且 `memory >= minMemoryGb`；未知显存不能满足条件，不能由型号或备注补全。目录仍然只是快照，满足显存筛选也不会获得租用资格。

目录原始币种和计价口径保留，不把 CNY 当 USD、不自行汇率换算、不宣称这些条目满足 USD 预算；也不把 `availability=available` 或 `stock` 当作实时可租证据。无论输入是否伪造 `executable=true`，输出始终为 `catalog-snapshot`、`executable=false`。官网链接只接受无账号密码的 HTTPS，移除 query/hash；目录来源链接不冒充官网。

## API 核对记录与调用细节

核对日期：2026-11-27，仅使用官方资料：

- [REST API 总览](https://vast.ai/developers/api)：明确公开 GET `/api/v0/bundles/?q=...` 和 PUT `/api/v0/asks/{id}/`，使用 `https://cloud.vast.ai`。
- [搜索接口](https://docs.vast.ai/api-reference/search/search-offers)：过滤操作符、`num_gpus`、`allocated_storage`、`storage_cost`、排序和 offers 数组 schema。
- [创建接口](https://docs.vast.ai/api-reference/instances/create-instance)：image、disk、runtype、target_state、cancel_unavail，以及 `success` / `new_contract` 结果。
- [当前账号接口](https://docs.vast.ai/api-reference/accounts/show-user)：GET `/api/v0/users/current`，返回数字 `id`。
- [官方 CLI 源码](https://github.com/vast-ai/vast-cli/blob/master/vast.py)：`create__instance` 使用 `client_id: "me"` 和 PUT asks；搜索支持 `type: "ondemand"`。
- [费用说明](https://docs.vast.ai/guides/instances/pricing)：计算、存储、带宽收费区别。

官方搜索专页同时展示 POST bundles，本站使用官方总览明确提供的 GET query 形式，便于限定只有 GET 可以重试；没有实现自动重试 POST。文档中的主机别名、`on-demand` 示例和 `ondemand` 枚举存在不同写法，本实现采用总览 cloud 主机、schema/CLI 的 `ondemand`。不依赖猜测的 RunPod 或其他平台端点。

每次请求通过 `Authorization: Bearer ...` header 认证，固定官方 HTTPS origin，拒绝重定向，不允许用户配置任意 API 主机。搜索参数含 GPU 数、预算、磁盘、verified、rentable、rented、最多 100 个结果和价格排序；不承诺穷举全市场或覆盖分页后报价。租用前 GET 当前账户，然后重查对应 offer ID。创建 PUT body 仅含：

```json
{
  "client_id": "me",
  "image": "来自已校验配置",
  "disk": 20,
  "runtype": "ssh",
  "target_state": "running",
  "cancel_unavail": true,
  "label": "gpu-watcher"
}
```

不传任意启动命令、模板、端口或额外环境 secrets。账户应在官网配置 SSH 公钥；镜像可用性、权限、余额和容量仍由平台决定。脚本不绕过验证码、访问限制、配额或平台限流，也不模拟登录。

GET 的网络错误、超时、HTTP 429 和 5xx 使用有限指数退避；401/403 等其他错误立即停止。429 的 `Retry-After` 支持秒数和 HTTP date，取其与退避下限的较大值；如果等完会超过总期限，立即退出，不缩短服务端要求的等待。轮询串行执行，不并发刷接口；多个只读进程的速率不会跨进程合并，需要自行避免重复运行。

## 单次创建、防重复和故障恢复

执行顺序：验证配置与环境 → 搜索并显示匹配 → 检查已有日志 → 核对账号 → 重查指定报价及预算 → `open(stateFile, "wx", 0600)` 排他创建 → 写入 attempted 并 fsync → **一次** PUT → 记录结果。

日志是跨进程排他门闩，不是服务端幂等键。同一文件路径仅一个进程能进入创建；所有状态都保留文件，不自动解锁、删除或按时间过期。重启会拒绝再次创建。多个机器、不同日志路径、主动删文件、文件系统故障不在此保证内；同一账户的所有执行都应使用同一个持久本地日志路径，不放临时目录。

- `created`：只在 `success=true` 且 `new_contract` 是有效正整数时记录。
- `rejected`：收到明确拒绝（包括创建的 429）；终止，不自动重试。
- `uncertain`：超时、断连、5xx、无法解析响应或缺失 contract ID；**可能已成功租用**，终止，不自动重试。
- 只有 `attempted`、空文件或残缺尾行：可能在写盘/请求途中崩溃，按不确定处理；不要直接重跑或删除。

人工恢复：保留日志，登录 [实例管理页](https://cloud.vast.ai/instances/)，结合 attempted 时间、offer ID、`gpu-watcher` 标签和订单/账单检查是否创建。页面暂时没显示不等于失败；有疑问先联系平台。确认没有待处理请求且确实希望重新租用后，手动归档旧日志并重新执行。不要通过换 stateFile 自动绕开防重复门闩。

## JSONL 输出 schema 与集成

stdout 每行一个 JSON object，便于 shell、调度器或其他工具消费；stderr 为一条错误事件。没有密钥、原始账户响应、请求 headers、平台错误 body 或堆栈输出。

| `type` | 字段 | 含义 |
| --- | --- | --- |
| `start` | `mode`, `sources`, `maxHourlyUsd`, `maxGpus`, `maxWaitMs` | mode 为 `dry-run` / `watch` / `execute` |
| `matches` | `source`, `poll`, `matches` | 每个启用数据源每轮一条；空匹配为 `[]` |
| `reservation` | `status`, `offerId`, `instanceId`, `officialUrl` | 成功创建后才输出 |
| `done` | `status`，成功创建时还有上述创建字段 | `once` / `max-polls` / `created` |
| `error`（stderr） | `code`, `message` | 有限、无密钥的错误信息 |

实时 match：`id:number, provider:"Vast.ai", gpu:string, gpuCount:number, hourlyUsd:number, quotedHourlyUsd:number, storageMonthlyUsdPerGb:number, currency:"USD", priceBasis:"per-instance-hour", inventoryKind:"official-api-live", executable:true, officialUrl:string`。

这里 `executable:true` 只表示实时候选类型，不代表已经授权、锁定库存或完成租用；消费者仍必须尊重 start.mode。快照 match：`id, provider, gpu, gpuCount:number|null, hourly:number|null, currency, priceBasis, updatedAt, inventoryKind:"catalog-snapshot", executable:false, officialUrl:string|null, reason:string`。

示例（示意，不是实际库存）：

```json
{"type":"start","mode":"dry-run","sources":["catalog"],"maxHourlyUsd":1,"maxGpus":1,"maxWaitMs":3600000}
{"type":"matches","source":"catalog","poll":1,"matches":[]}
{"type":"done","status":"once"}
```

退出码：`0` 正常完成单次/达到轮数/成功创建；`1` 配置或请求失败、拒绝创建、已有日志；`2` 总等待期限到达；`3` 创建结果不确定；`130` SIGINT；`143` SIGTERM。收到终止信号时中断等待和 fetch；如果创建已经发出，应先检查日志与官网，不能因进程退出就认定未租到。创建过程中不确定结果优先报告为 `3`。

模块可导入 `validateConfig`、`selectVastOffers`、`catalogMatches`、`createVastClient`、`reserveOnce`、`runWatcher`。生产调用应通过 `runWatcher(rawConfig, { execute:false, watch:true, emit })` 或 CLI，确保配置、账号、重新报价和持久日志流程完整；不要直接调用低层 create。测试通过注入 `fetchImpl`、时钟和等待函数模拟 HTTP 边界，使用真实临时文件验证排他写入，不访问或创建任何真实 GPU。
