import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type RoomDocument = HydratedDocument<Room>;
export enum RoomStatus { ACTIVE = 'active', INACTIVE = 'inactive' }
export class RoomAvailability {
  @Prop({ required: true }) startDate!: string;
  @Prop({ required: true }) endDate!: string;
  @Prop({ required: true, min: 0.01 }) nightlyPrice!: number;
  @Prop({ required: true, min: 1 }) availableRooms!: number;
}

@Schema({ timestamps: true, collection: 'hotel_rooms' })
export class Room {
  @Prop({ required: true, index: true }) hotelId!: string;
  @Prop({ required: true, trim: true, maxlength: 100 }) name!: string;
  @Prop({ required: true, trim: true, maxlength: 80 }) type!: string;
  @Prop({ required: true, min: 1 }) beds!: number;
  @Prop({ required: true, min: 1 }) capacity!: number;
  @Prop({ required: true, min: 1 }) roomCount!: number;
  @Prop({ required: true, default: false }) everReserved!: boolean;
  @Prop({ type: [String], default: [] }) amenities!: string[];
  @Prop({ type: [Object], default: [] }) availability!: RoomAvailability[];
  @Prop({ required: true, enum: RoomStatus, default: RoomStatus.ACTIVE, index: true }) status!: RoomStatus;
}

export const RoomSchema = SchemaFactory.createForClass(Room);
RoomSchema.index({ hotelId: 1, status: 1 });
RoomSchema.index({ hotelId: 1, name: 1 }, { unique: true });
