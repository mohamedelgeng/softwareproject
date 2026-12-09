import type { Metadata } from "next";
import Image from "next/image";
import { PageHeader } from "@/components/ui/card";
import { DESTINATION_PHOTOS } from "@/lib/destinations";

export const metadata: Metadata = { title: "Photo credits", description: "Authors and licences of the destination photographs." };

const CITY: Record<string, string> = { cairo: "Cairo", dubai: "Dubai", frankfurt: "Frankfurt", london: "London", new_york: "New York", paris: "Paris", riyadh: "Riyadh", tokyo: "Tokyo" };

/** Attribution for every destination photo (CC BY / CC BY-SA). Static: the list only changes with the code. */
export default function CreditsPage() {
  return (
    <div>
      <PageHeader
        eyebrow="Credits"
        title="Photo credits"
        description="The destination photographs come from Wikimedia Commons and are used under the licences below. They have been resized, and cropped for thumbnails."
      />
      <ul className="grid gap-5 sm:grid-cols-2">
        {DESTINATION_PHOTOS.map((p) => (
          <li key={p.cityCode} className="overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
            <div className="relative aspect-[16/9]">
              <Image src={p.src} alt={p.alt} fill sizes="(min-width: 640px) 50vw, 100vw" className="object-cover" />
            </div>
            <div className="space-y-1 p-5 text-sm">
              <p className="font-display text-xl font-semibold text-ink">{CITY[p.cityCode] ?? p.cityCode}</p>
              <p className="text-muted">
                <a href={p.source} className="text-accent-ink underline-offset-2 hover:underline" rel="noopener noreferrer" target="_blank">
                  “{p.title}”
                </a>{" "}
                by {p.author}
              </p>
              <p className="text-muted">
                Licence:{" "}
                <a href={p.licenseUrl} className="text-accent-ink underline-offset-2 hover:underline" rel="noopener noreferrer license" target="_blank">
                  {p.license}
                </a>
              </p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
