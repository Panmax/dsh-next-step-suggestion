/**
 * Host-side suggestion coordinator and authenticated HTTP route handler.
 */

import { appendFile, mkdir } from 'node:fs/promises'
import os from 'node:os'
import { dirname, isAbsolute, join, resolve } from 'node:path'

import { extractTurnContext, parseSuggestionOutput, SUGGESTION_SYSTEM_PROMPT } from './context.js'

export const SUGGEST_ROUTE_PATH = '/api/next-step-suggestion/suggest'
export const CONFIG_ROUTE_PATH = '/api/next-step-suggestion/config'

const DEFAULT_MAX_INPUT_BYTES = 6000
// Reasoning tokens share `maxTokens` on thinking models; a 12 s deadline and 1024-token ceiling cut
// runaway reasoning that would otherwise block the composer for 20-30 s before yielding <= 120 chars.
const DEFAULT_MAX_OUTPUT_TOKENS = 1024
const DEFAULT_TIMEOUT_MS = 12000
const MAX_TIMEOUT_MS = 300_000
const MAX_SETTLED_ENTRIES = 200
const MAX_REQUEST_BODY_BYTES = 16 * 1024
const CATALOG_PROVIDER_TIMEOUT_MS = 3000
export const DEFAULT_DEBUG_LOG_FILENAME = 'next-step-suggestion.debug.jsonl'
const MAX_DEBUG_RAW_CHARS = 2000
const MAX_REASONING_EFFORT_LENGTH = 64
/** Raw model output that is just the `NONE` sentinel (optionally punctuated), not a filtered suggestion. */
const NONE_OUTPUT_RE = /^\s*none\b/iu

/**
 * Reasoning effort ids from least to greatest. DSH adapters declare efforts "from least to greatest",
 * but routing groups may declare a single expensive effort (e.g. only `max`), so the first declared
 * entry is not necessarily cheap. Unknown ids rank after these and keep declaration order.
 */
