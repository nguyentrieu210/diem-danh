# Thiết kế kỹ thuật — Điểm Danh (PHA 3)

> Dịch BRD → thiết kế code-ready. Artifact chính: **Field Ledger 9 cột/bảng** + **API routes** + **state machine** + **migration SQL** (dạng văn bản, chưa thực thi).
> Nguồn: `BRD.md` (cùng thư mục), `backend-contract.md`, `field-ledger.md`, ADR-001, bản mẫu `CRM/packages/tenancy-kit`.
> Trạng thái: **CHỜ DUYỆT (Cổng 3)**. Ngày: 2026-07-13.

---

## 0. Kiến trúc & tenancy (ADR-001, tier `shared`)

- **1 Worker dùng chung** phục vụ mọi trường; **mỗi trường 1 D1 riêng**; bảng tiền tố **`dd_`** (`appTable("diem-danh")`).
- **Data-access layer bắt buộc:** mọi query D1 đi qua `tenantDb(c)` của **tenancy-kit** (vendored vào `packages/tenancy-kit`), KHÔNG route nào gọi D1 REST trực tiếp.
  - `tenantResolver()` middleware resolve `customer_db_uuid` theo session/host → **fail-closed** nếu thiếu (từ chối request, không fallback DB mặc định).
  - Transport **swappable**: `restTransport` (prod, D1 REST theo UUID) ↔ `bindingTransport` (dev/`CUSTOMER_DB` binding) — không đổi code nghiệp vụ.
- **Cách ly trường↔trường = VẬT LÝ** (mỗi trường 1 D1). Trong query **KHÔNG có `tenant_id`**. `scopeWhere(session)` chỉ lo scope **trong 1 trường** (teacher → lớp được phân công).

### ⚠️ KHOẢNG LỆCH P0 — phải báo user & xử đúng ở PHA 4
`templates/scaffold.mjs` HIỆN sinh khung **2-D1 single-tenant CŨ** (`PLATFORM_DB` + `CUSTOMER_DB`) — **KHÔNG phải kiến trúc `shared` đích**. Với app này (`shared`) sẽ:
1. Chạy scaffold để lấy khung chuẩn (frontend/worker/verify/CI), **nhưng**
2. **Vendor `tenancy-kit`** từ `CRM/packages/tenancy-kit` (copy nguyên, import `../../packages/tenancy-kit/src/index`) — KHÔNG viết tay resolver.
3. Bọc `app.use("/api/*", tenantResolver({...}))`; mọi route dùng `tenantDb(c)` + `appTable("diem-danh")`.
4. **KHÔNG** `wrangler d1 create diem-danh-customer` per-app — D1/trường do **control-plane provisioning** tạo (dev thì dùng 1 D1 local qua `bindingTransport`).
5. `/api/health` = `SELECT 1` qua `tenantDb(c)` + R2 head.

---

## 1. Cột hệ thống chuẩn (áp mọi bảng — không khai lại từng dòng)

Mọi bảng `dd_*`: `id` TEXT uuid PK · `created_at` · `updated_at` (optimistic lock) · `created_by` FK→dd_users. Bảng soft-delete thêm `deleted_at`. Bảng có mã thêm `code`/`ma_*` (code-auto UNIQUE qua `dd_counters`). Bảng có demo seed thêm `is_demo` INTEGER 0/1.

---

## 2. FIELD LEDGER (9 cột — PHA 5 dịch máy móc)

### 2.1 `dd_users` — Tài khoản
| Field | D1 | Ràng buộc | Zod | UI | Validate | Autofill | Quyền | Nghiệp vụ |
|---|---|---|---|---|---|---|---|---|
| ma_gv | TEXT | UNIQUE | `z.string()` | code-auto | — | counter `GV` | all/không | Mã GV tự sinh GV0001 (chỉ user role teacher) |
| ho_ten | TEXT | NOT NULL | `z.string().min(2).max(120)` | text `*` | `hoTen`: "Nhập họ tên (≥2 ký tự)" | — | all/admin | Tên hiển thị |
| username | TEXT | UNIQUE NOT NULL | `z.string().min(3).max(50)` | text `*` | `username`: "Tên đăng nhập ≥3 ký tự, không dấu cách" | — | all/admin | Đăng nhập |
| password_hash | TEXT | NOT NULL | — (server) | — | — | — | không/chính chủ | Hash argon2/bcrypt, không lộ |
| role | TEXT | NOT NULL DEFAULT 'teacher' | `z.enum(['admin','teacher'])` | select-enum [Quản trị/Giáo viên] | — | — | all/admin | Phân quyền gốc |
| sdt | TEXT | — | `z.string().regex(vnPhone).optional()` | phone | `vnPhone` | — | all/admin+chính chủ | Liên hệ |
| email | TEXT | — | `z.string().email().optional()` | text | email | — | all/admin+chính chủ | (tùy chọn) |
| avatar_key | TEXT | — | `z.string().optional()` | image | mime/size | — | all/chính chủ | Ảnh đại diện (R2) |
| is_active | INTEGER | DEFAULT 1 | `z.boolean()` | switch | — | — | all/admin | Khóa/mở tài khoản |

