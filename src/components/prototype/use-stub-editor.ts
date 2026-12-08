"use client"

// Throwaway: in-memory stand-in for the Tracked Player editor backend. No DB, no fetch.
import { useCallback, useEffect, useState } from "react"

export const REGIONS = ["ap", "eu", "na", "kr", "latam", "br"] as const
export type StubPlayer = {
  id: string
  riotId: string
  region: string
  isAdmin: boolean
  status: "validating" | "resolving" | "backfilling" | "active" | "removed"
  progress: number
  removedAt: number | null
}
export type SeedPlayer = { puuid: string; riotId: string; isAdmin: boolean }

const DAY_MS = 24 * 60 * 60 * 1000

function seedPlayers(seed: SeedPlayer[]): StubPlayer[] {
  return seed.map((player) => ({ id: player.puuid, riotId: player.riotId, region: "eu", isAdmin: player.isAdmin, status: "active", progress: 100, removedAt: null }))
}

export function undoLabel(player: StubPlayer, now: number) {
  const minutesLeft = Math.max(0, Math.floor((DAY_MS - (now - (player.removedAt ?? now))) / 60000))
  return `Undo (${Math.floor(minutesLeft / 60)}h ${minutesLeft % 60}m left)`
}

export function useStubEditor(seed: SeedPlayer[]) {
  const [players, setPlayers] = useState<StubPlayer[]>(() => seedPlayers(seed))
  const [error, setError] = useState<string | null>(null)
  const [now, setNow] = useState(() => Date.now())

  const patch = (id: string, changes: Partial<StubPlayer>) =>
    setPlayers((current) => current.map((player) => (player.id === id ? { ...player, ...changes } : player)))

  // clock + fake backfill progress
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(Date.now())
      setPlayers((current) =>
        current.map((player) => {
          if (player.status !== "backfilling") return player
          const progress = Math.min(100, player.progress + 6 + Math.random() * 10)
          return progress >= 100 ? { ...player, progress: 100, status: "active" } : { ...player, progress }
        }),
      )
    }, 500)
    return () => clearInterval(timer)
  }, [])

  // switcher "Reset" / "Empty" buttons
  useEffect(() => {
    const onReset = (event: Event) => {
      setError(null)
      setPlayers((event as CustomEvent<string>).detail === "empty" ? [] : seedPlayers(seed))
    }
    window.addEventListener("proto-editor-reset", onReset)
    return () => window.removeEventListener("proto-editor-reset", onReset)
  }, [seed])

  /** Returns true when the add was accepted into the pipeline. */
  const addPlayer = useCallback((riotIdInput: string, region: string) => {
    const riotId = riotIdInput.trim()
    if (!/^.{3,16}#[A-Za-z0-9]{3,5}$/.test(riotId)) {
      setError("Enter a Riot ID as Name#Tag (name 3-16 characters, tag 3-5 letters or digits).")
      return false
    }
    if (players.some((player) => player.riotId.toLowerCase() === riotId.toLowerCase() && player.status !== "removed")) {
      setError(`${riotId} is already a Tracked Player.`)
      return false
    }
    setError(null)
    const id = `new-${Date.now()}`
    setPlayers((current) => [...current, { id, riotId, region, isAdmin: current.length === 0, status: "validating", progress: 0, removedAt: null }])
    setTimeout(() => patch(id, { status: "resolving" }), 700)
    setTimeout(() => {
      if (riotId.toLowerCase().includes("nope")) {
        setPlayers((current) => current.filter((player) => player.id !== id))
        setError(`Could not find ${riotId} in ${region.toUpperCase()}. Nothing was changed.`)
      } else patch(id, { status: "backfilling", progress: 3 })
    }, 1800)
    return true
  }, [players])

  const removePlayer = (id: string) => {
    const target = players.find((player) => player.id === id)
    const otherActive = players.some((player) => player.id !== id && player.status === "active")
    if (target?.isAdmin && otherActive) {
      setError(`${target.riotId} is the admin. Make someone else admin first, then remove.`)
      return
    }
    setError(null)
    patch(id, { status: "removed", removedAt: Date.now(), isAdmin: false })
  }
  const undoRemove = (id: string) => patch(id, { status: "active", removedAt: null })
  const setAdmin = (id: string) => {
    setError(null)
    setPlayers((current) => current.map((player) => ({ ...player, isAdmin: player.id === id })))
  }

  return { players, error, setError, now, addPlayer, removePlayer, undoRemove, setAdmin }
}
