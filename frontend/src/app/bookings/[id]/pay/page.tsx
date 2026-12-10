import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { PageHeader } from "@/components/ui/card";
import type { Booking } from "@/lib/bookings";
import { backendFetch, requireUser } from "@/lib/server/session";
import { PaymentPanel } from "./payment-panel";
import { RebookFlight } from "@/components/bookings/rebook-flight";
import { RebookHotel } from "@/components/bookings/rebook-hotel";

export const metadata: Metadata = { title: "Payment" };

/** PAY-01: pay for a Pending Payment booking within its hold. Dynamic SSR, then a client payment form. */
export default async function PayPage({ params }: PageProps<"/bookings/[id]/pay">) {
  await requireUser({ roles: ["user"] });
  const { id } = await params;
  const result = await backendFetch<Booking>(`/bookings/${encodeURIComponent(id)}`);
  if (!result.ok) notFound();
  const booking = result.data;
  if (booking.status !== "Pending Payment") redirect(`/bookings/${booking.id}`);

  return (
    <div className="mx-auto max-w-xl">
      <PageHeader title="Payment" description="Pay securely with Stripe. Card details go straight to Stripe and never reach our servers." />
      <PaymentPanel
        bookingId={booking.id}
        amount={booking.amount}
        currency={booking.currency}
        expiresAt={booking.expiresAt}
        searchHref={booking.type === "hotel" ? "/hotels" : "/flights"}
        whenExpired={
          booking.type === "flight" ? (
            <RebookFlight booking={booking} />
          ) : typeof booking.hotelId === "object" && booking.hotelId ? (
            <RebookHotel booking={booking} hotelId={booking.hotelId._id} />
          ) : undefined
        }
      />
    </div>
  );
}
