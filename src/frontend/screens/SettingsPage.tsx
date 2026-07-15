import { useEffect, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Building2, KeyRound, Loader2, Palette, Save, UserRound } from "lucide-react";
import { api, errorMessage } from "@/lib/apiClient";
import { useAppState, useInvalidateState } from "@/hooks/useAppState";
import { useAuthStore, isAdmin } from "@/stores/auth";
import { toast } from "sonner";
import type { SchoolSettings } from "@/lib/types";
import { PageHeader } from "@/components/kit/PageHeader";
import { StateBlock } from "@/components/kit/StateBlock";
import { FormGrid, Field } from "@/components/kit/FormDrawer";
import { ThemeToggle } from "@/components/kit/ThemeToggle";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

/* ===========================================================================
 * Cấu hình tổ chức — form (react-hook-form + zod)
 * ========================================================================= */

const orgSchema = z.object({
  schoolName: z.string().min(1, "Nhập tên trường."),
  schoolYear: z.string().regex(/^\d{4}-\d{4}$/, "Định dạng năm học: 2024-2025."),
  autoLockTime: z.string().min(1, "Chọn giờ tự khóa."),
  lateAfterMinutes: z.number({ invalid_type_error: "Nhập số phút." }).int().min(0, "≥ 0"),
  absenceAlertThreshold: z.number({ invalid_type_error: "Nhập số buổi." }).int().min(0, "≥ 0"),
  allowTeacherEdit: z.boolean(),
  notifyGuardian: z.boolean(),
  studentPrefix: z.string(),
  teacherPrefix: z.string(),
  classPrefix: z.string(),
});
type OrgValues = z.infer<typeof orgSchema>;

function toOrgValues(s: SchoolSettings): OrgValues {
  return {
    schoolName: s.schoolName,
    schoolYear: s.schoolYear,
    autoLockTime: s.autoLockTime,
    lateAfterMinutes: s.lateAfterMinutes,
    absenceAlertThreshold: s.absenceAlertThreshold,
    allowTeacherEdit: s.allowTeacherEdit,
    notifyGuardian: s.notifyGuardian,
    studentPrefix: s.studentPrefix,
    teacherPrefix: s.teacherPrefix,
    classPrefix: s.classPrefix,
  };
}

function OrgSettingsForm({ settings, onSaved }: { settings: SchoolSettings; onSaved: () => Promise<unknown> | void }) {
  const [submitting, setSubmitting] = useState(false);
  const form = useForm<OrgValues>({
    resolver: zodResolver(orgSchema),
    defaultValues: toOrgValues(settings),
  });

  useEffect(() => {
    form.reset(toOrgValues(settings));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings]);

  const submit = form.handleSubmit(async (values) => {
    setSubmitting(true);
    try {
      await api.put("/settings", values);
      toast.success("Đã lưu cấu hình.");
      await onSaved();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSubmitting(false);
    }
  });

  const errors = form.formState.errors;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Building2 className="size-4" /> Tổ chức
        </CardTitle>
        <CardDescription>Thông tin trường và quy tắc điểm danh dùng chung.</CardDescription>
      </CardHeader>
      <CardContent>
        <form
          id="org-settings-form"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <FormGrid>
            <Field label="Tên trường" htmlFor="schoolName" required error={errors.schoolName?.message} full>
              <Input id="schoolName" {...form.register("schoolName")} />
            </Field>
            <Field label="Năm học" htmlFor="schoolYear" required error={errors.schoolYear?.message} hint="VD: 2024-2025">
              <Input id="schoolYear" placeholder="2024-2025" {...form.register("schoolYear")} />
            </Field>
            <Field label="Giờ tự khóa buổi" htmlFor="autoLockTime" required error={errors.autoLockTime?.message}>
              <Input id="autoLockTime" type="time" {...form.register("autoLockTime")} />
            </Field>
            <Field
              label="Trễ sau (phút)"
              htmlFor="lateAfterMinutes"
              error={errors.lateAfterMinutes?.message}
              hint="Đến muộn hơn ngưỡng này tính là đi trễ."
            >
              <Input id="lateAfterMinutes" type="number" min={0} {...form.register("lateAfterMinutes", { valueAsNumber: true })} />
            </Field>
            <Field
              label="Ngưỡng cảnh báo vắng (buổi)"
              htmlFor="absenceAlertThreshold"
              error={errors.absenceAlertThreshold?.message}
              hint="Vượt ngưỡng sẽ cảnh báo chuyên cần."
            >
              <Input
                id="absenceAlertThreshold"
                type="number"
                min={0}
                {...form.register("absenceAlertThreshold", { valueAsNumber: true })}
              />
            </Field>
            <Field label="Tiền tố mã học sinh" htmlFor="studentPrefix" error={errors.studentPrefix?.message}>
              <Input id="studentPrefix" {...form.register("studentPrefix")} />
            </Field>
            <Field label="Tiền tố mã giáo viên" htmlFor="teacherPrefix" error={errors.teacherPrefix?.message}>
              <Input id="teacherPrefix" {...form.register("teacherPrefix")} />
            </Field>
            <Field label="Tiền tố mã lớp" htmlFor="classPrefix" error={errors.classPrefix?.message}>
              <Input id="classPrefix" {...form.register("classPrefix")} />
            </Field>
            <Field label="Cho phép giáo viên sửa" full>
              <label className="flex items-center gap-2.5 text-sm">
                <Switch
                  checked={form.watch("allowTeacherEdit")}
                  onCheckedChange={(v) => form.setValue("allowTeacherEdit", v, { shouldDirty: true })}
                />
                Giáo viên được sửa buổi điểm danh đã nộp (trước khi khóa)
              </label>
            </Field>
            <Field label="Thông báo phụ huynh" full>
              <label className="flex items-center gap-2.5 text-sm">
                <Switch
                  checked={form.watch("notifyGuardian")}
                  onCheckedChange={(v) => form.setValue("notifyGuardian", v, { shouldDirty: true })}
                />
                Gửi thông báo cho phụ huynh khi học sinh vắng
              </label>
            </Field>
          </FormGrid>
        </form>
      </CardContent>
      <CardFooter className="justify-end">
        <Button type="submit" form="org-settings-form" disabled={submitting}>
          {submitting ? (
            <>
              <Loader2 className="size-4 animate-spin" /> Đang lưu…
            </>
          ) : (
            <>
              <Save className="size-4" /> Lưu
            </>
          )}
        </Button>
      </CardFooter>
    </Card>
  );
}

