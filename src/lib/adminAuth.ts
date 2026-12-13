// Optional HTTP Basic Auth for /admin (Phase 4b). Set ADMIN_PASSWORD on Railway to turn
// it on; any user name is accepted. Without ADMIN_PASSWORD everything stays open
// (decision 0001-no-auth-private-link), which is what local development uses.

import { createHash, timingSafeEqual } from "node:crypto";

export const ADMIN_REALM = "Spivanky admin";

function digest(value: string): Buffer {
  return createHash("sha256").update(value).digest();
}

/** True when admin auth is off, or the Authorization header carries the right password. */
export function isAdminAuthorized(authorization: string | null): boolean {
  const password = process.env.ADMIN_PASSWORD;
  if (!password) return true;
  if (!authorization?.startsWith("Basic ")) return false;
  let decoded: string;
  try {
    decoded = Buffer.from(authorization.slice(6).trim(), "base64").toString("utf8");
  } catch {
    return false;
  }
  const given = decoded.slice(decoded.indexOf(":") + 1);
  // Compare fixed-length digests so the check takes the same time for any input.
  return decoded.includes(":") && timingSafeEqual(digest(given), digest(password));
}
