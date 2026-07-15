// Upload/serve ảnh qua R2. Key phẳng (không '/') để route param đơn giản.
import { Hono } from "hono";
import { tenantDb } from "../../../packages/tenancy-kit/src";
import type { AppEnv } from "../types";
import { ok } from "../lib/respond";
import { ApiError } from "../lib/errors";
import { run } from "../lib/db";
import { genId } from "../lib/ids";
import { nowIso } from "../lib/time";
import { authMiddleware } from "../middleware/auth";
import { ipOf } from "../lib/http";
import { writeAudit } from "../lib/audit";

export const fileRoutes = new Hono<AppEnv>();

const MAX_BYTES = 5 * 1024 * 1024; // 5MB
const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif" };

// POST /api/files (multipart 'file', field 'purpose') — cần đăng nhập.
fileRoutes.post("/", authMiddleware, async (c) => {
  const db = tenantDb(c);
  const user = c.get("user");
  const form = await c.req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) throw new ApiError("VALIDATION_ERROR", 400, "Thiếu tệp tải lên.");
  if (!ALLOWED.has(file.type)) throw new ApiError("VALIDATION_ERROR", 400, "Chỉ nhận ảnh JPG/PNG/WEBP/GIF.");
  if (file.size > MAX_BYTES) throw new ApiError("VALIDATION_ERROR", 400, "Ảnh vượt quá 5MB.");
  const purpose = (form?.get("purpose") as string) || "avatar";

  const key = `${purpose}_${genId()}.${EXT[file.type] ?? "bin"}`;
  const buf = await file.arrayBuffer();
  await c.env.FILES.put(key, buf, { httpMetadata: { contentType: file.type } });
  await run(
    db,
    `INSERT INTO dd_files (id, owner_user_id, r2_key, filename, content_type, size_bytes, purpose, created_at) VALUES (?,?,?,?,?,?,?,?)`,
    genId("file"), user.id, key, file.name.slice(0, 200), file.type, file.size, purpose, nowIso(),
  );
  await writeAudit(db, { action: "file.upload", actor_user_id: user.id, entity_type: "File", entity_id: key, ip: ipOf(c) });
  return ok(c, { key, url: `/api/files/${key}` }, 201);
});

// GET /api/files/:key — serve (cần đăng nhập). Cache ngắn.
fileRoutes.get("/:key", authMiddleware, async (c) => {
  const key = c.req.param("key");
  const obj = await c.env.FILES.get(key);
  if (!obj) throw new ApiError("NOT_FOUND", 404);
  const headers = new Headers();
  headers.set("content-type", obj.httpMetadata?.contentType ?? "application/octet-stream");
  headers.set("cache-control", "private, max-age=3600");
  return new Response(obj.body, { headers });
});
