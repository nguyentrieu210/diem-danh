# BRD — Điểm Danh (app điểm danh học sinh trường phổ thông)

> Tài liệu đặc tả nghiệp vụ (Business Requirements) — PHA 2 app-factory.
> Slug: `diem-danh` · Tên hiển thị: **Điểm Danh** · Họ ngành: Giáo dục & Văn phòng (trường phổ thông THCS/THPT).
> Tier: **`shared`** (ADR-001 — sản phẩm dùng chung, mỗi trường 1 D1 riêng, bảng tiền tố `dd_*`).
> Trạng thái: **CHỜ DUYỆT (Cổng 2)**. Ngày lập: 2026-07-13.

---

## 0. Định danh sản phẩm (cho hub app_catalog)

| Trường | Giá trị |
|---|---|
| `slug` | `diem-danh` |
| Tên hiển thị | Điểm Danh |
| Họ ngành | `giao-duc-van-phong` → derive preset "trường phổ thông" (§ Thiết kế) |
| Mô tả bán hàng | "Điểm danh học sinh 1–2 chạm trên điện thoại, theo dõi chuyên cần, báo cáo tự động — dành cho trường THCS/THPT." |
| Icon catalog | `ClipboardCheck` (bảng + dấu tích chuyên cần) |
| Gói/tier bán kèm | Chốt ở control-plane (skill `saas-platform`) — MVP không xử lý billing. |

---

## 1. Vấn đề (Problem)

Giáo viên chủ nhiệm (GVCN) và giáo viên bộ môn tại trường phổ thông đang điểm danh **thủ công trên sổ giấy / Excel**:

