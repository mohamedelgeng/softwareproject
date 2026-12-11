import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { SchemaTypes, Types } from 'mongoose';
import { PLATFORM_CURRENCY } from '../../reference-data/reference-data.constants';

export enum BookingType { FLIGHT = 'flight', HOTEL = 'hotel' }
export enum BookingStatus { PENDING_PAYMENT = 'Pending Payment', CONFIRMED = 'Confirmed', COMPLETED = 'Completed', CANCELLED = 'Cancelled', EXPIRED = 'Expired' }
export enum BookingRefundStatus { PENDING = 'Pending', REFUNDED = 'Refunded', FAILED = 'Failed' }

@Schema({ _id: false })
export class BookingItem {
  @Prop({ type: SchemaTypes.ObjectId, required: true }) roomId!: Types.ObjectId;
  @Prop({ required: true, min: 1 }) rooms!: number;
  @Prop({ required: true, min: 0 }) adults!: number;
  @Prop({ required: true, min: 0 }) children!: number;
  @Prop({ type: [Object], default: [] }) occupancies!: Array<{ adults: number; children: number }>;
  @Prop({ type: [Object], required: true }) nightlyPrices!: { day: string; price: number }[];
}
const BookingItemSchema = SchemaFactory.createForClass(BookingItem);

@Schema({ _id: false })
export class FlightPassenger {
  @Prop({ required: true }) fullName!: string;
  @Prop({ required: true }) dateOfBirth!: string;
  @Prop({ required: true }) identityNumber!: string;
  @Prop({ required: true, enum: ['adult', 'child', 'infant'] }) passengerType!: string;
  @Prop({ required: true, min: 0, default: 0 }) extraBags!: number;
  @Prop({ type: [Number], default: [] }) extraBagWeightsKg!: number[];
  @Prop({ required: true, min: 0, default: 0 }) extraBaggagePrice!: number;
}
const FlightPassengerSchema = SchemaFactory.createForClass(FlightPassenger);

@Schema({ _id:false })
export class BookingFlightSegment {
  @Prop({type: SchemaTypes.ObjectId,ref:'Flight',required:true}) flightId!:Types.ObjectId;
  @Prop({type: SchemaTypes.ObjectId,ref:'Airline',required:true}) airlineId!:Types.ObjectId;
  @Prop({required:true}) cabinCategory!:string;
  @Prop({required:true,min:0}) seats!:number;
  @Prop({required:true,min:0}) amount!:number;
  @Prop({required:true,min:0}) baggageAmount!:number;
  @Prop({required:true}) flightNumber!:string;
  @Prop({required:true}) departureAirportCode!:string;
  @Prop({required:true}) arrivalAirportCode!:string;
  @Prop({required:true}) departureAt!:Date;
  @Prop({required:true}) arrivalAt!:Date;
  @Prop({required:true,type:[Object]}) passengers!:Array<{passengerType:string;seat:boolean}>;
  @Prop({required:true,type:[Object]}) cancellationTiers!:Array<{daysBeforeDeparture:number;refundPercentage:number}>;
  @Prop({required:true,type:Object}) baggagePolicy!:Record<string,unknown>;
}
const BookingFlightSegmentSchema=SchemaFactory.createForClass(BookingFlightSegment);

@Schema({ timestamps: true, collection: 'bookings' })
export class Booking {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'User', required: true, index: true }) userId!: Types.ObjectId;
  @Prop({ required: true, enum: BookingType, index: true }) type!: BookingType;
  @Prop({ required: true, enum: BookingStatus, default: BookingStatus.PENDING_PAYMENT, index: true }) status!: BookingStatus;
  @Prop({ type: SchemaTypes.ObjectId, ref: 'Hotel', default: null, index: true }) hotelId!: Types.ObjectId | null;
  @Prop({ type: SchemaTypes.ObjectId, ref: 'Flight', default: null, index: true }) flightId!: Types.ObjectId | null;
  @Prop({ type:[BookingFlightSegmentSchema], default:[] }) flightSegments!:BookingFlightSegment[];
  @Prop({ type: [BookingItemSchema], default: [] }) items!: BookingItem[];
  @Prop({ type: String, default: null }) cabinCategory!: string | null;
  @Prop({ type: Number, default: null }) passengers!: number | null;
  @Prop({ type: Number, default: 0 }) flightSeats!: number;
  @Prop({ type: [FlightPassengerSchema], default: [] }) flightPassengers!: FlightPassenger[];
  @Prop({ type: String, default: null }) checkIn!: string | null;
  @Prop({ type: String, default: null }) checkOut!: string | null;
  @Prop({ required: true, min: 0 }) amount!: number;
  @Prop({ required: true, default: PLATFORM_CURRENCY, uppercase: true }) currency!: string;
  @Prop({ required: true }) policyAcceptedAt!: Date;
  @Prop({ required: true, type: Object }) policySnapshot!: Record<string, unknown>;
  @Prop({ required: true, index: true }) expiresAt!: Date;
  @Prop({ type: String, default: null }) reference!: string | null;
  @Prop({ type: String, default: null, index: true }) stripePaymentIntentId!: string | null;
  @Prop({ type: String, default: null }) stripePaymentStatus!: string | null;
  @Prop({ type: String, enum: BookingRefundStatus, default: null }) refundStatus!: BookingRefundStatus | null;
  @Prop({ type: String, default: null }) stripeRefundId!: string | null;
  @Prop({ type: Number, default: null, min: 0 }) refundAmount!: number | null;
  @Prop({ type: Date, default: null }) confirmedAt!: Date | null;
  /** When the booking was cancelled (by the traveller or the provider). */
  @Prop({ type: Date, default: null }) cancelledAt!: Date | null;
  /** When the Stripe refund was created, and when Stripe reported it as completed (PAY-03). */
  @Prop({ type: Date, default: null }) refundRequestedAt!: Date | null;
  @Prop({ type: Date, default: null }) refundedAt!: Date | null;
  /**
   * FLT-27: every Stripe payment behind this booking once it has been changed: the original
   * payment plus any fare-difference payments, with how much of each has been refunded, so
   * later refunds are split over payments that still have money on them. Empty until the
   * first flight change; an unchanged booking has only stripePaymentIntentId.
   */
  @Prop({ type: [Object], default: [] }) payments!: BookingPayment[];
  /** FLT-27: completed flight changes, oldest first. */
  @Prop({ type: [Object], default: [] }) changes!: BookingChange[];
  /** FLT-27: a flight change waiting for its fare-difference payment, holding seats on the new flight. */
  @Prop({ type: Object, default: null }) pendingChange!: PendingFlightChange | null;
}

export type BookingPayment = { intentId: string; amount: number; refunded: number };
export type BookingChange = {
  at: Date; segmentIndex: number;
  fromFlightNumber: string; fromDepartureAt: Date; toFlightNumber: string; toDepartureAt: Date;
  /** New fare minus old fare for the changed flight: positive was paid, negative was refunded. */
  difference: number;
  paymentIntentId: string | null; refundIds: string[]; refundStatus: BookingRefundStatus | null;
};
export type PendingFlightChange = {
  id: string; segmentIndex: number; flightId: Types.ObjectId; cabinCategory: string; seats: number;
  segment: BookingFlightSegment; passengerTypes: string[]; difference: number;
  expiresAt: Date; paymentIntentId: string | null;
};
export const BookingSchema = SchemaFactory.createForClass(Booking);
BookingSchema.index({ userId: 1, createdAt: -1 });
BookingSchema.index({ reference: 1 }, { unique: true, partialFilterExpression: { reference: { $type: 'string' } } });
