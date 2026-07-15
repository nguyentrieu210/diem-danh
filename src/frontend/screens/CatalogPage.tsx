import { useEffect, useState } from "react";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { CalendarRange, Loader2, Pencil, Plus, Save, Trash2, X } from "lucide-react";
import { api, errorMessage } from "@/lib/apiClient";
import { useAppState, useInvalidateState } from "@/hooks/useAppState";
import { useAuthStore, isAdmin } from "@/stores/auth";
import { formatDateVN, TERM_LABELS } from "@/shared/format";
import { toast } from "sonner";
import type { Term } from "@/lib/types";
import { PageHeader } from "@/components/kit/PageHeader";
import { StateBlock } from "@/components/kit/StateBlock";
import { StatusPill } from "@/components/kit/StatusPill";
import { FormDrawer, FormGrid, Field } from "@/components/kit/FormDrawer";
import { ConfirmDialog } from "@/components/kit/ConfirmDialog";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

/* ===========================================================================
 * Học kỳ — form (react-hook-form + zod)
 * ========================================================================= */

const termSchema = z.object({
  schoolYear: z.string().regex(/^\d{4}-\d{4}$/, "Định dạng năm học: 2024-2025."),
  name: z.enum(["HK1", "HK2"]),
  startDate: z.string().min(1, "Chọn ngày bắt đầu."),
  endDate: z.string().min(1, "Chọn ngày kết thúc."),
  isCurrent: z.boolean(),
});
type TermFormValues = z.infer<typeof termSchema>;

function TermFormDrawer({
  open,
  onOpenChange,
  editing,
  defaultSchoolYear,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  editing: Term | null;
  defaultSchoolYear: string;
  onSaved: () => Promise<unknown> | void;
}) {
  const [submitting, setSubmitting] = useState(false);
  const form = useForm<TermFormValues>({
    resolver: zodResolver(termSchema),
    defaultValues: { schoolYear: defaultSchoolYear, name: "HK1", startDate: "", endDate: "", isCurrent: false },
  });

  useEffect(() => {
    if (!open) return;
    if (editing) {
      form.reset({
        schoolYear: editing.schoolYear,
        name: editing.name,
        startDate: editing.startDate?.slice(0, 10) ?? "",
        endDate: editing.endDate?.slice(0, 10) ?? "",
        isCurrent: editing.isCurrent,
      });
    } else {
      form.reset({ schoolYear: defaultSchoolYear, name: "HK1", startDate: "", endDate: "", isCurrent: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editing, defaultSchoolYear]);

  const submit = form.handleSubmit(async (values) => {
    setSubmitting(true);
    try {
      if (editing) await api.put(`/terms/${editing.id}`, values);
      else await api.post("/terms", values);
      toast.success(editing ? "Đã cập nhật học kỳ." : "Đã thêm học kỳ.");
      await onSaved();
      onOpenChange(false);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSubmitting(false);
    }
  });

  const errors = form.formState.errors;

  return (
    <FormDrawer
      open={open}
      onOpenChange={onOpenChange}
      title={editing ? "Sửa học kỳ" : "Thêm học kỳ"}
      description="Học kỳ dùng để gom buổi điểm danh theo mốc thời gian."
      onSubmit={submit}
      submitting={submitting}
      submitLabel={editing ? "Cập nhật" : "Thêm học kỳ"}
    >
      <FormGrid>
        <Field label="Năm học" htmlFor="schoolYear" required error={errors.schoolYear?.message} hint="VD: 2024-2025">
          <Input id="schoolYear" placeholder="2024-2025" {...form.register("schoolYear")} />
        </Field>
        <Field label="Kỳ" required error={errors.name?.message}>
          <Controller
            control={form.control}
            name="name"
            render={({ field }) => (
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger>
                  <SelectValue placeholder="Chọn kỳ" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="HK1">{TERM_LABELS.HK1}</SelectItem>
                  <SelectItem value="HK2">{TERM_LABELS.HK2}</SelectItem>
                </SelectContent>
              </Select>
            )}
          />
        </Field>
        <Field label="Từ ngày" htmlFor="startDate" required error={errors.startDate?.message}>
          <Input id="startDate" type="date" {...form.register("startDate")} />
        </Field>
        <Field label="Đến ngày" htmlFor="endDate" required error={errors.endDate?.message}>
          <Input id="endDate" type="date" {...form.register("endDate")} />
        </Field>
        <Field label="Áp dụng" full>
          <Controller
            control={form.control}
            name="isCurrent"
            render={({ field }) => (
              <label className="flex items-center gap-2.5 text-sm">
                <Switch checked={field.value} onCheckedChange={field.onChange} />
                Đặt làm học kỳ hiện hành
              </label>
            )}
          />
        </Field>
      </FormGrid>
    </FormDrawer>
  );
}

/* ===========================================================================
 * Danh mục — trình soạn danh sách chuỗi inline (chip + thêm/xóa)
 * ========================================================================= */

function ListEditor({
  label,
  items,
  onChange,
  disabled,
}: {
  label: string;
  items: string[];
  onChange: (next: string[]) => void;
  disabled?: boolean;
}) {
  const [draft, setDraft] = useState("");

  function add() {
    const v = draft.trim();
    if (!v) return;
    if (items.includes(v)) {
      setDraft("");
      return;
    }
    onChange([...items, v]);
    setDraft("");
  }

  function remove(index: number) {
    onChange(items.filter((_, i) => i !== index));
  }

  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      <div className="flex flex-wrap gap-1.5">
        {items.length === 0 && <span className="text-sm text-muted-foreground">Chưa có mục nào.</span>}
        {items.map((it, i) => (
          <span
            key={`${it}-${i}`}
            className="inline-flex items-center gap-1 rounded-full border border-border bg-muted/50 py-0.5 pl-2.5 pr-1 text-sm"
          >
            {it}
            {!disabled && (
              <button
                type="button"
                onClick={() => remove(i)}
                className="grid size-4 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-danger/10 hover:text-danger"
                aria-label={`Xóa ${it}`}
              >
                <X className="size-3" />
              </button>
            )}
          </span>
        ))}
      </div>
      {!disabled && (
        <div className="flex gap-2">
          <Input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                add();
              }
            }}
            placeholder={`Thêm ${label.toLowerCase()}…`}
          />
          <Button type="button" variant="outline" onClick={add}>
            <Plus className="size-4" /> Thêm
          </Button>
        </div>
      )}
    </div>
  );
}

