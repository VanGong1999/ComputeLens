# GPU 规格与单位算力成本口径

核实日期：2026-11-27。数据文件：`data/gpu-specs.json`。

本档案用于显卡介绍、配置比较，以及有充分证据的报价与理论算力匹配。它不是实测性能榜，也不证明目录中的机器确实采用厂商参考频率、功率上限或互联拓扑。本次只写规格 JSON 和本文，不改变 catalog、UI、采集程序或价格数据。

## 当前覆盖与集成状态

共 **54 条档案**，其中 **36 个明确配置具有经官方资料核实的 FP16 稠密值**，其余18条的 `fp16DenseTflops` 为 `null`。当前 catalog 的118个不同 `offers[].gpu` 名称中，47个有精确展示映射；其中27个名称对应22个有算力值且可匹配的配置。其余14个有算力值的配置暂无可安全匹配的精确报价名，`matchNames=[]`，只能用于规格介绍。不能宣称全部54条都可排行，也不能宣称覆盖全部租赁型号。

已覆盖用户指定的 RTX 3090、4090、4090 D、5090；A100 40/80GB 的 PCIe/SXM 四配置；H100 PCIe/SXM/NVL；H200 SXM/NVL；B200；L4/L40/L40S；A40/A10；RTX A6000、RTX 6000 Ada、RTX PRO 6000 Workstation/Max-Q/Server；V100 16/32GB 的 PCIe/SXM2 四配置；T4；MI300X；昇腾910B2/910B/910C；摩尔线程S4000及海光BW1000。另补充若干GeForce变体、A30、MI325X，以及改显存和名称不明确的单独条目。

“已覆盖”包括明确标注缺证的介绍条目，不意味着全部硬件参数已证实。例如910B2/910C、BW1000的容量只出现在报价名称中，未得到对应官方规格确认，因此 `memoryGB` 也为 `null`，不把租赁商名称转换成官方事实。尚未覆盖的A800、H800、H20、L20、B300、MI350X/MI355X、昆仑芯及其他目录型号，不得通过相似名称自动借用现有规格。

本次读取的catalog包含1306条报价，文件SHA-256为 `4a6a5a791b567a64d5a6af7a1bc7cb96abe607c500250497f04ab15dfeea1497`。覆盖统计是这一快照的结果；catalog更新后应重新检查映射，不能永久沿用此分母。

## 字段定义

| 字段 | 含义与约束 |
| --- | --- |
| `updatedAt` | 本档案核实日期，ISO日期；不是全部产品的发布日期或报价更新时间。 |
| `methodology` | 可供界面展示的中文口径字符串；详细规则见本文。 |
| `id` | 配置条目的唯一稳定标识；`specnull`后缀用于无法确定配置的报价入口。 |
| `name` | 展示名称，可比catalog名称更明确；不得用它替代`matchNames`连接报价。 |
| `vendor` / `architecture` | 厂商与已证实的架构；未证实架构为`null`。 |
| `memoryGB` | 单GPU厂商标称容量，不是多卡总容量，也不等于操作系统报告的可用容量。 |
| `memoryType` | 厂商确认的显存类型；未确认则`null`。ECC等细节在来源或介绍中说明。 |
| `bandwidthGBs` | 单GPU显存峰值带宽，GB/s；不是PCIe、NVLink、网络或缓存带宽。TB/s按1000换算。 |
| `fp16DenseTflops` | 单GPU、FP16输入的稠密Tensor/矩阵峰值；累加精度有区别时统一采用FP32累加。未知或有未解决歧义为`null`，不为0。 |
| `fp32Tflops` | 非Tensor的原生FP32吞吐；AMD取vector FP32。不得填TF32、Tensor FP32或FP16。 |
| `tdpW` | 该配置官方TDP/TGP/TBP或最大功耗，单位W；注明标准值或可配置上限，不是实际运行耗电或整机功耗。 |
| `interconnect` | 芯片/板卡具备的互联能力文字；若给双向聚合值会明确说明，不代表出租实例配置。 |
| `formFactor` | PCIe、SXM、OAM等形态；无法确定则`null`。 |
| `summary` / `workloads` / `limitations` | 原创中文解释与选型提示；工作负载适用性是基于配置的判断，不是跑分保证。 |
| `precisionNotes` | 算力来源位置、精度、转换、舍入和排除原因；不能在页面中丢弃。 |
| `matchNames` | 从当前catalog实际取值建立的精确字符串白名单，可为空；同名只能归属一个条目。 |
| `sources` | 官方产品页、白皮书或厂商原始公告的标题和URL；标题注明证据范围。 |
| `status` | 规格证据状态，不是报价状态、库存状态或是否可立即购买。 |

