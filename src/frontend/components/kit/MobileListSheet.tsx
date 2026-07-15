import { useNavigate } from "react-router-dom";
import { useAuthStore } from "@/stores/auth";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { listSheetNav } from "./nav";

/** Sheet "Danh sách" gom các màn phụ (Buổi/Báo cáo/GV/Phân công/Nhập/Danh mục) trên mobile. */
export function MobileListSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const items = listSheetNav(user);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="rounded-t-2xl">
        <SheetHeader className="text-left">
          <SheetTitle>Danh sách màn hình</SheetTitle>
        </SheetHeader>
        <div className="grid grid-cols-3 gap-2 py-4 sm:grid-cols-4">
          {items.map((it) => (
            <button
              key={it.key}
              onClick={() => {
                onOpenChange(false);
                navigate(it.to);
              }}
              className="flex min-h-20 flex-col items-center justify-center gap-2 rounded-xl border border-border p-3 text-center transition-colors hover:bg-accent/50"
            >
              <it.icon className="size-6 text-primary" />
              <span className="text-xs leading-tight">{it.label}</span>
            </button>
          ))}
        </div>
      </SheetContent>
    </Sheet>
  );
}