export const REASONING_EFFORT_ORDER = Object.freeze(['none', 'off', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'])

export const DEFAULT_HOST_CONFIG = Object.freeze({
  maxInputBytes: DEFAULT_MAX_INPUT_BYTES,
  maxOutputTokens: DEFAULT_MAX_OUTPUT_TOKENS,
  timeoutMs: DEFAULT_TIMEOUT_MS,
  reasoningEffort: null,
  debugLog: false,
})

const CONFIG_KEYS = new Set([
  'maxInputBytes',
  'maxOutputTokens',
  'timeoutMs',
  'provider',
  'model',
  'reasoningEffort',
  'debugLog',
])

/** Expand a leading `~` / `~/` against the OS home directory (mirrors dsh-home-paths). */
function expandHomePath(p) {
  if (p === '~') return os.homedir()
  if (p.startsWith('~/') || p.startsWith('~\\')) return join(os.homedir(), p.slice(2))
  return p
}

/** Resolve the DSH home root: explicit `$DSH_HOME`, else `~/.dsh`. */
function resolveDshHome() {
  const env = process.env.DSH_HOME
  if (typeof env === 'string' && env.trim() !== '') return resolve(expandHomePath(env.trim()))
  return join(os.homedir(), '.dsh')
}

/** Default debug log location: `<DSH home>/next-step-suggestion.debug.jsonl`. */
export function defaultDebugLogPath() {
  return join(resolveDshHome(), DEFAULT_DEBUG_LOG_FILENAME)
}

/**
 * Resolve a user-provided debug log path. `~` expands against the OS home; relative paths resolve
 * against the DSH home so the location does not depend on the server's working directory.
 * @param {string} raw
 */
export function resolveDebugLogPath(raw) {
  const expanded = expandHomePath(raw.trim())
  return isAbsolute(expanded) ? resolve(expanded) : join(resolveDshHome(), expanded)
}

function reasoningEffortRank(id) {
  const idx = REASONING_EFFORT_ORDER.indexOf(id)
  return idx === -1 ? REASONING_EFFORT_ORDER.length : idx
}

/**
 * Pick the reasoning effort for one suggestion call.
 * An explicitly configured effort wins when the model declares it (DSH rejects undeclared efforts before
 * provider I/O, so an unsupported value falls back instead of failing every call); otherwise the least
 * declared effort wins by `REASONING_EFFORT_ORDER` rank, then by declaration order.
 * @param {unknown} efforts - `modelInfo.reasoning.efforts` ({ id }[])
 * @param {string | null | undefined} explicit
 * @returns {string | undefined}
 */
export function selectReasoningEffort(efforts, explicit) {
  const ids = (Array.isArray(efforts) ? efforts : [])
    .map(e => (typeof e?.id === 'string' && e.id !== '' ? e.id : null))
    .filter(id => id !== null)
  if (ids.length === 0) return undefined
  if (explicit !== undefined && explicit !== null && ids.includes(explicit)) return explicit
  let best = ids[0]
  for (const id of ids) {
    if (reasoningEffortRank(id) < reasoningEffortRank(best)) best = id
  }
  return best
}

/**
 * Validate and resolve plugin configuration with explicit defaults and strict key whitelist.
 * @param {Record<string, unknown> | undefined} raw
 */
export function resolveHostConfig(raw = {}) {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('dsh-next-step-suggestion: config must be an object')
  }
  for (const key of Object.keys(raw)) {
    if (!CONFIG_KEYS.has(key)) {
      throw new Error(`dsh-next-step-suggestion: unknown config key "${key}"`)
    }
  }
  const maxInputBytes = raw.maxInputBytes ?? DEFAULT_MAX_INPUT_BYTES
  const maxOutputTokens = raw.maxOutputTokens ?? DEFAULT_MAX_OUTPUT_TOKENS
  const timeoutMs = raw.timeoutMs ?? DEFAULT_TIMEOUT_MS

  for (const [field, value] of [
    ['maxInputBytes', maxInputBytes],
    ['maxOutputTokens', maxOutputTokens],
    ['timeoutMs', timeoutMs],
  ]) {
    if (typeof value !== 'number' || !Number.isInteger(value) || value <= 0) {
      throw new Error(`dsh-next-step-suggestion: ${field} must be a positive integer`)
    }
  }
  if (timeoutMs > MAX_TIMEOUT_MS) {
    throw new Error(`dsh-next-step-suggestion: timeoutMs must not exceed ${MAX_TIMEOUT_MS}`)
  }

  const hasProvider = raw.provider !== undefined
  const hasModel = raw.model !== undefined
  if (hasProvider !== hasModel) {
    throw new Error('dsh-next-step-suggestion: provider and model must be configured together')
  }
  if (hasProvider && (typeof raw.provider !== 'string' || raw.provider.trim() === '' || typeof raw.model !== 'string' || raw.model.trim() === '')) {
    throw new Error('dsh-next-step-suggestion: provider and model must be non-empty strings')
  }

  // Optional explicit reasoning effort; must be a single whitespace-free token (validated against the
  // model's declared efforts at call time, so it survives model switches without breaking suggestions).
  const rawEffort = raw.reasoningEffort
  if (rawEffort !== undefined && rawEffort !== null && typeof rawEffort !== 'string') {
    throw new Error('dsh-next-step-suggestion: reasoningEffort must be a string')
  }
  const reasoningEffort = typeof rawEffort === 'string' ? rawEffort.trim() : ''
  if (reasoningEffort.length > MAX_REASONING_EFFORT_LENGTH || /\s/u.test(reasoningEffort)) {
    throw new Error('dsh-next-step-suggestion: reasoningEffort must be a single token without whitespace')
  }

  // Optional local JSONL debug log: `true` uses the default path under the DSH home, a string is a file path.
  const rawDebugLog = raw.debugLog
  let debugLog = null
  if (rawDebugLog !== undefined && rawDebugLog !== null && rawDebugLog !== false) {
    if (rawDebugLog === true) {
      debugLog = defaultDebugLogPath()
    } else if (typeof rawDebugLog === 'string' && rawDebugLog.trim() !== '') {
      debugLog = resolveDebugLogPath(rawDebugLog)
    } else {
      throw new Error('dsh-next-step-suggestion: debugLog must be a boolean or a non-empty file path')
    }
  }

  return Object.freeze({
    maxInputBytes,
    maxOutputTokens,
    timeoutMs,
    reasoningEffort: reasoningEffort === '' ? null : reasoningEffort,
    debugLog,
    ...(hasProvider ? { provider: raw.provider.trim(), model: raw.model.trim() } : {}),
  })
}

/**
 * Zero-dependency Standard Schema v1 validator for Cordis Loader & ConfigEditor.
 */
export const HostConfigSchema = Object.freeze({
  '~standard': Object.freeze({
    version: 1,
    vendor: 'dsh-next-step-suggestion',
    validate(input) {
      try {
        return { value: resolveHostConfig(input) }
      } catch (err) {
        return { issues: [{ message: err instanceof Error ? err.message : String(err) }] }
      }
    },
  }),
})

/**
 * Resolve optional or injected service from Cordis context.
 * @param {any} ctx
 * @param {string} key
 */
function getService(ctx, key) {
  if (ctx && typeof ctx.get === 'function') {
    const found = ctx.get(key)
    if (found !== undefined) return found
  }
  return ctx?.[key]
}

/**
 * Resolve the model route for one background suggestion call.
 * @param {any} ctx
 * @param {any} agent
 * @param {ReturnType<typeof resolveHostConfig>} config
 * @returns {{ provider: string, model: string } | null}
 */
export function resolveModelRoute(ctx, agent, config) {
  if (config.provider !== undefined && config.model !== undefined) {
    return { provider: config.provider, model: config.model }
  }
  const agentChoice = agent?.model?.current?.()
  if (agentChoice && typeof agentChoice.provider === 'string' && agentChoice.provider.length > 0
    && typeof agentChoice.model === 'string' && agentChoice.model.length > 0) {
    return { provider: agentChoice.provider, model: agentChoice.model }
  }
  const headerConfig = agent?.session?.requestHeader?.()?.config
  if (headerConfig && typeof headerConfig.provider === 'string' && headerConfig.provider.length > 0
    && typeof headerConfig.model === 'string' && headerConfig.model.length > 0) {
    return { provider: headerConfig.provider, model: headerConfig.model }
  }
  const defaultModel = getService(ctx, 'agentDefaultModel')?.currentSelection?.()
  if (defaultModel && typeof defaultModel.provider === 'string' && defaultModel.provider.length > 0
    && typeof defaultModel.model === 'string' && defaultModel.model.length > 0) {
    return { provider: defaultModel.provider, model: defaultModel.model }
  }
  return null
}

function isDescendantOfSession(agentsSvc, candidateAgent, targetSessionId) {
  if (!candidateAgent || !candidateAgent.session) return false
  const visited = new Set([candidateAgent.id])
  let header = candidateAgent.session.header
  while (header?.origin === 'subagent' && typeof header.parentSession === 'string' && !visited.has(header.parentSession)) {
    const parentId = header.parentSession
    if (parentId === targetSessionId) return true
    visited.add(parentId)
    const parentAgent = agentsSvc?.get?.(parentId)
    if (!parentAgent?.session) break
    header = parentAgent.session.header
  }
  return false
}

function hasRunningDescendantSubagent(ctx, sessionId) {
  const agentsSvc = getService(ctx, 'agents')
  const allAgents = typeof agentsSvc?.list === 'function' ? agentsSvc.list() : null
  if (!Array.isArray(allAgents)) return false
  return allAgents.some(
    candidate => candidate && candidate.id !== sessionId && candidate.status === 'running'
      && isDescendantOfSession(agentsSvc, candidate, sessionId),
  )
}

/** Epoch ms of the latest `turn/start`, if the snapshot carries timestamps. */
function latestTurnStartedAt(events) {
  if (!Array.isArray(events)) return undefined
  for (let i = events.length - 1; i >= 0; i--) {
    const ev = events[i]
    if (ev?.type === 'turn/start' && typeof ev.time === 'number' && Number.isFinite(ev.time)) {
      return ev.time
    }
  }
  return undefined
}

/**
 * A job started before the latest turn is a long-lived daemon (watch loop, dev server), not work
 * the current turn is waiting on. Only jobs spawned during the latest turn should suppress
 * suggestions; otherwise one permanent background job disables the feature for the whole session.
 */
function hasRunningSessionJob(ctx, sessionId, turnStartedAt) {
  const jobsSvc = getService(ctx, 'jobs')
  if (typeof jobsSvc?.list !== 'function') return false
  const jobs = jobsSvc.list(sessionId)
  return Array.isArray(jobs) && jobs.some(job => {
    if (!job || (job.status !== 'running' && job.status !== 'stopping')) return false
    if (typeof turnStartedAt !== 'number') return true
    // Missing startedAt is treated conservatively as current-turn work.
    return typeof job.startedAt !== 'number' || job.startedAt >= turnStartedAt
  })
}

/**
 * Check whether an agent is currently idle in a foreground-eligible session with no queued input
 * and no active background subagents, background jobs, or armed goal continuations.
 * @param {any} ctx
 * @param {any} agent
 * @param {readonly Record<string, any>[] | undefined} [events] - Session snapshot, when already read.
 * @returns {{ ok: true } | { ok: false, reason: string }}
 */
function checkAgentIdle(ctx, agent, events) {
  if (!agent || !agent.session) return { ok: false, reason: 'agent-not-found' }
  if (agent.session.header?.origin === 'subagent') return { ok: false, reason: 'subagent' }
  if (agent.status !== 'idle') return { ok: false, reason: 'agent-running' }
  if ((agent.inbox?.nextTurn?.length ?? 0) > 0 || (agent.inbox?.nextStep?.length ?? 0) > 0) {
    return { ok: false, reason: 'inbox-pending' }
  }
  if (hasRunningDescendantSubagent(ctx, agent.id)) {
    return { ok: false, reason: 'subagent-running' }
  }
  let turnStartedAt = latestTurnStartedAt(events)
  if (turnStartedAt === undefined && events === undefined) {
    try {
      turnStartedAt = latestTurnStartedAt(agent.session.snapshotEvents())
    } catch {
      // Fall through to the conservative "any running job" gate when the snapshot is unreadable.
    }
  }
  if (hasRunningSessionJob(ctx, agent.id, turnStartedAt)) {
    return { ok: false, reason: 'background-job-running' }
  }
  try {
    // DSH 0.3.x renamed the optional goal service to `goals` and returns GoalView with
    // `phase` at the top level; keep the pre-0.3 shape working for older runtimes.
    const goalView = (getService(ctx, 'goals') ?? getService(ctx, 'goal'))?.get?.(agent)
    const goalPhase = goalView?.phase ?? goalView?.goal?.phase
    if (goalPhase === 'active' && goalView?.activation === 'armed') {
      return { ok: false, reason: 'goal-active' }
    }
  } catch {
    // Ignore optional goal service lookup errors on mock agents.
  }
  return { ok: true }
}

/**
 * Best-effort append-only JSONL sink for the optional debug log. Writes are serialized so concurrent
 * sessions never interleave partial lines; I/O errors are swallowed (debugging must never break the
 * composer) but counted for `stats()`.
 * @param {string} filePath
 */
function createDebugLogSink(filePath) {
  let chain = Promise.resolve()
  let ensuredDir = false
  let writeErrors = 0
  return {
    filePath,
    get writeErrors() {
      return writeErrors
    },
    /** @param {Record<string, unknown>} entry */
    write(entry) {
      const line = `${JSON.stringify(entry)}\n`
      chain = chain
        .then(async () => {
          if (!ensuredDir) {
            await mkdir(dirname(filePath), { recursive: true })
            ensuredDir = true
          }
          await appendFile(filePath, line, 'utf8')
        })
        .catch(() => {
          writeErrors += 1
        })
      return chain
    },
  }
}

function describeError(err) {
  const message = err instanceof Error ? err.message : String(err ?? '')
  return message.slice(0, 300)
}

/**
 * Execute a single tool-free, non-logged LLM stream for suggestion text.
 * @param {any} llm
 * @param {{ provider: string, model: string }} route
 * @param {string} promptInput
 * @param {ReturnType<typeof resolveHostConfig>} config
 * @param {AbortSignal} signal
 * @param {Record<string, any>} details - Mutated with per-call diagnostics for the debug log.
 * @returns {Promise<{ suggestion: string | null, reason: string | null }>}
 */
async function runSuggestionLlmCall(llm, route, promptInput, config, signal, details) {
  signal.throwIfAborted()

  const prepared = typeof llm.prepareCall === 'function'
    ? await llm.prepareCall(
        {
          provider: route.provider,
          model: route.model,
          maxTokens: config.maxOutputTokens,
        },
        signal,
        (controls, modelInfo) => {
          const picked = selectReasoningEffort(modelInfo?.reasoning?.efforts, config.reasoningEffort)
          details.effort = picked ?? null
          details.effortFallback = config.reasoningEffort !== null && picked !== config.reasoningEffort
          return picked === undefined ? controls : { ...controls, reasoningEffort: picked }
        },
      )
    : (() => {
        // Adapters without prepareCall expose no model metadata: honour an explicit effort verbatim.
        details.effort = config.reasoningEffort
        return {
          config: {
            provider: route.provider,
            model: route.model,
            maxTokens: config.maxOutputTokens,
            ...(config.reasoningEffort !== null ? { reasoningEffort: config.reasoningEffort } : {}),
          },
          stream: options => llm.stream(options),
        }
      })()

  signal.throwIfAborted()

  const options = Object.freeze({
    ...prepared.config,
    system: SUGGESTION_SYSTEM_PROMPT,
    messages: [
      {
        role: 'user',
        content: [{ type: 'text', text: promptInput }],
      },
    ],
    signal,
  })

  const deltaByBlock = new Map()
  const blockEndTexts = []
  let finishKind = 'stop'

  for await (const chunk of prepared.stream(options)) {
    signal.throwIfAborted()
    if (!chunk || typeof chunk !== 'object') continue
    switch (chunk.type) {
      case 'block-start':
        if (chunk.blockType === 'tool-call') return { suggestion: null, reason: 'tool-call' }
        break
      case 'tool-call-delta':
        return { suggestion: null, reason: 'tool-call' }
      case 'text-delta':
        if (typeof chunk.text === 'string') {
          const idx = typeof chunk.index === 'number' ? chunk.index : 0
          deltaByBlock.set(idx, (deltaByBlock.get(idx) ?? '') + chunk.text)
        }
        break
      case 'block-end':
        if (chunk.block?.type === 'tool-call') return { suggestion: null, reason: 'tool-call' }
        if (chunk.block?.type === 'text' && typeof chunk.block.text === 'string') {
          blockEndTexts.push(chunk.block.text)
        }
        break
      case 'finish':
        finishKind = chunk.reason?.kind ?? 'error'
        break
      default:
        break
    }
  }

  details.finish = finishKind
  if (finishKind !== 'stop') return { suggestion: null, reason: `finish-${finishKind}` }

  const assembled = deltaByBlock.size > 0
    ? [...deltaByBlock.entries()].sort((a, b) => a[0] - b[0]).map(([, text]) => text).join('')
    : blockEndTexts.join('')

  const suggestion = parseSuggestionOutput(assembled)
  if (suggestion === null) {
    // Keep the rejected raw output (clipped) so filter false-positives can be told apart from `NONE`.
    details.raw = assembled.slice(0, MAX_DEBUG_RAW_CHARS)
    return { suggestion: null, reason: NONE_OUTPUT_RE.test(assembled) ? 'none' : 'rejected-output' }
  }
  return { suggestion, reason: null }
}

/**
 * Create the stateful Host suggestion service with per-(sessionId, turn) single-flight & idempotency guarantees.
 * @param {any} ctx
 * @param {Record<string, unknown> | undefined} rawConfig
 */
export function createSuggestionCoordinator(ctx, rawConfig = {}) {
  let config = resolveHostConfig(rawConfig)
  /** @type {ReturnType<typeof createDebugLogSink> | null} */
  let debugLog = config.debugLog !== null ? createDebugLogSink(config.debugLog) : null
  /** @type {Map<string, { sessionId: string, turn: number, suggestion: string | null }>} */
  const settled = new Map()
  /** @type {Map<string, { sessionId: string, turn: number, abortController: AbortController, invalidated: boolean, timedOut: boolean, promise: Promise<{ status: string, turn: number | null, suggestion: string | null, reason?: string }> }>} */
  const inflight = new Map()
  /** @type {Map<string, number>} Latest turn observed completing live per session (enables background-turn backfill without firing on cold historical sessions). */
  const liveCompletedTurns = new Map()
  let disposed = false

  function recordSettled(key, entry) {
    if (settled.has(key)) settled.delete(key)
    settled.set(key, entry)
    while (settled.size > MAX_SETTLED_ENTRIES) {
      const oldest = settled.keys().next().value
      if (oldest === undefined) break
      settled.delete(oldest)
    }
  }

  function markLiveTurnCompleted(sessionId, turn) {
    if (disposed || typeof sessionId !== 'string' || typeof turn !== 'number') return
    if (liveCompletedTurns.has(sessionId)) liveCompletedTurns.delete(sessionId)
    liveCompletedTurns.set(sessionId, turn)
    while (liveCompletedTurns.size > MAX_SETTLED_ENTRIES) {
      const oldest = liveCompletedTurns.keys().next().value
      if (oldest === undefined) break
      liveCompletedTurns.delete(oldest)
    }
  }

  function clearLiveTurnCompleted(sessionId) {
    liveCompletedTurns.delete(sessionId)
  }

  function abortSessionInflight(sessionId) {
    clearLiveTurnCompleted(sessionId)
    for (const [key, active] of inflight.entries()) {
      if (active.sessionId === sessionId) {
        active.invalidated = true
        active.abortController.abort(new Error('SESSION_INVALIDATED'))
        inflight.delete(key)
      }
    }
  }

  function purgeSession(sessionId) {
    abortSessionInflight(sessionId)
    clearLiveTurnCompleted(sessionId)
    for (const [key, entry] of settled.entries()) {
      if (entry.sessionId === sessionId) settled.delete(key)
    }
  }

  function dispose() {
    disposed = true
    for (const active of inflight.values()) {
      active.invalidated = true
      active.abortController.abort(new Error('PLUGIN_DISPOSED'))
    }
    inflight.clear()
    settled.clear()
    liveCompletedTurns.clear()
  }

  /**
   * Request or retrieve the single suggestion for a session's latest completed turn.
   * @param {string} sessionId
   * @param {number | undefined} expectedTurn
   * @param {{ requireLiveCompletion?: boolean }} [options]
   */
  async function suggest(sessionId, expectedTurn, options = {}) {
    const startedAt = Date.now()
    /** Per-request diagnostics for the optional debug log (never part of the HTTP outcome). */
    const details = {}
    const outcome = await suggestInner(sessionId, expectedTurn, options, details)
    if (debugLog !== null && typeof sessionId === 'string' && sessionId.trim() !== '') {
      await debugLog.write({
        event: 'suggest',
        t: new Date(startedAt).toISOString(), // request start, same semantics as the gateway ledger
        sessionId,
        turn: outcome.turn ?? null,
        status: outcome.status,
        reason: outcome.reason ?? details.reason ?? null,
        ms: Date.now() - startedAt,
        llmCall: details.llmCall === true,
        ...(details.route !== undefined ? { route: details.route } : {}),
        ...(details.effort !== undefined ? { effort: details.effort } : {}),
        ...(details.effortFallback === true ? { effortFallback: true } : {}),
        ...(details.promptBytes !== undefined ? { promptBytes: details.promptBytes } : {}),
        ...(details.finish !== undefined ? { finish: details.finish } : {}),
        ...(details.error !== undefined ? { error: details.error } : {}),
        ...(details.raw !== undefined ? { raw: details.raw } : {}),
        ...(outcome.suggestion !== null ? { suggestion: outcome.suggestion } : {}),
      })
    }
    return outcome
  }

  async function suggestInner(sessionId, expectedTurn, options, details) {
    if (disposed || typeof sessionId !== 'string' || sessionId.trim() === '') {
      return { status: 'ineligible', turn: null, suggestion: null, reason: 'invalid-session' }
    }

    const agents = getService(ctx, 'agents')
    const agent = agents?.get?.(sessionId)
    if (!agent || !agent.session) {
      return { status: 'ineligible', turn: null, suggestion: null, reason: 'agent-not-found' }
    }

    let events
    try {
      events = agent.session.snapshotEvents()
    } catch {
      return { status: 'ineligible', turn: null, suggestion: null, reason: 'unreadable-session' }
    }

    const idleCheck = checkAgentIdle(ctx, agent, events)
    if (!idleCheck.ok) {
      return { status: 'ineligible', turn: null, suggestion: null, reason: idleCheck.reason }
    }

    const extracted = extractTurnContext(events, config.maxInputBytes)
    if (!extracted.eligible) {
      return { status: 'ineligible', turn: extracted.turn, suggestion: null, reason: extracted.reason }
    }

    const { turn, promptInput } = extracted
    if (expectedTurn !== undefined && expectedTurn !== null && expectedTurn !== turn) {
      return { status: 'stale', turn, suggestion: null, reason: 'turn-mismatch' }
    }

    const cacheKey = `${sessionId}:${String(turn)}`
    const cached = settled.get(cacheKey)
    if (cached !== undefined) {
      return {
        status: cached.suggestion !== null ? 'ready' : 'none',
        turn,
        suggestion: cached.suggestion,
      }
    }

    const runningCall = inflight.get(cacheKey)
    if (runningCall !== undefined) {
      return await runningCall.promise
    }

    if (options.requireLiveCompletion === true && liveCompletedTurns.get(sessionId) !== turn) {
      return { status: 'ineligible', turn, suggestion: null, reason: 'historical-turn' }
    }

    const llm = getService(ctx, 'llm')
    const route = resolveModelRoute(ctx, agent, config)
    if (!llm || route === null) {
      recordSettled(cacheKey, { sessionId, turn, suggestion: null })
      return { status: 'none', turn, suggestion: null, reason: 'no-llm-route' }
    }

    const abortController = new AbortController()
    /** @type {{ sessionId: string, turn: number, abortController: AbortController, invalidated: boolean, timedOut: boolean, promise: any }} */
    const record = {
      sessionId,
      turn,
      abortController,
      invalidated: false,
      timedOut: false,
      promise: null,
    }
    details.llmCall = true
    details.route = `${route.provider}/${route.model}`
    details.promptBytes = Buffer.byteLength(promptInput, 'utf8')

    const timer = setTimeout(() => {
      record.timedOut = true
      abortController.abort(new Error('SUGGESTION_TIMEOUT'))
    }, config.timeoutMs)
    timer.unref?.()

    record.promise = (async () => {
      let result = { suggestion: null, reason: 'error' }
      try {
        result = await runSuggestionLlmCall(llm, route, promptInput, config, abortController.signal, details)
      } catch (err) {
        // Swallows LLM timeout, abort, or provider failure: suggestion generation must never fail the composer.
        result = {
          suggestion: null,
          reason: record.timedOut ? 'timeout' : (record.invalidated ? 'aborted' : 'error'),
        }
        details.error = describeError(err)
      } finally {
        clearTimeout(timer)
        if (inflight.get(cacheKey) === record) {
          inflight.delete(cacheKey)
        }
      }
      const suggestion = result.suggestion
      details.reason = result.reason

      if (disposed || record.invalidated) {
        return { status: 'stale', turn, suggestion: null, reason: 'invalidated' }
      }

      // Re-verify session and turn state after async LLM completion.
      const currentAgent = getService(ctx, 'agents')?.get?.(sessionId)
      if (!currentAgent?.session) {
        return { status: 'stale', turn, suggestion: null, reason: 'session-advanced' }
      }
      let latestEvents
      try {
        latestEvents = currentAgent.session.snapshotEvents()
      } catch {
        return { status: 'stale', turn, suggestion: null, reason: 'session-closed' }
      }
      if (!checkAgentIdle(ctx, currentAgent, latestEvents).ok) {
        return { status: 'stale', turn, suggestion: null, reason: 'session-advanced' }
      }
      const latestCheck = extractTurnContext(latestEvents, config.maxInputBytes)
      if (!latestCheck.eligible || latestCheck.turn !== turn) {
        return { status: 'stale', turn: latestCheck.turn, suggestion: null, reason: 'turn-advanced' }
      }

      recordSettled(cacheKey, { sessionId, turn, suggestion })
      return {
        status: suggestion !== null ? 'ready' : 'none',
        turn,
        suggestion,
      }
    })()

    inflight.set(cacheKey, record)
    return await record.promise
  }

  async function updateConfig(nextConfig) {
    const resolved = resolveHostConfig(nextConfig)
    const previousLogPath = config.debugLog
    const sinkBefore = debugLog
    config = resolved
    settled.clear()
    if (resolved.debugLog !== previousLogPath) {
      debugLog = resolved.debugLog !== null ? createDebugLogSink(resolved.debugLog) : null
    }
    const event = { event: 'config', t: new Date().toISOString(), config: serializeResolvedConfig(resolved) }
    if (resolved.debugLog === previousLogPath) {
      if (debugLog !== null) await debugLog.write(event)
    } else {
      // Route the transition line to the sink that is still active after the switch, so disabling
      // logging leaves a final marker in the outgoing file and enabling it starts the new one.
      const target = debugLog ?? sinkBefore
      if (target !== null) await target.write({ ...event, debugLogPath: resolved.debugLog ?? null })
    }
    return resolved
  }

  return {
    get config() {
      return config
    },
    /** Absolute path of the active debug log, or null when logging is disabled. */
    get debugLogPath() {
      return config.debugLog
    },
    updateConfig,
    suggest,
    markLiveTurnCompleted,
    clearLiveTurnCompleted,
    abortSessionInflight,
    purgeSession,
    dispose,
    /** Read-only inspection counts for tests. */
    stats: () => ({
      settled: settled.size,
      inflight: inflight.size,
      liveCompleted: liveCompletedTurns.size,
      disposed,
      debugLogErrors: debugLog?.writeErrors ?? 0,
    }),
  }
}

function sendJson(res, status, payload) {
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.end(JSON.stringify(payload))
}

async function readBoundedJsonBody(req) {
  const chunks = []
  let total = 0
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    total += buf.byteLength
    if (total > MAX_REQUEST_BODY_BYTES) {
      req.resume?.()
      return { error: 'payload-too-large', status: 413 }
    }
    chunks.push(buf)
  }
  const raw = Buffer.concat(chunks, total).toString('utf8')
  try {
    const parsed = JSON.parse(raw)
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { error: 'invalid-json-object', status: 400 }
    }
    return { value: parsed }
  } catch {
    // Swallows JSON.parse syntax errors on untrusted HTTP request body.
    return { error: 'malformed-json', status: 400 }
  }
}

