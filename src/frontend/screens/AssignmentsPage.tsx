import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { GraduationCap, Plus, Trash2 } from "lucide-react";

import type { Assignment } from "@/lib/types";
import { api, errorMessage } from "@/lib/apiClient";
import { useAppState, useInvalidateState } from "@/hooks/useAppState";
import { useAuthStore, isAdmin } from "@/stores/auth";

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

const assignmentSchema = z.object({
  classId: z.string().min(1, "Chọn lớp"),
  teacherId: z.string().min(1, "Chọn giáo viên"),
  role: z.enum(["chu_nhiem", "bo_mon"]),
  subject: z.string().trim().optional(),
});
type AssignmentForm = z.infer<typeof assignmentSchema>;

const DEFAULTS: AssignmentForm = { classId: "", teacherId: "", role: "bo_mon", subject: "" };

export default function AssignmentsPage() {
  const { data, isLoading, isError, refetch } = useAppState();
  const invalidate = useInvalidateState();
  const user = useAuthStore((s) => s.user);
  const admin = isAdmin(user);

  const [searchParams, setSearchParams] = useSearchParams();
  const [classFilter, setClassFilter] = useState<string>("all");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<Assignment | null>(null);
  const [removing, setRemoving] = useState(false);

  const form = useForm<AssignmentForm>({ resolver: zodResolver(assignmentSchema), defaultValues: DEFAULTS });
  const { handleSubmit, control, reset, register, watch, formState: { errors } } = form;
  const role = watch("role");

  const className = (id: string): string => {
    const c = data?.classes.find((x) => x.id === id);
    return c ? `${c.name} (${c.code})` : "—";
  };
  const teacherName = (id: string): string => data?.teachers.find((t) => t.id === id)?.name ?? "—";

  const assignments = data?.assignments ?? [];
  const filtered = useMemo(
    () => (classFilter === "all" ? assignments : assignments.filter((a) => a.classId === classFilter)),
    [assignments, classFilter],
  );

  function openCreate() {
    reset(DEFAULTS);
    setDrawerOpen(true);
  }

  // ?new=1 → tự mở form thêm.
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
      await api.post("/assignments", {
        classId: values.classId,
        teacherId: values.teacherId,
        role: values.role,
        subject: values.subject?.trim() || undefined,
      });
      toast.success("Đã thêm phân công.");
      await invalidate();
      setDrawerOpen(false);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  });

  async function doRemove() {
    if (!deleting) return;
    setRemoving(true);
    try {
      await api.del(`/assignments/${deleting.classId}/${deleting.teacherId}/${deleting.role}`);
      toast.success("Đã gỡ phân công.");
      await invalidate();
      setDeleting(null);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setRemoving(false);
    }
  }

  const columns: DataColumn<Assignment>[] = [
    { key: "class", header: "Lớp", cell: (a) => <span className="font-medium">{className(a.classId)}</span> },
    { key: "teacher", header: "Giáo viên", cell: (a) => teacherName(a.teacherId) },
    {
      key: "role",
      header: "Vai trò",
      cell: (a) =>
        a.role === "chu_nhiem" ? (
          <StatusPill label="Chủ nhiệm" tone="bg-primary/12 text-primary" />
        ) : (
          <StatusPill label="Bộ môn" tone="bg-muted text-muted-foreground" />
        ),
    },
    { key: "subject", header: "Môn", cell: (a) => a.subject || "—" },
  ];

  const viewState: ViewState = !admin
    ? "permission-denied"
    : isLoading
      ? "loading"
      : isError
        ? "error"
        : !data
          ? "loading"
          : assignments.length === 0
            ? "empty-new"
            : filtered.length === 0
              ? "empty-filtered"
              : "success";

  const classOptions = (data?.classes ?? []).map((c) => ({ id: c.id, label: `${c.name} (${c.code})` }));
  const teacherOptions = (data?.teachers ?? []).map((t) => ({ id: t.id, label: t.name, description: t.code }));

  const filters = (
    <Select value={classFilter} onValueChange={setClassFilter}>
      <SelectTrigger className="w-full sm:w-52">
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
  );

  return (
    <div>
      <PageHeader
        title="Phân công giảng dạy"
        subtitle="Gán giáo viên chủ nhiệm và giáo viên bộ môn cho từng lớp."
        icon={<GraduationCap />}
        actions={admin ? (
          <Button onClick={openCreate}>
            <Plus /> Thêm phân công
          </Button>
        ) : undefined}
      />

      <StateBlock
        state={viewState}
        onRetry={refetch}
        onCreate={openCreate}
        createLabel="Thêm phân công"
        emptyTitle="Chưa có phân công"
        emptyDescription="Bắt đầu bằng cách gán giáo viên cho lớp."
        onClearFilter={() => setClassFilter("all")}
        loadingVariant="table"
      >
        <DataView<Assignment>
          rows={filtered}
          getId={(a) => a.id}
          columns={columns}
          filters={filters}
          cardTitle={(a) => className(a.classId)}
          cardSubtitle={(a) => teacherName(a.teacherId)}
          rowActions={admin ? (a) => (
            <Button variant="ghost" size="sm" className="gap-1 text-danger hover:text-danger" onClick={() => setDeleting(a)}>
              <Trash2 className="size-4" /> Gỡ
            </Button>
          ) : undefined}
        />
      </StateBlock>

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(v) => !v && setDeleting(null)}
        title="Gỡ phân công?"
        description={deleting ? `Gỡ ${teacherName(deleting.teacherId)} khỏi ${className(deleting.classId)}. Có thể phân công lại sau.` : ""}
        confirmLabel="Gỡ phân công"
        destructive
        loading={removing}
        onConfirm={doRemove}
      />

      {admin && (
        <FormDrawer
          open={drawerOpen}
          onOpenChange={setDrawerOpen}
          title="Thêm phân công"
          description="Mỗi giáo viên chỉ được phân công một vai trò cho mỗi lớp."
          onSubmit={submit}
          submitLabel="Thêm phân công"
          submitting={saving}
        >
          <FormGrid>
            <Field label="Lớp" required error={errors.classId?.message} full>
              <Controller
                control={control}
                name="classId"
                render={({ field }) => (
                  <LinkField
                    value={field.value ?? null}
                    onChange={field.onChange}
                    options={classOptions}
                    placeholder="Chọn lớp…"
                    searchPlaceholder="Tìm lớp…"
                    emptyText="Không tìm thấy lớp."
                  />
                )}
              />
            </Field>

            <Field label="Giáo viên" required error={errors.teacherId?.message} full>
              <Controller
                control={control}
                name="teacherId"
                render={({ field }) => (
                  <LinkField
                    value={field.value ?? null}
                    onChange={field.onChange}
                    options={teacherOptions}
                    placeholder="Chọn giáo viên…"
                    searchPlaceholder="Tìm giáo viên…"
                    emptyText="Không tìm thấy giáo viên."
                  />
                )}
              />
            </Field>

            <Field label="Vai trò" htmlFor="role" required error={errors.role?.message}>
              <Controller
                control={control}
                name="role"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id="role">
                      <SelectValue placeholder="Chọn vai trò" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="chu_nhiem">Chủ nhiệm</SelectItem>
                      <SelectItem value="bo_mon">Bộ môn</SelectItem>
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>

            <Field
              label="Môn"
              htmlFor="subject"
              error={errors.subject?.message}
              hint={role === "bo_mon" ? "Môn giáo viên bộ môn phụ trách." : undefined}
            >
              <Input id="subject" placeholder="VD: Toán" {...register("subject")} />
            </Field>
          </FormGrid>
        </FormDrawer>
      )}
    </div>
  );
}
