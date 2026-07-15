import type { ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { useIsMobile } from "@/hooks/useIsMobile";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetDescription } from "@/components/ui/sheet";

export type FormDrawerProps = {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  /** Gọi khi submit form (đã preventDefault). */
  onSubmit: () => void;
  submitLabel?: string;
  submitting?: boolean;
  submitDisabled?: boolean;
  /** Ẩn footer mặc định (khi form tự lo nút). */
  hideFooter?: boolean;
  /** Nút phụ đặt bên trái footer (vd Xóa). */
  footerStart?: ReactNode;
  children: ReactNode;
  /** Bề rộng drawer desktop (mặc định 520px). */
  widthClass?: string;
};

/**
 * FormDrawer dùng chung: mobile full-screen (trượt đáy), desktop drawer phải.
 * Header cố định + thân cuộn + footer dính (Hủy / Lưu). Nút Lưu disable+loading.
 */
export function FormDrawer({
  open,
  onOpenChange,
  title,
  description,
  onSubmit,
  submitLabel = "Lưu",
  submitting = false,
  submitDisabled = false,
  hideFooter = false,
  footerStart,
  children,
  widthClass = "sm:w-[520px]",
}: FormDrawerProps) {
  const isMobile = useIsMobile();
  return (
    <Sheet open={open} onOpenChange={(v) => !submitting && onOpenChange(v)}>
      <SheetContent
        side={isMobile ? "bottom" : "right"}
        className={cn("flex w-full flex-col gap-0 p-0", isMobile ? "h-[92dvh] rounded-t-2xl" : cn("sm:max-w-none", widthClass))}
        onInteractOutside={(e) => submitting && e.preventDefault()}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSubmit();
          }}
          className="flex h-full min-h-0 flex-col"
        >
          <div className="flex-none border-b border-border px-5 py-4 pr-12">
            <SheetTitle className="text-base">{title}</SheetTitle>
            {description && <SheetDescription className="mt-1">{description}</SheetDescription>}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>

          {!hideFooter && (
            <div className="flex flex-none items-center gap-2 border-t border-border px-5 py-3">
              {footerStart}
              <div className="flex-1" />
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>
                Hủy
              </Button>
              <Button type="submit" disabled={submitting || submitDisabled}>
                {submitting ? (
                  <>
                    <Loader2 className="size-4 animate-spin" /> Đang lưu…
                  </>
                ) : (
                  submitLabel
                )}
              </Button>
            </div>
          )}
        </form>
      </SheetContent>
    </Sheet>
  );
}

/** Lưới field 1 cột (mobile) → 2 cột (sm+). Ô chiếm cả hàng: thêm className="sm:col-span-2". */
export function FormGrid({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("grid grid-cols-1 gap-4 sm:grid-cols-2", className)}>{children}</div>;
}

/** Nhãn + control + lỗi. `full` → chiếm cả 2 cột. */
export function Field({
  label,
  htmlFor,
  error,
  hint,
  required,
  full,
  children,
}: {
  label: ReactNode;
  htmlFor?: string;
  error?: string;
  hint?: ReactNode;
  required?: boolean;
  full?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={cn("space-y-1.5", full && "sm:col-span-2")}>
      <label htmlFor={htmlFor} className="text-sm font-medium">
        {label}
        {required && <span className="ml-0.5 text-danger">*</span>}
      </label>
      {children}
      {hint && !error && <p className="text-xs text-muted-foreground">{hint}</p>}
      {error && <p className="text-xs text-danger">{error}</p>}
    </div>
  );
}