/* ===========================================================================
 * Xem chỉ đọc (không phải admin)
 * ========================================================================= */

function ReadRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-xs uppercase tracking-wide text-muted-foreground">{label}</span>
      <span className="text-sm">{value}</span>
    </div>
  );
}

function OrgSettingsReadonly({ settings }: { settings: SchoolSettings }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Building2 className="size-4" /> Tổ chức
        </CardTitle>
        <CardDescription>Chỉ quản trị viên chỉnh sửa.</CardDescription>
      </CardHeader>
      <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <ReadRow label="Tên trường" value={settings.schoolName} />
        <ReadRow label="Năm học" value={settings.schoolYear} />
        <ReadRow label="Giờ tự khóa buổi" value={settings.autoLockTime} />
        <ReadRow label="Trễ sau (phút)" value={settings.lateAfterMinutes} />
        <ReadRow label="Ngưỡng cảnh báo vắng (buổi)" value={settings.absenceAlertThreshold} />
        <ReadRow label="Cho phép giáo viên sửa" value={settings.allowTeacherEdit ? "Có" : "Không"} />
        <ReadRow label="Thông báo phụ huynh" value={settings.notifyGuardian ? "Có" : "Không"} />
        <ReadRow label="Tiền tố mã học sinh" value={settings.studentPrefix || "—"} />
        <ReadRow label="Tiền tố mã giáo viên" value={settings.teacherPrefix || "—"} />
        <ReadRow label="Tiền tố mã lớp" value={settings.classPrefix || "—"} />
      </CardContent>
    </Card>
  );
}

/* ===========================================================================
 * Trang
 * ========================================================================= */

export default function SettingsPage() {
  const { data, isLoading, isError, refetch } = useAppState();
  const invalidate = useInvalidateState();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const admin = isAdmin(user);

  return (
    <div className="space-y-5">
      <PageHeader title="Cấu hình" subtitle="Thiết lập trường học, giao diện và tài khoản." icon={<Building2 />} />

      <StateBlock
        state={isLoading ? "loading" : isError ? "error" : "success"}
        onRetry={refetch}
        loadingVariant="cards"
      >
        {data && (
          <div className="space-y-5">
            {/* A) Tổ chức */}
            {admin ? (
              <OrgSettingsForm settings={data.settings} onSaved={invalidate} />
            ) : (
              <OrgSettingsReadonly settings={data.settings} />
            )}

            {/* B) Giao diện */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Palette className="size-4" /> Giao diện
                </CardTitle>
                <CardDescription>Tùy chọn hiển thị áp dụng trên thiết bị này.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                <Label>Chế độ hiển thị</Label>
                <div>
                  <ThemeToggle variant="group" />
                </div>
              </CardContent>
            </Card>

            {/* C) Cá nhân */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <UserRound className="size-4" /> Cá nhân
                </CardTitle>
                <CardDescription>Tài khoản đang đăng nhập.</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <ReadRow label="Họ tên" value={user?.full_name ?? "—"} />
                  <ReadRow label="Email" value={user?.email ?? "—"} />
                  <ReadRow label="Vai trò" value={admin ? "Quản trị viên" : "Giáo viên"} />
                </div>
                <Button variant="outline" onClick={() => navigate("/toi")}>
                  <KeyRound className="size-4" /> Đổi mật khẩu
                </Button>
              </CardContent>
            </Card>
          </div>
        )}
      </StateBlock>
    </div>
  );
}
