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

// ADR-007: the key-encryption secret and any decrypted API Key are server-only. Only the crypto module reads the secret.
describe("no key-encryption secret or decrypted API Key in the client bundle", () => {
  const isClientModule = (filePath: string) => /^\s*["']use client["']/.test(readFileSync(filePath, "utf8"))

  it("KEY_ENCRYPTION_SECRET is never referenced from a use-client module or a NEXT_PUBLIC_ variable", () => {
    const offenders = sourcePaths
      .filter((filePath) => (isClientModule(filePath) && readFileSync(filePath, "utf8").includes("KEY_ENCRYPTION_SECRET")) || /NEXT_PUBLIC_\w*(ENCRYPTION|KEY_SECRET)/i.test(readFileSync(filePath, "utf8")))
      .map(toSrcRelativePath)
    expect(offenders).toEqual([])
  })

  it("the decrypt function and the key tables are never imported by a use-client module", () => {
    const offenders = sourcePaths
      .filter(isClientModule)
      .filter((filePath) => /api-key-crypto|decryptApiKey|squadApiKeys|squad-api-keys/.test(readFileSync(filePath, "utf8")))
      .map(toSrcRelativePath)
    expect(offenders).toEqual([])
  })

  it("KEY_ENCRYPTION_SECRET is read only by the crypto module", () => {
    const readers = sourcePaths.filter((filePath) => !isTestFile(filePath)).filter((filePath) => readFileSync(filePath, "utf8").includes("KEY_ENCRYPTION_SECRET")).map(toSrcRelativePath)
    expect(readers).toEqual(["lib/api-key-crypto.ts"])
  })

  it("decryption happens only in the crypto module and the worker", () => {
    const decrypters = sourcePaths.filter((filePath) => !isTestFile(filePath)).filter((filePath) => readFileSync(filePath, "utf8").includes("decryptApiKey")).map(toSrcRelativePath)
    expect(decrypters).toEqual(["lib/api-key-crypto.ts", "worker/key-pool.ts"])
  })

  it("is absent from .next/static when a build output exists", () => {
    if (!existsSync(NEXT_STATIC_DIR)) return
    const leakingBundles = listFiles(NEXT_STATIC_DIR).filter((filePath) => /\.(js|html|json|map)$/.test(filePath)).filter((filePath) => readFileSync(filePath, "utf8").includes("KEY_ENCRYPTION_SECRET"))
    expect(leakingBundles).toEqual([])
  })
})

// ADR-006: the session secret and the OAuth client secrets are server-only.
const AUTH_SECRET_ENV_VARS = ["SESSION_SECRET", "DISCORD_CLIENT_SECRET", "GOOGLE_CLIENT_SECRET"]

describe("no session or OAuth secret in the client bundle", () => {
  const isClientModule = (filePath: string) => /^\s*["']use client["']/.test(readFileSync(filePath, "utf8"))

  it("is never referenced from a use-client module", () => {
    const offenders = sourcePaths
      .filter(isClientModule)
      .filter((filePath) => AUTH_SECRET_ENV_VARS.some((name) => readFileSync(filePath, "utf8").includes(name)))
      .map(toSrcRelativePath)
    expect(offenders).toEqual([])
  })

  it("is never exposed through a NEXT_PUBLIC_ variable", () => {
    const offenders = sourcePaths
      .filter((filePath) => /NEXT_PUBLIC_\w*(SECRET|SESSION|CLIENT)/i.test(readFileSync(filePath, "utf8")))
      .map(toSrcRelativePath)
    expect(offenders).toEqual([])
  })

  it("is read only by the auth env and Better Auth config modules", () => {
    const readers = sourcePaths
      .filter((filePath) => !isTestFile(filePath))
      .filter((filePath) => AUTH_SECRET_ENV_VARS.some((name) => readFileSync(filePath, "utf8").includes(name)))
      .map(toSrcRelativePath)
    expect(readers).toEqual(["lib/auth-env.ts", "lib/auth.ts"])
  })
})
