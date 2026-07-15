import type { Context } from "hono";

export function ipOf(c: Context): string | null {
  return c.req.header("cf-connecting-ip") ?? null;
}

export function uaOf(c: Context): string | null {
  return c.req.header("user-agent") ?? null;
}
