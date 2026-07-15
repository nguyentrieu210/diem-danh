import { useRef, useState, type ChangeEvent } from "react";
import { Camera, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { uploadImage, errorMessage } from "@/lib/apiClient";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

const MAX_BYTES = 5 * 1024 * 1024;

/**
 * Ô ảnh đại diện có thể bấm để đổi: mở file picker → upload /api/files → gọi onUploaded(key).
 * Cha nhận key rồi PUT avatarKey (students/teachers) và refetch. Fallback = chữ tắt.
 */
export function ImageCell({
  url,
  fallback,
  onUploaded,
  disabled,
  size = 36,
  alt,
}: {
  url?: string;
  fallback: string;
  onUploaded: (key: string) => void | Promise<void>;
  disabled?: boolean;
  size?: number;
  alt?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  async function onPick(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Chỉ nhận tệp ảnh (JPG/PNG/WEBP/GIF).");
      return;
    }
    if (file.size > MAX_BYTES) {
      toast.error("Ảnh vượt quá 5MB.");
      return;
    }
    setBusy(true);
    try {
      const { key } = await uploadImage(file, "avatar");
      await onUploaded(key);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      disabled={disabled || busy}
      onClick={() => inputRef.current?.click()}
      className={cn("group relative shrink-0 rounded-full", !disabled && "cursor-pointer")}
      title={disabled ? undefined : "Đổi ảnh"}
      aria-label="Đổi ảnh đại diện"
    >
      <Avatar style={{ width: size, height: size }}>
        {url ? <AvatarImage src={url} alt={alt} /> : null}
        <AvatarFallback className="bg-primary/10 text-xs font-semibold text-primary">{fallback}</AvatarFallback>
      </Avatar>
      {!disabled && (
        <span
          className={cn(
            "absolute inset-0 grid place-items-center rounded-full bg-black/45 transition-opacity",
            busy ? "opacity-100" : "opacity-0 group-hover:opacity-100",
          )}
        >
          {busy ? <Loader2 className="size-4 animate-spin text-white" /> : <Camera className="size-3.5 text-white" />}
        </span>
      )}
      <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={onPick} />
    </button>
  );
}
