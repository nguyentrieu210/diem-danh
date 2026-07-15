import { useMemo, useState } from "react";
import * as XLSX from "xlsx";
import { toast } from "sonner";
import { Wallet, CircleDollarSign, CircleCheck, CircleX, MoreHorizontal, Pencil, Check, Download, Trash2 } from "lucide-react";
import { api, errorMessage } from "@/lib/apiClient";
import { useAppState, useInvalidateState } from "@/hooks/useAppState";
import type { Enrollment, FeeStatus } from "@/lib/types";
import { formatVND, parseVND, deburr, FEE_STATUS_LABELS, FEE_STATUS_TONE, FEE_STATUS_OPTIONS } from "@/shared/format";
import { useAuthStore, isAdmin } from "@/stores/auth";
import { PageHeader } from "@/components/kit/PageHeader";
import { StateBlock } from "@/components/kit/StateBlock";
import { StatCard } from "@/components/kit/StatCard";
import { StatusPill } from "@/components/kit/StatusPill";
import { DataView, type DataColumn } from "@/components/kit/DataView";
import { FormDrawer, FormGrid, Field } from "@/components/kit/FormDrawer";
import { ConfirmDialog } from "@/components/kit/ConfirmDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

type FeeForm = { feeStatus: FeeStatus; feeAmount: string; feeNote: string };