### 2.2 `dd_classes` — Lớp học
| Field | D1 | Ràng buộc | Zod | UI | Validate | Autofill | Quyền | Nghiệp vụ |
|---|---|---|---|---|---|---|---|---|
| ma_lop | TEXT | UNIQUE NOT NULL | `z.string().min(1)` | text `*` | `maLop`: "Nhập mã lớp (vd 10A1)" | gợi ý từ khối+tên | all/admin | Mã lớp (nhập tay, vd 10A1) |
| ten_lop | TEXT | NOT NULL | `z.string().min(1).max(50)` | text `*` | "Nhập tên lớp" | — | all/admin | Tên hiển thị |
| khoi | INTEGER | NOT NULL | `z.number().int().min(1).max(12)` | select-enum [6..12] | "Chọn khối" | — | all/admin | Khối (6–12) |
| nam_hoc | TEXT | NOT NULL | `z.string().regex(/^\d{4}-\d{4}$/)` | select-enum (năm học) | "Định dạng 2026-2027" | năm học hiện hành từ dd_settings | all/admin | Năm học |
| gvcn_user_id | TEXT | FK→dd_users.id | `z.string().optional()` | link-field→dd_users(role=teacher) | FK tồn tại | — | all/admin | GVCN; thiếu → +Thêm GV mở form gốc |
| si_so | — (derived) | — | — | — | — | COUNT students dang_hoc | all/all | Sĩ số tính động, không lưu |

### 2.3 `dd_students` — Học sinh
| Field | D1 | Ràng buộc | Zod | UI | Validate | Autofill | Quyền | Nghiệp vụ |
|---|---|---|---|---|---|---|---|---|
| ma_hs | TEXT | UNIQUE NOT NULL | `z.string()` | code-auto | — | counter `HS:<nam_hoc>` | all/không | Mã HS tự sinh |
| ho_ten | TEXT | NOT NULL | `z.string().min(2).max(120)` | text `*` | `hoTen` | từ import Excel | all(scope)/admin+GVCN | Tên HS |
| ngay_sinh | TEXT | — | `z.string().date().optional()` | date | không tương lai | từ import | all(scope)/admin+GVCN | Ngày sinh |
| gioi_tinh | TEXT | — | `z.enum(['nam','nu','khac']).optional()` | radio-group [Nam/Nữ/Khác] | — | từ import | all(scope)/admin+GVCN | Giới tính |
| class_id | TEXT | FK→dd_classes.id NOT NULL | `z.string().min(1)` | link-field→dd_classes `*` | FK + quyền | lớp đang xem | all(scope)/admin+GVCN | Lớp hiện tại; đổi = chuyển lớp (giữ lịch sử) |
| ten_phu_huynh | TEXT | — | `z.string().max(120).optional()` | text | — | từ import | all(scope)/admin+GVCN | Phụ huynh |
| sdt_phu_huynh | TEXT | — | `z.string().regex(vnPhone).optional()` | phone | `vnPhone` | từ import | all(scope)/admin+GVCN | Liên hệ phụ huynh (bấm gọi/Zalo) |
| dia_chi | TEXT | — | `z.string().max(255).optional()` | text | — | — | all(scope)/admin+GVCN | Địa chỉ |
| avatar_key | TEXT | — | `z.string().optional()` | image | mime/size | — | all(scope)/admin+GVCN | Ảnh HS (bảng cột 3, bấm ảnh đổi tại chỗ) |
| trang_thai | TEXT | NOT NULL DEFAULT 'dang_hoc' | `z.enum(['dang_hoc','nghi','chuyen_truong'])` | select-enum | state machine | — | all(scope)/admin+GVCN | Trạng thái học |
| ghi_chu | TEXT | — | `z.string().max(500).optional()` | textarea | — | — | all(scope)/admin+GVCN | Ghi chú |

