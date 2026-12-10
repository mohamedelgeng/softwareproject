"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { loadStripe } from "@stripe/stripe-js";
import { Elements, PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js";
import { Alert, ErrorList } from "@/components/ui/alert";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Spinner } from "@/components/ui/spinner";
import { api, ApiError } from "@/lib/api";
import type { Booking } from "@/lib/bookings";
import { money } from "@/lib/format";

const publishableKey = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY;
// Loaded once per page; Stripe.js comes from Stripe's servers, as their terms require.
const stripePromise = publishableKey ? loadStripe(publishableKey) : null;

/**
 * One PaymentIntent request per booking at a time. React runs effects twice in development
 * (Strict Mode), and a double render must not start two concurrent requests for the same
 * booking. A failed request is forgotten so the user can retry.
 */
const intentRequests = new Map<string, Promise<{ clientSecret: string }>>();
function requestIntent(bookingId: string) {
  let request = intentRequests.get(bookingId);
  if (!request) {
    request = api<{ clientSecret: string }>("/payments/intents", { method: "POST", body: { bookingId } });
    intentRequests.set(bookingId, request);
    request.catch(() => intentRequests.delete(bookingId));
  }
  return request;
}

/**
 * Seconds until the hold expires, or null before the page has mounted. It is computed only in
 * the browser: a value rendered on the server would differ from the browser's a moment later
 * and cause a hydration mismatch.
 */
function useSecondsLeft(expiresAt: string): number | null {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setLeft(Math.max(0, Math.floor((Date.parse(expiresAt) - Date.now()) / 1000)));
    const first = setTimeout(tick, 0);
    const timer = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [expiresAt]);
  return left;
}

/** PAY-01: card payment with Stripe Elements within the 10-minute hold, retryable until it expires. */
export function PaymentPanel({
  bookingId,
  amount,
  currency,
  expiresAt,
  whenExpired,
  searchHref = "/flights",
}: {
  bookingId: string;
  amount: number;
  currency: string;
  expiresAt: string;
  /** Shown when the hold runs out, e.g. a button to hold the same seats again. */
  whenExpired?: React.ReactNode;
  /** Where "search again" leads: flight or hotel search. */
  searchHref?: string;
}) {
  const secondsLeft = useSecondsLeft(expiresAt);
  const [clientSecret, setClientSecret] = useState<string | null>(null);
  const [setupError, setSetupError] = useState<string[]>([]);

  // Created once per PaymentIntent: a new options object on every render (the countdown
  // re-renders each second) would make Stripe re-apply its settings to the form repeatedly.
  const elementsOptions = useMemo(() => {
    const dark = typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches;
    return clientSecret
      ? { clientSecret, appearance: { theme: dark ? ("night" as const) : ("stripe" as const), variables: { colorPrimary: dark ? "#3cc4b9" : "#0f6b6b", borderRadius: "8px" } } }
      : null;
  }, [clientSecret]);

  useEffect(() => {
    let active = true;
    // The backend creates (or, on retry, returns the same) PaymentIntent for this booking.
    requestIntent(bookingId).then(
      (intent) => active && setClientSecret(intent.clientSecret),
      (error) => active && setSetupError(error instanceof ApiError ? error.messages : ["Payment could not be started."]),
    );
    return () => {
      active = false;
    };
  }, [bookingId]);

  if (!stripePromise) {
    return <Alert tone="error">Payments are not configured: NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY is missing in frontend/.env.local.</Alert>;
  }
  if (secondsLeft === 0) {
    return (
      <div className="space-y-4">
        <Alert tone="warning" title="Your hold has expired">
          The 10 minutes to pay have passed, so the seats were released and you have not been charged.
          {whenExpired ? " You can hold the same seats again without re-entering anything." : ""}
        </Alert>
        <div className="flex flex-wrap items-start gap-3">
          {whenExpired}
          <ButtonLink href={searchHref} variant="secondary">
            {searchHref === "/hotels" ? "Search other stays" : "Search other flights"}
          </ButtonLink>
        </div>
      </div>
    );
  }

  const urgent = secondsLeft !== null && secondsLeft < 120;
  const countdown = secondsLeft === null ? "--:--" : `${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, "0")}`;

  return (
    <div className="space-y-4">
      <div className={`rounded-lg border px-4 py-3 text-sm ${urgent ? "border-danger/30 bg-danger-soft text-danger" : "border-line bg-surface"}`} role="timer">
        Your booking is held for <strong>{countdown}</strong> more.
      </div>
      <Card title={`Pay ${money(amount, currency)}`} description="Test mode: use card 4242 4242 4242 4242, any future expiry date and any CVC.">
        <ErrorList messages={setupError} />
        {elementsOptions ? (
          <Elements stripe={stripePromise} options={elementsOptions}>
            <CheckoutForm bookingId={bookingId} amount={money(amount, currency)} />
          </Elements>
        ) : (
          !setupError.length && (
            <p className="flex items-center gap-2 text-sm text-muted">
              <Spinner /> Preparing secure payment…
            </p>
          )
        )}
      </Card>
    </div>
  );
}

