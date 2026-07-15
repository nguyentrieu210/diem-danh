// Worker DiemDanh — tier `shared` (ADR-001): 1 D1/khách qua tenancy-kit.
// Thứ tự: onError → /api/health (không tenant) → tenantResolver /api/* → auth/setup → routes nghiệp vụ.
import { Hono } from "hono";
import { appTable, tenantDb, tenantResolver, tenantFromContext, type TenantInfo } from "../../packages/tenancy-kit/src";
import type { Env } from "./types";
import { fromError } from "./lib/respond";
import { setupRoutes } from "./routes/setup";
import { authRoutes } from "./routes/auth";
import { stateRoutes } from "./routes/state";
import { classRoutes } from "./routes/classes";
import { studentRoutes } from "./routes/students";
import { teacherRoutes } from "./routes/teachers";
import { assignmentRoutes } from "./routes/assignments";
import { termRoutes } from "./routes/terms";
import { sessionRoutes } from "./routes/sessions";
import { settingsRoutes } from "./routes/settings";
import { importRoutes } from "./routes/imports";
import { seedRoutes } from "./routes/seed";
import { auditRoutes } from "./routes/audit";
import { reportRoutes } from "./routes/reports";
import { notificationRoutes } from "./routes/notifications";
import { fileRoutes } from "./routes/files";
import { enrollmentRoutes } from "./routes/enrollments";
import { leaveRoutes } from "./routes/leave";

const app = new Hono<{ Bindings: Env }>();
const table = appTable("dd");

app.onError((e, c) => fromError(c, e));

const resolveTenant = tenantResolver({
  // Single-school: luôn resolve về 1 khách (key mặc định "default" nếu không có header/subdomain).
  getTenantKey(c) {
    const header = c.req.header("X-Tenant-Id");
    if (header && header.trim()) return header.trim();
    const host = (c.req.header("host") ?? "").toLowerCase().split(":")[0];
    const sub = host.split(".")[0];
    if (sub && sub !== "www" && sub !== "localhost" && !/^\d+$/.test(sub)) return sub;
    return "default";
  },
  async lookupTenant(tenantKey): Promise<TenantInfo | null> {
    return {
      tenantId: tenantKey,
      isolationMode: "shared",
      customerDbUuid: undefined,
      enabledApps: ["diem-danh"],
      status: "active",
    };
  },
  restConfig: (c) => ({ accountId: c.env.CLOUDFLARE_ACCOUNT_ID ?? "", apiToken: c.env.D1_API_TOKEN ?? "" }),
  getBoundDb: (c) => (c.env.ALLOW_DEV_D1_BINDING === "true" && c.env.CUSTOMER_DB ? c.env.CUSTOMER_DB : null),
});

// Health Worker + R2 (KHÔNG cần tenant).
app.get("/api/health", async (c) => {
  const out: Record<string, string> = { version: c.env.APP_VERSION ?? "0.1.0" };
  try {
    await c.env.FILES.head("__health__");
    out.r2 = "ok";
  } catch {
    out.r2 = "fail";
  }
  return c.json({ ok: out.r2 === "ok", data: out }, out.r2 === "ok" ? 200 : 503);
});

// Resolver cho MỌI /api/* còn lại → tenantDb có sẵn trong route.
app.use("/api/*", resolveTenant);

app.get("/api/tenant/health", async (c) => {
  const tenant = tenantFromContext(c);
  const db = tenantDb(c);
  const out: Record<string, string> = { tenant: tenant.tenantId, db_transport: db.kind, attendance_table: table("attendance") };
  try {
    await db.first("SELECT 1 AS ok");
    out.customer_db = "ok";
  } catch {
    out.customer_db = "fail";
  }
  return c.json({ ok: out.customer_db === "ok", data: out }, out.customer_db === "ok" ? 200 : 503);
});

app.route("/api/setup", setupRoutes);
app.route("/api/auth", authRoutes);
app.route("/api/state", stateRoutes);
app.route("/api/classes", classRoutes);
app.route("/api/students", studentRoutes);
app.route("/api/teachers", teacherRoutes);
app.route("/api/assignments", assignmentRoutes);
app.route("/api/terms", termRoutes);
app.route("/api/sessions", sessionRoutes);
app.route("/api/settings", settingsRoutes);
app.route("/api/import", importRoutes);
app.route("/api/seed", seedRoutes);
app.route("/api/audit", auditRoutes);
app.route("/api/reports", reportRoutes);
app.route("/api/notifications", notificationRoutes);
app.route("/api/files", fileRoutes);
app.route("/api/enrollments", enrollmentRoutes);
app.route("/api/leave", leaveRoutes);

app.all("/api/*", (c) => c.json({ ok: false, error: { code: "NOT_FOUND", message: "Không tìm thấy API." } }, 404));

export default app;
