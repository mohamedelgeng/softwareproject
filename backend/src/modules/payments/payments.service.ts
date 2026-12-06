import { BadGatewayException, ConflictException, Injectable, Logger, OnModuleDestroy, OnModuleInit, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { BookingsService } from '../bookings/bookings.service';
import { BookingRefundStatus } from '../bookings/schemas/booking.schema';
import { Booking, BookingStatus } from '../bookings/schemas/booking.schema';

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
      if (bookingId) {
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
    const secret=this.stripeTestSecret();if(!secret)return{id:null,status:BookingRefundStatus.FAILED,amount:booking.amount};
    try{const response=await fetch('https://api.stripe.com/v1/refunds',{method:'POST',headers:{Authorization:`Bearer ${secret}`,'Content-Type':'application/x-www-form-urlencoded','Idempotency-Key':`provider-cancel-${bookingId}`},body:new URLSearchParams({payment_intent:booking.stripePaymentIntentId,amount:String(Math.round(booking.amount*100)),'metadata[bookingId]':bookingId})});if(!response.ok)return{id:null,status:BookingRefundStatus.FAILED,amount:booking.amount};const refund=await response.json() as {id:string;status:string};return{id:refund.id,status:refund.status==='succeeded'?BookingRefundStatus.REFUNDED:BookingRefundStatus.PENDING,amount:booking.amount};}catch{return{id:null,status:BookingRefundStatus.FAILED,amount:booking.amount};}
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