function CheckoutForm({ bookingId, amount }: { bookingId: string; amount: string }) {
  const stripe = useStripe();
  const elements = useElements();
  const router = useRouter();
  const [state, setState] = useState<"idle" | "paying" | "confirming">("idle");
  const [errors, setErrors] = useState<string[]>([]);
  // The card form loads from Stripe; paying is only possible once it is ready.
  const [formState, setFormState] = useState<"loading" | "ready" | "failed">("loading");

  async function pay(event: React.FormEvent) {
    event.preventDefault();
    if (!stripe || !elements || formState !== "ready") return;
    setErrors([]);
    setState("paying");
    // Card details go from Stripe's iframe straight to Stripe; our servers never see them.
    const { error, paymentIntent } = await stripe.confirmPayment({
      elements,
      redirect: "if_required",
      confirmParams: { return_url: `${window.location.origin}/bookings/${bookingId}?confirmed=1` },
    });
    if (error) {
      // Declined or invalid: the booking stays Pending Payment, so the user can try again (PAY-01).
      setErrors([error.message ?? "The payment failed. Check the card details and try again."]);
      setState("idle");
      return;
    }
    if (paymentIntent && (paymentIntent.status === "succeeded" || paymentIntent.status === "processing")) {
      // The booking is confirmed only when the backend verifies the payment via Stripe's webhook.
      setState("confirming");
      for (let attempt = 0; attempt < 30; attempt++) {
        const booking = await api<Booking>(`/bookings/${bookingId}`).catch(() => null);
        if (booking?.status === "Confirmed") {
          router.replace(`/bookings/${bookingId}?confirmed=1`);
          router.refresh();
          return;
        }
        await new Promise((r) => setTimeout(r, 1000));
      }
      setErrors(["Your payment was received, but the confirmation is taking longer than usual. Check My bookings in a minute."]);
      setState("idle");
    }
  }

  return (
    <form onSubmit={pay} className="space-y-4">
      <PaymentElement onReady={() => setFormState("ready")} onLoadError={() => setFormState("failed")} />
      {formState === "loading" && (
        <p className="flex items-center gap-2 text-sm text-muted">
          <Spinner /> Loading the secure card form…
        </p>
      )}
      {formState === "failed" && (
        <Alert tone="error" title="The card form could not be loaded">
          Stripe rejected the payment form. Check that NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY in frontend/.env.local is the publishable key of the same Stripe
          account (sandbox) as the backend&apos;s secret key, then restart the frontend.
        </Alert>
      )}
      <ErrorList messages={errors} />
      {state === "confirming" ? (
        <p className="flex items-center gap-2 text-sm text-muted">
          <Spinner /> Payment received. Confirming your booking…
        </p>
      ) : (
        <Button type="submit" className="w-full" loading={state === "paying"} disabled={!stripe || !elements || formState !== "ready"}>
          {state === "paying" ? "Processing payment…" : `Pay ${amount}`}
        </Button>
      )}
    </form>
  );
}
