// Envelope response bất biến: thành công { ok:true, data } · lỗi { ok:false, error:{code,message,details?} }.
import type { Context } from "hono";
import { ApiError, messageFor } from "./errors";
import type { HttpStatus } from "../types";

export function ok<T>(c: Context, data: T, status: 200 | 201 = 200) {
  return c.json({ ok: true, data }, status);
}

export function fail(c: Context, code: string, status: HttpStatus = 400, details?: unknown) {
  return c.json({ ok: false, error: { code, message: messageFor(code), details } }, status);
}

/** Bắt tập trung qua app.onError — route chỉ cần throw ApiError. */
export function fromError(c: Context, e: unknown) {
  if (e instanceof ApiError) {
    return c.json(
      { ok: false, error: { code: e.code, message: messageFor(e.code, e.message), details: e.details } },
      e.status as HttpStatus,
    );
  }
  console.error("DiemDanh unhandled error:", e);
  return c.json({ ok: false, error: { code: "INTERNAL", message: messageFor("INTERNAL") } }, 500);
}
