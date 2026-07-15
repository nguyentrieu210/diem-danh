// Lỗi nghiệp vụ + map code → tiếng Việt (message hiển thị được luôn, không lộ chi tiết kỹ thuật).

export class ApiError extends Error {
  code: string;
  status: number;
  details?: unknown;
  constructor(code: string, status = 400, message?: string, details?: unknown) {
    super(message ?? code);
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

export const ERROR_MESSAGES: Record<string, string> = {
  UNAUTHENTICATED: "Bạn cần đăng nhập để tiếp tục.",
  PERMISSION_DENIED: "Bạn không có quyền thực hiện thao tác này.",
  NOT_FOUND: "Không tìm thấy dữ liệu.",
  VALIDATION_ERROR: "Dữ liệu nhập chưa hợp lệ.",
  UNIQUE_CONFLICT: "Dữ liệu đã tồn tại.",
  CONFLICT: "Thao tác bị xung đột, vui lòng thử lại.",
  INTERNAL: "Có lỗi hệ thống, vui lòng thử lại sau.",
  INVALID_CREDENTIALS: "Email hoặc mật khẩu không đúng.",
  ACCOUNT_INACTIVE: "Tài khoản đã bị khóa. Liên hệ quản trị viên.",
  RATE_LIMITED: "Bạn thử sai quá nhiều lần. Vui lòng đợi rồi thử lại.",
  SETUP_DONE: "Hệ thống đã được khởi tạo, không thể khởi tạo lại.",
  SETUP_REQUIRED: "Hệ thống chưa được khởi tạo.",
  WEAK_PASSWORD: "Mật khẩu phải từ 8 ký tự trở lên.",
  WRONG_PASSWORD: "Mật khẩu hiện tại không đúng.",
  CLASS_NOT_FOUND: "Không tìm thấy lớp học.",
  CLASS_IN_USE: "Lớp đang có học sinh đang học — không thể xóa.",
  STUDENT_NOT_FOUND: "Không tìm thấy học sinh.",
  TEACHER_NOT_FOUND: "Không tìm thấy giáo viên.",
  SESSION_NOT_FOUND: "Không tìm thấy buổi điểm danh.",
  SESSION_LOCKED: "Buổi điểm danh đã khóa — mở khóa trước khi sửa.",
  TERM_NOT_FOUND: "Không tìm thấy học kỳ.",
  TERM_CURRENT_LOCKED: "Không thể xóa học kỳ đang áp dụng.",
  ASSIGNMENT_EXISTS: "Giáo viên đã được phân công lớp này.",
  NO_CLASS_ACCESS: "Bạn không phụ trách lớp này.",
};

export function messageFor(code: string, fallback?: string): string {
  return ERROR_MESSAGES[code] ?? fallback ?? ERROR_MESSAGES.INTERNAL;
}
