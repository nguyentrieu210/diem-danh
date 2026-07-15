// Học kỳ (admin). isCurrent ↔ status 'active'; chỉ 1 kỳ current.
import { Hono } from "hono";
import { z } from "zod";
import { tenantDb } from "../../../packages/tenancy-kit/src";
import type { AppEnv } from "../types";
import { ok } from "../lib/respond";
import { ApiError } from "../lib/errors";
import { one, run } from "../lib/db";
import { genId } from "../lib/ids";
import { nowIso } from "../lib/time";
import { parseBody } from "../lib/validate";
import { writeAudit } from "../lib/audit";
import { authMiddleware } from "../middleware/auth";
import { requireAdmin } from "../middleware/permission";
import { ipOf } from "../lib/http";
import { mapTerm, type TermRow } from "../lib/map";

export const termRoutes = new Hono<AppEnv>();
termRoutes.use("*", authMiddleware);

const SELECT_COLS = "id, name, school_year, start_date, end_date, status";

const baseSchema = z.object({
  schoolYear: z.string().trim().regex(/^\d{4}-\d{4}$/),
  name: z.enum(["HK1", "HK2"]),
  startDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/),
  isCurrent: z.boolean().optional(),
});

async function clearOtherCurrent(db: ReturnType<typeof tenantDb>, exceptId: string | null) {
  if (exceptId) {
    await run(db, `UPDATE dd_terms SET status = 'planned', updated_at = ? WHERE status = 'active' AND id <> ?`, nowIso(), exceptId);
  } else {
    await run(db, `UPDATE dd_terms SET status = 'planned', updated_at = ? WHERE status = 'active'`, nowIso());
  }
}

termRoutes.post("/", requireAdmin, async (c) => {
  const db = tenantDb(c);
  const user = c.get("user");
  const body = await parseBody(c, baseSchema);
  if (body.endDate < body.startDate) throw new ApiError("VALIDATION_ERROR", 400, "Ngày kết thúc phải sau ngày bắt đầu.");

  const dup = await one<{ id: string }>(db, `SELECT id FROM dd_terms WHERE name = ? AND school_year = ?`, body.name, body.schoolYear);
  if (dup) throw new ApiError("UNIQUE_CONFLICT", 409, "Học kỳ này đã tồn tại cho năm học.");

  const id = genId("term");
  const now = nowIso();
  const status = body.isCurrent ? "active" : "planned";
  if (body.isCurrent) await clearOtherCurrent(db, null);
  await run(
    db,
    `INSERT INTO dd_terms (id, name, school_year, start_date, end_date, status, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?)`,
    id, body.name, body.schoolYear, body.startDate, body.endDate, status, now, now,
  );
  const created = await one<TermRow>(db, `SELECT ${SELECT_COLS} FROM dd_terms WHERE id = ?`, id);
  await writeAudit(db, { action: "term.create", actor_user_id: user.id, entity_type: "Term", entity_id: id, after: created, ip: ipOf(c) });
  return ok(c, { item: created ? mapTerm(created) : null }, 201);
});

termRoutes.put("/:id", requireAdmin, async (c) => {
  const db = tenantDb(c);
  const user = c.get("user");
  const id = c.req.param("id");
  const before = await one<TermRow>(db, `SELECT ${SELECT_COLS} FROM dd_terms WHERE id = ?`, id);
  if (!before) throw new ApiError("TERM_NOT_FOUND", 404);
  const body = await parseBody(c, baseSchema);
  if (body.endDate < body.startDate) throw new ApiError("VALIDATION_ERROR", 400, "Ngày kết thúc phải sau ngày bắt đầu.");

  const dup = await one<{ id: string }>(db, `SELECT id FROM dd_terms WHERE name = ? AND school_year = ? AND id <> ?`, body.name, body.schoolYear, id);
  if (dup) throw new ApiError("UNIQUE_CONFLICT", 409, "Học kỳ này đã tồn tại cho năm học.");

  if (body.isCurrent) await clearOtherCurrent(db, id);
  await run(
    db,
    `UPDATE dd_terms SET name = ?, school_year = ?, start_date = ?, end_date = ?, status = ?, updated_at = ? WHERE id = ?`,
    body.name, body.schoolYear, body.startDate, body.endDate, body.isCurrent ? "active" : "planned", nowIso(), id,
  );
  const after = await one<TermRow>(db, `SELECT ${SELECT_COLS} FROM dd_terms WHERE id = ?`, id);
  await writeAudit(db, { action: "term.update", actor_user_id: user.id, entity_type: "Term", entity_id: id, before, after, ip: ipOf(c) });
  return ok(c, { item: after ? mapTerm(after) : null });
});

termRoutes.delete("/:id", requireAdmin, async (c) => {
  const db = tenantDb(c);
  const user = c.get("user");
  const id = c.req.param("id");
  const before = await one<TermRow>(db, `SELECT ${SELECT_COLS} FROM dd_terms WHERE id = ?`, id);
  if (!before) throw new ApiError("TERM_NOT_FOUND", 404);
  if (before.status === "active") throw new ApiError("TERM_CURRENT_LOCKED", 409);
  await run(db, `DELETE FROM dd_terms WHERE id = ?`, id);
  await writeAudit(db, { action: "term.delete", actor_user_id: user.id, entity_type: "Term", entity_id: id, before, ip: ipOf(c) });
  return ok(c, { ok: true });
});
