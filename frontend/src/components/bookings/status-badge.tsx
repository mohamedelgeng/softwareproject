import { STATUS_TONE, type BookingStatus } from "@/lib/bookings";

/** Booking status with a text label, so the state is not conveyed by colour alone. */
export function StatusBadge({ status }: { status: BookingStatus }) {
  return <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_TONE[status]}`}>{status}</span>;
}
