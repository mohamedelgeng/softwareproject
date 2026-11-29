import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type HotelDocument = HydratedDocument<Hotel>;
export enum HotelStatus { ACTIVE = 'active', DEACTIVATED = 'deactivated' }

@Schema({ timestamps: true, collection: 'hotels' })
export class Hotel {
  @Prop({ required: true, trim: true, maxlength: 160 }) name!: string;
  @Prop({ required: true, trim: true, maxlength: 3000 }) description!: string;
  @Prop({ required: true, lowercase: true, trim: true, index: true }) cityCode!: string;
  @Prop({ required: true, uppercase: true }) countryCode!: string;
  @Prop({ required: true, trim: true, maxlength: 500 }) address!: string;
  @Prop({ required: true, min: 1, max: 5 }) starClass!: number;
  @Prop({ type: [String], default: [] }) amenities!: string[];
  @Prop({ type: [String], default: [] }) imageUrls!: string[];
  @Prop({ required: true, enum: HotelStatus, default: HotelStatus.ACTIVE, index: true }) status!: HotelStatus;
  @Prop({ type: String, default: null }) moderatorUserId!: string | null;
  @Prop({ type: Number, min: 0, max: 5, default: 0 }) averageRating!: number;
  @Prop({ type: Number, min: 0, default: 0 }) reviewCount!: number;
  @Prop({ required: true, default: '15:00' }) checkInTime!: string;
  @Prop({ required: true, default: '11:00' }) checkOutTime!: string;
  @Prop({ type: [Object], default: [] }) cancellationTiers!: { daysBeforeCheckIn: number; refundPercentage: number }[];
}

export const HotelSchema = SchemaFactory.createForClass(Hotel);
HotelSchema.index({ cityCode: 1, status: 1, name: 1 });
