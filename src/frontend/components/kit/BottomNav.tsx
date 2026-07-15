import { NavLink } from "react-router-dom";
import { cn } from "@/lib/utils";
import { NAV_ITEMS, FAB_KEY } from "./nav";

const BY_KEY = Object.fromEntries(NAV_ITEMS.map((i) => [i.key, i]));
const LEFT = ["dashboard", "classes"];
const RIGHT = ["students", "settings"];

/**
 * BottomNav mobile: Tổng quan · Lớp học · [FAB Điểm danh] · Học sinh · Cài đặt.
 * Các màn phụ nằm trong sheet "Danh sách" (mở từ nút lưới trên topbar).
 */
export function BottomNav() {
  const fab = BY_KEY[FAB_KEY];

  const tab = (active: boolean) =>
    cn(
      "flex flex-1 flex-col items-center justify-center gap-0.5 py-1.5 text-[11px]",
      active ? "text-primary" : "text-muted-foreground",
    );

  const renderTab = (key: string) => {
    const it = BY_KEY[key];
    if (!it) return null;
    const Icon = it.icon;
    return (
      <NavLink key={key} to={it.to} className={({ isActive }) => tab(isActive)}>
        <Icon className="size-5" /> {it.label}
      </NavLink>
    );
  };

  return (
    <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
      <div className="relative flex items-stretch">
        <div className="flex flex-1">{LEFT.map(renderTab)}</div>

        <NavLink
          to={fab.to}
          className="mx-1 -mt-6 grid size-14 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground shadow-lg ring-4 ring-background transition-transform active:scale-95"
          aria-label={fab.label}
          title={fab.label}
        >
          <fab.icon className="size-7" />
        </NavLink>

        <div className="flex flex-1">{RIGHT.map(renderTab)}</div>
      </div>
    </nav>
  );
}
