import { describe, expect, it } from "vitest"
import { decryptApiKey, encryptApiKey, readKeyEncryptionSecret } from "./api-key-crypto"

describe("API Key encryption", () => {
  it("round-trips and never stores the plain key", () => {
    const encrypted = encryptApiKey("HDEV-secret-key", "s3cret")
    expect(JSON.stringify(encrypted)).not.toContain("HDEV-secret-key")
    expect(decryptApiKey(encrypted, "s3cret")).toBe("HDEV-secret-key")
  })

  it("uses a fresh iv each time", () => {
    expect(encryptApiKey("k", "s").iv).not.toBe(encryptApiKey("k", "s").iv)
  })

  it("fails on tampered ciphertext, a tampered tag and the wrong secret (GCM auth tag)", () => {
    const encrypted = encryptApiKey("HDEV-secret-key", "s3cret")
    const flipped = Buffer.from(encrypted.ciphertext, "base64")
    flipped[0] ^= 1
    expect(() => decryptApiKey({ ...encrypted, ciphertext: flipped.toString("base64") }, "s3cret")).toThrow()
    const badTag = Buffer.from(encrypted.authTag, "base64")
    badTag[0] ^= 1
    expect(() => decryptApiKey({ ...encrypted, authTag: badTag.toString("base64") }, "s3cret")).toThrow()
    expect(() => decryptApiKey(encrypted, "other")).toThrow()
  })

  it("names the variable when the secret is missing", () => {
    expect(() => readKeyEncryptionSecret({})).toThrow(/KEY_ENCRYPTION_SECRET/)
    expect(readKeyEncryptionSecret({ KEY_ENCRYPTION_SECRET: " x " })).toBe("x")
  })
})
