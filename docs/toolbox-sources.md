# 工具箱来源与命令使用边界

核查日期：2026-11-28（Asia/Shanghai）。数据文件 `data/toolbox.json` 包含 27 个官方入口、27 条命令指南；`checkedAt` 表示本次资料核查时间，不表示命令已在目标服务器实测。本文与 JSON 只提供指南，没有执行模型下载、服务启动、备份、停止进程或删除操作。

## 阅读与执行前提

命令以 Linux、Bash 和 GNU 工具为主要目标；`ps --sort`、`realpath -e`、`mv -T` 等不要直接套到 macOS/BSD。示例中的带引号路径、仓库 ID、版本、用户和主机均需替换。简单的只读命令没有人为添加无用变量。`read` 表示查询或预演，`modify` 表示创建环境、启动服务、建立会话或移动目录，`destructive` 表示不可逆删除。

框架官网的 stable/latest 页面会变动。这里提供参数与文档入口，不承诺任何未固定的 GPU/NPU、驱动、CUDA/CANN、PyTorch 和框架版本组合兼容，也不将软件包存在视为模型已运行通过。运行前按目标环境的发布版本检查帮助与兼容矩阵。

## 每组命令的官方依据

JSON 每条命令的 `sources` 保留直接链接；下表说明这些资料支持什么。

