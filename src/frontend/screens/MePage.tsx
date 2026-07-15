import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { KeyRound, Loader2, LogOut, UserRound } from "lucide-react";
import { api, errorMessage } from "@/lib/apiClient";
import { useAuthStore, isAdmin } from "@/stores/auth";
import { initials } from "@/shared/format";
import { toast } from "sonner";
import { PageHeader } from "@/components/kit/PageHeader";
import { StatusPill } from "@/components/kit/StatusPill";
import { FormGrid, Field } from "@/components/kit/FormDrawer";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/* ===========================================================================
 * Đổi mật khẩu — form (react-hook-form + zod)
 * ========================================================================= */

const passwordSchema = z
  .object({
    oldPassword: z.string().min(1, "Nhập mật khẩu hiện tại."),
    newPassword: z.string().min(8, "Mật khẩu mới phải từ 8 ký tự."),
    confirmPassword: z.string().min(1, "Nhập lại mật khẩu mới."),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: "Mật khẩu nhập lại không khớp.",
    path: ["confirmPassword"],
  });
type PasswordValues = z.infer<typeof passwordSchema>;

export default function MePage() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const admin = isAdmin(user);

  const [submitting, setSubmitting] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const form = useForm<PasswordValues>({
    resolver: zodResolver(passwordSchema),
    defaultValues: { oldPassword: "", newPassword: "", confirmPassword: "" },
  });

  const submit = form.handleSubmit(async (values) => {
    setSubmitting(true);
    try {
      await api.post("/auth/change-password", {
        oldPassword: values.oldPassword,
        newPassword: values.newPassword,
      });
      toast.success("Đã đổi mật khẩu.");
      form.reset({ oldPassword: "", newPassword: "", confirmPassword: "" });
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSubmitting(false);
    }
  });

  async function logout() {
    setLoggingOut(true);
    await api.post("/auth/logout").catch(() => {});
    useAuthStore.getState().logout();
    navigate("/login");
  }

  const errors = form.formState.errors;
  const active = user?.status === "active";

  return (
    <div className="space-y-5">
      <PageHeader title="Hồ sơ" subtitle="Thông tin tài khoản và bảo mật." icon={<UserRound />} />

      {/* Hồ sơ */}
      <Card>
        <CardHeader>
          <CardTitle>Tài khoản</CardTitle>
          <CardDescription>Thông tin phiên đăng nhập hiện tại.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <Avatar className="size-16">
            <AvatarFallback className="bg-primary/10 text-lg font-semibold text-primary">
              {initials(user?.full_name)}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1 space-y-1">
            <div className="text-lg font-semibold">{user?.full_name ?? "Người dùng"}</div>
            <div className="text-sm text-muted-foreground">{user?.email ?? "—"}</div>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <StatusPill label={admin ? "Quản trị viên" : "Giáo viên"} tone="bg-primary/12 text-primary" />
              <StatusPill
                label={active ? "Đang hoạt động" : user?.status ?? "—"}
                tone={active ? "bg-success/12 text-success" : "bg-muted text-muted-foreground"}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Đổi mật khẩu */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <KeyRound className="size-4" /> Đổi mật khẩu
          </CardTitle>
          <CardDescription>Mật khẩu mới cần từ 8 ký tự.</CardDescription>
        </CardHeader>
        <CardContent>
          <form
            id="change-password-form"
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
          >
            <FormGrid>
              <Field label="Mật khẩu hiện tại" htmlFor="oldPassword" required error={errors.oldPassword?.message} full>
                <Input id="oldPassword" type="password" autoComplete="current-password" {...form.register("oldPassword")} />
              </Field>
              <Field label="Mật khẩu mới" htmlFor="newPassword" required error={errors.newPassword?.message}>
                <Input id="newPassword" type="password" autoComplete="new-password" {...form.register("newPassword")} />
              </Field>
              <Field label="Nhập lại mật khẩu mới" htmlFor="confirmPassword" required error={errors.confirmPassword?.message}>
                <Input id="confirmPassword" type="password" autoComplete="new-password" {...form.register("confirmPassword")} />
              </Field>
            </FormGrid>
          </form>
        </CardContent>
        <CardFooter className="justify-end">
          <Button type="submit" form="change-password-form" disabled={submitting}>
            {submitting ? (
              <>
                <Loader2 className="size-4 animate-spin" /> Đang lưu…
              </>
            ) : (
              "Đổi mật khẩu"
            )}
          </Button>
        </CardFooter>
      </Card>

      {/* Đăng xuất */}
      <Card>
        <CardHeader>
          <CardTitle>Phiên đăng nhập</CardTitle>
          <CardDescription>Kết thúc phiên trên thiết bị này.</CardDescription>
        </CardHeader>
        <CardFooter className="justify-end">
          <Button variant="outline" onClick={() => void logout()} disabled={loggingOut} className="text-danger hover:text-danger">
            {loggingOut ? <Loader2 className="size-4 animate-spin" /> : <LogOut className="size-4" />} Đăng xuất
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
