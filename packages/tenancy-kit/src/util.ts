// tenancy-kit — tiện ích nhỏ dùng chung ở data-access layer.

/** Unix giây hiện tại (chuẩn timestamp toàn fleet — tránh Date string). */
export function nowSec(): number {
  return Math.floor(Date.now() / 1000);
}

/** Sinh id ngẫu nhiên (tùy chọn tiền tố), dùng crypto.randomUUID của Workers. */
export function genId(prefix = ""): string {
  const rnd = crypto.randomUUID().replace(/-/g, "");
  return prefix ? `${prefix}_${rnd}` : rnd;
}
