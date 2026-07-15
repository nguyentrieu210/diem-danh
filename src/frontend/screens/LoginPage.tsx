import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Eye, EyeOff, ClipboardCheck, Loader2 } from "lucide-react";
import { api, errorMessage } from "@/lib/apiClient";
import { useAuthStore } from "@/stores/auth";
import type { SessionUser } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";

const loginSchema = z.object({
  email: z.string().min(1, "Nhập email").email("Email không hợp lệ"),
  password: z.string().min(1, "Nhập mật khẩu"),
  remember: z.boolean().optional(),
});
type LoginValues = z.infer<typeof loginSchema>;

const initSchema = z.object({
  fullName: z.string().min(2, "Nhập họ tên"),
  schoolName: z.string().optional(),
  email: z.string().min(1, "Nhập email").email("Email không hợp lệ"),
  password: z.string().min(8, "Mật khẩu tối thiểu 8 ký tự"),
});
type InitValues = z.infer<typeof initSchema>;

export default function LoginPage() {
  const navigate = useNavigate();
  const setUser = useAuthStore((s) => s.setUser);
  const [show, setShow] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const statusQuery = useQuery({
    queryKey: ["setup", "status"],
    queryFn: () => api.get<{ initialized: boolean }>("/setup/status"),
    staleTime: 60_000,
    retry: false,
  });

  const login = useForm<LoginValues>({ resolver: zodResolver(loginSchema), defaultValues: { email: "", password: "", remember: true } });
  const init = useForm<InitValues>({ resolver: zodResolver(initSchema), defaultValues: { fullName: "", schoolName: "", email: "", password: "" } });

  async function onLogin(v: LoginValues) {
    setErr(null);
    try {
      const res = await api.post<{ user: SessionUser }>("/auth/login", v);
      setUser(res.user);
      navigate("/tong-quan", { replace: true });
    } catch (e) {
      setErr(errorMessage(e, "Đăng nhập thất bại. Vui lòng thử lại."));
    }
  }

  async function onInit(v: InitValues) {
    setErr(null);
    try {
      const res = await api.post<{ user: SessionUser }>("/setup/init", v);
      setUser(res.user);
      navigate("/tong-quan", { replace: true });
    } catch (e) {
      setErr(errorMessage(e, "Khởi tạo thất bại. Vui lòng thử lại."));
    }
  }

  const initialized = statusQuery.data?.initialized ?? true;
  const isSetup = statusQuery.isSuccess && !initialized;

  return (
    <div className="relative grid min-h-dvh place-items-center overflow-hidden bg-background px-4 py-8">
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-primary/10 via-background to-info/10" />
      <div className="pointer-events-none absolute -top-24 left-1/2 h-72 w-72 -translate-x-1/2 rounded-full bg-primary/15 blur-3xl" />

      <div className="relative w-full max-w-[400px] rounded-2xl border border-border bg-surface p-6 shadow-soft sm:p-8">
        <div className="mb-6 flex flex-col items-center text-center">
          <span className="mb-3 grid size-12 place-items-center rounded-xl bg-primary text-primary-foreground">
            <ClipboardCheck className="size-7" />
          </span>
          <h1 className="text-lg font-semibold">Điểm Danh</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {statusQuery.isLoading ? "Đang tải…" : isSetup ? "Khởi tạo tài khoản quản trị" : "Đăng nhập để tiếp tục"}
          </p>
        </div>

        {err && <div className="mb-4 rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger">{err}</div>}

        {statusQuery.isLoading ? (
          <div className="grid place-items-center py-10 text-muted-foreground">
            <Loader2 className="size-6 animate-spin" />
          </div>
        ) : isSetup ? (
          <form onSubmit={init.handleSubmit(onInit)} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="fullName">Họ và tên</Label>
              <Input id="fullName" autoComplete="name" placeholder="Nguyễn Văn A" {...init.register("fullName")} />
              {init.formState.errors.fullName && <p className="text-xs text-danger">{init.formState.errors.fullName.message}</p>}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="schoolName">Tên trường</Label>
              <Input id="schoolName" placeholder="Trường THPT …" {...init.register("schoolName")} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="init-email">Email</Label>
              <Input id="init-email" type="email" autoComplete="username" placeholder="admin@truong.edu.vn" {...init.register("email")} />
              {init.formState.errors.email && <p className="text-xs text-danger">{init.formState.errors.email.message}</p>}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="init-password">Mật khẩu</Label>
              <div className="relative">
                <Input id="init-password" type={show ? "text" : "password"} autoComplete="new-password" className="pr-10" {...init.register("password")} />
                <button type="button" onClick={() => setShow((v) => !v)} className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground" aria-label={show ? "Ẩn mật khẩu" : "Hiện mật khẩu"}>
                  {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
              {init.formState.errors.password && <p className="text-xs text-danger">{init.formState.errors.password.message}</p>}
            </div>
            <Button type="submit" className="w-full" disabled={init.formState.isSubmitting}>
              {init.formState.isSubmitting ? (
                <>
                  <Loader2 className="size-4 animate-spin" /> Đang khởi tạo…
                </>
              ) : (
                "Tạo tài khoản & bắt đầu"
              )}
            </Button>
          </form>
        ) : (
          <form onSubmit={login.handleSubmit(onLogin)} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="email">Email</Label>
              <Input id="email" type="email" autoComplete="username" placeholder="ten@truong.edu.vn" {...login.register("email")} />
              {login.formState.errors.email && <p className="text-xs text-danger">{login.formState.errors.email.message}</p>}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="password">Mật khẩu</Label>
              <div className="relative">
                <Input id="password" type={show ? "text" : "password"} autoComplete="current-password" className="pr-10" {...login.register("password")} />
                <button type="button" onClick={() => setShow((v) => !v)} className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground" aria-label={show ? "Ẩn mật khẩu" : "Hiện mật khẩu"}>
                  {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
              {login.formState.errors.password && <p className="text-xs text-danger">{login.formState.errors.password.message}</p>}
            </div>
            <label className="flex cursor-pointer items-center gap-2 text-sm text-muted-foreground">
              <Checkbox checked={!!login.watch("remember")} onCheckedChange={(v) => login.setValue("remember", !!v)} />
              Ghi nhớ đăng nhập
            </label>
            <Button type="submit" className="w-full" disabled={login.formState.isSubmitting}>
              {login.formState.isSubmitting ? (
                <>
                  <Loader2 className="size-4 animate-spin" /> Đang đăng nhập…
                </>
              ) : (
                "Đăng nhập"
              )}
            </Button>
          </form>
        )}

        {!isSetup && !statusQuery.isLoading && (
          <p className="mt-4 text-center text-xs text-muted-foreground">Quên mật khẩu hoặc cần tài khoản? Liên hệ quản trị viên nhà trường.</p>
        )}
      </div>
    </div>
  );
}
