import { useMemo, useState } from "react";
import { Check, ChevronsUpDown, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { deburr } from "@/shared/format";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandGroup, CommandInput, CommandItem, CommandList, CommandSeparator } from "@/components/ui/command";

export type LinkOption = { id: string; label: string; description?: string };

export type LinkFieldProps = {
  value: string | null | undefined;
  onChange: (id: string) => void;
  options: LinkOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  disabled?: boolean;
  className?: string;
  /**
   * ERPNext-style "+ Thêm mới": mở form gốc (nested). Nhận từ khoá đang gõ.
   * Cha tạo xong tự gọi onChange(newId) để auto-select.
   */
  onCreate?: (query: string) => void;
  createLabel?: string;
};

/** LinkField client-side: combobox tìm (bỏ dấu) trên options có sẵn + dòng "+ Thêm mới". */
export function LinkField({
  value,
  onChange,
  options,
  placeholder = "Chọn…",
  searchPlaceholder = "Tìm kiếm…",
  emptyText = "Không có kết quả.",
  disabled,
  className,
  onCreate,
  createLabel = "Thêm mới",
}: LinkFieldProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");

  const selected = useMemo(() => options.find((o) => o.id === value) ?? null, [options, value]);
  const filtered = useMemo(() => {
    const q = deburr(search.trim().toLowerCase());
    if (!q) return options;
    return options.filter((o) => deburr(`${o.label} ${o.description ?? ""}`.toLowerCase()).includes(q));
  }, [options, search]);

  return (
    <Popover
      modal
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o) setSearch("");
      }}
    >
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          disabled={disabled}
          className={cn("h-9 w-full justify-between gap-1 px-3 font-normal", !selected && "text-muted-foreground", className)}
        >
          <span className="truncate">{selected ? selected.label : placeholder}</span>
          <ChevronsUpDown className="size-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="z-[130] w-[min(26rem,92vw)] p-0" align="start">
        <Command shouldFilter={false}>
          <CommandInput placeholder={searchPlaceholder} value={search} onValueChange={setSearch} />
          <CommandList>
            {filtered.length > 0 && (
              <CommandGroup>
                {filtered.map((o) => (
                  <CommandItem
                    key={o.id}
                    value={o.id}
                    onSelect={() => {
                      onChange(o.id);
                      setOpen(false);
                    }}
                  >
                    <Check className={cn("size-4 shrink-0", o.id === value ? "opacity-100" : "opacity-0")} />
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate">{o.label}</span>
                      {o.description && <span className="truncate text-xs text-muted-foreground">{o.description}</span>}
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
            {filtered.length === 0 && <div className="px-3 py-6 text-center text-sm text-muted-foreground">{emptyText}</div>}
            {onCreate && (
              <>
                <CommandSeparator />
                <CommandGroup>
                  <CommandItem
                    value="__create__"
                    onSelect={() => {
                      setOpen(false);
                      onCreate(search.trim());
                    }}
                    className="text-primary"
                  >
                    <Plus className="size-4 shrink-0" />
                    <span className="truncate">{search.trim() ? `${createLabel} “${search.trim()}”` : createLabel}</span>
                  </CommandItem>
                </CommandGroup>
              </>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