export default function FeesPage() {
  const { data, isLoading, isError, refetch } = useAppState();
  const invalidate = useInvalidateState();
  const admin = isAdmin(useAuthStore((s) => s.user));

  const [search, setSearch] = useState("");
  const [classFilter, setClassFilter] = useState("all");
  const [editing, setEditing] = useState<Enrollment | null>(null);
  const [form, setForm] = useState<FeeForm>({ feeStatus: "unpaid", feeAmount: "0", feeNote: "" });
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState<Enrollment | null>(null);
  const [removeBusy, setRemoveBusy] = useState(false);

  const classes = data?.classes ?? [];

  const rows = useMemo(() => {
    let list = data?.enrollments ?? [];
    if (classFilter !== "all") list = list.filter((e) => e.classId === classFilter);
    const q = deburr(search.trim().toLowerCase());
    if (q) list = list.filter((e) => deburr(`${e.studentName} ${e.studentCode}`.toLowerCase()).includes(q));
    return list;
  }, [data, classFilter, search]);

  const summary = useMemo(() => {
    const acc = {
      paid: { count: 0, money: 0 },
      unpaid: { count: 0, money: 0 },
      partial: { count: 0, money: 0 },
    };
    for (const e of rows) {
      if (e.feeStatus === "paid") {
        acc.paid.count += 1;
        acc.paid.money += e.feeAmount;
      } else if (e.feeStatus === "unpaid") {
        acc.unpaid.count += 1;
        acc.unpaid.money += e.feeAmount;
      } else if (e.feeStatus === "partial") {
        acc.partial.count += 1;
        acc.partial.money += e.feeAmount;
      }
    }
    return acc;
  }, [rows]);

  function openEdit(e: Enrollment) {
    setEditing(e);
    setForm({ feeStatus: e.feeStatus, feeAmount: String(e.feeAmount ?? 0), feeNote: e.feeNote ?? "" });
  }

  async function submitFee() {
    if (!editing) return;
    setSaving(true);
    try {
      await api.put(`/enrollments/${editing.id}/fee`, {
        feeStatus: form.feeStatus,
        feeAmount: parseVND(form.feeAmount),
        feeNote: form.feeNote || "",
      });
      toast.success("Đã cập nhật học phí.");
      await invalidate();
      setEditing(null);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function markPaid(e: Enrollment) {
    try {
      await api.put(`/enrollments/${e.id}/fee`, { feeStatus: "paid" });
      toast.success("Đã cập nhật học phí.");
      await invalidate();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }

  async function doRemove() {
    if (!removing) return;
    setRemoveBusy(true);
    try {
      await api.del(`/enrollments/${removing.id}`);
      toast.success("Đã gỡ ghi danh.");
      await invalidate();
      setRemoving(null);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setRemoveBusy(false);
    }
  }

  function exportExcel() {
    const aoa: (string | number)[][] = [
      ["Học sinh", "Mã", "Lớp", "Số tiền", "Trạng thái", "Ghi chú"],
      ...rows.map((e) => [e.studentName, e.studentCode, e.className, formatVND(e.feeAmount), FEE_STATUS_LABELS[e.feeStatus], e.feeNote || ""]),
    ];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "HocPhi");
    XLSX.writeFile(wb, "hoc-phi.xlsx");
  }

  const columns: DataColumn<Enrollment>[] = [
    {
      key: "student",
      header: "Học sinh",
      cell: (e) => (
        <div className="min-w-0">
          <div className="truncate font-medium">{e.studentName}</div>
          <div className="truncate text-xs text-muted-foreground">{e.studentCode}</div>
        </div>
      ),
    },
    { key: "class", header: "Lớp", cell: (e) => e.className || "—", cardLabel: "Lớp" },
    { key: "amount", header: "Số tiền", cell: (e) => formatVND(e.feeAmount), className: "tabular-nums text-right", cardLabel: "Số tiền" },
    { key: "status", header: "Trạng thái", cell: (e) => <StatusPill label={FEE_STATUS_LABELS[e.feeStatus]} tone={FEE_STATUS_TONE[e.feeStatus]} />, cardLabel: "Trạng thái" },
    { key: "note", header: "Ghi chú", cell: (e) => e.feeNote || "—", cardLabel: "Ghi chú" },
  ];

  const pageState = isLoading
    ? "loading"
    : isError
      ? "error"
      : (data?.enrollments.length ?? 0) === 0
        ? "empty-new"
        : rows.length === 0
          ? "empty-filtered"
          : "success";

  return (
    <div>
      <PageHeader title="Học phí" subtitle="Theo dõi học phí theo từng lớp học sinh ghi danh." icon={<Wallet />} />

      {pageState === "success" && (
        <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <StatCard tone="success" icon={<CircleCheck />} label="Đã đóng" value={summary.paid.count} hint={formatVND(summary.paid.money)} />
          <StatCard tone="danger" icon={<CircleX />} label="Chưa đóng" value={summary.unpaid.count} hint={formatVND(summary.unpaid.money)} />
          <StatCard tone="warning" icon={<CircleDollarSign />} label="Đóng 1 phần" value={summary.partial.count} hint={formatVND(summary.partial.money)} />
        </div>
      )}

      <StateBlock
        state={pageState}
        onRetry={() => refetch()}
        emptyTitle="Chưa có ghi danh"
        emptyDescription="Ghi danh học sinh vào lớp từ màn Học sinh."
        onClearFilter={() => {
          setSearch("");
          setClassFilter("all");
        }}
      >
        <DataView<Enrollment>
          rows={rows}
          getId={(e) => e.id}
          columns={columns}
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder="Tìm tên, mã học sinh…"
          cardTitle={(e) => e.studentName}
          cardSubtitle={(e) => e.studentCode}
          filters={
            <Select value={classFilter} onValueChange={setClassFilter}>
              <SelectTrigger className="w-full sm:w-52">
                <SelectValue placeholder="Tất cả lớp" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tất cả lớp</SelectItem>
                {classes.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name} ({c.code})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          }
          actions={
            <Button variant="outline" onClick={exportExcel} disabled={rows.length === 0}>
              <Download className="size-4" /> Xuất Excel
            </Button>
          }
          rowActions={(e) => (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="size-8">
                  <MoreHorizontal className="size-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => openEdit(e)}>
                  <Pencil className="size-4" /> Sửa học phí
                </DropdownMenuItem>
                {e.feeStatus !== "paid" && (
                  <DropdownMenuItem onClick={() => markPaid(e)}>
                    <Check className="size-4" /> Đánh dấu đã đóng
                  </DropdownMenuItem>
                )}
                {admin && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem className="text-danger" onClick={() => setRemoving(e)}>
                      <Trash2 className="size-4" /> Gỡ ghi danh
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        />
      </StateBlock>

      {/* Sửa học phí */}
      <FormDrawer
        open={!!editing}
        onOpenChange={(v) => !v && setEditing(null)}
        title="Sửa học phí"
        description={editing ? `${editing.studentName} — ${editing.className}` : ""}
        onSubmit={submitFee}
        submitLabel="Cập nhật"
        submitting={saving}
      >
        <FormGrid>
          <Field label="Trạng thái" full>
            <Select value={form.feeStatus} onValueChange={(v) => setForm((f) => ({ ...f, feeStatus: v as FeeStatus }))}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {FEE_STATUS_OPTIONS.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Số tiền" htmlFor="fee-amount" hint={formatVND(parseVND(form.feeAmount))} full>
            <Input
              id="fee-amount"
              inputMode="numeric"
              value={form.feeAmount}
              onChange={(ev) => setForm((f) => ({ ...f, feeAmount: ev.target.value }))}
              placeholder="0"
            />
          </Field>
          <Field label="Ghi chú" htmlFor="fee-note" full>
            <Textarea
              id="fee-note"
              rows={2}
              value={form.feeNote}
              onChange={(ev) => setForm((f) => ({ ...f, feeNote: ev.target.value }))}
              placeholder="Ghi chú học phí…"
            />
          </Field>
        </FormGrid>
      </FormDrawer>

      <ConfirmDialog
        open={!!removing}
        onOpenChange={(v) => !v && setRemoving(null)}
        title="Gỡ ghi danh học sinh?"
        description={removing ? `${removing.studentName} sẽ bị gỡ khỏi lớp ${removing.className}. Thao tác này không thể hoàn tác.` : ""}
        confirmLabel="Gỡ ghi danh"
        destructive
        loading={removeBusy}
        onConfirm={doRemove}
      />
    </div>
  );
}
