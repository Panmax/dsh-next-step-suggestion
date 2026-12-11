# dsh-next-step-suggestion

[English](README.md) | 中文

[![npm version](https://img.shields.io/npm/v/dsh-next-step-suggestion.svg)](https://www.npmjs.com/package/dsh-next-step-suggestion)
[![npm downloads](https://img.shields.io/npm/dm/dsh-next-step-suggestion.svg)](https://www.npmjs.com/package/dsh-next-step-suggestion)
[![Publish](https://github.com/Panmax/dsh-next-step-suggestion/actions/workflows/publish.yml/badge.svg)](https://github.com/Panmax/dsh-next-step-suggestion/actions/workflows/publish.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

**面向 DeepSeek Harness Web 的 Codex 风格「下一步建议」插件。**<br />
当前台会话中的 Agent 正常完成一轮工作且输入框为空时，输入框内会以柔和灰色预览一条简短、可直接发出的后续指令。聚焦输入框按 **`Tab`** 即可将其采纳为可编辑草稿，再按发送键才会发出。

<p align="center">
  <img src="docs/preview.zh.png" width="580" alt="下一步建议效果对比：按 Tab 前的灰色预览与按 Tab 后的可编辑草稿">
</p>

## 核心特性

- **克制、精准的触发条件** —— 仅在前台聊天会话正常完成一轮回复（`turn/end` 且 `reason.kind === 'completed'`）且该轮包含真人输入、输入框可编辑且未处于 Plan Mode、文本/引用块/内联引用与附件均为空、无 `/` 或 `@` 补全弹层及审批接管面板时显示。定时任务及其他后台续跑回合不会触发（没有新的人工提示可作为建议依据）。流式输出、工具执行、权限审批、等待用户回答、输入框禁用/只读、手动取消和运行报错时均自动跳过。
- **两步式安全采纳（键盘 `Tab` + 点击/触控徽章）** —— 灰色预览层与 Lexical 编辑器实际值完全隔离。聚焦输入框按 **`Tab`**，或直接点击/点按右侧 **`Tab`** 徽章，即可将建议写入可编辑草稿并将光标移至末尾，绝不自动发送。
- **单回合单次、有界零污染生成** —— 每个正常结束的 `(sessionId, turn)` 最多调用一次无工具 `ctx.llm` 请求，仅提取最近两轮用户消息、本轮最终回复摘要与工具调用计数；绝不上传完整历史、系统提示词、思维链或原始工具日志，不写入会话事件记录。
- **多会话隔离保留与后台补拉** —— 状态按 `sessionId` 独立隔离：切去其他会话时自动隐藏原会话预览（绝不串台），切回原会话时自动恢复缓存的预览，或自动补拉后台刚运行完的最新回合建议（冷启动历史旧会话不会误触发）。输入、输入法组合、粘贴、插入引用/附件都只会暂时隐藏预览；输入框重新为空时同一条建议自动恢复，不会重新请求模型。只有开启新回合才会清除当前建议。

## 安装与管理

### 命令行（CLI）

```sh
# 从 npm 一键安装到 web Profile
dsh plugin --profile web add dsh-next-step-suggestion

# 随时启用或禁用（HMR 实时热生效）
dsh plugin --profile web enable dsh-next-step-suggestion
dsh plugin --profile web disable dsh-next-step-suggestion

# 卸载插件
dsh plugin --profile web remove dsh-next-step-suggestion
```

### Web 图形界面

1. 打开左侧边栏的 **插件（Plugins）** 页面。
2. 点击 **添加插件（Add plugin）**，填入 `dsh-next-step-suggestion` 完成安装。
3. 可随时切换 **下一步建议** 开关 —— 禁用后将立即注销前端 Slot 与样式、卸载后端路由并中止在途请求，不再发起任何生成请求，也不影响输入框与按键行为。

## 键盘与交互行为

| 当前状态 | 用户操作 | 行为结果 |
| --- | --- | --- |
| 预览可见 + 输入框已聚焦 + 无弹层打开 | `Tab` / `→`（右方向键） | 将建议填入输入框作为可编辑草稿，光标置于末尾，**不自动发送** |
| 预览可见 + 无弹层打开（鼠标或触屏） | 点击 / 点按 `Tab` 徽章 | 将建议填入可编辑草稿并聚焦输入框，**不自动发送** |
| 预览可见 + 焦点在输入框外部控件 | `Tab` | 保持浏览器原生焦点切换，不拦截按键 |
| `/`、`@` 补全菜单或命令弹窗打开，或按 `Shift+Tab` | `Tab` | 自动隐藏预览，按键 100% 交由原有补全面板处理 |
| 开始打字、粘贴、插入引用/附件，或采纳后又删空 | 任意编辑 | 预览只是暂时隐藏；输入框重新为空时同一条建议自动恢复，不重新生成 |

## 配置项

可直接在侧栏 **插件 → 下一步建议** 详情页的可视化配置卡片中切换「跟随当前会话模型」或指定固定的轻量模型（支持下拉选择目录模型或填入自定义模型 ID，并可展开调整高级限额、推理档位与调试日志），也可在 `cordis.patch.yml` 中配置 `next-step-suggestion`：

```yaml
- insert:
    - id: next-step-suggestion
      name: 'dsh-next-step-suggestion'
      config:
        maxInputBytes: 6000
        maxOutputTokens: 1024
        timeoutMs: 12000
        # reasoningEffort: low      # 可选；留空 = 模型声明的最低档位
        # debugLog: true            # 可选；true = 默认文件，也可填绝对路径
        # 可选：显式指定用于生成建议的模型路由（默认跟随当前会话模型）
        # provider: deepseek
        # model: deepseek-flash
```

| 字段 | 默认值 | 说明 |
| --- | --- | --- |
| `maxInputBytes` | `6000` | 传给辅助建议请求的近期回合摘要最大 UTF-8 字节数。 |
| `maxOutputTokens` | `1024` | 单次建议生成的最大输出 token 上限（含推理 token）。建议正文只需约 20 个可见 token；推理超出上限的调用会被丢弃，而不是阻塞输入框。 |
| `timeoutMs` | `12000` | 单次后台建议请求的超时时间（毫秒）。 |
| `reasoningEffort` | 不设置 | 可选的显式档位 ID（如 `low`）。仅当模型声明了该档位时生效，否则回退到模型声明的最低档位。留空 = 最低档位（按 `none < off < minimal < low < medium < high < xhigh < max` 的顺序比较，而不是按声明顺序取第一个）。 |
| `debugLog` | `false` | `true` 时每次建议请求向 `$DSH_HOME/next-step-suggestion.debug.jsonl`（默认 `~/.dsh/`）追加一行 JSON；填字符串则写入指定文件（相对路径基于 `$DSH_HOME`）。每行记录耗时、档位、结果、错误与模型输出，**不包含提示词**。 |
| `provider` | 跟随当前会话模型 | 可选模型提供商 ID（须与 `model` 成对配置）。 |
| `model` | 跟随当前会话模型 | 可选模型 ID（须与 `provider` 成对配置）。 |

### 调试日志

开启 `debugLog: true` 后，每次 `/suggest` 请求写一行，例如：

```json
{"event":"suggest","sessionId":"…","turn":7,"status":"ready","reason":null,"ms":2831,"llmCall":true,"route":"deepseek/deepseek-flash","effort":"low","effortFallback":false,"promptBytes":1238,"finish":"stop","suggestion":"跑一遍回归测试并提交"}
{"event":"suggest","sessionId":"…","turn":8,"status":"none","reason":"timeout","ms":12000,"llmCall":true,"route":"…","effort":"low","error":"SUGGESTION_TIMEOUT"}
```

`status` 为 `ready | none | ineligible`；`none` 的 `reason` 为 `none`（模型回答 NONE）、`rejected-output`、`timeout`、`aborted`、`error`、`tool-call` 或 `finish-<kind>`；`ineligible` 的 reason 是空闲检查原因（`agent-running`、`subagent-running` 等）。未到达 LLM 的请求 `llmCall: false`。配置变更记录为 `{"event":"config",…}`。日志写入失败绝不影响建议生成，只计入插件 `stats().debugLogErrors`。

## 架构与复用扩展点

- **Host 端（`index.js`、`src/host.js`、`src/context.js`）** —— 基于 `ctx.webServer.register` 注册 `POST /api/next-step-suggestion/suggest` 并复用 `ctx.connection.requestRejection` 同源鉴权；通过 `ctx.agents` 与 `session.snapshotEvents()` 校验空闲状态及 `turn/end`（`completed`），按 `(sessionId, turn)` 幂等单飞调用 `ctx.llm.prepareCall`（按档位顺序选取模型声明的最低 `reasoningEffort`，或采用已配置且被模型声明的档位；零工具定义），并在 `agent/status`（`running`）与 `session/disposed` 时自动取消过期请求；可选写入 JSONL 调试日志。
- **Client 端（`client.js`、`src/client-core.js`、`src/client-entry.js`）** —— 挂载至 `conversation.input.overlay` Slot，订阅 `useSession`、`useInput`、`useProjection('turnOutline' | 'conversationContinuation')`、`ctx.inputTriggers` 与 `ctx.commandUi`；全量使用 `--dsw-*` 宿主主题 Token 适配亮暗色模式，并在 `[data-composer-card]` 冒泡阶段执行按键仲裁以让位于 Lexical `COMMAND_PRIORITY_CRITICAL` 处理器。

## 本地开发与测试

```sh
npm run build        # 由 src/client-core.js 与 src/client-entry.js 生成单文件 client.js
npm test             # 运行全部单元与端到端竞态测试（node:test）
npm pack --dry-run   # 校验 npm 发布包文件列表
```

## 许可证

[MIT](LICENSE)
