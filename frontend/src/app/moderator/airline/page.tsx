import type { Metadata } from "next";
import { AirlineForm } from "@/components/moderator/airline-form";
import { Alert } from "@/components/ui/alert";
import { PageHeader } from "@/components/ui/card";
import type { Airline } from "@/lib/moderator";
import { backendFetch } from "@/lib/server/session";
import { requireProvider } from "../guard";

export const metadata: Metadata = { title: "Airline & policies" };

/** FLT-01, FLT-08, FLT-09: airline profile, extra baggage and cancellation policy. SSR per request. */
export default async function AirlinePage() {
  await requireProvider("airline");
  const result = await backendFetch<Airline>("/airlines/me");
  return (
    <div>
      <PageHeader eyebrow="Airline" title="Airline & policies" description="Your profile, baggage and cancellation rules apply to every new booking on your flights." />
      {result.ok ? <AirlineForm airline={result.data} /> : <Alert tone="error">{result.messages[0] ?? "Your airline could not be loaded."}</Alert>}
    </div>
  );
}
