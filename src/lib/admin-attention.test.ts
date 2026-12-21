import { describe, expect, it } from "vitest"
import { findNeedsAttention, type AttentionSquad } from "./admin-attention"

const healthySquad = (id: number): AttentionSquad => ({ id, name: `Squad ${id}`, keyStatus: "valid" })

describe("findNeedsAttention", () => {
  it("flags nothing for valid keys and no failures", () => {
    const attention = findNeedsAttention([healthySquad(1)], [])
    expect(attention.reasonsBySquadId.size).toBe(0)
    expect(attention.isSquadsTabFlagged).toBe(false)
    expect(attention.isHealthTabFlagged).toBe(false)
  })
  it("flags an invalid key", () => {
    const attention = findNeedsAttention([{ id: 1, name: "A", keyStatus: "invalid" }], [])
    expect(attention.reasonsBySquadId.get(1)).toEqual(["API Key invalid"])
    expect(attention.isSquadsTabFlagged).toBe(true)
    expect(attention.isHealthTabFlagged).toBe(false)
  })
  it("flags a missing key", () => {
    expect(findNeedsAttention([{ id: 1, name: "A", keyStatus: null }], []).reasonsBySquadId.get(1)).toEqual(["No API Key"])
  })
  it("does not flag a key that is still checking", () => {
    expect(findNeedsAttention([{ id: 1, name: "A", keyStatus: "checking" }], []).isSquadsTabFlagged).toBe(false)
  })
  it("flags a Squad by a failed job queued for it", () => {
    const attention = findNeedsAttention([healthySquad(1), healthySquad(2)], [{ squadId: 1, keySquadId: null }])
    expect([...attention.reasonsBySquadId.keys()]).toEqual([1])
    expect(attention.isSquadsTabFlagged).toBe(true)
    expect(attention.isHealthTabFlagged).toBe(true)
    expect(attention.unattributedFailureCount).toBe(0)
  })
  it("flags a Squad by a failed job that used its key", () => {
    const attention = findNeedsAttention([healthySquad(1), healthySquad(2)], [{ squadId: null, keySquadId: 2 }])
    expect([...attention.reasonsBySquadId.keys()]).toEqual([2])
  })
  it("counts a job once when job and key name the same Squad, and flags both when they differ", () => {
    expect(findNeedsAttention([healthySquad(1)], [{ squadId: 1, keySquadId: 1 }]).reasonsBySquadId.get(1)).toEqual(["1 job failed in the last 24 h"])
    expect(findNeedsAttention([healthySquad(1), healthySquad(2)], [{ squadId: 1, keySquadId: 2 }]).reasonsBySquadId.size).toBe(2)
  })
  it("flags only the Sync health tab for an unattributed failure", () => {
    const attention = findNeedsAttention([healthySquad(1)], [{ squadId: null, keySquadId: null }])
    expect(attention.unattributedFailureCount).toBe(1)
    expect(attention.isSquadsTabFlagged).toBe(false)
    expect(attention.isHealthTabFlagged).toBe(true)
  })
  it("treats a failure naming a deleted Squad as unattributed", () => {
    expect(findNeedsAttention([healthySquad(1)], [{ squadId: 99, keySquadId: null }]).unattributedFailureCount).toBe(1)
  })
  it("lists every reason of one Squad", () => {
    const attention = findNeedsAttention([{ id: 1, name: "A", keyStatus: "invalid" }], [{ squadId: 1, keySquadId: null }, { squadId: 1, keySquadId: null }])
    expect(attention.reasonsBySquadId.get(1)).toEqual(["API Key invalid", "2 jobs failed in the last 24 h"])
  })
})
