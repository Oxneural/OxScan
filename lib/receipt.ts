import { createHmac, timingSafeEqual } from "node:crypto";

function receiptSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("JWT_SECRET is required");
  return secret;
}

/** Creates an unguessable HMAC token scoping a public receipt link to one session. */
export function signReceiptToken(sessionId: string): string {
  return createHmac("sha256", receiptSecret())
    .update(`receipt:${sessionId}`)
    .digest("hex")
    .slice(0, 32);
}

/** Verifies a receipt link token in constant time. */
export function verifyReceiptToken(sessionId: string, token?: string | null): boolean {
  if (!token || typeof token !== "string") return false;
  const expected = signReceiptToken(sessionId);
  if (token.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(token), Buffer.from(expected));
}

/** Accepts only http(s) URLs so restaurant review links cannot inject javascript: URIs. */
export function safeHttpUrl(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:"
      ? parsed.toString()
      : null;
  } catch {
    return null;
  }
}
