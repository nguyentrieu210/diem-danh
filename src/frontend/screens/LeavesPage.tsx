import { useMemo, useState } from "react";
import { toast } from "sonner";
import { CalendarOff, Plus, MoreHorizontal, Pencil, Check, Ban } from "lucide-react";
import { api, errorMessage } from "@/lib/apiClient";
import { useAppState, useInvalidateState } from "@/hooks/useAppState";
import type { Leave, LeaveStatus } from "@/lib/types";
import { formatDateVN, deburr, todayIso, LEAVE_STATUS_LABELS, LEAVE_STATUS_TONE } from "@/shared/format";
import { PageHeader } from "@/components/kit/PageHeader";
import { StateBlock } from "@/components/kit/StateBlock";
import { StatusPill } from "@/components/kit/StatusPill";
import { DataView, type DataColumn } from "@/components/kit/DataView";
import { FormDrawer, FormGrid, Field } from "@/components/kit/FormDrawer";
import { LinkField } from "@/components/kit/LinkField";
import { ConfirmDialog } from "@/components/kit/ConfirmDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

const LEAVE_STATUS_KEYS: LeaveStatus[] = ["reported", "made_up", "cancelled"];

type CreateForm = { studentId: string; classId: string; leaveDate: string; makeupDate: string; reason: string };
type EditForm = { makeupDate: string; reason: string; status: LeaveStatus };

function emptyCreate(): CreateForm {
  return { studentId: "", classId: "", leaveDate: todayIso(), makeupDate: "", reason: "" };
}

