"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { loadStripe } from "@stripe/stripe-js";
import { Elements, PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js";
import { Alert, ErrorList } from "@/components/ui/alert";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Spinner } from "@/components/ui/spinner";
import { api, ApiError } from "@/lib/api";
import type { Booking, ChangeOption, ChangeOptions, ChangeResult } from "@/lib/bookings";
import { inZone, money } from "@/lib/format";

const publishableKey = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY;
const stripePromise = publishableKey ? loadStripe(publishableKey) : null;

type Leg = { index: number; flightNumber: string; from: string; to: string; departureAt: string };
type Payment = Extract<ChangeResult, { status: "payment_required" }>;

/** FLT-27: pick a replacement flight, confirm the fare difference, then pay it or receive a refund. */
export function ChangeFlight({
  bookingId,
  legs,
  initialSegment,
  zones,
  changeCount,
}: {
  bookingId: string;
  legs: Leg[];
  initialSegment: number;
  zones: Record<string, string>;
  changeCount: number;
}) {
  const router = useRouter();
  const [segment, setSegment] = useState(initialSegment);
  const [date, setDate] = useState("");
  // Results are stored with the query they answer, so "loading" is simply "no answer for this query yet".
  const [result, setResult] = useState<{ key: string; data: ChangeOptions | null } | null>(null);
  const [reloads, setReloads] = useState(0);
  const [errors, setErrors] = useState<string[]>([]);
  const [choice, setChoice] = useState<ChangeOption | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [payment, setPayment] = useState<Payment | null>(null);

  const key = `${segment}|${date}|${reloads}`;
  useEffect(() => {
    let active = true;
    const params = new URLSearchParams({ segment: String(segment) });
    if (date) params.set("date", date);
    api<ChangeOptions>(`/bookings/${bookingId}/change-options?${params}`).then(
      (data) => active && setResult({ key, data }),
      (error) => {
        if (!active) return;
        setResult({ key, data: null });
        setErrors(error instanceof ApiError ? error.messages : ["Other flights could not be loaded."]);
      },
    );
    return () => {
      active = false;
    };
  }, [bookingId, segment, date, key]);
  const loading = result?.key !== key;
  const data = result?.data ?? null;
  const load = () => setReloads((n) => n + 1);

  const at = (value: string, airport: string) => inZone(value, zones[airport] ?? "UTC");

  async function confirm() {
    if (!choice || !data) return;
    setSubmitting(true);
    setErrors([]);
    try {
      const result = await api<ChangeResult>(`/bookings/${bookingId}/change-flight`, {
        method: "PATCH",
        body: { segmentIndex: segment, flightId: choice.flightId, expectedDifference: choice.difference, confirmChange: true },
      });
      setChoice(null);
      if (result.status === "changed") {
        router.push(`/bookings/${bookingId}?changed=1`);
        router.refresh();
      } else {
        setPayment(result);
      }
    } catch (error) {
      setErrors(error instanceof ApiError ? error.messages : ["The flight could not be changed. Please try again."]);
      setChoice(null);
      load();
    } finally {
      setSubmitting(false);
    }
  }

  if (payment) {
    return (
      <ChangePayment
        bookingId={bookingId}
        payment={payment}
        changeCount={changeCount}
        onBack={() => {
          setPayment(null);
          load();
        }}
      />
    );
  }

  const currency = data?.currency ?? "EGP";

  return (
    <div className="space-y-6">
      {legs.length > 1 && (
        <div role="tablist" aria-label="Which flight" className="inline-flex rounded-full border border-line bg-surface-2 p-1 text-sm">
          {legs.map((leg) => (
            <button
              key={leg.index}
              role="tab"
              aria-selected={leg.index === segment}
              onClick={() => {
                setSegment(leg.index);
                setErrors([]);
              }}
              className={`rounded-full px-4 py-1.5 transition ${leg.index === segment ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink"}`}
            >
              {leg.index === 0 ? "Outbound" : "Return"} · {leg.from} → {leg.to}
            </button>
          ))}
        </div>
      )}

      {data && (
        <div className="rounded-2xl border border-line bg-surface-2 p-5">
          <p className="text-xs font-medium uppercase tracking-[0.18em] text-accent-ink">Currently booked</p>
          <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="font-display text-2xl text-ink">
                {data.current.flightNumber} · {data.cabinCategory}
              </p>
              <p className="text-sm text-muted">
                {legs.find((l) => l.index === segment)?.from} {at(data.current.departureAt, legs.find((l) => l.index === segment)?.from ?? "")} →{" "}
                {legs.find((l) => l.index === segment)?.to} {at(data.current.arrivalAt, legs.find((l) => l.index === segment)?.to ?? "")}
              </p>
            </div>
            <p className="text-sm text-muted">
              Fare paid <span className="font-medium text-ink">{money(data.current.amount, currency)}</span>
            </p>
          </div>
        </div>
      )}

      {data?.pendingChange && (
        <Alert tone="warning" title="A change is waiting for payment">
          Seats on {data.pendingChange.flightNumber} are held until{" "}
          {new Date(data.pendingChange.expiresAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}. Choosing a flight again replaces that change.
        </Alert>
      )}

      <Card
        title="Available flights"
        description="Same route and cabin, with enough free seats for everyone on the booking. Prices include extra bags."
      >
        <div className="mb-4 flex flex-wrap items-end gap-3">
          <label className="text-sm">
            <span className="mb-1 block text-muted">Departure date (local)</span>
            <input
              type="date"
              value={date}
              onChange={(event) => setDate(event.target.value)}
              className="rounded-xl border border-line bg-surface px-3 py-2 text-ink focus:border-accent focus:outline-none"
            />
          </label>
          {date && (
            <Button variant="ghost" onClick={() => setDate("")}>
              Show all dates
            </Button>
          )}
        </div>
        <ErrorList messages={errors} />
        {loading ? (
          <p className="flex items-center gap-2 py-6 text-sm text-muted">
            <Spinner /> Finding flights…
          </p>
        ) : data && data.options.length === 0 ? (
          <p className="py-6 text-sm text-muted">
            No other {data.cabinCategory} flights on this route{date ? " on that date" : ""} have enough free seats. {date ? "Try another date." : ""}
          </p>
        ) : (
          <ul className="divide-y divide-line">
            {data?.options.map((option) => (
              <li key={option.flightId} className="flex flex-wrap items-center justify-between gap-4 py-4">
                <div className="min-w-0">
                  <p className="font-medium text-ink">
                    {at(option.departureAt, option.departureAirportCode)}{" "}
                    <span className="text-muted">→ {at(option.arrivalAt, option.arrivalAirportCode)}</span>
                  </p>
                  <p className="text-sm text-muted">
                    {option.flightNumber} · {option.airlineName} · {option.seatsLeft} seat{option.seatsLeft === 1 ? "" : "s"} left
                  </p>
                </div>
                <div className="flex items-center gap-4">
                  <div className="text-right">
                    <p className="text-sm text-muted">{money(option.amount, currency)}</p>
                    <Difference value={option.difference} currency={currency} />
                  </div>
                  <Button variant="secondary" onClick={() => setChoice(option)}>
                    Choose
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <ButtonLink href={`/bookings/${bookingId}`} variant="ghost">
        Keep my current flight
      </ButtonLink>

      <ConfirmDialog
        open={choice !== null}
        tone="primary"
        title={choice ? `Move to ${choice.flightNumber}?` : "Change flight?"}
        confirmLabel={
          !choice ? "Confirm" : choice.difference > 0 ? `Continue to pay ${money(choice.difference, currency)}` : choice.difference < 0 ? `Change and refund ${money(-choice.difference, currency)}` : "Change flight"
        }
        loading={submitting}
        onConfirm={() => void confirm()}
        onCancel={() => setChoice(null)}
      >
        {choice && (
          <div className="space-y-2">
            <p>
              Your booking moves to <strong>{choice.flightNumber}</strong> departing {at(choice.departureAt, choice.departureAirportCode)} local time.
            </p>
            <p>
              {choice.difference > 0
                ? `The new fare is ${money(choice.difference, currency)} higher. The seats are held for 10 minutes while you pay the difference.`
                : choice.difference < 0
                  ? `The new fare is ${money(-choice.difference, currency)} lower; that amount is refunded to your card.`
                  : "The fare is the same, so nothing is charged or refunded."}
            </p>
            <p className="text-muted">Any seats you picked on the current flight are released, so choose new ones afterwards.</p>
          </div>
        )}
      </ConfirmDialog>
    </div>
  );
}

function Difference({ value, currency }: { value: number; currency: string }) {
  if (value === 0) return <p className="text-sm font-medium text-ink">Same fare</p>;
  return value > 0 ? (
    <p className="text-sm font-medium text-warning">+{money(value, currency)} to pay</p>
  ) : (
    <p className="text-sm font-medium text-success">{money(-value, currency)} back</p>
  );
}

/** Pay the fare difference with Stripe within the 10-minute hold; the webhook applies the change. */
function ChangePayment({ bookingId, payment, changeCount, onBack }: { bookingId: string; payment: Payment; changeCount: number; onBack: () => void }) {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setLeft(Math.max(0, Math.floor((Date.parse(payment.expiresAt) - Date.now()) / 1000)));
    const first = setTimeout(tick, 0);
    const timer = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [payment.expiresAt]);

  const options = useMemo(() => {
    const dark = typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches;
    return { clientSecret: payment.clientSecret, appearance: { theme: dark ? ("night" as const) : ("stripe" as const), variables: { borderRadius: "8px" } } };
  }, [payment.clientSecret]);

  if (!stripePromise) return <Alert tone="error">Payments are not configured: NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY is missing in frontend/.env.local.</Alert>;
  if (left === 0) {
    return (
      <div className="space-y-4">
        <Alert tone="warning" title="The 10 minutes have passed">
          The seats on the new flight were released and you were not charged. Your booking is unchanged.
        </Alert>
        <Button variant="secondary" onClick={onBack}>
          Choose a flight again
        </Button>
      </div>
    );
  }
  const countdown = left === null ? "--:--" : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
  return (
    <div className="space-y-4">
      <div className={`rounded-lg border px-4 py-3 text-sm ${left !== null && left < 120 ? "border-danger/30 bg-danger-soft text-danger" : "border-line bg-surface"}`} role="timer">
        The new seats are held for <strong>{countdown}</strong> more.
      </div>
      <Card title={`Pay the fare difference: ${money(payment.amount, payment.currency)}`} description="Test mode: use card 4242 4242 4242 4242, any future expiry date and any CVC.">
        <Elements stripe={stripePromise} options={options}>
          <ChangePaymentForm bookingId={bookingId} amount={money(payment.amount, payment.currency)} changeCount={changeCount} />
        </Elements>
      </Card>
      <Button variant="ghost" onClick={onBack}>
        Choose a different flight
      </Button>
    </div>
  );
}

function ChangePaymentForm({ bookingId, amount, changeCount }: { bookingId: string; amount: string; changeCount: number }) {
  const stripe = useStripe();
  const elements = useElements();
  const router = useRouter();
  const [state, setState] = useState<"idle" | "paying" | "confirming">("idle");
  const [ready, setReady] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);

  async function pay(event: React.FormEvent) {
    event.preventDefault();
    if (!stripe || !elements || !ready) return;
    setErrors([]);
    setState("paying");
    const { error, paymentIntent } = await stripe.confirmPayment({
      elements,
      redirect: "if_required",
      confirmParams: { return_url: `${window.location.origin}/bookings/${bookingId}?changed=1` },
    });
    if (error) {
      setErrors([error.message ?? "The payment failed. Check the card details and try again."]);
      setState("idle");
      return;
    }
    if (paymentIntent && (paymentIntent.status === "succeeded" || paymentIntent.status === "processing")) {
      // The change is applied when the backend receives Stripe's webhook.
      setState("confirming");
      for (let attempt = 0; attempt < 30; attempt++) {
        const booking = await api<Booking>(`/bookings/${bookingId}`).catch(() => null);
        if (booking && (booking.changes?.length ?? 0) > changeCount) {
          router.replace(`/bookings/${bookingId}?changed=1`);
          router.refresh();
          return;
        }
        await new Promise((r) => setTimeout(r, 1000));
      }
      setErrors(["Your payment was received, but the change is taking longer than usual to confirm. Check the booking in a minute."]);
      setState("idle");
    }
  }

  return (
    <form onSubmit={pay} className="space-y-4">
      <PaymentElement onReady={() => setReady(true)} />
      <ErrorList messages={errors} />
      {state === "confirming" ? (
        <p className="flex items-center gap-2 text-sm text-muted">
          <Spinner /> Payment received. Moving your booking…
        </p>
      ) : (
        <Button type="submit" className="w-full" loading={state === "paying"} disabled={!stripe || !elements || !ready}>
          {state === "paying" ? "Processing payment…" : `Pay ${amount}`}
        </Button>
      )}
    </form>
  );
}
