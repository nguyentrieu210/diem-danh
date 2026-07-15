import { useRef, useState, type ChangeEvent } from "react";
import * as XLSX from "xlsx";
import { AlertCircle, Download, FileSpreadsheet, History, Loader2, Upload, X } from "lucide-react";
import { api, errorMessage } from "@/lib/apiClient";
import { useAppState, useInvalidateState } from "@/hooks/useAppState";
import { useAuthStore, isAdmin } from "@/stores/auth";
import { deburr, formatDateVN } from "@/shared/format";
import { toast } from "sonner";
import { PageHeader } from "@/components/kit/PageHeader";
import { StateBlock } from "@/components/kit/StateBlock";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";

/* ===========================================================================
 * Kiểu dữ liệu dòng nhập
 * ========================================================================= */

type ImportRow = {
  code?: string;
  name: string;
  classCode?: string;
  className?: string;
  guardian?: string;
  birthday?: string;
  gender?: string;
};

type ImportResult = {
  id: string;
  total: number;
  imported: number;
  skipped: number;
  errors?: string[];
};

const TEMPLATE_HEADERS = ["code", "name", "classCode", "className", "guardian", "birthday", "gender"] as const;
const PREVIEW_LIMIT = 50;

/** Chuẩn hóa tên cột (chấp nhận tiêu đề tiếng Anh + tiếng Việt, không dấu). */
function normalizeKey(raw: string): keyof ImportRow | null {
  const s = deburr(String(raw)).toLowerCase().replace(/\s+/g, " ").trim();
  if (["code", "ma", "ma hs", "ma hoc sinh", "mahs"].includes(s)) return "code";
  if (["name", "ho ten", "hoten", "ten", "ho va ten", "ten hoc sinh"].includes(s)) return "name";
  if (["classcode", "ma lop", "malop"].includes(s)) return "classCode";
  if (["classname", "lop", "ten lop"].includes(s)) return "className";
  if (["guardian", "phu huynh", "sdt ph", "sdt phu huynh", "nguoi giam ho", "so dien thoai"].includes(s)) return "guardian";
  if (["birthday", "ngay sinh", "ngaysinh", "dob"].includes(s)) return "birthday";
  if (["gender", "gioi tinh", "gioitinh"].includes(s)) return "gender";
  return null;
}

