import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ScrollText } from "lucide-react";

import { api } from "@/lib/apiClient";
import { useAuthStore, isAdmin } from "@/stores/auth";
import type { AuditItem, AuditPage as AuditPageDTO } from "@/lib/types";

import { PageHeader } from "@/components/kit/PageHeader";
import { StateBlock, type ViewState } from "@/components/kit/StateBlock";
import { DataView, type DataColumn } from "@/components/kit/DataView";
import { StatusPill } from "@/components/kit/StatusPill";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const LIMIT = 50;

/** ISO (vd 2026-07-14T09:30:00Z) → dd/MM/yyyy HH:mm. */
function formatDateTime(iso: string): string {
  if (!iso) return "—";
  const m = iso.slice(0, 16).match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]} ${m[4]}:${m[5]}` : iso;
}

/** Nhãn tiếng Việt cho từng loại hành động (fallback: mã hành động thô). */
const ACTION_LABELS: Record<string, string> = {
  "session.create": "Tạo buổi",
  "session.submit": "Nộp buổi",
  "session.lock": "Khóa buổi",
  "session.reopen": "Mở khóa buổi",
  "attendance.mark": "Điểm danh",
  "attendance.bulk": "Điểm danh hàng loạt",
  "attendance.save": "Lưu điểm danh",
  "student.create": "Tạo học sinh",
  "student.update": "Sửa học sinh",
  "student.move_class": "Chuyển lớp HS",
  "class.create": "Tạo lớp",
  "class.update": "Sửa lớp",
  "class.archive": "Lưu trữ lớp",
  "teacher.create": "Tạo giáo viên",
  "teacher.update": "Sửa giáo viên",
  "teacher.reset_password": "Đặt lại mật khẩu",
  "assignment.create": "Thêm phân công",
  "assignment.delete": "Gỡ phân công",
  "term.create": "Tạo học kỳ",
  "term.update": "Sửa học kỳ",
  "term.delete": "Xóa học kỳ",
  "settings.update": "Cập nhật cấu hình",
  "import.students": "Nhập học sinh",
  "enrollment.create": "Ghi danh lớp",
  "enrollment.fee": "Cập nhật học phí",
  "enrollment.delete": "Gỡ ghi danh",
  "leave.create": "Báo nghỉ",
  "leave.update": "Cập nhật báo nghỉ",
  "leave.delete": "Xóa báo nghỉ",
  "file.upload": "Tải ảnh",
  "auth.login": "Đăng nhập",
  "auth.logout": "Đăng xuất",
  "auth.change_password": "Đổi mật khẩu",
  "setup.init": "Khởi tạo hệ thống",
};

/** Tập hành động chọn lọc cho bộ lọc. */
const FILTER_ACTIONS: string[] = [
  "session.submit",
  "attendance.mark",
  "student.create",
  "student.update",
  "class.create",
  "class.archive",
  "teacher.create",
  "teacher.reset_password",
  "assignment.create",
  "enrollment.fee",
  "leave.create",
  "auth.login",
];

function actionLabel(action: string): string {
  return ACTION_LABELS[action] ?? action;
}

export default function AuditPage() {
  const user = useAuthStore((s) => s.user);
  const admin = isAdmin(user);

  const [action, setAction] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [offset, setOffset] = useState(0);

  const query = useQuery({
    queryKey: ["audit", action, from, to, offset],
    enabled: admin,
    queryFn: () =>
      api.get<AuditPageDTO>("/audit", {
        action: action || undefined,
        from: from || undefined,
        to: to || undefined,
        limit: LIMIT,
        offset,
      }),
    placeholderData: (prev) => prev,
  });

  const items: AuditItem[] = query.data?.items ?? [];
  const total = query.data?.total ?? 0;
  const hasFilter = !!(action || from || to);

  function onActionChange(v: string) {
    setAction(v === "all" ? "" : v);
    setOffset(0);
  }

  function clearFilters() {
    setAction("");
    setFrom("");
    setTo("");
    setOffset(0);
  }

  if (!admin) {
    return (
      <div>
        <PageHeader title="Nhật ký hoạt động" subtitle="Lịch sử thao tác của người dùng trên hệ thống." icon={<ScrollText />} />
        <StateBlock state="permission-denied" />
      </div>
    );
  }

  const columns: DataColumn<AuditItem>[] = [
    { key: "time", header: "Thời gian", className: "tabular-nums", cell: (r) => formatDateTime(r.createdAt) },
    { key: "actor", header: "Người làm", cell: (r) => <span className="font-medium">{r.actorName || "—"}</span> },
    {
      key: "action",
      header: "Hành động",
      cell: (r) => <StatusPill label={actionLabel(r.action)} tone="bg-primary/10 text-primary" />,
    },
    { key: "entity", header: "Đối tượng", cell: (r) => r.entityType || "—" },
  ];

  const viewState: ViewState = query.isLoading
    ? "loading"
    : query.isError
      ? "error"
      : items.length === 0 && hasFilter
        ? "empty-filtered"
        : items.length === 0
          ? "empty-new"
          : "success";

  return (
    <div>
      <PageHeader
        title="Nhật ký hoạt động"
        subtitle="Lịch sử thao tác của người dùng trên hệ thống."
        icon={<ScrollText />}
      />

      <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center">
        <Select value={action || "all"} onValueChange={onActionChange}>
          <SelectTrigger className="w-full sm:w-56">
            <SelectValue placeholder="Tất cả hành động" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Tất cả hành động</SelectItem>
            {FILTER_ACTIONS.map((a) => (
              <SelectItem key={a} value={a}>
                {actionLabel(a)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Input
          type="date"
          aria-label="Từ ngày"
          value={from}
          onChange={(e) => {
            setFrom(e.target.value);
            setOffset(0);
          }}
          className="w-full sm:w-40"
        />
        <Input
          type="date"
          aria-label="Đến ngày"
          value={to}
          onChange={(e) => {
            setTo(e.target.value);
            setOffset(0);
          }}
          className="w-full sm:w-40"
        />
        {hasFilter && (
          <Button variant="ghost" size="sm" onClick={clearFilters}>
            Xóa lọc
          </Button>
        )}
      </div>

      <StateBlock
        state={viewState}
        onRetry={query.refetch}
        onClearFilter={clearFilters}
        emptyTitle="Chưa có hoạt động"
        emptyDescription="Chưa ghi nhận thao tác nào của người dùng."
        loadingVariant="table"
      >
        <DataView<AuditItem>
          rows={items}
          getId={(r) => r.id}
          columns={columns}
          stt={false}
          cardTitle={(r) => actionLabel(r.action)}
          cardSubtitle={(r) => r.actorName || "—"}
        />

        <div className="mt-3 flex flex-col items-center gap-2 sm:flex-row sm:justify-between">
          <p className="text-sm text-muted-foreground">
            Hiển thị {offset + 1}–{offset + items.length} / {total}
          </p>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={offset === 0}
              onClick={() => setOffset((o) => Math.max(0, o - LIMIT))}
            >
              Trước
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={offset + LIMIT >= total}
              onClick={() => setOffset((o) => o + LIMIT)}
            >
              Sau
            </Button>
          </div>
        </div>
      </StateBlock>
    </div>
  );
}
