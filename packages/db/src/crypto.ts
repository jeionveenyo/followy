/**
 * Per-vendor encryption.
 *
 * Every vendor gets its own random 256-bit data key when it signs up. That key
 * is stored in `Vendor.wrappedDataKey`, encrypted with the platform MASTER_KEY
 * (an environment variable that never lives in the database). Customer contact
 * details and notes are encrypted with the vendor's data key, so a database dump
 * alone shows nothing readable.
 *
 * Format of an encrypted value: "v1.<iv>.<tag>.<ciphertext>" (base64url parts).
 */
import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";

const ALGO = "aes-256-gcm";
const VERSION = "v1";

function masterKey(): Buffer {
  const raw = process.env.MASTER_KEY;
  if (!raw) throw new Error("MASTER_KEY is not set. See .env.example.");
  const key = Buffer.from(raw, "base64");
  if (key.length !== 32) throw new Error("MASTER_KEY must be 32 bytes, base64 encoded.");
  return key;
}

function seal(key: Buffer, plain: Buffer): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALGO, key, iv);
  const ct = Buffer.concat([cipher.update(plain), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [VERSION, iv, tag, ct].map((p) => (typeof p === "string" ? p : p.toString("base64url"))).join(".");
}

function open(key: Buffer, sealed: string): Buffer {
  const [version, iv, tag, ct] = sealed.split(".");
  if (version !== VERSION || !iv || !tag || ct === undefined) throw new Error("Unknown encrypted value format");
  const decipher = createDecipheriv(ALGO, key, Buffer.from(iv, "base64url"));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(ct, "base64url")), decipher.final()]);
}

/** Make a new data key for a new vendor. Store the returned string on the Vendor row. */
export function createWrappedDataKey(): string {
  return seal(masterKey(), randomBytes(32));
}

/** A vendor's data key, ready to encrypt and decrypt that vendor's fields. */
export class VendorKey {
  private readonly key: Buffer;

  constructor(wrappedDataKey: string) {
    this.key = open(masterKey(), wrappedDataKey);
  }

  encrypt(value: string): string;
  encrypt(value: string | null | undefined): string | null;
  encrypt(value: string | null | undefined): string | null {
    if (value === null || value === undefined || value === "") return null;
    return seal(this.key, Buffer.from(value, "utf8"));
  }

  decrypt(value: string): string;
  decrypt(value: string | null | undefined): string | null;
  decrypt(value: string | null | undefined): string | null {
    if (!value) return null;
    return open(this.key, value).toString("utf8");
  }

  /**
   * Keyed hash used to find a customer by exact phone or email without
   * decrypting every row. Same input + same vendor = same hash.
   */
  hash(kind: "phone" | "email" | "parcel", value: string | null | undefined): string | null {
    if (!value) return null;
    return createHmac("sha256", this.key).update(`${kind}:${value}`).digest("base64url");
  }
}

/**
 * Platform secrets kept in the database (such as the Gmail sign-in for sending
 * email) are encrypted straight with the MASTER_KEY.
 */
export function encryptPlatformSecret(value: string): string {
  return seal(masterKey(), Buffer.from(value, "utf8"));
}

export function decryptPlatformSecret(value: string): string {
  return open(masterKey(), value).toString("utf8");
}
