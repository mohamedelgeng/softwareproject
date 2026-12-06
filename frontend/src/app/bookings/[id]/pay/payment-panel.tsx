"use client";

import { useEffect, useState } from "react";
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

function useSecondsLeft(expiresAt: string) {
  const [left, setLeft] = useState(() => Math.max(0, Math.floor((Date.parse(expiresAt) - Date.now()) / 1000)));
  useEffect(() => {
    const timer = setInterval(() => setLeft(Math.max(0, Math.floor((Date.parse(expiresAt) - Date.now()) / 1000))), 1000);
    return () => clearInterval(timer);
  }, [expiresAt]);
  return left;
}

/** PAY-01: card payment with Stripe Elements within the 10-minute hold, retryable until it expires. */
export function PaymentPanel({ bookingId, amount, currency, expiresAt }: { bookingId: string; amount: number; currency: string; expiresAt: string }) {
  const secondsLeft = useSecondsLeft(expiresAt);
  const [clientSecret, setClientSecret] = useState<string | null>(null);
  const [setupError, setSetupError] = useState<string[]>([]);

  useEffect(() => {
    let active = true;
    // The backend creates (or, on retry, returns the same) PaymentIntent for this booking.
    api<{ clientSecret: string }>("/payments/intents", { method: "POST", body: { bookingId } }).then(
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
        </Alert>
        <ButtonLink href="/flights">Search again</ButtonLink>
      </div>
    );
  }

  const minutes = Math.floor(secondsLeft / 60);
  const seconds = String(secondsLeft % 60).padStart(2, "0");
  const dark = typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches;

  return (
    <div className="space-y-4">
      <div className={`rounded-lg border px-4 py-3 text-sm ${secondsLeft < 120 ? "border-danger/30 bg-danger-soft text-danger" : "border-line bg-surface"}`} role="timer">
        Your booking is held for{" "}
        <strong>
          {minutes}:{seconds}
        </strong>{" "}
        more.
      </div>
      <Card title={`Pay ${money(amount, currency)}`} description="Test mode: use card 4242 4242 4242 4242, any future expiry date and any CVC.">
        <ErrorList messages={setupError} />
        {clientSecret ? (
          <Elements
            stripe={stripePromise}
            options={{ clientSecret, appearance: { theme: dark ? "night" : "stripe", variables: { colorPrimary: dark ? "#3cc4b9" : "#0f6b6b", borderRadius: "8px" } } }}
          >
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

  async function pay(event: React.FormEvent) {
    event.preventDefault();
    if (!stripe || !elements) return;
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
      <PaymentElement />
      <ErrorList messages={errors} />
      {state === "confirming" ? (
        <p className="flex items-center gap-2 text-sm text-muted">
          <Spinner /> Payment received. Confirming your booking…
        </p>
      ) : (
        <Button type="submit" className="w-full" loading={state === "paying"} disabled={!stripe || !elements}>
          {state === "paying" ? "Processing payment…" : `Pay ${amount}`}
        </Button>
      )}
    </form>
  );
}
