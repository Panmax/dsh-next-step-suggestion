/**
 * Pure client-side multi-session state machine, key arbitration, theme-token styles, and locale
 * dictionaries for `dsh-next-step-suggestion`.
 */

export const PLUGIN_ID = 'dsh-next-step-suggestion'
export const LOCALE_NS = 'next-step-suggestion'
export const SUGGEST_ENDPOINT = '/api/next-step-suggestion/suggest'
export const CONFIG_ENDPOINT = '/api/next-step-suggestion/config'

const CONFIG_STRINGS_EN = {
  'cfg.title': 'Configuration',
  'cfg.loading': 'Loading configuration…',
  'cfg.retry': 'Retry',
  'cfg.loadError': 'Failed to load configuration.',
  'cfg.routeNotReady': 'Host config endpoint is not active yet — toggle this plugin off and on (or restart DSH), then click Retry.',
  'cfg.readOnly': 'This profile does not support editing configuration from the UI.',
  'cfg.routeLabel': 'Suggestion model route',
  'cfg.routeSession': 'Follow active session model (default)',
  'cfg.routeSessionHint': 'Uses whichever model the active conversation already selected.',
  'cfg.routeCustom': 'Pin dedicated lightweight model',
  'cfg.routeCustomHint': 'Routes background suggestion calls to a fast, low-cost model.',
  'cfg.provider': 'Provider',
  'cfg.providerPlaceholder': 'Enter provider ID (e.g. deepseek)',
  'cfg.model': 'Model',
  'cfg.modelCustomOption': 'Custom model ID…',
  'cfg.modelPlaceholder': 'Enter model ID (e.g. deepseek-flash)',
  'cfg.advancedToggle': 'Advanced limits',
  'cfg.timeoutMs': 'Timeout (ms)',
  'cfg.maxInputBytes': 'Max input (UTF-8 bytes)',
  'cfg.maxOutputTokens': 'Max output tokens',
  'cfg.reasoningEffort': 'Reasoning effort',
  'cfg.reasoningEffortAuto': 'auto',
  'cfg.reasoningEffortPlaceholder': 'auto (e.g. low)',
  'cfg.reasoningEffortHint': 'Leave empty to use the lowest effort the model declares. A value is used only when the model declares it; otherwise it falls back to the lowest.',
  'cfg.debugLog': 'Write debug log (JSONL)',
  'cfg.debugLogPath': 'Debug log file path',
  'cfg.debugLogHint': 'One line per suggestion request: timing, effort, outcome, errors, and the model output (never the prompt). Leave the path empty to use the default location.',
  'cfg.invalidEffort': 'Reasoning effort must be a single token without spaces (e.g. low, medium, high, max).',
  'cfg.invalidDebugLogPath': 'Debug log path must not contain whitespace.',
  'cfg.reset': 'Reset to defaults',
  'cfg.save': 'Save',
  'cfg.saving': 'Saving…',
  'cfg.saved': 'Saved and applied.',
  'cfg.invalidRoute': 'Select or enter both provider and model ID.',
  'cfg.invalidLimits': 'Limits must be positive integers (timeout ≤ 300000 ms).',
}

