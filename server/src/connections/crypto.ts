import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto"

export type Sealed = { ciphertext: Buffer; iv: Buffer; tag: Buffer }

const algorithm = "aes-256-gcm"

const readKey = () => {
  const key = Buffer.from(process.env.CONNECTIONS_KEY ?? "", "base64")
  if (key.length !== 32)
    throw new Error("Set CONNECTIONS_KEY to 32 random bytes in base64")
  return key
}

export const seal = (plaintext: string, context: string): Sealed => {
  const iv = randomBytes(12)
  const cipher = createCipheriv(algorithm, readKey(), iv)
  cipher.setAAD(Buffer.from(context))
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()])
  return { ciphertext, iv, tag: cipher.getAuthTag() }
}

export const open = ({ ciphertext, iv, tag }: Sealed, context: string) => {
  const decipher = createDecipheriv(algorithm, readKey(), iv)
  decipher.setAAD(Buffer.from(context))
  decipher.setAuthTag(tag)
  return Buffer.concat([
    decipher.update(ciphertext),
    decipher.final()
  ]).toString()
}
