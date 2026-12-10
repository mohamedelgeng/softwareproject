"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import { ApiError, imageProblems, MAX_IMAGES, uploadImages } from "@/lib/api";

/**
 * Attach and remove JPG/PNG images under the shared upload rule (GEN-08): at most five, each
 * up to 5 MB. Files are checked in the browser, uploaded straight away, and the parent keeps
 * the returned /uploads/... URLs. Used by itinerary activities (ITN-10) and blog posts (BLG-10).
 */
export function ImagePicker({
  id,
  label = "Images",
  images,
  onChange,
  onUploadingChange,
  errors = [],
  columns = "grid-cols-5",
  max = MAX_IMAGES,
}: {
  id: string;
  label?: string;
  images: string[];
  onChange: (images: string[]) => void;
  onUploadingChange?: (uploading: boolean) => void;
  errors?: string[];
  columns?: string;
  max?: number;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);

  async function add(list: FileList | null) {
    const files = Array.from(list ?? []);
    if (fileInput.current) fileInput.current.value = "";
    if (!files.length) return;
    const found = imageProblems(files, images.length, max);
    setProblems(found);
    if (found.length) return;
    setUploading(true);
    onUploadingChange?.(true);
    try {
      onChange([...images, ...(await uploadImages(files))]);
    } catch (error) {
      setProblems(error instanceof ApiError ? error.messages : ["The images could not be uploaded."]);
    } finally {
      setUploading(false);
      onUploadingChange?.(false);
    }
  }

  return (
    <div className="space-y-2">
      <p className="text-xs font-medium uppercase tracking-[0.12em] text-muted">{label}</p>
      {images.length > 0 && (
        <ul className={`grid gap-2 ${columns}`}>
          {images.map((src, i) => (
            <li key={src} className="group relative aspect-square overflow-hidden rounded-lg border border-line">
              <Image src={src} alt={`Attached image ${i + 1}`} fill unoptimized sizes="160px" className="object-cover" />
              <button
                type="button"
                onClick={() => onChange(images.filter((x) => x !== src))}
                aria-label={`Remove image ${i + 1}`}
                className="absolute right-1 top-1 rounded-full bg-hero/80 p-1 text-white opacity-90 hover:opacity-100"
              >
                <svg viewBox="0 0 20 20" className="h-3.5 w-3.5" aria-hidden>
                  <path d="M6 6l8 8M14 6l-8 8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                </svg>
              </button>
            </li>
          ))}
        </ul>
      )}
      <input ref={fileInput} type="file" accept="image/jpeg,image/png" multiple={max > 1} className="sr-only" id={id} onChange={(e) => void add(e.target.files)} />
      {images.length < max && (
        <label htmlFor={id} className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-line px-4 py-3 text-sm text-muted transition-colors hover:border-accent hover:text-ink">
          {uploading ? "Uploading…" : max === 1 ? "Add an image (JPG or PNG, up to 5 MB)" : `Add images (JPG or PNG, up to 5 MB, ${max - images.length} left)`}
        </label>
      )}
      {[...problems, ...errors].map((m) => (
        <p key={m} className="text-xs text-danger">
          {m}
        </p>
      ))}
    </div>
  );
}