const CONFIG_STRINGS_ZH = {
  'cfg.title': '插件配置',
  'cfg.loading': '正在读取配置…',
  'cfg.retry': '重试',
  'cfg.loadError': '读取配置失败。',
  'cfg.routeNotReady': '后端配置接口尚未激活，请在插件页重新开关一次本插件（或重启 dsh）后点击重试。',
  'cfg.readOnly': '当前运行环境不支持在界面中写入 Profile 配置。',
  'cfg.routeLabel': '建议生成模型路由',
  'cfg.routeSession': '跟随当前会话模型（默认）',
  'cfg.routeSessionHint': '自动使用当前前台对话所选的模型。',
  'cfg.routeCustom': '指定固定轻量模型',
  'cfg.routeCustomHint': '将后台建议生成固定路由至低延迟、低成本模型（如 Flash / deepseek-flash）。',
  'cfg.provider': '模型提供商（Provider）',
  'cfg.providerPlaceholder': '输入提供商 ID（如 deepseek）',
  'cfg.model': '模型（Model）',
  'cfg.modelCustomOption': '自定义模型 ID…',
  'cfg.modelPlaceholder': '输入模型 ID（如 deepseek-flash）',
  'cfg.advancedToggle': '高级限额参数',
  'cfg.timeoutMs': '请求超时（毫秒）',
  'cfg.maxInputBytes': '最大输入摘要（UTF-8 字节）',
  'cfg.maxOutputTokens': '最大输出 Token 上限',
  'cfg.reasoningEffort': '推理档位（reasoning effort）',
  'cfg.reasoningEffortAuto': '自动',
  'cfg.reasoningEffortPlaceholder': '自动（如 low）',
  'cfg.reasoningEffortHint': '留空则取模型声明的最低档位；填写的值仅在模型声明了该档位时生效，否则回退到最低档。',
  'cfg.debugLog': '写入调试日志（JSONL）',
  'cfg.debugLogPath': '调试日志文件路径',
  'cfg.debugLogHint': '每次建议请求写一行：耗时、档位、结果、错误与模型输出（不含提示词）。路径留空则使用默认位置。',
  'cfg.invalidEffort': '推理档位必须是不含空格的单个标识（如 low、medium、high、max）。',
  'cfg.invalidDebugLogPath': '调试日志路径不能包含空白字符。',
  'cfg.reset': '恢复默认',
  'cfg.save': '保存配置',
  'cfg.saving': '保存中…',
  'cfg.saved': '已保存并实时生效。',
  'cfg.invalidRoute': '请同时填写有效的 Provider 与 Model ID。',
  'cfg.invalidLimits': '限额参数须为正整数（超时不超过 300000 毫秒）。',
}

export const LOCALES = {
  zh: {
    ...CONFIG_STRINGS_ZH,
    'tab.hint': 'Tab',
    'accept.label': '采纳下一步建议',
    'preview.aria': '下一步建议：{text}，按 Tab 或点击徽章接受',
  },
  en: {
    ...CONFIG_STRINGS_EN,
    'tab.hint': 'Tab',
    'accept.label': 'Accept next-step suggestion',
    'preview.aria': 'Next-step suggestion: {text}. Press Tab or click the badge to accept.',
  },
  ja: {
    ...CONFIG_STRINGS_EN,
    'tab.hint': 'Tab',
    'accept.label': '次のステップの提案を採用',
    'preview.aria': '次のステップの提案: {text}（Tabまたはクリックで採用）',
  },
  es: {
    ...CONFIG_STRINGS_EN,
    'tab.hint': 'Tab',
    'accept.label': 'Aceptar sugerencia siguiente',
    'preview.aria': 'Sugerencia siguiente: {text}. Pulsa Tab o haz clic en la insignia para aceptar.',
  },
  fr: {
    ...CONFIG_STRINGS_EN,
    'tab.hint': 'Tab',
    'accept.label': 'Accepter la suggestion suivante',
    'preview.aria': 'Suggestion suivante : {text}. Appuyez sur Tab ou cliquez sur le badge pour accepter.',
  },
  de: {
    ...CONFIG_STRINGS_EN,
    'tab.hint': 'Tab',
    'accept.label': 'Vorschlag übernehmen',
    'preview.aria': 'Nächster Schritt: {text}. Tab oder Klick auf die Schaltfläche zum Übernehmen.',
  },
  ru: {
    ...CONFIG_STRINGS_EN,
    'tab.hint': 'Tab',
    'accept.label': 'Принять предложение',
    'preview.aria': 'Следующий шаг: {text}. Нажмите Tab или кнопку, чтобы принять.',
  },
  pt: {
    ...CONFIG_STRINGS_EN,
    'tab.hint': 'Tab',
    'accept.label': 'Aceitar próxima sugestão',
    'preview.aria': 'Próxima sugestão: {text}. Pressione Tab ou clique no selo para aceitar.',
  },
}

