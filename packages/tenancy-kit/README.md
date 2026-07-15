# @appweb/tenancy-kit

Kit dùng chung cho **mô hình database-per-KHÁCH** (ADR-001 — `docs/ADR_001_POOLED_SAAS_MULTITENANT.md` ở repo canon).

> Cài đặt: **copy thư mục `packages/tenancy-kit` vào repo app** (vendored như `platform-kit`), import qua đường dẫn tương đối `../../packages/tenancy-kit/src/<module>`. Không build — consume raw `.ts`, Vite/wrangler bundle cùng worker.

## Mô hình
- Mỗi khách có **1 D1 riêng**; mọi app khách dùng **cắm chung** vào D1 đó (bảng tiền tố theo app).
- App = **Worker dùng chung** (deploy 1 lần). Truy cập D1 khách qua **transport swappable**:
  - `restTransport` — D1 REST API theo UUID (mặc định, ADR-001).
  - `bindingTransport` — D1 binding cục bộ (dev / tier isolated / khách bind sẵn).
- Đổi transport **không** phải sửa code nghiệp vụ.

## API
| Module | Xuất |
|---|---|
| `resolver` | `tenantResolver(opts)` middleware · `tenantFromContext(c)` · `tenantDb(c)` · `defaultGetTenantKey` |
| `transport` | `restTransport(cfg)` · `bindingTransport(db)` · type `RestTransportConfig` |
| `table` | `appTable(appKey)` → `(name)=>"<app>_<name>"` · `normalizePrefix` |
| `types` | `TenantInfo` · `TenantContext` · `TenantDb` · `IsolationMode` |
| `util` | `nowSec()` · `genId(prefix?)` |

## Dùng trong worker (ví dụ)
```ts
import { tenantResolver, tenantDb, appTable } from "../../packages/tenancy-kit/src/index";

app.use("/api/*", tenantResolver({
  lookupTenant: async (key, c) => lookupFromControlPlane(key, c.env),   // → TenantInfo | null
  restConfig: (c) => ({ accountId: c.env.CF_ACCOUNT_ID, apiToken: c.env.D1_TOKEN }),
  getBoundDb: (c) => c.env.CUSTOMER_DB ?? null,                          // dev/isolated: dùng binding
}));

const t = appTable("ketoan");
app.get("/api/vouchers", async (c) => {
  const rows = await tenantDb(c).all(`SELECT * FROM ${t("vouchers")} LIMIT ?`, [50]);
  return c.json({ ok: true, data: rows });
});
```

## Bất biến (ADR-001 §5)
- Token REST **chỉ scope D1**, chỉ dùng trong data-access layer (cân nhắc tách data-gateway worker).
- Resolver **fail-closed**: thiếu khách / không tra được / không dựng được DB → từ chối.
- Mọi bảng pooled đặt **tiền tố theo app**; không truy vấn D1 ngoài `tenantDb(c)`.

## Migration
`migrations/kit.sql` — bảng `_installed_apps` chạy trong D1 của mỗi khách (executor nối khi provision).
