# AUTH / DEPLOY STATUS - Diem Danh

## Cloudflare
- Wrangler login: OAuth user `trieu.nt93@gmail.com`
- Production Worker: `diem-danh-prod`
- Production URL: `https://diem-danh-prod.trieu-nt93.workers.dev`
- D1 demo binding: `CUSTOMER_DB`
- D1 demo database: `diem-danh-customer-dev`
- D1 demo database_id: `bd9eadd1-9934-4ef8-9467-3df617de8694`
- R2 demo bucket: `diem-danh-files`

## Secrets
- No secret value is committed in this project.
- `D1_API_TOKEN` / real control-plane tenant lookup are not configured yet.

## Current Demo Scope
- Public interactive demo UI is deployed.
- Demo data is browser-local (`localStorage`) for safe customer trial.
- Customer can try classes, students, teachers, assignments, attendance sessions, catalog terms, attendance status changes, add student/session, import/export Excel, settings, quick actions, and mobile bottom nav.
- Forms now use ERPNext-style LinkField for class/teacher/session/term selection, with nested create drawers for missing linked records.
- API `/api/health` returns OK with R2 binding.
- Business auth/routes are still PHA 5 work.
