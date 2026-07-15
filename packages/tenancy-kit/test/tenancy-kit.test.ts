import { describe, it, expect } from "vitest";
import { Hono } from "hono";
import { appTable, normalizePrefix } from "../src/table";
import { restTransport, bindingTransport } from "../src/transport";
import { tenantResolver, tenantDb, defaultGetTenantKey } from "../src/resolver";
import type { TenantInfo } from "../src/types";

describe("appTable (tiền tố bảng theo app)", () => {
  it("gắn tiền tố + chuẩn hoá appKey", () => {
    expect(appTable("KeToan")("vouchers")).toBe("ketoan_vouchers");
    expect(appTable("san-xuat-nhua")("machine_logs")).toBe("san_xuat_nhua_machine_logs");
    expect(normalizePrefix("Quản-Lý Kho")).toBe("qu_n_l_kho");
  });
  it("từ chối tên bảng không hợp lệ (chống injection tên)", () => {
    expect(() => appTable("kho")("items; DROP TABLE x")).toThrow();
    expect(() => appTable("kho")("1bad")).toThrow();
  });
  it("từ chối appKey rỗng", () => {
    expect(() => appTable("---")("x")).toThrow();
  });
});

describe("restTransport (D1 REST theo UUID)", () => {
  function fakeFetch(recorder: { url?: string; body?: unknown }, payload: unknown, status = 200) {
    return (async (url: string, init: RequestInit) => {
      recorder.url = url;
      recorder.body = JSON.parse(init.body as string);
      return { ok: status < 400, status, json: async () => payload };
    }) as unknown as typeof fetch;
  }

  it("gọi đúng endpoint + gửi { sql, params } + parse results", async () => {
    const rec: { url?: string; body?: unknown } = {};
    const db = restTransport({
      accountId: "acc",
      apiToken: "tok",
      databaseUuid: "uuid1",
      fetchImpl: fakeFetch(rec, { success: true, result: [{ results: [{ id: 1, name: "A" }], success: true }] }),
    });
    const rows = await db.all("SELECT * FROM ketoan_x WHERE id=?", [1]);
    expect(rows).toEqual([{ id: 1, name: "A" }]);
    expect(rec.url).toContain("/accounts/acc/d1/database/uuid1/query");
    expect(rec.body).toEqual({ sql: "SELECT * FROM ketoan_x WHERE id=?", params: [1] });
    expect(db.kind).toBe("rest");
  });

  it("run đọc rows_written từ meta", async () => {
    const rec: { url?: string; body?: unknown } = {};
    const db = restTransport({
      accountId: "a",
      apiToken: "t",
      databaseUuid: "u",
      fetchImpl: fakeFetch(rec, { success: true, result: [{ results: [], success: true, meta: { rows_written: 3 } }] }),
    });
    expect(await db.run("INSERT ...", [])).toEqual({ rowsWritten: 3 });
  });

  it("ném lỗi khi CF trả success=false", async () => {
    const rec: { url?: string; body?: unknown } = {};
    const db = restTransport({
      accountId: "a",
      apiToken: "t",
      databaseUuid: "u",
      fetchImpl: fakeFetch(rec, { success: false, errors: [{ code: 7500, message: "boom" }] }, 200),
    });
    await expect(db.all("SELECT 1", [])).rejects.toThrow(/7500 boom/);
  });
});

describe("bindingTransport (D1 binding cục bộ)", () => {
  function fakeD1() {
    const log: { sql: string; params: unknown[] }[] = [];
    const mkStmt = (sql: string, params: unknown[]) => ({
      bind: (...p: unknown[]) => mkStmt(sql, p),
      first: async () => { log.push({ sql, params }); return { id: 1 }; },
      all: async () => { log.push({ sql, params }); return { results: [{ id: 1 }, { id: 2 }] }; },
      run: async () => { log.push({ sql, params }); return { meta: { changes: 2 } }; },
    });
    return { db: { prepare: (sql: string) => mkStmt(sql, []), batch: async () => {} } as unknown as D1Database, log };
  }

  it("truyền tham số qua .bind() và trả results", async () => {
    const f = fakeD1();
    const db = bindingTransport(f.db);
    expect(await db.all("SELECT ?", [5])).toEqual([{ id: 1 }, { id: 2 }]);
    expect(await db.run("UPDATE x SET a=?", [9])).toEqual({ rowsWritten: 2 });
    expect(f.log).toEqual([
      { sql: "SELECT ?", params: [5] },
      { sql: "UPDATE x SET a=?", params: [9] },
    ]);
    expect(db.kind).toBe("binding");
  });
});

