import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Pencil, Plus, School, MoreHorizontal, Archive } from "lucide-react";

import type { ClassRecord } from "@/lib/types";
import { api, errorMessage } from "@/lib/apiClient";
import { useAppState, useInvalidateState } from "@/hooks/useAppState";
import { useAuthStore, isAdmin } from "@/stores/auth";
import { deburr, formatPct, pct } from "@/shared/format";

import { PageHeader } from "@/components/kit/PageHeader";
import { StateBlock, type ViewState } from "@/components/kit/StateBlock";
import { DataView, type DataColumn } from "@/components/kit/DataView";
import { FormDrawer, FormGrid, Field } from "@/components/kit/FormDrawer";
import { LinkField } from "@/components/kit/LinkField";
import { StatusPill } from "@/components/kit/StatusPill";
import { ConfirmDialog } from "@/components/kit/ConfirmDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

const classSchema = z.object({
  name: z.string().trim().min(1, "Nhập tên lớp"),
  grade: z.string().min(1, "Chọn khối"),
  schoolYear: z.string().trim().regex(/^\d{4}-\d{4}$/, "Định dạng phải là 2024-2025"),
  code: z.string().trim().optional(),
  room: z.string().trim().optional(),
  homeroomTeacherId: z.string().optional(),
  status: z.enum(["active", "archived"]).optional(),
});
type ClassForm = z.infer<typeof classSchema>;

const GRADES = Array.from({ length: 12 }, (_, i) => String(i + 1));

