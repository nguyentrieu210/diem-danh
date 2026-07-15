import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { CalendarCheck2, ClipboardCheck } from "lucide-react";

import type { SessionRecord, SessionStatus } from "@/lib/types";
import { useAppState } from "@/hooks/useAppState";
import { deburr, formatDateVN, SESSION_LABELS, SESSION_TONE } from "@/shared/format";

import { PageHeader } from "@/components/kit/PageHeader";
import { StateBlock, type ViewState } from "@/components/kit/StateBlock";
import { DataView, type DataColumn } from "@/components/kit/DataView";
import { StatusPill } from "@/components/kit/StatusPill";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const STATUS_ORDER: SessionStatus[] = ["open", "submitted", "locked"];

export default function SessionsPage() {
  const { data, isLoading, isError, refetch } = useAppState();
  const navigate = useNavigate();

  const [search, setSearch] = useState("");
  const [classFilter, setClassFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");

  const classLabel = (id: string): string => {
    const c = data?.classes.find((x) => x.id === id);
    return c ? `${c.name} (${c.code})` : "—";
  };

  const sessions = data?.sessions ?? [];
  const rows = useMemo(() => {
    let list = [...sessions].sort((a, b) => b.date.localeCompare(a.date));
    if (classFilter !== "all") list = list.filter((s) => s.classId === classFilter);
    if (statusFilter !== "all") list = list.filter((s) => s.status === statusFilter);
    const q = deburr(search.trim().toLowerCase());
    if (q) list = list.filter((s) => deburr(`${classLabel(s.classId)} ${s.label}`.toLowerCase()).includes(q));
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessions, classFilter, statusFilter, search, data?.classes]);

  function clearFilters() {
    setSearch("");
    setClassFilter("all");
    setStatusFilter("all");
  }

  function goAttendance(s: SessionRecord) {
    navigate(`/diem-danh?session=${s.id}&class=${s.classId}`);
  }

  const columns: DataColumn<SessionRecord>[] = [
    { key: "date", header: "Ngày", className: "tabular-nums", cell: (s) => formatDateVN(s.date) },
    { key: "class", header: "Lớp", cell: (s) => <span className="font-medium">{classLabel(s.classId)}</span> },
    { key: "label", header: "Nhãn", cell: (s) => s.label || "—" },
    {
      key: "counts",
      header: "Sĩ số / Vắng",
      className: "tabular-nums",
      cardLabel: "Sĩ số / Vắng",
      cell: (s) => {
        const absent = s.counts.absent + s.counts.excused;
        return (
          <span>
            {s.counts.total} / <span className={absent > 0 ? "font-medium text-danger" : "text-muted-foreground"}>{absent}</span>
          </span>
        );
      },
    },
    {
      key: "status",
      header: "Trạng thái",
      cell: (s) => <StatusPill label={SESSION_LABELS[s.status]} tone={SESSION_TONE[s.status]} />,
    },
  ];

  const viewState: ViewState = isLoading
    ? "loading"
    : isError
      ? "error"
      : !data
        ? "loading"
        : sessions.length === 0
          ? "empty-new"
          : rows.length === 0
            ? "empty-filtered"
            : "success";

  const filters = (
    <>
      <Select value={classFilter} onValueChange={setClassFilter}>
        <SelectTrigger className="w-full sm:w-48">
          <SelectValue placeholder="Tất cả lớp" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">Tất cả lớp</SelectItem>
          {(data?.classes ?? []).map((c) => (
            <SelectItem key={c.id} value={c.id}>
              {c.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select value={statusFilter} onValueChange={setStatusFilter}>
        <SelectTrigger className="w-full sm:w-40">
          <SelectValue placeholder="Tất cả trạng thái" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">Tất cả trạng thái</SelectItem>
          {STATUS_ORDER.map((st) => (
            <SelectItem key={st} value={st}>
              {SESSION_LABELS[st]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </>
  );

  return (
    <div>
      <PageHeader
        title="Buổi điểm danh"
        subtitle="Lịch sử các buổi điểm danh theo lớp và trạng thái."
        icon={<CalendarCheck2 />}
        actions={
          <Button onClick={() => navigate("/diem-danh")}>
            <ClipboardCheck /> Tới điểm danh
          </Button>
        }
      />

      <StateBlock
        state={viewState}
        onRetry={refetch}
        onCreate={() => navigate("/diem-danh")}
        createLabel="Tới điểm danh"
        emptyTitle="Chưa có buổi điểm danh"
        emptyDescription="Tạo buổi điểm danh tại màn Điểm danh."
        onClearFilter={clearFilters}
        loadingVariant="table"
      >
        <DataView<SessionRecord>
          rows={rows}
          getId={(s) => s.id}
          columns={columns}
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder="Tìm theo lớp hoặc nhãn buổi…"
          filters={filters}
          cardTitle={(s) => classLabel(s.classId)}
          cardSubtitle={(s) => `${formatDateVN(s.date)} · ${s.label || "—"}`}
          onRowClick={goAttendance}
          rowActions={(s) => (
            <Button variant="ghost" size="sm" className="gap-1" onClick={() => goAttendance(s)}>
              <ClipboardCheck className="size-4" /> Điểm danh
            </Button>
          )}
        />
      </StateBlock>
    </div>
  );
}