### 2.4 `dd_class_teachers` — Phân công GV↔lớp (nền phân quyền)
| Field | D1 | Ràng buộc | Zod | UI | Validate | Autofill | Quyền | Nghiệp vụ |
|---|---|---|---|---|---|---|---|---|
| class_id | TEXT | FK→dd_classes.id NOT NULL | `z.string().min(1)` | link-field→dd_classes `*` | FK | — | all/admin | Lớp |
| user_id | TEXT | FK→dd_users.id NOT NULL | `z.string().min(1)` | link-field→dd_users(teacher) `*` | FK | — | all/admin | Giáo viên |
| vai_tro | TEXT | NOT NULL DEFAULT 'bo_mon' | `z.enum(['chu_nhiem','bo_mon'])` | select-enum [Chủ nhiệm/Bộ môn] | — | 'bo_mon' | all/admin | Loại phân công; UNIQUE(class_id,user_id) |

### 2.5 `dd_terms` — Học kỳ
| Field | D1 | Ràng buộc | Zod | UI | Validate | Autofill | Quyền | Nghiệp vụ |
|---|---|---|---|---|---|---|---|---|
| nam_hoc | TEXT | NOT NULL | `z.string().regex(/^\d{4}-\d{4}$/)` | select-enum `*` | "Định dạng 2026-2027" | năm hiện hành | all/admin | Năm học |
| ten_ky | TEXT | NOT NULL | `z.enum(['HK1','HK2'])` | select-enum [Học kỳ 1/Học kỳ 2] `*` | — | — | all/admin | Học kỳ; UNIQUE(nam_hoc,ten_ky) |
| tu_ngay | TEXT | NOT NULL | `z.string().date()` | date `*` | ≤ den_ngay | — | all/admin | Bắt đầu kỳ |
| den_ngay | TEXT | NOT NULL | `z.string().date()` | date `*` | ≥ tu_ngay | — | all/admin | Kết thúc kỳ |
| is_current | INTEGER | DEFAULT 0 | `z.boolean()` | switch | chỉ 1 kỳ current | — | all/admin | Kỳ mặc định báo cáo |

### 2.6 `dd_sessions` — Buổi điểm danh
| Field | D1 | Ràng buộc | Zod | UI | Validate | Autofill | Quyền | Nghiệp vụ |
|---|---|---|---|---|---|---|---|---|
| class_id | TEXT | FK→dd_classes.id NOT NULL | `z.string().min(1)` | link-field→dd_classes `*` | FK + quyền GV | lớp GV chọn | scope/GV được phân công | Lớp của buổi |
| ngay | TEXT | NOT NULL | `z.string().date()` | date `*` | không tương lai quá 1 ngày | hôm nay | scope/GV | Ngày điểm danh; học kỳ dẫn xuất từ đây |
| nhan_buoi | TEXT | NOT NULL DEFAULT 'Cả ngày' | `z.string().min(1).max(50)` | text | — | 'Cả ngày' | scope/GV | Nhãn tự do (Sáng/Chiều/Tiết X) |
| trang_thai | TEXT | NOT NULL DEFAULT 'mo' | `z.enum(['mo','da_chot'])` | select-enum ẩn (đổi qua action) | state machine | 'mo' | scope/GV | mo→da_chot (chốt), reopen cần quyền |
| closed_at | TEXT | — | — | — | — | — | scope/hệ thống | Thời điểm chốt |
| closed_by | TEXT | FK→dd_users.id | — | — | — | — | scope/hệ thống | Người chốt |
| ghi_chu | TEXT | — | `z.string().max(255).optional()` | textarea | — | — | scope/GV | Ghi chú buổi; UNIQUE(class_id,ngay,nhan_buoi) WHERE deleted_at IS NULL |

