# 算力平台需求与事实审计

核查日期：**2026-11-27（Asia/Shanghai，按用户给定的主机客户端日期）**。需求依据：仓库根目录 `plan.md`。本次仅负责 `data/knowledge.json` 与本文件，未修改前端、采集器、工作流或其他数据文件，未提交 Git。

## 本次交付范围

`knowledge.json` 包含 17 条优惠／免费资源记录、7 条兼容性记录、14 条官方教程入口、5 条补充／纠错的平台链接。记录的是官方文档证据及其限制，没有进行账号领券、充值、实例开机或硬件性能测试。

| plan.md 需求 | 本次覆盖 | 仍需实现或取得的证据 |
| --- | --- | --- |
| 学生与算力不足工程师的决策平台 | 补充免费资源、教育权益、计费条件及教程数据 | 页面呈现、可用性与用户流程不属于本次验收 |
| 优惠券、免费时长、夜间价格 | 核查 CANNLab、ModelScope、AutoDL、恒源云、矩池云、CompShare；补充 OneLinkAI、智川云 | 账户资格、当前库存、实际领券、夜间时段和最终实付价 |
| 国产算力专区；PyTorch / vLLM / SGLang | 提供版本化文档与固定提交，区分 A2/910B 和 A3 | 完整驱动／固件／框架／模型版本锁定，以及实际运行验证 |
| LoRA、全量微调与精度支持 | 明确推理 LoRA 与训练不同；保留 W8A8 示例 | 各模型的 FP16/BF16/INT8/FP8、训练配方、显存和正确性验证 |
| 4090、A100、910B 优先 | 记录 NVIDIA 硬件计算能力和昇腾版本证据 | 公司服务器实物型号、驱动、CUDA/CANN、互联及实际任务结果 |
| 标签筛选、低价优先、国内／海外分区 | 提供可供消费的知识数据，未改页面 | 前端筛选、排序、货币／计费周期归一化和交互测试 |
| 型号、显存、卡数、价格、库存、地区、CPU、内存、磁盘筛选 | 本文件列明数据缺口 | 每个可租 SKU 的官方报价和配置；未知价格不得按 0 元排序 |
| 容器／裸金属、NVLink、IB、RoCE、多机训练 | 不以芯片型号推断云实例拓扑 | 实例级产品说明、网络配置、通信测试、跨机约束 |
| 全平台采集，参考 rentgpu.link / gpuprice.cn | 本次完成指定重点知识调研；聚合站只用于发现线索 | 两站平台覆盖差集、逐平台官方来源、抓取器及失败记录 |
| 能爬就爬，不能爬走 RSS | 标注动态页面不可读与官方 API 线索 | 无法抓取不代表存在 RSS；须验证真实 feed，缺失则保留人工复核状态 |
| GitHub 部署、每日更新 | 本次没有实施或验收 | Actions 定时任务、时区、失败告警、数据校验、部署 URL 与成功日志 |
| 高信息密度仪表盘、实际推理性能 | 无虚构评分、库存、吞吐和价格 | 页面与动效另行验收；性能须附硬件、版本、模型、精度、批量、上下文与测试方法 |

**不据此宣称主前端完成、全平台采集完成、每日自动更新运行成功或 GitHub 已部署。** 工作区有其他并行变更，本次不对其作完成性判断。

## 免费算力与优惠核查

### CANNLab：100 卡时已找到一手依据

