import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { SchemaTypes, Types } from 'mongoose';

/**
 * FLT-28: one passenger's seat on one flight of a confirmed booking. The unique
 * (flightId, seat) index is what makes seat selection safe: two travellers choosing
 * the same seat at the same moment cannot both get it.
 */
@Schema({ timestamps: true, collection: 'seat_assignments' })
export class SeatAssignment {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'Flight', required: true }) flightId!: Types.ObjectId;
  @Prop({ type: SchemaTypes.ObjectId, ref: 'Booking', required: true, index: true }) bookingId!: Types.ObjectId;
  @Prop({ type: SchemaTypes.ObjectId, ref: 'User', required: true }) userId!: Types.ObjectId;
  @Prop({ required: true }) cabinCategory!: string;
  @Prop({ required: true, min: 0 }) passengerIndex!: number;
  @Prop({ required: true, trim: true, uppercase: true }) seat!: string;
}
export const SeatAssignmentSchema = SchemaFactory.createForClass(SeatAssignment);
SeatAssignmentSchema.index({ flightId: 1, seat: 1 }, { unique: true });
SeatAssignmentSchema.index({ bookingId: 1, flightId: 1, passengerIndex: 1 }, { unique: true });
