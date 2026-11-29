import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { SchemaTypes, Types } from 'mongoose';

@Schema({ timestamps: true, collection: 'hotel_room_inventory' })
export class RoomInventory {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'Room', required: true, index: true }) roomId!: Types.ObjectId;
  @Prop({ required: true, match: /^\d{4}-\d{2}-\d{2}$/, index: true }) day!: string;
  @Prop({ required: true, min: 0 }) totalRooms!: number;
  @Prop({ required: true, min: 0 }) availabilityLimit!: number;
  @Prop({ required: true, min: 0, default: 0 }) heldRooms!: number;
  @Prop({ required: true, min: 0, default: 0 }) bookedRooms!: number;
  @Prop({ required: true, min: 0, default: 0 }) blockedRooms!: number;
  @Prop({ required: true, min: 0, default: 0 }) disabledRooms!: number;
}
export const RoomInventorySchema = SchemaFactory.createForClass(RoomInventory);
RoomInventorySchema.index({ roomId: 1, day: 1 }, { unique: true });