/**
 * Create the HTTP route handler registered on `ctx.webServer`.
 * @param {any} ctx
 * @param {ReturnType<typeof createSuggestionCoordinator>} coordinator
 */
export function createSuggestRouteHandler(ctx, coordinator) {
  return async function handleSuggestRequest(req, res) {
    const connection = getService(ctx, 'connection')
    if (connection && typeof connection.requestRejection === 'function') {
      const rejection = connection.requestRejection(req)
      if (rejection !== undefined) {
        sendJson(res, rejection, { code: 'unauthorized', message: 'request rejected' })
        return
      }
    }

    if (req.method !== 'POST') {
      res.statusCode = 405
      res.setHeader('allow', 'POST')
      res.end()
      return
    }

    const mediaType = String(req.headers?.['content-type'] ?? '').split(';', 1)[0]?.trim().toLowerCase()
    if (mediaType !== 'application/json') {
      sendJson(res, 415, { code: 'unsupported-media-type', message: 'content-type must be application/json' })
      return
    }

    let bodyResult
    try {
      bodyResult = await readBoundedJsonBody(req)
    } catch {
      // Swallows mid-stream client disconnect errors.
      sendJson(res, 400, { code: 'bad-request', message: 'unreadable request body' })
      return
    }

    if ('error' in bodyResult) {
      sendJson(res, bodyResult.status, { code: bodyResult.error })
      return
    }

    const { sessionId, expectedTurn, requireLiveCompletion } = bodyResult.value
    if (typeof sessionId !== 'string' || sessionId.trim() === '') {
      sendJson(res, 400, { code: 'bad-request', message: 'sessionId must be a non-empty string' })
      return
    }
    if (expectedTurn !== undefined && expectedTurn !== null
      && (typeof expectedTurn !== 'number' || !Number.isInteger(expectedTurn) || expectedTurn < 0)) {
      sendJson(res, 400, { code: 'bad-request', message: 'expectedTurn must be a non-negative integer when provided' })
      return
    }

    const outcome = await coordinator.suggest(sessionId, expectedTurn ?? undefined, {
      requireLiveCompletion: requireLiveCompletion === true,
    })
    sendJson(res, 200, outcome)
  }
}

