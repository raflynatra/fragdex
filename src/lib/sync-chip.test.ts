import { describe, expect, it } from "vitest"
import { bannerMessages, describeProgress, kindLabel } from "./sync-chip"

describe("kindLabel", () => {
  it("names every job kind, including the player jobs", () => {
    expect(["sync", "backfill", "purge", "add_player", "remove_player", "set_admin"].map((kind) => kindLabel(kind as Parameters<typeof kindLabel>[0])))
      .toEqual(["Sync", "Backfill", "Purge", "Add player", "Remove player", "Set admin"])
  })
  it("describes a running add_player job", () => {
    expect(describeProgress({ kind: "add_player", status: "pending", progress: null })).toBe("Add player queued")
  })
})

describe("bannerMessages", () => {
  it("lists a failed sync and a setup problem", () => {
    expect(bannerMessages({ kind: "sync", error: "Henrik unreachable" }, "bad key")).toEqual(["Sync failed: Henrik unreachable", "Setup problem: bad key"])
  })
  it("leaves out a failed add_player, which the Players page shows as its own error row", () => {
    expect(bannerMessages({ kind: "add_player", error: "not found" }, null)).toEqual([])
  })
})
