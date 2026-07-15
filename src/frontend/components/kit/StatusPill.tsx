import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Pill trạng thái dùng chung (điểm danh / buổi / học tập). tone = lớp nền+chữ. */
export function StatusPill({ label, tone, className }: { label: ReactNode; tone: string; className?: string }) {
  return (
    <span className={cn("inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium", tone, className)}>{label}</span>
  );
}