### 2.7 `dd_attendance` — Bản ghi điểm danh (bất biến, KHÔNG xóa cứng)
| Field | D1 | Ràng buộc | Zod | UI | Validate | Autofill | Quyền | Nghiệp vụ |
|---|---|---|---|---|---|---|---|---|
| session_id | TEXT | FK→dd_sessions.id NOT NULL | `z.string().min(1)` | (ẩn) | FK | buổi hiện tại | scope/GV | Buổi |
| student_id | TEXT | FK→dd_students.id NOT NULL | `z.string().min(1)` | (ẩn) | FK | HS trong lớp | scope/GV | HS; **UNIQUE(session_id,student_id)** |
| trang_thai | TEXT | NOT NULL DEFAULT 'co_mat' | `z.enum(['co_mat','vang_cp','vang_kp','di_muon'])` | select-enum toggle [Có mặt/Vắng CP/Vắng KP/Đi muộn] | — | 'co_mat' | scope/GV | Trạng thái; đổi optimistic |
| ly_do | TEXT | — | `z.string().max(255).optional()` | text | — | — | scope/GV | Lý do vắng/muộn |
| recorded_by | TEXT | FK→dd_users.id | — | — | — | session GV | scope/hệ thống | Người ghi |
| recorded_at | TEXT | NOT NULL | — | — | — | now | scope/hệ thống | Thời điểm ghi |

### 2.8 Bảng hạ tầng (cấu trúc chuẩn backend-contract)
- `dd_auth_sessions(id, user_id FK, token_hash, expires_at, ip, user_agent, last_seen, created_at)` — phiên; TTL dài hơn khi "ghi nhớ đăng nhập".
- `dd_audit_logs(id, actor_id, action, entity, entity_id, before_json, after_json, ip, created_at)` — bất biến.
- `dd_notifications(id, user_id, type, title, body, deep_link, read_at, created_at)` — fan-out mỗi user 1 dòng.
- `dd_files(key, entity, entity_id, uploader_id, mime, size, created_at)` — metadata R2.
- `dd_counters(key TEXT PK, value INTEGER)` — cấp mã atomic (`GV`, `HS:<nam_hoc>`).
- `dd_settings(key TEXT PK, value TEXT)` — cấu hình trường: `ten_truong`, `logo_key`, `nam_hoc_hien_hanh`, `nguong_canh_bao` (default 3), `nguong_chu_ky` (default 'thang').
- `dd_import_runs(id, kind, file_key, total, ok, failed, error_json, created_by, created_at)` — lịch sử nhập Excel.
- `dd_login_attempts(username, ip, count, last_at)` — khóa brute-force login.

---

## 3. STATE MACHINE

**`dd_sessions.trang_thai`:**
- `mo` → `da_chot` : action **"Chốt buổi"** (GV được phân công) → set `closed_at/closed_by`, ghi audit. Sau chốt: bản ghi khóa sửa với GV thường.
- `da_chot` → `mo` : action **"Mở khóa buổi"** (admin, hoặc GVCN của lớp — theo `dd_settings.reopen_by`) → **bắt buộc nhập lý do**, ghi audit. Cho sửa lại rồi chốt.
- Nút theo trạng thái: `mo` → [Lưu][Chốt buổi]; `da_chot` → [Xem][Mở khóa (quyền)].

**`dd_students.trang_thai`:**
- `dang_hoc` → `nghi` / `chuyen_truong` : đổi trạng thái (admin/GVCN), **giữ toàn bộ lịch sử điểm danh**. HS `nghi`/`chuyen_truong` không xuất hiện trong buổi điểm danh mới, vẫn có trong báo cáo kỳ trước.
- `nghi` → `dang_hoc` : cho học lại.

---

## 4. API ROUTES + MIDDLEWARE

**Middleware chain (mọi `/api/*` nghiệp vụ):** `tenantResolver` (fail-closed, tenancy-kit) → `auth` (session cookie httpOnly) → `permission` (role + `scopeWhere`) → handler (`Zod validate` → nghiệp vụ + `audit` cùng transaction) → error handler chung `{ error: { code, message } }` (message tiếng Việt).

`scopeWhere(session)` cho teacher: `class_id IN (SELECT class_id FROM dd_class_teachers WHERE user_id = :uid)`. Admin: không giới hạn.

