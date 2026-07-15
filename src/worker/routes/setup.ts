// Khởi tạo lần đầu: tạo tài khoản admin đầu tiên (chỉ khi CHƯA có user nào) — fail-closed sau đó.
import { Hono } from "hono";
import { z } from "zod";
import { setCookie } from "hono/cookie";
import { tenantDb } from "../../../packages/tenancy-kit/src";
import type { AppEnv } from "../types";
import { ok } from "../lib/respond";
import { ApiError } from "../lib/errors";
import { one, run } from "../lib/db";
import { genId } from "../lib/ids";
import { nowIso } from "../lib/time";
import { hashPassword } from "../lib/password";
import { createSession } from "../lib/session";
import { writeAudit } from "../lib/audit";
import { saveSettings } from "../lib/settings";
import { DEFAULT_SETTINGS } from "../lib/map";
import { SESSION_COOKIE } from "../middleware/auth";
import { ipOf, uaOf } from "../lib/http";

export const setupRoutes = new Hono<AppEnv>();

async function userCount(db: ReturnType<typeof tenantDb>): Promise<number> {
  const row = await one<{ n: number }>(db, `SELECT COUNT(*) AS n FROM dd_users`);
  return row?.n ?? 0;
}

setupRoutes.get("/status", async (c) => {
  const initialized = (await userCount(tenantDb(c))) > 0;
  return ok(c, { initialized });
});

const initSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(8),
  fullName: z.string().trim().min(2).max(120),
  schoolName: z.string().trim().max(160).optional(),
});

setupRoutes.post("/init", async (c) => {
  const db = tenantDb(c);
  if ((await userCount(db)) > 0) throw new ApiError("SETUP_DONE", 409);

  let raw: unknown;
  try {
    raw = await c.req.json();
  } catch {
    throw new ApiError("VALIDATION_ERROR", 400, "Body không hợp lệ.");
  }
  const r = initSchema.safeParse(raw);
  if (!r.success) throw new ApiError("VALIDATION_ERROR", 400, "Dữ liệu chưa hợp lệ.", r.error.flatten());
  const body = r.data;

  const id = genId("usr");
  const now = nowIso();
  const hash = await hashPassword(body.password, c.env.PASSWORD_SALT ?? "");
  await run(
    db,
    `INSERT INTO dd_users (id, email, full_name, role, status, password_hash, created_at, updated_at)
     VALUES (?,?,?,?, 'active', ?, ?, ?)`,
    id,
    body.email.toLowerCase(),
    body.fullName,
    "admin",
    hash,
    now,
    now,
  );

  const settings = { ...DEFAULT_SETTINGS };
  if (body.schoolName) settings.schoolName = body.schoolName;
  await saveSettings(db, settings, id);

  await writeAudit(db, { action: "setup.init", actor_user_id: id, entity_type: "User", entity_id: id, ip: ipOf(c) });

  const { token } = await createSession(db, id, { ip: ipOf(c), ua: uaOf(c) });
  setCookie(c, SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "Lax",
    secure: c.req.url.startsWith("https://"),
    path: "/",
    maxAge: 8 * 3600,
  });
  return ok(c, { user: { id, email: body.email.toLowerCase(), full_name: body.fullName, role: "admin", appRole: "admin", status: "active" } }, 201);
});
