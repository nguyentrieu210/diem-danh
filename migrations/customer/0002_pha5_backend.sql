-- 0002_pha5_backend.sql — PHA 5: cột phục vụ auth + tương thích frontend.
-- CHẠY 1 LẦN (ALTER ADD COLUMN không idempotent). Local: npm run db:customer:migrate2:local

-- Auth: mật khẩu (schema gốc thiếu password_hash) + mã GV + môn dạy.
ALTER TABLE dd_users ADD COLUMN password_hash TEXT;
ALTER TABLE dd_users ADD COLUMN teacher_code TEXT;
ALTER TABLE dd_users ADD COLUMN subjects TEXT;

-- Lớp: phòng học + GVCN (denormalize để hiển thị nhanh; nguồn scope vẫn là dd_class_teachers).
ALTER TABLE dd_classes ADD COLUMN room TEXT;
ALTER TABLE dd_classes ADD COLUMN homeroom_teacher_id TEXT REFERENCES dd_users(id) ON DELETE SET NULL;

-- Học sinh: ghi chú.
ALTER TABLE dd_students ADD COLUMN note TEXT;

-- Buổi điểm danh: nhãn buổi tự do (Sáng/Chiều/Tiết X) + ghi chú + người tạo.
ALTER TABLE dd_sessions ADD COLUMN label TEXT;
ALTER TABLE dd_sessions ADD COLUMN note TEXT;
ALTER TABLE dd_sessions ADD COLUMN created_by TEXT REFERENCES dd_users(id) ON DELETE SET NULL;

-- Lịch sử chuyển lớp của học sinh (demo nhúng trong student.classHistory).
CREATE TABLE IF NOT EXISTS dd_class_transfers (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL REFERENCES dd_students(id) ON DELETE CASCADE,
  from_class_id TEXT REFERENCES dd_classes(id) ON DELETE SET NULL,
  to_class_id TEXT REFERENCES dd_classes(id) ON DELETE SET NULL,
  moved_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  moved_by TEXT REFERENCES dd_users(id) ON DELETE SET NULL,
  note TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_dd_class_transfers_student ON dd_class_transfers(student_id, moved_at);
CREATE UNIQUE INDEX IF NOT EXISTS uq_dd_users_teacher_code ON dd_users(teacher_code) WHERE teacher_code IS NOT NULL;

-- Định danh buổi theo mô hình frontend: (lớp, ngày, nhãn buổi) — thay index slot cũ
-- (tránh xung đột khi "Tiết 1"/"Tiết 2" cùng ngày cùng map shift='period').
DROP INDEX IF EXISTS uq_dd_sessions_slot;
CREATE UNIQUE INDEX IF NOT EXISTS uq_dd_sessions_class_date_label
  ON dd_sessions(class_id, session_date, COALESCE(label, ''));