async function listModelsWithTimeout(llm, providerId) {
  if (typeof llm?.listModels !== 'function') return []
  let timer = null
  try {
    const models = await Promise.race([
      Promise.resolve(llm.listModels(providerId)),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('CATALOG_TIMEOUT')), CATALOG_PROVIDER_TIMEOUT_MS)
        timer.unref?.()
      }),
    ])
    if (!Array.isArray(models)) return []
    return models
      .filter(m => m && typeof m.id === 'string' && m.id.trim() !== '')
      .map(m => ({
        id: m.id,
        name: typeof m.name === 'string' && m.name.trim() !== '' ? m.name : m.id,
      }))
  } catch {
    return []
  } finally {
    if (timer !== null) clearTimeout(timer)
  }
}

async function listProviderCatalog(ctx) {
  const llm = getService(ctx, 'llm')
  const rawProviders = typeof llm?.listProviders === 'function' ? llm.listProviders() : []
  if (!Array.isArray(rawProviders) || rawProviders.length === 0) return []

  const validProviders = rawProviders.filter(
    p => p && typeof p.id === 'string' && p.id.trim() !== '',
  )
  return await Promise.all(
    validProviders.map(async (p) => {
      const models = await listModelsWithTimeout(llm, p.id)
      return {
        id: p.id,
        name: typeof p.name === 'string' && p.name.trim() !== '' ? p.name : p.id,
        models,
      }
    }),
  )
}

