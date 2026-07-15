// tenancy-kit — hai transport hiện thực TenantDb (ADR-001 §3, §5).
//
//  - bindingTransport: dùng D1 binding cục bộ (dev / tier isolated / khách được bind sẵn) — nhanh.
//  - restTransport:    gọi D1 REST API theo UUID — mô hình mặc định (app chung "cắm" vào DB khách).
//
// Cả hai cùng interface TenantDb → đổi qua lại KHÔNG sửa code nghiệp vụ.

import type { TenantDb, D1Row } from "./types";

/** Transport A — binding D1 cục bộ. Dùng khi app được bind sẵn DB của khách. */
export function bindingTransport(db: D1Database): TenantDb {
  const prep = (sql: string, params: unknown[]) =>
    params.length ? db.prepare(sql).bind(...params) : db.prepare(sql);
  return {
    kind: "binding",
    async first<T = D1Row>(sql: string, params: unknown[] = []): Promise<T | null> {
      return (await prep(sql, params).first<T>()) ?? null;
    },
    async all<T = D1Row>(sql: string, params: unknown[] = []): Promise<T[]> {
      return (await prep(sql, params).all<T>()).results ?? [];
    },
    async run(sql: string, params: unknown[] = []): Promise<{ rowsWritten: number }> {
      const r = await prep(sql, params).run();
      return { rowsWritten: r.meta?.changes ?? 0 };
    },
    async batch(statements): Promise<void> {
      await db.batch(statements.map((s) => prep(s.sql, s.params ?? [])));
    },
  };
}

/** Cấu hình transport REST — token PHẢI chỉ scope D1 (ADR-001 §5), chỉ dùng trong data-access layer. */
export interface RestTransportConfig {
  accountId: string;
  apiToken: string;
  databaseUuid: string;
  /** Override endpoint (dùng cho test). Mặc định api.cloudflare.com. */
  apiBase?: string;
  /** Override fetch (dùng cho test). */
  fetchImpl?: typeof fetch;
}

interface D1RestBatch<T> {
  results: T[];
  success: boolean;
  meta?: { changes?: number; rows_written?: number };
}
interface D1RestResponse<T> {
  success: boolean;
  errors?: { code: number; message: string }[];
  result?: D1RestBatch<T>[];
}

/** Transport B — D1 REST API theo UUID. reuse shape từ scripts/provision.mjs (/d1/database/{uuid}/query). */
export function restTransport(cfg: RestTransportConfig): TenantDb {
  const base = cfg.apiBase ?? "https://api.cloudflare.com/client/v4";
  const doFetch = cfg.fetchImpl ?? fetch;
  const url = `${base}/accounts/${cfg.accountId}/d1/database/${cfg.databaseUuid}/query`;

  async function exec<T>(sql: string, params: unknown[]): Promise<D1RestBatch<T>> {
    const res = await doFetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${cfg.apiToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ sql, params }),
    });
    const data = (await res.json()) as D1RestResponse<T>;
    if (!res.ok || data.success === false) {
      const msg =
        data.errors?.map((e) => `${e.code} ${e.message}`).join("; ") ?? `HTTP ${res.status}`;
      throw new Error(`tenancy-kit D1 REST lỗi: ${msg}`);
    }
    return data.result?.[0] ?? { results: [], success: true };
  }

  return {
    kind: "rest",
    async first<T = D1Row>(sql: string, params: unknown[] = []): Promise<T | null> {
      return (await exec<T>(sql, params)).results[0] ?? null;
    },
    async all<T = D1Row>(sql: string, params: unknown[] = []): Promise<T[]> {
      return (await exec<T>(sql, params)).results;
    },
    async run(sql: string, params: unknown[] = []): Promise<{ rowsWritten: number }> {
      const b = await exec(sql, params);
      return { rowsWritten: b.meta?.rows_written ?? b.meta?.changes ?? 0 };
    },
    async batch(statements): Promise<void> {
      // D1 REST /query nhận 1 câu — chạy tuần tự để giữ tham số hoá an toàn.
      for (const s of statements) await exec(s.sql, s.params ?? []);
    },
  };
}
