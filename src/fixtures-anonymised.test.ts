import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

// Guards the owner decision that no real Riot ID or PUUID is committed: scripts/anonymise-fixtures.mjs fakes every player.
const fixturesDirectory = path.resolve(__dirname, "../tests/fixtures/henrikdev")

function collectIdentities(node: unknown, found: { puuid: string; name: string; tag: string }[] = []) {
  if (Array.isArray(node)) node.forEach((child) => collectIdentities(child, found))
  else if (node && typeof node === "object") {
    const record = node as Record<string, unknown>
    if (typeof record.puuid === "string" && typeof record.name === "string" && typeof record.tag === "string") found.push(record as { puuid: string; name: string; tag: string })
    Object.values(record).forEach((child) => collectIdentities(child, found))
  }
  return found
}

describe("committed Henrik fixtures are anonymised", () => {
  for (const fileName of ["account-v1.json", "matches-v4.json", "mmr-history-v2.json"]) {
    it(`${fileName} only holds fake Player<N>#<1000+N> identities`, () => {
      const identities = collectIdentities(JSON.parse(readFileSync(path.join(fixturesDirectory, fileName), "utf8")))
      expect(identities.length).toBeGreaterThan(0)
      const puuidByName = new Map<string, string>()
      for (const identity of identities) {
        const fakeNumber = /^Player(\d+)$/.exec(identity.name)?.[1]
        expect(fakeNumber, `real name left in ${fileName}`).toBeDefined()
        expect(identity.tag).toBe(String(1000 + Number(fakeNumber)))
        expect(puuidByName.get(identity.name) ?? identity.puuid).toBe(identity.puuid)
        puuidByName.set(identity.name, identity.puuid)
      }
    })
  }
})
