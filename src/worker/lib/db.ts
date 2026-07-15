// Lớp helper mỏng trên TenantDb (tenancy-kit) — mọi route dùng one/all/run/batch,
// không gọi trực tiếp db.first/all/run để đồng nhất idiom (params variadic).
import type { TenantDb } from "../../../packages/tenancy-kit/src";

export type DB = TenantDb;
export type Row = Record<string, unknown>;

export async function one<T = Row>(db: DB, sql: string, ...params: unknown[]): Promise<T | null> {
  return db.first<T>(sql, params);
}

export async function all<T = Row>(db: DB, sql: string, ...params: unknown[]): Promise<T[]> {
  return db.all<T>(sql, params);
}

export async function run(db: DB, sql: string, ...params: unknown[]): Promise<{ rowsWritten: number }> {
  return db.run(sql, params);
}

export async function batch(db: DB, stmts: { sql: string; params?: unknown[] }[]): Promise<void> {
  return db.batch(stmts);
}

// D1 giới hạn số tham số ràng buộc mỗi câu lệnh (SQLITE_MAX_VARIABLE_NUMBER ~100).
// Danh sách id dài trong mệnh đề IN(...) PHẢI được chia lô, nếu không cả câu ném
// "D1_ERROR: too many SQL variables" và request 500 (→ frontend "Không tải được dữ liệu").
// Để chừa chỗ cho vài tham số cố định (leading/trailing) ta chọn lô 90.
export const D1_MAX_VARS = 90;

/** Chia mảng thành các lô ≤ size (bỏ qua mảng rỗng). */
export function chunk<T>(arr: readonly T[], size: number): T[][] {
  const step = size < 1 ? 1 : size;
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += step) out.push(arr.slice(i, i + step) as T[]);
  return out;
}

type InOpts = { leading?: unknown[]; trailing?: unknown[]; size?: number };

function inSize(ids: readonly string[], opts: InOpts): number {
  const lead = opts.leading?.length ?? 0;
  const trail = opts.trailing?.length ?? 0;
  return (opts.size ?? D1_MAX_VARS) - lead - trail;
}

/**
 * SELECT có mệnh đề IN(...) trên `ids`, tự chia `ids` thành lô an toàn với D1 rồi
 * NỐI kết quả các lô. `build(ph)` nhận chuỗi placeholder "?,?,.." và trả câu SQL đầy đủ.
 * `leading`/`trailing` là tham số cố định đứng TRƯỚC/SAU danh sách id trong câu SQL.
 * LƯU Ý: ORDER BY / LIMIT / DISTINCT chỉ đúng TRONG TỪNG LÔ — nếu cần đúng toàn cục,
 * hãy sort/slice/dedupe/gộp ở nơi gọi (xem state.ts, reports.ts).
 */
export async function selectIn<T = Row>(
  db: DB,
  ids: readonly string[],
  build: (placeholders: string) => string,
  opts: InOpts = {},
): Promise<T[]> {
  if (ids.length === 0) return [];
  const out: T[] = [];
  for (const part of chunk(ids, inSize(ids, opts))) {
    const ph = part.map(() => "?").join(",");
    out.push(...(await all<T>(db, build(ph), ...(opts.leading ?? []), ...part, ...(opts.trailing ?? []))));
  }
  return out;
}

/** Như selectIn nhưng cho câu ghi (UPDATE/DELETE) — chạy từng lô, cộng rowsWritten. */
export async function runIn(
  db: DB,
  ids: readonly string[],
  build: (placeholders: string) => string,
  opts: InOpts = {},
): Promise<{ rowsWritten: number }> {
  if (ids.length === 0) return { rowsWritten: 0 };
  let rowsWritten = 0;
  for (const part of chunk(ids, inSize(ids, opts))) {
    const ph = part.map(() => "?").join(",");
    const r = await run(db, build(ph), ...(opts.leading ?? []), ...part, ...(opts.trailing ?? []));
    rowsWritten += r.rowsWritten;
  }
  return { rowsWritten };
}
