import { existsSync, readdirSync, readFileSync, statSync } from "node:fs"
import { join, relative, sep } from "node:path"
import { describe, expect, it } from "vitest"

const SRC_DIR = __dirname
const NEXT_STATIC_DIR = join(SRC_DIR, "..", ".next", "static")
const API_KEY_ENV_VAR = "HENRIKDEV_API_KEY" // docs/api/api-contracts.md

function listFiles(directory: string): string[] {
  return readdirSync(directory).flatMap((entryName) => {
    const entryPath = join(directory, entryName)
    return statSync(entryPath).isDirectory() ? listFiles(entryPath) : [entryPath]
  })
}

const sourcePaths = listFiles(SRC_DIR).filter((filePath) => /\.tsx?$/.test(filePath))
const isTestFile = (filePath: string) => /\.test\.tsx?$/.test(filePath)
const toSrcRelativePath = (filePath: string) => relative(SRC_DIR, filePath).split(sep).join("/")

describe("no API key in the client bundle", () => {
  it("is mentioned only inside the HenrikDev client module", () => {
    const readers = sourcePaths
      .filter((filePath) => !isTestFile(filePath))
      .filter((filePath) => readFileSync(filePath, "utf8").includes(API_KEY_ENV_VAR))
      .map(toSrcRelativePath)
    expect(readers.filter((srcPath) => !srcPath.startsWith("lib/henrikdev/"))).toEqual([])
  })

  it("is never referenced from a use-client module", () => {
    const clientModulesReadingKey = sourcePaths
      .filter((filePath) => /^\s*["']use client["']/.test(readFileSync(filePath, "utf8")))
      .filter((filePath) => readFileSync(filePath, "utf8").includes(API_KEY_ENV_VAR))
      .map(toSrcRelativePath)
    expect(clientModulesReadingKey).toEqual([])
  })

  it("is never exposed through a NEXT_PUBLIC_ variable", () => {
    const publicKeyReferences = sourcePaths
      .filter((filePath) => /NEXT_PUBLIC_\w*(HENRIK|API_KEY)/i.test(readFileSync(filePath, "utf8")))
      .map(toSrcRelativePath)
    expect(publicKeyReferences).toEqual([])
  })

  it("is absent from .next/static when a build output exists", () => {
    if (!existsSync(NEXT_STATIC_DIR)) return
    const leakingBundles = listFiles(NEXT_STATIC_DIR)
      .filter((filePath) => /\.(js|css|html|json|map)$/.test(filePath))
      .filter((filePath) => /HENRIKDEV_API_KEY|HDEV-[0-9a-f-]{20,}/.test(readFileSync(filePath, "utf8")))
    expect(leakingBundles).toEqual([])
  })
})

describe("no HenrikDev import outside the worker", () => {
  it("imports the client only from src/worker, src/lib/henrikdev and tests", () => {
    const offenders = sourcePaths
      .filter((filePath) => !isTestFile(filePath))
      .map(toSrcRelativePath)
      .filter((srcPath) => !srcPath.startsWith("worker/") && !srcPath.startsWith("lib/henrikdev/"))
      .filter((srcPath) => /from\s+["'][^"']*henrikdev[^"']*["']|import\(\s*["'][^"']*henrikdev/.test(readFileSync(join(SRC_DIR, srcPath), "utf8")))
    expect(offenders).toEqual([])
  })
})
