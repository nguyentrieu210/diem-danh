import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Bell, Loader2 } from "lucide-react";
import { api, errorMessage } from "@/lib/apiClient";
import type { NotificationsPayload, AppNotification } from "@/lib/types";
import { formatDateTimeVN } from "@/shared/format";
import { cn } from "@/lib/utils";
import { useIsMobile } from "@/hooks/useIsMobile";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Sheet, SheetContent } from "@/components/ui/sheet";

export function NotificationsBell() {
  const isMobile = useIsMobile();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);

  const q = useQuery({
    queryKey: ["notifications"],
    queryFn: () => api.get<NotificationsPayload>("/notifications"),
    refetchInterval: 30_000,
    staleTime: 15_000,
  });
  const unread = q.data?.unread ?? 0;
  const items = q.data?.items ?? [];

  async function markRead(ids?: string[]) {
    try {
      await api.post("/notifications/read", ids ? { ids } : {});
      await qc.invalidateQueries({ queryKey: ["notifications"] });
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }

  const bell = (
    <button type="button" className="tk-icon-btn relative" title="Thông báo" onClick={isMobile ? () => setOpen(true) : undefined}>
      <Bell size={16} />
      {unread > 0 && (
        <span className="absolute -right-0.5 -top-0.5 grid min-w-[16px] place-items-center rounded-full bg-danger px-1 text-[10px] font-bold leading-4 text-white">
          {unread > 9 ? "9+" : unread}
        </span>
      )}
    </button>
  );

  const panel = (
    <div className="flex max-h-[70vh] flex-col">
      <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
        <div className="text-sm font-semibold">Thông báo</div>
        {unread > 0 && (
          <button type="button" className="text-xs text-primary hover:underline" onClick={() => void markRead()}>
            Đánh dấu đã đọc tất cả
          </button>
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {q.isLoading ? (
          <div className="grid place-items-center py-8 text-muted-foreground">
            <Loader2 className="size-5 animate-spin" />
          </div>
        ) : items.length === 0 ? (
          <div className="px-4 py-10 text-center text-sm text-muted-foreground">Không có thông báo nào.</div>
        ) : (
          items.map((n: AppNotification) => (
            <button
              key={n.id}
              type="button"
              onClick={() => !n.read && void markRead([n.id])}
              className={cn("flex w-full flex-col gap-0.5 border-b border-border px-4 py-2.5 text-left last:border-0 hover:bg-accent/40", !n.read && "bg-primary/5")}
            >
              <div className="flex items-center gap-2">
                <span className="truncate text-sm font-medium">{n.title}</span>
                {!n.read && <span className="ml-auto size-2 shrink-0 rounded-full bg-primary" />}
              </div>
              {n.body && <div className="line-clamp-2 text-xs text-muted-foreground">{n.body}</div>}
              <div className="text-[11px] text-muted-foreground">{formatDateTimeVN(n.createdAt)}</div>
            </button>
          ))
        )}
      </div>
    </div>
  );

  if (isMobile) {
    return (
      <>
        {bell}
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetContent side="bottom" className="rounded-t-2xl p-0">
            {panel}
          </SheetContent>
        </Sheet>
      </>
    );
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{bell}</PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        {panel}
      </PopoverContent>
    </Popover>
  );
}