| Nhóm | Routes |
|---|---|
| Auth | `POST /api/auth/login` · `POST /api/auth/logout` · `GET /api/auth/me` · `POST /api/auth/change-password` · `POST /api/auth/set-password` (link token 1 lần) |
| Users (admin) | `GET/POST/PUT/DELETE /api/users` |
| Phân công (admin) | `GET /api/class-teachers?class_id=` · `POST /api/class-teachers` · `DELETE /api/class-teachers/:id` |
| Lớp | `GET /api/classes` (scope) · `POST/PUT/DELETE /api/classes` (admin) |
| Học sinh | `GET /api/students?class_id=` (scope) · `POST/PUT/DELETE /api/students` (admin/GVCN scope) |
| Học kỳ (admin) | `GET/POST/PUT/DELETE /api/terms` |
| Buổi | `GET /api/sessions?class_id=&ngay=` (scope) · `POST /api/sessions` (get-or-create) · `POST /api/sessions/:id/close` · `POST /api/sessions/:id/reopen` (quyền) |
| Điểm danh | `GET /api/attendance?session_id=` (scope) · `PUT /api/attendance/bulk` (scope; upsert theo UNIQUE, optimistic) |
| Báo cáo | `GET /api/reports/attendance?class_id=&term=&from=&to=` (scope) |
| Nhập/Xuất | `POST /api/import/students` (preview→commit) · `GET /api/export/students` · `GET /api/export/report` |
| Files (R2) | `POST /api/files` · `GET /api/files/:key` (permission theo entity) |
| Thông báo | `GET /api/notifications` (polling 30s) · `POST /api/notifications/read` |
| Audit (admin) | `GET /api/audit` |
| Cài đặt | `GET /api/settings` (all đọc ngưỡng) · `PUT /api/settings` (admin) |
| Health | `GET /api/health` (SELECT 1 qua tenantDb + R2 head) |

**Bảo mật:** rate-limit login + khóa tạm sau N lần sai (`dd_login_attempts`); cookie `httpOnly+Secure+SameSite`; hash argon2/bcrypt; owner seed mật khẩu ngẫu nhiên; owner không bao giờ lockout.

---

## 5. Backend-contract PHA 3 checklist (áp cho app này)

| Hạng mục | Áp dụng? | Ghi chú |
|---|---|---|
| Middleware chain + `scopeWhere`/`audit` dùng chung | ✅ | Bắt buộc |
| Bảng hạ tầng: audit_logs, counters, files, notifications | ✅ | `dd_audit_logs/dd_counters/dd_files/dd_notifications` |
| `message_log`, adapter notify đa kênh | ⏸ **should** | Giữ interface + in-app; **Zalo/SMS ngoài phạm vi MVP** (BRD §9) — adapter trả "chưa kết nối" |
| `payment_webhooks` | ❌ N/A | Không thu tiền (control-plane lo billing) |
| AI tool-calling `/api/ai/ask` | ⏸ **should/future** | 1 điểm AI nhẹ "hỏi đáp chuyên cần" (read-only + scopeWhere) — **không chặn MVP**, ghi nợ có kế hoạch |
| `/api/sync` + optimistic lock | ✅ (rút gọn) | Điểm danh mobile cần **hàng đợi offline** + `updated_at` optimistic; không cần POS đầy đủ |
| export-all (owner) | ✅ | Xuất toàn bộ dữ liệu trường (Settings) |
| 3 cron (nhắc sáng / báo cáo tối / backup đêm) | ✅ backup; ⏸ 2 cron còn lại | **Backup đêm bắt buộc** (dữ liệu HS). Nhắc/báo cáo tự động = should (khi bật Zalo) |
| Barcode/QR · Kanban · Calendar drag · In nhiệt · VietQR · Chữ ký | ❌ N/A | Không thuộc nghiệp vụ điểm danh MVP |

---

## 6. MIGRATION SQL (dạng văn bản — chưa thực thi; chạy ở PHA 5)

> 1 bộ migration `dd_*` chạy vào **D1 của trường** (tier `shared`). Index cho mọi FK + cột search/lọc.