export default function LeavesPage() {
  const { data, isLoading, isError, refetch } = useAppState();
  const invalidate = useInvalidateState();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [classFilter, setClassFilter] = useState("all");

  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState<CreateForm>(emptyCreate);
  const [creating, setCreating] = useState(false);

  const [editing, setEditing] = useState<Leave | null>(null);
  const [editForm, setEditForm] = useState<EditForm>({ makeupDate: "", reason: "", status: "reported" });
  const [savingEdit, setSavingEdit] = useState(false);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState<Leave | null>(null);
  const [cancelBusy, setCancelBusy] = useState(false);

  const classes = data?.classes ?? [];

  const studentOptions = useMemo(
    () => (data?.students ?? []).filter((s) => s.learningStatus === "dang_hoc").map((s) => ({ id: s.id, label: s.name, description: s.code })),
    [data],
  );
  const classOptions = useMemo(
    () => classes.filter((c) => c.status === "active").map((c) => ({ id: c.id, label: `${c.name} (${c.code})` })),
    [classes],
  );

  const rows = useMemo(() => {
    let list = [...(data?.leaves ?? [])].sort((a, b) => b.leaveDate.localeCompare(a.leaveDate));
    if (statusFilter !== "all") list = list.filter((l) => l.status === statusFilter);
    if (classFilter !== "all") list = list.filter((l) => l.classId === classFilter);
    const q = deburr(search.trim().toLowerCase());
    if (q) list = list.filter((l) => deburr(l.studentName.toLowerCase()).includes(q));
    return list;
  }, [data, statusFilter, classFilter, search]);

  function openCreate() {
    setCreateForm(emptyCreate());
    setCreateOpen(true);
  }

  async function submitCreate() {
    if (!createForm.studentId) {
      toast.error("Chọn học sinh báo nghỉ.");
      return;
    }
    if (!createForm.leaveDate) {
      toast.error("Chọn ngày nghỉ.");
      return;
    }
    setCreating(true);
    try {
      await api.post("/leave", {
        studentId: createForm.studentId,
        classId: createForm.classId || undefined,
        leaveDate: createForm.leaveDate,
        makeupDate: createForm.makeupDate || undefined,
        reason: createForm.reason || undefined,
      });
      toast.success("Đã ghi nhận báo nghỉ.");
      await invalidate();
      setCreateOpen(false);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setCreating(false);
    }
  }

  function openEdit(l: Leave) {
    setEditing(l);
    setEditForm({ makeupDate: l.makeupDate ?? "", reason: l.reason ?? "", status: l.status });
  }

  async function submitEdit() {
    if (!editing) return;
    setSavingEdit(true);
    try {
      await api.put(`/leave/${editing.id}`, {
        makeupDate: editForm.makeupDate || null,
        reason: editForm.reason || null,
        status: editForm.status,
      });
      toast.success("Đã cập nhật báo nghỉ.");
      await invalidate();
      setEditing(null);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSavingEdit(false);
    }
  }

  async function markMadeUp(l: Leave) {
    setBusyId(l.id);
    try {
      await api.put(`/leave/${l.id}`, { status: "made_up" });
      toast.success("Đã đánh dấu đã bù.");
      await invalidate();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusyId(null);
    }
  }

  async function doCancel() {
    if (!cancelling) return;
    setCancelBusy(true);
    try {
      await api.put(`/leave/${cancelling.id}`, { status: "cancelled" });
      toast.success("Đã hủy báo nghỉ.");
      await invalidate();
      setCancelling(null);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setCancelBusy(false);
    }
  }

  const columns: DataColumn<Leave>[] = [
    { key: "student", header: "Học sinh", cell: (l) => <span className="font-medium">{l.studentName}</span> },
    { key: "class", header: "Lớp", cell: (l) => l.className || "—", cardLabel: "Lớp" },
    { key: "leaveDate", header: "Ngày nghỉ", cell: (l) => formatDateVN(l.leaveDate), className: "tabular-nums", cardLabel: "Ngày nghỉ" },
    { key: "makeupDate", header: "Ngày bù", cell: (l) => formatDateVN(l.makeupDate), className: "tabular-nums", cardLabel: "Ngày bù" },
    { key: "reason", header: "Lý do", cell: (l) => l.reason || "—", cardLabel: "Lý do" },
    { key: "status", header: "Trạng thái", cell: (l) => <StatusPill label={LEAVE_STATUS_LABELS[l.status]} tone={LEAVE_STATUS_TONE[l.status]} />, cardLabel: "Trạng thái" },
  ];

  const pageState = isLoading
    ? "loading"
    : isError
      ? "error"
      : (data?.leaves.length ?? 0) === 0
        ? "empty-new"
        : rows.length === 0
          ? "empty-filtered"
          : "success";

  return (
    <div>
      <PageHeader
        title="Báo nghỉ"
        subtitle="Ghi nhận học sinh xin nghỉ và lịch học bù."
        icon={<CalendarOff />}
        actions={
          <Button onClick={openCreate}>
            <Plus className="size-4" /> Báo nghỉ
          </Button>
        }
      />

      <StateBlock
        state={pageState}
        onRetry={() => refetch()}
        onCreate={openCreate}
        createLabel="Báo nghỉ"
        createIcon={<Plus />}
        emptyTitle="Chưa có báo nghỉ"
        emptyDescription="Ghi nhận học sinh xin nghỉ để theo dõi lịch học bù."
        onClearFilter={() => {
          setSearch("");
          setStatusFilter("all");
          setClassFilter("all");
        }}
      >
        <DataView<Leave>
          rows={rows}
          getId={(l) => l.id}
          columns={columns}
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder="Tìm tên học sinh…"
          cardTitle={(l) => l.studentName}
          cardSubtitle={(l) => l.className || "—"}
          filters={
            <>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-full sm:w-40">
                  <SelectValue placeholder="Tất cả trạng thái" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tất cả trạng thái</SelectItem>
                  {LEAVE_STATUS_KEYS.map((k) => (
                    <SelectItem key={k} value={k}>
                      {LEAVE_STATUS_LABELS[k]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={classFilter} onValueChange={setClassFilter}>
                <SelectTrigger className="w-full sm:w-48">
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
            </>
          }
          rowActions={(l) => (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="size-8" disabled={busyId === l.id}>
                  <MoreHorizontal className="size-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {l.status === "reported" && (
                  <DropdownMenuItem onClick={() => markMadeUp(l)}>
                    <Check className="size-4" /> Đánh dấu đã bù
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem onClick={() => openEdit(l)}>
                  <Pencil className="size-4" /> Sửa
                </DropdownMenuItem>
                {l.status !== "cancelled" && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem className="text-danger" onClick={() => setCancelling(l)}>
                      <Ban className="size-4" /> Hủy báo nghỉ
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        />
      </StateBlock>

      {/* Tạo báo nghỉ */}
      <FormDrawer
        open={createOpen}
        onOpenChange={setCreateOpen}
        title="Báo nghỉ"
        description="Ghi nhận học sinh xin nghỉ buổi học."
        onSubmit={submitCreate}
        submitLabel="Ghi nhận"
        submitting={creating}
        submitDisabled={!createForm.studentId || !createForm.leaveDate}
      >
        <FormGrid>
          <Field label="Học sinh" required full>
            <LinkField
              value={createForm.studentId}
              onChange={(id) => setCreateForm((f) => ({ ...f, studentId: id }))}
              options={studentOptions}
              placeholder="Chọn học sinh"
              emptyText="Không có học sinh đang học."
            />
          </Field>
          <Field label="Lớp" full>
            <LinkField
              value={createForm.classId}
              onChange={(id) => setCreateForm((f) => ({ ...f, classId: id }))}
              options={classOptions}
              placeholder="Chọn lớp (tùy chọn)"
              emptyText="Không có lớp phù hợp."
            />
          </Field>
          <Field label="Ngày nghỉ" htmlFor="lv-date" required>
            <Input id="lv-date" type="date" value={createForm.leaveDate} onChange={(ev) => setCreateForm((f) => ({ ...f, leaveDate: ev.target.value }))} />
          </Field>
          <Field label="Ngày dự định bù" htmlFor="lv-makeup">
            <Input id="lv-makeup" type="date" value={createForm.makeupDate} onChange={(ev) => setCreateForm((f) => ({ ...f, makeupDate: ev.target.value }))} />
          </Field>
          <Field label="Lý do" htmlFor="lv-reason" full>
            <Textarea id="lv-reason" rows={2} value={createForm.reason} onChange={(ev) => setCreateForm((f) => ({ ...f, reason: ev.target.value }))} placeholder="Lý do xin nghỉ…" />
          </Field>
        </FormGrid>
      </FormDrawer>

      {/* Sửa báo nghỉ */}
      <FormDrawer
        open={!!editing}
        onOpenChange={(v) => !v && setEditing(null)}
        title="Sửa báo nghỉ"
        description={editing ? `${editing.studentName} — nghỉ ${formatDateVN(editing.leaveDate)}` : ""}
        onSubmit={submitEdit}
        submitLabel="Cập nhật"
        submitting={savingEdit}
      >
        <FormGrid>
          <Field label="Trạng thái" full>
            <Select value={editForm.status} onValueChange={(v) => setEditForm((f) => ({ ...f, status: v as LeaveStatus }))}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {LEAVE_STATUS_KEYS.map((k) => (
                  <SelectItem key={k} value={k}>
                    {LEAVE_STATUS_LABELS[k]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Ngày dự định bù" htmlFor="lv-edit-makeup" full>
            <Input id="lv-edit-makeup" type="date" value={editForm.makeupDate} onChange={(ev) => setEditForm((f) => ({ ...f, makeupDate: ev.target.value }))} />
          </Field>
          <Field label="Lý do" htmlFor="lv-edit-reason" full>
            <Textarea id="lv-edit-reason" rows={2} value={editForm.reason} onChange={(ev) => setEditForm((f) => ({ ...f, reason: ev.target.value }))} placeholder="Lý do xin nghỉ…" />
          </Field>
        </FormGrid>
      </FormDrawer>

      <ConfirmDialog
        open={!!cancelling}
        onOpenChange={(v) => !v && setCancelling(null)}
        title="Hủy báo nghỉ?"
        description={cancelling ? `Hủy báo nghỉ ngày ${formatDateVN(cancelling.leaveDate)} của ${cancelling.studentName}.` : ""}
        confirmLabel="Hủy báo nghỉ"
        destructive
        loading={cancelBusy}
        onConfirm={doCancel}
      />
    </div>
  );
}
