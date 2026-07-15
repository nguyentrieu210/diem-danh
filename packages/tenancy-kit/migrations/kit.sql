-- tenancy-kit — bảng nền chạy trong D1 CHUNG của MỖI khách (ADR-001).
-- Idempotent: chạy lại an toàn. Executor nối file này khi provision D1 của khách.

-- Theo dõi app nào đã "cắm vào" DB của khách + version migration đã chạy.
-- "Bật app cho khách" (PlatformAdmin) lần đầu = chạy migration app + ghi 1 dòng ở đây.
CREATE TABLE IF NOT EXISTS _installed_apps (
  app_key      TEXT PRIMARY KEY,
  version      TEXT,
  installed_at INTEGER NOT NULL
);
