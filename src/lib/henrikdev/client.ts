import type { z } from "zod"
import {
  HenrikMissingApiKeyError, HenrikNotFoundError, HenrikShapeChangedError, HenrikUpstreamDownError,
} from "./errors"
import { accountSchema, matchesSchema, mmrHistorySchema } from "./schemas"

// Worker-only (ADR-3): enforced by the no-restricted-imports rule in eslint.config.mjs.
// The key is supplied per client at call time (one client per Squad API Key, ADR-007) and never leaves this module.

const DEFAULT_BASE_URL = "https://api.henrikdev.xyz"
// HENRIKDEV_BASE_URL points the worker at a local stub (e2e harness); unset in normal use.
const getBaseUrl = () => process.env.HENRIKDEV_BASE_URL?.trim() || DEFAULT_BASE_URL
const REQUESTS_PER_WINDOW = 30 // ratelimit-policy: per1min;q=30;w=60
const WINDOW_MS = 60_000
const MAX_RATE_LIMIT_RETRIES = 3

export interface HenrikClientOptions {
  apiKey?: () => string | undefined
  fetchImpl?: typeof fetch
  now?: () => number
  sleep?: (milliseconds: number) => Promise<void>
}

export function createHenrikClient(options: HenrikClientOptions = {}) {
  const getApiKey = options.apiKey ?? (() => undefined)
  const fetchImpl = options.fetchImpl ?? fetch
  const now = options.now ?? Date.now
  const sleep = options.sleep ?? ((milliseconds: number) => new Promise<void>((resolve) => setTimeout(resolve, milliseconds)))

  const sentTimestamps: number[] = []
  let blockedUntil = 0 // set from x-ratelimit-remaining/reset
  let queue: Promise<unknown> = Promise.resolve()

  // Waits until another request is allowed: under 30 sent in the last 60 s AND not header-blocked.
  async function waitForSlot() {
    for (;;) {
      const currentTime = now()
      while (sentTimestamps.length > 0 && currentTime - sentTimestamps[0] >= WINDOW_MS) sentTimestamps.shift()
      const windowWait = sentTimestamps.length >= REQUESTS_PER_WINDOW ? sentTimestamps[0] + WINDOW_MS - currentTime : 0
      const waitMilliseconds = Math.max(windowWait, blockedUntil - currentTime)
      if (waitMilliseconds <= 0) return
      await sleep(waitMilliseconds)
    }
  }

  function readHeaderNumber(headers: Headers, headerName: string) {
    const rawValue = headers.get(headerName)
    const headerValue = Number(rawValue)
    return rawValue !== null && Number.isFinite(headerValue) ? headerValue : null
  }

  function applyRateLimitHeaders(headers: Headers) {
    const remaining = readHeaderNumber(headers, "x-ratelimit-remaining")
    const resetSeconds = readHeaderNumber(headers, "x-ratelimit-reset")
    if (remaining !== null && remaining <= 0 && resetSeconds !== null) blockedUntil = now() + resetSeconds * 1000
  }

  async function request(path: string): Promise<unknown> {
    const apiKey = getApiKey()?.trim()
    if (!apiKey) throw new HenrikMissingApiKeyError()

    for (let attempt = 0; ; attempt++) {
      await waitForSlot()
      sentTimestamps.push(now())
      let response: Response
      try {
        response = await fetchImpl(`${getBaseUrl()}${path}`, { headers: { Authorization: apiKey } })
      } catch (error) {
        throw new HenrikUpstreamDownError(path, null, error instanceof Error ? error.message : String(error))
      }
      applyRateLimitHeaders(response.headers)

      if (response.status === 429) {
        if (attempt >= MAX_RATE_LIMIT_RETRIES) throw new HenrikUpstreamDownError(path, 429, "rate limited after retries")
        const waitSeconds = readHeaderNumber(response.headers, "retry-after") ?? readHeaderNumber(response.headers, "x-ratelimit-reset") ?? 60
        blockedUntil = Math.max(blockedUntil, now() + waitSeconds * 1000)
        continue
      }
      if (response.status === 401 || response.status === 403) throw new HenrikMissingApiKeyError(`HenrikDev rejected the API Key (HTTP ${response.status})`)
      if (response.status === 404) throw new HenrikNotFoundError(path)
      if (!response.ok) throw new HenrikUpstreamDownError(path, response.status, response.statusText)
      try {
        return await response.json()
      } catch {
        throw new HenrikUpstreamDownError(path, response.status, "response body is not JSON")
      }
    }
  }

  // Requests run one at a time so the throttle state stays consistent.
  function enqueue(path: string): Promise<unknown> {
    const result = queue.then(() => request(path))
    queue = result.catch(() => undefined)
    return result
  }

  async function fetchParsed<Schema extends z.ZodType>(endpoint: string, path: string, schema: Schema): Promise<z.infer<Schema>> {
    const body = await enqueue(path)
    const parsed = schema.safeParse(body)
    if (!parsed.success) {
      const issue = parsed.error.issues[0]
      throw new HenrikShapeChangedError(endpoint, issue.path.join("."), issue.message)
    }
    return parsed.data
  }

  const segment = encodeURIComponent
  return {
    /** Requests sent in the current 60 s window: the load the key pool balances on. */
    requestsInWindow: () => sentTimestamps.filter((sentAt) => now() - sentAt < WINDOW_MS).length,
    getAccount: async (name: string, tag: string) =>
      (await fetchParsed("account v1", `/valorant/v1/account/${segment(name)}/${segment(tag)}`, accountSchema)).data,
    getMatches: async (region: string, puuid: string, { size = 10, start = 0 } = {}) =>
      (await fetchParsed("matches v4", `/valorant/v4/by-puuid/matches/${segment(region)}/pc/${segment(puuid)}?size=${size}&start=${start}`, matchesSchema)).data,
    getMmrHistory: async (region: string, puuid: string) =>
      (await fetchParsed("mmr-history v2", `/valorant/v2/by-puuid/mmr-history/${segment(region)}/pc/${segment(puuid)}`, mmrHistorySchema)).data,
  }
}

export type HenrikClient = ReturnType<typeof createHenrikClient>
