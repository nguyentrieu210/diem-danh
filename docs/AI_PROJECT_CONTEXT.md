# AI PROJECT CONTEXT - Diem Danh

## Tong quan
Diem Danh la app AppWeb cho truong hoc THCS/THPT tai Viet Nam: quan ly lop, hoc sinh, giao vien chu nhiem/giao vien bo mon, phien diem danh, trang thai co mat/di muon/vang/co phep, import Excel va bao cao chuyen can.

## Kien truc
React + shadcn/ui + Cloudflare Worker (Hono) + D1 theo mo hinh shared/database-per-customer + R2. Frontend demo dung `xlsx` lazy-load cho import/export Excel.

- App tier: `shared`
- App slug: `diem-danh`
- Bang nghiep vu trong DB khach dung prefix `dd_*`
- Moi truy cap DB khach di qua `packages/tenancy-kit`
- App khong so huu platform DB; control-plane quan ly khach, entitlement va UUID D1 khach
- Production dung D1 REST theo UUID DB khach; binding `CUSTOMER_DB` chi la fallback local/dev khi bat ro rang

## Trang thai (PHA 5 XONG — backend that + frontend kit chuan, 2026-07-14)

### Backend that (src/worker) — DA XONG + smoke test xanh
- Kien truc: 1 D1/khach qua `tenantDb(c)` (tenancy-kit). MOI bang `dd_*` (auth/session/audit/business chung 1 DB — KHONG co PLATFORM_DB rieng). Resolver mount `/api/*`, single-school resolve key "default", `getBoundDb` khi `ALLOW_DEV_D1_BINDING=true`.
- lib: db (one/all/run/batch wrap TenantDb) · time (nowIso/todayVN) · errors+respond (envelope {ok,data}/{ok:false,error}) · validate (Zod parseBody/parseQuery dung z.output) · ids (genId + claimCounter atomic UPDATE...RETURNING) · password (PBKDF2-SHA256 WebCrypto, iter 100k) · session (dd_auth_sessions, cookie dd_sid httpOnly, TTL 8h/30d remember) · audit (dd_audit_logs append-only) · permissions (isAdmin + teacherClassIds + assertClassAccess) · map (DTO camelCase <-> DB snake_case) · settings.
- middleware: auth (cookie/Bearer) + permission (requireAdmin).
- routes: setup(status/init first-admin) · auth(login rate-limit/logout/me/change-password) · state(/api/state aggregate scope theo quyen) · classes · students(create/move-class/bulk-move) · teachers · assignments · terms · sessions(get-or-create + submit/lock/reopen + attendance one/bulk/replace + GET attendance) · settings · import/students · seed/demo.
- Migration `0002_pha5_backend.sql`: them password_hash/teacher_code/subjects (dd_users), room/homeroom_teacher_id (dd_classes), note (dd_students), label/note/created_by (dd_sessions), bang dd_class_transfers; doi UNIQUE session sang (class,date,label).
- **Smoke test xanh (curl)**: setup/init, login cookie, seed 4 lop/4 GV/48 HS, /api/state, diem danh, KHOA buoi -> sua bi chan 409 SESSION_LOCKED, mo khoa, phan cong GV, scope GV (thay dung lop duoc phan cong), GV diem danh lop ngoai pham vi -> 403 NO_CLASS_ACCESS.

### Frontend that (src/frontend) — VIET LAI THEO KIT (thay demo cu 1-file/localStorage)
- Stack kit chuan: Vite + React 19 + shadcn/ui + Tailwind + TanStack Query/Table + RHF + Zod + next-themes + react-router-dom + zustand + vite-plugin-pwa. Port tu app mau KeToan (tokens Toka/KeToan primary #1B4DFF, 29 ui primitives, tailwind/postcss/components.json).
- Shell kit: AppShell (sidebar thu gon) + topbar + CommandPalette Ctrl+K + BottomNav 4 tab + FAB 56px "Diem danh" + MobileListSheet "Danh sach" + ThemeToggle 3 che do + PWA autoUpdate.
- Kit chung: DataView (TanStack, selection rail/STT/avatar/search/bulk/mobile card/Excel) · FormDrawer (mobile full-screen/desktop drawer, RHF+Zod) · LinkField ERPNext · StateBlock 7 trang thai · StatCard · ConfirmDialog.
- 13 man: Login/Setup · Dashboard(4 card + chart chuyen can) · Attendance(theo buoi that) · Classes · Students · Teachers · Assignments · Sessions · Reports(HK1/HK2/khoang ngay + Excel) · Catalog(hoc ky + danh muc) · Import · Settings · Me.
- apiClient cookie (credentials:include), base `/api`; 401 -> toast + /login. Phan quyen UI theo me.appRole (teacher an nut quan tri).
- **QA browser xanh** (127.0.0.1:8792): login -> dashboard du lieu that, students DataView 48 HS ten tieng Viet dung + SDT format, sidebar/Ctrl+K/theme/bottomnav OK, 0 console error.

### Cloudflare / verify
- Worker `diem-danh-prod`, D1 `diem-danh-customer-dev` (`bd9eadd1-9934-4ef8-9467-3df617de8694`), R2 `diem-danh-files`. wrangler.toml `ALLOW_DEV_D1_BINDING="true"` (single-school binding).
- `npm run verify`: PASS git/typecheck(web+worker)/build/secret-scan; WARN test (chua co) + dep-audit (1 HIGH tu xlsx) + SKIP lint. KHONG con gate CHAN.

## Viec tiep
1. **Test tu dong** (dang la WARN, da verify tay qua curl): vitest integration cho tenant isolation, permission (teacher goi API lop khac -> 403), attendance lock 409, import rollback, counter atomic.
2. Deploy remote: chay migration 0001+0002 vao D1 remote (`db:customer:migrate:remote`), `npm run deploy:production`, seed admin that qua /api/setup/init.
3. Khi ban nhieu truong: doi `ALLOW_DEV_D1_BINDING=false` + cau hinh D1 REST (CLOUDFLARE_ACCOUNT_ID + D1_API_TOKEN + DEFAULT_CUSTOMER_DB_UUID) + noi control-plane provisioning.
4. Polish tuy chon: lazy-load xlsx (bundle 1.17MB), upload anh HS that (R2), endpoint tong hop chuyen can (thay N-request client), undo-toast xoa.
5. Git init + PR + branch protection (chua git init).
