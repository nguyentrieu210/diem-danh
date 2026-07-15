import { useEffect, useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { ClipboardCheck, Search, LayoutGrid, PanelLeftClose, User, HelpCircle } from "lucide-react";
import { api } from "@/lib/apiClient";
import { useAuthStore } from "@/stores/auth";
import { initials } from "@/shared/format";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { visibleNav } from "./nav";
import { ThemeToggle } from "./ThemeToggle";
import { BottomNav } from "./BottomNav";
import { MobileListSheet } from "./MobileListSheet";
import { CommandPalette } from "./CommandPalette";
import { NotificationsBell } from "./NotificationsBell";
import { HelpGuide, GUIDE_SEEN_KEY } from "./HelpGuide";

const SIDEBAR_KEY = "dd_sidebar_collapsed";

export function AppShell() {
  const user = useAuthStore((s) => s.user);
  const logoutStore = useAuthStore((s) => s.logout);
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SIDEBAR_KEY) === "1";
    } catch {
      return false;
    }
  });
  const [cmdOpen, setCmdOpen] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const nav = visibleNav(user);

  // Tự hiện hướng dẫn lần đầu (tới khi tick "Không hiển thị lại").
  useEffect(() => {
    try {
      if (localStorage.getItem(GUIDE_SEEN_KEY) !== "1") setHelpOpen(true);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen((v) => !v);
      }
      if (e.key === "F3") {
        e.preventDefault();
        setCmdOpen(true);
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

  function toggleCollapsed() {
    setCollapsed((v) => {
      const next = !v;
      try {
        localStorage.setItem(SIDEBAR_KEY, next ? "1" : "0");
      } catch {
        /* ignore */
      }
      return next;
    });
  }

  async function logout() {
    try {
      await api.post("/auth/logout");
    } catch {
      /* ignore */
    }
    logoutStore();
    navigate("/login");
  }

  return (
    <div
      className="tk-shell"
      style={{
        display: "flex",
        width: "100%",
        height: "100dvh",
        background: "var(--tk-bg)",
        color: "var(--tk-text)",
        fontSize: "13.5px",
        lineHeight: 1.45,
        overflow: "hidden",
      }}
    >
      {/* ---- Sidebar (desktop) ---- */}
      <aside
        className="hidden lg:flex"
        style={{
          flexDirection: "column",
          flex: "none",
          width: (collapsed ? 60 : 234) + "px",
          background: "var(--tk-surface)",
          borderRight: "1px solid var(--tk-border)",
          transition: "width .18s ease",
          overflow: "hidden",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10, height: 52, padding: "0 12px 0 14px", flex: "none" }}>
          <div style={{ width: 28, height: 28, flex: "none", borderRadius: 8, background: "var(--tk-ai-grad)", display: "grid", placeItems: "center", color: "#fff" }}>
            <ClipboardCheck size={17} strokeWidth={2} />
          </div>
          {!collapsed && (
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: "13.5px", fontWeight: 600, letterSpacing: "-.01em", whiteSpace: "nowrap" }}>Điểm Danh</div>
            </div>
          )}
        </div>

        <nav style={{ flex: 1, overflowY: "auto", overflowX: "hidden", padding: "6px 8px 12px", display: "flex", flexDirection: "column", gap: 1 }}>
          {nav.map((it) => (
            <NavLink
              key={it.key}
              to={it.to}
              title={it.label}
              className={({ isActive }) => "tk-nav-btn" + (isActive ? " active" : "")}
              style={{ marginTop: (it.mt || 0) + "px" }}
            >
              <it.icon size={17} style={{ flex: "none" }} />
              {!collapsed && <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis" }}>{it.label}</span>}
            </NavLink>
          ))}
        </nav>

        <div style={{ flex: "none", padding: 8, borderTop: "1px solid var(--tk-border)" }}>
          <button type="button" title="Thu gọn menu" className="tk-collapse-btn" onClick={toggleCollapsed}>
            <PanelLeftClose size={16} style={{ flex: "none", transform: `rotate(${collapsed ? 180 : 0}deg)`, transition: "transform .18s" }} />
            {!collapsed && <span>Thu gọn</span>}
          </button>
        </div>
      </aside>

      {/* ---- Cột phải: topbar + main ---- */}
      <div className="tk-main-col" style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0 }}>
        <header
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            height: 52,
            padding: "0 16px",
            background: "var(--tk-surface)",
            borderBottom: "1px solid var(--tk-border)",
            flex: "none",
            position: "relative",
            zIndex: 60,
          }}
        >
          {/* Logo mini + tên (mobile) */}
          <span className="flex items-center gap-2 lg:hidden" style={{ flex: "none" }}>
            <span style={{ width: 28, height: 28, borderRadius: 8, background: "var(--tk-ai-grad)", display: "grid", placeItems: "center", color: "#fff" }}>
              <ClipboardCheck size={17} strokeWidth={2} />
            </span>
            <span style={{ fontSize: 14, fontWeight: 600 }}>Điểm Danh</span>
          </span>

          <div style={{ flex: 1 }} />

          {/* Tìm kiếm Ctrl+K — desktop */}
          <div className="hidden sm:block" style={{ flex: "none" }}>
            <button type="button" className="tk-search-btn" onClick={() => setCmdOpen(true)}>
              <Search size={14} />
              <span style={{ flex: 1, textAlign: "left" }}>Tìm kiếm / đi tới…</span>
              <span style={{ display: "flex", gap: 3 }}>
                <kbd style={{ fontFamily: "inherit", fontSize: "10.5px", fontWeight: 600, padding: "2px 5px", border: "1px solid var(--tk-border)", borderRadius: 4, background: "var(--tk-surface)", color: "var(--tk-faint)" }}>Ctrl</kbd>
                <kbd style={{ fontFamily: "inherit", fontSize: "10.5px", fontWeight: 600, padding: "2px 5px", border: "1px solid var(--tk-border)", borderRadius: 4, background: "var(--tk-surface)", color: "var(--tk-faint)" }}>K</kbd>
              </span>
            </button>
          </div>

          {/* Hướng dẫn sử dụng — cạnh nút Ctrl+K */}
          <button type="button" className="tk-icon-btn" title="Hướng dẫn sử dụng" onClick={() => setHelpOpen(true)}>
            <HelpCircle size={18} />
          </button>

          {/* Mobile: tìm kiếm + danh sách */}
          <button type="button" className="tk-icon-btn sm:hidden" title="Tìm kiếm" onClick={() => setCmdOpen(true)}>
            <Search size={18} />
          </button>
          <button type="button" className="tk-icon-btn lg:hidden" title="Danh sách màn hình" onClick={() => setListOpen(true)}>
            <LayoutGrid size={18} />
          </button>

          <NotificationsBell />

          <ThemeToggle className="tk-icon-btn" />

          {/* Avatar */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button" className="tk-avatar-btn" title={user?.full_name ?? "Người dùng"}>
                <span style={{ width: 28, height: 28, borderRadius: 99, background: "var(--tk-primary-soft)", color: "var(--tk-primary)", display: "grid", placeItems: "center", fontSize: "11.5px", fontWeight: 700 }}>
                  {initials(user?.full_name)}
                </span>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60">
              <DropdownMenuLabel>
                <div className="font-medium">{user?.full_name ?? "Người dùng"}</div>
                <div className="text-xs font-normal text-muted-foreground">{user?.email}</div>
                <div className="mt-1 text-[11px] font-normal text-primary">{user?.appRole === "admin" ? "Quản trị viên" : "Giáo viên"}</div>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => navigate("/toi")}>
                <User className="size-4" /> Hồ sơ &amp; đổi mật khẩu
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => void logout()} className="text-danger">
                Đăng xuất
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </header>

        <main className="min-w-0 flex-1 overflow-auto overflow-x-hidden px-4 py-5 pb-24 sm:px-6 lg:pb-8" style={{ position: "relative", minHeight: 0 }}>
          <Outlet />
        </main>
      </div>

      <BottomNav />
      <MobileListSheet open={listOpen} onOpenChange={setListOpen} />
      <CommandPalette open={cmdOpen} onOpenChange={setCmdOpen} />
      <HelpGuide open={helpOpen} onOpenChange={setHelpOpen} />
    </div>
  );
}
