import { useAuthStore } from "@/stores/auth";

/**
 * Envelope backend Điểm Danh: { ok:true, data } | { ok:false, error:{code,message,details?} }.
 * Phiên bằng cookie (credentials:"include") — KHÔNG có company/license/hub.
 */
export type Envelope<T> = {
  ok: boolean;
  data?: T;
  error?: { code: string; message?: string; details?: unknown };
};

export class ApiError extends Error {
  code: string;
  status: number;
  details?: unknown;
  constructor(code: string, message: string, status: number, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

/** Thông điệp tiếng Việt theo code (fallback khi backend không kèm message). */
const MESSAGES: Record<string, string> = {
  INVALID_CREDENTIALS: "Email hoặc mật khẩu không đúng.",
  ACCOUNT_INACTIVE: "Tài khoản chưa được kích hoạt. Liên hệ quản trị viên.",
  RATE_LIMITED: "Bạn đã nhập sai quá nhiều lần. Vui lòng thử lại sau ít phút.",
  UNAUTHENTICATED: "Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.",
  PERMISSION_DENIED: "Bạn không có quyền thực hiện thao tác này.",
  VALIDATION_ERROR: "Dữ liệu chưa hợp lệ. Vui lòng kiểm tra lại.",
  WEAK_PASSWORD: "Mật khẩu mới phải từ 8 ký tự.",
  WRONG_PASSWORD: "Mật khẩu hiện tại không đúng.",
  UNIQUE_CONFLICT: "Dữ liệu đã tồn tại (trùng mã/email).",
  SESSION_LOCKED: "Buổi điểm danh đã khóa, không thể chỉnh sửa.",
  SESSION_NOT_FOUND: "Không tìm thấy buổi điểm danh.",
  CLASS_NOT_FOUND: "Không tìm thấy lớp học.",
  CLASS_IN_USE: "Lớp còn học sinh đang học — chuyển học sinh sang lớp khác trước khi lưu trữ.",
  STUDENT_NOT_FOUND: "Không tìm thấy học sinh.",
  TEACHER_NOT_FOUND: "Không tìm thấy giáo viên.",
  TERM_NOT_FOUND: "Không tìm thấy học kỳ.",
  TERM_CURRENT_LOCKED: "Không thể xóa học kỳ đang áp dụng.",
  ASSIGNMENT_EXISTS: "Phân công này đã tồn tại.",
  SETUP_DONE: "Hệ thống đã được khởi tạo.",
  NOT_FOUND: "Không tìm thấy tài nguyên.",
  NETWORK: "Không kết nối được máy chủ. Kiểm tra mạng và thử lại.",
  INTERNAL: "Đã xảy ra lỗi. Vui lòng thử lại.",
};

function messageFor(code: string, fallback?: string): string {
  return fallback || MESSAGES[code] || MESSAGES.INTERNAL;
}

async function request<T>(
  method: string,
  path: string,
  body?: unknown,
  query?: Record<string, unknown>,
): Promise<T> {
  let url = `/api${path}`;
  if (query) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(query)) {
      if (v !== undefined && v !== null && v !== "") qs.set(k, String(v));
    }
    const s = qs.toString();
    if (s) url += `?${s}`;
  }

  const headers: Record<string, string> = {};
  if (body !== undefined && !(body instanceof FormData)) headers["content-type"] = "application/json";

  let res: Response;
  try {
    res = await fetch(url, {
      method,
      headers,
      credentials: "include",
      body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body),
    });
  } catch {
    throw new ApiError("NETWORK", MESSAGES.NETWORK, 0);
  }

  const parsed = (await res.json().catch(() => null)) as Envelope<T> | null;

  if (res.status === 401) {
    useAuthStore.getState().onUnauthorized();
    throw new ApiError("UNAUTHENTICATED", MESSAGES.UNAUTHENTICATED, 401);
  }
  if (!res.ok || !parsed || !parsed.ok) {
    const code = parsed?.error?.code ?? "INTERNAL";
    throw new ApiError(code, messageFor(code, parsed?.error?.message), res.status, parsed?.error?.details);
  }
  return parsed.data as T;
}

export const api = {
  get: <T>(path: string, query?: Record<string, unknown>) => request<T>("GET", path, undefined, query),
  post: <T>(path: string, body?: unknown) => request<T>("POST", path, body),
  put: <T>(path: string, body?: unknown) => request<T>("PUT", path, body),
  patch: <T>(path: string, body?: unknown) => request<T>("PATCH", path, body),
  del: <T>(path: string, body?: unknown) => request<T>("DELETE", path, body),
};

/** Tải ảnh lên R2 qua POST /api/files (multipart). Trả {key,url}. */
export async function uploadImage(file: File, purpose = "avatar"): Promise<{ key: string; url: string }> {
  const fd = new FormData();
  fd.append("file", file);
  fd.append("purpose", purpose);
  return request<{ key: string; url: string }>("POST", "/files", fd);
}

/** Lấy thông điệp tiếng Việt từ lỗi bất kỳ (ApiError → message; khác → fallback). */
export function errorMessage(err: unknown, fallback = "Đã xảy ra lỗi. Vui lòng thử lại."): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}
