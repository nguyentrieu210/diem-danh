import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { School, UserX, CalendarCheck2, AlertTriangle, ClipboardCheck, ChevronRight } from "lucide-react";
import { api } from "@/lib/apiClient";
import { useAppState } from "@/hooks/useAppState";
import { useAuthStore } from "@/stores/auth";
import type { DashboardReport } from "@/lib/types";
import { formatPct } from "@/shared/format";
import { PageHeader } from "@/components/kit/PageHeader";
import { StateBlock } from "@/components/kit/StateBlock";
import { StatCard } from "@/components/kit/StatCard";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";

export default function DashboardPage() {
  const { data, isLoading, isError, refetch } = useAppState();
  const navigate = useNavigate();
  const userName = useAuthStore((s) => s.user?.full_name);
  const [warnOpen, setWarnOpen] = useState(false);

  const report = useQuery({
    queryKey: ["reports", "dashboard"],
    queryFn: () => api.get<DashboardReport>("/reports/dashboard"),
    staleTime: 30_000,
  });
  const r = report.data;

  const today = data?.today ?? "";
  const activeClasses = useMemo(() => (data?.classes ?? []).filter((c) => c.status === "active"), [data]);
  const finalizedTodayClassIds = useMemo(() => {
    const set = new Set<string>();
    for (const s of data?.sessions ?? []) {
      if (s.date === today && (s.status === "submitted" || s.status === "locked")) set.add(s.classId);
    }
    return set;
  }, [data, today]);
  const classesPending = useMemo(() => activeClasses.filter((c) => !finalizedTodayClassIds.has(c.id)), [activeClasses, finalizedTodayClassIds]);

  const trend = r?.trend ?? [];
  const threshold = data?.settings.absenceAlertThreshold ?? 3;

  const pageState = isLoading || report.isLoading ? "loading" : isError || report.isError ? "error" : "success";

  return (
    <div>
      <PageHeader title={`Xin chào${userName ? ", " + userName : ""}`} subtitle="Tổng quan điểm danh nhà trường hôm nay." icon={<ClipboardCheck />} />

      <StateBlock
        state={pageState}
        onRetry={() => {
          void refetch();
          void report.refetch();
        }}
        loadingVariant="cards"
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Lớp chưa điểm danh hôm nay"
            value={r?.classesNotMarked ?? 0}
            hint={`trong ${activeClasses.length} lớp đang hoạt động`}
            icon={<School />}
            tone={(r?.classesNotMarked ?? 0) > 0 ? "warning" : "success"}
            onClick={() => navigate("/diem-danh")}
          />
          <StatCard
            label="Học sinh vắng hôm nay"
            value={r?.absentToday ?? 0}
            hint="vắng có phép + không phép"
            icon={<UserX />}
            tone={(r?.absentToday ?? 0) > 0 ? "danger" : "success"}
            onClick={() => navigate("/bao-cao")}
          />
          <StatCard
            label="Buổi đã điểm danh hôm nay"
            value={r?.sessionsMarkedToday ?? 0}
            hint="đã nộp hoặc đã khóa"
            icon={<CalendarCheck2 />}
            tone="primary"
            onClick={() => navigate("/buoi-diem-danh")}
          />
          <StatCard
            label={`HS cảnh báo chuyên cần (≥ ${threshold} vắng KP)`}
            value={r?.warnCount ?? 0}
            hint="vắng không phép trong tháng · bấm để xem"
            icon={<AlertTriangle />}
            tone={(r?.warnCount ?? 0) > 0 ? "danger" : "success"}
            onClick={() => ((r?.warnStudents.length ?? 0) > 0 ? setWarnOpen(true) : navigate("/bao-cao"))}
          />
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
          <Card className="p-4 lg:col-span-2">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold">Tỷ lệ chuyên cần 7 ngày gần đây</h2>
              <span className="text-xs text-muted-foreground">{trend.length} ngày có buổi</span>
            </div>
            {trend.length === 0 ? (
              <div className="grid h-40 place-items-center text-sm text-muted-foreground">Chưa có dữ liệu điểm danh.</div>
            ) : (
              <div className="flex h-44 items-stretch gap-2">
                {trend.map((d) => (
                  <div key={d.date} className="flex min-w-0 flex-1 flex-col items-center gap-1.5">
                    <div className="text-[11px] font-medium tabular-nums text-muted-foreground">{formatPct(d.rate)}</div>
                    <div className="flex min-h-0 w-full flex-1 items-end justify-center">
                      <div
                        className="w-full max-w-[64px] rounded-t bg-primary/80 transition-[height] duration-500"
                        style={{ height: `${Math.max(3, Math.min(100, d.rate))}%` }}
                        title={`${d.date}: ${formatPct(d.rate)}`}
                      />
                    </div>
                    <div className="text-[11px] tabular-nums text-muted-foreground">
                      {d.date.slice(8, 10)}/{d.date.slice(5, 7)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="p-4">
            <h2 className="mb-3 text-sm font-semibold">Lớp chưa điểm danh hôm nay</h2>
            {classesPending.length === 0 ? (
              <div className="grid h-40 place-items-center text-center text-sm text-muted-foreground">Tất cả lớp đã điểm danh. Tuyệt vời!</div>
            ) : (
              <div className="max-h-64 space-y-1.5 overflow-y-auto">
                {classesPending.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => navigate(`/diem-danh?class=${c.id}`)}
                    className="flex w-full items-center gap-2 rounded-lg border border-border px-3 py-2 text-left text-sm transition-colors hover:bg-accent/50"
                  >
                    <School className="size-4 shrink-0 text-primary" />
                    <span className="min-w-0 flex-1 truncate">
                      {c.name} <span className="text-muted-foreground">({c.code})</span>
                    </span>
                    <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                  </button>
                ))}
              </div>
            )}
            <Button variant="outline" className="mt-3 w-full" onClick={() => navigate("/diem-danh")}>
              <ClipboardCheck className="size-4" /> Tới điểm danh
            </Button>
          </Card>
        </div>
      </StateBlock>

      <Dialog open={warnOpen} onOpenChange={setWarnOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Học sinh cảnh báo chuyên cần</DialogTitle>
            <DialogDescription>Vắng không phép ≥ {threshold} buổi trong tháng này.</DialogDescription>
          </DialogHeader>
          <div className="max-h-72 space-y-1.5 overflow-y-auto">
            {(r?.warnStudents ?? []).map((s) => (
              <div key={s.id} className="flex items-center justify-between rounded-lg bg-danger/10 px-3 py-2 text-sm">
                <span className="min-w-0 truncate">{s.name}</span>
                <span className="shrink-0 font-semibold text-danger">{s.count} buổi</span>
              </div>
            ))}
            {(r?.warnStudents.length ?? 0) === 0 && <div className="py-6 text-center text-sm text-muted-foreground">Không có học sinh nào.</div>}
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setWarnOpen(false);
                navigate("/bao-cao");
              }}
            >
              Xem báo cáo chi tiết
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
