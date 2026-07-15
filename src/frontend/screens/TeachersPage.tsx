import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Plus, UserCog, MoreHorizontal, Pencil, KeyRound, Lock, LockOpen, Copy, Check } from "lucide-react";

import type { Teacher } from "@/lib/types";
import { api, errorMessage } from "@/lib/apiClient";
import { useAppState, useInvalidateState } from "@/hooks/useAppState";
import { useAuthStore, isAdmin } from "@/stores/auth";
import { deburr, formatPhone, initials } from "@/shared/format";

import { PageHeader } from "@/components/kit/PageHeader";
import { StateBlock, type ViewState } from "@/components/kit/StateBlock";
import { DataView, type DataColumn } from "@/components/kit/DataView";
import { FormDrawer, FormGrid, Field } from "@/components/kit/FormDrawer";
import { ImageCell } from "@/components/kit/ImageCell";
import { ConfirmDialog } from "@/components/kit/ConfirmDialog";
import { StatusPill } from "@/components/kit/StatusPill";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";

const teacherSchema = z.object({
  name: z.string().trim().min(1, "Nhập tên giáo viên"),
  email: z.string().trim().email("Email không hợp lệ"),
  phone: z.string().trim().optional(),
  subjects: z.string().trim().optional(),
  role: z.enum(["teacher", "admin"]),
  code: z.string().trim().optional(),
  password: z.string().optional().refine((v) => !v || v.length >= 8, "Mật khẩu tối thiểu 8 ký tự"),
  isActive: z.boolean().optional(),
});
type TeacherForm = z.infer<typeof teacherSchema>;

const DEFAULTS: TeacherForm = { name: "", email: "", phone: "", subjects: "", role: "teacher", code: "", password: "", isActive: true };