[CANN 社区官方用户手册](https://gitcode.com/cann/infrastructure/blob/main/docs/CANNLab/CANNLab用户手册.md) 明确提供初始 100 卡时。由卡数乘运行小时计量，故单卡为 100 小时，8 卡为 12.5 小时；不应宣传为任意规格均有 100 小时。手册列出账号绑定、实名及授权流程，未提供固定活动截止日。没有验证账户领取结果，亦未承诺每月刷新或随时有货。

### ModelScope：保留入口，当前时长未核实

[Notebook 官方介绍](https://modelscope.cn/docs/notebook/intro) 本次打开返回无可读正文，带 www 的入口亦曾超时。官方站点检索摘要出现限额 GPU 与免费 CPU 的描述，但不能据此确定账号当前配额；第三方相互不一致的 36/64/100 小时、每月重置等说法均不录为事实。

[魔搭 × AMD 官方活动](https://www.modelscope.cn/posts/433641) 的标题可见，正文不可读；具体任务奖励、基础赠额、显卡与有效期均保留待核实。普通 Notebook、AMD 活动和 CANNLab 是不同资源，不能累计成统一免费额度。

### AutoDL：会员、券与免费算力分开

[会员说明](https://www.autodl.com/docs/member/) 写明注册赠一个月会员；[学生认证](https://www.autodl.com/docs/student/) 写明教育邮箱认证和一年有效期（浏览器抓取超时后，通过直接 HTTP 读取官方正文核对）。会员折扣不等于免费 GPU。

[优惠券规则](https://www.autodl.com/docs/cp/) 限包年包月新租、转换和续费，并有适用主机／地区及减免上限。未录入未经官方核实的“注册送 10 元”或固定夜间折扣。

### 恒源云：无年份活动不能自动归到 2026 年

[代金券活动说明](https://www.gpushare.com/docs/free_ride/coupon/) 有邀请奖励及“11.1–11.30”种草规则，但未注明该月份的年份。种草活动条目标记为“未核实·活动年份缺失”，不得仅因当前是 11 月而标为正在进行。邀请奖励也未实测到账。

[券使用规则](https://www.gpushare.com/docs/faq/coupon/) 区分代金券与包周/月/年优惠券；应保留指定机器、票面有效期与不可抵欠费等条件。旧文档示例价格没有作为当前报价入库。

### 矩池云：礼包不是无门槛余额

[官方 FAQ](https://matpool.com/supports/reference/faqs) 说明邀请券包合计 118 元、有效期 7 天，且受结算方式和满减门槛限制。[入门教程](https://www.matpool.com/supports/doc-quick-start) 给出教育认证算力豆采购折扣及新用户公众号绑定券。两种券来源的有效期不互相套用，算力豆采购折扣不直接换算为全机型租赁折扣。

### CompShare：认证优惠有依据，夜间具体报价待查

[认证说明](https://www.compshare.cn/docs/uaccount/identity/authentication) 列个人实名 5 元赠金，以及高校／企业购买算力的 95 折权益。[价格 API 文档](https://compshare.cn/docs/gpus/instance/getcompshareinstanceuserprice) 有夜间／节日折扣类型字段，只证明接口可表达该类型，不能证明今天某张卡有折扣，也未证明时间窗或可叠加关系。

### 其他补充

[OneLinkAI 官网](https://www.onelinkai.cloud/) 的注册体验金用于模型服务，GPU 租赁是否可用未核实。[智川云计费文档](https://docs.gpuhome.cc/docs/billing/pricing.html) 列充值赠送档位并注明以当时活动为准；不将其算作无条件免费额度。

## 平台缺失链接核查

| 原始名称 | 记录的入口 | 一手依据与边界 |
| --- | --- | --- |
| 万联易算 OnLinkAI | [OneLinkAI](https://www.onelinkai.cloud/) | 官网产品写法为 OneLinkAI，保留原始别名；[山东省人工智能学会活动报道](https://www.sdaai.org.cn/newsinfo/11156091.html) 明确连接万联易算与该域名 |
| 智川云 | [gpuhome.cc](https://gpuhome.cc/) | [官方简介](https://docs.gpuhome.cc/docs/introduction/rivermind.html) 明确给出官网 |
| 骋风算力 | [cfgpu.com](https://www.cfgpu.com/) | [官方帮助文档](https://doc.cfgpu.com/index.html) 明确给出官网；未把“骋风而来”同名近似搜索结果混入 |
| cannlab | [CANNLab](https://gitcode.com/org/cann/cannlab) | CANN 社区官方入口与手册互证 |
| modescope.cn | [ModelScope](https://www.modelscope.cn/) | 更正为 modelscope；具体 Notebook 配额仍待正文或账户核验 |

链接补齐只表示找到身份明确的入口，不等于实时价格、库存、机型和可抓取 API 已确认。

## 昇腾兼容性核查

### torch_npu

[固定提交的官方 README](https://github.com/Ascend/pytorch/blob/7c59c54b2e5e73bbc8cb1e7bc88522c8366f0608/README.md) 提供 PyTorch 2.5.1、torch_npu 2.5.1.post1、CANN 8.2.RC1 配套及 A2 设备表。本次采用历史可追溯示例，不把它宣传为最新推荐组合。精确驱动、固件和公司服务器型号未核实；训练设备适配也不能证明指定大模型的 LoRA 或全参微调可运行。

### vLLM Ascend

使用 [0.9.1 安装文档](https://docs.vllm.ai/projects/ascend/en/v0.9.1/installation.html)、[Qwen3-8B 教程](https://docs.vllm.ai/projects/ascend/en/v0.9.1/tutorials/single_npu.html) 和 [W8A8 教程](https://docs.vllm.ai/projects/ascend/en/v0.9.1/tutorials/multi_npu_quantization.html)。版本 URL 和镜像标签已明确，但安装要求中的 `>=` 是下限，不能冒充依赖锁文件；镜像 digest、驱动、固件、权重 revision 尚未核实。

[同版本功能矩阵](https://docs.vllm.ai/projects/ascend/en/v0.9.1/user_guide/support_matrix/supported_features.html) 的 LoRA 是推理适配器，不能填写成“支持 LoRA 训练”；Graph Mode 标为实验性。W8A8 示例不能外推为所有 INT8 或 FP8 权重格式支持。在线版本化页面仍可能被回补，后续复现应保存提交和镜像摘要。

### SGLang

[SGLang v0.5.5 固定提交说明](https://github.com/sgl-project/sglang/blob/0c006b8809cd99e1f95926401a2823dd952641c8/docs/platforms/ascend_npu.md) 给出源码安装组合及 A2/A3 区别；[同提交 Dockerfile](https://github.com/sgl-project/sglang/blob/0c006b8809cd99e1f95926401a2823dd952641c8/docker/npu.Dockerfile) 使用不同 torch_npu wheel，并把 SGLang 和 NPU kernel 构建分支默认留为 main。固定文档提交不等于所有依赖已固定，因此状态为“官方适配文档已记录·依赖不完全锁定”。

两台 A3 的 DeepSeek PD 分离示例不能作为 910B 支持证据；该节标题与实际模型路径也有差异，已标注。当前 main 文档另列更近的 CANN/HDK 配套，但滚动主分支和不同芯片示例没有被拼接成一条“已验证支持”。

### 公司硬件与精度、训练缺口

[NVIDIA 官方计算能力表](https://developer.nvidia.com/cuda/gpus) 的 RTX 4090 为 8.9、A100 为 8.0，这不是性能分数或框架安装结论。[CUDA 驱动兼容文档](https://docs.nvidia.com/deploy/cuda-compatibility/latest/minor-version-compatibility.html) 也有 PTX 与新特性限制。公司现有 4090 和 910B 的系统、驱动、固件、模型版本没有现场证据。

在当前 schema 中，`precision` 和 `training` 使用文字标明已知范围与“未核实”；不能将缺少证据转换成“不支持”。补齐实测至少需要：卡型号与内存、操作系统及 CPU 架构、驱动与固件、CUDA/CANN、torch/torch_npu、推理或训练框架、容器 digest、权重 revision、dtype／量化配置、卡数与互联、任务脚本、日志与正确性结果。LoRA 和全量训练需分别测量，不凭推理启动成功推断。

## 数据约定与未覆盖信息

- `checkedAt` 为核查日期，不是领取日期或厂商生效日期。所有优惠记录统一为 `2026-11-27`；兼容条目在 `notes` 中记录该日期。
- `status` 为可读证据等级：官方规则已核实、部分核实、未核实等；没有“实测通过”条目。未公布截止日不等于永久有效。
- `expiry` 区分活动结束与券／会员有效期，无法确定时写明“未核实”或“未公布”。不得据此自动标记 active。
- `version`、`driver`、`cann` 的未知内容显式使用“未核实”；NVIDIA 的 CANN 标为“不适用”，同时说明 CUDA 未核实。没有用空字符串伪装完整配套。
- 无评分、虚构价格、优惠码、吞吐、延迟或库存；优惠面额均指向官方规则。没有把文档中的演算价格当作在售价格。
- JSON 保持四个顶层数组及用户指定字段；字段都是字符串，界面应显示限定条件，不能仅根据厂商／框架名称生成支持徽章。`missingPlatforms` 同时保留已解决链接与原始别名，避免去重错误。
- plan.md 所列 P0/P1/P2 平台全部仍在总体需求范围：本次知识补充不代表 Featurize、智星云、算家云、丹摩、晨涧云、仙宫云、算力自由、趋动云、潞晨云、共绩算力、PPIO、并行智算云、极智算、超算互联网、Gitee AI、无问芯穹及各公有云价格已完成采集。海外平台列与两家参考站覆盖差集也须由主实现继续核对。
- 本次没有找到可直接用于这些优惠的已验证 RSS feed；不能为不可读网页编造 RSS 地址。后续采集失败应保留最近成功证据与失败状态，不能重置核查时间后伪装新鲜报价。

## 文件验证边界

对本次两个文件进行 JSON 解析、四类字段完整性、非空字符串、日期、HTTPS 来源及显式未知版本检查。未运行主前端测试、端到端测试、付费租用或 NPU/GPU 测试；这些结果不在本次完成声明中。
