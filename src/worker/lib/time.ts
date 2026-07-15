// Thời gian — lưu UTC ISO (so sánh chuỗi = so sánh thời gian trong SQLite).

/** 'YYYY-MM-DDTHH:MM:SSZ' UTC (bỏ mili-giây cho gọn, đồng nhất với cột TEXT). */
export function nowIso(): string {
  return new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
}

/** now + ms → ISO UTC (dùng cho expires_at của phiên). */
export function expiryIso(ms: number): string {
  return new Date(Date.now() + ms).toISOString().replace(/\.\d{3}Z$/, "Z");
}

/** 'YYYY-MM-DD' theo giờ Việt Nam (UTC+7) — ngày nghiệp vụ điểm danh. */
export function todayVN(): string {
  return new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);
}