export default function TeachersPage() {
  const { data, isLoading, isError, refetch } = useAppState();
  const invalidate = useInvalidateState();
  const user = useAuthStore((s) => s.user);
  const admin = isAdmin(user);

  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = useState("");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<Teacher | null>(null);
  const [saving, setSaving] = useState(false);
  const [resetTarget, setResetTarget] = useState<Teacher | null>(null);
  const [resetting, setResetting] = useState(false);
  const [tempPw, setTempPw] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const form = useForm<TeacherForm>({ resolver: zodResolver(teacherSchema), defaultValues: DEFAULTS });
  const { register, handleSubmit, control, reset, formState: { errors } } = form;

  const teachers = data?.teachers ?? [];
  const filtered = useMemo(() => {
    const q = deburr(search.trim().toLowerCase());
    if (!q) return teachers;
    return teachers.filter((t) => deburr(`${t.name} ${t.email} ${t.code}`.toLowerCase()).includes(q));
  }, [teachers, search]);

  function openCreate() {
    setEditing(null);
    reset(DEFAULTS);
    setDrawerOpen(true);
  }

  function openEdit(t: Teacher) {
    setEditing(t);
    reset({ name: t.name, email: t.email, phone: t.phone, subjects: t.subjects, role: t.role, code: t.code, password: "", isActive: t.isActive });
    setDrawerOpen(true);
  }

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
      if (editing) {
        await api.put(`/teachers/${editing.id}`, {
          name: values.name.trim(),
          phone: values.phone?.trim() || null,
          subjects: values.subjects?.trim() || null,
          role: values.role,
          isActive: values.isActive,
        });
        toast.success("Đã cập nhật giáo viên.");
      } else {
        await api.post("/teachers", {
          name: values.name.trim(),
          email: values.email.trim(),
          role: values.role,
          code: values.code?.trim() || undefined,
          phone: values.phone?.trim() || undefined,
          subjects: values.subjects?.trim() || undefined,
          password: values.password?.trim() || undefined,
        });
        toast.success("Đã thêm giáo viên.");
      }
      await invalidate();
      setDrawerOpen(false);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  });

  async function toggleActive(t: Teacher) {
    try {
      await api.put(`/teachers/${t.id}`, { isActive: !t.isActive });
      toast.success(t.isActive ? "Đã khóa tài khoản." : "Đã mở khóa tài khoản.");
      await invalidate();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }

  async function saveAvatar(id: string, key: string) {
    try {
      await api.put(`/teachers/${id}`, { avatarKey: key });
      toast.success("Đã cập nhật ảnh.");
      await invalidate();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }

  async function doReset() {
    if (!resetTarget) return;
    setResetting(true);
    try {
      const res = await api.post<{ tempPassword: string }>(`/teachers/${resetTarget.id}/reset-password`);
      setResetTarget(null);
      setCopied(false);
      setTempPw(res.tempPassword);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setResetting(false);
    }
  }

  async function copyTemp() {
    if (!tempPw) return;
    try {
      await navigator.clipboard.writeText(tempPw);
      setCopied(true);
      toast.success("Đã sao chép mật khẩu tạm.");
    } catch {
      toast.error("Không sao chép được. Vui lòng chép thủ công.");
    }
  }

  const columns: DataColumn<Teacher>[] = [
    { key: "code", header: "Mã", cell: (t) => <span className="font-medium">{t.code || "—"}</span> },
    { key: "name", header: "Tên", cell: (t) => t.name },
    { key: "email", header: "Email", cell: (t) => t.email || "—" },
    { key: "phone", header: "SĐT", cell: (t) => formatPhone(t.phone) || "—", cardLabel: "SĐT" },
    { key: "subjects", header: "Môn", cell: (t) => t.subjects || "—", cardLabel: "Môn" },
    {
      key: "role",
      header: "Vai trò",
      cell: (t) =>
        t.role === "admin" ? <StatusPill label="Quản trị" tone="bg-primary/12 text-primary" /> : <StatusPill label="Giáo viên" tone="bg-muted text-muted-foreground" />,
    },
    {
      key: "active",
      header: "Trạng thái",
      cell: (t) => (t.isActive ? <StatusPill label="Hoạt động" tone="bg-success/12 text-success" /> : <StatusPill label="Đã khóa" tone="bg-muted text-muted-foreground" />),
    },
  ];

  const viewState: ViewState = !admin
    ? "permission-denied"
    : isLoading
      ? "loading"
      : isError
        ? "error"
        : !data
          ? "loading"
          : teachers.length === 0
            ? "empty-new"
            : filtered.length === 0
              ? "empty-filtered"
              : "success";

  return (
    <div>
      <PageHeader
        title="Giáo viên"
        subtitle="Danh sách giáo viên, phân quyền và tài khoản đăng nhập."
        icon={<UserCog />}
        actions={admin ? (
          <Button onClick={openCreate}>
            <Plus /> Thêm giáo viên
          </Button>
        ) : undefined}
      />

      <StateBlock
        state={viewState}
        onRetry={refetch}
        onCreate={openCreate}
        createLabel="Thêm giáo viên"
        emptyTitle="Chưa có giáo viên"
        emptyDescription="Bắt đầu bằng cách thêm giáo viên đầu tiên."
        onClearFilter={() => setSearch("")}
        loadingVariant="table"
      >
        <DataView<Teacher>
          rows={filtered}
          getId={(t) => t.id}
          columns={columns}
          avatarNode={(t) => <ImageCell url={t.avatarUrl || undefined} fallback={initials(t.name)} onUploaded={(key) => saveAvatar(t.id, key)} alt={t.name} />}
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder="Tìm theo tên, email hoặc mã…"
          cardTitle={(t) => t.name}
          cardSubtitle={(t) => t.email}
          rowActions={(t) => (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="size-8">
                  <MoreHorizontal className="size-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => openEdit(t)}>
                  <Pencil className="size-4" /> Sửa
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => void toggleActive(t)}>
                  {t.isActive ? <><Lock className="size-4" /> Khóa tài khoản</> : <><LockOpen className="size-4" /> Mở khóa</>}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setResetTarget(t)}>
                  <KeyRound className="size-4" /> Đặt lại mật khẩu
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        />
      </StateBlock>

      {admin && (
        <FormDrawer
          open={drawerOpen}
          onOpenChange={setDrawerOpen}
          title={editing ? "Sửa giáo viên" : "Thêm giáo viên"}
          description={editing ? `Cập nhật thông tin ${editing.name}.` : "Tạo tài khoản giáo viên. Có thể để trống mật khẩu nếu chưa cần đăng nhập."}
          onSubmit={submit}
          submitLabel={editing ? "Cập nhật" : "Thêm giáo viên"}
          submitting={saving}
        >
          <FormGrid>
            <Field label="Họ tên" htmlFor="name" required error={errors.name?.message} full>
              <Input id="name" placeholder="VD: Nguyễn Văn A" {...register("name")} />
            </Field>

            <Field label="Email" htmlFor="email" required={!editing} error={errors.email?.message}>
              <Input id="email" type="email" placeholder="ten@truong.edu.vn" disabled={!!editing} {...register("email")} />
            </Field>

            <Field label="Số điện thoại" htmlFor="phone" error={errors.phone?.message}>
              <Input id="phone" inputMode="tel" placeholder="09xx xxx xxx" {...register("phone")} />
            </Field>

            <Field label="Môn dạy" htmlFor="subjects" error={errors.subjects?.message}>
              <Input id="subjects" placeholder="VD: Toán, Lý" {...register("subjects")} />
            </Field>

            {!editing && (
              <Field label="Mã giáo viên" htmlFor="code" error={errors.code?.message}>
                <Input id="code" placeholder="Tự động nếu bỏ trống" className="uppercase" {...register("code")} />
              </Field>
            )}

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
                      <SelectItem value="teacher">Giáo viên</SelectItem>
                      <SelectItem value="admin">Quản trị</SelectItem>
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>

            {editing ? (
              <Field label="Trạng thái tài khoản" full>
                <Controller
                  control={control}
                  name="isActive"
                  render={({ field }) => (
                    <label className="flex cursor-pointer items-center gap-2 text-sm">
                      <Switch checked={field.value ?? true} onCheckedChange={field.onChange} />
                      {field.value ? "Đang hoạt động" : "Đã khóa (không đăng nhập được)"}
                    </label>
                  )}
                />
              </Field>
            ) : (
              <Field label="Mật khẩu" htmlFor="password" error={errors.password?.message} hint="Để trống nếu chưa cần cho GV đăng nhập." full>
                <Input id="password" type="password" autoComplete="new-password" placeholder="Tối thiểu 8 ký tự" {...register("password")} />
              </Field>
            )}
          </FormGrid>
        </FormDrawer>
      )}

      {/* Xác nhận đặt lại mật khẩu */}
      <ConfirmDialog
        open={!!resetTarget}
        onOpenChange={(v) => !v && setResetTarget(null)}
        title="Đặt lại mật khẩu?"
        description={resetTarget ? `Tạo mật khẩu tạm mới cho ${resetTarget.name}. Phiên đăng nhập hiện tại của giáo viên sẽ bị đăng xuất.` : ""}
        confirmLabel="Đặt lại"
        loading={resetting}
        onConfirm={doReset}
      />

      {/* Hiện mật khẩu tạm */}
      <Dialog open={tempPw !== null} onOpenChange={(v) => !v && setTempPw(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Mật khẩu tạm</DialogTitle>
            <DialogDescription>Giao mật khẩu này cho giáo viên. Chỉ hiển thị một lần — hãy sao chép ngay.</DialogDescription>
          </DialogHeader>
          <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2.5">
            <code className="flex-1 select-all text-base font-semibold tracking-wide">{tempPw}</code>
            <Button variant="outline" size="sm" onClick={() => void copyTemp()}>
              {copied ? <Check className="size-4 text-success" /> : <Copy className="size-4" />} {copied ? "Đã chép" : "Sao chép"}
            </Button>
          </div>
          <DialogFooter>
            <Button onClick={() => setTempPw(null)}>Xong</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
