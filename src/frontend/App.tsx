import { useEffect } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import { toast } from "sonner";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { useAuthStore } from "@/stores/auth";
import { AppShell } from "@/components/kit/AppShell";
import LoginPage from "@/screens/LoginPage";
import DashboardPage from "@/screens/DashboardPage";
import AttendancePage from "@/screens/AttendancePage";
import ClassesPage from "@/screens/ClassesPage";
import StudentsPage from "@/screens/StudentsPage";
import TeachersPage from "@/screens/TeachersPage";
import AssignmentsPage from "@/screens/AssignmentsPage";
import SessionsPage from "@/screens/SessionsPage";
import ReportsPage from "@/screens/ReportsPage";
import CatalogPage from "@/screens/CatalogPage";
import ImportPage from "@/screens/ImportPage";
import SettingsPage from "@/screens/SettingsPage";
import MePage from "@/screens/MePage";
import AuditPage from "@/screens/AuditPage";
import TrashPage from "@/screens/TrashPage";
import FeesPage from "@/screens/FeesPage";
import LeavesPage from "@/screens/LeavesPage";

export default function App() {
  const { user, ready } = useCurrentUser();
  const sessionExpired = useAuthStore((s) => s.sessionExpired);

  useEffect(() => {
    if (sessionExpired) toast.error("Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.");
  }, [sessionExpired]);

  if (!ready) {
    return <div className="grid min-h-dvh place-items-center text-sm text-muted-foreground">Đang tải…</div>;
  }

  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to="/tong-quan" replace /> : <LoginPage />} />
      <Route element={user ? <AppShell /> : <Navigate to="/login" replace />}>
        <Route path="/tong-quan" element={<DashboardPage />} />
        <Route path="/diem-danh" element={<AttendancePage />} />
        <Route path="/lop-hoc" element={<ClassesPage />} />
        <Route path="/hoc-sinh" element={<StudentsPage />} />
        <Route path="/hoc-phi" element={<FeesPage />} />
        <Route path="/bao-nghi" element={<LeavesPage />} />
        <Route path="/buoi-diem-danh" element={<SessionsPage />} />
        <Route path="/giao-vien" element={<TeachersPage />} />
        <Route path="/phan-cong" element={<AssignmentsPage />} />
        <Route path="/bao-cao" element={<ReportsPage />} />
        <Route path="/nhap-excel" element={<ImportPage />} />
        <Route path="/hoc-ky" element={<CatalogPage />} />
        <Route path="/nhat-ky" element={<AuditPage />} />
        <Route path="/thung-rac" element={<TrashPage />} />
        <Route path="/cai-dat" element={<SettingsPage />} />
        <Route path="/toi" element={<MePage />} />
        <Route path="/" element={<Navigate to="/tong-quan" replace />} />
        <Route path="*" element={<Navigate to="/tong-quan" replace />} />
      </Route>
    </Routes>
  );
}