/**
 * Theme-token-only CSS rules. Hides the native composer placeholder only while an active
 * ghost suggestion is rendered inside an editable, decorator-free composer card, and hides
 * the ghost suggestion immediately if IME composition starts, the editor becomes disabled,
 * or inline quote/reference chips appear.
 */
export const SUGGESTION_CSS = `
[data-composer-card]:has([data-next-step-suggestion-active]):not(:has([data-composer-input][aria-disabled="true"])):not(:has([data-composer-input][contenteditable="false"])):not(:has([data-composer-quote], [data-composer-chip], [data-composer-command], [data-lexical-decorator])) [data-composer-placeholder] {
  visibility: hidden !important;
}
[data-composer-card]:has([data-composer-composing], [data-composer-input][aria-disabled="true"], [data-composer-input][contenteditable="false"], [data-composer-quote], [data-composer-chip], [data-composer-command], [data-lexical-decorator]) [data-next-step-suggestion-active] {
  visibility: hidden !important;
  pointer-events: none !important;
}
[data-composer-card]:has([data-composer-composing], [data-composer-input][aria-disabled="true"], [data-composer-input][contenteditable="false"], [data-composer-quote], [data-composer-chip], [data-composer-command], [data-lexical-decorator]) [data-next-step-suggestion-active] .dsh-nss-kbd {
  pointer-events: none !important;
}
.dsh-nss-ghost {
  position: absolute;
  z-index: 2;
  left: 0;
  right: 4px;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 8px 0 14px;
  box-sizing: border-box;
  pointer-events: none;
  user-select: none;
  font-family: var(--dsw-font-family);
  font-size: inherit;
  line-height: inherit;
  color: var(--dsw-alias-label-caption);
  overflow: hidden;
}
.dsh-nss-text {
  min-width: 0;
  flex: 0 1 auto;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  pointer-events: none;
}
.dsh-nss-kbd {
  appearance: none;
  margin: 0;
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 18px;
  padding: 0 5px;
  border-radius: var(--dsw-radius-sm, 4px);
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-specific-selector);
  color: var(--dsw-alias-label-tertiary);
  font-family: inherit;
  font-size: 11px;
  line-height: 16px;
  font-weight: 500;
  pointer-events: auto;
  cursor: pointer;
  transition: background-color 120ms ease, border-color 120ms ease, color 120ms ease;
}
.dsh-nss-kbd:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  outline-offset: 1px;
}
@media (hover: hover) {
  .dsh-nss-kbd:hover {
    background: var(--dsw-alias-interactive-bg-hover);
    border-color: var(--dsw-alias-border-l4);
    color: var(--dsw-alias-label-secondary);
  }
}
@media (pointer: coarse) {
  .dsh-nss-kbd {
    height: 24px;
    padding: 0 8px;
    font-size: 12px;
    line-height: 22px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .dsh-nss-kbd {
    transition: none;
  }
}
.dsh-nss-cfg-root {
  display: flex;
  flex-direction: column;
  gap: 12px;
  font-family: var(--dsw-font-family);
  color: var(--dsw-alias-label-primary);
}
.dsh-nss-cfg-title {
  margin: 0;
  font-size: 14px;
  line-height: 20px;
  font-weight: 500;
  color: var(--dsw-alias-label-primary);
}
.dsh-nss-cfg-card {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 14px 16px;
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: var(--dsw-radius-lg, 10px);
  background: var(--dsw-alias-bg-layer-1);
}
.dsh-nss-cfg-group {
  display: flex;
  flex-direction: column;
  gap: 8px;
  border: 0;
  margin: 0;
  padding: 0;
  min-width: 0;
}
.dsh-nss-cfg-legend {
  padding: 0;
  margin-bottom: 6px;
  font-size: 13px;
  line-height: 20px;
  font-weight: 500;
  color: var(--dsw-alias-label-primary);
}
.dsh-nss-cfg-radio {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  cursor: pointer;
  font-size: 13px;
  line-height: 20px;
}
.dsh-nss-cfg-radio input {
  margin: 3px 0 0;
  accent-color: var(--dsw-alias-state-business-primary);
}
.dsh-nss-cfg-radio-copy {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.dsh-nss-cfg-hint {
  margin: 0;
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-tertiary);
}
.dsh-nss-cfg-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 12px;
}
.dsh-nss-cfg-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}
.dsh-nss-cfg-field label {
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary);
}
.dsh-nss-cfg-field-wide {
  grid-column: 1 / -1;
}
.dsh-nss-cfg-field .dsh-nss-cfg-check {
  display: flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  font-size: 13px;
  line-height: 20px;
  color: var(--dsw-alias-label-primary);
}
.dsh-nss-cfg-field .dsh-nss-cfg-check input {
  margin: 0;
  accent-color: var(--dsw-alias-state-business-primary);
}
.dsh-nss-cfg-field .dsh-nss-cfg-check:has(input:disabled) {
  cursor: not-allowed;
  opacity: 0.55;
}
.dsh-nss-cfg-control {
  box-sizing: border-box;
  width: 100%;
  height: 32px;
  padding: 0 10px;
  border: 0.5px solid var(--dsw-alias-border-l4);
  border-radius: var(--dsw-radius-sm, 6px);
  background: var(--dsw-specific-input-major, var(--dsw-alias-bg-layer-1));
  color: var(--dsw-alias-label-primary);
  font-family: inherit;
  font-size: 13px;
  line-height: 20px;
  outline: none;
}
.dsh-nss-cfg-control:focus-visible {
  border-color: var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  outline-offset: -1px;
}
.dsh-nss-cfg-control:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
@media (pointer: coarse) {
  .dsh-nss-cfg-control {
    font-size: 16px;
    height: 36px;
  }
}
.dsh-nss-cfg-adv-toggle {
  align-self: flex-start;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 2px 4px;
  margin-left: -4px;
  border-radius: var(--dsw-radius-sm, 4px);
  border: 0;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font-family: inherit;
  font-size: 12px;
  line-height: 18px;
  cursor: pointer;
}
.dsh-nss-cfg-adv-toggle:focus-visible,
.dsh-nss-cfg-btn:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  outline-offset: 2px;
}
.dsh-nss-cfg-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  padding-top: 8px;
  border-top: 0.5px solid var(--dsw-alias-border-l2);
}
.dsh-nss-cfg-buttons {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-left: auto;
}
.dsh-nss-cfg-btn {
  height: 30px;
  padding: 0 12px;
  border-radius: var(--dsw-radius-sm, 6px);
  border: 0.5px solid var(--dsw-alias-border-l4);
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font-family: inherit;
  font-size: 13px;
  line-height: 18px;
  font-weight: 500;
  cursor: pointer;
}
.dsh-nss-cfg-btn:disabled {
  opacity: 0.45;
  cursor: default;
}
@media (hover: hover) {
  .dsh-nss-cfg-btn:hover:not(:disabled) {
    background: var(--dsw-alias-interactive-bg-hover);
  }
}
.dsh-nss-cfg-btn-primary {
  border-color: var(--dsw-alias-button-primary-fill);
  background: var(--dsw-alias-button-primary-fill);
  color: var(--dsw-alias-label-primary-foreground);
}
@media (hover: hover) {
  .dsh-nss-cfg-btn-primary:hover:not(:disabled) {
    background: var(--dsw-alias-button-primary-fill);
    opacity: 0.9;
  }
}
.dsh-nss-cfg-status {
  margin: 0;
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary);
}
.dsh-nss-cfg-error {
  margin: 0;
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-state-error-primary);
}
`

