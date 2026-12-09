import Image from "next/image";
import type { DestinationPhoto } from "@/lib/destinations";

const OVERLAYS = {
  /** Banners with large text: deep navy wash so white text always reads clearly. */
  hero: "bg-gradient-to-r from-hero via-hero/85 to-hero/40",
  /** Cards and tiles with text at the bottom. */
  tile: "bg-gradient-to-t from-black/85 via-black/35 to-black/5",
  /** A light veil, for photos behind little or no text. */
  soft: "bg-hero/35",
};

/**
 * A destination photograph filling its (relative, overflow-hidden) parent, with a gradient
 * on top for legible text. Decorative here, so it has empty alt text; the place is named in
 * the text over it. Credits are on /credits.
 */
export function PhotoBackdrop({
  photo,
  overlay = "hero",
  priority = false,
  sizes = "(min-width: 1152px) 1152px, 100vw",
  zoomOnHover = false,
}: {
  photo: DestinationPhoto | undefined;
  overlay?: keyof typeof OVERLAYS;
  priority?: boolean;
  sizes?: string;
  zoomOnHover?: boolean;
}) {
  if (!photo) return null;
  return (
    <>
      <Image
        src={photo.src}
        alt=""
        fill
        priority={priority}
        sizes={sizes}
        className={`object-cover ${zoomOnHover ? "transition-transform duration-700 ease-out group-hover:scale-105" : ""}`}
      />
      <span className={`pointer-events-none absolute inset-0 ${OVERLAYS[overlay]}`} aria-hidden />
    </>
  );
}