export default function ImportPage() {
  const { data, isLoading, isError, refetch } = useAppState();
  const invalidate = useInvalidateState();
  const user = useAuthStore((s) => s.user);
  const admin = isAdmin(user);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [fileName, setFileName] = useState("");
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  if (!admin) {
    return (
      <div className="space-y-5">
        <PageHeader title="Nhập học sinh từ Excel" subtitle="Nhập danh sách học sinh hàng loạt." icon={<FileSpreadsheet />} />
        <StateBlock state="permission-denied" />
      </div>
    );
  }

  function downloadTemplate() {
    try {
      const sample = ["HS001", "Nguyễn Văn An", "10A1", "Lớp 10A1", "0900000000", "2008-09-01", "Nam"];
      const ws = XLSX.utils.aoa_to_sheet([[...TEMPLATE_HEADERS], sample]);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "HocSinh");
      XLSX.writeFile(wb, "mau-nhap-hoc-sinh.xlsx");
    } catch {
      toast.error("Không tạo được tệp mẫu. Vui lòng thử lại.");
    }
  }

  async function onFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrors([]);
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array" });
      const sheetName = wb.SheetNames[0];
      const sheet = sheetName ? wb.Sheets[sheetName] : undefined;
      if (!sheet) throw new Error("empty");
      const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "" });

      const parsed: ImportRow[] = [];
      for (const rawRow of json) {
        const mapped: Partial<Record<keyof ImportRow, string>> = {};
        for (const [k, v] of Object.entries(rawRow)) {
          const key = normalizeKey(k);
          if (key) mapped[key] = String(v ?? "").trim();
        }
        const name = mapped.name ?? "";
        if (!name) continue; // bỏ dòng thiếu họ tên
        parsed.push({
          code: mapped.code || undefined,
          name,
          classCode: mapped.classCode || undefined,
          className: mapped.className || undefined,
          guardian: mapped.guardian || undefined,
          birthday: mapped.birthday || undefined,
          gender: mapped.gender || undefined,
        });
      }

      setFileName(file.name);
      setRows(parsed);
      if (parsed.length === 0) {
        toast.error("Không tìm thấy dòng hợp lệ. Cần cột 'name' (Họ tên).");
      } else {
        toast.success(`Đã đọc ${parsed.length} dòng hợp lệ.`);
      }
    } catch {
      toast.error("Không đọc được tệp Excel. Kiểm tra định dạng .xlsx/.xls.");
    } finally {
      e.target.value = ""; // cho phép chọn lại cùng tệp
    }
  }

  function clearPreview() {
    setRows([]);
    setFileName("");
    setErrors([]);
  }

  async function submitImport() {
    if (rows.length === 0) return;
    setSaving(true);
    try {
      const res = await api.post<ImportResult>("/import/students", { fileName: fileName || "import.xlsx", rows });
      toast.success(`Đã nhập ${res.imported}, bỏ qua ${res.skipped}`);
      setErrors(res.errors ?? []);
      await invalidate();
      setRows([]);
      setFileName("");
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  const imports = data?.imports ?? [];
  const preview = rows.slice(0, PREVIEW_LIMIT);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Nhập học sinh từ Excel"
        subtitle="Tải mẫu, điền danh sách rồi nhập hàng loạt vào hệ thống."
        icon={<FileSpreadsheet />}
        actions={
          <Button variant="outline" onClick={downloadTemplate}>
            <Download className="size-4" /> Tải mẫu
          </Button>
        }
      />

      {/* 1 + 2) Chọn tệp + xem trước */}
      <Card>
        <CardHeader>
          <CardTitle>Chọn tệp Excel</CardTitle>
          <CardDescription>
            Cột: <code>code</code>, <code>name</code>, <code>classCode</code>, <code>className</code>,{" "}
            <code>guardian</code>, <code>birthday</code>, <code>gender</code>.{" "}
            <strong>name</strong> bắt buộc; dùng <strong>classCode</strong> hoặc <strong>className</strong> để xếp lớp;{" "}
            <strong>birthday</strong> định dạng yyyy-mm-dd; <strong>gender</strong> là Nam/Nữ/Khác.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls"
            onChange={onFileChange}
            className="hidden"
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" onClick={() => fileInputRef.current?.click()}>
              <Upload className="size-4" /> Chọn tệp Excel
            </Button>
            {fileName && (
              <span className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
                <FileSpreadsheet className="size-4" /> {fileName}
                <button
                  type="button"
                  onClick={clearPreview}
                  className="grid size-4 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-danger/10 hover:text-danger"
                  aria-label="Bỏ tệp đã chọn"
                >
                  <X className="size-3" />
                </button>
              </span>
            )}
          </div>

          {rows.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-sm text-muted-foreground">
                  Xem trước {preview.length}/{rows.length} dòng hợp lệ.
                </p>
                <Button onClick={submitImport} disabled={saving || rows.length === 0}>
                  {saving ? (
                    <>
                      <Loader2 className="size-4 animate-spin" /> Đang ghi…
                    </>
                  ) : (
                    <>
                      <Upload className="size-4" /> Ghi dữ liệu ({rows.length})
                    </>
                  )}
                </Button>
              </div>
              <div className="overflow-x-auto rounded-lg border border-border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Mã</TableHead>
                      <TableHead>Họ tên</TableHead>
                      <TableHead>Mã lớp</TableHead>
                      <TableHead>Lớp</TableHead>
                      <TableHead>Phụ huynh</TableHead>
                      <TableHead>Ngày sinh</TableHead>
                      <TableHead>Giới tính</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {preview.map((r, i) => (
                      <TableRow key={i}>
                        <TableCell>{r.code ?? "—"}</TableCell>
                        <TableCell className="font-medium">{r.name}</TableCell>
                        <TableCell>{r.classCode ?? "—"}</TableCell>
                        <TableCell>{r.className ?? "—"}</TableCell>
                        <TableCell>{r.guardian ?? "—"}</TableCell>
                        <TableCell>{r.birthday ?? "—"}</TableCell>
                        <TableCell>{r.gender ?? "—"}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>
          )}

          {errors.length > 0 && (
            <div className="space-y-1.5 rounded-lg border border-danger/30 bg-danger/5 p-3">
              <p className="flex items-center gap-1.5 text-sm font-medium text-danger">
                <AlertCircle className="size-4" /> {errors.length} dòng có lỗi khi nhập
              </p>
              <ul className="list-inside list-disc space-y-0.5 text-sm text-muted-foreground">
                {errors.map((msg, i) => (
                  <li key={i}>{msg}</li>
                ))}
              </ul>
            </div>
          )}
        </CardContent>
      </Card>

      {/* 4) Lịch sử nhập */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <History className="size-4" /> Lịch sử nhập
          </CardTitle>
          <CardDescription>Các lần nhập gần đây.</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <StateBlock
            state={isLoading ? "loading" : isError ? "error" : imports.length === 0 ? "empty-new" : "success"}
            onRetry={refetch}
            loadingVariant="table"
            emptyTitle="Chưa có lần nhập nào"
            emptyDescription="Lịch sử sẽ hiển thị sau khi bạn ghi dữ liệu lần đầu."
            className="p-6"
          >
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Tên file</TableHead>
                  <TableHead className="text-right">Tổng</TableHead>
                  <TableHead className="text-right">Đã nhập</TableHead>
                  <TableHead className="text-right">Bỏ qua</TableHead>
                  <TableHead>Thời gian</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {imports.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="font-medium">{r.fileName}</TableCell>
                    <TableCell className="text-right tabular-nums">{r.total}</TableCell>
                    <TableCell className="text-right tabular-nums text-success">{r.imported}</TableCell>
                    <TableCell className="text-right tabular-nums text-muted-foreground">{r.skipped}</TableCell>
                    <TableCell>{formatDateVN(r.createdAt)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </StateBlock>
        </CardContent>
      </Card>
    </div>
  );
}
