# dsh-next-step-suggestion

English | [中文](README.zh.md)

[![npm version](https://img.shields.io/npm/v/dsh-next-step-suggestion.svg)](https://www.npmjs.com/package/dsh-next-step-suggestion)
[![npm downloads](https://img.shields.io/npm/dm/dsh-next-step-suggestion.svg)](https://www.npmjs.com/package/dsh-next-step-suggestion)
[![Publish](https://github.com/Panmax/dsh-next-step-suggestion/actions/workflows/publish.yml/badge.svg)](https://github.com/Panmax/dsh-next-step-suggestion/actions/workflows/publish.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

**Codex-style ghost next-step prompt suggestions for DeepSeek Harness Web.**<br />
When an agent finishes a turn in the active conversation, an empty composer previews one concise, directly sendable follow-up instruction. Press **`Tab`** to accept it as an editable draft, then submit whenever you are ready.

<p align="center">
  <img src="docs/preview.png" width="580" alt="Next-step suggestion preview: ghost prompt before Tab and editable draft after Tab">
</p>

## Features

- **Restrained, exact trigger conditions** — Appears only in the foreground conversation after a normal turn completion (`turn/end` with `reason.kind === 'completed'`) that contains a human-authored prompt, while the composer is editable, Plan Mode is inactive, text/quotes/reference chips/attachments are empty, and no `/` or `@` completion menu or composer takeover is open. Scheduled and other background continuations never trigger it (they have no fresh human prompt to base a suggestion on). Streaming, tool execution, permission prompts, `ask_user_question` waits, disabled/read-only composers, cancellations, and errors are skipped.
- **Two-step safe acceptance (Keyboard & Click/Touch)** — The gray ghost preview is rendered separately from the Lexical editor value. Press **`Tab`** while the editor holds focus—or click/tap the **`Tab`** badge directly—to convert the preview into an editable draft with the caret at the end, never auto-submitting.
- **Single-shot, bounded background generation** — Dispatches at most one tool-free `ctx.llm` call per `(sessionId, turn)` using only recent human/assistant text and tool-call counts. Full transcripts, system prompts, reasoning traces, and raw tool outputs are never sent, and nothing is written to the session log.
- **Non-destructive visibility & multi-session isolation** — Suggestions are isolated per `sessionId`: switching to another session hides the previous session's preview (never leaking across sessions), while returning restores any cached suggestion or backfills a turn that just completed in the background (skipping cold historical sessions). Typing, IME composition, pasting, or adding quotes/attachments only hides the preview; once the composer is empty again the same suggestion reappears without another model request. Only starting a new turn clears it.

## Installation

### CLI

```sh
# Install from npm
dsh plugin --profile web add dsh-next-step-suggestion

# Enable or disable at any time (hot-reloads with HMR)
dsh plugin --profile web enable dsh-next-step-suggestion
dsh plugin --profile web disable dsh-next-step-suggestion

# Remove the bundle
dsh plugin --profile web remove dsh-next-step-suggestion
```

### Web UI

1. Open **Plugins** in the left sidebar.
2. Click **Add plugin**, enter `dsh-next-step-suggestion`, and install.
3. Toggle **Next-step suggestion** on or off at any time—disabling unmounts the overlay slot, removes plugin styles, and stops all background generation requests immediately.

## Keyboard & Interaction Matrix

| Context | Action | Result |
| --- | --- | --- |
| Preview visible + composer focused + no popup open | `Tab` / `→` (`ArrowRight`) | Accepts suggestion into editable draft, moves caret to end, does **not** send |
| Preview visible + no popup open (mouse or touch) | Click / tap `Tab` badge | Accepts suggestion into editable draft, focuses composer, does **not** send |
| Preview visible + focus outside composer | `Tab` | Preserves native browser focus traversal |
| `/` or `@` menu / command popup open, or `Shift+Tab` | `Tab` | Preview hides and yields completely to built-in composer menus |
| User types, pastes, adds quotes/attachments, or accepts then clears back to empty | Any edit | Preview only hides; the same suggestion reappears when the composer becomes empty again, without regenerating |

## Configuration

Configure directly in **Plugins → Next-step suggestion** (select whether to follow the active session's model or pin a dedicated lightweight provider/model, plus collapsible advanced limits, reasoning effort and an optional debug log), or set optional fields under the `next-step-suggestion` entry in `cordis.patch.yml`:

```yaml
- insert:
    - id: next-step-suggestion
      name: 'dsh-next-step-suggestion'
      config:
        maxInputBytes: 6000
        maxOutputTokens: 1024
        timeoutMs: 12000
        # reasoningEffort: low      # optional; empty = lowest effort the model declares
        # debugLog: true            # optional; true = default file, or an absolute path
        # Optional explicit route override (defaults to the active session's model):
        # provider: deepseek
        # model: deepseek-flash
```

| Field | Default | Description |
| --- | --- | --- |
| `maxInputBytes` | `6000` | Maximum UTF-8 bytes of recent turn summary sent to the auxiliary model call. |
| `maxOutputTokens` | `1024` | Output token ceiling, including reasoning tokens. Suggestions need ~20 visible tokens; a reasoning run that hits the ceiling is discarded instead of blocking the composer. |
| `timeoutMs` | `12000` | End-to-end deadline in milliseconds for one background suggestion call. |
| `reasoningEffort` | *(unset)* | Optional explicit effort id (e.g. `low`). It is used only when the model declares that effort; otherwise the lowest declared effort is used. Unset = lowest declared effort (by rank `none < off < minimal < low < medium < high < xhigh < max`, not by declaration order). |
| `debugLog` | `false` | `true` appends one JSON line per suggestion request to `$DSH_HOME/next-step-suggestion.debug.jsonl` (default `~/.dsh/`); a string selects another file (relative paths resolve against `$DSH_HOME`). Lines carry timing, effort, outcome and errors plus the model output — never the prompt. |
| `provider` | Session route | Optional explicit LLM provider id (must be supplied together with `model`). |
| `model` | Session route | Optional explicit model id (must be supplied together with `provider`). |

### Debug log

With `debugLog: true`, every `/suggest` request writes one line, for example:

```json
{"event":"suggest","sessionId":"…","turn":7,"status":"ready","reason":null,"ms":2831,"llmCall":true,"route":"deepseek/deepseek-flash","effort":"low","effortFallback":false,"promptBytes":1238,"finish":"stop","suggestion":"跑一遍回归测试并提交"}
{"event":"suggest","sessionId":"…","turn":8,"status":"none","reason":"timeout","ms":12000,"llmCall":true,"route":"…","effort":"low","error":"SUGGESTION_TIMEOUT"}
```

`status` is `ready | none | ineligible`; `reason` for `none` is `none` (model answered `NONE`), `rejected-output`, `timeout`, `aborted`, `error`, `tool-call`, or `finish-<kind>`; ineligible reasons are the idle checks (`agent-running`, `subagent-running`, …). Requests that never reach the LLM have `llmCall: false`. Configuration changes are logged as `{"event":"config",…}`. Log I/O errors never affect suggestions; they are only counted in the plugin's `stats().debugLogErrors`.

## Architecture

- **Host (`index.js`, `src/host.js`, `src/context.js`)** — Registers `POST /api/next-step-suggestion/suggest` on `ctx.webServer` behind `ctx.connection.requestRejection` authentication, verifies `agent.status === 'idle'` and `turn/end` (`completed`) on `ctx.agents`, extracts bounded context, deduplicates per `(sessionId, turn)`, calls `ctx.llm.prepareCall` at the model's lowest declared reasoning effort (by rank, or the configured `reasoningEffort` when the model declares it) without tools, aborts in-flight calls on `agent/status` (`running`) or `session/disposed`, and optionally records a JSONL debug log.
- **Client (`client.js`, `src/client-core.js`, `src/client-entry.js`)** — Registers into `conversation.input.overlay`, subscribes to `useSession`, `useInput`, `useProjection('turnOutline' | 'conversationContinuation')`, `ctx.inputTriggers`, and `ctx.commandUi`, styles exclusively with `--dsw-*` theme tokens, and arbitrates bubble-phase `keydown` events after Lexical's `COMMAND_PRIORITY_CRITICAL` handlers.

## Development

```sh
npm run build        # Bundle src/client-core.js + src/client-entry.js into client.js
npm test             # Run Node test suite (context bounds, Host API, acceptance & async races)
npm pack --dry-run   # Inspect packaged file list
```

## License

[MIT](LICENSE)
