// Middleware xác thực — đọc token (cookie dd_sid hoặc Authorization: Bearer) → user vào context.
// PHẢI chạy SAU tenantResolver (cần tenantDb để tra dd_auth_sessions).
import type { MiddlewareHandler } from "hono";
import { getCookie } from "hono/cookie";
import { tenantDb } from "../../../packages/tenancy-kit/src";
import { getSessionUser } from "../lib/session";
import { ApiError } from "../lib/errors";
import type { AppEnv } from "../types";

export const SESSION_COOKIE = "dd_sid";

function tokenFrom(c: Parameters<MiddlewareHandler<AppEnv>>[0]): string | null {
  const auth = c.req.header("authorization");
  if (auth && auth.toLowerCase().startsWith("bearer ")) return auth.slice(7).trim();
  return getCookie(c, SESSION_COOKIE) ?? null;
}

export const authMiddleware: MiddlewareHandler<AppEnv> = async (c, next) => {
  const token = tokenFrom(c);
  if (!token) throw new ApiError("UNAUTHENTICATED", 401);
  const user = await getSessionUser(tenantDb(c), token);
  if (!user) throw new ApiError("UNAUTHENTICATED", 401);
  c.set("user", user);
  c.set("sessionToken", token);
  await next();
};
