import { existsSync, readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { createHenrikClient } from "./client"
import {
  HenrikMissingApiKeyError, HenrikNotFoundError, HenrikShapeChangedError, HenrikUpstreamDownError,
} from "./errors"

const fixturesDirectory = path.resolve(__dirname, "../../../tests/fixtures/henrikdev")
const hasFixtures = existsSync(fixturesDirectory)
const readFixture = (fileName: string) => readFileSync(path.join(fixturesDirectory, fileName), "utf8")

const jsonResponse = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(typeof body === "string" ? body : JSON.stringify(body), { status, headers })

function buildClient(handler: (requestIndex: number) => Response | Promise<Response>, apiKey: string | null = "test-key") {
  let currentTime = 1_000_000
  const sendTimes: number[] = []
  const client = createHenrikClient({
    apiKey: () => apiKey ?? undefined,
    now: () => currentTime,
    sleep: async (milliseconds) => { currentTime += milliseconds },
    fetchImpl: (async () => {
      sendTimes.push(currentTime)
      return handler(sendTimes.length - 1)
    }) as typeof fetch,
  })
  return { client, sendTimes, advance: (milliseconds: number) => { currentTime += milliseconds } }
}

const accountBody = { status: 200, data: { puuid: "p", region: "ap", name: "n", tag: "t" } }

describe.skipIf(!hasFixtures)("recorded fixtures (local tests/fixtures only)", () => {
  it("parses account, matches and MMR history", async () => {
    const bodies = ["account-v1.json", "matches-v4.json", "mmr-history-v2.json"].map(readFixture)
    const { client } = buildClient((requestIndex) => jsonResponse(bodies[requestIndex]))
    const account = await client.getAccount("natra", "subil")
    const matches = await client.getMatches(account.region, account.puuid)
    const mmrHistory = await client.getMmrHistory(account.region, account.puuid)
    expect(account.region).toBe("ap")
    expect(matches).toHaveLength(10)
    expect(mmrHistory.history.length).toBeGreaterThan(0)
  })
})

describe("throttle", () => {
  it("never sends more than 30 requests in any 60 s window", async () => {
    const { client, sendTimes } = buildClient(() => jsonResponse(accountBody))
    for (let requestCount = 0; requestCount < 100; requestCount++) await client.getAccount("n", "t")
    for (const windowStart of sendTimes) {
      const sentInWindow = sendTimes.filter((sendTime) => sendTime >= windowStart && sendTime < windowStart + 60_000)
      expect(sentInWindow.length).toBeLessThanOrEqual(30)
    }
  })

  it("waits for x-ratelimit-reset when remaining hits 0", async () => {
    const { client, sendTimes } = buildClient((requestIndex) =>
      jsonResponse(accountBody, 200, requestIndex === 0 ? { "x-ratelimit-remaining": "0", "x-ratelimit-reset": "20" } : {}))
    await client.getAccount("n", "t")
    await client.getAccount("n", "t")
    expect(sendTimes[1] - sendTimes[0]).toBeGreaterThanOrEqual(20_000)
  })

  it("waits and retries on 429", async () => {
    const { client, sendTimes } = buildClient((requestIndex) =>
      requestIndex === 0 ? jsonResponse({}, 429, { "x-ratelimit-reset": "15" }) : jsonResponse(accountBody))
    const account = await client.getAccount("n", "t")
    expect(account.puuid).toBe("p")
    expect(sendTimes).toHaveLength(2)
    expect(sendTimes[1] - sendTimes[0]).toBeGreaterThanOrEqual(15_000)
  })

  it("gives up as upstream-down when 429 persists", async () => {
    const { client } = buildClient(() => jsonResponse({}, 429, { "retry-after": "1" }))
    await expect(client.getAccount("n", "t")).rejects.toBeInstanceOf(HenrikUpstreamDownError)
  })
})

describe("typed errors", () => {
  it("missing key", async () => {
    const { client, sendTimes } = buildClient(() => jsonResponse(accountBody), null)
    await expect(client.getAccount("n", "t")).rejects.toBeInstanceOf(HenrikMissingApiKeyError)
    expect(sendTimes).toHaveLength(0)
  })

  it("rejected key (401)", async () => {
    const { client } = buildClient(() => jsonResponse({}, 401))
    await expect(client.getAccount("n", "t")).rejects.toBeInstanceOf(HenrikMissingApiKeyError)
  })

  it("not found", async () => {
    const { client } = buildClient(() => jsonResponse({}, 404))
    await expect(client.getAccount("n", "t")).rejects.toBeInstanceOf(HenrikNotFoundError)
  })

  it("upstream down on 5xx and on network failure", async () => {
    const serverError = buildClient(() => jsonResponse({}, 503))
    await expect(serverError.client.getAccount("n", "t")).rejects.toBeInstanceOf(HenrikUpstreamDownError)
    const networkFailure = buildClient(() => { throw new Error("ECONNRESET") })
    await expect(networkFailure.client.getAccount("n", "t")).rejects.toBeInstanceOf(HenrikUpstreamDownError)
  })

  it("shape changed reports the field path", async () => {
    const { client } = buildClient(() => jsonResponse({ status: 200, data: { ...accountBody.data, puuid: 5 } }))
    const error = await client.getAccount("n", "t").catch((caught: unknown) => caught)
    expect(error).toBeInstanceOf(HenrikShapeChangedError)
    expect((error as HenrikShapeChangedError).fieldPath).toBe("data.puuid")
  })
})

describe("base URL", () => {
  async function requestedUrl(baseUrlEnv: string | undefined) {
    const previous = process.env.HENRIKDEV_BASE_URL
    if (baseUrlEnv === undefined) delete process.env.HENRIKDEV_BASE_URL
    else process.env.HENRIKDEV_BASE_URL = baseUrlEnv
    try {
      let url = ""
      const client = createHenrikClient({
        apiKey: () => "test-key",
        fetchImpl: (async (input: string) => { url = input; return jsonResponse(accountBody) }) as unknown as typeof fetch,
      })
      await client.getAccount("n", "t")
      return url
    } finally {
      if (previous === undefined) delete process.env.HENRIKDEV_BASE_URL
      else process.env.HENRIKDEV_BASE_URL = previous
    }
  }

  it("defaults to the real API and is overridable by HENRIKDEV_BASE_URL", async () => {
    expect(await requestedUrl(undefined)).toBe("https://api.henrikdev.xyz/valorant/v1/account/n/t")
    expect(await requestedUrl("http://127.0.0.1:9")).toBe("http://127.0.0.1:9/valorant/v1/account/n/t")
  })
})