- **Chậm và dễ sai**: gọi tên từng em, ghi tay, cuối kỳ cộng dồn số buổi vắng bằng tay → sai sót, mất thời gian mỗi buổi.
- **Không tổng hợp được**: BGH muốn biết "lớp nào sĩ số kém", "em nào vắng nhiều bất thường" thì phải đợi GV báo cáo tay từng lớp.
- **Khó truy vết**: sổ giấy mất/tẩy xóa, không biết ai sửa, sửa lúc nào — trong khi vắng không phép kéo dài là căn cứ xử lý kỷ luật/vận động học sinh trở lại lớp (nghiệp vụ GVCN, [nguồn](https://anysoft.vn/kho-nhu-giao-vien-chu-nhiem-duy-tri-si-so-lop/)).
- **Thiết bị hiện trường là điện thoại**: GV cầm điện thoại đứng lớp, không tiện mở máy tính/Excel.

**Vì sao cần app này:** số hóa thao tác điểm danh để **nhanh (1–2 chạm)**, **tổng hợp chuyên cần tự động**, **có lịch sử không tẩy xóa được** — đúng tiêu chí phần mềm điểm danh đang được tin dùng tại VN ([SMAS/VietSchool/EasyEdu](https://dotb.vn/news/phan-mem-diem-danh-hoc-sinh/)).

## 2. Mục tiêu (Goal)

**Định lượng:**
- Điểm danh xong 1 lớp (≤45 HS) trong **≤ 30 giây** trên điện thoại (mặc định "Có mặt", chỉ chỉnh em vắng/muộn).
- BGH xem được **tỷ lệ chuyên cần toàn trường theo thời gian thực**, không phải đợi báo cáo tay.
- Xuất báo cáo chuyên cần theo lớp/tháng ra Excel trong **1 cú bấm**.

**Quy tắc nghiệp vụ bất biến (không được vi phạm):**
1. **Bản ghi điểm danh không xóa cứng** — chỉ soft-delete (`deleted_at`); mọi thao tác điểm danh/sửa ghi **audit log** (ai, lúc nào, giá trị trước→sau). Thông tin học sinh là **dữ liệu cá nhân được pháp luật bảo vệ** (Luật Giáo dục 2019 sửa 2023 + Luật Dữ liệu cá nhân 91/2025) — không lộ/dùng sai mục đích ([nguồn](https://thanhnien.vn/khong-duoc-su-dung-thong-tin-cua-hoc-sinh-giao-vien-cho-muc-dich-thuong-mai-185250103155350257.htm)).
2. **1 học sinh chỉ có 1 bản ghi/buổi** — ràng buộc `UNIQUE(session_id, student_id)` chống điểm danh trùng.
3. **Giáo viên chỉ thao tác trên lớp mình được phân công** — chặn ở server, không chỉ ẩn nút.

## 3. Actor & Vai trò (Roles)

| Vai trò | Mô tả | Phạm vi dữ liệu (row-level scope) | Quyền chính |
|---|---|---|---|
| **Quản trị** (`admin` — BGH/quản lý) | 1 tài khoản đầu (owner) + có thể thêm | **Toàn trường** (mọi lớp, mọi HS) | Quản lý lớp/HS/giáo viên/phân công; điểm danh mọi lớp; báo cáo toàn trường; nhập/xuất Excel; xem audit; cài đặt tổ chức |
| **Giáo viên** (`teacher`) | ~25 GV (GVCN + bộ môn) | **Chỉ các lớp được phân công** (`dd_class_teachers`) | Mở buổi + điểm danh lớp mình phụ trách; xem HS + báo cáo chuyên cần lớp mình; GVCN được sửa hồ sơ HS lớp mình |

> **Mô hình tài khoản:** admin-cấp-user (không self-signup). Owner đầu tạo lúc seed bằng **mật khẩu ngẫu nhiên mạnh** (không mật khẩu mặc định cố định). Admin tạo GV → phát **link đặt mật khẩu 1 lần** hoặc mật khẩu tạm ngẫu nhiên, GV tự đổi lần đầu.

## 4. Thực thể dữ liệu (Entities & Fields)

> Tier `shared`: mọi bảng nằm trong **D1 của trường**, tiền tố **`dd_`**. Cách ly trường↔trường là **vật lý** (mỗi trường 1 D1) — KHÔNG cột `tenant_id`. Kiểu dữ liệu SQLite/D1. (Field Ledger đầy đủ 9 cột lập ở PHA 3.)

### 4.1 `dd_users` — Tài khoản người dùng
| Trường | Kiểu | Khóa/Ràng buộc | Zod | Ý nghĩa |
|---|---|---|---|---|
| id | TEXT | PK (uuid) | — | Định danh |
| ma_gv | TEXT | UNIQUE, nullable | `string.optional` | Mã giáo viên (tự sinh, vd GV0001) |
| ho_ten | TEXT | NOT NULL | `string.min(2)` | Họ tên |
| username | TEXT | UNIQUE, NOT NULL | `string.min(3)` | Tên đăng nhập |
| password_hash | TEXT | NOT NULL | — | Hash (không lưu plaintext) |
| role | TEXT | NOT NULL, default `teacher` | `enum('admin','teacher')` | Vai trò |
| sdt | TEXT | nullable | `string.regex(SĐT)` | Số điện thoại |
| email | TEXT | nullable | `string.email.optional` | Email |
| avatar_key | TEXT | nullable | — | Ảnh (R2 key) |
| is_active | INTEGER | default 1 | `boolean` | Bật/khóa tài khoản |
| created_at / updated_at / deleted_at | TEXT | ISO datetime; `deleted_at` nullable | — | Vòng đời + soft-delete |

### 4.2 `dd_classes` — Lớp học
| Trường | Kiểu | Khóa/Ràng buộc | Zod | Ý nghĩa |
|---|---|---|---|---|
| id | TEXT | PK | — | Định danh |
| ma_lop | TEXT | UNIQUE, NOT NULL | `string.min(1)` | Mã lớp (tự sinh, vd 10A1) |
| ten_lop | TEXT | NOT NULL | `string.min(1)` | Tên hiển thị |
| khoi | INTEGER | NOT NULL | `number.int` | Khối (6–12) |
| nam_hoc | TEXT | NOT NULL | `string` (vd "2026-2027") | Năm học |
| gvcn_user_id | TEXT | FK→dd_users, nullable | — | GV chủ nhiệm |
| si_so | INTEGER | derived (COUNT students) | — | Sĩ số (tính động, không lưu cứng) |
| created_at / updated_at / deleted_at | TEXT | — | — | Vòng đời + soft-delete |

### 4.3 `dd_students` — Học sinh
| Trường | Kiểu | Khóa/Ràng buộc | Zod | Ý nghĩa |
|---|---|---|---|---|
| id | TEXT | PK | — | Định danh |
| ma_hs | TEXT | UNIQUE, NOT NULL | `string.min(1)` | Mã học sinh (tự sinh) |
| ho_ten | TEXT | NOT NULL | `string.min(2)` | Họ tên |
| ngay_sinh | TEXT | nullable (date) | `string.date.optional` | Ngày sinh (yyyy-MM-dd) |
| gioi_tinh | TEXT | nullable | `enum('nam','nu','khac')` | Giới tính |
| class_id | TEXT | FK→dd_classes, NOT NULL | — | Lớp hiện tại |
| ten_phu_huynh | TEXT | nullable | `string.optional` | Tên phụ huynh |
| sdt_phu_huynh | TEXT | nullable | `string.regex(SĐT)` | SĐT phụ huynh (để liên hệ) |
| dia_chi | TEXT | nullable | `string.optional` | Địa chỉ |
| avatar_key | TEXT | nullable | — | Ảnh HS (R2 key) |
| trang_thai | TEXT | NOT NULL, default `dang_hoc` | `enum('dang_hoc','nghi','chuyen_truong')` | Trạng thái học |
| ghi_chu | TEXT | nullable | `string.optional` | Ghi chú |
| created_at / updated_at / deleted_at | TEXT | — | — | Vòng đời + soft-delete |

### 4.4 `dd_class_teachers` — Phân công giáo viên ↔ lớp (nền tảng phân quyền)
| Trường | Kiểu | Khóa/Ràng buộc | Ý nghĩa |
|---|---|---|---|
| id | TEXT | PK | Định danh |
| class_id | TEXT | FK→dd_classes, NOT NULL | Lớp |
| user_id | TEXT | FK→dd_users, NOT NULL | Giáo viên |
| vai_tro | TEXT | `enum('chu_nhiem','bo_mon')` | Loại phân công |
| — | — | UNIQUE(class_id, user_id) | Không phân công trùng |

### 4.5 `dd_sessions` — Buổi điểm danh
| Trường | Kiểu | Khóa/Ràng buộc | Zod | Ý nghĩa |
|---|---|---|---|---|
| id | TEXT | PK | — | Định danh |
| class_id | TEXT | FK→dd_classes, NOT NULL | — | Lớp của buổi |
| ngay | TEXT | NOT NULL (date) | `string.date` | Ngày điểm danh (yyyy-MM-dd) |
| nhan_buoi | TEXT | NOT NULL, default "Cả ngày" | `string` | Nhãn buổi tự do: "Sáng"/"Chiều"/"Tiết 1 - Toán"... |
| trang_thai | TEXT | NOT NULL, default `mo` | `enum('mo','da_chot')` | Mở (sửa được) / Đã chốt |
| created_by | TEXT | FK→dd_users | — | GV tạo buổi |
| closed_at / closed_by | TEXT | nullable | — | Thời điểm + người chốt |
| ghi_chu | TEXT | nullable | — | Ghi chú buổi |
| created_at / updated_at / deleted_at | TEXT | — | — | Vòng đời + soft-delete |
| — | — | UNIQUE(class_id, ngay, nhan_buoi) WHERE deleted_at IS NULL | Không tạo trùng buổi cùng lớp/ngày/nhãn |

### 4.6 `dd_attendance` — Bản ghi điểm danh (bất biến, không xóa cứng)
| Trường | Kiểu | Khóa/Ràng buộc | Zod | Ý nghĩa |
|---|---|---|---|---|
| id | TEXT | PK | — | Định danh |
| session_id | TEXT | FK→dd_sessions, NOT NULL | — | Buổi |
| student_id | TEXT | FK→dd_students, NOT NULL | — | Học sinh |
| trang_thai | TEXT | NOT NULL, default `co_mat` | `enum('co_mat','vang_cp','vang_kp','di_muon')` | 4 trạng thái điểm danh |
| ly_do | TEXT | nullable | `string.optional` | Lý do vắng/muộn |
| recorded_by | TEXT | FK→dd_users | — | Người ghi |
| recorded_at | TEXT | NOT NULL | — | Thời điểm ghi |
| — | — | **UNIQUE(session_id, student_id)** | 1 HS/buổi 1 bản ghi |

**Trạng thái dẫn xuất (tính toán, không lưu):**
- *Sĩ số lớp* = COUNT học sinh `dang_hoc` của lớp.
- *Tỷ lệ chuyên cần HS* = số buổi có mặt / tổng buổi × 100%.
- *Cảnh báo đỏ chuyên cần* = HS có `vang_kp` ≥ ngưỡng (mặc định 3 buổi/tháng, chỉnh trong Cài đặt).
- *Lớp chưa điểm danh hôm nay* = lớp không có `dd_sessions` với `ngay = hôm nay`.

### 4.7 `dd_terms` — Học kỳ (chia HK1/HK2 để báo cáo theo kỳ)
| Trường | Kiểu | Khóa/Ràng buộc | Zod | Ý nghĩa |
|---|---|---|---|---|
| id | TEXT | PK | — | Định danh |
| nam_hoc | TEXT | NOT NULL | `string` | Năm học (vd "2026-2027") |
| ten_ky | TEXT | NOT NULL | `enum('HK1','HK2')` | Học kỳ 1 / Học kỳ 2 |
| tu_ngay | TEXT | NOT NULL (date) | `string.date` | Ngày bắt đầu kỳ |
| den_ngay | TEXT | NOT NULL (date) | `string.date` | Ngày kết thúc kỳ |
| is_current | INTEGER | default 0 | `boolean` | Kỳ đang diễn ra (mặc định báo cáo) |
| — | — | UNIQUE(nam_hoc, ten_ky) | Mỗi năm học 1 HK1 + 1 HK2 |

> **Học kỳ của 1 buổi = dẫn xuất** theo `dd_sessions.ngay` rơi vào khoảng `[tu_ngay, den_ngay]` của kỳ — không lưu cứng `hoc_ky` trên từng buổi (tránh lệch khi admin chỉnh mốc kỳ). Báo cáo có bộ lọc **Học kỳ (HK1/HK2/Cả năm/tùy chọn ngày)**.

### 4.8 Bảng hạ tầng (theo backend-contract)
`dd_auth_sessions` (phiên đăng nhập: token, user_id, expires_at, ip, user_agent, last_seen) · `dd_audit_logs` (actor, action, entity, entity_id, before_json, after_json, ip, created_at) · `dd_notifications` (fan-out mỗi user 1 dòng) · `dd_files` (metadata R2: key, owner, mime, size) · `dd_counters` (cấp mã HS/lớp/GV atomic) · `dd_settings` (cấu hình trường: ngưỡng cảnh báo, tên trường, logo, năm học hiện hành) · `dd_import_runs` (lịch sử nhập Excel).

## 5. Luồng nghiệp vụ (Business Flows)

### 5.1 Điểm danh hàng ngày (luồng chính — GV, mobile)
1. GV mở app → bấm **FAB "Điểm danh"** (giữa BottomNav).
2. Nếu GV phụ trách nhiều lớp → bottom sheet chọn lớp; nếu 1 lớp → vào thẳng.
3. Hệ thống tìm buổi hôm nay của lớp: **chưa có** → tạo nháp (nhãn mặc định "Cả ngày", GV đổi được thành "Sáng/Chiều/Tiết..."); **đã có & đang mở** → mở lại để sửa; **đã chốt** → xem (muốn sửa phải mở khóa, xem 5.4).
4. Màn điểm danh: danh sách HS, **mặc định tất cả "Có mặt"**. GV chỉ chạm em vắng → chọn trạng thái (Vắng CP / Vắng KP / Đi muộn) + lý do (tùy chọn) → lưu tự động từng dòng (optimistic).
5. Bấm **"Chốt buổi"** → buổi chuyển `da_chot`, ghi audit. (Có thể lưu mà chưa chốt để bổ sung sau.)
6. *Ngoại lệ:* mất mạng giữa chừng → hàng đợi offline giữ thao tác, tự đồng bộ khi có mạng (không tạo bản ghi trùng nhờ UNIQUE + `recorded_by/at`).

### 5.2 Chuẩn bị đầu năm (admin, desktop)
1. Vào **Cài đặt** → đặt năm học hiện hành, **mốc ngày Học kỳ 1 / Học kỳ 2** (`dd_terms`), tên trường, ngưỡng cảnh báo.
2. **Tạo lớp** (mã lớp tự sinh) → gán GVCN.
3. **Nhập học sinh**: trang Nhập liệu → tải file Excel mẫu → nhập → **xem preview + báo dòng lỗi** trước khi ghi.
4. **Tạo tài khoản GV** → phát link đặt mật khẩu → **Phân công** GV vào lớp (chủ nhiệm/bộ môn).

### 5.3 Theo dõi & báo cáo chuyên cần (admin + GV)
1. Dashboard: 4 card (xem § Thiết kế) — bấm card "HS vắng nhiều" → nhảy sang danh sách đã lọc.
2. Trang **Báo cáo**: chọn lớp + **Học kỳ (HK1/HK2/Cả năm)** hoặc khoảng ngày tùy chọn → bảng tỷ lệ chuyên cần theo HS + biểu đồ → HS vượt ngưỡng tô đỏ.
3. **Xuất Excel** báo cáo theo bộ lọc hiện tại.

### 5.4 Sửa sau khi chốt (ngoại lệ có kiểm soát)
- Buổi `da_chot`: GV thường **không sửa được**. Admin (hoặc GVCN của lớp — cấu hình) bấm **"Mở khóa buổi"** (ghi audit + lý do) → về `mo` → sửa → chốt lại. Đảm bảo lịch sử minh bạch.

### 5.5 Học sinh chuyển lớp / nghỉ học
- Đổi `class_id` hoặc `trang_thai` HS → **giữ nguyên** mọi bản ghi điểm danh cũ (không xóa lịch sử). Báo cáo lớp cũ vẫn đúng theo thời điểm.

## 6. Ma trận quyền + API Endpoint (enforce ở SERVER)

> Cách ly trường↔trường = **vật lý** (data-access layer bind `customer_db_uuid` theo session, fail-closed). `scopeWhere(session)` chỉ lo scope **trong 1 trường**: teacher → chỉ `class_id ∈ lớp được phân công`.

| Chức năng | Method + Endpoint | admin | teacher | Kiểm tra scope server |
|---|---|:--:|:--:|---|
| Đăng nhập / phiên | `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me` | ✔ | ✔ | — |
| Đổi mật khẩu mình | `POST /api/auth/change-password` | ✔ | ✔ | chính chủ |
| Quản lý GV/user | `GET/POST/PUT/DELETE /api/users` | ✔ | chỉ xem mình | admin-only cho write |
| Phân công GV↔lớp | `POST/DELETE /api/class-teachers` | ✔ | ✘ | admin-only |
| Lớp | `GET /api/classes` | toàn trường | lớp mình | teacher: `WHERE class_id IN assigned` |
| Lớp (ghi) | `POST/PUT/DELETE /api/classes` | ✔ | ✘ | admin-only |
| Học sinh (xem) | `GET /api/students` | toàn trường | HS lớp mình | scope class |
| Học sinh (ghi) | `POST/PUT/DELETE /api/students` | ✔ | GVCN lớp mình | admin hoặc GVCN của `class_id` |
| Buổi điểm danh | `GET/POST /api/sessions`, `POST /api/sessions/:id/close`, `POST /api/sessions/:id/reopen` | ✔ | lớp mình (reopen: cấu hình) | teacher: chỉ lớp assigned; reopen mặc định admin |
| Điểm danh | `GET /api/attendance?session_id=`, `PUT /api/attendance/bulk` | ✔ | lớp mình | verify session.class_id ∈ assigned |
| Báo cáo | `GET /api/reports/attendance` | toàn trường | lớp mình | scope class |
| Nhập/Xuất Excel | `POST /api/import/students`, `GET /api/export/*` | ✔ | xuất lớp mình | scope class |
| Ảnh (R2) | `POST /api/files`, `GET /api/files/:key` | ✔ | ✔ (ảnh HS lớp mình) | verify quyền theo entity |
| Nhật ký hoạt động | `GET /api/audit` | ✔ | ✘ | admin-only |
| Cài đặt tổ chức | `GET/PUT /api/settings` | ✔ | ✘ (đọc ngưỡng) | admin-only cho write |
| Health | `GET /api/health` | công khai | — | SELECT 1 + R2 head |

**Test bắt buộc (PHA 6):** tài khoản teacher lớp A gọi thẳng `PUT /api/attendance/bulk` với `session_id` của lớp B → phải **403/404**, không rò rỉ. Resolve sai/thiếu `customer_db_uuid` → **fail-closed**.

## 7. Thông số màn hình (MVP Screens)

> Mỗi màn có bản **desktop** (admin chính) + **mobile** (GV chính) tách biệt; đủ 6 trạng thái (loading skeleton / empty-chưa-có / empty-lọc-không-ra / error tiếng Việt / không-quyền / success). Đối chiếu `data-table-contract.md`, `form-workflow-contract.md`, `mobile-pwa-contract.md`, `screen-catalog-contract.md`.

| Màn hình | Desktop | Mobile |
|---|---|---|
| **Login** | Card giữa, nền gradient nhẹ, logo, nút hiện mật khẩu, "Ghi nhớ đăng nhập", "Quên MK" → liên hệ admin | Full-width, cùng thành phần |
| **Tổng quan (Dashboard)** | 4 stat card **bấm được** + biểu đồ chuyên cần 7 ngày (shadcn Chart) + danh sách "Lớp chưa điểm danh hôm nay" | Card dọc gọn + card "Điểm danh nhanh lớp của tôi" |
| **Điểm danh** (màn đặc thù) | Chọn lớp + buổi → grid HS (ảnh + tên + toggle 4 trạng thái + ô lý do), nút "Đánh dấu tất cả có mặt", "Chốt buổi" | **Full-screen list**: mỗi HS 1 dòng lớn, chạm để đổi trạng thái, sticky "Chốt buổi" đáy |
| **Lớp học** | DataTable: selection rail · STT · Mã lớp · Tên · Khối · GVCN · Sĩ số · % chuyên cần · action | Card list (tên lớp + sĩ số + badge % chuyên cần) |
| **Học sinh** | DataTable: selection rail · STT · **Ảnh** · Mã HS · Họ tên · Lớp · SĐT phụ huynh · Trạng thái · % chuyên cần · action; Xuất/Nhập Excel | Card list compact (ảnh + tên + lớp + badge) |
| **Buổi điểm danh** (lịch sử) | DataTable buổi: ngày · lớp · nhãn · sĩ số/vắng · trạng thái (mở/chốt) · người tạo · action (mở lại/xem) | Card list theo ngày |
| **Báo cáo chuyên cần** | Bộ lọc (lớp + **Học kỳ HK1/HK2/Cả năm** hoặc khoảng ngày) → bảng HS × tỷ lệ + biểu đồ + HS vượt ngưỡng đỏ · Xuất Excel · giữ filter qua URL | Bảng rút gọn → card + biểu đồ dọc |
| **Giáo viên & Phân công** | DataTable user + màn phân công GV↔lớp (link field kiểu ERPNext) | Card list (admin ít dùng mobile) |
| **Nhập liệu** | Lịch sử import + tải file mẫu + preview lỗi trước khi ghi | (chủ yếu desktop) |
| **Nhật ký hoạt động** (admin) | DataTable audit: actor · action (nhãn tiếng Việt) · entity · thời gian · lọc | (chủ yếu desktop) |
| **Cài đặt** | Nhóm: Tổ chức (tên trường, năm học, ngưỡng cảnh báo, logo) · Cá nhân (đổi MK, theme) · Bảo mật (phiên) · Thông báo | Cùng cấu trúc, dạng list |

**Shell bắt buộc:** Desktop sidebar thu gọn + Ctrl+K + theme 3 chế độ. Mobile **BottomNav: Tổng quan · Lớp học · [FAB: Điểm danh] · Học sinh · Cài đặt** + sheet "Danh sách" gom Báo cáo/Buổi/Nhập liệu. PWA install + update banner.

## 8. Thiết kế nhận diện (derive "trường phổ thông" — ghi vào registry ở PHA 7)

- **Màu:** dùng **palette CHUNG KeToan/Toka** (primary `#1B4DFF`, đủ light/dark) — app `shared` KHÔNG chọn màu riêng theo ngành.
- **Logo/icon:** bảng + dấu tích (`ClipboardCheck`) trong vòng tròn primary + wordmark "Điểm Danh"; sinh `logo.svg`/`icon.svg`/favicon/PWA maskable ở PHA 5.
- **BottomNav 4 tab + FAB:** Tổng quan · Lớp học · **[FAB: Điểm danh hôm nay]** · Học sinh · Cài đặt.
- **Dashboard 4 card:** (1) Lớp chưa điểm danh hôm nay · (2) HS vắng hôm nay · (3) Buổi đã điểm danh hôm nay · (4) HS cảnh báo chuyên cần (vắng KP vượt ngưỡng) — tất cả bấm được.
- **Ngôn ngữ:** "học sinh", "lớp", "khối", "buổi học", "điểm danh", "chuyên cần", "GVCN", "vắng có phép/không phép"; giọng nhà trường chuẩn mực, không icon vui trẻ con.
- **Demo seed:** 8 lớp (khối 10–12) + ~240 HS (một số ảnh) + phân công 6 GV + điểm danh 2 tuần (vài em vắng vượt ngưỡng để test cảnh báo) + 1 admin.

## 9. Ngoài phạm vi MVP (Out of Scope)

Không làm ở bản này (có thể thêm sau): **học phí/thu tiền**; **tự động nhắn Zalo/SMS phụ huynh** (giữ cổng notify in-app + chuẩn bị adapter, nhưng không nối Zalo thật ở MVP); **cổng portal phụ huynh**; **thời khóa biểu/xếp lịch tự động**; **chấm điểm học tập**; **điểm danh bằng QR/vân tay/khuôn mặt**; **billing/nhiều gói** (thuộc control-plane `saas-platform`).

## 10. Ràng buộc đã chốt (Decided)

- **4 trạng thái điểm danh:** Có mặt (`co_mat`) · Vắng có phép (`vang_cp`) · Vắng không phép (`vang_kp`) · Đi muộn (`di_muon`).
- **Mặc định buổi mới:** tất cả HS = "Có mặt" (GV chỉ chỉnh ngoại lệ).
- **Ngưỡng cảnh báo đỏ:** `vang_kp` ≥ **3 buổi/tháng** (chỉnh trong Cài đặt) — căn cứ nghiệp vụ vắng không phép ([nguồn](https://anysoft.vn/kho-nhu-giao-vien-chu-nhiem-duy-tri-si-so-lop/)).
- **Đơn vị điểm danh:** theo **buổi của lớp** (`dd_sessions`), nhãn buổi tự do → bao được cả "sáng/chiều" lẫn "theo tiết".
- **Người điểm danh:** **cả GVCN lẫn GV bộ môn** — bất kỳ GV được phân công (`dd_class_teachers`) lớp nào thì điểm danh được lớp đó.
- **Học kỳ:** chia **HK1/HK2** theo mốc ngày (`dd_terms`); báo cáo lọc theo Học kỳ hoặc khoảng ngày.
- **Buổi đã chốt:** chỉ admin (hoặc GVCN — cấu hình) mở khóa lại được, ghi audit.
- **Định dạng ngày:** `dd/MM/yyyy` toàn app (qua `shared/format.ts`).
- **Không xóa cứng:** HS + bản ghi điểm danh chỉ soft-delete; có trang Thùng rác khôi phục.
- **Tài khoản owner:** seed mật khẩu ngẫu nhiên (không mặc định cố định).

## 11. Câu hỏi còn mở — ĐÃ CHỐT (2026-07-13)

1. **Người điểm danh:** ✅ Cả GVCN lẫn GV bộ môn (GV nào được phân công lớp thì điểm danh lớp đó).
2. **Ngưỡng cảnh báo:** ✅ ≥ 3 buổi vắng không phép / tháng (chỉnh được trong Cài đặt).
3. **Học kỳ:** ✅ Chia HK1/HK2 (`dd_terms`), báo cáo lọc theo Học kỳ hoặc khoảng ngày.
4. **Nhãn buổi:** mặc định "Cả ngày", GV đổi được thành "Sáng/Chiều/Tiết X" — bao cả điểm danh sĩ số lẫn theo tiết.

*Không còn câu hỏi mở.*

---

*Hết BRD. Chờ duyệt Cổng 2 → sang PHA 3 (Thiết kế kỹ thuật: Field Ledger 9 cột/bảng + API routes + data-access layer).*
