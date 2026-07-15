# Diem Danh

App AppWeb cho diem danh truong hoc Viet Nam.

Kien truc: React + shadcn/ui + Cloudflare Worker/Hono + D1 database-per-customer + R2. App thuoc tier `shared`, bang trong DB khach dung prefix `dd_*`, truy cap DB qua `packages/tenancy-kit`.

Demo production hien la ban tuong tac de gui khach: dashboard, lop hoc, hoc sinh, diem danh, buoi diem danh, giao vien, phan cong, bao cao, danh muc, cai dat demo, LinkField kieu ERPNext/Frappe, import/export Excel nhieu sheet, toast va mobile FAB. Luong hoc sinh da co loc theo lop, gan/chuyen lop hang loat, chuyen lop inline, nut them hoc sinh ngay tai bang lop, va chi tiet hoc sinh co lich su diem danh/chuyen lop. Man Danh muc da cho sua/them/xoa phong hoc, buoi/tiet, ly do vang, nguong nghiep vu, prefix ma; bang lop va hoc ky co nut sua. Du lieu thao tac trong demo luu tren trinh duyet bang `localStorage`; route nghiep vu ghi D1 that se lam o PHA 5.

Doc `C:\AppWeb\AGENTS.md` va `docs\AI_PROJECT_CONTEXT.md` truoc khi phat trien tiep.

```bash
npm install
npm run dev
npm run verify
```

Local tenant DB migration:

```bash
npm run db:migrate
```

Production khong tao platform DB rieng cho app. Control-plane cap customer D1 va app dung D1 REST qua tenant resolver.

Demo production:

```text
https://diem-danh-prod.trieu-nt93.workers.dev
```
