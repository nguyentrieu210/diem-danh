import { useEffect, useMemo, useState } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import * as XLSX from "xlsx";
import { toast } from "sonner";
import { Users, Plus, Download, Upload, MoreHorizontal, ArrowRightLeft, Pencil, Archive, Trash2, AlertTriangle, GraduationCap, Loader2 } from "lucide-react";
import { api, errorMessage } from "@/lib/apiClient";
import { useAppState, useInvalidateState } from "@/hooks/useAppState";
import { isAdmin, useAuthStore } from "@/stores/auth";
import type { Student, LearningStatus, Gender, Enrollment } from "@/lib/types";
import { formatPhone, formatDateVN, formatVND, parseVND, initials, deburr, LEARNING_LABELS, LEARNING_TONE, LEARNING_OPTIONS, GENDER_OPTIONS, FEE_STATUS_LABELS, FEE_STATUS_TONE } from "@/shared/format";
import { PageHeader } from "@/components/kit/PageHeader";
import { StateBlock } from "@/components/kit/StateBlock";
import { StatusPill } from "@/components/kit/StatusPill";
import { DataView, type DataColumn } from "@/components/kit/DataView";
import { FormDrawer, FormGrid, Field } from "@/components/kit/FormDrawer";
import { LinkField } from "@/components/kit/LinkField";
import { ImageCell } from "@/components/kit/ImageCell";
import { ConfirmDialog } from "@/components/kit/ConfirmDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

const schema = z.object({
  name: z.string().min(2, "Nhập họ tên"),
  classId: z.string().min(1, "Chọn lớp"),
  code: z.string().optional(),
  guardianName: z.string().optional(),
  guardian: z.string().optional(),
  birthday: z.string().optional(),
  gender: z.enum(["Nam", "Nữ", "Khác"]).optional(),
  learningStatus: z.enum(["dang_hoc", "nghi", "chuyen_truong"]).optional(),
  note: z.string().optional(),
});
type FormValues = z.infer<typeof schema>;

const emptyForm: FormValues = { name: "", classId: "", code: "", guardianName: "", guardian: "", birthday: "", gender: "Nam", learningStatus: "dang_hoc", note: "" };

