// Phiên đăng nhập trên dd_auth_sessions (cùng D1 khách — DiemDanh không có PLATFORM_DB riêng).
import { one, run, type DB } from "./db";
import { genId } from "../../../packages/tenancy-kit/src";
import { nowIso, expiryIso } from "./time";
import type { AuthUser, AppRole } from "../types";

const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 giờ
const SESSION_TTL_REMEMBER_MS = 30 * 24 * 60 * 60 * 1000; // 30 ngày khi "ghi nhớ đăng nhập"

export function appRoleOf(dbRole: string): AppRole {
  return dbRole === "admin" ? "admin" : "teacher";
}

async function sha256Hex(input: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
export const hashToken = sha256Hex;

function randomToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function createSession(
  db: DB,
  userId: string,
  opts: { remember?: boolean; ip?: string | null; ua?: string | null } = {},
): Promise<{ token: string; expiresAt: string }> {
  const token = randomToken();
  const tokenHash = await sha256Hex(token);
  const expiresAt = expiryIso(opts.remember ? SESSION_TTL_REMEMBER_MS : SESSION_TTL_MS);
  await run(
    db,
    `INSERT INTO dd_auth_sessions (id, user_id, token_hash, expires_at, ip_address, user_agent, created_at)
     VALUES (?,?,?,?,?,?,?)`,
    genId("sess"),
    userId,
    tokenHash,
    expiresAt,
    opts.ip ?? null,
    opts.ua ?? null,
    nowIso(),
  );
  return { token, expiresAt };
}

export async function getSessionUser(db: DB, token: string): Promise<AuthUser | null> {
  const tokenHash = await sha256Hex(token);
  const row = await one<{ id: string; email: string; full_name: string; role: string; status: string }>(
    db,
    `SELECT u.id, u.email, u.full_name, u.role, u.status
       FROM dd_auth_sessions s JOIN dd_users u ON u.id = s.user_id
      WHERE s.token_hash = ? AND s.revoked_at IS NULL AND s.expires_at > ?`,
    tokenHash,
    nowIso(),
  );
  if (!row || row.status !== "active") return null;
  return { ...row, appRole: appRoleOf(row.role) };
}

export async function revokeSession(db: DB, token: string): Promise<void> {
  const tokenHash = await sha256Hex(token);
  await run(db, `UPDATE dd_auth_sessions SET revoked_at = ? WHERE token_hash = ?`, nowIso(), tokenHash);
}

export async function revokeAllForUser(db: DB, userId: string): Promise<void> {
  await run(db, `UPDATE dd_auth_sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL`, nowIso(), userId);
}
