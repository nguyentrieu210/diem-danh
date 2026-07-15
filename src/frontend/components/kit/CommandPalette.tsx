import { useNavigate } from "react-router-dom";
import { ClipboardCheck, School, UserPlus, FileSpreadsheet, BarChart3 } from "lucide-react";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import { useAuthStore, isAdmin } from "@/stores/auth";
import { deburr } from "@/shared/format";
import { visibleNav } from "./nav";

export function CommandPalette({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const items = visibleNav(user);
  const admin = isAdmin(user);

  const go = (to: string) => {
    onOpenChange(false);
    navigate(to);
  };

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange}>
      <CommandInput placeholder="Đi tới màn hình hoặc gõ lệnh… (Ctrl+K)" />
      <CommandList>
        <CommandEmpty>Không tìm thấy.</CommandEmpty>
        <CommandGroup heading="Màn hình">
          {items.map((it) => (
            <CommandItem key={it.key} value={`${it.label} ${deburr(it.label)} ${it.to}`} onSelect={() => go(it.to)}>
              <it.icon className="size-4" /> {it.label}
            </CommandItem>
          ))}
        </CommandGroup>
        <CommandSeparator />
        <CommandGroup heading="Hành động nhanh">
          <CommandItem value="diem danh hom nay attendance" onSelect={() => go("/diem-danh")}>
            <ClipboardCheck className="size-4" /> Điểm danh hôm nay
          </CommandItem>
          <CommandItem value="them hoc sinh new student" onSelect={() => go("/hoc-sinh?new=1")}>
            <UserPlus className="size-4" /> Thêm học sinh
          </CommandItem>
          {admin && (
            <CommandItem value="them lop hoc new class" onSelect={() => go("/lop-hoc?new=1")}>
              <School className="size-4" /> Thêm lớp học
            </CommandItem>
          )}
          {admin && (
            <CommandItem value="nhap excel import students" onSelect={() => go("/nhap-excel")}>
              <FileSpreadsheet className="size-4" /> Nhập học sinh từ Excel
            </CommandItem>
          )}
          <CommandItem value="bao cao chuyen can reports" onSelect={() => go("/bao-cao")}>
            <BarChart3 className="size-4" /> Báo cáo chuyên cần
          </CommandItem>
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}
