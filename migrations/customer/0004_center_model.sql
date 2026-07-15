-- 0004_center_model.sql — v0.4: mô hình trung tâm (1 HS nhiều lớp + học phí + báo nghỉ). CHẠY 1 LẦN.

-- Ghi danh HS ↔ lớp (nhiều-nhiều) + HỌC PHÍ theo từng lớp của từng HS.
CREATE TABLE IF NOT EXISTS dd_enrollments (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL REFERENCES dd_students(id) ON DELETE CASCADE,
  class_id TEXT NOT NULL REFERENCES dd_classes(id) ON DELETE CASCADE,
  fee_status TEXT NOT NULL DEFAULT 'unpaid' CHECK (fee_status IN ('unpaid', 'paid', 'partial', 'waived')),
  fee_amount INTEGER NOT NULL DEFAULT 0,
  fee_note TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'left')),
  joined_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (student_id, class_id)
);
CREATE INDEX IF NOT EXISTS idx_dd_enroll_class ON dd_enrollments(class_id, status);
CREATE INDEX IF NOT EXISTS idx_dd_enroll_student ON dd_enrollments(student_id, status);

-- Backfill: mỗi HS hiện có → 1 ghi danh vào lớp đang gán.
INSERT OR IGNORE INTO dd_enrollments (id, student_id, class_id, created_at)
  SELECT lower(hex(randomblob(16))), id, class_id, created_at FROM dd_students WHERE class_id IS NOT NULL AND class_id <> '';

-- Báo nghỉ + dự định bù.
CREATE TABLE IF NOT EXISTS dd_leave_requests (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL REFERENCES dd_students(id) ON DELETE CASCADE,
  class_id TEXT REFERENCES dd_classes(id) ON DELETE SET NULL,
  leave_date TEXT NOT NULL,
  makeup_date TEXT,
  reason TEXT,
  status TEXT NOT NULL DEFAULT 'reported' CHECK (status IN ('reported', 'made_up', 'cancelled')),
  created_by TEXT REFERENCES dd_users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_dd_leave_student ON dd_leave_requests(student_id, leave_date);
CREATE INDEX IF NOT EXISTS idx_dd_leave_class ON dd_leave_requests(class_id, leave_date);