export default function ClassesPage() {
  const { data, isLoading, isError, refetch } = useAppState();
  const invalidate = useInvalidateState();
  const user = useAuthStore((s) => s.user);
  const admin = isAdmin(user);

  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = useState("");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<ClassRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [archiving, setArchiving] = useState<ClassRecord | null>(null);
  const [archiveBusy, setArchiveBusy] = useState(false);

  const form = useForm<ClassForm>({
    resolver: zodResolver(classSchema),
    defaultValues: {
      name: "",
      grade: "",
      schoolYear: data?.settings.schoolYear ?? "",
      code: "",
      room: "",
      homeroomTeacherId: "",
      status: "active",
    },
  });
  const { register, handleSubmit, control, reset, formState: { errors } } = form;

  const teacherName = (id: string): string => data?.teachers.find((t) => t.id === id)?.name ?? "—";

  // Sĩ số + %chuyên cần theo lớp (chỉ HS đang học; status là điểm danh hôm nay).
  const classStats = useMemo(() => {
    const m = new Map<string, { active: number; presentLike: number }>();
    for (const s of data?.students ?? []) {
      if (s.learningStatus !== "dang_hoc") continue;
      const cur = m.get(s.classId) ?? { active: 0, presentLike: 0 };
      cur.active += 1;
      if (s.status === "present" || s.status === "late") cur.presentLike += 1;
      m.set(s.classId, cur);
    }
    return m;
  }, [data?.students]);

  // Mặc định chỉ hiện lớp đang hoạt động; lớp lưu trữ nằm ở Thùng rác.
  const classes = useMemo(() => (data?.classes ?? []).filter((c) => c.status === "active"), [data?.classes]);
  const filtered = useMemo(() => {
    const q = deburr(search.trim().toLowerCase());
    if (!q) return classes;
    return classes.filter((c) => deburr(`${c.name} ${c.code}`.toLowerCase()).includes(q));
  }, [classes, search]);

  function openCreate() {
    setEditing(null);
    reset({
      name: "",
      grade: "",
      schoolYear: data?.settings.schoolYear ?? "",
      code: "",
      room: "",
      homeroomTeacherId: "",
      status: "active",
    });
    setDrawerOpen(true);
  }

  function openEdit(cls: ClassRecord) {
    setEditing(cls);
    reset({
      name: cls.name,
      grade: String(cls.grade),
      schoolYear: cls.schoolYear,
      code: cls.code,
      room: cls.room,
      homeroomTeacherId: cls.homeroomTeacherId,
      status: cls.status,
    });
    setDrawerOpen(true);
  }

  // ?new=1 → tự mở form thêm (đợi data để prefill năm học).
  const openedNewRef = useRef(false);
  useEffect(() => {
    if (openedNewRef.current || !admin || !data) return;
    if (searchParams.get("new") !== "1") return;
    openedNewRef.current = true;
    openCreate();
    const next = new URLSearchParams(searchParams);
    next.delete("new");
    setSearchParams(next, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [admin, data, searchParams]);

  const submit = handleSubmit(async (values) => {
    setSaving(true);
    try {
      const payload = {
        name: values.name.trim(),
        grade: Number(values.grade),
        schoolYear: values.schoolYear.trim(),
        code: values.code?.trim().toUpperCase() || undefined,
        homeroomTeacherId: values.homeroomTeacherId || undefined,
        room: values.room?.trim() || undefined,
      };
      if (editing) {
        await api.put(`/classes/${editing.id}`, { ...payload, status: values.status });
      } else {
        await api.post("/classes", payload);
      }
      toast.success(editing ? "Đã cập nhật lớp học." : "Đã thêm lớp học.");
      await invalidate();
      setDrawerOpen(false);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  });

  async function doArchive() {
    if (!archiving) return;
    setArchiveBusy(true);
    try {
      await api.del(`/classes/${archiving.id}`);
      toast.success("Đã lưu trữ lớp. Có thể khôi phục trong Thùng rác.");
      await invalidate();
      setArchiving(null);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setArchiveBusy(false);
    }
  }

  const columns: DataColumn<ClassRecord>[] = [
    { key: "code", header: "Mã", cell: (c) => <span className="font-medium">{c.code || "—"}</span> },
    { key: "name", header: "Tên lớp", cell: (c) => c.name },
    { key: "grade", header: "Khối", cell: (c) => `Khối ${c.grade}` },
    { key: "homeroom", header: "GVCN", cell: (c) => teacherName(c.homeroomTeacherId) },
    {
      key: "size",
      header: "Sĩ số",
      className: "tabular-nums",
      cell: (c) => classStats.get(c.id)?.active ?? 0,
    },
    {
      key: "attendance",
      header: "% chuyên cần",
      className: "tabular-nums",
      cell: (c) => {
        const st = classStats.get(c.id);
        if (!st || st.active === 0) return "—";
        return formatPct(pct(st.presentLike, st.active));
      },
    },
    {
      key: "status",
      header: "Trạng thái",
      cell: (c) =>
        c.status === "active" ? (
          <StatusPill label="Đang học" tone="bg-success/12 text-success" />
        ) : (
          <StatusPill label="Lưu trữ" tone="bg-muted text-muted-foreground" />
        ),
    },
  ];

  const viewState: ViewState = isLoading
    ? "loading"
    : isError
      ? "error"
      : !data
        ? "loading"
        : classes.length === 0
          ? "empty-new"
          : filtered.length === 0
            ? "empty-filtered"
            : "success";

  const teacherOptions = (data?.teachers ?? []).map((t) => ({ id: t.id, label: t.name, description: t.code }));

  return (
    <div>
      <PageHeader
        title="Lớp học"
        subtitle="Quản lý danh sách lớp, giáo viên chủ nhiệm và sĩ số."
        icon={<School />}
        actions={admin ? (
          <Button onClick={openCreate}>
            <Plus /> Thêm lớp
          </Button>
        ) : undefined}
      />

      <StateBlock
        state={viewState}
        onRetry={refetch}
        onCreate={admin ? openCreate : undefined}
        createLabel="Thêm lớp"
        emptyTitle="Chưa có lớp học"
        emptyDescription={admin ? "Bắt đầu bằng cách tạo lớp học đầu tiên." : "Chưa có lớp học nào được tạo."}
        onClearFilter={() => setSearch("")}
        loadingVariant="table"
      >
        <DataView<ClassRecord>
          rows={filtered}
          getId={(c) => c.id}
          columns={columns}
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder="Tìm theo tên hoặc mã lớp…"
          cardTitle={(c) => c.name}
          cardSubtitle={(c) => c.code || `Khối ${c.grade}`}
          rowActions={admin ? (c) => (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="size-8">
                  <MoreHorizontal className="size-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => openEdit(c)}>
                  <Pencil className="size-4" /> Sửa
                </DropdownMenuItem>
                <DropdownMenuItem className="text-danger" onClick={() => setArchiving(c)}>
                  <Archive className="size-4" /> Lưu trữ
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : undefined}
        />
      </StateBlock>

      <ConfirmDialog
        open={!!archiving}
        onOpenChange={(v) => !v && setArchiving(null)}
        title="Lưu trữ lớp học?"
        description={archiving ? `Lớp ${archiving.name} sẽ được chuyển vào Thùng rác. Chỉ lưu trữ được khi không còn học sinh đang học.` : ""}
        confirmLabel="Lưu trữ"
        destructive
        loading={archiveBusy}
        onConfirm={doArchive}
      />

      {admin && (
        <FormDrawer
          open={drawerOpen}
          onOpenChange={setDrawerOpen}
          title={editing ? "Sửa lớp học" : "Thêm lớp học"}
          description={editing ? `Cập nhật thông tin lớp ${editing.name}.` : "Tạo lớp học mới cho năm học hiện tại."}
          onSubmit={submit}
          submitLabel={editing ? "Cập nhật" : "Thêm lớp"}
          submitting={saving}
        >
          <FormGrid>
            <Field label="Tên lớp" htmlFor="name" required error={errors.name?.message} full>
              <Input id="name" placeholder="VD: 10A1" {...register("name")} />
            </Field>

            <Field label="Khối" htmlFor="grade" required error={errors.grade?.message}>
              <Controller
                control={control}
                name="grade"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id="grade">
                      <SelectValue placeholder="Chọn khối" />
                    </SelectTrigger>
                    <SelectContent>
                      {GRADES.map((g) => (
                        <SelectItem key={g} value={g}>
                          Khối {g}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>

            <Field label="Năm học" htmlFor="schoolYear" required error={errors.schoolYear?.message}>
              <Input id="schoolYear" placeholder="2024-2025" {...register("schoolYear")} />
            </Field>

            <Field label="Mã lớp" htmlFor="code" error={errors.code?.message}>
              <Input id="code" placeholder="Tự động nếu bỏ trống" className="uppercase" {...register("code")} />
            </Field>

            <Field label="Phòng học" htmlFor="room" error={errors.room?.message}>
              <Input id="room" placeholder="VD: P.201" list="rooms" {...register("room")} />
              <datalist id="rooms">
                {(data?.settings.rooms ?? []).map((r) => (
                  <option key={r} value={r} />
                ))}
              </datalist>
            </Field>

            <Field label="Giáo viên chủ nhiệm" error={errors.homeroomTeacherId?.message} full>
              <Controller
                control={control}
                name="homeroomTeacherId"
                render={({ field }) => (
                  <LinkField
                    value={field.value ?? null}
                    onChange={field.onChange}
                    options={teacherOptions}
                    placeholder="Chọn giáo viên chủ nhiệm…"
                    searchPlaceholder="Tìm giáo viên…"
                    emptyText="Không tìm thấy giáo viên."
                  />
                )}
              />
            </Field>

            {editing && (
              <Field label="Trạng thái" htmlFor="status" error={errors.status?.message}>
                <Controller
                  control={control}
                  name="status"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger id="status">
                        <SelectValue placeholder="Trạng thái" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="active">Đang học</SelectItem>
                        <SelectItem value="archived">Lưu trữ</SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                />
              </Field>
            )}
          </FormGrid>
        </FormDrawer>
      )}
    </div>
  );
}
