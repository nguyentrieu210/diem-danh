import { useEffect, useState } from "react";
import {
  ClipboardCheck, LogIn, Users, CalendarCheck2, BarChart3, Bell, Smartphone, KeyRound, ShieldCheck,
} from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

export const GUIDE_SEEN_KEY = "dd_guide_seen";

function Section({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-lg border border-border p-3.5">
      <h3 className="mb-1.5 flex items-center gap-2 text-sm font-semibold text-foreground">
        <span className="grid size-6 shrink-0 place-items-center rounded-md bg-primary/10 text-primary">{icon}</span>
        {title}
      </h3>
      <div className="space-y-1 text-[13px] leading-relaxed text-muted-foreground">{children}</div>
    </section>
  );
}

/** Trang hướng dẫn sử dụng dạng dialog — tự hiện lần đầu, có nút tick "không hiển thị nữa". */
export function HelpGuide({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const [dontShow, setDontShow] = useState<boolean>(() => {
    try {
      return localStorage.getItem(GUIDE_SEEN_KEY) === "1";
    } catch {
      return false;
    }
  });

  // Đồng bộ khi mở lại
  useEffect(() => {
    if (open) {
      try {
        setDontShow(localStorage.getItem(GUIDE_SEEN_KEY) === "1");
      } catch {
        /* ignore */
      }
    }
  }, [open]);

  function toggleDontShow(checked: boolean) {
    setDontShow(checked);
    try {
      localStorage.setItem(GUIDE_SEEN_KEY, checked ? "1" : "0");
    } catch {
      /* ignore */
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[88vh] max-w-2xl flex-col gap-0 p-0">
        <DialogHeader className="shrink-0 border-b border-border px-5 py-4">
          <DialogTitle className="flex items-center gap-2 text-base">
            <ClipboardCheck className="size-5 text-primary" /> Hướng dẫn sử dụng — Điểm Danh
          </DialogTitle>
          <DialogDescription>Phần mềm điểm danh học sinh dành cho Ban giám hiệu và Giáo viên.</DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto px-5 py-4">
          <Section icon={<LogIn size={14} />} title="1. Đăng nhập">
            <p>Vào địa chỉ trường được cấp → nhập <b>email</b> + <b>mật khẩu</b> → bấm <b>Đăng nhập</b>. Tick <i>“Ghi nhớ đăng nhập”</i> để lần sau khỏi nhập lại.</p>
            <p>Bấm <b>Ctrl + K</b> (hoặc ô tìm kiếm trên cùng) để nhảy nhanh tới bất kỳ màn hình nào.</p>
          </Section>

          <Section icon={<ShieldCheck size={14} />} title="2. Hai loại tài khoản">
            <p>• <b>Quản trị</b> (BGH): quản lý toàn trường — lớp, học sinh, giáo viên, phân công, báo cáo, cài đặt.</p>
            <p>• <b>Giáo viên</b>: chỉ điểm danh &amp; xem <b>những lớp được phân công</b>. Hệ thống chặn ở máy chủ, không chỉ ẩn nút.</p>
          </Section>

          <Section icon={<Users size={14} />} title="3. Chuẩn bị đầu năm (Quản trị)">
            <p><b>B1.</b> <b>Cài đặt</b> → tên trường, năm học, ngưỡng cảnh báo. <b>Học kỳ &amp; Danh mục</b> → tạo Học kỳ 1 &amp; 2.</p>
            <p><b>B2.</b> <b>Lớp học</b> → <i>Thêm lớp</i> (chọn GVCN).</p>
            <p><b>B3.</b> <b>Học sinh</b> → thêm từng em, hoặc <b>Nhập Excel</b> (tải file mẫu → xem trước → ghi).</p>
            <p><b>B4.</b> <b>Giáo viên</b> → <i>Thêm giáo viên</i> (email + vai trò). Đặt mật khẩu hoặc bấm <b>Đặt lại mật khẩu</b> để lấy mật khẩu tạm giao GV.</p>
            <p><b>B5.</b> <b>Phân công</b> → gán giáo viên vào lớp (Chủ nhiệm / Bộ môn). Đây là bước quyết định GV được điểm danh lớp nào.</p>
          </Section>

          <Section icon={<CalendarCheck2 size={14} />} title="4. Điểm danh hàng ngày (Giáo viên)">
            <p>Bấm <b>Điểm danh</b> (điện thoại: nút ➕ giữa thanh dưới) → chọn <b>Lớp</b>, <b>Ngày</b>, <b>Buổi</b>.</p>
            <p>Danh sách mặc định <b>“Có mặt”</b> — chỉ chạm em <b>vắng/muộn</b> để đổi trạng thái (Có mặt · Đi muộn · Vắng có phép · Vắng không phép) + ghi lý do nếu cần.</p>
            <p>Xong bấm <b>Nộp buổi</b>. Muốn chốt cứng thì <b>Khóa buổi</b>. Sửa buổi đã khóa: <b>Mở khóa</b> (nhập lý do) → sửa → khóa lại.</p>
          </Section>

          <Section icon={<BarChart3 size={14} />} title="5. Báo cáo &amp; theo dõi">
            <p><b>Tổng quan</b>: 4 ô số liệu bấm được + biểu đồ chuyên cần. <b>Báo cáo</b>: lọc theo lớp + học kỳ/khoảng ngày → bảng tỷ lệ chuyên cần, HS vượt ngưỡng tô đỏ, <b>Xuất Excel</b>.</p>
          </Section>

          <Section icon={<Bell size={14} />} title="6. Thông báo · Nhật ký · Thùng rác">
            <p>🔔 <b>Chuông</b> (góc trên): tự cảnh báo khi HS vắng không phép vượt ngưỡng. <b>Nhật ký</b>: xem ai làm gì, lúc nào. <b>Thùng rác</b>: khôi phục HS/lớp đã lưu trữ (dữ liệu điểm danh không bao giờ bị xóa cứng).</p>
          </Section>

          <Section icon={<Smartphone size={14} />} title="7. Dùng trên điện thoại">
            <p>Mở địa chỉ trường trên điện thoại → chọn <b>“Thêm vào màn hình chính / Cài đặt ứng dụng”</b> để dùng như app. Thanh dưới có nút ➕ Điểm danh và nút <b>Danh sách</b> mở các màn còn lại.</p>
          </Section>

          <Section icon={<KeyRound size={14} />} title="8. Đổi mật khẩu &amp; bảo mật">
            <p>Bấm <b>tên/avatar</b> góc trên → <b>Hồ sơ &amp; đổi mật khẩu</b> (mật khẩu ≥ 8 ký tự). Nên đổi mật khẩu quản trị mặc định ngay. Thông tin học sinh là dữ liệu cá nhân được pháp luật bảo vệ.</p>
          </Section>
        </div>

        <DialogFooter className="shrink-0 flex-row items-center justify-between gap-3 border-t border-border px-5 py-3">
          <label className="flex cursor-pointer select-none items-center gap-2 text-[13px] text-muted-foreground">
            <input
              type="checkbox"
              className="size-4 accent-[hsl(var(--primary))]"
              checked={dontShow}
              onChange={(e) => toggleDontShow(e.target.checked)}
            />
            Không hiển thị lại khi mở app
          </label>
          <Button onClick={() => onOpenChange(false)}>Đã hiểu</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
