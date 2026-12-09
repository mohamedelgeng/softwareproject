import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { StatusBadge } from "@/components/moderator/bits";
import { BlockDates, RoomStatusActions } from "@/components/moderator/room-actions";
import { RoomForm } from "@/components/moderator/room-form";
import { StatusGrid, StatusLegend } from "@/components/moderator/status-grid";
import { Card, PageHeader } from "@/components/ui/card";
import { today } from "@/lib/format";
import { addDays, type ModHotel, type ModRoom, type RoomStatusRow } from "@/lib/moderator";
import { backendFetch } from "@/lib/server/session";
import type { Page } from "@/lib/types";
import { requireProvider } from "../../guard";

export const metadata: Metadata = { title: "Edit room" };

/** The next 21 days of one active room (HTL-08); the status view lists ten rooms per page. */
async function nextDays(hotelId: string, roomId: string): Promise<RoomStatusRow | null> {
  const from = today();
  const to = addDays(from, 21);
  for (let page = 1; page <= 10; page++) {
    const r = await backendFetch<Page<RoomStatusRow> & { rooms: RoomStatusRow[] }>(`/hotels/${hotelId}/rooms/status?checkIn=${from}&checkOut=${to}&page=${page}&limit=10`);
    if (!r.ok) return null;
    const row = r.data.rooms.find((x) => x.room.id === roomId);
    if (row) return row;
    if (page >= r.data.totalPages) return null;
  }
  return null;
}

/** HTL-05 edit a room, HTL-06 block dates / deactivate / delete, HTL-08 its next three weeks. SSR per request. */
export default async function EditRoomPage({ params }: PageProps<"/moderator/rooms/[id]">) {
  const { providerId } = await requireProvider("hotel");
  const { id } = await params;
  const result = await backendFetch<{ hotel: ModHotel; rooms: ModRoom[] }>(`/hotels/${providerId}/manage`);
  const room = result.ok ? result.data.rooms.find((r) => r.id === id) : undefined;
  if (!room) notFound();
  const strip = room.status === "active" ? await nextDays(providerId, room.id) : null;

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Rooms"
        title={room.name}
        description={
          <>
            <Link href="/moderator/rooms" className="hover:text-ink hover:underline">
              ← All rooms
            </Link>{" "}
            · {room.type} · {room.roomCount} room{room.roomCount === 1 ? "" : "s"} · <StatusBadge status={room.status} />
          </>
        }
      />
      {strip && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h2 className="font-display text-xl font-semibold tracking-tight">Next three weeks</h2>
            <StatusLegend />
          </div>
          <StatusGrid rows={[strip]} showNames={false} />
        </section>
      )}
      <RoomForm hotelId={providerId} room={room} />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-2">
        {room.status === "active" && (
          <Card title="Block dates" description="Take the room off sale for maintenance or private use.">
            <BlockDates hotelId={providerId} roomId={room.id} />
          </Card>
        )}
        <Card title={room.status === "active" ? "Deactivate or delete" : "Reactivate or delete"} description={room.everReserved ? "This room has been reserved before, so it can be deactivated but not deleted." : "Deactivated rooms are hidden from guests. Deleting removes the room for good."}>
          <RoomStatusActions hotelId={providerId} room={room} redirectTo="/moderator/rooms" />
        </Card>
      </div>
    </div>
  );
}