const UNKNOWN_TURN_KEY = -1
const MAX_TRACKED_SESSIONS = 100

/**
 * Check whether a session's draft/execution state is clean for requesting or keeping a suggestion
 * (independent of whether the session is currently foreground or a popup is temporarily open).
 * @param {Record<string, any> | null} env
 * @returns {boolean}
 */
export function isSessionDraftClean(env) {
  if (!env || typeof env.sessionId !== 'string' || env.sessionId === '') return false
  if (env.running) return false
  if (env.hasError) return false
  if (env.submissionPending) return false
  if (env.phase !== 'plain') return false
  if (env.draft !== '') return false
  if (env.hasAttachments) return false
  if (env.hasInlineDecorators) return false
  if (env.composing) return false
  return true
}

/**
 * Check whether the composer surface is foreground, editable, authorized for prompting,
 * and not hidden beneath a `conversation.composer` takeover card.
 * @param {Record<string, any> | null} env
 * @returns {boolean}
 */
export function isComposerInteractive(env) {
  if (!env?.foreground) return false
  if (env.editorEditable === false) return false
  if (env.promptAllowed === false) return false
  if (env.composerTakenOver) return false
  if (env.planActive) return false
  if (env.goalActive) return false
  if (env.backgroundWorkRunning) return false
  return true
}

