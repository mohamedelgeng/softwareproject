import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { SchemaTypes, Types } from 'mongoose';

export enum CabinCategory {
  ECONOMY = 'Economy',
  PREMIUM_ECONOMY = 'Premium Economy',
  BUSINESS = 'Business',
  FIRST = 'First',
}

export enum FlightStatus {
  SCHEDULED = 'Scheduled',
  CANCELLED = 'Cancelled',
  DEPARTED = 'Departed',
}

@Schema({ _id: false })
export class FlightCabin {
  @Prop({ required: true, enum: CabinCategory })
  category!: CabinCategory;

  @Prop({ required: true, min: 1 })
  seatCount!: number;

  @Prop({ required: true, min: 0.01 })
  price!: number;

  @Prop({ required: true, min: 0 })
  freeBaggageBags!: number;

  @Prop({ required: true, min: 0.01 })
  maxBagWeightKg!: number;

  @Prop({ required: true, min: 0, default: 0 })
  bookedSeats!: number;

  @Prop({ required: true, min: 0, default: 0 })
  heldSeats!: number;
}

const FlightCabinSchema = SchemaFactory.createForClass(FlightCabin);

@Schema({ timestamps: true, collection: 'flights' })
export class Flight {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'Airline', required: true, index: true })
  airlineId!: Types.ObjectId;

  @Prop({ required: true, trim: true, uppercase: true, maxlength: 12 })
  flightNumber!: string;

  @Prop({ required: true, trim: true, uppercase: true, minlength: 3, maxlength: 3 })
  departureAirportCode!: string;

  @Prop({ required: true, trim: true, uppercase: true, minlength: 3, maxlength: 3 })
  arrivalAirportCode!: string;

  @Prop({ required: true })
  departureAt!: Date;

  @Prop({ required: true })
  arrivalAt!: Date;

  @Prop({ required: true, match: /^\d{4}-\d{2}-\d{2}$/ })
  departureLocalDate!: string;

  @Prop({ required: true, enum: FlightStatus, default: FlightStatus.SCHEDULED, index: true })
  status!: FlightStatus;

  @Prop({ type: [FlightCabinSchema], required: true })
  cabins!: FlightCabin[];
}

export const FlightSchema = SchemaFactory.createForClass(Flight);
FlightSchema.index(
  { airlineId: 1, flightNumber: 1, departureLocalDate: 1 },
  { unique: true },
);
FlightSchema.index({ departureAirportCode: 1, arrivalAirportCode: 1, departureLocalDate: 1, status: 1 });
