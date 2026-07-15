# Changelog - Diem Danh

## 0.4.1 - Fix them HS bao "Du lieu da ton tai" (2026-07-14)
- Ma HS tu dong (`HS-2026-0001`...) trung voi ma seed da co (seed dung ma HS-2026-0001..0048 nhung KHONG tang dd_counters) -> them HS moi bao UNIQUE_CONFLICT. Fix: helper `nextStudentCode` LAP bo dem toi khi gap ma chua dung (bo qua dai da ton tai), fallback ma ngau nhien. Ap cho ca them HS le lan nhap Excel. Verify prod: them ra HS-2026-0049/0050 OK.

## 0.4.0 - Mo hinh TRUNG TAM: 1 HS nhieu lop + hoc phi + bao nghi (2026-07-14)
- **Backend (xong + smoke xanh + deploy):** migration 0004 them `dd_enrollments` (ghi danh HS↔lop nhieu-nhieu, KEM hoc phi theo lop: fee_status/fee_amount/fee_note) + `dd_leave_requests` (bao nghi + ngay bu). Backfill enrollments tu class_id hien co.
  - Route moi: POST/PUT-fee/DELETE `/api/enrollments`, POST/PUT/DELETE `/api/leave`.
  - Diem danh + bao cao + /api/state lay SI SO theo GHI DANH (khong con theo 1 class_id). Tao HS/chuyen lop tu ghi danh.
  - Buoi doi sang theo CA: "Sang - Ca 1"..."Toi - Ca 2" (DEFAULT_SETTINGS.shifts + cap nhat prod).
- **Chan tu khoa ca truong:** khong cho khoa/ha quyen quan tri vien cuoi cung, khong tu khoa minh (PUT /teachers guard). Da mo khoa lai ngocanh@gmail.com bi khoa truoc do.
- **Tu dong cap nhat (PWA):** main.tsx reload khi Service Worker moi chiem quyen -> het canh ket ban cu tren nhieu may.
- Frontend v0.4 (dang lam): man Hoc phi, Bao nghi, ghi danh nhieu lop, canh bao trung ten HS.

## 0.3.4 - Fix topbar loi qua dialog (2026-07-14)
- **Topbar (z-60) noi de len Dialog (z-50)** khien hop thoai (Huong dan, canh bao) bi thanh nav cat/loi ra, nhin roi. Nang Dialog + AlertDialog overlay+content len `z-[110]` (tren topbar 60, duoi dropdown 130). Xac nhan: overlay dialog che kin topbar.
- Chuan hoa z-index: topbar 60 < Sheet 100 < Dialog/AlertDialog 110 < dropdown (Popover/Select) 130.

## 0.3.3 - Fix THAT LinkField/Select khong chon duoc (2026-07-14)
- **Root cause dung**: overlay cua FormDrawer (Sheet) la `z-[100]`, con dropdown content (LinkField Popover z-60, Select z-50) nam DUOI overlay -> click chuot THAT trung overlay, khong trung item (dropdown mo + hien item nhung khong bam chon duoc). Ban 0.3.1 chi them `modal` (mo duoc + go tim duoc) nhung chua sua z-index nen van khong chon duoc.
- **Fix**: nang PopoverContent (LinkField) + SelectContent len `z-[130]` (tren overlay z-100). Xac nhan bang elementFromPoint + chuoi pointer/click that: click trung item, chon duoc, form khong bi dong.

## 0.3.2 - Huong dan trong app + fix bieu do (2026-07-14)
- **Hướng dẫn sử dụng dạng trang trong app** (component HelpGuide): tự hiện lần đầu khi mở app, có **checkbox "Không hiển thị lại"** (localStorage `dd_guide_seen`), và **nút ❓ cạnh nút Ctrl+K** trên topbar để mở lại bất cứ lúc nào. 8 mục nội dung.
- **Fix biểu đồ chuyên cần không hiển thị**: container dùng `items-end` khiến cột không có chiều cao xác định → thanh `height:%` = 0 (vô hình). Đổi sang `items-stretch` + `min-h-0` + cap bề rộng thanh. Đã xác nhận live (thanh cao 107px).

## 0.3.1 - Fix + domain khach (2026-07-14)
- **Fix LinkField khong xo danh sach**: Popover (chon lop/GVCN/GV/HS) nam trong FormDrawer (Sheet/Radix Dialog modal) bi focus-trap chan -> them `modal` cho Popover + z-[60] tren overlay Sheet. Da xac nhan live: mo dung, hien item, chon duoc.
- Deploy custom domain **ngocanh.kairo.vn** (zone kairo.vn). Doi admin: xoa trieu.nt93@gmail.com, tao ngocanh@gmail.com (admin).

