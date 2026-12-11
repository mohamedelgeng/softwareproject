import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { StatusBadge } from "@/components/bookings/status-badge";
import { Alert } from "@/components/ui/alert";
import { ButtonLink, buttonClass } from "@/components/ui/button";
import { Card, PageHeader } from "@/components/ui/card";
import type { Booking } from "@/lib/bookings";
import { inZone, money, shortDate, today } from "@/lib/format";
import { getAirports } from "@/lib/server/reference";
import { backendFetch, requireUser } from "@/lib/server/session";
import { CancelBooking } from "./cancel-booking";
import { RebookFlight } from "@/components/bookings/rebook-flight";
import { RebookHotel } from "@/components/bookings/rebook-hotel";
import { HotelReview } from "@/components/bookings/hotel-review";
import { SeatPicker } from "@/components/bookings/seat-picker";
import { nightsBetween, type HotelRoomsPage } from "@/lib/hotels";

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
  const checkInPassed = b.type === "hotel" && (!b.checkIn || b.checkIn < today());
  const canChange = b.type === "flight" && b.status === "Confirmed" && b.flightSegments.some((s) => new Date(s.departureAt) > new Date());
  const canRebook = b.status === "Expired" && (b.type === "flight" ? !departed : !checkInPassed);
  // Room names for a hotel reservation (the booking stores room IDs).
  const roomNames = new Map<string, string>();
  if (b.type === "hotel" && hotel) {
    const rooms = await backendFetch<HotelRoomsPage>(`/hotels/${hotel._id}/rooms?page=1&limit=10`);
    if (rooms.ok) for (const r of rooms.data.rooms) roomNames.set(r.id, r.name);
  }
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
      {query.changed === "1" && b.status === "Confirmed" && (
        <Alert tone="success" title="Flight changed">
          Your booking now uses the new flight. Any fare difference is shown under Payment, and a notification was sent. Choose your seats on the new flight below.
        </Alert>
      )}
      {b.pendingChange && new Date(b.pendingChange.expiresAt) > new Date() && (
        <Alert tone="warning" title="A flight change is waiting for payment">
          Seats on {b.pendingChange.segment.flightNumber} are held until{" "}
          {new Date(b.pendingChange.expiresAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}.{" "}
          <Link href={`/bookings/${b.id}/change`} className="font-medium underline">
            Finish or replace the change
          </Link>
        </Alert>
      )}
      {holdActive && (
        <Alert tone="warning" title="Payment needed">
          Your {b.type === "flight" ? "seats are" : "rooms are"} held until {new Date(b.expiresAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}.{" "}
          <Link href={`/bookings/${b.id}/pay`} className="font-medium underline">
            Complete payment
          </Link>
        </Alert>
      )}
      {b.status === "Expired" && (
        <Alert tone="info" title="The hold expired">
          The payment was not completed in time, so the {b.type === "flight" ? "seats were" : "rooms were"} released and you were not charged.
          {canRebook && ` You can hold the same ${b.type === "flight" ? "seats" : "rooms"} again without re-entering anything.`}
        </Alert>
      )}
      {canRebook && b.type === "flight" && <RebookFlight booking={b} />}
      {canRebook && b.type === "hotel" && hotel && <RebookHotel booking={b} hotelId={hotel._id} />}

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

      {b.type === "flight" && (b.status === "Confirmed" || b.status === "Completed") && (
        <Card title="Seats" description={b.status === "Confirmed" ? "Choose where each passenger sits. You can move seats until departure." : undefined}>
          <SeatPicker bookingId={b.id} />
        </Card>
      )}

      {b.type === "hotel" && (
        <Card title="Stay">
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-muted">Dates</dt>
              <dd>
                {b.checkIn && b.checkOut ? `${shortDate(b.checkIn)} – ${shortDate(b.checkOut)} · ${nightsBetween(b.checkIn, b.checkOut)} night(s)` : ""}
              </dd>
            </div>
            {hotel && (
              <div>
                <dt className="text-muted">Check-in / check-out</dt>
                <dd>
                  From {hotel.checkInTime} / by {hotel.checkOutTime}
                </dd>
              </div>
            )}
          </dl>
          <ul className="mt-4 divide-y divide-line text-sm">
            {b.items.map((item) => (
              <li key={item.roomId} className="flex flex-wrap justify-between gap-2 py-2">
                <span>
                  {item.rooms} × {roomNames.get(item.roomId) ?? "Room"}
                </span>
                <span className="text-muted">
                  {item.adults} adult{item.adults === 1 ? "" : "s"}
                  {item.children ? `, ${item.children} child${item.children === 1 ? "" : "ren"}` : ""}
                </span>
              </li>
            ))}
          </ul>
          {hotel && (
            <Link href={`/hotels/${hotel._id}`} className="mt-3 inline-block text-sm text-accent-ink underline-offset-4 hover:underline">
              View the hotel
            </Link>
          )}
        </Card>
      )}

      {b.type === "hotel" && b.status === "Completed" && hotel && (
        <Card title="Your review" description="One rating and review per completed stay (HTL-23).">
          <HotelReview bookingId={b.id} hotelId={hotel._id} />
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
          {b.changes && b.changes.length > 0 && (
            <div className="sm:col-span-2">
              <dt className="text-muted">Flight changes</dt>
              <dd>
                <ul className="mt-1 space-y-1">
                  {b.changes.map((c, i) => (
                    <li key={i}>
                      {c.fromFlightNumber} → {c.toFlightNumber} on {new Date(c.at).toLocaleDateString("en-GB")} ·{" "}
                      {c.difference > 0
                        ? `paid ${money(c.difference, b.currency)}`
                        : c.difference < 0
                          ? `${money(-c.difference, b.currency)} refund${c.refundStatus ? ` (${c.refundStatus.toLowerCase()})` : ""}`
                          : "same fare"}
                    </li>
                  ))}
                </ul>
              </dd>
            </div>
          )}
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
        {canChange && (
          <ButtonLink href={`/bookings/${b.id}/change`} variant="secondary">
            Change flight
          </ButtonLink>
        )}
        {b.status === "Confirmed" && (b.type === "flight" ? !departed : Boolean(b.checkIn && b.checkIn > today())) && <CancelBooking bookingId={b.id} />}
        <ButtonLink href="/bookings" variant="ghost">
          Back to my trips
        </ButtonLink>
      </div>
    </div>
  );
}
