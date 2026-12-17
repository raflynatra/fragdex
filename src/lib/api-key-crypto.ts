import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto"

// Server-only (web app encrypts on save, worker decrypts on use). AES-256-GCM under KEY_ENCRYPTION_SECRET; the GCM auth tag makes tampering fail on decrypt.
export type EncryptedApiKey = { ciphertext: string; iv: string; authTag: string } // base64

/** The secret from the environment; throws naming the variable when it is missing. */
export function readKeyEncryptionSecret(source: Record<string, string | undefined> = process.env): string {
  const secret = source.KEY_ENCRYPTION_SECRET?.trim()
  if (!secret) throw new Error("Missing required environment variable: KEY_ENCRYPTION_SECRET. See .env.example.")
  return secret
}

// ponytail: sha256 of the secret as the AES key; fine for a long random secret, use scrypt/HKDF if a human-chosen passphrase is ever allowed.
const toAesKey = (secret: string) => createHash("sha256").update(secret).digest()

export function encryptApiKey(plainKey: string, secret: string): EncryptedApiKey {
  const iv = randomBytes(12)
  const cipher = createCipheriv("aes-256-gcm", toAesKey(secret), iv)
  const ciphertext = Buffer.concat([cipher.update(plainKey, "utf8"), cipher.final()])
  return { ciphertext: ciphertext.toString("base64"), iv: iv.toString("base64"), authTag: cipher.getAuthTag().toString("base64") }
}

/** Throws when the ciphertext, iv or tag was altered, or the secret is not the one used to encrypt. */
export function decryptApiKey(encrypted: EncryptedApiKey, secret: string): string {
  const decipher = createDecipheriv("aes-256-gcm", toAesKey(secret), Buffer.from(encrypted.iv, "base64"))
  decipher.setAuthTag(Buffer.from(encrypted.authTag, "base64"))
  return Buffer.concat([decipher.update(Buffer.from(encrypted.ciphertext, "base64")), decipher.final()]).toString("utf8")
}
