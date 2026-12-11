import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, SchemaTypes, Types } from 'mongoose';

@Schema({ _id: true })
export class ItineraryActivity {
  @Prop({ required: true, trim: true, maxlength: 100 }) name!: string;
  @Prop({ trim: true, maxlength: 2000, default: '' }) description!: string;
  @Prop({ type: String, default: null }) time!: string | null;
  @Prop({ type: Number, min: 0, default: null }) cost!: number | null;
  @Prop({ type: String, uppercase: true, default: null }) currency!: string | null;
  @Prop({ type: [String], default: [] }) images!: string[];
}
export const ItineraryActivitySchema = SchemaFactory.createForClass(ItineraryActivity);

@Schema({ _id: true })
export class ItineraryBudget {
  @Prop({ required: true, enum: ['food', 'accommodation', 'transport', 'activities'] }) category!: string;
  @Prop({ required: true, trim: true, maxlength: 100 }) description!: string;
  @Prop({ required: true, min: 0 }) amount!: number;
  @Prop({ required: true, uppercase: true, minlength: 3, maxlength: 3 }) currency!: string;
  /** ITN-27: set when the entry comes from a linked hotel booking; its amount then follows the booking. */
  @Prop({ type: SchemaTypes.ObjectId, ref: 'Booking', default: null }) bookingId!: Types.ObjectId | null;
}
export const ItineraryBudgetSchema = SchemaFactory.createForClass(ItineraryBudget);

@Schema({ _id: true })
export class ItineraryTransport {
  @Prop({ required: true, trim: true, maxlength: 80 }) mode!: string;
  @Prop({ required: true, lowercase: true, trim: true }) fromCityCode!: string;
  @Prop({ required: true, lowercase: true, trim: true }) toCityCode!: string;
  @Prop({ required: true, min: 0 }) amount!: number;
  @Prop({ required: true, uppercase: true, minlength: 3, maxlength: 3 }) currency!: string;
  /** ITN-27: set when the entry comes from a linked flight booking. */
  @Prop({ type: SchemaTypes.ObjectId, ref: 'Booking', default: null }) bookingId!: Types.ObjectId | null;
}
export const ItineraryTransportSchema = SchemaFactory.createForClass(ItineraryTransport);

@Schema({ _id: true })
export class ItineraryDay {
  @Prop({ required: true, min: 1, max: 60 }) dayNumber!: number;
  @Prop({ required: true, lowercase: true, trim: true }) cityCode!: string;
  @Prop({ trim: true, maxlength: 2000, default: '' }) notes!: string;
  @Prop({ type: [ItineraryActivitySchema], default: [] }) activities!: ItineraryActivity[];
  @Prop({ type: [ItineraryBudgetSchema], default: [] }) budgets!: ItineraryBudget[];
  @Prop({ type: [ItineraryTransportSchema], default: [] }) transports!: ItineraryTransport[];
}
export const ItineraryDaySchema = SchemaFactory.createForClass(ItineraryDay);

export enum ItineraryVisibility { PRIVATE = 'private', PUBLIC = 'public' }
@Schema({ timestamps: true, collection: 'itineraries' })
export class Itinerary {
  @Prop({ required: true, index: true, type: SchemaTypes.ObjectId, ref: 'User' }) ownerId!: Types.ObjectId;
  @Prop({ required: true, trim: true, maxlength: 100, index: 'text' }) title!: string;
  @Prop({ type: [String], required: true, validate: (v: string[]) => v.length > 0 }) countryCodes!: string[];
  @Prop({ required: true, type: Date, index: true }) startDate!: Date;
  @Prop({ required: true, enum: ItineraryVisibility, default: ItineraryVisibility.PRIVATE, index: true }) visibility!: ItineraryVisibility;
  @Prop({ type: [ItineraryDaySchema], default: [] }) days!: ItineraryDay[];
  @Prop({ type: SchemaTypes.ObjectId, ref: 'Itinerary', default: null }) clonedFrom!: Types.ObjectId | null;
  @Prop({ type: String, default: null }) creditedAuthorName!: string | null;
  @Prop({ default: false, index: true }) hidden!: boolean;
}
export type ItineraryDocument = HydratedDocument<Itinerary>;
export const ItinerarySchema = SchemaFactory.createForClass(Itinerary);
ItinerarySchema.index({ visibility: 1, hidden: 1, updatedAt: -1 });
