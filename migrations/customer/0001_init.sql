PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS dd_users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  phone TEXT,
  role TEXT NOT NULL CHECK (role IN ('admin', 'principal', 'homeroom_teacher', 'subject_teacher', 'staff')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'locked')),
  last_login_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS dd_classes (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  grade INTEGER NOT NULL CHECK (grade BETWEEN 1 AND 12),
  school_year TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS dd_students (
  id TEXT PRIMARY KEY,
  student_code TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  class_id TEXT NOT NULL REFERENCES dd_classes(id) ON DELETE RESTRICT,
  date_of_birth TEXT,
  gender TEXT CHECK (gender IN ('male', 'female', 'other')),
  guardian_name TEXT,
  guardian_phone TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'transferred', 'graduated', 'inactive')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS dd_class_teachers (
  class_id TEXT NOT NULL REFERENCES dd_classes(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES dd_users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('homeroom', 'subject', 'assistant')),
  subject TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (class_id, user_id, role)
);

CREATE TABLE IF NOT EXISTS dd_terms (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  school_year TEXT NOT NULL,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('planned', 'active', 'closed')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (name, school_year)
);

CREATE TABLE IF NOT EXISTS dd_sessions (
  id TEXT PRIMARY KEY,
  class_id TEXT NOT NULL REFERENCES dd_classes(id) ON DELETE RESTRICT,
  term_id TEXT REFERENCES dd_terms(id) ON DELETE SET NULL,
  session_date TEXT NOT NULL,
  shift TEXT NOT NULL CHECK (shift IN ('morning', 'afternoon', 'evening', 'period')),
  period_no INTEGER,
  subject TEXT,
  teacher_id TEXT REFERENCES dd_users(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'submitted', 'approved', 'locked')),
  submitted_at TEXT,
  approved_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_dd_sessions_slot
  ON dd_sessions(class_id, session_date, shift, COALESCE(period_no, 0), COALESCE(subject, ''));

CREATE TABLE IF NOT EXISTS dd_attendance (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES dd_sessions(id) ON DELETE CASCADE,
  student_id TEXT NOT NULL REFERENCES dd_students(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK (status IN ('present', 'late', 'absent', 'excused')),
  check_in_at TEXT,
  minutes_late INTEGER NOT NULL DEFAULT 0 CHECK (minutes_late >= 0),
  note TEXT,
  marked_by TEXT REFERENCES dd_users(id) ON DELETE SET NULL,
  marked_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (session_id, student_id)
);

CREATE TABLE IF NOT EXISTS dd_auth_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES dd_users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  ip_address TEXT,
  user_agent TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS dd_login_attempts (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  ip_address TEXT,
  success INTEGER NOT NULL CHECK (success IN (0, 1)),
  reason TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS dd_audit_logs (
  id TEXT PRIMARY KEY,
  actor_user_id TEXT REFERENCES dd_users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  before_json TEXT,
  after_json TEXT,
  ip_address TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS dd_notifications (
  id TEXT PRIMARY KEY,
  recipient_user_id TEXT REFERENCES dd_users(id) ON DELETE CASCADE,
  channel TEXT NOT NULL CHECK (channel IN ('in_app', 'email', 'sms', 'zalo')),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'sent', 'failed', 'read')),
  sent_at TEXT,
  read_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS dd_files (
  id TEXT PRIMARY KEY,
  owner_user_id TEXT REFERENCES dd_users(id) ON DELETE SET NULL,
  r2_key TEXT NOT NULL UNIQUE,
  filename TEXT NOT NULL,
  content_type TEXT,
  size_bytes INTEGER NOT NULL DEFAULT 0 CHECK (size_bytes >= 0),
  purpose TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS dd_import_runs (
  id TEXT PRIMARY KEY,
  entity_type TEXT NOT NULL,
  source_file_id TEXT REFERENCES dd_files(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'completed', 'failed', 'rolled_back')),
  total_rows INTEGER NOT NULL DEFAULT 0,
  success_rows INTEGER NOT NULL DEFAULT 0,
  error_rows INTEGER NOT NULL DEFAULT 0,
  error_json TEXT,
  created_by TEXT REFERENCES dd_users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  finished_at TEXT
);

CREATE TABLE IF NOT EXISTS dd_counters (
  name TEXT PRIMARY KEY,
  value INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS dd_settings (
  key TEXT PRIMARY KEY,
  value_json TEXT NOT NULL,
  updated_by TEXT REFERENCES dd_users(id) ON DELETE SET NULL,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_dd_students_class_status ON dd_students(class_id, status);
CREATE INDEX IF NOT EXISTS idx_dd_sessions_class_date ON dd_sessions(class_id, session_date);
CREATE INDEX IF NOT EXISTS idx_dd_attendance_student ON dd_attendance(student_id, status);
CREATE INDEX IF NOT EXISTS idx_dd_attendance_session_status ON dd_attendance(session_id, status);
CREATE INDEX IF NOT EXISTS idx_dd_audit_logs_entity ON dd_audit_logs(entity_type, entity_id, created_at);
CREATE INDEX IF NOT EXISTS idx_dd_notifications_recipient ON dd_notifications(recipient_user_id, status, created_at);
CREATE INDEX IF NOT EXISTS idx_dd_import_runs_entity ON dd_import_runs(entity_type, status, created_at);
