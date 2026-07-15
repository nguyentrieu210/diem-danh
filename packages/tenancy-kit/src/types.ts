// tenancy-kit — kiểu dữ liệu lõi cho mô hình database-per-KHÁCH (ADR-001).
//
// Mỗi khách có 1 D1 riêng; app dùng chung "cắm" vào D1 đó qua transport (REST hoặc binding).
// Kit KHÔNG biết Env cụ thể của app — mọi thứ đi qua closure/options (giống platform-kit).

/** Chế độ cách ly của khách (ADR-001 §2). */
export type IsolationMode = "shared" | "isolated";

/** Trạng thái vòng đời của khách (map từ control plane). */
export type TenantStatus = "active" | "suspended" | "terminated";

/** Thông tin 1 khách do control plane trả về (hoặc lấy từ KV cache). */
export interface TenantInfo {
  /** Mã khách (dùng làm khóa resolve + telemetry). */
  tenantId: string;
  isolationMode: IsolationMode;
  /** UUID D1 database của khách — bắt buộc khi truy cập qua REST (tier shared). */
  customerDbUuid?: string;
  /** Danh sách appKey khách đã bật theo gói (entitlement). */
  enabledApps?: string[];
  status?: TenantStatus;
}

export type D1Row = Record<string, unknown>;

/** Một câu lệnh đã tham số hoá cho batch. */
export interface TenantStatement {
  sql: string;
  params?: unknown[];
}

/**
 * Cổng dữ liệu TRỪU TƯỢNG của 1 khách — transport-agnostic.
 * Business code chỉ gọi qua interface này; đổi transport (REST ↔ binding)
 * KHÔNG phải sửa code nghiệp vụ (ADR-001 §5 — "transport swappable").
 */
export interface TenantDb {
  /** Transport đang dùng — để log/telemetry. */
  readonly kind: "binding" | "rest";
  first<T = D1Row>(sql: string, params?: unknown[]): Promise<T | null>;
  all<T = D1Row>(sql: string, params?: unknown[]): Promise<T[]>;
  run(sql: string, params?: unknown[]): Promise<{ rowsWritten: number }>;
  batch(statements: TenantStatement[]): Promise<void>;
}

/** Ngữ cảnh khách đã resolve, gắn vào Hono context dưới khóa "tenant". */
export interface TenantContext extends TenantInfo {
  db: TenantDb;
}

// Cho phép c.set("tenant", ...) / c.get("tenant") được gõ kiểu trong app nhúng kit.
declare module "hono" {
  interface ContextVariableMap {
    tenant: TenantContext;
  }
}
