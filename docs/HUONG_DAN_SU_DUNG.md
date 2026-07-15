# HƯỚNG DẪN SỬ DỤNG — Phần mềm Điểm Danh Học Sinh

> Dành cho **Ban giám hiệu/Quản trị** và **Giáo viên**. Ứng dụng chạy trên trình duyệt (máy tính + điện thoại), cài được như app (PWA).

**Địa chỉ truy cập:** https://ngocanh.kairo.vn
**Tài khoản quản trị:** `ngocanh@gmail.com` (mật khẩu do nhà trường quản lý — nên đổi ngay lần đầu, xem mục 8).

---

## Mục lục
1. [Đăng nhập & giao diện chung](#1-đăng-nhập--giao-diện-chung)
2. [Hai loại tài khoản](#2-hai-loại-tài-khoản)
3. [Chuẩn bị đầu năm (Quản trị)](#3-chuẩn-bị-đầu-năm-quản-trị)
4. [Điểm danh hàng ngày (Giáo viên)](#4-điểm-danh-hàng-ngày-giáo-viên)
5. [Báo cáo chuyên cần](#5-báo-cáo-chuyên-cần)
6. [Thông báo cảnh báo](#6-thông-báo-cảnh-báo)
7. [Nhật ký & Thùng rác](#7-nhật-ký--thùng-rác)
8. [Cài đặt & đổi mật khẩu](#8-cài-đặt--đổi-mật-khẩu)
9. [Dùng trên điện thoại](#9-dùng-trên-điện-thoại)
10. [Câu hỏi thường gặp](#10-câu-hỏi-thường-gặp)

---

## 1. Đăng nhập & giao diện chung

1. Mở trình duyệt → vào **https://ngocanh.kairo.vn**.
2. Nhập **email** + **mật khẩu** nhà trường cấp → bấm **Đăng nhập**. Có thể tick **"Ghi nhớ đăng nhập"** để lần sau không phải nhập lại.
3. Sau khi đăng nhập:
   - **Máy tính:** menu bên trái (thu gọn được bằng nút ☰), thanh trên cùng có ô **tìm kiếm nhanh (Ctrl+K)**, **🔔 chuông thông báo**, nút đổi **giao diện sáng/tối**, và tên người dùng.
   - **Điện thoại:** thanh điều hướng dưới màn hình với nút **➕ Điểm danh** nổi ở giữa.

> **Mẹo:** bấm **Ctrl + K** (máy tính) để nhảy nhanh tới bất kỳ màn hình nào.

---

## 2. Hai loại tài khoản

| Vai trò | Nhìn thấy & làm được gì |
|---|---|
| **Quản trị** (BGH/quản lý) | Toàn trường: quản lý lớp, học sinh, giáo viên, phân công; điểm danh mọi lớp; mọi báo cáo; cài đặt; nhật ký; thùng rác |
| **Giáo viên** | Chỉ **điểm danh và xem những lớp mình được phân công**. Không thấy được các mục quản trị |

Hệ thống **chặn ở máy chủ**: giáo viên không được phân công một lớp thì tuyệt đối không điểm danh/xem lớp đó được (không chỉ ẩn nút).

---

## 3. Chuẩn bị đầu năm (Quản trị)

Làm lần lượt các bước sau (một lần cho mỗi năm học):

### Bước 1 — Cài đặt trường & Học kỳ
- Vào **Cài đặt** → nhập **tên trường**, **năm học**, **ngưỡng cảnh báo** (mặc định: vắng không phép ≥ 3 buổi/tháng thì cảnh báo).
- Vào **Học kỳ & Danh mục** → tạo **Học kỳ 1** và **Học kỳ 2** (chọn ngày bắt đầu/kết thúc, đánh dấu học kỳ đang áp dụng). Tại đây cũng chỉnh được **danh mục** phòng học, buổi/tiết, lý do vắng.

### Bước 2 — Tạo lớp
- Vào **Lớp học** → **Thêm lớp** → nhập tên lớp, khối, năm học, phòng, chọn **Giáo viên chủ nhiệm (GVCN)**.

### Bước 3 — Thêm học sinh
Có 2 cách:
- **Nhập từ Excel (nhanh, nhiều em):** vào **Nhập Excel** → tải **file mẫu** → điền → tải lên → **xem trước** (hệ thống báo dòng lỗi) → **Ghi dữ liệu**. Hệ thống tự khớp/tạo lớp theo mã lớp.
- **Thêm từng em:** vào **Học sinh** → **Thêm học sinh** → nhập họ tên, lớp, SĐT phụ huynh, ngày sinh, giới tính. Bấm vào ô **ảnh** để tải ảnh học sinh.

### Bước 4 — Tạo tài khoản giáo viên
- Vào **Giáo viên** → **Thêm giáo viên** → nhập họ tên, **email** (dùng để đăng nhập), môn dạy, chọn **vai trò** (Giáo viên hoặc Quản trị).
- **Để giáo viên đăng nhập được:** đặt **mật khẩu** ngay khi tạo, HOẶC để trống rồi bấm nút **"Đặt lại mật khẩu"** → hệ thống sinh **mật khẩu tạm** → sao chép, giao cho giáo viên (họ tự đổi sau).
- Cần **khóa** một tài khoản → mở form sửa, tắt trạng thái hoạt động.

### Bước 5 — Phân công giáo viên vào lớp
- Vào **Phân công** → **Thêm phân công** → chọn **Giáo viên** + **Lớp** + loại **Chủ nhiệm** hoặc **Bộ môn**.
- Đây là bước quyết định **giáo viên được điểm danh lớp nào**. Muốn bỏ → bấm **Gỡ**.

---

## 4. Điểm danh hàng ngày (Giáo viên)

1. Bấm **Điểm danh** (máy tính: menu trái · điện thoại: nút ➕ giữa thanh dưới).
2. Chọn **Lớp** → **Ngày** (mặc định hôm nay) → **Buổi** (Sáng/Chiều/Tiết… — chọn hoặc tự nhập).
3. Danh sách học sinh hiện ra, **mặc định tất cả là "Có mặt"**. Bạn chỉ cần **chạm vào em vắng/muộn** để đổi sang:
   - **Có mặt** · **Đi muộn** · **Vắng có phép** · **Vắng không phép** (ghi thêm lý do nếu cần).
   - Nút **"Tất cả có mặt"** để đặt lại nhanh cả lớp.
4. Xong bấm **Nộp buổi**. Muốn chốt cứng (không cho sửa nữa) thì **Khóa buổi**.
5. **Sửa lại buổi đã khóa:** bấm **Mở khóa** → nhập **lý do** → sửa → nộp/khóa lại. (Buổi đã khóa: chỉ Quản trị mở lại được.)

> Mỗi lớp điểm danh xong 1 buổi thường mất dưới **30 giây** vì chỉ phải chỉnh vài em vắng.

Xem lại lịch sử các buổi ở màn **Buổi điểm danh** (hiện ngày, lớp, sĩ số, số vắng, trạng thái).

---

## 5. Báo cáo chuyên cần

- **Tổng quan (Dashboard):** 4 ô số liệu **bấm được** — Lớp chưa điểm danh hôm nay · Học sinh vắng hôm nay · Buổi đã điểm danh · Học sinh cảnh báo chuyên cần — kèm biểu đồ tỷ lệ chuyên cần.
- **Báo cáo:** chọn **lớp** + **Học kỳ** (HK1/HK2/Cả năm) hoặc **khoảng ngày** → bảng tỷ lệ chuyên cần từng em (có mặt/muộn/vắng CP/vắng KP + %). Em **vượt ngưỡng** vắng không phép được **tô đỏ**.
- Bấm **Xuất Excel** để tải báo cáo theo bộ lọc đang xem.

---

## 6. Thông báo cảnh báo

- Khi giáo viên **nộp một buổi** mà có học sinh **vắng không phép vượt ngưỡng trong tháng**, hệ thống **tự gửi thông báo** cho Quản trị và giáo viên phụ trách lớp.
- Xem ở **🔔 chuông** góc trên bên phải: số thông báo chưa đọc, bấm để xem danh sách, "Đánh dấu đã đọc".

---

## 7. Nhật ký & Thùng rác

- **Nhật ký hoạt động** (Quản trị): xem ai đã làm gì, lúc nào (đăng nhập, điểm danh, sửa học sinh, khóa/mở buổi, đặt lại mật khẩu…). Lọc theo hành động/khoảng ngày. **Không có thao tác nào bị mất dấu.**
- **Thùng rác** (Quản trị): học sinh đã cho **nghỉ/chuyển trường** và **lớp đã lưu trữ** nằm ở đây — bấm **Khôi phục** để đưa trở lại. *Dữ liệu điểm danh không bao giờ bị xóa cứng.*

> **Lưu ý:** "Xóa học sinh" thực chất là **lưu trữ** (đánh dấu nghỉ), không mất lịch sử điểm danh cũ; muốn dùng lại thì khôi phục từ Thùng rác.

---

## 8. Cài đặt & đổi mật khẩu

- **Đổi mật khẩu của mình:** bấm **tên/avatar** góc trên → **Trang cá nhân / Đổi mật khẩu** → nhập mật khẩu cũ + mật khẩu mới (**tối thiểu 8 ký tự**).
- **Đổi ảnh đại diện:** bấm vào ô ảnh (ở màn Học sinh hoặc Giáo viên) → chọn ảnh (≤ 5MB).
- **Giao diện sáng/tối:** nút mặt trời/mặt trăng trên thanh trên.
- **Cài đặt trường** (Quản trị): tên trường, năm học, ngưỡng cảnh báo, danh mục.

> **Bảo mật:** mật khẩu tối thiểu 8 ký tự; nên đổi mật khẩu quản trị mặc định ngay sau khi nhận bàn giao. Thông tin học sinh là dữ liệu cá nhân được pháp luật bảo vệ — chỉ cấp tài khoản cho người có trách nhiệm.

---

## 9. Dùng trên điện thoại

- Mở **https://ngocanh.kairo.vn** trên điện thoại → trình duyệt gợi ý **"Cài đặt ứng dụng"** (Thêm vào màn hình chính) để dùng như app.
- Thanh dưới: **Tổng quan · Lớp học · ➕ Điểm danh · Học sinh · Cài đặt**. Nút **Danh sách** (lưới) mở nhanh các màn còn lại (Báo cáo, Buổi, Giáo viên, Phân công, Nhập Excel, Nhật ký, Thùng rác).
- Nút **➕ Điểm danh** ở giữa là lối vào nhanh nhất cho giáo viên.

---

## 10. Câu hỏi thường gặp

**Giáo viên không đăng nhập được?**
→ Tài khoản chưa có mật khẩu. Quản trị vào **Giáo viên** → chọn GV → **Đặt lại mật khẩu** → giao mật khẩu tạm cho họ.

**Quên mật khẩu?**
→ Liên hệ Quản trị nhà trường đặt lại (không có luồng gửi email tự động).

**Giáo viên báo "Bạn không phụ trách lớp này"?**
→ Chưa được **Phân công** vào lớp đó. Quản trị vào **Phân công** thêm giáo viên vào lớp.

**Điểm danh nhầm rồi đã khóa buổi?**
→ Quản trị vào buổi đó → **Mở khóa** (nhập lý do) → giáo viên sửa lại → nộp/khóa lại.

**Học sinh chuyển lớp?**
→ Màn **Học sinh** → chọn em → **Chuyển lớp** (giữ nguyên lịch sử điểm danh cũ).

**Số liệu chuyên cần lấy ở đâu?**
→ **Tổng quan** (nhanh) và **Báo cáo** (chi tiết theo lớp/học kỳ, xuất Excel).

---

*Phần mềm Điểm Danh — phiên bản 0.3.0. Mọi thao tác đều được ghi Nhật ký; dữ liệu học sinh và điểm danh không bị xóa cứng.*
