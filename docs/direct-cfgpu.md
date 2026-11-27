# 骋风算力公开首页报价

核验日期：2026-11-28（北京时间）。本模块仅导出 `CFGPU_ADAPTERS`，包含 `cfgpu-container`、`cfgpu-vm` 两个独立 descriptor；provider 使用 registry 名称“骋风算力”，providerUrl 为 https://www.cfgpu.com/，kind 为 `official-api`。已加入定时采集调度，并移除早期空正文 blocker。

## 请求与来源边界

两个固定的匿名只读 POST：

- [容器列表](https://www.cfgpu.com/api/cpi/container/list.json)
- [虚拟机列表](https://www.cfgpu.com/api/cpi/vm/list.json)

```js
await get(url, {
  method: 'POST',
  headers: {'Content-Type': 'application/json'},
  body: JSON.stringify({})
});
```

不带 Authorization、Cookie 或用户参数，不调用受限市场、实例创建、订单或其他写接口。`collect({get})` 通过注入传输调用；导入模块不联网，运行时不读 fixtures。

本轮浏览器核查确认：列表用于官网首页展示；点击算力市场实际跳转 `/login?backUrl=%2Fecs%2Fmarket`。因此这些记录是**首页展示价，不是当前可租库存或登录后的完整市场报价**。notes 均保留该限制；不补猜地区、实例 GPU 卡数、购买倍数、stock 或 availability。

[官方计费文档](https://doc.cfgpu.com/计费规则.html)已通过浏览工具核对：人民币单卡小时价按秒计费，扩容盘独立计费。报价单位另由每一条实际 API 行的 `priceUnit: "/卡/小时"` 严格确认。

## 解析规则

响应必须为 `success:true`、`errorCode:null`、`content` 数组。只接受 descriptor 对应的 `type`，稳定 variant 为 `cfgpu:${type}:${id}`，不含价格、排序号或数组位置。相同 GPU 在 container/vm 中不会互相去重；重复 SKU 抛错。

- `price` 是原币人民币数字字符串，去首尾空格后直接转数值，不除以100、不转汇率。必须是完整正数；`6xxx`、带“起”的数字等拒绝。
- 只接受 `/卡/小时`，输出 `priceBasis: per-gpu-hour`、`priceType: ondemand`、`priceNature: list`。其他时间或按台单位不能当成按卡小时。
- 显存属性只有明确 `数字 GB` 才写 memory，否则 null；型号保留 A100 PCIe、HGX H800 等来源变体，不把 HGX 擅自改成某个物理 SXM 版本。GPU 原文另写 notes。
- 内存只有明确 `数字 GB/卡` 才写 ram；CPU 只有明确核数且以 `/卡` 限定才写 cpu。未限定每卡的 11/13 核描述不填数值字段。
- RTX 3080 的 `60 核 ARM CPU` 原样保留 notes，不将其静默视作 x86，也不猜每卡 CPU 数。
- 系统盘、数据盘含“动态扩容”，原描述写 notes，不将基础盘容量冒充固定套餐 disk，不把扩容费用并入小时价。

## 样本与排除项

fixtures 是本轮取得的真实匿名响应，来自 `/tmp/cfgpu-{container,vm,bare_metal}.json`，仅重新格式化缩进，无价格修改、无虚构样本回退。

| 服务 | 实际行数 | 本轮源价格（人民币/卡时） |
| --- | ---: | --- |
| container | 5 | A100 PCIe 40GB 1.79；RTX 4090 24GB 1.79；L40S 48GB 2.99；RTX 3080 10GB 0.59；HGX H800 80GB 9.99 |
| vm | 2 | RTX 4090 24GB 1.79；A100 PCIe 40GB 1.99 |
| bare_metal | 10 | `/台/月`，金额为 `6xxx`、`1xxxx` 等非精确宣传范围；全部排除 |

裸金属 fixture 只作为拒绝月价/模糊报价的测试证据，不导出裸金属 descriptor、不发裸金属请求、不除以30/720折算小时。

## 验证

先写测试并观察模块未实现时失败，再实现解析器。`node --test tests/direct-cfgpu.test.mjs`：4 项通过；共享工作区 `npm test`：160 项通过。覆盖真实行、服务间唯一性、稳定 variant、精确 POST 参数、传输/业务失败、未知显存、每卡资源单位、ARM 描述以及全部裸金属月价排除。

真实 `collectDirect({adapters: CFGPU_ADAPTERS, platforms})` 已验证：两个端点均 online，container 5 条、vm 2 条，合计 7 个唯一 ID、零 rejected。使用主线默认 10 秒、4 MiB 限制及已透传的 POST options；结果记录于 `/tmp/cfgpu-collector-live.json`。

生产调度已使用 `CFGPU_ADAPTERS`。本次定向刷新仅改变骋风算力报价，其他来源的原始采集时间保持不变；完整市场需要登录，未调用租用或受限库存接口。
