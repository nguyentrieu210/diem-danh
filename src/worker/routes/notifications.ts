// Thông báo in-app cho người dùng hiện tại (chuông).
import { Hono } from "hono";
import { z } from "zod";
import { tenantDb } from "../../../packages/tenancy-kit/src";
import type { AppEnv } from "../types";
import { ok } from "../lib/respond";
import { all, one, run, runIn } from "../lib/db";
import { parseBody } from "../lib/validate";
import { nowIso } from "../lib/time";
import { authMiddleware } from "../middleware/auth";

export const notificationRoutes = new Hono<AppEnv>();
notificationRoutes.use("*", authMiddleware);

notificationRoutes.get("/", async (c) => {
  const db = tenantDb(c);
  const user = c.get("user");
  const items = await all<{ id: string; title: string; body: string; status: string; read_at: string | null; created_at: string }>(
    db,
    `SELECT id, title, body, status, read_at, created_at FROM dd_notifications WHERE recipient_user_id = ? ORDER BY created_at DESC LIMIT 50`,
    user.id,
  );
  const unread = await one<{ n: number }>(db, `SELECT COUNT(*) AS n FROM dd_notifications WHERE recipient_user_id = ? AND read_at IS NULL`, user.id);
  return ok(c, {
    items: items.map((r) => ({ id: r.id, title: r.title, body: r.body, read: r.read_at != null, createdAt: r.created_at })),
    unread: unread?.n ?? 0,
  });
});

const readSchema = z.object({ ids: z.array(z.string()).optional() });

notificationRoutes.post("/read", async (c) => {
  const db = tenantDb(c);
  const user = c.get("user");
  const body = await parseBody(c, readSchema);
  const now = nowIso();
  if (body.ids && body.ids.length) {
    await runIn(db, body.ids, (ph) => `UPDATE dd_notifications SET read_at = ?, status = 'read' WHERE recipient_user_id = ? AND id IN (${ph}) AND read_at IS NULL`, { leading: [now, user.id] });
  } else {
    await run(db, `UPDATE dd_notifications SET read_at = ?, status = 'read' WHERE recipient_user_id = ? AND read_at IS NULL`, now, user.id);
  }
  return ok(c, { ok: true });
});
