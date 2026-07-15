// Zod validate cho body/query — lỗi → ApiError VALIDATION_ERROR kèm details field-level.
import type { Context } from "hono";
import type { z } from "zod";
import { ApiError } from "./errors";

// Dùng z.output<S> (kiểu SAU khi áp .default()/.transform) — tránh field defaulted bị `| undefined`.
export async function parseBody<S extends z.ZodTypeAny>(c: Context, schema: S): Promise<z.output<S>> {
  let raw: unknown;
  try {
    raw = await c.req.json();
  } catch {
    throw new ApiError("VALIDATION_ERROR", 400, "Nội dung gửi lên không phải JSON hợp lệ.");
  }
  const r = schema.safeParse(raw);
  if (!r.success) throw new ApiError("VALIDATION_ERROR", 400, "Dữ liệu chưa hợp lệ.", r.error.flatten());
  return r.data;
}

export function parseQuery<S extends z.ZodTypeAny>(c: Context, schema: S): z.output<S> {
  const r = schema.safeParse(c.req.query());
  if (!r.success) throw new ApiError("VALIDATION_ERROR", 400, "Tham số không hợp lệ.", r.error.flatten());
  return r.data;
}
