import type { Metadata } from "next";
import Link from "next/link";
import { StatusBadge } from "@/components/moderator/bits";
import { RoomStatusActions } from "@/components/moderator/room-actions";
import { Alert } from "@/components/ui/alert";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/components/ui/card";
import { Pagination } from "@/components/ui/pagination";
import { money, shortDate, today } from "@/lib/format";
import type { ModHotel, ModRoom } from "@/lib/moderator";
import { backendFetch } from "@/lib/server/session";
import { requireProvider } from "../guard";

export const metadata: Metadata = { title: "Rooms" };

/** HTL-03, HTL-05, HTL-06: every room of the hotel, active and inactive. SSR per request. */
export default async function RoomsPage({ searchParams }: PageProps<"/moderator/rooms">) {
  const { providerId } = await requireProvider("hotel");
  const q = await searchParams;
  const created = Boolean(q.created);
  const result = await backendFetch<{ hotel: ModHotel; rooms: ModRoom[] }>(`/hotels/${providerId}/manage`);
  const now = today();
  // GEN-05: ten rooms per page, by name (the backend returns every room for the reservation names).
  const all = result.ok ? result.data.rooms : [];
  const totalPages = Math.max(1, Math.ceil(all.length / 10));
  const page = Math.min(totalPages, Math.max(1, Number.parseInt(String(q.page ?? ""), 10) || 1));
  const rooms = all.slice((page - 1) * 10, page * 10);

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Hotel" title="Rooms" description="Each room type with its capacity, prices and the dates it can be booked." actions={<ButtonLink href="/moderator/rooms/new">Add a room</ButtonLink>} />
      {created && <Alert tone="success">Room added. Guests can book it for the dates you made available.</Alert>}
      {!result.ok ? (
        <Alert tone="error">{result.messages[0] ?? "Rooms could not be loaded."}</Alert>
      ) : all.length === 0 ? (
        <EmptyState title="No rooms yet" description="Add your first room with its prices and available dates." action={<ButtonLink href="/moderator/rooms/new">Add a room</ButtonLink>} />
      ) : (
        <>
          <ul className="grid gap-5 lg:grid-cols-2">
            {rooms.map((room) => {
              const upcoming = room.availability.filter((p) => p.endDate > now).sort((a, b) => a.startDate.localeCompare(b.startDate));
              const prices = upcoming.map((p) => p.nightlyPrice);
              return (
                <li key={room.id} className={`flex flex-col rounded-2xl border bg-surface p-6 shadow-card ${room.status === "active" ? "border-line" : "border-dashed border-line opacity-80"}`}>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <Link href={`/moderator/rooms/${room.id}`} className="font-display text-xl font-semibold tracking-tight hover:text-accent-ink">
                        {room.name}
                      </Link>
                      <p className="text-sm text-muted">
                        {room.type} · {room.beds} bed{room.beds === 1 ? "" : "s"} · up to {room.capacity} guest{room.capacity === 1 ? "" : "s"} · {room.roomCount} room{room.roomCount === 1 ? "" : "s"}
                      </p>
                    </div>
                    <StatusBadge status={room.status} />
                  </div>
                  <div className="mt-4 space-y-1 text-sm">
                    <p>
                      {prices.length ? (
                        <>
                          <span className="font-display text-2xl font-semibold tabular-nums">{money(Math.min(...prices))}</span>
                          {Math.max(...prices) !== Math.min(...prices) && <span className="text-muted"> – {money(Math.max(...prices))}</span>}
                          <span className="text-muted"> / night</span>
                        </>
                      ) : (
                        <span className="text-muted">No upcoming availability</span>
                      )}
                    </p>
                    {upcoming.slice(0, 2).map((p) => (
                      <p key={p.startDate} className="text-xs text-muted">
                        {shortDate(p.startDate)} – {shortDate(p.endDate)} · {money(p.nightlyPrice)} · {p.availableRooms} available
                      </p>
                    ))}
                    {upcoming.length > 2 && (
                      <p className="text-xs text-muted">
                        + {upcoming.length - 2} more period{upcoming.length - 2 === 1 ? "" : "s"}
                      </p>
                    )}
                  </div>
                  <div className="mt-auto flex flex-wrap items-start justify-between gap-3 pt-5">
                    <RoomStatusActions hotelId={providerId} room={room} />
                    <ButtonLink href={`/moderator/rooms/${room.id}`} variant="secondary">
                      Edit
                    </ButtonLink>
                  </div>
                </li>
              );
            })}
          </ul>
          <Pagination basePath="/moderator/rooms" params={{}} page={page} totalPages={totalPages} />
        </>
      )}
    </div>
  );
}