```sql
-- 0001_init.sql — Điểm Danh (tier shared, tiền tố dd_)
CREATE TABLE dd_users (
  id TEXT PRIMARY KEY, ma_gv TEXT UNIQUE, ho_ten TEXT NOT NULL,
  username TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'teacher', sdt TEXT, email TEXT, avatar_key TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, created_by TEXT, deleted_at TEXT
);
CREATE TABLE dd_classes (
  id TEXT PRIMARY KEY, ma_lop TEXT UNIQUE NOT NULL, ten_lop TEXT NOT NULL,
  khoi INTEGER NOT NULL, nam_hoc TEXT NOT NULL, gvcn_user_id TEXT REFERENCES dd_users(id),
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, created_by TEXT, deleted_at TEXT
);
CREATE INDEX idx_classes_nam_hoc ON dd_classes(nam_hoc);
CREATE INDEX idx_classes_gvcn ON dd_classes(gvcn_user_id);
CREATE TABLE dd_students (
  id TEXT PRIMARY KEY, ma_hs TEXT UNIQUE NOT NULL, ho_ten TEXT NOT NULL,
  ngay_sinh TEXT, gioi_tinh TEXT, class_id TEXT NOT NULL REFERENCES dd_classes(id),
  ten_phu_huynh TEXT, sdt_phu_huynh TEXT, dia_chi TEXT, avatar_key TEXT,
  trang_thai TEXT NOT NULL DEFAULT 'dang_hoc', ghi_chu TEXT,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, created_by TEXT, deleted_at TEXT
);
CREATE INDEX idx_students_class ON dd_students(class_id);
CREATE INDEX idx_students_hoten ON dd_students(ho_ten);
CREATE TABLE dd_class_teachers (
  id TEXT PRIMARY KEY, class_id TEXT NOT NULL REFERENCES dd_classes(id),
  user_id TEXT NOT NULL REFERENCES dd_users(id), vai_tro TEXT NOT NULL DEFAULT 'bo_mon',
  created_at TEXT NOT NULL, created_by TEXT,
  UNIQUE(class_id, user_id)
);
CREATE INDEX idx_ct_user ON dd_class_teachers(user_id);
CREATE TABLE dd_terms (
  id TEXT PRIMARY KEY, nam_hoc TEXT NOT NULL, ten_ky TEXT NOT NULL,
  tu_ngay TEXT NOT NULL, den_ngay TEXT NOT NULL, is_current INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, created_by TEXT,
  UNIQUE(nam_hoc, ten_ky)
);
CREATE TABLE dd_sessions (
  id TEXT PRIMARY KEY, class_id TEXT NOT NULL REFERENCES dd_classes(id),
  ngay TEXT NOT NULL, nhan_buoi TEXT NOT NULL DEFAULT 'Cả ngày',
  trang_thai TEXT NOT NULL DEFAULT 'mo', closed_at TEXT, closed_by TEXT,
  ghi_chu TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, created_by TEXT, deleted_at TEXT
);
CREATE UNIQUE INDEX idx_sessions_unique ON dd_sessions(class_id, ngay, nhan_buoi) WHERE deleted_at IS NULL;
CREATE INDEX idx_sessions_class_ngay ON dd_sessions(class_id, ngay);
CREATE TABLE dd_attendance (
  id TEXT PRIMARY KEY, session_id TEXT NOT NULL REFERENCES dd_sessions(id),
  student_id TEXT NOT NULL REFERENCES dd_students(id),
  trang_thai TEXT NOT NULL DEFAULT 'co_mat', ly_do TEXT,
  recorded_by TEXT, recorded_at TEXT NOT NULL, updated_at TEXT NOT NULL,
  UNIQUE(session_id, student_id)
);
CREATE INDEX idx_att_student ON dd_attendance(student_id);
-- Hạ tầng: dd_auth_sessions, dd_audit_logs, dd_notifications, dd_files,
-- dd_counters, dd_settings, dd_import_runs, dd_login_attempts (cấu trúc ở §2.8)
```

---

## 7. Seed (PHA 5)

1 admin (mật khẩu ngẫu nhiên in ra 1 lần) + `dd_settings` mặc định (ngưỡng 3/tháng, năm học 2026-2027, HK1/HK2). Demo (`is_demo=1`): 8 lớp khối 10–12 + ~240 HS (vài ảnh) + 6 GV + phân công + điểm danh 2 tuần (cài sẵn vài HS vắng KP vượt ngưỡng để test cảnh báo). Nút "Tạo/Xóa dữ liệu mẫu" trong Cài đặt.

---

## 8. Cổng 3

- [x] Field Ledger đủ 9 cột cho mọi bảng (7 nghiệp vụ + hạ tầng).
- [x] State machine `dd_sessions` + `dd_students`.
- [x] API routes + middleware chain + `scopeWhere` xác định.
- [x] Data-access layer (tenancy-kit) + cảnh báo khoảng lệch P0.
- [x] Migration SQL dạng văn bản.

*Chờ duyệt Cổng 3 → PHA 4 (Scaffold): tạo khung `DiemDanh/`, vendor tenancy-kit, kích hoạt cổng chặn.*
