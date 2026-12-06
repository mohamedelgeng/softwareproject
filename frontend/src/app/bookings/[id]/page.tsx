import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { StatusBadge } from "@/components/bookings/status-badge";
import { Alert } from "@/components/ui/alert";
import { ButtonLink, buttonClass } from "@/components/ui/button";
import { Card, PageHeader } from "@/components/ui/card";
import type { Booking } from "@/lib/bookings";
import { inZone, money, shortDate } from "@/lib/format";
import { getAirports } from "@/lib/server/reference";
import { backendFetch, requireUser } from "@/lib/server/session";
import { CancelBooking } from "./cancel-booking";
import { RebookFlight } from "@/components/bookings/rebook-flight";

export const metadata: Metadata = { title: "Booking details" };

/** FLT-23, FLT-25, FLT-26, PAY-03. Dynamic SSR; the backend only returns the user's own booking (ACC-11). */
export default async function BookingPage({ params, searchParams }: PageProps<"/bookings/[id]">) {
  await requireUser({ roles: ["user"] });
  const { id } = await params;
  const query = await searchParams;
  const [result, airports] = await Promise.all([backendFetch<Booking>(`/bookings/${encodeURIComponent(id)}`), getAirports()]);
  if (!result.ok) notFound();
  const b = result.data;
  const zone = new Map(airports.map((a) => [a.iataCode, a.timeZone]));
  const hotel = typeof b.hotelId === "object" ? b.hotelId : null;
  const departed = b.type === "flight" && b.flightSegments[0] && new Date(b.flightSegments[0].departureAt) <= new Date();
  const holdActive = b.status === "Pending Payment" && new Date(b.expiresAt) > new Date();
  const title =
    b.type === "flight" && b.flightSegments[0]
      ? `${b.flightSegments[0].departureAirportCode} → ${b.flightSegments[0].arrivalAirportCode}${b.flightSegments.length === 2 ? " (round trip)" : ""}`
      : (hotel?.name ?? "Hotel reservation");

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title={title} description={b.reference ? `Booking reference ${b.reference}` : "Not confirmed yet"} actions={<StatusBadge status={b.status} />} />

      {query.confirmed === "1" && b.status === "Confirmed" && (
        <Alert tone="success" title="Booking confirmed">
          Your payment was received and your booking is confirmed. A confirmation was added to your notifications.
        </Alert>
      )}
      {holdActive && (
        <Alert tone="warning" title="Payment needed">
          Your seats are held until {new Date(b.expiresAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}.{" "}
          <Link href={`/bookings/${b.id}/pay`} className="font-medium underline">
            Complete payment
          </Link>
        </Alert>
      )}
      {b.status === "Expired" && (
        <Alert tone="info" title="The hold expired">
          The payment was not completed in time, so the seats were released and you were not charged.
          {b.type === "flight" && " You can hold the same seats again without re-entering the passenger details."}
        </Alert>
      )}
      {b.status === "Expired" && b.type === "flight" && !departed && <RebookFlight booking={b} />}

      {b.type === "flight" &&
        b.flightSegments.map((s, i) => (
          <Card key={`${s.flightId}-${i}`} title={b.flightSegments.length === 2 ? (i === 0 ? "Outbound flight" : "Return flight") : "Flight"}>
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-muted">Flight</dt>
                <dd>
                  {s.flightNumber} · {s.cabinCategory}
                </dd>
              </div>
              <div>
                <dt className="text-muted">Route</dt>
                <dd>
                  {s.departureAirportCode} → {s.arrivalAirportCode}
                </dd>
              </div>
              <div>
                <dt className="text-muted">Departs (local time)</dt>
                <dd>
                  {inZone(s.departureAt, zone.get(s.departureAirportCode) ?? "UTC")} · {zone.get(s.departureAirportCode)}
                </dd>
              </div>
              <div>
                <dt className="text-muted">Arrives (local time)</dt>
                <dd>
                  {inZone(s.arrivalAt, zone.get(s.arrivalAirportCode) ?? "UTC")} · {zone.get(s.arrivalAirportCode)}
                </dd>
              </div>
            </dl>
          </Card>
        ))}

      {b.type === "flight" && (
        <Card title="Passengers">
          <ul className="divide-y divide-line text-sm">
            {b.flightPassengers.map((p, i) => (
              <li key={i} className="flex flex-wrap justify-between gap-2 py-2">
                <span>
                  {p.fullName} <span className="text-muted">({p.passengerType})</span>
                </span>
                <span className="text-muted">
                  {p.extraBags ? `${p.extraBags} extra bag${p.extraBags === 1 ? "" : "s"} (${p.extraBagWeightsKg.join(" kg, ")} kg)` : "No extra bags"}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {b.type === "hotel" && (
        <Card title="Stay">
          <p className="text-sm">
            {b.checkIn && b.checkOut ? `${shortDate(b.checkIn)} – ${shortDate(b.checkOut)}` : ""}
            {hotel ? ` · check-in from ${hotel.checkInTime}, check-out by ${hotel.checkOutTime}` : ""}
          </p>
        </Card>
      )}

      <Card title="Payment">
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-muted">Total</dt>
            <dd className="font-medium">{money(b.amount, b.currency)}</dd>
          </div>
          <div>
            <dt className="text-muted">Payment status</dt>
            <dd>{b.stripePaymentStatus === "succeeded" ? "Paid" : b.status === "Pending Payment" ? "Awaiting payment" : (b.stripePaymentStatus ?? "Not paid")}</dd>
          </div>
          <div>
            <dt className="text-muted">Policies accepted</dt>
            <dd>{new Date(b.policyAcceptedAt).toLocaleString("en-GB")}</dd>
          </div>
          {b.refundStatus && (
            <div>
              <dt className="text-muted">Refund</dt>
              <dd>
                {money(b.refundAmount ?? 0, b.currency)} · {b.refundStatus}
              </dd>
            </div>
          )}
        </dl>
      </Card>

      <div className="flex flex-wrap gap-3">
        {holdActive && <ButtonLink href={`/bookings/${b.id}/pay`}>Complete payment</ButtonLink>}
        {b.type === "flight" && (b.status === "Confirmed" || b.status === "Completed") && (
          <a href={`/api/bookings/${b.id}/ticket.pdf`} className={buttonClass("secondary")}>
            Download e-ticket (PDF)
          </a>
        )}
        {b.status === "Confirmed" && !departed && <CancelBooking bookingId={b.id} />}
        <ButtonLink href="/bookings" variant="ghost">
          Back to my bookings
        </ButtonLink>
      </div>
    </div>
  );
}
