import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import * as XLSX from "xlsx";
import { BarChart3, Download, Loader2, AlertTriangle } from "lucide-react";
import { api } from "@/lib/apiClient";
import { useAppState } from "@/hooks/useAppState";
import type { AttendanceReport } from "@/lib/types";
import { formatPct, formatDateVN, TERM_LABELS } from "@/shared/format";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/kit/PageHeader";
import { StateBlock } from "@/components/kit/StateBlock";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export default function ReportsPage() {
  const { data, isLoading, isError, refetch } = useAppState();
  const [classId, setClassId] = useState("");
  const [termId, setTermId] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState(todayIso());

  const activeClasses = useMemo(() => (data?.classes ?? []).filter((c) => c.status !== "archived"), [data]);

  // Mặc định: lớp đầu tiên + khoảng ngày học kỳ hiện hành (hoặc 60 ngày gần đây).
  useEffect(() => {
    if (!data) return;
    if (!classId && activeClasses.length > 0) setClassId(activeClasses[0].id);
    if (!from) {
      const current = data.terms.find((t) => t.isCurrent);
      if (current) {
        setTermId(current.id);
        setFrom(current.startDate);
        setTo(current.endDate < todayIso() ? current.endDate : todayIso());
      } else {
        const d = new Date();
        d.setDate(d.getDate() - 60);
        setFrom(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  const report = useQuery({
    queryKey: ["reports", "attendance", classId, termId, from, to],
    enabled: !!classId,
    queryFn: () =>
      api.get<AttendanceReport>("/reports/attendance", {
        classId,
        termId: termId || undefined,
        from: termId ? undefined : from || undefined,
        to: termId ? undefined : to || undefined,
      }),
    staleTime: 30_000,
  });

  const rows = useMemo(() => [...(report.data?.rows ?? [])].sort((a, b) => a.rate - b.rate), [report.data]);
  const threshold = report.data?.threshold ?? data?.settings.absenceAlertThreshold ?? 3;
  const warnRows = rows.filter((r) => r.warn);
  const chartRows = rows.slice(0, 15);

  function applyTerm(id: string) {
    setTermId(id);
    const t = data?.terms.find((x) => x.id === id);
    if (t) {
      setFrom(t.startDate);
      setTo(t.endDate);
    }
  }

  function exportExcel() {
    const cls = data?.classes.find((c) => c.id === classId);
    const aoa: (string | number)[][] = [
      ["Báo cáo chuyên cần", cls ? `${cls.name} (${cls.code})` : ""],
      ["Từ ngày", formatDateVN(report.data?.from ?? from), "Đến ngày", formatDateVN(report.data?.to ?? to)],
      [],
      ["STT", "Mã HS", "Họ tên", "Có mặt", "Đi trễ", "Vắng KP", "Vắng CP", "Tổng buổi", "% chuyên cần", "Cảnh báo"],
      ...rows.map((r, i) => [i + 1, r.code, r.name, r.present, r.late, r.absent, r.excused, r.total, r.rate, r.warn ? "X" : ""]),
    ];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "ChuyenCan");
    XLSX.writeFile(wb, `bao-cao-chuyen-can-${cls?.code ?? "lop"}.xlsx`);
  }

  const pageState = isLoading ? "loading" : isError ? "error" : activeClasses.length === 0 ? "empty-new" : "success";

  return (
    <div>
      <PageHeader
        title="Báo cáo chuyên cần"
        subtitle="Tỷ lệ chuyên cần theo học sinh, lọc theo lớp và khoảng thời gian."
        icon={<BarChart3 />}
        actions={
          <Button variant="outline" onClick={exportExcel} disabled={rows.length === 0}>
            <Download className="size-4" /> Xuất Excel
          </Button>
        }
      />

      <StateBlock
        state={pageState}
        onRetry={() => refetch()}
        emptyTitle="Chưa có lớp học"
        emptyDescription="Cần có lớp và dữ liệu điểm danh để xem báo cáo."
      >
        <div className="grid grid-cols-1 gap-3 rounded-xl border border-border bg-card p-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1.5">
            <Label>Lớp</Label>
            <Select value={classId} onValueChange={setClassId}>
              <SelectTrigger>
                <SelectValue placeholder="Chọn lớp" />
              </SelectTrigger>
              <SelectContent>
                {activeClasses.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name} ({c.code})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Học kỳ</Label>
            <Select value={termId} onValueChange={applyTerm}>
              <SelectTrigger>
                <SelectValue placeholder="Tùy chọn khoảng ngày" />
              </SelectTrigger>
              <SelectContent>
                {(data?.terms ?? []).map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {TERM_LABELS[t.name]} · {t.schoolYear}
                  </SelectItem>
                ))}
                {(data?.terms ?? []).length === 0 && <div className="px-2 py-2 text-xs text-muted-foreground">Chưa có học kỳ</div>}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="rp-from">Từ ngày</Label>
            <Input id="rp-from" type="date" value={from} onChange={(e) => { setTermId(""); setFrom(e.target.value); }} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="rp-to">Đến ngày</Label>
            <Input id="rp-to" type="date" value={to} onChange={(e) => { setTermId(""); setTo(e.target.value); }} />
          </div>
        </div>

        {report.isError ? (
          <div className="mt-4 rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
            Không tải được báo cáo. <button className="font-medium text-primary underline" onClick={() => report.refetch()}>Thử lại</button>
          </div>
        ) : (
          <>
            <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
              {/* Biểu đồ chuyên cần theo HS (15 thấp nhất) */}
              <Card className="p-4 lg:col-span-2">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-sm font-semibold">Chuyên cần theo học sinh (thấp nhất)</h2>
                  <span className="text-xs text-muted-foreground">{report.isFetching ? "Đang tải…" : `${rows.length} HS`}</span>
                </div>
                {report.isLoading ? (
                  <div className="grid h-40 place-items-center text-muted-foreground">
                    <Loader2 className="size-5 animate-spin" />
                  </div>
                ) : chartRows.length === 0 ? (
                  <div className="grid h-40 place-items-center text-sm text-muted-foreground">Không có dữ liệu trong khoảng đã chọn.</div>
                ) : (
                  <div className="space-y-1.5">
                    {chartRows.map((r) => (
                      <div key={r.studentId} className="flex items-center gap-2 text-xs">
                        <span className="w-28 shrink-0 truncate" title={r.name}>{r.name}</span>
                        <div className="h-4 flex-1 overflow-hidden rounded bg-muted">
                          <div className={cn("h-full rounded", r.warn ? "bg-danger" : "bg-primary/80")} style={{ width: `${Math.max(2, r.rate)}%` }} />
                        </div>
                        <span className={cn("w-12 shrink-0 text-right tabular-nums", r.warn && "font-semibold text-danger")}>{formatPct(r.rate)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </Card>

              <Card className="p-4">
                <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold">
                  <AlertTriangle className="size-4 text-danger" /> Vượt ngưỡng vắng KP (≥ {threshold})
                </h2>
                {warnRows.length === 0 ? (
                  <div className="grid h-32 place-items-center text-center text-sm text-muted-foreground">Không có học sinh vượt ngưỡng.</div>
                ) : (
                  <div className="max-h-48 space-y-1.5 overflow-y-auto">
                    {warnRows.map((r) => (
                      <div key={r.studentId} className="flex items-center justify-between rounded-lg bg-danger/10 px-3 py-1.5 text-sm">
                        <span className="min-w-0 truncate">{r.name}</span>
                        <span className="shrink-0 font-semibold text-danger">{r.absent} vắng KP</span>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            </div>

            <Card className="mt-4 p-0">
              <div className="border-b border-border px-4 py-3 text-sm font-semibold">Chi tiết theo học sinh</div>
              {report.isLoading ? (
                <div className="p-8 text-center text-sm text-muted-foreground">Đang tải báo cáo…</div>
              ) : rows.length === 0 ? (
                <div className="p-8 text-center text-sm text-muted-foreground">Chưa có dữ liệu điểm danh để thống kê.</div>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-muted/40 hover:bg-muted/40">
                        <TableHead className="w-12">STT</TableHead>
                        <TableHead>Mã</TableHead>
                        <TableHead>Họ tên</TableHead>
                        <TableHead className="text-right">Có mặt</TableHead>
                        <TableHead className="text-right">Trễ</TableHead>
                        <TableHead className="text-right">Vắng KP</TableHead>
                        <TableHead className="text-right">Vắng CP</TableHead>
                        <TableHead className="text-right">Tổng</TableHead>
                        <TableHead className="text-right">% chuyên cần</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {rows.map((r, i) => (
                        <TableRow key={r.studentId} className={cn(r.warn && "bg-danger/5")}>
                          <TableCell className="tabular-nums text-muted-foreground">{i + 1}</TableCell>
                          <TableCell className="tabular-nums">{r.code}</TableCell>
                          <TableCell className="font-medium">{r.name}</TableCell>
                          <TableCell className="text-right tabular-nums text-success">{r.present}</TableCell>
                          <TableCell className="text-right tabular-nums text-warning">{r.late}</TableCell>
                          <TableCell className="text-right tabular-nums text-danger">{r.absent}</TableCell>
                          <TableCell className="text-right tabular-nums text-info">{r.excused}</TableCell>
                          <TableCell className="text-right tabular-nums">{r.total}</TableCell>
                          <TableCell className={cn("text-right font-semibold tabular-nums", r.rate < 80 ? "text-danger" : "text-foreground")}>{formatPct(r.rate)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </Card>
          </>
        )}
      </StateBlock>
    </div>
  );
}
