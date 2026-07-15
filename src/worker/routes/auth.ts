// Đăng nhập/đăng xuất/hồ sơ/đổi mật khẩu. Cần tenantDb (đăng ký SAU tenantResolver).
import { Hono } from "hono";
import { z } from "zod";
import { setCookie, deleteCookie, getCookie } from "hono/cookie";
import { tenantDb } from "../../../packages/tenancy-kit/src";
import type { AppEnv } from "../types";
import { ok } from "../lib/respond";
import { ApiError } from "../lib/errors";
import { one, run } from "../lib/db";
import { genId } from "../lib/ids";
import { nowIso } from "../lib/time";
import { hashPassword, verifyPassword } from "../lib/password";
import { createSession, getSessionUser, revokeSession, appRoleOf } from "../lib/session";
import { writeAudit } from "../lib/audit";
import { authMiddleware, SESSION_COOKIE } from "../middleware/auth";
import { ipOf, uaOf } from "../lib/http";

export const authRoutes = new Hono<AppEnv>();

function cookieOpts(url: string, maxAge: number) {
  return { httpOnly: true, sameSite: "Lax" as const, secure: url.startsWith("https://"), path: "/", maxAge };
}

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
  remember: z.boolean().optional(),
});

const RATE_WINDOW_MIN = 15;
const RATE_MAX_FAILS = 8;

authRoutes.post("/login", async (c) => {
  const db = tenantDb(c);
  let raw: unknown;
  try {
    raw = await c.req.json();
  } catch {
    throw new ApiError("VALIDATION_ERROR", 400, "Body không hợp lệ.");
  }
  const r = loginSchema.safeParse(raw);
  if (!r.success) throw new ApiError("VALIDATION_ERROR", 400, "Nhập email và mật khẩu.", r.error.flatten());
  const email = r.data.email.toLowerCase();
  const ip = ipOf(c);

  // Khóa mềm brute-force: đếm lần sai gần đây theo email.
  const windowStart = new Date(Date.now() - RATE_WINDOW_MIN * 60 * 1000).toISOString().replace(/\.\d{3}Z$/, "Z");
  const fails = await one<{ n: number }>(
    db,
    `SELECT COUNT(*) AS n FROM dd_login_attempts WHERE email = ? AND success = 0 AND created_at > ?`,
    email,
    windowStart,
  );
  if ((fails?.n ?? 0) >= RATE_MAX_FAILS) throw new ApiError("RATE_LIMITED", 429);

  const u = await one<{ id: string; email: string; full_name: string; role: string; status: string; password_hash: string | null }>(
    db,
    `SELECT id, email, full_name, role, status, password_hash FROM dd_users WHERE email = ?`,
    email,
  );
  const valid = u ? await verifyPassword(r.data.password, u.password_hash, c.env.PASSWORD_SALT ?? "") : false;

  await run(
    db,
    `INSERT INTO dd_login_attempts (id, email, ip_address, success, reason, created_at) VALUES (?,?,?,?,?,?)`,
    genId("la"),
    email,
    ip,
    valid ? 1 : 0,
    valid ? null : u ? "wrong_password" : "no_user",
    nowIso(),
  );

  if (!u || !valid) throw new ApiError("INVALID_CREDENTIALS", 401);
  if (u.status !== "active") throw new ApiError("ACCOUNT_INACTIVE", 403);

  await run(db, `UPDATE dd_users SET last_login_at = ? WHERE id = ?`, nowIso(), u.id);
  const { token } = await createSession(db, u.id, { remember: r.data.remember, ip, ua: uaOf(c) });
  setCookie(c, SESSION_COOKIE, token, cookieOpts(c.req.url, r.data.remember ? 30 * 24 * 3600 : 8 * 3600));
  await writeAudit(db, { action: "auth.login", actor_user_id: u.id, entity_type: "User", entity_id: u.id, ip });

  return ok(c, {
    user: { id: u.id, email: u.email, full_name: u.full_name, role: u.role, appRole: appRoleOf(u.role), status: u.status },
  });
});

authRoutes.post("/logout", async (c) => {
  const db = tenantDb(c);
  const token =
    c.req.header("authorization")?.replace(/^Bearer\s+/i, "") ?? getCookie(c, SESSION_COOKIE) ?? null;
  if (token) await revokeSession(db, token);
  deleteCookie(c, SESSION_COOKIE, { path: "/" });
  return ok(c, { ok: true });
});

authRoutes.get("/me", authMiddleware, async (c) => {
  const u = c.get("user");
  return ok(c, { user: u });
});

const changePwSchema = z.object({
  oldPassword: z.string().min(1),
  newPassword: z.string().min(8),
});

authRoutes.post("/change-password", authMiddleware, async (c) => {
  const db = tenantDb(c);
  const user = c.get("user");
  let raw: unknown;
  try {
    raw = await c.req.json();
  } catch {
    throw new ApiError("VALIDATION_ERROR", 400, "Body không hợp lệ.");
  }
  const r = changePwSchema.safeParse(raw);
  if (!r.success) throw new ApiError("WEAK_PASSWORD", 400, "Mật khẩu mới phải từ 8 ký tự.", r.error.flatten());

  const row = await one<{ password_hash: string | null }>(db, `SELECT password_hash FROM dd_users WHERE id = ?`, user.id);
  const okOld = await verifyPassword(r.data.oldPassword, row?.password_hash, c.env.PASSWORD_SALT ?? "");
  if (!okOld) throw new ApiError("WRONG_PASSWORD", 400);

  const hash = await hashPassword(r.data.newPassword, c.env.PASSWORD_SALT ?? "");
  await run(db, `UPDATE dd_users SET password_hash = ?, updated_at = ? WHERE id = ?`, hash, nowIso(), user.id);
  await writeAudit(db, { action: "auth.change_password", actor_user_id: user.id, entity_type: "User", entity_id: user.id, ip: ipOf(c) });
  return ok(c, { ok: true });
});
