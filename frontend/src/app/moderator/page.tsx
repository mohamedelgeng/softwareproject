import type { Metadata } from "next";
import { Card, PageHeader } from "@/components/ui/card";
import { requireUser } from "@/lib/server/session";

export const metadata: Metadata = { title: "Moderator dashboard" };

/** Hotel or airline moderator home (ACC-04). Dynamic SSR: role-checked on the server. */
export default async function ModeratorHomePage() {
  const user = await requireUser({ roles: ["moderator"] });
  const provider = user.moderatorProviderType === "hotel" ? "hotel" : user.moderatorProviderType === "airline" ? "airline" : "provider";
  return (
    <div>
      <PageHeader title={`Welcome, ${user.name}`} description={`You manage one ${provider}.`} />
      <Card
        title={provider === "hotel" ? "Your hotel" : provider === "airline" ? "Your airline" : "Your provider"}
        description={
          provider === "hotel"
            ? "Hotel profile, rooms, availability, policies and reservations are added here in the moderator step of the work plan."
            : "Airline profile, flights, cabins, baggage and cancellation policies, and bookings are added here in the moderator step of the work plan."
        }
      />
    </div>
  );
}