`status`取值：

- `verified`：已核实该配置的FP16稠密口径，有资格进入后续配置和报价筛选；不代表报价已核实。
- `partial`：部分硬件规格已核实，但FP16未公布、精度不明确或官方资料有冲突；本批均为FP16 `null`。
- `variant-unknown`：报价名称不足以区分硬件变体；仅保留安全的家族信息。
- `unverified`：没有足够的精确型号官方证据，或属于未证实的改显存报价；仅供展示与后续核查。

## FP16：输入精度、累加精度与稀疏必须分开

采用厂商参考配置的理论峰值，FMA按一次乘法加一次加法计2 FLOPs。只比较FP16输入的矩阵计算，不用“AI TOPS”总宣传数、INT8、FP8、FP4、TF32或CUDA向量FP16代替。结构化稀疏依赖特定零值布局和软件路径，不能当作普通稠密模型的性能。

优先取官方直接列出的dense值。只有官方明确给出同精度稀疏口径及2倍加速关系时，才允许除以2还原，并在`precisionNotes`记录公式。若官方同时给出dense与sparse但互相冲突，不能自选更好看或更“合理”的值；本次将L40S排除。不要对所有“Tensor性能”机械除以2，也不要由CUDA核心数或FP32峰值乘固定系数估计FP16。

### RTX 4090的关键核实