function serializeResolvedConfig(resolved) {
  return {
    maxInputBytes: resolved.maxInputBytes,
    maxOutputTokens: resolved.maxOutputTokens,
    timeoutMs: resolved.timeoutMs,
    provider: resolved.provider ?? null,
    model: resolved.model ?? null,
    reasoningEffort: resolved.reasoningEffort ?? null,
    debugLog: resolved.debugLog ?? null,
  }
}

/**
 * Create the authenticated `GET` / `POST` configuration & model-catalog route handler
 * registered on `ctx.webServer` at `/api/next-step-suggestion/config`.
 *
 * @param {any} ctx
 * @param {ReturnType<typeof createSuggestionCoordinator>} coordinator
 */
export function createConfigRouteHandler(ctx, coordinator) {
  return async function handleConfigRequest(req, res) {
    const connection = getService(ctx, 'connection')
    if (connection && typeof connection.requestRejection === 'function') {
      const rejection = connection.requestRejection(req)
      if (rejection !== undefined) {
        sendJson(res, rejection, { code: 'unauthorized', message: 'request rejected' })
        return
      }
    }

    if (req.method === 'GET') {
      const entry = ctx?.fiber?.entry
      const editor = getService(ctx, 'configEditor')
      const editable = Boolean(
        entry !== undefined
        && typeof editor?.edit === 'function'
        && (typeof editor.entries !== 'function' || editor.entries().includes(entry)),
      )
      const providers = await listProviderCatalog(ctx)
      const defaultSelection = getService(ctx, 'agentDefaultModel')?.currentSelection?.()
      const defaultRoute = defaultSelection
        && typeof defaultSelection.provider === 'string' && defaultSelection.provider.length > 0
        && typeof defaultSelection.model === 'string' && defaultSelection.model.length > 0
        ? { provider: defaultSelection.provider, model: defaultSelection.model }
        : null

      sendJson(res, 200, {
        config: serializeResolvedConfig(coordinator.config),
        defaults: DEFAULT_HOST_CONFIG,
        maxTimeoutMs: MAX_TIMEOUT_MS,
        debugLogDefaultPath: defaultDebugLogPath(),
        editable,
        providers,
        defaultRoute,
      })
      return
    }

    if (req.method !== 'POST') {
      res.statusCode = 405
      res.setHeader('allow', 'GET, POST')
      res.end()
      return
    }

    const mediaType = String(req.headers?.['content-type'] ?? '').split(';', 1)[0]?.trim().toLowerCase()
    if (mediaType !== 'application/json') {
      sendJson(res, 415, { code: 'unsupported-media-type', message: 'content-type must be application/json' })
      return
    }

    let bodyResult
    try {
      bodyResult = await readBoundedJsonBody(req)
    } catch {
      sendJson(res, 400, { code: 'bad-request', message: 'unreadable request body' })
      return
    }

    if ('error' in bodyResult) {
      sendJson(res, bodyResult.status, { code: bodyResult.error })
      return
    }

    const rawBody = bodyResult.value
    const candidate = {}
    for (const [k, v] of Object.entries(rawBody)) {
      // `null` clears optional keys (route, effort, debug log) so the UI can reset without sending defaults.
      if ((k === 'provider' || k === 'model' || k === 'reasoningEffort') && v === null) continue
      candidate[k] = v
    }

    let resolved
    try {
      resolved = resolveHostConfig(candidate)
    } catch (err) {
      sendJson(res, 400, {
        code: 'invalid-config',
        message: err instanceof Error ? err.message : String(err),
      })
      return
    }

    const entry = ctx?.fiber?.entry
    const editor = getService(ctx, 'configEditor')
    if (entry === undefined || typeof editor?.edit !== 'function') {
      sendJson(res, 409, {
        code: 'config-editor-unavailable',
        message: 'Configuration cannot be saved in this profile',
      })
      return
    }

    // Persist optional keys only when set, preserving the user's spelling (`true` / `~/...`) rather than the resolved path.
    const persistedRaw = {
      maxInputBytes: resolved.maxInputBytes,
      maxOutputTokens: resolved.maxOutputTokens,
      timeoutMs: resolved.timeoutMs,
      ...(resolved.provider !== undefined && resolved.model !== undefined
        ? { provider: resolved.provider, model: resolved.model }
        : {}),
      ...(resolved.reasoningEffort !== null ? { reasoningEffort: resolved.reasoningEffort } : {}),
      ...(resolved.debugLog !== null
        ? { debugLog: typeof rawBody.debugLog === 'string' ? rawBody.debugLog.trim() : true }
        : {}),
    }

    try {
      await editor.edit(entry, () => ({ ...persistedRaw }))
    } catch (err) {
      sendJson(res, 409, {
        code: 'save-rejected',
        message: err instanceof Error ? err.message : String(err),
      })
      return
    }

    await coordinator.updateConfig(persistedRaw)
    sendJson(res, 200, {
      ok: true,
      config: serializeResolvedConfig(resolved),
    })
  }
}