describe("defaultGetTenantKey", () => {
  const mk = (headers: Record<string, string>) =>
    ({ req: { header: (k: string) => headers[k.toLowerCase()] } }) as any;
  it("ưu tiên header X-Tenant-Id", () => {
    expect(defaultGetTenantKey(mk({ "x-tenant-id": "acme" }))).toBe("acme");
  });
  it("fallback subdomain, bỏ www/localhost", () => {
    expect(defaultGetTenantKey(mk({ host: "acme.ketoan.kairo.vn" }))).toBe("acme");
    expect(defaultGetTenantKey(mk({ host: "www.kairo.vn" }))).toBeNull();
    expect(defaultGetTenantKey(mk({ host: "localhost:8787" }))).toBeNull();
  });
});

describe("tenantResolver (fail-closed + gắn TenantDb)", () => {
  const TENANTS: Record<string, TenantInfo> = {
    acme: { tenantId: "acme", isolationMode: "isolated", status: "active" },
    shared1: { tenantId: "shared1", isolationMode: "shared", customerDbUuid: "uuid-s1", status: "active" },
    frozen: { tenantId: "frozen", isolationMode: "shared", customerDbUuid: "x", status: "suspended" },
    gone: { tenantId: "gone", isolationMode: "shared", customerDbUuid: "x", status: "terminated" },
  };

  function buildApp() {
    const app = new Hono();
    app.use(
      "/api/*",
      tenantResolver({
        lookupTenant: async (key) => TENANTS[key] ?? null,
        // isolated / dev: dùng binding giả
        getBoundDb: (_c, info) =>
          info.isolationMode === "isolated"
            ? ({ prepare: () => ({ first: async () => ({ ok: 1 }), all: async () => ({ results: [] }), run: async () => ({ meta: {} }), bind() { return this; } }), batch: async () => {} } as unknown as D1Database)
            : null,
        // shared: transport REST với fetch giả
        restConfig: () => ({
          accountId: "acc",
          apiToken: "tok",
          fetchImpl: (async () => ({ ok: true, status: 200, json: async () => ({ success: true, result: [{ results: [{ n: 1 }], success: true }] }) })) as unknown as typeof fetch,
        }),
      })
    );
    app.get("/api/ping", (c) => c.json({ ok: true, kind: tenantDb(c).kind, tenant: c.get("tenant")!.tenantId }));
    return app;
  }

  const call = (path: string, tenant?: string) =>
    buildApp().request(path, { headers: tenant ? { "X-Tenant-Id": tenant } : {} });

  it("thiếu định danh khách → 400", async () => {
    const res = await call("/api/ping");
    expect(res.status).toBe(400);
  });
  it("khách không tồn tại → 404", async () => {
    expect((await call("/api/ping", "nobody")).status).toBe(404);
  });
  it("khách suspended → 402, terminated → 410", async () => {
    expect((await call("/api/ping", "frozen")).status).toBe(402);
    expect((await call("/api/ping", "gone")).status).toBe(410);
  });
  it("isolated → dùng binding transport", async () => {
    const res = await call("/api/ping", "acme");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, kind: "binding", tenant: "acme" });
  });
  it("shared có customerDbUuid → dùng REST transport", async () => {
    const res = await call("/api/ping", "shared1");
    expect(await res.json()).toMatchObject({ kind: "rest", tenant: "shared1" });
  });
});
