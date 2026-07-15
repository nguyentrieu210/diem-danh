// tenancy-kit — quy ước tiền tố bảng theo app (ADR-001 §5).
//
// Trong DB CHUNG của 1 khách, mỗi app đặt bảng với tiền tố "<appKey>_" để không đụng tên
// (vd ketoan_vouchers, kho_items). Buộc mọi truy cập bảng đi qua helper này để nhất quán.

/** Chuẩn hoá appKey thành tiền tố hợp lệ (a-z0-9_). */
export function normalizePrefix(appKey: string): string {
  const p = appKey
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  if (!p) throw new Error(`tenancy-kit: appKey rỗng/không hợp lệ để làm tiền tố bảng: "${appKey}".`);
  return p;
}

/**
 * Tạo hàm đặt tên bảng cho 1 app.
 * @example const t = appTable("ketoan"); t("vouchers") // "ketoan_vouchers"
 */
export function appTable(appKey: string): (name: string) => string {
  const prefix = normalizePrefix(appKey);
  return (name: string): string => {
    if (!/^[a-z][a-z0-9_]*$/.test(name)) {
      throw new Error(`tenancy-kit: tên bảng không hợp lệ "${name}" (chỉ [a-z][a-z0-9_]*).`);
    }
    return `${prefix}_${name}`;
  };
}
