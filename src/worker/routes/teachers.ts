// Giáo viên/tài khoản — tạo (admin). email là khóa đăng nhập. password tùy chọn (để GV đăng nhập được).
import { Hono } from "hono";
import { z } from "zod";
import { tenantDb } from "../../../packages/tenancy-kit/src";
import type { AppEnv } from "../types";
import { ok } from "../lib/respond";
import { ApiError } from "../lib/errors";
import { one, run } from "../lib/db";
import { genId, claimCounter, pad } from "../lib/ids";
import { nowIso } from "../lib/time";
import { parseBody } from "../lib/validate";
import { hashPassword } from "../lib/password";
import { writeAudit } from "../lib/audit";
import { authMiddleware } from "../middleware/auth";
import { requireAdmin } from "../middleware/permission";
import { ipOf } from "../lib/http";
import { mapTeacher, teacherRoleToDb, type UserRow } from "../lib/map";

export const teacherRoutes = new Hono<AppEnv>();
teacherRoutes.use("*", authMiddleware);

const SELECT_COLS = "id, email, full_name, phone, role, status, teacher_code, subjects, avatar_key";

function tempPassword(): string {
  const hex = [...crypto.getRandomValues(new Uint8Array(8))].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `Dd${hex.slice(0, 10)}`;
}

const createSchema = z.object({
  code: z.string().trim().max(32).optional(),
  name: z.string().trim().min(2).max(120),
  phone: z.string().trim().max(20).optional(),
  email: z.string().trim().email(),
  subjects: z.string().trim().max(120).optional(),
  role: z.enum(["admin", "teacher"]).default("teacher"),
  password: z.string().min(8).optional(),
});

teacherRoutes.post("/", requireAdmin, async (c) => {
  const db = tenantDb(c);
  const user = c.get("user");
  const body = await parseBody(c, createSchema);
  const email = body.email.toLowerCase();

  const dupEmail = await one<{ id: string }>(db, `SELECT id FROM dd_users WHERE email = ?`, email);
  if (dupEmail) throw new ApiError("UNIQUE_CONFLICT", 409, "Email đã được dùng cho tài khoản khác.");

  let code = (body.code ?? "").trim();
  if (!code) code = `GV${pad(await claimCounter(db, "teacher"))}`;

  const id = genId("usr");
  const now = nowIso();
  const passwordHash = body.password ? await hashPassword(body.password, c.env.PASSWORD_SALT ?? "") : null;
  await run(
    db,
    `INSERT INTO dd_users (id, email, full_name, phone, role, status, teacher_code, subjects, password_hash, created_at, updated_at)
     VALUES (?,?,?,?,?, 'active', ?, ?, ?, ?, ?)`,
    id, email, body.name, body.phone ?? null, teacherRoleToDb(body.role), code, body.subjects ?? null, passwordHash, now, now,
  );
  const created = await one<UserRow>(db, `SELECT ${SELECT_COLS} FROM dd_users WHERE id = ?`, id);
  await writeAudit(db, { action: "teacher.create", actor_user_id: user.id, entity_type: "User", entity_id: id, after: { email, name: body.name, role: body.role }, ip: ipOf(c) });
  return ok(c, { item: created ? mapTeacher(created) : null }, 201);
});

const updateSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    phone: z.string().trim().max(20).nullable().optional(),
    subjects: z.string().trim().max(120).nullable().optional(),
    role: z.enum(["admin", "teacher"]).optional(),
    isActive: z.boolean().optional(),
    avatarKey: z.string().trim().max(200).nullable().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, { message: "Không có trường nào để cập nhật." });

teacherRoutes.put("/:id", requireAdmin, async (c) => {
  const db = tenantDb(c);
  const actor = c.get("user");
  const id = c.req.param("id");
  const before = await one<UserRow>(db, `SELECT ${SELECT_COLS} FROM dd_users WHERE id = ?`, id);
  if (!before) throw new ApiError("TEACHER_NOT_FOUND", 404);
  const body = await parseBody(c, updateSchema);

  // Chống tự khóa cả trường: không cho khóa/hạ quyền quản trị viên cuối cùng, không tự khóa mình.
  const deactivating = body.isActive === false;
  const demoting = body.role !== undefined && body.role !== "admin";
  if (before.role === "admin" && (deactivating || demoting)) {
    if (deactivating && id === actor.id) throw new ApiError("SELF_DEACTIVATE", 409, "Bạn không thể tự khóa tài khoản của chính mình.");
    const others = await one<{ n: number }>(db, `SELECT COUNT(*) AS n FROM dd_users WHERE role = 'admin' AND status = 'active' AND id <> ?`, id);
    if ((others?.n ?? 0) === 0) throw new ApiError("LAST_ADMIN", 409, "Không thể khóa hoặc hạ quyền quản trị viên duy nhất đang hoạt động. Hãy tạo/kích hoạt một quản trị viên khác trước.");
  }

  const sets: string[] = [];
  const params: unknown[] = [];
  const put = (col: string, val: unknown) => { sets.push(`${col} = ?`); params.push(val); };
  if (body.name !== undefined) put("full_name", body.name);
  if (body.phone !== undefined) put("phone", body.phone || null);
  if (body.subjects !== undefined) put("subjects", body.subjects || null);
  if (body.role !== undefined) put("role", teacherRoleToDb(body.role));
  if (body.isActive !== undefined) put("status", body.isActive ? "active" : "inactive");
  if (body.avatarKey !== undefined) put("avatar_key", body.avatarKey || null);
  put("updated_at", nowIso());
  params.push(id);
  await run(db, `UPDATE dd_users SET ${sets.join(", ")} WHERE id = ?`, ...params);

  const after = await one<UserRow>(db, `SELECT ${SELECT_COLS} FROM dd_users WHERE id = ?`, id);
  await writeAudit(db, { action: "teacher.update", actor_user_id: actor.id, entity_type: "User", entity_id: id, before, after, ip: ipOf(c) });
  return ok(c, { item: after ? mapTeacher(after) : null });
});

// Đặt lại mật khẩu (admin) — sinh mật khẩu tạm ngẫu nhiên, trả 1 lần để giao GV.
teacherRoutes.post("/:id/reset-password", requireAdmin, async (c) => {
  const db = tenantDb(c);
  const actor = c.get("user");
  const id = c.req.param("id");
  const u = await one<{ id: string }>(db, `SELECT id FROM dd_users WHERE id = ?`, id);
  if (!u) throw new ApiError("TEACHER_NOT_FOUND", 404);
  const temp = tempPassword();
  const hash = await hashPassword(temp, c.env.PASSWORD_SALT ?? "");
  await run(db, `UPDATE dd_users SET password_hash = ?, updated_at = ? WHERE id = ?`, hash, nowIso(), id);
  await run(db, `UPDATE dd_auth_sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL`, nowIso(), id);
  await writeAudit(db, { action: "teacher.reset_password", actor_user_id: actor.id, entity_type: "User", entity_id: id, ip: ipOf(c) });
  return ok(c, { tempPassword: temp });
});