## 0.3.0 - Hoan thien theo BRD (2026-07-14)
- **Lap not khoang thieu so voi BRD** (12 endpoint + 2 man). Backend: PUT /students/:id (sua ho so + danh dau nghi/chuyen), PUT /teachers/:id + POST reset-password (MK tam), DELETE /assignments (go phan cong), DELETE /classes (luu tru, chan con HS), POST /sessions/:id/reopen {reason} (mo khoa nhap ly do), GET /audit (nhat ky), GET /reports/attendance + /dashboard (tong hop SERVER, bo N-request client), GET/POST /notifications (chuong + tu ban canh bao chuyen can khi nop buoi vuot nguong THANG), POST /files + GET /files/:key (upload anh HS/GV len R2). Migration 0003 them avatar_key. state.sessions them counts (si so/vang).
- Frontend (kit): man **Nhat ky hoat dong** + **Thung rac** (khoi phuc HS/lop luu tru), **chuong thong bao** topbar (polling 30s), **ImageCell** upload anh, form sua HS/GV + dat lai MK, go phan cong, luu tru lop, mo khoa nhap ly do; Dashboard/Bao cao dung endpoint tong hop.
- Smoke test 12 endpoint XANH + QA browser (Nhat ky/Thung rac/chuong/dashboard). verify qua moi gate bat buoc. Deploy prod Version 158200e2.

## 0.2.0 - PHA 5: backend that + frontend kit chuan (2026-07-14)
- **Backend Hono that** (thay TODO): auth cookie (PBKDF2 + dd_auth_sessions), phan quyen server-side (admin/teacher + scope theo lop phan cong), CRUD lop/hoc sinh/giao vien/phan cong/hoc ky, buoi diem danh (get-or-create + submit/lock/reopen), ban ghi diem danh (upsert theo UNIQUE, chan sua khi khoa), bao cao chuyen can, import Excel, seed demo, /api/state aggregate. Moi query qua tenantDb (tenancy-kit), audit day du.
- Migration `0002_pha5_backend.sql`: password_hash + cot tuong thich frontend + bang dd_class_transfers; UNIQUE buoi = (lop,ngay,nhan).
- **Viet lai frontend theo kit AppWeb** (thay demo 1-file/localStorage): shadcn/ui shell (sidebar thu gon, Ctrl+K, BottomNav+FAB, PWA, dark mode 3 che do), DataView (TanStack) + FormDrawer (RHF/Zod) + LinkField ERPNext, 13 man noi API that qua cookie.
- Smoke test backend xanh (RBAC/khoa buoi/scope) + QA browser xanh (login -> dashboard/students du lieu that). `npm run verify` qua moi gate bat buoc.

## 0.1.0 - scaffold
- Khoi tao khung theo chuan AppWeb.
- Vendor `tenancy-kit` va chuyen khung sang shared/database-per-customer.
- Them migration nen cho cac bang `dd_*` cua Diem Danh.
- Cap nhat Worker health/tenant-health theo mo hinh fail-closed.
- Them demo UI AppWeb desktop/mobile de gui khach xem.
- Tao D1/R2 demo va deploy production len Workers: `https://diem-danh-prod.trieu-nt93.workers.dev`.
- Nang demo UI thanh ban tuong tac: diem danh, bulk status, them hoc sinh/phien, import/export Excel bang `xlsx`, cai dat demo, audit/toast, quick action va mobile bottom nav gui khach bam thu.
- Nang demo UI len BRD-level: them man Lop hoc, Giao vien, Phan cong, Buoi diem danh, Danh muc; mo rong localStorage demo v6 cho classes/teachers/assignments/sessions/terms; them LinkField kieu ERPNext/Frappe va nested FormDrawer tao nhanh record lien ket; export Excel nhieu sheet.
- Bo sung luong lop-hoc-sinh demo v7: loc hoc sinh theo lop, gan/chuyen lop hang loat tu danh sach hoc sinh, chuyen lop inline, nut them hoc sinh ngay trong bang lop, va drawer chi tiet hoc sinh co lich su diem danh/chuyen lop.
- Bo sung sua Danh muc: sua/them/xoa phong hoc, buoi/tiet, ly do vang; sua nguong nghiep vu va prefix ma ngay tren man Danh muc; bang lop co nut sua lop, bang hoc ky co sua/xoa hoc ky.
- Verify bat buoc pass; con WARN chua co lint/test va `xlsx` co 1 HIGH audit.