/* ===========================================================================
 * Trang
 * ========================================================================= */

export default function CatalogPage() {
  const { data, isLoading, isError, refetch } = useAppState();
  const invalidate = useInvalidateState();
  const user = useAuthStore((s) => s.user);
  const admin = isAdmin(user);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<Term | null>(null);
  const [deleting, setDeleting] = useState<Term | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  const [rooms, setRooms] = useState<string[]>([]);
  const [shifts, setShifts] = useState<string[]>([]);
  const [reasons, setReasons] = useState<string[]>([]);
  const [savingCatalog, setSavingCatalog] = useState(false);

  useEffect(() => {
    if (data?.settings) {
      setRooms(data.settings.rooms ?? []);
      setShifts(data.settings.shifts ?? []);
      setReasons(data.settings.absenceReasons ?? []);
    }
  }, [data?.settings]);

  if (!admin) {
    return (
      <div className="space-y-5">
        <PageHeader
          title="Học kỳ & danh mục"
          subtitle="Quản lý học kỳ và danh mục dùng chung."
          icon={<CalendarRange />}
        />
        <StateBlock state="permission-denied" />
      </div>
    );
  }

  async function confirmDelete() {
    if (!deleting) return;
    setDeletingBusy(true);
    try {
      await api.del(`/terms/${deleting.id}`);
      toast.success("Đã xóa học kỳ.");
      await invalidate();
      setDeleting(null);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setDeletingBusy(false);
    }
  }

  async function saveCatalog() {
    setSavingCatalog(true);
    try {
      await api.put("/settings", { rooms, shifts, absenceReasons: reasons });
      toast.success("Đã lưu danh mục.");
      await invalidate();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSavingCatalog(false);
    }
  }

  const terms = data?.terms ?? [];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Học kỳ & danh mục"
        subtitle="Quản lý học kỳ và danh mục dùng chung (phòng học, ca/buổi, lý do vắng)."
        icon={<CalendarRange />}
        actions={
          <Button
            onClick={() => {
              setEditing(null);
              setDrawerOpen(true);
            }}
          >
            <Plus className="size-4" /> Thêm học kỳ
          </Button>
        }
      />

      <StateBlock
        state={isLoading ? "loading" : isError ? "error" : "success"}
        onRetry={refetch}
        loadingVariant="table"
      >
        <Tabs defaultValue="terms" className="space-y-4">
          <TabsList>
            <TabsTrigger value="terms">Học kỳ</TabsTrigger>
            <TabsTrigger value="catalog">Danh mục</TabsTrigger>
          </TabsList>

          {/* --- HỌC KỲ --- */}
          <TabsContent value="terms">
            <Card>
              <CardContent className="p-0">
                {terms.length === 0 ? (
                  <div className="p-6">
                    <StateBlock
                      state="empty-new"
                      emptyTitle="Chưa có học kỳ"
                      emptyDescription="Thêm học kỳ đầu tiên để bắt đầu gom buổi điểm danh."
                      onCreate={() => {
                        setEditing(null);
                        setDrawerOpen(true);
                      }}
                      createLabel="Thêm học kỳ"
                      createIcon={<Plus />}
                    />
                  </div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Năm học</TableHead>
                        <TableHead>Kỳ</TableHead>
                        <TableHead>Từ ngày</TableHead>
                        <TableHead>Đến ngày</TableHead>
                        <TableHead>Áp dụng</TableHead>
                        <TableHead className="text-right">Thao tác</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {terms.map((t) => (
                        <TableRow key={t.id}>
                          <TableCell className="font-medium">{t.schoolYear}</TableCell>
                          <TableCell>{TERM_LABELS[t.name]}</TableCell>
                          <TableCell>{formatDateVN(t.startDate)}</TableCell>
                          <TableCell>{formatDateVN(t.endDate)}</TableCell>
                          <TableCell>
                            {t.isCurrent ? (
                              <StatusPill label="Đang áp dụng" tone="bg-success/12 text-success" />
                            ) : (
                              <span className="text-muted-foreground">—</span>
                            )}
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex justify-end gap-1">
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => {
                                  setEditing(t);
                                  setDrawerOpen(true);
                                }}
                              >
                                <Pencil className="size-4" /> Sửa
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="text-danger hover:text-danger"
                                onClick={() => setDeleting(t)}
                              >
                                <Trash2 className="size-4" /> Xóa
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* --- DANH MỤC --- */}
          <TabsContent value="catalog">
            <Card>
              <CardHeader>
                <CardTitle>Danh mục dùng chung</CardTitle>
                <CardDescription>
                  Các mục dưới đây xuất hiện trong bộ chọn khi tạo lớp, buổi điểm danh và ghi lý do vắng.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <ListEditor label="Phòng học" items={rooms} onChange={setRooms} />
                <Separator />
                <ListEditor label="Ca/Buổi" items={shifts} onChange={setShifts} />
                <Separator />
                <ListEditor label="Lý do vắng" items={reasons} onChange={setReasons} />
              </CardContent>
              <CardFooter className="justify-end">
                <Button onClick={saveCatalog} disabled={savingCatalog}>
                  {savingCatalog ? (
                    <>
                      <Loader2 className="size-4 animate-spin" /> Đang lưu…
                    </>
                  ) : (
                    <>
                      <Save className="size-4" /> Lưu danh mục
                    </>
                  )}
                </Button>
              </CardFooter>
            </Card>
          </TabsContent>
        </Tabs>
      </StateBlock>

      <TermFormDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        editing={editing}
        defaultSchoolYear={data?.settings.schoolYear ?? ""}
        onSaved={invalidate}
      />

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(v) => !v && setDeleting(null)}
        title="Xóa học kỳ?"
        description={
          deleting
            ? `Xóa ${TERM_LABELS[deleting.name]} năm học ${deleting.schoolYear}? Thao tác không thể hoàn tác.`
            : ""
        }
        confirmLabel="Xóa học kỳ"
        destructive
        loading={deletingBusy}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
