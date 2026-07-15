import { useState, type ReactNode } from "react";
import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
  type RowSelectionState,
} from "@tanstack/react-table";
import { X, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { useIsMobile } from "@/hooks/useIsMobile";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";

export type DataColumn<T> = {
  key: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  className?: string;
  headerClassName?: string;
  /** Nhãn khi render card mobile (mặc định dùng header nếu là chuỗi). */
  cardLabel?: string;
  /** Ẩn cột này trong card mobile. */
  hideOnCard?: boolean;
};

export type DataAvatar = { src?: string; fallback: string; onClick?: () => void; tone?: string };

export type DataViewProps<T> = {
  rows: T[];
  getId: (row: T) => string;
  columns: DataColumn<T>[];
  /** Ảnh/avatar cột 2 (khi entity là người). */
  avatar?: (row: T) => DataAvatar;
  /** Node ảnh tùy biến cột 2 (vd ImageCell bấm-đổi-ảnh). Ưu tiên hơn `avatar`. */
  avatarNode?: (row: T) => ReactNode;
  /** Cột STT (mặc định có). */
  stt?: boolean;
  /** Ô tìm kiếm (controlled bởi cha; cha tự lọc rows). */
  search?: string;
  onSearchChange?: (v: string) => void;
  searchPlaceholder?: string;
  /** Bộ lọc (Select…) cạnh ô tìm. */
  filters?: ReactNode;
  /** Nút bên phải toolbar (Thêm/Xuất/Nhập…). */
  actions?: ReactNode;
  /** Cho phép chọn nhiều + thanh hành động hàng loạt. */
  selectable?: boolean;
  bulkActions?: (ids: string[], clear: () => void) => ReactNode;
  /** Menu ⋯ trên từng dòng. */
  rowActions?: (row: T) => ReactNode;
  /** Tiêu đề card mobile (mặc định = cell của cột đầu). */
  cardTitle?: (row: T) => ReactNode;
  cardSubtitle?: (row: T) => ReactNode;
  onRowClick?: (row: T) => void;
};

export function DataView<T>({
  rows,
  getId,
  columns,
  avatar,
  avatarNode,
  stt = true,
  search,
  onSearchChange,
  searchPlaceholder = "Tìm kiếm…",
  filters,
  actions,
  selectable = false,
  bulkActions,
  rowActions,
  cardTitle,
  cardSubtitle,
  onRowClick,
}: DataViewProps<T>) {
  const isMobile = useIsMobile();
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  const selectedIds = Object.keys(rowSelection).filter((k) => rowSelection[k]);
  const clearSelection = () => setRowSelection({});

  const tableColumns: ColumnDef<T>[] = [];
  if (selectable) {
    tableColumns.push({
      id: "__select",
      header: ({ table }) => (
        <Checkbox
          aria-label="Chọn tất cả"
          checked={table.getIsAllRowsSelected() ? true : table.getIsSomeRowsSelected() ? "indeterminate" : false}
          onCheckedChange={(v) => table.toggleAllRowsSelected(!!v)}
        />
      ),
      cell: ({ row }) => (
        <Checkbox
          aria-label="Chọn dòng"
          checked={row.getIsSelected()}
          onClick={(e) => e.stopPropagation()}
          onCheckedChange={(v) => row.toggleSelected(!!v)}
        />
      ),
    });
  }
  if (stt) {
    tableColumns.push({
      id: "__stt",
      header: () => <span className="text-muted-foreground">STT</span>,
      cell: ({ row }) => <span className="tabular-nums text-muted-foreground">{row.index + 1}</span>,
    });
  }
  if (avatarNode) {
    tableColumns.push({
      id: "__avatar",
      header: () => null,
      cell: ({ row }) => <div onClick={(e) => e.stopPropagation()}>{avatarNode(row.original)}</div>,
    });
  } else if (avatar) {
    tableColumns.push({
      id: "__avatar",
      header: () => null,
      cell: ({ row }) => <AvatarCell a={avatar(row.original)} />,
    });
  }
  for (const col of columns) {
    tableColumns.push({
      id: col.key,
      header: () => <span className={cn(col.headerClassName)}>{col.header}</span>,
      cell: ({ row }) => <span className={cn(col.className)}>{col.cell(row.original)}</span>,
    });
  }
  if (rowActions) {
    tableColumns.push({
      id: "__actions",
      header: () => null,
      cell: ({ row }) => (
        <div className="flex justify-end" onClick={(e) => e.stopPropagation()}>
          {rowActions(row.original)}
        </div>
      ),
    });
  }

  const table = useReactTable({
    data: rows,
    columns: tableColumns,
    getCoreRowModel: getCoreRowModel(),
    getRowId: getId,
    enableRowSelection: selectable,
    state: { rowSelection },
    onRowSelectionChange: setRowSelection,
  });

  const toolbar = (onSearchChange || filters || actions) && (
    <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center">
      {onSearchChange && (
        <div className="relative w-full sm:max-w-xs">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={search ?? ""} onChange={(e) => onSearchChange(e.target.value)} placeholder={searchPlaceholder} className="pl-8" />
        </div>
      )}
      {filters}
      <div className="flex-1" />
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );

  const bulkBar = selectable && bulkActions && selectedIds.length > 0 && (
    <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border border-primary/30 bg-primary/5 px-3 py-2">
      <span className="text-sm font-medium">Đã chọn {selectedIds.length}</span>
      <Button variant="ghost" size="sm" onClick={clearSelection} className="h-7 gap-1 px-2 text-muted-foreground">
        <X className="size-3.5" /> Bỏ chọn
      </Button>
      <div className="flex-1" />
      <div className="flex flex-wrap items-center gap-2">{bulkActions(selectedIds, clearSelection)}</div>
    </div>
  );

  // ---- Mobile: card list ----
  if (isMobile) {
    const cardCols = columns.filter((c) => !c.hideOnCard);
    return (
      <div>
        {toolbar}
        {bulkBar}
        <div className="space-y-2">
          {table.getRowModel().rows.map((row) => {
            const r = row.original;
            return (
              <div
                key={row.id}
                className={cn("rounded-xl border border-border bg-card p-3", onRowClick && "cursor-pointer active:bg-accent/40")}
                onClick={onRowClick ? () => onRowClick(r) : undefined}
              >
                <div className="flex items-start gap-2.5">
                  {selectable && (
                    <Checkbox
                      className="mt-0.5"
                      checked={row.getIsSelected()}
                      onClick={(e) => e.stopPropagation()}
                      onCheckedChange={(v) => row.toggleSelected(!!v)}
                      aria-label="Chọn dòng"
                    />
                  )}
                  {avatarNode ? <div onClick={(e) => e.stopPropagation()}>{avatarNode(r)}</div> : avatar ? <AvatarCell a={avatar(r)} /> : null}
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{cardTitle ? cardTitle(r) : columns[0]?.cell(r)}</div>
                    {cardSubtitle && <div className="truncate text-xs text-muted-foreground">{cardSubtitle(r)}</div>}
                  </div>
                  {rowActions && <div onClick={(e) => e.stopPropagation()}>{rowActions(r)}</div>}
                </div>
                <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5 text-sm">
                  {cardCols.slice(cardTitle ? 0 : 1).map((c) => (
                    <div key={c.key} className="min-w-0">
                      <div className="text-[11px] uppercase tracking-wide text-muted-foreground">{c.cardLabel ?? (typeof c.header === "string" ? c.header : "")}</div>
                      <div className="truncate">{c.cell(r)}</div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // ---- Desktop: table ----
  return (
    <div>
      {toolbar}
      {bulkBar}
      <div className="overflow-x-auto rounded-lg border border-border">
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((hg) => (
              <TableRow key={hg.id} className="bg-muted/40 hover:bg-muted/40">
                {hg.headers.map((h) => (
                  <TableHead key={h.id} className="h-10 whitespace-nowrap">
                    {h.isPlaceholder ? null : flexRender(h.column.columnDef.header, h.getContext())}
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {table.getRowModel().rows.map((row) => (
              <TableRow
                key={row.id}
                data-state={row.getIsSelected() ? "selected" : undefined}
                className={cn(onRowClick && "cursor-pointer")}
                onClick={onRowClick ? () => onRowClick(row.original) : undefined}
              >
                {row.getVisibleCells().map((cell) => (
                  <TableCell key={cell.id} className="whitespace-nowrap">
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

function AvatarCell({ a }: { a: DataAvatar }) {
  return (
    <Avatar
      className={cn("size-9", a.onClick && "cursor-pointer ring-offset-background transition hover:ring-2 hover:ring-ring hover:ring-offset-1", a.tone)}
      onClick={a.onClick ? (e) => { e.stopPropagation(); a.onClick!(); } : undefined}
    >
      {a.src && <AvatarImage src={a.src} />}
      <AvatarFallback className="bg-primary/10 text-xs font-semibold text-primary">{a.fallback}</AvatarFallback>
    </Avatar>
  );
}