| 命令组 / ID | 官方来源与适用内容 |
| --- | --- |
| `gpu-status`、`gpu-interactive` | [NVIDIA SMI 手册](https://docs.nvidia.com/deploy/nvidia-smi/index.html) 的设备查询、CSV 和循环采样；[nvtop 仓库](https://github.com/Syllo/nvtop) 的交互监控与后端要求。只读示例不含设备重置、功耗修改或进程终止。 |
| `npu-status` | [CANN 9.2.0 beta2 版本查询](https://www.hiascend.com/doc_center/source/zh/CANNCommunityEdition/920beta2/softwareinst/instg/instg_0064.html) 的 NPU ID、board 驱动/固件信息。版本是来源文档的版本，不是目标机器已经安装的版本。 |
| `cpu-topology` | [util-linux lscpu 手册源码](https://github.com/util-linux/util-linux/blob/master/sys-utils/lscpu.1.adoc)。 |
| `memory-pressure`、`user-processes` | procps-ng 官方 [free](https://github.com/procps-ng/procps/blob/master/man/free.1)、[vmstat](https://github.com/procps-ng/procps/blob/master/man/vmstat.8)、[ps](https://github.com/procps-ng/procps/blob/master/man/ps.1) 手册源码。进程查询选用 `comm`，不打印可能夹带令牌的完整命令参数。 |
| `disk-usage`、路径核查、备份和删除 | [GNU Coreutils 手册](https://www.gnu.org/software/coreutils/manual/coreutils.html)：`df`/`du`、`ls`、`realpath`、`mktemp`、`chmod`、`mv`、`rm`。官网正文抓取多次超时，本次通过同域官方索引摘录核对相关章节；没有把第三方教程当作操作依据。备份流程的目标白名单、主目录保护和时间戳是本站的保守组合，不是厂商的一键清理建议。 |
| `listening-ports` | [iproute2 ss 手册源码](https://github.com/iproute2/iproute2/blob/main/man/man8/ss.8) 的监听、TCP、数字地址和进程选项。 |
| `container-usage` | [Docker stats](https://docs.docker.com/reference/cli/docker/container/stats/) 的 `--no-stream` 快照；不提供容器删除或全局 prune。 |
| `tmux-session` | [tmux 官方入门](https://github.com/tmux/tmux/wiki/Getting-Started)，会话创建、分离和重连。 |
| `ssh-local-forward`、`rsync-preview` | [OpenSSH ssh(1)](https://man.openbsd.org/ssh) 的 `-N`、`-L` 和转发失败处理；[rsync 官方手册](https://download.samba.org/pub/rsync/rsync.1) 的 dry-run、路径尾斜杠与参数保护。隧道两端明确使用回环地址，不关闭主机密钥验证。 |
| `python-venv`、`uv-venv`、`conda-environment` | [Python venv](https://docs.python.org/3/library/venv.html)、[uv 环境管理](https://docs.astral.sh/uv/pip/environments/)、[Conda 环境管理](https://docs.conda.io/projects/conda/en/latest/user-guide/tasks/manage-environments.html)。工具需事先安装；不提供下载脚本后直接交给 shell 的安装方式。 |
| `hf-download`、`modelscope-download` | [Hugging Face CLI](https://huggingface.co/docs/huggingface_hub/guides/cli) 和 [ModelScope 官方 CLI 文档](https://github.com/modelscope/modelscope/blob/master/docs/source/command.md)。ModelScope 网页下载文档本次无可读正文，改用其维护者仓库。`modelscope --local_dir` 与另一个 `ms-hub --local-dir` 不是同一套命令，示例没有混用。 |
| `torch-environment`、`torch-npu-packages` | [PyTorch 安装验证](https://pytorch.org/get-started/locally/)、[pip show](https://pip.pypa.io/en/stable/cli/pip_show/)、[Ascend/PyTorch](https://github.com/Ascend/pytorch)。查询元数据不代表已验证驱动或模型兼容。 |
| `vllm-local-server`、`sglang-local-server` | [vLLM serve](https://docs.vllm.ai/en/stable/cli/serve/)、[SGLang 启动教程](https://docs.sglang.io/docs/basic_usage/send_request) 与 [服务参数](https://docs.sglang.io/docs/advanced_features/server_arguments)。示例显式绑定 `127.0.0.1`，没有沿用公开监听的示例值，也没有启用模型远程代码。 |
| Ascend 部署入口 | [vLLM Ascend](https://docs.vllm.ai/projects/ascend/en/latest/) 和 [SGLang Ascend 安装矩阵](https://docs.sglang.io/docs/hardware-platforms/ascend-npus/getting-started/installation)。通用启动形态不能替代 Ascend 专用依赖安装与版本配套。 |
| 编辑器目录核查与清理 | 下节分别给出 Codex、Cursor 用户配置、项目规则和远程组件的依据。 |

## Codex：用户状态、项目配置和认证不是同一件事

本次先读取 openai-docs 技能，再查看已安装 CLI 的版本、帮助和随包 README。观察到 `codex-cli 0.169.0`，可执行入口为 `/opt/homebrew/bin/codex`，解析到 `/opt/homebrew/lib/node_modules/@openai/codex/bin/codex.js`；随包文档为该包的 `README.md`。这些只代表当前开发机，不代表用户的远程主机。没有读取 `auth.json`、环境令牌、会话或历史内容。

官方 [高级配置](https://developers.openai.com/codex/config-advanced/) 说明本地状态根目录由 `CODEX_HOME` 指定，默认 `~/.codex`。其中可能有配置、历史、日志以及凭据；[认证文档](https://developers.openai.com/codex/auth/) 说明认证可以存放在文件或系统凭据库。项目中的 `.codex/config.toml` 则是[项目配置层](https://developers.openai.com/codex/config-basic/)，不是用户状态目录。上述 OpenAI 文档入口本次重定向到官方 `learn.chatgpt.com` 相应页面。

目录核查和备份读取 `${CODEX_HOME:-"$HOME/.codex"}`，不覆盖环境变量。默认目录删除示例遇到非默认 `CODEX_HOME` 会拒绝执行。自定义路径必须另外人工核验，尤其不能指向 HOME、根目录、共享目录或项目资料。删除 `.codex` 会丢失其内容，但不等于吊销 API 密钥，也不能保证清除系统凭据库或远端账户会话。

## Cursor：用户配置、项目规则和远程运行组件

| 路径 | 用途及处理边界 | 官方依据 |
| --- | --- | --- |
| `~/.cursor` | 用户级技能、命令、MCP、hooks 等配置所在位置之一，不只是缓存；也不代表 Cursor 的全部本地状态。 | [配置范围](https://cursor.com/docs/customize-cursor) |
| `项目/.cursor/rules` | 项目规则，可能随 Git 版本管理。清理指南只检查，不删除项目 `.cursor`。 | [项目规则](https://cursor.com/docs/rules) |
| `~/.cursor-server` | 远程机器上的 Cursor server 运行组件及相关状态；实际路径可随安装设置变化。不要把它与用户 `.cursor` 或项目规则混淆。 | [官方远程运行组件说明](https://cursor.com/docs/cloud-agent/self-hosted) 明确记录 `~/.cursor-server/bin/<commit>/`；[远程连接排查](https://cursor.com/help/troubleshooting/network) 说明本机功能与远程文件访问的分工。前一文档属于 self-hosted 场景，不据此承诺所有 Remote SSH 扩展版本的目录内容完全一致。 |

当前开发机仅确认存在 `/Applications/Cursor.app/Contents/Resources/app/package.json` 路径，没有检查其认证、用户数据库或远程主机内容。

## 清理顺序与可恢复备份

1. 先确认正在操作哪台机器、哪个用户。运行目录核查指南，检查真实路径、符号链接与大小；不要打印认证或历史内容。
2. 关闭相关远程编辑器连接，停止目标用户的 Cursor server、Codex CLI/后台服务等相关进程；不要在即将被停止的编辑器集成终端中操作。使用独立 SSH 终端。进程查询指南只列出 PID/名称，不自动终止任何进程，也不建议按宽泛名称批量杀进程。
3. 优先用 `editor-backup`：一次只选一个目录，创建带时间戳和随机后缀的备份目录，显式 `chmod 700`，再把原目录移动为备份内的 `original`。它会拒绝符号链接、根目录、HOME 和 HOME 的父目录。备份可能含密钥，不上传或提交；移动不释放磁盘空间。
4. 恢复时先停止相关进程，核对备份记录的原路径，并确保该路径没有被应用重新创建。下面也是**只读指南中的命令文本，未执行**；替换路径后才可手动使用。若目标已存在，先人工处理两份内容，不要覆盖。

```bash
backup_dir="/absolute/path/to/editor-backup-YYYYMMDD-HHMMSS-XXXXXX"
restore_target="$HOME/.cursor-server"
if [ -d "$backup_dir/original" ] && [ ! -L "$backup_dir/original" ] && [ ! -e "$restore_target" ] && [ ! -L "$restore_target" ]; then
  mv -nT -- "$backup_dir/original" "$restore_target"
fi
```

5. 改名备份后原目录通常已不存在，无需继续删除。三个独立 `remove-*` 条目仅用于明确目标仍存在、已确认不再需要且有可恢复副本时，分别提供交互式 `rm -ri -- "$HOME/.cursor-server"`、`rm -ri -- "$HOME/.codex"`、`rm -ri -- "$HOME/.cursor"`。它们不删除备份、不匹配通配符、不递归搜索别人的目录，也不触碰项目设置。逐项提示并不让删除变得可恢复。

删除本地目录不等于吊销密钥或撤销远端会话；需要时去对应账户管理中处理。这些目录也不应被宣传为“全部只是缓存”。所有编辑器维护命令都带 `清理` 标签，便于搜索到检查、备份与可选删除条目。

## 有限验证

`tests/toolbox.test.mjs` 检查必填内容、唯一 ID、HTTP(S) 来源、风险分类以及危险命令约束；用 `bash --noprofile --norc -n` 仅检查语法，不执行命令。它额外检查推理服务和 SSH 转发绑定回环地址、备份权限，以及删除示例只能指向三个明确用户目录。测试不联网、不安装依赖、不下载模型、不验证真实 GPU/NPU 运行性能。页面渲染、搜索和复制由主线负责，本次没有修改 app/build/scripts。
