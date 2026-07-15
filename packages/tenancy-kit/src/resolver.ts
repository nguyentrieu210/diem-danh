// tenancy-kit — middleware resolve khách + dựng TenantDb (ADR-001 §3, §5).
//
// Chạy ĐẦU chuỗi (sau auth nếu cần user). Rút định danh khách → tra control plane →
// dựng transport phù hợp → gắn TenantContext vào c.set("tenant"). FAIL-CLOSED tuyệt đối:
// thiếu khách / không tra được / không dựng được DB đều TỪ CHỐI request.

import type { Context, MiddlewareHandler } from "hono";
import type { TenantInfo, TenantContext, TenantDb } from "./types";
import { bindingTransport, restTransport, type RestTransportConfig } from "./transport";

export interface TenantResolverOptions {
  /**
   * Tra thông tin khách (control plane / KV cache). BẮT BUỘC.
   * Trả null nếu không tồn tại → fail-closed 404.
   */
  lookupTenant: (tenantKey: string, c: Context) => Promise<TenantInfo | null>;
  /**
   * Rút định danh khách từ request. Mặc định: header X-Tenant-Id, rồi subdomain.
   */
  getTenantKey?: (c: Context) => string | null;
  /**
   * Cấu hình transport REST (accountId + token D1-scoped). BẮT BUỘC nếu có khách
   * truy cập qua customerDbUuid (tier shared). databaseUuid được điền theo từng khách.
   */
  restConfig?: (c: Context) => Omit<RestTransportConfig, "databaseUuid">;
  /**
   * Trả binding D1 cục bộ của khách nếu app được bind sẵn (dev / tier isolated).
   * Ưu tiên hơn REST khi có (nhanh hơn).
   */
  getBoundDb?: (c: Context, tenant: TenantInfo) => D1Database | null;
  /**
   * `true` (mặc định) — FAIL-CLOSED: thiếu khách / không tra được / không dựng được DB → từ chối.
   * `false` — SOFT: các trường hợp đó **đi tiếp** không set tenant (dùng cho giai đoạn migrate
   * single-tenant → pooled, để route fallback binding qua cdb). Suspended/terminated VẪN chặn.
   */
  strict?: boolean;
}

export function tenantResolver(opts: TenantResolverOptions): MiddlewareHandler {
  const getKey = opts.getTenantKey ?? defaultGetTenantKey;
  const strict = opts.strict ?? true;
  return async (c, next) => {
    const key = getKey(c);
    if (!key) {
      if (!strict) { await next(); return; }
      return fail(c, "TENANT_REQUIRED", 400, "Thiếu định danh khách (subdomain hoặc header X-Tenant-Id).");
    }

    const info = await opts.lookupTenant(key, c);
    if (!info) {
      if (!strict) { await next(); return; }
      return fail(c, "TENANT_NOT_FOUND", 404, `Không tìm thấy khách "${key}".`);
    }
    if (info.status === "terminated") return fail(c, "TENANT_TERMINATED", 410, "Tài khoản khách đã chấm dứt.");
    if (info.status === "suspended") return fail(c, "TENANT_SUSPENDED", 402, "Tài khoản khách đang bị tạm ngưng.");

    const db = buildTenantDb(c, info, opts);
    if (!db) {
      if (!strict) { await next(); return; }
      return fail(c, "TENANT_DB_UNRESOLVED", 500, "Không dựng được kết nối DB của khách (fail-closed).");
    }

    c.set("tenant", { ...info, db });
    await next();
    return; // MiddlewareHandler trả void — không trả Response khi đi tiếp.
  };
}

function buildTenantDb(c: Context, info: TenantInfo, opts: TenantResolverOptions): TenantDb | null {
  const bound = opts.getBoundDb?.(c, info) ?? null;
  if (bound) return bindingTransport(bound);
  if (info.customerDbUuid && opts.restConfig) {
    return restTransport({ ...opts.restConfig(c), databaseUuid: info.customerDbUuid });
  }
  return null; // fail-closed: không có đường an toàn tới DB khách.
}

/** Mặc định: header X-Tenant-Id, rồi subdomain đầu tiên của host (bỏ www/localhost). */
export function defaultGetTenantKey(c: Context): string | null {
  const header = c.req.header("X-Tenant-Id");
  if (header && header.trim()) return header.trim();
  const host = (c.req.header("host") ?? "").toLowerCase();
  const sub = host.split(":")[0].split(".")[0];
  return sub && sub !== "www" && sub !== "localhost" ? sub : null;
}

/** Lấy TenantContext đã resolve trong route (ném lỗi nếu resolver chưa chạy). */
export function tenantFromContext(c: Context): TenantContext {
  const t = c.get("tenant");
  if (!t) throw new Error("tenancy-kit: tenantResolver chưa chạy trước route này — context 'tenant' rỗng.");
  return t;
}

/** Tiện: lấy thẳng TenantDb của khách hiện tại. */
export function tenantDb(c: Context): TenantDb {
  return tenantFromContext(c).db;
}

function fail(c: Context, code: string, status: 400 | 402 | 404 | 410 | 500, message: string) {
  return c.json({ ok: false, error: { code, message } }, status);
}
