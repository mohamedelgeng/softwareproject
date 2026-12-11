import { BadGatewayException, ConflictException, Injectable, Logger, OnModuleDestroy, OnModuleInit, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { BookingsService } from '../bookings/bookings.service';
import { BookingRefundStatus } from '../bookings/schemas/booking.schema';
import { Booking, BookingPayment, BookingStatus } from '../bookings/schemas/booking.schema';
import { ChangeFlightDto } from '../bookings/dto/flight-change.dto';

type StripePaymentIntent = { id: string; client_secret: string; amount: number; amount_received?:number; currency: string; status: string; metadata?: Record<string, string> };

@Injectable()
export class PaymentsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PaymentsService.name);
  private expiryTimer?: NodeJS.Timeout;
  constructor(private readonly config: ConfigService, private readonly bookings: BookingsService, @InjectModel(Booking.name) private readonly bookingModel: Model<Booking>) {}

  onModuleInit() {
    this.expiryTimer = setInterval(() => void this.cancelExpiredIntents().catch(() => this.logger.error('Could not cancel expired Stripe payment intents.')), 30_000);
    this.expiryTimer.unref();
  }
  onModuleDestroy() { if (this.expiryTimer) clearInterval(this.expiryTimer); }

  async createIntent(userId: string, bookingId: string) {
    const secret = this.stripeTestSecret();
    if (!secret) throw new ServiceUnavailableException('Payments are not configured. Add the Stripe test secret key.');
    const booking = await this.bookings.paymentContext(userId, bookingId);
    const form = new URLSearchParams({
      amount: String(Math.round(booking.amount * 100)),
      currency: booking.currency.toLowerCase(),
      'automatic_payment_methods[enabled]': 'true',
      'metadata[bookingId]': booking.id,
    });
    // One PaymentIntent per booking: the idempotency key makes a retry return the same intent.
    // If an identical request is still in progress (a double click, two tabs), Stripe answers
    // 409 instead of waiting, so wait briefly and ask again until the first one has finished.
    let response: Response | undefined;
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        response = await fetch('https://api.stripe.com/v1/payment_intents', {
          method: 'POST',
          headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/x-www-form-urlencoded', 'Idempotency-Key': `booking-${booking.id}` },
          body: form,
        });
      } catch { throw new BadGatewayException('Could not reach Stripe. Check the internet connection and retry while the hold is active.'); }
      if (response.status !== 409) break;
      await new Promise((resolve) => setTimeout(resolve, 400 * (attempt + 1)));
    }
    if (!response?.ok) throw new BadGatewayException('Stripe could not start this payment. Check the test-mode keys and try again.');
    const intent = await response.json() as StripePaymentIntent;
    if (!intent.client_secret || intent.amount !== Math.round(booking.amount * 100) || intent.currency.toUpperCase() !== booking.currency) throw new BadGatewayException('Stripe returned payment details that do not match the booking.');
    await this.bookings.recordPaymentIntent(userId, booking.id, intent.id, intent.status);
    return { paymentIntentId: intent.id, clientSecret: intent.client_secret, amount: booking.amount, currency: booking.currency, expiresAt: booking.expiresAt };
  }

  async handleWebhook(rawBody: Buffer, signature: string | undefined) {
    const webhookSecret = this.config.get<string>('STRIPE_WEBHOOK_SECRET');
    if (!webhookSecret) throw new ServiceUnavailableException('Stripe webhook is not configured.');
    if (!signature || !this.validSignature(rawBody, signature, webhookSecret)) throw new UnauthorizedException('Invalid Stripe webhook signature.');
    let event: { type: string; livemode?: boolean; data: { object: StripePaymentIntent & {status?:string;metadata?:Record<string,string>} } };
    try { event = JSON.parse(rawBody.toString('utf8')) as typeof event; }
    catch { throw new UnauthorizedException('Invalid Stripe webhook payload.'); }
    if (event.livemode) throw new UnauthorizedException('Live-mode Stripe events are not accepted by this test-mode application.');
    if (event.type === 'payment_intent.succeeded') {
      const intent = event.data.object;
      const bookingId = intent.metadata?.bookingId;
      const changeId = intent.metadata?.changeId;
      if (bookingId && changeId) {
        try {
          await this.bookings.finalizeChange(bookingId, changeId, intent.id, intent.amount_received ?? intent.amount, intent.currency);
        } catch (error) {
          if (!(error instanceof ConflictException)) throw error;
          await this.refundChangePayment(intent, bookingId);
        }
      } else if (bookingId) {
        try {
          await this.bookings.confirmPayment(bookingId, intent.id, intent.amount_received ?? intent.amount, intent.currency);
        } catch (error) {
          if (!(error instanceof ConflictException)) throw error;
          await this.refundLatePayment(intent, bookingId);
        }
      }
    } else if (event.type === 'payment_intent.payment_failed') {
      const intent = event.data.object;
      if (intent.metadata?.bookingId) await this.bookings.recordPaymentIntentFromWebhook(intent.metadata.bookingId, intent.id, intent.status);
    } else if(event.type==='refund.updated'||event.type==='refund.failed'){
      const refund=event.data.object as {id:string;status?:string};
      if(refund.id)await this.bookings.recordRefundStatus(refund.id,refund.status==='succeeded'?BookingRefundStatus.REFUNDED:refund.status==='failed'?BookingRefundStatus.FAILED:BookingRefundStatus.PENDING);
    }
    return { received: true };
  }

  async cancelBooking(userId: string, bookingId: string) {
    const quote = await this.bookings.cancellationQuote(userId, bookingId);
    let refund: { amount: number; id: string | null; status: BookingRefundStatus } = { amount: 0, id: null, status: BookingRefundStatus.REFUNDED };
    if (quote.refundAmount > 0) {
      const secret = this.stripeTestSecret();
      if (!secret) throw new ServiceUnavailableException('Stripe payments are not configured.');
      const booking = await this.bookingModel.findOne({ _id: bookingId, userId, status: BookingStatus.CONFIRMED }).lean().exec();
      if (!booking?.stripePaymentIntentId) throw new ConflictException('No Stripe payment is associated with this booking.');
      if (booking.payments?.length) {
        const split = await this.refundAcross(bookingId, booking.payments, quote.refundAmount, `cancel-${bookingId}`);
        if (split.status === BookingRefundStatus.FAILED) throw new BadGatewayException('Stripe could not create the refund. The booking was not cancelled.');
        return this.bookings.cancelConfirmed(userId, bookingId, { amount: quote.refundAmount, id: split.ids[0] ?? null, status: split.status });
      }
      let response: Response;
      try {
        response = await fetch('https://api.stripe.com/v1/refunds', {
          method: 'POST',
          headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/x-www-form-urlencoded', 'Idempotency-Key': `cancel-${bookingId}` },
          body: new URLSearchParams({ payment_intent: booking.stripePaymentIntentId, amount: String(Math.round(quote.refundAmount * 100)) }),
        });
      } catch { throw new BadGatewayException('Could not reach Stripe to create the refund. The booking was not cancelled.'); }
      if (!response.ok) throw new BadGatewayException('Stripe could not create the refund. The booking was not cancelled.');
      const stripeRefund = await response.json() as { id: string; status: string };
      refund = { amount: quote.refundAmount, id: stripeRefund.id, status: stripeRefund.status === 'succeeded' ? BookingRefundStatus.REFUNDED : BookingRefundStatus.PENDING };
    }
    return this.bookings.cancelConfirmed(userId, bookingId, refund);
  }

  async refundProviderCancellation(bookingId:string):Promise<{id:string|null;status:BookingRefundStatus;amount:number}> {
    const booking=await this.bookingModel.findOne({_id:bookingId,type:'flight',status:BookingStatus.CONFIRMED}).lean().exec();if(!booking)throw new ConflictException('The flight booking is no longer confirmed.');
    if(!booking.stripePaymentIntentId)return{id:null,status:BookingRefundStatus.FAILED,amount:booking.amount};
    if(booking.payments?.length){const split=await this.refundAcross(bookingId,booking.payments,booking.amount,`provider-cancel-${bookingId}`);return{id:split.ids[0]??null,status:split.status,amount:booking.amount};}
    
    const secret=this.stripeTestSecret();if(!secret)return{id:null,status:BookingRefundStatus.FAILED,amount:booking.amount};
    try{const response=await fetch('https://api.stripe.com/v1/refunds',{method:'POST',headers:{Authorization:`Bearer ${secret}`,'Content-Type':'application/x-www-form-urlencoded','Idempotency-Key':`provider-cancel-${bookingId}`},body:new URLSearchParams({payment_intent:booking.stripePaymentIntentId,amount:String(Math.round(booking.amount*100)),'metadata[bookingId]':bookingId})});if(!response.ok)return{id:null,status:BookingRefundStatus.FAILED,amount:booking.amount};const refund=await response.json() as {id:string;status:string};return{id:refund.id,status:refund.status==='succeeded'?BookingRefundStatus.REFUNDED:BookingRefundStatus.PENDING,amount:booking.amount};}catch{return{id:null,status:BookingRefundStatus.FAILED,amount:booking.amount};}
  }

  /**
   * FLT-27: move a confirmed flight booking leg to another flight on the same route and cabin.
   * A lower fare is applied at once and the difference refunded through Stripe; a higher fare
   * holds the new seats for 10 minutes and returns a PaymentIntent for the difference, and the
   * change is applied when Stripe's webhook confirms the payment.
   */
  async changeFlight(userId: string, bookingId: string, dto: ChangeFlightDto) {
    const quote = await this.bookings.quoteChange(userId, bookingId, dto.segmentIndex, dto.flightId);
    if (Math.abs(quote.difference - dto.expectedDifference) >= 0.005) {
      throw new ConflictException(`The fare difference for this flight is now ${quote.difference.toFixed(2)} ${quote.currency}. Review it and confirm again.`);
    }
    if (quote.difference > 0) {
      const secret = this.stripeTestSecret();
      if (!secret) throw new ServiceUnavailableException('Payments are not configured. Add the Stripe test secret key.');
      const hold = await this.bookings.holdChange(userId, bookingId, quote);
      if (quote.pendingIntentId) void this.cancelIntent(quote.pendingIntentId);
      const cents = Math.round(hold.difference * 100);
      let intent: StripePaymentIntent;
      try {
        const response = await fetch('https://api.stripe.com/v1/payment_intents', {
          method: 'POST',
          headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/x-www-form-urlencoded', 'Idempotency-Key': `change-${hold.changeId}` },
          body: new URLSearchParams({ amount: String(cents), currency: quote.currency.toLowerCase(), 'automatic_payment_methods[enabled]': 'true', 'metadata[bookingId]': bookingId, 'metadata[changeId]': hold.changeId }),
        });
        if (!response.ok) throw new Error(`Stripe answered ${response.status}`);
        intent = await response.json() as StripePaymentIntent;
        if (!intent.client_secret || intent.amount !== cents) throw new Error('Stripe returned a different amount');
      } catch {
        await this.bookings.releaseChange(bookingId, hold.changeId);
        throw new BadGatewayException('Stripe could not start the payment for the fare difference. Your booking was not changed.');
      }
      await this.bookings.recordChangeIntent(bookingId, hold.changeId, intent.id);
      return { status: 'payment_required' as const, changeId: hold.changeId, clientSecret: intent.client_secret, amount: hold.difference, currency: quote.currency, expiresAt: hold.expiresAt };
    }
    const applied = await this.bookings.applyChange(userId, bookingId, quote);
    if (quote.pendingIntentId) void this.cancelIntent(quote.pendingIntentId);
    if (applied.refundDue > 0) {
      const refund = await this.refundAcross(bookingId, applied.ledger, applied.refundDue, `change-${bookingId}-${applied.changeIndex}`);
      await this.bookings.recordChangeRefund(bookingId, applied.changeIndex, refund);
    }
    return { status: 'changed' as const, booking: await this.bookings.findMine(userId, bookingId) };
  }

  /**
   * Refund an amount over a changed booking's payments, newest first, never more than a payment
   * still holds. The idempotency key per payment makes a retry return the same refunds.
   */
  private async refundAcross(bookingId: string, ledger: BookingPayment[], amount: number, key: string) {
    const result = { ids: [] as string[], status: BookingRefundStatus.REFUNDED, allocations: [] as Array<{ intentId: string; amount: number }> };
    const secret = this.stripeTestSecret();
    let left = Math.round(amount * 100);
    if (secret) {
      for (const payment of [...ledger].reverse()) {
        const part = Math.min(left, Math.round((payment.amount - payment.refunded) * 100));
        if (part <= 0) continue;
        let response: Response;
        try {
          response = await fetch('https://api.stripe.com/v1/refunds', {
            method: 'POST',
            headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/x-www-form-urlencoded', 'Idempotency-Key': `${key}-${payment.intentId}` },
            body: new URLSearchParams({ payment_intent: payment.intentId, amount: String(part), 'metadata[bookingId]': bookingId }),
          });
        } catch { break; }
        if (!response.ok) break;
        const refund = await response.json() as { id: string; status: string };
        result.ids.push(refund.id);
        result.allocations.push({ intentId: payment.intentId, amount: part / 100 });
        if (refund.status !== 'succeeded') result.status = BookingRefundStatus.PENDING;
        left -= part;
        if (left <= 0) break;
      }
    }
    if (left > 0) result.status = BookingRefundStatus.FAILED;
    return result;
  }

  /** A fare-difference payment for a change that could no longer be applied is refunded in full. */
  private async refundChangePayment(intent: StripePaymentIntent, bookingId: string) {
    const amount = (intent.amount_received ?? intent.amount) / 100;
    const refund = await this.refundAcross(bookingId, [{ intentId: intent.id, amount, refunded: 0 }], amount, 'change-late');
    await this.bookings.recordChangePaymentRefund(bookingId, amount, refund.status);
  }

  /** Best effort: an abandoned fare-difference PaymentIntent can no longer be paid. */
  private async cancelIntent(intentId: string) {
    const secret = this.stripeTestSecret();
    if (!secret) return;
    try { await fetch(`https://api.stripe.com/v1/payment_intents/${intentId}/cancel`, { method: 'POST', headers: { Authorization: `Bearer ${secret}` } }); } catch { /* ignored */ }
  }

  private async refundLatePayment(intent: StripePaymentIntent, bookingId: string) {
    const secret = this.stripeTestSecret();
    if (!secret) {
      await this.bookings.recordLatePaymentRefund(bookingId, intent.id, null, BookingRefundStatus.FAILED, intent.amount / 100);
      return;
    }
    let refundId: string | null = null;
    let status = BookingRefundStatus.FAILED;
    try {
      const response = await fetch('https://api.stripe.com/v1/refunds', {
        method: 'POST',
        headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/x-www-form-urlencoded', 'Idempotency-Key': `late-refund-${bookingId}` },
        body: new URLSearchParams({ payment_intent: intent.id, 'metadata[bookingId]': bookingId }),
      });
      if (response.ok) {
        const refund = await response.json() as { id: string; status: string };
        refundId = refund.id;
        status = refund.status === 'succeeded' ? BookingRefundStatus.REFUNDED : BookingRefundStatus.PENDING;
      }
    } catch { status = BookingRefundStatus.FAILED; }
    await this.bookings.recordLatePaymentRefund(bookingId, intent.id, refundId, status, intent.amount / 100);
  }

  private async cancelExpiredIntents() {
    const secret = this.stripeTestSecret();
    if (!secret) return;
    const expired = await this.bookingModel.find({ status: BookingStatus.EXPIRED, stripePaymentIntentId: { $ne: null }, stripePaymentStatus: { $nin: ['canceled', 'succeeded'] } }).limit(100).lean().exec();
    for (const booking of expired) {
      const response = await fetch(`https://api.stripe.com/v1/payment_intents/${booking.stripePaymentIntentId}/cancel`, {
        method: 'POST', headers: { Authorization: `Bearer ${secret}` },
      });
      if (!response.ok) continue;
      await this.bookingModel.updateOne({ _id: booking._id, status: BookingStatus.EXPIRED }, { $set: { stripePaymentStatus: 'canceled' } }).exec();
    }
  }

  private validSignature(payload: Buffer, header: string, secret: string) {
    const values = header.split(',').map((piece) => piece.split('='));
    const timestamp = values.find(([key]) => key === 't')?.[1];
    const signatures = values.filter(([key]) => key === 'v1').map(([, value]) => value);
    if (!timestamp || signatures.length === 0 || Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) return false;
    const digest = createHmac('sha256', secret).update(`${timestamp}.`).update(payload).digest();
    return signatures.some((signature) => {
      const expected = Buffer.from(signature, 'hex');
      return expected.length === digest.length && timingSafeEqual(expected, digest);
    });
  }

  private stripeTestSecret(): string | undefined {
    const secret = this.config.get<string>('STRIPE_SECRET_KEY')?.trim();
    return secret?.startsWith('sk_test_') ? secret : undefined;
  }
}
