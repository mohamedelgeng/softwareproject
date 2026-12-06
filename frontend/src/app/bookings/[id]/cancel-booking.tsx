"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Alert, ErrorList } from "@/components/ui/alert";
import { api, ApiError } from "@/lib/api";
import type { CancellationQuote } from "@/lib/bookings";
import { money } from "@/lib/format";

/**
 * FLT-26 / HTL-21: show the refund computed from the provider's tiers, ask for confirmation
 * (GEN-03), then cancel; a positive refund is issued through Stripe (PAY-03).
 */
export function CancelBooking({ bookingId }: { bookingId: string }) {
  const router = useRouter();
  const [quote, setQuote] = useState<CancellationQuote | null>(null);
  const [loadingQuote, setLoadingQuote] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [done, setDone] = useState(false);

  async function openQuote() {
    setErrors([]);
    setLoadingQuote(true);
    try {
      setQuote(await api<CancellationQuote>(`/bookings/${bookingId}/cancellation-quote`));
    } catch (error) {
      setErrors(error instanceof ApiError ? error.messages : ["The refund amount could not be calculated."]);
    } finally {
      setLoadingQuote(false);
    }
  }

  async function cancel() {
    setCancelling(true);
    try {
      await api("/payments/refunds", { method: "POST", body: { bookingId, confirmCancellation: true } });
      setQuote(null);
      setDone(true);
      router.refresh();
    } catch (error) {
      setErrors(error instanceof ApiError ? error.messages : ["The booking could not be cancelled. Please try again."]);
      setQuote(null);
    } finally {
      setCancelling(false);
    }
  }

  return (
    <div className="w-full space-y-3 sm:w-auto">
      <ErrorList messages={errors} />
      {done && <Alert tone="success">The booking was cancelled. Any refund is shown in the payment details.</Alert>}
      {!done && (
        <Button variant="danger" onClick={() => void openQuote()} loading={loadingQuote}>
          Cancel booking
        </Button>
      )}
      <ConfirmDialog
        open={quote !== null}
        title="Cancel this booking?"
        confirmLabel={quote && quote.refundAmount > 0 ? `Cancel and refund ${money(quote.refundAmount, quote.currency)}` : "Cancel without refund"}
        loading={cancelling}
        onConfirm={() => void cancel()}
        onCancel={() => setQuote(null)}
      >
        {quote && (
          <p>
            Under the provider&apos;s cancellation policy you will get a <strong>{quote.refundPercentage}%</strong> refund:{" "}
            <strong>{money(quote.refundAmount, quote.currency)}</strong> of {money(quote.amount, quote.currency)}. This cannot be undone.
          </p>
        )}
      </ConfirmDialog>
    </div>
  );
}
