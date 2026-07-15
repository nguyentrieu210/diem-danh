// Types dùng chung cho worker DiemDanh.
import type { Context } from "hono";

export type Env = {
  // Fallback binding D1 khách (single-school). Prod nhiều trường: dùng D1 REST qua tenancy-kit.
  CUSTOMER_DB?: D1Database;
  FILES: R2Bucket;
  APP_VERSION?: string;
  APP_SLUG?: string;
  TENANCY_MODE?: "shared";
  ALLOW_DEV_D1_BINDING?: string;
  CLOUDFLARE_ACCOUNT_ID?: string;
  D1_API_TOKEN?: string;
  DEFAULT_CUSTOMER_DB_UUID?: string;
  // Pepper cho PBKDF2 (đặt qua wrangler secret / .dev.vars). Optional.
  PASSWORD_SALT?: string;
};

/** Vai trò rút gọn dùng cho phân quyền app: admin (BGH) vs teacher (GV). */
export type AppRole = "admin" | "teacher";

export type AuthUser = {
  id: string;
  email: string;
  full_name: string;
  role: string; // role gốc trong DB (admin|principal|homeroom_teacher|subject_teacher|staff)
  appRole: AppRole; // rút gọn: 'admin' nếu role==='admin', còn lại 'teacher'
  status: string;
};

export type Variables = {
  user: AuthUser;
  sessionToken: string;
};

export type AppEnv = { Bindings: Env; Variables: Variables };
export type AppContext = Context<AppEnv>;

type Stat = 200 | 201 | 400 | 401 | 403 | 404 | 409 | 422 | 500 | 503;
export type HttpStatus = Stat;