export default function StudentsPage() {
  const { data, isLoading, isError, refetch } = useAppState();
  const invalidate = useInvalidateState();
  const navigate = useNavigate();
  const admin = isAdmin(useAuthStore((s) => s.user));
  const [params, setParams] = useSearchParams();

  const [search, setSearch] = useState("");
  const [classFilter, setClassFilter] = useState("all");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<Student | null>(null);
  const [saving, setSaving] = useState(false);
  const [moveStudent, setMoveStudent] = useState<Student | null>(null);
  const [bulkIds, setBulkIds] = useState<string[] | null>(null);
  const [moveTarget, setMoveTarget] = useState("");
  const [moving, setMoving] = useState(false);
  const [archiving, setArchiving] = useState<Student | null>(null);
  const [archiveBusy, setArchiveBusy] = useState(false);
  const [enrollClassId, setEnrollClassId] = useState("");
  const [enrollFee, setEnrollFee] = useState("");
  const [enrolling, setEnrolling] = useState(false);

  const classes = useMemo(() => (data?.classes ?? []).filter((c) => c.status === "active"), [data]);
  const classById = useMemo(() => new Map((data?.classes ?? []).map((c) => [c.id, c])), [data]);
  const classOptions = useMemo(() => classes.map((c) => ({ id: c.id, label: `${c.name} (${c.code})`, description: `Khối ${c.grade}` })), [classes]);

  // Ghi danh (nhiều lớp) theo HS — nguồn thật v0.4.
  const enrollmentsByStudent = useMemo(() => {
    const m = new Map<string, Enrollment[]>();
    for (const e of data?.enrollments ?? []) {
      const arr = m.get(e.studentId) ?? [];
      arr.push(e);
      m.set(e.studentId, arr);
    }
    return m;
  }, [data?.enrollments]);
  const editingEnrollments = editing ? enrollmentsByStudent.get(editing.id) ?? [] : [];

  const form = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: emptyForm });

  // Cảnh báo trùng tên khi thêm mới (không chặn).
  const nameVal = form.watch("name");
  const dupName = useMemo(() => {
    if (editing || !nameVal || nameVal.trim().length < 2) return false;
    const q = deburr(nameVal.trim().toLowerCase());
    return (data?.students ?? []).some((s) => deburr(s.name.trim().toLowerCase()) === q);
  }, [editing, nameVal, data?.students]);

  useEffect(() => {
    if (params.get("new") === "1") {
      openCreate();
      params.delete("new");
      setParams(params, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function openCreate() {
    setEditing(null);
    form.reset({ ...emptyForm, classId: classFilter !== "all" ? classFilter : "" });
    setDrawerOpen(true);
  }

  function openEdit(s: Student) {
    setEditing(s);
    setEnrollClassId("");
    setEnrollFee("");
    form.reset({
      name: s.name,
      classId: s.classId,
      code: s.code,
      guardianName: s.guardianName,
      guardian: s.guardian,
      birthday: s.birthday,
      gender: s.gender,
      learningStatus: s.learningStatus,
      note: s.note,
    });
    setDrawerOpen(true);
  }

  // Mặc định chỉ hiện HS đang học; HS nghỉ/chuyển nằm ở Thùng rác.
  const students = useMemo(() => {
    let list = (data?.students ?? []).filter((s) => s.learningStatus === "dang_hoc");
    if (classFilter !== "all") list = list.filter((s) => s.classId === classFilter);
    const q = deburr(search.trim().toLowerCase());
    if (q) list = list.filter((s) => deburr(`${s.name} ${s.code} ${s.guardian} ${s.guardianName}`.toLowerCase()).includes(q));
    return list;
  }, [data, classFilter, search]);

  async function onSubmit(v: FormValues) {
    setSaving(true);
    try {
      if (editing) {
        await api.put(`/students/${editing.id}`, {
          name: v.name,
          guardian: v.guardian || null,
          guardianName: v.guardianName || null,
          birthday: v.birthday || null,
          gender: v.gender,
          note: v.note || null,
          learningStatus: v.learningStatus,
        });
        toast.success("Đã cập nhật học sinh.");
      } else {
        await api.post("/students", v);
        toast.success("Đã thêm học sinh.");
      }
      await invalidate();
      setDrawerOpen(false);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  async function saveAvatar(id: string, key: string) {
    try {
      await api.put(`/students/${id}`, { avatarKey: key });
      toast.success("Đã cập nhật ảnh.");
      await invalidate();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }

  async function addEnrollment() {
    if (!editing || !enrollClassId) {
      toast.error("Chọn lớp để ghi danh.");
      return;
    }
    setEnrolling(true);
    try {
      await api.post("/enrollments", { studentId: editing.id, classId: enrollClassId, feeAmount: enrollFee ? parseVND(enrollFee) : undefined });
      toast.success("Đã ghi danh vào lớp.");
      await invalidate();
      setEnrollClassId("");
      setEnrollFee("");
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setEnrolling(false);
    }
  }

  async function removeEnrollment(id: string) {
    try {
      await api.del(`/enrollments/${id}`);
      toast.success("Đã gỡ ghi danh.");
      await invalidate();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }

  async function doArchive() {
    if (!archiving) return;
    setArchiveBusy(true);
    try {
      await api.put(`/students/${archiving.id}`, { learningStatus: "nghi" });
      toast.success("Đã chuyển học sinh vào Thùng rác (nghỉ học).");
      await invalidate();
      setArchiving(null);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setArchiveBusy(false);
    }
  }

  async function doMove() {
    if (!moveTarget) {
      toast.error("Chọn lớp đích.");
      return;
    }
    setMoving(true);
    try {
      if (moveStudent) {
        await api.put(`/students/${moveStudent.id}/move-class`, { classId: moveTarget });
      } else if (bulkIds) {
        await api.post("/students/bulk-move-class", { classId: moveTarget, studentIds: bulkIds });
      }
      toast.success("Đã chuyển lớp.");
      await invalidate();
      setMoveStudent(null);
      setBulkIds(null);
      setMoveTarget("");
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setMoving(false);
    }
  }

  function exportExcel() {
    const aoa: (string | number)[][] = [
      ["Mã", "Họ tên", "Lớp", "Ngày sinh", "Giới tính", "Phụ huynh", "SĐT phụ huynh", "Trạng thái"],
      ...students.map((s) => [s.code, s.name, classById.get(s.classId)?.name ?? "", s.birthday || "", s.gender, s.guardianName, s.guardian, LEARNING_LABELS[s.learningStatus]]),
    ];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "HocSinh");
    XLSX.writeFile(wb, "danh-sach-hoc-sinh.xlsx");
  }

  const columns: DataColumn<Student>[] = [
    { key: "code", header: "Mã", cell: (s) => <span className="tabular-nums">{s.code}</span>, cardLabel: "Mã" },
    { key: "name", header: "Họ tên", cell: (s) => <span className="font-medium">{s.name}</span> },
    {
      key: "class",
      header: "Lớp",
      cardLabel: "Lớp",
      cell: (s) => {
        const enr = enrollmentsByStudent.get(s.id) ?? [];
        const primary = classById.get(s.classId)?.name ?? enr[0]?.className ?? "—";
        return enr.length > 1 ? (
          <span>
            {primary} <span className="text-muted-foreground">+{enr.length - 1} lớp</span>
          </span>
        ) : (
          primary
        );
      },
    },
    { key: "guardian", header: "SĐT phụ huynh", cell: (s) => formatPhone(s.guardian) || "—", cardLabel: "SĐT PH" },
    { key: "birthday", header: "Ngày sinh", cell: (s) => formatDateVN(s.birthday), cardLabel: "Ngày sinh", hideOnCard: true },
    { key: "learning", header: "Trạng thái", cell: (s) => <StatusPill label={LEARNING_LABELS[s.learningStatus]} tone={LEARNING_TONE[s.learningStatus]} />, cardLabel: "Trạng thái" },
  ];

  const activeCount = data?.students.filter((s) => s.learningStatus === "dang_hoc").length ?? 0;
  const pageState = isLoading
    ? "loading"
    : isError
      ? "error"
      : activeCount === 0
        ? "empty-new"
        : students.length === 0
          ? "empty-filtered"
          : "success";

  return (
    <div>
      <PageHeader
        title="Học sinh"
        subtitle="Quản lý hồ sơ học sinh, chuyển lớp, xuất/nhập danh sách."
        icon={<Users />}
        actions={
          <Button onClick={openCreate}>
            <Plus className="size-4" /> Thêm học sinh
          </Button>
        }
      />

      <StateBlock
        state={pageState}
        onRetry={() => refetch()}
        onCreate={openCreate}
        createLabel="Thêm học sinh"
        emptyTitle="Chưa có học sinh"
        emptyDescription="Thêm thủ công hoặc nhập từ Excel."
        onClearFilter={() => {
          setSearch("");
          setClassFilter("all");
        }}
      >
        <DataView<Student>
          rows={students}
          getId={(s) => s.id}
          columns={columns}
          selectable
          avatarNode={(s) => <ImageCell url={s.avatarUrl || undefined} fallback={initials(s.name)} onUploaded={(key) => saveAvatar(s.id, key)} alt={s.name} />}
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder="Tìm tên, mã, SĐT…"
          cardTitle={(s) => s.name}
          cardSubtitle={(s) => s.code}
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
            <>
              <Button variant="outline" onClick={() => navigate("/nhap-excel")}>
                <Upload className="size-4" /> Nhập
              </Button>
              <Button variant="outline" onClick={exportExcel} disabled={students.length === 0}>
                <Download className="size-4" /> Xuất
              </Button>
            </>
          }
          bulkActions={(ids, clear) => (
            <Button
              size="sm"
              onClick={() => {
                setBulkIds(ids);
                setMoveStudent(null);
                setMoveTarget("");
                clear();
              }}
            >
              <ArrowRightLeft className="size-4" /> Chuyển lớp ({ids.length})
            </Button>
          )}
          rowActions={(s) => (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="size-8">
                  <MoreHorizontal className="size-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => openEdit(s)}>
                  <Pencil className="size-4" /> Sửa hồ sơ
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => {
                    setMoveStudent(s);
                    setBulkIds(null);
                    setMoveTarget("");
                  }}
                >
                  <ArrowRightLeft className="size-4" /> Chuyển lớp
                </DropdownMenuItem>
                <DropdownMenuItem className="text-danger" onClick={() => setArchiving(s)}>
                  <Archive className="size-4" /> Cho nghỉ / lưu trữ
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        />
      </StateBlock>

      {/* Thêm / sửa học sinh */}
      <FormDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        title={editing ? "Sửa hồ sơ học sinh" : "Thêm học sinh"}
        description={editing ? `Cập nhật thông tin ${editing.name}. Đổi lớp qua chức năng Chuyển lớp.` : "Học sinh mới sẽ được xếp vào lớp đã chọn."}
        onSubmit={form.handleSubmit(onSubmit)}
        submitLabel={editing ? "Cập nhật" : "Thêm học sinh"}
        submitting={saving}
      >
        <FormGrid>
          <Field label="Họ và tên" htmlFor="st-name" required error={form.formState.errors.name?.message} full>
            <Input id="st-name" {...form.register("name")} placeholder="Nguyễn Văn A" />
          </Field>
          {dupName && (
            <div className="flex items-start gap-2 rounded-lg border border-warning/30 bg-warning/10 px-3 py-2 text-xs text-warning sm:col-span-2">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              <span>Đã có học sinh trùng tên — cân nhắc chỉnh tên để tránh nhầm. Mã học sinh vẫn tự sinh duy nhất.</span>
            </div>
          )}
          {!editing && (
            <Field label="Lớp" required error={form.formState.errors.classId?.message} full>
              <LinkField
                value={form.watch("classId")}
                onChange={(id) => form.setValue("classId", id, { shouldValidate: true })}
                options={classOptions}
                placeholder="Chọn lớp"
                emptyText="Chưa có lớp nào."
              />
            </Field>
          )}
          {!editing && (
            <Field label="Mã học sinh" htmlFor="st-code" hint="Để trống để tự sinh mã">
              <Input id="st-code" {...form.register("code")} placeholder="Tự động" />
            </Field>
          )}
          <Field label="Giới tính">
            <Select value={form.watch("gender")} onValueChange={(v) => form.setValue("gender", v as Gender)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {GENDER_OPTIONS.map((g) => (
                  <SelectItem key={g} value={g}>
                    {g}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Ngày sinh" htmlFor="st-bd">
            <Input id="st-bd" type="date" {...form.register("birthday")} />
          </Field>
          <Field label="Trạng thái học">
            <Select value={form.watch("learningStatus")} onValueChange={(v) => form.setValue("learningStatus", v as LearningStatus)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {LEARNING_OPTIONS.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Tên phụ huynh" htmlFor="st-gn">
            <Input id="st-gn" {...form.register("guardianName")} placeholder="Họ tên phụ huynh" />
          </Field>
          <Field label="SĐT phụ huynh" htmlFor="st-gp">
            <Input id="st-gp" {...form.register("guardian")} placeholder="09xx xxx xxx" inputMode="tel" />
          </Field>
          <Field label="Ghi chú" htmlFor="st-note" full>
            <Textarea id="st-note" rows={2} {...form.register("note")} placeholder="Ghi chú thêm…" />
          </Field>
        </FormGrid>

        {editing && (
          <div className="mt-5 border-t border-border pt-4">
            <div className="mb-2 flex items-center gap-2 text-sm font-semibold">
              <GraduationCap className="size-4 text-primary" /> Lớp đang học ({editingEnrollments.length})
            </div>
            {editingEnrollments.length === 0 ? (
              <p className="text-sm text-muted-foreground">Chưa ghi danh lớp nào. Học sinh cần ghi danh ít nhất 1 lớp.</p>
            ) : (
              <div className="space-y-1.5">
                {editingEnrollments.map((e) => (
                  <div key={e.id} className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm">
                    <span className="min-w-0 flex-1 truncate">{e.className || classById.get(e.classId)?.name || "—"}</span>
                    <StatusPill label={FEE_STATUS_LABELS[e.feeStatus]} tone={FEE_STATUS_TONE[e.feeStatus]} />
                    <span className="hidden tabular-nums text-muted-foreground sm:inline">{formatVND(e.feeAmount)}</span>
                    {admin && (
                      <button type="button" onClick={() => void removeEnrollment(e.id)} className="text-muted-foreground transition-colors hover:text-danger" title="Gỡ ghi danh khỏi lớp">
                        <Trash2 className="size-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
            <div className="mt-3 space-y-2 rounded-lg bg-muted/40 p-3">
              <div className="text-xs font-medium text-muted-foreground">Ghi danh thêm lớp</div>
              <LinkField
                value={enrollClassId}
                onChange={setEnrollClassId}
                options={classOptions.filter((o) => !editingEnrollments.some((e) => e.classId === o.id))}
                placeholder="Chọn lớp để ghi danh…"
                emptyText="Không còn lớp để ghi danh."
              />
              <div className="flex gap-2">
                <Input value={enrollFee} onChange={(e) => setEnrollFee(e.target.value)} inputMode="numeric" placeholder="Học phí (đ) — tùy chọn" />
                <Button type="button" onClick={() => void addEnrollment()} disabled={enrolling || !enrollClassId}>
                  {enrolling ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />} Ghi danh
                </Button>
              </div>
            </div>
          </div>
        )}
      </FormDrawer>

      {/* Chuyển lớp (đơn + hàng loạt) */}
      <FormDrawer
        open={!!moveStudent || !!bulkIds}
        onOpenChange={(v) => {
          if (!v) {
            setMoveStudent(null);
            setBulkIds(null);
          }
        }}
        title={moveStudent ? `Chuyển lớp: ${moveStudent.name}` : `Chuyển lớp ${bulkIds?.length ?? 0} học sinh`}
        description="Lịch sử chuyển lớp sẽ được ghi lại."
        onSubmit={doMove}
        submitLabel="Chuyển lớp"
        submitting={moving}
        submitDisabled={!moveTarget}
      >
        <Field label="Lớp đích" required full>
          <LinkField
            value={moveTarget}
            onChange={setMoveTarget}
            options={classOptions.filter((o) => o.id !== moveStudent?.classId)}
            placeholder="Chọn lớp chuyển đến"
            emptyText="Không có lớp phù hợp."
          />
        </Field>
      </FormDrawer>

      <ConfirmDialog
        open={!!archiving}
        onOpenChange={(v) => !v && setArchiving(null)}
        title="Cho học sinh nghỉ học?"
        description={archiving ? `${archiving.name} sẽ chuyển sang trạng thái nghỉ và vào Thùng rác. Có thể khôi phục sau.` : ""}
        confirmLabel="Cho nghỉ"
        destructive
        loading={archiveBusy}
        onConfirm={doArchive}
      />
    </div>
  );
}
