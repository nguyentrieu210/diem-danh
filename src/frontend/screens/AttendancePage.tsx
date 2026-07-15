import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { ClipboardCheck, CheckCheck, Send, Lock, LockOpen, Loader2, Search } from "lucide-react";
import { api, errorMessage } from "@/lib/apiClient";
import { useAppState, useInvalidateState } from "@/hooks/useAppState";
import { useAuthStore, isAdmin } from "@/stores/auth";
import type { AttendanceItem, AttendancePayload, AttendanceStatus, SessionStatus } from "@/lib/types";
import { ATTENDANCE_ORDER, ATTENDANCE_LABELS, ATTENDANCE_SOLID, SESSION_LABELS, SESSION_TONE, todayIso, deburr } from "@/shared/format";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/kit/PageHeader";
import { StateBlock } from "@/components/kit/StateBlock";
import { StatusPill } from "@/components/kit/StatusPill";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";

const DEFAULT_LABEL = "Cả ngày";

export default function AttendancePage() {
  const { data, isLoading, isError, refetch } = useAppState();
  const invalidate = useInvalidateState();
  const user = useAuthStore((s) => s.user);
  const admin = isAdmin(user);
  const [params] = useSearchParams();

  const [classId, setClassId] = useState("");
  const [date, setDate] = useState(todayIso());
  const [label, setLabel] = useState(DEFAULT_LABEL);
  const [search, setSearch] = useState("");
  const [items, setItems] = useState<AttendanceItem[]>([]);
  const [sessionStatus, setSessionStatus] = useState<SessionStatus>("open");
  const [busy, setBusy] = useState(false);
  const [reopenOpen, setReopenOpen] = useState(false);
  const [reopenReason, setReopenReason] = useState("");
  const seededFromParams = useRef(false);

  const classes = useMemo(() => (data?.classes ?? []).filter((c) => c.status === "active"), [data]);
  // Buổi theo CA: danh sách từ settings.shifts (v0.4). Fallback "Cả ngày" nếu chưa cấu hình ca.
  const labelOptions = useMemo(() => {
    const shifts = data?.settings.shifts ?? [];
    return shifts.length ? shifts : [DEFAULT_LABEL];
  }, [data]);

  // Chọn lớp + ca mặc định + đọc tham số ?class/?session (1 lần khi có dữ liệu).
  useEffect(() => {
    if (!data || seededFromParams.current) return;
    seededFromParams.current = true;
    const shifts = data.settings.shifts ?? [];
    const defaultLabel = shifts[0] ?? DEFAULT_LABEL;
    const sid = params.get("session");
    const cid = params.get("class");
    const fromSession = sid ? data.sessions.find((s) => s.id === sid) : undefined;
    if (fromSession) {
      setClassId(fromSession.classId);
      setDate(fromSession.date);
      setLabel(fromSession.label || defaultLabel);
    } else {
      if (cid && data.classes.some((c) => c.id === cid)) setClassId(cid);
      else if (data.classes.length > 0) setClassId(data.classes[0].id);
      setLabel(defaultLabel);
    }
  }, [data, params]);

  // Get-or-create buổi theo (lớp, ngày, nhãn).
  const sessionQuery = useQuery({
    queryKey: ["att-session", classId, date, label],
    enabled: !!classId,
    queryFn: () => api.post<{ item: { id: string; status: SessionStatus } }>("/sessions", { classId, date, label }),
  });
  const sessionId = sessionQuery.data?.item.id ?? "";

  const attendanceQuery = useQuery({
    queryKey: ["att-items", sessionId],
    enabled: !!sessionId,
    queryFn: () => api.get<AttendancePayload>(`/sessions/${sessionId}/attendance`),
  });

  // Seed lưới điểm danh khi tải xong.
  useEffect(() => {
    if (attendanceQuery.data) {
      setItems(attendanceQuery.data.items);
      setSessionStatus(attendanceQuery.data.session.status);
    }
  }, [attendanceQuery.data]);

  const locked = sessionStatus === "locked";
  const filtered = useMemo(() => {
    const q = deburr(search.trim().toLowerCase());
    if (!q) return items;
    return items.filter((it) => deburr(`${it.name} ${it.code}`.toLowerCase()).includes(q));
  }, [items, search]);

  const counts = useMemo(() => {
    const c: Record<AttendanceStatus, number> = { present: 0, late: 0, absent: 0, excused: 0 };
    for (const it of items) c[it.status]++;
    return c;
  }, [items]);

  async function setStatus(studentId: string, status: AttendanceStatus) {
    if (!sessionId) return;
    if (locked) {
      toast.error("Buổi điểm danh đã khóa, không thể chỉnh sửa.");
      return;
    }
    const prev = items;
    setItems((list) => list.map((it) => (it.studentId === studentId ? { ...it, status } : it)));
    try {
      await api.put(`/sessions/${sessionId}/attendance/one`, { studentId, status });
    } catch (e) {
      setItems(prev);
      toast.error(errorMessage(e));
    }
  }

  async function markAllPresent() {
    if (!sessionId || items.length === 0) return;
    if (locked) {
      toast.error("Buổi điểm danh đã khóa, không thể chỉnh sửa.");
      return;
    }
    const prev = items;
    const ids = items.map((i) => i.studentId);
    setItems((list) => list.map((it) => ({ ...it, status: "present" as AttendanceStatus })));
    setBusy(true);
    try {
      await api.put(`/sessions/${sessionId}/attendance/bulk`, { studentIds: ids, status: "present" });
      toast.success("Đã đánh dấu tất cả có mặt.");
    } catch (e) {
      setItems(prev);
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function transition(kind: "submit" | "lock", okMsg: string) {
    if (!sessionId) return;
    setBusy(true);
    try {
      const res = await api.post<{ item: { status: SessionStatus } }>(`/sessions/${sessionId}/${kind}`);
      setSessionStatus(res.item.status);
      toast.success(okMsg);
      await invalidate();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function doReopen() {
    if (!sessionId) return;
    setBusy(true);
    try {
      const res = await api.post<{ item: { status: SessionStatus } }>(`/sessions/${sessionId}/reopen`, { reason: reopenReason.trim() || undefined });
      setSessionStatus(res.item.status);
      toast.success("Đã mở lại buổi điểm danh.");
      setReopenOpen(false);
      setReopenReason("");
      await invalidate();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const pageState = isLoading ? "loading" : isError ? "error" : classes.length === 0 ? "empty-new" : "success";

  return (
    <div className="pb-24 lg:pb-0">
      <PageHeader
        title="Điểm danh"
        subtitle="Chọn lớp và buổi, chạm để đổi trạng thái từng học sinh."
        icon={<ClipboardCheck />}
      />

      <StateBlock
        state={pageState}
        onRetry={() => refetch()}
        emptyTitle="Chưa có lớp học"
        emptyDescription="Cần tạo lớp học trước khi điểm danh."
        loadingVariant="list"
      >
        {/* Bộ chọn lớp / ngày / buổi */}
        <div className="grid grid-cols-1 gap-3 rounded-xl border border-border bg-card p-3 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label>Lớp</Label>
            <Select value={classId} onValueChange={setClassId}>
              <SelectTrigger>
                <SelectValue placeholder="Chọn lớp" />
              </SelectTrigger>
              <SelectContent>
                {classes.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name} ({c.code})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="att-date">Ngày</Label>
            <Input id="att-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Buổi</Label>
            <Select value={label} onValueChange={setLabel}>
              <SelectTrigger>
                <SelectValue placeholder="Chọn buổi" />
              </SelectTrigger>
              <SelectContent>
                {labelOptions.map((l) => (
                  <SelectItem key={l} value={l}>
                    {l}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Trạng thái buổi + tóm tắt */}
        {sessionId && (
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-border bg-card px-3 py-2.5 text-sm">
            <div className="flex items-center gap-2">
              <span className="text-muted-foreground">Buổi:</span>
              <StatusPill label={SESSION_LABELS[sessionStatus]} tone={SESSION_TONE[sessionStatus]} />
            </div>
            <div className="h-4 w-px bg-border" />
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-success">Có mặt {counts.present}</span>
              <span className="text-warning">Trễ {counts.late}</span>
              <span className="text-danger">Vắng KP {counts.absent}</span>
              <span className="text-info">Vắng CP {counts.excused}</span>
              <span className="text-muted-foreground">/ {items.length} HS</span>
            </div>
          </div>
        )}

        {locked && (
          <div className="mt-3 flex items-center gap-2 rounded-lg border border-locked/30 bg-locked/10 px-3 py-2 text-sm text-locked">
            <Lock className="size-4" /> Buổi đã khóa — không thể chỉnh sửa.{" "}
            {admin && (
              <button className="ml-1 font-medium underline" onClick={() => setReopenOpen(true)} disabled={busy}>
                Mở khóa
              </button>
            )}
          </div>
        )}

        {/* Ô tìm + đánh dấu tất cả */}
        <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative w-full sm:max-w-xs">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Tìm học sinh…" className="pl-8" />
          </div>
          <div className="flex-1" />
          <Button variant="outline" onClick={() => void markAllPresent()} disabled={busy || locked || items.length === 0}>
            <CheckCheck className="size-4" /> Tất cả có mặt
          </Button>
        </div>

        {/* Lưới học sinh */}
        <div className="mt-3">
          {(sessionQuery.isLoading || attendanceQuery.isLoading) && !items.length ? (
            <div className="grid place-items-center py-14 text-muted-foreground">
              <Loader2 className="size-6 animate-spin" />
            </div>
          ) : sessionQuery.isError || attendanceQuery.isError ? (
            <div className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
              Không tải được danh sách. <button className="font-medium text-primary underline" onClick={() => void attendanceQuery.refetch()}>Thử lại</button>
            </div>
          ) : items.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">Lớp này chưa có học sinh đang học.</div>
          ) : filtered.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
              Không tìm thấy học sinh khớp. <button className="font-medium text-primary underline" onClick={() => setSearch("")}>Xóa tìm</button>
            </div>
          ) : (
            <div className="space-y-2">
              {filtered.map((it, idx) => (
                <div key={it.studentId} className="flex flex-col gap-2 rounded-xl border border-border bg-card p-3 sm:flex-row sm:items-center">
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <span className="grid size-8 shrink-0 place-items-center rounded-full bg-muted text-xs font-semibold tabular-nums text-muted-foreground">{idx + 1}</span>
                    <div className="min-w-0">
                      <div className="truncate font-medium">{it.name}</div>
                      <div className="truncate text-xs text-muted-foreground">{it.code}</div>
                    </div>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5 sm:flex sm:w-auto">
                    {ATTENDANCE_ORDER.map((st) => {
                      const active = it.status === st;
                      return (
                        <button
                          key={st}
                          type="button"
                          disabled={locked}
                          onClick={() => void setStatus(it.studentId, st)}
                          className={cn(
                            "h-9 rounded-lg border px-2.5 text-xs font-medium transition-colors sm:min-w-[72px]",
                            active ? ATTENDANCE_SOLID[st] : "border-border bg-background text-muted-foreground hover:bg-accent/50",
                            locked && "cursor-not-allowed opacity-60",
                          )}
                        >
                          {ATTENDANCE_LABELS[st]}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Thanh hành động dính đáy (mobile) + inline (desktop) */}
        {sessionId && items.length > 0 && (
          <div className="fixed inset-x-0 bottom-16 z-10 flex items-center gap-2 border-t border-border bg-surface/95 px-4 py-2.5 backdrop-blur lg:static lg:mt-4 lg:border-0 lg:bg-transparent lg:px-0 lg:py-0">
            <div className="flex-1 text-xs text-muted-foreground lg:hidden">{SESSION_LABELS[sessionStatus]}</div>
            {sessionStatus !== "locked" && (
              <>
                {sessionStatus === "open" && (
                  <Button className="flex-1 sm:flex-none" onClick={() => void transition("submit", "Đã nộp buổi điểm danh.")} disabled={busy}>
                    <Send className="size-4" /> Nộp
                  </Button>
                )}
                {sessionStatus === "submitted" && admin && (
                  <Button variant="outline" onClick={() => setReopenOpen(true)} disabled={busy}>
                    <LockOpen className="size-4" /> Mở lại
                  </Button>
                )}
                {admin && (
                  <Button variant="outline" className="flex-1 sm:flex-none" onClick={() => void transition("lock", "Đã khóa buổi.")} disabled={busy}>
                    <Lock className="size-4" /> Khóa
                  </Button>
                )}
              </>
            )}
          </div>
        )}
      </StateBlock>

      {/* Mở lại / mở khóa buổi — nhập lý do */}
      <Dialog open={reopenOpen} onOpenChange={(v) => !busy && setReopenOpen(v)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Mở lại buổi điểm danh</DialogTitle>
            <DialogDescription>Buổi sẽ chuyển về trạng thái đang mở để chỉnh sửa. Nhập lý do để lưu vào nhật ký.</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="reopen-reason">Lý do</Label>
            <Textarea id="reopen-reason" rows={3} value={reopenReason} onChange={(e) => setReopenReason(e.target.value)} placeholder="VD: Sửa nhầm trạng thái học sinh…" />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setReopenOpen(false)} disabled={busy}>
              Hủy
            </Button>
            <Button onClick={() => void doReopen()} disabled={busy}>
              {busy ? <><Loader2 className="size-4 animate-spin" /> Đang mở…</> : "Mở lại buổi"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
