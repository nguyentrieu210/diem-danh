// Nhật ký hoạt động — APPEND-ONLY vào dd_audit_logs (cùng D1 khách).
import { run, type DB } from "./db";
import { genId } from "../../../packages/tenancy-kit/src";
import { nowIso } from "./time";

export async function writeAudit(
  db: DB,
  args: {
    action: string;
    actor_user_id: string | null;
    entity_type: string;
    entity_id?: string | null;
    before?: unknown;
    after?: unknown;
    ip?: string | null;
  },
): Promise<void> {
  await run(
    db,
    `INSERT INTO dd_audit_logs (id, actor_user_id, action, entity_type, entity_id, before_json, after_json, ip_address, created_at)
     VALUES (?,?,?,?,?,?,?,?,?)`,
    genId("aud"),
    args.actor_user_id,
    args.action,
    args.entity_type,
    args.entity_id ?? null,
    args.before === undefined ? null : JSON.stringify(args.before),
    args.after === undefined ? null : JSON.stringify(args.after),
    args.ip ?? null,
    nowIso(),
  );
}
