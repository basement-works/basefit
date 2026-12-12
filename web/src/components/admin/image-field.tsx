"use client";

import { useRef, useState } from "react";
import { ImageUp, Loader2, X } from "lucide-react";
import { uploadImage } from "./upload";

/** Click or drop an image to upload it. Shows the image once uploaded. */
export function ImageField({
  value,
  onChange,
  onError,
  shape = "banner",
  name,
  label,
}: {
  value?: string;
  onChange: (url: string | undefined) => void;
  onError: (message: string) => void;
  shape?: "banner" | "avatar";
  name: string;
  label: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);

  async function take(file?: File) {
    if (!file) return;
    if (!file.type.startsWith("image/")) return onError("That isn’t an image.");
    setBusy(true);
    try {
      onChange(await uploadImage(file, name));
    } catch (e) {
      onError(e instanceof Error ? e.message : "Upload failed.");
    } finally {
      setBusy(false);
    }
  }

  const avatar = shape === "avatar";
  return (
    <div className={avatar ? "flex items-center gap-3" : ""}>
      <button
        type="button"
        aria-label={value ? `Replace ${label.toLowerCase()}` : `Upload ${label.toLowerCase()}`}
        onClick={() => input.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          void take(e.dataTransfer.files[0]);
        }}
        className={`group relative grid shrink-0 place-items-center overflow-hidden border border-dashed transition-colors ${over ? "border-e2 bg-e2/5" : "border-line-strong hover:border-faint"} ${
          avatar ? "size-14 rounded-full" : "aspect-[16/9] w-full rounded-lg"
        } ${value ? "border-solid" : "bg-paper"}`}
      >
        {value ? (
          // eslint-disable-next-line @next/next/no-img-element -- just-uploaded files aren't known to the image optimizer yet
          <img src={value} alt="" className="absolute inset-0 size-full object-cover" />
        ) : (
          !busy && (
            <span className="flex flex-col items-center gap-1.5 px-3 text-center text-[12px] text-muted">
              <ImageUp size={avatar ? 18 : 20} strokeWidth={1.75} aria-hidden />
              {!avatar && "Drop an image or click to upload"}
            </span>
          )
        )}
        {busy && (
          <span className="absolute inset-0 grid place-items-center bg-surface/70">
            <Loader2 size={18} className="animate-spin text-ink-2" aria-label="Uploading" />
          </span>
        )}
      </button>
      {avatar && (
        <div className="text-[12.5px] leading-snug text-muted">
          <button type="button" className="font-medium text-ink hover:underline" onClick={() => input.current?.click()}>
            {value ? "Change photo" : "Upload photo"}
          </button>
          {value && (
            <>
              {" · "}
              <button type="button" className="hover:text-ink hover:underline" onClick={() => onChange(undefined)}>
                Remove
              </button>
            </>
          )}
          <p className="text-faint">Square, at least 200 px</p>
        </div>
      )}
      {!avatar && value && (
        <button type="button" onClick={() => onChange(undefined)} className="mt-2 inline-flex items-center gap-1 text-[12.5px] text-muted hover:text-ink">
          <X size={13} aria-hidden /> Remove banner
        </button>
      )}
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
        hidden
        onChange={(e) => {
          void take(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
    </div>
  );
}
