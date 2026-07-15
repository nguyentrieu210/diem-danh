# PROJECT STRUCTURE - Diem Danh

`src/frontend/` React SPA. Current customer demo is an interactive localStorage v7 demo with BRD-level modules: dashboard, classes, students, attendance, sessions, teachers, assignments, reports, catalog, settings. It includes attendance actions, class-filtered student lists, bulk/inline class transfer, student detail history, editable catalog lists, class/term edit drawers, LinkField, nested FormDrawer create flows, import wizard, multi-sheet Excel export, toast, and mobile FAB.
`src/frontend/styles.css` demo UI tokens/layout theo AppWeb shared palette.

`src/worker/` Hono API, tenant resolver, tenant health route, business API PHA 5.

`packages/tenancy-kit/` vendored tenancy layer cho mo hinh shared/database-per-customer.

`migrations/customer/` schema nghiep vu trong DB khach, prefix `dd_*`.

`migrations/platform/` chi giu placeholder; app shared khong tu so huu platform DB.

`docs/` BRD, technical design, context cho AI/dev.

Gate local/CI: `scripts/verify.mjs` + `.github/workflows/`.

Production interactive demo: `https://diem-danh-prod.trieu-nt93.workers.dev`.
