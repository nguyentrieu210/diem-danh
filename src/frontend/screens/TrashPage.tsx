import { useState } from "react";
import { toast } from "sonner";
import { Trash2, RotateCcw } from "lucide-react";

import { api, errorMessage } from "@/lib/apiClient";
import { useAppState, useInvalidateState } from "@/hooks/useAppState";
import { useAuthStore, isAdmin } from "@/stores/auth";
import type { ClassRecord, Student } from "@/lib/types";
import { LEARNING_LABELS, LEARNING_TONE } from "@/shared/format";

import { PageHeader } from "@/components/kit/PageHeader";
import { StateBlock, type ViewState } from "@/components/kit/StateBlock";
import { DataView, type DataColumn } from "@/components/kit/DataView";
import { StatusPill } from "@/components/kit/StatusPill";
import { ConfirmDialog } from "@/components/kit/ConfirmDialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";

type RestoreTarget = { kind: "student" | "class"; id: string; name: string };

export default function TrashPage() {
  const { data, isLoading, isError, refetch } = useAppState();
  const invalidate = useInvalidateState();
  const user = useAuthStore((s) => s.user);
  const admin = isAdmin(user);

  const [target, setTarget] = useState<RestoreTarget | null>(null);
  const [restoring, setRestoring] = useState(false);

  if (!admin) {
    return (
      <div>
        <PageHeader title="Thùng rác" subtitle="Khôi phục học sinh nghỉ/chuyển và lớp đã lưu trữ." icon={<Trash2 />} />
        <StateBlock state="permission-denied" />
      </div>
    );
  }

  const archivedStudents = (data?.students ?? []).filter((s) => s.learningStatus !== "dang_hoc");
  const archivedClasses = (data?.classes ?? []).filter((c) => c.status === "archived");

  const classNameOf = (id: string): string => data?.classes.find((c) => c.id === id)?.name ?? "—";

  const listState = (empty: boolean): ViewState =>
    isLoading ? "loading" : isError ? "error" : !data ? "loading" : empty ? "empty-new" : "success";

  async function handleRestore() {
    if (!target) return;
    setRestoring(true);
    try {
      if (target.kind === "student") {
        await api.put(`/students/${target.id}`, { learningStatus: "dang_hoc" });
        toast.success("Đã khôi phục học sinh.");
      } else {
        await api.put(`/classes/${target.id}`, { status: "active" });
        toast.success("Đã khôi phục lớp.");
      }
      setTarget(null);
      await invalidate();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setRestoring(false);
    }
  }

  const studentColumns: DataColumn<Student>[] = [
    { key: "code", header: "Mã", className: "tabular-nums", cell: (s) => s.code },
    { key: "name", header: "Tên", cell: (s) => <span className="font-medium">{s.name}</span> },
    { key: "class", header: "Lớp", cell: (s) => classNameOf(s.classId) },
    {
      key: "status",
      header: "Trạng thái",
      cell: (s) => <StatusPill label={LEARNING_LABELS[s.learningStatus]} tone={LEARNING_TONE[s.learningStatus]} />,
    },
  ];

  const classColumns: DataColumn<ClassRecord>[] = [
    { key: "code", header: "Mã", className: "tabular-nums", cell: (c) => c.code },
    { key: "name", header: "Tên", cell: (c) => <span className="font-medium">{c.name}</span> },
    { key: "grade", header: "Khối", cell: (c) => `Khối ${c.grade}` },
  ];

  return (
    <div>
      <PageHeader
        title="Thùng rác"
        subtitle="Khôi phục học sinh nghỉ/chuyển và lớp đã lưu trữ."
        icon={<Trash2 />}
      />

      <Tabs defaultValue="students">
        <TabsList>
          <TabsTrigger value="students">Học sinh lưu trữ</TabsTrigger>
          <TabsTrigger value="classes">Lớp lưu trữ</TabsTrigger>
        </TabsList>

        <TabsContent value="students">
          <StateBlock
            state={listState(archivedStudents.length === 0)}
            onRetry={refetch}
            emptyTitle="Không có học sinh lưu trữ"
            emptyDescription="Học sinh nghỉ học hoặc chuyển trường sẽ xuất hiện ở đây."
            loadingVariant="table"
          >
            <DataView<Student>
              rows={archivedStudents}
              getId={(s) => s.id}
              columns={studentColumns}
              cardTitle={(s) => s.name}
              cardSubtitle={(s) => s.code}
              rowActions={(s) => (
                <Button
                  variant="ghost"
                  size="sm"
                  className="gap-1"
                  onClick={() => setTarget({ kind: "student", id: s.id, name: s.name })}
                >
                  <RotateCcw className="size-4" /> Khôi phục
                </Button>
              )}
            />
          </StateBlock>
        </TabsContent>

        <TabsContent value="classes">
          <StateBlock
            state={listState(archivedClasses.length === 0)}
            onRetry={refetch}
            emptyTitle="Không có lớp lưu trữ"
            emptyDescription="Lớp đã lưu trữ sẽ xuất hiện ở đây."
            loadingVariant="table"
          >
            <DataView<ClassRecord>
              rows={archivedClasses}
              getId={(c) => c.id}
              columns={classColumns}
              cardTitle={(c) => c.name}
              cardSubtitle={(c) => c.code}
              rowActions={(c) => (
                <Button
                  variant="ghost"
                  size="sm"
                  className="gap-1"
                  onClick={() => setTarget({ kind: "class", id: c.id, name: c.name })}
                >
                  <RotateCcw className="size-4" /> Khôi phục
                </Button>
              )}
            />
          </StateBlock>
        </TabsContent>
      </Tabs>

      <ConfirmDialog
        open={!!target}
        onOpenChange={(v) => {
          if (!v) setTarget(null);
        }}
        title="Khôi phục?"
        description={target ? `Đưa "${target.name}" trở lại danh sách đang hoạt động?` : undefined}
        confirmLabel="Khôi phục"
        loading={restoring}
        onConfirm={handleRestore}
      />
    </div>
  );
}
