// Nhật ký hoạt động (admin) — đọc dd_audit_logs + tên actor.
import { Hono } from "hono";
import { z } from "zod";
import { tenantDb } from "../../../packages/tenancy-kit/src";
import type { AppEnv } from "../types";
import { ok } from "../lib/respond";
import { all, one } from "../lib/db";
import { parseQuery } from "../lib/validate";
import { authMiddleware } from "../middleware/auth";
import { requireAdmin } from "../middleware/permission";

export const auditRoutes = new Hono<AppEnv>();
auditRoutes.use("*", authMiddleware);

const querySchema = z.object({
  entity: z.string().trim().optional(),
  action: z.string().trim().optional(),
  actor: z.string().trim().optional(),
  from: z.string().trim().optional(),
  to: z.string().trim().optional(),
  limit: z.coerce.number().int().min(1).max(500).optional().default(100),
  offset: z.coerce.number().int().min(0).optional().default(0),
});

auditRoutes.get("/", requireAdmin, async (c) => {
  const db = tenantDb(c);
  const q = parseQuery(c, querySchema);
  const where: string[] = ["1=1"];
  const params: unknown[] = [];
  if (q.entity) { where.push("a.entity_type = ?"); params.push(q.entity); }
  if (q.action) { where.push("a.action LIKE ?"); params.push(`%${q.action}%`); }
  if (q.actor) { where.push("a.actor_user_id = ?"); params.push(q.actor); }
  if (q.from) { where.push("a.created_at >= ?"); params.push(q.from); }
  if (q.to) { where.push("a.created_at <= ?"); params.push(q.to + "T23:59:59Z"); }
  const whereSql = where.join(" AND ");

  const totalRow = await one<{ n: number }>(db, `SELECT COUNT(*) AS n FROM dd_audit_logs a WHERE ${whereSql}`, ...params);
  const items = await all<{ id: string; actor_user_id: string | null; actor_name: string | null; action: string; entity_type: string; entity_id: string | null; ip_address: string | null; created_at: string }>(
    db,
    `SELECT a.id, a.actor_user_id, u.full_name AS actor_name, a.action, a.entity_type, a.entity_id, a.ip_address, a.created_at
       FROM dd_audit_logs a LEFT JOIN dd_users u ON u.id = a.actor_user_id
      WHERE ${whereSql}
      ORDER BY a.created_at DESC LIMIT ? OFFSET ?`,
    ...params, q.limit, q.offset,
  );
  return ok(c, {
    items: items.map((r) => ({
      id: r.id,
      actorId: r.actor_user_id ?? "",
      actorName: r.actor_name ?? "Hệ thống",
      action: r.action,
      entityType: r.entity_type,
      entityId: r.entity_id ?? "",
      ip: r.ip_address ?? "",
      createdAt: r.created_at,
    })),
    total: totalRow?.n ?? 0,
    limit: q.limit,
    offset: q.offset,
  });
});
