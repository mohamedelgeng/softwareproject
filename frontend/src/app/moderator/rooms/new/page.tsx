import type { Metadata } from "next";
import { RoomForm } from "@/components/moderator/room-form";
import { PageHeader } from "@/components/ui/card";
import { requireProvider } from "../../guard";

export const metadata: Metadata = { title: "Add a room" };

/** HTL-03, HTL-04: add a room with its availability. SSR per request. */
export default async function NewRoomPage() {
  const { providerId } = await requireProvider("hotel");
  return (
    <div>
      <PageHeader eyebrow="Rooms" title="Add a room" description="Guests can book it for the dates and prices you set below." />
      <RoomForm hotelId={providerId} />
    </div>
  );
}