/**
 * Check whether an environment snapshot is both interactive and clean to request or display a suggestion.
 * @param {Record<string, any> | null} env
 * @returns {boolean}
 */
export function isSnapshotCleanForSuggestion(env) {
  return isComposerInteractive(env) && isSessionDraftClean(env)
}

/**
 * Create the deterministic multi-session suggestion state machine.
 * Preserves unconsumed suggestions per session across session switches while preventing cross-session
 * leaks, and backfills suggestions when returning to a session whose turn finished in the background.
 *
 * @param {{
 *   fetchSuggestion: (
 *     sessionId: string,
 *     expectedTurn: number | undefined,
 *     signal: AbortSignal,
 *     options?: { requireLiveCompletion?: boolean },
 *   ) => Promise<{ status?: string, turn?: number | null, suggestion?: string | null } | null>,
 *   onChange?: () => void,
 * }} deps
 */
export function createClientSuggestionMachine(deps) {
  const { fetchSuggestion, onChange = () => {} } = deps

  let disposed = false
  /** @type {Record<string, any> | null} */
  let currentEnv = null
  /** @type {string | null} */
  let activeSessionId = null
  /** @type {Set<() => void>} */
  const subscribers = new Set()

  /**
   * @typedef {{
   *   sawRunning: boolean,
   *   epochInvalidated: boolean,
   *   activeSuggestion: { turn: number | null, text: string } | null,
   *   activeRequestSeq: number,
   *   activeAbort: AbortController | null,
   *   requestedTurns: Set<number>,
   *   lastEnv: Record<string, any> | null,
   * }} SessionSlot
   */
  /** @type {Map<string, SessionSlot>} */
  const slots = new Map()

  function notify() {
    if (disposed) return
    onChange()
    for (const listener of subscribers) {
      listener()
    }
  }

  /**
   * Subscribe to state changes (supports plugin-scoped machine shared across mounted/remounted slot views).
   * @param {() => void} listener
   * @returns {() => void}
   */
  function subscribe(listener) {
    if (typeof listener !== 'function') return () => {}
    subscribers.add(listener)
    return () => {
      subscribers.delete(listener)
    }
  }

  /**
   * @param {string} sessionId
   * @returns {SessionSlot}
   */
  function slotOf(sessionId) {
    let slot = slots.get(sessionId)
    if (slot) {
      // Refresh LRU order.
      slots.delete(sessionId)
      slots.set(sessionId, slot)
      return slot
    }
    slot = {
      sawRunning: false,
      epochInvalidated: true,
      activeSuggestion: null,
      activeRequestSeq: 0,
      activeAbort: null,
      requestedTurns: new Set(),
      lastEnv: null,
    }
    slots.set(sessionId, slot)
    while (slots.size > MAX_TRACKED_SESSIONS) {
      const oldestKey = slots.keys().next().value
      if (oldestKey === undefined) break
      const evicted = slots.get(oldestKey)
      evicted?.activeAbort?.abort()
      slots.delete(oldestKey)
    }
    return slot
  }

  function cancelSlotInflight(slot) {
    slot.activeRequestSeq += 1
    if (slot.activeAbort !== null) {
      slot.activeAbort.abort()
      slot.activeAbort = null
    }
  }

  /**
   * Record that a session was observed running in the sidebar session list (even while another session is open),
   * clearing any stale cached suggestion for that session and arming backfill when the user switches into it.
   * @param {string} sessionId
   */
  function noteSessionRunning(sessionId) {
    if (disposed || typeof sessionId !== 'string' || sessionId === '') return
    const slot = slotOf(sessionId)
    const hadSuggestion = slot.activeSuggestion !== null
    slot.sawRunning = true
    slot.epochInvalidated = true
    slot.activeSuggestion = null
    cancelSlotInflight(slot)
    if (hadSuggestion && activeSessionId === sessionId) notify()
  }

  function startSuggestionFetch(sessionId, slot, env, { requireLiveCompletion }) {
    const turnHint = typeof env.turnHint === 'number' ? env.turnHint : undefined
    const turnKey = turnHint ?? UNKNOWN_TURN_KEY

    if (slot.requestedTurns.has(turnKey)) {
      return
    }
    slot.requestedTurns.add(turnKey)

    slot.epochInvalidated = false

    const reqSeq = ++slot.activeRequestSeq
    const abortController = new AbortController()
    slot.activeAbort = abortController

    let requestPromise
    try {
      requestPromise = Promise.resolve(
        fetchSuggestion(sessionId, turnHint, abortController.signal, { requireLiveCompletion }),
      )
    } catch (err) {
      requestPromise = Promise.reject(err)
    }

    void requestPromise
      .then((result) => {
        if (disposed || reqSeq !== slot.activeRequestSeq || abortController.signal.aborted) return
        slot.activeAbort = null
        if (slot.epochInvalidated) return

        if (!result || result.status !== 'ready' || typeof result.suggestion !== 'string') {
          if (typeof result?.turn === 'number') {
            slot.requestedTurns.add(result.turn)
          }
          return
        }

        const text = result.suggestion.trim()
        if (text === '') return

        const resolvedTurn = typeof result.turn === 'number' ? result.turn : (turnHint ?? null)
        if (resolvedTurn !== null) {
          slot.requestedTurns.add(resolvedTurn)
        }

        slot.activeSuggestion = {
          turn: resolvedTurn,
          text,
        }
        notify()
      })
      .catch(() => {
        // Swallows transport/abort failures: composer continues unaffected.
        if (reqSeq === slot.activeRequestSeq) {
          slot.activeAbort = null
        }
      })
  }

  /**
   * Synchronize the latest composer/session snapshot into the state machine.
   * @param {Record<string, any>} nextEnv
   */
  function sync(nextEnv) {
    if (disposed || !nextEnv || typeof nextEnv.sessionId !== 'string' || nextEnv.sessionId === '') return
    const sessionId = nextEnv.sessionId
    const prevEnv = currentEnv
    const switchedSession = sessionId !== activeSessionId

    currentEnv = nextEnv
    activeSessionId = sessionId

    const slot = slotOf(sessionId)
    const prevSlotEnv = slot.lastEnv
    slot.lastEnv = nextEnv

    // 1. Agent is running: arm foreground completion detector for this session & clear stale suggestion.
    if (nextEnv.running) {
      const hadSuggestion = slot.activeSuggestion !== null
      slot.sawRunning = true
      slot.epochInvalidated = true
      slot.activeSuggestion = null
      cancelSlotInflight(slot)
      if (hadSuggestion || switchedSession) notify()
      return
    }

    // 2. Switched into an idle session: restore a cached suggestion regardless of draft state
    //    (display is gated by the live composer), or backfill a turn that finished in the background.
    if (switchedSession) {
      // If a cached suggestion exists for an older turn than `turnHint`, drop the outdated cache.
      if (slot.activeSuggestion !== null
        && typeof nextEnv.turnHint === 'number'
        && typeof slot.activeSuggestion.turn === 'number'
        && slot.activeSuggestion.turn !== nextEnv.turnHint) {
        slot.activeSuggestion = null
        slot.epochInvalidated = true
      }

      if (slot.activeSuggestion !== null) {
        slot.epochInvalidated = false
        notify()
        return
      }

      if (slot.activeAbort !== null) {
        // Request for this session is still in flight; wait for it.
        notify()
        return
      }

      if (!isSessionDraftClean(nextEnv)) {
        // Keep `sawRunning` armed; do not burn the turn just because a draft is present right now.
        notify()
        return
      }

      // Backfill if this session completed a turn in the background (either `sawRunning` was armed before
      // switching away / via sidebar session list, or Host observed a live `turn/end` while another session was open).
      // Keep `sawRunning` intact if this initial mount frame is not yet interactive.
      if (isComposerInteractive(nextEnv) && !nextEnv.popupOpen) {
        const wasSawRunning = slot.sawRunning
        slot.sawRunning = false
        startSuggestionFetch(sessionId, slot, nextEnv, {
          requireLiveCompletion: !wasSawRunning,
        })
      }
      notify()
      return
    }

    // 3. Same session transitioned `running: true -> false` in place.
    if (slot.sawRunning && !nextEnv.running) {
      slot.sawRunning = false
      cancelSlotInflight(slot)
      slot.activeSuggestion = null

      if (!isSnapshotCleanForSuggestion(nextEnv) || nextEnv.popupOpen) {
        slot.epochInvalidated = true
        return
      }

      startSuggestionFetch(sessionId, slot, nextEnv, {
        requireLiveCompletion: false,
      })
      return
    }

    const wasInteractive = prevSlotEnv ? isComposerInteractive(prevSlotEnv) : false
    const nowInteractive = isComposerInteractive(nextEnv)

    // 4. Same session remained idle: draft edits only affect live visibility, never the cached suggestion.
    if (!slot.epochInvalidated) {
      if ((prevEnv && Boolean(prevEnv.popupOpen) !== Boolean(nextEnv.popupOpen))
        || (prevSlotEnv && wasInteractive !== nowInteractive)) {
        notify()
      }
      return
    }

    // If user returned from Settings/Plugins panel, initial hydration, or cleared a temporary composer block/takeover
    // (`isComposerInteractive: false -> true`) to an idle session whose turn finished while non-interactive, backfill once.
    if (prevSlotEnv && !wasInteractive && nowInteractive
      && isSnapshotCleanForSuggestion(nextEnv) && !nextEnv.popupOpen
      && slot.activeSuggestion === null && slot.activeAbort === null) {
      const wasSawRunning = slot.sawRunning
      slot.sawRunning = false
      startSuggestionFetch(sessionId, slot, nextEnv, {
        requireLiveCompletion: !wasSawRunning,
      })
    }
  }

  /**
   * Whether the gray ghost preview should currently render and accept Tab/click for the given environment.
   * @param {Record<string, any> | null} [liveEnv]
   * @returns {boolean}
   */
  function isPreviewVisible(liveEnv = currentEnv) {
    const env = liveEnv ?? currentEnv
    if (disposed || env === null || typeof env.sessionId !== 'string' || env.sessionId === '') return false
    const slot = slots.get(env.sessionId)
    if (!slot || slot.epochInvalidated || slot.activeSuggestion === null) return false
    if (!isSnapshotCleanForSuggestion(env)) return false
    if (env.popupOpen) return false
    if (typeof env.turnHint === 'number'
      && typeof slot.activeSuggestion.turn === 'number'
      && slot.activeSuggestion.turn !== env.turnHint) {
      return false
    }
    return true
  }

  /**
   * Current visible suggestion text, or null when hidden/absent.
   * @param {Record<string, any> | null} [liveEnv]
   * @returns {string | null}
   */
  function getVisibleSuggestion(liveEnv = currentEnv) {
    if (!isPreviewVisible(liveEnv)) return null
    const env = liveEnv ?? currentEnv
    return slots.get(env.sessionId)?.activeSuggestion?.text ?? null
  }

  /**
   * Accept the currently visible suggestion into the composer draft without submitting.
   * Shared by `Tab` keydown and direct `Tab` badge click/tap.
   *
   * @param {{
   *   acceptDraft: (text: string) => void,
   *   focusEditor?: () => void,
   *   liveEnv?: Record<string, any> | null,
   * }} context
   * @returns {boolean} true if accepted
   */
  function acceptSuggestion(context) {
    if (disposed || !context || typeof context.acceptDraft !== 'function') return false
    const env = context.liveEnv ?? currentEnv
    if (!isPreviewVisible(env)) return false
    const slot = slots.get(env.sessionId)
    if (!slot || slot.activeSuggestion === null) return false

    const acceptedText = slot.activeSuggestion.text
    context.acceptDraft(acceptedText)
    context.focusEditor?.()
    return true
  }

  /**
   * Arbitrate a bubble-phase `keydown` event on the composer card.
   * Only consumes `Tab` / `ArrowRight` (accept) when preview is visible,
   * the composer editor holds focus, and no prior handler/popup claimed the event.
   * `Escape` is intentionally left untouched for the host.
   *
   * @param {KeyboardEvent | Record<string, any>} event
   * @param {{
   *   isEditorFocused: boolean,
   *   acceptDraft: (text: string) => void,
   *   focusEditor?: () => void,
   *   liveEnv?: Record<string, any> | null,
   * }} context
   * @returns {boolean} true if consumed
   */
  function handleKeyDown(event, context) {
    if (disposed || !event || !context) return false
    if (event.defaultPrevented) return false
    if (event.isComposing || event.keyCode === 229) return false
    const env = context.liveEnv ?? currentEnv
    if (!isPreviewVisible(env)) return false
    if (!context.isEditorFocused) return false

    const noModifiers = !event.shiftKey && !event.ctrlKey && !event.metaKey && !event.altKey
    if (!noModifiers) return false

    const slot = slots.get(env.sessionId)
    if (!slot || slot.activeSuggestion === null) return false

    if (event.key === 'Tab' || event.key === 'ArrowRight') {
      const isArrow = event.key === 'ArrowRight'
      // ArrowRight only triggers when the composer is empty, so it never steals editing navigation.
      if (isArrow && (env.draft !== '' || !context.isEditorFocused)) return false

      event.preventDefault?.()
      event.stopPropagation?.()
      return acceptSuggestion(context)
    }

    return false
  }

  function dispose() {
    disposed = true
    for (const slot of slots.values()) {
      cancelSlotInflight(slot)
      slot.activeSuggestion = null
    }
    slots.clear()
    subscribers.clear()
    currentEnv = null
    activeSessionId = null
  }

  return {
    subscribe,
    sync,
    noteSessionRunning,
    isPreviewVisible,
    getVisibleSuggestion,
    acceptSuggestion,
    handleKeyDown,
    dispose,
  }
}
