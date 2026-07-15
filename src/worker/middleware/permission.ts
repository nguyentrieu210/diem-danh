// Chặn theo vai trò. Đặt SAU authMiddleware.
import type { MiddlewareHandler } from "hono";
import { ApiError } from "../lib/errors";
import type { AppEnv } from "../types";

export const requireAdmin: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (c.get("user").appRole !== "admin") throw new ApiError("PERMISSION_DENIED", 403);
  await next();
};