NVIDIA Ada GPU Architecture v2.02，附录A、表2，第29–31页（PDF页序28–30；关键Tensor行在印刷页30）明确列出以下值。**165.2是Tensor Core在FP32累加下的稠密FP16值，不是非Tensor FP16。** [NVIDIA Ada白皮书](https://images.nvidia.com/aem-dam/Solutions/geforce/ada/nvidia-ada-gpu-architecture.pdf)

| RTX 4090路径 | Dense TFLOPS | Sparse TFLOPS | 本表是否采用 |
| --- | ---: | ---: | --- |
| FP16 Tensor，FP32累加 | 165.2 | 330.4 | 采用165.2 |
| FP16 Tensor，FP16累加 | 330.3 | 660.6 | 不混入本口径 |
| FP8 Tensor，FP32累加 | 330.3 | 660.6 | 输入精度不同，排除 |
| FP8 Tensor，FP16累加 | 660.6 | 1321.2 | 输入精度不同，排除 |
| 非Tensor FP16 | 82.6 | 不适用 | 排除 |
| 非Tensor FP32 | 82.6 | 不适用 | 写入`fp32Tflops` |

不同累加路径、稀疏和舍入分别处理；330.3和330.4不能因数值接近而混用。RTX 3090在同一排行口径下为71.2，RTX 5090为209.5；其FP16累加的稠密值分别为142.3和419。数据直接取自RTX Blackwell白皮书表3，而不是按代际倍数推导。[NVIDIA RTX Blackwell白皮书，表3](https://images.nvidia.com/aem-dam/Solutions/geforce/blackwell/nvidia-rtx-blackwell-gpu-architecture.pdf)

### 其他重要取值与异常

| 配置 | 本表FP16稠密TFLOPS | 证据及处理 |
| --- | ---: | --- |
| A100 40/80GB PCIe/SXM | 312 | 官方明确列312 dense / 624 sparse；四配置分开，泛称报价仍排除。[官方四配置表](https://www.nvidia.com/es-la/data-center/a100/) |
| H100 80GB PCIe / SXM5 | 756 / 989.4 | 白皮书表3同时列出FP16与FP32累加路径，两者在这些数据中心型号上同速。[Hopper白皮书](https://resources.nvidia.com/en-us-hopper-architecture/nvidia-h100-tensor-c) |
| H100 NVL 94GB | 835.5 | 当前产品页单GPU稀疏1671/2；不是双卡188GB整机性能。[官方H100规格](https://www.nvidia.com/en-us/data-center/h100/) |
| H200 SXM / NVL | 989.5 / 835.5 | 官网1979/2与1671/2，保留原始舍入精度；官网仍有preliminary脚注。[官方H200规格](https://www.nvidia.com/en-us/data-center/h200/) |
| B200 HGX单GPU | 2200 | 技术简报v2.1表3明确写dense/sparse为2.2/4.5 PFLOPS，采用显式dense；不由4.5反算2250。[官方技术简报，页25–26](https://dam-cdn.nvd.orangelogic.com/AssetLink/gl2l4l4812s5fw0p614s6i8bv6mi3vx5.pdf) |
| L4 / L40 / A40 / T4 | 121 / 181 / 149.7 / 65 | Ada白皮书附录C/D。L40不能套用L40S；T4的65是官方直接公布的FP16 Tensor值。[Ada白皮书](https://images.nvidia.com/aem-dam/Solutions/geforce/ada/nvidia-ada-gpu-architecture.pdf) |
| L40S | null | 官网完整表dense=362.05而sparse=733，未能获得一致证据；既不填733，也不擅自改为366.5或保留362.05排行。[L40S官方规格](https://www.nvidia.com/en-us/data-center/l40s/) |
| A10 / A30 | 125 / 165 | 官方分别列125/250和165/330的dense/sparse值。[A10](https://www.nvidia.com/en-us/data-center/products/a10-gpu/)、[A30](https://www.nvidia.com/en-gb/data-center/products/a30-gpu/) |
| RTX A6000 / RTX 6000 Ada | 154.8 / 364 | 采用专业卡白皮书明确的FP32累加dense值，不能套用GeForce的吞吐限制或把FP8宣传值当FP16。[RTX PRO白皮书表4](https://www.nvidia.com/content/dam/en-zz/Solutions/design-visualization/quadro-product-literature/pdf/NVIDIA-RTX-Blackwell-PRO-GPU-Architecture-v1_1.pdf) |
| RTX PRO 6000 Workstation / Max-Q | 503.8 / 438.9 | 同一白皮书表4；不把工作站版本赋给Server，也不把600W版本赋给300W Max-Q。[RTX PRO白皮书](https://www.nvidia.com/content/dam/en-zz/Solutions/design-visualization/quadro-product-literature/pdf/NVIDIA-RTX-Blackwell-PRO-GPU-Architecture-v1_1.pdf) |
| RTX PRO 6000 Server | null | 当前服务器产品页FP16/BF16写1 PFLOP，但该表未清楚区分dense/sparse及累加路径；只填确认的96GB、1597GB/s、120 FP32和最高600W。[服务器版官方页面](https://www.nvidia.com/en-us/data-center/rtx-pro-6000-blackwell-server-edition/) |
| V100 PCIe / SXM2 | 112 / 125 | 16GB与32GB分别列条目，使用Volta FP16混合精度Tensor性能，不做稀疏翻倍；不包含V100S。[NVIDIA V100数据表](https://images.nvidia.com/content/technologies/volta/pdf/tesla-volta-v100-datasheet-letter-fnl-web.pdf) |
| MI300X / MI325X | 1307.4 / 1307.4 | AMD表中FP16矩阵dense为1307.4，2614.9为稀疏；FP32取vector值163.4。[AMD CDNA 3白皮书，页24–25](https://www.amd.com/content/dam/amd/en/documents/instinct-tech-docs/white-papers/amd-cdna-3-white-paper.pdf) |

B200的180GB容量来自官方HGX B200部署说明；技术简报另写最高192GB，不能声称180GB和192GB是完全相同的容量统计方式。其FP32=75、显存带宽7700GB/s、TDP=1000W均采用v2.1技术简报的HGX版本，不混入GB200或发布初期参数。新报价若属于其他功率/形态版本，应暂停匹配。[NVIDIA HGX B200部署说明](https://developer.nvidia.com/blog/nvidia-hgx-b200-reduces-embodied-carbon-emissions-intensity/)

H100带宽采用白皮书表3的3352/2039GB/s，原表保留“未最终确定”脚注；当前SXM产品页约写3.35TB/s。它是不同资料的取值精度，不应误读成性能差异。H100 SXM的989.4与H200 SXM的989.5同样包含不同官方资料的舍入口径，不代表本档案证明了0.1 TFLOPS的实测提升。

## 无法核实的国产型号与特殊配置

- **MTT S4000**：官方确认48GB、768GB/s、450W、PCIe 5.0 x16及MTLink；FP16/FP32仅标注“支持”，无吞吐量。不能把网上流传的TFLOPS或I/O带宽填入算力或显存带宽字段。[摩尔线程官方规格](https://www.mthreads.com/product/S4000)
- **昇腾910B2、910B、910C**：华为原始演讲确认910B/910C家族和软件生态，但不是这些精确报价配置的规格表。未用社区用户帖子、第三方服务器商参数或超节点总性能补单芯片数据；910B不自动归入910B2。[华为官方资料](https://www.huawei.com/cn/news/2025/9/hc-xu-keynote-speech)
- **海光BW1000**：海光官方公司报告可支撑DCU及软件栈背景，不能确认BW1000的板卡身份、64GB容量或FP16。`sources`标题明确注明这是背景证据，硬件数值全部为`null`。[海光原始披露文件](https://static.cninfo.com.cn/finalpage/2026-08-14/1225472509.PDF)
- **RTX 4090 D**：官方24GB标准版有部分公开规格，但没有本次要求的FP16稠密/累加口径。禁止由普通4090按核心数比例推算。[4090 D官方规格](https://www.nvidia.cn/geforce/graphics-cards/40-series/rtx-4090-d/)
- **RTX 4090/4090D 48GB报价**：官方标准容量是24GB。本次未取得48GB变体的官方档案，不把它们自动映射到24GB版；名称中的48GB只作为报价声称保留。
- **RTX 4070 12GB报价**：官方存在GDDR6/GDDR6X配置，而catalog未区分；GDDR6X参考规格单列且无报价匹配，泛称条目的FP16为null。[4070家族官方规格](https://www.nvidia.com/en-us/geforce/graphics-cards/40-series/rtx-4070-family/)

“本次未核实”不等于“不支持”或“厂商从未公布”。后续取得官方精确型号资料后，可替换null并重新检查映射。

## 严格匹配规则

使用 `spec.matchNames.includes(offer.gpu)` 精确比较，大小写、空格和容量后缀均保持catalog实际值。不得使用子串、前缀、去空格模糊比较，也不得用`name`或`id`猜别名。一个报价名在全部条目中最多出现一次。

典型映射：

| catalog中的精确名称 | 处理 |
| --- | --- |
| `RTX 4090`、`RTX 4090 24GB` | 匹配标准24GB桌面版；仍须检查报价memory和备注是否矛盾。 |
| `RTX 4090 48GB` | 匹配独立specnull条目，不沿用标准4090性能。 |
| `H100 80GB` | 只匹配变体未知条目，不能判为SXM5或PCIe。 |
| `H100 NVL 94GB` | 匹配单GPU NVL 94GB，不视为双卡188GB报价。 |
| `H200 141GB` | 变体未知；即使目录另有NVL名称，也不能反推所有泛称都是SXM。 |
| `A100 40GB`、`A100 80GB` | 匹配各自specnull条目；四个具体配置的matchNames均为空。 |
| `A6000 48GB`、`RTX A6000 48GB` | 两个实际存在的别名映射到同一Ampere专业卡。 |
| `RTX PRO 6000 96GB` | 不推断Server、Workstation或Max-Q。 |
| `昇腾910B2 64GB`与`昇腾 910B 64GB` | 分别保留，不能把泛B型号强指为B2。 |

若alias匹配但`offer.memory`与已核实`memoryGB`冲突，或备注显示MIG、vGPU、共享、改显存、降配/不明功率配置，则该报价仍须排除。目录备注中的NVLink或PCIe可能只是芯片通用能力，不能据此自动重写GPU型号。将来采集层提供精确变体名称时，再新增相应matchNames；不要由规格层擅自修订catalog。

## 单位算力成本排行

**只能称作“已匹配配置的理论FP16单位算力成本排行”。** 先通过规格、配置和价格筛选，才做排序；null在任何情况下都不能被转换为0或用同系列数值填补。

设 `P` 为同一币种的单GPU小时租金，`F` 为本文件的 `fp16DenseTflops`：

```text
单位成本 C = P / F
单位：币种 / (TFLOPS · 小时)
排序：C从小到大，越低越便宜

每PFLOPS·小时成本 = 1000 × P / F
```

这里衡量的是租用峰值吞吐能力的小时成本，不是已完成运算量的成本。持续1 TFLOP/s一小时等于3.6×10^15次浮点操作；只有真的要按完成的TFLOP计算费用时才涉及3600，不能将它误用于上述榜单。

例：**假设**某标准4090整卡价格为2元/小时，理论单位成本是 `2 / 165.2 ≈ 0.012107 元/(TFLOPS·小时)`；此例不是新采集报价或可购买承诺。若错误采用FP16累加的330.3，得到的费用会近似减半，造成精度口径不一致的假优势。

报价筛选必须同时满足：

1. 唯一精确名称匹配、`status=verified`、`F`为有限正数，且无配置冲突或未解决歧义。
2. 小时价为有限正数，币种明确、计价范围已确认。按GPU小时计价无需再除以gpuCount；整机小时价必须确认卡数后再归一化。卡数未知不能猜为1。
3. 按需与竞价分组。包月不能默认除以720或730后与随用随付混排；存储、网络、CPU等强制费用是否包含应明确展示。
4. 同币种比较；跨币种必须有汇率来源、时间及转换过程。本次不添加汇率和价格字段。
5. 实时/已核实可用报价与reference、stale、unknown严格区分。历史或参考报价只能进入明确标注的参考榜，不得作为“当前可租最低价”。无货、过期及不明库存不得默认为可购买。
6. 同一配置出现多个报价时，报价榜逐条排序；型号榜先按统一条件聚合。若用最低价，必须展示对应平台、日期、计费方式与状态，不能用一个异常值代表该型号的普遍价格。

当前catalog快照所有记录均标称CNY和`per-gpu-hour`，但其中1139条为reference、147条unknown、16条stale，仅4条live。4条live里只有标准RTX 4090具备本档案的FP16匹配值，其余为缺少算力证据的910B2。因此，**不能根据本次档案声称已经得到一个覆盖多型号的实时可租排行榜**。参考价格与硬件规格证据是两条独立证据链。

## 结果解释与维护

理论单位成本不等于训练一步、完成一项任务或每百万token的费用。显存、带宽、模型形状、批量、上下文长度、通信、内核效率、框架版本和功率限制都会改变实际吞吐。相同参数量的模型在不同精度和缓存配置下也不一定有相同显存需求。

跨厂商比价尤其需要真实工作负载验证。CUDA、ROCm、CANN、MUSA和海光软件栈的兼容性及优化状态不同；理论TFLOPS不是迁移成本或端到端速度承诺。条目里的workloads为用途提示，不能直接作为某个模型“保证可运行”的证据。

每次更新至少执行以下只读校验：JSON能解析；字段齐全；数值为正数或null；ID和matchNames无重复；所有非空别名存在于当次catalog；specnull和未验证条目的FP16保持null；泛称H100/A100/H200不会匹配明确高配变体；无别名的规格不参加报价排行。改变关键数值时重新读取原始表格与脚注，并同步precisionNotes及核实日期。

本次未进行GPU实机跑分、供应商库存核查或价格复核。所有来源均为厂商原始资料；搜索聚合页、论坛用户数值和二手参数榜不作为硬件数值依据。
